/**
 * Mudwick Online, the client. Owns the sim, the 512x384 picture, and every
 * click that lands on it. It has no idea it is being displayed on a curved
 * piece of glass in somebody's bedroom.
 */
import { GEAR, gearById } from '../sim/gear';
import { MAP_H, MAP_W, tileChar, TRADER_TILE } from '../sim/map';
import { formatGp, levelOf, SKILL_NAMES, xpForLevel } from '../sim/osrs';
import { bfsPath, chebyshev, nearestApproach } from '../sim/path';
import { BREAD_PRICE, INVENTORY_SIZE, MudwickSim, type SimOpts } from '../sim/sim';
import { LAST_WORDS, MUM_ONLINE, type Activity } from '../../dialogue/script';
import type { AwayPlan, ItemKind, MenuOption, MilestoneId, Point, SimEvent, SkillName, WorldEventKind } from '../sim/types';
import {
  cursorSprite, drawWaterGlints, GOBLIN_OUTFITS, hash, house, icon, makeCanvas, paintTerrain, person, PERSON_H,
  PERSON_W, PLAYER_OUTFIT, scenery, TILE_PX, WYN_OUTFIT, type Facing, type Outfit, type SceneryId, type Tool,
} from './art';
import { CHAT_MAX, clean, dress, STRANGERS, subjectOf, WYN_SAYS, type Said, type Subject } from './chat';
import { drawText, LINE_HEIGHT, textWidth, wrapText } from './font';
import { Crowd, type Ghost, type Gossip } from './people';
import { drawDisconnected, drawHomework, drawLogin, LOGIN_BUTTON, SCREEN_H, SCREEN_W } from './screens';
import {
  bevel, button, C, CROSS_MS, dialogueOptionAt, drawActionLabel, drawCross, drawDialogue, drawOptionMenu, drawTip, grown, inside, menuRowAt, optionMenuRect, parchmentPanel,
  mapArrow, progressBar, stonePanel, type DialogueView, type Label, type Rect,
} from './ui';

export { SCREEN_H, SCREEN_W };
export const TICK_MS = 600;

const VIEW: Rect = { x: 4, y: 4, w: 360, h: 264 };
export const CHAT: Rect = { x: 4, y: 272, w: 360, h: 108 };
const SIDE: Rect = { x: 368, y: 4, w: 140, h: 376 };
const MAP_R = 48;
const MAP_C = { x: SIDE.x + 84, y: SIDE.y + 54 };
const TABS_Y = SIDE.y + 172;
/** The bits of the interface that he takes with him when he gets up. */
export const TAKEAWAY = {
  chat: [{ x: CHAT.x, y: CHAT.y }, { x: CHAT.x + CHAT.w, y: CHAT.y }, { x: CHAT.x + CHAT.w, y: CHAT.y + CHAT.h }, { x: CHAT.x, y: CHAT.y + CHAT.h }],
  label: { x: VIEW.x + 6, y: VIEW.y + 6 },
  clock: { x: SIDE.x + SIDE.w - 9, y: SIDE.y + 140 },
} as const;

const MAP_K = 4;
const PACK_FULL: readonly string[] = [
  "You can't carry any more. This is the only place you've noticed.",
  'Still full. Trader Wyn buys things. It is his entire personality.',
  'There is no room. The flax is sitting on your knee.',
  'Your pack is full. You could always throw it on the floor, like upstairs.',
];
const PANEL: Rect = { x: SIDE.x + 4, y: TABS_Y + 24, w: SIDE.w - 8, h: SIDE.h - 200 };
const SHOP: Rect = { x: 24, y: 14, w: 320, h: 244 };

type Tab = 'pack' | 'skills' | 'orders';
const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'pack', label: 'Pack' }, { id: 'skills', label: 'Skills' }, { id: 'orders', label: 'Orders' },
];

const ORDERS: readonly { key: keyof AwayPlan; label: string; blurb: string }[] = [
  { key: 'keepWorking', label: 'Keep working', blurb: 'Slowly. Like you.' },
  { key: 'eatBread', label: 'Eat when dying', blurb: 'Needs food in pack.' },
  { key: 'runHome', label: 'Run away', blurb: 'At 2 hp, bravely.' },
  { key: 'autoSell', label: 'Sell when full', blurb: 'Wyn finds it cold.' },
];

export const ITEM_NAMES: Readonly<Record<ItemKind, string>> = {
  log: 'Logs', oakLog: 'Oak logs', flax: 'Flax', ore: 'Copper ore', starOre: 'Star ore',
  shrimpRaw: 'Raw shrimp', shrimpCooked: 'Shrimp', shrimpBurnt: 'Burnt shrimp', bread: 'Bread',
};
const ITEM_EXAMINE: Readonly<Record<ItemKind, string>> = {
  log: 'A log. The currency of ambition.', oakLog: 'Like a log, but it went to private school.', flax: 'You picked this. By hand. Voluntarily.',
  ore: 'A rock you like more than other rocks.', starOre: 'It fell from the sky and into a spreadsheet.', shrimpRaw: 'It is looking at you.',
  shrimpCooked: 'Dinner. Not that dinner.', shrimpBurnt: 'Carbon. Prawn-flavoured carbon.', bread: 'It heals sword wounds. Do not ask how.',
};
const SELLABLE: readonly ItemKind[] = ['log', 'oakLog', 'flax', 'ore', 'starOre', 'shrimpCooked', 'shrimpRaw'];

export const SKILL_LABELS: Readonly<Record<SkillName, string>> = {
  attack: 'Attack', woodcutting: 'Woodcutting', mining: 'Mining', foraging: 'Foraging', fishing: 'Fishing',
};

export const EVENT_COPY: Readonly<Record<WorldEventKind, { banner: string; start: string; missed: string; done: string }>> = {
  foreman: {
    banner: 'GOBLIN FOREMAN ON SITE', start: 'The Goblin Foreman has arrived at the pen for a surprise inspection. He is carrying wages.',
    missed: 'The Goblin Foreman has left the site. He took the wages. He left feedback.', done: 'You have defeated middle management.',
  },
  happyHour: {
    banner: 'WYN HAPPY HOUR: DOUBLE PRICES', start: 'Trader Wyn is paying double. Nobody knows why. Do not ask him why.',
    missed: 'Happy hour is over. Trader Wyn has returned to baseline.', done: '',
  },
  stardust: {
    banner: 'A STAR HAS LANDED ON THE QUARRY', start: 'A star has fallen on the village quarry. The rocks have gone all glittery about it.',
    missed: 'The star has gone out. The rocks are just rocks again.', done: '',
  },
};

export function milestoneText(id: MilestoneId, goal: number): string | null {
  switch (id) {
    case 'firstBlood': return 'First blood! The goblin had it coming. Probably.';
    case 'pocketMoney': return `A quarter of the way: ${formatGp(Math.ceil(goal * 0.25))}gp earned tonight.`;
    case 'twoDinnersAhead': return 'More than halfway! You can almost smell it. (That is the casserole.)';
    case 'dinnerFund': return `${formatGp(goal)}gp earned tonight! Go and see Trader Wyn.`;
    case 'theThousandaire': return 'A thousand gold in one evening. Your careers adviser was wrong.';
    case 'contractor': return 'First contract complete. You have had a job longer than your cousin.';
    case 'levelFive': return 'Level five in something! Oak trees now respect you.';
    case 'tollPaid': return 'The far bank is yours. The troll says "pleasure doing business".';
    case 'bullyTheBully': return 'You have beaten a hobgoblin. He will tell people it was two of you.';
    case 'middleManagement': return 'You have restructured the Goblin Foreman.';
    case 'undertaker': return 'You got your stuff back. Nobody saw. Everybody saw.';
    case 'chefActually': return 'You cooked something! Unassisted! On a fire!';
    case 'goalBought': return null;
  }
}

interface ChatLine { text: string; color: string; who?: string }
interface Tracked { from: Point; to: Point; facing: Facing; movedAt: number }
interface Splat { target: string; damage: number; at: number }
interface XpDrop { skill: SkillName; amount: number; at: number }
/** Something that can be done, and doing it. */
interface Deed extends Label { run: () => void }
interface Menu { rect: Rect; title: string; options: Deed[]; hover: number }
interface ShopRow { rect: Rect; label: string; disabled: boolean; run: () => void }

export interface ClientOpts extends SimOpts {
  speed?: number;
  night?: number;
}

/** Domestic errands, shown to Mike in the only format he respects. */
export interface MumQuest { label: string; done: number; total: number }

export class MudwickClient {
  readonly sim: MudwickSim;
  readonly canvas: HTMLCanvasElement;
  screen: 'login' | 'connecting' | 'game' = 'login';
  connectProgress = 0;
  loginSubtitle = '';
  /** Non-null shows the essay instead of the evidence. */
  homework: string | null = null;
  dialogue: DialogueView | null = null;
  mumQuests: readonly MumQuest[] = [];
  /** Seconds to dinner. */
  dinnerIn = 300;
  /** She said yes. */
  overtime = false;
  /** Cursor in canvas pixels; null when nobody is holding the mouse. */
  pointer: { x: number; y: number } | null = null;
  paused = false;
  /** An older hand is on the mouse. Used once, on Friday, after dinner. */
  mumPlaying = false;
  /** It is his hand on the mouse, and somebody else is watching. */
  mikePlaying = false;
  /** Who the box under the map is about, when nobody is saving up. */
  company: { name: string; fill: number; text: string } | null = null;
  /** Nobody wants their health bar in a photograph. */
  private posing = false;
  /** 1: somebody has just taken a photograph in here. */
  flash = 0;
  /** Something is stuck to the monitor, and the cursor has gone behind it. */
  paper: string | null = null;

  onEvents: ((events: readonly SimEvent[]) => void) | null = null;
  onSound: ((name: 'click' | 'confirm' | 'deny' | 'open') => void) | null = null;
  onReply: ((option: number) => void) | null = null;
  onLogin: (() => void) | null = null;
  /** He has said something, to people who are not in the room. */
  onSaid: ((text: string, about: Subject) => void) | null = null;
  /** The keyboard is for talking, just now, and not for walking. */
  typing = false;
  /** Fingers, not a mouse: near enough is good enough. */
  fat = false;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly speed: number;
  private terrain: HTMLCanvasElement | null = null;
  private miniTerrain: HTMLCanvasElement | null = null;
  readonly crowd: Crowd;
  private rumours: { about: Gossip; at: number }[] = [];
  private acc = 0;
  private now = 0;
  private lastTickAt = 0;
  private chat: ChatLine[] = [];
  private tab: Tab = 'pack';
  private menu: Menu | null = null;
  private shopOpen = false;
  private shopRows: ShopRow[] = [];
  private fullUp = 0;
  private tracked = new Map<string, Tracked>();
  private splats: Splat[] = [];
  private xpDrops: XpDrop[] = [];
  private lastXp: Record<SkillName, number>;
  private marker: { x: number; y: number; at: number; red: boolean } | null = null;
  private swingAt = new Map<string, number>();
  private mumTyped = 0;
  private mumTypesAt = 1200;
  private levelFlash = -Infinity;
  private cam = { x: 0, y: 0 };
  /** What is already written over people's heads, so that the next one goes above it. */
  private words: { x: number; y: number; half: number }[] = [];
  private draft = '';
  private lastWords = false;
  private spoke: { said: Said; at: number } | null = null;
  private wyn: { said: Said; at: number } | null = null;
  private wynSaid = 0;
  /** Replies on their way down the phone line. */
  private incoming: { at: number; say: () => { name: string; text: string } | null }[] = [];
  private following: { ghost: Ghost; since: number; told: boolean } | null = null;
  private tip: { lines: string[]; x: number; y: number } | null = null;

  constructor(opts: ClientOpts = {}) {
    this.sim = new MudwickSim(opts);
    this.speed = opts.speed ?? 1;
    [this.canvas, this.ctx] = makeCanvas(SCREEN_W, SCREEN_H);
    this.crowd = new Crowd(opts.seed ?? 1, opts.night ?? 0, this.sim.walkable);
    this.lastXp = { ...this.sim.player.skills };
    this.say('Welcome back to Mudwick.', C.cyan);
    if (opts.doubleXp) this.say('It is DOUBLE XP NIGHT. It ends when you do.', C.yellow);
    const goal = this.sim.goalGear ? gearById(this.sim.goalGear) : null;
    if (goal) this.say(`Trader Wyn has ${/^[AEIOU]/.test(goal.name) ? 'an' : 'a'} ${goal.name} in. ${goal.price}gp. You need it.`);
  }

  get inCombat(): boolean {
    return this.sim.isInCombat();
  }

  /** What it looks like he is doing, to somebody standing behind him. */
  get activity(): Activity {
    const { sim } = this;
    if (this.homework !== null) return 'homework';
    if (this.screen !== 'game' || !sim.connected) return 'offline';
    if (sim.isInCombat()) return 'combat';
    if (this.shopOpen) return 'trade';
    if ((this.typing && this.draft) || (this.spoke && this.now - this.spoke.at < 5000)) return 'chat';
    if (sim.player.path.length > 0) return 'walk';
    const kind = sim.player.intent?.kind;
    if (kind === 'chop' || kind === 'pick' || kind === 'mine' || kind === 'fish' || kind === 'cook' || kind === 'trade') return kind;
    return kind ? 'walk' : 'idle';
  }

  say(text: string, color: string = '#1c1206', who?: string): void {
    this.chat.push(who ? { text, color, who } : { text, color });
    if (this.chat.length > 40) this.chat.shift();
  }

  /** Everyone in Mudwick has a mother, and an opinion on other people's. */
  gossip(about: Gossip, afterMs = 1500): void {
    this.hush(about);
    this.rumours.push({ about, at: this.now + afterMs });
  }

  /** Said out loud in Mudwick, by whoever is standing there with that name. */
  sayAs(name: string | null, text: string): void {
    const ghost = this.crowd.ghosts.find((g) => g.name === name);
    if (ghost) this.crowd.sayAs(ghost, text, this.now);
    else if (name === 'Trader Wyn') this.wyn = { said: dress(text), at: this.now };
    else this.spoke = { said: dress(text), at: this.now };
    this.say(text, C.blue, name ?? 'MikeTheMan91');
  }

  /** Something has connected with somebody. */
  strike(by: string, on: string, damage: number): void {
    this.splats.push({ target: on, damage, at: this.now });
    this.swingAt.set(by, this.now);
  }

  /** Everybody look at the camera. What comes out is the village and not the furniture. */
  printScreen(): HTMLCanvasElement {
    for (const t of this.tracked.values()) {
      t.facing = 'down';
      t.from = { ...t.to };
    }
    const { pointer, dialogue } = this;
    this.pointer = this.dialogue = null;
    this.spoke = this.wyn = null;
    this.xpDrops = [];
    for (const g of this.crowd.ghosts) g.say = null;
    this.posing = true;
    this.render();
    this.posing = false;
    this.pointer = pointer;
    this.dialogue = dialogue;
    // Close enough to see who it is.
    const w = 252;
    const h = 157;
    const me = this.tileToCanvas(this.sim.player.pos);
    const x = Math.round(Math.max(VIEW.x, Math.min(VIEW.x + VIEW.w - w, me.x + 12 - w / 2)));
    const y = Math.round(Math.max(VIEW.y + 20, Math.min(VIEW.y + VIEW.h - h, me.y - h / 2)));
    const [print, ctx] = makeCanvas(w * 3, h * 3);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, x, y, w, h, 0, 0, w * 3, h * 3);
    return print;
  }

  /** Never mind, he's back. */
  hush(about: Gossip): void {
    this.rumours = this.rumours.filter((r) => r.about !== about);
  }

  /** Put the mouse down: menus and shops do not survive standing up. */
  letGo(): void {
    this.pointer = null;
    this.menu = null;
    this.shopOpen = false;
    this.typing = false;
    this.following = null;
  }

  // ----- talking to people --------------------------------------------------------

  /** Enter, or a click on the bottom line. Off again if he has nothing to say. */
  talk(on = true): void {
    this.typing = on && this.screen === 'game' && this.homework === null && !this.mumPlaying;
    if (!this.typing) this.draft = '';
  }

  type(key: string): void {
    if (this.draft.length < CHAT_MAX) this.draft += key;
  }

  /** All of it at once, from a telephone. */
  compose(text: string): void {
    this.draft = text.slice(0, CHAT_MAX);
  }

  erase(): void {
    this.draft = this.draft.slice(0, -1);
  }

  send(): void {
    const raw = this.draft.trim();
    this.talk(false);
    if (!raw) return;
    if (!this.sim.connected) {
      this.say('Nobody can hear you. The phone line is full of Linda.');
      return;
    }
    const worn = dress(raw);
    const seen = clean(worn.text);
    if (!seen.text) return;
    this.spoke = { said: { ...worn, text: seen.text }, at: this.now };
    this.say(seen.text, C.blue, 'MikeTheMan91');
    if (seen.silly) this.say(`Mudwick has removed the word "${seen.silly}". There are children here.`);
    this.incoming.push({ at: this.now + 1300 + hash(raw.length, Math.floor(this.now), 5) * 1400, say: () => this.crowd.answer(worn.text, this.now) });
    if (seen.secret) this.incoming.push({ at: this.now + 4600, say: () => this.crowd.answer(worn.text, this.now) });
    this.onSaid?.(seen.text, subjectOf(worn.text));
  }

  private deliver(): void {
    const due = this.incoming.findIndex((m) => this.now >= m.at);
    if (due < 0) return;
    const [message] = this.incoming.splice(due, 1);
    const said = this.sim.connected && !this.mumPlaying ? message!.say() : null;
    if (said) this.say(said.text, C.blue, said.name);
  }

  private strangers(tile: Point): Deed[] {
    const you = this.combatLevel;
    return this.crowd.ghosts.filter((g) => g.pos.x === tile.x && g.pos.y === tile.y).flatMap((ghost) => {
      const { level, examine, trade } = ghost.about ?? STRANGERS[ghost.name]!;
      const who = { tone: 'player', level: { is: level, you } } as const;
      const { poke } = ghost;
      return [
        ...(poke ? [{ label: `Talk-to ${ghost.name}`, ...who, run: poke }] : []),
        { label: `Trade-with ${ghost.name}`, ...who, run: () => {
          this.say('Sending trade offer...');
          this.incoming.push({ at: this.now + 1700, say: () => this.crowd.sayAs(ghost, trade, this.now) });
        } },
        { label: `Follow ${ghost.name}`, ...who, run: () => {
          this.sim.player.intent = null;
          this.following = { ghost, since: this.now, told: false };
        } },
        { label: `Examine ${ghost.name}`, ...who, run: () => this.say(examine) },
      ];
    });
  }

  /** At a respectful distance, for a disrespectful length of time. */
  private tagAlong(): void {
    const f = this.following;
    if (!f) return;
    const { player } = this.sim;
    if (player.intent) {
      this.following = null;
      return;
    }
    if (chebyshev(player.pos, f.ghost.pos) > 1) {
      const to = nearestApproach(player.pos, f.ghost.pos, this.sim.walkable);
      if (to) this.sim.commandWalk(to);
    }
    if (f.told || this.now - f.since < 9000) return;
    f.told = true;
    const said = this.crowd.sayAs(f.ghost, (f.ghost.about ?? STRANGERS[f.ghost.name]!).followed, this.now);
    this.say(said.text, C.blue, said.name);
  }

  /** Two more than he deserves. */
  private get combatLevel(): number {
    return 2 + levelOf(this.sim.player.skills.attack);
  }

  // ----- time -------------------------------------------------------------------

  update(dtMs: number, playerAway: boolean): void {
    if (this.paused) return;
    this.now += dtMs;
    if (this.screen === 'game') {
      const tickMs = TICK_MS / this.speed;
      this.acc += dtMs;
      let steps = 0;
      while (this.acc >= tickMs && steps < 12) {
        this.acc -= tickMs;
        steps++;
        this.sim.step({ playerAway });
        this.crowd.tick();
        this.tagAlong();
        this.lastTickAt = this.now - this.acc;
        this.trackEveryone();
      }
      if (steps === 12) this.acc = 0;
      this.flush();
      if (this.mumPlaying || this.mikePlaying) this.steer();
      if (this.mumPlaying) this.typeLikeMum();
      const heard = this.mumPlaying ? null : this.crowd.chatter(this.now, this.sim.worldEvent?.kind ?? null);
      if (heard && this.sim.connected) this.say(heard.text, C.blue, heard.name);
      this.deliver();
      const due = this.rumours.findIndex((r) => this.now >= r.at);
      if (due >= 0) {
        const [rumour] = this.rumours.splice(due, 1);
        const said = this.mumPlaying || !this.sim.connected ? null : this.crowd.gossip(rumour!.about, this.now);
        if (said) this.say(said.text, C.blue, said.name);
      }
    }
  }

  /** The pointer goes where the work is, near enough. */
  private steer(): void {
    const target = this.workTarget() ?? this.sim.player.pos;
    const at = this.tileToCanvas(target);
    const p = this.pointer ?? { x: SCREEN_W / 2, y: SCREEN_H / 2 };
    const t = this.now / 1000;
    const want = { x: at.x + Math.sin(t * 1.3) * 16 + Math.sin(t * 5.1) * 3, y: at.y + Math.cos(t * 1.7) * 12 };
    this.pointer = { x: p.x + (want.x - p.x) * 0.025, y: p.y + (want.y - p.y) * 0.025 };
  }

  /** Two-handed mouse grip. Full sentences. Correct punctuation, mostly. */
  private typeLikeMum(): void {
    if (this.now < this.mumTypesAt) return;
    const line = this.lastWords ? LAST_WORDS[this.mumTyped++] : MUM_ONLINE[this.mumTyped++ % MUM_ONLINE.length];
    if (!line) return;
    this.mumTypesAt = this.now + (this.lastWords ? 1750 : line.who === 'mum' ? 1900 : 3300);
    this.say(line.text, C.blue, line.who === 'mum' ? 'MikeTheMan91' : line.who);
    const ghost = this.crowd.ghosts.find((g) => g.name === line.who);
    if (ghost) this.crowd.sayAs(ghost, line.text, this.now);
    else if (line.who === 'mum') this.spoke = { said: dress(line.text), at: this.now };
  }

  /** One more thing, and then she is coming off. */
  wrapUp(): void {
    this.lastWords = true;
    this.mumTyped = 0;
    this.mumTypesAt = this.now + 900;
  }

  private flush(): void {
    const events = this.sim.drainEvents();
    if (events.length === 0) return;
    for (const e of events) this.narrate(e);
    for (const skill of SKILL_NAMES) {
      const gained = this.sim.player.skills[skill] - this.lastXp[skill];
      if (gained > 0) this.xpDrops.push({ skill, amount: gained, at: this.now + this.xpDrops.length * 60 });
      this.lastXp[skill] = this.sim.player.skills[skill];
    }
    this.onEvents?.(events);
  }

  private narrate(e: SimEvent): void {
    switch (e.type) {
      case 'playerSwing':
        this.splats.push({ target: e.goblinId, damage: e.damage, at: this.now });
        this.swingAt.set('player', this.now);
        break;
      case 'goblinSwing':
        this.splats.push({ target: 'player', damage: e.damage, at: this.now });
        this.swingAt.set(e.goblinId, this.now);
        break;
      case 'goblinDied':
        this.say(`The goblin drops ${e.coins}gp${e.streakBonus > 0 ? ` (streak bonus ${e.streakBonus})` : ''}.`);
        break;
      case 'playerDied':
        this.shopOpen = false;
        this.say(e.whileAway ? 'Oh dear, you are dead! You were not even here!' : 'Oh dear, you are dead!', '#8a1408');
        this.chime('lol', 0.5);
        break;
      case 'chop':
      case 'mine':
        this.swingAt.set('player', this.now);
        break;
      case 'log': this.say('You get some logs.'); break;
      case 'flax': this.say('You pick some flax. The crowd is silent.'); break;
      case 'ore': this.say(e.star ? 'You manage to mine some star ore!' : 'You manage to mine some copper.'); break;
      case 'eat': this.say('You eat it. Your wounds politely close.'); break;
      case 'trade': this.say(`Sold ${e.sold} x ${ITEM_NAMES[e.item].toLowerCase()} for ${e.gained}gp.`); break;
      case 'openTrade': this.shopOpen = this.pointer !== null; this.menu = null; this.onSound?.('open'); break;
      case 'invFull':
        if (!PACK_FULL.includes(this.chat.at(-1)?.text ?? '')) this.say(PACK_FULL[this.fullUp++ % PACK_FULL.length]!);
        break;
      case 'objectiveHit': this.say('MAX CASH STACK. There is no more gold. You have the gold.', '#8a1408'); break;
      case 'allSkills99': this.say('Level 99 in everything. Mum will want to know why not 100.', '#8a1408'); break;
      case 'levelUp':
        this.say(`Congratulations! You just advanced a ${SKILL_LABELS[e.skill]} level. (${e.level})`, '#0a4a9a');
        this.levelFlash = this.now;
        this.chime('gz', 0.8);
        break;
      case 'questProgress': break;
      case 'questReady': this.say('Contract complete. Wyn will pretend to be impressed.', '#0a4a9a'); break;
      case 'questComplete': this.say(`Wyn pays you ${e.reward}gp and says "adequate".`, '#0a4a9a'); break;
      case 'questAssigned': this.say(`New contract: ${this.sim.questLabel()}.`); break;
      case 'fishCaught': this.say('You catch a shrimp. It seems disappointed.'); break;
      case 'shrimpCooked': this.say('You roast a shrimp. Mum has never seen you do this.'); break;
      case 'shrimpBurnt': this.say('You burn the shrimp. Mum has never been more like you.'); break;
      case 'levelTooLow': this.say(`You need a ${SKILL_LABELS[e.skill]} level of ${e.need} to do that.`); break;
      case 'tooPoor': this.say(`That costs ${e.need}gp. You do not have ${e.need}gp.`); break;
      case 'tollPaid': this.say(`You pay the troll ${e.cost}gp. He gives you a receipt.`); break;
      case 'gravestoneCreated': this.say(`Your ${e.itemCount} items are in a gravestone where you fell.`); break;
      case 'gravestoneReclaimed': this.say(`You reclaim ${e.itemCount} items from yourself.`); break;
      case 'gravestoneLost': this.say('Your gravestone crumbles. Someone is wearing your logs.'); break;
      case 'dropped': this.say(`You drop the ${ITEM_NAMES[e.item].toLowerCase()}. ${e.item === 'shrimpBurnt' ? 'The ground looks away.' : 'Nobody saw.'}`); break;
      case 'breadBought': this.say('You buy bread. There is bread downstairs. It is free.'); break;
      case 'loggedOut':
        // Nothing on that list is any of his business until Linda has finished.
        this.menu = null;
        this.shopOpen = false;
        this.say('You have been disconnected.', '#8a1408');
        break;
      case 'loggedIn': this.say('Reconnected. Nobody noticed you were gone. Steve noticed.', C.cyan); break;
      case 'worldEvent': this.say(EVENT_COPY[e.kind].start, '#8a1408'); break;
      case 'worldEventEnded': {
        const copy = e.claimed ? EVENT_COPY[e.kind].done : EVENT_COPY[e.kind].missed;
        if (copy) this.say(copy, '#8a1408');
        break;
      }
      case 'gearBought':
        this.say(`You buy the ${gearById(e.gear).name}. ${gearById(e.gear).examine}`, '#0a4a9a');
        this.levelFlash = this.now;
        this.chime('ooh nice', 1);
        break;
      case 'milestone': {
        const text = milestoneText(e.id, this.sim.goal);
        if (text) this.say(text, '#0a4a9a');
        break;
      }
    }
  }

  private chime(text: string, odds: number): void {
    if (hash(Math.floor(this.now), 1, 77) > odds) return;
    const line = this.crowd.react(text, this.now);
    if (line) this.say(line.text, C.blue, line.name);
  }

  private trackEveryone(): void {
    const seen = (id: string, pos: Point): void => {
      const t = this.tracked.get(id);
      if (!t) {
        this.tracked.set(id, { from: { ...pos }, to: { ...pos }, facing: 'down', movedAt: -Infinity });
        return;
      }
      const dx = pos.x - t.to.x;
      const dy = pos.y - t.to.y;
      const jumped = Math.abs(dx) + Math.abs(dy) > 2;
      t.from = jumped ? { ...pos } : { ...t.to };
      t.to = { ...pos };
      if ((dx !== 0 || dy !== 0) && !jumped) {
        t.facing = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        t.movedAt = this.lastTickAt;
      }
    };
    seen('player', this.sim.player.pos);
    for (const g of this.sim.goblins) seen(g.id, g.pos);
    for (const g of this.crowd.ghosts) seen(g.id, g.pos);
    const player = this.tracked.get('player');
    const target = this.workTarget();
    if (player && target && this.sim.player.path.length === 0) {
      const dx = target.x - this.sim.player.pos.x;
      const dy = target.y - this.sim.player.pos.y;
      if (dx !== 0 || dy !== 0) player.facing = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    }
  }

  private workTarget(): Point | null {
    const intent = this.sim.player.intent;
    if (!intent) return null;
    switch (intent.kind) {
      case 'attack': return this.sim.goblinById(intent.goblinId)?.pos ?? null;
      case 'chop': return this.sim.treeById(intent.treeId)?.pos ?? null;
      case 'mine': return this.sim.rockById(intent.rockId)?.pos ?? null;
      case 'pick':
      case 'fish': return intent.pos;
      default: return null;
    }
  }

  private place(id: string, pos: Point): { x: number; y: number; moving: boolean; facing: Facing } {
    const t = this.tracked.get(id);
    if (!t) return { x: pos.x * TILE_PX, y: pos.y * TILE_PX, moving: false, facing: 'down' };
    const k = Math.min(1, Math.max(0, (this.now - this.lastTickAt) / (TICK_MS / this.speed)));
    return {
      x: (t.from.x + (t.to.x - t.from.x) * k) * TILE_PX,
      y: (t.from.y + (t.to.y - t.from.y) * k) * TILE_PX,
      moving: t.from.x !== t.to.x || t.from.y !== t.to.y,
      facing: t.facing,
    };
  }

  // ----- the mouse ----------------------------------------------------------------

  movePointer(x: number, y: number): void {
    this.pointer = { x, y };
    const m = this.menu;
    if (m) {
      m.hover = menuRowAt(m.rect, x, y);
      const far = x < m.rect.x - 12 || x > m.rect.x + m.rect.w + 12 || y < m.rect.y - 12 || y > m.rect.y + m.rect.h + 12;
      if (far) this.menu = null;
    }
    if (this.dialogue) this.dialogue.hover = dialogueOptionAt(CHAT, this.dialogue, x, y);
  }

  /** There is a menu up. */
  get choosing(): boolean {
    return this.menu !== null;
  }

  /** How far off a thing somebody can be and still obviously mean it. */
  private get give(): number {
    return this.fat ? 12 : 0;
  }

  /** The tile he is pointing at or, with a finger, whatever is worth pointing at nearby. */
  private aim({ x, y }: { x: number; y: number }): Point {
    const here = this.tileAt(x, y);
    if (!this.fat) return here;
    const dull = (t: Point): boolean => (this.sim.defaultOptionAt(t.x, t.y)?.act.kind ?? 'walk') === 'walk' && !this.strangers(t).length;
    const r = this.give;
    const near = [[0, 0], [0, r], [0, -r], [r, 0], [-r, 0]] as const;
    return near.map(([dx, dy]) => this.tileAt(x + dx, y + dy)).find((t) => !dull(t)) ?? here;
  }

  press(button: 'left' | 'right'): void {
    const p = this.pointer;
    if (!p || this.homework !== null) return;
    if (this.dialogue) {
      const option = dialogueOptionAt(CHAT, this.dialogue, p.x, p.y);
      if (option >= 0) {
        this.onReply?.(option + 1);
        return;
      }
      // Click here to continue.
      if (inside(CHAT, p.x, p.y)) {
        this.onReply?.(0);
        return;
      }
    }
    if (this.screen === 'login') {
      if (inside(grown(LOGIN_BUTTON, this.give), p.x, p.y)) this.onLogin?.();
      return;
    }
    if (this.screen !== 'game') return;
    if (this.menu) {
      const chosen = button === 'left' ? this.menu.options[this.menu.hover] : undefined;
      this.menu = null;
      if (chosen) {
        chosen.run();
        return;
      }
      if (button === 'left') return;
    }
    if (inside(CHAT, p.x, p.y)) {
      this.talk();
      this.onSound?.('click');
      return;
    }
    // He can stop talking whenever he likes, unless he is halfway through a word.
    if (!this.draft) this.typing = false;
    if (inside(SIDE, p.x, p.y)) {
      this.pressSide(p.x, p.y, button);
      return;
    }
    if (!inside(VIEW, p.x, p.y) || !this.sim.connected || this.sim.isLoggedOut) return;
    if (this.shopOpen) {
      this.pressShop(p.x, p.y);
      return;
    }
    const tile = this.aim(p);
    if (button === 'right') {
      this.onSound?.('click');
      this.openMenu(p.x, p.y, this.deedsAt(tile));
      return;
    }
    const friend = this.friendAt(tile);
    const option = this.sim.defaultOptionAt(tile.x, tile.y);
    if (friend && (option?.act.kind ?? 'walk') === 'walk') friend.poke!();
    else if (option) this.choose(option);
    else {
      const examine = this.sim.optionsAt(tile.x, tile.y).find((o) => o.act.kind === 'examine');
      if (examine) this.choose(examine);
    }
  }

  private friendAt(tile: Point): Ghost | undefined {
    return this.crowd.ghosts.find((g) => g.poke && g.pos.x === tile.x && g.pos.y === tile.y);
  }

  /** Everything on offer at a tile, best idea first, other people included. */
  private deedsAt(tile: Point): Deed[] {
    const deeds = this.sim.optionsAt(tile.x, tile.y).map((o): Deed => ({
      label: o.label, tone: o.npc && 'npc', level: o.level ? { is: o.level, you: this.combatLevel } : undefined, run: () => this.choose(o),
    }));
    const people = this.strangers(tile);
    if (people.length) deeds.splice(-2, 0, ...people);
    // A friend is worth more than the grass they are standing on.
    if (this.friendAt(tile) && (this.sim.defaultOptionAt(tile.x, tile.y)?.act.kind ?? 'walk') === 'walk') deeds.sort((a, b) => Number(b.label.startsWith('Talk-to')) - Number(a.label.startsWith('Talk-to')));
    return deeds;
  }

  private choose(option: MenuOption): void {
    if (option.act.kind === 'none') return;
    if (option.act.kind === 'talk') {
      this.wyn = { said: dress(WYN_SAYS[this.wynSaid++ % WYN_SAYS.length]!), at: this.now };
      this.say(this.wyn.said.text, C.blue, 'Trader Wyn');
      this.onSound?.('click');
      return;
    }
    if (option.act.kind === 'examine') {
      this.say(option.act.text);
      this.onSound?.('click');
      return;
    }
    this.following = null;
    const p = this.pointer;
    if (p) this.marker = { x: p.x + this.cam.x, y: p.y + this.cam.y, at: this.now, red: option.act.kind === 'intent' };
    this.sim.invoke(option);
    this.onSound?.('confirm');
  }

  private openMenu(x: number, y: number, options: Deed[], title = 'Choose Option'): void {
    this.menu = { title, options, hover: -1, rect: optionMenuRect(options, title, x, y, SCREEN_W, SCREEN_H) };
  }

  /** The quickest way across Mudwick is to point at where you would rather be. */
  private pressMap(x: number, y: number): void {
    const me = this.place('player', this.sim.player.pos);
    const to = { x: Math.floor((me.x + 12) / TILE_PX + (x - MAP_C.x) / MAP_K), y: Math.floor((me.y + 12) / TILE_PX + (y - MAP_C.y) / MAP_K) };
    const spot = this.sim.walkable(to.x, to.y) && bfsPath(this.sim.player.pos, to, this.sim.walkable) ? to : nearestApproach(this.sim.player.pos, to, this.sim.walkable);
    if (!spot || !this.sim.connected) {
      this.onSound?.('deny');
      return;
    }
    this.following = null;
    this.sim.commandWalk(spot);
    this.onSound?.('confirm');
  }

  private pressSide(x: number, y: number, button: 'left' | 'right'): void {
    if (Math.hypot(x - MAP_C.x, y - MAP_C.y) < MAP_R) {
      this.pressMap(x, y);
      return;
    }
    if (y >= TABS_Y - this.give && y < TABS_Y + 20 + this.give / 3) {
      const i = Math.floor((x - PANEL.x) / (PANEL.w / TABS.length));
      const tab = TABS[i];
      if (tab) {
        this.tab = tab.id;
        this.onSound?.('click');
      }
      return;
    }
    if (this.tab === 'orders') {
      ORDERS.forEach((o, i) => {
        if (inside(this.orderRect(i), x, y)) {
          this.sim.awayPlan = { ...this.sim.awayPlan, [o.key]: !this.sim.awayPlan[o.key] };
          this.onSound?.('confirm');
        }
      });
      return;
    }
    if (this.tab === 'pack') {
      const slot = this.slotAt(x, y);
      const item = slot === null ? undefined : this.packStacks()[slot];
      if (!item) return;
      const edible = item.kind === 'bread' || item.kind === 'shrimpCooked';
      const eat: Deed = { label: `Eat ${ITEM_NAMES[item.kind]}`, tone: 'item', run: () => this.eat(item.kind) };
      const look: Deed = { label: `Examine ${ITEM_NAMES[item.kind]}`, tone: 'item', run: () => this.say(ITEM_EXAMINE[item.kind]) };
      const drop: Deed = { label: `Drop ${ITEM_NAMES[item.kind]}`, tone: 'item', run: () => {
        this.sim.drop(item.kind);
        this.flush();
      } };
      if (button === 'right') this.openMenu(x, y, [...(edible ? [eat] : []), drop, look, { label: 'Cancel', run: () => undefined }]);
      else (edible ? eat : look).run();
      this.onSound?.('click');
    }
  }

  private eat(kind: ItemKind): void {
    if (this.sim.player.hp >= this.sim.player.maxHp) this.say("You're full. Say that downstairs and see what happens.");
    else if (this.sim.eatFromInventory(kind)) this.flush();
  }

  private pressShop(x: number, y: number): void {
    const close: Rect = { x: SHOP.x + SHOP.w - 20, y: SHOP.y + 4, w: 16, h: 14 };
    if (!inside(SHOP, x, y) || inside(grown(close, this.give), x, y)) {
      this.shopOpen = false;
      this.onSound?.('click');
      return;
    }
    const row = this.shopRows.find((r) => inside(r.rect, x, y)) ?? this.shopRows.find((r) => inside(grown(r.rect, this.give), x, y));
    if (!row) return;
    if (row.disabled) {
      this.onSound?.('deny');
      return;
    }
    row.run();
    this.onSound?.('confirm');
    this.flush();
  }

  tileAt(x: number, y: number): Point {
    return { x: Math.floor((x - VIEW.x + this.cam.x) / TILE_PX), y: Math.floor((y - VIEW.y + this.cam.y) / TILE_PX) };
  }

  /** Where a tile currently is on the canvas. For tests, and for nosy bedrooms. */
  tileToCanvas(p: Point): { x: number; y: number } {
    return { x: (p.x + 0.5) * TILE_PX - this.cam.x + VIEW.x, y: (p.y + 0.5) * TILE_PX - this.cam.y + VIEW.y };
  }

  // ----- drawing ------------------------------------------------------------------

  render(): void {
    const { ctx } = this;
    ctx.globalAlpha = 1;
    if (this.homework !== null) {
      drawHomework(ctx, this.now, this.homework);
      this.drawCursor();
      return;
    }
    if (this.screen !== 'game') {
      drawLogin(ctx, this.now, {
        phase: this.screen === 'login' ? 'welcome' : 'connecting', progress: this.connectProgress, pointer: this.pointer, subtitle: this.loginSubtitle,
      });
      this.drawCursor();
      return;
    }
    this.terrain ??= paintTerrain();
    ctx.fillStyle = '#2c251a';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    this.drawWorld();
    this.drawSide();
    this.drawChat();
    if (this.tip && !this.menu) drawTip(ctx, this.tip.lines, this.tip.x, this.tip.y, SCREEN_W, SCREEN_H);
    this.tip = null;
    bevel(ctx, { x: VIEW.x - 1, y: VIEW.y - 1, w: VIEW.w + 2, h: VIEW.h + 2 }, '#17110a', '#6b5f4a');
    if (this.menu) drawOptionMenu(ctx, this.menu.rect, this.menu.title, this.menu.options, this.menu.hover);
    this.drawCursor();
  }

  private drawCursor(): void {
    if (this.pointer) this.ctx.drawImage(cursorSprite(), Math.round(this.pointer.x), Math.round(this.pointer.y));
  }

  private drawWorld(): void {
    const { ctx, sim } = this;
    const me = this.place('player', sim.player.pos);
    this.cam.x = Math.round(Math.max(0, Math.min(MAP_W * TILE_PX - VIEW.w, me.x + 12 - VIEW.w / 2)));
    this.cam.y = Math.round(Math.max(0, Math.min(MAP_H * TILE_PX - VIEW.h, me.y + 12 - VIEW.h / 2)));
    ctx.save();
    ctx.beginPath();
    ctx.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    ctx.clip();
    ctx.translate(VIEW.x, VIEW.y);
    ctx.drawImage(this.terrain!, this.cam.x, this.cam.y, VIEW.w, VIEW.h, 0, 0, VIEW.w, VIEW.h);
    drawWaterGlints(ctx, this.cam.x, this.cam.y, VIEW.w, VIEW.h, this.now);
    ctx.translate(-this.cam.x, -this.cam.y);
    this.drawMarkers();

    const queue: { y: number; draw: () => void }[] = [];
    const put = (id: SceneryId, tx: number, ty: number, variant = 0, lift = 0): void => {
      const s = scenery(id, variant);
      queue.push({ y: (ty + 1) * TILE_PX - 4 + lift, draw: () => ctx.drawImage(s.image, tx * TILE_PX + s.ox, ty * TILE_PX + s.oy) });
    };
    const x0 = Math.floor(this.cam.x / TILE_PX) - 2;
    const y0 = Math.floor(this.cam.y / TILE_PX) - 1;
    for (let ty = y0; ty < y0 + 15; ty++) {
      for (let tx = x0; tx < x0 + 20; tx++) {
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
        const c = tileChar(tx, ty);
        const v = Math.floor(hash(tx, ty, 13) * 4);
        if (c === '#') put('pine', tx, ty, v);
        else if (c === 'f') put('flax', tx, ty, v);
        else if (c === 'c') put('campfire', tx, ty, Math.floor(this.now / 130) % 4);
        else if (c === 'Y') put('stall', tx, ty, 0, 2);
        else if (c === 'W') put('well', tx, ty);
        else if (c === 's' || c === 'l') put('sign', tx, ty, 0, -8);
        else if (c === '+') put('gateway', tx, ty, 0, -14);
        else if (c === 'B') put('bridge', tx, ty, 0, -20);
        else if (c === 'F') put(tileChar(tx - 1, ty) === 'F' || tileChar(tx + 1, ty) === 'F' ? 'fenceH' : 'fenceV', tx, ty);
        else if (c === 'b') queue.push({ y: ty * TILE_PX + 20, draw: () => {
          ctx.fillStyle = '#5a3a1c';
          ctx.fillRect(tx * TILE_PX + 1, ty * TILE_PX + 8, 22, 13);
          ctx.fillStyle = '#94683a';
          ctx.fillRect(tx * TILE_PX + 1, ty * TILE_PX + 5, 22, 8);
          ctx.drawImage(icon('bread'), tx * TILE_PX + 3, ty * TILE_PX - 2);
        } });
        else if (c === 'p') queue.push({ y: ty * TILE_PX, draw: () => {
          const k = (this.now / 900) % 1;
          ctx.strokeStyle = `rgba(200,230,250,${0.8 - k * 0.8})`;
          ctx.beginPath();
          ctx.ellipse(tx * TILE_PX + 12, ty * TILE_PX + 12, 3 + k * 8, 2 + k * 5, 0, 0, Math.PI * 2);
          ctx.stroke();
        } });
        else if (c === 'H' && tileChar(tx - 1, ty) !== 'H' && tileChar(tx, ty - 1) !== 'H') {
          let w = 1;
          let h = 1;
          while (tileChar(tx + w, ty) === 'H') w++;
          while (tileChar(tx, ty + h) === 'H') h++;
          const image = house(w, h, tx + ty);
          queue.push({ y: (ty + h) * TILE_PX - 2, draw: () => ctx.drawImage(image, tx * TILE_PX - 4, ty * TILE_PX - 26) });
        } else if (c === 'H') {
          // Off-screen corner: find the top-left and draw the house once.
          let lx = tx;
          let ly = ty;
          while (tileChar(lx - 1, ly) === 'H') lx--;
          while (tileChar(lx, ly - 1) === 'H') ly--;
          if ((lx >= x0 && ly >= y0) || tx !== Math.max(lx, x0) || ty !== Math.max(ly, y0)) continue;
          let w = 1;
          let h = 1;
          while (tileChar(lx + w, ly) === 'H') w++;
          while (tileChar(lx, ly + h) === 'H') h++;
          const image = house(w, h, lx + ly);
          queue.push({ y: (ly + h) * TILE_PX - 2, draw: () => ctx.drawImage(image, lx * TILE_PX - 4, ly * TILE_PX - 26) });
        }
      }
    }
    for (const t of sim.trees) put(t.chopped ? 'stump' : t.kind === 'oak' ? 'oak' : 'tree', t.pos.x, t.pos.y, (t.pos.x + t.pos.y) % 3);
    const star = sim.worldEvent?.kind === 'stardust';
    for (const r of sim.rocks) {
      put(r.depleted ? 'rockEmpty' : star ? 'rockStar' : 'rock', r.pos.x, r.pos.y, 0);
      if (star && !r.depleted && (this.now / 240 + r.pos.x * 1.7) % 3 < 0.6) {
        queue.push({ y: 9999, draw: () => {
          ctx.fillStyle = '#ffffff';
          const sx = r.pos.x * TILE_PX + 6 + ((r.pos.y * 7) % 11);
          const sy = r.pos.y * TILE_PX + 4;
          ctx.fillRect(sx - 2, sy, 5, 1);
          ctx.fillRect(sx, sy - 2, 1, 5);
        } });
      }
    }
    if (sim.gravestone) put('grave', sim.gravestone.pos.x, sim.gravestone.pos.y);

    queue.push({ y: TRADER_TILE.y * TILE_PX + 14, draw: () =>
      ctx.drawImage(person(WYN_OUTFIT, 'down', 0, 'none', 0), TRADER_TILE.x * TILE_PX - 5, TRADER_TILE.y * TILE_PX - 16) });
    for (const g of this.crowd.ghosts) this.queuePerson(queue, g.id, g.pos, g.outfit, g.tool, g.busy ?? (g.path.length === 0 && g.tool !== 'none' && g.tool !== 'sword'));
    for (const g of sim.goblins) {
      if (g.alive) this.queuePerson(queue, g.id, g.pos, GOBLIN_OUTFITS[g.tier], g.tier === 'hobgoblin' ? 'sword' : 'none', false);
    }
    if (!sim.isLoggedOut) {
      const intent = sim.player.intent?.kind;
      const tool: Tool = intent === 'chop' ? 'axe' : intent === 'mine' ? 'pick' : intent === 'fish' ? 'rod' : 'sword';
      this.queuePerson(queue, 'player', sim.player.pos, { ...PLAYER_OUTFIT, gear: [...sim.gear] }, tool, false);
    }
    queue.sort((a, b) => a.y - b.y);
    for (const q of queue) q.draw();
    if (!this.posing) this.drawOverheads();
    ctx.restore();

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${this.flash})`;
      ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    }
    this.drawEventBanner();
    this.drawXpDrops();
    this.drawActionText();
    if (!sim.connected) drawDisconnected(ctx, VIEW, this.now);
    else if (this.shopOpen) this.drawShop();
  }

  private queuePerson(queue: { y: number; draw: () => void }[], id: string, pos: Point, outfit: Outfit, tool: Tool, busy: boolean): void {
    const at = this.place(id, pos);
    const frame = at.moving ? Math.floor(this.now / 110) % 4 : 0;
    const since = this.now - (this.swingAt.get(id) ?? -Infinity);
    const swing = since < 260 || (busy && this.now % 1200 < 260) ? 1 : 0;
    queue.push({ y: at.y + 20, draw: () => {
      const { ctx } = this;
      ctx.fillStyle = 'rgba(12,16,4,0.3)';
      ctx.beginPath();
      ctx.ellipse(at.x + 12, at.y + 20, 8, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(person(outfit, at.facing, frame, tool, swing), Math.round(at.x) + 12 - PERSON_W / 2, Math.round(at.y) + 21 - PERSON_H + 2);
    } });
  }

  private drawMarkers(): void {
    const { ctx } = this;
    const m = this.marker;
    if (m) {
      const k = (this.now - m.at) / CROSS_MS;
      if (k >= 1) this.marker = null;
      else {
        drawCross(ctx, m.x - VIEW.x, m.y - VIEW.y, k, m.red);
      }
    }
    const p = this.pointer;
    if (p && inside(VIEW, p.x, p.y) && !this.shopOpen && !this.menu) {
      const t = this.tileAt(p.x, p.y);
      ctx.strokeStyle = 'rgba(255,255,160,0.35)';
      ctx.strokeRect(t.x * TILE_PX + 0.5, t.y * TILE_PX + 0.5, TILE_PX - 1, TILE_PX - 1);
    }
  }

  private drawOverheads(): void {
    const { ctx, sim } = this;
    this.words = [];
    const bar = (id: string, pos: Point, hp: number, max: number): void => {
      const at = this.place(id, pos);
      ctx.fillStyle = '#c81e14';
      ctx.fillRect(Math.round(at.x) - 1, Math.round(at.y) - 16, 26, 4);
      ctx.fillStyle = '#28c828';
      ctx.fillRect(Math.round(at.x) - 1, Math.round(at.y) - 16, Math.round((26 * Math.max(0, hp)) / max), 4);
    };
    const maxHp = { goblin: 3, hobgoblin: 5, foreman: 9 } as const;
    for (const g of sim.goblins) if (g.alive && g.aggro) bar(g.id, g.pos, g.hp, maxHp[g.tier]);
    for (const g of this.crowd.ghosts) if (g.health && g.health.is < g.health.of) bar(g.id, g.pos, g.health.is, g.health.of);
    if (this.inCombat || sim.player.hp < sim.player.maxHp) bar('player', sim.player.pos, sim.player.hp, sim.player.maxHp);

    this.splats = this.splats.filter((s) => this.now - s.at < 750);
    for (const s of this.splats) {
      const pos = s.target === 'player' ? sim.player.pos : (sim.goblinById(s.target) ?? this.crowd.ghosts.find((g) => g.id === s.target))?.pos;
      if (!pos) continue;
      const at = this.place(s.target, pos);
      const cx = Math.round(at.x) + 12;
      const cy = Math.round(at.y) + 6;
      ctx.fillStyle = s.damage > 0 ? '#b01810' : '#2a4fc0';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillRect(Math.round(cx + Math.cos(a) * 7) - 1, Math.round(cy + Math.sin(a) * 7) - 1, 3, 3);
      }
      ctx.beginPath();
      ctx.arc(cx + 0.5, cy + 0.5, 7, 0, Math.PI * 2);
      ctx.fill();
      drawText(ctx, String(s.damage), cx + 1, cy - 3, { align: 'center' });
    }
    for (const g of this.crowd.ghosts) {
      if (g.wanted && !g.say) {
        // The big yellow arrow. It has never once been wrong.
        const at = this.place(g.id, g.pos);
        const x = Math.round(at.x) + 12;
        const y = Math.round(at.y) - 32 + Math.round(Math.sin(this.now / 160) * 3);
        for (const [dx, c] of [[1, '#17110a'], [0, '#ffd92a']] as const) {
          ctx.fillStyle = c;
          ctx.fillRect(x - 2 + dx, y - 8 + dx, 5, 7);
          for (let i = 0; i < 6; i++) ctx.fillRect(x - 5 + i + dx, y - 1 + i + dx, 11 - i * 2, 1);
        }
      }
      if (!g.say) continue;
      const at = this.place(g.id, g.pos);
      this.drawSaid(g.say, at.x + 12, at.y - 24, g.sayUntil - this.now);
    }
    const overhead = (s: { said: Said; at: number } | null, x: number, y: number): void => {
      if (s && this.now - s.at < 3600) this.drawSaid(s.said, x, y, 3600 - (this.now - s.at));
    };
    overhead(this.wyn, TRADER_TILE.x * TILE_PX + 12, TRADER_TILE.y * TILE_PX - 26);
    const me = this.place('player', sim.player.pos);
    overhead(this.spoke, me.x + 12, me.y - 24);
    if (this.now - this.levelFlash < 2600) {
      const at = this.place('player', sim.player.pos);
      const k = (this.now - this.levelFlash) / 2600;
      for (let i = 0; i < 22; i++) {
        const a = hash(i, 3, 88) * Math.PI * 2;
        const d = 8 + k * (14 + hash(i, 4, 88) * 26);
        ctx.fillStyle = ['#ffe93a', '#ff5a3a', '#4ce0ff', '#ffffff'][i % 4]!;
        ctx.globalAlpha = 1 - k;
        ctx.fillRect(Math.round(at.x + 12 + Math.cos(a) * d), Math.round(at.y - 22 + Math.sin(a) * d * 0.7 + k * k * 34), 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  /** Words over a head, in whatever they were told to wear. */
  private drawSaid(said: Said, x: number, y: number, left: number): void {
    const { ctx, now, cam } = this;
    const { text, motion } = said;
    const w = textWidth(text);
    if (x < cam.x - 12 || x > cam.x + VIEW.w + 12) return;
    // Nobody talks over anybody, and nobody trails off the edge of the glass.
    const half = Math.min(w, motion === 'scroll' ? 100 : w) / 2 + 3;
    x = Math.max(cam.x + half, Math.min(cam.x + VIEW.w - half, x));
    while (this.words.some((b) => Math.abs(b.x - x) < b.half + half && Math.abs(b.y - y) < 11)) y -= 1;
    this.words.push({ x, y, half });
    const color = said.blink && Math.floor(now / 300) % 2 ? said.blink : said.color;
    if (motion === 'none') {
      drawText(ctx, text, x, y, { align: 'center', color });
      return;
    }
    if (motion === 'scroll') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 50, y - 2, 100, 14);
      ctx.clip();
      drawText(ctx, text, x + 50 - (1 - left / 3600) * (w + 100), y, { color });
      ctx.restore();
      return;
    }
    let cx = Math.round(x - w / 2);
    [...text].forEach((c, i) => {
      const dy = motion === 'wave' ? Math.sin(now / 130 - i * 0.7) * 3 : left > 2400 ? Math.sin(now / 24 + i * 9) * 2.4 : 0;
      drawText(ctx, c, cx, y + dy, { color });
      cx += textWidth(c) + 1;
    });
  }

  private drawEventBanner(): void {
    const ev = this.sim.worldEvent;
    if (!ev || !this.sim.connected) return;
    const left = Math.max(0, Math.ceil(((ev.endsAtTick - this.sim.tick) * TICK_MS) / 1000));
    const text = `${EVENT_COPY[ev.kind].banner}  0:${String(left).padStart(2, '0')}`;
    const w = textWidth(text) + 20;
    const r: Rect = { x: VIEW.x + VIEW.w / 2 - w / 2, y: VIEW.y + 18, w, h: 17 };
    this.ctx.fillStyle = Math.floor(this.now / 300) % 2 ? 'rgba(122,30,14,0.92)' : 'rgba(92,20,8,0.92)';
    this.ctx.fillRect(r.x, r.y, r.w, r.h);
    bevel(this.ctx, r, '#e8b23c', '#5a300c');
    drawText(this.ctx, text, VIEW.x + VIEW.w / 2, r.y + 5, { align: 'center', color: C.yellow });
  }

  private drawXpDrops(): void {
    this.xpDrops = this.xpDrops.filter((d) => this.now - d.at < 1700);
    for (const d of this.xpDrops) {
      const k = (this.now - d.at) / 1700;
      if (k < 0) continue;
      const y = VIEW.y + 96 - k * 62;
      this.ctx.globalAlpha = Math.min(1, (1 - k) * 3);
      const label = `+${d.amount}`;
      drawText(this.ctx, label, VIEW.x + VIEW.w - 8, y, { align: 'right', color: '#ffffff' });
      this.ctx.drawImage(icon(d.skill), VIEW.x + VIEW.w - 30 - textWidth(label), y - 6);
      this.ctx.globalAlpha = 1;
    }
  }

  private drawActionText(): void {
    const shade = 'rgba(18,12,6,0.45)';
    if (this.paper) {
      drawActionLabel(this.ctx, { label: this.paper }, 1, VIEW.x + 6, VIEW.y + 6, shade);
      return;
    }
    const p = this.pointer;
    if (!p || !inside(VIEW, p.x, p.y) || this.shopOpen || this.menu || !this.sim.connected) return;
    const t = this.tileAt(p.x, p.y);
    const deeds = this.deedsAt(t);
    if (deeds[0]) drawActionLabel(this.ctx, deeds[0], deeds.length - 2, VIEW.x + 6, VIEW.y + 6, shade);
  }

  private drawChat(): void {
    const { ctx } = this;
    if (this.dialogue) {
      drawDialogue(ctx, CHAT, this.dialogue);
      // Whatever she is saying, he was halfway through saying something else.
      if (this.typing) {
        const strip: Rect = { x: CHAT.x, y: CHAT.y - 19, w: CHAT.w, h: 17 };
        parchmentPanel(ctx, strip);
        this.drawPrompt(strip.x + 8, strip.y + 5);
      }
      return;
    }
    parchmentPanel(ctx, CHAT);
    const lines: { who?: string; text: string; color: string }[] = [];
    for (let i = this.chat.length - 1; i >= 0 && lines.length < 7; i--) {
      const c = this.chat[i]!;
      const prefix = c.who ? `${c.who}: ` : '';
      const wrapped = wrapText(prefix + c.text, CHAT.w - 18);
      for (let j = wrapped.length - 1; j >= 0 && lines.length < 7; j--) {
        const text = wrapped[j]!;
        lines.push(j === 0 && c.who ? { who: prefix, text: text.slice(prefix.length), color: c.color } : { text, color: c.color });
      }
    }
    const onParchment = (color: string): string => (color === C.cyan ? '#0a6a7a' : color === C.yellow ? '#8a5a00' : color);
    lines.forEach((l, i) => {
      const y = CHAT.y + CHAT.h - 28 - i * LINE_HEIGHT;
      let x = CHAT.x + 8;
      if (l.who) {
        drawText(ctx, l.who, x, y, { color: C.ink, shadow: null });
        x += textWidth(l.who) + 1;
      }
      drawText(ctx, l.text, x, y, { color: onParchment(l.color), shadow: null });
    });
    ctx.fillStyle = '#8a744a';
    ctx.fillRect(CHAT.x + 6, CHAT.y + CHAT.h - 16, CHAT.w - 12, 1);
    this.drawPrompt(CHAT.x + 8, CHAT.y + CHAT.h - 12);
  }

  private drawPrompt(x: number, y: number): void {
    const { ctx } = this;
    drawText(ctx, 'MikeTheMan91:', x, y, { color: C.ink, shadow: null });
    const at = x + textWidth('MikeTheMan91: ') + 1;
    if (this.typing) drawText(ctx, `${this.draft}${Math.floor(this.now / 300) % 2 ? '*' : ''}`, at, y, { color: C.blue, shadow: null });
    else drawText(ctx, `${this.fat ? 'Tap here' : 'Press Enter'} to say something`, at, y, { color: '#675432', shadow: null });
  }

  private drawSide(): void {
    const { ctx, sim } = this;
    stonePanel(ctx, SIDE);
    this.drawMinimap();
    // hitpoints and coin orbs, stacked beside the map
    const orb = (y: number, fill: number, color: string, label: string, art: 'attack' | 'coins'): void => {
      const cx = SIDE.x + 19;
      ctx.fillStyle = '#17110a';
      ctx.beginPath();
      ctx.arc(cx, y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a7d68';
      ctx.beginPath();
      ctx.arc(cx, y, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#17110a';
      ctx.beginPath();
      ctx.arc(cx, y, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, y, 10.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = color;
      ctx.fillRect(cx - 11, y + 11 - Math.round(22 * fill), 22, 22);
      ctx.fillStyle = 'rgba(255,250,235,0.22)';
      ctx.beginPath();
      ctx.ellipse(cx - 3, y - 5, 6, 3.5, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (art === 'coins') ctx.drawImage(icon('coins'), cx - 9, y - 9);
      else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 4, y - 3, 3, 3);
        ctx.fillRect(cx + 1, y - 3, 3, 3);
        ctx.fillRect(cx - 4, y, 8, 2);
        ctx.fillRect(cx - 2, y + 2, 4, 2);
        ctx.fillRect(cx - 1, y + 4, 2, 1);
      }
      drawText(ctx, label, cx, y + 15, { align: 'center', color: fill < 0.35 && art === 'attack' ? C.red : '#e8dcc0' });
    };
    orb(SIDE.y + 20, sim.player.hp / sim.player.maxHp, '#b02018', `${sim.player.hp}/${sim.player.maxHp}`, 'attack');
    orb(SIDE.y + 66, 1, '#4a3a1a', formatGp(sim.player.coins), 'coins');

    // tonight's goal, and tonight's other goals
    const box: Rect = { x: SIDE.x + 4, y: SIDE.y + 112, w: SIDE.w - 8, h: 57 };
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    bevel(ctx, box, '#1c1710', '#6b5f4a');
    if (sim.goalGear) {
      const g = gearById(sim.goalGear);
      const owned = sim.gear.has(g.id);
      drawText(ctx, g.name, box.x + 5, box.y + 4, { color: owned ? C.green : C.orange });
      const f = owned ? 1 : Math.min(1, sim.player.coins / g.price);
      progressBar(ctx, { x: box.x + 5, y: box.y + 14, w: box.w - 10, h: 9 }, f, owned ? '#3f9a3a' : '#c8921e');
      drawText(ctx, owned ? 'Yours. Obviously.' : f >= 1 ? 'Go and see Wyn!' : `${formatGp(sim.player.coins)} / ${g.price}`, box.x + box.w / 2, box.y + 15, { align: 'center' });
    }
    if (this.company) {
      const { name, fill, text } = this.company;
      drawText(ctx, name, box.x + 5, box.y + 4, { color: C.cyan });
      progressBar(ctx, { x: box.x + 5, y: box.y + 14, w: box.w - 10, h: 9 }, fill, fill > 0.35 ? '#3f9a3a' : '#b02018');
      drawText(ctx, text, box.x + box.w / 2, box.y + 15, { align: 'center' });
    }
    // Rounded up, like every other promise in this house.
    const left = Math.max(0, Math.ceil(this.dinnerIn));
    const m = Math.floor(left / 60);
    const s = left % 60;
    const urgent = this.dinnerIn < 60;
    const flash = Math.floor(this.now / 400) % 2;
    const row = (y: number, what: string, howMuch: string, hot: string, cold = hot): void => {
      drawText(ctx, what, box.x + 5, box.y + y, { color: cold });
      drawText(ctx, howMuch, box.x + box.w - 5, box.y + y, { align: 'right', color: hot });
    };
    const quests = this.mumQuests;
    const q = quests.length ? quests[Math.floor(this.now / 2400) % quests.length]! : null;
    if (this.mumPlaying) {
      row(28, 'Bedtime', '-0:52', flash ? C.red : C.yellow, '#d8c8a0');
      row(41, 'Mike: In bed', '0/1', C.yellow);
    } else {
      row(28, this.overtime ? 'Extra time' : 'Dinner', `${m}:${String(s).padStart(2, '0')}`, urgent && flash ? C.red : C.yellow, '#d8c8a0');
      row(41, q ? this.company ? q.label : `Mum: ${q.label}` : 'Mum: nothing. Yet.', q ? `${q.done}/${q.total}` : '', q ? C.yellow : '#9a8f78');
    }

    const tw = PANEL.w / TABS.length;
    TABS.forEach((t, i) => {
      button(ctx, { x: Math.round(PANEL.x + i * tw), y: TABS_Y, w: Math.floor(tw) - 1, h: 20 }, t.label, { on: this.tab === t.id });
    });
    ctx.fillStyle = '#3e3529';
    ctx.fillRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    bevel(ctx, PANEL, '#1c1710', '#6b5f4a');
    if (this.tab === 'pack') this.drawPack();
    else if (this.tab === 'skills') this.drawSkills();
    else this.drawOrders();
  }

  private drawMinimap(): void {
    const { ctx, sim } = this;
    const k = MAP_K;
    if (!this.miniTerrain) {
      const [canvas, mini] = makeCanvas(MAP_W * k, MAP_H * k);
      mini.imageSmoothingEnabled = true;
      mini.drawImage(this.terrain!, 0, 0, MAP_W * k, MAP_H * k);
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
        const c = tileChar(x, y);
        const color = c === '#' ? '#1d3f1c' : c === 'T' || c === 'O' ? '#2a5c22' : c === 'H' ? '#b8a888' : c === 'F' ? '#d8c8a0' : c === 'R' ? '#c07a48' : null;
        if (!color) continue;
        mini.fillStyle = color;
        mini.fillRect(x * k + (c === 'T' ? 1 : 0), y * k, c === 'T' ? 3 : k, k);
      }
      this.miniTerrain = canvas;
    }
    const me = this.place('player', sim.player.pos);
    const ox = MAP_C.x - ((me.x + 12) / TILE_PX) * k;
    const oy = MAP_C.y - ((me.y + 12) / TILE_PX) * k;
    ctx.fillStyle = '#17110a';
    ctx.beginPath();
    ctx.arc(MAP_C.x, MAP_C.y, MAP_R + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a7d68';
    ctx.beginPath();
    ctx.arc(MAP_C.x, MAP_C.y, MAP_R + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(MAP_C.x, MAP_C.y, MAP_R, 0, Math.PI * 2);
    ctx.fillStyle = '#0c0a06';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(this.miniTerrain, Math.round(ox), Math.round(oy));
    const dot = (p: Point, color: string, r = 1): void => {
      const x = Math.round(ox + (p.x + 0.5) * k);
      const y = Math.round(oy + (p.y + 0.5) * k);
      ctx.fillStyle = '#000000';
      ctx.fillRect(x - r, y - r, r * 2 + 2, r * 2 + 2);
      ctx.fillStyle = color;
      ctx.fillRect(x - r, y - r, r * 2 + 1, r * 2 + 1);
    };
    for (const g of sim.goblins) if (g.alive) dot(g.pos, g.tier === 'foreman' ? C.orange : '#ffe93a');
    dot(TRADER_TILE, '#4ce0ff');
    for (const g of this.crowd.ghosts) if (!g.about) dot(g.pos, '#ffffff', 0);
      else if (!g.wanted || Math.floor(this.now / 250) % 2) dot(g.pos, C.cyan);
    if (sim.gravestone) dot(sim.gravestone.pos, C.red);
    const goal = sim.player.path[sim.player.path.length - 1];
    if (goal) {
      const x = Math.round(ox + (goal.x + 0.5) * k);
      const y = Math.round(oy + (goal.y + 0.5) * k);
      ctx.fillStyle = '#000000';
      ctx.fillRect(x, y - 8, 1, 9);
      ctx.fillStyle = C.red;
      ctx.fillRect(x + 1, y - 8, 5, 4);
    }
    dot(sim.player.pos, '#ffffff');
    const quarry = { x: 8, y: 25 };
    const flash = Math.floor(this.now / 250) % 2 === 0;
    const ev = sim.worldEvent?.kind;
    if (ev && flash) dot(ev === 'foreman' ? { x: 14, y: 10 } : ev === 'happyHour' ? TRADER_TILE : quarry, C.red, 2);
    for (const g of this.crowd.ghosts) {
      if (!g.wanted) continue;
      const arrow = mapArrow(ox + (g.pos.x + 0.5) * k - MAP_C.x, oy + (g.pos.y + 0.5) * k - MAP_C.y, MAP_R);
      if (!arrow) continue;
      ctx.save();
      ctx.translate(MAP_C.x + arrow.x, MAP_C.y + arrow.y);
      ctx.rotate(arrow.angle);
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 4);
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#17110a';
      ctx.stroke();
      ctx.fillStyle = '#ffd92a';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    if (ev) {
      // Point round the rim at whatever is currently unmissable.
      const target = ev === 'foreman' ? { x: 14, y: 10 } : ev === 'happyHour' ? TRADER_TILE : quarry;
      const a = Math.atan2(target.y - sim.player.pos.y, target.x - sim.player.pos.x);
      ctx.fillStyle = flash ? C.yellow : C.red;
      ctx.beginPath();
      ctx.arc(MAP_C.x + Math.cos(a) * MAP_R, MAP_C.y + Math.sin(a) * MAP_R, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Always points north, like every compass in 2004.
    const nx = MAP_C.x + 38, ny = MAP_C.y - 38;
    for (const [r, c] of [[9.5, '#17110a'], [8, '#8a7d68'], [7, '#342c22']] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(nx, ny, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c83424';
    ctx.fillRect(nx - 1, ny - 7, 2, 2);
    drawText(ctx, 'N', nx, ny - 3, { align: 'center', color: '#f4e8c4' });
  }

  private packStacks(): { kind: ItemKind; count: number }[] {
    const stacks: { kind: ItemKind; count: number }[] = [];
    for (const kind of this.sim.player.inventory) {
      const s = stacks.find((x) => x.kind === kind);
      if (s) s.count++;
      else stacks.push({ kind, count: 1 });
    }
    return stacks;
  }

  private slotAt(x: number, y: number): number | null {
    const col = Math.floor((x - PANEL.x - 6) / 31);
    const row = Math.floor((y - PANEL.y - 8) / 30);
    return col >= 0 && col < 4 && row >= 0 && row < 3 ? row * 4 + col : null;
  }

  private drawPack(): void {
    const { ctx, sim } = this;
    const stacks = this.packStacks();
    for (let i = 0; i < 12; i++) {
      const x = PANEL.x + 6 + (i % 4) * 31;
      const y = PANEL.y + 8 + Math.floor(i / 4) * 30;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, y, 28, 27);
      bevel(ctx, { x, y, w: 28, h: 27 }, '#1c1710', '#5a4e3d');
      const s = stacks[i];
      if (!s) continue;
      ctx.drawImage(icon(s.kind), x + 5, y + 6);
      if (s.count > 1) drawText(ctx, String(s.count), x + 2, y + 2, { color: C.yellow });
    }
    drawText(ctx, `${sim.player.inventory.length}/${INVENTORY_SIZE} carried`, PANEL.x + 7, PANEL.y + 102, { color: '#c8b890' });
    let x = PANEL.x + 6;
    drawText(ctx, 'Wearing', PANEL.x + 7, PANEL.y + 116, { color: '#c8b890' });
    for (const g of GEAR) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, PANEL.y + 127, 22, 22);
      bevel(ctx, { x, y: PANEL.y + 127, w: 22, h: 22 }, '#1c1710', '#5a4e3d');
      if (sim.gear.has(g.id)) ctx.drawImage(icon(g.id), x + 2, PANEL.y + 129);
      x += 25;
    }
    drawText(ctx, `Tonight: ${formatGp(sim.stats.coinsEarned)}gp`, PANEL.x + 7, PANEL.y + 157, { color: C.yellow });
  }

  private drawSkills(): void {
    const { ctx, sim } = this;
    let y = PANEL.y + 7;
    for (const skill of ['attack', 'woodcutting', 'mining', 'foraging', 'fishing'] as const) {
      const xp = sim.player.skills[skill];
      const level = levelOf(xp);
      ctx.drawImage(icon(skill), PANEL.x + 5, y);
      drawText(ctx, SKILL_LABELS[skill], PANEL.x + 27, y + 1, { color: '#e8dcc0' });
      drawText(ctx, String(level), PANEL.x + PANEL.w - 7, y + 1, { align: 'right', color: C.yellow });
      const base = xpForLevel(level);
      const next = xpForLevel(level + 1);
      progressBar(ctx, { x: PANEL.x + 27, y: y + 11, w: PANEL.w - 34, h: 6 }, (xp - base) / Math.max(1, next - base), '#3f9a3a');
      const p = this.pointer;
      if (p && inside({ x: PANEL.x, y: y - 3, w: PANEL.w, h: 24 }, p.x, p.y)) {
        this.tip = { lines: [`${SKILL_LABELS[skill]} XP: ${formatGp(xp)}`, `Next level at: ${formatGp(next)}`, `Remainder: ${formatGp(next - xp)}`], x: p.x - 60, y: p.y + 18 };
      }
      y += 24;
    }
    const total = SKILL_NAMES.reduce((sum, s) => sum + levelOf(sim.player.skills[s]), 0);
    drawText(ctx, `Total level: ${total}`, PANEL.x + PANEL.w / 2, y + 6, { align: 'center', color: C.yellow });
    drawText(ctx, 'Tidying: 1', PANEL.x + PANEL.w / 2, y + 19, { align: 'center', color: '#9a8f78' });
  }

  private orderRect(i: number): Rect {
    return { x: PANEL.x + 4, y: PANEL.y + 24 + i * 25, w: PANEL.w - 8, h: 23 };
  }

  private drawOrders(): void {
    const { ctx, sim } = this;
    drawText(ctx, 'While you are away', PANEL.x + PANEL.w / 2, PANEL.y + 4, { align: 'center', color: C.orange });
    drawText(ctx, 'from the keyboard:', PANEL.x + PANEL.w / 2, PANEL.y + 14, { align: 'center', color: '#c8b890' });
    ORDERS.forEach((o, i) => {
      const r = this.orderRect(i);
      const on = sim.awayPlan[o.key];
      const hot = this.pointer !== null && inside(r, this.pointer.x, this.pointer.y);
      ctx.fillStyle = on ? '#4f5f2c' : hot ? '#6a5a40' : '#544a3a';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      bevel(ctx, r, '#8a7d68', '#241c10');
      ctx.fillStyle = '#17110a';
      ctx.fillRect(r.x + 4, r.y + 5, 11, 11);
      if (on) drawText(ctx, '✓', r.x + 7, r.y + 7, { color: C.green });
      drawText(ctx, o.label, r.x + 20, r.y + 3, { color: on ? C.green : '#e8dcc0' });
      drawText(ctx, o.blurb, r.x + 20, r.y + 13, { color: '#a89c80' });
    });
    const y = PANEL.y + 128;
    drawText(ctx, "Wyn's contract", PANEL.x + 6, y, { color: C.orange });
    const [task = '', pay = ''] = sim.questLabel().split(' — ');
    drawText(ctx, task, PANEL.x + 6, y + 12, { color: sim.questReady() ? C.green : '#e8dcc0' });
    drawText(ctx, sim.questReady() ? 'Done! Tell Wyn.' : `Pays ${pay}`, PANEL.x + 6, y + 23, { color: '#a89c80' });
  }

  private drawShop(): void {
    const { ctx, sim } = this;
    stonePanel(ctx, SHOP);
    drawText(ctx, sim.worldEvent?.kind === 'happyHour' ? "Trader Wyn's Emporium (HAPPY HOUR)" : "Trader Wyn's Emporium", SHOP.x + SHOP.w / 2, SHOP.y + 7, { align: 'center', color: C.orange });
    button(ctx, { x: SHOP.x + SHOP.w - 20, y: SHOP.y + 4, w: 16, h: 14 }, '×');
    this.shopRows = [];
    const p = this.pointer;
    const row = (r: Rect, label: string, disabled: boolean, run: () => void): void => {
      this.shopRows.push({ rect: r, label, disabled, run });
      button(ctx, r, label, { disabled, hot: p !== null && inside(r, p.x, p.y) });
    };
    const lx = SHOP.x + 8;
    const colW = 146;
    drawText(ctx, 'You have:', lx, SHOP.y + 24, { color: '#c8b890' });
    const have = SELLABLE.filter((k) => sim.invCount(k) > 0);
    have.slice(0, 6).forEach((kind, i) => {
      const y = SHOP.y + 36 + i * 21;
      ctx.drawImage(icon(kind), lx, y);
      row({ x: lx + 22, y: y + 1, w: colW - 22, h: 17 }, `Sell ${sim.invCount(kind)} for ${sim.invCount(kind) * sim.priceOf(kind)}gp`, false, () => void sim.sell(kind));
    });
    if (have.length === 0) {
      wrapText('Nothing he wants. He says it with his eyebrows.', colW).forEach((l, i) => drawText(ctx, l, lx, SHOP.y + 40 + i * LINE_HEIGHT, { color: '#e8dcc0' }));
    }
    const worth = have.reduce((sum, k) => sum + sim.invCount(k) * sim.priceOf(k), 0);
    row({ x: lx, y: SHOP.y + 168, w: colW, h: 20 }, `Sell the lot (${worth}gp)`, worth === 0, () => sim.sellAll());
    row({ x: lx, y: SHOP.y + 192, w: colW, h: 20 }, sim.questReady() ? `Claim contract (+${sim.quest.reward}gp)` : 'Contract not done', !sim.questReady(), () => void sim.turnInQuest());
    row({ x: lx, y: SHOP.y + 216, w: colW, h: 20 }, `Buy bread (${BREAD_PRICE}gp)`, sim.player.coins < BREAD_PRICE, () => void sim.buyBread());

    const rx = SHOP.x + 164;
    const rw = SHOP.w - 172;
    drawText(ctx, 'He has:', rx, SHOP.y + 24, { color: '#c8b890' });
    drawText(ctx, `${formatGp(sim.player.coins)}gp`, rx + rw, SHOP.y + 24, { align: 'right', color: C.yellow });
    GEAR.forEach((g, i) => {
      const y = SHOP.y + 36 + i * 41;
      const owned = sim.gear.has(g.id);
      const goal = sim.goalGear === g.id;
      ctx.fillStyle = goal && !owned ? 'rgba(200,146,30,0.25)' : 'rgba(0,0,0,0.25)';
      ctx.fillRect(rx, y, rw, 39);
      ctx.drawImage(icon(g.id), rx + 3, y + 3);
      drawText(ctx, g.name, rx + 24, y + 3, { color: owned ? '#9a8f78' : goal ? C.yellow : '#e8dcc0' });
      if (owned) drawText(ctx, 'Sold. To you.', rx + 24, y + 16, { color: '#9a8f78' });
      else {
        drawText(ctx, wrapText(g.pitch, rw - 26)[0]!, rx + 24, y + 13, { color: '#b8ac90' });
        row({ x: rx + 24, y: y + 23, w: rw - 28, h: 14 }, `Buy: ${g.price}gp`, sim.player.coins < g.price, () => void sim.buyGear(g.id));
      }
    });
  }
}
