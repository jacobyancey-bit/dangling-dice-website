import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isoDurationToDays,
  moneyToUsd,
  findBasePlans,
  trialDaysFromOffers,
  mergeConfig,
} from './play-pricing.js';

const usd = (units, nanos) => ({ currencyCode: 'USD', units: String(units), nanos });

const subscriptions = [
  {
    productId: 'tutor_pro',
    basePlans: [
      {
        basePlanId: 'monthly',
        state: 'ACTIVE',
        autoRenewingBasePlanType: { billingPeriodDuration: 'P1M' },
        regionalConfigs: [
          { regionCode: 'US', price: usd(2, 990000000) },
          { regionCode: 'GB', price: { currencyCode: 'GBP', units: '2', nanos: 490000000 } },
        ],
      },
      {
        basePlanId: 'yearly',
        state: 'ACTIVE',
        autoRenewingBasePlanType: { billingPeriodDuration: 'P1Y' },
        regionalConfigs: [{ regionCode: 'US', price: usd(29, 990000000) }],
      },
      {
        basePlanId: 'old-monthly',
        state: 'INACTIVE',
        autoRenewingBasePlanType: { billingPeriodDuration: 'P1M' },
        regionalConfigs: [{ regionCode: 'US', price: usd(1, 990000000) }],
      },
    ],
  },
];

const trialOffer = (duration, state = 'ACTIVE') => ({
  offerId: 'free-trial',
  state,
  phases: [{ recurrenceCount: 1, duration, otherRegionsConfig: { free: {} } }],
});

test('ISO durations become days', () => {
  assert.equal(isoDurationToDays('P7D'), 7);
  assert.equal(isoDurationToDays('P1W'), 7);
  assert.equal(isoDurationToDays('P2W'), 14);
  assert.equal(isoDurationToDays('P1M'), 30);
  assert.equal(isoDurationToDays('P'), null);
  assert.equal(isoDurationToDays('7 days'), null);
});

test('Money becomes a dollar string, USD only', () => {
  assert.equal(moneyToUsd(usd(2, 990000000)), '$2.99');
  assert.equal(moneyToUsd(usd(29, 990000000)), '$29.99');
  assert.equal(moneyToUsd(usd(3, undefined)), '$3.00');
  assert.equal(moneyToUsd({ currencyCode: 'EUR', units: '3' }), null);
});

test('active monthly and yearly base plans are found with US prices', () => {
  const plans = findBasePlans(subscriptions);
  assert.equal(plans.monthly.price, '$2.99');
  assert.equal(plans.yearly.price, '$29.99');
  assert.equal(plans.yearly.basePlanId, 'yearly');
});

test('two active monthly plans with different prices is an error', () => {
  const dup = structuredClone(subscriptions);
  dup[0].basePlans[2].state = 'ACTIVE';
  assert.throws(() => findBasePlans(dup), /different US prices/);
});

test('trial length comes from the active free phase', () => {
  assert.equal(trialDaysFromOffers([trialOffer('P7D')]), 7);
  assert.equal(trialDaysFromOffers([trialOffer('P1W')]), 7);
  assert.equal(trialDaysFromOffers([trialOffer('P14D', 'INACTIVE')]), 0);
  assert.equal(trialDaysFromOffers([]), 0);
  // A discounted (not free) intro phase is not a trial.
  assert.equal(
    trialDaysFromOffers([
      { state: 'ACTIVE', phases: [{ duration: 'P1M', regionalConfigs: [{ regionCode: 'US', price: usd(0, 990000000) }] }] },
    ]),
    0
  );
});

test('the config keeps unrelated fields and takes prices and trial from Play', () => {
  const current = {
    packageId: 'com.danglingdicestudios.aicalculator',
    trialDays: 3,
    monthlyPrice: '$1.99',
    yearlyPrice: '$19.99',
    heroMediaVersion: 2,
  };
  const plans = findBasePlans(subscriptions);
  const next = mergeConfig(current, { ...plans, monthlyTrialDays: 7, yearlyTrialDays: 7 });
  assert.deepEqual(next, { ...current, trialDays: 7, monthlyPrice: '$2.99', yearlyPrice: '$29.99' });
  assert.deepEqual(Object.keys(next), Object.keys(current));
});

test('monthly and yearly trials that disagree are an error', () => {
  const plans = findBasePlans(subscriptions);
  assert.throws(
    () => mergeConfig({}, { ...plans, monthlyTrialDays: 7, yearlyTrialDays: 3 }),
    /different free trials/
  );
});
