import type { GearId } from './types';

export interface Gear {
  id: GearId;
  name: string;
  price: number;
  /** What it actually does, in Wyn's words. */
  pitch: string;
  examine: string;
}

/**
 * One must-have purchase per night. Each is slightly less useful than the
 * last, which is how you know the week is going well.
 */
export const GEAR: readonly Gear[] = [
  {
    id: 'sword', name: 'Bronze Sword', price: 260,
    pitch: 'Pointy at one end. +1 to hitting.',
    examine: 'Bronze. Third place, but for stabbing.',
  },
  {
    id: 'axe', name: 'Iron Hatchet', price: 380,
    pitch: 'Trees hate it. Chop faster.',
    examine: 'The trees have started a petition.',
  },
  {
    id: 'shield', name: 'Wooden Shield', price: 420,
    pitch: 'Technically a door. Blocks some hits.',
    examine: 'You are fairly sure this was a door last week.',
  },
  {
    id: 'cape', name: 'Cape of Mild Renown', price: 560,
    pitch: 'Does nothing. People notice.',
    examine: 'Swooshes with the confidence of a much better player.',
  },
  {
    id: 'hat', name: 'Purple Paper Hat', price: 900,
    pitch: 'Paper. Priceless. 900gp.',
    examine: 'From a cracker. Worth more than the house.',
  },
];

export function gearById(id: GearId): Gear {
  const gear = GEAR.find((g) => g.id === id);
  if (!gear) throw new Error(`unknown gear: ${id}`);
  return gear;
}

export function isGearId(value: unknown): value is GearId {
  return typeof value === 'string' && GEAR.some((g) => g.id === value);
}
