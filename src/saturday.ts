/**
 * Saturday, from the other side of the door. The same room, the same boy, and
 * for once somebody else's hands. This file is the direction; the words are in
 * `dialogue/saturday.ts`.
 */
import * as THREE from 'three';
import type { Sound } from './audio/sound';
import type { Conversation, Line } from './dialogue/conversation';
import { Examiner, type ExamineId } from './dialogue/examine';
import {
  ATTEMPTS, DIED, FILM, HER_EXAMINE, HER_FIVE, HIS_FACE, KNOCK, LAST, ORDER, SATURDAY_PRINT, SATURDAY_SEEN, SHOT, TIDIED, TIDYING, TURNED, TURNS, VERDICT,
  essay, type EssayFacts,
} from './dialogue/saturday';
import { CHORES, type Evening } from './evening';
import { MIKE_LEVEL, type Choice, type Hands } from './hands';
import type { MudwickClient, MumQuest } from './mmo/client/client';
import type { Tone } from './mmo/client/ui';
import type { Day, Snap } from './score/fridge';
import { showEssay } from './ui/essay';
import type { Overlay, OverlayView } from './ui/overlay';
import { Boy } from './world/boy';
import { wayTo } from './world/path';
import { anglesOf, smoother, turn, type Rig } from './world/rig';
import { DOOR, proxyBox, type Hotspot, type RoomWorld } from './world/room';
import type { Stage } from './world/stage';

export interface Home {
  readonly talk: Conversation;
  readonly rig: Rig;
  readonly room: RoomWorld;
  readonly stage: Stage;
  readonly client: MudwickClient;
  readonly evening: Evening;
  readonly hands: Hands;
  readonly overlay: Overlay;
  readonly sound: Sound;
  readonly spots: Hotspot[];
  /** Whatever she is pointing the camera at, and what she will write underneath it. */
  photograph(caption: string, alt: string): Snap;
  /** 0..1: how much of the evening is left to see by. */
  dim(to: number): void;
  /** On the fridge, unless there is already a better one, and then the paperwork. */
  finish(day: Day, snap: Snap, better: boolean, card: (root: HTMLElement, leave: (to?: Day) => void) => HTMLElement): void;
}

const LANDING = { x: DOOR.x - 0.02, z: 3.08, yaw: 0, pitch: -0.05 } as const;
const INSIDE = { x: -0.6, z: 1.36, yaw: -0.5, pitch: -0.14 } as const;
/** On the carpet, next to the chair, which is as close as anybody gets. */
const DOWN = { x: 0.2, z: -0.5 } as const;
const PIVOT = new THREE.Vector3(0.9, 0, -0.86);
const FIVE = 300;
const ease = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate);

type Phase = 'landing' | 'knocked' | 'entering' | 'room' | 'down' | 'turned' | 'last' | 'leaving';

export class Saturday {
  readonly boy = new Boy();
  phase: Phase = 'landing';
  /** He is looking at her, and she has the camera. */
  ready = false;
  private t = 0;
  private overtime = false;
  private attempts = 0;
  private turned = 0;
  private k = 0;
  private seen = 0;
  private quips = 0;
  private quiet = 0;
  private shots = 0;
  private early = 0;
  private busyHands = 0;
  private snap: Snap | null = null;
  /** What happens once everybody has finished talking. */
  private after: (() => void) | null = null;
  private readonly examiner = new Examiner(HER_EXAMINE);
  private readonly facts: EssayFacts = { knocked: true, tidied: 0, things: 0, asked: 0, photo: 'face', ending: 'no' };
  private readonly eye = new THREE.Vector3();
  private readonly face = new THREE.Vector3();
  private readonly wrist = new THREE.Vector3();
  private readonly palms: readonly [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];

  constructor(private readonly home: Home) {
    const { room, spots } = home;
    room.root.add(this.boy.root);
    this.boy.root.traverse((o) => {
      o.castShadow = o.receiveShadow = true;
    });
    const proxy = proxyBox(0.56, 1.0, 0.56, [0.9, 0.98, -0.84]);
    room.root.add(proxy);
    spots.push({ id: 'mike', name: 'Mike', examine: 'mum', proxy });
  }

  begin(): void {
    const { rig, client, overlay, evening } = this.home;
    rig.still = true;
    Object.assign(rig.stand, LANDING);
    overlay.hers = true;
    overlay.settle(1);
    client.screen = 'game';
    client.mikePlaying = true;
    const { sim } = client;
    sim.setConnected(true);
    sim.awayPlan = { keepWorking: true, eatBread: true, runHome: false, autoSell: true };
    const goblin = sim.goblins.find((g) => g.alive);
    if (goblin) sim.commandIntent({ kind: 'attack', goblinId: goblin.id }, goblin.pos);
    this.facts.things = CHORES.reduce((n, c) => n + evening.tracker.progress(c).total, 0);
    this.home.stage.fromLanding();
  }

  // ----- what she can do about it ------------------------------------------------

  /** Best idea first. The rest of the room is `Hands`' business. */
  choices(spot: Hotspot | null, offer: (label: string, run: () => void, tone?: Tone) => void, out: Choice[]): void {
    if (this.phase === 'landing' && spot?.id === 'door') {
      offer('Knock-on Door', () => this.enter('knock'));
      offer('Go-straight In', () => this.enter('walk'));
    }
    const photograph: Choice = { label: 'Photograph Mike', tone: 'npc', level: MIKE_LEVEL, run: () => this.shoot() };
    if (this.ready) out.push(photograph);
    else if (spot?.id === 'mike' && this.phase === 'room') {
      offer('Talk-to Mike', () => this.talkTo(), 'npc');
      out.at(-1)!.level = MIKE_LEVEL;
      out.push(photograph);
    }
  }

  /** There are only so many places to be. */
  get rooted(): boolean {
    return this.phase !== 'room';
  }

  /** Enough light to see him by. */
  get lit(): boolean {
    return this.overtime || this.phase === 'turned' || this.phase === 'last' || this.phase === 'leaving';
  }

  /** 0..1 through her own five minutes. The sun does not know they are hers. */
  get gone(): number {
    return Math.min(1, this.t / FIVE);
  }

  /** It happens to him too, sometimes in company. */
  died(): void {
    this.home.talk.aside({ who: 'mike', text: DIED });
  }

  look(id: ExamineId): string {
    return id === 'mum' && this.turned > 0.5 ? HIS_FACE[this.early++ % 2]! : this.examiner.look(id);
  }

  private enter(how: keyof typeof KNOCK): void {
    if (this.phase !== 'landing') return;
    const { sound, stage, talk } = this.home;
    this.home.dim(1);
    this.facts.knocked = how === 'knock';
    this.phase = 'knocked';
    const go = (): void => {
      this.phase = 'entering';
      this.k = 0;
      stage.callDown();
    };
    if (how === 'knock') sound.knock();
    else go();
    talk.start(KNOCK[how].map((l) => ({ ...l, offstage: l.who === 'mike' })));
    this.after = how === 'knock' ? go : null;
  }

  private talkTo(): void {
    const { talk } = this.home;
    if (!talk.idle) {
      if (!talk.asking) talk.hurry();
      return;
    }
    this.attempt();
  }

  /** Four goes at the back of a head, and then it stops being the back. */
  private attempt(): void {
    const { talk, client } = this.home;
    const id = ORDER[this.attempts];
    if (!id) return;
    const { before, options } = ATTEMPTS[id];
    if (id === 'ask') {
      this.phase = 'down';
      const { rig, room, hands } = this.home;
      hands.letGo();
      rig.keys.clear();
      // Round him, not through him.
      rig.way = wayTo(rig.stand, DOWN, 0.1, room.colliders) ?? [];
    }
    talk.start(id === 'combat' ? [...before, VERDICT[client.inCombat ? 'true' : 'false']] : before, {
      options: options.map((o) => o.say),
      onAnswer: (n) => {
        this.attempts++;
        const { say, then } = options[n - 1]!;
        const said: Line[] = say.startsWith('(') ? [] : [{ who: 'mum', text: say, mood: 'warm', hold: 0.7 }];
        talk.start([...said, ...then, ...(id === 'ask' ? TURNS : [])]);
        if (id !== 'ask') return;
        this.facts.asked = n - 1;
        this.after = () => {
          this.phase = 'turned';
          this.home.sound.chair(true);
          talk.start(TURNED);
          this.after = () => {
            this.ready = true;
            this.quiet = 0;
            this.home.overlay.say(FILM.ready, undefined, 7);
          };
        };
      },
    });
  }

  private shoot(): void {
    const { overlay, talk } = this.home;
    if (!this.ready) {
      overlay.say(FILM.early[this.early++ % FILM.early.length]!);
      return;
    }
    const got = this.framed;
    if (!got && this.shots++ === 0) {
      this.home.photograph(SATURDAY_PRINT.missed, SATURDAY_SEEN.missed);
      overlay.say(FILM.missed, undefined, 6);
      this.quiet = 0;
      return;
    }
    this.ready = false;
    this.phase = 'last';
    const what = (this.facts.photo = got ? 'face' : 'missed');
    this.snap = this.home.photograph(SATURDAY_PRINT[what], SATURDAY_SEEN[what]);
    talk.start(SHOT, {
      options: LAST.map((l) => l.say),
      onAnswer: (n) => {
        const { id, say, then } = LAST[n - 1]!;
        this.facts.ending = id;
        talk.start([{ who: 'mum', text: say, mood: 'warm', hold: 0.7 }, ...then]);
        this.after = () => {
          this.phase = 'leaving';
          this.k = 0;
        };
      },
    });
  }

  /** Whether any of him is going to come out. */
  private get framed(): boolean {
    const { camera } = this.home.rig;
    const p = this.boy.head.root.getWorldPosition(this.face).project(camera);
    // The camera sees rather less than she does.
    return p.z < 1 && Math.abs(p.y) < 0.62 && Math.abs(p.x * camera.aspect) < 0.8;
  }

  /** A thing has gone where things go. */
  scored(): void {
    this.home.overlay.say(TIDIED.scored);
  }

  private noteTidying(): void {
    const { evening, overlay, talk } = this.home;
    const done = CHORES.reduce((n, c) => n + evening.tracker.progress(c).done, 0);
    if (done <= this.seen) return;
    this.seen = this.facts.tidied = done;
    if (this.phase !== 'room') return;
    if (done === this.facts.things) {
      talk.aside({ who: 'mike', text: TIDIED.all[0] });
      overlay.say(TIDIED.all[1], undefined, 7);
    } else if (done === Math.ceil(this.facts.things / 2)) overlay.say(TIDIED.half);
    else if (talk.idle && this.busyHands < TIDYING.length) talk.aside({ who: 'mike', text: TIDYING[this.busyHands++]! });
  }

  // ----- a list with one thing on it -------------------------------------------------

  get left(): number {
    return Math.max(0, FIVE * (this.overtime ? 2 : 1) - this.t);
  }

  get over(): boolean {
    return this.overtime;
  }

  get list(): readonly MumQuest[] {
    if (this.phase === 'landing' || this.phase === 'knocked') return [{ label: 'Say it is dinner', done: 0, total: 1 }];
    const face: MumQuest = { label: 'See his face', done: this.turned > 0.5 ? 1 : 0, total: 1 };
    if (this.phase !== 'room' && this.phase !== 'entering') return this.ready ? [face, { label: 'Photograph', done: 0, total: 1 }] : [face];
    return [face, { label: 'Things on the floor', done: this.seen, total: this.facts.things }];
  }

  hint(touch: boolean): OverlayView['hint'] {
    if (this.phase === 'landing') return [[touch ? 'Tap' : 'Click', 'the door']];
    if (this.ready) return touch ? [['Swipe', 'aim'], ['Tap', 'take it']] : [['Mouse', 'aim'], ['Click', 'take it']];
    if (this.phase !== 'room') return null;
    return touch ? [['Tap', 'him, or the mess'], ['Swipe', 'look round']] : [['Click', 'him, or the mess'], ['Right-click', 'more options'], ['W A S D', 'walk']];
  }

  /** Who is talking, and whether there is a face to go with it. */
  speaker(line: Line): { name: string; face: boolean } {
    if (line.who === 'mum') return { name: 'You', face: !line.thought };
    if (line.offstage) return { name: 'Mike (through the door)', face: false };
    return this.turned > 0.5 ? { name: 'Mike', face: true } : { name: "The back of Mike's head", face: false };
  }

  // ----- time -----------------------------------------------------------------------

  step(dt: number, mouth: number): void {
    const { home, boy } = this;
    const { rig, talk, client } = home;
    this.t += dt;
    if (!this.overtime && this.t >= FIVE) {
      this.overtime = true;
      home.overlay.say(HER_FIVE, undefined, 8);
    }
    talk.update(dt);
    client.dinnerIn = this.left;
    client.overtime = this.overtime;
    client.mumQuests = [{ label: 'Look round', done: this.turned > 0.5 ? 1 : 0, total: 1 }];
    if (this.phase === 'landing') home.dim(this.k = Math.min(1, this.k + dt / 1.6));

    if (talk.idle && this.after) {
      const next = this.after;
      this.after = null;
      next();
    }
    if (this.phase === 'entering') this.walkIn(dt);
    if (this.phase === 'down' || this.phase === 'turned' || this.phase === 'last') this.settle(dt);
    if (this.phase === 'leaving') {
      this.k += dt / 2.2;
      home.dim(Math.max(0, 1 - this.k));
      if (this.k >= 1 && this.snap) {
        const { snap } = this;
        this.snap = null;
        const { facts } = this;
        home.finish('saturday', snap, facts.photo === 'face', (root, leave) => showEssay(root, essay(facts), snap, () => leave(), () => leave('sunday')));
      }
    }
    this.noteTidying();
    if (this.ready && talk.idle && (this.quiet += dt) > 11 && this.quips < FILM.waiting.length) {
      this.quiet = 0;
      talk.aside({ who: 'mike', text: FILM.waiting[this.quips++]! });
    }

    // The chair goes round, and he goes with it. This has finally been necessary.
    const about = this.phase === 'turned' || this.phase === 'last' || this.phase === 'leaving';
    const to = about ? Math.atan2(PIVOT.x - rig.camera.position.x, PIVOT.z - rig.camera.position.z) : 0;
    this.turned += ((about ? 1 : 0) - this.turned) * ease(dt, 2.6);
    const angle = this.turned * to;
    home.room.chair.rotation.y = angle;
    boy.root.rotation.y = angle;
    boy.root.position.copy(PIVOT).sub(this.eye.copy(PIVOT).applyAxisAngle(boy.root.up, angle));

    const { turned } = this;
    const sway = Math.sin(this.t * 0.7) * 0.012;
    this.eye.set(PIVOT.x + sway, 1.14 + turned * 0.02 + Math.sin(this.t * 1.5) * 0.002, -0.95 + turned * 0.07);
    // He leans into the corners.
    const work = client.pointer ? (client.pointer.x / 512 - 0.5) * 0.18 : 0;
    this.wrist.copy(home.room.mouse.position).setY(home.room.mouse.position.y + 0.03);
    const [left, right] = this.palms;
    left.set(0.77, 0.795 - turned * 0.12, -1.26 + turned * 0.1);
    right.copy(this.wrist).lerp(this.face.set(1.02, 0.675, -1.16), turned);
    const up = Math.atan2(rig.camera.position.y - 1.16, Math.hypot(rig.camera.position.x - PIVOT.x, rig.camera.position.z - PIVOT.z));
    boy.head.mood = this.phase === 'last' && talk.current && this.facts.ending === 'no' && !talk.asking ? 'shocked' : 'warm';
    boy.head.mouth = talk.talking === 'mike' ? mouth : 0;
    boy.head.update(dt);
    boy.pose(this.eye, -work * (1 - turned) - sway * 3, -0.12 * (1 - turned) + up * turned * 0.9 + (talk.talking === 'mike' ? Math.sin(this.t * 7) * 0.02 : 0), 'sit', [left, right]);
    home.stage.dirty = true;
  }

  private walkIn(dt: number): void {
    const { rig } = this.home;
    this.k = Math.min(1, this.k + dt / 1.4);
    const k = smoother(this.k);
    const mix = (a: number, b: number): number => a + (b - a) * k;
    // Whatever she was looking at out there, she is looking at him now.
    rig.stand.x = mix(LANDING.x, INSIDE.x);
    rig.stand.z = mix(LANDING.z, INSIDE.z);
    rig.stand.yaw += turn(rig.stand.yaw, INSIDE.yaw) * k * 0.2;
    rig.stand.pitch += (INSIDE.pitch - rig.stand.pitch) * k * 0.2;
    if (this.k < 1) return;
    this.phase = 'room';
    rig.still = false;
    this.after = () => this.attempt();
  }

  /** Down to where his face would be, if it were ever this way round. */
  private settle(dt: number): void {
    const { rig, talk } = this.home;
    const k = ease(dt, 2.2);
    rig.keys.clear();
    rig.still = rig.way.length === 0;
    if (rig.still) {
      rig.kneel += (0.62 - rig.kneel) * k;
      rig.stand.x += (DOWN.x - rig.stand.x) * k;
      rig.stand.z += (DOWN.z - rig.stand.z) * k;
    }
    // Until it is her turn with the camera, she is watching him and nothing else.
    if (this.ready || (this.phase === 'last' && talk.asking)) return;
    const a = anglesOf(rig.camera.position, this.face.set(PIVOT.x, 1.1, -0.93));
    rig.stand.yaw += turn(rig.stand.yaw, a.yaw) * k;
    rig.stand.pitch += (a.pitch - rig.stand.pitch) * k;
  }
}
