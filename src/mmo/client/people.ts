/**
 * The rest of Mudwick's population: cosmetic players, wandering about with
 * their own mothers downstairs. They never touch the sim.
 */
import { Rng } from '../sim/rng';
import { bfsPath } from '../sim/path';
import type { Point, WorldEventKind } from '../sim/types';
import type { Outfit, Tool } from './art';
import { answerTo, calling, dress, STRANGERS, type Said, type Stranger } from './chat';

export interface Ghost {
  id: string;
  name: string;
  outfit: Outfit;
  tool: Tool;
  pos: Point;
  path: Point[];
  /** Tiles this one keeps returning to. */
  haunt: Point;
  say: Said | null;
  sayUntil: number;
  idleTicks: number;
  /** Somebody else decides where this one goes, a tick at a time. */
  led?: () => void;
  /** Not one of the regulars, so Mudwick needs telling. */
  about?: Stranger;
  /** Clicking on them does this. */
  poke?: () => void;
  health?: { is: number; of: number };
  /** There is a yellow arrow over their head. */
  wanted?: boolean;
  /** Whatever they are doing, they are getting on with it. */
  busy?: boolean;
}

const CHATTER: readonly string[] = [
  'wave:selling flax 3gp', 'glow1:free stuff pls', 'how do u sit', 'buying gf 100gp', 'dinner in 10 they said', 'wc lvl 4!!!',
  'wyn scammed me', 'nice logs bro', 'shake:LAG', 'brb chores', 'where is everyone from', 'im 14 btw', 'mum wants the phone',
  'just 5 more mins', 'is it true u can trim armour', 'my brother is on after this', 'whats a hob goblin', 'can i have ur stuff if u quit',
  'its a school night', 'who else has homework', 'my hand hurts', 'red:noob', 'cyan:ur a noob', 'no u', 'is the well a quest', 'one sec',
  'my dad says this is a phase', 'gtg tea', 'do the houses open', 'soon. they said soon', 'doubling money trade me', 'nice sword (real)', 'put wave: before ur words its so cool',
  'scroll:this message will keep going for as long as i want', 'press enter to talk. or dont', 'if u say ur password it comes out as ****',
];

const EVENT_CHATTER: Readonly<Record<WorldEventKind, readonly string[]>> = {
  foreman: ['FOREMAN', 'foreman at pen GO', 'he has a CLIPBOARD', 'my mum is calling NOT NOW'],
  happyHour: ['WYN DOUBLE PRICES', 'sell everything', 'he smiled at me', 'mum 1 sec wyn is HAPPY'],
  stardust: ['STAR AT THE QUARRY', 'shiny rocks!!!', 'ive been told to come off NOOO', 'mine it mine it'],
};

const DEREK: readonly string[] = [
  'cant stay long, out to dinner at 6', 'wife thinks im ironing', 'does anyone here like coasters', 'lovely area this',
];
const LINDA: readonly string[] = [
  'free armour trimming', 'has anyone seen my sister nikki', 'ooh a duck', 'is this the internet', 'my candle is lit x',
];

/** News travels, mostly in lower case. */
export type Gossip = 'mum' | 'afk' | 'back' | 'domestics' | 'note' | 'flash';
const GOSSIP: Readonly<Record<Gossip, readonly string[]>> = {
  mum: [
    'is that ur mum', 'mikes mum is here', 'hi mikes mum', 'tell her i said hi', 'say ur doing homework', 'he stopped moving. its his mum', 'every time lol',
    'mine does this', 'say ur in combat',
  ],
  afk: ['wheres mike', 'mike went afk', 'dibs on his logs', 'he got called', 'mike?', 'he will be back. they always come back'],
  back: ['wb', 'wb mike', 'did u do ur mugs', 'what did she want', 'was it chores', 'he lives'],
  domestics: ['gz', 'whats domestics', 'is domestics members only', 'gz on the housework', 'my mum is 99 domestics', 'how do u train that'],
  note: ['mike is walking into a tree', 'can u not see me', 'why did u stop', 'u ok mike', 'is it lag'],
  flash: ['did mike just get struck by lightning', 'mike why did u go white', 'was that a photo lol', 'can i get a copy', 'cheese'],
};

export class Crowd {
  readonly ghosts: Ghost[];
  private rng: Rng;
  private nextChatAt = 4000;
  private readonly told: string[] = [];

  constructor(seed: number, night: number, private walkable: (x: number, y: number) => boolean) {
    this.rng = new Rng(seed ^ 0x5eed);
    const g = (name: string, haunt: Point, top: string, hair: string, tool: Tool, legs = '#4a4640', gear?: Outfit['gear']): Ghost => ({
      id: `ghost-${name}`, name, haunt, pos: { ...haunt }, path: [], tool, say: null, sayUntil: 0, idleTicks: 2,
      outfit: { skin: '#e0a878', hair, top, legs, ...(gear ? { gear } : {}) },
    });
    this.ghosts = [
      g('xX_Dark_Lord_Xx', { x: 11, y: 5 }, '#2a2a30', '#141414', 'sword', '#1c1c22', ['cape']),
      g('flaxbaron', { x: 5, y: 8 }, '#4f8f3a', '#c8a040', 'none'),
      g('steve', { x: 7, y: 22 }, '#a87a3c', '#7a4a20', 'none'),
      g('sk8r_boi_90', { x: 9, y: 25 }, '#b03a30', '#e8d070', 'pick'),
      g('PrincessGem', { x: 15, y: 17 }, '#d070a8', '#8a4a20', 'axe', '#8a3f70'),
      g('candle_linda', { x: 20, y: 5 }, '#7ab0a0', '#b06a3a', 'none', '#6a5a80'),
    ];
    for (const one of this.ghosts) if (one.name === 'PrincessGem' || one.name === 'candle_linda') one.outfit.long = true;
    if (night === 4) this.ghosts.push(g('derek_h', { x: 8, y: 20 }, '#8fb0d8', '#8a8276', 'none', '#2e4470'));
  }

  tick(): void {
    for (const g of this.ghosts) {
      const next = g.path.shift();
      if (next) {
        g.pos = next;
        continue;
      }
      if (g.led) {
        g.led();
        continue;
      }
      if (g.idleTicks-- > 0) continue;
      g.idleTicks = this.rng.int(3, 12);
      const to = { x: g.haunt.x + this.rng.int(-3, 3), y: g.haunt.y + this.rng.int(-2, 2) };
      if (this.walkable(to.x, to.y)) g.path = (bfsPath(g.pos, to, this.walkable) ?? []).slice(0, 8);
    }
  }

  /** Returns the line somebody just said, if anybody did. */
  chatter(now: number, event: WorldEventKind | null): { name: string; text: string } | null {
    for (const g of this.ghosts) if (g.say && now > g.sayUntil) g.say = null;
    if (now < this.nextChatAt) return null;
    this.nextChatAt = now + (event ? 2600 : 5200) + this.rng.int(0, 4200);
    const locals = this.ghosts.filter((x) => !x.about);
    const g = locals[this.rng.int(0, locals.length - 1)]!;
    const own = g.name === 'derek_h' ? DEREK : g.name === 'candle_linda' ? LINDA : null;
    // An event has a few good lines in it. After that it is back to flax.
    const fresh = [own ?? [], own || !event ? [] : EVENT_CHATTER[event], own ? [] : CHATTER].map((p) => p.filter((l) => !this.told.includes(l))).find((p) => p.length);
    if (!fresh) return null;
    const text = fresh[this.rng.int(0, fresh.length - 1)]!;
    this.told.push(text);
    return this.speak(g, text, now);
  }

  /** A new angle on an old story, never the same one twice running. */
  gossip(about: Gossip, now: number): { name: string; text: string } | null {
    const pool = GOSSIP[about].filter((l) => !this.told.includes(l));
    if (!pool.length) return null;
    const text = pool[this.rng.int(0, pool.length - 1)]!;
    const said = this.react(text, now);
    if (said) this.told.push(text);
    return said;
  }

  /** Someone nearby always has an opinion. */
  react(text: string, now: number): { name: string; text: string } | null {
    const quiet = this.ghosts.filter((g) => !g.say && !g.about && g.name !== 'candle_linda');
    const g = quiet[this.rng.int(0, Math.max(0, quiet.length - 1))];
    return g ? this.speak(g, text, now) : null;
  }

  /** Somebody has been spoken to. Whether they answer is up to them. */
  answer(raw: string, now: number): { name: string; text: string } | null {
    const wanted = this.ghosts.find((g) => g.name === calling(raw));
    const called = wanted && STRANGERS[wanted.name]!.called;
    if (wanted && called && !this.told.includes(called)) {
      this.told.push(called);
      return this.speak(wanted, called, now);
    }
    const text = answerTo(raw, new Set(this.told), this.rng);
    if (!text) return null;
    this.told.push(text);
    return wanted ? this.speak(wanted, text, now) : this.react(text, now);
  }

  /** One particular person, on one particular subject. */
  sayAs(g: Ghost, text: string, now: number): { name: string; text: string } {
    return this.speak(g, text, now);
  }

  private speak(g: Ghost, text: string, now: number): { name: string; text: string } {
    g.say = dress(text);
    g.sayUntil = now + 3600;
    return { name: g.name, text: g.say.text };
  }
}
