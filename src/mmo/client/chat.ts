/**
 * What gets said in Mudwick, and what gets said back. The most advanced
 * social network a boy could reach on a phone line. Pure.
 */
import type { Rng } from '../sim/rng';

export const CHAT_MAX = 44;

/** `wave:` and friends: the closest any of them had come to graphic design. */
export interface Effect { color: string; motion: 'none' | 'wave' | 'shake' | 'scroll'; blink: string | null }
export interface Said extends Effect { text: string }

const YELLOW = '#ffff00';
const COLORS: Readonly<Record<string, readonly [color: string, blink?: string]>> = {
  yellow: [YELLOW], red: ['#ff3a2a'], green: ['#4ce04c'], cyan: ['#00ffff'], purple: ['#ff50ff'], white: ['#ffffff'],
  flash1: ['#ff3a2a', YELLOW], flash2: ['#00ffff', '#4060ff'], flash3: ['#4ce04c', '#a0ff80'],
  glow1: ['#ff3a2a', '#00ffff'], glow2: ['#ff50ff', '#4060ff'], glow3: ['#ffffff', '#4ce04c'],
};

/** Takes `glow1:wave:selling flax` apart, in either order. */
export function dress(raw: string): Said {
  const said: Said = { text: raw.trim(), color: YELLOW, motion: 'none', blink: null };
  for (let i = 0; i < 2; i++) {
    const [whole, tag] = /^([a-z]+\d?):\s*/i.exec(said.text) ?? [];
    const key = tag?.toLowerCase() ?? '';
    const color = Object.hasOwn(COLORS, key) ? COLORS[key] : undefined;
    if (color) {
      said.color = color[0];
      said.blink = color[1] ?? null;
    } else if (key === 'wave' || key === 'shake' || key === 'scroll') said.motion = key;
    else break;
    said.text = said.text.slice(whole!.length);
  }
  return said;
}

/** The first line is language. The second is what Mudwick itself considers language. */
const RUDE = /\b(?:mother|bull)?(?:fuck|shit|cunt|bitch|bastard|wank|bollock|piss|twat|dick|cock|prick|arse|bugger|slut|whore|bloody|crap|damn)(?:s|e|y|er|ed|ing?|head|hole)*\b/gi;
const RUDER = /\b(?:bedtime|bath ?time|broccoli|sprouts|hoover\w*|flannel|shower)\b/gi;
const SECRET = /\bhunter2\b/gi;

const stars = (word: string): string => '*'.repeat(word.length);

/** What other people see. `rude` is what Mum sees. */
export function clean(text: string): { text: string; rude: boolean; silly: string | null; secret: boolean } {
  const silly = text.match(RUDER)?.[0]?.toLowerCase() ?? null;
  const rude = text.search(RUDE) >= 0;
  const secret = text.search(SECRET) >= 0;
  return { text: text.replace(RUDE, stars).replace(RUDER, stars).replace(SECRET, stars), rude, silly, secret };
}

export type Subject = 'mum' | 'nikki' | 'brb' | 'rude' | 'plain';

/** What it is about, to somebody reading over a shoulder. */
export function subjectOf(text: string): Subject {
  if (text.search(RUDE) >= 0) return 'rude';
  if (/\bni(?:kk|ck|k)(?:i|y|ie)s?\b/i.test(text)) return 'nikki';
  if (/\b(?:mum|mam|mom|mother|parents?)\b/i.test(text)) return 'mum';
  return /\b(?:brb|afk|bbl|(?:one|1) sec|back in a)\b/i.test(text) ? 'brb' : 'plain';
}

/** Say the thing, get one of these. First match wins. */
const ANSWERS: readonly (readonly [about: RegExp, replies: readonly string[]])[] = [
  [/hunter2/i, ['all i see is *******', 'it works!!!', 'do it again']],
  [/pass ?word|\bpw\b/i, ['type it backwards it comes out as ****', 'mine is **** too', 'never tell any1. except me']],
  [/brb|afk|bbl|(one|1) sec|back in a/i, ['k', 'is it ur mum', 'they all say that', 'dibs on his spot', 'define r']],
  [/\bgtg|\bbye|\bcya|night/i, ['cya', 'he will be back in 5 mins', 'is it dinner', 'dont go we need a healer. what is a healer']],
  [/\bmum|\bmom|\bdad\b/i, ['my mum says that', 'say hi to her', 'dont say mum she can hear it', 'mine makes me type in full sentences']],
  [/tidy|mugs?\b|wrapper|sock|laundry|chore|my room|dishes/i, ['is that a quest', 'whats the xp like', 'just put it under the bed', 'i did that once. they just want more']],
  [/tudor|homework|essay|school/i, ['copy mine its all wrong', 'henry had 6. thats all i know', 'mine is on volcanoes', 'is it double xp']],
  [/n(oo|00|ew)b/i, ['no u', 'takes 1 to know 1', 'im telling', 'ur mum']],
  [/\bsell|\bwts\b|\bbuy|\bwtb\b|trade/i, ['wyn pays more', 'how much', 'ill give u 2gp and a shrimp', 'is this a scam', 'is it real']],
  [/free|trim|doubl/i, ['trade me first', 'thats how i lost my shield', 'legit??', 'my brother did that. he has no trousers now']],
  [/\bgf\b|\bbf\b|marry|love|\bgirl/i, ['ew', 'my brother can read this', '100gp']],
  [/\bwave\b|\bglow|\bshake|\bscroll|colou?r/i, ['put wave: then ur words', 'try glow1: its so cool', 'shake: is for when ur angry', 'do scroll: every1 loves it']],
  [/goblin|hob|foreman/i, ['they have feelings', 'one of them called me love', 'the big one goes to the gym', 'its always the last goblin']],
  [/\bwyn\b|shop/i, ['he never blinks', 'he sold me a door', 'wyn is my dads name', 'he said adequate to me once']],
  [/\bwell\b|quest/i, ['the well is not a quest', 'i looked down the well. its just a well', 'i have done all 1 of them']],
  [/\bsit\b|dance|jump/i, ['nobody knows how to sit', 'u cant', 'i sat once. it was lag']],
  [/\bgz\b|grats|congrat/i, ['ty', 'ty ty', 'for what']],
  [/\blol|haha|lmao|rofl|\bxd\b/i, ['lol', 'what', 'u had to be there', 'i dont get it']],
  [/\bhelp|\bstuck|how do/i, ['click on it', 'nobody knows', 'read the sign', 'have u tried the other button']],
  [/^(hi|hiya|hey|hello|sup|yo|o hai|alright)\b/i, ['hi mike', 'sup', 'o hi', 'hi. do u have food', 'hi who is this']],
  [/\?\s*$/, ['idk', 'ask wyn', 'yes', 'no', 'its a school night', 'why do u want to know']],
];
const SHOUTING: readonly string[] = ['y u shouting', 'ur caps is on', 'shh my mum is asleep'];
const WHATEVER: readonly string[] = ['k', 'ok mike', 'same', 'cool story', 'what', 'lol ok', 'who asked', 'thats deep', 'my cousin said that', '?'];

/** Never the same answer twice in an evening, and sometimes no answer, which is also accurate. */
export function answerTo(raw: string, told: ReadonlySet<string>, rng: Rng): string | null {
  const letters = raw.replace(/[^a-z]/gi, '');
  const loud = letters.length > 4 && letters === letters.toUpperCase();
  const pools = [ANSWERS.find(([about]) => about.test(raw))?.[1] ?? [], loud ? SHOUTING : [], WHATEVER];
  for (const pool of pools) {
    const fresh = pool.filter((line) => !told.has(line));
    if (!fresh.length) continue;
    // "k" is optional.
    if (pool === WHATEVER && rng.chance(0.35)) return null;
    return fresh[rng.int(0, fresh.length - 1)]!;
  }
  return null;
}

/** Right-click on another human being. */
export interface Stranger { level: number; examine: string; trade: string; followed: string; called: string }
export const STRANGERS: Readonly<Record<string, Stranger>> = {
  'xX_Dark_Lord_Xx': {
    level: 3, examine: 'His name took longer than his levels did.', trade: 'I DEAL ONLY IN SOULS. or logs', followed: 'the darkness walks alone. pls stop', called: 'WHO SUMMONS ME',
  },
  flaxbaron: { level: 6, examine: 'Has never fought anything. Has never needed to.', trade: 'flax is 3gp. it is ALWAYS 3gp', followed: 'dont u have ur own flax', called: 'its 3gp' },
  steve: { level: 4, examine: 'Everybody in Mudwick knows a Steve. This is him.', trade: 'where is the accept button', followed: 'are we doing a train', called: 'what' },
  sk8r_boi_90: { level: 5, examine: 'Does not own a skateboard. Is saving up.', trade: 'give me ur stuff and ill trim it', followed: 'stop following me ur ruining my image', called: 'sup' },
  PrincessGem: { level: 7, examine: 'The best player in Mudwick. Is nine.', trade: 'my mum says no trading with strangers', followed: 'mum hes FOLLOWING me', called: 'wot' },
  candle_linda: { level: 3, examine: 'Something about her typing is very familiar.', trade: 'is this the till', followed: 'ooh a conga', called: 'hello love who is this' },
  derek_h: { level: 3, examine: 'A grown man. Should be somewhere by six.', trade: 'i have one coaster', followed: 'are you with the restaurant', called: 'present' },
};

/** Who he means, if he means anybody. */
export function calling(text: string): string | null {
  const names: readonly (readonly [RegExp, string])[] = [
    [/\bdark|\blord/i, 'xX_Dark_Lord_Xx'], [/\bbaron/i, 'flaxbaron'], [/\bsteve/i, 'steve'], [/sk8|\bboi\b/i, 'sk8r_boi_90'],
    [/\bgem\b|princess/i, 'PrincessGem'], [/\blinda/i, 'candle_linda'], [/\bderek/i, 'derek_h'],
  ];
  return names.find(([name]) => name.test(text))?.[1] ?? null;
}

/** Trader Wyn, making conversation. */
export const WYN_SAYS: readonly string[] = [
  'Buy something or stop clicking me.', 'I do not sleep. I restock.', 'It is NOT a door. It is a shield.', 'Does your mother know you spend this much?',
  'You smell of casserole.', 'Adequate weather.', 'I was drawn facing this way.',
];
