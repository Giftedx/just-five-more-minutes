/**
 * Saturday. It has been his five minutes all week. These ones are hers.
 *
 * She has looked at the back of his head since Monday, and she has a list
 * with one thing on it. Everything here is what Nikki sees, thinks, and says
 * instead of what she thinks.
 */
import type { ExamineId } from './examine';
import type { Line } from './conversation';

const mike = (text: string, hold?: number): Line => ({ who: 'mike', text, ...(hold ? { hold } : {}) });
const mum = (text: string, mood: Line['mood'] = 'dry'): Line => ({ who: 'mum', text, mood });
/** Not out loud. */
const think = (text: string, hold?: number): Line => ({ who: 'mum', text: `(${text})`, thought: true, ...(hold ? { hold } : {}) });

export interface Remark {
  say: string;
  then: readonly Line[];
}
export interface Attempt {
  before: readonly Line[];
  options: readonly [Remark, Remark, Remark, Remark];
}

export const KNOCK = {
  knock: [mike('One sec.', 1.2), think('You give it one sec. You give it another one. You go in.')],
  walk: [mike("You're meant to KNOCK!", 1.4), think('You paid for this door.')],
} as const satisfies Record<string, readonly Line[]>;

/** Four goes at the back of a head. */
export const ATTEMPTS = {
  door: {
    before: [think('There he is. There the back of him is.')],
    options: [
      { say: 'Dinner in five minutes, love.', then: [mike('One sec.'), think('You have been keeping those. By your count he owes you nine days.')] },
      { say: 'How was your day?', then: [mike('Fine.'), mum("It's five to six, Mike. This IS your day."), mike("It's going fine.")] },
      { say: 'What did you have for lunch?', then: [mike('Combat.'), think('You saw the plate. It was toast. It was always going to be toast.')] },
      { say: 'Mike, the house is on fire.', then: [mike('One sec.'), think('You look round, just to check. It is not. That is almost a shame.')] },
    ],
  },
  beside: {
    before: [think('Up close he smells of toast. You used to be able to pick him up.')],
    options: [
      { say: "Look at me when I'm talking to you.", then: [mike('I AM looking.'), mum('At what?'), mike('…In your direction.')] },
      { say: 'What did I just say?', then: [mike('Dinner.'), mum('Before that.'), mike('…Dinner.'), think('He is right, is the annoying thing.')] },
      { say: "I'm going to count to three.", then: [mike('What happens at three?'), mum("I don't know, love. We've never got there."), mike('One sec.')] },
      { say: 'Derek and Janet say hello.', then: [mike('Who?'), mum('They were here LAST NIGHT. You passed Derek the peas.', 'shocked'), mike('Oh. Hello.')] },
    ],
  },
  combat: {
    before: [mike("I can't stop. I'm in combat.")],
    options: [
      { say: 'So you are.', then: [mike('I always SAY!'), mum('You do always say.', 'amused')] },
      { say: "Which one's you?", then: [mike('The one with the sword.'), mum('The little one?', 'amused'), mike('The HEROIC one.')] },
      { say: 'Mind his left.', then: [mike('…How do you know about his left?'), mum('Lucky guess.', 'amused'), think('Ten to ten, most nights. It is not a guess.')] },
      { say: 'Are you winning?', then: [mike("It's not about winning."), mike('…Yes.')] },
    ],
  },
  ask: {
    before: [think('You could mention the time. You could mention the socks. You get down on the carpet next to him instead.')],
    options: [
      { say: "Go on. What's that one do?", then: [mike("That's a hobgoblin. You have to get him by the bridge, or his mate comes, and THEN the Foreman comes, and he's got a hat…")] },
      { say: 'What do you like about it?', then: [mike("Dunno. You always know what you're meant to be doing. And it tells you when you've got better at it.")] },
      { say: 'Who do you talk to on here?', then: [mike("People. There's one in Grimsby whose mum makes him come off at six as well. He says it's basically the law.")] },
      { say: '(Say nothing. Watch.)', then: [think('A goblin falls over. Then another one.', 1.8), mike("…You can stay, if you want. You don't have to be asking me something.")] },
    ],
  },
} as const satisfies Record<string, Attempt>;

export type AttemptId = keyof typeof ATTEMPTS;
export const ORDER: readonly AttemptId[] = ['door', 'beside', 'combat', 'ask'];

/** If she looks, and there turns out to be nobody attacking him. */
export const VERDICT = {
  true: think('You look. He is. He is actually in combat. You think of all the other times, and feel you owe somebody an apology.'),
  false: think('You look. There is a tree. He is in combat with a tree.'),
} as const;

/** And then, with nobody having asked him to. */
export const TURNS: readonly Line[] = [
  think('That is more than he has said since Tuesday. You keep very still, in case it stops.'),
  mike('…Mum?'),
];
export const TURNED: readonly Line[] = [
  mike('What?'),
  mum('Nothing.', 'warm'),
  mike('Why are you looking at me like that?'),
  think('There he is.'),
];

/** Twenty-seven exposures. She was going to be sensible. */
export const FILM = {
  early: ['You have twenty-six of those. There is one left on the film. You can wait.', 'The back of his head, no. 27. No. You have been good about this.'],
  ready: 'One left on the film. Point it at him before he notices he is facing you.',
  waiting: ['Are you taking it or what?', "My face is getting tired.", "Mum. There's a goblin on me."],
  missed: 'Lovely. The wallpaper. It turns out they always put a spare one on the end.',
} as const;
export const SHOT: readonly Line[] = [
  mike("MUM! I wasn't READY!"),
  mum("No. That's what's nice about it.", 'amused'),
  mike('…Is it dinner?'),
  think('It is always nearly dinner. That is how you measure things now.'),
  mike('Can I just have five more minutes?'),
];

export type Ending = 'no' | 'five' | 'budge' | 'hers';
export const LAST: readonly (Remark & { id: Ending })[] = [
  { id: 'no', say: "No, love. It's on the table.", then: [mike('Okay.'), think('He gets up at the first No. You will be turning that over all evening.')] },
  { id: 'five', say: 'Go on, then. Five.', then: [mike('REALLY?'), mum("I'll tell them it's resting.", 'amused'), think('It is a casserole. It has been resting since four.')] },
  { id: 'budge', say: 'Budge up.', then: [mike("There's only one chair."), mum('There was only one chair last night, and we managed.', 'amused'), mike("…You're not touching the flax.")] },
  { id: 'hers', say: 'Can I have five more minutes?', then: [mike('Of what?'), mum('This.', 'warm'), mike("…Mum. You're being weird."), mike('…Okay.')] },
];

/** Things said to a monitor, about somebody tidying up behind him. */
export const TIDYING: readonly string[] = [
  'I was going to do that.',
  'I had a SYSTEM.',
  'That one was still going.',
  "…You've missed one.",
];
export const TIDIED = {
  half: 'You could ask him to do this. It would be quicker to raise another one.',
  all: ['Thanks, Mum.', 'He did not turn round. But you heard it. You will be telling Linda you heard it.'],
  scored: 'Straight in. He has not looked round, but his ears moved.',
} as const;
/** If his little man falls over while she is in the room. */
export const DIED = 'NO! …Nothing. Nothing happened.';
/** When her own five minutes have gone. */
export const HER_FIVE = 'Dinner is ready. You give yourself five more minutes. So that is where he gets it from.';

/** Along the bottom of the last one on the film. */
export const SATURDAY_PRINT = {
  face: 'The front of his head, no. 1.',
  missed: 'Mike, just out of shot. A very good likeness.',
} as const;
export const SATURDAY_SEEN = {
  face: 'Mike, in his chair, turned round for once and looking straight at the camera',
  missed: 'Part of a bedroom, slightly crooked. Mike is not in it',
} as const;

/** The same room, from five foot four and thirty-eight years. */
export const HER_EXAMINE: Readonly<Record<ExamineId, readonly string[]>> = {
  bed: ['You made this on Thursday. It has had an incident.', 'He came in with you every night until he was five. You did not know which one was the last one.'],
  desk: ['Your dad made this desk. He would like the mugs mentioned.', 'It is for homework. It has seen homework. They have met.'],
  monitor: ['It has seen more of his face this week than you have.', 'Six hundred pounds. For his education. You can hear it being educated.'],
  tower: ['INTERNET READY. You were not.', 'It hums all night. You used to come in to check on that sort of thing.'],
  modem: ['It screams, and then nobody can ring you. You have come round to it.', 'The phone bill has a page just for this.'],
  keyboard: ['There is an entire biscuit in there. You could rebuild it.', 'The W has worn off. He has gone forwards a great deal.'],
  mouse: ['You know exactly how this feels. You are not going to say why.', 'It is warm. It is always warm.'],
  chair: ['It spins. You waited until he was at school.', 'Bought to grow into. He is most of the way.'],
  poster: ['"Your goblins miss you." Well. Join the queue.', 'You asked him who the green one was. That was a good twenty minutes. That was a nice day.'],
  bandPoster: ['They look cold. None of them has a proper coat.', 'You have heard the record through the floor. You know all the words. You wish you did not.'],
  corkboard: ['RAID, RAID, dentist, RAID. The dentist is your handwriting.', 'You put his timetable up yourself. It is under a goblin.'],
  shelf: ['You read him the wizard one twice. He says he does not remember. He moved his lips.', 'The library has started writing to you personally.'],
  trophy: ['Egg and spoon, 1999. You cried. You said it was hay fever.', 'Third. He ran the wrong way for the first half, to wave at you.'],
  window: ['It is lovely out. You are not going to say it. You are going to stand here and not say it.', 'He could see the whole street from up here. He used to do the traffic report.'],
  curtain: ['Purple. He was six and very sure. You would buy them again.', 'They need a wash. So does everything they have ever touched.'],
  radiator: ['He has called it Gary. He does not know you know.', 'Three socks. You decide not to ask what happened to the fourth.'],
  rug: ['You know about the tea. You have always known about the tea.', 'Bought to hide the carpet. Nothing has been bought yet to hide the rug.'],
  door: ['KEEP OUT. The K is backwards. He was so cross you had to go and laugh in the airing cupboard.', 'You painted this. You were eight months gone. It was going to be a study.'],
  // There is only one of her here. This is the other one.
  mum: [
    'Thirteen. Yours. You could draw the back of that head from memory, and you cannot draw.',
    'There is a double crown just there. It has never once lain flat. Your dad had the same.',
    'He sits like a question mark. You have said. You will say again.',
  ],
  tray: ['You left this here as a hint. It has been here since the spring.', 'Mugs go on this. You wrote that on a note. The note is under a mug.'],
  bin: ['Empty. Around it, not empty. He is good at so many things.', 'You bought the big one, so he could not miss.'],
  basket: ['You could cry, and then you would have to wash that as well.', 'It goes down full and comes up folded. He thinks it is the basket that does it.'],
  mug: ['One of eleven. You own twelve. You have made your peace with the twelfth.', 'BEST MUM. He saved up. You got it back four weeks later with something living in it.', 'There is a skin on that you could write on.'],
  wrapper: ['Prawn cocktail. Before dinner. He will still eat dinner. It has to go somewhere.', 'You hid these behind the bleach. He found them behind the bleach.', 'Sharing size.', 'That was yours. That was for after nine o\'clock.', 'You could follow these to wherever he is. You have done.'],
  hoodie: ['It smells of him. You are not going to do anything about that. You are going to wash it.', 'It was too big in September.'],
  sock: ['One sock. You have a drawer of these downstairs. It is like a bus stop.', 'Still warm. How is it still warm.'],
  shirt: ['The ink will not come out. You tried milk. Linda said milk.', 'Fourteen to fifteen years. He is thirteen. You keep having to go up a shelf.'],
  duvet: ['Planets. He knew all of them. He knew which one you were.', 'You could tuck this in. You could just do one corner and nobody would say anything.'],
  lamp: ['For reading. He does read. It is mostly health bars.', 'You used to turn this off at eight, after he had gone. He used to turn it on again. You let him.'],
  clock: ['Five minutes fast. That was you. He worked it out in a day and never said.', 'Nearly six. It has been nearly six for thirteen years.'],
  calendar: ['October. Every square is something for him, and then on Friday it was the Hendersons.', 'His next birthday is on the one after this. You have not turned it over yet.'],
  phone: ['It might be Linda. It is always Linda.', 'Your own mother rings on Sundays. You always tell her you will be one sec.'],
  beanbag: ['You sat in that once. He had to pull you out. You both had to have a biscuit.', 'It used to come up to his chin.'],
  slippers: ['They fitted at Easter.', 'He wears them on the landing at midnight so that you will not hear him. You hear him.'],
  wall: ['Magnolia. He asked for black. You are still in talks.', 'You could hear him through this when he was tiny. You can hear goblins now. It is still him.'],
  heights: ['Every birthday, first thing, in his socks. This year he had to do yours.', 'Seven was tiptoes. You knew. You let him have it.'],
  floor: ['Under all this there is a carpet. You remember choosing it.', 'You stood on a brick here in 1998 and said a word he still brings up.'],
  ceiling: ['Stars. You did those on a stepladder. He moved them about later. It is a sword now. It was a good swan.', 'You both used to lie there and look at that. It was free.'],
  football: ['He asked for it. He was out there with it every night for a week.', 'His whole team is on this. It says Mike eleven times.'],
  note: ['Your own handwriting. You were being very reasonable.', 'You underlined it. You remember how that felt. It felt good.'],
  swordProp: ['That is your good foil.', 'He made that. With his hands. You are furious and you are never throwing it away.'],
  axeProp: ['So that is what happened to the lollies.', 'Nine lolly sticks. He would have had to eat nine lollies. He must have been so brave.'],
  shieldProp: ['THERE is the cabinet door.', 'He has painted something on it. It might be a frog. It might be you.'],
  capeProp: ['That is a guest towel. It has never met a guest.', 'He wears it when he thinks you are out. He does a little turn.'],
  hatProp: ['From your cracker, last Christmas. You thought it had gone in the bin.', 'It suits him. It suited you.'],
  cds: ['You lent him one of these. It says MIX. So did yours.', 'There is one of yours in there. He can keep it. He can never say so.'],
  photoBeach: ['Whitby, 1998. He held your hand all day because he did not trust the sea.', 'You asked a man with a dog to take it. Good man. Good dog.'],
  photoTelly: ['Christmas 1994. He was three. That was the good side even then.', 'You took it from the doorway. You have been standing in doorways for ten years.'],
  photoSchool: ['They sent four of these home and he blinked in all of them. You bought all four.', 'He combed that himself. With water. And, he thinks you do not know, with your hairspray.'],
};

export const HIS_FACE = ['He has your eyes. Nobody has pointed it out this week, because nobody has seen them.', 'There he is.'] as const;

export interface EssayFacts {
  knocked: boolean;
  /** Things she picked up, out of how many. */
  tidied: number;
  things: number;
  /** Which of the four things she asked him, once she had sat down. */
  asked: number;
  photo: 'face' | 'missed';
  ending: Ending;
}

const ASKED: readonly string[] = [
  'Nobody ever asked Henry VIII what a hobgoblin does. My mum did. I told her for quite a long time and she did not look at the clock.',
  'People only ask what the Tudors did. My mum asked me what I like about it, which is a different question and harder.',
  'The Tudors did not know anybody in Grimsby. My mum wanted to know who I talk to. She said he could come for tea.',
  'The Tudors were always shouting. My mum came and sat on the floor and did not say anything. It was actually fine.',
];
const ENDED: Readonly<Record<Ending, string>> = {
  no: 'Then it was dinner. She only had to say it once.',
  five: 'Then she gave me five more minutes, which Henry VIII never gave anybody.',
  budge: 'Then she had a go. She sold my flax AGAIN.',
  hers: 'Then she asked if SHE could have five more minutes. They were of me. I said okay.',
};

/** History, Year Eight. Due Monday. Begun, at the latest count, on the Monday before. */
export function essay(f: EssayFacts): { title: string; body: readonly string[]; words: number } {
  const all = f.tidied >= f.things && f.things > 0;
  const body = [
    'The Tudors were quite like my mum. They were in charge of everything, and they had a lot of rules about plates.',
    `${f.knocked ? 'Henry VIII did not knock. My mum does knock, but she is already in when she does it.' : 'Henry VIII did not knock. Neither does my mum. She says she paid for the door.'} ${
      all ? 'When she walks through a room it goes tidy behind her, like a snail, but the opposite.'
        : f.tidied > 0 ? `She took ${f.tidied === 1 ? 'one of my things' : `${f.tidied} of my things`} away, which in history is called a tax.`
          : 'She did not touch any of my mugs, which in history is called a peace.'}`,
    ASKED[f.asked] ?? ASKED[0]!,
    `${f.photo === 'face' ? 'She took a photo of me and I look weird in it. She says it is the best one she has got.' : 'She took a photo of me. I am not in it. She says she can tell.'} ${ENDED[f.ending]}`,
    'In conclusion, the Tudors finished in 1603. My mum has not finished. She says she will let me know.',
  ];
  return { title: 'The Tudors', body, words: body.join(' ').split(/\s+/).length };
}

/** In red. At the kitchen table. After he had gone up. */
export const MARKED = 'Not strictly about the Tudors. I am keeping a copy.';
