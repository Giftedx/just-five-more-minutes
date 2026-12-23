/**
 * Sunday. Mum has made an account.
 *
 * On Saturday she came and looked at what he was looking at. Today she is in
 * it, and he is the one who has to keep an eye on somebody. She is downstairs
 * on Linda's laptop, so there are two ways to talk to her: she types, in whole
 * sentences, and when that is too slow she shouts through the floor.
 */
import type { ExamineId } from './examine';
import type { Line } from './conversation';
import type { Subject } from '../mmo/client/chat';

export const HER_NAME = 'Mikes_Mum';

/** Into the chat box, with one finger. */
const mum = (text: string, hold?: number): Line => ({ who: 'mum', text, mood: 'warm', typed: true, ...(hold ? { hold } : {}) });
const mike = (text: string, hold?: number): Line => ({ who: 'mike', text, typed: true, ...(hold ? { hold } : {}) });
/** Through the floor. */
const up = (text: string): Line => ({ who: 'mum', text, offstage: true });
const down = (text: string): Line => ({ who: 'mike', text });
/** Everybody else. */
const they = (as: string, text: string): Line => ({ who: 'mike', text, as, typed: true });

export interface Reply { say: string; then: readonly Line[] }
export interface Asked { before: readonly Line[]; options: readonly [Reply, Reply, Reply, Reply] }

export const LOGGED_IN = [`${HER_NAME} has logged in.`, 'It is Sunday. Nothing you do on a Sunday counts.'] as const;
export const ARRIVED: readonly Line[] = [
  up("MIKE! I'm IN!"),
  down('In WHAT?'),
  up("The GAME! Linda's lent me her laptop! I'm next to a WELL!"),
  { ...down('…Oh no.'), hold: 1.6 },
];
/** If he leaves her there. */
export const WAITING: readonly string[] = [
  "I'm STILL next to the well!",
  "A man called Steve wants to know if I'm SELLING anything!",
  "Never mind! I'll come to YOU!",
];

/** She has found him, or he has found her. Then a small matter of punctuation. */
export const MEET: Asked = {
  before: [mum('Is that you with the sword')],
  options: [
    { say: 'hi mum', then: [mum('Hello love. Its Mum'), mike('i know. its ur NAME')] },
    { say: 'why are u called that', then: [mum('Nikki had gone. Nikki2 had gone. Somebody has had all the Nikkis')] },
    { say: 'how did u know it was me', then: [mum('Youre the only one stood with your back to me')] },
    { say: 'who is this', then: [up("It's your MOTHER, Mike! I can hear you LAUGHING!")] },
  ],
};
export const APOSTROPHE: readonly Line[] = [
  mum('Where do they keep the apostrophe'),
  mike('next to enter'),
  mum("There it is. ''''''"),
  mum("Right. Show me what's so good about it."),
];

export type PlaceId = 'flax' | 'wyn' | 'fire' | 'pen' | 'bridge' | 'houses' | 'quarry' | 'gem';
/** Any three will do. She has something to say about all of them. */
export const PLACES: Readonly<Record<PlaceId, readonly Line[]>> = {
  flax: [mum("What's this?"), mike('flax. u pick it and sell it for 2gp'), mum('And how long have you been doing that?'), mike('since august'), mum("It's very well kept. I'll take some for the table.")],
  wyn: [mum("Is he all right? He's not blinked."), mike('thats wyn. he buys logs'), mum('Have you eaten, love?'), they('Trader Wyn', '…No.'), mike('hes never said that before')],
  fire: [mum('Who is WATCHING this fire?'), mike('its where u go when u die'), mum('Well, it wants a guard on it.')],
  pen: [mum('What did they do?'), mike('theyre goblins'), mum("That's not what I asked."), mike('…i dont actually know')],
  bridge: [mum('TEN? To cross a BRIDGE?'), mike('theres a troll. its the rules'), mum('Does he give you a receipt?'), mike('yeah'), mum("Then he's all right.")],
  houses: [mum('Who lives here?'), mike('nobody. the doors are drawn on'), mum("Well, they've kept it lovely.")],
  quarry: [mum('So you come home from school, and you go to work.'), mike('its MINING'), mum('Your great-grandad did that. He never got to sit down for it.')],
  gem: [mum('How old are you, love?'), they('PrincessGem', '9'), mum("Does your mum know you're on here?"), they('PrincessGem', 'shes on after me'), mum('Good. Tell her hello.')],
};
/** He has stopped to do something. She has never stopped to do anything. */
export const WANDERS: readonly string[] = ["Ooh. What's over here?", "I'll just have a little look.", "Don't get up, love. I can see something."];
export const FLAX_NEWS = `${HER_NAME} picks some flax. The crowd goes wild.`;

/** Somebody has left the gate open. */
export const STRAY = {
  news: 'A goblin has got out of the pen. Somebody left the gate.',
  first: [mum('Excuse me.', 0.9), up("MIKE! There's a little MAN hitting me!")],
  worse: ["I've asked him NICELY!", "He's STILL doing it, Mike!", "Mike, I've only got TWO left!"],
} as const satisfies { news: string; first: readonly Line[]; worse: readonly string[] };

export const SAVED: Asked = {
  before: [mum('Oh. Is he all right?'), mike('hes a goblin'), mum('And you do that every night?')],
  options: [
    { say: 'yeah', then: [mum("And there's me thinking you were only sitting there."), mum('Thank you, love.')] },
    { say: 'its nothing', then: [mum("It wasn't nothing. I counted."), mum('Thank you, love.')] },
    { say: 'he had it coming', then: [mum('He came up to my knee, Mike.'), mum('…Thank you, though.')] },
    { say: 'are u ok', then: [mum("I am now. That's supposed to be my line."), mum('Thank you, love.')] },
  ],
};
export const DIED: Asked = {
  before: [up("MIKE! I've DIED!"), down("You're FINE! You just go back to the FIRE!"), mum("Is that all? You just go back to the fire?"), mike('yeah'), mum("That's much better than how they usually do it."), mum('Am I in trouble?')],
  options: [
    { say: 'no', then: [mum("Only I've lost a flax.")] },
    { say: 'sorry mum', then: [mum("Don't be daft. I wasn't using it.")] },
    { say: 'i was in the middle of something', then: [mum('I know, love. You always are.')] },
    { say: 'it happens to everyone', then: [mum('That is what I said to YOU. On Tuesday. You slammed a door.')] },
  ],
};

/** Linda says there is a button for it. */
export const GATHER: readonly Line[] = [mum("Linda says there's a button on here for a photo."), mum('By the well, please. EVERYBODY.')];
export const COMING: readonly string[] = ['why', 'is this a quest', 'my mum does this', 'ok', 'do i need my sword', 'is it a conga'];
export const SULKING: Line = mum("Fine. We'll all come to you.");
export const POSE: readonly Line[] = [
  mum('Steve, love, budge in.'), they('steve', 'k'),
  mum("Mike, stop pulling that face."), mike('this is how im DRAWN'),
  mum('On three. One. Two.', 0.25),
];
export const CLICKED: readonly Line[] = [
  mike('u said THREE'),
  mum('You blink on three.'),
  mike('i havent got EYELIDS'),
  mum('There you are, then. Nobody blinked.'),
];
export const SUNDAY_PRINT = 'Mudwick. Nobody blinked.';
export const SUNDAY_SEEN = 'A row of small square people by a village well. The one in the mustard cardigan is Mum. The one next to her, with a sword, is Mike';

/** Left alone with a tree. */
export const LEFT_TO_IT: readonly Line[] = [mum("Right. I'm just going to have a go at one of these trees.")];
export const LEVELS: readonly number[] = [5, 16, 31, 47, 60];
export const GAINED = (n: number): string => `${HER_NAME} has reached Woodcutting level ${n}.`;
export const GAWPING: readonly string[] = ['gz mikes mum', 'how', 'is she cheating', 'she told me to sit up straight', 'can she be my mum'];
export const NOTICED = '…That took me a MONTH.';

/** Six o'clock. */
export const SIX = 'It is six o\'clock. Nobody has shouted.';
export const HUH: readonly Line[] = [{ ...down('…Mum?'), hold: 2 }, { ...down("…Mum, it's SIX."), hold: 1.6 }];
/** Asking her in writing. It has been tried before, on other people. */
export const CALLS: readonly (readonly Line[])[] = [
  [mike('mum its six'), mum('One sec.')],
  [mike('MUM'), mum("I can't stop, love. I'm in combat."), mike('thats a TREE')],
  [mike('mum. DINNER'), mum("It'll keep.")],
];
export const NO_USE = 'This is not going to work. You of all people know that. You will have to get up.';
/** From the top of the stairs. */
export const SHOUTS: readonly (readonly Line[])[] = [
  [down("MUM! It's SIX!"), up('One SEC!')],
  [down("MUM! What's that SMELL?"), up("It's only the TOP of it!")],
  [down("MUM! It's DINNER!"), up('Can I just have five more MINUTES?')],
];

export type Ending = 'table' | 'five' | 'join' | 'plug';
export const LAST: readonly (Reply & { id: Ending })[] = [
  { id: 'table', say: "It's on the TABLE, Mum!", then: [up("It CAN'T be! I haven't DONE it yet!"), down('…'), down('Give me a MINUTE, then!')] },
  { id: 'five', say: "FIVE! And I'm COUNTING!", then: [up('What happens at FIVE?'), down("I don't KNOW! We've never GOT there!")] },
  { id: 'join', say: 'What are you even DOING?', then: [up("There's a big one by the PEN! He's got a CLIPBOARD!"), down("…Don't MOVE! I'm COMING!")] },
  { id: 'plug', say: '(Look at the cable.)', then: [] },
];
/** It is just there. It is not even clipped in. */
export const PLUG = {
  early: 'She has only just got on. You are not a monster.',
  news: `${HER_NAME} has lost connection.`,
  then: [up('MIKE! I was in the MIDDLE of something!'), down('NOW you know!'), up("…That's FAIR!")],
} as const satisfies { early: string; news: string; then: readonly Line[] };

/** Clicking on your own mother. */
export const POKED: readonly string[] = [
  "I'm right behind you, love.",
  'Which one is it to sit?',
  'Is there a toilet on here?',
  'Are you warm enough in that?',
  'That man has been at that tree since I got here.',
  "I've got four flax. Is that good?",
  "Don't click on me, love. It tickles.",
];
/** She can read what he says to other people. It says it over his head. */
export const OVERHEARD: Readonly<Partial<Record<Subject, readonly string[]>>> = {
  rude: ['MICHAEL.'],
  mum: ['Yes, love?', 'I can see that, you know. It comes up over your head.'],
  nikki: ["It's Mum on here as well."],
  brb: ["No. You're stopping where I can see you."],
};
/** Reaching for the essay, out of habit. */
export const HANDED_IN = 'You finished it. It is on the fridge. You have got nothing left to hide behind.';
export const EXAMINE_HER = 'Level 3. Has carried you further than any of these people.';

export const SUNDAY_EXAMINE: Readonly<Partial<Record<ExamineId, readonly string[]>>> = {
  modem: ['There is a new cable in it. It goes over the carpet, under the door, and down the stairs. Your mum is on the other end.', 'Both lights are on. One of them is her.'],
  door: ['The cable goes under it. She goes out, and it follows her.', 'Mum spawns by the well now.'],
  monitor: ['Your mother is in there. You used to come here to get away from it all.', 'Nikki had gone. Nikki2 had gone.'],
  phone: ['It has not rung all day. They are all in Mudwick.', 'Auntie Linda says she is "logging in". That is a sentence you will have to live with.'],
  window: ['Sunday. Somebody is washing a car. It is the slowest cutscene there is.', 'It is drizzling a bit. Even the weather is waiting for school.'],
  calendar: ['Tomorrow is Monday. It has not been circled. It does not need to be.', 'It says HOMEWORK on today. In her handwriting. She has forgotten. You are not going to say anything.'],
  clock: ['Five minutes fast. She has not looked at it once.', 'So this is what it is like from the other end.'],
  bin: ['Empty, and so is the floor. She came in yesterday and it just happened.'],
  basket: ['Everything in it is folded. It was not you.'],
  tray: ['Clean mugs. You are frightened to touch them.'],
  corkboard: ['RAID, RAID, dentist, RAID. She has added one. It says MUM + MIKE, FLAX.'],
};

export interface SundayFacts {
  /** He went and got her, rather than the other way about. */
  found: boolean;
  shown: readonly PlaceId[];
  /** What she had left when he got there. Nought, and he did not. */
  hp: number;
  /** Times he asked before she heard. */
  calls: number;
  tree: boolean;
  ending: Ending;
}

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'] as const;
const count = (n: number): string => COUNT[n] ?? String(n);

const ENDED: Readonly<Record<Ending, string>> = {
  table: 'I told her it was on the table. It was not on the table. So I went down and put it on the table. It was beans on toast. She said nobody had ever done that.',
  five: 'I gave her five more minutes. I counted out loud. We still do not know what happens at five.',
  join: 'I went back on, but only to get her off. There was a Foreman. We got him. Dinner was at twenty past.',
  plug: 'I unplugged her. She shouted MIKE I WAS IN THE MIDDLE OF SOMETHING. Then it went quiet, because we both heard it.',
};
const SEEN: Readonly<Record<PlaceId, string>> = {
  flax: 'Picked some flax. Went to look for a vase.', wyn: 'Made Trader Wyn eat something.', fire: 'Has asked who is in charge of the fire.', pen: 'Wanted to know what the goblins did.',
  bridge: 'Said the troll was all right, because of the receipt.', houses: 'Admired some doors.', quarry: 'Said Great-Grandad would have liked it.', gem: 'Told a nine-year-old to say hello to her mum.',
};

export interface Paperwork { subjects: readonly { name: string; mark: string; remark: string }[]; notes: readonly string[]; finding: string }
/** The same form she uses. There is a pad of them by the bread bin. */
export function paperwork(f: SundayFacts): Paperwork {
  return {
    subjects: [
      { name: 'Finding her way about', mark: f.found ? '4/10' : '7/10', remark: f.found ? 'Stood next to a well and shouted until I came.' : 'I did not go and get her, so she came and found me. She always does.' },
      { name: 'Combat', mark: f.hp > 0 ? '3/10' : '1/10', remark: f.hp > 0 ? `Said excuse me to a goblin. I had to sort it out. ${f.hp < 10 ? `She had ${count(f.hp)} left.` : 'It never laid a finger on her.'}` : 'Died. Asked if she was in trouble.' },
      { name: 'Manners', mark: '10/10', remark: 'Got everybody in Mudwick to stand in a line. Nobody has ever done that.' },
      { name: 'Coming when called', mark: '0/10', remark: `Called her ${f.calls === 1 ? 'once' : `${count(f.calls)} times`}. She said one sec.${f.tree ? ' She said she was in combat. It was a tree.' : ''} I do not know where she gets it.` },
      { name: 'Getting better at it', mark: '10/10', remark: 'Level 60. In one afternoon. I asked her how. She said nobody kept interrupting her.' },
    ],
    notes: [...f.shown.slice(0, 3).map((p) => SEEN[p]), ENDED[f.ending]],
    finding: 'Can come on again if she does her homework',
  };
}
/** Underneath, in biro. */
export const SIGNED = 'Seen and agreed. N. x   PS. What time are you on tomorrow?';
