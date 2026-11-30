import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import router, { validateFeedback, submitGameFeedback, getFeedbackSummary, feedbackLimiter } from '../routes/gameFeedbackRoutes.js';
import { requireTurnstile } from '../middleware/turnstile.js';
import { __resetGameFeedbackMemory } from '../models/GameFeedback.js';
import { GAMES_CATALOG } from '../../games/src/gameData.js';

const GAME = GAMES_CATALOG[0].id;

function mockRes() {
  const res = { statusCode: 200, headers: {}, body: null };
  res.status = (c) => ((res.statusCode = c), res);
  res.json = (b) => ((res.body = b), res);
  res.setHeader = (k, v) => (res.headers[k] = v);
  return res;
}

describe('Games feedback widget API (/api/games/feedback)', () => {
  beforeEach(() => __resetGameFeedbackMemory());

  it('FB-01: accepts a minimal report and an optional-fields report', () => {
    assert.deepEqual(validateFeedback({ gameId: GAME, profile: 'audio', worked: true }).value, {
      gameId: GAME, profile: 'audio', worked: true, platform: null, headphones: null, note: null,
    });
    const { value } = validateFeedback({ gameId: GAME, profile: 'controller', worked: false, platform: 'ps5', headphones: '  Arctis   Nova 7 ', note: 'Drift\u0000 still there' });
    assert.equal(value.platform, 'ps5');
    assert.equal(value.headphones, 'Arctis Nova 7');
    assert.equal(value.note, 'Drift still there');
  });

  it('FB-02: rejects unknown games, profiles, platforms, non-boolean answers and oversized text', () => {
    const bad = [
      { gameId: 'not-a-game', profile: 'audio', worked: true },
      { gameId: GAME, profile: 'graphics', worked: true },
      { gameId: GAME, profile: 'audio', worked: 'yes' },
      { gameId: GAME, profile: 'audio', worked: true, platform: 'switch' },
      { gameId: GAME, profile: 'audio', worked: true, headphones: 'x'.repeat(81) },
      { gameId: GAME, profile: 'audio', worked: true, note: 'x'.repeat(501) },
      { gameId: GAME, profile: 'audio', worked: true, note: { $gt: '' } },
    ];
    for (const body of bad) assert.ok(validateFeedback(body).errors?.length, JSON.stringify(body));
  });

  it('FB-03: a report returns 201 with the updated tally, and the summary counts it', async () => {
    const res = mockRes();
    await submitGameFeedback({ body: { gameId: GAME, profile: 'audio', worked: true } }, res, assert.fail);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body.tally, { worked: 1, didNotWork: 0 });

    await submitGameFeedback({ body: { gameId: GAME, profile: 'audio', worked: false } }, mockRes(), assert.fail);
    const sum = mockRes();
    await getFeedbackSummary({}, sum, assert.fail);
    assert.deepEqual(sum.body.summary[GAME].audio, { worked: 1, didNotWork: 1 });
  });

  it('FB-04: invalid reports get 400 and are not stored', async () => {
    const res = mockRes();
    await submitGameFeedback({ body: { gameId: GAME, profile: 'audio' } }, res, assert.fail);
    assert.equal(res.statusCode, 400);
    const sum = mockRes();
    await getFeedbackSummary({}, sum, assert.fail);
    assert.deepEqual(sum.body.summary, {});
  });

  it('FB-05: the public summary never contains notes or headphones', async () => {
    await submitGameFeedback({ body: { gameId: GAME, profile: 'config', worked: true, note: 'SECRET-NOTE', headphones: 'SECRET-HP' } }, mockRes(), assert.fail);
    const sum = mockRes();
    await getFeedbackSummary({}, sum, assert.fail);
    const text = JSON.stringify(sum.body);
    assert.ok(!text.includes('SECRET-NOTE') && !text.includes('SECRET-HP'));
  });

  it('FB-06: POST is behind the per-IP limiter and Turnstile, GET summary is open', () => {
    const post = router.stack.find((l) => l.route?.path === '/' && l.route.methods.post);
    const get = router.stack.find((l) => l.route?.path === '/summary' && l.route.methods.get);
    const handlers = post.route.stack.map((s) => s.handle);
    assert.ok(handlers.includes(feedbackLimiter), 'rate limiter');
    assert.ok(handlers.includes(requireTurnstile), 'Turnstile');
    assert.ok(handlers.indexOf(requireTurnstile) < handlers.indexOf(submitGameFeedback));
    assert.equal(get.route.stack.length, 1);
  });
});
