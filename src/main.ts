import './ui/style.css';
import { Game, type GameOptions } from './game';
import type { Day } from './score/fridge';
import { parseNightOverride, parseSessionSeed } from './session';
import { explainNoWebGL, installGate, type DeviceBlockReason } from './ui/gate';

const params = new URLSearchParams(location.search);
const seed = parseSessionSeed(params.get('seed'));
const night = parseNightOverride(params.get('night'));
const options: GameOptions = {
  speed: Math.max(0.1, Number(params.get('speed') ?? '1') || 1),
  startAt: Math.max(0, Number(params.get('t') ?? '0') || 0),
  skipTitle: params.get('skipTitle') === '1',
  low: params.get('quality') === 'low',
  ...(seed === undefined ? {} : { seed }),
  ...(night === undefined ? {} : { night }),
};

const app = document.getElementById('app');
if (!app) throw new Error('missing #app');

const debug = window as unknown as Record<string, unknown>;
let game: Game | null = null;
/** The weekend is fetched when somebody gets that far. Most people are still on Monday. */
const WEEKEND: Record<Day, () => Promise<Partial<GameOptions>>> = {
  saturday: async () => {
    const { Saturday } = await import('./saturday');
    return { saturday: (home) => new Saturday(home) };
  },
  sunday: async () => {
    const { Sunday } = await import('./sunday');
    return { sunday: (home) => new Sunday(home) };
  },
};
/** Whose turn it is next. */
let extra: Partial<GameOptions> = {};
let blocked: DeviceBlockReason | null = null;

/** "Coming!" */
const boot = document.getElementById('boot');

const coming = (): void => {
  if (boot && !boot.isConnected && blocked === null) document.body.append(boot);
};
let opening = false;

const start = async (): Promise<void> => {
  if (game || opening || blocked !== null) return;
  opening = true;
  coming();
  let next: Game;
  try {
    next = game = await Game.open(app, { ...options, ...extra }, (day) => void restart(day));
  } catch (error) {
    boot?.remove();
    app.replaceChildren();
    if (explainNoWebGL(app)) return;
    throw error;
  } finally {
    opening = false;
  }
  // The window can shrink while the room is being built.
  if (blocked !== null) next.shelve(true);
  coming();
  if (!(await next.learn())) return;
  debug['__game'] = next;
  boot?.remove();
  next.start();
  warm();
};
const stop = (): void => {
  const current = game;
  game = null;
  delete debug['__game'];
  current?.dispose();
};
/** So that it is already there when somebody presses it. */
const warm = (): void => {
  if (document.querySelector('.title-screen .saturday')) for (const day of Object.values(WEEKEND)) void day().catch(() => undefined);
};

const restart = async (day?: Day): Promise<void> => {
  const leaving = game;
  let next: Partial<GameOptions>;
  try {
    next = day ? await WEEKEND[day]() : {};
  } catch {
    // The line is engaged. Wherever they are is still a perfectly good place to be.
    const sorry = document.createElement('p');
    sorry.className = 'engaged';
    sorry.role = 'alert';
    sorry.textContent = 'The weekend would not load. Somebody may be on the phone. Refresh the page and have another go.';
    app.append(sorry);
    window.setTimeout(() => sorry.remove(), 6000);
    return;
  }
  // Pressed twice, or gone while it was being fetched.
  if (game !== leaving) return;
  extra = next;
  stop();
  await start();
};

const rehearsing = (['saturday', 'sunday'] as const).find((day) => params.get(day) === '1');
if (rehearsing) {
  options.night = 0;
  extra = await WEEKEND[rehearsing]().catch(() => ({}));
}

const removeGate = installGate(document.body, (reason) => {
  blocked = reason;
  if (reason !== null) boot?.remove();
  app.inert = reason !== null;
  // An evening already under way waits where it is.
  if (game) game.shelve(reason !== null);
  else if (reason === null) void start();
});
import.meta.hot?.dispose(() => {
  removeGate();
  stop();
});
