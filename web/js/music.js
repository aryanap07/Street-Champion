// The score, all written for this game. Sixteen steps to a bar; one chord per bar.
// Cells: a note (d4), a chord tone (t0..), semitones above the bass root (0, 7, 12), the whole
// chord (x), a held note (-) or a rest (.). Drum lines name samples: k kick, s snare, h and o
// hats, t and u toms, c crash, w woodblock.
const beat = [
  ['k..k..k...k..k..', '....s.......s..s', 'h.hhh.hhh.hhh.o.'], ['k..k..k...k.k...', '....s.......s...', 'h.hhh.hhh.hhh.hh'],
];
const fill = ['k..k..k.s.sst.uu', '....s...........', 'h.hhh.h.........'];
const crash = ['c..k..k...k..k..', 'k...s.......s..s', '..hhh.hhh.hhh.o.'];
const half = [['k......k..k.....', '........s.......', 'h.h.h.h.h.h.h.hh', '....w.......w.w.'], ['k.....kk..k..k..', '........s....s..', 'h.h.h.h.h.h.o...', '....w.......w...']];
const halfFill = ['k......k..t.t.uu', '........s.s.....', 'h.h.h.h.........'];

export const SONGS = {
  // The title: a rising call over a galloping bass.
  title: {
    name: 'title', bpm: 138,
    chords: 'Em Em C D Em G A B7 Em Em C D Am C B7 B7',
    tracks: [
      { patch: 'bass', notes: '0 . 0 0 12 . 0 0 10 . 0 0 7 . 10 12' },
      { patch: 'brass', vol: 0.95, notes: `
        e4 - - - - - b4 - - - - - a4 - b4 - | g4 - - - - - f#4 - e4 - - - d4 - e4 - |
        e4 - - - g4 - - - c5 - - - b4 - g4 - | a4 - - - - - f#4 - d4 - - - f#4 - a4 - |
        b4 - - - - - e5 - - - - - d5 - e5 - | d5 - - - b4 - - - g4 - - - b4 - d5 - |
        c#5 - - - - - a4 - - - e5 - - - c#5 - | d#5 - - - - - - - b4 - - - f#4 - - - |
        e5 - - - - - b4 - - - - - e5 - f#5 - | g5 - - - - - f#5 - e5 - - - b4 - - - |
        c5 - - - e5 - - - g5 - - - e5 - c5 - | d5 - - - f#5 - - - a5 - - - f#5 - d5 - |
        e5 - - - c5 - - - a4 - - - c5 - e5 - | g5 - - - e5 - - - c5 - - - e5 - g5 - |
        f#5 - - - - - - - d#5 - - - b4 - - - | b4 - - - d#5 - - - f#5 - - - a5 - - -` },
      { patch: 'stab', vol: 1, notes: '. . x . . . x . . . x . . x . .' },
      { patch: 'pluck', vol: 0.75, pan: 0.45, notes: 't3 t2 t1 t2 t3 t2 t1 t2 t3 t2 t1 t2 t3 t4 t3 t2', from: 8, to: 16 },
      { drums: [crash, beat[1], beat[0], beat[1], beat[0], beat[1], beat[0], fill] },
    ],
  },
  // Choosing a fighter: a tight, impatient groove.
  select: {
    name: 'select', bpm: 116, swing: 0.16,
    chords: 'Am7 Am7 Dm7 E7 Am7 Am7 F G',
    tracks: [
      { patch: 'slap', notes: '0 . . 12 . 0 . 10 . 0 3 . 5 . 7 10' },
      { patch: 'stab', vol: 1.1, notes: '. . . . x . . x . . . . x . . .' },
      { patch: 'pluck', pan: -0.4, vol: 1.1, notes: 't2 . t3 . . t4 . t3 . . t2 . t1 . t2 .' },
      { patch: 'lead', vol: 0.7, notes: `
        . . . . e5 - d5 - c5 - a4 - - - . . | . . . . e5 - g5 - e5 - d5 - c5 - . . |
        . . . . f5 - e5 - d5 - a4 - - - . . | . . . . e5 - d5 - b4 - g#4 - - - . . |
        . . . . a4 - c5 - e5 - a5 - - - . . | . . . . g5 - e5 - c5 - e5 - - - . . |
        . . . . f5 - - - e5 - c5 - a4 - . . | d5 - - - b4 - - - g4 - b4 - d5 - - -` },
      { drums: [['k..k...k..k.....', '....s..s....s...', 'h.hhh.hhh.hhh.hh', '..........w..w..'], ['k..k...k..k..k..', '....s..s....s.ss', 'h.hhh.hhh.hho...']] },
    ],
  },
  // Widow's Quay: a hauling song in Dorian, pushed along by a syncopated bass.
  quay: {
    name: 'quay', bpm: 128,
    chords: 'Dm C G Dm F C G A7 Dm Dm G G Bb C Dm A7',
    tracks: [
      { patch: 'bass', notes: '0 . . 12 . . 0 . 10 . 0 . 7 . 12 .' },
      { patch: 'lead', notes: `
        a4 - - f4 - - d4 - a4 - b4 - c5 - - - | g4 - - e4 - - c4 - g4 - a4 - g4 - e4 - |
        b4 - - g4 - - d4 - b4 - c5 - d5 - - - | a4 - - - - - f4 - e4 - - - d4 - - - |
        c5 - - a4 - - f4 - c5 - d5 - f5 - - - | e5 - - d5 - - c5 - g4 - - - a4 - g4 - |
        b4 - a4 - g4 - b4 - d5 - c5 - b4 - g4 - | a4 - - - - - - - c#5 - - - e5 - - - |
        f5 - - - e5 - d5 - - - a4 - d5 - - - | f5 - g5 - f5 - e5 - d5 - - - a4 - - - |
        d5 - - - b4 - g4 - - - b4 - d5 - - - | g5 - - - f5 - d5 - b4 - - - g4 - - - |
        f5 - - d5 - - bb4 - f5 - - - d5 - - - | g5 - - e5 - - c5 - g5 - - - e5 - - - |
        a5 - - - f5 - - - d5 - - - e5 - f5 - | e5 - - - c#5 - - - a4 - - - . . . .` },
      { patch: 'organ', vol: 0.9, pan: -0.3, notes: '. . x - . . x - . . x - . x - -' },
      { patch: 'pluck', pan: 0.45, vol: 0.9, notes: 't0 t2 t1 t2 t3 t2 t1 t2 t0 t2 t1 t2 t4 t3 t2 t1', from: 8, to: 16 },
      { patch: 'brass', vol: 0.55, pan: 0.2, notes: 't0 - - - - - - - t2 - - - - - - -', from: 4, to: 8 },
      { drums: [crash, beat[1], beat[0], beat[1], beat[0], beat[1], beat[0], fill] },
    ],
  },
  // Hale Foundry: heavy, half-time, with bells over a grinding flat second.
  tallow: {
    name: 'tallow', bpm: 108,
    chords: 'Cm Cm Db Cm Ab Fm Db G7 Cm Eb Ab Db Fm Cm Db G7',
    tracks: [
      { patch: 'bass', vol: 1.15, notes: '0 0 . 0 . . 12 . 0 . 10 . 0 . 7 1' },
      { patch: 'bell', vol: 1.05, pan: 0.35, notes: 't3 . t2 . t1 . t2 . t4 . t2 . t1 . t2 .' },
      { patch: 'organ', vol: 1.1, pan: -0.25, notes: 'x - - - - - . . x - - . x - - -' },
      { patch: 'brass', vol: 1.05, notes: `
        c4 - - - - - g4 - - - eb4 - f4 - g4 - | c5 - - - - - bb4 - g4 - - - eb4 - - - |
        ab4 - - - - - f4 - db4 - - - f4 - ab4 - | g4 - - - - - - - eb4 - - - c4 - - - |
        eb4 - - - ab4 - - - c5 - - - bb4 - ab4 - | ab4 - - - f4 - - - c4 - - - f4 - g4 - |
        ab4 - - - db5 - - - c5 - ab4 - f4 - - - | g4 - - - b4 - - - d5 - - - f5 - - - |
        eb5 - - - - - d5 - c5 - - - g4 - - - | bb4 - - - eb5 - - - g5 - - - eb5 - bb4 - |
        c5 - - - ab4 - - - eb5 - - - c5 - - - | db5 - - - f5 - - - ab5 - - - f5 - db5 - |
        c5 - - - ab4 - - - f4 - - - ab4 - c5 - | eb5 - - - c5 - - - g4 - - - eb4 - - - |
        f4 - - - ab4 - - - db5 - - - f5 - - - | d5 - - - b4 - - - g4 - - - . . . .` },
      { drums: [half[0], half[1], half[0], halfFill] },
    ],
  },
  // Midnight House, the ward and the last train: a clock that ticks, a music box, and a promise in between.
  midnight: {
    name: 'midnight', bpm: 120,
    chords: 'Bm Bm G F#7 Bm D Em F#7 G A Bm Bm Em G F#7 F#7',
    tracks: [
      { patch: 'bass', vol: 1.05, notes: '0 . . 0 . . 12 . 0 . . 0 7 . 10 .' },
      { patch: 'bell', vol: 0.95, pan: 0.4, notes: 't5 . t4 . t3 . t4 . t2 . t3 . t4 . t3 .' },
      { patch: 'organ', vol: 0.95, pan: -0.3, notes: 'x - - - - - - - . . x - - - - -' },
      { patch: 'lead', vol: 1.05, notes: `
        f#4 - - - - - b4 - - - c#5 - d5 - - - | c#5 - - - b4 - - - f#4 - - - - - . . |
        g4 - - - - - b4 - - - d5 - e5 - - - | c#5 - - - - - a#4 - - - f#4 - - - . . |
        b4 - - - - - d5 - - - f#5 - g5 - f#5 - | f#5 - - - d5 - - - a4 - - - d5 - - - |
        e5 - - - - - g5 - - - f#5 - e5 - - - | f#5 - - - - - e5 - c#5 - - - a#4 - - - |
        b4 - - d5 - - g5 - - - f#5 - g5 - - - | a5 - - - - - g5 - e5 - - - c#5 - - - |
        d5 - - f#5 - - b5 - - - a5 - f#5 - - - | b5 - - - a5 - f#5 - d5 - - - b4 - - - |
        g5 - - - - - f#5 - e5 - - - b4 - - - | d5 - - - b4 - - - g4 - - - b4 - d5 - |
        c#5 - - - - - - - e5 - - - f#5 - - - | a#5 - - - - - - - f#5 - - - . . . .` },
      { patch: 'brass', vol: 0.6, pan: 0.2, notes: 't0 - - - - - t1 - t2 - - - - - - -', from: 8, to: 16 },
      { drums: [['c..k..k...k..k..', '....s.......s...', 'h.hhh.hhh.hhh.hh', 'w...w...w...w...'], ['k..k..k...k..k..', '....s.......s..s', 'h.hhh.hhh.hhh.hh', 'w...w...w...w...'], ['k..k..k...k.k...', '....s.......s...', 'h.hhh.hhh.hhh.o.', 'w...w...w...w...'], ['k..k..k.k...t.uu', '....s.......s...', 'h.hhh.hhh.h.....', 'w...w...w...w...']] },
    ],
  },
  versus: {
    name: 'versus', bpm: 150, once: true, chords: 'Em C B7',
    tracks: [
      { patch: 'bass', notes: '0 . 0 . 0 0 0 . 0 . 0 . 0 0 0 . | 0 . 0 . 0 0 0 . 0 . 0 . 0 0 0 . | 0 - - - - - - - - - - - - - - -' },
      { patch: 'brass', vol: 1.2, notes: 'e4 - - e4 - - b4 - - - e5 - - - - - | c5 - - c5 - - e5 - - - g5 - - - - - | f#5 - - - - - - - - - - - - - - -' },
      { patch: 'stab', vol: 1.3, notes: 'x . . x . . x . . . x . . . . . | x . . x . . x . . . x . . . . . | x - - - - - - - - - - - - - - -' },
      { drums: [['c..k..k...k.k.k.', 'k...s...s...s.ss'], ['k..k..k...k.k.k.', '....s...t.t.u.uu'], ['c...............', 'k...............', 's...............']] },
    ],
  },
  win: {
    name: 'win', bpm: 132, once: true, chords: 'C F G C',
    tracks: [
      { patch: 'bass', notes: '0 . 0 0 12 . 0 . 0 . 0 0 12 . 0 . | 0 . 0 0 12 . 0 . 0 . 0 0 12 . 0 . | 0 . 0 0 12 . 0 . 0 0 0 0 7 7 7 7 | 0 - - - - - - - . . . . . . . .' },
      { patch: 'brass', vol: 1.2, notes: 'g4 - g4 g4 c5 - - - e5 - - - c5 - e5 - | f5 - - e5 - - c5 - a4 - - - c5 - - - | d5 - - b4 - - g4 - b4 - d5 - g5 - - - | e5 - - - - - - - - - - - . . . .' },
      { patch: 'stab', notes: 'x . . x . . x . . . x . . x . . | x . . x . . x . . . x . . x . . | x . . x . . x . x . x . x . x . | x - - - - - - - . . . . . . . .' },
      { drums: [crash, beat[1], fill, ['c...............', 'k...............', 's...............']] },
    ],
  },
  lose: {
    name: 'lose', bpm: 84, once: true, chords: 'Am F Dm E7',
    tracks: [
      { patch: 'bass', notes: '0 - - - - - - - 7 - - - 0 - - -' },
      { patch: 'organ', vol: 1.1, notes: 'x - - - - - - - - - - - - - - -' },
      { patch: 'lead', notes: 'e5 - - - d5 - c5 - a4 - - - - - - - | c5 - - - a4 - f4 - c5 - - - - - - - | d5 - - - f5 - d5 - a4 - - - - - - - | g#4 - - - b4 - - - e4 - - - - - - -' },
      { drums: [['k.......k.......', '................', 'h...h...h...h...']] },
    ],
  },
};
