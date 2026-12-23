/**
 * What is stuck to the fridge: this week's five photographs, and one for every
 * ending he has ever managed. A handful of small pictures, because the shelf
 * they are kept on (`localStorage`) is shared with the rest of the hub.
 */
import { ENDING_ARCHIVE } from './week';
import type { ReportHistoryStorage } from './history';

export const FRIDGE_KEY = 'j5mm-fridge-v1';
/** Nobody's photograph is this big. */
const TOO_BIG = 400_000;

/** The two that do not count, and are remembered for longer. */
export type Day = 'saturday' | 'sunday';

export interface Snap {
  /** A JPEG, border and all. */
  src: string;
  caption: string;
  alt: string;
}

export interface Fridge {
  /** Monday to Friday, and then the one nobody else has seen. A gap is a night she missed. */
  week: (Snap | null)[];
  /** By ending. */
  kept: Record<string, Snap>;
  /** The front of his head. */
  saturday?: Snap;
  /** Everybody, from Mudwick. */
  sunday?: Snap;
}

export const bareFridge = (): Fridge => ({ week: [], kept: {} });

function parseSnap(raw: unknown): Snap | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { src, caption, alt } = raw as Record<string, unknown>;
  if (typeof src !== 'string' || typeof caption !== 'string' || typeof alt !== 'string') return null;
  if (src.length > TOO_BIG || !/^data:image\/jpeg;base64,[\w+/=]+$/.test(src)) return null;
  return { src, caption: caption.slice(0, 200), alt: alt.slice(0, 300) };
}

/** Whatever can still be made out. One spoiled picture does not spoil the rest. */
export function loadFridge(storage: ReportHistoryStorage): Fridge {
  try {
    const raw = JSON.parse(storage.getItem(FRIDGE_KEY) ?? 'null') as Record<string, unknown> | null;
    if (typeof raw !== 'object' || raw === null) return bareFridge();
    const kept: Record<string, Snap> = {};
    const old = (typeof raw['kept'] === 'object' && raw['kept'] !== null ? raw['kept'] : {}) as Record<string, unknown>;
    for (const { endingId } of ENDING_ARCHIVE) {
      const snap = parseSnap(Object.hasOwn(old, endingId) ? old[endingId] : null);
      if (snap) kept[endingId] = snap;
    }
    const saturday = parseSnap(raw['saturday']);
    const sunday = parseSnap(raw['sunday']);
    return { ...(saturday && { saturday }), ...(sunday && { sunday }), week: (Array.isArray(raw['week']) ? raw['week'].slice(0, 6) : []).map(parseSnap), kept };
  } catch {
    return bareFridge();
  }
}

/** False if there was no room. A photograph is never worth losing a sword over, so nothing else is touched. */
export function saveFridge(storage: ReportHistoryStorage, fridge: Fridge): boolean {
  try {
    storage.setItem(FRIDGE_KEY, JSON.stringify(fridge));
    return true;
  } catch {
    return false;
  }
}

/** Monday starts a clean door. */
export function pinNight(fridge: Fridge, night: number, snap: Snap): Fridge {
  const week = Array.from({ length: night }, (_, i) => fridge.week[i] ?? null);
  return { ...fridge, week: [...week, snap] };
}

/** The first of each is the one that counts. */
export function pinEnding(fridge: Fridge, endingId: string, snap: Snap | null): Fridge {
  if (!snap || fridge.kept[endingId]) return fridge;
  return { ...fridge, kept: { ...fridge.kept, [endingId]: snap } };
}

