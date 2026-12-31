package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"io/fs"
	"mime"
	"net/http"
	"os"
	"path"
	"strings"
	"sync/atomic"
	"time"
)

// pages serves the game page from memory, compressed: sim.wasm alone shrinks from 4.5 MB to 0.9.
// Browsers keep the files but ask each time whether they changed, so after an update nobody plays
// with a mixture of old and new ones. Only within one start of the game, when workers want the same
// scripts as the page, they need not ask again.
type pages map[string]*page

// pageTimeout is a variable for the test only.
var pageTimeout = 3 * time.Minute // enough for the largest file at 60 kbit/s

type page struct {
	kind, etag string
	plain      []byte
	small      atomic.Pointer[[]byte] // compressed, or nil: not yet, or because it does not help
	tiny       []byte                 // compressed with Brotli beforehand by web/build.sh, or nil
}

// extra is what lies in web/ but is not part of the game.
var extra = map[string]bool{"bin": true, "docs": true, "test": true}

func newPages(dir string) pages {
	p := make(pages)
	root := os.DirFS(dir)
	// The directory is missing when only the game server is wanted; every page is then not found.
	// One without the game in it belongs to something else on this computer and is left alone.
	if _, err := fs.Stat(root, "sim.wasm"); err != nil {
		return p
	}
	_ = fs.WalkDir(root, ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if extra[name] || name != "." && strings.HasPrefix(name, ".") {
				return fs.SkipDir
			}
			return nil
		}
		if path.Ext(name) == ".br" {
			return nil
		}
		b, err := fs.ReadFile(root, name)
		if err != nil {
			return err
		}
		sum := sha256.Sum256(b)
		f := &page{kind: kindOf(name), etag: hex.EncodeToString(sum[:8]), plain: b}
		f.tiny, _ = fs.ReadFile(root, name+".br")
		p["/"+name] = f
		return nil
	})
	if index, ok := p["/index.html"]; ok {
		p["/"] = index
	}
	return p
}

// compress makes the small copies. It may go on while the pages are served, so that a slow computer
// need not finish it before the first player can connect.
func (p pages) compress() {
	for _, f := range p {
		var z bytes.Buffer
		w, _ := gzip.NewWriterLevel(&z, gzip.BestCompression) // the level is valid
		_, _ = w.Write(f.plain)                               // a buffer takes everything
		_ = w.Close()
		if z.Len() < len(f.plain)*9/10 {
			b := z.Bytes()
			f.small.Store(&b)
		}
	}
}

// kindOf does not rely on the system's list of types, which an empty image lacks.
func kindOf(name string) string {
	switch path.Ext(name) {
	case ".js":
		return "text/javascript; charset=utf-8"
	case ".wasm":
		return "application/wasm"
	}
	if t := mime.TypeByExtension(path.Ext(name)); t != "" {
		return t
	}
	return "application/octet-stream"
}

// accepts reports whether an Accept-Encoding header names a coding without refusing it.
func accepts(header, coding string) bool {
	for part := range strings.SplitSeq(header, ",") {
		name, q, _ := strings.Cut(strings.TrimSpace(part), ";")
		if strings.TrimSpace(name) == coding {
			return strings.Trim(q, " q=0.") != "" || q == ""
		}
	}
	return false
}

func (p pages) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f, ok := p[r.URL.Path]
	if !ok {
		http.NotFound(w, r)
		return
	}
	h := w.Header()
	h.Set("Content-Type", f.kind)
	h.Set("Cache-Control", "no-cache")
	if strings.HasPrefix(f.kind, "text/javascript") {
		h.Set("Cache-Control", "max-age=20, must-revalidate")
	}
	h.Set("Vary", "Accept-Encoding")
	h.Set("X-Content-Type-Options", "nosniff")
	body, etag := f.plain, f.etag
	switch accepted := r.Header.Get("Accept-Encoding"); {
	case f.tiny != nil && accepts(accepted, "br"):
		h.Set("Content-Encoding", "br")
		body, etag = f.tiny, etag+"-br"
	case accepts(accepted, "gzip"):
		if small := f.small.Load(); small != nil {
			h.Set("Content-Encoding", "gzip")
			body, etag = *small, etag+"-gz"
		}
	}
	h.Set("ETag", `"`+etag+`"`)
	// Whoever reads too slowly must not keep the connection forever. The limit is lifted again
	// because a proxy uses the connection for other requests afterwards.
	c := http.NewResponseController(w)
	_ = c.SetWriteDeadline(time.Now().Add(pageTimeout))
	defer func() { _ = c.SetWriteDeadline(time.Time{}) }()
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(body))
}
