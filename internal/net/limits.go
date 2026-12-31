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
	perIP  map[netip.Addr]*caller
	swept  time.Time
	wg     sync.WaitGroup
}

// caller is one address. A match goes on for a while without its players, so somebody who joined and
// left without end could otherwise occupy every room there is. The allowance is ample for a house or
// a school that reconnects all at once.
type caller struct {
	open int
	paid time.Time // until when the calls so far have used up the allowance
}

const (
	callBurst = 60              // connections at once
	callEvery = time.Second / 2 // and then one in this time
)

// acquire registers a connection. The caller must release it if status is 0; otherwise
// status is the HTTP status to refuse with.
func (t *tracker) acquire(ip netip.Addr, now time.Time) (status int) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.closed {
		return http.StatusServiceUnavailable
	}
	t.sweep(now)
	c := t.perIP[ip]
	if c == nil {
		c = new(caller)
		t.perIP[ip] = c
	}
	if c.paid.Before(now) {
		c.paid = now
	}
	// Behind a proxy on this machine that does not name its clients, everybody has its address.
	if c.open >= t.max || c.paid.Sub(now) >= callBurst*callEvery && !ip.IsLoopback() {
		return http.StatusTooManyRequests
	}
	c.paid = c.paid.Add(callEvery)
	c.open++
	t.wg.Add(1)
	return 0
}

// sweep forgets, once a minute, the addresses that are back to their full allowance.
func (t *tracker) sweep(now time.Time) {
	if now.Sub(t.swept) < time.Minute {
		return
	}
	t.swept = now
	for ip, c := range t.perIP {
		if c.open == 0 && !c.paid.After(now) {
			delete(t.perIP, ip)
		}
	}
}

func (t *tracker) release(ip netip.Addr) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.perIP[ip].open--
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
		text := strings.TrimSpace(hops[i])
		hop, err := netip.ParseAddr(text)
		if err != nil {
			withPort, err := netip.ParseAddrPort(text) // some proxies add it
			if err != nil {
				break
			}
			hop = withPort.Addr()
		}
		ip = hop.Unmap().WithZone("")
	}
	return ip, true
}

// household is what connections are counted by: one IPv4 address, or the IPv6 network that a
// single customer gets, who could otherwise use any number of addresses.
func household(ip netip.Addr) netip.Addr {
	if ip.Is6() {
		if p, err := ip.Prefix(64); err == nil {
			return p.Addr()
		}
	}
	return ip
}

// originAllowed applies the origin policy. The comparison is exact: scheme, host and port.
func originAllowed(r *http.Request, allowed []string, allowMissing bool) bool {
	origins := r.Header.Values("Origin")
	if len(origins) == 0 {
		return allowMissing
	}
	return len(origins) == 1 && slices.Contains(allowed, strings.ToLower(origins[0]))
}
