/** Monday to Friday, and what the house does at ten to ten. */
import assert from 'node:assert/strict';
import { launch, open, read, until } from './browser.mjs';

const DAYS = [/Monday/, /Tuesday/, /Wednesday: Auntie Linda/, /Thursday/, /Friday/];
const browser = await launch();
const params = { speed: 30, skipTitle: 1, seed: 0x00c0ffee, night: null };
let { page, context, problems } = await open(browser, params);
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('j5mm-career-v1')));

try {
  for (let night = 0; night < 5; night++) {
    if (night >= 2) {
      // From Wednesday on, through the front door like everybody else.
      await page.locator('.title-screen').waitFor();
      assert.match(await page.locator('.tonight').innerText(), DAYS[night]);
      await page.getByRole('button', { name: 'Sit down' }).click();
    }
    await until(page, `night ${night}`, (g, n) => g?.state === 'playing' && g.spec.night === n, night);
    // Everything he says this week is the same thing.
    while (await read(page, (g) => g.state === 'playing')) {
      if (await read(page, (g) => g.evening.talk.options.length > 0)) await page.keyboard.press('3');
      await page.waitForTimeout(40);
    }
    await page.locator('.report').waitFor({ timeout: 20_000 });
    const career = await saved();
    assert.equal(career.week.reports.length, night + 1);
    const shelf = await page.evaluate(() => JSON.parse(localStorage.getItem('j5mm-fridge-v1')));
    assert.equal(shelf.week.filter(Boolean).length, night + 1, 'a photograph a night');
    await page.locator('.exhibit img').waitFor();
    assert.equal(await page.locator('.report .week-day b').nth(night).innerText().then((t) => t.length > 0), true);
    if (night === 1) {
      // Close the browser on Tuesday. Wednesday should not mind.
      await page.close();
      const again = await open(browser, { ...params, skipTitle: null }, { context });
      ({ page, problems } = again);
    } else {
      await page.locator('.report .go').click();
    }
  }

  // Friday, 21:52.
  await until(page, 'a light under the door', (g) => g.state === 'epilogue');
  // Closing the browser on her does not make her go to bed.
  await until(page, 'her first click', (g) => g.talk.current !== null);
  await page.reload();
  await until(page, 'the light to still be on', (g) => g?.state === 'epilogue');
  const said = [];
  let beside = false;
  while (await read(page, (g) => g.state === 'epilogue')) {
    const now = await read(page, (g) => ({ line: g.talk.current?.text ?? null, asking: g.talk.options.length > 0 }));
    if (now.line && said.at(-1) !== now.line) said.push(now.line);
    beside ||= await read(page, (g) => g.beside);
    if (now.asking) await page.keyboard.press('1');
    await page.waitForTimeout(80);
  }
  assert.ok(beside, 'he budges up');
  assert.ok(said.includes('…Just five more minutes.'), `she says it: ${JSON.stringify(said)}`);
  assert.ok(said.some((l) => l.includes('economy')), `and gives him his own excuse back: ${JSON.stringify(said)}`);

  await page.locator('.report.weekly').waitFor();
  const title = await page.locator('#verdict-title').innerText();
  assert.ok(title.length > 3);
  assert.equal(await page.locator('.report .print').count(), 6, 'five of him, and one of them');
  await page.setViewportSize({ width: 1120, height: 720 });
  await page.waitForFunction(() => {
    const button = document.querySelector('.weekly .go.hers');
    return button && button.getBoundingClientRect().bottom <= innerHeight;
  }, null, { timeout: 5000 });

  // Unread mail stays unread.
  await page.reload();
  await page.locator('.report.weekly').waitFor();
  await page.locator('.report.weekly').getByRole('link', { name: 'Back to the bothy' }).waitFor();
  assert.equal(await page.locator('#verdict-title').innerText(), title, 'the verdict does not change its mind overnight');
  await page.getByRole('button', { name: 'Another week' }).click();
  await page.locator('.title-screen').waitFor();
  const career = await saved();
  assert.equal(career.week.reports.length, 0);
  assert.equal(career.gallery.length, 1);
  assert.equal(career.weeksCompleted.length, 1);
  // One ending, one photograph, on the fridge.
  const fridge = page.locator('.endings');
  assert.match(await fridge.innerText(), /endings 1 of/);
  await fridge.click();
  await page.locator('.fridge').getByRole('button', { name: /squashed into one photograph/ }).click();
  const copy = page.getByRole('link', { name: 'Get a copy done' });
  assert.match(await copy.getAttribute('href'), /^data:image\/jpeg;base64,/);
  assert.match(await copy.getAttribute('download'), /^five-more-minutes-[a-z0-9-]+\.jpg$/);
  await page.keyboard.press('Escape');
  await copy.waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await page.locator('.fridge').waitFor({ state: 'detached' });
  assert.deepEqual(problems, []);
  console.log(`WEEK PASS: "${title}"`);
} catch (error) {
  if (problems.length) console.error(problems.join('\n'));
  throw error;
} finally {
  await context.close();
  await browser.close();
}
