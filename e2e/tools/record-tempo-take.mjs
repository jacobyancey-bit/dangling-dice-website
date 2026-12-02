// Records a 120 BPM take with Beats' own take recorder and saves the WAV, for evals/beats/tempo_drift.py.
//
//   node e2e/tools/record-tempo-take.mjs http://127.0.0.1:3002 out.wav [bpm] [bars] [passes] [kick|piano]
//
// Programs a kick (or a piano C4) on every quarter note, starts the studio recorder and the transport, plays the loop
// `passes` times, stops both, and captures the WAV blob the recorder hands to the take shelf.
import fs from 'node:fs';
import { chromium } from 'playwright';

const [base = 'http://127.0.0.1:3002', out = 'take.wav', bpmArg = '120', barsArg = '4', passesArg = '2', part = 'kick'] = process.argv.slice(2);
const bpm = Number(bpmArg);
const bars = Number(barsArg);
const passes = Number(passesArg);
const playSeconds = (bars * 4 * 60) / bpm * passes + 0.3;

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
await page.route('**/*', (r) => (/^(127\.0\.0\.1|localhost)$/.test(new URL(r.request().url()).hostname) ? r.continue() : r.fulfill({ status: 204, body: '' })));
page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) console.log(`[page ${m.type()}] ${m.text()}`); });
await page.addInitScript(() => {
  // Catch the take's WAV where the recorder creates it: new Blob([...], { type: 'audio/wav' })
  const OrigBlob = window.Blob;
  window.Blob = class extends OrigBlob {
    constructor(parts, opts) {
      super(parts, opts);
      if (opts && /wav/i.test(opts.type || '')) window.__takeWav = this;
    }
  };
});
await page.goto(base + '/');
await page.locator('#heroTitle').click(); // unlock audio with a real click

const info = await page.evaluate(async ({ bpm, bars, playSeconds, part }) => {
  const pt = window.projectTransport;
  pt.clearAll();
  pt.setBpm(bpm);
  pt.setLoopBars(bars);
  if (pt.metronomeEnabled) pt.toggleMetronome();
  for (let s = 0; s < pt.totalSteps; s += 4) {
    if (part === 'piano') pt.tracks.piano.push({ step: s, note: 60, durationSteps: 1, velocity: 0.9 });
    else pt.toggleDrumStep('kick', s);
  }
  const hits = pt.tracks.drums.length + pt.tracks.piano.length;
  window.toggleStudioRecording();
  await new Promise((r) => setTimeout(r, 300));
  pt.start();
  await new Promise((r) => setTimeout(r, playSeconds * 1000));
  pt.stop();
  await new Promise((r) => setTimeout(r, 300));
  window.toggleStudioRecording();
  for (let i = 0; i < 100 && !window.__takeWav; i++) await new Promise((r) => setTimeout(r, 100));
  if (!window.__takeWav) return { error: 'no take WAV captured' };
  const bytes = new Uint8Array(await window.__takeWav.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { b64: btoa(bin), hits, steps: pt.totalSteps, bpm: pt.bpm, sampleRate: (pt.ctx || {}).sampleRate };
}, { bpm, bars, playSeconds, part });

await browser.close();
if (info.error) {
  console.error(info.error);
  process.exit(1);
}
fs.writeFileSync(out, Buffer.from(info.b64, 'base64'));
console.log(`saved ${out}: ${bpm} BPM, ${bars} bars x ${passes} passes, ${info.hits} ${part} notes per loop, ${info.steps} steps`);
