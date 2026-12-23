/**
 * Where the paperwork goes. Some browsers will not keep any, and some run out
 * of room. Then it goes in a loose pile instead, which at least lasts until
 * the window is closed, so that Tuesday still comes after Monday.
 */
import type { ReportHistoryStorage } from './score/history';

export interface Drawer extends ReportHistoryStorage {
  removeItem(key: string): void;
  /** False if this is going in the bin when the window closes. */
  keeps(key: string): boolean;
}

export function openDrawer(real: () => Storage): Drawer {
  const loose = new Map<string, string | null>();
  let shelf: Storage | null = null;
  try {
    shelf = real();
    shelf.setItem('j5mm-probe', '1');
    shelf.removeItem('j5mm-probe');
  } catch {
    shelf = null;
  }
  return {
    keeps: (key) => shelf !== null && !loose.has(key),
    getItem(key) {
      return loose.has(key) ? loose.get(key)! : shelf?.getItem(key) ?? null;
    },
    setItem(key, value) {
      try {
        if (!shelf) throw new Error('no shelf');
        shelf.setItem(key, value);
        loose.delete(key);
      } catch {
        loose.set(key, value);
      }
    },
    removeItem(key) {
      loose.delete(key);
      shelf?.removeItem(key);
    },
  };
}

/** One drawer for the whole house. */
export const drawer = openDrawer(() => localStorage);
