/** Picks who says what. Pure: no DOM, no timers, no randomness. */
import type { LineId } from '../director/director';
import {
  AGAIN,
  INSPECTION_RETORTS,
  LIE_REMINDER,
  NOT_COMBAT,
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
  return lineId === 'intro' && night > 0 && lieDebt >= 2 ? LIE_REMINDER.replace('{n}', String(lieDebt)) : null;
}

export function repliesFor(night: number, lineId: LineId): readonly string[] {
  return exchangeFor(night, lineId).replies.map((r) => r.say);
}

/** Mum's answer to option 1-4. She looks at the screen before she speaks. */
export function retortFor(night: number, lineId: LineId, option: number, ctx: ReplyContext): string {
  const index = Math.max(0, Math.min(3, option - 1)) as 0 | 1 | 2 | 3;
  if (lineId === 'inspect') return INSPECTION_RETORTS[ctx.inspection ?? 'caught'][index];
  if (option === 2 && ctx.activity !== 'combat' && !(ctx.caught && ctx.uses >= 3)) return NOT_COMBAT[ctx.activity][ctx.caught ? 1 : 0];
  if (ctx.uses >= 3) return AGAIN[index].replace('{n}', String(ctx.uses));
  return exchangeFor(night, lineId).replies[index].mum;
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

export function epilogueScript(favouriteOption: number): readonly EpilogueBeat[] {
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
        { say: 'You said you were just looking.', mum: "I'm eleven gold off a hat." },
      ],
    },
    {
      mum: '…Just five more minutes.',
      choices: [
        { say: 'Budge up, then.', mum: 'Bring that other chair. And a biscuit. We need supplies.' },
        { say: "One sec. I'll put the kettle on.", mum: "Use a clean mug. If there IS one." },
        { say: 'Goodnight, Mum.', mum: 'Night, love. …How do you sit?' },
        { say: "Fine. But I'm telling Carol.", mum: "Carol's by the bridge. She's after some armour trimming." },
      ],
    },
  ];
}
