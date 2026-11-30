// Every drum sample Beats bundles is our own synthesis: the committed files must be exactly what
// scripts/generate-drum-samples.js makes, and nothing else may sit in the folder
// (packages/shared/licenses/SOUNDS.md).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderDrums } from '../../../scripts/generate-drum-samples.js';
import { ACOUSTIC_DRUM_SAMPLE_MAP } from '../../beats/src/sampleEngine.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const drumsDir = path.join(root, 'apps/beats/public/samples/drums');

describe('Beats drum samples are ours', () => {
  const rendered = renderDrums();

  it('DRUM-01: the drums folder holds only the generated files', () => {
    assert.deepEqual(fs.readdirSync(drumsDir).sort(), Object.keys(rendered).sort());
  });

  it('DRUM-02: each committed file is byte for byte what the generator makes', () => {
    for (const [file, buf] of Object.entries(rendered)) {
      const onDisk = fs.readFileSync(path.join(drumsDir, file));
      assert.ok(onDisk.equals(buf), `${file} differs: run node scripts/generate-drum-samples.js`);
    }
  });

  it('DRUM-03: every drum pad points at a file that exists', () => {
    for (const [pad, url] of Object.entries(ACOUSTIC_DRUM_SAMPLE_MAP)) {
      assert.match(url, /^\/samples\/drums\/[a-z0-9]+\.wav$/, pad);
      assert.ok(rendered[path.basename(url)], `${pad} -> ${url} is not generated`);
    }
  });

  it('DRUM-04: the sounds are usable: no clipping, no DC offset, silent at the end', () => {
    for (const [file, buf] of Object.entries(rendered)) {
      const pcm = new Int16Array(buf.buffer.slice(buf.byteOffset + 44, buf.byteOffset + buf.length));
      let peak = 0, sum = 0;
      for (const v of pcm) { peak = Math.max(peak, Math.abs(v)); sum += v; }
      assert.ok(peak > 0.5 * 32768 && peak < 0.95 * 32768, `${file} peak ${peak}`);
      assert.ok(Math.abs(sum / pcm.length) < 0.002 * 32768, `${file} DC offset`);
      assert.ok(Math.abs(pcm[pcm.length - 1]) < 16 && Math.abs(pcm[0]) < 0.05 * 32768, `${file} clicks at an edge`);
    }
  });
});
