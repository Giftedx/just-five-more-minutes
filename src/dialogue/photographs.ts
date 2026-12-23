/**
 * There was a disposable camera in the drawer with the batteries, with some of
 * Whitby still on it. She takes one picture a night, from the door, of the
 * only view of him she ever gets.
 */
import type { Activity } from './script';

/** What she caught him at. */
export type Exposure = 'screen' | 'essay' | 'up';

export const exposureOf = (activity: Activity): Exposure => (activity === 'away' ? 'up' : activity === 'homework' ? 'essay' : 'screen');

type Bit = readonly [mum: string, daniel: string, mum: string];

/** Said straight after the flash: in the chair, and out of it. */
export const SNAPPED: readonly { sat: Bit; up: Bit }[] = [
  {
    sat: ['Lovely. There were six left on this from Whitby.', 'Was that a FLASH?', "It's for the fridge. Don't get up. You weren't going to."],
    up: ['Hold that. You. Upright. I had six left on this from Whitby.', 'MUM!', 'Nobody was going to believe me without one.'],
  },
  {
    sat: ['Look natural. Oh. You are.', "You can't do that mid-GAME!", 'The goblin can have a copy.'],
    up: ["Don't put it down. I want proof there are legs.", "I've always had legs!", 'Well, now we have it in writing.'],
  },
  {
    sat: ["One for Carol. She says that can't be the same jumper.", "It's a hoodie.", "It's Exhibit C, is what it is."],
    up: ['One for Carol. She thinks I make you up.', 'Which bit?', 'The helping.'],
  },
  {
    sat: ["That's the back of your head again. I'm getting quite a set.", 'What do you want a set of those for?', "It's mostly what I see, love."],
    up: ['Turn round a second. There he is.', "I'm in the middle of something!", "I know. That's the one I wanted."],
  },
  {
    sat: ["Quick one, before the doorbell. You needn't turn round.", "Can't. Double XP.", "I know. I've got it on the calendar."],
    up: ['Stop there. Tidy boy, tidy-ish room. Nobody breathe.', "It's only Derek and Janet.", "It's not for Derek and Janet."],
  },
];

/** Along the bottom, in biro. Nobody was meant to read these in order. */
export const PRINTS: readonly Readonly<Record<Exposure, string>>[] = [
  {
    screen: 'The suspect, from his good side.',
    essay: 'He says this is homework. Note how quickly it arrived.',
    up: 'On his feet. Possibly the shock.',
  },
  {
    screen: 'Asked to come away from it. This is him coming away from it.',
    essay: '"The Tudors were." They were. We are all agreed on that.',
    up: 'Legs. Two of. Both working.',
  },
  {
    screen: 'For Carol. He does have a front.',
    essay: 'For Carol. He is revising. Do not zoom in.',
    up: 'For Carol. I told you he existed.',
  },
  {
    screen: 'Back of his head, no. 4. I am keeping these.',
    essay: 'This was a goblin when I was on the stairs.',
    up: 'He turned round.',
  },
  {
    screen: 'Thirteen. I will not always know where to find him.',
    essay: 'An essay. On a Friday. Double glossy, please.',
    up: 'Ready for the Hendersons. I was not ready.',
  },
];

/** Friday, about ten to ten. Arm's length, and nobody else in the house awake. */
export const LAST_PRINT = 'Last one on the film. I had been saving it.';
/** For anybody who found an ending before there was a camera. */
export const BEFORE_CAMERA = 'Before the camera. You will have to take my word for it.';

/** What is in the picture, for anybody who cannot see it. */
export const SEEN: Readonly<Record<Exposure | 'both', string>> = {
  screen: 'Daniel from behind, at the computer, taken from the bedroom door',
  essay: 'Daniel from behind, at the computer, with an essay on the screen, taken from the bedroom door',
  up: 'Daniel standing up in his bedroom, taken from the door',
  both: "Mum and Daniel at the computer, squashed into one photograph taken at arm's length. Both of them are lit up by Mudwick",
};
