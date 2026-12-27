/** Own a strict, short-lived preview and run browser checks against its build. */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { getE2eNightRuns, parseBrowserCheckArgs } from './browser-check-config.mjs';
import { findAvailableLoopbackPort } from './available-port.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const viteBin = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const artifactScript = fileURLToPath(new URL('./artifact-smoke.mjs', import.meta.url));
const smokeScript = fileURLToPath(new URL('./smoke.mjs', import.meta.url));
const e2eScript = fileURLToPath(new URL('./e2e-full.mjs', import.meta.url));
const weekE2eScript = fileURLToPath(new URL('./e2e-week.mjs', import.meta.url));
const options = parseBrowserCheckArgs(process.argv.slice(2));
const previewPort = await findAvailableLoopbackPort(4173);
const previewOrigin = `http://127.0.0.1:${previewPort}`;
const previewUrl = new URL(options.base, `${previewOrigin}/`).href;

const preview = spawn(
  process.execPath,
  [
    viteBin,
    'preview',
    '--host',
    '127.0.0.1',
    '--port',
    String(previewPort),
    '--strictPort',
    '--base',
    options.base,
  ],
  { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
);

let previewOutput = '';
let previewSettled = false;
let previewResult = null;

const capture = (stream, destination) => {
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    previewOutput += chunk;
    destination.write(chunk);
  });
};
capture(preview.stdout, process.stdout);
capture(preview.stderr, process.stderr);

const previewExit = new Promise((resolve) => {
  preview.once('error', (error) => {
    previewSettled = true;
    previewResult = { code: null, signal: null, error };
    resolve(previewResult);
  });
  preview.once('exit', (code, signal) => {
    if (previewSettled) return;
    previewSettled = true;
    previewResult = { code, signal, error: null };
    resolve(previewResult);
  });
});

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForPreview() {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (previewSettled) {
      throw new Error(`preview exited before readiness (${formatExit(previewResult)})\n${previewOutput}`);
    }

    // Requiring Vite's own listening banner prevents a successful fetch from
    // being mistaken for ownership when a stale process already has the port.
    const plainOutput = previewOutput.replace(/\u001b\[[0-9;]*m/g, '');
    const ownListeningBanner = plainOutput.includes(previewUrl);
    if (ownListeningBanner) {
      try {
        const response = await fetch(previewUrl, {
          cache: 'no-store',
          signal: AbortSignal.timeout(750),
        });
        if (response.status === 200 && !previewSettled) return;
      } catch {
        // The listener can be announced a fraction before the first response.
      }
    }
    await delay(100);
  }
  throw new Error(`preview did not become ready within 15 seconds\n${previewOutput}`);
}

/** Output is held until the check ends, so checks that run together do not interleave. */
async function runCheck(label, script, smokeUrl, scriptArgs = []) {
  const started = Date.now();
  let output = '';
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...scriptArgs], {
      cwd: root,
      env: { ...process.env, SMOKE_URL: smokeUrl },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8');
      stream.on('data', (chunk) => { output += chunk; });
    }
    let settled = false;
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      output += `${label} could not start: ${error.message}\n`;
      resolve(1);
    });
    child.once('close', (exit, signal) => {
      if (settled) return;
      settled = true;
      if (signal) output += `${label} terminated by ${signal}\n`;
      resolve(exit ?? 1);
    });
  });
  console.log(`\n> ${label} (${Math.round((Date.now() - started) / 1000)}s)\n${output.trimEnd()}`);
  return code;
}

/** Each software renderer uses several threads. Leave room for Web Audio even
 * on hosts reporting lots of logical cores. The queue still runs every night. */
async function runTogether(checks) {
  const queue = [...checks];
  let worst = 0;
  const lane = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      worst = (await next()) || worst;
    }
  };
  const lanes = Math.min(2, Math.max(1, Math.floor(availableParallelism() / 2)));
  await Promise.all(Array.from({ length: lanes }, lane));
  return worst;
}

const waitForExitWithin = (ms) => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(false), ms);
  previewExit.then(() => {
    clearTimeout(timer);
    resolve(true);
  });
});

async function stopPreview() {
  if (previewSettled) {
    await previewExit;
    return;
  }
  preview.kill('SIGTERM');
  if (await waitForExitWithin(5_000)) return;
  preview.kill('SIGKILL');
  await previewExit;
}

function formatExit(result) {
  if (!result) return 'unknown exit';
  if (result.error) return result.error.message;
  if (result.signal) return `signal ${result.signal}`;
  return `code ${result.code}`;
}

let exitCode = 0;
try {
  await waitForPreview();
  if (options.artifactOnly) {
    exitCode = await runCheck('artifact resource smoke', artifactScript, previewUrl);
  } else {
    exitCode = await runCheck('isolated browser smoke', smokeScript, previewUrl);
    if (exitCode === 0) {
      const fullUrl = new URL(previewUrl);
      fullUrl.searchParams.set('speed', '10');
      fullUrl.searchParams.set('skipTitle', '1');
      fullUrl.searchParams.set('seed', String(0x00c0ffee));
      // The week is the longest, so it goes first.
      exitCode = await runTogether([
        () => runCheck('continuous school week E2E', weekE2eScript, fullUrl.href),
        ...getE2eNightRuns(options.nights).map((run) => () =>
          runCheck(run.label, e2eScript, fullUrl.href, [`--night=${run.night}`])),
      ]);
    }
  }
} catch (error) {
  exitCode = 1;
  console.error(error instanceof Error ? error.stack ?? error.message : error);
} finally {
  await stopPreview();
}

if (exitCode === 0) {
  console.log(options.artifactOnly
    ? '\nARTIFACT CHECK PASS — preview stopped cleanly'
    : '\nBROWSER CHECKS PASS — preview stopped cleanly');
}
process.exitCode = exitCode;
