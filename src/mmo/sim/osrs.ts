import type { SkillName, Skills } from './types';

/** OSRS max stack size for coins (signed 32-bit). */
export const MAX_COINS = 2_147_483_647;
export const COIN_OBJECTIVE = MAX_COINS;
export const SESSION_COIN_TARGET = 100;
export const MAX_LEVEL = 99;

export const SKILL_NAMES: readonly SkillName[] = ['woodcutting', 'attack', 'foraging', 'fishing', 'mining'];

/** Cumulative XP required to reach a level (OSRS formula). Level 1 → 0. */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  if (level > MAX_LEVEL) return xpForLevel(MAX_LEVEL);
  let points = 0;
  for (let l = 1; l < level; l++) {
    points += Math.floor(l + 300 * 2 ** (l / 7));
  }
  return Math.floor(points / 4);
}

export const XP_FOR_LEVEL_99 = xpForLevel(MAX_LEVEL);

export function levelOf(xp: number): number {
  let level = 1;
  for (let l = 2; l <= MAX_LEVEL; l++) {
    if (xp >= xpForLevel(l)) level = l;
    else break;
  }
  return level;
}

export function allSkillsAt99(skills: Skills): boolean {
  return SKILL_NAMES.every((s) => levelOf(skills[s]) >= MAX_LEVEL);
}

export function formatGp(n: number): string {
  return Math.min(n, MAX_COINS).toLocaleString('en-US');
}
