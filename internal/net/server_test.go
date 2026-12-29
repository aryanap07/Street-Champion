package gamenet

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"sync"
	"testing"
	"testing/synctest"
	"time"

	"github.com/coder/websocket"

	"streetchampion/internal/match"
	"streetchampion/internal/metrics"
	"streetchampion/internal/proto"
	"streetchampion/internal/room"
	"streetchampion/internal/sim"
)

type syncBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.b.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.b.String()
}

type testServer struct {
	*Server
	m   *match.Manager
	mt  *metrics.Metrics
	log *syncBuffer
	url string
}

func newTestServer(t *testing.T, mod func(*Config)) *testServer {
	t.Helper()
	cfg := Config{AllowedOrigins: []string{"https://play.example.com"}, AllowNoOrigin: true, MaxConnsPerIP: 10}
	if mod != nil {
		mod(&cfg)
	}
	ts := &testServer{mt: new(metrics.Metrics), log: new(syncBuffer)}
	log := slog.New(slog.NewJSONHandler(ts.log, &slog.HandlerOptions{Level: slog.LevelDebug}))
	rooms := room.DefaultConfig()
	ts.m = match.NewManager(context.Background(), match.Config{MaxRooms: 10, QueueCap: 10, Room: rooms}, log, ts.mt)
	ts.Server = NewServer(cfg, rooms, ts.m, log, ts.mt)
	h := httptest.NewServer(ts.Server)
	ts.url = "ws" + strings.TrimPrefix(h.URL, "http")
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		_ = ts.m.Shutdown(ctx)
		_ = ts.Server.Shutdown(ctx)
		h.Close()
	})
	return ts
}

type testConn struct {
	*websocket.Conn
	t *testing.T
}

func (ts *testServer) dial(t *testing.T, header http.Header) (*testConn, *http.Response, error) {
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	ws, resp, err := websocket.Dial(ctx, ts.url, &websocket.DialOptions{HTTPHeader: header})
	if err != nil {
		return nil, resp, err
	}
	t.Cleanup(func() { _ = ws.CloseNow() })
	return &testConn{ws, t}, resp, nil
}

func (ts *testServer) mustDial(t *testing.T) *testConn {
	t.Helper()
	c, _, err := ts.dial(t, nil)
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func (c *testConn) send(typ websocket.MessageType, b []byte) error {
	ctx, cancel := context.WithTimeout(c.t.Context(), 5*time.Second)
	defer cancel()
	return c.Write(ctx, typ, b)
}

func (c *testConn) recv() ([]byte, error) {
	ctx, cancel := context.WithTimeout(c.t.Context(), 10*time.Second)
	defer cancel()
	_, b, err := c.Read(ctx)
	return b, err
}

func (c *testConn) hello(text string) (reply map[string]any) {
	c.t.Helper()
	if err := c.send(websocket.MessageText, []byte(text)); err != nil {
		c.t.Fatal(err)
	}
	b, err := c.recv()
	if err != nil {
		c.t.Fatal(err)
	}
	if err := json.Unmarshal(b, &reply); err != nil {
		c.t.Fatal(err)
	}
	return reply
}

const goodHello = `{"type":"hello","protocol_version":1,"character":"ossa_vane"}`

func (c *testConn) join() string {
	c.t.Helper()
	w := c.hello(goodHello)
	if w["type"] != "welcome" {
		c.t.Fatalf("not welcome: %v", w)
	}
	return w["token"].(string)
}

// waitFor reads until a message of the given type arrives.
func (c *testConn) waitFor(typ uint8) proto.ServerMessage {
	c.t.Helper()
	for {
		b, err := c.recv()
		if err != nil {
			c.t.Fatalf("waiting for %#x: %v", typ, err)
		}
		var m proto.ServerMessage
		if err := proto.DecodeServer(b, &m); err != nil {
			c.t.Fatal(err)
		}
		if m.Type == typ {
			return m
		}
	}
}

// closeStatus reads until the connection ends and returns its close code.
func (c *testConn) closeStatus() websocket.StatusCode {
	for {
		if _, err := c.recv(); err != nil {
			return websocket.CloseStatus(err)
		}
	}
}

func TestOriginPolicy(t *testing.T) {
	tests := []struct {
		name    string
		origin  []string
		missing bool // server accepts requests without an Origin
		ok      bool
	}{
		{"allowed", []string{"https://play.example.com"}, false, true},
		{"case-insensitive", []string{"https://Play.Example.com"}, false, true},
		{"other site", []string{"https://evil.example"}, true, false},
		{"other scheme", []string{"http://play.example.com"}, true, false},
		{"other port", []string{"https://play.example.com:444"}, true, false},
		{"suffix trick", []string{"https://play.example.com.evil.example"}, true, false},
		{"null", []string{"null"}, true, false},
		{"two origins", []string{"https://play.example.com", "https://evil.example"}, true, false},
		{"missing, not allowed", nil, false, false},
		{"missing, allowed", nil, true, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ts := newTestServer(t, func(c *Config) { c.AllowNoOrigin = tt.missing })
			h := http.Header{}
			for _, o := range tt.origin {
				h.Add("Origin", o)
			}
			_, resp, err := ts.dial(t, h)
			if (err == nil) != tt.ok {
				t.Fatalf("err = %v", err)
			}
			if !tt.ok && resp.StatusCode != http.StatusForbidden {
				t.Errorf("status %d", resp.StatusCode)
			}
		})
	}
	// The request's own host gets no free pass either.
	ts := newTestServer(t, nil)
	if _, _, err := ts.dial(t, http.Header{"Origin": {"http" + strings.TrimPrefix(ts.url, "ws")}}); err == nil {
		t.Error("same-host origin accepted without being on the list")
	}
}

func TestConnectionsPerIP(t *testing.T) {
	ts := newTestServer(t, nil)
	conns := make([]*testConn, 0, 10)
	for range 10 {
		conns = append(conns, ts.mustDial(t))
	}
	_, resp, err := ts.dial(t, nil)
	if err == nil || resp.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("eleventh connection: %v", err)
	}
	_ = conns[0].CloseNow()
	for deadline := time.Now().Add(5 * time.Second); ; time.Sleep(10 * time.Millisecond) {
		if _, _, err := ts.dial(t, nil); err == nil {
			break
		} else if time.Now().After(deadline) {
			t.Fatal("a closed connection still counts")
		}
	}
}

func TestClientIP(t *testing.T) {
	trusted := []netip.Prefix{netip.MustParsePrefix("10.0.0.0/8")}
	tests := []struct{ name, remote, xff, want string }{
		{"direct", "198.51.100.7:5000", "", "198.51.100.7"},
		{"spoofed header from an untrusted peer", "198.51.100.7:5000", "1.2.3.4", "198.51.100.7"},
		{"behind one proxy", "10.0.0.1:5000", "203.0.113.9", "203.0.113.9"},
		{"client-supplied prefix is ignored", "10.0.0.1:5000", "1.1.1.1, 203.0.113.9", "203.0.113.9"},
		{"behind two proxies", "10.0.0.1:5000", "203.0.113.9, 10.0.0.2", "203.0.113.9"},
		{"garbage", "10.0.0.1:5000", "nonsense", "10.0.0.1"},
		{"mapped IPv4", "[::ffff:198.51.100.7]:5000", "", "198.51.100.7"},
	}
	for _, tt := range tests {
		r := httptest.NewRequest("GET", "/ws", nil)
		r.RemoteAddr = tt.remote
		if tt.xff != "" {
			r.Header.Set("X-Forwarded-For", tt.xff)
		}
		if ip, ok := clientIP(r, trusted); !ok || ip.String() != tt.want {
			t.Errorf("%s: %v, want %s", tt.name, ip, tt.want)
		}
	}
}

func TestHandshakeRejections(t *testing.T) {
	ts := newTestServer(t, nil)
	for _, tt := range []struct{ name, hello, code string }{
		{"version", `{"type":"hello","protocol_version":99,"character":"ossa_vane"}`, "bad_version"},
		{"character", `{"type":"hello","protocol_version":1,"character":"nobody"}`, "unknown_character"},
		{"token", `{"type":"hello","protocol_version":1,"token":"AAAA"}`, "bad_token"},
		{"data", `{"type":"hello","protocol_version":1,"character":"ossa_vane","data_hash":"0"}`, "bad_data"},
		{"garbage", `]`, "malformed"},
	} {
		c := ts.mustDial(t)
		if e := c.hello(tt.hello); e["type"] != "error" || e["code"] != tt.code || e["protocol_version"] != 1.0 {
			t.Errorf("%s: %v", tt.name, e)
		}
		if st := c.closeStatus(); st != websocket.StatusPolicyViolation {
			t.Errorf("%s: closed with %v", tt.name, st)
		}
	}
	c := ts.mustDial(t)
	if err := c.send(websocket.MessageBinary, []byte(goodHello)); err != nil {
		t.Fatal(err)
	}
	if b, err := c.recv(); err != nil || !strings.Contains(string(b), "malformed") {
		t.Errorf("binary hello: %s %v", b, err)
	}
}

func TestInvalidMessagesGetErrorsThenDisconnect(t *testing.T) {
	ts := newTestServer(t, nil)
	c := ts.mustDial(t)
	c.join()
	input := proto.AppendInput(nil, 5, sim.Input{})
	with := func(i int, v byte) []byte {
		b := bytes.Clone(input)
		b[i] = v
		return b
	}
	bad := []struct {
		b    []byte
		code uint16
	}{
		{with(0, 9), proto.CodeBadVersion},
		{with(1, 0x55), proto.CodeUnknownType},
		{with(1, proto.TypeFullState), proto.CodeUnknownType}, // clients cannot send state
		{with(7, 99), proto.CodeUnknownMove},
		{input[:5], proto.CodeMalformed},
	}
	for i := range maxViolations {
		tt := bad[i%len(bad)]
		if err := c.send(websocket.MessageBinary, tt.b); err != nil {
			t.Fatal(err)
		}
		if m := c.waitFor(proto.TypeError); m.Code != tt.code {
			t.Errorf("message %d: code %d, want %d", i, m.Code, tt.code)
		}
	}
	if st := c.closeStatus(); st != websocket.StatusPolicyViolation {
		t.Errorf("closed with %v", st)
	}
	if n := ts.mt.Dropped[metrics.DropInvalid].Load(); n != maxViolations {
		t.Errorf("%d invalid messages counted", n)
	}
}

func TestMessageSizeLimit(t *testing.T) {
	ts := newTestServer(t, nil)
	c := ts.mustDial(t)
	c.join()
	// Exactly 4 KB is read (and found malformed); one byte more ends the connection.
	if err := c.send(websocket.MessageBinary, append([]byte{proto.Version, proto.TypeInput}, make([]byte, proto.MaxMessageSize-2)...)); err != nil {
		t.Fatal(err)
	}
	if m := c.waitFor(proto.TypeError); m.Code != proto.CodeMalformed {
		t.Errorf("code %d", m.Code)
	}
	if err := c.send(websocket.MessageBinary, make([]byte, proto.MaxMessageSize+1)); err != nil {
		t.Fatal(err)
	}
	if st := c.closeStatus(); st != websocket.StatusMessageTooBig {
		t.Errorf("closed with %v", st)
	}
}

func TestRateLimiter(t *testing.T) {
	var l rateLimiter
	now := time.Unix(1000, 0)
	allowed := 0
	for i := range 300 { // 300 messages within 0.9 s
		if l.allow(now.Add(time.Duration(i) * 3 * time.Millisecond)) {
			allowed++
		}
	}
	if allowed != 120 {
		t.Errorf("%d messages allowed within one second", allowed)
	}
	if !l.abusive() {
		t.Error("180 dropped messages are not abusive")
	}
	// No span of one second may ever contain more than 120, whatever the pattern.
	l = rateLimiter{}
	var times []time.Time
	for i := range 5000 {
		at := now.Add(time.Duration(i*i%7919) * time.Microsecond).Add(time.Duration(i) * time.Millisecond)
		if len(times) > 0 && at.Before(times[len(times)-1]) {
			continue
		}
		if l.allow(at) {
			times = append(times, at)
		}
	}
	for i := 120; i < len(times); i++ {
		if times[i].Sub(times[i-120]) < time.Second {
			t.Fatalf("121 messages within %v", times[i].Sub(times[i-120]))
		}
	}
	// The reference client's rate is always fine.
	l = rateLimiter{}
	for i := range 1000 {
		if !l.allow(now.Add(time.Duration(i) * time.Second / 75)) {
			t.Fatal("75 messages per second were limited")
		}
	}
}

// flood sends 2000 copies of a message as fast as it can.
func (c *testConn) flood(msg []byte) {
	for range 2000 {
		if c.send(websocket.MessageBinary, msg) != nil {
			return
		}
	}
}

// Inputs from a queued player get no reply, so only the rate limit can end this flood, and
// the no-room counter shows exactly how many messages got past it.
func TestFloodIsLimitedAndDisconnected(t *testing.T) {
	ts := newTestServer(t, nil)
	c := ts.mustDial(t)
	c.join()
	begin := time.Now()
	go c.flood(proto.AppendInput(nil, 5, sim.Input{}))
	if st := c.closeStatus(); st != websocket.StatusPolicyViolation {
		t.Errorf("closed with %v", st)
	}
	processed := ts.mt.Dropped[metrics.DropNoRoom].Load()
	limit := maxMessagesPerSecond * (1 + uint64(time.Since(begin)/time.Second))
	if processed < maxMessagesPerSecond || processed > limit {
		t.Errorf("%d messages processed, limit %d", processed, limit)
	}
	if dropped := ts.mt.Dropped[metrics.DropRateLimit].Load(); dropped <= maxMessagesPerSecond {
		t.Errorf("disconnected after only %d dropped messages", dropped)
	}
}

// Every ping queues a pong, so a ping flood may also fill the client's send queue. Either
// limit may act first, but one of them must end the connection.
func TestPingFloodIsDisconnected(t *testing.T) {
	ts := newTestServer(t, nil)
	c := ts.mustDial(t)
	c.join()
	go c.flood(proto.AppendPing(nil, 1, 1))
	c.closeStatus() // returns once the connection has ended
	if ts.mt.Dropped[metrics.DropRateLimit].Load() <= maxMessagesPerSecond && ts.mt.Dropped[metrics.DropQueueFull].Load() == 0 {
		t.Error("the connection ended without reaching a limit")
	}
}

// A client that never reads fills its queue and is dropped, while its opponent plays on.
func TestSendQueueOverflow(t *testing.T) {
	c := &conn{log: slog.New(slog.NewTextHandler(io.Discard, nil)), metrics: new(metrics.Metrics),
		out: make(chan *proto.Buf, sendQueue), closing: make(chan closeRequest, 1)}
	cancelled := false
	c.cancel = func() { cancelled = true }
	for i := range sendQueue {
		if !c.Send(proto.GetBuf()) {
			t.Fatalf("message %d of %d refused", i+1, sendQueue)
		}
	}
	if cancelled || c.Send(proto.GetBuf()) || !cancelled || c.Send(proto.GetBuf()) {
		t.Error("message 65 did not disconnect the client")
	}
	if n := c.metrics.Dropped[metrics.DropQueueFull].Load(); n != 1 {
		t.Errorf("%d drops counted", n)
	}
}

func TestReattachAndLogsHoldNoTokens(t *testing.T) {
	ts := newTestServer(t, nil)
	a, b := ts.mustDial(t), ts.mustDial(t)
	tokenA, tokenB := a.join(), b.join()
	if ms := a.waitFor(proto.TypeMatchStart).MatchStart; ms.Resumed {
		t.Error("a fresh match claims to be resumed")
	}
	a.waitFor(proto.TypeSnapshot)
	_ = a.CloseNow()
	if m := b.waitFor(proto.TypeNotice); m.Code != uint16(proto.NoticePeerLeft) {
		t.Errorf("notice %d", m.Code)
	}
	a2 := ts.mustDial(t)
	w := a2.hello(`{"type":"hello","protocol_version":1,"token":"` + tokenA + `"}`)
	if w["type"] != "welcome" || w["token"] != tokenA {
		t.Fatalf("reattach: %v", w["code"])
	}
	if ms := a2.waitFor(proto.TypeMatchStart).MatchStart; !ms.Resumed || ms.Frame == 0 {
		t.Errorf("resumed match start: %+v", ms)
	}
	a2.waitFor(proto.TypeSnapshot)
	// Taking the seat again closes the connection that holds it.
	a3 := ts.mustDial(t)
	a3.hello(`{"type":"hello","protocol_version":1,"token":"` + tokenA + `"}`)
	if st := a2.closeStatus(); st != StatusReplaced {
		t.Errorf("replaced connection closed with %v", st)
	}

	begin := time.Now()
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	ts.Refuse()
	go func() { _ = ts.m.Shutdown(ctx) }()
	if m := b.waitFor(proto.TypeMatchEnd); m.Reason != proto.EndShutdown {
		t.Errorf("match end reason %d", m.Reason)
	}
	if st := b.closeStatus(); st != websocket.StatusGoingAway {
		t.Errorf("closed with %v", st)
	}
	_ = a3.CloseNow()
	if err := ts.Server.Shutdown(ctx); err != nil || time.Since(begin) > 3*time.Second {
		t.Errorf("shutdown took %v: %v", time.Since(begin), err)
	}
	if _, resp, err := ts.dial(t, nil); err == nil || resp.StatusCode != http.StatusServiceUnavailable {
		t.Errorf("connection accepted after shutdown: %v", err)
	}
	logs := ts.log.String()
	if !strings.Contains(logs, "player_id") || !strings.Contains(logs, "room_id") || !strings.Contains(logs, `"frame"`) {
		t.Error("logs lack context")
	}
	for _, token := range []string{tokenA, tokenB} {
		if strings.Contains(logs, token) {
			t.Error("a session token was logged")
		}
	}
}

func TestPanicInConnectionIsContained(t *testing.T) {
	log := new(syncBuffer)
	c := &conn{log: slog.New(slog.NewTextHandler(log, nil)), metrics: new(metrics.Metrics)}
	cancelled := false
	c.cancel = func() { cancelled = true }
	func() {
		defer c.recoverPanic("test")
		panic("boom")
	}()
	if !cancelled || c.metrics.Panics.Load() != 1 || !strings.Contains(log.String(), "boom") {
		t.Error("panic not contained, counted and logged")
	}
}

// The writer drops a peer that has gone silent. ws stays unused because nothing is written.
func TestSilentClientIsDropped(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx, cancel := context.WithCancel(t.Context())
		c := &conn{log: slog.New(slog.NewTextHandler(io.Discard, nil)), metrics: new(metrics.Metrics), cancel: cancel,
			out: make(chan *proto.Buf, sendQueue), closing: make(chan closeRequest, 1)}
		begin := time.Now()
		c.heard.Store(begin.UnixNano())
		go c.write(ctx)
		<-ctx.Done()
		if d := time.Since(begin); d < idleTimeout || d > 2*idleTimeout {
			t.Errorf("dropped after %v", d)
		}
		if c.Send(proto.GetBuf()) {
			t.Error("a dropped connection still accepts messages")
		}
	})
}
