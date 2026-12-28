/**
 * What the keyboard did, for people holding the whole house in two hands:
 * bits of masking tape stuck round the monitor, and slips of paper to answer
 * his mother with.
 */
import { CHAT_MAX } from '../mmo/client/chat';
import { button, el } from './dom';

export interface ThumbsView {
  /** He is playing. Otherwise there is nothing to press. */
  live: boolean;
  seated: boolean;
  /** The chair is his to get in and out of. */
  chair: boolean;
  /** In the chair, and not looking at the screen. */
  away: boolean;
  /** Mudwick is up, so there is an essay to hide behind and people to talk to. */
  online: boolean;
  essay: boolean;
  /** It has been done, and is on the fridge. */
  handedIn: boolean;
  /** Halfway through saying something to Mudwick. */
  typing: boolean;
  replies: readonly string[];
  /** CSS pixels of the bottom of the window with her question on. */
  paper: number;
  /** 0..1 of her patience, or null if she has all night. */
  patience: number | null;
}

export interface ThumbsHandlers {
  pause(): void;
  chair(): void;
  /** Hold to look at the door. */
  door(on: boolean): void;
  screen(): void;
  essay(): void;
  talk(on: boolean): void;
  draft(text: string): void;
  send(): void;
  answer(option: number): void;
}

export class Thumbs {
  readonly root = el('div', 'thumbs');
  private readonly chair: HTMLButtonElement;
  private readonly door: HTMLButtonElement;
  private readonly essay: HTMLButtonElement;
  private readonly talk: HTMLButtonElement;
  private readonly slips = el('div', 'slips');
  private readonly fuse = el('i', 'fuse');
  private readonly say = el('form', 'say');
  private readonly words = el('input', '');
  private asked: readonly string[] | null = null;
  private away = false;

  constructor(parent: HTMLElement, private readonly on: ThumbsHandlers) {
    const tape = (label: string, run: () => void): HTMLButtonElement => button('tape', label, run);
    const pause = tape('II', () => on.pause());
    pause.setAttribute('aria-label', 'Pause');
    pause.classList.add('is-pause');
    this.chair = tape('', () => on.chair());
    this.door = tape('', () => {
      if (this.away) on.screen();
    });
    const look = (held: boolean) => (): void => {
      if (!held || !this.away) on.door(held);
    };
    this.door.addEventListener('pointerdown', look(true));
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) this.door.addEventListener(type, look(false));
    this.essay = tape('', () => on.essay());
    this.talk = tape('Say', () => {
      on.talk(true);
      this.listen();
    });
    Object.assign(this.words, { type: 'text', enterKeyHint: 'send', autocomplete: 'off', maxLength: CHAT_MAX, placeholder: 'Say something to Mudwick' });
    this.words.setAttribute('aria-label', 'Say something to Mudwick');
    this.words.addEventListener('input', () => on.draft(this.words.value));
    this.words.addEventListener('blur', () => on.talk(false));
    this.say.append(this.words);
    this.say.addEventListener('submit', (e) => {
      e.preventDefault();
      on.send();
    });
    this.root.append(pause, el('div', 'left', this.door, this.chair), el('div', 'right', this.essay, this.talk), el('div', 'asking', this.fuse, this.slips), this.say);
    parent.append(this.root);
  }

  /** Has to happen while the finger is still warm, or a phone will not open its keyboard. */
  listen(): void {
    this.say.hidden = false;
    this.words.value = '';
    this.words.focus({ preventScroll: true });
  }

  /** How far in from each side of the window it is safe to write anything. */
  get inset(): { left: number; right: number } {
    const { paddingLeft, paddingRight } = getComputedStyle(this.root);
    return { left: parseFloat(paddingLeft) || 0, right: parseFloat(paddingRight) || 0 };
  }

  update(v: ThumbsView): void {
    if (this.root.hidden === v.live) this.root.hidden = !v.live;
    if (!v.live) return;
    const asking = v.replies.length > 0;
    this.away = v.away;
    const put = (b: HTMLButtonElement, label: string, show: boolean): void => {
      if (b.textContent !== label) b.textContent = label;
      if (b.hidden === show) b.hidden = !show;
    };
    put(this.chair, v.seated ? 'Get up' : 'Sit down', v.chair);
    put(this.door, v.away ? 'Screen' : 'Door', v.seated);
    put(this.essay, v.essay ? 'Goblins' : 'Essay', v.seated && !v.away && v.online && !v.handedIn && !asking);
    put(this.talk, 'Say', v.seated && !v.away && v.online && !v.essay && !asking);
    if (!v.typing && !this.say.hidden) {
      this.say.hidden = true;
      this.words.blur();
    }
    if (v.replies !== this.asked) {
      this.asked = v.replies;
      this.slips.replaceChildren(...v.replies.map((text, i) => button('slip', text, () => this.on.answer(i + 1))));
    }
    this.root.style.setProperty('--paper-top', `${v.paper}px`);
    const showFuse = asking && v.patience !== null;
    if (this.fuse.hidden === showFuse) this.fuse.hidden = !showFuse;
    if (showFuse && v.patience !== null) this.fuse.style.scale = `${v.patience.toFixed(3)} 1`;
  }

  dispose(): void {
    this.root.remove();
  }
}
