import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAY_STORE_URL,
  NEW_TITLE,
  buildFilter,
  planMigration,
} from '../scripts/rename-tutor-item.js';

describe('rename-tutor-item migration', () => {
  it('filters by stable category + Google Play URL (and optional _id), never by title', () => {
    const base = buildFilter();
    assert.deepEqual(base, { category: 'Mobile Apps', mediaUrl: PLAY_STORE_URL });
    assert.equal('title' in base, false);

    const pinned = buildFilter('660000000000000000000001');
    assert.deepEqual(pinned, {
      _id: '660000000000000000000001',
      category: 'Mobile Apps',
      mediaUrl: PLAY_STORE_URL,
    });
  });

  it('plans a single-record title update and is idempotent on re-run', () => {
    const before = {
      _id: '660000000000000000000001',
      title: 'Tutor Math Solver — Smart Android Mathematical Assistant',
      category: 'Mobile Apps',
      mediaUrl: PLAY_STORE_URL,
    };
    const first = planMigration([before]);
    assert.equal(first.status, 'update');
    assert.equal(first.before.title, before.title);
    assert.equal(first.after.title, NEW_TITLE);

    const second = planMigration([first.after]);
    assert.equal(second.status, 'noop');
  });

  it('handles missing records and refuses ambiguous multi-record matches', () => {
    assert.equal(planMigration([]).status, 'not_found');
    const dup = planMigration([
      { _id: '1', title: 'Old', category: 'Mobile Apps', mediaUrl: PLAY_STORE_URL },
      { _id: '2', title: 'Old', category: 'Mobile Apps', mediaUrl: PLAY_STORE_URL },
    ]);
    assert.equal(dup.status, 'ambiguous');
  });
});
