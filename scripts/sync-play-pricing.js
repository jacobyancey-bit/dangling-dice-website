/**
 * Reads Tutor Calculator Pro's live prices and free-trial length from the Google Play
 * Developer API and writes them into apps/web/content/tutor-calculator.json. Run by
 * .github/workflows/sync-play-pricing.yml; then `npm run build:tutor-meta` updates the pages.
 *
 * Needs GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (the service account's JSON key). Without it the
 * script says so and exits 0, so the workflow stays green until the secret is set up.
 *
 * Usage:
 *   GOOGLE_PLAY_SERVICE_ACCOUNT_JSON='{...}' node scripts/sync-play-pricing.js
 *   ... --dry-run   # print what would change, write nothing
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBasePlans, trialDaysFromOffers, mergeConfig } from './lib/play-pricing.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = path.join(ROOT, 'apps', 'web', 'content', 'tutor-calculator.json');
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

const b64url = (data) => Buffer.from(data).toString('base64url');

async function accessToken(key) {
  const tokenUri = key.token_uri || 'https://oauth2.googleapis.com/token';
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({ iss: key.client_email, scope: SCOPE, aud: tokenUri, iat: now, exp: now + 3600 })
  );
  const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${claims}`), key.private_key);
  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${b64url(signature)}`,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new Error(`token request failed (${res.status}): ${body.error_description || body.error || 'no token'}`);
  }
  return body.access_token;
}

/** GETs every page of a list endpoint and returns the items under [field]. */
async function listAll(token, url, field) {
  const items = [];
  let pageToken = '';
  do {
    const u = new URL(url);
    if (pageToken) u.searchParams.set('pageToken', pageToken);
    const res = await fetch(u, { headers: { authorization: `Bearer ${token}` } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`${u.pathname} failed (${res.status}): ${body.error?.message || res.statusText}`);
    }
    items.push(...(body[field] ?? []));
    pageToken = body.nextPageToken || '';
  } while (pageToken);
  return items;
}

async function main() {
  const secret = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (!secret || !secret.trim()) {
    console.log(
      'sync-play-pricing: GOOGLE_PLAY_SERVICE_ACCOUNT_JSON is not set; skipping. ' +
        'See the setup steps at the top of .github/workflows/sync-play-pricing.yml.'
    );
    return;
  }
  let key;
  try {
    key = JSON.parse(secret);
  } catch {
    throw new Error('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON is not valid JSON (paste the whole key file).');
  }

  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  const current = JSON.parse(raw.replace(/^﻿/, ''));
  const pkg = current.packageId;
  const token = await accessToken(key);

  const subscriptions = await listAll(token, `${API}/applications/${pkg}/subscriptions`, 'subscriptions');
  const { monthly, yearly } = findBasePlans(subscriptions);
  if (!monthly && !yearly) {
    throw new Error(`no active monthly or yearly base plan with a US price for ${pkg}.`);
  }

  const offersFor = async (plan) =>
    plan
      ? trialDaysFromOffers(
          await listAll(
            token,
            `${API}/applications/${pkg}/subscriptions/${plan.productId}/basePlans/${plan.basePlanId}/offers`,
            'subscriptionOffers'
          )
        )
      : undefined;
  const [monthlyTrialDays, yearlyTrialDays] = await Promise.all([offersFor(monthly), offersFor(yearly)]);

  const next = mergeConfig(current, { monthly, yearly, monthlyTrialDays, yearlyTrialDays });
  const changes = Object.keys(next).filter((k) => next[k] !== current[k]);
  console.log(
    `Google Play: monthly ${monthly?.price ?? '(none)'}, yearly ${yearly?.price ?? '(none)'}, ` +
      `trial ${next.trialDays} days.`
  );
  if (!changes.length) {
    console.log('tutor-calculator.json already matches Google Play.');
    return;
  }
  for (const k of changes) console.log(`  ${k}: ${JSON.stringify(current[k])} -> ${JSON.stringify(next[k])}`);
  if (process.argv.includes('--dry-run')) return;

  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2).split('\n').join(eol) + eol, 'utf8');
  console.log('Updated apps/web/content/tutor-calculator.json.');
}

main().catch((err) => {
  console.error(`sync-play-pricing: ${err.message}`);
  process.exit(1);
});
