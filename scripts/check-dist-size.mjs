/** Deterministic compressed-size budgets for standalone Vite assets. */
import { readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const page = await readFile(`${dist}index.html`, 'utf8');
const files = (await readdir(`${dist}assets`, { recursive: true })).sort();
const first = (name) => page.includes(`assets/${name}`);

const budgets = {
  // What everybody waits for before Monday: 240 for the house, 8 for anybody holding it, 4 for the camera, 8 for the week.
  'JavaScript before Monday': { of: (f) => f.endsWith('.js') && first(f), gzip: 260 * 1024 },
  // And the weekend, which is fetched by the few who have earned one.
  'JavaScript altogether': { of: (f) => f.endsWith('.js'), gzip: 282 * 1024 },
  CSS: { of: (f) => f.endsWith('.css'), gzip: 4.5 * 1024 },
};

for (const [label, { of, gzip }] of Object.entries(budgets)) {
  const matching = files.filter(of);
  if (matching.length === 0) throw new Error(`dist/assets has nothing in it for: ${label}`);
  let raw = 0;
  let total = 0;
  for (const file of matching) {
    const contents = await readFile(`${dist}assets/${file}`);
    raw += contents.byteLength;
    total += gzipSync(contents, { level: 9, mtime: 0 }).byteLength;
  }
  console.log(`${label}: ${raw} raw bytes, ${total} gzip bytes (${matching.length} file${matching.length === 1 ? '' : 's'}, budget ${gzip})`);
  if (total > gzip) {
    process.exitCode = 1;
    console.error(`${label} gzip budget exceeded by ${total - gzip} bytes`);
  }
}
