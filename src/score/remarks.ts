/** The comments column. Written by Mum, in biro, leaning on the microwave. */
import type { ScoreBreakdown } from './score';

export interface Subject { name: string; score: number; max: number; remark: string }

type Banded = readonly [low: readonly string[], mid: readonly string[], high: readonly string[]];

/** Five of each, one for every night, so she never has to write the same thing twice. */
const REMARKS: Readonly<Record<'mmo' | 'household' | 'vibe' | 'comedy', Banded>> = {
  mmo: [
    [
      'All that clicking and nothing to show for it. Like his father with the lottery.',
      'He says it was a "slow night". He is thirteen.',
      'Poor in two worlds now.',
      'Less than a paper round would have made him. I have left the leaflet on his pillow.',
      'Nothing again. He is being very brave about it. I can hear him being brave.',
    ],
    [
      'Some gold. None of it accepted by the milkman.',
      'Doing well, I think? He explained it. It took a while.',
      'Has a job on there, cutting wood. We have a garden.',
      'Steady. If he saved real money like this he could buy his own modem.',
      'He asked if I wanted to see his inventory. It was mostly logs. I liked being asked.',
    ],
    [
      'Exceptional. If only there were a job in it. There is not a job in it. I checked.',
      'Richer than me, on there. Will not lend me any.',
      'Top of the class, in a class that does not exist.',
      'He did a little dance. He thinks I did not see the little dance.',
      'He bought the thing. He showed me the thing. I still do not know what it is. Very proud.',
    ],
  ],
  household: [
    [
      'The room remains a room only in the legal sense.',
      'I have stopped knocking. The smell knocks back.',
      'He says he "made a start". I have looked for the start.',
      'No change since the last inspection. I think the socks are listed.',
      'I told Janet it was being decorated.',
    ],
    [
      'Some items have moved. I choose to be encouraged.',
      'A visible floor. In places. We took a photo.',
      'Did the half you can see from the door. Clever.',
      'He carried something past me on purpose. I kept still so as not to scare it off.',
      'Passable. I kept the Hendersons to the left-hand side.',
    ],
    [
      'I went in, and then I went out and checked it was the right door.',
      'Spotless. I have hidden the good biscuits as a reward and also a precaution.',
      'Everything I asked. I have felt his forehead twice.',
      'I had a little sit on the made bed. Just to see.',
      'Janet asked who does for us. I said my SON does.',
    ],
  ],
  vibe: [
    [
      'Communicates mainly through a door.',
      'We are on speaking terms. The terms are his.',
      'Carol asked to say hello. He was "in a fight". She sends her love to the fight.',
      'He has taught me the word "lag". I did not ask to be taught it.',
      'Did not say hello. The Hendersons said hello to the ceiling.',
    ],
    [
      'Polite, in the way a hostage is polite.',
      'Answered when asked. Not always the question that was asked.',
      'Said "one sec" to my face, and smiled. He gets that from Carol.',
      'Argues well. I would like him on my side one day.',
      'Passed the peas. Told Derek about flax for nine minutes.',
    ],
    [
      'Lovely. Suspiciously lovely. What does he want?',
      'A pleasure to shout up the stairs at.',
      'Told me about his day without being asked. I sat very still.',
      'No complaints. I went back through the list looking for one.',
      'Called Derek "mate". Derek has not been called mate since 1988. He was delighted.',
    ],
  ],
  comedy: [
    [
      'Played it straight tonight. Hope he is not coming down with something.',
      'No incidents. The house felt it.',
      'Quiet. I put my ear to the door and it was only clicking.',
      'Nothing to report. I have reported it.',
      'On his best behaviour. I did not care for it.',
    ],
    [
      'One or two moments. I laughed in the airing cupboard so he would not see.',
      "Has his nan's timing. God help us.",
      'Carol made me tell it twice.',
      'I was cross right up until the landing.',
      'Derek laughed. Janet looked at Derek. Worth it for that.',
    ],
    [
      'I had to sit on the stairs for a minute.',
      'I am telling this one at his wedding.',
      'Carol had to put the phone down on the side and walk about.',
      'I have stopped writing it all down. My hand hurts.',
      'Best night we have had in ages. Do not tell him I said so.',
    ],
  ],
};

const band = (score: number, max: number): 0 | 1 | 2 => (score / max < 0.34 ? 0 : score / max < 0.8 ? 1 : 2);

export function subjects(score: ScoreBreakdown, night: number): Subject[] {
  const row = (name: string, key: keyof typeof REMARKS, max: number): Subject => {
    const lines = REMARKS[key][band(score[key], max)];
    return { name, score: score[key], max, remark: lines[night % lines.length]! };
  };
  return [row('Mudwick', 'mmo', 40), row('Domestic Science', 'household', 30), row('Attitude', 'vibe', 20), row('Drama', 'comedy', 10)];
}
