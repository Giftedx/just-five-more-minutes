/**
 * Everything Mum and Mike say to each other. Pure data.
 *
 * The four replies always keep their shape, because the household runs on
 * precedent: 1 stalls, 2 pleads combat, 3 pleads economics, 4 reaches for a
 * principle. What they never do is repeat the same words twice in a week.
 */
import type { LineId } from '../director/director';
import type { GearId } from '../mmo/sim/types';

export interface Reply {
  /** What Mike says. */
  say: string;
  /** What Mum says back. She always gets the last word. */
  mum: string;
}

export interface Exchange {
  /** Mum, unbothered. */
  mum: string;
  /** Mum, once she is onto you. */
  cross: string;
  /** What reaches a boy who is not listening. */
  heard: string;
  replies: readonly [Reply, Reply, Reply, Reply];
}

export type NightScript = Record<LineId, Exchange>;

const r = (say: string, mum: string): Reply => ({ say, mum });

const MONDAY: NightScript = {
  intro: {
    mum: "Dinner's in five minutes, love. Casserole. Give this room a quick tidy, would you?",
    cross: "Dinner in five, Mike. And the room. I'm asking nicely, which is a limited-time offer.",
    heard: '…five minutes… …castle roll…',
    replies: [
      r('One sec!', "That's what you said in March."),
      r("I'm in combat!", 'So I see. Is the green one winning?'),
      r('The economy needs me!', "It's Monday, love. The economy's had worse."),
      r("It's basically historical preservation!", "So's that mug, by now."),
    ],
  },
  mugs: {
    mum: 'Could you move those mugs before one of them starts paying rent?',
    cross: "The mugs, Mike. I know you heard me. The door isn't that thick.",
    heard: '…thugs… …paying rent?',
    replies: [
      r('Just finishing this goblin!', "You've been finishing that goblin since half past four."),
      r("I can't, I'm in combat!", "It comes up to your knee, love. You'll manage."),
      r('Those mugs are long-term assets.', "One of them's got fur. That's livestock."),
      r("I'm letting the tea mature.", "It's not a cheddar, Mike."),
    ],
  },
  wrappers: {
    mum: 'Is the bin full, or are the wrappers just choosing not to participate?',
    cross: 'Wrappers. Bin. They are eighteen inches apart. I measured.',
    heard: '…gin… …rappers… …participate?',
    replies: [
      r('Two minutes!', "It's a bin, not a bank. You don't need an appointment."),
      r("Something's biting me!", "That'll be whatever's living under the wrappers."),
      r("I'm keeping them. They're packaging.", 'For what? Are you posting a crisp?'),
      r("It's a system. It's all categorised.", "'Floor' isn't a category."),
    ],
  },
  laundry: {
    mum: "Laundry in the basket, please. I'm not asking you to defeat it, just contain it.",
    cross: 'The laundry has achieved structure, Mike. Deal with it before it votes.',
    heard: '…quandary… …defeat it…',
    replies: [
      r("I'm literally about to!", "You've been literally about to since the summer holidays."),
      r('Mum! Goblin! Right now!', "He's wearing cleaner pants than you are."),
      r("It's not dirty, it's pre-owned.", "By you. That's the issue."),
      r("That jumper's load-bearing.", "Then we'll find out what it was holding up."),
    ],
  },
  warn: {
    mum: 'One minute! Save your goblin spreadsheet and wash your hands.',
    cross: 'One minute. The casserole waits for no goblin.',
    heard: '…win it!… …shave your goblin…',
    replies: [
      r("I've only just sat down!", "You've had four minutes. They were lovely. They're gone."),
      r("You can't pause it, it's online!", "You can't pause gravy either."),
      r("I'm THIS close to a sword.", "I've got a knife AND a fork down here."),
      r('History will remember this moment.', 'History can lay the table.'),
    ],
  },
  inspect: {
    mum: 'What exactly is happening in here?',
    cross: 'What exactly is happening in here?',
    heard: '…what exactly…',
    replies: [
      r('Homework!', 'Mm.'),
      r('Research.', 'Mm.'),
      r('Business studies.', 'Mm.'),
      r('Nothing.', 'Mm.'),
    ],
  },
};

const INSPECT: Exchange = {
  mum: 'Right. What exactly is happening in here?',
  cross: 'Right, Mike. Talk me through what I am looking at.',
  heard: '…right… …looking at…',
  replies: MONDAY.inspect.replies,
};

const TUESDAY: NightScript = {
  intro: {
    mum: "Bins go out tonight. And I've put yesterday's report on the fridge. We'll say no more about it.",
    cross: "Bins night. After yesterday I'm calling this a fresh start. With supervision.",
    heard: '…twins go out… …on the fridge…',
    replies: [
      r('Down in a sec!', 'Is this a new sec, or the one from yesterday?'),
      r("I'm fighting!", "You're sitting, love. It's mostly sitting."),
      r("I'm buying a hatchet.", "You want to start that sentence with 'in the game', Mike."),
      r('Bins are a social construct.', "They're a social construct with a collection day."),
    ],
  },
  mugs: {
    mum: 'Mugs again. I took three down yesterday. There are three. Explain that to me.',
    cross: 'The mugs are back, Mike. At this point I think they live here and we visit.',
    heard: '…hugs again… …explain that…',
    replies: [
      r("I'll get them in a minute!", "In a minute they'll have had children."),
      r("Can't! Being attacked!", 'Then lead him downstairs and he can carry the mugs.'),
      r('They respawn.', 'Then they can respawn in the sink.'),
      r("It's basically archaeology.", 'Then get your little trowel and bring them down.'),
    ],
  },
  wrappers: {
    mum: 'Could you make that bed? It looks like it lost an argument.',
    cross: "The bed, Mike. You said it was 'airing'. That was Saturday.",
    heard: '…bake that bread?… …lost a marmot…',
    replies: [
      r('I was just about to!', 'And yet here we both are.'),
      r('Mid-fight, Mum!', 'So was the bed, by the look of it.'),
      r("I'll only unmake it in four hours.", "You'll only be hungry again tomorrow. Shall I not bother?"),
      r("It's airing. Airing's good for it.", "It's aired. It's been aired. It's practically a beach."),
    ],
  },
  laundry: {
    mum: 'Wrappers in the bin before the lorry comes. All of them. Yes, even that one.',
    cross: 'The lorry comes at seven. The wrappers are going tonight, Mike. One way or another.',
    heard: '…slippers… …the lorry…',
    replies: [
      r('Just this one tree!', "There's a lot of trees, love. I've seen the map."),
      r('If I stop now I die!', "You'll wake up by that little campfire. You always do."),
      r("They're holding their value.", "Then you'll be thrilled about recycling."),
      r("That one's got sentimental value.", "It's a crisp packet, Mike."),
    ],
  },
  warn: {
    mum: "One minute! And if you hear the lorry early, that's between you and your conscience.",
    cross: 'One minute. The bins are ready. You could learn from the bins.',
    heard: '…spinach!… …your conscience…',
    replies: [
      r('Just one more log!', "That's what the trees said."),
      r("It won't let me log out!", "It's a computer, love. Not a hostage situation."),
      r('The price of logs is about to go up!', 'So is the price of sausages. Down. Now.'),
      r("You can't rush greatness.", "I'm not rushing greatness. I'm rushing you."),
    ],
  },
  inspect: INSPECT,
};

const WEDNESDAY: NightScript = {
  intro: {
    mum: "If the phone rings it's your Auntie Carol, and I'm taking it. Whatever you're doing on there, brace it.",
    cross: "Auntie Carol's ringing tonight. The line is mine, Mike. I pay for it. I gave birth to it, basically.",
    heard: '…phone sings… …a barrel…',
    replies: [
      r('Can she ring in an hour?', "She can't. She's got her candle thing at seven."),
      r("I'll be cut off mid-fight!", "That's what Carol said about her marriage."),
      r("That's peak trading time!", "You tell Carol she's off-peak. Go on. I'll wait."),
      r('What if we got broadband?', 'What if you got a paper round?'),
    ],
  },
  mugs: {
    mum: "Mugs down before she rings, please. I'm not narrating your crockery to Carol.",
    cross: 'Mugs, Mike. Before Carol hears me ask twice and rings your nan.',
    heard: '…plugs down… …your rockery…',
    replies: [
      r("I'm on my way!", 'I can hear you not moving.'),
      r("There's one goblin left!", "There's always one goblin left. That's how they get you."),
      r("I'm diversifying into mugs.", 'Diversify them into the sink.'),
      r("Tell her it's an installation.", "She'd believe it. She's got a hen made of spoons."),
    ],
  },
  wrappers: {
    mum: "Laundry in the basket while you're up. It's becoming structural.",
    cross: "The laundry, love. Carol asked how you were. I said 'buried'.",
    heard: '…Audrey in a casket…',
    replies: [
      r("As soon as I'm back on!", 'You were never this keen on Grandad.'),
      r("I'm fighting for my life here!", "You're fighting a small green man in a nappy."),
      r("Supply's up. Demand's down.", 'My demand has been very consistent, actually.'),
      r('I know exactly where everything is.', "So do I. It's on the floor."),
    ],
  },
  laundry: {
    mum: "And straighten that bed. I've just told Carol you've 'really turned a corner'.",
    cross: 'The bed. Now. I describe this house to people, Mike.',
    heard: '…that bread… …burned a corner…',
    replies: [
      r("I'll do it after!", "After what? There's always an after with you."),
      r('Hang on, hang on, hang on—', "I've been hanging on since 1991."),
      r("That's false advertising.", "It's marketing. Do the bed."),
      r('Making beds is a social contract.', "And you're in breach."),
    ],
  },
  warn: {
    mum: "One minute! Carol says hello. I said you were revising. Don't make me a liar.",
    cross: 'One minute. I told Carol you were thriving. Some evidence would help.',
    heard: '…Carol says jell-o…',
    replies: [
      r('Tell her one sec!', 'I told her. She laughed for quite a while.'),
      r('I only just got back ON!', "And now you're getting back off. Lovely symmetry."),
      r('I lost thirty seconds of income!', 'I lost my thirties. Come and eat.'),
      r("I AM revising. It's medieval.", "Then you'll know what they did to boys who missed dinner."),
    ],
  },
  inspect: INSPECT,
};

const THURSDAY: NightScript = {
  intro: {
    mum: "It's Thursday. I've noticed things. I'd like to spend this evening un-noticing them.",
    cross: "It's Thursday. I've made a list. I've laminated it.",
    heard: "…it's thirsty… …things…",
    replies: [
      r('Five seconds!', "I'll be counting them. Out loud. On the stairs."),
      r('Bad time! Goblins!', "I know. It sounds like a typewriter's having a breakdown up here."),
      r('My portfolio is at a delicate stage.', 'So was the Titanic.'),
      r("Define 'things'.", "Page one: 'Smell'."),
    ],
  },
  mugs: {
    mum: 'Wrappers first. Including the ones by the bed. Yes. I know about those.',
    cross: 'The bedside wrappers, Mike. I hoovered around them once, out of respect. Never again.',
    heard: '…clappers first… …I know…',
    replies: [
      r("I'm doing it now!", "I'm looking at you, love. I'm looking at you not doing it."),
      r("They'll overrun the camp!", "They've overrun the carpet."),
      r('Those are vintage.', "One says 'best before 2001'. So, yes."),
      r('How do you KNOW these things?', "I'm your mum. I've got the whole map uncovered."),
    ],
  },
  wrappers: {
    mum: 'Open those curtains. It looks like a burrow in here. A burrow with a modem.',
    cross: 'Curtains, Mike. Open. The neighbours think we lost a family member.',
    heard: '…those certain… …a burrito…',
    replies: [
      r("In a minute, there's a glare!", "That's called the sun. It was here first."),
      r("It'll break my concentration!", "It's a goblin, love, not keyhole surgery."),
      r('Darkness saves electricity.', "That computer's been on since Sunday."),
      r("I'm nocturnal.", "You're thirteen."),
    ],
  },
  laundry: {
    mum: "Laundry, please. The pile's got a silhouette now. I think it waved.",
    cross: 'The laundry. I saw it move, Mike. We move it first.',
    heard: '…pastry, please… …it waved…',
    replies: [
      r('Coming, coming, coming!', "Three 'comings'. No footsteps."),
      r("I'll lose my streak!", "Your longest streak is not doing laundry. Lose that one."),
      r('That pile is appreciating.', 'Nobody is appreciating that pile.'),
      r("It's camouflage. For the room.", "It's working. I've not seen the floor since Easter."),
    ],
  },
  warn: {
    mum: "One minute. And let's all be doing what we say we're doing.",
    cross: 'One minute. Consider everything from here an open-book exam.',
    heard: '…Juan, a minuet…',
    replies: [
      r('Nearly done, I swear!', "Don't swear. And don't 'nearly'."),
      r("It's a boss fight!", "I'm a boss fight."),
      r("I'm this close to a cape!", "You've got a perfectly good anorak."),
      r('Time is an illusion, Mum.', "Gravy isn't."),
    ],
  },
  inspect: INSPECT,
};

const FRIDAY: NightScript = {
  intro: {
    mum: "The Hendersons are here at six. Whole room, best behaviour. Think of it as a… what is it. A quest.",
    cross: "The Hendersons. Six o'clock. If this room embarrasses me, the modem sleeps in the shed.",
    heard: '…the hen dancers… …a quest…',
    replies: [
      r('Accepted! One sec!', "I've read the manual, Mike. Quests have an end."),
      r("It's double XP, I can't stop NOW!", "It's double Hendersons. Neither can I."),
      r("What's the reward?", "Dinner. And I don't sell you."),
      r('The Hendersons are optional content.', "They're the bit you can't skip, love."),
    ],
  },
  mugs: {
    mum: "Mugs. Janet Henderson counts them. She says she doesn't. She counts them.",
    cross: "Mugs. Down. Janet's bringing her own coasters. It's a statement.",
    heard: '…bugs… …Janet… …counts them…',
    replies: [
      r('Right after this kill!', "That goblin's got a family. So have you. Yours is downstairs."),
      r("I've got aggro!", "You've got aggro? I've got Janet."),
      r('What are mugs going for these days?', 'About three hundred gold and your modem.'),
      r("Tell Janet they're decorative.", "She brought coasters, Mike. We're past decorative."),
    ],
  },
  wrappers: {
    mum: "Every wrapper, love. There's five food groups on that floor and two of them are orange.",
    cross: 'The wrappers. All five. I am not explaining this carpet to Derek Henderson.',
    heard: '…every raptor… …two are orange…',
    replies: [
      r('Give me ten seconds!', "I'll give you eight and a look."),
      r("They keep respawning!", "The goblins or the wrappers? Because I've noticed both."),
      r('I could sell these.', "To who, Wyn? He's not daft."),
      r('Derek will understand.', 'Derek irons his jeans.'),
    ],
  },
  laundry: {
    mum: 'Laundry away, quick. I need that basket for the good towels.',
    cross: 'Laundry. Basket. The good towels are waiting and they outrank you.',
    heard: '…the good owls…',
    replies: [
      r("I've nearly got the hat!", "You've GOT a hat. Nana knitted it."),
      r("I'm on two health!", "Then eat something. It's dinner. It's all joined up, this."),
      r('Since when do we have good towels?', "Since always. They're not for you."),
      r('The floor IS a basket, philosophically.', "I've thought about it. For thirteen years I've thought about it."),
    ],
  },
  warn: {
    mum: "One minute! They're pulling into the drive! Save the goblins! Save them FASTER!",
    cross: "One minute! That's their car! Whatever you're saving, SAVE IT!",
    heard: '…save the goblins!… (she did say that)',
    replies: [
      r("But it's FRIDAY!", "I know, love. I know. But there's a quiche."),
      r('Cover me!', "I've got the door. Go, go, go."),
      r("It's nine hundred for a paper hat!", "There's a box of crackers in the loft. You only had to say."),
      r("It's not just a game, you know.", "I know it isn't. Wash your hands."),
    ],
  },
  inspect: {
    mum: 'They are three minutes away and I can hear clicking. Talk to me.',
    cross: 'They are three minutes away, Mike. Tell me that is a very loud pen.',
    heard: '…three minutes… …a very loud pen…',
    replies: MONDAY.inspect.replies,
  },
};

export const SCRIPT: readonly NightScript[] = [MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY];

// ----- when Mum can see the screen ------------------------------------------

/** What the avatar is visibly doing while Mike claims otherwise. */
export type Activity =
  | 'combat' | 'chop' | 'fish' | 'cook' | 'pick' | 'mine' | 'trade' | 'chat' | 'walk' | 'idle'
  | 'offline' | 'homework' | 'away';

/** "I'm in combat!", he said, picking flowers. */
export const NOT_COMBAT: Readonly<Record<Exclude<Activity, 'combat'>, readonly (readonly [first: string, again: string])[]>> = {
  chop: [
    ["That's a tree, Mike. It isn't even hitting back.", "Still the tree, then. Give it a minute, it might be shy."],
    ["You're up against a tree. I'd back the tree.", "Same tree. I'd say you've made your point."],
    ["That's gardening.", "That's MORE gardening. You won't even do the bins."],
  ],
  fish: [
    ["You're fishing. It's the least combat there is.", "The fish have regrouped, have they?"],
    ["That's a fishing rod, love.", "Has the fish got a sword?"],
    ["You're sat by a pond.", "Still a pond. A tense one, I'll give you."],
  ],
  cook: [
    ["You're cooking. On there. While I cook. Down here.", "If that's combat, love, so's this dinner."],
    ["That's a frying pan.", "I've got one of those down here. It's never once attacked me."],
    ["You're making tea. We're both making tea. Only one of us is getting anywhere.", "You've burnt that one. I can see it from here."],
  ],
  pick: [
    ["You're picking flowers, love.", "More flowers. Vicious, are they?"],
    ["Those are flowers. Pretty ones. Nobody's in danger.", "What are they going to do, wilt at you?"],
    ["It's a meadow, Mike. You're frolicking.", "Still frolicking."],
  ],
  mine: [
    ["You're hitting a rock. The rock is not in combat.", "The rock again. Is it winning?"],
    ["That's a rock. It's been there longer than Yorkshire.", "I don't think it knows you're cross with it."],
    ["You'll do a shift down a mine but you won't pick a sock up.", "Your great-grandad did that for real. HE made his bed."],
  ],
  trade: [
    ["You're shopping.", "That's still a shop, Mike. I've BEEN in shops."],
    ["That's a till.", "Is it the sales? Then I might believe you."],
    ["You're talking to a man about a jumper.", "Is he armed, this shopkeeper?"],
  ],
  chat: [
    ["You're chatting. There's words coming out of his head.", "Still nattering. You get that from Carol."],
    ["You're having a conversation, love. With somebody called steve.", "And how IS steve?"],
    ["I know what typing looks like. I did it for nine years.", "Eighty words a minute, and not one of them's a Tudor."],
  ],
  walk: [
    ["You're going for a walk. Lovely. Now do one up here.", "You're walking the other way now. That's just a longer walk."],
    ["You're strolling.", "You can stroll to the landing."],
    ["That's more steps than I've seen you do since August.", "Look at you, getting your fresh air."],
  ],
  idle: [
    ["You're stood in a field.", "Same field. I'm starting to recognise the trees."],
    ["You're not moving. Either of you.", "I've seen more combat in a garden centre."],
    ["He's just stood there. He's got your posture.", "Still stood there. Bless him."],
  ],
  offline: [["It says 'connection lost', love.", "With who? It's not plugged into anything."]],
  homework: [
    ['With the Tudors?', "Henry the Eighth's been dead for ages. You've got time."],
    ["With an ESSAY?", "I know. I hated history too. Three sentences, then mugs."],
  ],
  away: [
    ["You're not even AT the computer, Mike.", "I can see both your hands, love."],
    ["With what, the carpet?", "You're stood in front of me."],
    ["You're over HERE.", "Is it in the room with us now, the combat?"],
  ],
};

/** Third time of asking for the same excuse in one evening. After that she lets it go. */
export const AGAIN: readonly (readonly [string, string, string, string])[] = [
  [
    "That's sec number three. We've nearly got ourselves a minute.",
    "That's three wars since you got in from school.",
    "That's three economic crises before dinner. I'd fire the chancellor.",
    "That's three grand principles and no socks.",
  ],
  [
    'Three secs. I could have done all of the bins in those.',
    "Third war tonight. Do they know it's a Tuesday?",
    'Third crash of the evening. And you still want pocket money.',
    "Three philosophies and a crisp packet. That's your whole generation, that is.",
  ],
  [
    "Sec number three. I'll tell Carol to ring back in 'one'.",
    "That's three battles. Even Nelson stopped for a sit-down.",
    "Three times you've mentioned money, and not once was it the phone bill.",
    "That's a third principle. Carol's got a cushion that says that.",
  ],
  [
    "Three. I've been keeping a tally. I'm running out of wall.",
    "Combat, for the third time. I've got you down as 'combat (alleged)'.",
    "The economy again. It's always the economy. It's never the washing-up.",
    "Three principles. I've only got the one. It's 'floor'.",
  ],
  [
    "Sec three. The Hendersons don't do secs. They do 'promptly'.",
    'A third war. Derek was nearly in the Territorials. You can swap stories.',
    "Third crisis tonight. Derek's in insurance. Come down and frighten him.",
    'You can have all three of those principles with a bit of quiche.',
  ],
];

/** Comes before the opener from Tuesday onward, once the lies have a running total. */
export const LIE_REMINDER: readonly string[] = [
  '',
  "You owe me {n} 'one secs' from this week, by the way. I've been keeping them.",
  "That's {n} 'one secs' you owe me now. There's interest on those.",
  "Your 'one secs' are up to {n}. They've got their own page.",
  "{n} 'one secs' this week, Mike. I could have had a weekend in Whitby.",
];

// ----- the inspection ---------------------------------------------------------

export type InspectionState = 'homework' | 'flipped' | 'caught' | 'tidying';

export const INSPECTION_RETORTS: Readonly<Record<InspectionState, readonly [string, string, string, string]>> = {
  homework: [
    "'The Tudors were'. That's it? That's the essay?",
    "Into what? It says 'The Tudors were' and then it stops.",
    "It says 'Tudors' at the top, love.",
    'First honest thing I have ever seen on that screen.',
  ],
  flipped: [
    "That was a goblin a second ago. I watched it become Henry the Eighth.",
    'That document arrived very suddenly for a document.',
    'You pressed something. I heard it. It had guilt on it.',
    "Nothing, he says. At nine hundred words a second.",
  ],
  caught: [
    'Is the goblin in the homework?',
    'Into what, hats?',
    'That is a frog in a skirt, Mike.',
    "It's a very green nothing.",
  ],
  tidying: [
    "You're stood up. In your room. Tidying it. Are you ill?",
    'Research into the floor. Good. Publish it.',
    "Well, business is picking up. So are you. I'm quite moved.",
    "No. No, that's something. That's… carry on. I'll be downstairs. I might ring Carol.",
  ],
};

/** The next time she does it, she has had a day to think. */
export const INSPECTION_AGAIN: Readonly<Record<InspectionState, readonly [string, string, string, string]>> = {
  homework: [
    "'The Tudors were' again. What WERE they, Mike? Two days, I've been on edge.",
    "Janet's boy did his on the Romans. His has a second sentence.",
    'Leave that up. If they come in here, I want them to see it.',
    "Good. If Derek asks, you're gifted.",
  ],
  flipped: [
    'You did that with one finger. If you could only do the hoovering with one finger.',
    "There he is, King Henry. Always turns up when I do.",
    "Quicker than yesterday. You've been practising. Not the essay. That.",
    "Keep Henry up till they've gone. That's not advice. I never said that.",
  ],
  caught: [
    'Then the Tudors were a lot shorter than they let on.',
    'If they ask, it is a screensaver. If THEY ask.',
    'Business. In a field. With a mallet.',
    "There's a small green nothing waving at me.",
  ],
  tidying: [
    'You heard me coming up the stairs and you were ALREADY doing it? Say that again for the Hendersons.',
    "Don't stop. Don't look at me. Just keep doing whatever this is.",
    "I'm going to go and stand on the landing and have a little moment.",
    "That's the nicest nothing you've ever done.",
  ],
};

// ----- things she can see from the doorway --------------------------------------

type Physical = 'mugs' | 'wrappers' | 'laundry' | 'bed' | 'curtains';

/** "One sec!", he said, holding the thing. */
export const IN_HAND: Readonly<Partial<Record<Physical, string>>> = {
  mugs: "You're holding one, love. You've done the hard part. It's just legs now.",
  wrappers: "It's in your hand, Mike. The bin's right there. I believe in you.",
  laundry: "You're wearing half of it on your arm. Follow through.",
};
/** One observation each, once a night, and never the same way two nights running. */
export const NOTICED = {
  carrying: [
    "You've got it in your hand. You're arguing with me and you've got it in your hand.",
    "It's halfway there, love. You're having this row with a job you've nearly finished.",
  ],
  half: [
    "There were {total}. Now there's {left}. You were doing so well.",
    '{left} to go out of {total}. Even your goblins get finished off.',
    "You did some of them. I noticed. {left} left. I'll notice that too.",
  ],
  dead: [
    "You're dead, Mike. I heard it. I'd call that more of a former combat.",
    "You WERE in combat. Now you're in a queue to be in combat.",
  ],
  losing: [
    "And losing, by the look of it. The houseplant's got more health than that.",
    "Not for much longer, you're not. Look at that little red bar.",
  ],
  rich: [
    '{gold} gold. And you still owe me a pound.',
    "{gold} gold on there, and I'm buying your socks.",
    "You're worth {gold} gold. I'm worth a hand with this.",
  ],
  poor: [
    "You've got {gold} gold, love. That's not an economy. That's down the back of the settee.",
    "{gold} gold. The economy's had a quiet one, then.",
  ],
} as const satisfies Record<string, readonly string[]>;
/** She came up for a word and found this. */
export const FOUND_CARRYING: readonly string[] = [
  "You're carrying {thing}. On purpose. …Hang on, I want to remember this.",
  "Is that {thing}? Moving? And I haven't even raised my voice?",
  "You've got {thing} with you. Don't explain it. Carol will only ask me to prove it.",
  "You're holding {thing}. I haven't got a page for this.",
  "That's {thing}, that is. With company coming. …I'm not crying, it's the onions.",
];
export const FOUND_DOING_IT: readonly string[] = [
  "I came up to ask about {thing}, and it's in your hand. …No, don't mind me. I'm just going to stand here a minute.",
  "I was coming up about {thing}. You're ahead of me. Nobody in this house is ever ahead of me.",
  "I came about {thing}, and there it is in your hand. I'll go and practise looking surprised.",
  "Fourteen stairs, to say '{thing}'. And you've got it. I'm not even cross. I'm just puffed.",
  "I came up to shout about {thing}. I'd taken the breath and everything. …I'll use it on the quiche.",
];

/**
 * The door is behind him and to the left, and her distance glasses are on.
 * What he has been typing, read back to him in his mother's voice.
 */
export const READ_ALOUD: Readonly<Record<'mum' | 'nikki' | 'brb' | 'rude' | 'plain', readonly string[]>> = {
  mum: [
    "'{said}'. I CAN read, you know. I taught you.",
    "'{said}'. Oh, I've made the news, have I?",
    "'{said}'. Tell them I say hello. Go on. H, E, L…",
    "'{said}'. That's about me, that is. That's going at the front of the list.",
    "'{said}'. Now tell them I've got a quiche in.",
  ],
  nikki: [
    "'{said}'. It's MUM to you. Nikki's for people who've brought their mugs down.",
    "'{said}'. Who told you my name? …It'll have been your nan.",
    "'{said}'. Only Carol calls me Nikki. Carol, and the bank.",
    "'{said}'. Two Ks in Nikki. If I'm going in the evidence, spell me right.",
    "'{said}'. It's Nikki to the Hendersons. It's 'yes, Mum' to you.",
  ],
  brb: [
    "What's 'B, R, B'? …'Be right back'. From WHERE? You've not been anywhere.",
    "You've told THEM you'll be right back. You've never once told me.",
    "'Be right back', it says. Good. Off you go. I'll mind your goblin.",
    "'{said}', it says. I've been timing it. You haven't gone yet.",
    "'{said}'. That's more notice than anybody else has had off you all week.",
  ],
  rude: [
    "What's all the stars? …What were they BEFORE they were stars, Mike?",
    "It's put stars over your language. The GOBLINS have got standards.",
    "Little stars. I know exactly how many letters that is, love.",
    "It's starred that out. I've put it on the list. In full.",
    "No stars while the Hendersons are here, please. Derek's a governor.",
  ],
  plain: [
    "'{said}'. …Is that to me, or to the goblin?",
    "'{said}'. So THAT'S what you all talk about. I'd thought football.",
    "'{said}'. I'm reading that one out to Carol. She'll want it on a cushion.",
    "'{said}'. I've written that down. I don't know what it's evidence of yet.",
    "'{said}'. If the Hendersons ask, that's French.",
  ],
};

// ----- in writing ----------------------------------------------------------------

/** Three lines at most, because it is a Post-it, and because she is cross. */
export const NOTES: Readonly<Record<Physical, readonly string[]>> = {
  mugs: ['MUGS', 'Still.', 'Mum x'],
  wrappers: ['BIN', "It's the round one.", 'Mum x'],
  laundry: ['LAUNDRY', "It won't walk. (Yet)", 'Mum x'],
  bed: ['BED', 'The big soft one.', 'Mum x'],
  curtains: ['CURTAINS', 'Sun sold separately.', 'Mum x'],
};
/** Said while pressing down the sticky edge, firmly, with a thumb. */
export const STICKING: readonly (readonly [mum: string, mike: string, last: string])[] = [
  ["There. Now it's in your game.", "That's my MINIMAP!", "Then you won't get lost on the way to {thing}."],
  ["You'll look at anything if it's on that screen. So.", "I can't see where I'm going!", 'To {thing}. It says so on the note.'],
  ["It's wireless, this. Doesn't even need the phone line.", 'How do I close it?', 'You do {thing}.'],
  ["I said I'd put it in writing.", 'Is it laminated?', 'The next one will be.'],
  ["It's a quest marker. I looked it up.", '…That is actually quite good.', "I know. The reward's dinner. It starts with {thing}."],
];
export const STICKING_AGAIN: readonly string[] = [
  'And a friend for it. You like collecting things.',
  "That's two. They come in packs of a hundred and there's nothing on telly.",
  "Second notice. The third one's just Carol, in person.",
  "I've started colour coding. You don't want to see what comes after pink.",
  "And there's another. Derek Henderson finds them in his sandwiches.",
];
export const PEELED: readonly (readonly [string, string])[] = [
  ['I heard that peel.', "There's ninety-eight left in the pack, love."],
  ["Paper's cheap, Mike. I'm patient.", "Keep them. You can write me a letter."],
  ["You can peel the note, love. The job's still stuck.", "It's like an Advent calendar up there."],
  ['Peeling is on page five.', "I've got a laminated one. See how you get on with that."],
  ["Don't stick it under the desk. Janet looks under desks.", "Keep going. I'll wallpaper the landing."],
];

/** What has gone missing downstairs, the evening after he bought something. */
export const MISSING: Readonly<Partial<Record<GearId, string>>> = {
  sword: "Who's had the tinfoil?! That was a WHOLE ROLL!",
  axe: 'Who eats nine ice lollies in one day?! In OCTOBER?!',
  shield: 'Has anyone seen the door off the bathroom cabinet?!',
  cape: "I'm a towel short! A GOOD one! Has anyone SEEN a good one?!",
};

// ----- things Mum says to nobody in particular ---------------------------------

/** Shouted up from downstairs. Two a night, whenever it goes quiet. */
export const DOWNSTAIRS: readonly (readonly string[])[] = [
  ["Your programme's on! …It's finished!", "Who's had the big light on? It's like Blackpool up there!"],
  ["There's a man on the news about computers! He doesn't like them either!", 'Have you seen the scissors? No reason!'],
  ['She says are you eating!', 'Carol says you were a lovely baby! I said WERE!'],
  ["I'm just putting the laminator away!", "Who's written 'grind' on the shopping list?"],
  ["Where's the big plate? The one we don't use!", "Nobody touch the good hand soap!"],
];

/**
 * She can hear Mudwick through the kitchen ceiling, every night, and she is
 * only human. Tuesday onwards. This is a clue.
 */
export const HUMMING: readonly (string | null)[] = [
  null,
  'Downstairs, somebody is humming. You nearly know it.',
  'Downstairs, somebody is humming the Mudwick music. It does not go like that.',
  'Downstairs, somebody is humming the Mudwick music. They have got the hard bit right.',
  'Downstairs, somebody is humming the Mudwick music. All of it. In time.',
];

/** The weather, relayed from the kitchen window to a boy with a window. */
export const OUTDOORS: readonly string[] = [
  "It's a beautiful evening out there! I'm only telling you because you won't check!",
  "That's next door's trampoline gone past! …There goes the net!",
  'Is that rain, or is that you clicking?',
  "Have you SEEN that sky? It's like one of your games, but free!",
  "Who's letting off fireworks? It's the FIFTEENTH! That poor dog!",
];

/** Handed to her, as if she were a surface. By night, then by what it was. */
export const GIVEN: Readonly<Record<'mugs' | 'wrappers' | 'laundry', readonly string[]>> = {
  mugs: [
    "What am I, the tray? It's there. On the drawers. It's shaped like a tray.",
    "You've got it as far as me. That's lovely. Now keep going.",
    "No, no. I've brought enough of those up. It's your turn to take one down.",
    "I'm not holding that. I've seen inside it.",
    "Not NOW, Mike, I've just done my nails for the Hendersons.",
  ],
  wrappers: [
    "For me? You shouldn't have. You REALLY shouldn't have.",
    "That's a wrapper, love. The bin's the blue one. It doesn't bite.",
    "And it isn't even my birthday.",
    'Is this evidence? Are you turning yourself in?',
    "I'll treasure it. …I won't. Bin.",
  ],
  laundry: [
    "It's warm. Why is it WARM? …Basket.",
    "Don't hand it to me, I've not had my jabs. Basket.",
    "I will wash it, Mike. I won't CUDDLE it.",
    "That's going on the list. And then in the basket.",
    "I'm in my good cardigan! Basket!",
  ],
};

/** In off the wall, or not, with his mother stood there. */
export const THROWN: readonly (readonly [string, string])[] = [
  ["…Don't look so pleased with yourself. …Do it again.", "And now it's on the floor. Which is where it was."],
  ['And they told me you had no PE.', 'Close. The bin is the one that isn\'t carpet.'],
  ["Your father threw like that, once. At a wedding.", "Well, it's travelled further than you have today."],
  ["If they gave certificates for THAT I'd laminate it.", "I'd stick to goblins, love."],
  ["Do that when the Hendersons are here. It's the best thing you've got.", "Janet's boy would have got the rebound."],
];

/** Mum's running commentary on the career of MikeTheMan91. Two a night. */
export const DEATH_BARKS: readonly (readonly [string, string])[] = [
  ['Was that you dying? It had that sound.', "You've died again, love. I can tell from the sigh."],
  ["That's the sad trombone. Come and lay the table, you're dead anyway.", 'Dead again? That goblin must look forward to you.'],
  ['Oh, that was a big sigh. Was it the same one?', "That's twice now. Do they send flowers?"],
  ["You've died. I went to write it down and it was already there.", "Dead again. You're nothing if not consistent."],
  ["Don't die NOW, Mike, there's people coming!", 'TWICE? On a FRIDAY?'],
];

/** Notes on what happens when a boy reaches for F. One more line every time. */
export const HOMEWORK_LINES: readonly string[] = [
  'The Tudors were',
  'The Tudors were a family. They were',
  'The Tudors were a family. They were in charge of England, which was hard because',
  'The Tudors were a family. They were in charge of England, which was hard because of all the goblins',
  'The Tudors were a family. They were in charge of England, which was hard because of all the gobl nobles. Henry VIII had six wives and 28 inventory slots',
  'The Tudors were a family. They were in charge of England, which was hard because of all the nobles. Henry VIII had six wives. In conclusion, he should have sold the flax first.',
];

// ----- consequences, all of them mild -----------------------------------------

/** He did not answer. She heard him not answer. */
export const IGNORED: readonly (readonly [string, string])[] = [
  ["I'll take that as a 'yes, Mum'.", "I know you can hear me. You stopped clicking."],
  ['Lovely chatting to you.', 'I could have been on fire, Mike.'],
  ["I'll just talk to the door, then. Hello, door.", 'The door says hello, by the way.'],
  ["No? Nothing? I'll put it in writing.", 'Item seven on the list: that. What you just did.'],
  ["I'll ask again when you're twenty.", 'Janet Henderson has a boy who answers. I hear about him a lot.'],
];

/** The nearest thing this house has to a level-up jingle: when pleased, and when pleased but not showing it. */
export const THANKS: readonly Readonly<Partial<Record<Physical, readonly [string, string]>>>[] = [
  {
    mugs: ['Thank you! See? Eleven seconds. I timed it.', 'Thank you. The mugs and I have missed each other.'],
    wrappers: ['Thank you! The bin was starting to feel left out.', 'Thank you. I heard the bin. It sounded surprised.'],
    laundry: ["Thank you, love! I'll tell the washing machine to brace.", "Thank you. I'll be wearing gloves, but thank you."],
  },
  {
    mugs: ["Three mugs! That's the full set! I'd started on the eggcups.", "Thank you. I'll tell the cupboard the search is off."],
    bed: ["Oh, that's lovely. That's a bed, that is.", "That's better. I'd forgotten it was rectangular."],
    wrappers: ['Thank you! The lorry men will want to shake your hand.', 'Thank you. Just in time. They were going to take the whole room.'],
  },
  {
    mugs: ["Thank you, love! I'll tell Carol when she rings. She'll need a sit-down.", "Thank you. That's one less thing for Carol to ask me about."],
    laundry: ["Thank you! I heard the basket creak. I've gone a bit emotional.", "Thank you. I'll do it on a boil wash. With the window open."],
    bed: ["A made bed! On a WEDNESDAY! I don't know who to ring first!", "Thank you. So it wasn't a lie. That's nice for me."],
  },
  {
    wrappers: ["Thank you! That's a line off the list. I've got a special pen for it.", "Thank you. That's page two. It's double-sided, page two."],
    curtains: ['There we are! Look at that. Outside!', "Good. Now the neighbours can see I've got a son."],
    laundry: ["Thank you! It's gone! I'd half thought about giving it a name.", 'Thank you. I will wash it before it finds its way back.'],
  },
  {
    mugs: ['Thank you! Let her count them NOW. In a cupboard. Clean.', "Thank you. That's one cupboard Janet's allowed to open."],
    wrappers: ["Thank you, love! It's BLUE! I'd have sworn that carpet was brown!", "Thank you. I'll tell Derek we've always had a carpet."],
    laundry: ["Thank you! The good towels are in! You did that! You and the towels!", "Thank you. The good towels are settling in. Don't visit them."],
  },
];

/** Done before she had even asked. */
export const PRE_EMPTED: readonly string[] = [
  "I was going to ask you about {thing}. It's done. …Who are you?",
  "I came up about {thing}. It's done. I've got nothing. I'll just… stand here, then.",
  "I'd put my hands on my hips about {thing}, and it's done. …What do I do with my hands now?",
  "Next on the list was {thing}. It's done. I've never had to turn over before.",
  "I was all set to go off like a rocket about {thing}. It's done. …I'm going to go off anyway. WELL DONE!",
];

/** Mum, to someone else entirely. Mike only ever hears this half. */
export const CAROL_CALL: readonly string[] = [
  "Carol! Hiya! …No. No, he's fine. …On the computer. …I KNOW.",
  "…It's a sort of a farm, but with stabbing. …No, HE'S the one stabbing. …He's very polite about it.",
  "…He told me it was 'historical'. …I said so was my patience. …Ha!",
  "…Well, how's the candle thing? …She never. …On the CARPET? …Oh, Carol.",
  "…Right. Dinner. …I will. …I'll tell him. …He won't listen. …Love you. Bye. Bye-bye-bye. Bye.",
];
/** Parenting, with a hand over the receiver. */
export const HOLD_ON_CAROL = 'Hold on, Carol.';
export const SORRY_CAROL = '…Sorry, Carol. …No, that was him.';
export const PHONE_RINGS = "That'll be Carol! Off the internet, please! …Mike. It's ringing THROUGH you.";
export const MODEM_BACK = ['Was that the computer screaming, or you?', 'The screaming box is all yours again. Wonderful.'] as const;

export const LAMP_ON: readonly (readonly [kind: string, less: string])[] = [
  ["And turn a light on, you'll ruin your eyes.", "The dark isn't hiding the clicking, love."],
  ["Light on, please, love. You're not a mushroom.", "Put the light on. I'd like to see what I'm up against."],
  ['Pop a light on. You look like a séance.', 'Light on. Carol asked if we had moved into a cave.'],
  ["Lamp, please. Page six is 'squinting'.", "Light on. It's not evidence if I can't see it."],
  ["Lamp on, love. They'll think we can't afford it.", 'Light ON. Janet can see your window from the car.'],
];
export const STILL_CLICKING: readonly (readonly [string, string])[] = [
  ['I can hear you clicking.', 'That clicking has been noted for the record.'],
  ['The lorry has been and gone and you are still clicking.', 'I can hear you clicking over an actual lorry.'],
  ['Carol could hear you clicking. Carol lives in Hull.', "I told Carol that was the radiator. It wasn't, was it?"],
  ["Page four of the list just says 'clicking'.", 'Click. Click. Click. I can do it too, you know.'],
  ['I can hear clicking. The HENDERSONS can hear clicking.', 'Derek asked what the clicking was. I said plumbing. Fix the plumbing.'],
];
/** Sword! Hat! Nobody downstairs asked, and yet. */
export const GOAL_BOUGHT: readonly string[] = [
  'Was that a cheer? You never cheered like that for the casserole.',
  "Whatever you've just bought on there, I hope it does chores.",
  "I don't know what that noise was, but well done, love.",
  'You sound pleased. Is it a girl? …Is it a cape?',
  "Is that the hat? Is that THE hat? Oh, well done! …Don't tell the Hendersons.",
];
/** What is left on the screen once the picture has gone. */
export const BLACK_GLASS: readonly string[] = [
  "It's you. Combat level: technically three.",
  "It's you. You have not blinked since ten to six.",
  "It's you. You look like Auntie Carol when she's losing at cards.",
  "It's you. You could do with some daylight, and a wash.",
  "It's you. You look a bit taller. It has been a long week.",
];
// ----- just five more minutes ------------------------------------------------------

/** The whole game, really. First he asks. Second, and it has been known to happen, he does not. */
export const PLEA: readonly [string, string] = ['Just five more minutes!', 'Coming!'];

/** What a tidy room buys, per chore, in seconds. She does not negotiate. She does arithmetic. */
export const GRACE: readonly [none: number, one: number, two: number, all: number] = [0, 15, 25, 45];
const SECONDS: readonly string[] = ['no', 'Fifteen', 'Twenty-five', 'Forty-five'];
export const inWords = (chores: number): string => SECONDS[chores] ?? SECONDS[0]!;

export interface Dinner {
  /** He has done everything he was asked. She checks for a catch, and there is not one. */
  all: string;
  some: string;
  /** He has not. Mum, Mike, Mum. */
  none: readonly [string, string, string];
  /** When the extra has run out as well. */
  time: string;
  /** "Coming!" */
  coming: string;
  /** He was at the door before she had called him. This has not come up before. */
  early: string;
  /** He said nothing at all. */
  silence: string;
}
export const EXTRA: readonly Dinner[] = [
  {
    all: '…You did the lot, didn\'t you. Go on, then. {n} seconds. The gravy\'s shy.',
    some: 'You did some of the tidying. You can have some of the minutes. {n} seconds.',
    none: ['Five.', '…Minutes?', 'Four.'],
    time: "That's time! And don't say 'one sec', I'm holding a ladle!",
    coming: '…Coming? Just like that? …Have you got a temperature?',
    early: "…Mike? I haven't CALLED you yet! …What's on fire?",
    silence: "That's all right. I'll tell your dinner you're thinking about it.",
  },
  {
    all: "I can see carpet from down here. …{n} seconds. Don't get used to it.",
    some: "Part tidy, part time. {n} seconds, and I'm doing it on the microwave.",
    none: ['You can have five.', 'Five MINUTES?', "Five sausages. They're on the table. They're not getting any warmer."],
    time: "DING! That was the microwave! It was also you!",
    coming: "First time of asking! I'm putting that on the calendar. In pen.",
    early: "Who's that on my stairs?! …You? On your OWN? …What have you broken?",
    silence: "No answer. I'll put him out with the bins, then.",
  },
  {
    all: 'Carol says let him, he\'s been good. Carol\'s not holding a hot dish. …{n} seconds.',
    some: "I asked Carol. She said five minutes. She's soft. {n} seconds.",
    none: ["Carol, he wants five more minutes. …I know. …No, I KNOW.", "Is that a yes?", "She's laughing, love. It's quite a loud laugh."],
    time: 'Time! Carol counted it down with me! From HULL!',
    early: "Carol, he's come down by himself. …No, nobody called him. …I KNOW. …I'll feel his forehead.",
    coming: "Carol, he said 'coming'! …No, he did! …She wants to hear it for herself.",
    silence: "I'll eat yours, then. I'll eat it DOWN THE PHONE.",
  },
  {
    all: "There's nothing left on my list. I've turned it over and everything. …{n} seconds.",
    some: "You met me halfway, so I'll meet you on the stairs. {n} seconds.",
    none: ["That's on the list. Page nine. 'Will ask for five more minutes'.", "What's page ten?", "'Was told no'."],
    time: "Time! You're the only thing left on here! I've got my pen out!",
    coming: '…Oh. I had a whole speech ready. It had a second page.',
    early: "You're early! There isn't a BOX for early! …I'll have to draw one!",
    silence: "Silence. That's page eleven.",
  },
  {
    all: "I'll show Derek the airing cupboard. {n} seconds, love. You've earned every one.",
    some: "Janet's found something to say about the curtains. That'll be {n} seconds.",
    none: ["Mike. Derek Henderson has tucked his napkin in.", "…Four more minutes?", "He's looking at the quiche, love. I can't hold him."],
    time: "TIME! Derek's started on the breadsticks! Come DOWN!",
    early: "He's come down by HIMSELF! …Nobody look at him, Derek, he'll go back up!",
    coming: "There he is! That's my lad! …That's him, Janet, that's the one I mean!",
    silence: "He's just washing his hands! He's VERY thorough! …MICHAEL!",
  },
];

/** Dinner, over the sound of a monitor sighing. */
export const DINNER: readonly string[] = [
  "DINNER! It's on the table! It's getting a skin!",
  'DINNER! The bins are out, and so are your chances!',
  "DINNER! Carol says eat your greens! She can't see you, but she'd know!",
  "DINNER! I'm not cross! …Hands!",
  "DINNER! They're HERE! Be charming! Be ANYONE!",
];
/** What the avatar's owner types, once the avatar's owner is Mum. */
export interface Typed { who: 'mum' | 'steve' | 'flaxbaron' | 'xX_Dark_Lord_Xx' | 'PrincessGem' | 'candle_carol'; text: string }

export const MUM_ONLINE: readonly Typed[] = [
  { who: 'mum', text: 'Hello. This is Mikes mum.' },
  { who: 'steve', text: '???' },
  { who: 'mum', text: 'Nikki' },
  { who: 'mum', text: 'Have you all had your tea' },
  { who: 'flaxbaron', text: 'not yet' },
  { who: 'mum', text: 'Well go and have it then love' },
  { who: 'flaxbaron', text: 'ok' },
  { who: 'xX_Dark_Lord_Xx', text: 'who dares speak' },
  { who: 'mum', text: 'Is that a cape? Very smart' },
  { who: 'xX_Dark_Lord_Xx', text: 'ty' },
  { who: 'mum', text: 'How do I sit' },
  { who: 'PrincessGem', text: 'nobody knows' },
  { who: 'mum', text: 'Whos flax is this' },
  { who: 'steve', text: 'mine' },
  { who: 'mum', text: 'Its very well kept' },
];

/** With him kneeling next to her, reading over her shoulder. She has taught him nothing if not that. */
export const LAST_WORDS: readonly Typed[] = [
  { who: 'mum', text: 'Sorry about that. That was Mike' },
  { who: 'steve', text: 'is he in trouble' },
  { who: 'mum', text: 'Always, love' },
  { who: 'candle_carol', text: 'NIKKI IS THAT YOU?? ITS TEN OCLOCK' },
  { who: 'mum', text: 'Just five more minutes Carol' },
  { who: 'candle_carol', text: 'ok. where do i click' },
];
