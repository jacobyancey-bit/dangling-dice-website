/**
 * Pure helpers for scripts/sync-play-pricing.js: turn Google Play Developer API
 * subscription data (monetization.subscriptions + base plan offers) into the
 * monthlyPrice / yearlyPrice / trialDays fields of apps/web/content/tutor-calculator.json.
 *
 * Kept free of network and file access so they can be unit-tested with fixtures.
 */

/**
 * Days in an ISO 8601 duration as Google Play uses for offer phases: P7D, P1W, P2W, P1M.
 * Months count as 30 days. Returns null for anything else.
 */
export function isoDurationToDays(duration) {
  const m = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$/.exec(String(duration ?? ''));
  if (!m || m.slice(1).every((x) => x === undefined)) return null;
  const [y, mo, w, d] = m.slice(1).map((x) => Number(x ?? 0));
  return y * 365 + mo * 30 + w * 7 + d;
}

/** Google Money ({ currencyCode, units, nanos }) → "$2.99". Null unless it's USD. */
export function moneyToUsd(money) {
  if (!money || money.currencyCode !== 'USD') return null;
  const cents = Number(money.units ?? 0) * 100 + Math.round(Number(money.nanos ?? 0) / 1e7);
  if (!Number.isFinite(cents) || cents < 0) return null;
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

function usPrice(basePlan) {
  const us = (basePlan.regionalConfigs ?? []).find((c) => c.regionCode === 'US');
  return moneyToUsd(us?.price);
}

/**
 * The active auto-renewing base plans billed every month and every year.
 * @param subscriptions monetization.subscriptions.list → subscriptions[]
 * @returns {{ monthly: {productId, basePlanId, price}, yearly: {...} }} (either may be null)
 */
export function findBasePlans(subscriptions) {
  const found = { monthly: null, yearly: null };
  for (const sub of subscriptions ?? []) {
    for (const plan of sub.basePlans ?? []) {
      if (plan.state !== 'ACTIVE') continue;
      const period = plan.autoRenewingBasePlanType?.billingPeriodDuration;
      const slot = period === 'P1M' ? 'monthly' : period === 'P1Y' ? 'yearly' : null;
      if (!slot) continue;
      const price = usPrice(plan);
      if (!price) continue;
      if (found[slot] && found[slot].price !== price) {
        throw new Error(
          `more than one active ${slot} base plan with different US prices (${found[slot].price}, ${price}); ` +
            'set the one to publish in tutor-calculator.json by hand'
        );
      }
      found[slot] ??= { productId: sub.productId, basePlanId: plan.basePlanId, price };
    }
  }
  return found;
}

/** Whether an offer phase is free in the US (its own US config, or the other-regions default). */
function phaseIsFreeInUs(phase) {
  const us = (phase.regionalConfigs ?? []).find((c) => c.regionCode === 'US');
  if (us) return us.free !== undefined;
  return phase.otherRegionsConfig?.free !== undefined;
}

/**
 * Length in days of the free trial in a base plan's active offers, 0 if none.
 * @param offers basePlans.offers.list → subscriptionOffers[]
 */
export function trialDaysFromOffers(offers) {
  let days = 0;
  for (const offer of offers ?? []) {
    if (offer.state !== 'ACTIVE') continue;
    for (const phase of offer.phases ?? []) {
      if (!phaseIsFreeInUs(phase)) continue;
      const d = isoDurationToDays(phase.duration);
      if (d) days = Math.max(days, d * Math.max(1, Number(phase.recurrenceCount ?? 1)));
    }
  }
  return days;
}

/**
 * The new config: the old one with prices and trial taken from Play. Fields Play didn't
 * report are kept as they were. Throws if the monthly and yearly trials disagree, since
 * the site states a single trial length.
 */
export function mergeConfig(current, { monthly, yearly, monthlyTrialDays, yearlyTrialDays }) {
  const next = { ...current };
  if (monthly) next.monthlyPrice = monthly.price;
  if (yearly) next.yearlyPrice = yearly.price;
  const trials = [monthly && monthlyTrialDays, yearly && yearlyTrialDays].filter(
    (d) => typeof d === 'number'
  );
  if (trials.length) {
    if (new Set(trials).size > 1) {
      throw new Error(
        `monthly and yearly plans have different free trials (${trials.join(' vs ')} days); ` +
          'the site shows one trial length, so set trialDays by hand'
      );
    }
    next.trialDays = trials[0];
  }
  return next;
}
