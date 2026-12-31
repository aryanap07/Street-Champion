// Package proto defines the wire protocol: a JSON handshake followed by versioned,
// fixed-layout, little-endian binary messages.
package proto

import (
	"encoding/binary"
	"errors"

	"streetchampion/internal/sim"
)

const (
	// Version is the only protocol version this build speaks.
	Version uint8 = 1
	// MaxMessageSize is the largest message either side may send, in bytes.
	MaxMessageSize = 4096
	// MaxReport is the most checksums one report may carry.
	MaxReport = 32
	// History is how many frames of applied inputs a snapshot carries, the current one included.
	History = 8
	// MaxErrorText is the longest error text in bytes.
	MaxErrorText = 200
	// MaxName is the longest player name in bytes.
	MaxName = 12

	headerSize       = 2
	snapshotHeadSize = headerSize + 4 + 8 + 1
	stateHeadSize    = headerSize + 1 + 8

	inputSize      = headerSize + 6
	reportMinSize  = headerSize + 5
	pingSize       = headerSize + 12
	matchStartSize = headerSize + 4 + 8 + 4 + 4 + 1 + 8
	pongSize       = headerSize + 16
	errorMinSize   = headerSize + 3
	matchEndSize   = headerSize + 14
	noticeSize     = headerSize + 2
	lobbyMinSize   = headerSize + 4
)

// Message types. The high bit marks messages from the server.
const (
	TypeInput          uint8 = 0x01
	TypeChecksumReport uint8 = 0x02
	TypePing           uint8 = 0x03
	TypeBegin          uint8 = 0x04 // the host of a lobby starts the match

	TypeMatchStart uint8 = 0x81
	TypeSnapshot   uint8 = 0x82
	TypeFullState  uint8 = 0x83
	TypePong       uint8 = 0x84
	TypeError      uint8 = 0x85
	TypeMatchEnd   uint8 = 0x86
	TypeNotice     uint8 = 0x87
	TypeNames      uint8 = 0x88
	TypeLobby      uint8 = 0x89
)

// Where an applied input came from.
const (
	SourceReal      uint8 = iota
	SourcePredicted       // the last input, repeated
	SourceNeutral         // missing for longer than the prediction limit
	sourceCount
)

// Reasons for a full state.
const (
	FullPeriodic uint8 = iota
	FullResync         // answer to a desync
	FullAttach         // start of the match, or reattachment
	fullReasonCount
)

// Reasons for the end of a match.
const (
	EndFinished uint8 = iota
	EndShutdown
	EndInternalError
	endReasonCount
)

// Notice codes.
const (
	NoticePeerLeft uint8 = iota
	NoticePeerReturned
	noticeCount
)

// Error codes.
const (
	CodeBadVersion uint16 = iota + 1
	CodeUnknownType
	CodeMalformed
	CodeUnknownMove
	CodeQueueFull
	CodeShutdown
	CodeInternal
)

// Decoding errors.
var (
	ErrVersion     = errors.New("unsupported protocol version")
	ErrUnknownType = errors.New("unknown message type")
	ErrMalformed   = errors.New("malformed message")
	ErrUnknownMove = errors.New("unknown move or button")
)

// CodeFor maps a decoding error to its wire code.
func CodeFor(err error) uint16 {
	switch {
	case errors.Is(err, ErrVersion):
		return CodeBadVersion
	case errors.Is(err, ErrUnknownType):
		return CodeUnknownType
	case errors.Is(err, ErrUnknownMove):
		return CodeUnknownMove
	}
	return CodeMalformed
}

// entrySize is the size of one frame's applied inputs. A duel packs sources and forfeits into one
// byte; the number of players therefore shows in the length of a message.
func entrySize(players int) int {
	if players > 2 {
		return 2*players + 2
	}
	return 5
}

// SnapshotSize is the size of a snapshot message for a number of players.
func SnapshotSize(players int) int { return snapshotHeadSize + History*entrySize(players) }

// FullStateSize is the size of a full-state message for a number of players.
func FullStateSize(players int) int { return stateHeadSize + sim.EncodedSize(players) }

// playersOf finds the number of players for which a message has the given size, or 0.
func playersOf(size int, sizeFor func(players int) int) int {
	for n := 2; n <= sim.MaxPlayers; n++ {
		if size == sizeFor(n) {
			return n
		}
	}
	return 0
}

var le = binary.LittleEndian

// header checks the version and returns the type and body.
func header(b []byte) (typ uint8, body []byte, err error) {
	if len(b) > MaxMessageSize || len(b) < 1 {
		return 0, nil, ErrMalformed
	}
	if b[0] != Version {
		return 0, nil, ErrVersion
	}
	if len(b) < headerSize {
		return 0, nil, ErrMalformed
	}
	return b[1], b[headerSize:], nil
}

// ClientMessage is any message from a client. Only the fields of its Type are meaningful.
// It is reused between decodes, so decoding does not allocate.
type ClientMessage struct {
	Type uint8

	Frame uint32    // Input: target frame. ChecksumReport: frame of Sums[0].
	Input sim.Input // Input

	Count uint8             // ChecksumReport
	Sums  [MaxReport]uint64 // ChecksumReport: consecutive frames

	Seq  uint32 // Ping
	Time uint64 // Ping: opaque to the server, echoed back
}

// DecodeClient parses a message from a client. It is strict: the length must match the type
// exactly and inputs may use only known buttons and move IDs.
func DecodeClient(b []byte, m *ClientMessage) error {
	typ, body, err := header(b)
	if err != nil {
		return err
	}
	m.Type = typ
	switch typ {
	case TypeInput:
		if len(b) != inputSize {
			return ErrMalformed
		}
		m.Frame = le.Uint32(body)
		m.Input = sim.Input{Buttons: body[4], Move: body[5]}
		if !m.Input.Valid() {
			return ErrUnknownMove
		}
	case TypeChecksumReport:
		if len(b) < reportMinSize {
			return ErrMalformed
		}
		m.Frame, m.Count = le.Uint32(body), body[4]
		if m.Count == 0 || m.Count > MaxReport || len(b) != reportMinSize+8*int(m.Count) {
			return ErrMalformed
		}
		for i := range m.Sums[:m.Count] {
			m.Sums[i] = le.Uint64(body[5+8*i:])
		}
	case TypePing:
		if len(b) != pingSize {
			return ErrMalformed
		}
		m.Seq, m.Time = le.Uint32(body), le.Uint64(body[4:])
	case TypeBegin:
		if len(b) != headerSize {
			return ErrMalformed
		}
	default:
		return ErrUnknownType
	}
	return nil
}

// AppendInput encodes an input for a frame.
func AppendInput(b []byte, frame uint32, in sim.Input) []byte {
	b = le.AppendUint32(append(b, Version, TypeInput), frame)
	return append(b, in.Buttons, in.Move)
}

// AppendChecksumReport encodes the checksums of consecutive frames starting at first. It
// panics if there are none, or more than MaxReport.
func AppendChecksumReport(b []byte, first uint32, sums []uint64) []byte {
	if len(sums) == 0 || len(sums) > MaxReport {
		panic("proto: bad report size")
	}
	b = le.AppendUint32(append(b, Version, TypeChecksumReport), first)
	b = append(b, uint8(len(sums)))
	for _, s := range sums {
		b = le.AppendUint64(b, s)
	}
	return b
}

// AppendPing encodes a heartbeat.
func AppendPing(b []byte, seq uint32, clientTime uint64) []byte {
	return le.AppendUint64(le.AppendUint32(append(b, Version, TypePing), seq), clientTime)
}

// AppendBegin encodes the host's wish to start.
func AppendBegin(b []byte) []byte { return append(b, Version, TypeBegin) }

// Applied is what the server used for one frame. It is all a client needs to simulate it.
type Applied struct {
	In     sim.FrameInputs
	Source [sim.MaxPlayers]uint8
}

// Snapshot is broadcast after every frame.
type Snapshot struct {
	Frame    uint32 // the frame that was simulated
	Checksum uint64 // of the state after it
	Count    uint8  // valid entries in History
	Players  uint8  // 2 to sim.MaxPlayers
	// History[i] is what was applied on Frame-i. Unused entries are zero.
	History [History]Applied
}

// AppendSnapshot encodes a snapshot.
func AppendSnapshot(b []byte, s *Snapshot) []byte {
	b = le.AppendUint32(append(b, Version, TypeSnapshot), s.Frame)
	b = append(le.AppendUint64(b, s.Checksum), s.Count)
	for i := range s.History {
		a := &s.History[i]
		for k := range a.In.P[:s.Players] {
			b = append(b, a.In.P[k].Buttons, a.In.P[k].Move)
		}
		if s.Players == 2 {
			b = append(b, a.Source[0]|a.Source[1]<<2|a.In.Forfeit<<4)
		} else {
			b = append(b, a.Source[0]|a.Source[1]<<2|a.Source[2]<<4|a.Source[3]<<6, a.In.Forfeit)
		}
	}
	return b
}

// MatchStart opens a match, or reopens it for a client that reattaches.
type MatchStart struct {
	Resumed    bool
	Slot       uint8
	Chars      [sim.MaxPlayers]uint8
	Players    uint8 // 2 to sim.MaxPlayers
	Seed       uint64
	Frame      uint32 // the server's current frame
	TickNanos  uint32
	InputDelay uint8
	RoomID     [8]byte
}

// AppendMatchStart encodes a match start.
func AppendMatchStart(b []byte, m *MatchStart) []byte {
	var flags uint8
	if m.Resumed {
		flags = 1
	}
	b = append(b, Version, TypeMatchStart, flags, m.Slot, m.Chars[0], m.Chars[1])
	b = le.AppendUint64(b, m.Seed)
	b = le.AppendUint32(b, m.Frame)
	b = le.AppendUint32(b, m.TickNanos)
	b = append(append(b, m.InputDelay), m.RoomID[:]...)
	return append(b, m.Chars[2:m.Players]...)
}

// AppendFullState encodes a complete state. The frame it follows is s.Frame-1.
func AppendFullState(b []byte, reason uint8, checksum uint64, s *sim.State) []byte {
	b = le.AppendUint64(append(b, Version, TypeFullState, reason), checksum)
	return sim.AppendState(b, s)
}

// AppendPong encodes the answer to a ping.
func AppendPong(b []byte, seq uint32, clientTime uint64, serverFrame uint32) []byte {
	b = le.AppendUint32(append(b, Version, TypePong), seq)
	return le.AppendUint32(le.AppendUint64(b, clientTime), serverFrame)
}

// AppendError encodes an error reply, cutting the text at MaxErrorText.
func AppendError(b []byte, code uint16, text string) []byte {
	text = text[:min(len(text), MaxErrorText)]
	b = le.AppendUint16(append(b, Version, TypeError), code)
	return append(append(b, uint8(len(text))), text...)
}

// AppendMatchEnd encodes the end of a match.
func AppendMatchEnd(b []byte, reason, result uint8, frames uint32, checksum uint64) []byte {
	b = le.AppendUint32(append(b, Version, TypeMatchEnd, reason, result), frames)
	return le.AppendUint64(b, checksum)
}

// AppendNotice encodes an event concerning the player in slot.
func AppendNotice(b []byte, code, slot uint8) []byte {
	return append(b, Version, TypeNotice, code, slot)
}

// AppendNames encodes what the players call themselves, by slot; empty if they did not say. It
// precedes the match start.
func AppendNames(b []byte, names []string) []byte {
	b = append(b, Version, TypeNames)
	for _, n := range names {
		b = append(append(b, uint8(len(n))), n...)
	}
	return b
}

// Lobby is what those who wait in a private room see: who is there, in the order of their seats. The
// first is the host, who may start the match.
type Lobby struct {
	You      uint8
	Starting bool  // the match begins as soon as everybody has answered
	Seconds  uint8 // until a full lobby starts by itself; 0 if it does not
	Fighting uint8 // players of this room who are in a match at the moment
	Members  []LobbyMember
}

// LobbyMember is one player in a lobby.
type LobbyMember struct {
	Char uint8
	Name string
}

// AppendLobby encodes a lobby.
func AppendLobby(b []byte, l *Lobby) []byte {
	var flags uint8
	if l.Starting {
		flags = 1
	}
	b = append(b, Version, TypeLobby, l.You, flags, l.Seconds, l.Fighting)
	for _, m := range l.Members {
		b = append(append(b, m.Char, uint8(len(m.Name))), m.Name...)
	}
	return b
}

// ServerMessage is any message from the server. Only the fields of its Type are meaningful.
type ServerMessage struct {
	Type uint8

	Snapshot   Snapshot
	MatchStart MatchStart

	Reason   uint8     // FullState, MatchEnd
	Checksum uint64    // FullState, MatchEnd
	State    sim.State // FullState
	Result   uint8     // MatchEnd
	Frame    uint32    // MatchEnd: frames simulated. Pong: server frame.
	Seq      uint32    // Pong
	Time     uint64    // Pong
	Code     uint16    // Error, Notice
	Text     string    // Error
	Slot     uint8     // Notice
	Names    []string  // Names
	Lobby    Lobby     // Lobby
}

// DecodeServer parses a message from the server, as strictly as DecodeClient.
func DecodeServer(b []byte, m *ServerMessage) error {
	typ, body, err := header(b)
	if err != nil {
		return err
	}
	m.Type = typ
	switch typ {
	case TypeSnapshot:
		return decodeSnapshot(b, body, &m.Snapshot)
	case TypeMatchStart:
		players := playersOf(len(b), func(n int) int { return matchStartSize + n - 2 })
		if players == 0 || body[0] > 1 || int(body[1]) >= players {
			return ErrMalformed
		}
		m.MatchStart = MatchStart{
			Resumed: body[0] == 1, Slot: body[1], Chars: [sim.MaxPlayers]uint8{body[2], body[3]}, Players: uint8(players),
			Seed: le.Uint64(body[4:]), Frame: le.Uint32(body[12:]), TickNanos: le.Uint32(body[16:]),
			InputDelay: body[20], RoomID: [8]byte(body[21:]),
		}
		copy(m.MatchStart.Chars[2:], body[29:])
	case TypeFullState:
		if playersOf(len(b), FullStateSize) == 0 || body[0] >= fullReasonCount {
			return ErrMalformed
		}
		m.Reason, m.Checksum = body[0], le.Uint64(body[1:])
		if m.State, err = sim.DecodeState(body[9:]); err != nil || sim.Checksum(m.State) != m.Checksum {
			return ErrMalformed
		}
	case TypePong:
		if len(b) != pongSize {
			return ErrMalformed
		}
		m.Seq, m.Time, m.Frame = le.Uint32(body), le.Uint64(body[4:]), le.Uint32(body[12:])
	case TypeError:
		if len(b) < errorMinSize || len(b) != errorMinSize+int(body[2]) || body[2] > MaxErrorText {
			return ErrMalformed
		}
		m.Code, m.Text = le.Uint16(body), string(body[3:])
	case TypeMatchEnd:
		if len(b) != matchEndSize || body[0] >= endReasonCount || body[1] >= 1<<sim.MaxPlayers {
			return ErrMalformed
		}
		m.Reason, m.Result, m.Frame, m.Checksum = body[0], body[1], le.Uint32(body[2:]), le.Uint64(body[6:])
	case TypeNotice:
		if len(b) != noticeSize || body[0] >= noticeCount || body[1] >= sim.MaxPlayers {
			return ErrMalformed
		}
		m.Code, m.Slot = uint16(body[0]), body[1]
	case TypeNames:
		m.Names = nil
		for len(body) > 0 {
			name, rest, ok := cutName(body)
			if !ok || len(m.Names) == sim.MaxPlayers {
				return ErrMalformed
			}
			m.Names, body = append(m.Names, name), rest
		}
		if len(m.Names) < 2 {
			return ErrMalformed
		}
	case TypeLobby:
		if len(b) < lobbyMinSize || body[1] > 1 || body[3] > sim.MaxPlayers {
			return ErrMalformed
		}
		m.Lobby = Lobby{You: body[0], Starting: body[1] == 1, Seconds: body[2], Fighting: body[3]}
		for body = body[4:]; len(body) > 0; {
			name, rest, ok := cutName(body[1:])
			if !ok || len(m.Lobby.Members) == sim.MaxPlayers {
				return ErrMalformed
			}
			m.Lobby.Members, body = append(m.Lobby.Members, LobbyMember{Char: body[0], Name: name}), rest
		}
		if int(m.Lobby.You) >= len(m.Lobby.Members) {
			return ErrMalformed
		}
	default:
		return ErrUnknownType
	}
	return nil
}

// cutName reads a name and its length from the front of b.
func cutName(b []byte) (name string, rest []byte, ok bool) {
	if len(b) < 1 || len(b) < 1+int(b[0]) {
		return "", nil, false
	}
	end := 1 + int(b[0])
	name = string(b[1:end])
	return name, b[end:], ValidName(name)
}

func decodeSnapshot(b, body []byte, s *Snapshot) error {
	players := playersOf(len(b), SnapshotSize)
	if players == 0 {
		return ErrMalformed
	}
	s.Players = uint8(players)
	s.Frame, s.Checksum, s.Count = le.Uint32(body), le.Uint64(body[4:]), body[12]
	if s.Count == 0 || s.Count > History || uint32(s.Count-1) > s.Frame {
		return ErrMalformed
	}
	size := entrySize(players)
	for i := range s.History {
		e := body[13+size*i:][:size]
		var a Applied
		for k := range players {
			a.In.P[k] = sim.Input{Buttons: e[2*k], Move: e[2*k+1]}
			a.Source[k] = e[2*players] >> (2 * k) & 3
			if !a.In.P[k].Valid() || a.Source[k] >= sourceCount {
				return ErrMalformed
			}
		}
		a.In.Forfeit = e[size-1]
		if players == 2 {
			a.In.Forfeit >>= 4
		} else if players == 3 && e[2*players]>>6 != 0 {
			return ErrMalformed
		}
		if a.In.Forfeit>>players != 0 {
			return ErrMalformed
		}
		s.History[i] = a
	}
	return nil
}
