package main

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestPages(t *testing.T) {
	dir, script := t.TempDir(), strings.Repeat("let a = 1;\n", 200)
	for name, text := range map[string]string{"index.html": "<p>hi</p>", "js/main.js": script, "sim.wasm": "\x00asm", "sim.wasm.br": "tiny", "test/x.js": "1", ".build/server": "1"} {
		file := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(file), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte(text), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	p := newPages(dir)
	if r := httptest.NewRecorder(); true { // before the small copies are ready
		q := httptest.NewRequest(http.MethodGet, "/js/main.js", nil)
		q.Header.Set("Accept-Encoding", "gzip")
		p.ServeHTTP(r, q)
		if r.Body.String() != script || r.Header().Get("Content-Encoding") != "" {
			t.Error("a file cannot be had before it is compressed")
		}
	}
	p.compress()
	get := func(path string, header ...string) *http.Response {
		r := httptest.NewRequest(http.MethodGet, path, nil)
		for i := 0; i < len(header); i += 2 {
			r.Header.Set(header[i], header[i+1])
		}
		w := httptest.NewRecorder()
		p.ServeHTTP(w, r)
		return w.Result()
	}
	if r := get("/"); r.StatusCode != 200 || !strings.HasPrefix(r.Header.Get("Content-Type"), "text/html") {
		t.Errorf("index: %d %s", r.StatusCode, r.Header.Get("Content-Type"))
	}
	if r := get("/sim.wasm"); r.Header.Get("Content-Type") != "application/wasm" { // or it cannot be started while it loads
		t.Errorf("wasm type %s", r.Header.Get("Content-Type"))
	}
	plain, small := get("/js/main.js"), get("/js/main.js", "Accept-Encoding", "gzip, br")
	if b, _ := io.ReadAll(plain.Body); string(b) != script || plain.Header.Get("Content-Encoding") != "" {
		t.Error("uncompressed file differs")
	}
	for accepted, want := range map[string]string{"gzip, deflate, br": "br", "br;q=0.5": "br", "br;q=0, gzip": "", "gzip": "", "brotli": ""} {
		if r := get("/sim.wasm", "Accept-Encoding", accepted); r.Header.Get("Content-Encoding") != want {
			t.Errorf("%q gets %q", accepted, r.Header.Get("Content-Encoding"))
		}
	}
	z, err := gzip.NewReader(small.Body)
	if err != nil {
		t.Fatal(err)
	}
	if b, _ := io.ReadAll(z); string(b) != script {
		t.Error("compressed file differs")
	}
	if r := get("/js/main.js", "Accept-Encoding", "gzip", "If-None-Match", small.Header.Get("ETag")); r.StatusCode != http.StatusNotModified {
		t.Errorf("an unchanged file is sent again: %d", r.StatusCode)
	}
	for _, path := range []string{"/js", "/js/", "/nothing", "/sim.wasm.br", "/test/x.js", "/.build/server", "/../go.mod", "/js/../../go.mod"} {
		if r := get(path); r.StatusCode != 404 {
			t.Errorf("%s: %d", path, r.StatusCode)
		}
	}
	other := t.TempDir() // somebody else's pages on this computer
	if err := os.WriteFile(filepath.Join(other, "index.html"), []byte("private"), 0o600); err != nil {
		t.Fatal(err)
	}
	if len(newPages(other)) != 0 {
		t.Error("foreign files are served")
	}
	r := httptest.NewRecorder()
	newPages(filepath.Join(dir, "missing")).ServeHTTP(r, httptest.NewRequest(http.MethodGet, "/", nil))
	if r.Code != 404 {
		t.Errorf("without pages: %d", r.Code)
	}
}

// The time limit of a page must not end later answers on the same connection.
func TestPageTimeLimitEndsWithThePage(t *testing.T) {
	defer func(d time.Duration) { pageTimeout = d }(pageTimeout)
	pageTimeout = 50 * time.Millisecond
	mux := http.NewServeMux()
	mux.Handle("GET /", pages{"/": &page{kind: "text/plain", plain: []byte("page")}})
	mux.HandleFunc("GET /healthz", healthz)
	s := httptest.NewServer(mux)
	defer s.Close()
	for _, path := range []string{"/", "/healthz"} {
		r, err := s.Client().Get(s.URL + path)
		if err != nil {
			t.Fatalf("%s: %v", path, err)
		}
		if _, err := io.Copy(io.Discard, r.Body); err != nil {
			t.Fatal(err)
		}
		_ = r.Body.Close()
		time.Sleep(100 * time.Millisecond)
	}
}
