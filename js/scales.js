/**
 * 10-Note & 15-Note Steel Tongue Drum Scales (10音 / 15音空靈鼓音階設定)
 *
 * Tongue indices are ordered from lowest pitch to highest pitch.
 * Arranged in an alternating left-right symmetric radial layout around the dome.
 */

export function getTongueSlots(noteCount = 15) {
  const count = noteCount === 10 ? 10 : 15;
  const stepRad = (Math.PI * 2) / count;

  return Array.from({ length: count }, (_, pitchIndex) => {
    let offsetSteps = 0;
    if (pitchIndex > 0) {
      const pair = Math.ceil(pitchIndex / 2);
      offsetSteps = pitchIndex % 2 === 1 ? pair : -pair;
    }
    const angle = Math.PI * 0.5 + offsetSteps * stepRad;
    const t = pitchIndex / (count - 1);
    return {
      pitchIndex,
      angle,
      lengthScale: count === 10 ? 1.15 - t * 0.34 : 1.14 - t * 0.34,
      widthScale: count === 10 ? 1.12 - t * 0.24 : 1.08 - t * 0.22,
    };
  });
}

// Keyboard shortcuts: 1-0 for 10-note, + Q-T for 15-note
export const KEY_BINDINGS = [
  '1', '2', '3', '4', '5',
  '6', '7', '8', '9', '0',
  'Q', 'W', 'E', 'R', 'T',
];

export const SCALES = {
  'c-major': {
    id: 'c-major',
    name10: 'C 大調 (10音標準)',
    name15: 'C 大調 (15音標準)',
    shortName: 'C 大調',
    description10: '清亮溫暖（G3–C5），適合經典民謠與入門演奏',
    description15: '橫跨兩個八度（G3–G5），完整涵蓋經典民謠與古典名曲',
    accentColor: '#e6c27a',
    notes10: [
      { note: 'G3', jianpu: '5̣', freq: 196.00 },
      { note: 'A3', jianpu: '6̣', freq: 220.00 },
      { note: 'B3', jianpu: '7̣', freq: 246.94 },
      { note: 'C4', jianpu: '1',  freq: 261.63 },
      { note: 'D4', jianpu: '2',  freq: 293.66 },
      { note: 'E4', jianpu: '3',  freq: 329.63 },
      { note: 'F4', jianpu: '4',  freq: 349.23 },
      { note: 'G4', jianpu: '5',  freq: 392.00 },
      { note: 'A4', jianpu: '6',  freq: 440.00 },
      { note: 'C5', jianpu: '1̇', freq: 523.25 },
    ],
    notes15: [
      { note: 'G3', jianpu: '5̣', freq: 196.00 },
      { note: 'A3', jianpu: '6̣', freq: 220.00 },
      { note: 'B3', jianpu: '7̣', freq: 246.94 },
      { note: 'C4', jianpu: '1',  freq: 261.63 },
      { note: 'D4', jianpu: '2',  freq: 293.66 },
      { note: 'E4', jianpu: '3',  freq: 329.63 },
      { note: 'F4', jianpu: '4',  freq: 349.23 },
      { note: 'G4', jianpu: '5',  freq: 392.00 },
      { note: 'A4', jianpu: '6',  freq: 440.00 },
      { note: 'B4', jianpu: '7',  freq: 493.88 },
      { note: 'C5', jianpu: '1̇', freq: 523.25 },
      { note: 'D5', jianpu: '2̇', freq: 587.33 },
      { note: 'E5', jianpu: '3̇', freq: 659.25 },
      { note: 'F5', jianpu: '4̇', freq: 698.46 },
      { note: 'G5', jianpu: '5̇', freq: 783.99 },
    ],
  },
  'd-major': {
    id: 'd-major',
    name10: 'D 大調 (10音療癒)',
    name15: 'D 大調 (15音療癒)',
    shortName: 'D 大調',
    description10: '手碟與空靈鼓最經典的溫暖明亮音色（A3–D5）',
    description15: '空靈鼓與手碟最經典的溫暖明亮音色（A3–A5）',
    accentColor: '#78d8c8',
    notes10: [
      { note: 'A3',  jianpu: '5̣', freq: 220.00 },
      { note: 'B3',  jianpu: '6̣', freq: 246.94 },
      { note: 'C#4', jianpu: '7̣', freq: 277.18 },
      { note: 'D4',  jianpu: '1',  freq: 293.66 },
      { note: 'E4',  jianpu: '2',  freq: 329.63 },
      { note: 'F#4', jianpu: '3',  freq: 369.99 },
      { note: 'G4',  jianpu: '4',  freq: 392.00 },
      { note: 'A4',  jianpu: '5',  freq: 440.00 },
      { note: 'B4',  jianpu: '6',  freq: 493.88 },
      { note: 'D5',  jianpu: '1̇', freq: 587.33 },
    ],
    notes15: [
      { note: 'A3',  jianpu: '5̣', freq: 220.00 },
      { note: 'B3',  jianpu: '6̣', freq: 246.94 },
      { note: 'C#4', jianpu: '7̣', freq: 277.18 },
      { note: 'D4',  jianpu: '1',  freq: 293.66 },
      { note: 'E4',  jianpu: '2',  freq: 329.63 },
      { note: 'F#4', jianpu: '3',  freq: 369.99 },
      { note: 'G4',  jianpu: '4',  freq: 392.00 },
      { note: 'A4',  jianpu: '5',  freq: 440.00 },
      { note: 'B4',  jianpu: '6',  freq: 493.88 },
      { note: 'C#5', jianpu: '7',  freq: 554.37 },
      { note: 'D5',  jianpu: '1̇', freq: 587.33 },
      { note: 'E5',  jianpu: '2̇', freq: 659.25 },
      { note: 'F#5', jianpu: '3̇', freq: 739.99 },
      { note: 'G5',  jianpu: '4̇', freq: 783.99 },
      { note: 'A5',  jianpu: '5̇', freq: 880.00 },
    ],
  },
  'g-major': {
    id: 'g-major',
    name10: 'G 大調 (10音溫潤)',
    name15: 'G 大調 (15音原調)',
    shortName: 'G 大調',
    description10: '低沉溫潤（D3–G4），帶大提琴般渾厚共鳴',
    description15: '低沉渾厚（D3–D5），原調演奏巴赫 G 大調大提琴組曲',
    accentColor: '#7ec8e3',
    notes10: [
      { note: 'D3',  jianpu: '5̣', freq: 146.83 },
      { note: 'E3',  jianpu: '6̣', freq: 164.81 },
      { note: 'F#3', jianpu: '7̣', freq: 185.00 },
      { note: 'G3',  jianpu: '1',  freq: 196.00 },
      { note: 'A3',  jianpu: '2',  freq: 220.00 },
      { note: 'B3',  jianpu: '3',  freq: 246.94 },
      { note: 'C4',  jianpu: '4',  freq: 261.63 },
      { note: 'D4',  jianpu: '5',  freq: 293.66 },
      { note: 'E4',  jianpu: '6',  freq: 329.63 },
      { note: 'G4',  jianpu: '1̇', freq: 392.00 },
    ],
    notes15: [
      { note: 'D3',  jianpu: '5̣', freq: 146.83 },
      { note: 'E3',  jianpu: '6̣', freq: 164.81 },
      { note: 'F#3', jianpu: '7̣', freq: 185.00 },
      { note: 'G3',  jianpu: '1',  freq: 196.00 },
      { note: 'A3',  jianpu: '2',  freq: 220.00 },
      { note: 'B3',  jianpu: '3',  freq: 246.94 },
      { note: 'C4',  jianpu: '4',  freq: 261.63 },
      { note: 'D4',  jianpu: '5',  freq: 293.66 },
      { note: 'E4',  jianpu: '6',  freq: 329.63 },
      { note: 'F#4', jianpu: '7',  freq: 369.99 },
      { note: 'G4',  jianpu: '1̇', freq: 392.00 },
      { note: 'A4',  jianpu: '2̇', freq: 440.00 },
      { note: 'B4',  jianpu: '3̇', freq: 493.88 },
      { note: 'C5',  jianpu: '4̇', freq: 523.25 },
      { note: 'D5',  jianpu: '5̇', freq: 587.33 },
    ],
  },
  'g-pentatonic': {
    id: 'g-pentatonic',
    name10: 'G 五聲音階 (10音禪意)',
    name15: 'G 五聲音階 (15音禪意)',
    shortName: 'G 五聲',
    description10: '兩組八度五聲音階，隨手敲擊皆和諧動聽',
    description15: '三組八度五聲音階，隨手敲擊皆和諧空靈',
    accentColor: '#a8b5ff',
    notes10: [
      { note: 'D3', jianpu: '5̣', freq: 146.83 },
      { note: 'E3', jianpu: '6̣', freq: 164.81 },
      { note: 'G3', jianpu: '1',  freq: 196.00 },
      { note: 'A3', jianpu: '2',  freq: 220.00 },
      { note: 'B3', jianpu: '3',  freq: 246.94 },
      { note: 'D4', jianpu: '5',  freq: 293.66 },
      { note: 'E4', jianpu: '6',  freq: 329.63 },
      { note: 'G4', jianpu: '1̇', freq: 392.00 },
      { note: 'A4', jianpu: '2̇', freq: 440.00 },
      { note: 'B4', jianpu: '3̇', freq: 493.88 },
    ],
    notes15: [
      { note: 'D3', jianpu: '5̣', freq: 146.83 },
      { note: 'E3', jianpu: '6̣', freq: 164.81 },
      { note: 'G3', jianpu: '1',  freq: 196.00 },
      { note: 'A3', jianpu: '2',  freq: 220.00 },
      { note: 'B3', jianpu: '3',  freq: 246.94 },
      { note: 'D4', jianpu: '5',  freq: 293.66 },
      { note: 'E4', jianpu: '6',  freq: 329.63 },
      { note: 'G4', jianpu: '1̇', freq: 392.00 },
      { note: 'A4', jianpu: '2̇', freq: 440.00 },
      { note: 'B4', jianpu: '3̇', freq: 493.88 },
      { note: 'D5', jianpu: '5̇', freq: 587.33 },
      { note: 'E5', jianpu: '6̇', freq: 659.25 },
      { note: 'G5', jianpu: '1̈', freq: 783.99 },
      { note: 'A5', jianpu: '2̈', freq: 880.00 },
      { note: 'B5', jianpu: '3̈', freq: 987.77 },
    ],
  },
  'a-minor': {
    id: 'a-minor',
    name10: 'A 小調 (10音夜曲)',
    name15: 'A 小調 (15音夜曲)',
    shortName: 'A 小調',
    description10: '深沉柔美，帶有靜謐神秘的夜晚氛圍（E3–A4）',
    description15: '深沉柔美，帶有神秘與靜謐的夜晚氛圍（E3–G5）',
    accentColor: '#e09bb5',
    notes10: [
      { note: 'E3', jianpu: '3̣', freq: 164.81 },
      { note: 'G3', jianpu: '5̣', freq: 196.00 },
      { note: 'A3', jianpu: '6̣', freq: 220.00 },
      { note: 'B3', jianpu: '7̣', freq: 246.94 },
      { note: 'C4', jianpu: '1',  freq: 261.63 },
      { note: 'D4', jianpu: '2',  freq: 293.66 },
      { note: 'E4', jianpu: '3',  freq: 329.63 },
      { note: 'F4', jianpu: '4',  freq: 349.23 },
      { note: 'G4', jianpu: '5',  freq: 392.00 },
      { note: 'A4', jianpu: '6',  freq: 440.00 },
    ],
    notes15: [
      { note: 'E3', jianpu: '3̣', freq: 164.81 },
      { note: 'G3', jianpu: '5̣', freq: 196.00 },
      { note: 'A3', jianpu: '6̣', freq: 220.00 },
      { note: 'B3', jianpu: '7̣', freq: 246.94 },
      { note: 'C4', jianpu: '1',  freq: 261.63 },
      { note: 'D4', jianpu: '2',  freq: 293.66 },
      { note: 'E4', jianpu: '3',  freq: 329.63 },
      { note: 'F4', jianpu: '4',  freq: 349.23 },
      { note: 'G4', jianpu: '5',  freq: 392.00 },
      { note: 'A4', jianpu: '6',  freq: 440.00 },
      { note: 'B4', jianpu: '7',  freq: 493.88 },
      { note: 'C5', jianpu: '1̇', freq: 523.25 },
      { note: 'D5', jianpu: '2̇', freq: 587.33 },
      { note: 'E5', jianpu: '3̇', freq: 659.25 },
      { note: 'G5', jianpu: '5̇', freq: 783.99 },
    ],
  },
};

export function getScale(scaleId, noteCount = 15) {
  const base = SCALES[scaleId] || SCALES['c-major'];
  const count = noteCount === 10 ? 10 : 15;
  return {
    id: base.id,
    noteCount: count,
    name: count === 10 ? base.name10 : base.name15,
    shortName: base.shortName,
    description: count === 10 ? base.description10 : base.description15,
    accentColor: base.accentColor,
    notes: count === 10 ? base.notes10 : base.notes15,
  };
}
