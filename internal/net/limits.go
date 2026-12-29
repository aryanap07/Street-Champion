package gamenet

import (
	"net/http"
	"net/netip"
	"slices"
	"strings"
	"sync"
	"time"
)

// maxMessagesPerSecond is the most messages one connection may have processed in any
// one-second span.
const maxMessagesPerSecond = 120

// rateLimiter is an exact sliding window: message n is allowed only if message n-120 is at
// least a second old. A token bucket would let a full bucket plus a second of refill through.
type rateLimiter struct {
	at      [maxMessagesPerSecond]time.Time
	next    int
	dropped int // since the last quiet second
	last    time.Time
}

// allow reports whether a message arriving at now may be processed.
func (l *rateLimiter) allow(now time.Time) bool {
	if oldest := l.at[l.next]; !oldest.IsZero() && now.Sub(oldest) < time.Second {
		if now.Sub(l.last) > time.Second {
			l.dropped = 0
		}
		l.dropped++
		l.last = now
		return false
	}
	l.at[l.next] = now
	l.next = (l.next + 1) % len(l.at)
	return true
}

// abusive reports sustained flooding: another full allowance was dropped without a second's
// pause. A burst after a network stall stays well below this.
func (l *rateLimiter) abusive() bool { return l.dropped > maxMessagesPerSecond }

// tracker counts connections per IP address and lets shutdown wait for them.
type tracker struct {
	mu     sync.Mutex
	max    int
	closed bool
	perIP  map[netip.Addr]int
	wg     sync.WaitGroup
}

// acquire registers a connection. The caller must release it if status is 0; otherwise
// status is the HTTP status to refuse with.
func (t *tracker) acquire(ip netip.Addr) (status int) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.closed {
		return http.StatusServiceUnavailable
	}
	if t.perIP[ip] >= t.max {
		return http.StatusTooManyRequests
	}
	t.perIP[ip]++
	t.wg.Add(1)
	return 0
}

func (t *tracker) release(ip netip.Addr) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.perIP[ip]--; t.perIP[ip] == 0 {
		delete(t.perIP, ip)
	}
	t.wg.Done()
}

func (t *tracker) close() {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.closed = true
}

// clientIP returns the address to count a request against. X-Forwarded-For is believed only
// as far as it was written by trusted proxies: the rightmost untrusted entry wins.
func clientIP(r *http.Request, trusted []netip.Prefix) (netip.Addr, bool) {
	ap, err := netip.ParseAddrPort(r.RemoteAddr)
	if err != nil {
		return netip.Addr{}, false
	}
	ip := ap.Addr().Unmap().WithZone("")
	isTrusted := func(ip netip.Addr) bool {
		return slices.ContainsFunc(trusted, func(p netip.Prefix) bool { return p.Contains(ip) })
	}
	hops := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(hops) - 1; i >= 0 && isTrusted(ip); i-- {
		hop, err := netip.ParseAddr(strings.TrimSpace(hops[i]))
		if err != nil {
			break
		}
		ip = hop.Unmap().WithZone("")
	}
	return ip, true
}

// originAllowed applies the origin policy. The comparison is exact: scheme, host and port.
func originAllowed(r *http.Request, allowed []string, allowMissing bool) bool {
	origins := r.Header.Values("Origin")
	if len(origins) == 0 {
		return allowMissing
	}
	return len(origins) == 1 && slices.Contains(allowed, strings.ToLower(origins[0]))
}
