import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import {
  filterGainDb, filtersGainDb, graphicEqGainDb, logFreqs, headroomPreamp, apoCorrectionText, apoCombinedText,
} from '../../games/src/headphoneEq.js';
import { HEADPHONES } from '../../games/src/headphoneData.js';
import { GAMES_CATALOG } from '../../games/src/gameData.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

describe('Per-headphone correction EQ (apps/games/src/headphoneEq.js)', () => {
  it('HP-01: filter maths matches the RBJ cookbook at key points', () => {
    close(filterGainDb({ type: 'PK', fc: 1000, gain: 6, q: 1 }, 1000), 6, 0.01, 'peak at its centre');
    close(filterGainDb({ type: 'PK', fc: 1000, gain: 6, q: 1 }, 20), 0, 0.05, 'peak far away');
    close(filterGainDb({ type: 'LSC', fc: 100, gain: 6, q: 0.7 }, 20), 6, 0.3, 'low shelf below');
    close(filterGainDb({ type: 'LSC', fc: 100, gain: 6, q: 0.7 }, 100), 3, 0.1, 'low shelf at corner = half gain');
    close(filterGainDb({ type: 'HSC', fc: 10000, gain: 5.5, q: 0.7 }, 10000), 2.75, 0.1, 'high shelf at corner');
    close(filterGainDb({ type: 'HSC', fc: 1000, gain: -6, q: 0.7 }, 20), 0, 0.05, 'high shelf far below');
  });

  it('HP-02: every headphone reproduces AutoEQ’s own preamp from its filters (data copied correctly)', () => {
    for (const hp of HEADPHONES) {
      const peak = Math.max(...logFreqs(2000).map((f) => filtersGainDb(hp.correction.filters, f)));
      close(-peak, hp.correction.preamp, 0.15, `${hp.id} preamp`);
      assert.equal(hp.correction.filters.length, 10);
      assert.equal(hp.fixedBand.bands.length, 10);
      assert.match(hp.source.autoeqCommit, /^[0-9a-f]{40}$/);
      assert.ok(hp.source.autoeqUrl.includes(hp.source.autoeqCommit), 'source link is pinned to the commit');
    }
  });

  it('HP-03: GraphicEQ interpolation is linear in log-frequency and flat past the ends', () => {
    const bands = [{ freq: '100Hz', gain: 0 }, { freq: '1kHz', gain: 6 }];
    close(graphicEqGainDb(bands, Math.sqrt(100 * 1000)), 3, 1e-9, 'halfway in log f');
    assert.equal(graphicEqGainDb(bands, 20), 0);
    assert.equal(graphicEqGainDb(bands, 20000), 6);
  });

  it('HP-04: combined configs never clip: preamp covers the loudest point of correction + game EQ', () => {
    for (const hp of HEADPHONES) {
      for (const game of GAMES_CATALOG) {
        const text = apoCombinedText(hp, game);
        const preamp = Number(text.match(/^Preamp: (-?[\d.]+) dB$/m)[1]);
        const peak = Math.max(...logFreqs(2000).map((f) => filtersGainDb(hp.correction.filters, f) + graphicEqGainDb(game.audioProfile.bands, f)));
        assert.ok(peak + preamp <= 0.05, `${hp.id} + ${game.id}: peak ${peak.toFixed(2)} with preamp ${preamp}`);
        assert.equal(text.match(/^Filter \d+: ON (PK|LSC|HSC) /gm).length, 10);
        assert.match(text, /^GraphicEQ: /m);
      }
      assert.match(apoCorrectionText(hp), new RegExp(`^Preamp: ${hp.correction.preamp.toFixed(1)} dB$`, 'm'));
      assert.equal(headroomPreamp([-3, -1]), -0);
    }
  });

  it('HP-05: the generated pages are up to date and listed in the Games sitemap', () => {
    execFileSync(process.execPath, [path.join(root, 'scripts', 'build-headphone-pages.js'), '--check'], { stdio: 'pipe' });
    const sitemap = fs.readFileSync(path.join(root, 'apps', 'games', 'public', 'sitemap.xml'), 'utf8');
    assert.ok(sitemap.includes('https://games.dangling-dice-studios.com/headphones/</loc>'));
    for (const hp of HEADPHONES) assert.ok(sitemap.includes(`<loc>${hp.pageUrl}</loc>`), hp.id);
  });
});
