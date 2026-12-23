/** The comments column. Written by Mum, in biro, leaning on the microwave. */
import type { ScoreBreakdown } from './score';

export interface Subject { name: string; score: number; max: number; remark: string }

type Banded = readonly [low: readonly string[], mid: readonly string[], high: readonly string[]];

const REMARKS: Readonly<Record<'mmo' | 'household' | 'vibe' | 'comedy', Banded>> = {
  mmo: [
    ['All that clicking and nothing to show for it. Like his father with the lottery.', 'He says it was a "slow night". He is thirteen.'],
    ['Some gold. None of it accepted by the milkman.', 'Doing well, I think? He explained it. It took a while.'],
    ['Exceptional. If only there were a job in it. There is not a job in it. I checked.', 'Richer than me, on there. Will not lend me any.'],
  ],
  household: [
    ['The room remains a room only in the legal sense.', 'I have stopped knocking. The smell knocks back.'],
    ['Some items have moved. I choose to be encouraged.', 'A visible floor. In places. We took a photo.'],
    ['I went in, and then I went out and checked it was the right door.', 'Spotless. I have hidden the good biscuits as a reward and also a precaution.'],
  ],
  vibe: [
    ['Communicates mainly through a door.', 'We are on speaking terms. The terms are his.'],
    ['Polite, in the way a hostage is polite.', 'Answered when asked. Not always the question that was asked.'],
    ['Lovely. Suspiciously lovely. What does he want?', 'A pleasure to shout up the stairs at.'],
  ],
  comedy: [
    ['Played it straight tonight. Hope he is not coming down with something.', 'No incidents. The house felt it.'],
    ['One or two moments. I laughed in the airing cupboard so he would not see.', 'Has his nan\'s timing. God help us.'],
    ['I had to sit on the stairs for a minute.', 'I am telling this one at his wedding.'],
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
