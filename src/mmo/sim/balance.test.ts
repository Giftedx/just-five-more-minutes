import { describe, expect, it } from 'vitest';
import { INVENTORY_SIZE, MudwickSim } from './sim';
import { TRADER_TILE } from './map';

type Work = 'attack' | 'chop' | 'mine' | 'pick';
const TICKS = 500; // five minutes

/** A player with human reactions who sits down for the ticks `seated` allows. */
function playEvening(work: Work, seed: number, seated: (tick: number) => boolean): MudwickSim {
  const sim = new MudwickSim({ seed, goal: 260 });
  sim.awayPlan = { keepWorking: true, eatBread: true, runHome: true, autoSell: true };
  const reacquire = (): void => {
    (sim as unknown as { lastWork: Work }).lastWork = work;
    (sim as unknown as { reacquireWork(): void }).reacquireWork();
  };
  reacquire();
  let idle = 0;
  for (let t = 0; t < TICKS; t++) {
    const here = seated(t);
    const p = sim.player;
    if (here && p.intent === null && p.path.length === 0 && ++idle >= 3) {
      idle = 0;
      if (p.inventory.length >= Math.min(12, INVENTORY_SIZE)) {
        const sell = sim.optionsAt(TRADER_TILE.x, TRADER_TILE.y)[0];
        if (sell) sim.invoke(sell);
      } else {
        reacquire();
      }
    }
    sim.step({ playerAway: !here });
    for (const e of sim.drainEvents()) if (e.type === 'openTrade') sim.sellAll();
  }
  sim.sellAll();
  return sim;
}

const median = (work: Work, seated: (t: number) => boolean): number => {
  const runs = [1, 2, 3, 4, 5, 6, 7].map((s) => playEvening(work, s, seated).stats.coinsEarned).sort((a, b) => a - b);
  return runs[3]!;
};

describe('the central dilemma', () => {
  const always = (): boolean => true;
  const never = (): boolean => false;
  const works: Work[] = ['attack', 'chop', 'mine', 'pick'];

  it.each(works)('being at the keyboard for %s beats leaving standing orders to it', (work) => {
    const at = median(work, always);
    const away = median(work, never);
    expect(at).toBeGreaterThan(away * 2);
  });
});
