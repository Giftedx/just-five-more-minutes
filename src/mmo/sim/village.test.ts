import { describe, expect, it } from 'vitest';
import { wrapText } from '../client/font';
import { GEAR } from './gear';
import { EXAMINE_TEXTS, FOREMAN_TILE, ROCK_TILES, SPAWN_TILE } from './map';
import { bfsPath, nearestApproach } from './path';
import { MudwickSim, ORE_PRICE, WORLD_EVENT_TICKS } from './sim';

describe('Mudwick village', () => {
  it('can be walked to, and every rock can be mined, without paying the toll', () => {
    const sim = new MudwickSim(1);
    for (const rock of ROCK_TILES) {
      const approach = nearestApproach(SPAWN_TILE, rock, sim.walkable);
      expect(approach, `rock at ${rock.x},${rock.y}`).not.toBeNull();
      expect(bfsPath(SPAWN_TILE, approach!, sim.walkable)).not.toBeNull();
    }
  });

  it('mining yields ore, empties the rock, and refills it later', () => {
    const sim = new MudwickSim(3);
    const rock = sim.rocks[0]!;
    sim.invoke(sim.optionsAt(rock.pos.x, rock.pos.y)[0]!);
    for (let i = 0; i < 80 && sim.invCount('ore') === 0; i++) sim.step();
    expect(sim.invCount('ore')).toBe(1);
    expect(rock.depleted).toBe(true);
    expect(sim.optionsAt(rock.pos.x, rock.pos.y)[0]!.label).toMatch(/^Examine/);
    for (let i = 0; i < 10; i++) sim.step();
    expect(rock.depleted).toBe(false);
  });
});

describe('gear', () => {
  it('costs what it says, once, and awards the goal only for the goal', () => {
    const sim = new MudwickSim({ goalGear: 'sword', character: { coins: 1000, xp: { woodcutting: 0, attack: 0, foraging: 0, fishing: 0, mining: 0 }, bridgePass: false } });
    expect(sim.buyGear('axe')).toBe(true);
    expect(sim.milestones).not.toContain('goalBought');
    expect(sim.buyGear('sword')).toBe(true);
    expect(sim.buyGear('sword')).toBe(false);
    expect(sim.milestones).toContain('goalBought');
    expect(sim.player.coins).toBe(1000 - 380 - 260);
  });

  it('is described in full, on the one line the shop has for it', () => {
    for (const g of GEAR) expect(wrapText(g.pitch, 122), g.pitch).toHaveLength(1);
  });

  it('refuses credit', () => {
    const sim = new MudwickSim({});
    for (const g of GEAR) expect(sim.buyGear(g.id)).toBe(false);
  });
});

describe('world events', () => {
  it('happy hour doubles prices and then stops', () => {
    const sim = new MudwickSim(1);
    sim.startWorldEvent('happyHour');
    expect(sim.priceOf('ore')).toBe(ORE_PRICE * 2);
    for (let i = 0; i < WORLD_EVENT_TICKS; i++) sim.step();
    expect(sim.priceOf('ore')).toBe(ORE_PRICE);
  });

  it('the foreman leaves on his own schedule if nobody deals with him', () => {
    const sim = new MudwickSim(1);
    sim.startWorldEvent('foreman');
    expect(sim.goblins.at(-1)!.pos).toEqual(FOREMAN_TILE);
    for (let i = 0; i < WORLD_EVENT_TICKS; i++) sim.step();
    expect(sim.goblinById('foreman')).toBeUndefined();
    expect(sim.drainEvents()).toContainEqual({ type: 'worldEventEnded', kind: 'foreman', claimed: false });
  });

  it('a rock with a star in it does not look like the others', () => {
    const sim = new MudwickSim(1);
    const rock = sim.rocks[0]!;
    const look = (): unknown => sim.optionsAt(rock.pos.x, rock.pos.y).find((o) => o.act.kind === 'examine')!.act;
    const star = { kind: 'examine', text: EXAMINE_TEXTS.rockStar };
    expect(look()).not.toEqual(star);
    sim.startWorldEvent('stardust');
    expect(look()).toEqual(star);
    rock.depleted = true;
    expect(look()).not.toEqual(star);
  });

  it('the foreman pays out handsomely and exactly once', () => {
    const sim = new MudwickSim(5);
    sim.player.pos = { x: 13, y: 10 };
    sim.startWorldEvent('foreman');
    for (let i = 0; i < WORLD_EVENT_TICKS && sim.goblinById('foreman'); i++) {
      sim.player.hp = 10;
      const f = sim.goblinById('foreman')!;
      if (sim.player.intent === null) sim.invoke(sim.optionsAt(f.pos.x, f.pos.y)[0]!);
      sim.step();
    }
    expect(sim.goblinById('foreman')).toBeUndefined();
    expect(sim.milestones).toContain('middleManagement');
    expect(sim.stats.coinsEarned).toBeGreaterThanOrEqual(80);
    expect(sim.drainEvents()).toContainEqual({ type: 'worldEventEnded', kind: 'foreman', claimed: true });
  });
});
