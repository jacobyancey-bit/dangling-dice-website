#!/usr/bin/env node
/**
 * Builds Beats instrument packs from their pinned sources into .cache/instruments/out/<id>/v<n>/
 * (git-ignored). Needs ffmpeg with libopus on the PATH.
 *
 *   node scripts/build-instruments.mjs [id ...]     (default: all)
 *   node scripts/publish-instruments.mjs [id ...]   uploads what was built to R2
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SOURCES, MELODIC, DRUMS } from './instrument-recipes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache/instruments');
const RATE = 48000;
const TARGET_RMS = 10 ** (-27 / 20); // of the loudest half-second of a middle note; the old samples sat at -32 dB
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const nameToMidi = (name, octaveShift) => {
  const [, n, o] = name.match(/^([A-G]#?)(-?\d)$/);
  return (Number(o) + 1 + octaveShift) * 12 + NAMES.indexOf(n);
};
const db = (x) => 10 ** (x / 20);
const seconds = (ch) => Math.round((ch[0].length / RATE) * 1e6) / 1e6;

function run(cmd, args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    let err = '';
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`${cmd}: ${err.slice(-400)}`))));
    p.stdin.on('error', () => {});
    p.stdin.end(input);
  });
}

async function pool(items, n, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }));
  return results;
}

const trees = new Map();
async function tree(src) {
  if (!trees.has(src.repo)) {
    trees.set(src.repo, (async () => {
      const file = path.join(CACHE, 'src', src.repo.replace('/', '__') + '.json');
      if (!fs.existsSync(file)) {
        const res = await fetch(`https://api.github.com/repos/${src.repo}/git/trees/${src.commit}?recursive=1`);
        if (!res.ok) throw new Error(`tree ${src.repo}: ${res.status}`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, await res.text());
      }
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (j.truncated) throw new Error(`${src.repo}: file list is truncated`);
      return j.tree.filter((t) => t.type === 'blob');
    })());
  }
  return trees.get(src.repo);
}

async function filesIn(src, dir) {
  return (await tree(src)).filter((t) => path.posix.dirname(t.path) === dir)
    .map((t) => ({ name: path.posix.basename(t.path), path: t.path, size: t.size }));
}

async function download(src, file) {
  const to = path.join(CACHE, 'src', src.repo.replace('/', '__'), file.path);
  if (fs.existsSync(to) && fs.statSync(to).size === file.size) return to;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  const url = `https://raw.githubusercontent.com/${src.repo}/${src.commit}/` + file.path.split('/').map(encodeURIComponent).join('/');
  for (let tries = 1; ; tries++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = Buffer.from(await res.arrayBuffer());
      if (body.length !== file.size) throw new Error(`${body.length} bytes, expected ${file.size}`);
      fs.writeFileSync(to, body);
      return to;
    } catch (e) {
      if (tries === 4) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1500 * tries));
    }
  }
}

/** Two channels of float samples at 48 kHz. */
async function decode(file) {
  const raw = await run('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-']);
  const n = raw.length >> 3;
  const ch = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    ch[0][i] = raw.readFloatLE(8 * i);
    ch[1][i] = raw.readFloatLE(8 * i + 4);
  }
  return ch;
}

const peakOf = (ch) => ch.reduce((m, c) => c.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0);

function rmsOf(ch, from, to) {
  let s = 0;
  const b = Math.min(to, ch[0].length);
  for (const c of ch) for (let i = from; i < b; i++) s += c[i] * c[i];
  return Math.sqrt(s / Math.max(1, 2 * (b - from)));
}

/** RMS of the loudest half-second in the first two seconds (bowed and blown notes take time to speak). */
function loudness(ch) {
  let best = 0;
  for (let t = 0; t <= 1.5; t += 0.1) best = Math.max(best, rmsOf(ch, Math.round(t * RATE), Math.round((t + 0.5) * RATE)));
  return best;
}

const monoOf = (ch) => ch[0].map((v, i) => v + ch[1][i]);

/** Cuts silence before the attack, leaving 3 ms. */
function trimStart(ch, threshold = 0.02) {
  const limit = peakOf(ch) * threshold;
  let i = 0;
  while (i < ch[0].length && Math.abs(ch[0][i]) < limit && Math.abs(ch[1][i]) < limit) i++;
  const at = Math.max(0, i - Math.round(0.003 * RATE));
  return ch.map((c) => c.slice(at));
}

function fadeOut(ch, secs) {
  const n = Math.min(ch[0].length, Math.round(secs * RATE));
  for (const c of ch) for (let i = 0; i < n; i++) c[c.length - 1 - i] *= (i / n) ** 2;
}

/** Cuts the tail once it stays 66 dB under the peak, and at `max` seconds. */
function trimEnd(ch, max) {
  const limit = peakOf(ch) * db(-66);
  let end = ch[0].length;
  while (end > 1 && Math.abs(ch[0][end - 1]) < limit && Math.abs(ch[1][end - 1]) < limit) end--;
  const n = Math.min(end, Math.round(max * RATE));
  const out = ch.map((c) => c.slice(0, n));
  fadeOut(out, Math.min(0.5, n / RATE / 4));
  return out;
}

/** Similarity of a sound with itself `lag` samples later, -1 to 1. */
function selfSimilarity(x, from, n, lag) {
  let xy = 0, xx = 0, yy = 0;
  for (let i = from; i < from + n; i++) {
    xy += x[i] * x[i + lag];
    xx += x[i] * x[i];
    yy += x[i + lag] * x[i + lag];
  }
  return xy / Math.sqrt(xx * yy + 1e-12);
}

/** Octave error of a named note in semitones (0 when right): the highest octave that still repeats well. */
function detectOctave(ch, midi) {
  const from = Math.round(0.25 * RATE);
  const n = 8192;
  if (ch[0].length < from + n + 6000) return null;
  const mono = monoOf(ch);
  const scores = [-24, -12, 0, 12, 24].map((d) => {
    const lag = RATE / (440 * 2 ** ((midi + d - 69) / 12));
    if (lag > 5000 || lag < 8) return { d, s: -1 };
    let s = -1;
    for (let f = 0.985; f <= 1.015; f += 0.001) s = Math.max(s, selfSimilarity(mono, from, n, Math.round(lag * f)));
    return { d, s };
  });
  const best = Math.max(...scores.map((x) => x.s));
  return best < 0.6 ? null : scores.filter((x) => x.s > best - 0.08).pop().d;
}

/**
 * Makes a sustained sound loop without a click: finds the pair of points in the steady part that
 * match best, then blends the approach to the loop end into the approach to the loop start.
 */
function makeLoop(ch) {
  const total = ch[0].length;
  const fade = Math.round(0.12 * RATE);
  const mono = monoOf(ch);
  // Steady part: until the level falls for good under 60 % of the middle
  const mid = rmsOf(ch, Math.round(total * 0.3), Math.round(total * 0.5));
  let end = total;
  while (end > total * 0.5 && rmsOf(ch, end - 4800, end) < mid * 0.6) end -= 2400;
  end = Math.min(end - 2400, Math.round(6 * RATE));
  const startMin = Math.max(fade + 2400, Math.round(0.6 * RATE));
  if (end - startMin < RATE * 0.5) return null;
  let best = { s: -2 };
  const n = 2048;
  for (let a = startMin; a < startMin + (end - startMin) * 0.35; a += 1200) {
    for (let b = end - Math.round((end - startMin) * 0.3); b + n < end; b += 3) {
      let s = 0, e1 = 0, e2 = 0;
      for (let i = 0; i < n; i += 8) {
        s += mono[a + i] * mono[b + i];
        e1 += mono[a + i] ** 2;
        e2 += mono[b + i] ** 2;
      }
      s = s / Math.sqrt(e1 * e2 + 1e-12) - Math.abs(Math.log10((e1 + 1e-12) / (e2 + 1e-12))) * 0.3;
      if (s > best.s) best = { s, a, b };
    }
  }
  const { a, b, s } = best;
  for (const c of ch) {
    for (let i = 0; i < fade; i++) {
      const x = (i + 1) / fade;
      // Matching waves add in step (linear blend); different ones add as noise does (equal power)
      const [g1, g2] = s > 0.7 ? [1 - x, x] : [Math.cos((x * Math.PI) / 2), Math.sin((x * Math.PI) / 2)];
      c[b - fade + i] = c[b - fade + i] * g1 + c[a - fade + i] * g2;
    }
  }
  return { ch: ch.map((c) => c.slice(0, b + 2400)), start: a / RATE, end: b / RATE, score: s };
}

function interleave(ch, gain) {
  const out = Buffer.alloc(ch[0].length * 8);
  for (let i = 0; i < ch[0].length; i++) {
    out.writeFloatLE(ch[0][i] * gain, 8 * i);
    out.writeFloatLE(ch[1][i] * gain, 8 * i + 4);
  }
  return out;
}

async function encode(ch, outDir, id, gain) {
  const raw = interleave(ch, gain);
  const input = ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact'];
  const ogg = path.join(outDir, 'opus', id + '.ogg');
  const m4a = path.join(outDir, 'aac', id + '.m4a');
  await run('ffmpeg', [...input, '-c:a', 'libopus', '-b:a', '112k', '-vbr', 'on', ogg], raw);
  await run('ffmpeg', [...input, '-c:a', 'aac', '-b:a', '144k', '-movflags', '+faststart', m4a], raw);
  return { opus: fs.statSync(ogg).size, aac: fs.statSync(m4a).size };
}

/** Splits the keyboard between roots, each key going to the nearest one. */
function keyRanges(roots, stretch = 4) {
  return roots.map((r, i) => ({
    root: r,
    lo: i === 0 ? Math.max(0, r - stretch) : Math.floor((roots[i - 1] + r) / 2) + 1,
    hi: i === roots.length - 1 ? Math.min(127, r + stretch) : Math.floor((r + roots[i + 1]) / 2),
  }));
}

const base = (id, r) => {
  const src = SOURCES[r.source];
  return {
    format: 'dds-pack', version: 1, id, name: r.name,
    licence: src.licence, licenceUrl: src.licenceUrl, credit: src.credit,
    source: `https://github.com/${src.repo}/tree/${src.commit}`, changes: r.note || src.note,
    sets: [{ codec: 'opus', dir: 'opus', ext: 'ogg' }, { codec: 'aac', dir: 'aac', ext: 'm4a' }],
  };
};

function outDirFor(id, r) {
  const dir = path.join(CACHE, 'out', id, `v${r.version}`);
  fs.rmSync(dir, { recursive: true, force: true });
  for (const d of ['opus', 'aac']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  return dir;
}

async function buildMelodic(id, r) {
  const src = SOURCES[r.source];
  const dir = outDirFor(id, r);
  const found = (await filesIn(src, r.dir)).map((f) => ({ ...f, m: f.name.match(r.match) })).filter((f) => f.m)
    .map((f) => ({ ...f, midi: nameToMidi(f.m[1], r.octave), layer: r.layers.findIndex((l) => l.test.test(f.name)) }))
    .filter((f) => f.layer >= 0);
  const all = [...new Set(found.map((f) => f.midi))].sort((a, b) => a - b);
  const kept = new Set(all.filter((_, i) => i % r.every === 0 || i === all.length - 1));
  // One file per note and layer (some notes were recorded twice)
  const seen = new Set();
  const files = found.filter((f) => kept.has(f.midi)).filter((f) => {
    const k = `${f.midi}/${f.layer}`;
    return seen.has(k) ? false : seen.add(k);
  });
  if (files.length === 0) throw new Error(`${id}: no files matched`);

  const [low, high] = [Math.min(...kept), Math.max(...kept)];
  const items = await pool(files, 6, async (f) => {
    let ch = trimStart(await decode(await download(src, f)));
    const off = detectOctave(ch, f.midi);
    const loop = r.loop ? makeLoop(ch) : null;
    if (loop) ch = loop.ch;
    else {
      const [a, b] = r.max || [6, 4];
      ch = trimEnd(ch, high === low ? a : a + ((b - a) * (f.midi - low)) / (high - low));
    }
    return { ...f, ch, off, loop };
  });

  const votes = items.map((x) => x.off).filter((x) => x !== null);
  const tally = Object.fromEntries([...new Set(votes)].map((v) => [v, votes.filter((x) => x === v).length]));
  const wrong = votes.filter((x) => x === 0).length < votes.length * 0.6;

  // One gain for the whole pack, so layers and notes keep their natural balance
  const midKeys = items.filter((x) => x.layer === Math.max(0, r.layers.length - 2) && Math.abs(x.midi - (low + high) / 2) <= (high - low) / 3);
  const level = midKeys.reduce((s, x) => s + loudness(x.ch), 0) / midKeys.length;
  const gain = Math.min(0.95 / Math.max(...items.map((x) => peakOf(x.ch))), TARGET_RMS / level); // in the files
  // The rest at playback, up to 3 dB: more would only raise a few loud notes into the limiter
  const zoneGain = Math.round(Math.min(1.41, TARGET_RMS / level / gain) * (r.gain || 1) * 1000) / 1000;

  const samples = {};
  const zones = [];
  const starter = r.starter ?? r.layers.length - 1;
  let opus = 0, aac = 0;
  const add = async (sid, ch, g, extra = {}) => {
    const bytes = await encode(ch, dir, sid, g);
    opus += bytes.opus;
    aac += bytes.aac;
    samples[sid] = { bytes, seconds: seconds(ch), ...extra };
  };
  await pool(items, 6, async (x) => {
    x.sid = `${NAMES[x.midi % 12].replace('#', 's')}${Math.floor(x.midi / 12) - 1}-${x.layer}`;
    await add(x.sid, x.ch, gain, x.loop ? { loop: [x.loop.start, x.loop.end] } : {});
  });
  for (let li = 0; li < r.layers.length; li++) {
    const inLayer = items.filter((x) => x.layer === li).sort((a, b) => a.midi - b.midi);
    keyRanges(inLayer.map((x) => x.midi)).forEach((k, i) => {
      const x = inLayer[i];
      const tier = li === starter ? (r.starterEvery && i % r.starterEvery ? 1 : 0) : 1 + Math.abs(li - starter);
      zones.push({
        lo: k.lo, hi: k.hi, root: k.root, vlo: r.layers[li].vlo, vhi: r.layers[li].vhi, samples: [x.sid], tier,
        ...(zoneGain !== 1 && { gain: zoneGain }),
      });
    });
  }

  if (r.rel) {
    const list = (await filesIn(src, r.rel.dir)).map((f) => ({ ...f, m: f.name.match(r.rel.match) })).filter((f) => f.m)
      .map((f) => ({ ...f, midi: r.rel.midiOf ? r.rel.midiOf(f.m[1]) : nameToMidi(f.m[1], r.octave) }))
      .sort((a, b) => a.midi - b.midi).filter((_, i) => i % r.rel.every === 0);
    const rels = await pool(list, 6, async (f) => {
      const ch = trimEnd(await decode(await download(src, f)), 1.2);
      const sid = `rel-${f.midi}`;
      await add(sid, ch, Math.min(gain, 0.95 / (peakOf(ch) || 1)));
      return { midi: f.midi, sid };
    });
    keyRanges(rels.map((x) => x.midi)).forEach((k, i) => {
      zones.push({ ...k, vlo: 1, vhi: 127, samples: [rels[i].sid], trigger: 'release', tier: 1, gain: Math.round(db(r.rel.gainDb) * zoneGain * 1000) / 1000 });
    });
  }

  const manifest = { ...base(id, r), envelope: { attack: r.loop ? 0.01 : 0.002, release: r.release }, xfade: r.xfade || 0, dynamics: r.dynamics, samples, zones };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
  const loops = items.filter((x) => x.loop);
  const decoded = Object.values(samples).reduce((s, x) => s + x.seconds, 0) * RATE * 8 / 1e6;
  console.log(`${id}: ${items.length} samples, keys ${low}-${high}, opus ${(opus / 1e6).toFixed(1)} MB, aac ${(aac / 1e6).toFixed(1)} MB, decoded ${decoded.toFixed(0)} MB` +
    `, octave votes ${JSON.stringify(tally)}${wrong ? '  <-- CHECK OCTAVE' : ''}, gain ${(20 * Math.log10(gain)).toFixed(1)} dB x ${zoneGain}` +
    (r.loop ? `, looped ${loops.length}, loop match ${Math.min(...loops.map((x) => x.loop.score)).toFixed(2)}+` : ''));
}

async function buildDrums(id, r) {
  const src = SOURCES[r.source];
  const dir = outDirFor(id, r);
  const samples = {};
  const zones = [];
  const drums = {};
  let note = 36, opus = 0, aac = 0;
  for (const [sound, s] of Object.entries(r.sounds)) {
    const all = await filesIn(src, s.dir);
    const layers = await Promise.all(s.layers.map(async (prefix) => {
      const list = all.filter((f) => f.name.startsWith(prefix + '_') || f.name === prefix + '.wav').sort((a, b) => a.name.localeCompare(b.name));
      if (list.length === 0) throw new Error(`${id}/${sound}: nothing starts with ${prefix}`);
      return pool(list, 4, async (f) => trimEnd(trimStart(await decode(await download(src, f)), 0.03), s.max));
    }));
    const gain = 0.8 / Math.max(...layers.flat().map(peakOf)); // each drum's loudest hit peaks at -2 dB
    drums[sound] = note;
    for (let li = 0; li < layers.length; li++) {
      const ids = [];
      for (let k = 0; k < layers[li].length; k++) {
        const sid = `${sound}-${li}-${k}`;
        const bytes = await encode(layers[li][k], dir, sid, gain);
        opus += bytes.opus;
        aac += bytes.aac;
        samples[sid] = { bytes, seconds: seconds(layers[li][k]) };
        ids.push(sid);
      }
      const edge = (i) => Math.round(1 + (126 * i) / layers.length);
      zones.push({
        lo: note, hi: note, root: note - (s.semitones || 0), vlo: li === 0 ? 1 : edge(li) + 1, vhi: edge(li + 1), samples: ids,
        tier: li === layers.length - 1 ? 0 : 1, ...(s.choke && { choke: s.choke }),
      });
    }
    note++;
  }
  const manifest = { ...base(id, r), envelope: { attack: 0, release: 0.1 }, xfade: r.xfade, dynamics: r.dynamics, drums, samples, zones };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
  console.log(`${id}: ${Object.keys(samples).length} samples, ${Object.keys(drums).length} sounds, opus ${(opus / 1e6).toFixed(1)} MB, aac ${(aac / 1e6).toFixed(1)} MB`);
}

const wanted = process.argv.slice(2);
for (const id of wanted) if (!MELODIC[id] && !DRUMS[id]) throw new Error(`no recipe called ${id}`);
for (const [id, r] of Object.entries(MELODIC)) if (!wanted.length || wanted.includes(id)) await buildMelodic(id, r);
for (const [id, r] of Object.entries(DRUMS)) if (!wanted.length || wanted.includes(id)) await buildDrums(id, r);
