/**
 * "Mudwick Green", for one flute, one harp and a sound card with opinions.
 * Two bars of a phrase per string; a digit is a scale degree in D dorian,
 * ' raises it an octave, . holds, - rests. Eight steps to the bar.
 */
export interface Note { step: number; midi: number; length: number; voice: 'flute' | 'harp' | 'bass' | 'drum' }

const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const D4 = 62;

const LEAD: readonly string[] = [
  '1..34.3. 5...4.3.', '4..32.1. 2...-...', '1..34.5. 7...6.5.', '4.5.3.2. 1...-...',
  "5..67.5. 1'...7.6.", '5..43.4. 5...-...', "5..67.1'. 2'...1'.7.", '5.4.3.2. 1...-...',
  '-.3.4.5. 6...5.4.', '3..45.3. 2...-...', '-.3.4.5. 6..71\'.6.', '5...4... 3.2.1...',
  "1'...7.6. 5...3.5.", '6...5.4. 3...-...', '4..56.4. 5..43.2.', '1....... ----....',
];
/** One chord per bar, as degrees of the scale. */
const CHORDS: readonly number[] = [
  1, 3, 7, 2, 1, 3, 7, 1, 3, 4, 7, 3, 3, 7, 7, 1,
  4, 1, 3, 2, 4, 1, 7, 3, 3, 1, 4, 3, 7, 5, 1, 1,
];
export const STEPS = CHORDS.length * 8;
/** Seconds per eighth note. */
export const STEP_SECONDS = 60 / 104 / 2;

const degree = (d: number, octave = 0): number => D4 + octave * 12 + DORIAN[(d - 1) % 7]! + Math.floor((d - 1) / 7) * 12;

function parseLead(): Note[] {
  const notes: Note[] = [];
  LEAD.forEach((phrase, p) => {
    let step = p * 16;
    for (const [i, c] of [...phrase].entries()) {
      if (c === ' ' || c === "'") continue;
      if (c >= '1' && c <= '7') notes.push({ step, midi: degree(Number(c), phrase[i + 1] === "'" ? 1 : 0), length: 1, voice: 'flute' });
      else if (c === '.' && notes.length) notes[notes.length - 1]!.length++;
      step++;
    }
  });
  return notes;
}

function accompany(): Note[] {
  const notes: Note[] = [];
  CHORDS.forEach((root, bar) => {
    const at = bar * 8;
    const triad = [root, root + 2, root + 4, root + 7];
    // The harpist has one pattern and is proud of it.
    [0, 2, 1, 2, 3, 2, 1, 2].forEach((v, i) => notes.push({ step: at + i, midi: degree(triad[v]!, -1), length: 2, voice: 'harp' }));
    notes.push({ step: at, midi: degree(root, -2), length: 4, voice: 'bass' }, { step: at + 5, midi: degree(root + 4, -2), length: 3, voice: 'bass' });
    if (bar >= 8) for (const i of [0, 3, 6]) notes.push({ step: at + i, midi: i === 0 ? 40 : 52, length: 1, voice: 'drum' });
  });
  return notes;
}

/** Mudwick has one tune, and four ways of not letting on. `pass` counts the times round. */
export function rests({ step, voice }: Note, pass: number): boolean {
  const second = step >= STEPS / 2;
  switch (pass % 4) {
    // The flautist has a sit down.
    case 1: return voice === 'flute' && !second;
    // Just the two of them, and then everybody.
    case 2: return !second && voice !== 'flute' && voice !== 'harp';
    // The drummer goes home early.
    case 3: return voice === 'drum' || (second && voice === 'bass' && step % 8 !== 0);
    default: return false;
  }
}

/** Semitones. A different part of the week is a different part of the map. */
export const KEY: readonly number[] = [0, 2, -3, -1, 0];

/** How much of it she takes on at once. */
export const VERSE = 32;

/**
 * Mum, joining in from the kitchen, an octave down and through a floor. By
 * night: how many semitones out she is. She is learning it. Nobody has asked why.
 */
export function hummed({ step, midi, length }: Note, night: number): number {
  const out = night === 1 ? (step % 5 > 2 ? -1 : 0) : night === 2 ? (length > 3 ? 1 : 0) : 0;
  return midi - 12 + out;
}

export const TUNE: readonly Note[] = [...parseLead(), ...accompany()].sort((a, b) => a.step - b.step);
