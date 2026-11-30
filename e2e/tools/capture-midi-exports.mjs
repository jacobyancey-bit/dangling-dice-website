// Downloads Beats' three MIDI exports from the real app, for checking with an independent parser
// (evals/beats/check_midi.py).
//
//   node e2e/tools/capture-midi-exports.mjs http://127.0.0.1:3002 <out-dir>
//
// Project: 100 BPM, 2 bars, kick on every beat, snare on 2 and 4, piano C4 (4 steps) then E4 (2 steps).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const [base = 'http://127.0.0.1:3002', outDir = '.'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.route('**/*', (r) => (/^(127\.0\.0\.1|localhost)$/.test(new URL(r.request().url()).hostname) ? r.continue() : r.fulfill({ status: 204, body: '' })));
await page.goto(base + '/');
await page.locator('#heroTitle').click();

await page.evaluate(() => {
  const pt = window.projectTransport;
  pt.clearAll();
  pt.setBpm(100);
  pt.setLoopBars(2);
  for (let s = 0; s < pt.totalSteps; s += 4) pt.toggleDrumStep('kick', s);
  for (const s of [4, 12, 20, 28]) pt.toggleDrumStep('snare', s);
  pt.togglePianoNote(0, 60, 4);
  pt.togglePianoNote(8, 64, 2);
});

async function grab(name, trigger) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(trigger)]);
  const file = path.join(outDir, name);
  await download.saveAs(file);
  console.log(`saved ${name} (suggested name: ${download.suggestedFilename()})`);
}

await grab('project.mid', () => window.projectTransport.exportProjectMidi());
// The Euclidean patterns are computed when their tab is shown, as for a real visitor
await page.evaluate(() => window.switchTheoryTab('beatmaker'));
await grab('euclidean.mid', () => window.downloadEuclideanMidi());
await grab('progression.mid', () => window.downloadProgressionMidi());

await browser.close();
if (errors.length) {
  console.error('page errors:\n' + errors.join('\n'));
  process.exit(1);
}
