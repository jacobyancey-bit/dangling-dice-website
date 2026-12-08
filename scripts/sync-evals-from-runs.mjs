#!/usr/bin/env node
/**
 * Refreshes apps/web/public/evals-summary.json (and evals/rx-accuracy/RESULTS.md)
 * from the latest scored eval outputs, then runs scripts/build-evals-summary.js
 * so apps.html and methodology.html stay in sync with the SSOT.
 *
 * Used by .github/workflows/run-evals.yml (free public Actions) and local runs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SSOT_PATH = path.join(ROOT, 'apps', 'web', 'public', 'evals-summary.json');
const VPN_SCORED = path.join(ROOT, 'evals', 'vpn-verification', 'results', 'latest.scored.json');
const RX_SCORED = path.join(ROOT, 'evals', 'rx-accuracy', 'results', 'latest.scored.json');
const RX_RESULTS_MD = path.join(ROOT, 'evals', 'rx-accuracy', 'RESULTS.md');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDateLabel(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

const todayIso = new Date().toISOString().slice(0, 10);
const todayLabel = formatDateLabel(todayIso);
const ssot = JSON.parse(fs.readFileSync(SSOT_PATH, 'utf8'));

if (fs.existsSync(VPN_SCORED)) {
  const vpn = JSON.parse(fs.readFileSync(VPN_SCORED, 'utf8'));
  const dateIso = vpn.testedDate || todayIso;
  const dateLabel = formatDateLabel(dateIso);
  const gwPassed = vpn.gateways.passed;
  const gwTotal = vpn.gateways.total;
  const blocked = vpn.dns.trackersBlocked;
  const trackersTotal = vpn.dns.trackersTotal;
  const unblocked = trackersTotal - blocked;
  const everydayOk = vpn.dns.everydayResolved;
  const everydayTotal = vpn.dns.everydayTotal;
  const falseBlocks = everydayTotal - everydayOk;

  ssot.apps.vpn.testedDate = dateIso;
  ssot.apps.vpn.testedDateLabel = dateLabel;
  ssot.apps.vpn.caveat =
    `Where it slips: AdGuard DNS left ${unblocked} of ${trackersTotal} ad/tracker domains unblocked ` +
    `(including domains tied to logins or app deep links) while keeping ${everydayOk} of ${everydayTotal} everyday sites reachable. ` +
    `DNS filtering cannot block first-party ads served from the same domain, and no third-party security audit has been run yet.`;
  ssot.apps.vpn.metrics = [
    { label: 'Live gateway, config & privacy checks', value: `${gwPassed} / ${gwTotal}` },
    { label: 'Ad & tracker domains blocked by default DNS', value: `${blocked} / ${trackersTotal}` },
  ];
  ssot.apps.vpn.methodology.bullets = [
    `Live gateway, config and privacy checks: ${gwPassed} of ${gwTotal} passed across Atlanta, San Francisco, and London (readiness latency ${Math.round(vpn.gateways.nodeLatencyP50Ms)} ms median, ${Math.round(vpn.gateways.nodeLatencyP95Ms)} ms p95).`,
    `Ad and tracker DNS corpus: ${blocked} of ${trackersTotal} domains blocked by 94.140.14.14. The ${unblocked} unblocked domains include SDK, analytics, and deep-link hosts that AdGuard leaves open to avoid breaking logins and apps.`,
    `Everyday websites: ${everydayOk} of ${everydayTotal} resolved normally with ${falseBlocks === 0 ? 'no false blocks' : `${falseBlocks} false block(s)`}.`,
  ];
  ssot.updatedAt = dateIso;
  console.log(`Synced VPN eval: ${gwPassed}/${gwTotal} gateway checks, ${blocked}/${trackersTotal} trackers blocked.`);
}

if (fs.existsSync(RX_SCORED)) {
  const rx = JSON.parse(fs.readFileSync(RX_SCORED, 'utf8'));
  const totalPassed = rx.total_passed;
  const totalCases = rx.total_cases;
  const nadacValid = rx.pricing_sanity.valid;
  const nadacChecked = rx.pricing_sanity.checked;
  const tp = rx.generic_status.tp;
  const tn = rx.generic_status.tn;
  const fp = rx.generic_status.fp;
  const searchHits = rx.search.top1_hits;
  const searchTotal = rx.search.total;
  const negPassed = rx.negative_rejection.passed;
  const negTotal = rx.negative_rejection.total;
  const drift = rx.dosage_form_drift ?? 0;

  ssot.apps.rx.testedDate = todayIso;
  ssot.apps.rx.testedDateLabel = todayLabel;
  ssot.apps.rx.metrics = [
    { label: 'Drug search, typo & generic-status checks', value: `${totalPassed} / ${totalCases}` },
    { label: 'NADAC generic-vs-brand pricing checks', value: `${nadacValid} / ${nadacChecked}` },
  ];
  ssot.apps.rx.methodology.bullets = [
    `Overall cases: ${totalPassed} of ${totalCases} passed (${searchHits} of ${searchTotal} search top-1 hits, ${negPassed} of ${negTotal} non-drug rejections, ${drift === 0 ? 'no dosage-form drift' : `${drift} dosage-form drift case(s)`}).`,
    `Generic launch status (${tp + tn + fp + rx.generic_status.fn} labeled drugs): ${tp} true positives, ${tn} true negatives, ${fp === 0 ? 'no false generic alerts on patent-protected drugs' : `${fp} false generic alert(s)`}.`,
    `NADAC pricing sanity: ${nadacValid} of ${nadacChecked} commercial generics with both brand and generic benchmarks had generic at or below brand price, with ${rx.pricing_sanity.stale_or_undated === 0 ? 'no stale or undated records' : `${rx.pricing_sanity.stale_or_undated} stale/undated record(s)`}. Median live latency: ${Math.round(rx.latency_ms.search_p50)} ms search, ${Math.round(rx.latency_ms.check_p50)} ms update check.`,
  ];
  ssot.updatedAt = todayIso;

  // Update latest run section at top of evals/rx-accuracy/RESULTS.md
  const latestSection = [
    `## Latest Automated Production Run (${todayIso})`,
    '',
    `**Overall: ${totalPassed} of ${totalCases} cases passed.** Full metrics in [results/latest.scored.json](results/latest.scored.json); misses in [results/latest.review.csv](results/latest.review.csv). Dosage-form drift vs. baseline: **${drift}**.`,
    '',
    `- **Search recall:** Top-1 **${searchHits}/${searchTotal}**, negative rejection **${negPassed}/${negTotal}**.`,
    `- **Generic launch status:** \`TP=${tp}, FP=${fp}, FN=${rx.generic_status.fn}, TN=${tn}\`.`,
    `- **NADAC pricing sanity:** **${nadacValid}/${nadacChecked}** valid, **${rx.pricing_sanity.stale_or_undated}** stale or undated.`,
    `- **Live latency:** search **${rx.latency_ms.search_p50} ms** p50 / **${rx.latency_ms.search_p95} ms** p95; check-updates **${rx.latency_ms.check_p50} ms** p50 / **${rx.latency_ms.check_p95} ms** p95.`,
    '',
    '---',
    '',
  ].join('\n');

  let md = fs.readFileSync(RX_RESULTS_MD, 'utf8');
  md = md.replace(/## Latest Automated Production Run \([^)]+\)[\s\S]*?---\r?\n\r?\n/, '');
  md = md.replace(/^(# [^\r\n]+\r?\n\r?\n)/, `$1${latestSection}`);
  fs.writeFileSync(RX_RESULTS_MD, md, 'utf8');

  console.log(`Synced Rx eval: ${totalPassed}/${totalCases} cases, ${nadacValid}/${nadacChecked} NADAC checks.`);
}

fs.writeFileSync(SSOT_PATH, JSON.stringify(ssot, null, 2) + '\n', 'utf8');
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-evals-summary.js')], { stdio: 'inherit' });
