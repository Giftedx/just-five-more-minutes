/** One whole evening, lived by a fairly good son. */
import assert from 'node:assert/strict';
import { launch, open, read, sitDown, tidy, until } from './browser.mjs';

const night = Number(process.argv.find((a) => a.startsWith('--night='))?.slice('--night='.length) ?? 0);
const browser = await launch();
const { page, problems } = await open(browser, { speed: 10, skipTitle: 1, seed: 0x00c0ffee, night });

try {
  await until(page, 'the game', (g) => g?.state === 'playing' && g.rig.onScreen);
  // Kept from the inside, because lines go by quickly at ten times speed.
  await read(page, (g) => {
    const log = { said: [], cues: [], answered: 0, distantDialogue: false };
    window.__log = log;
    const { talk } = g.evening;
    const onLine = talk.onLine;
    talk.onLine = (line) => {
      log.said.push(`${line.who}: ${line.text}`);
      onLine?.(line);
    };
    const update = g.evening.update.bind(g.evening);
    g.evening.update = (dt, seen) => {
      const cues = update(dt, seen);
      if (g.rig.leanLimit < 1 && talk.current && g.onGlass) log.distantDialogue = true;
      log.cues.push(...cues);
      if (g.evening.ended) window.__facts = g.evening.sessionData(g.client.sim);
      return cues;
    };
  });

  const done = new Set();
  let answers = 0;
  let flipped = false;
  // He can carry a mug and argue at the same time.
  const mouth = (async () => {
    while (await read(page, (g) => g.state === 'playing')) {
      const now = await read(page, (g) => ({ asking: g.evening.talk.options.length > 0, inspected: g.evening.mumAt === 'inside' && g.rig.seated }));
      if (now.asking) {
        if (now.inspected && !flipped) {
          flipped = true;
          await page.keyboard.press('f');
        }
        await page.keyboard.press(String((answers++ % 4) + 1));
      }
      await page.waitForTimeout(50);
    }
  })();
  while (await read(page, (g) => g.state === 'playing')) {
    const now = await read(page, (g) => ({
      inside: g.evening.mumAt === 'inside',
      due: g.evening.list.filter((c) => c.done < c.total).map((c) => c.chore),
      t: g.evening.t,
      seated: g.rig.seated,
      expecting: g.evening.spec.beats.inspection !== undefined && g.evening.t > 165 && g.evening.t < 235,
    }));
    if (now.due.length && now.t < 275 && !(now.expecting && now.seated)) {
      const chore = now.due.find((c) => !done.has(c));
      if (chore) {
        done.add(chore);
        await tidy(page, chore);
        await sitDown(page).catch(async (error) => {
          if (await read(page, (g) => g.state === 'playing')) throw error;
        });
      }
    } else if (flipped && !now.inside && (await read(page, (g) => g.client.homework !== null))) {
      await page.keyboard.press('f');
    }
    await page.waitForTimeout(60);
  }
  await mouth;

  await until(page, 'dinner', (g) => g.state === 'report', null, 20_000);
  const log = await page.evaluate(() => window.__log);
  const facts = await page.evaluate(() => window.__facts);
  const cues = (type) => log.cues.filter((c) => c.type === type);
  assert.ok(answers >= 3, `Mum should have asked things: ${answers}`);
  assert.equal(log.distantDialogue, false, 'inspection dialogue follows the pulled-back camera');
  assert.ok(log.said.length > 12, `an evening of conversation: ${log.said.length} lines`);
  const sentences = log.said.filter((l) => l.startsWith('mum:') && l.length > 30);
  assert.deepEqual(sentences.filter((l, i) => sentences.indexOf(l) !== i), [], 'she never repeats herself in one evening');
  assert.equal(cues('choreDone').length, done.size);
  assert.ok(done.size >= 2, `chores finished: ${[...done]}`);
  assert.equal(cues('line').length, night === 2 ? 2 : 0, 'Auntie Linda rings on Wednesdays');
  if (night === 3) assert.ok(log.cues.some((c) => c.type === 'mum' && c.where === 'inside'), 'Thursday has an inspection in it');
  assert.ok(facts, 'the evening leaves evidence');

  const report = page.locator('.report');
  await report.waitFor();
  await report.getByRole('link', { name: 'Back to the bothy' }).waitFor();
  assert.equal(await report.locator('tbody tr').count(), 4);
  assert.match(await report.locator('.grade').innerText(), /^[A-F]/);
  assert.match(await report.locator('.seed').innerText(), /\d+\/100, form 00C0FFEE/);
  assert.equal(await page.evaluate(() => localStorage.getItem('j5mm-career-v1')), null, 'a rehearsal leaves no record');
  assert.deepEqual(problems, []);
  console.log(`E2E PASS night ${night}: ${done.size} chores, ${answers} answers, ${log.said.length} lines, grade ${await report.locator('.grade').innerText()}`);
} catch (error) {
  if (problems.length) console.error(problems.join('\n'));
  await page.screenshot({ path: `shots/e2e-night-${night}.png` }).catch(() => undefined);
  throw error;
} finally {
  await browser.close();
}
