/** Does it start, does it look at you, does it let you out of the chair. */
import assert from 'node:assert/strict';
import { launch, open, read, sitDown, until } from './browser.mjs';

const browser = await launch();
let passed = 0;

async function scenario(name, params, options, run) {
  const { page, context, problems } = await open(browser, params, { context: options });
  try {
    await run(page);
    assert.deepEqual(problems, []);
    passed++;
    console.log(`  PASS ${name}`);
  } catch (cause) {
    throw new Error(`smoke scenario failed: ${name}${problems.length ? `\n${problems.join('\n')}` : ''}`, { cause });
  } finally {
    await context.close();
  }
}

/** Watches the camera every frame and remembers the worst thing it did. */
const watchCamera = (page) => page.evaluate(() => {
  const watch = { step: 0, turn: 0, frames: 0 };
  window.__watch = watch;
  const g = window.__game;
  const { camera } = g.rig;
  const update = g.rig.update.bind(g.rig);
  g.rig.update = (dt) => {
    const p = camera.position.clone();
    const q = camera.quaternion.clone();
    update(dt);
    if (dt <= 0) return;
    watch.frames++;
    watch.step = Math.max(watch.step, camera.position.distanceTo(p) / dt);
    watch.turn = Math.max(watch.turn, camera.quaternion.angleTo(q) / dt);
  };
});

try {
  await Promise.all([
    scenario('a small window gets a note, and a bigger one gets a game', { skipTitle: 1 }, { viewport: { width: 800, height: 600 } }, async (page) => {
      await page.locator('.gate').waitFor();
      assert.equal(await page.locator('.gate').getAttribute('data-reason'), 'viewport');
      assert.equal(await page.locator('#room-canvas').count(), 0);
      await page.getByRole('link', { name: 'Back to the bothy' }).waitFor();
      await page.setViewportSize({ width: 1000, height: 640 });
      await until(page, 'the game to start by itself', (g) => g?.state === 'playing');
      assert.equal(await page.getByRole('link').count(), 0, 'no way out during play');
      assert.equal(await page.locator('.gate').count(), 0);
      await page.setViewportSize({ width: 820, height: 600 });
      await page.locator('.gate').waitFor();
      assert.equal(await page.locator('#room-canvas').count(), 0);
    }),

    scenario('from the doorway to the chair to the glass without a cut', { seed: 7 }, {}, async (page) => {
      await page.locator('.title-screen').waitFor();
      assert.equal(await page.locator('#room-canvas').count(), 1);
      assert.match(await page.locator('.tonight').innerText(), /Monday: Casserole/);
      await page.getByRole('link', { name: 'Back to the bothy' }).waitFor();
      await watchCamera(page);
      await page.getByRole('button', { name: 'Sit down' }).click();
      await until(page, 'his nose to reach the glass', (g) => g.rig.engaged > 0.98);
      assert.equal(await read(page, (g) => g.client.screen), 'login');
      await page.locator('.title-screen').waitFor({ state: 'detached' });

      // The login button, clicked where it is on the glass.
      await read(page, (g) => {
        g.rig.gaze.cursor = { x: 256, y: 259 };
        g.client.movePointer(256, 259);
      });
      await page.mouse.down();
      await page.mouse.up();
      await until(page, 'fifty-six whole k', (g) => g.client.screen === 'game' && g.evening.t > 0);

      // Up, and down again.
      await page.keyboard.press('e');
      await until(page, 'him to stand', (g) => g.rig.sit === 0);
      await sitDown(page);
      const watch = await page.evaluate(() => window.__watch);
      assert.ok(watch.frames > 30, JSON.stringify(watch));
      assert.ok(watch.step < 6, `the camera never teleports: ${JSON.stringify(watch)}`);
      assert.ok(watch.turn < 14, `the camera never snaps: ${JSON.stringify(watch)}`);
    }),

    scenario('one mouse, two worlds', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await page.mouse.move(500, 300);
      for (let x = 480; x > 0; x -= 40) await page.mouse.move(x, 300);
      await page.mouse.move(500, 300);
      await read(page, (g) => { for (let i = 0; i < 12; i++) g.moved(-90, 0); });
      await until(page, 'the edge of the glass to give way', (g) => !g.rig.onScreen && g.rig.seated && g.rig.lean < 0.6);
      await read(page, (g) => { for (let i = 0; i < 30 && !g.rig.onScreen; i++) g.moved(40, 0); });
      await until(page, 'the cursor to be waiting for him', (g) => g.rig.onScreen && g.rig.lean > 0.9);
      await page.keyboard.down('Space');
      await until(page, 'a glance at the door', (g) => !g.rig.onScreen && g.rig.seated);
      await page.keyboard.up('Space');
      await until(page, 'nothing to have happened, officer', (g) => g.rig.onScreen);
    }),

    scenario('right-click the bedroom', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await page.keyboard.press('e');
      await until(page, 'him to stand', (g) => g.rig.sit === 0);
      await read(page, (g) => g.rig.lookAt(g.spots.find((s) => s.id === 'monitor').proxy.getWorldPosition(g.door.clone())));
      await until(page, 'something to look at', (g) => g.choices().length > 0);
      await page.mouse.click(500, 320, { button: 'right' });
      await until(page, 'Choose Option', (g) => g.menu?.choices.at(-1).label === 'Cancel');
      const at = await read(page, (g) => g.menu.choices.findIndex((c) => c.label.startsWith('Examine')));
      for (let i = 0; i < at; i++) await page.mouse.wheel(0, 100);
      await until(page, 'Examine', (g, at) => g.menu.hover === at, at);
      await page.mouse.click(500, 320);
      await page.waitForFunction(() => document.querySelector('.live').textContent.length > 10);
      assert.equal(await read(page, (g) => g.menu), null);
    }),

    scenario('a career file that has been sat on', {}, {
      storageState: { cookies: [], origins: [{ origin: new URL(process.env.SMOKE_URL ?? 'http://127.0.0.1:4173/').origin, localStorage: [{ name: 'j5mm-career-v1', value: '{"version":1,"week":' }, { name: 'j5mm-volume', value: 'loud' }] }] },
    }, async (page) => {
      await page.locator('.title-screen').waitFor();
      assert.match(await page.locator('.tonight').innerText(), /Monday/);
    }),

    scenario('pause, and Mum waits', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await read(page, (g) => g.pause(true));
      await page.locator('.pause').waitFor();
      const t = await read(page, (g) => g.evening.t);
      await page.getByRole('link', { name: 'Back to the bothy' }).waitFor();
      await page.waitForTimeout(400);
      assert.equal(await read(page, (g) => g.evening.t), t);
      await page.getByRole('button', { name: 'Carry on' }).click();
      await until(page, 'time to resume', (g, t) => g.evening.t > t, t);
      assert.equal(await page.locator('.pause').count(), 0);
    }),
  ]);
  console.log(`SMOKE PASS: ${passed} scenarios`);
} finally {
  await browser.close();
}
