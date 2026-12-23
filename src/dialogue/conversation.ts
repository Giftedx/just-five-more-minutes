/**
 * Who is talking, how much of it has come out, and whose turn it is next.
 * Pure: time goes in, words come out a letter at a time.
 */
export type Speaker = 'mum' | 'mike';
export type MumMood = 'warm' | 'dry' | 'stern' | 'amused' | 'shocked';

export interface Line {
  who: Speaker;
  text: string;
  mood?: MumMood;
  /** Half-heard, through a wall of goblins. */
  muffled?: boolean;
  /** Hers, and not said. */
  thought?: boolean;
  /** Shouted from another room, so no face goes with it. */
  offstage?: boolean;
  /** Said with a keyboard, inside Mudwick. */
  typed?: boolean;
  /** Somebody else entirely, who has a name but not a face. */
  as?: string;
  /** Seconds to leave it up once it is all out. */
  hold?: number;
}

export interface Question {
  options: readonly string[];
  /** What each answer sets in motion. */
  onAnswer: (option: number) => void;
}

/** Letters per second. Mum does not rush, but she does not dawdle. */
export const TYPE_SPEED = 46;
/** Small breaths, in letters. */
const PAUSES: Readonly<Record<string, number>> = { '.': 9, '!': 8, '?': 9, ',': 4, '…': 10, '—': 5, ':': 5 };

export const readingTime = (text: string): number => 0.9 + text.length * 0.034;

const NOTHING: readonly string[] = [];

export class Conversation {
  private queue: Line[] = [];
  private line: Line | null = null;
  private question: Question | null = null;
  /** The question waits here until its line has been asked. */
  private pending: Question | null = null;
  private progress = 0;
  private breath = 0;
  private held = 0;
  /** Called for every letter that is not a space, for the babble. */
  onLetter: ((who: Speaker, letter: string, line: Line) => void) | null = null;
  onLine: ((line: Line) => void) | null = null;

  get current(): Line | null {
    return this.line;
  }

  /** Nothing said, nothing owed. */
  get idle(): boolean {
    return this.line === null && this.queue.length === 0;
  }

  get shown(): number {
    return Math.floor(this.progress);
  }

  get typing(): boolean {
    return this.line !== null && this.progress < this.line.text.length;
  }

  /** Lips move while letters arrive, and close for commas. */
  get talking(): Speaker | null {
    return this.typing && this.breath <= 0 ? this.line!.who : null;
  }

  get options(): readonly string[] {
    return this.question?.options ?? NOTHING;
  }

  /** Mum has a question outstanding, whether or not she has finished asking it. */
  get asking(): boolean {
    return this.question !== null || this.pending !== null;
  }

  /** Drop everything and say this. */
  start(lines: readonly Line[], question?: Question): void {
    this.queue = [...lines];
    this.question = null;
    this.pending = question ?? null;
    this.next();
  }

  /** Say this when there is a gap. Returns false if there is not going to be one. */
  aside(...lines: readonly Line[]): boolean {
    if (this.asking) return false;
    this.queue.push(...lines);
    if (!this.line) this.next();
    return true;
  }

  /** Answer 1-4, at any point after she opens her mouth. */
  answer(option: number): boolean {
    const q = this.question ?? this.pending;
    if (!q || option < 1 || option > q.options.length) return false;
    this.question = null;
    this.pending = null;
    this.queue = [];
    this.line = null;
    q.onAnswer(option);
    return true;
  }

  /** The moment passed. */
  withdraw(): void {
    this.question = null;
    this.pending = null;
    this.queue = [];
    this.line = null;
  }

  /** Impatience: finish the sentence, or the silence after it. */
  hurry(): void {
    if (!this.line) return;
    if (this.typing) {
      this.progress = this.line.text.length;
      this.breath = 0;
    } else if (!this.question) this.held = Infinity;
  }

  update(dt: number): void {
    const line = this.line;
    if (!line) return;
    if (this.typing) {
      let budget = dt * TYPE_SPEED;
      while (budget > 0 && this.progress < line.text.length) {
        if (this.breath > 0) {
          const rest = Math.min(this.breath, budget);
          this.breath -= rest;
          budget -= rest;
          continue;
        }
        const step = Math.min(1 - (this.progress % 1), budget);
        const before = Math.floor(this.progress);
        this.progress = Math.min(line.text.length, this.progress + step + 1e-9);
        budget -= step;
        const after = Math.floor(this.progress);
        if (after === before) continue;
        const letter = line.text[before]!;
        if (letter.trim()) this.onLetter?.(line.who, letter, line);
        const following = line.text[after];
        this.breath = following === ' ' ? (PAUSES[letter] ?? 0) : 0;
      }
      return;
    }
    if (this.pending && this.queue.length === 0) {
      this.question = this.pending;
      this.pending = null;
      return;
    }
    if (this.question) return;
    this.held += dt;
    if (this.held >= (line.hold ?? readingTime(line.text))) this.next();
  }

  private next(): void {
    this.line = this.queue.shift() ?? null;
    this.progress = 0;
    this.breath = 0;
    this.held = 0;
    if (this.line) this.onLine?.(this.line);
  }
}
