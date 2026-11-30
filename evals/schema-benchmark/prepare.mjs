// Downloads the test corpus: quicktype's JSON test inputs (Apache-2.0), at a pinned commit.
//
//   node prepare.mjs
//
// samples/  13 typical API responses (GitHub events, a Bitcoin block, a Pokédex...)
// misc/     166 real-world JSON documents
// priority/ 41 files from quicktype bug reports: the awkward cases
//
// Files go to data/<set>/. They aren't committed; this script fetches the same files every time.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = 'glideapps/quicktype';
export const COMMIT = 'c39af7d303b025280e2668a1b2d29913093593c9';
export const SETS = ['samples', 'misc', 'priority'];
const HERE = path.dirname(fileURLToPath(import.meta.url));

async function list(set) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/test/inputs/json/${set}?ref=${COMMIT}`, {
    headers: { 'user-agent': 'schema-benchmark', accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`listing ${set}: HTTP ${res.status}`);
  return (await res.json()).filter((f) => f.type === 'file' && f.name.endsWith('.json'));
}

async function main() {
let total = 0;
for (const set of SETS) {
  const dir = path.join(HERE, 'data', set);
  fs.mkdirSync(dir, { recursive: true });
  const files = await list(set);
  for (const f of files) {
    const out = path.join(dir, f.name);
    if (fs.existsSync(out)) continue;
    const raw = `https://raw.githubusercontent.com/${REPO}/${COMMIT}/test/inputs/json/${set}/${f.name}`;
    const res = await fetch(raw);
    if (!res.ok) throw new Error(`${raw}: HTTP ${res.status}`);
    fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
  }
  total += files.length;
  console.log(`${set}: ${files.length} files`);
}
console.log(`${total} files in data/ (quicktype ${COMMIT.slice(0, 7)}, Apache-2.0)`);
}

// Only download when run directly, not when run.mjs imports the constants above
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
