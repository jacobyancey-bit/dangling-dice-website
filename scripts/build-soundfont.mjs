#!/usr/bin/env node
/**
 * Splits the MuseScore_General SoundFont into one small SF3 file per instrument, so a visitor downloads
 * only what a track uses. Samples are copied as they are (no re-encoding).
 *
 *   node scripts/build-soundfont.mjs     -> .cache/instruments/out/gm/v1
 *   node scripts/publish-instruments.mjs gm
 *
 * Left out on purpose (see packages/shared/licenses/SOUNDS.md): everything that uses the AKAI grand
 * piano, or the trumpet and synth-bass samples its source list gives no author for; and the dummy,
 * expressive and marching presets.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'apps/beats/package.json'));
const { BasicSoundBank, SoundBankLoader } = await import(pathToFileURL(require.resolve('spessasynth_core')).href);

const BASE = 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/';
const SHA256 = '5b85b6c2c61d10b2b91cddd41efcce7b25cd31c8271d511c73afafbef20b6fa3';
const CACHE = path.join(ROOT, '.cache/soundfont');
const OUT = path.join(ROOT, '.cache/instruments/out/gm/v1');

const NO_AUTHOR = /^(Piano (MF|FF|PP|F|P)\b|Trumpet |Synth Bass 2-)/;
const KITS = { 0: 'Standard kit', 8: 'Room kit', 16: 'Power kit', 24: 'Electronic kit', 25: 'Analog-style kit', 32: 'Jazz kit', 40: 'Brush kit', 48: 'Orchestra kit' };
const GROUPS = ['Piano & keys', 'Mallets & bells', 'Organ & accordion', 'Guitar', 'Bass', 'Strings', 'Ensemble & voice', 'Brass', 'Reeds', 'Pipes', 'Synth leads', 'Synth pads', 'Synth effects', 'World', 'Percussion', 'Sound effects'];

async function download(name) {
  const file = path.join(CACHE, name);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(CACHE, { recursive: true });
    const res = await fetch(BASE + name);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return fs.readFileSync(file);
}

const raw = await download('MuseScore_General.sf3');
if (crypto.createHash('sha256').update(raw).digest('hex') !== SHA256) throw new Error('MuseScore_General.sf3 is not the file this was written for');
const licence = await download('MuseScore_General_License.md');
await BasicSoundBank.ready;
const bank = SoundBankLoader.fromArrayBuffer(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));

const samplesOf = (p) => [...new Set(p.zones.flatMap((z) => z.instrument?.zones.map((y) => y.sample) || []).filter(Boolean))];
const wanted = bank.presets.filter((p) => (p.isDrum ? KITS[p.program] : p.bankMSB === 0 || p.bankMSB === 8 || p.bankMSB === 16));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const presets = [];
const skipped = [];
for (const p of wanted) {
  const samples = samplesOf(p);
  if (samples.some((s) => NO_AUTHOR.test(s.name))) {
    skipped.push(p.name);
    continue;
  }
  const id = p.isDrum ? `d-${p.program}` : `${p.bankMSB}-${p.program}`;
  const one = new BasicSoundBank('sf2');
  one.soundBankInfo = { ...bank.soundBankInfo, name: `MuseScore_General: ${p.name}`, comment: 'One preset of MuseScore_General 0.2, MIT licence. See LICENSE.txt.' };
  one.addCompletePresets([p]);
  const file = Buffer.from(one.writeSF2());
  fs.writeFileSync(path.join(OUT, `${id}.sf3`), file);
  presets.push({ id, name: p.isDrum ? KITS[p.program] : p.name, group: p.isDrum ? 'Drum kits' : GROUPS[p.program >> 3], bytes: file.length });
}
fs.writeFileSync(path.join(OUT, 'LICENSE.txt'), licence);
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({
  format: 'dds-soundfont', version: 1, id: 'gm', name: 'MuseScore_General 0.2', licence: 'MIT', source: BASE,
  credit: 'FluidR3 by Frank Wen; FluidR3Mono by Michael Cowgill; MuseScore_General by S. Christian Collins; Temple Blocks by Ethan Winer; Drumline Cymbals by Michael Schorsch',
  changes: 'Split into one file per preset; some presets left out', presets,
}));
const total = presets.reduce((n, p) => n + p.bytes, 0);
console.log(`${presets.length} presets, ${(total / 1e6).toFixed(1)} MB, largest ${(Math.max(...presets.map((p) => p.bytes)) / 1024).toFixed(0)} KB`);
console.log('left out:', skipped.join(', '));
