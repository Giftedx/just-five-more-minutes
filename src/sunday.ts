/**
 * Sunday, in two places at once. She is in Mudwick, and she is downstairs, and
 * for once it is his job to know where she has got to. This file is the
 * direction; the words are in `dialogue/sunday.ts`.
 */
import * as THREE from 'three';
import type { Sound } from './audio/sound';
import type { Conversation, Line } from './dialogue/conversation';
import type { ExamineId } from './dialogue/examine';
import {
  APOSTROPHE, ARRIVED, CALLS, CLICKED, COMING, DIED, EXAMINE_HER, FLAX_NEWS, GAINED, GATHER, GAWPING, HANDED_IN, HER_NAME, HUH, LAST, LEFT_TO_IT, LEVELS, LOGGED_IN, MEET,
  NO_USE, NOTICED, OVERHEARD, PLACES, PLUG, POKED, POSE, SAVED, SHOUTS, SIX, STRAY, SULKING, SUNDAY_EXAMINE, SUNDAY_PRINT, SUNDAY_SEEN, WAITING, WANDERS,
  paperwork, type Asked, type Ending, type PlaceId, type SundayFacts,
} from './dialogue/sunday';
import type { MudwickClient, MumQuest } from './mmo/client/client';
import type { Ghost } from './mmo/client/people';
import { BRIDGE_WEST_TILE, CAMPFIRE_TILE, SPAWN_TILE, tileChar, TRADER_TILE } from './mmo/sim/map';
import { adjacent, bfsPath, chebyshev, nearestApproach } from './mmo/sim/path';
import type { Goblin, Point } from './mmo/sim/types';
import type { Day, Snap } from './score/fridge';
import { showForm } from './ui/form';
import type { Overlay, OverlayView } from './ui/overlay';
import { develop } from './ui/print';
import { mat, tube } from './world/kit';
import type { Rig } from './world/rig';
import { proxyBox, type Hotspot, type RoomWorld } from './world/room';

export interface Upstairs {
  readonly talk: Conversation;
  readonly rig: Rig;
  readonly room: RoomWorld;
  readonly spots: Hotspot[];
  readonly client: MudwickClient;
  readonly overlay: Overlay;
  readonly sound: Sound;
  /** 0..1: how much of the evening is left to see by. */
  dim(to: number): void;
  finish(day: Day, snap: Snap, better: boolean, card: (root: HTMLElement, leave: () => void) => HTMLElement): void;
}

const FIVE = 300;
/** Next to the well, which is where everybody starts who has not read anything. */
const WELL: Point = { x: 7, y: 22 };
/** Mum on the end of the well, Mike next to her, and everybody else where they are put. */
const LINE_UP: readonly Point[] = [{ x: 9, y: 22 }, { x: 6, y: 22 }, { x: 10, y: 22 }, { x: 5, y: 22 }, { x: 11, y: 22 }, { x: 12, y: 22 }];
const HIS_MARK: Point = { x: 8, y: 22 };
// A clear approach from the well. The house below the northern tree hides her.
const HER_TREE: Point = { x: 16, y: 19 };
const HP = 10;
const GOOD_LOOK = 3;
/** Seconds she will watch him do something else before she goes for a look on her own. */
const PATIENCE = 40;
const SPOTS: Readonly<Record<Exclude<PlaceId, 'gem'>, readonly [Point, number]>> = {
  flax: [{ x: 4, y: 8 }, 3], wyn: [TRADER_TILE, 3], fire: [CAMPFIRE_TILE, 2], pen: [{ x: 13, y: 10 }, 3], bridge: [BRIDGE_WEST_TILE, 3], houses: [{ x: 12, y: 21 }, 2], quarry: [{ x: 8, y: 25 }, 2],
};

type Phase = 'arriving' | 'find' | 'meet' | 'tour' | 'stray' | 'after' | 'gather' | 'pose' | 'trees' | 'six' | 'last' | 'leaving';

export class Sunday {
  phase: Phase = 'arriving';
  readonly mum: Ghost;
  readonly shown: PlaceId[] = [];
  private stray: Goblin | null = null;
  private t = 0;
  /** Seconds of whatever this is. */
  private since = 0;
  private step_ = 0;
  private pokes = 0;
  private shouts = 0;
  private calls = 0;
  private level = 3;
  private blow = 0;
  private huffed = false;
  private noticed = false;
  private pulled = false;
  private looked = 0;
  /** Where she has taken herself off to, if he has not been showing her round. */
  private off: Exclude<PlaceId, 'gem'> | null = null;
  private snap: Snap | null = null;
  private after: (() => void) | null = null;
  private readonly heard = new Map<string, number>();
  private readonly seen = new Map<ExamineId, number>();
  private readonly facts = { found: true, hp: HP, tree: false, ending: 'five' as Ending };
  private readonly cable: THREE.Mesh;

  constructor(private readonly home: Upstairs) {
    const { client, room } = home;
    this.mum = {
      id: 'ghost-mum', name: HER_NAME, haunt: WELL, pos: { ...WELL }, path: [], tool: 'none', say: null, sayUntil: 0, idleTicks: 0,
      outfit: { skin: '#f0bd9c', hair: '#93492a', top: '#c8963c', legs: '#3f5878', long: true, glasses: true },
      about: { level: 3, examine: EXAMINE_HER, trade: 'You can have it, love. I am not selling my own son flax.', followed: "Are you following ME now? That's nice.", called: 'Yes, love?' },
      led: () => this.lead(), poke: () => this.poke(), health: { is: HP, of: HP }, busy: false, wanted: true,
    };
    client.crowd.ghosts.push(this.mum);
    // It comes up the stairs, under the door, and round everything he has ever left on the floor.
    this.cable = new THREE.Mesh(tube([[-0.5, 0.012, 2.6], [-0.56, 0.012, 1.95], [-0.34, 0.009, 1.2], [-0.62, 0.009, 0.55], [-0.2, 0.009, -0.1], [-0.42, 0.009, -0.8], [0.02, 0.012, -1.5], [0.03, 0.3, -1.93], [0.2, 0.74, -1.95], [0.3, 0.77, -1.86]], 0.006, 90), mat('#5f8fc4', { roughness: 0.5 }));
    this.cable.castShadow = this.cable.receiveShadow = true;
    room.root.add(this.cable);
    for (const [[w, h, d], at] of [[[0.5, 0.06, 2.9], [-0.4, 0.03, 0.6]], [[0.24, 0.76, 0.2], [0.03, 0.4, -1.86]]] as const) {
      const proxy = proxyBox(w, h, d, [...at]);
      room.root.add(proxy);
      home.spots.push({ id: 'cable', name: 'Cable', examine: 'modem', proxy });
    }
  }

  begin(): void {
    const { client, talk } = this.home;
    client.screen = 'game';
    client.sim.setConnected(true);
    client.say(LOGGED_IN[1]);
    client.onSaid = (_, about) => this.overhear(about);
    this.after = () => {
      client.say(LOGGED_IN[0], '#0a4a9a');
      talk.start(ARRIVED);
      this.after = () => this.go('find');
    };
  }

  // ----- where she is ------------------------------------------------------------------

  /** One tick of being Mum. */
  private lead(): void {
    const { mum, phase } = this;
    const { sim } = this.home.client;
    const him = sim.player.pos;
    if (phase === 'stray') {
      this.harass();
      return;
    }
    if (phase === 'trees' || phase === 'six' || phase === 'last') {
      mum.tool = 'axe';
      mum.busy = this.toward(HER_TREE);
      return;
    }
    if (phase === 'gather' || phase === 'pose') return;
    if (this.off) {
      this.toward(SPOTS[this.off][0]);
      return;
    }
    const come = phase === 'tour' || phase === 'after' || phase === 'meet' || (phase === 'find' && !this.facts.found);
    if (come && chebyshev(mum.pos, him) > 1) this.toward(him, chebyshev(mum.pos, him) > 5 ? 2 : 1);
  }

  /** True once she is as near as she can get. */
  private toward(to: Point, steps = 1, who: Ghost = this.mum): boolean {
    const { walkable } = this.home.client.sim;
    const end = walkable(to.x, to.y) && who !== this.mum ? to : nearestApproach(who.pos, to, walkable);
    if (!end || (end.x === who.pos.x && end.y === who.pos.y)) return true;
    const path = bfsPath(who.pos, end, walkable) ?? [];
    const next = path[Math.min(steps, path.length) - 1];
    if (next) who.pos = { ...next };
    return !next;
  }

  /** He came up to her knee. */
  private harass(): void {
    const { mum, stray } = this;
    const { client } = this.home;
    if (!stray?.alive || !mum.health) return;
    if (stray.aggro) return;
    const { walkable } = client.sim;
    const him = client.sim.player.pos;
    // Somewhere he can be got at: not on Mike's foot, and not round the back of a house.
    const open = (x: number, y: number): boolean => walkable(x, y) && !(x === him.x && y === him.y) && !'HWO'.includes(tileChar(x, y + 1));
    if (!adjacent(stray.pos, mum.pos) || !open(stray.pos.x, stray.pos.y)) {
      const to = nearestApproach(stray.pos, mum.pos, open) ?? nearestApproach(stray.pos, mum.pos, walkable);
      const next = to && bfsPath(stray.pos, to, walkable)?.[0];
      if (next) stray.pos = { ...next };
      stray.home = { ...stray.pos };
      return;
    }
    stray.home = { ...stray.pos };
    if (++this.blow % 4) return;
    mum.health.is--;
    client.strike(stray.id, mum.id, 1);
    this.home.sound.mudwick('hit');
    const said = [7, 4, 2].indexOf(mum.health.is);
    if (said >= 0) this.home.talk.aside({ who: 'mum', text: STRAY.worse[said]!, offstage: true });
    if (mum.health.is <= 0) this.gone();
  }

  /** Everybody has a mark, and most of them find it. */
  private assemble(marks: readonly Point[], mine: Point | null): void {
    const { crowd, sim } = this.home.client;
    const spare = [...marks];
    const { walkable } = sim;
    const taken: Point[] = [];
    const near = (p: Point): Point => {
      if (walkable(p.x, p.y) && !taken.some((q) => q.x === p.x && q.y === p.y)) return p;
      for (let r = 1; r < 5; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        const q = { x: p.x + x, y: p.y + y };
        if (walkable(q.x, q.y) && !taken.some((o) => o.x === q.x && o.y === q.y)) return q;
      }
      return p;
    };
    if (mine) taken.push(mine);
    for (const g of [this.mum, ...crowd.ghosts.filter((x) => x !== this.mum)]) {
      const mark = near(g === this.mum ? { x: (mine ?? HIS_MARK).x - 1, y: (mine ?? HIS_MARK).y } : spare.shift() ?? HIS_MARK);
      taken.push(mark);
      g.path = [];
      const stand = (): void => {
        if (g.pos.x === mark.x && g.pos.y === mark.y) return;
        const path = bfsPath(g.pos, mark, walkable) ?? [];
        // Nobody keeps her waiting.
        const next = path[Math.min(path.length, path.length > 6 ? 3 : 1) - 1];
        if (next) g.pos = { ...next };
      };
      g.led = g === this.mum ? () => (this.phase === 'gather' || this.phase === 'pose' ? stand() : this.lead()) : stand;
    }
    this.marks = taken;
  }

  private marks: readonly Point[] = [];

  private get assembled(): boolean {
    return this.home.client.crowd.ghosts.every((g) => this.marks.some((m) => m.x === g.pos.x && m.y === g.pos.y));
  }

  // ----- what he does about it -------------------------------------------------------------

  private poke(): void {
    const { talk, client, overlay } = this.home;
    client.onSound?.('click');
    if (!talk.idle) {
      if (!talk.asking) talk.hurry();
      return;
    }
    if (this.phase !== 'six') {
      client.sayAs(HER_NAME, POKED[this.pokes++ % POKED.length]!);
      return;
    }
    const call = CALLS[this.calls];
    if (!call) {
      overlay.say(NO_USE, undefined, 6);
      client.say(NO_USE);
      return;
    }
    if (this.calls === 1) this.facts.tree = true;
    this.calls++;
    talk.start(call);
  }

  private overhear(about: keyof typeof OVERHEARD): void {
    const lines = OVERHEARD[about];
    const n = this.heard.get(about) ?? 0;
    if (!lines?.[n] || this.phase === 'arriving') return;
    this.heard.set(about, n + 1);
    this.home.talk.aside({ who: 'mum', text: lines[n], typed: true });
  }

  choices(spot: Hotspot | null, offer: (label: string, run: () => void) => void): void {
    if (spot?.id === 'door' && this.phase === 'six') offer('Shout-down Stairs', () => this.shout());
    if ((spot?.id === 'cable' || spot?.id === 'modem') && !this.pulled && this.phase !== 'leaving') offer('Unplug Mum', () => this.unplug());
  }

  look(id: ExamineId): string | null {
    const lines = SUNDAY_EXAMINE[id];
    if (!lines) return null;
    const n = this.seen.get(id) ?? 0;
    this.seen.set(id, n + 1);
    return lines[n % lines.length]!;
  }

  private shout(): void {
    const { talk } = this.home;
    if (!talk.idle) {
      if (!talk.asking) talk.hurry();
      return;
    }
    const lines = SHOUTS[this.shouts++];
    if (!lines) return;
    if (this.shouts < SHOUTS.length) {
      talk.start(lines);
      return;
    }
    this.go('last');
    this.mum.wanted = false;
    talk.start(lines, {
      options: LAST.map((l) => l.say),
      onAnswer: (n) => {
        const { id, say, then } = LAST[n - 1]!;
        if (id === 'plug') {
          this.pull();
          return;
        }
        this.facts.ending = id;
        talk.start([{ who: 'mike', text: say, hold: 0.6 }, ...then]);
        this.after = () => this.go('leaving');
      },
    });
  }

  private unplug(): void {
    const { overlay, talk } = this.home;
    if (this.phase !== 'six' && this.phase !== 'last') {
      overlay.say(PLUG.early, undefined, 5);
      return;
    }
    if (talk.asking) talk.withdraw();
    this.pull();
  }

  private pull(): void {
    const { client, sound, talk } = this.home;
    this.pulled = true;
    this.facts.ending = 'plug';
    this.go('last');
    sound.modemDown();
    this.cable.scale.y = 0.02;
    this.cable.position.y = 0.01;
    client.crowd.ghosts.splice(client.crowd.ghosts.indexOf(this.mum), 1);
    client.company = null;
    client.say(PLUG.news, '#8a1408');
    talk.start(PLUG.then);
    this.after = () => this.go('leaving');
  }

  readonly handedIn = HANDED_IN;

  // ----- how it goes ------------------------------------------------------------------------------

  private go(phase: Phase): void {
    this.phase = phase;
    this.since = 0;
    this.step_ = 0;
  }

  private ask({ before, options }: Asked, after: () => void): void {
    const { talk } = this.home;
    talk.start(before, {
      options: options.map((o) => o.say),
      onAnswer: (n) => {
        const { say, then } = options[n - 1]!;
        talk.start([{ who: 'mike', text: say, typed: true, hold: 0.5 }, ...then]);
        this.after = after;
      },
    });
  }

  private meet(): void {
    this.go('meet');
    this.mum.wanted = false;
    this.ask(MEET, () => {
      this.home.talk.start(APOSTROPHE);
      this.after = () => this.go('tour');
    });
  }

  private get nearby(): PlaceId | null {
    const { client } = this.home;
    if (this.off) return chebyshev(this.mum.pos, SPOTS[this.off][0]) <= SPOTS[this.off][1] ? this.off : null;
    const him = client.sim.player.pos;
    if (chebyshev(this.mum.pos, him) > 3) return null;
    for (const [id, [at, r]] of Object.entries(SPOTS) as [Exclude<PlaceId, 'gem'>, readonly [Point, number]][]) if (!this.shown.includes(id) && chebyshev(him, at) <= r) return id;
    const gem = client.crowd.ghosts.find((g) => g.name === 'PrincessGem');
    return gem && !this.shown.includes('gem') && chebyshev(him, gem.pos) <= 2 ? 'gem' : null;
  }

  private letOut(): void {
    const { client, talk } = this.home;
    const { walkable } = client.sim;
    const spots = [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]].map(([x, y]) => ({ x: this.mum.pos.x + x!, y: this.mum.pos.y + y! }));
    const at = spots.find((p) => walkable(p.x, p.y) && bfsPath(p, this.mum.pos, walkable)) ?? this.mum.pos;
    this.stray = client.sim.letOut(at);
    this.go('stray');
    this.mum.wanted = true;
    client.say(STRAY.news, '#8a1408');
    talk.start(STRAY.first);
  }

  private rescued(): void {
    this.facts.hp = Math.max(1, this.mum.health!.is);
    this.settled();
    this.ask(SAVED, () => this.gather());
  }

  private gone(): void {
    const { client, sound } = this.home;
    this.facts.hp = 0;
    this.stray!.alive = false;
    this.stray!.respawnTick = Number.POSITIVE_INFINITY;
    this.mum.pos = { ...SPAWN_TILE };
    sound.mudwick('death');
    client.say(`Oh dear, ${HER_NAME} is dead!`, '#8a1408');
    this.settled();
    this.ask(DIED, () => this.gather());
  }

  private settled(): void {
    this.go('after');
    this.mum.wanted = false;
    this.mum.health!.is = HP;
  }

  private gather(): void {
    const { talk } = this.home;
    this.go('gather');
    this.mum.wanted = true;
    this.assemble(LINE_UP, null);
    talk.start(GATHER);
  }

  private pose(): void {
    const { client, talk } = this.home;
    this.go('pose');
    this.mum.wanted = false;
    if (!this.huffed) client.sim.commandWalk(HIS_MARK);
    talk.start(POSE);
    this.after = () => {
      // Two is close enough.
      const print = client.printScreen();
      this.snap = { src: develop(print, 6, SUNDAY_PRINT, true), caption: SUNDAY_PRINT, alt: SUNDAY_SEEN };
      this.home.sound.camera();
      client.flash = 1;
      talk.start(CLICKED);
      this.after = () => {
        for (const g of client.crowd.ghosts) if (g !== this.mum) delete g.led;
        this.go('trees');
        talk.start(LEFT_TO_IT);
      };
    };
  }

  // ----- a list with his name on it -------------------------------------------------------------------

  get left(): number {
    return Math.max(0, FIVE - this.t);
  }

  get gone01(): number {
    return Math.min(1, this.t / FIVE);
  }

  get list(): readonly MumQuest[] {
    const one = (label: string, done = 0): MumQuest[] => [{ label, done, total: 1 }];
    switch (this.phase) {
      case 'arriving': return one('Nothing. Yet.');
      case 'find': return one('Find Mum');
      case 'meet': return one('Find Mum', 1);
      case 'tour': return [{ label: 'Show Mum round', done: this.shown.length, total: GOOD_LOOK }];
      case 'stray': return one('Save Mum');
      case 'after': return one('Save Mum', this.facts.hp > 0 ? 1 : 0);
      case 'gather':
      case 'pose': return one('Stand by the well', this.phase === 'pose' ? 1 : 0);
      case 'trees': return one('Let Mum have a go');
      default: return one('Fetch Mum', this.phase === 'leaving' ? 1 : 0);
    }
  }

  hint(touch: boolean, onScreen: boolean): OverlayView['hint'] {
    const tap = touch ? 'Tap' : 'Click';
    if (!onScreen && this.phase !== 'six') return this.phase === 'arriving' || this.phase === 'last' || this.phase === 'leaving' ? null : [[touch ? 'Sit down' : 'E', 'she is in there']];
    switch (this.phase) {
      case 'find': return this.since < 14 ? [['Yellow arrow', 'your mum'], [`${tap} the little map`, 'walk there']] : null;
      case 'tour': return this.since < 12 && this.shown.length === 0 ? [[`${tap} anywhere`, 'she will follow'], ['Anywhere good', 'any three']] : null;
      case 'stray': return this.stray?.alive && !this.stray.aggro ? [[tap, 'the goblin']] : null;
      case 'gather': return [[tap, 'next to the well']];
      case 'six':
        if (this.since < 6) return null;
        if (!onScreen) return [[tap, 'the door']];
        return this.calls === 0 && this.since < 16 ? [[tap, 'your mum']] : [[touch ? 'Get up' : 'E', 'stand up, and shout']];
      default: return null;
    }
  }

  speaker(line: Line): { name: string; face: boolean } {
    if (line.as) return { name: line.as, face: false };
    if (line.who === 'mike') return { name: line.typed ? 'MikeTheMan91' : 'Mike', face: true };
    return line.typed ? { name: HER_NAME, face: true } : { name: 'Mum (through the floor)', face: false };
  }

  /** Somebody has started a sentence. If it was typed, Mudwick has seen it too. */
  spoken(line: Line): void {
    if (line.typed) this.home.client.sayAs(line.as ?? (line.who === 'mum' ? HER_NAME : null), line.text);
  }

  // ----- time ---------------------------------------------------------------------------------------------

  step(dt: number): void {
    const { home, mum } = this;
    const { talk, client, overlay } = home;
    this.since += dt;
    client.flash = Math.max(0, client.flash - dt * 1.6);
    // She is reeling it in.
    if (this.pulled) this.cable.position.z += dt * 0.8;
    // The last bit always goes quicker.
    if (this.phase !== 'arriving') this.t = Math.min(FIVE, this.t + dt * (this.phase === 'trees' ? Math.max(1, (FIVE - this.t) / Math.max(1, 21 - this.since)) : this.phase === 'six' || this.phase === 'last' || this.phase === 'leaving' ? 0 : Math.max(0, Math.min(1, (this.left - 30) / 60))));
    if (this.phase === 'arriving') home.dim(Math.min(1, this.since / 1.2));
    talk.update(dt);
    client.dinnerIn = this.left;
    client.mumQuests = this.list;
    if (!this.pulled) client.company = { name: HER_NAME, fill: this.phase === 'trees' ? (this.since % 4) / 4 : mum.health!.is / HP, text: this.phase === 'stray' ? `${mum.health!.is}/${HP}` : `Level ${this.level}` };
    if (talk.idle && this.after && (this.phase !== 'arriving' || this.since > 3.4)) {
      const next = this.after;
      this.after = null;
      next();
    }
    if (!talk.idle && this.phase !== 'trees' && this.phase !== 'stray') return;
    const him = client.sim.player.pos;
    switch (this.phase) {
      case 'find': {
        if (chebyshev(mum.pos, him) <= 2) {
          this.meet();
          break;
        }
        const line = WAITING[this.step_];
        if (line && this.since > 22 * (this.step_ + 1)) {
          if (++this.step_ === WAITING.length) this.facts.found = false;
          talk.aside({ who: 'mum', text: line, offstage: true });
        }
        break;
      }
      case 'tour': {
        if (this.shown.length === GOOD_LOOK) {
          if ((this.looked += dt) > 2) this.letOut();
          break;
        }
        const here = this.nearby;
        if (!here) {
          if (!this.off && (this.looked += dt) > PATIENCE) {
            const far = (id: Exclude<PlaceId, 'gem'>): number => chebyshev(SPOTS[id][0], mum.pos);
            this.off = (Object.keys(SPOTS) as Exclude<PlaceId, 'gem'>[]).filter((id) => !this.shown.includes(id)).sort((a, b) => far(a) - far(b))[0]!;
            mum.wanted = true;
            client.sayAs(HER_NAME, WANDERS[this.shown.length]!);
          }
          break;
        }
        this.off = null;
        this.looked = 0;
        mum.wanted = false;
        this.shown.push(here);
        talk.start(PLACES[here]);
        if (here === 'flax') this.after = () => client.say(FLAX_NEWS);
        break;
      }
      case 'stray':
        if (this.stray && !this.stray.alive) this.rescued();
        break;
      case 'gather': {
        const said = COMING[this.step_];
        if (said && this.since > 0.6 + this.step_ * 0.9) {
          const locals = client.crowd.ghosts.filter((g) => !g.about);
          client.sayAs(locals[this.step_++ % locals.length]!.name, said);
        }
        const close = chebyshev(him, HIS_MARK) <= 2;
        if (!this.huffed && !close && this.since > 32) {
          this.huffed = true;
          this.assemble([[1, 0], [-2, 0], [2, 0], [-3, 0], [3, 0], [0, 1]].map(([x, y]) => ({ x: him.x + x!, y: him.y + y! })), { ...him });
          talk.start([SULKING]);
        } else if ((close || this.huffed) && this.assembled) this.pose();
        break;
      }
      case 'trees': {
        const next = LEVELS[this.step_];
        if (next && this.since > 3.4 + this.step_ * 3.3) {
          this.level = next;
          client.say(GAINED(next), '#0a4a9a');
          home.sound.mudwick('level');
          const locals = client.crowd.ghosts.filter((g) => !g.about);
          client.sayAs(locals[this.step_ % locals.length]!.name, GAWPING[this.step_]!);
          this.step_++;
        }
        if (this.level >= 31 && !this.noticed && talk.idle) {
          this.noticed = true;
          talk.aside({ who: 'mike', text: NOTICED, muffled: true });
        }
        if (!next && this.t >= FIVE && talk.idle) {
          this.go('six');
          mum.wanted = true;
          client.say(SIX, '#8a1408');
          overlay.say(SIX, undefined, 5);
        }
        break;
      }
      case 'six':
        if (this.step_ === 0 && this.since > 4) {
          this.step_ = 1;
          talk.aside(...HUH);
        }
        break;
      case 'leaving':
        home.dim(Math.max(0, 1 - this.since / 2));
        if (this.since > 2.1 && this.snap) {
          const { snap } = this;
          this.snap = null;
          const facts: SundayFacts = { ...this.facts, shown: this.shown, calls: this.calls + this.shouts + 1 };
          home.finish('sunday', snap, true, (root, leave) => showForm(root, paperwork(facts), snap, () => leave()));
        }
        break;
      default: break;
    }
  }
}
