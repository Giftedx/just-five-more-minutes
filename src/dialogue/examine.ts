/**
 * Right-click anything. In Mudwick this is a feature. In the bedroom it is a
 * symptom.
 */
export const ROOM_EXAMINE = {
  bed: [
    'A bed. Respawn point. Restores all health if used before 2 a.m.',
    'You could make it. You could also slay a dragon. Neither has happened.',
  ],
  desk: ['A desk. Weight limit exceeded in 2002.', 'Under the mugs there is a desk. Scholars agree.'],
  monitor: ['Seventeen inches of pure destiny. Fourteen kilos of actual glass.', 'If you put your hand near it, your arm hair votes for it.'],
  tower: ['It has a sticker that says INTERNET READY. It was not ready.', 'It sounds like a hairdryer having a dream.'],
  modem: ['56k. The k stands for "k, any minute now".', 'It screams when it wants to go online. You respect that.'],
  keyboard: ['The crumbs under it form a complete meal.', 'W, A, S and D have been worn smooth. So have you.'],
  mouse: ['It has a ball in it. The ball has fluff on it. You are the fluff.', 'Two buttons. That is one more than you need for flax.'],
  chair: ['It spins. This has never once been necessary and never once been resisted.', 'You have spent longer here than in Year Seven.'],
  poster: ['"Your goblins miss you." Marketing, but it stings.', 'Goblin, castle, moon. You would hang it in a church.'],
  bandPoster: ["A band. They're quite angry. They have matching jumpers.", 'You like their early stuff. They only have early stuff.'],
  corkboard: ['A plan for the week. The plan is mostly the word RAID.', 'There is a school timetable under the goblin map. Priorities.'],
  shelf: ['Books. One is load-bearing. One is about a wizard. One is overdue.', "The library has written to you. The library is 'disappointed'."],
  trophy: ['"Participation, 1999". You remember it being bigger.', 'Third in the egg and spoon. There were three of you.'],
  window: ['Outside. High-resolution. No quests.', 'The draw distance is incredible, but nothing drops loot.'],
  curtain: ['They came with the house. They will outlive the house.', 'Purple. You chose them when you were six. You stand by it.'],
  radiator: ['Warm on one side. Socks on the other. Science.', 'It clanks at night. You have named it Gary.'],
  rug: ['Hides the Incident of 2003.', 'A rug. It really hides the tea together.'],
  door: ['Mum spawns here.', 'There is a sign on it that says KEEP OUT. It has a zero percent success rate.'],
  mum: ['Level 99 in everything. Has never mentioned it.', 'She has asked for three mugs. You have been to war for less.', 'She can carry eleven shopping bags. You max out at one mug.'],
  tray: ['The mug tray. A one-way system, in theory.', 'Mum left it there. It is a hint with handles.'],
  bin: ['A bin. Accepts all items. Pays nothing.', "It's empty. The floor around it isn't. Interesting meta."],
  basket: ['A laundry basket. Infinite capacity. Untested.', 'Wicker. Creaks when judged.'],
  mug: ['Tea, once. Now more of a biosphere.', 'Best Mum. You bought her this. You then took it upstairs for a month.', 'Something in it moved. Something in it waved.'],
  wrapper: ['Prawn cocktail. 28 calories of regret.', 'Empty. You checked. You checked twice.', 'It was "sharing size". Nobody shared.', 'Chocolate, probably. Hopefully.', 'You do not remember eating this. It remembers you.'],
  hoodie: ['Can stand up unaided. Has started to.', 'It is not dirty. It is experienced.'],
  sock: ['One sock. Its partner logged out in September.', 'You smelled it so you know now. You always have to know.'],
  shirt: ['School shirt. The ink stain is shaped like Portugal.', 'Non-iron. Challenge accepted, says Mum.'],
  duvet: ['A corner of the duvet. The other three are missing in action.', 'Pull it straight and nobody has to know what happened here.'],
  lamp: ['A lamp. For reading. It is 40 watts of optimism.', 'It leans towards the screen. Even the lamp is watching.'],
  clock: ['The clock is five minutes fast. Mum did that. It has never helped.', 'It says dinner is soon. It says it in red.'],
  calendar: ['October 2004. Friday is circled: HENDERSONS. It is underlined. It is underlined again.', 'You have circled nothing. You are free. You are so free.'],
  phone: ['The landline. It outranks the internet.', "Auntie Carol lives in here on Wednesdays."],
  beanbag: ['It ate a remote control in 2002. It is still digesting.', 'You sit down as a boy. You stand up as a much older boy.'],
  slippers: ['Slippers. +1 Defence. -10 Charisma.', 'They have seen the landing at 3 a.m. They say nothing.'],
  wall: ['A wall. It has borne witness.', 'Magnolia, under the posters. All of Britain is magnolia, under the posters.'],
  floor: ['The floor. You had honestly forgotten what colour it was.', 'Carpet. Do not examine the carpet.'],
  ceiling: ['Glow-in-the-dark stars. You arranged them into a sword.', 'The ceiling. Undefeated.'],
  football: ['A football. Outdoor equipment. Purely decorative.', 'Signed by the whole team. The whole team is you.'],
  note: ['A Post-it. The most successful user interface of its generation.', 'Mum\'s handwriting. She has underlined it. With a ruler.'],
  swordProp: ['A Bronze Sword. It is a cereal box. It is mostly a cereal box.', 'Made after lights out, by torch. +1 to hitting. Shed glitter on the first swing.'],
  axeProp: ['An Iron Hatchet. Nine lolly sticks and most of the tinfoil.', 'The houseplant has seen it. The houseplant is being very good.'],
  shieldProp: ['A Wooden Shield. Until very recently it was the bathroom cabinet.', 'Mum has asked the whole house where the cabinet door went. You are the whole house.'],
  capeProp: ['Cape of Mild Renown. It is a towel. It is a very good towel.', 'So THOSE are the good towels.'],
  hatProp: ['A purple paper hat. Discontinued. Priceless. Slightly torn.', 'It is from a cracker. It is worth more than the house.'],
  cds: ["Fourteen CDs. Eleven say 'MIX'. None say what of.", 'A tower of CDs. Mudwick is disc one. There is no disc two.'],
} as const satisfies Record<string, readonly string[]>;

export type ExamineId = keyof typeof ROOM_EXAMINE;

/** Cycles through an object's lines so that looking twice is rewarded. */
export class Examiner {
  private seen = new Map<ExamineId, number>();

  look(id: ExamineId): string {
    const lines: readonly string[] = ROOM_EXAMINE[id];
    const n = this.seen.get(id) ?? 0;
    this.seen.set(id, n + 1);
    return lines[n % lines.length] ?? '';
  }

  get count(): number {
    return this.seen.size;
  }
}
