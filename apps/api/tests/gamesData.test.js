import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAMES_CATALOG,
  ACCESSORIES_CATALOG,
  EVIDENCE_LABELS,
} from '../../games/src/gameData.js';
import {
  freqToHz,
  preampDb,
  graphicEqLine,
  apoConfigText,
  sonarValues,
  dolbyApproxValues,
} from '../../games/src/eq.js';

// Fields Phase 0 removed because they were invented or duplicated the bands. They must not return.
const BANNED_GAME_FIELDS = ['badge', 'steamConfigCode', 'rating'];
const BANNED_AUDIO_FIELDS = ['sonarValues', 'dolbyValues', 'peaceConfig', 'apoConfig', 'graphicEq'];
const EVIDENCE_KEYS = ['status', 'gamePatch', 'testedOn', 'tester', 'headphones', 'results', 'changelog'];

describe('Games data contract (apps/games/src/gameData.js)', () => {
  it('GAMES-01: has unique game ids', () => {
    const ids = GAMES_CATALOG.map((g) => g.id);
    assert.ok(ids.length >= 20, `expected at least 20 games, got ${ids.length}`);
    assert.equal(new Set(ids).size, ids.length, 'duplicate game id');
  });

  it('GAMES-02: no game carries a badge, Steam config code or rating', () => {
    for (const g of GAMES_CATALOG) {
      for (const f of BANNED_GAME_FIELDS) assert.ok(!(f in g), `${g.id} has banned field "${f}"`);
      for (const f of BANNED_AUDIO_FIELDS) {
        assert.ok(!(f in g.audioProfile), `${g.id}.audioProfile has hand-written "${f}"; derive it from bands`);
      }
    }
  });

  it('GAMES-03: every game has a complete evidence block', () => {
    for (const g of GAMES_CATALOG) {
      const ev = g.evidence;
      assert.ok(ev && typeof ev === 'object', `${g.id} has no evidence block`);
      assert.deepEqual(Object.keys(ev).sort(), [...EVIDENCE_KEYS].sort(), `${g.id} evidence keys`);
      assert.ok(ev.status in EVIDENCE_LABELS, `${g.id} has unknown evidence status "${ev.status}"`);
      assert.ok(Array.isArray(ev.headphones) && Array.isArray(ev.changelog), `${g.id} evidence arrays`);
    }
  });

  it('GAMES-04: a profile marked tested must say when, on what patch, by whom and with what result', () => {
    for (const g of GAMES_CATALOG) {
      const ev = g.evidence;
      if (ev.status === 'untested') {
        assert.equal(ev.results, null, `${g.id} is untested but has results`);
        continue;
      }
      assert.match(String(ev.testedOn), /^\d{4}-\d{2}-\d{2}$/, `${g.id} testedOn must be YYYY-MM-DD`);
      assert.ok(ev.gamePatch, `${g.id} needs gamePatch`);
      assert.ok(ev.tester, `${g.id} needs tester`);
      assert.ok(ev.results && typeof ev.results === 'object', `${g.id} needs results`);
      assert.ok(ev.headphones.length > 0, `${g.id} needs the headphones it was tested on`);
    }
  });

  it('GAMES-05: bands are 10 parseable, ascending frequencies with sane gains and no labels', () => {
    for (const g of GAMES_CATALOG) {
      const bands = g.audioProfile.bands;
      assert.equal(bands.length, 10, `${g.id} band count`);
      let last = 0;
      for (const b of bands) {
        const hz = freqToHz(b.freq);
        assert.ok(hz > last, `${g.id} bands must ascend (${b.freq})`);
        last = hz;
        assert.ok(Number.isFinite(b.gain) && Math.abs(b.gain) <= 12, `${g.id} ${b.freq} gain ${b.gain}`);
        assert.ok(!('label' in b), `${g.id} ${b.freq} has a hand-written label`);
      }
    }
  });

  it('GAMES-06: every EQ export is derived from the bands and agrees with them', () => {
    for (const g of GAMES_CATALOG) {
      const bands = g.audioProfile.bands;
      const maxBoost = Math.max(0, ...bands.map((b) => b.gain));
      assert.equal(preampDb(bands), -maxBoost, `${g.id} preamp`);

      const apo = apoConfigText(bands);
      assert.ok(apo.startsWith(`Preamp: ${(-maxBoost).toFixed(1)} dB\n`), `${g.id} APO preamp line`);
      assert.ok(apo.endsWith(graphicEqLine(bands)), `${g.id} APO GraphicEQ line`);

      const pairs = graphicEqLine(bands).replace('GraphicEQ: ', '').split('; ');
      assert.equal(pairs.length, bands.length);
      pairs.forEach((pair, i) => {
        assert.equal(pair, `${freqToHz(bands[i].freq)} ${bands[i].gain}`, `${g.id} GraphicEQ band ${i + 1}`);
      });

      const sonar = sonarValues(bands);
      assert.equal(sonar.length, bands.length);
      sonar.forEach((line, i) => {
        const gain = bands[i].gain;
        assert.ok(line.includes(`${freqToHz(bands[i].freq)} Hz`), `${g.id} Sonar band ${i + 1} freq`);
        assert.ok(line.includes(`${gain > 0 ? '+' : ''}${gain.toFixed(1)} dB`), `${g.id} Sonar band ${i + 1} gain`);
      });

      const dolby = dolbyApproxValues(bands).split(' | ');
      assert.equal(dolby.length, bands.length, `${g.id} Dolby band count`);
    }
  });

  it('GAMES-07: no hand-written EQ text hides anywhere in the game data', () => {
    const raw = JSON.stringify(GAMES_CATALOG);
    assert.ok(!/GraphicEQ:/.test(raw), 'found a literal GraphicEQ string in gameData');
    assert.ok(!/Preamp:/.test(raw), 'found a literal Preamp string in gameData');
    assert.ok(!/steam:\/\/controllerconfig/.test(raw), 'found a steam://controllerconfig link');
  });

  it('GAMES-08: gear has no star ratings, uses /go/ links and every recommendation exists', () => {
    const ids = new Set(ACCESSORIES_CATALOG.map((a) => a.id));
    for (const a of ACCESSORIES_CATALOG) {
      assert.ok(!('rating' in a), `${a.id} has a rating`);
      assert.match(a.link, /^\/go\/gear-[a-z0-9-]+$/, `${a.id} link must be a /go/ redirect`);
    }
    for (const g of GAMES_CATALOG) {
      for (const id of g.recommendedGear || []) assert.ok(ids.has(id), `${g.id} recommends unknown gear "${id}"`);
    }
  });
});
