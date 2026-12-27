/**
 * What he can do about the bedroom: look at it, walk to it, pick it up, and
 * throw it at a bin. Mudwick's rules apply out here too. Click on a thing,
 * and he goes and does it.
 */
import * as THREE from 'three';
import { Examiner, type ExamineId, type Lately } from './dialogue/examine';
import { SESSION_LENGTH } from './director/director';
import type { NightSpec } from './director/nights';
import type { Evening } from './evening';
import type { Sound } from './audio/sound';
import type { MudwickClient } from './mmo/client/client';
import { CROSS_MS, type Label, type Tone } from './mmo/client/ui';
import type { Saturday } from './saturday';
import type { Sunday } from './sunday';
import type { Overlay, OverlayView } from './ui/overlay';
import { aimAt, lob, type Clutter, type ItemProp, type Target, type TugPoint } from './world/clutter';
import type { Note, Notes } from './world/notes';
import { FLOOR, wayTo } from './world/path';
import { anglesOf, turn, type Rig } from './world/rig';
import type { Hotspot, RoomWorld } from './world/room';
import type { Stage } from './world/stage';

export interface Choice extends Label { run: () => void }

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

/** As much of the house as a pair of hands needs. */
export interface Reach {
  readonly state: string;
  readonly spec: NightSpec;
  readonly evening: Evening;
  readonly client: MudwickClient;
  readonly rig: Rig;
  readonly room: RoomWorld;
  readonly clutter: Clutter;
  readonly notes: Notes;
  readonly stage: Stage;
  readonly overlay: Overlay;
  readonly sound: Sound;
  readonly spots: readonly Hotspot[];
  /** Whose hands they are, if they are not his. */
  readonly saturday: Saturday | null;
  readonly sunday: Sunday | null;
  sit(): void;
  stand(): void;
}

export const REACH_STANDING = 2.0;
const REACH_SEATED = 1.45;
/** How close his feet get before he bends down. */
const ARM = 0.85;
/** The far side of the bed is a matter of leaning. */
const STRETCH = 1.4;
/** 2004's idea of the hardest anybody could possibly be. */
const MUM_LEVEL = { is: 126, you: 3 } as const;
/** The same difference, from the other end. */
export const MIKE_LEVEL = { is: 13, you: 126 } as const;
const ease = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate);

export class Hands {
  /** Whatever he is carrying hangs off this, which hangs off his face. */
  readonly root = new THREE.Group();
  /** Where in the view he is pointing. The middle, unless he is using a finger. */
  readonly aim = new THREE.Vector2();
  target: { spot: Hotspot; distance: number } | null = null;
  held: ItemProp | null = null;
  errand: Errand | null = null;
  cross: { at: THREE.Vector3; t: number; red: boolean } | null = null;
  /** The bit of carpet he is looking at, if he is looking at carpet. */
  private carpet: THREE.Vector3 | null = null;
  private readonly examiner = new Examiner();
  private readonly ray = new THREE.Raycaster();
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly house: Reach) {
    house.rig.camera.add(this.root);
  }

  /** Nothing in them, and nowhere to be. */
  empty(): void {
    this.held?.root.removeFromParent();
    this.held = this.errand = null;
  }

  look(): void {
    this.target = this.carpet = null;
    if (this.house.rig.onScreen) return;
    const live = [...this.house.spots, ...this.house.notes.list.map((n) => n.spot), ...this.house.clutter.hotspots()].filter((s) => s.id !== 'mum' || this.house.stage.onSet);
    this.ray.setFromCamera(this.aim, this.house.rig.camera);
    const hits = this.ray.intersectObjects(live.map((s) => s.proxy), false).map((hit) => ({ hit, spot: live.find((s) => s.proxy === hit.object)! }));
    // A chair is mostly gaps, and so is a slipper; a desk or monitor box can overlap clutter resting on it.
    // If there is something to pick up or place behind it, he means that.
    const past = /chair|slippers|desk|monitor/.test(hits[0]?.spot.id ?? '')
      ? hits.find(({ spot }) => this.house.clutter.items.some((i) => i.id === spot.id) || (this.held && this.house.clutter.targetFor(this.held)?.id === spot.id))
      : undefined;
    const { hit, spot } = past ?? hits[0] ?? {};
    if (hit && spot) this.target = { spot, distance: hit.distance };
    const { origin, direction } = this.ray.ray;
    const far = -origin.y / Math.min(-1e-3, direction.y);
    if (hit && hit.distance < far && spot?.id !== 'rug') return;
    const on = this.ray.ray.at(far, new THREE.Vector3());
    if (Math.abs(on.x) < FLOOR.x && Math.abs(on.z) < FLOOR.z) this.carpet = on;
  }

  /** Click on a thing, and he goes and does it. It works in there. */
  go(at: THREE.Vector3, run: (() => void) | null): void {
    this.cross = { at: at.clone(), t: 0, red: run !== null };
    this.house.sound.mudwick('click');
    this.house.stand();
    this.errand = { at, reach: run ? ARM : 0.1, run, watch: run !== null, tries: 0, stuck: 1, from: { x: NaN, z: 0 } };
  }

  walkOver(dt: number): void {
    const { errand, house: { rig } } = this;
    if (!errand || rig.still || rig.seated || rig.sit > 0.5) return;
    const { stand } = rig;
    const { at, from } = errand;
    // Mothers move. So has the way round them.
    const moved = Math.hypot(stand.x - from.x, stand.z - from.z);
    errand.stuck = moved > dt * 0.4 ? 0 : errand.stuck + dt;
    from.x = stand.x;
    from.z = stand.z;
    if (errand.tries === 0 || (rig.way.length && errand.stuck > 0.4)) {
      const { colliders } = this.house.room;
      const way = errand.tries++ > 3 ? null : wayTo(stand, at, errand.reach, colliders) ?? wayTo(stand, at, errand.run ? STRETCH : 0.7, colliders);
      if (!way) {
        rig.way = [];
        this.errand = null;
        this.house.overlay.say("I can't reach that!");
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
  choices(): Choice[] {
    const t = this.target;
    const out: Choice[] = [];
    const near = t !== null && t.distance < (this.house.rig.seated ? REACH_SEATED : REACH_STANDING);
    const { saturday } = this.house;
    const playing = this.house.state === 'playing' || (this.house.state === 'saturday' && !saturday?.rooted);
    const { held } = this;
    /** If it is too far away, that is only a matter of walking. */
    const offer = (label: string, run: () => void, tone?: Tone): void => {
      const at = t!.spot.proxy.getWorldPosition(new THREE.Vector3());
      out.push({ label, tone, run: near ? run : () => this.go(at, run) });
    };
    if (playing) this.house.sunday?.choices(t?.spot ?? null, offer);
    if (this.house.state === 'saturday') saturday?.choices(t?.spot ?? null, offer, out);
    const computer = !saturday && !this.house.rig.seated && (t?.spot.id === 'chair' || t?.spot.id === 'monitor');
    if (t?.spot.id === 'door' && playing && this.house.evening.dinnerSoon) offer('Go-down Stairs', () => {
      if (!this.house.evening.comeDown()) this.house.overlay.say('She is on her way up. You are on your way down. There is one landing.');
    });
    if (held && playing) {
      const target = t ? this.house.clutter.targets.find((x) => x.id === t.spot.id) : undefined;
      if (target && !near && target.accepts === held.physical && target.id !== 'tray') out.push({ label: `Throw ${held.name} -> ${target.name}`, tone: 'item', run: () => this.throwHeld(target) });
      if (target) offer(`Put ${held.name} -> ${target.name}`, () => this.put(target), 'item');
      else if (t?.spot.id === 'mum') out.push({ label: `Give ${held.name} -> Mum`, tone: 'item', run: () => this.give(held) });
      if (computer) offer('Sit-at Computer', () => this.house.sit());
    } else if (t && playing) {
      const { id } = t.spot;
      const item = this.house.clutter.items.find((i) => i.id === id);
      const tug = this.house.clutter.tugs.find((x) => x.id === id);
      const note = this.house.notes.list.find((n) => n.stuck && n.spot.id === id);
      if (note) offer('Peel-off Note', () => this.peel(note));
      if (item) offer(`Take ${item.name}`, () => this.take(item), 'item');
      else if (tug) offer(tug.physical === 'bed' ? 'Straighten Duvet' : 'Open Curtain', () => this.tug(tug));
      else if (computer) offer('Sit-at Computer', () => this.house.sit());
      else if (id === 'monitor') out.push({ label: 'Look-at Computer', run: () => this.house.rig.refocus() });
    }
    const { carpet } = this;
    if (carpet && playing) out.push({ label: 'Walk here', run: () => this.go(carpet, null) });
    if (held && playing) out.push({ label: `${held.physical === 'mugs' ? 'Put-down' : 'Throw'} ${held.name}`, tone: 'item', run: () => this.throwHeld(null) });
    const mum = t?.spot.id === 'mum';
    const mike = t?.spot.id === 'mike';
    const tone = mum || mike ? 'npc' : this.house.clutter.items.some((i) => i.id === t?.spot.id) ? 'item' : undefined;
    if (t) out.push({ label: `Examine ${t.spot.name}`, tone, level: mum ? MUM_LEVEL : mike ? MIKE_LEVEL : undefined, run: () => this.examine(t.spot.examine) });
    return out;
  }

  examine(id: ExamineId): void {
    this.house.overlay.say((this.house.saturday ?? this.house.sunday)?.look(id) ?? this.examiner.look(id, this.lately(id)));
    this.house.sound.mudwick('click');
  }

  /** Whatever has happened to it since anybody wrote its description. */
  private lately(id: ExamineId): Lately | null {
    const { clutter, evening, spec, client } = this.house;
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
    if (!this.house.evening.noteGiven(item.physical)) this.house.overlay.say('She has got her hands full with you.');
  }

  peel(note: Note): void {
    if (!note.stuck) return;
    this.house.notes.peel(note);
    this.house.sound.peel();
    this.house.evening.notePeeled();
  }

  private take(item: ItemProp): void {
    if (!this.house.evening.tracker.canPickUp(item.id)) return;
    this.held = item;
    item.slide = null;
    item.proxy.scale.setScalar(0.001);
    this.root.attach(item.root);
    this.house.evening.pickUp(item.id);
    this.house.sound.pickUp(item.physical);
  }

  private put(target: Target): void {
    const item = this.held;
    if (!item) return;
    if (target.accepts !== item.physical) {
      this.house.overlay.say('Nothing interesting happens.');
      this.house.sound.mudwick('deny');
      return;
    }
    this.held = null;
    this.house.clutter.settle(item, target);
    this.house.sound.putDown(item.physical);
    this.house.evening.place();
  }

  /** Wherever it lands. Something more important has come up. */
  letGo(): void {
    this.errand = null;
    this.throwHeld(null);
  }

  private throwHeld(target: Target | null): void {
    const item = this.held;
    if (!item) return;
    this.held = null;
    const from = item.root.getWorldPosition(new THREE.Vector3());
    const dir = this.house.rig.camera.getWorldDirection(new THREE.Vector3());
    const gentle = item.physical === 'mugs';
    this.house.clutter.throwItem(item, from, target ? aimAt(from, target) : lob(dir, gentle ? 1.1 : 3.3));
    item.proxy.scale.setScalar(1);
    if (!gentle) this.house.sound.throwIt();
  }

  landed(item: ItemProp, target: Target | null): void {
    if (target) {
      this.house.evening.place();
      this.house.sound.swish();
      if (this.house.saturday) return this.house.saturday.scored();
      this.house.overlay.drop('Nothing but bin!', null, '#ffff00');
      this.house.evening.noteThrown(true);
    } else {
      this.house.evening.tracker.putDown();
      item.proxy.scale.setScalar(1);
      if (item.physical === 'mugs') this.house.sound.putDown('mugs');
      else {
        this.house.sound.miss();
        this.house.evening.noteThrown(false);
      }
    }
  }

  private tug(point: TugPoint): void {
    if (point.done) return;
    point.done = true;
    this.house.sound.tug(point.physical);
    this.house.evening.tug(point.id);
  }

  carry(dt: number): void {
    const item = this.held;
    if (!item) return;
    const big = item.physical === 'laundry';
    const engaged = this.house.rig.engaged;
    const to = this.tmp.set(big ? 0.2 : 0.17, (big ? -0.27 : -0.17) - engaged * 0.3, big ? -0.5 : -0.38);
    const k = ease(dt, 13);
    item.root.position.lerp(to, k);
    item.root.scale.lerp(new THREE.Vector3().setScalar(big ? 0.72 : 0.9), k);
    item.root.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, item.physical === 'mugs' ? -0.5 : 0.7, 0)), k);
  }

  /** The mark stays where he put it, even if his head does not. */
  crossed(): OverlayView['cross'] {
    if (!this.cross) return null;
    const { x, y, z } = this.tmp.copy(this.cross.at).project(this.house.rig.camera);
    return z < 1 ? { x, y, k: (this.cross.t * 1000) / CROSS_MS, red: this.cross.red } : null;
  }
}
