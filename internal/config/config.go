// Package config reads the server configuration from environment variables and validates
// all of it before anything starts.
package config

import (
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/netip"
	"net/url"
	"strconv"
	"strings"
)

// Config is the validated configuration. Load reads each field from a DUEL_ variable.
type Config struct {
	Production     bool
	Addr           string
	AdminAddr      string
	TLSCert        string
	TLSKey         string
	AllowedOrigins []string
	AllowNoOrigin  bool
	TrustedProxies []netip.Prefix
	MaxRooms       int
	MaxConnsPerIP  int
	QueueCap       int
	InputDelay     int
	PprofEnabled   bool
	AdminToken     string // secret: never log
	LogLevel       slog.Level
}

// Hard limits. The default for connections per address leaves space for a house, a school or a phone
// network behind one address, while one of them alone can never fill the server.
const (
	maxConnsPerIP = 256
	connsPerIP    = 32
	maxQueueCap   = 1000
	minAdminToken = 16
)

// Names for DUEL_TRUSTED_PROXIES.
var proxyGroups = map[string][]string{
	"none": nil,
	// Where the proxy of a hosting company or of a container network connects from. Players from
	// the internet cannot have such an address.
	"private": {"127.0.0.0/8", "::1/128", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "100.64.0.0/10", "fc00::/7"},
	// https://www.cloudflare.com/ips/
	"cloudflare": {
		"173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18", "108.162.192.0/18",
		"190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
		"104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22", "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32",
		"2405:b500::/32", "2405:8100::/32", "2a06:98c0::/29", "2c0f:f248::/32",
	},
}

// Load reads the configuration through getenv, normally os.Getenv. It reports every problem
// it finds, not just the first.
func Load(getenv func(string) string) (Config, error) {
	var errs []error
	fail := func(name, format string, args ...any) {
		errs = append(errs, fmt.Errorf("DUEL_%s: %s", name, fmt.Sprintf(format, args...)))
	}
	str := func(name, def string) string {
		if v := strings.TrimSpace(getenv("DUEL_" + name)); v != "" {
			return v
		}
		return def
	}
	number := func(name string, def, lo, hi int) int {
		n, err := strconv.Atoi(str(name, strconv.Itoa(def)))
		if err != nil || n < lo || n > hi {
			fail(name, "must be a number from %d to %d", lo, hi)
		}
		return n
	}
	boolean := func(name string) bool {
		b, err := strconv.ParseBool(str(name, "false"))
		if err != nil {
			fail(name, "must be true or false")
		}
		return b
	}
	list := func(name string) (out []string) {
		for v := range strings.SplitSeq(str(name, ""), ",") {
			if v = strings.TrimSpace(v); v != "" {
				out = append(out, v)
			}
		}
		return out
	}

	port := strings.TrimSpace(getenv("PORT")) // how many hosting companies tell where to listen
	if port == "" {
		port = "8080"
	} else if n, err := strconv.Atoi(port); err != nil || n < 1 || n > 65535 {
		errs = append(errs, errors.New("PORT: must be a number from 1 to 65535"))
	}

	c := Config{
		Addr:          str("ADDR", ":"+port),
		AdminAddr:     str("ADMIN_ADDR", "127.0.0.1:9090"),
		TLSCert:       str("TLS_CERT", ""),
		TLSKey:        str("TLS_KEY", ""),
		AllowNoOrigin: boolean("ALLOW_NO_ORIGIN"),
		MaxRooms:      number("MAX_ROOMS", 500, 1, 100000),
		MaxConnsPerIP: number("MAX_CONNS_PER_IP", connsPerIP, 1, maxConnsPerIP),
		QueueCap:      number("QUEUE_CAP", maxQueueCap, 2, maxQueueCap),
		InputDelay:    number("INPUT_DELAY", 3, 0, 10),
		PprofEnabled:  boolean("PPROF"),
		AdminToken:    str("ADMIN_TOKEN", ""),
	}

	switch env := str("ENV", "development"); env {
	case "development":
	case "production":
		c.Production = true
	default:
		fail("ENV", "must be development or production, not %q", env)
	}
	if (c.TLSCert == "") != (c.TLSKey == "") {
		fail("TLS_CERT", "set both TLS_CERT and TLS_KEY, or neither")
	}
	if upstream := boolean("TLS_UPSTREAM"); c.Production && c.TLSCert == "" && !upstream {
		fail("TLS_CERT", "production needs TLS: set TLS_CERT and TLS_KEY, or TLS_UPSTREAM=true behind a TLS-terminating proxy")
	}
	for _, o := range list("ALLOWED_ORIGINS") {
		o = strings.TrimSuffix(o, "/") // as copied from the address bar
		u, err := url.Parse(strings.ToLower(o))
		if err != nil || u.Scheme != "http" && u.Scheme != "https" || u.Host == "" || u.Scheme+"://"+u.Host != strings.ToLower(o) {
			fail("ALLOWED_ORIGINS", "%q is not an origin such as https://play.example.com", o)
			continue
		}
		c.AllowedOrigins = append(c.AllowedOrigins, u.String())
	}
	if len(c.AllowedOrigins) == 0 && !c.AllowNoOrigin {
		fail("ALLOWED_ORIGINS", "empty while ALLOW_NO_ORIGIN is false: no client could connect")
	}
	// Behind an unknown proxy all players would share one address and its limit.
	proxies := list("TRUSTED_PROXIES")
	if proxies == nil {
		proxies = []string{"private"}
	}
	for _, p := range proxies {
		group, ok := proxyGroups[strings.ToLower(p)]
		if !ok {
			group = []string{p}
		}
		for _, p := range group {
			prefix, err := netip.ParsePrefix(p)
			if err != nil {
				fail("TRUSTED_PROXIES", "%q is not a CIDR prefix, private, cloudflare or none", p)
				continue
			}
			c.TrustedProxies = append(c.TrustedProxies, prefix)
		}
	}
	for name, addr := range map[string]string{"ADDR": c.Addr, "ADMIN_ADDR": c.AdminAddr} {
		if _, _, err := net.SplitHostPort(addr); err != nil {
			fail(name, "%q is not host:port", addr)
		}
	}
	if c.AdminToken != "" && len(c.AdminToken) < minAdminToken {
		fail("ADMIN_TOKEN", "must have at least %d characters", minAdminToken)
	}
	if c.PprofEnabled && !Loopback(c.AdminAddr) && c.AdminToken == "" {
		fail("PPROF", "needs a loopback ADMIN_ADDR or an ADMIN_TOKEN")
	}
	if err := c.LogLevel.UnmarshalText([]byte(str("LOG_LEVEL", "info"))); err != nil {
		fail("LOG_LEVEL", "must be debug, info, warn or error")
	}
	return c, errors.Join(errs...)
}

// Loopback reports whether a listen address is reachable only from this machine.
func Loopback(addr string) bool {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		return false
	}
	ip, err := netip.ParseAddr(host)
	return host == "localhost" || err == nil && ip.IsLoopback()
}
