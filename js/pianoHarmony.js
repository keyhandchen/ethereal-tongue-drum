/**
 * Piano Chord Accompaniment Engine (鋼琴和弦伴奏引擎)
 *
 * Provides warm, open-voiced piano chords in the mid-low register (G2–G4)
 * tailored to each of the 5 scales, plus exact canonical progressions
 * (e.g. Pachelbel's Canon I–V–vi–iii–IV–I–IV–V) and melody-aware harmonic
 * selection for all 43 songs.
 */

// MIDI note number to Hz
function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Songs with 3-beat (3/4 or 9/8) measure grouping
const THREE_BEAT_SONGS = new Set([
  'amazing-grace',
  'scarborough-fair',
  'greensleeves',
  'brahms-lullaby',
  'silent-night',
  'arirang',
  'minuet-in-g',
  'moonlight-arpeggio',
  'morning-mood',
  'gymnopedie-1',
  'skye-boat-song',
  'bach-jesu-joy',
]);

// Pickup (anacrusis) beats before the first bar's downbeat
const PICKUP_BEATS = {
  'amazing-grace': 1,
  'greensleeves': 1,
  'brahms-lullaby': 1,
  'auld-lang-syne': 1,
  'danny-boy': 1.5,
  'traumerei': 1,
  'vivaldi-spring': 0.5,
};

// Canonical chord progressions for famous ground-bass / signature pieces
const FIXED_PROGRESSIONS = {
  'canon-in-c':     { beatsPerChord: 2, cycle: ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'] },
  'canon-in-c-pop': { beatsPerChord: 2, cycle: ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'] },
  // 望春風 (C 大調 16 小節傳統順階和聲，對齊 EDDIE06.MID)
  'wang-chun-feng': {
    beatsPerChord: 4,
    finalKey: 'I',
    cycle: [
      'I', 'I', 'I', 'V',
      'I', 'V', 'V', 'I',
      'ii', 'vi', 'IV', 'V',
      'I', 'vi', 'V', 'I',
    ],
  },
  // 巴哈 C 大調第一號前奏曲 (BWV 846) 每小節 8 拍 (16 個半拍音符)
  'bach-prelude-c': { beatsPerChord: 8, cycle: ['I', 'ii', 'V', 'I', 'vi', 'ii', 'V', 'I', 'vi', 'IV', 'V', 'I'] },
  // 愛的喜悅 / Can't Help Falling in Love (C 大調，依指定 MIDI 原曲和聲，每 2 拍換和弦)
  'plaisir-damour': {
    beatsPerChord: 2,
    finalKey: 'I',
    cycle: [
      // Verse 1 (32 beats = 16 chords)
      'I', 'iii', 'vi', 'vi', 'IV', 'I', 'V', 'V',
      'IV', 'V', 'vi', 'IV', 'I', 'V', 'I', 'I',
      // Verse 2 (32 beats = 16 chords)
      'I', 'iii', 'vi', 'vi', 'IV', 'I', 'V', 'V',
      'IV', 'V', 'vi', 'IV', 'I', 'V', 'I', 'I',
      // Bridge (16 beats = 8 chords)
      'iii', 'vi', 'iii', 'vi', 'iii', 'vi', 'ii', 'V',
      // Final Verse (32 beats = 16 chords)
      'I', 'iii', 'vi', 'vi', 'IV', 'I', 'V', 'V',
      'IV', 'V', 'vi', 'IV', 'I', 'V', 'I', 'I',
    ],
  },
};

/**
 * Scale-specific chord libraries.
 * Each chord has:
 *  - midi: open-voiced felt-piano chord notes (bass + 5th + 3rd/9th)
 *  - degrees: matching 15-note scale pitchIndex degrees (mod 7 or direct)
 */
const SCALE_CHORDS = {
  'c-major': {
    // 15-note indices: 0:G3, 1:A3, 2:B3, 3:C4, 4:D4, 5:E4, 6:F4, 7:G4, 8:A4, 9:B4, 10:C5, 11:D5, 12:E5, 13:F5, 14:G5
    I:   { midi: [48, 55, 60, 64], tones: new Set([3, 5, 7, 10, 12, 14, 0]) },  // C (C3 G3 C4 E4)
    V:   { midi: [43, 50, 55, 59], tones: new Set([0, 2, 4, 7, 9, 11, 14]) },   // G (G2 D3 G3 B3)
    vi:  { midi: [45, 52, 57, 60], tones: new Set([1, 3, 5, 8, 10, 12]) },      // Am (A2 E3 A3 C4)
    IV:  { midi: [41, 48, 53, 57], tones: new Set([1, 3, 6, 8, 10, 13]) },      // F (F2 C3 F3 A3)
    ii:  { midi: [50, 57, 60, 65], tones: new Set([1, 4, 6, 8, 11, 13]) },      // Dm7
    iii: { midi: [40, 47, 52, 55], tones: new Set([0, 2, 5, 7, 9, 12, 14]) },   // Em
    order: ['I', 'IV', 'V', 'vi', 'ii', 'iii'],
  },
  'd-major': {
    // Same degree layout shifted up +2 semitones
    I:   { midi: [50, 57, 62, 66], tones: new Set([3, 5, 7, 10, 12, 14, 0]) },  // D
    V:   { midi: [45, 52, 57, 61], tones: new Set([0, 2, 4, 7, 9, 11, 14]) },   // A
    vi:  { midi: [47, 54, 59, 62], tones: new Set([1, 3, 5, 8, 10, 12]) },      // Bm
    IV:  { midi: [43, 50, 55, 59], tones: new Set([1, 3, 6, 8, 10, 13]) },      // G
    ii:  { midi: [52, 59, 62, 67], tones: new Set([1, 4, 6, 8, 11, 13]) },      // Em7
    iii: { midi: [42, 49, 54, 57], tones: new Set([0, 2, 5, 7, 9, 12, 14]) },   // F#m
    order: ['I', 'IV', 'V', 'vi', 'ii', 'iii'],
  },
  'g-major': {
    // 15-note indices: 0:D3, 1:E3, 2:F#3, 3:G3, 4:A3, 5:B3, 6:C4, 7:D4, 8:E4, 9:F#4, 10:G4, 11:A4, 12:B4, 13:C5, 14:D5
    I:   { midi: [43, 50, 55, 59], tones: new Set([3, 5, 7, 10, 12, 14, 0]) },  // G
    V:   { midi: [50, 57, 62, 66], tones: new Set([0, 2, 4, 7, 9, 11, 14]) },   // D
    vi:  { midi: [40, 47, 52, 55], tones: new Set([1, 3, 5, 8, 10, 12]) },      // Em
    IV:  { midi: [48, 55, 60, 64], tones: new Set([1, 3, 6, 8, 10, 13]) },      // C
    ii:  { midi: [45, 52, 55, 60], tones: new Set([1, 4, 6, 8, 11, 13]) },      // Am7
    iii: { midi: [47, 54, 59, 62], tones: new Set([0, 2, 5, 7, 9, 12, 14]) },   // Bm
    order: ['I', 'IV', 'V', 'vi', 'ii', 'iii'],
  },
  'g-pentatonic': {
    // 0:D3, 1:E3, 2:G3, 3:A3, 4:B3, 5:D4, 6:E4, 7:G4, 8:A4, 9:B4, 10:D5, 11:E5, 12:G5, 13:A5, 14:B5
    I:   { midi: [43, 50, 55, 57], tones: new Set([0, 2, 4, 5, 7, 9, 10, 12, 14]) }, // Gadd9 (open Zen)
    vi:  { midi: [40, 47, 52, 55], tones: new Set([1, 2, 4, 6, 7, 9, 11, 12, 14]) }, // Em7
    V:   { midi: [50, 57, 62, 64], tones: new Set([0, 1, 3, 5, 6, 8, 10, 11, 13]) }, // Dsus2
    IV:  { midi: [48, 55, 60, 62], tones: new Set([0, 1, 2, 5, 6, 7, 10, 11, 12]) }, // Cadd9
    ii:  { midi: [45, 52, 55, 57], tones: new Set([1, 2, 3, 6, 7, 8, 11, 12, 13]) }, // Am7
    order: ['I', 'vi', 'V', 'IV', 'ii'],
  },
  'a-minor': {
    // 0:E3, 1:G3, 2:A3, 3:B3, 4:C4, 5:D4, 6:E4, 7:F4, 8:G4, 9:A4, 10:B4, 11:C5, 12:D5, 13:E5, 14:G5
    I:   { midi: [45, 52, 57, 60], tones: new Set([0, 2, 4, 6, 9, 11, 13]) },   // Am
    VII: { midi: [43, 50, 55, 59], tones: new Set([1, 3, 5, 8, 10, 12, 14]) },  // G
    VI:  { midi: [41, 48, 53, 57], tones: new Set([2, 4, 7, 9, 11]) },          // F
    v:   { midi: [40, 47, 52, 55], tones: new Set([0, 1, 3, 6, 8, 10, 13, 14]) }, // Em
    iv:  { midi: [50, 57, 62, 65], tones: new Set([2, 5, 7, 9, 12]) },          // Dm
    III: { midi: [48, 55, 60, 64], tones: new Set([0, 1, 4, 6, 8, 11, 13, 14]) }, // C
    order: ['I', 'VI', 'VII', 'iv', 'v', 'III'],
  },
};

/**
 * Computes a chord schedule map: { noteIndex -> { freqs, durationBeats, name } }
 * for any song in PUBLIC_DOMAIN_SONGS.
 */
export function buildPianoChordMap(song) {
  const lib = SCALE_CHORDS[song.scaleId] || SCALE_CHORDS['c-major'];
  const fixed = FIXED_PROGRESSIONS[song.id];
  const beatsPerChord = fixed
    ? fixed.beatsPerChord
    : (THREE_BEAT_SONGS.has(song.id) ? 3 : 4);

  const pickup = PICKUP_BEATS[song.id] || 0;
  const chordMap = new Map();
  let beatCursor = 0;
  let nextChordBeat = pickup;
  let chordStep = 0;
  let prevChordKey = null;

  const totalNotes = song.notes.length;

  for (let i = 0; i < totalNotes; i++) {
    const [pitchSpec, beats] = song.notes[i];

    // Trigger a chord when we cross a measure / harmonic boundary (or on the very last note)
    const isFinalNote = i === totalNotes - 1;
    if (beatCursor + 0.001 >= nextChordBeat || isFinalNote) {
      let chosenKey = 'I';

      if (isFinalNote) {
        chosenKey = fixed?.finalKey || 'I';
      } else if (fixed) {
        chosenKey = fixed.cycle[chordStep % fixed.cycle.length];
      } else if (chordStep === 0) {
        chosenKey = 'I';
      } else {
        // Collect upcoming melody notes inside this chord window
        const windowNotes = [];
        let acc = 0;
        for (let j = i; j < totalNotes && acc < beatsPerChord; j++) {
          const [ps, dur] = song.notes[j];
          const primary = Array.isArray(ps) ? ps[ps.length - 1] : ps;
          windowNotes.push({ pitch: primary, weight: j === i ? 2.2 : dur });
          acc += dur;
        }

        // Score every chord in the scale library
        let bestScore = -999;
        for (const key of lib.order) {
          const chord = lib[key];
          let score = 0;
          for (const wn of windowNotes) {
            if (chord.tones.has(wn.pitch)) score += wn.weight;
          }
          // Prefer gentle harmonic movement rather than repeating the exact same chord forever
          if (key === prevChordKey) score -= 0.65;
          // Mild preference for tonic / primary triads
          if (key === 'I') score += 0.35;
          if (score > bestScore) {
            bestScore = score;
            chosenKey = key;
          }
        }
      }

      const chordDef = lib[chosenKey] || lib.I;
      chordMap.set(i, {
        key: chosenKey,
        freqs: chordDef.midi.map(midiToFreq),
        durationBeats: isFinalNote ? Math.max(beats, 3.5) : beatsPerChord,
      });

      prevChordKey = chosenKey;
      chordStep += 1;
      if (!isFinalNote) {
        nextChordBeat = pickup + Math.floor((beatCursor - pickup + 0.001) / beatsPerChord + 1) * beatsPerChord;
      }
    }

    beatCursor += beats;
  }

  return chordMap;
}
