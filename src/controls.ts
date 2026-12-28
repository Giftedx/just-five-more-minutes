/**
 * One mouse, one keyboard, ten thumbs. Everything he does with his actual
 * hands arrives here, and leaves as something Mike meant to do.
 */
import * as THREE from 'three';
import type { Sound } from './audio/sound';
import type { Conversation } from './dialogue/conversation';
import type { Choice, Hands } from './hands';
import type { MudwickClient } from './mmo/client/client';
import { SCREEN_H, SCREEN_W } from './mmo/client/screens';
import { MENU_ROW, type DialogueView, type Label } from './mmo/client/ui';
import { drawer } from './save';
import { Fingers, listen, type Grip } from './ui/fingers';
import type { Overlay } from './ui/overlay';
import type { Corner } from './ui/sheet';
import { Thumbs } from './ui/thumbs';
import type { Notes } from './world/notes';
import type { Rig } from './world/rig';

interface Menu { choices: Choice[]; hover: number; travel: number; at?: Corner }

/** What there is to be in control of. */
export interface House {
  readonly root: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly state: string;
  /** He is allowed to touch things. */
  readonly playable: boolean;
  /** Look away, and it waits for you. */
  readonly patient: boolean;
  /** He has budged up. */
  readonly beside: boolean;
  readonly rig: Rig;
  readonly client: MudwickClient;
  readonly hands: Hands;
  readonly notes: Notes;
  readonly talk: Conversation;
  readonly view: DialogueView | null;
  readonly overlay: Overlay;
  readonly sound: Sound;
  readonly door: THREE.Vector3;
  pause(on: boolean): void;
  sit(): void;
  stand(): void;
  goAndSit(): void;
  homework(): void;
  glanceAt(): THREE.Vector3;
  resize(): void;
}

const MOUSE = 'j5mm-mouse';
const DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'] as const;
const NUMPAD = ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'] as const;
const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

export class Controls {
  menu: Menu | null = null;
  /** The last thing to touch the house was a finger. */
  touch = false;
  thumbs: Thumbs | null = null;
  /** What the last tap turned out to mean, for a moment. */
  meant: { label: Label & { more: number }; left: number } | null = null;
  /** Where the mouse is, from the middle of the window. */
  idle = { x: 0, y: 0 };
  /** Seconds since he did anything at all. */
  sinceAct = 0;
  /** How far his neck goes for how far his hand does. */
  feel = Math.min(3, Math.max(0.3, Number(drawer.getItem(MOUSE)) || 1));
  /** Pointer lock is not to be had here, so the ordinary mouse will do. */
  loose = false;
  private locked = false;
  /** It has been asked for, and has not arrived. */
  private grabbed = false;
  private readonly undo: (() => void)[] = [];
  private readonly fingers: Fingers;

  constructor(private readonly house: House) {
    this.fingers = new Fingers(this.grip);
  }

  setFeel(v: number): void {
    this.feel = v;
    drawer.setItem(MOUSE, String(v));
  }

  /** No key-up or touch-end is guaranteed after a focus change. */
  letGo(): void {
    this.fingers.letGo();
    this.house.rig.keys.clear();
    this.house.rig.glance(false, this.house.door);
  }

  release(): void {
    this.letGo();
    this.locked = this.loose = false;
    this.house.canvas.classList.remove('is-playing');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  dispose(): void {
    for (const fn of this.undo) fn();
    this.release();
    this.thumbs?.dispose();
  }

  /** Everything that can be pressed, moved, tapped or let go of. */
  wire(): void {
    const on = <T extends Event>(to: EventTarget, type: string, fn: (e: T) => void): void => {
      to.addEventListener(type, fn as EventListener);
      this.undo.push(() => to.removeEventListener(type, fn as EventListener));
    };
    // A browser that has been touched pretends, for a moment, that it was a mouse.
    let touched = -Infinity;
    on<TouchEvent>(document, 'touchstart', () => {
      touched = performance.now();
      this.useHand(true);
    });
    on<TouchEvent>(document, 'touchend', () => {
      touched = performance.now();
    });
    on<MouseEvent>(document, 'mousemove', (e) => {
      if (performance.now() - touched < 900) return;
      this.idle = { x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 };
      if (!this.house.playable) return;
      this.useHand(false);
      if (this.loose && this.house.rig.onScreen && !this.menu && Math.max(Math.abs(this.idle.x), Math.abs(this.idle.y)) < 0.46) {
        this.point(e.clientX, e.clientY);
        return;
      }
      // Taking hold of the mouse moves it to the middle, and that is not him turning his head.
      if (this.grabbed) {
        this.grabbed = document.pointerLockElement !== this.house.canvas;
        return;
      }
      const cap = (v: number): number => Math.max(-240, Math.min(240, v));
      this.moved(cap(e.movementX), cap(e.movementY));
    });
    on<MouseEvent>(this.house.canvas, 'mousedown', (e) => {
      if (!this.house.playable || performance.now() - touched < 900) return;
      if (!this.locked) this.grabMouse();
      if (e.button === 0) this.press('left');
      else if (e.button === 2) this.press('right');
    });
    on(document, 'contextmenu', (e) => {
      // On paper, a right click is only a right click. Somebody may want to keep the photograph.
      if (this.house.playable) e.preventDefault();
    });
    on<WheelEvent>(document, 'wheel', (e) => {
      if (this.menu) this.menu.hover = Math.max(0, Math.min(this.menu.choices.length - 1, this.menu.hover + Math.sign(e.deltaY)));
    });
    on<KeyboardEvent>(document, 'keydown', (e) => {
      if (!this.house.playable || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
      if (this.chat(e)) {
        e.preventDefault();
        return;
      }
      if (e.repeat || e.altKey) return;
      if (this.key(e.code)) e.preventDefault();
    });
    on<KeyboardEvent>(document, 'keyup', (e) => {
      this.house.rig.keys.delete(e.code);
      if (e.code === 'Space') this.house.rig.glance(false, this.house.door);
    });
    on(document, 'pointerlockchange', () => {
      const has = document.pointerLockElement === this.house.canvas;
      if (this.locked && !has && this.house.playable) this.house.pause(true);
      this.locked = has;
      if (has) this.loose = false;
    });
    this.undo.push(listen(this.house.canvas, this.fingers, () => this.useHand(true)));
    on(document, 'pointerlockerror', () => {
      this.grabbed = false;
      this.loose = true;
    });
    // Whatever he was holding down, the page will not hear about him letting go.
    const away = (): void => {
      this.letGo();
      if (document.hidden && this.house.playable && this.house.patient) this.house.pause(true);
    };
    on(document, 'visibilitychange', away);
    on(window, 'blur', away);
  }

  grabMouse(): void {
    this.locked = false;
    if (this.touch) return;
    this.grabbed = document.pointerLockElement !== this.house.canvas;
    const failed = (): void => {
      this.grabbed = false;
      this.loose = true;
    };
    try {
      const asked = this.house.canvas.requestPointerLock() as Promise<void> | undefined;
      asked?.catch?.(failed);
    } catch {
      failed();
    }
  }

  moved(dx: number, dy: number): void {
    const { menu, house: { rig, client } } = this;
    dx *= this.feel;
    dy *= this.feel;
    if (menu) {
      menu.travel += dy;
      while (Math.abs(menu.travel) > 13) {
        menu.hover = Math.max(0, Math.min(menu.choices.length - 1, menu.hover + Math.sign(menu.travel)));
        menu.travel -= Math.sign(menu.travel) * 13;
      }
      return;
    }
    // The first time down, he is looking for the chair. The cursor can wait in the middle.
    if (rig.seated && rig.sit < 0.85 && rig.sitSeconds > 1.2) return;
    rig.look(dx, dy);
    if (this.house.hands.errand && Math.abs(dx) + Math.abs(dy) > 3) this.house.hands.errand.watch = false;
    if (rig.onScreen) client.movePointer(rig.gaze.cursor.x, rig.gaze.cursor.y);
  }

  /** The ordinary cursor, or a finger, and what it is on. */
  private point(x: number, y: number): boolean {
    const { rig } = this.house;
    const at = rig.sit > 0.7 ? rig.under(this.toView(x, y)) : null;
    if (!at) return false;
    const on = at.x >= 0 && at.y >= 0 && at.x < SCREEN_W && at.y < SCREEN_H;
    if (!on && this.touch) return false;
    rig.gaze.refocus({ x: Math.max(0, Math.min(SCREEN_W - 1, at.x)), y: Math.max(0, Math.min(SCREEN_H - 1, at.y)) });
    this.house.client.movePointer(rig.gaze.cursor.x, rig.gaze.cursor.y);
    return true;
  }

  private toView(x: number, y: number): THREE.Vector2 {
    return new THREE.Vector2((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2);
  }

  /** Whichever he used last is the one he has. */
  useHand(on: boolean): void {
    if (on === this.touch) return;
    this.touch = on;
    this.letGo();
    if (on && document.pointerLockElement) {
      this.locked = false;
      document.exitPointerLock();
    }
    this.menu = null;
    this.house.hands.aim.set(0, 0);
    this.house.client.fat = on;
    MENU_ROW.h = on ? 24 : 12;
    if (on) this.loose = false;
    this.thumbs?.dispose();
    this.thumbs = on ? new Thumbs(this.house.root, {
      pause: () => this.house.pause(true),
      chair: () => (this.house.rig.seated ? this.house.stand() : this.house.goAndSit()),
      door: (held) => this.house.rig.glance(held, this.house.glanceAt()),
      screen: () => this.house.rig.refocus(),
      essay: () => this.house.homework(),
      talk: (say) => this.house.client.talk(say),
      draft: (text) => {
        this.house.client.compose(text);
        this.house.sound.key();
      },
      send: () => this.house.client.send(),
      answer: (option) => {
        if (this.house.talk.answer(option)) this.house.sound.key();
      },
    }) : null;
    this.house.resize();
  }

  /** On a telephone, every pixel is a pixel of goblin. Not every telephone agrees. */
  fillPhone(): void {
    if (!this.touch || Math.min(screen.width, screen.height) > 600) return;
    const sideways = (): void => {
      const { orientation } = screen as unknown as { orientation?: { lock?: (way: string) => Promise<void> } };
      orientation?.lock?.('landscape').catch(() => undefined);
    };
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(sideways, () => undefined);
  }

  private readonly grip: Grip = {
    slop: () => (this.house.rig.onScreen ? 34 : 12),
    tap: (x, y) => {
      if (!this.house.playable) return;
      const { menu, house: { rig, client } } = this;
      this.sinceAct = 0;
      if (menu) {
        menu.hover = this.house.overlay.rowAt(x, y);
        this.press('left');
      } else if (this.house.view && this.house.overlay.onPaper(x, y)) this.house.talk.hurry();
      else if (rig.onScreen) {
        const choosing = client.choosing;
        if (!this.point(x, y)) return;
        // Next to a menu means none of the above, as it always has.
        if (choosing && !client.choosing) return;
        this.press('left');
        if (client.typing) this.thumbs?.listen();
      } else {
        this.house.hands.aim.copy(this.toView(x, y));
        this.house.hands.look();
        const [first, ...rest] = this.house.hands.choices();
        if (first) this.meant = { label: { ...first, more: rest.length }, left: 1.6 };
        this.press('left');
      }
    },
    hold: (x, y) => {
      if (!this.house.playable) return;
      navigator.vibrate?.(12);
      if (this.menu) this.menu = null;
      if (this.house.rig.onScreen) {
        if (this.point(x, y)) this.press('right');
        return;
      }
      this.house.hands.aim.copy(this.toView(x, y));
      this.house.hands.look();
      this.press('right');
      const opened = this.menu as Menu | null;
      if (opened) Object.assign(opened, { at: { x, y }, hover: -1 });
    },
    drag: (dx, dy) => {
      if (!this.house.playable || this.menu || this.house.beside) return;
      if (this.house.hands.errand) this.house.hands.errand.watch = false;
      this.house.rig.drag(dx * this.feel, dy * this.feel);
    },
    drop: () => this.house.rig.drop(),
  };

  private press(button: 'left' | 'right'): void {
    this.sinceAct = 0;
    if (this.menu) {
      const chosen = button === 'left' ? this.menu.choices[this.menu.hover] : undefined;
      this.menu = null;
      chosen?.run();
      return;
    }
    if (this.house.rig.onScreen) {
      this.house.sound.mouse();
      const note = this.house.notes.over(this.house.rig.gaze.cursor);
      if (note && this.house.rig.sit > 0.7) {
        if (button === 'left') this.house.hands.peel(note);
        else this.house.hands.examine('note');
        return;
      }
      if (this.house.rig.sit > 0.7) this.house.client.press(button);
      return;
    }
    const choices = this.house.hands.choices();
    if (button === 'right') {
      if (choices.length) this.menu = { choices: [...choices, { label: 'Cancel', run: () => undefined }], hover: 0, travel: 0 };
      this.house.sound.mudwick('click');
      return;
    }
    if (choices[0]) choices[0].run();
    // There is nothing on the ceiling. He may as well look at the screen.
    else this.house.rig.refocus();
  }

  /** While he is talking to Mudwick, W is a letter. */
  private chat(e: KeyboardEvent): boolean {
    const { client, talk } = this.house;
    // Mum does not stop him typing. Nothing stops him typing.
    if (!client.typing || !this.house.rig.onScreen || (talk.options.length && /^\d$/.test(e.key)) || e.key.startsWith('Arrow')) return false;
    this.sinceAct = 0;
    if (e.code === 'Escape') {
      client.talk(false);
      return true;
    }
    if (e.key === 'Enter') {
      if (e.repeat) return true;
      client.send();
    } else if (e.key === 'Backspace') client.erase();
    else if (e.key.length === 1) client.type(e.key);
    else return e.key === 'Dead';
    this.house.sound.key();
    return true;
  }

  private key(code: string): boolean {
    this.sinceAct = 0;
    const answer = Math.max(DIGITS.indexOf(code as (typeof DIGITS)[number]), NUMPAD.indexOf(code as (typeof NUMPAD)[number]));
    if (answer >= 0) {
      if (this.house.talk.answer(answer + 1)) this.house.sound.key();
      return true;
    }
    if (WALK_KEYS.has(code)) {
      this.house.hands.errand = null;
      if (this.house.rig.seated && this.house.state === 'playing') this.house.stand();
      this.house.rig.keys.add(code);
      return true;
    }
    switch (code) {
      case 'ShiftLeft': this.house.rig.keys.add(code); return true;
      case 'KeyE':
        if (this.menu) this.press('left');
        else if (this.house.rig.seated) this.house.stand();
        else this.house.hands.choices()[0]?.run();
        return true;
      // With the mouse locked, the browser hears this one first, and losing the lock pauses instead.
      case 'Escape': this.house.pause(true); return true;
      case 'KeyF': this.house.homework(); return true;
      case 'Space': this.house.rig.glance(true, this.house.glanceAt()); return true;
      case 'Enter':
      case 'NumpadEnter':
        if (this.house.rig.onScreen && this.house.rig.sit > 0.7) this.house.client.talk();
        else this.house.talk.hurry();
        return true;
      default: return false;
    }
  }

  /** Without pointer lock a mouse runs out of window. Keep turning anyway. */
  nudge(dt: number): void {
    const push = (v: number): number => Math.sign(v) * Math.max(0, Math.abs(v) - 0.42) * 12000 * dt;
    if (this.menu) return;
    // At the screen, only the sides count. The top of the window is where the other tabs are.
    if (this.house.rig.onScreen) this.house.rig.look(Math.abs(this.idle.x) > 0.47 ? push(this.idle.x) : 0, 0);
    else this.house.rig.look(push(this.idle.x), push(this.idle.y) * 0.5);
  }
}
