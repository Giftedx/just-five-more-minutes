/** What every browser check needs: a page, a watchful eye, and a way to live through an evening. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

export const baseUrl = new URL(process.env.SMOKE_URL ?? 'http://127.0.0.1:4173/');

/** Software WebGL, so it runs anywhere. CHROMIUM_PATH points at a browser Playwright did not install. */
export const launch = () => chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});

/**
 * Opens the game and returns the page plus everything that went wrong on it.
 * Playwright asks its questions with `eval`, which the build does not allow,
 * so the rules are off in here. `artifact-smoke.mjs` plays with them on.
 */
export async function open(browser, params = {}, { context: options = {}, context: given } = {}) {
  const context = given?.newPage ? given : await browser.newContext({ viewport: { width: 1000, height: 640 }, bypassCSP: true, ...options });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.stack ?? e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/pointer ?lock/i.test(m.text())) problems.push(m.text());
    if (m.type() === 'warning' && /WebGL: INVALID_|THREE\.WebGLProgram:/i.test(m.text())) problems.push(m.text());
  });
  const url = new URL(baseUrl);
  for (const [k, v] of Object.entries({ quality: 'low', ...params })) {
    if (v === null) url.searchParams.delete(k);
    else url.searchParams.set(k, String(v));
  }
  const response = await page.goto(url.href);
  assert.equal(response?.status(), 200, `expected 200 from ${url.href}`);
  // The room is built after the page has loaded. "Coming!" goes when it is there, or when there will be none.
  await page.locator('#boot').waitFor({ state: 'detached', timeout: 60_000 });
  return { page, context, problems };
}

export const read = (page, fn, arg) => page.evaluate(`(${fn})(window.__game, ${JSON.stringify(arg ?? null)})`);

export async function until(page, what, fn, arg, timeout = 30_000) {
  try {
    await page.waitForFunction(`(${fn})(window.__game, ${JSON.stringify(arg ?? null)})`, undefined, { timeout, polling: 40 });
  } catch (cause) {
    const state = await read(page, (g) => g && { state: g.state, t: g.evening.t, mumAt: g.evening.mumAt, line: g.evening.talk.current?.text, seated: g.rig.seated, sit: g.rig.sit }).catch(() => null);
    throw new Error(`timed out waiting for ${what}; ${JSON.stringify(state)}`, { cause });
  }
}

/** Turns his head to a thing in the room. The hands are real; only the aim is assisted. */
async function face(page, id, stand) {
  await read(page, (g, { id, stand }) => {
    const spot = [...g.spots, ...g.clutter.hotspots()].find((s) => s.id === id);
    if (!spot) throw new Error(`no hotspot called ${id}`);
    const at = spot.proxy.getWorldPosition(g.door.clone());
    if (stand) {
      // Somewhere clear, an arm's length away, on the open side of the thing.
      const d = Math.hypot(at.x, at.z - 0.2) || 1;
      const reach = Math.min(d, 1.05);
      g.rig.stand.x = at.x - (at.x / d) * reach;
      g.rig.stand.z = at.z - ((at.z - 0.2) / d) * reach;
    }
    g.rig.lookAt(at);
  }, { id, stand });
}

/** Does one chore properly: every item, by hand. */
export async function tidy(page, chore) {
  if (await read(page, (g) => g.rig.seated)) await page.keyboard.press('e');
  await until(page, 'him to be on his feet', (g) => !g.rig.seated && g.rig.sit === 0);
  const jobs = await read(page, (g, chore) => {
    const items = g.clutter.items.filter((i) => i.chore === chore);
    const tugs = g.clutter.tugs.filter((t) => t.chore === chore);
    return [
      ...items.map((i) => ({ id: i.id, to: g.clutter.targets.find((t) => t.accepts === i.physical)?.id })),
      ...tugs.map((t) => ({ id: t.id, to: null })),
    ];
  }, chore);
  assert.ok(jobs.length > 0, `nothing in the room belongs to ${chore}`);
  for (const [n, job] of jobs.entries()) {
    await act(page, job.id, /^(Take|Straighten|Open)/);
    if (job.to) await act(page, job.to, /^Put/);
    await until(page, `${chore} ${n + 1}/${jobs.length}`, (g, [chore, n]) => g.evening.tracker.progress(chore).done > n, [chore, n]);
  }
  assert.ok(await read(page, (g, chore) => g.evening.tracker.isCompleted(chore), chore), `${chore} should be finished`);
}

async function act(page, id, label, move = true) {
  for (let attempt = 0; attempt < 4; attempt++) {
    await face(page, id, move);
    try {
      await until(page, `"${label}" on ${id}`, (g, [id, source]) => g.hands.target?.spot.id === id && new RegExp(source).test(g.hands.choices()[0]?.label ?? ''), [id, label.source], 2500);
      await page.keyboard.press('e');
      return;
    } catch (error) {
      if (attempt === 3) {
        const seen = await read(page, (g) => ({ target: g.hands.target?.spot.id, distance: g.hands.target?.distance, choices: g.hands.choices().map((c) => c.label), stand: { ...g.rig.stand } }));
        throw new Error(`could not reach ${id}: ${JSON.stringify(seen)}`, { cause: error });
      }
    }
  }
}

export async function sitDown(page) {
  if (await read(page, (g) => g.rig.seated)) return;
  // The spot he stands up onto is within reach of the monitor; from further away, go to the chair.
  const near = await read(page, (g) => Math.hypot(g.rig.stand.x - 0.3, g.rig.stand.z + 0.52) < 0.3);
  await act(page, near ? 'monitor' : 'chair', /^Sit-at/, !near);
  await until(page, 'him to be sat down', (g) => g.rig.sit === 1 && g.rig.onScreen);
}
