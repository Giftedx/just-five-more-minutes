/**
 * One boy, one bedroom, one camera, one frame at a time. This file owns the
 * loop and the wiring; it does not own any of the jokes.
 */
import * as THREE from 'three';
import { Sound } from './audio/sound';
import { KEY } from './audio/tune';
import { Conversation, type MumMood } from './dialogue/conversation';
import { epilogueScript } from './dialogue/converse';
import { Examiner, type ExamineId, type Lately } from './dialogue/examine';
import { BLACK_GLASS, HOMEWORK_LINES, HUMMING, NOTES } from './dialogue/script';
import { SESSION_LENGTH } from './director/director';
import { NIGHTS, nightSpec, type NightSpec } from './director/nights';
import { Evening, type Cue, type Witness } from './evening';
import { MudwickClient, TAKEAWAY } from './mmo/client/client';
import { CROSS_MS, MENU_ROW, type DialogueView, type Label, type Tone } from './mmo/client/ui';
import { SCREEN_H, SCREEN_W } from './mmo/client/screens';
import { gearById } from './mmo/sim/gear';
import type { SimEvent } from './mmo/sim/types';
import {
  CAREER_KEY, completeWeek, favouriteExcuse, hasTornCareer, loadCareer, movedOn, recordNight, saveCareer, TORN_KEY, weekComplete, type Career,
} from './score/career';
import { FRIDGE_KEY, loadFridge, pinEnding, pinNight, saveFridge } from './score/fridge';
import { recordReport, type ReportHistorySummary } from './score/history';
import { subjects } from './score/remarks';
import { computeScore } from './score/score';
import { collectedEndingCount, ENDING_ARCHIVE, endingGallery, gradeFor, weekVerdict } from './score/week';
import { createSessionSeed, formatSessionSeed } from './session';
import { drawer } from './save';
import { Fingers, listen, type Grip } from './ui/fingers';
import { showFridge } from './ui/fridge';
import { fingersOnly } from './ui/gate';
import { Overlay, type OnGlass, type OverlayView } from './ui/overlay';
import { LANDING, type Corner } from './ui/sheet';
import { showPause } from './ui/pause';
import { showReport, showVerdict } from './ui/report';
import { Thumbs, type ThumbsView } from './ui/thumbs';
import { showTitle } from './ui/title';
import { ChatHeads } from './world/chathead';
import { aimAt, Clutter, lob, type ItemProp, type Target, type TugPoint } from './world/clutter';
import { buildCrt, type Crt } from './world/crt';
import { disposeTree } from './world/kit';
import { buildKeepsakes } from './world/keepsakes';
import { thriftyLights } from './world/lights';
import { Mum } from './world/mum';
import { Notes, type Note } from './world/notes';
import { Pace, pixelRatio } from './world/pace';
import { Photographer, type Subject } from './world/photographer';
import { PostChain } from './world/post';
import { Reflection } from './world/reflection';
import { FLOOR, wayTo } from './world/path';
import { anglesOf, Rig, turn } from './world/rig';
import { buildRoom, CRT_AT, DOOR, proxyBox, type Hotspot, type RoomWorld } from './world/room';
import { Stage } from './world/stage';

export interface GameOptions {
  speed: number;
  startAt: number;
  skipTitle: boolean;
  seed?: number;
  /** Plays this night without touching the career file. */
  night?: number;
  low?: boolean;
}

type State = 'title' | 'playing' | 'dinner' | 'report' | 'epilogue' | 'verdict';
interface Choice extends Label { run: () => void }
interface Menu { choices: Choice[]; hover: number; travel: number; at?: Corner }
/** "Take Sock", from the far side of the room. */
interface Errand {
  at: THREE.Vector3;
  reach: number;
  run: (() => void) | null;
  /** He keeps his eye on it, until told to look somewhere else. */
  watch: boolean;
  tries: number;
  stuck: number;
  from: { x: number; z: number };
}

const REACH_STANDING = 2.0;
const REACH_SEATED = 1.45;
/** How close his feet get before he bends down. */
const ARM = 0.85;
/** How long the internet takes. */
const DIAL_SECONDS = 3.4;
/** The evening starts by itself if he just sits there admiring the login screen. */
const PATIENCE = 25;
const DOMESTICS = 12;
/** Set once Friday's report is in, until he has been to look at the light under the door. */
const LATE_FRIDAY = 'j5mm-late-friday';
const CAPTIONS = 'j5mm-captions';
/** How long a boy looks at a screen that has gone off. */
const STARE = 1.9;
const AT_THE_DOOR = { x: -0.62, z: 1.42, yaw: -0.5, pitch: -0.17 } as const;
/** 2004's idea of the hardest anybody could possibly be. */
const MUM_LEVEL = { is: 126, you: 3 } as const;
/** Friday, 21:52. Across the carpet towards the light. */
const CREEP = [AT_THE_DOOR, { x: -0.3, z: 1 }, { x: 0.12, z: 0.62 }] as const;
/** Beside her, with his chin about level with the desk. */
const BESIDE = { x: 0.42, z: -0.86 } as const;
/** Long enough to read everything Carol has to say. */
const LINGER = 11.5;
const DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'] as const;
const NUMPAD = ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'] as const;
const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const ease = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate);

export class Game {
  state: State = 'title';
  readonly evening: Evening;
  readonly client: MudwickClient;
  readonly rig: Rig;
  readonly clutter: Clutter;
  readonly stage: Stage;
  readonly room: RoomWorld;
  readonly crt: Crt;
  readonly notes: Notes;
  readonly mirror: Reflection;
  readonly canvas: HTMLCanvasElement;
  /** 0..1. At 1 there is no bedroom, only Mudwick. */
  immersion = 0;
  paused = false;

  private readonly spec: NightSpec;
  private readonly seed: number;
  private readonly practice: boolean;
  private career: Career;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly post: PostChain;
  private readonly heads: ChatHeads;
  private readonly photographer: Photographer;
  private readonly overlay: Overlay;
  private readonly sound = new Sound();
  private readonly mum = new Mum();
  /** The paper hat on the monitor, if he has one. */
  private hat: THREE.Object3D | null = null;
  private readonly examiner = new Examiner();
  private readonly hand = new THREE.Group();
  private readonly spots: Hotspot[] = [];
  private readonly ray = new THREE.Raycaster();
  private readonly door = new THREE.Vector3(DOOR.x, 1.45, DOOR.z);
  private readonly tmp = new THREE.Vector3();
  private readonly undo: (() => void)[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;
  private disposed = false;

  private talk: Conversation;
  private view: DialogueView | null = null;
  private menu: Menu | null = null;
  private target: { spot: Hotspot; distance: number } | null = null;
  private held: ItemProp | null = null;
  /** The bit of carpet he is looking at, if he is looking at carpet. */
  private carpet: THREE.Vector3 | null = null;
  private errand: Errand | null = null;
  private cross: { at: THREE.Vector3; t: number; red: boolean } | null = null;
  private mouth = 0;
  private mouthWant = 0;
  private mood: MumMood = 'warm';

  private locked = false;
  /** Pointer lock is not to be had here, so the ordinary mouse will do. */
  private loose = false;
  private pauseCard: HTMLElement | null = null;
  private title: ReturnType<typeof showTitle> | null = null;
  private card: HTMLElement | null = null;
  private idle = { x: 0, y: 0 };
  /** The last thing to touch the house was a finger. */
  private touch = false;
  private thumbs: Thumbs | null = null;
  /** Where in the view he is pointing. The middle, unless he is using a finger. */
  private readonly aim = new THREE.Vector2();
  /** What the last tap turned out to mean, for a moment. */
  private meant: { label: Label & { more: number }; left: number } | null = null;
  /** The house is in the other room: the window is too small, or the wrong way up. */
  private shelved = false;
  /** There is, for the moment, nothing to draw it with. */
  private lost = false;
  /** Seconds he has been in the chair without looking at the screen. */
  private away = 0;

  private clock = false;
  private waited = 0;
  private dialling = -1;
  private essay = 0;
  private sinceAct = 0;
  private lamp = { on: false, k: 0 };
  private big = 0;
  private endT = 0;
  private endStep = 0;
  private beat = 0;
  private power = 1;
  private shadowAge = 1;
  /** Where the sun and the chair were, last time anybody drew their shadows. */
  private cast = { sun: 0, chair: 0, owed: 0 };
  /** Seconds of picture still worth drawing while the game is paused. */
  private linger = 0;
  private pcAge = 1;
  private silver = 0;
  private ghost = 0;
  /** Mum, one arm out, with a note on the end of it. */
  /** The last of the flash, still on the inside of his eyelids. */
  private dazzle = 0;
  private pressing: { at: THREE.Vector3; left: number } | null = null;
  /** Seconds since he got up. */
  private upFor = 0;
  /** Extra seconds of dinner, if he was at the screen when it went. */
  private stare = 0;
  private wasOnScreen = false;
  private hints = { sit: 0, stand: 0 };
  private readonly pacer = new Pace();

  constructor(private readonly root: HTMLElement, private readonly opts: GameOptions, private readonly onRestart: () => void) {
    this.career = loadCareer(drawer);
    this.practice = opts.night !== undefined;
    this.spec = nightSpec(opts.night ?? this.career.week.night);
    this.seed = opts.seed ?? createSessionSeed();
    const { character, week } = this.career;

    this.client = new MudwickClient({
      seed: this.seed, speed: opts.speed, night: this.spec.night, character, doubleXp: this.spec.beats.doubleXp ?? false,
      goal: gearById(this.spec.goal).price, goalGear: this.spec.goal,
    });
    this.client.sim.awayPlan = { ...character.awayPlan };
    this.client.loginSubtitle = this.spec.beats.doubleXp ? 'DOUBLE XP TONIGHT ONLY' : `World 1. ${NIGHTS[this.spec.night]!.day}.`;

    // ----- the bedroom
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'room-canvas';
    this.canvas.tabIndex = -1;
    this.canvas.setAttribute('aria-label', "Daniel's bedroom, October 2004");
    root.append(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    thriftyLights();
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.setClearColor(0, 1);
    this.renderer.shadowMap.enabled = !opts.low;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const physical = Object.values(this.spec.slots).map((c) => c.id);
    this.room = buildRoom({ night: this.spec.night, phone: true, curtainsClosed: physical.includes('curtains'), bedUnmade: physical.includes('bed') });
    this.crt = buildCrt(this.client.canvas);
    this.crt.root.position.set(...CRT_AT);
    this.crt.root.rotation.x = -0.045;
    this.room.root.add(this.crt.root, this.mum.root);
    this.notes = new Notes(this.crt, this.room.root);
    this.mirror = new Reflection(this.renderer, this.crt, this.room.root, this.mum.root);
    this.scene.add(this.mirror.self.root);
    const made = buildKeepsakes(this.room, this.crt.root, character.gear);
    this.hat = made.hat;
    this.clutter = new Clutter(this.room, this.spec);
    this.stage = new Stage(this.room, this.mum);
    this.rig = new Rig(window.innerWidth / window.innerHeight, this.crt, () => this.room.colliders);
    this.rig.camera.add(this.hand);
    this.scene.add(this.room.root, this.rig.camera);
    this.post = new PostChain(this.renderer, opts.low ? 0 : 4);
    this.heads = new ChatHeads(this.renderer);
    this.overlay = new Overlay(root);
    this.photographer = new Photographer(this.renderer, this.post, this.scene, this.room, this.mirror.self, this.mum, this.crt.root, () => this.resize());

    const monitor = proxyBox(0.48, 0.46, 0.4, [CRT_AT[0], CRT_AT[1], CRT_AT[2] - 0.05]);
    const mumProxy = proxyBox(0.5, 1.62, 0.42, [0, 0.82, 0]);
    this.room.root.add(monitor);
    this.mum.root.add(mumProxy);
    this.spots.push(
      ...this.room.hotspots,
      ...made.spots,
      { id: 'monitor', name: 'Computer', examine: 'monitor', proxy: monitor },
      { id: 'mum', name: 'Mum', examine: 'mum', proxy: mumProxy },
    );

    this.evening = new Evening({
      spec: this.spec, startAt: opts.startAt, suspicion: week.suspicionCarry, lieDebt: week.lieDebt, archivistUsed: week.archivistUsed,
      gear: character.gear,
      items: [...this.clutter.items, ...this.clutter.tugs].map((i) => ({ id: i.id, chore: i.chore })),
    });
    this.talk = this.evening.talk;
    this.hear(this.talk);
    this.wire();
    MENU_ROW.h = 12;
    if (fingersOnly()) this.useHand(true);
    this.scene.updateMatrixWorld(true);
  }

  // ----- beginnings ------------------------------------------------------------

  start(): void {
    Object.assign(this.rig.stand, AT_THE_DOOR);
    const volume = Number(drawer.getItem('j5mm-volume') ?? '0.6');
    this.sound.setVolume(Number.isFinite(volume) ? volume : 0.6);
    this.room.sun.shadow.needsUpdate = this.room.hall.shadow.needsUpdate = true;
    this.post.rehearse(this.scene, this.rig.camera);
    this.heads.update(1, 'mum', 'warm', 0, 0);
    if (!this.practice && weekComplete(this.career)) {
      // He went to bed. There is still a light on under his own door.
      if (drawer.getItem(LATE_FRIDAY) !== null) {
        this.post.fade = 0.05;
        this.lateFriday();
      } else this.verdict();
    } else if (this.opts.skipTitle) {
      this.state = 'playing';
      this.rig.sitDown();
      this.rig.sit = 1;
      this.client.screen = 'game';
      this.clock = true;
      this.canvas.classList.add('is-playing');
    } else this.showTitle();
    this.raf = requestAnimationFrame(this.frame);
  }

  private showTitle(): void {
    const { week } = this.career;
    this.title = showTitle(this.root, {
      day: this.spec.day, title: this.spec.title, night: this.spec.night, grades: week.reports.map((r) => gradeFor(r.total)),
      endings: { found: collectedEndingCount(this.career.gallery), of: ENDING_ARCHIVE.length }, volume: this.sound.getVolume(),
      hasCareer: week.reports.length > 0 || this.career.gallery.length > 0 || this.career.character.gear.length > 0,
      torn: week.reports.length === 0 && this.career.weeksCompleted.length === 0 && hasTornCareer(drawer),
    }, {
      onFridge: () => this.openFridge(),
      onBegin: () => this.begin(),
      onVolume: (v) => this.setVolume(v),
      onReset: () => {
        for (const key of [CAREER_KEY, TORN_KEY, 'j5mm-report-history-v1', FRIDGE_KEY, LATE_FRIDAY]) drawer.removeItem(key);
        this.onRestart();
      },
    });
  }

  private openFridge(): void {
    const { root } = this.title!;
    const { week, kept } = loadFridge(drawer);
    root.inert = true;
    showFridge(this.root, {
      endings: endingGallery(this.career.gallery).map((e) => ({ ...e, snap: kept[e.id] ?? null })),
      week: week.slice(0, this.career.week.reports.length),
    }, () => {
      root.inert = false;
      root.querySelector<HTMLElement>('.endings')?.focus({ preventScroll: true });
    });
  }

  /** How far his neck goes for how far his hand does. */
  private feel = Math.min(3, Math.max(0.3, Number(drawer.getItem('j5mm-mouse')) || 1));

  private setFeel(v: number): void {
    this.feel = v;
    drawer.setItem('j5mm-mouse', String(v));
  }

  private captions = drawer.getItem(CAPTIONS) === '1';

  private setCaptions(on: boolean): void {
    this.captions = on;
    drawer.setItem(CAPTIONS, on ? '1' : '0');
  }

  private setVolume(v: number): void {
    this.sound.setVolume(v);
    drawer.setItem('j5mm-volume', String(v));
  }

  /** From the doorway to the chair to the glass, without cutting. */
  private begin(): void {
    if (this.state !== 'title') return;
    this.state = 'playing';
    this.title?.leave();
    this.title = null;
    this.canvas.classList.add('is-playing');
    this.canvas.focus({ preventScroll: true });
    this.grabMouse();
    this.fillPhone();
    this.rig.sitSeconds = 2.7 / Math.min(4, this.opts.speed);
    this.rig.sitDown();
    window.setTimeout(() => this.disposed || this.sound.chair(true), 1100);
  }

  private grabMouse(): void {
    this.locked = false;
    if (this.touch) return;
    const failed = (): void => {
      this.loose = true;
    };
    try {
      const asked = this.canvas.requestPointerLock() as Promise<void> | undefined;
      asked?.catch?.(failed);
    } catch {
      failed();
    }
  }

  // ----- the mouse and the keys -----------------------------------------------------

  private get playable(): boolean {
    return !this.paused && (this.state === 'playing' || this.state === 'epilogue');
  }

  private wire(): void {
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
      if (!this.playable) return;
      this.useHand(false);
      if (this.loose && this.rig.onScreen && !this.menu && Math.max(Math.abs(this.idle.x), Math.abs(this.idle.y)) < 0.46) {
        this.point(e.clientX, e.clientY);
        return;
      }
      const cap = (v: number): number => Math.max(-240, Math.min(240, v));
      this.moved(cap(e.movementX), cap(e.movementY));
    });
    on<MouseEvent>(this.canvas, 'mousedown', (e) => {
      if (!this.playable || performance.now() - touched < 900) return;
      if (!this.locked) this.grabMouse();
      if (e.button === 0) this.press('left');
      else if (e.button === 2) this.press('right');
    });
    on(document, 'contextmenu', (e) => {
      if (this.state !== 'title') e.preventDefault();
    });
    on<WheelEvent>(document, 'wheel', (e) => {
      if (this.menu) this.menu.hover = Math.max(0, Math.min(this.menu.choices.length - 1, this.menu.hover + Math.sign(e.deltaY)));
    });
    on<KeyboardEvent>(document, 'keydown', (e) => {
      if (!this.playable || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
      if (this.chat(e)) {
        e.preventDefault();
        return;
      }
      if (e.repeat || e.altKey) return;
      if (this.key(e.code)) e.preventDefault();
    });
    on<KeyboardEvent>(document, 'keyup', (e) => {
      this.rig.keys.delete(e.code);
      if (e.code === 'Space') this.rig.glance(false, this.door);
    });
    on(document, 'pointerlockchange', () => {
      const has = document.pointerLockElement === this.canvas;
      if (this.locked && !has && this.playable) this.pause(true);
      this.locked = has;
      if (has) this.loose = false;
    });
    this.undo.push(listen(this.canvas, new Fingers(this.grip), () => this.useHand(true)));
    on(document, 'pointerlockerror', () => {
      this.loose = true;
    });
    const away = (): void => {
      this.rig.keys.clear();
      if (document.hidden && this.playable && this.opts.speed === 1) this.pause(true);
    };
    on(document, 'visibilitychange', away);
    on(window, 'blur', away);
    on(window, 'resize', () => this.resize());
    // Closing the window is not how you get out of dinner.
    on<BeforeUnloadEvent>(window, 'beforeunload', (e) => {
      if (navigator.userActivation?.hasBeenActive === false) return;
      if (!this.practice && this.clock && (this.state === 'playing' || this.state === 'dinner')) e.preventDefault();
    });
    // The graphics card has gone to make a cup of tea. three.js will put it all back when it returns.
    on(this.canvas, 'webglcontextlost', () => {
      this.lost = true;
      if (this.playable) this.pause(true);
    });
    on(this.canvas, 'webglcontextrestored', () => {
      this.lost = false;
      this.last = 0;
      this.linger = 1.5;
      this.room.sun.shadow.needsUpdate = this.room.hall.shadow.needsUpdate = true;
      this.resize();
    });

    const { client, rig, sound, clutter, stage } = this;
    client.onLogin = () => this.dial();
    client.onReply = (option) => void (option ? this.talk.answer(option) : this.talk.hurry());
    client.onSaid = (text, about) => this.evening.noteSaid(text, about);
    client.onSound = (name) => sound.mudwick(name);
    client.onEvents = (events) => this.report(events);
    rig.bounce = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
    rig.onStep = () => sound.step1(true);
    stage.onStep = () => sound.step1(false, this.pan(this.mum.root.position));
    stage.onDoor = (opening) => sound.door(opening);
    sound.outside = this.spec.night === 2 ? 'rain' : this.spec.night === 1 ? 'wind' : 'still';
    sound.tuning = KEY[this.spec.night]!;
    this.room.outside.onBang = () => sound.bang(this.pan(this.room.sun.position));
    sound.heard = (what) => this.captions && this.overlay.caption(what);
    clutter.onLanded = (item, target) => this.landed(item, target);
  }

  private moved(dx: number, dy: number): void {
    const { menu, rig, client } = this;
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
    if (this.errand && Math.abs(dx) + Math.abs(dy) > 3) this.errand.watch = false;
    if (rig.onScreen) client.movePointer(rig.gaze.cursor.x, rig.gaze.cursor.y);
  }

  /** The ordinary cursor, or a finger, and what it is on. */
  private point(x: number, y: number): boolean {
    const { rig } = this;
    const at = rig.sit > 0.7 ? rig.under(this.toView(x, y)) : null;
    if (!at) return false;
    const on = at.x >= 0 && at.y >= 0 && at.x < SCREEN_W && at.y < SCREEN_H;
    if (!on && this.touch) return false;
    rig.gaze.refocus({ x: Math.max(0, Math.min(SCREEN_W - 1, at.x)), y: Math.max(0, Math.min(SCREEN_H - 1, at.y)) });
    this.client.movePointer(rig.gaze.cursor.x, rig.gaze.cursor.y);
    return true;
  }

  private toView(x: number, y: number): THREE.Vector2 {
    return new THREE.Vector2((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2);
  }

  // ----- fingers ---------------------------------------------------------------------

  /** Whichever he used last is the one he has. */
  private useHand(on: boolean): void {
    if (on === this.touch) return;
    this.touch = on;
    this.rig.glance(false, this.door);
    if (on && document.pointerLockElement) {
      this.locked = false;
      document.exitPointerLock();
    }
    this.menu = null;
    this.aim.set(0, 0);
    this.client.fat = on;
    MENU_ROW.h = on ? 24 : 12;
    if (on) this.loose = false;
    this.thumbs?.dispose();
    this.thumbs = on ? new Thumbs(this.root, {
      pause: () => this.pause(true),
      chair: () => (this.rig.seated ? this.stand() : this.goAndSit()),
      door: (held) => this.rig.glance(held, this.glanceAt()),
      screen: () => this.rig.refocus(),
      essay: () => this.homework(),
      talk: (say) => this.client.talk(say),
      draft: (text) => {
        this.client.compose(text);
        this.sound.key();
      },
      send: () => this.client.send(),
      answer: (option) => {
        if (this.talk.answer(option)) this.sound.key();
      },
    }) : null;
    this.resize();
  }

  /** On a telephone, every pixel is a pixel of goblin. Not every telephone agrees. */
  private fillPhone(): void {
    if (!this.touch || Math.min(screen.width, screen.height) > 600) return;
    const sideways = (): void => {
      const { orientation } = screen as unknown as { orientation?: { lock?: (way: string) => Promise<void> } };
      orientation?.lock?.('landscape').catch(() => undefined);
    };
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(sideways, () => undefined);
  }

  private goAndSit(): void {
    if (this.state !== 'playing') return;
    const chair = this.room.chair.getWorldPosition(new THREE.Vector3());
    const { stand } = this.rig;
    if (Math.hypot(stand.x - chair.x, stand.z - chair.z) < REACH_STANDING / 2) this.sit();
    else this.go(chair.setY(0.5), () => this.sit());
  }

  private readonly grip: Grip = {
    slop: () => (this.rig.onScreen ? 34 : 12),
    tap: (x, y) => {
      if (!this.playable) return;
      const { menu, rig, client } = this;
      this.sinceAct = 0;
      if (menu) {
        menu.hover = this.overlay.rowAt(x, y);
        this.press('left');
      } else if (this.view && this.overlay.onPaper(x, y)) this.talk.hurry();
      else if (rig.onScreen) {
        const choosing = client.choosing;
        if (!this.point(x, y)) return;
        // Next to a menu means none of the above, as it always has.
        if (choosing && !client.choosing) return;
        this.press('left');
        if (client.typing) this.thumbs?.listen();
      } else {
        this.aim.copy(this.toView(x, y));
        this.look();
        const [first, ...rest] = this.choices();
        if (first) this.meant = { label: { ...first, more: rest.length }, left: 1.6 };
        this.press('left');
      }
    },
    hold: (x, y) => {
      if (!this.playable) return;
      navigator.vibrate?.(12);
      if (this.menu) this.menu = null;
      if (this.rig.onScreen) {
        if (this.point(x, y)) this.press('right');
        return;
      }
      this.aim.copy(this.toView(x, y));
      this.look();
      this.press('right');
      const opened = this.menu as Menu | null;
      if (opened) Object.assign(opened, { at: { x, y }, hover: -1 });
    },
    drag: (dx, dy) => {
      if (!this.playable || this.menu || this.beside) return;
      if (this.errand) this.errand.watch = false;
      this.rig.drag(dx * this.feel, dy * this.feel);
    },
    drop: () => this.rig.drop(),
  };

  private press(button: 'left' | 'right'): void {
    this.sinceAct = 0;
    if (this.menu) {
      const chosen = button === 'left' ? this.menu.choices[this.menu.hover] : undefined;
      this.menu = null;
      chosen?.run();
      return;
    }
    if (this.rig.onScreen) {
      this.sound.mouse();
      const note = this.notes.over(this.rig.gaze.cursor);
      if (note && this.rig.sit > 0.7) {
        if (button === 'left') this.peel(note);
        else this.examine('note');
        return;
      }
      if (this.rig.sit > 0.7) this.client.press(button);
      return;
    }
    const choices = this.choices();
    if (button === 'right') {
      if (choices.length) this.menu = { choices: [...choices, { label: 'Cancel', run: () => undefined }], hover: 0, travel: 0 };
      this.sound.mudwick('click');
      return;
    }
    if (choices[0]) choices[0].run();
    // There is nothing on the ceiling. He may as well look at the screen.
    else this.rig.refocus();
  }

  /** While he is talking to Mudwick, W is a letter. */
  private chat(e: KeyboardEvent): boolean {
    const { client, talk } = this;
    // Mum does not stop him typing. Nothing stops him typing.
    if (!client.typing || !this.rig.onScreen || (talk.options.length && /^\d$/.test(e.key)) || e.key.startsWith('Arrow')) return false;
    this.sinceAct = 0;
    if (e.key === 'Enter') {
      if (e.repeat) return true;
      client.send();
    } else if (e.key === 'Backspace') client.erase();
    else if (e.key.length === 1) client.type(e.key);
    else return e.key === 'Dead';
    this.sound.key();
    return true;
  }

  private key(code: string): boolean {
    this.sinceAct = 0;
    const answer = Math.max(DIGITS.indexOf(code as (typeof DIGITS)[number]), NUMPAD.indexOf(code as (typeof NUMPAD)[number]));
    if (answer >= 0) {
      if (this.talk.answer(answer + 1)) this.sound.key();
      return true;
    }
    if (WALK_KEYS.has(code)) {
      this.errand = null;
      if (this.rig.seated && this.state === 'playing') this.stand();
      this.rig.keys.add(code);
      return true;
    }
    switch (code) {
      case 'ShiftLeft': this.rig.keys.add(code); return true;
      case 'KeyE':
        if (this.menu) this.press('left');
        else if (this.rig.seated) this.stand();
        else this.choices()[0]?.run();
        return true;
      case 'KeyF': this.homework(); return true;
      case 'Space': this.rig.glance(true, this.glanceAt()); return true;
      case 'Enter':
      case 'NumpadEnter':
        if (this.rig.onScreen && this.rig.sit > 0.7) this.client.talk();
        else this.talk.hurry();
        return true;
      default: return false;
    }
  }

  /** Aim for the cardigan: her face goes above the words, not behind them. */
  private glanceAt(): THREE.Vector3 {
    if (!this.stage.onSet) return this.door;
    const at = this.mum.eyes(new THREE.Vector3());
    at.y -= at.distanceTo(this.rig.camera.position) * 0.13;
    return at;
  }

  private stand(): void {
    if (!this.rig.seated) return;
    this.menu = null;
    this.rig.standUp();
    this.client.letGo();
    this.sound.chair(false);
    this.upFor = 0;
    this.client.gossip('afk', 2500);
    this.hints.stand = 99;
  }

  private sit(): void {
    if (this.state !== 'playing') return;
    this.errand = null;
    this.rig.sitDown();
    this.sound.chair(true);
    this.client.hush('afk');
    if (this.upFor > 5) this.client.gossip('back', 1800);
  }

  private homework(): void {
    if (this.state !== 'playing' || !this.rig.seated || this.client.screen !== 'game') return;
    const on = this.client.homework === null;
    this.client.talk(false);
    this.client.homework = on ? HOMEWORK_LINES[Math.min(this.essay++, HOMEWORK_LINES.length - 1)]! : null;
    this.evening.noteHomework(on);
    this.sound.key();
  }

  // ----- hands -------------------------------------------------------------------------

  private look(): void {
    if (this.menu) return;
    this.target = this.carpet = null;
    if (this.rig.onScreen) return;
    const live = [...this.spots, ...this.notes.list.map((n) => n.spot), ...this.clutter.hotspots()].filter((s) => s.id !== 'mum' || this.stage.onSet);
    this.ray.setFromCamera(this.aim, this.rig.camera);
    const hits = this.ray.intersectObjects(live.map((s) => s.proxy), false).map((hit) => ({ hit, spot: live.find((s) => s.proxy === hit.object)! }));
    // A chair is mostly gaps. If there is something to do behind it, he means that.
    const past = hits[0]?.spot.id === 'chair' ? hits.find(({ spot }) => this.clutter.items.some((i) => i.id === spot.id) || (this.held && this.clutter.targetFor(this.held)?.id === spot.id)) : undefined;
    const { hit, spot } = past ?? hits[0] ?? {};
    if (hit && spot) this.target = { spot, distance: hit.distance };
    const { origin, direction } = this.ray.ray;
    const far = -origin.y / Math.min(-1e-3, direction.y);
    if (hit && hit.distance < far && spot?.id !== 'rug') return;
    const on = this.ray.ray.at(far, new THREE.Vector3());
    if (Math.abs(on.x) < FLOOR.x && Math.abs(on.z) < FLOOR.z) this.carpet = on;
  }

  /** Click on a thing, and he goes and does it. It works in there. */
  private go(at: THREE.Vector3, run: (() => void) | null): void {
    this.cross = { at: at.clone(), t: 0, red: run !== null };
    this.sound.mudwick('click');
    this.stand();
    this.errand = { at, reach: run ? ARM : 0.1, run, watch: run !== null, tries: 0, stuck: 1, from: { x: NaN, z: 0 } };
  }

  private walkOver(dt: number): void {
    const { errand, rig } = this;
    if (!errand || rig.seated || rig.sit > 0.5) return;
    const { stand } = rig;
    const { at, from } = errand;
    // Mothers move. So has the way round them.
    const moved = Math.hypot(stand.x - from.x, stand.z - from.z);
    errand.stuck = moved > dt * 0.4 ? 0 : errand.stuck + dt;
    from.x = stand.x;
    from.z = stand.z;
    if (errand.tries === 0 || (rig.way.length && errand.stuck > 0.4)) {
      const { colliders } = this.room;
      const way = errand.tries++ > 3 ? null : wayTo(stand, at, errand.reach, colliders) ?? (errand.run ? null : wayTo(stand, at, 0.7, colliders));
      if (!way) {
        rig.way = [];
        this.errand = null;
        this.overlay.say("I can't reach that!");
        return;
      }
      errand.stuck = 0;
      rig.way = way;
    }
    if (errand.watch) {
      const a = anglesOf(rig.camera.position, at);
      const k = ease(dt, 6);
      stand.yaw += turn(stand.yaw, a.yaw) * k;
      stand.pitch += (a.pitch - stand.pitch) * k;
    }
    if (rig.way.length) return;
    this.errand = null;
    errand.run?.();
  }

  /** What can be done to whatever is in front of him, best idea first. */
  private choices(): Choice[] {
    const t = this.target;
    const out: Choice[] = [];
    const near = t !== null && t.distance < (this.rig.seated ? REACH_SEATED : REACH_STANDING);
    const playing = this.state === 'playing';
    const { held } = this;
    /** If it is too far away, that is only a matter of walking. */
    const offer = (label: string, run: () => void, tone?: Tone): void => {
      const at = t!.spot.proxy.getWorldPosition(new THREE.Vector3());
      out.push({ label, tone, run: near ? run : () => this.go(at, run) });
    };
    const computer = !this.rig.seated && (t?.spot.id === 'chair' || t?.spot.id === 'monitor');
    if (t?.spot.id === 'door' && playing && this.evening.dinnerSoon) offer('Go-down Stairs', () => {
      if (!this.evening.comeDown()) this.overlay.say('She is on her way up. You are on your way down. There is one landing.');
    });
    if (held && playing) {
      const target = t ? this.clutter.targets.find((x) => x.id === t.spot.id) : undefined;
      if (target && !near && target.accepts === held.physical && target.id !== 'tray') out.push({ label: `Throw ${held.name} -> ${target.name}`, tone: 'item', run: () => this.throwHeld(target) });
      if (target) offer(`Put ${held.name} -> ${target.name}`, () => this.put(target), 'item');
      else if (t?.spot.id === 'mum') out.push({ label: `Give ${held.name} -> Mum`, tone: 'item', run: () => this.give(held) });
      if (computer) offer('Sit-at Computer', () => this.sit());
    } else if (t && playing) {
      const { id } = t.spot;
      const item = this.clutter.items.find((i) => i.id === id);
      const tug = this.clutter.tugs.find((x) => x.id === id);
      const note = this.notes.list.find((n) => n.stuck && n.spot.id === id);
      if (note) offer('Peel-off Note', () => this.peel(note));
      if (item) offer(`Take ${item.name}`, () => this.take(item), 'item');
      else if (tug) offer(tug.physical === 'bed' ? 'Straighten Duvet' : 'Open Curtain', () => this.tug(tug));
      else if (computer) offer('Sit-at Computer', () => this.sit());
      else if (id === 'monitor') out.push({ label: 'Look-at Computer', run: () => this.rig.refocus() });
    }
    const { carpet } = this;
    if (carpet && playing) out.push({ label: 'Walk here', run: () => this.go(carpet, null) });
    if (held && playing) out.push({ label: `${held.physical === 'mugs' ? 'Put-down' : 'Throw'} ${held.name}`, tone: 'item', run: () => this.throwHeld(null) });
    const mum = t?.spot.id === 'mum';
    const tone = mum ? 'npc' : this.clutter.items.some((i) => i.id === t?.spot.id) ? 'item' : undefined;
    if (t) out.push({ label: `Examine ${t.spot.name}`, tone, level: mum ? MUM_LEVEL : undefined, run: () => this.examine(t.spot.examine) });
    return out;
  }

  private examine(id: ExamineId): void {
    this.overlay.say(this.examiner.look(id, this.lately(id)));
    this.sound.mudwick('click');
  }

  /** Whatever has happened to it since anybody wrote its description. */
  private lately(id: ExamineId): Lately | null {
    const { clutter, evening, spec, client } = this;
    const used = clutter.targets.some((x) => x.id === id && x.used > 0);
    const pulled = (physical: TugPoint['physical']): boolean => {
      const all = clutter.tugs.filter((x) => x.physical === physical);
      return all.length > 0 && all.every((x) => x.done);
    };
    switch (id) {
      case 'bin': return used ? 'binUsed' : null;
      case 'tray': return used ? 'trayUsed' : null;
      case 'basket': return used ? 'basketUsed' : null;
      case 'bed':
      case 'duvet': return pulled('bed') ? 'bedMade' : null;
      case 'curtain': return pulled('curtains') ? 'curtainOpen' : null;
      case 'monitor': return client.sim.connected ? null : 'offline';
      case 'phone': return client.sim.connected ? null : 'offHook';
      case 'door': return evening.dinnerSoon ? 'doorDinner' : null;
      case 'clock': return evening.t > SESSION_LENGTH - 30 ? 'dinnerTime' : null;
      case 'calendar': return spec.night === 4 ? 'friday' : null;
      case 'window': return ([null, 'windy', 'raining', 'redSky', evening.t > 200 ? 'fireworks' : null] as const)[spec.night] ?? null;
      default: return null;
    }
  }

  private give(item: ItemProp): void {
    if (!this.evening.noteGiven(item.physical)) this.overlay.say('She has got her hands full with you.');
  }

  private peel(note: Note): void {
    if (!note.stuck) return;
    this.notes.peel(note);
    this.sound.peel();
    this.evening.notePeeled();
  }

  private take(item: ItemProp): void {
    if (!this.evening.tracker.canPickUp(item.id)) return;
    this.held = item;
    item.proxy.scale.setScalar(0.001);
    this.hand.attach(item.root);
    this.evening.pickUp(item.id);
    this.sound.pickUp(item.physical);
  }

  private put(target: Target): void {
    const item = this.held;
    if (!item) return;
    if (target.accepts !== item.physical) {
      this.overlay.say('Nothing interesting happens.');
      this.sound.mudwick('deny');
      return;
    }
    this.held = null;
    this.clutter.settle(item, target);
    this.sound.putDown(item.physical);
    this.evening.place();
  }

  private throwHeld(target: Target | null): void {
    const item = this.held;
    if (!item) return;
    this.held = null;
    const from = item.root.getWorldPosition(new THREE.Vector3());
    const dir = this.rig.camera.getWorldDirection(new THREE.Vector3());
    const gentle = item.physical === 'mugs';
    this.clutter.throwItem(item, from, target ? aimAt(from, target) : lob(dir, gentle ? 1.1 : 3.3));
    item.proxy.scale.setScalar(1);
    if (!gentle) this.sound.throwIt();
  }

  private landed(item: ItemProp, target: Target | null): void {
    if (target) {
      this.evening.place();
      this.sound.swish();
      this.overlay.drop('Nothing but bin!', null, '#ffff00');
      this.evening.noteThrown(true);
    } else {
      this.evening.tracker.putDown();
      item.proxy.scale.setScalar(1);
      if (item.physical === 'mugs') this.sound.putDown('mugs');
      else {
        this.sound.miss();
        this.evening.noteThrown(false);
      }
    }
  }

  private tug(point: TugPoint): void {
    if (point.done) return;
    point.done = true;
    this.sound.tug(point.physical);
    this.evening.tug(point.id);
  }

  // ----- news from Mudwick ----------------------------------------------------------------

  private dial(): void {
    if (this.dialling >= 0) return;
    this.client.screen = 'connecting';
    this.dialling = 0;
    this.sound.modem(DIAL_SECONDS / this.opts.speed);
  }

  private report(events: readonly SimEvent[]): void {
    const { sound, evening } = this;
    for (const e of events) switch (e.type) {
      case 'chop': sound.mudwick('chop'); break;
      case 'mine': sound.mudwick('mine'); break;
      case 'playerSwing':
      case 'goblinSwing': sound.mudwick(e.damage > 0 ? 'hit' : 'miss'); break;
      case 'goblinDied':
      case 'tollPaid':
      case 'gravestoneReclaimed': sound.mudwick('coin'); break;
      case 'trade':
        sound.mudwick('coin');
        evening.noteTrade();
        break;
      case 'log':
      case 'ore':
      case 'flax':
      case 'fishCaught':
      case 'eat':
      case 'breadBought': sound.mudwick('item'); break;
      case 'shrimpCooked':
      case 'shrimpBurnt': sound.mudwick('fire'); break;
      case 'levelUp':
      case 'questComplete': sound.mudwick('level'); break;
      case 'gearBought':
        sound.mudwick('treasure');
        if (e.gear === this.spec.goal) evening.noteGoalBought();
        break;
      case 'playerDied':
        sound.mudwick('death');
        evening.noteDeath();
        if (!this.rig.onScreen) this.overlay.say(e.whileAway ? 'Oh dear, you are dead! You were not even there!' : 'Oh dear, you are dead!', '#ff4a3a');
        break;
      case 'worldEvent':
        sound.mudwick('event');
        if (!this.rig.onScreen) this.overlay.say('Something wonderful is happening on the computer.', '#00ffff');
        break;
      case 'milestone':
      case 'questReady': sound.mudwick('bell'); break;
      case 'invFull':
      case 'tooPoor':
      case 'levelTooLow': sound.mudwick('deny'); break;
      default: break;
    }
  }

  // ----- news from the stairs -----------------------------------------------------------------

  private hear(talk: Conversation): void {
    talk.onLetter = (who, letter, line) => {
      this.sound.letter(who, letter, line.muffled ?? false, line.offstage ?? false);
      const l = letter.toLowerCase();
      this.mouthWant = 'aeiou'.includes(l) ? (l === 'a' || l === 'o' ? 1 : 0.7) : 'mbp'.includes(l) ? 0 : 0.3;
    };
    talk.onLine = (line) => {
      if (line.who === 'mum') this.mood = line.mood ?? 'warm';
      if (!line.muffled) this.overlay.announce(`${line.who === 'mum' ? 'Mum' : 'Daniel'}: ${line.text}`);
    };
  }

  private direct(cues: readonly Cue[]): void {
    const { sound, stage, client, overlay, evening } = this;
    for (const c of cues) switch (c.type) {
      case 'footsteps': sound.footsteps(); break;
      case 'mum':
        stage.cue(c.where, c.pose, !this.rig.seated);
        this.pressing = c.pose === 'stick' ? { at: this.notes.next(), left: Infinity } : null;
        if (c.where !== 'gone' && this.rig.seated) client.gossip('mum', 3200);
        break;
      case 'note':
        this.notes.stick(c.chore, NOTES[c.physical]);
        sound.stick();
        if (this.pressing) this.pressing.left = 0.55;
        client.gossip('note', 2600);
        break;
      case 'photo':
        this.photographer.daniel(this.pictured, c.of, c.flash);
        if (c.flash) this.click();
        break;
      case 'ring': sound.phone(); break;
      case 'line':
        client.sim.setConnected(c.up);
        if (c.up) sound.modem(1.6);
        else sound.modemDown();
        if (this.room.phone) this.room.phone.visible = c.up;
        break;
      case 'worldEvent': client.sim.startWorldEvent(c.kind); break;
      case 'asked':
        if (this.rig.seated && this.spec.night === 0 && this.hints.stand < 90) this.hints.stand = 14;
        break;
      case 'tidied':
        overlay.drop(`+${DOMESTICS} Domestics`);
        client.say(`You gain ${DOMESTICS} Domestics experience. There is no Domestics.`);
        sound.domestics();
        break;
      case 'choreDone':
        overlay.drop('Quest complete!', null, '#ffff00');
        overlay.say(`Congratulations! You just advanced a Domestics level. (${this.domestics})`, '#00ffff');
        client.say(`Congratulations! You just advanced a Domestics level. (${this.domestics})`, '#0a4a9a');
        sound.choreDone();
        client.gossip('domestics', 1400);
        for (const n of this.notes.list) if (n.chore === c.chore) this.notes.peel(n);
        break;
      case 'hum':
        sound.hum(this.spec.night, 1, () => {
          const heard = HUMMING[this.spec.night]!;
          if (this.rig.onScreen) client.say(heard, '#7a2a7a');
          else overlay.say(heard, '#ffb0ff', 6);
        });
        break;
      case 'lamp':
        this.lamp.on = true;
        sound.lamp();
        break;
      case 'dinner':
        this.state = 'dinner';
        this.errand = null;
        this.rig.way = [];
        this.menu = null;
        this.endT = 0;
        break;
    }
    client.mumQuests = evening.list;
  }

  /** How he would come out, if anybody were to take a picture. */
  private get pictured(): Subject {
    const { rig, held } = this;
    const { yaw, pitch } = anglesOf(new THREE.Vector3(), rig.camera.getWorldDirection(new THREE.Vector3()));
    return {
      eye: rig.camera.getWorldPosition(new THREE.Vector3()), yaw, pitch, how: rig.kneel > 0.5 ? 'kneel' : rig.seated ? 'sit' : 'stand',
      held: held?.root ?? null,
    };
  }

  private click(): void {
    this.sound.camera(this.pan(this.mum.root.position));
    this.dazzle = this.rig.bounce ? 1 : 0.4;
    if (this.state === 'playing') this.client.gossip('flash', 1500);
  }

  private get domestics(): number {
    return 1 + this.career.week.reports.reduce((n, r) => n + r.choresDone, 0) + this.evening.choresDone;
  }

  private pan(at: THREE.Vector3): number {
    const local = this.rig.camera.worldToLocal(this.tmp.copy(at).setY(1.4));
    return local.x / Math.max(0.3, local.length());
  }

  // ----- endings -------------------------------------------------------------------------------

  /** The monitor sighs, he stands up, and it is dinner time. */
  private dinner(dt: number): void {
    this.endT += dt;
    const at = (t: number, step: number, fn: () => void): void => {
      if (this.endT < t || this.endStep !== step) return;
      this.endStep++;
      fn();
    };
    at(0.7, 0, () => {
      this.client.letGo();
      this.client.homework = null;
      this.stare = !this.opts.low && this.rig.onScreen && this.rig.sit > 0.9 ? STARE : 0;
      this.sound.crtOff();
    });
    if (this.endStep > 0) this.power = Math.max(0, this.power - dt * 2.2);
    // For a moment the only thing on the screen is him.
    const { stare } = this;
    at(0.7 + stare * 0.45, 1, () => {
      if (stare) this.overlay.say(BLACK_GLASS[this.spec.night]!, undefined, 3);
      this.stage.callDown();
    });
    at(1.3 + stare, 2, () => {
      if (this.rig.seated) {
        this.rig.standUp();
        this.sound.chair(false);
      }
      this.rig.keys.clear();
      this.rig.lookAt(this.door);
    });
    // Following the smell of it.
    at(2.5 + stare, 3, () => this.rig.keys.add('KeyW'));
    if (this.endT > 3.2 + stare) this.post.fade = Math.max(0.3, this.post.fade - dt * 0.8);
    at(4.3 + stare, 4, () => {
      this.rig.keys.clear();
      this.file();
    });
  }

  private file(): void {
    this.state = 'report';
    this.overlay.hush();
    this.release();
    const { evening, client, spec } = this;
    const { sim } = client;
    const score = computeScore(evening.sessionData(sim));
    let history: ReportHistorySummary | null = null;
    const exhibit = this.photographer.collect(spec.night);
    // Two windows, one week: whichever gets to Mum first is the one that counts.
    const elsewhere = !this.practice && movedOn(this.career, loadCareer(drawer));
    if (!this.practice && !elsewhere) {
      if (exhibit) this.pin(pinNight(loadFridge(drawer), spec.night, exhibit));
      history = recordReport(drawer, score.total);
      this.career = recordNight(
        {
          ...this.career,
          character: {
            coins: sim.player.coins, xp: { ...sim.player.skills }, bridgePass: sim.bridgePass, awayPlan: { ...sim.awayPlan }, gear: [...sim.gear],
          },
        },
        {
          total: score.total, rows: [score.mmo, score.household, score.vibe, score.comedy], endingTitle: score.endingTitle, seed: this.seed,
          milestones: [...sim.milestones], choresDone: evening.choresDone,
        },
        evening.mum.suspicion, evening.lieDebtTonight, evening.archivistTonight, evening.excuses,
      );
      saveCareer(drawer, this.career);
      if (weekComplete(this.career)) drawer.setItem(LATE_FRIDAY, '1');
    }
    const over = this.practice ? spec.night === 4 : weekComplete(this.career);
    const grades = this.career.week.reports.map((r) => gradeFor(r.total));
    this.sound.paper();
    window.setTimeout(() => this.disposed || this.sound.stamp(), 1300);
    const n = (count: number, one: string, many = `${one}s`): string => `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`;
    this.card = showReport(this.root, {
      day: spec.day, title: spec.title, night: spec.night, total: score.total, subjects: subjects(score, spec.night),
      notes: score.facts.map((f) => f.note), ending: score.endingTitle, grades, history, seed: formatSessionSeed(this.seed),
      tally: [`${sim.stats.coinsEarned.toLocaleString('en-GB')}gp earned`, n(sim.stats.kills, 'goblin'), n(sim.stats.deaths, 'death'), n(evening.choresDone, 'chore')],
      exhibit,
      filing: this.practice ? null
        : elsewhere ? 'This evening has already been filed, from another window. That one counts. This copy is for reference.'
          : drawer.keeps(CAREER_KEY) ? null : 'This browser will not keep paperwork. The week lasts until you close the window.',
      next: over ? 'Meanwhile, at ten to ten' : this.practice ? 'Again' : 'Go to bed',
    }, () => {
      this.card?.remove();
      this.card = null;
      if (over) this.lateFriday();
      else this.onRestart();
    });
  }

  /** On the fridge, if there is a magnet left. */
  private pin(fridge: ReturnType<typeof loadFridge>): void {
    saveFridge(drawer, fridge);
  }

  /** The Hendersons have gone. There is a light under his door. */
  private lateFriday(): void {
    this.state = 'epilogue';
    this.power = 1;
    this.client.mumPlaying = true;
    this.client.screen = 'game';
    this.client.homework = null;
    this.client.sim.setConnected(true);
    this.client.sim.awayPlan = { keepWorking: true, eatBread: true, runHome: false, autoSell: true };
    this.held?.root.removeFromParent();
    this.held = null;
    this.rig.seated = false;
    this.rig.sit = 0;
    Object.assign(this.rig.stand, AT_THE_DOOR);
    this.overlay.settle(1);
    this.stage.seatAtDesk();
    // So that is who it was.
    this.sound.hum(4, Infinity, () => undefined);
    this.mum.hat.visible = this.wearsHat;
    if (this.hat) this.hat.visible = false;
    for (const n of this.notes.list) this.notes.peel(n);
    this.lamp.on = true;
    this.talk = new Conversation();
    this.hear(this.talk);
    this.beat = -1.6;
    this.endStep = 0;
    this.canvas.classList.add('is-playing');
    this.canvas.focus({ preventScroll: true });
    this.grabMouse();
  }

  private beside = false;

  /** There is one in the bank. There are eleven more in the loft. */
  private get wearsHat(): boolean {
    return this.client.sim.gear.has('hat');
  }

  private epilogue(dt: number): void {
    const script = epilogueScript(favouriteExcuse(this.career.week.excuses), this.wearsHat);
    this.talk.update(dt);
    // Closer, one floorboard at a time.
    const { stand } = this.rig;
    const mark = this.beside ? BESIDE : CREEP[Math.min(CREEP.length - 1, Math.max(0, this.endStep - 1))]!;
    const k = ease(dt, this.beside ? 1.3 : 0.7);
    this.rig.kneel += ((this.beside ? 1 : 0) - this.rig.kneel) * k;
    stand.x += (mark.x - stand.x) * k;
    stand.z += (mark.z - stand.z) * k;
    const her = anglesOf(new THREE.Vector3(stand.x, this.rig.camera.position.y, stand.z), this.beside ? this.rig.worldPoint({ x: 440, y: 225 }) : this.tmp.set(0.86, 0.68, -0.95));
    stand.yaw += turn(stand.yaw, her.yaw) * k;
    stand.pitch += (her.pitch - stand.pitch) * k;
    if (this.beat < 0) {
      this.beat = Math.min(0, this.beat + dt);
      return;
    }
    if (!this.talk.idle || this.talk.asking) return;
    const beat = script[this.endStep];
    if (!beat) {
      if (!this.beside) {
        // He was only going to look over her shoulder for a second.
        this.beside = true;
        this.overlay.settle(0);
        this.stage.swivelTo(0);
        this.client.wrapUp();
      }
      this.endT += dt;
      if (this.endT > LINGER && this.endStep === script.length) {
        // One left on the film.
        this.endStep++;
        this.photographer.both(this.pictured);
        this.click();
        const snap = this.photographer.collect(4);
        if (snap && !this.practice) {
          const fridge = loadFridge(drawer);
          this.pin({ ...fridge, week: [...Array.from({ length: 5 }, (_, i) => fridge.week[i] ?? null), snap] });
        }
      }
      if (this.endT > LINGER + 0.9) this.post.fade = Math.max(0, this.post.fade - dt * 0.4);
      if (this.post.fade <= 0) this.verdict();
      return;
    }
    this.endStep++;
    this.endT = 0;
    this.talk.start([{ who: 'mum', text: beat.mum ?? (this.endStep === 1 ? '(click. click. click-click.)' : '(click.)'), mood: 'warm' }], {
      options: beat.choices.map((c) => c.say),
      onAnswer: (option) => {
        const choice = beat.choices[option - 1]!;
        this.stage.swivelTo(this.endStep >= 3 ? 1 : 0);
        this.talk.start([{ who: 'daniel', text: choice.say, hold: 0.7 }, { who: 'mum', text: choice.mum, mood: 'amused', hold: 2.2 }]);
      },
    });
  }

  private verdict(): void {
    this.state = 'verdict';
    if (!this.practice) drawer.removeItem(LATE_FRIDAY);
    this.release();
    this.post.fade = 0.3;
    if (!weekComplete(this.career)) {
      this.onRestart();
      return;
    }
    const { week } = this.career;
    const v = weekVerdict(week.reports, week.lieDebt, this.practice ? 0 : this.fridaySuspicion);
    const next = completeWeek(this.career, v.endingId, v.weekTotal);
    const fridge = loadFridge(drawer);
    this.sound.paper();
    this.card = showVerdict(this.root, v, { found: collectedEndingCount(next.gallery), of: ENDING_ARCHIVE.length }, fridge.week, () => {
      if (!movedOn(this.career, loadCareer(drawer))) {
        this.pin(pinEnding(fridge, v.endingId, fridge.week[5] ?? fridge.week[4] ?? null));
        saveCareer(drawer, next);
      }
      this.onRestart();
    });
  }

  /** She sleeps on it, so the file only keeps half. */
  private get fridaySuspicion(): number {
    return this.evening.ended ? this.evening.mum.suspicion : this.career.week.suspicionCarry * 2;
  }

  private release(): void {
    this.locked = false;
    this.loose = false;
    this.canvas.classList.remove('is-playing');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** The window has become too small to live in. Nobody loses an evening over that. */
  shelve(on: boolean): void {
    this.shelved = on;
    if (on && this.playable) this.pause(true);
    if (!on) this.last = 0;
  }

  private pause(on: boolean): void {
    if (on === this.paused) return;
    this.paused = on;
    this.sound.pause(on);
    this.rig.keys.clear();
    this.rig.glance(false, this.door);
    this.pauseCard?.remove();
    this.pauseCard = null;
    this.canvas.classList.toggle('is-playing', !on);
    if (!on) return;
    this.pauseCard = showPause(this.root, this.touch, { volume: this.sound.getVolume(), mouse: this.feel, captions: this.captions }, {
      captions: (v) => this.setCaptions(v),
      volume: (v) => this.setVolume(v),
      mouse: (v) => this.setFeel(v),
      resume: () => {
        this.pause(false);
        this.grabMouse();
        this.canvas.focus({ preventScroll: true });
      },
    });
  }

  // ----- one frame ---------------------------------------------------------------------------

  private frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (this.shelved || this.lost) return;
    const raw = this.last ? now - this.last : 16;
    this.last = now;
    const dt = Math.min(0.1, raw / 1000);
    if (!this.paused) {
      this.step(dt);
      this.linger = 1.5;
    } else if ((this.linger -= dt) < 0) return; // A paused bedroom is a photograph.
    // Before painting: a canvas that changes size goes blank.
    if (!this.opts.low && !document.hidden && this.pacer.frame(raw)) this.resize();
    this.paint(this.paused ? 0 : dt);
  };

  /** Everything that takes time, taking it. */
  private step(dt: number): void {
    const { rig, client, evening, room, stage, clutter } = this;
    const fast = dt * this.opts.speed;
    this.time += dt;
    this.sinceAct += dt;
    if (!rig.seated) this.upFor += fast;
    if (this.state === 'title') this.browse(dt);
    if (this.loose && this.playable) this.nudge(dt);
    this.away = rig.seated && !rig.onScreen && !rig.glancing ? this.away + dt : 0;
    // There is nothing to look round for until he has logged in.
    rig.firm = client.screen === 'game' ? 1 : 4;
    rig.leanLimit = stage.onSet && evening.mumAt === 'inside' && this.state === 'playing' ? 0.38 : 1;
    rig.update(dt);
    if (rig.sit >= 1 && rig.sitSeconds > 1.2) rig.sitSeconds = 1.15;

    if (this.state === 'playing') {
      this.connect(fast);
      if (rig.onScreen && !this.wasOnScreen) client.movePointer(rig.gaze.cursor.x, rig.gaze.cursor.y);
      if (!rig.onScreen && this.wasOnScreen) client.letGo();
      this.wasOnScreen = rig.onScreen;
      if (this.clock) this.direct(evening.update(fast, this.witness()));
      client.dinnerIn = evening.remaining;
      client.overtime = evening.overtime;
    } else if (this.state === 'dinner') {
      evening.update(fast, this.witness());
      this.dinner(dt * Math.min(4, this.opts.speed));
    } else if (this.state === 'epilogue') {
      if (this.beat < 0) this.post.fade = Math.min(1, this.post.fade + dt * 0.6);
      this.epilogue(dt * Math.min(4, this.opts.speed));
    }
    if (this.state !== 'dinner' && this.state !== 'report') client.update(dt * 1000, !rig.seated && this.state === 'playing');

    this.look();
    this.walkOver(dt);
    if (this.cross && (this.cross.t += dt) * 1000 > CROSS_MS) this.cross = null;
    this.carry(dt);
    clutter.update(dt);
    if (this.pressing) {
      this.pressing.left -= fast;
      const done = this.pressing.left <= 0;
      if (stage.arrived) stage.reachFor(done ? null : this.pressing.at);
      if (done) this.pressing = null;
    }
    this.notes.update(dt, this.power);
    client.paper = rig.onScreen && this.notes.over(rig.gaze.cursor) ? 'Peel-off Note' : null;
    stage.update(dt * Math.min(4, this.opts.speed), rig.camera.position);
    this.speak(dt);
    this.lights(dt);
    room.tick(this.time, dt);
    const seated = rig.seated ? 1 : 0;
    if (this.state !== 'epilogue') room.chair.rotation.y += (seated ? 0 - room.chair.rotation.y : -0.55 - room.chair.rotation.y) * ease(dt, 3);
    const hand = rig.onScreen ? rig.gaze.cursor : client.mumPlaying ? client.pointer : null;
    if (hand) {
      const { x, y } = hand;
      room.mouse.position.x += (this.mouseHome.x + (x / 512 - 0.5) * 0.07 - room.mouse.position.x) * ease(dt, 25);
      room.mouse.position.z += (this.mouseHome.z + (y / 384 - 0.5) * 0.05 - room.mouse.position.z) * ease(dt, 25);
    }

    // Nothing interrupts like a mother. Everything else he can tune out.
    const calling = !this.talk.idle && !this.talk.current?.muffled;
    const lost = rig.onScreen && rig.engaged > 0.95 && client.screen === 'game' && client.homework === null && client.sim.connected;
    if (calling || !lost || this.state !== 'playing') this.immersion += (0 - this.immersion) * ease(dt, calling ? 3.2 : 5);
    else this.immersion = Math.min(1, this.immersion + fast / 16);
    rig.immersion = this.immersion;
    const playing = client.screen === 'game' && client.sim.connected && client.homework === null && this.power > 0.5 && this.state !== 'title' && this.state !== 'verdict';
    this.sound.mix(rig.engaged, this.immersion, this.pan(stage.onSet ? this.mum.root.position : this.door), playing, this.state === 'epilogue' ? this.talk.talking !== null && !this.talk.current?.text.startsWith('(') : calling);
  }

  private get mouseHome(): THREE.Vector3 {
    this.mouseRest ??= this.room.mouse.position.clone();
    return this.mouseRest;
  }
  private mouseRest: THREE.Vector3 | null = null;

  /** At the title he is only looking in. */
  private browse(dt: number): void {
    const { stand } = this.rig;
    const k = ease(dt, 2.2);
    stand.yaw += (AT_THE_DOOR.yaw - this.idle.x * 0.16 + Math.sin(this.time * 0.23) * 0.012 - stand.yaw) * k;
    stand.pitch += (AT_THE_DOOR.pitch - this.idle.y * 0.09 + Math.sin(this.time * 0.31) * 0.008 - stand.pitch) * k;
  }

  /** Without pointer lock a mouse runs out of window. Keep turning anyway. */
  private nudge(dt: number): void {
    const push = (v: number): number => Math.sign(v) * Math.max(0, Math.abs(v) - 0.42) * 12000 * dt;
    if (this.menu) return;
    // At the screen, only the sides count. The top of the window is where the other tabs are.
    if (this.rig.onScreen) this.rig.look(Math.abs(this.idle.x) > 0.47 ? push(this.idle.x) : 0, 0);
    else this.rig.look(push(this.idle.x), push(this.idle.y) * 0.5);
  }

  private connect(dt: number): void {
    if (this.dialling >= 0) {
      this.dialling += dt / DIAL_SECONDS;
      this.client.connectProgress = clamp01(this.dialling);
      if (this.dialling >= 1) {
        this.dialling = -1;
        this.client.screen = 'game';
        this.clock = true;
        this.hints.sit = this.spec.night === 0 ? 24 : 6;
      }
    }
    if (this.clock) return;
    this.waited += dt;
    if (this.waited > PATIENCE || !this.rig.seated) this.clock = true;
  }

  private witness(): Witness {
    const { client, rig } = this;
    return {
      activity: rig.seated ? client.activity : 'away', inCombat: client.inCombat, immersion: this.immersion,
      hp: client.sim.player.hp, deaths: client.sim.stats.deaths,
      gold: client.sim.player.coins, held: this.held?.physical ?? null,
    };
  }

  private carry(dt: number): void {
    const item = this.held;
    if (!item) return;
    const big = item.physical === 'laundry';
    const engaged = this.rig.engaged;
    const to = this.tmp.set(big ? 0.2 : 0.17, (big ? -0.27 : -0.17) - engaged * 0.3, big ? -0.5 : -0.38);
    const k = ease(dt, 13);
    item.root.position.lerp(to, k);
    item.root.scale.lerp(new THREE.Vector3().setScalar(big ? 0.72 : 0.9), k);
    item.root.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, item.physical === 'mugs' ? -0.5 : 0.7, 0)), k);
  }

  private speak(dt: number): void {
    const { talk } = this;
    const talking = talk.talking;
    this.mouth += ((talking ? this.mouthWant : 0) - this.mouth) * ease(dt, 26);
    this.mum.head.mood = this.mood;
    this.stage.addressing = talk.current?.who === 'mum' && talk.options.length === 0;
    this.mum.head.mouth = talking === 'mum' ? this.mouth : 0;
    const line = talk.current;
    if (!line) {
      this.view = null;
      this.client.dialogue = null;
      return;
    }
    const mum = line.who === 'mum';
    const faceless = line.muffled || line.offstage;
    if (!faceless) this.heads.update(dt, line.who, mum ? this.mood : 'warm', this.mouth, this.time);
    const v: DialogueView = this.view ?? { speaker: '', text: '', shown: 0, options: [], hover: -1, timeLeft: null, head: null, headRight: false };
    // The light is on, and there is somebody in his chair.
    const nobody = this.state === 'epilogue' && this.endStep <= 1 && mum && line.text.startsWith('(');
    v.speaker = nobody ? 'Somebody' : !mum ? 'Daniel' : line.muffled ? 'Somewhere behind you' : line.offstage ? 'Mum (downstairs)' : 'Mum';
    v.text = line.text;
    v.shown = talk.shown;
    // Somebody with thumbs gets them on slips of paper instead.
    v.options = this.touch ? [] : talk.options;
    v.timeLeft = this.state === 'playing' ? this.evening.patience : null;
    v.head = faceless || nobody ? null : this.heads.canvas;
    v.headRight = !mum;
    v.waiting = talk.asking && this.touch;
    if (!v.options.length) v.hover = -1;
    // A new subject starts wherever he is. An old one follows him.
    const down = this.onGlass;
    if (!this.view) this.lift = down ? 0 : 1;
    else this.lift = clamp01(this.lift + (down ? -dt : dt) / 0.42);
    this.view = v;
    this.client.dialogue = this.lift < LANDING && this.client.homework === null ? v : null;
    if (down && this.client.pointer) this.client.movePointer(this.client.pointer.x, this.client.pointer.y);
  }

  /** 0: the conversation is on the glass. 1: it has followed him out. */
  private lift = 1;

  /** Mudwick's furniture, as seen from where he is. Not when it is behind him, or edge-on. */
  private get glass(): OnGlass | null {
    const { camera } = this.rig;
    let seen = true;
    const at = ({ x, y }: Corner): Corner => {
      const p = this.rig.worldPoint({ x, y }).project(camera);
      if (p.z >= 1 || Math.abs(p.x) > 1.7 || Math.abs(p.y) > 1.7) seen = false;
      return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (0.5 - p.y * 0.5) * window.innerHeight };
    };
    const [a, b, c, d] = TAKEAWAY.chat;
    const made: OnGlass = { chat: [at(a), at(b), at(c), at(d)], label: at(TAKEAWAY.label), clock: at(TAKEAWAY.clock), cursor: at(this.rig.gaze.cursor) };
    return seen ? made : null;
  }

  /** The conversation happens wherever he is looking. */
  private get onGlass(): boolean {
    return this.rig.onScreen && this.rig.sit > 0.75 && this.client.screen === 'game' && this.client.homework === null && this.power > 0.5 && this.legible;
  }

  /** On a telephone the glass is a couple of inches across, and what she says matters. */
  private get legible(): boolean {
    return !this.touch || window.innerHeight >= 600;
  }

  private lights(dt: number): void {
    const { room, evening, lamp } = this;
    const late = this.state === 'epilogue' || this.state === 'verdict';
    const dusk = late ? 1 : clamp01(evening.t / SESSION_LENGTH) ** 1.15;
    room.setTime(dusk, this.clutter.daylight);
    if (evening.t >= 210) lamp.on = true;
    lamp.k += ((lamp.on ? 1 : 0) - lamp.k) * ease(dt, 16);
    room.setDeskLamp(lamp.k);
    // An inspection is conducted under the big light.
    const big = this.state === 'playing' && evening.mumAt === 'inside' && this.mum.root.position.z < 1.75 ? 1 : 0;
    if (big === 1 && this.big < 0.01) this.sound.lamp();
    this.big += (big - this.big) * ease(dt, big ? 22 : 4);
    room.setBigLight(this.big);
    const minutes = late ? 21 * 60 + 52 : 17 * 60 + 55 + Math.floor(evening.t / 60);
    room.setClock(`${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`);
  }

  private paint(dt: number): void {
    const { crt, client, rig } = this;
    // The game is drawn as often as it is looked at.
    this.pcAge += dt;
    if (this.pcAge > 1 / 60 - 0.002 && (rig.engaged > 0.2 || this.pcAge > 1 / 20)) {
      this.pcAge = 0;
      client.render();
      crt.texture.needsUpdate = true;
    }
    crt.setPower(this.power);
    crt.tick(this.time);
    crt.shine(dt);
    this.shadows(dt);
    const focus = this.state === 'report' || this.state === 'verdict' ? 0.6 : this.immersion * rig.engaged;
    this.post.focus += (focus - this.post.focus) * ease(Math.max(dt, 1 / 120), 6);
    this.post.render(this.scene, rig.camera, this.time);
    // Afterwards, because it borrows the shadows. Nobody has ever noticed a
    // reflection being one frame late.
    this.reflect(dt);
    this.overlay.draw(dt, this.overlayView(dt));
    this.dazzle *= 1 - ease(dt, 4.5);
    this.overlay.dazzle(this.dazzle);
    this.thumbs?.update(this.thumbsView);
  }

  /**
   * Shadows are drawn when something has moved, which in this bedroom is
   * mostly never. With his nose against the glass they can also be a little
   * late: she is behind him, and so is her shadow.
   */
  private shadows(dt: number): void {
    const { renderer, room, rig, stage, cast } = this;
    this.shadowAge += dt;
    if (!renderer.shadowMap.enabled) return;
    const { sun, hall, chair } = room;
    // Two, so that wherever a thing comes to rest, its shadow does too.
    if (stage.dirty || this.held !== null || this.clutter.busy || Math.abs(chair.rotation.y - cast.chair) > 0.002) cast.owed = 2;
    const due = cast.owed > 0 ? this.shadowAge > (rig.seated && rig.onScreen ? 1 / 20 : 0) : this.shadowAge > 5;
    const sank = Math.abs(sun.position.y - cast.sun) > 0.004;
    if (!due && !sank) return;
    sun.shadow.needsUpdate = sun.intensity > 0;
    cast.sun = sun.position.y;
    if (!due) return;
    this.shadowAge = 0;
    cast.owed = Math.max(0, cast.owed - 1);
    stage.dirty = false;
    cast.chair = chair.rotation.y;
    hall.shadow.needsUpdate = true;
  }

  /** A picture hides most of it. Company shows through; so does the off switch. */
  private reflect(dt: number): void {
    if (this.opts.low) {
      this.crt.setSilver(0, 0);
      return;
    }
    const { stage, mirror } = this;
    const off = 1 - this.power;
    this.silver += (0.05 + off * 0.45 - this.silver) * ease(dt, 3);
    this.ghost += ((stage.onSet && this.state === 'playing' ? (this.mum.root.position.z > 0.9 ? 0.42 : 0.16) * Math.min(1, stage.door * 2) : 0) * this.power - this.ghost) * ease(dt, 5);
    this.crt.setSilver(this.silver, this.ghost);
    mirror.self.head.mouth = this.talk.talking === 'daniel' ? this.mouth : 0;
    mirror.self.head.staring = off > 0;
    mirror.self.head.mood = off > 0.5 ? 'dry' : 'warm';
    mirror.update(dt, this.scene, this.rig.camera, this.pictured.how, off > 0, stage.onSet);
  }

  private overlayView(dt: number): OverlayView {
    const { rig, evening } = this;
    const inRoom = this.playable && !rig.onScreen && !this.beside;
    const choices = inRoom && !this.menu && !this.touch ? this.choices() : [];
    if (this.meant && (this.meant.left -= dt) < 0) this.meant = null;
    const lost = rig.seated && !rig.onScreen && this.away > 1.5;
    let hint: OverlayView['hint'] = null;
    if (this.state === 'playing' && !this.talk.current) {
      if (rig.onScreen && this.hints.stand > 0 && this.hints.stand < 90) {
        this.hints.stand -= dt;
        hint = [this.touch ? ['Get up', 'then tap what she wants'] : ['E', 'stand up']];
      } else if (rig.onScreen && this.hints.sit > 0) {
        this.hints.sit -= dt;
        hint = this.hints.sit > 12
          ? [[this.touch ? 'Tap' : 'Click', 'trees, flax, goblins'], [this.touch ? 'Hold' : 'Right-click', 'more options']]
          : this.touch ? [['Swipe', 'look round your room']] : [['Space', 'look at the door'], ['F', 'homework.doc'], ['Enter', 'chat'], ['E', 'stand up']];
      } else if (lost && !this.touch) hint = [['Space', 'back to the screen'], ['E', 'stand up']];
      else if (!rig.seated && this.spec.night === 0 && this.sinceAct > 3 && evening.choresDone === 0) {
        hint = this.touch ? [['Tap', this.held ? 'where it goes' : 'a thing, or the carpet'], ['Swipe', 'look round'], ['Hold', 'more options']] : [['Click', this.held ? 'where it goes' : 'walk there, pick it up'], ['Right-click', 'more options'], ['W A S D', 'walk']];
      }
    } else if (this.talk.options.length && this.view && !this.onGlass) hint = null;
    return {
      inRoom,
      action: this.touch ? this.meant?.label ?? null : choices[0] ? { ...choices[0], more: choices.length - 1 } : null,
      glass: this.glass,
      lift: this.lift,
      dialogue: this.view && this.state !== 'report' ? this.view : null,
      menu: this.menu ? { labels: this.menu.choices, hover: this.menu.hover, at: this.menu.at } : null,
      dinnerIn: this.state === 'playing' && this.clock ? evening.remaining : null,
      overtime: evening.overtime,
      quests: evening.list,
      hint,
      crosshair: inRoom && !this.touch,
      cross: inRoom ? this.crossed() : null,
    };
  }

  private get thumbsView(): ThumbsView {
    const { rig, client, talk } = this;
    return {
      live: this.playable && !this.shelved, seated: rig.seated, chair: this.state === 'playing', away: rig.seated && !rig.onScreen && !rig.glancing,
      online: client.screen === 'game', essay: client.homework !== null, typing: client.typing,
      replies: talk.options, paper: this.overlay.papered, patience: this.state === 'playing' ? this.evening.patience : null,
    };
  }

  /** The mark stays where he put it, even if his head does not. */
  private crossed(): OverlayView['cross'] {
    if (!this.cross) return null;
    const { x, y, z } = this.tmp.copy(this.cross.at).project(this.rig.camera);
    return z < 1 ? { x, y, k: (this.cross.t * 1000) / CROSS_MS, red: this.cross.red } : null;
  }

  private get ratio(): number {
    if (this.opts.low) return 0.5;
    return pixelRatio(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, this.pacer.scale);
  }

  private resize(): void {
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.rig.camera.aspect = window.innerWidth / window.innerHeight;
    this.post.resize();
    this.overlay.hand = this.touch;
    this.overlay.inset = this.thumbs?.inset ?? { left: 0, right: 0 };
    this.overlay.resize();
    this.rig.margin = this.touch ? 84 + Math.max(this.overlay.inset.left, this.overlay.inset.right) : 0;
    this.linger = Math.max(this.linger, 0.1);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const fn of this.undo) fn();
    this.release();
    this.sound.dispose();
    this.heads.dispose();
    this.mirror.dispose();
    this.post.dispose();
    disposeTree(this.scene);
    this.renderer.dispose();
    // Hand the memory back now, not whenever the browser next tidies its room.
    this.renderer.forceContextLoss();
    this.thumbs?.dispose();
    this.overlay.dispose();
    this.root.replaceChildren();
  }
}
