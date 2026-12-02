// Render previews copy the live service's environment: none of its credentials may reach a preview.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isPreviewEnv, stripPreviewEnv } from '../config/previewEnv.js';

const live = { RENDER: 'true', RENDER_GIT_BRANCH: 'main', IS_PULL_REQUEST: 'false', MONGODB_URI: 'mongodb://live', STRIPE_SECRET_KEY: 'sk', NEW_SECRET: 's', RENDER_API_KEY: 'k', JWT_SECRET: 'j', PORT: '10000', PATH: '/bin' };

describe('Pull request previews', () => {
  it('PREV-01: a preview keeps only what it needs to start', () => {
    const env = { ...live, IS_PULL_REQUEST: 'true', RENDER_GIT_BRANCH: 'feat/x' };
    assert.equal(stripPreviewEnv(env, 'random'), true);
    for (const key of ['MONGODB_URI', 'MONGO_URI', 'REDIS_URL', 'STRIPE_SECRET_KEY', 'NEW_SECRET', 'RENDER_API_KEY']) assert.equal(env[key], '', key);
    assert.deepEqual([env.JWT_SECRET, env.PORT, env.PATH], ['random', '10000', '/bin']);
  });

  it('PREV-02: a branch deploy counts as a preview even without IS_PULL_REQUEST', () => {
    assert.equal(isPreviewEnv({ RENDER: 'true', RENDER_GIT_BRANCH: 'feat/x' }), true);
  });

  it('PREV-03: the live service and a developer\'s machine are left alone', () => {
    const env = { ...live };
    assert.equal(stripPreviewEnv(env, 'random'), false);
    assert.deepEqual(env, live);
    assert.equal(isPreviewEnv({ MONGODB_URI: 'x' }), false);
  });
});
