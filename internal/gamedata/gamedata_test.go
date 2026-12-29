package gamedata

import (
	"bytes"
	"strings"
	"testing"
)

func read(t *testing.T, name string) []byte {
	t.Helper()
	b, err := files.ReadFile("data/" + name + ".json")
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestEmbeddedDataIsValid(t *testing.T) {
	if len(Data.Characters) != len(characterFiles) || Data.Hash == 0 {
		t.Fatalf("unexpected data set: %d characters, hash %x", len(Data.Characters), Data.Hash)
	}
	for i := range Data.Characters {
		c := &Data.Characters[i]
		if id, ok := Data.CharacterID(c.ID); !ok || int(id) != i {
			t.Errorf("CharacterID(%q) = %d, %v", c.ID, id, ok)
		}
		for id := MoveNone + 1; id < MoveCount; id++ {
			if m := &c.Moves[id]; len(m.Frames) != int(m.Startup+m.Active+m.Recovery) {
				t.Errorf("%s/%s: %d frames", c.ID, MoveName(id), len(m.Frames))
			}
		}
	}
}

func TestLoadRejectsBadData(t *testing.T) {
	rules, ossa := read(t, "rules"), read(t, "ossa_vane")
	if _, err := Load(rules, [][]byte{ossa}); err != nil {
		t.Fatal(err)
	}
	tests := []struct {
		name, old, new, want string
		inRules              bool
	}{
		{name: "schema version", old: `"schema_version": 1`, new: `"schema_version": 2`, want: "schema_version"},
		{name: "rules schema version", old: `"schema_version": 1`, new: `"schema_version": 9`, want: "schema_version", inRules: true},
		{name: "unknown field", old: `"health"`, new: `"helth"`, want: "unknown field"},
		{name: "zero health", old: `"health": 950`, new: `"health": 0`, want: "health"},
		{name: "float", old: `"health": 950`, new: `"health": 950.5`, want: "health"},
		{name: "unknown move", old: `"id": "light_punch"`, new: `"id": "spin"`, want: "unknown move"},
		{name: "duplicate move", old: `"id": "light_punch"`, new: `"id": "light_kick"`, want: "duplicate move"},
		{name: "gap in frames", old: `{"from": 4,`, new: `{"from": 5,`, want: "without gaps"},
		{name: "hit outside active", old: `"active": 3`, new: `"active": 2`, want: "frame"},
		{name: "infinite combo", old: `"hitstun": 14`, new: `"hitstun": 40`, want: "infinite"},
		{name: "cancel cycle", old: `"into": ["heavy_punch", "heavy_kick"]`, new: `"into": ["light_punch"]`, want: "cycle"},
		{name: "cancel trigger", old: `"on": "contact"`, new: `"on": "sometimes"`, want: "cancel.on"},
		{name: "guard", old: `"guard": "low"`, new: `"guard": "side"`, want: "guard"},
		{name: "arena", old: `"arena_width": 800`, new: `"arena_width": 8`, want: "arena_width", inRules: true},
		{name: "too few rounds", old: `"max_rounds": 5`, new: `"max_rounds": 2`, want: "max_rounds", inRules: true},
		{name: "block damage", old: `"block_damage_percent": 12`, new: `"block_damage_percent": 101`, want: "block_damage_percent", inRules: true},
		{name: "speed", old: `"walk_forward": 700`, new: `"walk_forward": 99999`, want: "walk_forward"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r, c := rules, ossa
			src := &c
			if tt.inRules {
				src = &r
			}
			mod := bytes.Replace(*src, []byte(tt.old), []byte(tt.new), 1)
			if bytes.Equal(mod, *src) {
				t.Fatalf("%q not found in the data", tt.old)
			}
			*src = mod
			_, err := Load(r, [][]byte{c})
			if err == nil || !strings.Contains(err.Error(), tt.want) {
				t.Errorf("err = %v, want it to mention %q", err, tt.want)
			}
		})
	}
	if _, err := Load(rules, [][]byte{ossa, ossa}); err == nil {
		t.Error("duplicate character accepted")
	}
	if _, err := Load(append(bytes.Clone(rules), '1'), [][]byte{ossa}); err == nil {
		t.Error("trailing data accepted")
	}
}
