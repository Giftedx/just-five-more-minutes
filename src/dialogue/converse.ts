/** Picks who says what. Pure: no DOM, no timers, no randomness. */
import type { LineId } from '../director/director';
import type { PhysicalChore } from '../director/nights';
import {
  AGAIN,
  IN_HAND,
  INSPECTION_AGAIN,
  INSPECTION_RETORTS,
  LIE_REMINDER,
  NOT_COMBAT,
  NOTICED,
  SCRIPT,
  type Activity,
  type Exchange,
  type InspectionState,
} from './script';

export interface ReplyContext {
  activity: Activity;
  /** Times this option has been used tonight, including now. */
  uses: number;
  /** She has already caught him in this exact lie tonight. */
  caught?: boolean;
  /** Only for the inspection: what Mum found. */
  inspection?: InspectionState;
}

export function exchangeFor(night: number, lineId: LineId): Exchange {
  const script = SCRIPT[night];
  if (!script) throw new Error(`no script for night ${night}`);
  return script[lineId];
}

/** Mum's opener, in tonight's mood. */
export function openerFor(night: number, lineId: LineId, cross: boolean): string {
  const ex = exchangeFor(night, lineId);
  return cross ? ex.cross : ex.mum;
}

/** Outstanding invoices, presented once an evening, before anything else. */
export function reminderFor(night: number, lineId: LineId, lieDebt: number): string | null {
  return lineId === 'intro' && night > 0 && lieDebt >= 2 ? LIE_REMINDER[night]!.replace('{n}', String(lieDebt)) : null;
}

export function repliesFor(night: number, lineId: LineId): readonly string[] {
  return exchangeFor(night, lineId).replies.map((r) => r.say);
}

/** Mum's answer to option 1-4. She looks at the screen before she speaks. */
export function retortFor(night: number, lineId: LineId, option: number, ctx: ReplyContext): string {
  const index = Math.max(0, Math.min(3, option - 1)) as 0 | 1 | 2 | 3;
  if (lineId === 'inspect') return (night === 4 ? INSPECTION_AGAIN : INSPECTION_RETORTS)[ctx.inspection ?? 'caught'][index];
  if (option === 2 && ctx.activity !== 'combat' && !(ctx.caught && ctx.uses >= 3)) {
    const sets = NOT_COMBAT[ctx.activity];
    return sets[night % sets.length]![ctx.caught ? 1 : 0];
  }
  if (ctx.uses === 3) return AGAIN[night]![index];
  return exchangeFor(night, lineId).replies[index].mum;
}

/** Everything else she can see from the doorway without her glasses. */
export interface Scene {
  /** What she has just asked about, if it was anything. */
  asked: PhysicalChore['id'] | null;
  held: PhysicalChore['id'] | null;
  done: number;
  total: number;
  activity: Activity;
  hp: number;
  gold: number;
  /** Seconds since he last died in there. */
  sinceDeath: number;
}

/**
 * A better answer than the one she had ready, if the room has handed her
 * one. Each lands once a night; `used` is what she has already said.
 */
export function noticed(night: number, option: number, s: Scene, used: ReadonlySet<string>): { id: keyof typeof NOTICED | 'inHand'; text: string } | null {
  const inHand = s.asked && s.held === s.asked ? IN_HAND[s.asked] : undefined;
  const left = s.total - s.done;
  const options: [keyof typeof NOTICED | 'inHand', boolean][] = [
    ['inHand', option === 1 && inHand !== undefined],
    ['carrying', inHand !== undefined],
    ['dead', option === 2 && s.sinceDeath < 12],
    ['losing', option === 2 && s.activity === 'combat' && s.hp <= 3],
    ['half', option === 1 && s.asked !== null && s.done > 0 && left > 0],
    ['rich', option === 3 && s.asked !== null && s.gold >= 600],
    ['poor', option === 3 && s.asked !== null && s.gold < 30],
  ];
  const hit = options.find(([id, fits]) => fits && !used.has(id));
  if (!hit) return null;
  const [id] = hit;
  const text = id === 'inHand' ? inHand! : NOTICED[id][night % NOTICED[id].length]!;
  return { id, text: text.replace('{total}', String(s.total)).replace('{left}', String(left)).replace('{gold}', s.gold.toLocaleString('en-GB')) };
}

// ----- after dinner on Friday -------------------------------------------------

export interface EpilogueBeat {
  mum: string | null;
  choices: readonly { say: string; mum: string }[];
}

/** By Friday she has heard every excuse there is. She has been taking notes. */
const FAVOURITE_BACK: readonly [string, string, string, string] = [
  'One sec, love.',
  "Not now, Daniel, I'm in combat.",
  "There's an economy on, Daniel.",
  "It's quite historical, this.",
];

/** `hat`: there is a purple paper one in the bank, and one on her head. */
export function epilogueScript(favouriteOption: number, hat = false): readonly EpilogueBeat[] {
  const back = FAVOURITE_BACK[Math.max(0, Math.min(3, favouriteOption - 1))] ?? FAVOURITE_BACK[0];
  return [
    {
      mum: null,
      choices: [
        { say: 'Mum?', mum: back },
        { say: 'What are you doing?', mum: `Research. ${back}` },
        { say: 'Is that MY account?', mum: 'It was just sitting there. By a campfire. On its own.' },
        { say: "You're holding the mouse upside down.", mum: `It's working, isn't it? ${back}` },
      ],
    },
    {
      mum: null,
      choices: [
        { say: "It's nearly ten, Mum.", mum: 'In a minute.' },
        { say: 'There are mugs in the living room.', mum: "They're long-term assets." },
        { say: 'You should sell the flax first.', mum: "I've SOLD the flax, Daniel. I'm not an amateur." },
        hat
          ? { say: 'Is that a paper hat?', mum: "There was one in your bank. I thought, that looks nice. So I went up the loft." }
          : { say: 'You said you were just looking.', mum: "I'm eleven gold off a hat." },
      ],
    },
    {
      mum: '…Just five more minutes.',
      choices: [
        { say: 'Budge up, then.', mum: 'Bring that other chair. And a biscuit. We need supplies.' },
        { say: 'Five. …Four.', mum: "MINUTES, Daniel. …And put the kettle on. In a clean mug, if there IS one." },
        { say: 'Goodnight, Mum.', mum: 'Night, love. …How do you sit?' },
        { say: "Fine. But I'm telling Carol.", mum: "Carol's by the bridge. She's after some armour trimming." },
      ],
    },
  ];
}
