/**
 * One boy, one bedroom, one camera, one frame at a time. This file owns the
 * loop and the wiring; it does not own any of the jokes. What he can do about
 * the room is in `hands.ts`, and what you do about him is in `controls.ts`.
 */
import * as THREE from 'three';
import { Sound } from './audio/sound';
import { KEY } from './audio/tune';
import { Controls } from './controls';
import { Conversation, type MumMood } from './dialogue/conversation';
import { epilogueScript } from './dialogue/converse';
import { BLACK_GLASS, HOMEWORK_LINES, HUMMING, NOTES } from './dialogue/script';
import { SESSION_LENGTH } from './director/director';
import { NIGHTS, nightSpec, type NightSpec } from './director/nights';
import { Evening, type Cue, type Witness } from './evening';
import { Hands, REACH_STANDING } from './hands';
import { MudwickClient, TAKEAWAY } from './mmo/client/client';
import { CROSS_MS, MENU_ROW, type DialogueView } from './mmo/client/ui';
import { gearById } from './mmo/sim/gear';
import type { SimEvent } from './mmo/sim/types';
import {
  CAREER_KEY, completeWeek, favouriteExcuse, hasTornCareer, loadCareer, movedOn, recordNight, saveCareer, TORN_KEY, weekComplete, type Career,
} from './score/career';
import { FRIDGE_KEY, loadFridge, pinEnding, pinNight, saveFridge, type Day, type Snap } from './score/fridge';
import { recordReport, type ReportHistorySummary } from './score/history';
import { subjects } from './score/remarks';
import { computeScore } from './score/score';
import { collectedEndingCount, ENDING_ARCHIVE, endingGallery, gradeFor, weekVerdict } from './score/week';
import type { Home, Saturday } from './saturday';
import type { Sunday, Upstairs } from './sunday';
import { createSessionSeed, formatSessionSeed } from './session';
import { drawer } from './save';
import { showFridge } from './ui/fridge';
import { fingersOnly } from './ui/gate';
import { Overlay, type OnGlass, type OverlayView } from './ui/overlay';
import { LANDING, type Corner } from './ui/sheet';
import { showPause } from './ui/pause';
import { showReport, showVerdict } from './ui/report';
import type { ThumbsView } from './ui/thumbs';
import { showTitle } from './ui/title';
import { ChatHeads } from './world/chathead';
import { Clutter } from './world/clutter';
import { buildCrt, type Crt } from './world/crt';
import { disposeTree } from './world/kit';
import { buildKeepsakes } from './world/keepsakes';
import { thriftyLights } from './world/lights';
import { Mum } from './world/mum';
import { Notes } from './world/notes';
import { Pace, pixelRatio } from './world/pace';
import { softwareDisplay } from './world/present';
import { Photographer, type Subject } from './world/photographer';
import { PostChain } from './world/post';
import { Reflection } from './world/reflection';
import { anglesOf, Rig, turn } from './world/rig';
import { buildRoom, CRT_AT, DOOR, proxyBox, type Hotspot, type RoomWorld } from './world/room';
import { Stage } from './world/stage';
import { breather, inTurns } from './world/turns';

export interface GameOptions {
  speed: number;
  startAt: number;
  skipTitle: boolean;
  seed?: number;
  /** Plays this night without touching the career file. */
  night?: number;
  low?: boolean;
  /** The other side of the door. */
  saturday?: (home: Home) => Saturday;
  /** The other end of the cable. */
  sunday?: (home: Upstairs) => Sunday;
}

type State = 'title' | 'playing' | 'dinner' | 'report' | 'epilogue' | 'verdict' | 'saturday';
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
/** Friday, 21:52. Across the carpet towards the light. */
const CREEP = [AT_THE_DOOR, { x: -0.3, z: 1 }, { x: 0.12, z: 0.62 }] as const;
/** Beside her, with his chin about level with the desk. */
const BESIDE = { x: 0.42, z: -0.86 } as const;
/** Long enough to read everything Linda has to say. */
const LINGER = 11.5;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const ease = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate);

/** The things that take longest to make. */
interface Heavy {
  career: Career;
  spec: NightSpec;
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  mum: Mum;
  room: RoomWorld;
  heads: ChatHeads;
}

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

  readonly spec: NightSpec;
  private readonly seed: number;
  private readonly practice: boolean;
  private career: Career;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly present: ReturnType<typeof softwareDisplay>;
  private readonly scene = new THREE.Scene();
  private readonly post: PostChain;
  readonly hands: Hands;
  readonly controls: Controls;
  private readonly heads: ChatHeads;
  private readonly photographer: Photographer;
  readonly overlay: Overlay;
  readonly sound = new Sound();
  private readonly mum: Mum;
  /** The paper hat on the monitor, if he has one. */
  private hat: THREE.Object3D | null = null;
  readonly spots: Hotspot[] = [];
  readonly saturday: Saturday | null = null;
  readonly sunday: Sunday | null = null;
  readonly door = new THREE.Vector3(DOOR.x, 1.45, DOOR.z);
  private readonly tmp = new THREE.Vector3();
  private readonly undo: (() => void)[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;
  private disposed = false;

  talk: Conversation;
  view: DialogueView | null = null;
  private mouth = 0;
  private mouthWant = 0;
  private mood: MumMood = 'warm';

  private pauseCard: HTMLElement | null = null;
  private pauseKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private title: ReturnType<typeof showTitle> | null = null;
  private card: HTMLElement | null = null;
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
  /** The last of the flash, still on the inside of his eyelids. */
  private dazzle = 0;
  /** Mum, one arm out, with a note on the end of it. */
  private pressing: { at: THREE.Vector3; left: number } | null = null;
  /** Seconds since he got up. */
  private upFor = 0;
  /** Extra seconds of dinner, if he was at the screen when it went. */
  private stare = 0;
  private wasOnScreen = false;
  private hints = { sit: 0, stand: 0 };
  private readonly pacer = new Pace();

  /** Throws if there is nothing to draw it with. */
  static async open(root: HTMLElement, opts: GameOptions, onRestart: (day?: Day) => void): Promise<Game> {
    const career = loadCareer(drawer);
    const spec = nightSpec(opts.saturday || opts.sunday ? 0 : opts.night ?? career.week.night);
    const canvas = document.createElement('canvas');
    canvas.id = 'room-canvas';
    canvas.tabIndex = -1;
    canvas.setAttribute('aria-label', "Mike's bedroom, October 2004");
    root.append(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    thriftyLights();
    renderer.setClearColor(0, 1);
    renderer.shadowMap.enabled = !opts.low;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    await breather();
    const mum = new Mum();
    await breather();
    const physical = Object.values(spec.slots).map((c) => c.id);
    const room = await inTurns(buildRoom({ night: spec.night, phone: true, curtainsClosed: physical.includes('curtains'), bedUnmade: physical.includes('bed'), ...(opts.saturday ? { day: 5 } : opts.sunday ? { day: 6 } : {}) }));
    const heads = new ChatHeads(renderer, opts.saturday ? 224 : undefined);
    await breather();
    return new Game(root, opts, onRestart, { career, spec, canvas, renderer, mum, room, heads });
  }

  private constructor(readonly root: HTMLElement, private readonly opts: GameOptions, private readonly onRestart: (day?: Day) => void, heavy: Heavy) {
    this.career = heavy.career;
    this.practice = opts.night !== undefined;
    this.spec = heavy.spec;
    this.seed = opts.seed ?? createSessionSeed();
    const { character, week } = this.career;

    this.client = new MudwickClient({
      seed: this.seed, speed: opts.speed, night: this.spec.night, character, doubleXp: this.spec.beats.doubleXp ?? false,
      ...(!opts.sunday && { goal: gearById(this.spec.goal).price, goalGear: this.spec.goal }),
    });
    this.client.sim.awayPlan = { ...character.awayPlan };
    this.client.loginSubtitle = this.spec.beats.doubleXp ? 'DOUBLE XP TONIGHT ONLY' : `World 1. ${NIGHTS[this.spec.night]!.day}.`;

    // ----- the bedroom
    this.canvas = heavy.canvas;
    this.renderer = heavy.renderer;
    this.present = softwareDisplay(this.canvas);
    if (this.present) {
      this.renderer.shadowMap.type = THREE.BasicShadowMap;
      heavy.room.sun.shadow.mapSize.setScalar(768);
      heavy.room.hall.shadow.mapSize.setScalar(512);
    }
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.mum = heavy.mum;
    this.room = heavy.room;
    this.crt = buildCrt(this.client.canvas);
    this.crt.root.position.set(...CRT_AT);
    this.crt.root.rotation.x = -0.045;
    this.room.root.add(this.crt.root, this.mum.root);
    this.notes = new Notes(this.crt, this.room.root);
    this.mirror = new Reflection(this.renderer, this.crt, this.room.root, this.mum.root);
    this.scene.add(this.mirror.self.root);
    const made = buildKeepsakes(this.room, this.crt.root, character.gear);
    this.hat = made.hat;
    this.clutter = new Clutter(this.room, this.spec, opts.sunday !== undefined);
    this.stage = new Stage(this.room, this.mum);
    this.rig = new Rig(window.innerWidth / window.innerHeight, this.crt, () => this.room.colliders);
    this.scene.add(this.room.root, this.rig.camera);
    this.post = new PostChain(this.renderer, opts.low || this.present ? 0 : 4);
    this.heads = heavy.heads;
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
    this.talk = opts.saturday || opts.sunday ? new Conversation() : this.evening.talk;
    this.saturday = opts.saturday?.(this) ?? null;
    this.sunday = opts.sunday?.(this) ?? null;
    this.hear(this.talk);
    this.hands = new Hands(this);
    this.controls = new Controls(this);
    this.wire();
    this.lost = this.renderer.getContext().isContextLost();
    MENU_ROW.h = 12;
    if (fingersOnly()) this.controls.useHand(true);
    this.scene.updateMatrixWorld(true);
  }

  // ----- beginnings ------------------------------------------------------------

  /** The graphics card learns its lines. Nobody can touch anything until it has. False if everybody has gone home. */
  async learn(): Promise<boolean> {
    await Promise.all([this.post.learn(this.scene, this.rig.camera), this.heads.learn()]);
    return !this.disposed;
  }

  start(): void {
    this.controls.wire();
    Object.assign(this.rig.stand, AT_THE_DOOR);
    const volume = Number(drawer.getItem('j5mm-volume') ?? '0.6');
    this.sound.setVolume(Number.isFinite(volume) ? volume : 0.6);
    this.room.sun.shadow.needsUpdate = this.room.hall.shadow.needsUpdate = true;
    this.post.rehearse(this.scene, this.rig.camera);
    this.heads.update(1, 'mum', 'warm', 0, 0);
    if (this.saturday) {
      this.state = 'saturday';
      this.post.fade = 0;
      this.saturday.begin();
      this.takeOver();
    } else if (this.sunday) {
      this.state = 'playing';
      this.post.fade = 0;
      this.sunday.begin();
      this.takeOver();
      this.intoTheChair();
    } else if (!this.practice && weekComplete(this.career)) {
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

  /** Nobody has to click on anything twice. */
  private takeOver(): void {
    // The first thing she does is knock, and it ought to make a noise.
    if (navigator.userActivation?.hasBeenActive) this.sound.unlock();
    this.canvas.classList.add('is-playing');
    this.canvas.focus({ preventScroll: true });
    this.controls.grabMouse();
  }

  private showTitle(): void {
    const { week } = this.career;
    this.title = showTitle(this.root, {
      day: this.spec.day, title: this.spec.title, night: this.spec.night, grades: week.reports.map((r) => gradeFor(r.total)),
      endings: { found: collectedEndingCount(this.career.gallery), of: ENDING_ARCHIVE.length }, volume: this.sound.getVolume(),
      hasCareer: week.reports.length > 0 || this.career.gallery.length > 0 || this.career.character.gear.length > 0,
      saturday: this.career.weeksCompleted.length > 0 || this.career.gallery.length > 0,
      sunday: loadFridge(drawer).saturday !== undefined,
      torn: week.reports.length === 0 && this.career.weeksCompleted.length === 0 && hasTornCareer(drawer),
    }, {
      onFridge: () => this.openFridge(),
      onSaturday: () => this.onRestart('saturday'),
      onSunday: () => this.onRestart('sunday'),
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
    const { week, kept, saturday = null, sunday = null } = loadFridge(drawer);
    root.inert = true;
    showFridge(this.root, {
      endings: endingGallery(this.career.gallery).map((e) => ({ ...e, snap: kept[e.id] ?? null })),
      week: week.slice(0, this.career.week.reports.length),
      weekend: [saturday, sunday],
    }, () => {
      root.inert = false;
      root.querySelector<HTMLElement>('.endings')?.focus({ preventScroll: true });
    });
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
    this.takeOver();
    this.controls.fillPhone();
    this.intoTheChair();
  }

  private intoTheChair(): void {
    this.rig.sitSeconds = 2.7 / Math.min(4, this.opts.speed);
    this.rig.sitDown();
    window.setTimeout(() => this.disposed || this.sound.chair(true), 1100);
  }

  // ----- wiring ---------------------------------------------------------------------

  get playable(): boolean {
    return !this.paused && (this.state === 'playing' || this.state === 'epilogue' || this.state === 'saturday');
  }

  get patient(): boolean {
    return this.opts.speed === 1;
  }

  private wire(): void {
    const on = <T extends Event>(to: EventTarget, type: string, fn: (e: T) => void): void => {
      to.addEventListener(type, fn as EventListener);
      this.undo.push(() => to.removeEventListener(type, fn as EventListener));
    };
    on(window, 'resize', () => this.resize());
    // Closing the window is not how you get out of dinner.
    on<BeforeUnloadEvent>(window, 'beforeunload', (e) => {
      if (navigator.userActivation?.hasBeenActive === false) return;
      if (!this.practice && this.clock && (this.state === 'playing' || this.state === 'dinner')) e.preventDefault();
    });
    // Not every room waits for him, but none of them has to be heard from another tab.
    on(document, 'visibilitychange', () => this.sound.pause(document.hidden || this.paused));
    // The graphics card has gone to make a cup of tea. three.js will put it all back when it returns.
    on(this.canvas, 'webglcontextlost', () => {
      this.lost = true;
      if (this.playable) this.pause(true);
      this.updateResume();
      // Detach the old context's target listeners before three rebuilds its
      // renderer. Otherwise the next resize deletes old buffers on a new context.
      this.post.releaseTargets();
      this.mirror.dispose();
      this.heads.releaseTarget();
      this.room.sun.shadow.dispose();
      this.room.hall.shadow.dispose();
    });
    on(this.canvas, 'webglcontextrestored', () => {
      this.lost = false;
      this.last = 0;
      this.linger = 1.5;
      this.room.sun.shadow.needsUpdate = this.room.hall.shadow.needsUpdate = true;
      this.resize();
      this.updateResume();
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
    clutter.onLanded = (item, target) => this.hands.landed(item, target);
  }

  goAndSit(): void {
    if (this.state !== 'playing') return;
    const chair = this.room.chair.getWorldPosition(new THREE.Vector3());
    const { stand } = this.rig;
    if (Math.hypot(stand.x - chair.x, stand.z - chair.z) < REACH_STANDING / 2) this.sit();
    else this.hands.go(chair.setY(0.5), () => this.sit());
  }

  /** Aim for the cardigan: her face goes above the words, not behind them. */
  glanceAt(): THREE.Vector3 {
    if (!this.stage.onSet) return this.door;
    const at = this.mum.eyes(new THREE.Vector3());
    at.y -= at.distanceTo(this.rig.camera.position) * 0.13;
    return at;
  }

  stand(): void {
    if (!this.rig.seated) return;
    this.controls.menu = null;
    this.rig.standUp();
    this.client.letGo();
    this.sound.chair(false);
    this.upFor = 0;
    this.client.gossip('afk', 2500);
    this.hints.stand = 99;
  }

  sit(): void {
    if (this.state !== 'playing') return;
    this.hands.errand = null;
    this.rig.sitDown();
    this.sound.chair(true);
    this.client.hush('afk');
    if (this.upFor > 5) this.client.gossip('back', 1800);
  }

  homework(): void {
    if (this.state !== 'playing' || !this.rig.seated || this.client.screen !== 'game') return;
    if (this.sunday) {
      this.overlay.say(this.sunday.handedIn);
      return;
    }
    const on = this.client.homework === null;
    this.client.talk(false);
    this.client.homework = on ? HOMEWORK_LINES[Math.min(this.essay++, HOMEWORK_LINES.length - 1)]! : null;
    this.evening.noteHomework(on);
    this.sound.key();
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
        if (this.saturday) {
          this.saturday.died();
          break;
        }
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
      if (line.typed) this.sound.key();
      else this.sound.letter(who, letter, line.muffled ?? line.thought ?? false, line.offstage ?? false);
      const l = letter.toLowerCase();
      this.mouthWant = 'aeiou'.includes(l) ? (l === 'a' || l === 'o' ? 1 : 0.7) : 'mbp'.includes(l) ? 0 : 0.3;
    };
    talk.onLine = (line) => {
      if (line.who === 'mum') this.mood = line.mood ?? 'warm';
      this.sunday?.spoken(line);
      if (!line.muffled) this.overlay.announce(`${(this.saturday ?? this.sunday)?.speaker(line).name ?? (line.who === 'mum' ? 'Mum' : 'Mike')}: ${line.text}`);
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
        this.photographer.mike(this.pictured, c.of, c.flash);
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
        this.hands.errand = null;
        this.rig.way = [];
        this.controls.menu = null;
        this.endT = 0;
        break;
    }
    client.mumQuests = evening.list;
  }

  /** How he would come out, if anybody were to take a picture. */
  private get pictured(): Subject {
    const { rig, hands: { held } } = this;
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
    // Every frame, because he may still let go of a W of his own.
    if (this.endT >= 2.5 + stare && this.endStep === 3) this.rig.keys.add('KeyW');
    if (this.endT > 3.2 + stare) this.post.fade = Math.max(0.3, this.post.fade - dt * 0.8);
    at(4.3 + stare, 3, () => {
      this.rig.keys.clear();
      this.file();
    });
  }

  private file(): void {
    this.state = 'report';
    this.overlay.hush();
    this.controls.release();
    const { evening, client, spec } = this;
    const { sim } = client;
    const score = computeScore(evening.sessionData(sim));
    let history: ReportHistorySummary | null = null;
    const exhibit = this.photographer.collect(spec.night);
    // Two windows, one week: whichever gets to Mum first is the one that counts.
    const elsewhere = !this.practice && movedOn(this.career, loadCareer(drawer));
    if (!this.practice && !elsewhere) {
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
      history = recordReport(drawer, score.total);
      // Last, because it is the biggest. If there is only room for one of them, it is not the photograph.
      if (exhibit) this.pin(pinNight(loadFridge(drawer), spec.night, exhibit));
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
    this.hands.empty();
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
    this.takeOver();
  }

  beside = false;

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
        this.talk.start([{ who: 'mike', text: choice.say, hold: 0.7 }, { who: 'mum', text: choice.mum, mood: 'amused', hold: 2.2 }]);
      },
    });
  }

  // ----- Saturday -------------------------------------------------------------------------------

  photograph(caption: string, alt: string): Snap {
    const snap = this.photographer.view(this.rig.camera, caption, alt);
    this.click();
    return snap;
  }

  dim(to: number): void {
    this.post.fade = to;
  }

  /** Somebody has finished something. Nobody is to make a fuss. */
  finish(day: Day, snap: Snap, better: boolean, card: (root: HTMLElement, leave: (to?: Day) => void) => HTMLElement): void {
    this.state = 'report';
    this.overlay.hush();
    this.controls.release();
    this.post.fade = 0.3;
    const fridge = loadFridge(drawer);
    if (!this.practice && (better || !fridge[day])) this.pin({ ...fridge, [day]: snap });
    this.sound.paper();
    this.card = card(this.root, (to) => this.onRestart(to));
  }

  private verdict(): void {
    this.state = 'verdict';
    if (!this.practice) drawer.removeItem(LATE_FRIDAY);
    this.controls.release();
    this.post.fade = 0.3;
    if (!weekComplete(this.career)) {
      this.onRestart();
      return;
    }
    const { week } = this.career;
    const v = weekVerdict(week.reports, week.lieDebt, this.practice ? 0 : week.suspicionCarry);
    const next = completeWeek(this.career, v.endingId, v.weekTotal);
    const fridge = loadFridge(drawer);
    this.sound.paper();
    const file = (day?: Day) => (): void => {
      if (!movedOn(this.career, loadCareer(drawer))) {
        this.pin(pinEnding(fridge, v.endingId, fridge.week[5] ?? fridge.week[4] ?? null));
        saveCareer(drawer, next);
      }
      this.onRestart(day);
    };
    this.card = showVerdict(this.root, v, { found: collectedEndingCount(next.gallery), of: ENDING_ARCHIVE.length }, fridge.week, file(), file('saturday'));
  }

  /** The window has become too small to live in. Nobody loses an evening over that. */
  shelve(on: boolean): void {
    this.shelved = on;
    if (on && this.playable) this.pause(true);
    if (!on) {
      this.last = 0;
      // The pause button couldn't take focus while the window-size message made the game inert.
      this.pauseCard?.querySelector<HTMLButtonElement>('button.go')?.focus({ preventScroll: true });
    }
  }

  private updateResume(): void {
    const button = this.pauseCard?.querySelector<HTMLButtonElement>('button.go');
    if (!button) return;
    button.disabled = this.lost;
    button.textContent = this.lost ? 'Waiting for the picture…' : 'Carry on';
    if (!this.lost && !this.shelved && document.activeElement === document.body) button.focus({ preventScroll: true });
  }

  pause(on: boolean): void {
    if (on === this.paused) return;
    this.paused = on;
    this.sound.pause(on);
    this.controls.letGo();
    if (this.pauseKeyDown) {
      document.removeEventListener('keydown', this.pauseKeyDown);
      this.pauseKeyDown = null;
    }
    this.pauseCard?.remove();
    this.pauseCard = null;
    this.canvas.classList.toggle('is-playing', !on);
    if (!on) return;
    // It is not always him who stops, and somebody has to press Carry on.
    if (document.pointerLockElement) document.exitPointerLock();
    const resume = (): void => {
      if (this.lost) return;
      this.pause(false);
      this.controls.grabMouse();
      this.canvas.focus({ preventScroll: true });
    };
    this.pauseCard = showPause(this.root, this.controls.touch, this.saturday !== null, { volume: this.sound.getVolume(), mouse: this.controls.feel, captions: this.captions }, {
      captions: (v) => this.setCaptions(v),
      volume: (v) => this.setVolume(v),
      mouse: (v) => this.controls.setFeel(v),
      resume,
    });
    this.pauseKeyDown = (e: KeyboardEvent): void => {
      if (e.code !== 'Escape' || e.repeat || e.ctrlKey || e.metaKey || !this.paused || this.shelved) return;
      e.preventDefault();
      resume();
    };
    document.addEventListener('keydown', this.pauseKeyDown);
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
      this.linger = 0.1;
    } else {
      // A pending frame may still be the old size. Keep the paused redraw
      // until the renderer can actually paint it, even after a long frame.
      if (this.linger <= 0 || (this.present && !this.present.ready())) return;
      this.linger -= dt;
    }
    // Before painting: a canvas that changes size goes blank.
    if (!this.paused && !this.opts.low && !document.hidden && this.pacer.frame(raw)) this.resize();
    if (!this.present || this.present.ready()) this.paint(this.paused ? 0 : dt);
  };

  /** Everything that takes time, taking it. */
  private step(dt: number): void {
    const { rig, client, evening, room, stage, clutter } = this;
    const fast = dt * this.opts.speed;
    this.time += dt;
    this.controls.sinceAct += dt;
    if (!rig.seated) this.upFor += fast;
    if (this.state === 'title') this.browse(dt);
    if (this.controls.loose && this.playable) this.controls.nudge(dt);
    this.away = rig.seated && !rig.onScreen && !rig.glancing ? this.away + dt : 0;
    // There is nothing to look round for until he has logged in.
    rig.firm = client.screen === 'game' ? 1 : 4;
    rig.leanLimit = stage.onSet && evening.mumAt === 'inside' && this.state === 'playing' ? 0.38 : 1;
    rig.update(dt);
    if (rig.sit >= 1 && rig.sitSeconds > 1.2) rig.sitSeconds = 1.15;

    if (this.state === 'playing') {
      if (this.sunday) this.sunday.step(fast);
      else this.connect(fast);
      if (rig.onScreen && !this.wasOnScreen) client.movePointer(rig.gaze.cursor.x, rig.gaze.cursor.y);
      if (!rig.onScreen && this.wasOnScreen) client.letGo();
      this.wasOnScreen = rig.onScreen;
      if (this.clock) this.direct(evening.update(fast, this.witness()));
      if (!this.sunday) {
        client.dinnerIn = evening.remaining;
        client.overtime = evening.overtime;
      }
    } else if (this.state === 'dinner') {
      evening.update(fast, this.witness());
      this.dinner(dt * Math.min(4, this.opts.speed));
    } else if (this.state === 'epilogue') {
      if (this.beat < 0) this.post.fade = Math.min(1, this.post.fade + dt * 0.6);
      this.epilogue(dt * Math.min(4, this.opts.speed));
    } else if (this.state === 'saturday') this.saturday!.step(dt * Math.min(4, this.opts.speed), this.mouth);
    if (this.state !== 'dinner' && this.state !== 'report') client.update(dt * 1000, !rig.seated && (this.state === 'playing' || this.saturday !== null));

    if (!this.controls.menu) this.hands.look();
    this.hands.walkOver(dt);
    if (this.hands.cross && (this.hands.cross.t += dt) * 1000 > CROSS_MS) this.hands.cross = null;
    this.hands.carry(dt);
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
    if (this.state !== 'epilogue' && !this.saturday) room.chair.rotation.y += (seated ? 0 - room.chair.rotation.y : -0.55 - room.chair.rotation.y) * ease(dt, 3);
    const hand = rig.onScreen ? rig.gaze.cursor : client.mumPlaying || client.mikePlaying ? client.pointer : null;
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
    stand.yaw += (AT_THE_DOOR.yaw - this.controls.idle.x * 0.16 + Math.sin(this.time * 0.23) * 0.012 - stand.yaw) * k;
    stand.pitch += (AT_THE_DOOR.pitch - this.controls.idle.y * 0.09 + Math.sin(this.time * 0.31) * 0.008 - stand.pitch) * k;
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
      gold: client.sim.player.coins, held: this.hands.held?.physical ?? null,
    };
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
    const hers = (this.saturday ?? this.sunday)?.speaker(line);
    const faceless = line.muffled || line.offstage || hers?.face === false;
    if (!faceless) this.heads.update(dt, line.who, mum ? this.mood : 'warm', this.mouth, this.time);
    const v: DialogueView = this.view ?? { speaker: '', text: '', shown: 0, options: [], hover: -1, timeLeft: null, head: null, headRight: false };
    // The light is on, and there is somebody in his chair.
    const nobody = this.state === 'epilogue' && this.endStep <= 1 && mum && line.text.startsWith('(');
    v.speaker = hers ? hers.name : nobody ? 'Somebody' : !mum ? 'Mike' : line.muffled ? 'Somewhere behind you' : line.offstage ? 'Mum (downstairs)' : 'Mum';
    v.text = line.text;
    v.shown = talk.shown;
    // Somebody with thumbs gets them on slips of paper instead.
    v.options = this.controls.touch ? [] : talk.options;
    v.timeLeft = this.state === 'playing' ? this.evening.patience : null;
    v.head = faceless || nobody ? null : this.heads.canvas;
    v.headRight = !mum;
    v.waiting = talk.asking && this.controls.touch;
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

  /** During an inspection he sits back even with the cursor still on the glass.
   * Use the room sheet then, just as on a small telephone. */
  private get legible(): boolean {
    return this.rig.leanLimit === 1 && (!this.controls.touch || window.innerHeight >= 600);
  }

  private lights(dt: number): void {
    const { room, evening, lamp } = this;
    const late = this.state === 'epilogue' || this.state === 'verdict';
    const dusk = late ? 1 : this.saturday ? this.saturday.gone * 0.8 : this.sunday ? this.sunday.gone01 : clamp01(evening.t / SESSION_LENGTH) ** 1.15;
    room.setTime(dusk, this.clutter.daylight);
    if (evening.t >= 210 || this.saturday?.lit) lamp.on = true;
    lamp.k += ((lamp.on ? 1 : 0) - lamp.k) * ease(dt, 16);
    room.setDeskLamp(lamp.k);
    // An inspection is conducted under the big light.
    const big = this.state === 'playing' && evening.mumAt === 'inside' && this.mum.root.position.z < 1.75 ? 1 : 0;
    if (big === 1 && this.big < 0.01) this.sound.lamp();
    this.big += (big - this.big) * ease(dt, big ? 22 : 4);
    room.setBigLight(this.big);
    const minutes = late ? 21 * 60 + 52 : 17 * 60 + 55 + Math.floor(this.saturday ? this.saturday.gone * 5 : this.sunday ? this.sunday.gone01 * 5 : evening.t / 60);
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
    this.present?.send();
    // Afterwards, because it borrows the shadows. Nobody has ever noticed a
    // reflection being one frame late.
    this.reflect(dt);
    this.overlay.draw(dt, this.overlayView(dt));
    this.dazzle *= 1 - ease(dt, 4.5);
    this.overlay.dazzle(this.dazzle);
    this.controls.thumbs?.update(this.thumbsView);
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
    if (stage.dirty || this.hands.held !== null || this.clutter.busy || Math.abs(chair.rotation.y - cast.chair) > 0.002) cast.owed = 2;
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
    if (this.opts.low || this.saturday) {
      this.crt.setSilver(0, 0);
      return;
    }
    const { stage, mirror } = this;
    const off = 1 - this.power;
    this.silver += (0.05 + off * 0.45 - this.silver) * ease(dt, 3);
    this.ghost += ((stage.onSet && this.state === 'playing' ? (this.mum.root.position.z > 0.9 ? 0.42 : 0.16) * Math.min(1, stage.door * 2) : 0) * this.power - this.ghost) * ease(dt, 5);
    this.crt.setSilver(this.silver, this.ghost);
    mirror.self.head.mouth = this.talk.talking === 'mike' ? this.mouth : 0;
    mirror.self.head.staring = off > 0;
    mirror.self.head.mood = off > 0.5 ? 'dry' : 'warm';
    mirror.update(dt, this.scene, this.rig.camera, this.pictured.how, off > 0, stage.onSet);
  }

  private overlayView(dt: number): OverlayView {
    const { rig, evening } = this;
    const inRoom = this.playable && !rig.onScreen && !this.beside;
    const choices = inRoom && !this.controls.menu && !this.controls.touch ? this.hands.choices() : [];
    if (this.controls.meant && (this.controls.meant.left -= dt) < 0) this.controls.meant = null;
    const lost = rig.seated && !rig.onScreen && this.away > 1.5;
    const saturday = this.state === 'saturday' ? this.saturday : null;
    let hint: OverlayView['hint'] = saturday && !this.talk.current ? saturday.hint(this.controls.touch) : null;
    if (this.sunday) hint = this.state === 'playing' && this.talk.options.length === 0 ? this.sunday.hint(this.controls.touch, rig.onScreen) : null;
    else if (this.state === 'playing' && !this.talk.current) {
      if (rig.onScreen && this.hints.stand > 0 && this.hints.stand < 90) {
        this.hints.stand -= dt;
        hint = [this.controls.touch ? ['Get up', 'then tap what she wants'] : ['E', 'stand up']];
      } else if (rig.onScreen && this.hints.sit > 0) {
        this.hints.sit -= dt;
        hint = this.hints.sit > 12
          ? [[this.controls.touch ? 'Tap' : 'Click', 'trees, flax, goblins'], [this.controls.touch ? 'Hold' : 'Right-click', 'more options']]
          : this.controls.touch ? [['Swipe', 'look round your room']] : [['Space', 'look at the door'], ['F', 'homework.doc'], ['Enter', 'chat'], ['E', 'stand up']];
      } else if (lost && !this.controls.touch) hint = [['Space', 'back to the screen'], ['E', 'stand up']];
      else if (!rig.seated && this.spec.night === 0 && this.controls.sinceAct > 3 && evening.choresDone === 0) {
        hint = this.controls.touch ? [['Tap', this.hands.held ? 'where it goes' : 'a thing, or the carpet'], ['Swipe', 'look round'], ['Hold', 'more options']] : [['Click', this.hands.held ? 'where it goes' : 'walk there, pick it up'], ['Right-click', 'more options'], ['W A S D', 'walk']];
      }
    } else if (this.talk.options.length && this.view && !this.onGlass) hint = null;
    return {
      inRoom,
      action: this.controls.touch ? this.controls.meant?.label ?? null : choices[0] ? { ...choices[0], more: choices.length - 1 } : null,
      glass: this.glass,
      lift: this.lift,
      dialogue: this.view && this.state !== 'report' ? this.view : null,
      menu: this.controls.menu ? { labels: this.controls.menu.choices, hover: this.controls.menu.hover, at: this.controls.menu.at } : null,
      dinnerIn: saturday ? saturday.left : this.sunday ? this.state === 'playing' ? this.sunday.left : null : this.state === 'playing' && this.clock ? evening.remaining : null,
      overtime: saturday?.over ?? evening.overtime,
      quests: (saturday ?? this.sunday)?.list ?? evening.list,
      hint,
      crosshair: inRoom && !this.controls.touch,
      cross: inRoom ? this.hands.crossed() : null,
    };
  }

  private get thumbsView(): ThumbsView {
    const { rig, client, talk } = this;
    return {
      live: this.playable && !this.shelved, seated: rig.seated, chair: this.state === 'playing', away: rig.seated && !rig.onScreen && !rig.glancing,
      online: client.screen === 'game', essay: client.homework !== null, handedIn: this.sunday !== null, typing: client.typing,
      replies: talk.options, paper: this.overlay.papered, patience: this.state === 'playing' ? this.evening.patience : null,
    };
  }

  private get ratio(): number {
    const normal = this.opts.low ? 0.5 : pixelRatio(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, this.pacer.scale);
    if (!this.present) return normal;
    // Keep the monitor legible without asking the CPU to draw a full desktop.
    const limit = Math.sqrt(230400 / Math.max(1, window.innerWidth * window.innerHeight));
    return Math.min(normal, limit * this.pacer.scale);
  }

  resize(): void {
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.rig.camera.aspect = window.innerWidth / window.innerHeight;
    this.post.resize();
    this.overlay.hand = this.controls.touch;
    this.overlay.inset = this.controls.thumbs?.inset ?? { left: 0, right: 0 };
    this.overlay.resize();
    this.rig.margin = this.controls.touch ? 84 + Math.max(this.overlay.inset.left, this.overlay.inset.right) : 0;
    this.linger = Math.max(this.linger, 0.1);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const fn of this.undo) fn();
    this.controls.dispose();
    this.sound.dispose();
    this.heads.dispose();
    this.mirror.dispose();
    this.post.dispose();
    disposeTree(this.scene);
    this.renderer.dispose();
    // Hand the memory back now, not whenever the browser next tidies its room.
    this.renderer.forceContextLoss();
        this.overlay.dispose();
    this.root.replaceChildren();
  }
}
