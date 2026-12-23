import './ui/style.css';
import { Game, type GameOptions } from './game';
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
  ...(params.get('saturday') === '1' ? { saturday: true, night: 0 } : {}),
  ...(seed === undefined ? {} : { seed }),
  ...(night === undefined ? {} : { night }),
};

const app = document.getElementById('app');
if (!app) throw new Error('missing #app');

const debug = window as unknown as Record<string, unknown>;
let game: Game | null = null;
/** Whose turn it is next. */
let again = false;
let blocked: DeviceBlockReason | null = null;

const start = (): void => {
  if (game || blocked !== null) return;
  try {
    game = new Game(app, again ? { ...options, saturday: true } : options, restart);
  } catch (error) {
    document.getElementById('boot')?.remove();
    app.replaceChildren();
    if (explainNoWebGL(app)) return;
    throw error;
  }
  debug['__game'] = game;
  game.start();
  document.getElementById('boot')?.remove();
};
const stop = (): void => {
  const current = game;
  game = null;
  delete debug['__game'];
  current?.dispose();
};
const restart = (saturday = false): void => {
  stop();
  again = saturday;
  start();
};

const removeGate = installGate(document.body, (reason) => {
  blocked = reason;
  if (reason !== null) document.getElementById('boot')?.remove();
  app.inert = reason !== null;
  // An evening already under way waits where it is.
  if (game) game.shelve(reason !== null);
  else if (reason === null) start();
});
import.meta.hot?.dispose(() => {
  removeGate();
  stop();
});
