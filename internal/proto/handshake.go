package proto

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
)

// Handshake message types.
const (
	HelloType   = "hello"
	WelcomeType = "welcome"
	ErrorType   = "error"
)

// Hello is the first message a client sends, as JSON text. It sets either Character, to
// queue for a match, or Token, to reattach to one.
type Hello struct {
	Type            string `json:"type"`
	ProtocolVersion int    `json:"protocol_version"`
	Character       string `json:"character,omitempty"`
	Token           string `json:"token,omitempty"`
	DataHash        string `json:"data_hash,omitempty"` // optional; must match the server's if present
	// Name is shown to the opponent; it may be empty. Clients that leave it out do not know the
	// Names message and are not sent one. It is ignored with a Token.
	Name *string `json:"name,omitempty"`
	// Room is a code that friends share: only players with the same one meet. Empty means anyone.
	// It is ignored with a Token.
	Room string `json:"room,omitempty"`
	// Lobby says that the client knows the Lobby and Begin messages. With a Room, up to four such
	// players then gather until the host starts. Without it, a room starts with its second player.
	Lobby bool `json:"lobby,omitempty"`
}

// Welcome accepts a client. Token is a secret: never log this struct.
type Welcome struct {
	Type            string `json:"type"`
	ProtocolVersion int    `json:"protocol_version"`
	Token           string `json:"token"`
	PlayerID        string `json:"player_id"`
	ServerFrame     uint32 `json:"server_frame"` // 0 while queued; MatchStart repeats it
	TickIntervalNS  int64  `json:"tick_interval_ns"`
	InputDelay      int    `json:"input_delay"`
	DataHash        string `json:"data_hash"`
}

// HandshakeError rejects a client. The connection closes afterwards.
type HandshakeError struct {
	Type            string `json:"type"`
	ProtocolVersion int    `json:"protocol_version"`
	Code            string `json:"code"`
	Message         string `json:"message"`
}

func (e *HandshakeError) Error() string { return "handshake: " + e.Code + ": " + e.Message }

// Reject builds a handshake error.
func Reject(code, format string, args ...any) *HandshakeError {
	return &HandshakeError{ErrorType, int(Version), code, fmt.Sprintf(format, args...)}
}

// DecodeHello parses the client's first message. The version is checked before anything
// else, so a client from the future learns which version to use even if its hello has
// fields unknown here.
func DecodeHello(b []byte) (Hello, *HandshakeError) {
	var h Hello
	if len(b) > MaxMessageSize {
		return h, Reject("malformed", "hello is too large")
	}
	var v struct {
		ProtocolVersion *int `json:"protocol_version"`
	}
	if err := json.Unmarshal(b, &v); err != nil || v.ProtocolVersion == nil {
		return h, Reject("malformed", "expected a JSON hello with a protocol_version")
	}
	if *v.ProtocolVersion != int(Version) {
		return h, Reject("bad_version", "protocol version %d is not supported, use %d", *v.ProtocolVersion, Version)
	}
	d := json.NewDecoder(bytes.NewReader(b))
	d.DisallowUnknownFields()
	if err := d.Decode(&h); err != nil {
		return h, Reject("malformed", "hello has an unknown or invalid field")
	}
	if _, err := d.Token(); !errors.Is(err, io.EOF) || h.Type != HelloType {
		return h, Reject("malformed", "expected a single hello object")
	}
	if (h.Character == "") == (h.Token == "") {
		return h, Reject("malformed", "set exactly one of character and token")
	}
	if h.Name != nil && !ValidName(*h.Name) {
		return h, Reject("bad_name", "a name has at most %d letters, digits, spaces and - . '", MaxName)
	}
	if h.Room != "" && !ValidRoom(h.Room) {
		return h, Reject("bad_room", "a room code has %d letters or digits of %s", RoomSize, RoomAlphabet)
	}
	return h, nil
}

// Room codes. Without vowels they spell no words, and 2, 5, 6 and 8 are missing because
// they look like Z, S, G and B.
const (
	RoomSize     = 4
	RoomAlphabet = "BCDFGHJKLMNPQRSTVWXZ3479"
)

// ValidRoom reports whether s is a room code.
func ValidRoom(s string) bool {
	return len(s) == RoomSize && strings.Trim(s, RoomAlphabet) == ""
}

// ValidName reports whether a player may be called s. Other players see it, so only characters
// that the game can draw are allowed, and no spaces that could not be seen.
func ValidName(s string) bool {
	if len(s) > MaxName {
		return false
	}
	for i := range len(s) {
		switch c := s[i]; {
		case 'A' <= c && c <= 'Z', '0' <= c && c <= '9', c == '-', c == '.', c == '\'':
		case c == ' ' && i > 0 && i < len(s)-1 && s[i-1] != ' ':
		default:
			return false
		}
	}
	return true
}
