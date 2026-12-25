import assert from 'node:assert/strict';
import { launch } from './browser.mjs';

const targetUrl = new URL(process.env.SMOKE_URL ?? 'http://127.0.0.1:4173/');
const expectedOrigin = targetUrl.origin;
const failedResponses = [];
const externalRequests = [];
const runtimeErrors = [];

const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
const page = await context.newPage();

page.on('request', (request) => {
  const requestUrl = new URL(request.url());
  if ((requestUrl.protocol === 'http:' || requestUrl.protocol === 'https:')
      && requestUrl.origin !== expectedOrigin) {
    externalRequests.push(request.url());
  }
});
page.on('response', (response) => {
  if (!response.ok()) failedResponses.push(`${response.status()} ${response.url()}`);
});
page.on('console', (message) => {
  if (message.type() === 'error') runtimeErrors.push(`console: ${message.text()}`);
});
page.on('pageerror', (error) => runtimeErrors.push(`page: ${error.message}`));

try {
  const response = await page.goto(targetUrl.href, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  // The room is built after the page has loaded.
  await page.locator('#boot').waitFor({ state: 'detached', timeout: 60_000 });

  assert.equal(
    response?.status(),
    200,
    `expected 200 from ${targetUrl.href}, got ${response?.status()}`,
  );
  assert.deepEqual(failedResponses, [], `failed resources: ${failedResponses.join(', ')}`);
  assert.deepEqual(externalRequests, [], `unexpected external requests: ${externalRequests.join(', ')}`);
  assert.deepEqual(runtimeErrors, [], `runtime errors: ${runtimeErrors.join(', ')}`);

  const boot = await page.evaluate(() => ({
    hasGame: Object.prototype.hasOwnProperty.call(window, '__game'),
    roomCanvases: document.querySelectorAll('#room-canvas').length,
    titleScreens: document.querySelectorAll('.title-screen').length,
  }));
  assert.deepEqual(boot, { hasGame: true, roomCanvases: 1, titleScreens: 1 });

  // Mounted below a root, the way out is that root. Standing alone, it is the real hub.
  const out = await page.getByRole('link', { name: 'Back to the bothy' }).evaluate((a) => a.href);
  assert.equal(out, targetUrl.pathname === '/' ? 'https://ha.ggis.xyz/' : `${expectedOrigin}/`);

  // An evening under the house rules: nothing it needs is something it has forbidden.
  assert.equal(await page.locator('meta[http-equiv="Content-Security-Policy"]').count(), 1);
  await page.getByRole('button', { name: 'Sit down' }).click();
  await page.evaluate(() => {
    const g = window.__game;
    g.client.screen = 'game';
    g.clock = true;
    for (let i = 0; i < 12000 && g.state !== 'report'; i++) {
      if (g.talk.options.length) g.talk.answer(2);
      g.step(0.05);
    }
  });
  await page.locator('.exhibit img').evaluate((img) => img.decode());
  await page.locator('.exhibit .print').click();
  await page.getByRole('link', { name: 'Get a copy done' }).waitFor();
  assert.deepEqual([...externalRequests, ...runtimeErrors], [], 'an evening, by the rules');

  console.log(`ARTIFACT PASS — ${targetUrl.href}`);
} finally {
  await context.close();
  await browser.close();
}
