import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PROJECTS_TO_SEED } from '../../../scripts/seed-data.js';
import { ITEM_CATEGORIES, SUBSITE_ITEM_CATEGORIES, itemBelongsOn } from '@dangling-dice/shared';
import { resolveCategoryGroup } from '../models/DevShowcase.js';

const SITES = Object.keys(SUBSITE_ITEM_CATEGORIES);

describe('Seed data and subsite placement (scripts/seed-data.js)', () => {
  it('SEED-01: every project uses a known item category', () => {
    for (const p of PROJECTS_TO_SEED) {
      assert.ok(ITEM_CATEGORIES.includes(p.category), `${p.title}: unknown category "${p.category}"`);
    }
  });

  it('SEED-02: every item category belongs to exactly one subsite', () => {
    for (const cat of ITEM_CATEGORIES) {
      const owners = SITES.filter((s) => SUBSITE_ITEM_CATEGORIES[s].includes(cat));
      assert.equal(owners.length, 1, `"${cat}" is shown on ${owners.length} subsites (${owners.join(', ')})`);
    }
  });

  it('SEED-03: no project shows up on a subsite outside its own category', () => {
    for (const p of PROJECTS_TO_SEED) {
      const shownOn = SITES.filter((s) => itemBelongsOn(s, p));
      assert.equal(shownOn.length, 1, `${p.title} is shown on ${shownOn.join(', ') || 'no site'}`);
    }
    const onBeats = PROJECTS_TO_SEED.filter((p) => itemBelongsOn('beats', p));
    assert.ok(onBeats.every((p) => p.category === 'Beats & Audio'), 'a non-audio project reaches the Beats catalog');
  });

  it('SEED-04: showcase categoryGroup matches what the model would derive from its category', () => {
    for (const p of PROJECTS_TO_SEED) {
      if (!p.showcase) continue;
      assert.equal(
        p.showcase.categoryGroup,
        resolveCategoryGroup(p.showcase.category),
        `${p.title}: categoryGroup "${p.showcase.categoryGroup}" disagrees with "${p.showcase.category}"`
      );
    }
  });

  it('SEED-05: an unlisted project is never featured, and daas-scraper stays unlisted', () => {
    for (const p of PROJECTS_TO_SEED) {
      if (!p.isAvailable) assert.equal(p.isFeatured, false, `${p.title} is unavailable but featured`);
    }
    const scraper = PROJECTS_TO_SEED.find((p) => p.title.startsWith('daas-scraper'));
    assert.ok(scraper, 'daas-scraper entry missing');
    assert.equal(scraper.isAvailable, false);
  });

  it('SEED-06: affiliate items never appear in a subsite catalog', () => {
    for (const s of SITES) {
      assert.equal(itemBelongsOn(s, { category: SUBSITE_ITEM_CATEGORIES[s][0], isAffiliate: true }), false);
    }
  });
});
