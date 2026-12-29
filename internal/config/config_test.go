package config

import (
	"strings"
	"testing"
)

func load(kv ...string) (Config, error) {
	env := map[string]string{}
	for i := 0; i < len(kv); i += 2 {
		env["DUEL_"+kv[i]] = kv[i+1]
	}
	return Load(func(k string) string { return env[k] })
}

func TestDefaults(t *testing.T) {
	c, err := load("ALLOW_NO_ORIGIN", "true")
	if err != nil {
		t.Fatal(err)
	}
	if c.MaxConnsPerIP != 10 || c.QueueCap != 1000 || c.InputDelay != 3 || c.PprofEnabled || !Loopback(c.AdminAddr) {
		t.Errorf("defaults: %+v", c)
	}
}

func TestValidation(t *testing.T) {
	ok := []string{"ALLOW_NO_ORIGIN", "true"}
	tests := []struct {
		name string
		env  []string
		want string // "" means valid
	}{
		{"origins", []string{"ALLOWED_ORIGINS", "https://Play.example.com, http://localhost:3000"}, ""},
		{"nobody could connect", nil, "ALLOWED_ORIGINS"},
		{"origin with a path", []string{"ALLOWED_ORIGINS", "https://a.example/x"}, "ALLOWED_ORIGINS"},
		{"wildcard origin", []string{"ALLOWED_ORIGINS", "*"}, "ALLOWED_ORIGINS"},
		{"production without TLS", append(ok, "ENV", "production"), "TLS"},
		{"production with TLS", append(ok, "ENV", "production", "TLS_CERT", "c", "TLS_KEY", "k"), ""},
		{"production behind a proxy", append(ok, "ENV", "production", "TLS_UPSTREAM", "true"), ""},
		{"certificate without key", append(ok, "TLS_CERT", "c"), "TLS_CERT"},
		{"per-IP limit cannot be raised", append(ok, "MAX_CONNS_PER_IP", "11"), "MAX_CONNS_PER_IP"},
		{"queue cap cannot be raised", append(ok, "QUEUE_CAP", "1001"), "QUEUE_CAP"},
		{"bad number", append(ok, "MAX_ROOMS", "many"), "MAX_ROOMS"},
		{"bad boolean", append(ok, "PPROF", "perhaps"), "PPROF"},
		{"local pprof", append(ok, "PPROF", "true"), ""},
		{"public pprof", append(ok, "PPROF", "true", "ADMIN_ADDR", ":9090"), "PPROF"},
		{"public pprof with a token", append(ok, "PPROF", "true", "ADMIN_ADDR", ":9090", "ADMIN_TOKEN", "0123456789abcdef"), ""},
		{"short token", append(ok, "ADMIN_TOKEN", "x"), "ADMIN_TOKEN"},
		{"bad proxy", append(ok, "TRUSTED_PROXIES", "10.0.0.1"), "TRUSTED_PROXIES"},
		{"bad address", append(ok, "ADDR", "8080"), "ADDR"},
		{"bad level", append(ok, "LOG_LEVEL", "loud"), "LOG_LEVEL"},
		{"bad environment", append(ok, "ENV", "prod"), "ENV"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := load(tt.env...)
			if tt.want == "" && err != nil || tt.want != "" && (err == nil || !strings.Contains(err.Error(), tt.want)) {
				t.Errorf("err = %v, want mention of %q", err, tt.want)
			}
		})
	}
	if _, err := load("MAX_ROOMS", "0", "INPUT_DELAY", "99"); err == nil || !strings.Contains(err.Error(), "MAX_ROOMS") || !strings.Contains(err.Error(), "INPUT_DELAY") {
		t.Errorf("not all problems reported: %v", err)
	}
}
