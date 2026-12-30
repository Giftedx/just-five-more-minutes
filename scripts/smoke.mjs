/** Does it start, does it look at you, does it let you out of the chair. */
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { launch, open, read, sitDown, until } from './browser.mjs';

const browser = await launch();
let passed = 0;

/** Every page here draws a bedroom on the processor. More than a few at once and none of them gets to finish. */
let lanes = Math.max(2, Math.min(4, availableParallelism()));
const queue = [];

/** SMOKE_ONLY=telephone runs the ones with that in the name, for whoever is mending one. */
const only = new RegExp(process.env.SMOKE_ONLY ?? '');

async function scenario(...args) {
  if (!only.test(args[0])) return;
  if (lanes > 0) lanes--;
  else await new Promise((go) => queue.push(go));
  try {
    await play(...args);
  } finally {
    const next = queue.shift();
    if (next) next();
    else lanes++;
  }
}

async function play(name, params, options, run) {
  const { page, context, problems } = await open(browser, params, { context: options });
  try {
    await run(page, problems);
    assert.deepEqual(problems, []);
    passed++;
    console.log(`  PASS ${name}`);
  } catch (cause) {
    throw new Error(`smoke scenario failed: ${name}${problems.length ? `\n${problems.join('\n')}` : ''}`, { cause });
  } finally {
    await context.close();
  }
}

/** Somebody who finished a week a long time ago, before there were photographs, or mining. */
const oldHand = {
  version: 1,
  character: {
    coins: 412, xp: Object.fromEntries(['woodcutting', 'attack', 'foraging', 'fishing', 'mining'].map((s) => [s, 90])),
    bridgePass: true, awayPlan: { keepWorking: true, eatBread: true, runHome: false, autoSell: false }, gear: ['sword', 'hat'],
  },
  week: { night: 0, suspicionCarry: 0, lieDebt: 0, archivistUsed: false, excuses: [0, 0, 0, 0], reports: [] },
  tutorials: { awayPlanSeen: true }, gallery: ['quietDecline'], weeksCompleted: [{ endingId: 'quietDecline', total: 401 }],
};

/** A browser with something already in it. */
const drawerWith = (things) => ({
  storageState: { cookies: [], origins: [{ origin: new URL(process.env.SMOKE_URL ?? 'http://127.0.0.1:4173/').origin, localStorage: Object.entries(things).map(([name, value]) => ({ name, value: JSON.stringify(value) })) }] },
});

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

/** Time passes, without anybody having to draw it. */
const skip = async (page, what, fn) => {
  const got = await page.evaluate(`(() => {
    const g = window.__game;
    for (let t = 0; t < 200; t += 0.05) {
      if ((${fn})(g)) return true;
      g.step(0.05);
    }
    return false;
  })()`);
  assert.ok(got, `skipped ahead and never found ${what}`);
};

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
      // An evening under way is put on the shelf, not thrown out.
      await read(page, (g) => { g.mine = true; });
      await page.mouse.click(500, 300);
      await until(page, 'him to have hold of the mouse', (g) => g.controls.locked);
      await page.setViewportSize({ width: 820, height: 600 });
      await page.locator('.gate').waitFor();
      const t = await read(page, (g) => g.evening.t);
      await page.waitForTimeout(400);
      assert.deepEqual(await read(page, (g) => [g.mine, g.paused, g.evening.t]), [true, true, t]);
      assert.equal(await page.evaluate(() => document.pointerLockElement), null, 'and the mouse is handed back, to make the window bigger with');
      await page.setViewportSize({ width: 1000, height: 640 });
      await page.locator('.pause button.go:focus').waitFor();
      await page.getByRole('button', { name: 'Carry on' }).click();
      await until(page, 'the same evening to carry on', (g, t) => g.mine && !g.paused && g.evening.t > t, t);
    }),

    scenario('no 3D to be had, and it says so', {}, {}, async (page, problems) => {
      await page.addInitScript(() => {
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
          return kind.startsWith('webgl') ? null : real.call(this, kind, ...rest);
        };
      });
      await page.reload();
      await page.locator('.gate').waitFor();
      assert.equal(await page.locator('.gate').getAttribute('data-reason'), 'webgl');
      assert.equal(await page.locator('#boot, #room-canvas').count(), 0);
      await page.getByRole('link', { name: 'Back to the bothy' }).waitFor();
      for (const said of problems.splice(0)) assert.match(said, /WebGL/);
    }),

    scenario('no pointer lock, and the cursor is under the mouse all the same', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await page.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('not in here')); });
      await page.reload();
      await until(page, 'the game', (g) => g?.rig.onScreen && g.rig.engaged > 0.98);
      await page.mouse.click(500, 300);
      await until(page, 'the lock to be refused', (g) => g.controls.loose);
      const want = [120, 200];
      const at = await read(page, (g, [x, y]) => {
        const p = g.rig.worldPoint({ x, y }).project(g.rig.camera);
        return [(p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight];
      }, want);
      await page.mouse.move(...at);
      const got = await read(page, (g) => [g.client.pointer.x, g.client.pointer.y]);
      assert.ok(Math.hypot(got[0] - want[0], got[1] - want[1]) < 3, `wanted ${want}, got ${got}`);
      await page.mouse.move(998, 300);
      await until(page, 'the side of the window to turn his head', (g) => !g.rig.onScreen);
      await page.mouse.move(500, 300);
      await read(page, (g) => { g.rig.gaze.look = { yaw: 0, pitch: 1.2 }; g.hands.look(); });
      await page.mouse.down();
      await page.mouse.up();
      await until(page, 'a click on the ceiling to bring him back', (g) => g.rig.onScreen);
    }),

    scenario('the whole house on a telephone', { seed: 7 }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page) => {
      await page.locator('.gate').waitFor();
      assert.equal(await page.locator('.gate').getAttribute('data-reason'), 'turn');
      await page.setViewportSize({ width: 844, height: 390 });
      await page.getByRole('button', { name: 'Sit down' }).tap();
      await until(page, 'his nose to reach the glass', (g) => g.rig.engaged > 0.98);
      // Made in the page, in one go: with this many bedrooms on one processor, a tap from outside can take as long as a hold.
      const send = (...moves) => page.evaluate((moves) => {
        const target = document.getElementById('room-canvas');
        for (const [type, [clientX, clientY]] of moves) {
          const changedTouches = [new Touch({ identifier: 1, target, clientX, clientY })];
          target.dispatchEvent(new TouchEvent(type, { changedTouches, bubbles: true, cancelable: true }));
        }
      }, moves);
      const tap = (at) => send(['touchstart', at], ['touchend', at]);
      const onGlass = (x, y) => read(page, (g, [x, y]) => {
        const p = g.rig.worldPoint({ x, y }).project(g.rig.camera);
        return [(p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight];
      }, [x, y]);
      await tap(await onGlass(256, 265));
      await until(page, 'fifty-six whole k', (g) => g.client.screen === 'game');
      await page.getByRole('button', { name: 'Essay' }).tap();
      assert.notEqual(await read(page, (g) => g.client.homework), null);
      await page.getByRole('button', { name: 'Goblins' }).tap();
      await page.getByRole('button', { name: 'Say', exact: true }).tap();
      await page.keyboard.type('wave:hello');
      await page.keyboard.press('Enter');
      assert.equal(await read(page, (g) => g.client.spoke.said.text), 'hello');
      // The other mouse button.
      const grass = await onGlass(150, 140);
      // Switching away can swallow touchend. No menu should open while away,
      // and the next intentional hold must still work.
      await send(['touchstart', grass]);
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await page.waitForTimeout(450);
      assert.equal(await read(page, (g) => g.controls.menu), null);
      await send(['touchstart', grass]);
      await until(page, 'a menu', (g) => g.client.choosing);
      await send(['touchend', grass]);
      await tap(await onGlass(20, 20));
      assert.equal(await read(page, (g) => g.client.choosing), false);

      await skip(page, 'a question', (g) => g.talk.options.length > 0);
      await page.locator('.slip').nth(0).tap();
      assert.equal(await read(page, (g) => g.talk.options.length), 0);
      await skip(page, 'her to finish', (g) => !g.talk.current);

      // A look over his shoulder, and back.
      await send(['touchstart', [420, 200]], ...[460, 500, 600, 700, 760].map((x) => ['touchmove', [x, 200]]), ['touchend', [760, 200]]);
      assert.equal(await read(page, (g) => g.rig.onScreen), false);
      await page.getByRole('button', { name: 'Screen' }).tap();
      assert.equal(await read(page, (g) => g.rig.onScreen), true);

      await page.getByRole('button', { name: 'Get up' }).tap();
      await until(page, 'him to stand', (g) => g.rig.sit === 0);
      const mug = await read(page, (g) => {
        const item = g.clutter.items.find((i) => i.physical === 'mugs');
        g.rig.lookAt(item.proxy.getWorldPosition(g.door.clone()));
        for (let t = 0; t < 1; t += 0.05) g.step(0.05);
        const p = item.proxy.getWorldPosition(g.door.clone()).project(g.rig.camera);
        return [(p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight];
      });
      await tap(mug);
      await skip(page, 'a mug in his hand', (g) => g.hands.held?.physical === 'mugs');
      await page.getByRole('button', { name: 'Sit down' }).tap();
      await skip(page, 'him to walk over and sit', (g) => g.rig.seated && g.rig.sit === 1);
      await page.getByRole('button', { name: 'Pause' }).tap();
      await page.getByText('Swipe speed').waitFor();
    }),

    scenario('five evenings, five skies', { skipTitle: 1, seed: 7, night: 4, t: 200 }, {}, async (page) => {
      assert.equal(await read(page, (g) => g.hands.lately('window')), 'fireworks');
      await skip(page, 'a firework', (g) => g.room.outside.sky.material.uniforms.uBang.value.z > 0);
      assert.equal(await read(page, (g) => g.room.outside.pane), null);
      await page.goto(page.url().replace('night=4', 'night=2'));
      await until(page, 'Wednesday', (g) => g?.spec.night === 2 && g.state === 'playing');
      assert.equal(await read(page, (g) => g.hands.lately('window')), 'raining');
      assert.ok(await read(page, (g) => g.room.outside.pane !== null && g.room.sun.intensity === 0), 'rain on the glass and no sun');
    }),

    scenario('here you are, Mum', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await skip(page, 'Mum at the door with a question', (g) => g.evening.mumAt !== 'gone' && g.talk.options.length > 0);
      await page.evaluate(() => {
        const g = window.__game;
        g.stand();
        for (let t = 0; t < 2; t += 0.05) g.step(0.05);
        g.talk.answer(1);
        g.hands.take(g.clutter.items.find((i) => i.physical === 'laundry'));
        g.hands.give(g.hands.held);
      });
      await skip(page, 'what she thinks of that', (g) => g.talk.current?.text.includes('Why is it WARM?'));
      assert.equal(await read(page, (g) => g.hands.lately('bin')), null);
      await skip(page, 'her back', (g) => g.evening.mumAt === 'gone' && !g.stage.onSet);
      await page.evaluate(() => window.__game.hands.give(window.__game.clutter.items[0]));
      assert.equal(await read(page, (g) => g.overlay.note.text), 'She has got her hands full with you.');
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
      await read(page, (g) => { for (let i = 0; i < 12; i++) g.controls.moved(-90, 0); });
      await until(page, 'the edge of the glass to give way', (g) => !g.rig.onScreen && g.rig.seated && g.rig.lean < 0.6);
      await read(page, (g) => { for (let i = 0; i < 30 && !g.rig.onScreen; i++) g.controls.moved(40, 0); });
      await until(page, 'the cursor to be waiting for him', (g) => g.rig.onScreen && g.rig.lean > 0.9);
      await page.keyboard.down('Space');
      await until(page, 'a glance at the door', (g) => !g.rig.onScreen && g.rig.seated);
      await page.keyboard.up('Space');
      await until(page, 'nothing to have happened, officer', (g) => g.rig.onScreen);
    }),

    scenario('one conversation, two worlds', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await skip(page, 'a question', (g) => g.talk.options.length > 0 && g.talk.shown >= g.talk.current.text.length && g.onGlass);
      const film = await read(page, (g) => {
        cancelAnimationFrame(g.raf);
        g.frame = () => undefined;
        const paper = document.querySelector('.sheet');
        const look = () => {
          g.overlay.draw(1 / 60, g.overlayView(1 / 60));
          const up = paper.style.display !== 'none';
          const r = paper.getBoundingClientRect();
          return { glass: g.client.dialogue !== null, ink: up ? Number(paper.style.opacity) : 0, at: up ? [r.left, r.top, r.right, r.bottom] : null, box: g.glass?.chat };
        };
        const shoot = (n) => Array.from({ length: n }, () => {
          g.step(1 / 60);
          return look();
        });
        look();
        g.stand();
        const up = shoot(60);
        g.sit();
        return { up, down: shoot(100) };
      });
      const jump = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
      for (const [way, shots] of Object.entries(film)) {
        assert.ok(shots.every((s) => s.glass || s.ink > 0.99), `${way}: never without a sheet of paper`);
        const seen = shots.filter((s) => s.at);
        const worst = Math.max(...seen.slice(1).map((s, i) => jump(s.at, seen[i].at)));
        assert.ok(worst < 90, `${way}: the paper never jumps, and moved ${worst.toFixed(0)}px in a sixtieth of a second`);
        const landing = way === 'up' ? seen[0] : seen.at(-1);
        const [a, , c] = landing.box;
        assert.ok(jump(landing.at, [a.x, a.y, c.x, c.y]) < 25, `${way}: it comes off the glass where the glass had it: ${JSON.stringify(landing)}`);
      }
      assert.ok(film.up.at(-1).ink === 1 && !film.up.at(-1).glass, 'it followed him out');
      assert.ok(film.down.at(-1).at === null && film.down.at(-1).glass, 'and back in again');
    }),

    scenario('press Enter to say something', { skipTitle: 1, seed: 7, night: 1, t: 30 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen && g.rig.sit === 1 && !g.talk.current);
      await page.keyboard.press('Enter');
      await page.keyboard.type('wave:we wanted a mumm');
      await page.keyboard.press('Backspace');
      assert.deepEqual(await read(page, (g) => [g.client.draft, g.rig.standing ?? !g.rig.seated]), ['wave:we wanted a mum', false], 'W is a letter');
      await page.keyboard.press('Enter');
      assert.deepEqual(await read(page, (g) => [g.client.typing, g.client.spoke.said.text, g.client.spoke.said.motion]), [false, 'we wanted a mum', 'wave']);
      await skip(page, 'somebody to answer', (g) => g.client.chat.some((l) => l.who && l.who !== 'MikeTheMan91'));
      await skip(page, 'Mum to read it out', (g) => g.talk.current?.text.startsWith("'we wanted a mum'"));
      await skip(page, 'her to finish', (g) => !g.talk.current && g.evening.mumAt === 'gone');
      // The minimap is a map. It is also a button.
      await read(page, (g) => { g.client.press('left'); g.client.movePointer(478, 70); g.client.press('left'); });
      const from = await read(page, (g) => ({ at: g.client.sim.player.pos, to: g.client.sim.player.path.at(-1) }));
      assert.ok(from.to, 'a flag on the minimap');
      await skip(page, 'him to get there', (g) => g.client.sim.player.path.length === 0);
      assert.deepEqual(await read(page, (g) => g.client.sim.player.pos), from.to);
      await page.keyboard.press('w');
      await until(page, 'W to be a leg again', (g) => !g.rig.seated);
    }),

    scenario('right-click the bedroom', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await page.keyboard.press('e');
      await until(page, 'him to stand', (g) => g.rig.sit === 0);
      await read(page, (g) => g.rig.lookAt(g.spots.find((s) => s.id === 'monitor').proxy.getWorldPosition(g.door.clone())));
      await until(page, 'something to look at', (g) => g.hands.choices().length > 0);
      await page.mouse.click(500, 320, { button: 'right' });
      await until(page, 'Choose Option', (g) => g.controls.menu?.choices.at(-1).label === 'Cancel');
      const at = await read(page, (g) => g.controls.menu.choices.findIndex((c) => c.label.startsWith('Examine')));
      for (let i = 0; i < at; i++) await page.mouse.wheel(0, 100);
      await until(page, 'Examine', (g, at) => g.controls.menu.hover === at, at);
      await page.mouse.click(500, 320);
      await page.waitForFunction(() => document.querySelector('.live').textContent.length > 10);
      assert.equal(await read(page, (g) => g.controls.menu), null);
    }),

    scenario('click on it, and he goes', { skipTitle: 1, seed: 7, t: 100 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await watchCamera(page);
      await page.keyboard.press('e');
      await until(page, 'him to stand', (g) => g.rig.sit === 0);
      const click = async (what, label) => {
        await read(page, (g, id) => g.rig.lookAt([...g.spots, ...g.clutter.hotspots()].find((s) => s.id === id).proxy.getWorldPosition(g.door.clone())), what);
        await until(page, label, (g, label) => g.hands.choices()[0]?.label === label, label);
        await page.mouse.down();
        await page.mouse.up();
      };
      const from = await read(page, (g) => ({ ...g.rig.stand }));
      await click('laundry-0', 'Take Hoodie');
      assert.equal(await read(page, (g) => g.hands.held), null, 'his arms are not that long');
      await until(page, 'him to go and get it', (g) => g.hands.held?.id === 'laundry-0');
      // Picking it up ends the path. The last step still moves the eye used by lookAt.
      await until(page, 'his last step to settle', (g) => Math.hypot(g.rig.vx, g.rig.vz) < 0.01);
      const to = await read(page, (g) => ({ ...g.rig.stand }));
      assert.ok(Math.hypot(to.x - from.x, to.z - from.z) > 0.5, JSON.stringify([from, to]));
      // Halfway there, he thinks better of it.
      await read(page, (g) => {
        g.hands.throwHeld(null);
        g.rig.lookAt(g.door.clone().set(-1, 0, 1.2));
      });
      await until(page, 'that bit of carpet', (g) => g.hands.carpet && Math.hypot(g.hands.carpet.x + 1, g.hands.carpet.z - 1.2) < 0.05);
      await read(page, (g) => g.hands.choices().find((c) => c.label === 'Walk here').run());
      await until(page, 'him to be over there', (g) => !g.hands.errand && Math.hypot(g.rig.stand.x + 1, g.rig.stand.z - 1.2) < 0.15);
      await click('monitor', 'Sit-at Computer');
      await until(page, 'him to set off', (g) => g.rig.way.length > 0);
      await page.keyboard.press('s');
      await until(page, 'him to stop', (g) => !g.hands.errand && !g.rig.way.length && !g.rig.seated);
      await click('monitor', 'Sit-at Computer');
      await until(page, 'him to be back where he belongs', (g) => g.rig.seated && g.rig.onScreen && g.rig.sit === 1);
      const watch = await page.evaluate(() => window.__watch);
      assert.ok(watch.step < 6, `he walks there: ${JSON.stringify(watch)}`);
    }),

    scenario('just five more minutes', { skipTitle: 1, seed: 7, t: 298 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await skip(page, 'dinner', (g) => g.evening.talk.options[0] === 'Just five more minutes!');
      await page.keyboard.press('1');
      await until(page, 'a counter-offer', () => /Five\./.test(document.querySelector('.live').textContent));
      await skip(page, 'dinner, again', (g) => g.state === 'dinner');
    }),

    scenario('down before he is called', { skipTitle: 1, seed: 7, t: 236 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await skip(page, 'the last minute, and nobody on the landing', (g) => {
        if (g.evening.talk.options.length) g.evening.answer(1);
        // Not while she is on her way up with a Post-it.
        return g.evening.t > 262 && g.evening.dinnerSoon && g.evening.talk.idle;
      });
      await page.keyboard.press('e');
      await until(page, 'him to look at the door, and it to be an option', (g) => {
        if (g.rig.seated || g.rig.sit > 0) return false;
        g.rig.lookAt(g.door);
        return g.hands.target?.spot.id === 'door' && g.hands.choices()[0].label === 'Go-down Stairs';
      });
      await page.mouse.down();
      await page.mouse.up();
      await until(page, 'Mum to need a moment', () => /haven't CALLED you yet/.test(document.querySelector('.live').textContent));
      await skip(page, 'the report', (g) => g.state === 'report');
      assert.match(await page.locator('body').innerText(), /Came down before he was called/);
    }),

    scenario('a career file that has been sat on', {}, {
      storageState: { cookies: [], origins: [{ origin: new URL(process.env.SMOKE_URL ?? 'http://127.0.0.1:4173/').origin, localStorage: [{ name: 'j5mm-career-v1', value: '{"version":1,"week":' }, { name: 'j5mm-volume', value: 'loud' }] }] },
    }, async (page) => {
      await page.locator('.title-screen').waitFor();
      assert.match(await page.locator('.tonight').innerText(), /Monday/);
      await page.getByText('Your old week could not be read').waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem('j5mm-career-v1-torn')), '{"version":1,"week":');
    }),

    scenario('nowhere to keep anything, and Tuesday comes anyway', { night: null, skipTitle: 1, seed: 7, t: 290 }, {}, async (page) => {
      await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('no', 'SecurityError'); } }));
      await page.reload();
      await until(page, 'Monday', (g) => g?.rig.onScreen && g.spec.night === 0);
      await skip(page, 'the report', (g) => g.state === 'report');
      await page.getByText('This browser will not keep paperwork').waitFor();
      await page.getByRole('button', { name: 'Go to bed' }).click();
      await until(page, 'Tuesday', (g) => g?.spec.night === 1);
    }),

    scenario('two windows, one Monday', { skipTitle: 1, seed: 7, t: 290 }, {}, async (page) => {
      await until(page, 'Monday', (g) => g?.rig.onScreen);
      // The other window finishes first.
      await page.evaluate(() => {
        const g = window.__game;
        const mine = structuredClone(g.career);
        mine.week.reports.push({ total: 77, rows: [30, 20, 20, 7], endingTitle: 'x', seed: 1, milestones: [], choresDone: 1 });
        mine.week.night = 1;
        localStorage.setItem('j5mm-career-v1', JSON.stringify(mine));
      });
      await skip(page, 'the report', (g) => g.state === 'report');
      await page.getByText('already been filed, from another window').waitFor();
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('j5mm-career-v1')).week.reports[0].total), 77);
      await page.getByRole('button', { name: 'Go to bed' }).click();
      await until(page, 'Tuesday', (g) => g?.spec.night === 1);
    }),

    scenario('Exhibit A', { skipTitle: 1, seed: 7, t: 97 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      const before = await read(page, (g) => [g.renderer.domElement.width, g.renderer.domElement.height, g.room.bigLight.intensity]);
      await read(page, (g) => g.setCaptions(true));
      await skip(page, 'the flash', (g) => {
        if (g.talk.options.length) g.talk.answer(2);
        return g.dazzle > 0;
      });
      assert.deepEqual(await read(page, (g) => [g.renderer.domElement.width, g.renderer.domElement.height, g.room.bigLight.intensity]), before, 'the room is put back');
      assert.match(await read(page, (g) => g.overlay.noise.text), /Click/);
      await until(page, 'an objection', () => /FLASH/.test(document.querySelector('.live').textContent));
      await skip(page, 'the report', (g) => {
        if (g.talk.options.length) g.talk.answer(2);
        return g.state === 'report';
      });
      const print = page.getByRole('button', { name: /Mike from behind.*The suspect/ });
      // It is a picture of something.
      const shades = await print.locator('img').evaluate(async (img) => {
        await img.decode();
        const c = document.createElement('canvas').getContext('2d');
        c.drawImage(img, 0, 0, 40, 34);
        const { data } = c.getImageData(4, 4, 32, 20);
        return new Set(Array.from({ length: data.length / 4 }, (_, i) => data[i * 4] >> 4)).size;
      });
      assert.ok(shades > 6, `${shades} shades of bedroom`);
      await print.click();
      await page.getByRole('button', { name: 'Put it back' }).click();
      // The browser says that a dialog has shut a moment after it shuts it, and only then is it taken away.
      await page.locator('dialog').waitFor({ state: 'detached' });
    }),

    scenario('Saturday, and you be Mum', { night: null, seed: 7 }, {
      storageState: { cookies: [], origins: [{ origin: new URL(process.env.SMOKE_URL ?? 'http://127.0.0.1:4173/').origin, localStorage: [{ name: 'j5mm-career-v1', value: JSON.stringify(oldHand) }] }] },
    }, async (page) => {
      await page.getByRole('button', { name: 'or Saturday, and you be Mum' }).click();
      await until(page, 'the landing', (g) => g?.state === 'saturday');
      // Taking hold of the mouse used to turn her round to face the airing cupboard.
      await until(page, 'the mouse', () => !!document.pointerLockElement || window.__game.controls.loose);
      assert.equal(await read(page, (g) => g.rig.stand.yaw), 0);
      const does = (label) => page.evaluate((l) => {
        const g = window.__game;
        g.hands.look();
        const c = g.hands.choices().find((x) => x.label === l);
        c?.run();
        return !!c;
      }, label);
      const answers = async (n) => {
        await skip(page, 'something to say', (g) => g.talk.options.length > 0);
        await page.keyboard.press(`${n}`);
        await until(page, 'it said', (g) => g.talk.options.length === 0);
      };
      await skip(page, 'the door', (g) => (g.hands.look(), g.hands.choices()[0]?.label === 'Knock-on Door'));
      await does('Knock-on Door');
      await answers(1);
      // She has seen the back of it before.
      await skip(page, 'quiet', (g) => g.talk.idle);
      assert.match(await read(page, (g) => g.saturday.speaker({ who: 'mike', text: '' }).name), /back of Mike's head/);
      for (const n of [2, 3, 1]) {
        await skip(page, 'quiet', (g) => g.talk.idle && g.saturday.phase === 'room');
        await read(page, (g) => g.rig.lookAt(g.spots.find((s) => s.id === 'mike').proxy.getWorldPosition(g.door.clone())));
        await skip(page, 'him', (g) => (g.hands.look(), g.hands.choices()[0]?.label === 'Talk-to Mike'));
        assert.ok(await does('Talk-to Mike'));
        if (n === 2) {
          await skip(page, 'a choice of replies to Mike', (g) => g.talk.options.length === 4);
          await page.mouse.down({ button: 'right' });
          await page.mouse.up({ button: 'right' });
          await until(page, 'both the room menu and the replies', g => g.overlay.rows && g.overlay.papered > 0);
          assert.ok(await read(page, g => g.overlay.rows.y + g.overlay.rows.h <= g.overlay.paper), 'Cancel stays above the replies');
          await page.mouse.down({ button: 'right' });
          await page.mouse.up({ button: 'right' });
        }
        await answers(n);
      }
      await skip(page, 'his face', (g) => g.saturday.ready);
      assert.deepEqual(await read(page, (g) => g.saturday.list.map((q) => [q.label, q.done])), [['See his face', 1], ['Photograph', 0]]);
      assert.ok(await does('Photograph Mike'));
      await answers(1);
      await skip(page, 'the homework', (g) => g.state === 'report');
      assert.match(await page.locator('.prose').innerText(), /She only had to say it once/);
      await page.getByRole('button', { name: 'Put it on the fridge' }).click();
      await page.getByRole('button', { name: /The fridge/ }).click();
      await page.getByRole('heading', { name: 'Saturday' }).waitFor();
      await page.getByRole('button', { name: /turned round for once/ }).waitFor();
      // And his week is exactly as he left it.
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('j5mm-career-v1'))), oldHand);
      await page.getByRole('button', { name: 'Shut the fridge' }).click();
      await page.getByRole('button', { name: 'or Sunday, and Mum has an account' }).waitFor();
    }),

    scenario('Sunday, and Mum has made an account', { night: null, seed: 7 }, {
      storageState: { cookies: [], origins: [{ origin: new URL(process.env.SMOKE_URL ?? 'http://127.0.0.1:4173/').origin, localStorage: [
        { name: 'j5mm-career-v1', value: JSON.stringify(oldHand) },
        { name: 'j5mm-fridge-v1', value: JSON.stringify({ week: [], kept: {}, saturday: { src: 'data:image/jpeg;base64,/9j/2Q==', caption: 'him', alt: 'him' } }) },
      ] }] },
    }, async (page) => {
      await page.getByRole('button', { name: 'or Sunday, and Mum has an account' }).click();
      await until(page, 'the glass', (g) => g?.sunday && g.rig.onScreen);
      const phase = (p) => skip(page, p, `(g) => g.sunday.phase === '${p}' && g.talk.idle`);
      const answers = async (n) => {
        await skip(page, 'something to say', (g) => g.talk.options.length > 0);
        await page.keyboard.press(`${n}`);
        await until(page, 'it said', (g) => g.talk.options.length === 0);
      };
      const walk = (x, y) => page.evaluate(([x, y]) => window.__game.client.sim.commandWalk({ x, y }), [x, y]);
      await phase('find');
      await walk(8, 21);
      await answers(2);
      await phase('tour');
      for (const [x, y] of [[8, 23], [12, 21], [4, 12]]) {
        await walk(x, y);
        await skip(page, 'a look round', (g) => g.sunday.phase === 'stray' || (g.talk.idle && !g.client.sim.player.path.length && g.sunday.mum.pos && Math.abs(g.sunday.mum.pos.y - g.client.sim.player.pos.y) < 3));
      }
      await skip(page, 'an uninvited guest', (g) => g.sunday.phase === 'stray');
      assert.ok(await page.evaluate(() => {
        const { sim } = window.__game.client;
        const { pos } = sim.goblinById('stray');
        const fight = sim.optionsAt(pos.x, pos.y).find((o) => /^Attack/.test(o.label));
        if (fight) sim.invoke(fight);
        return !!fight;
      }));
      await answers(1);
      await phase('gather');
      await walk(8, 22);
      await phase('trees');
      await phase('six');
      assert.equal(await read(page, (g) => g.client.dinnerIn), 0);
      assert.ok(await read(page, g => g.sunday.mum.wanted), 'the map points to Mum when it is time to fetch her');
      assert.ok(await read(page, g => {
        const { x, y } = g.sunday.mum.pos;
        return g.client.sim.walkable(x, y + 1);
      }), 'the tile in front of Mum is clear of the house roof at dinner');
      await page.keyboard.press('e');
      await skip(page, 'his feet', (g) => !g.rig.seated);
      for (let i = 0; i < 3; i++) {
        await skip(page, 'the stairs', (g) => {
          if (!g.talk.idle) return false;
          g.rig.stand.x = -0.9;
          g.rig.stand.z = 1.2;
          g.rig.lookAt(g.door);
          g.hands.look();
          const c = g.hands.choices().find((x) => x.label === 'Shout-down Stairs');
          c?.run();
          return !!c;
        });
      }
      await answers(1);
      await skip(page, 'the paperwork', (g) => g.state === 'report');
      assert.match(await page.locator('.incidents').innerText(), /beans on toast/);
      await page.getByRole('button', { name: 'Put it on the fridge' }).click();
      await page.getByRole('button', { name: /The fridge/ }).click();
      await page.getByRole('heading', { name: 'Weekend' }).waitFor();
      await page.getByRole('button', { name: /mustard cardigan is Mum/ }).waitFor();
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('j5mm-career-v1'))), oldHand);
    }),

    scenario('Friday is the same Friday in the morning', { night: null, seed: 7 }, drawerWith({
      'j5mm-career-v1': { ...oldHand, week: {
        night: 4, suspicionCarry: 5, lieDebt: 1, archivistUsed: true, excuses: [1, 1, 0, 0],
        reports: Array.from({ length: 5 }, () => ({ total: 60, rows: [20, 20, 15, 5], endingTitle: 'x', seed: 1, milestones: [], choresDone: 2 })),
      } },
    }), async (page) => {
      // She went to bed at five out of ten. Twice that is Grounded.
      assert.doesNotMatch(await page.locator('.weekly').innerText(), /Grounded/);
    }),

    scenario('room for the evening or the photograph, but not both', { night: null, skipTitle: 1, seed: 7, t: 60 }, {}, async (page) => {
      await until(page, 'Monday', (g) => g?.rig.onScreen);
      await skip(page, 'a photograph', (g) => g.photographer.film !== null);
      await page.evaluate(() => {
        const g = window.__game;
        const { film } = g.photographer;
        const photo = JSON.stringify({ week: [g.photographer.collect(0)], kept: {} }).length;
        g.photographer.film = film;
        let junk = '';
        for (let n = 1 << 22; n >= 1; n >>= 1) {
          try {
            localStorage.setItem('somebody-else', junk + 'x'.repeat(n));
            junk += 'x'.repeat(n);
          } catch { /* That much is too much. */ }
        }
        localStorage.setItem('somebody-else', junk.slice(photo + 150));
      });
      await skip(page, 'the report', (g) => g.state === 'report');
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('j5mm-career-v1'))?.week.reports.length), 1, 'the evening is the one to keep');
    }),

    scenario('another window comes to the front while he is watching the door', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await page.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('not in here')); });
      await page.reload();
      await until(page, 'the game', (g) => g?.rig.onScreen && g.rig.sit === 1);
      await page.keyboard.down('Space');
      await until(page, 'him to look', (g) => g.rig.glancing);
      // The key comes up somewhere else, and nobody tells the page.
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await until(page, 'him to stop looking', (g) => !g.rig.glancing && g.rig.onScreen);
      await page.keyboard.up('Space');
      // With no lock to lose, Esc is only a key. It still has to work.
      await page.keyboard.press('Escape');
      await page.locator('.pause').waitFor({ timeout: 5000 });
      assert.equal(await read(page, (g) => g.paused), true);
      await page.getByRole('button', { name: 'Carry on' }).click();
      await page.keyboard.press('Enter');
      await until(page, 'him to be halfway through a word', (g) => g.client.typing);
      await page.keyboard.type('hel');
      assert.equal(await read(page, (g) => g.client.draft), 'hel');
      // The first Escape cancels the draft. Only the next one should pause the game.
      await page.keyboard.press('Escape');
      assert.deepEqual(await read(page, (g) => [g.client.typing, g.client.draft, g.paused]), [false, '', false]);
      await page.keyboard.press('Escape');
      await page.locator('.pause').waitFor({ timeout: 5000 });
      assert.equal(await read(page, (g) => g.paused), true);
    }),

    scenario('nothing he throws is gone for good', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await page.keyboard.press('e');
      await until(page, 'him to stand', (g) => g.rig.sit === 0);
      // Down the middle of the beanbag, over by the wall where the far side of the bed is, and into a slipper.
      for (const [where, kind, x, z] of [['the beanbag', 'laundry', 1.72, 1.18], ['the bed', 'laundry', -2.1, -1.5], ['the slippers', 'wrappers', -1.16, 0.5]]) {
        await read(page, (g, at) => {
          const item = g.clutter.items.find((i) => i.physical === at.kind);
          const p = g.door.clone().set(at.x, 1.2, at.z);
          g.clutter.throwItem(item, p, p.clone().set(0, 0, 0));
        }, { kind, x, z });
        await until(page, 'it to land', (g) => !g.clutter.busy);
        await read(page, (g, kind) => {
          Object.assign(g.rig.stand, { x: 0.3, z: 0.4 });
          g.rig.lookAt(g.clutter.items.find((i) => i.physical === kind).proxy.getWorldPosition(g.door.clone()));
        }, kind);
        // Until he has looked, what is under the cursor is still whatever was there before.
        await until(page, `a way to pick it up from ${where}`, (g, kind) => g.hands.target?.spot.id === g.clutter.items.find((i) => i.physical === kind).id && g.hands.choices()[0]?.label.startsWith('Take'), kind, 6000);
        await page.mouse.down();
        await page.mouse.up();
        await until(page, `him to go and get it from ${where}`, (g, kind) => g.hands.held?.physical === kind, kind, 12_000);
        await read(page, (g) => g.hands.throwHeld(null));
        await until(page, 'it to land again', (g) => !g.hands.held && !g.clutter.busy);
      }
    }),

    scenario('the line drops with a list open', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen && g.client.screen === 'game' && g.client.sim.connected);
      assert.deepEqual(await read(page, (g) => {
        const { client } = g;
        client.movePointer(200, 150);
        client.press('right');
        const open = client.choosing;
        client.sim.setConnected(false);
        for (let i = 0; i < 400 && !client.sim.isLoggedOut; i++) g.step(0.05);
        g.step(0.05);
        return [open, client.sim.isLoggedOut, client.choosing];
      }), [true, true, false], 'nobody can walk anywhere until Linda has finished');
    }),

    scenario('a wet Wednesday in a tab nobody is looking at', { skipTitle: 1, seed: 7, night: 2, t: 290 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await page.mouse.click(500, 300);
      await until(page, 'the sound of rain', (g) => g.sound.ctx?.state === 'running');
      await skip(page, 'the report', (g) => g.state === 'report');
      const look = (away) => page.evaluate((away) => {
        Object.defineProperty(document, 'hidden', { get: () => away, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, away);
      await look(true);
      await until(page, 'the rain to stop', (g) => g.sound.ctx.state === 'suspended');
      await look(false);
      await until(page, 'the rain to come back', (g) => g.sound.ctx.state === 'running');
    }),

    scenario('the weekend is in the house before anybody asks for it', { night: null, seed: 7 }, drawerWith({ 'j5mm-career-v1': oldHand }), async (page) => {
      await page.getByRole('button', { name: 'or Saturday, and you be Mum' }).waitFor();
      await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /\/saturday[^/]*\.(js|ts)/.test(r.name)), null, { timeout: 10_000 });
    }),

    scenario('he lets go of W on the way to dinner, and goes anyway', { skipTitle: 1, seed: 7, t: 295 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await read(page, (g) => {
        cancelAnimationFrame(g.raf);
        g.frame = () => undefined;
      });
      await skip(page, 'him to set off', (g) => g.state === 'dinner' && g.rig.keys.has('KeyW'));
      const from = await read(page, (g) => g.rig.stand.z);
      await page.keyboard.up('KeyW');
      await skip(page, 'the report', (g) => g.state === 'report');
      const went = await read(page, (g, z) => g.rig.stand.z - z, from);
      assert.ok(went > 0.5, `he followed the smell of it (${went.toFixed(2)} m)`);
    }),

    scenario('killed at the counter', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen && g.client.screen === 'game' && g.client.sim.connected);
      assert.deepEqual(await read(page, (g) => {
        const { client } = g;
        const { sim } = client;
        client.pointer = { x: 200, y: 150 };
        const wyn = sim.optionsAt(...(() => {
          for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) if (sim.thingAt(x, y).kind === 'trader') return [x, y];
          throw new Error('no Wyn');
        })()).find((o) => /^Trade/.test(o.label));
        client.choose(wyn);
        for (let i = 0; i < 1200 && !client.shopOpen; i++) g.step(0.05);
        const open = client.shopOpen;
        sim.killPlayer(false);
        for (let i = 0; i < 30; i++) g.step(0.05);
        return [open, client.shopOpen];
      }), [true, false], 'Wyn does not deliver');
    }),

    scenario('the graphics card goes to make a cup of tea', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await page.mouse.click(500, 300);
      await until(page, 'him to have hold of the mouse', (g) => g.controls.locked);
      await read(page, (g) => { window.__kettle = g.renderer.getContext().getExtension('WEBGL_lose_context'); window.__kettle.loseContext(); });
      await until(page, 'everything to wait', (g) => g.paused && g.lost);
      await page.keyboard.press('Escape');
      assert.ok(await read(page, (g) => g.paused), 'Escape must not resume into a blank screen');
      assert.ok(await page.getByRole('button', { name: 'Waiting for the picture…' }).isDisabled());
      assert.equal(await page.evaluate(() => document.pointerLockElement), null, 'nobody can press Carry on without a mouse');
      await page.evaluate(() => window.__kettle.restoreContext());
      await until(page, 'it to come back', (g) => !g.lost);
      await page.getByRole('button', { name: 'Carry on' }).click();
      await until(page, 'the evening to carry on', (g, t) => !g.paused && g.evening.t > 1);
      await until(page, 'the room to reach the software display', (g) => {
        const gl = g.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
        if (!info || !/SwiftShader/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) return true;
        const screen = g.canvas.nextElementSibling;
        if (screen.width !== g.canvas.width || screen.height !== g.canvas.height) return false;
        const pixels = screen.getContext('2d').getImageData(0, 0, screen.width, screen.height).data;
        return pixels.some((v, i) => i % 4 !== 3 && v > 70);
      });
      const lit = await read(page, (g) => {
        g.paint(0.05);
        // Inspect this exact frame without forcing Chrome to synchronously
        // read the WebGL canvas through drawImage. Row order doesn't affect
        // the brightness count.
        const gl = g.renderer.getContext();
        const raw = document.createElement('canvas');
        raw.width = gl.drawingBufferWidth;
        raw.height = gl.drawingBufferHeight;
        const pixels = new ImageData(raw.width, raw.height);
        const pack = gl.createBuffer();
        try {
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
          gl.bufferData(gl.PIXEL_PACK_BUFFER, pixels.data.byteLength, gl.STREAM_READ);
          gl.readPixels(0, 0, raw.width, raw.height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
          gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels.data);
        } finally {
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
          gl.deleteBuffer(pack);
        }
        raw.getContext('2d').putImageData(pixels, 0, 0);
        const c = document.createElement('canvas').getContext('2d');
        c.drawImage(raw, 0, 0, 20, 20);
        return c.getImageData(0, 0, 20, 20).data.filter((v, i) => i % 4 !== 3 && v > 40).length;
      });
      assert.ok(lit > 300, `a room again, not a black rectangle (${lit})`);
      assert.equal(await read(page, (g) => g.renderer.getContext().getError()), 0, 'clean WebGL state after recovery');
    }),

    scenario('in writing, on the minimap', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      await skip(page, 'a Post-it, and her to go', (g) => {
        g.rig.gaze.cursor = { x: 452, y: 60 };
        return g.notes.list.length === 1 && g.evening.mumAt === 'gone' && g.rig.onScreen;
      });
      await until(page, 'the cursor to be behind the paper', (g) => g.client.paper === 'Peel-off Note' && g.rig.sit === 1);
      const plans = () => read(page, (g) => JSON.stringify([g.client.sim.player.path, g.client.sim.player.intent]));
      const before = await plans();
      await page.mouse.down();
      await page.mouse.up();
      await until(page, 'the note to come away', (g) => !g.notes.list[0].stuck);
      assert.equal(await plans(), before, 'the click stopped at the paper');
      await until(page, 'Mum to have heard it', (g) => g.evening.talk.current?.text === 'I heard that peel.');
    }),

    // Full quality, one frame at a time, because it is a lot to ask of a processor.
    scenario('somebody behind him, and then nobody but him', { skipTitle: 1, seed: 7, quality: null, t: 285 }, {}, async (page) => {
      await until(page, 'the game', (g) => g !== undefined);
      await read(page, (g) => {
        cancelAnimationFrame(g.raf);
        g.frame = () => undefined;
      });
      await skip(page, 'his nose to reach the glass', (g) => g.rig.onScreen && g.rig.sit === 1);
      const glass = () => read(page, async (g) => {
        for (let i = 0; i < 3; i++) g.paint(0.4);
        const { company } = g.mirror;
        const px = new Uint16Array(4 * company.width * company.height);
        await g.renderer.readRenderTargetPixelsAsync(company, 0, 0, company.width, company.height, px);
        let mum = 0;
        for (let i = 3; i < px.length; i += 4) if (px[i] > 0) mum++;
        const { info } = g.renderer;
        info.autoReset = false;
        info.reset();
        g.paint(1 / 60);
        info.autoReset = true;
        const met = [info.programs.length, info.memory.geometries];
        return { mum, ghost: g.ghost, silver: g.silver, met, draws: info.render.calls, gl: g.renderer.getContext().getError() };
      });
      const alone = await glass();
      await read(page, (g) => g.direct([{ type: 'mum', where: 'door', pose: 'hips' }]));
      await skip(page, 'her to reach the doorway', (g) => g.stage.arrived);
      const door = await glass();
      assert.deepEqual(door.met, alone.met, 'the graphics card has already met Mum');
      assert.ok(alone.draws < 45 && door.draws < 90, `the bedroom is cheap, and so is Mum: ${alone.draws}, then ${door.draws} draw calls`);
      assert.ok(door.mum > 300 && door.ghost > alone.ghost + 0.2, `she shows up in the glass: ${JSON.stringify([alone, door])}`);
      await skip(page, 'the screen to go', (g) => g.state === 'dinner' && g.power === 0);
      const off = await glass();
      assert.ok(off.silver > alone.silver + 0.2, `and then it is a mirror: ${JSON.stringify([alone, off])}`);
      await skip(page, 'him to recognise somebody', () => /It's you/.test(document.querySelector('.live').textContent));
      assert.equal(await read(page, (g) => g.rig.seated), true);
      await skip(page, 'the report', (g) => g.state === 'report');
      assert.deepEqual([alone.gl, door.gl, off.gl], [0, 0, 0]);
    }),

    scenario('pause, and Mum waits', { skipTitle: 1, seed: 7 }, {}, async (page) => {
      await until(page, 'the game', (g) => g?.rig.onScreen);
      // Hold one software frame across a resize. The paused screen must
      // catch up when it finishes even if the player never presses Resume.
      const release = await page.evaluateHandle(async () => {
        const source = document.querySelector('#room-canvas');
        if (source.style.opacity !== '0') return () => {};
        const gl = source.getContext('webgl2'), wait = gl.clientWaitSync;
        await new Promise(resolve => {
          gl.clientWaitSync = () => { resolve(); return gl.TIMEOUT_EXPIRED; };
        });
        return () => { gl.clientWaitSync = wait; };
      });
      await read(page, (g) => g.pause(true));
      await page.locator('.pause').waitFor();
      const t = await read(page, (g) => g.evening.t);
      await page.setViewportSize({ width: 1080, height: 646 });
      await page.waitForTimeout(250);
      await release.evaluate(resume => resume());
      await page.waitForFunction(() => {
        const source = document.querySelector('#room-canvas');
        const screen = source.style.opacity === '0' ? source.nextElementSibling : source;
        return screen.width === source.width && screen.height === source.height && source.clientWidth === 1080;
      });
      await page.getByRole('link', { name: 'Back to the bothy' }).waitFor();
      await page.waitForTimeout(400);
      assert.equal(await read(page, (g) => g.evening.t), t);
      await page.getByLabel('Mouse speed').fill('2');
      assert.equal(await read(page, (g) => {
        const was = g.rig.gaze.cursor.x;
        g.controls.moved(10, 0);
        const fast = g.rig.gaze.cursor.x - was;
        g.controls.setFeel(1);
        g.controls.moved(10, 0);
        return Math.round((fast / (g.rig.gaze.cursor.x - was - fast)) * 10);
      }), 20);
      assert.equal(await page.evaluate(() => localStorage.getItem('j5mm-mouse')), '1');
      await page.getByRole('button', { name: 'Carry on' }).click();
      await until(page, 'time to resume', (g, t) => g.evening.t > t, t);
      assert.equal(await page.locator('.pause').count(), 0);
    }),
  ]);
  console.log(`SMOKE PASS: ${passed} scenarios`);
} finally {
  await browser.close();
}
