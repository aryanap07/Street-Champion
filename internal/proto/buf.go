package proto

import (
	"sync"
	"sync/atomic"
)

// Buf is a pooled, reference-counted message. One encoding is shared by all recipients:
// each holds a reference, and the last Release returns the buffer to the pool. The bytes
// must not change after the first Retain.
type Buf struct {
	B    []byte
	refs atomic.Int32
}

var pool = sync.Pool{New: func() any { return &Buf{B: make([]byte, 0, 512)} }}

// GetBuf returns an empty buffer holding one reference, owned by the caller.
func GetBuf() *Buf {
	b := pool.Get().(*Buf)
	b.B = b.B[:0]
	b.refs.Store(1)
	return b
}

// Retain adds a reference.
func (b *Buf) Retain() { b.refs.Add(1) }

// Release drops a reference. The caller must not use b afterwards.
func (b *Buf) Release() {
	switch n := b.refs.Add(-1); {
	case n == 0:
		pool.Put(b)
	case n < 0:
		panic("proto: buffer released too often")
	}
}
