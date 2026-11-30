/**
 * Dangling Dice Gaming Lab™ — Application Logic
 */

import {
  initStaffCommandPalette,
  initPwaServiceWorker,
  initStudioShell,
  initTabKeyboard,
  icon,
  hydrateIcons,
} from '@dangling-dice/shared';
import { GAMES_CATALOG, ACCESSORIES_CATALOG, SOFTWARE_GUIDE, AUDIO_SETUPS, EVIDENCE_LABELS } from './gameData.js';
import { formatGain, bandLabel, apoConfigText, sonarValues, dolbyApproxValues } from './eq.js';
import { analyzeRestingSamples, analyzeCircularitySamples, compareDeadzoneToGame } from './stickDrift.js';
import { computeCompositeResponse, createEqPreviewPlayer } from './eqAudio.js';
import { feedbackBlockHtml, initFeedbackBlock } from './feedback.js';

// Swap <span data-icon> placeholders for stroke icons before any handlers run
hydrateIcons();

// Universal PWA Service Worker Registration
initPwaServiceWorker();

const DISCORD_URL = 'https://discord.gg/uFYMQahNZz';

// State
let selectedGameId = 'warzone';
let activeDashboardTab = 'audio';
let activeGearCategory = 'all';
let activeAudioSetupId = 'analog-35mm';

const currentGame = () => GAMES_CATALOG.find((g) => g.id === selectedGameId) || GAMES_CATALOG[0];
const findGame = (gameId) => GAMES_CATALOG.find((g) => g.id === gameId);
const stepDie = (i) =>
  i < 6
    ? icon(`dice-${i + 1}`, { className: 'step-die' })
    : `<span class="step-die-num" aria-hidden="true">${i + 1}</span>`;
const fileSlug = (name) => name.toLowerCase().replace(/\s+/g, '_');

// Security Escape Helper
function escapeHtml(str) {
  if (str === null || str === undefined || str === '') return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Toast Notification Helper
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast${type === 'success' ? ' toast-success' : type === 'error' ? ' toast-error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// URL Sanitizer (Guards against javascript: or invalid pseudo-protocols)
function sanitizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '#';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (['http:', 'https:', 'mailto:', 'steam:'].includes(parsed.protocol)) {
      return trimmed;
    }
  } catch (e) {
    if (trimmed.startsWith('steam://')) return trimmed;
  }
  return '#';
}

// Download Helper (Generates client-side text blob with sanitized filename & memory cleanup)
function downloadTextFile(filename, content) {
  const safeFilename = String(filename || 'download.txt').replace(/[/\\?%*:|"<>]/g, '_');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFilename;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 1000);
  showToast(`Downloaded ${safeFilename}`, 'success');
  checkDownloadMilestoneForTip();
}

// Milestone Download Helper (Respectful, non-intrusive Buy Me a Coffee prompt on 3rd download)
function checkDownloadMilestoneForTip() {
  if (localStorage.getItem('dds_bmc_dismissed') === 'true') return;

  const cooldownUntil = Number(localStorage.getItem('dds_bmc_cooldown')) || 0;
  if (Date.now() < cooldownUntil) return;

  const currentCount = (Number(localStorage.getItem('dds_dl_count')) || 0) + 1;
  localStorage.setItem('dds_dl_count', currentCount);

  // Trigger on milestone: 3rd download, or every 10 downloads if not dismissed
  if (currentCount === 3 || (currentCount > 3 && currentCount % 10 === 0)) {
    setTimeout(() => {
      showGentleMilestoneTipCard(currentCount);
    }, 1500);
  }
}

function showGentleMilestoneTipCard(count) {
  const existing = document.getElementById('bmcGentleTipCard');
  if (existing) existing.remove();

  const card = document.createElement('div');
  card.id = 'bmcGentleTipCard';
  card.className = 'tip-card';
  card.setAttribute('role', 'status');
  card.innerHTML = `
    <div class="tip-card-head">
      <span class="tip-card-title">Download #${Number(count)} complete</span>
      <button type="button" class="btn btn-ghost btn-icon btn-sm" onclick="window.dismissBmcTip(false)" aria-label="Dismiss">${icon('x')}</button>
    </div>
    <p class="small muted">
      Enjoying the free game configs? Everything stays free with zero paywalls. If our settings helped your gameplay, a tip helps cover server costs.
    </p>
    <div class="button-row">
      <a href="https://buymeacoffee.com/danglingdicestudios" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" onclick="window.dismissBmcTip(true)">
        ${icon('coffee')}Buy a coffee<span class="sr-only"> (opens in a new tab)</span>
      </a>
      <button type="button" class="btn btn-sm" onclick="window.dismissBmcTip(false)">Maybe later</button>
    </div>
  `;

  document.body.appendChild(card);

  setTimeout(() => {
    if (document.getElementById('bmcGentleTipCard')) {
      window.dismissBmcTip(false);
    }
  }, 18000);
}

function dismissBmcTip(isSupporter) {
  const card = document.getElementById('bmcGentleTipCard');
  if (card) {
    card.classList.add('is-leaving');
    setTimeout(() => card.remove(), 300);
  }

  if (isSupporter) {
    localStorage.setItem('dds_bmc_dismissed', 'true');
  } else {
    // 14-day silence cooldown
    localStorage.setItem('dds_bmc_cooldown', Date.now() + 1209600000);
  }
}

window.dismissBmcTip = dismissBmcTip;

// Clipboard Copy Helper
async function copyToClipboard(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMessage || 'Copied to clipboard', 'success');
  } catch (err) {
    showToast('Failed to copy. Please select and copy manually.', 'error');
  }
}

// ============================================================================
// 10-band EQ curve (canvas). Colors come from design tokens so the chart follows the site accent.
// ============================================================================
function drawEqCurve(canvas, bands) {
  if (!canvas || !bands || bands.length < 2) return;
  const styles = getComputedStyle(document.documentElement);
  const token = (name) => styles.getPropertyValue(name).trim();
  const accent = token('--dds-accent');
  const grid = token('--dds-border-color');
  const zero = token('--dds-border-control');
  const muted = token('--dds-ink-muted');

  const w = canvas.clientWidth || canvas.width;
  const h = canvas.clientHeight || canvas.height;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const zeroY = h / 2;
  const dbToY = (db) => zeroY - (db / 10) * (h / 2 - 12); // +/- 10 dB fills the height

  // Grid: +6 / -6 dB, then the 0 dB line on top
  ctx.lineWidth = 1;
  ctx.strokeStyle = grid;
  [6, -6].forEach((db) => {
    ctx.beginPath();
    ctx.moveTo(0, dbToY(db));
    ctx.lineTo(w, dbToY(db));
    ctx.stroke();
  });
  ctx.strokeStyle = zero;
  ctx.beginPath();
  ctx.moveTo(0, zeroY);
  ctx.lineTo(w, zeroY);
  ctx.stroke();

  const points = bands.map((b, i) => ({
    x: (i / (bands.length - 1)) * (w - 32) + 16,
    y: dbToY(b.gain),
    gain: b.gain,
  }));

  const tracePath = () => {
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const midX = (p0.x + p1.x) / 2;
      ctx.bezierCurveTo(midX, p0.y, midX, p1.y, p1.x, p1.y);
    }
  };

  // Flat translucent fill between the curve and 0 dB (no gradients)
  ctx.beginPath();
  tracePath();
  ctx.lineTo(points[points.length - 1].x, zeroY);
  ctx.lineTo(points[0].x, zeroY);
  ctx.closePath();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.beginPath();
  tracePath();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  points.forEach((p) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = p.gain > 0 ? accent : muted;
    ctx.fill();
  });
}

function redrawCharts() {
  const game = currentGame();
  drawEqCurve(document.getElementById('heroEqCanvas'), game.audioProfile.bands);
  if (activeDashboardTab === 'audio') drawEqCurve(document.getElementById('eqCanvas'), game.audioProfile.bands);
  drawStickCanvases();
}

// Test status pill: every profile says honestly whether it has been tested yet
function evidencePill(game) {
  const ev = game.evidence || { status: 'untested' };
  const label = EVIDENCE_LABELS[ev.status] || EVIDENCE_LABELS.untested;
  const n = ev.results?.testers ? ` (n=${Number(ev.results.testers)})` : '';
  const date = ev.testedOn ? ` · ${escapeHtml(ev.testedOn)}` : '';
  return `<span class="tag" title="Our own test status for this profile">${escapeHtml(label)}${n}${date}</span>`;
}

// Hero tool: live footstep EQ preview for the selected game
function renderHeroEq() {
  const game = currentGame();
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  set('heroEqTitle', game.title);
  set('heroEqProfile', game.audioProfile.profileName);
  set('heroEqMix', game.audioProfile.targetMix);

  const peaks = document.getElementById('heroEqPeaks');
  if (peaks) {
    peaks.innerHTML = [...game.audioProfile.bands]
      .filter((b) => b.gain > 0)
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 3)
      .map((b) => `<li><span class="mono muted">${escapeHtml(b.freq)}</span><span class="mono ink">${formatGain(b.gain)}</span><span class="muted">${escapeHtml(bandLabel(b.freq))}</span></li>`)
      .join('');
  }
  requestAnimationFrame(() => drawEqCurve(document.getElementById('heroEqCanvas'), game.audioProfile.bands));
}

// ============================================================================
// Quick game chips (most played)
// ============================================================================
const TOP_PLAYED_GAME_IDS = ['warzone', 'cs2', 'tarkov', 'rust', 'fortnite', 'apex', 'r6-siege', 'valorant'];

function renderGameChips() {
  const container = document.getElementById('gameChipsRow');
  if (!container) return;

  const topGames = TOP_PLAYED_GAME_IDS.map((id) => findGame(id)).filter(Boolean);

  // If a game outside the top list is currently selected, include it dynamically
  const activeCustomGame = !TOP_PLAYED_GAME_IDS.includes(selectedGameId) ? findGame(selectedGameId) : null;
  const chip = (g) => {
    const active = selectedGameId === g.id;
    return `<button type="button" class="btn btn-sm game-chip${active ? ' active' : ''}" aria-pressed="${active}" onclick="window.selectGame('${g.id}', { scroll: false })">${escapeHtml(g.shortName)}</button>`;
  };

  container.innerHTML = [
    ...topGames.map(chip),
    activeCustomGame ? chip(activeCustomGame) : '',
    `<button type="button" class="btn btn-ghost btn-sm game-chip-all" onclick="window.selectGameChip('all')">All ${GAMES_CATALOG.length} games${icon('chevron-down')}</button>`,
  ].join('');
}

// Game Search Aliases Dictionary for intelligent search matching
const GAME_ALIASES = {
  'warzone': ['cod', 'call of duty', 'bo6', 'black ops', 'black ops 6', 'mw3', 'mw2', 'modern warfare', 'wz', 'iw9', 'options.3.cod24.cst'],
  'cs2': ['cs', 'csgo', 'counter strike', 'counter-strike', 'counterstrike', 'source 2', 'valve', 'autoexec.cfg', 'autoexec', 'esports'],
  'apex': ['apex legends', 'respawn', 'titanfall', 'autoexec.cfg', 'source'],
  'valorant': ['val', 'riot', 'vanguard', 'hero shooter', 'tactical'],
  'tarkov': ['eft', 'escape from tarkov', 'arena', 'tarkov arena', 'battlestate', 'bsg', 'local.ini', 'extraction', 'binaural'],
  'rust': ['facepunch', 'survival', 'airlock', 'base raid', 'client.cfg', 'gc.buffer'],
  'hunt-showdown': ['hunt', 'showdown', 'hunt 1896', 'cryengine', 'crytek', 'attributes.xml', 'binaural', 'extraction'],
  'hell-let-loose': ['hll', 'hell let loose', 'ww2', 'world war 2', 'milsim', 'engine.ini', 'artillery'],
  'r6-siege': ['r6', 'rainbow', 'rainbow six', 'rainbow six siege', 'siege', 'ubisoft', 'gamesettings.ini', 'night mode'],
  'dayz': ['day z', 'bohemia', 'chernarus', 'survival', 'dayz.cfg', 'enfusion'],
  'pubg': ['pubg', 'battlegrounds', 'playerunknown', 'krafton', 'gameusersettings.ini', 'br'],
  'the-finals': ['finals', 'the finals', 'embark', 'chaos physics', 'gameusersettings.ini', 'destruction'],
  'fortnite': ['fn', 'fort', 'epic games', 'zero build', 'battle royale', 'gameusersettings.ini', 'performance mode', 'linear'],
  'arma-reforger': ['arma', 'reforger', 'arma 4', 'arma 3', 'bohemia', 'enfusion', 'armareforger.json', 'milsim'],
  'arc-raiders': ['arc', 'raiders', 'arc raiders', 'embark', 'gameusersettings.ini', 'extraction', 'ue5'],
  'battlefield-6': ['bf', 'bf6', 'battlefield', 'dice', 'frostbite', 'user.cfg', 'wartapes'],
  'squad': ['offworld', 'milsim', 'tactical', 'engine.ini', 'ue4'],
  'tf2': ['team fortress', 'team fortress 2', 'valve', 'autoexec.cfg', 'source'],
  'rocket-league': ['rl', 'rocket league', 'psyonix', 'car soccer', 'tasystemsettings.ini'],
  'steam-deck-cyberpunk': ['deck', 'steam deck', 'steamdeck', 'cyberpunk', 'cyberpunk 2077', 'cdpr', 'vdf', 'gyro', 'steam input'],
};

function matchesGameQuery(game, rawQ) {
  if (!rawQ) return true;
  const q = rawQ.toLowerCase().trim();
  if (game.title.toLowerCase().includes(q)) return true;
  if (game.shortName.toLowerCase().includes(q)) return true;
  if (game.id.toLowerCase().includes(q)) return true;
  if (game.genre.toLowerCase().includes(q)) return true;
  if (game.engine.toLowerCase().includes(q)) return true;
  if (game.summary && game.summary.toLowerCase().includes(q)) return true;
  if (game.configProfile?.fileName && game.configProfile.fileName.toLowerCase().includes(q)) return true;
  if (game.audioProfile?.profileName && game.audioProfile.profileName.toLowerCase().includes(q)) return true;

  const aliases = GAME_ALIASES[game.id] || [];
  return aliases.some((alias) => alias.includes(q) || q.includes(alias));
}

// ============================================================================
// Search combobox (input + listbox of matching games)
// ============================================================================
let focusedDropdownIndex = -1;

function setDropdownOpen(open) {
  const dropdown = document.getElementById('searchResultsDropdown');
  const input = document.getElementById('gameSearchInput');
  if (dropdown) dropdown.style.display = open ? 'block' : 'none';
  if (input) {
    input.setAttribute('aria-expanded', String(open));
    if (!open) input.removeAttribute('aria-activedescendant');
  }
}

function renderSearchDropdown(query = '') {
  const dropdown = document.getElementById('searchResultsDropdown');
  if (!dropdown) return;

  const q = query.trim();
  if (!q) {
    dropdown.innerHTML = '';
    focusedDropdownIndex = -1;
    setDropdownOpen(false);
    return;
  }

  const matches = GAMES_CATALOG.filter((g) => matchesGameQuery(g, q));

  if (matches.length === 0) {
    dropdown.innerHTML = `
      <div class="search-empty">
        <p class="ink">No profile matching "${escapeHtml(q)}"</p>
        <p class="muted small">Request this title's EQ curves and configs in our <a href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer">Discord community<span class="sr-only"> (opens in a new tab)</span></a>.</p>
      </div>
    `;
    focusedDropdownIndex = -1;
    setDropdownOpen(true);
    document.getElementById('gameSearchInput')?.removeAttribute('aria-activedescendant');
    return;
  }

  dropdown.innerHTML = `
    <div class="search-results-head small muted">
      <span>${matches.length} matching profile${matches.length === 1 ? '' : 's'}</span>
      <span>Enter to open · Esc to close</span>
    </div>
    <ul class="search-options" id="searchResultsList" role="listbox" aria-label="Matching games">
      ${matches
        .map(
          (g, idx) => `
        <li class="search-option${idx === 0 ? ' focused' : ''}" role="option" id="searchOpt-${g.id}" aria-selected="${idx === 0}" data-game-id="${g.id}" data-index="${idx}" onclick="window.selectGameFromSearch('${g.id}')">
          <span class="search-option-title"><span class="ink">${escapeHtml(g.title)}</span></span>
          <span class="muted small">${escapeHtml(g.audioProfile.profileName)} · <code>${escapeHtml(g.configProfile.fileName)}</code></span>
        </li>`
        )
        .join('')}
    </ul>
  `;

  focusedDropdownIndex = 0;
  setDropdownOpen(true);
  document.getElementById('gameSearchInput')?.setAttribute('aria-activedescendant', `searchOpt-${matches[0].id}`);
}

window.selectGameFromSearch = function (gameId) {
  setDropdownOpen(false);

  const searchInput = document.getElementById('gameSearchInput');
  const game = findGame(gameId);
  if (searchInput && game) {
    searchInput.value = game.shortName;
  }

  window.selectGame(gameId);
};

// ============================================================================
// Games catalog grid
// ============================================================================
function renderGamesCatalog(query = '') {
  const grid = document.getElementById('gamesGrid');
  const countBadge = document.getElementById('gamesCountBadge');
  if (!grid) return;

  const filtered = GAMES_CATALOG.filter((g) => matchesGameQuery(g, query));

  if (countBadge) {
    countBadge.textContent = `${filtered.length} game${filtered.length === 1 ? '' : 's'} available`;
  }

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="card empty-state">
        <p class="ink">No games found matching "${escapeHtml(query)}"</p>
        <p class="muted small">
          Want a profile for this game?
          <a href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer">Request it in Discord<span class="sr-only"> (opens in a new tab)</span></a>
        </p>
      </div>
    `;
    return;
  }

  // Card pattern: the title button is the single focus stop; its ::after stretches over the card
  grid.innerHTML = filtered
    .map(
      (g) => `
    <article class="card game-card${g.id === selectedGameId ? ' is-selected' : ''}">
      <h3 class="game-card-title">
        <button type="button" class="game-card-link" onclick="window.selectGame('${g.id}')">${escapeHtml(g.title)}</button>
      </h3>
      <p class="muted small">${escapeHtml(g.summary)}</p>
      <div class="game-card-foot small">
        <span class="muted">${escapeHtml(g.genre)}</span>
        <span class="ink">View profiles${icon('arrow-right')}</span>
      </div>
    </article>
  `
    )
    .join('');
}

// ============================================================================
// Selected game dashboard (5 tabs)
// ============================================================================
const DASHBOARD_TABS = [
  { id: 'audio', label: 'Audio & footstep EQ', icon: 'headphones', panel: 'tabContentAudio' },
  { id: 'controller', label: 'Controller & stick curves', icon: 'gamepad-2', panel: 'tabContentController' },
  { id: 'console', label: 'Console (PS5 & Xbox)', icon: 'monitor', panel: 'tabContentConsole' },
  { id: 'config', label: 'Config files & FPS', icon: 'file-code', panel: 'tabContentConfig' },
  { id: 'sens', label: 'Sens & crosshairs', icon: 'crosshair', panel: 'tabContentSens' },
];

// Short name for each tab, used in the feedback widget ("Did the audio EQ settings work for you?")
const FEEDBACK_LABELS = { audio: 'audio EQ', controller: 'controller', console: 'console', config: 'config file', sens: 'sensitivity' };
const dashboardTabLabel = (id) => FEEDBACK_LABELS[id] || 'profile';

function renderFeedbackSlot() {
  const slot = document.getElementById('feedbackSlot');
  if (!slot) return;
  slot.innerHTML = feedbackBlockHtml(currentGame(), activeDashboardTab, dashboardTabLabel(activeDashboardTab));
  initFeedbackBlock(slot);
}

// PS5 Tempest 3D headphone EQ: one general 5-band starting curve, the same for every title
const PS5_BANDS = [
  { freq: '100 Hz', gain: -3 },
  { freq: '400 Hz', gain: -1 },
  { freq: '1 kHz', gain: 0 },
  { freq: '4 kHz', gain: 6 },
  { freq: '10 kHz', gain: -3 },
];

const specGrid = (items) => `
  <dl class="spec-grid">
    ${items.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}
  </dl>`;

const bandGrid = (bands, extraClass = '') => `
  <ul class="band-grid ${extraClass}">
    ${bands
      .map(
        (b) => `
      <li class="band${b.gain > 0 ? ' is-boost' : ''}">
        <span class="band-freq mono">${escapeHtml(b.freq)}</span>
        <span class="band-gain mono">${formatGain(b.gain)}</span>
        <span class="band-label">${escapeHtml(bandLabel(b.freq))}</span>
      </li>`
      )
      .join('')}
  </ul>`;

function gearCardHtml(item, { compact = false } = {}) {
  return `
    <article class="card gear-card">
      <p class="muted small">${escapeHtml(item.categoryLabel)}</p>
      <h3 class="gear-title">${escapeHtml(item.title)}</h3>
      <p class="small ink">${escapeHtml(item.tag)}</p>
      <p class="muted small">${escapeHtml(item.desc)}</p>
      ${compact ? '' : `<p class="muted small gear-specs">${escapeHtml(item.specs)}</p>`}
      <div class="gear-foot">
        <span class="gear-price mono" title="Typical price; check the retailer">${escapeHtml(item.price)}</span>
        <a href="${sanitizeUrl(item.link)}" target="_blank" rel="noopener noreferrer sponsored" class="btn btn-primary btn-sm push-right">
          View on Amazon<span class="sr-only"> for ${escapeHtml(item.title)} (affiliate link, opens in a new tab)</span>
        </a>
      </div>
      <p class="muted small gear-disclosure">Affiliate link: we may earn a commission. As an Amazon Associate I earn from qualifying purchases.</p>
    </article>`;
}

// Contextual gear for a dashboard tab: only the recommended items in that tab's category
function renderContextualGearHtml(gearIds = [], category, heading) {
  const items = ACCESSORIES_CATALOG.filter((item) => gearIds.includes(item.id) && (!category || item.category === category));
  if (items.length === 0) return '';
  return `
    <div class="dash-block">
      <h4 class="feature-title">${escapeHtml(heading)}</h4>
      <div class="gear-grid gear-grid-compact">${items.map((item) => gearCardHtml(item, { compact: true })).join('')}</div>
    </div>`;
}

function renderGameDashboard() {
  const dashboard = document.getElementById('gameDashboardSection');
  if (!dashboard) return;

  const game = currentGame();
  const cp = game.controllerProfile;
  const ap = game.audioProfile;

  dashboard.style.display = 'block';
  dashboard.innerHTML = `
    <div class="section-head section-head-row">
      <div>
        <h2 class="section-title" id="dashboardGameTitle" tabindex="-1">${escapeHtml(game.title)}</h2>
        <p class="muted small">${escapeHtml(game.genre)} · ${escapeHtml(game.engine)}</p>
      </div>
      ${evidencePill(game)}
    </div>
    ${(game.evidence?.status || 'untested') === 'untested'
      ? `<p class="note">${icon('info')}<span>We haven't measured or blind-tested this profile yet. Treat these numbers as a starting point and adjust by ear.</span></p>`
      : ''}

    <div class="tabs" role="tablist" aria-label="${escapeHtml(game.shortName)} profiles" id="dashboardTabs">
      ${DASHBOARD_TABS.map((t) => {
        const active = activeDashboardTab === t.id;
        return `<button type="button" class="tab${active ? ' active' : ''}" role="tab" id="dashTab-${t.id}" data-tab="${t.id}" aria-selected="${active}" aria-controls="${t.panel}" tabindex="${active ? 0 : -1}" onclick="window.switchDashboardTab('${t.id}')">${icon(t.icon)}${escapeHtml(t.label)}</button>`;
      }).join('')}
    </div>

    <!-- Tab 1: Audio EQ -->
    <div class="tab-panel" id="tabContentAudio" role="tabpanel" aria-labelledby="dashTab-audio" tabindex="0"${activeDashboardTab === 'audio' ? '' : ' hidden'}>
      <h3 class="panel-title">${escapeHtml(ap.profileName)}</h3>
      <p class="muted">${escapeHtml(ap.description)} Target in-game mix: <strong class="ink">${escapeHtml(ap.targetMix)}</strong></p>

      <div class="eq-box">
        <canvas id="eqCanvas" class="eq-canvas eq-canvas-lg" width="900" height="180" aria-hidden="true"></canvas>
        ${bandGrid(ap.bands)}
      </div>

      <div class="button-row">
        <button type="button" class="btn btn-primary" onclick="window.downloadApoTxtConfig('${game.id}')">${icon('download')}Download .txt (Equalizer APO)</button>
        <button type="button" class="btn" onclick="window.downloadPeaceConfig('${game.id}')">${icon('download')}Download .peace (Peace GUI)</button>
        <button type="button" class="btn" onclick="window.copyApoTxtConfig('${game.id}')">${icon('copy')}Copy config.txt code</button>
        <button type="button" class="btn" onclick="window.copySonarValues('${game.id}')">${icon('copy')}Copy Sonar values</button>
        <button type="button" class="btn" onclick="window.copyDolbyValues('${game.id}')">${icon('copy')}Copy Dolby Access EQ (approximate)</button>
      </div>

      <p class="note">${icon('info')}<span>New to Equalizer APO or Peace GUI? <a href="#softwareSection">Read the setup guide</a>.</span></p>
      <p class="note">${icon('headphones')}<span>Using a headset we have a correction for? <a href="/headphones/">Get this profile combined with your headset's correction EQ</a>.</span></p>

      ${renderContextualGearHtml(game.recommendedGear, 'audio', 'Recommended audio gear for this profile')}
    </div>

    <!-- Tab 2: Controller -->
    <div class="tab-panel" id="tabContentController" role="tabpanel" aria-labelledby="dashTab-controller" tabindex="0"${activeDashboardTab === 'controller' ? '' : ' hidden'}>
      <h3 class="panel-title">${escapeHtml(cp.profileName)}</h3>
      <p class="muted">Starting values for deadzone and response curve. If your sticks drift, raise the deadzone a step at a time until the drift stops.</p>
      ${specGrid([
        ['Response curve', cp.curveType],
        ['Left stick deadzone', cp.leftStickDeadzoneMin],
        ['Right stick deadzone', cp.rightStickDeadzoneMin],
        ['Trigger threshold', cp.leftTriggerDeadzone],
      ])}
      <div class="button-row">
        ${cp.ds4xmlSnippet ? `<button type="button" class="btn" onclick="window.copyDs4Config('${game.id}')">${icon('copy')}Copy DS4Windows XML</button>` : ''}
        <button type="button" class="btn" onclick="window.copyControllerValues('${game.id}')">${icon('copy')}Copy deadzone specs</button>
      </div>
      ${renderContextualGearHtml(game.recommendedGear, 'controllers', 'Recommended controller upgrades')}
    </div>

    <!-- Tab 3: Console Guide (PS5 & Xbox) -->
    <div class="tab-panel" id="tabContentConsole" role="tabpanel" aria-labelledby="dashTab-console" tabindex="0"${activeDashboardTab === 'console' ? '' : ' hidden'}>
      <h3 class="panel-title">PlayStation 5 and Xbox Series X|S calibration</h3>
      <p class="muted">
        Every setting here works on console. Follow these steps to apply the footstep EQ and controller curve inside your PS5 or Xbox system menus.
      </p>

      <div class="console-grid">
        <div class="card console-card">
          <div class="console-card-head">
            <h4 class="feature-title">PlayStation 5 (Tempest 3D)</h4>
            <span class="tag">Built-in 5-band EQ</span>
          </div>
          <ol class="step-list">
            <li>${stepDie(0)}<span>Plug your headset into the DualSense controller jack or a PS5 USB port.</span></li>
            <li>${stepDie(1)}<span>Go to <strong class="ink">Settings &gt; Sound &gt; Audio Output &gt; Headphone Equalizer</strong>.</span></li>
            <li>${stepDie(2)}<span>Select a <strong class="ink">Custom Preset</strong> and set the 5 sliders:</span></li>
          </ol>
          <p class="muted small">General starting curve (the same for every game; the PS5 only has 5 bands):</p>
          ${bandGrid(PS5_BANDS, 'band-grid-5')}
          <p class="muted small">In-game mix: open ${escapeHtml(game.shortName)} settings &gt; Audio and set Master Audio Mix to <strong class="ink">${escapeHtml(ap.targetMix)}</strong>.</p>
        </div>

        <div class="card console-card">
          <div class="console-card-head">
            <h4 class="feature-title">Xbox Series X|S and One (Dolby Access)</h4>
            <span class="tag">Dolby Access app</span>
          </div>
          <ol class="step-list">
            <li>${stepDie(0)}<span>Download the free <strong class="ink">Dolby Access</strong> app from the Xbox Store.</span></li>
            <li>${stepDie(1)}<span>In Xbox Settings &gt; General &gt; Volume &amp; audio output, set Headset audio to <strong class="ink">Dolby Atmos for Headphones</strong>.</span></li>
            <li>${stepDie(2)}<span>If your version of Dolby Access has a custom equalizer, set its sliders as close to these values as it allows:</span></li>
          </ol>
          <p class="muted small">Approximate: Dolby's sliders may not sit at exactly these frequencies.</p>
          <pre class="code-block code-block-wrap"><code>${escapeHtml(dolbyApproxValues(ap.bands))}</code></pre>
          <p class="muted small">In-game mix: open ${escapeHtml(game.shortName)} settings &gt; Audio and set Master Audio Mix to <strong class="ink">${escapeHtml(ap.targetMix)}</strong>.</p>
        </div>
      </div>

      <div class="dash-block">
        <h4 class="feature-title">In-game controller settings (PS5 / Xbox menu)</h4>
        ${specGrid([
          ['Response curve type', cp.curveType],
          ['Left stick min deadzone', cp.leftStickDeadzoneMin],
          ['Right stick min deadzone', cp.rightStickDeadzoneMin],
          ['Sensitivity multipliers', `Look: ${cp.horizontalSens} | ADS: ${cp.verticalSens}`],
        ])}
      </div>

      <div class="button-row">
        <button type="button" class="btn btn-primary" onclick="window.copyConsoleCheatSheet('${game.id}')">${icon('copy')}Copy console cheat sheet</button>
        <button type="button" class="btn" onclick="window.downloadConsoleGuideTxt('${game.id}')">${icon('download')}Download console .txt guide</button>
      </div>
    </div>

    <!-- Tab 4: Config Files -->
    <div class="tab-panel" id="tabContentConfig" role="tabpanel" aria-labelledby="dashTab-config" tabindex="0"${activeDashboardTab === 'config' ? '' : ' hidden'}>
      <div class="config-head">
        <h3 class="panel-title mono">${escapeHtml(game.configProfile.fileName)}</h3>
        <span class="tag">${escapeHtml(game.engine)}</span>
        <span class="tag push-right">Plain-text settings file</span>
      </div>
      <p class="note">${icon('info')}<span>Back up your original file first. Games can reset or ignore these settings after a patch.</span></p>
      <p class="config-path small muted">
        <span>Target path:</span>
        <code>${escapeHtml(game.configProfile.targetPath)}</code>
        <button type="button" class="btn btn-ghost btn-sm" onclick="window.copyTargetFilePath('${game.id}')">${icon('copy')}Copy path</button>
      </p>

      <div class="callout">
        <strong class="ink">Quick setup:</strong> if you'd rather not download a file, click <strong class="ink">Copy raw code</strong>, paste it into a blank Notepad file and save it into the target directory.
      </div>

      <div class="code-frame">
        <div class="code-frame-head small">
          <span class="mono muted">${escapeHtml(game.configProfile.fileName)}</span>
          <button type="button" class="btn btn-ghost btn-sm" onclick="window.copyConfigFileContent('${game.id}')">${icon('copy')}Copy code</button>
        </div>
        <pre class="code-block code-block-scroll" tabindex="0" aria-label="${escapeHtml(game.configProfile.fileName)} contents"><code>${escapeHtml(game.configProfile.fileContent)}</code></pre>
      </div>

      <div class="button-row">
        <button type="button" class="btn btn-primary" onclick="window.copyConfigFileContent('${game.id}')">${icon('copy')}Copy raw code (recommended)</button>
        <button type="button" class="btn" onclick="window.downloadGameConfigFile('${game.id}')">${icon('download')}Download ${escapeHtml(game.configProfile.fileName)}</button>
        <button type="button" class="btn" onclick="window.copyTargetFilePath('${game.id}')">${icon('copy')}Copy target directory path</button>
      </div>

      <div class="dash-block">
        <h4 class="feature-title">Installation and performance tips</h4>
        <ul class="tips-list">
          ${game.configProfile.fpsTips.map((tip) => `<li>${escapeHtml(tip)}</li>`).join('')}
        </ul>
      </div>
    </div>

    <!-- Tab 5: Sens & Crosshairs -->
    <div class="tab-panel" id="tabContentSens" role="tabpanel" aria-labelledby="dashTab-sens" tabindex="0"${activeDashboardTab === 'sens' ? '' : ' hidden'}>
      <h3 class="panel-title">Sensitivity starting points</h3>
      <p class="muted">Suggested starting points, not specific pro players' settings. Adjust to your own aim.</p>
      ${specGrid([
        ['Horizontal / base sens', cp.horizontalSens],
        ['Vertical / ADS multiplier', cp.verticalSens],
        ['Aim assist / input mode', cp.aimAssistType],
      ])}
      <div class="button-row">
        <button type="button" class="btn" onclick="window.copySensValues('${game.id}')">${icon('copy')}Copy sens values</button>
      </div>
    </div>

    <div id="feedbackSlot">${feedbackBlockHtml(game, activeDashboardTab, dashboardTabLabel(activeDashboardTab))}</div>
  `;
  initFeedbackBlock(dashboard);

  // Draw the EQ curve onto the canvas if on Audio tab
  if (activeDashboardTab === 'audio') {
    requestAnimationFrame(() => drawEqCurve(document.getElementById('eqCanvas'), ap.bands));
  }
}

// ============================================================================
// Gear directory, software guide and audio setup wizard
// ============================================================================
function renderMasterAccessories(cat = 'all') {
  const grid = document.getElementById('accessoriesGrid');
  if (!grid) return;

  const filtered = ACCESSORIES_CATALOG.filter((item) => cat === 'all' || item.category === cat);
  grid.innerHTML = filtered.map((item) => gearCardHtml(item)).join('');
}

function renderSoftwareGuide() {
  const container = document.getElementById('softwareGrid');
  if (!container) return;

  // steps / troubleshooting are trusted static markup from gameData.js (they contain <strong>/<code>)
  container.innerHTML = SOFTWARE_GUIDE.map(
    (tool) => `
    <article class="card software-card">
      <div class="software-head">
        <span class="software-icon">${icon(tool.icon)}</span>
        <div>
          <h3 class="feature-title">${escapeHtml(tool.name)}</h3>
          <p class="muted small">${escapeHtml(tool.category)}</p>
        </div>
        <span class="tag push-right">${escapeHtml(tool.price)}</span>
      </div>

      <p class="muted small">${escapeHtml(tool.description)}</p>
      <p class="small muted">${escapeHtml(tool.whyNeedIt)}</p>

      <h4 class="feature-title">Setup</h4>
      <ol class="step-list">
        ${tool.steps.map((s, i) => `<li>${stepDie(i)}<span>${s}</span></li>`).join('')}
      </ol>

      ${
        tool.troubleshooting && tool.troubleshooting.length > 0
          ? `
        <div class="callout is-warn">
          <strong class="ink">If it doesn't work</strong>
          <ul class="tips-list">
            ${tool.troubleshooting.map((t) => `<li>${t}</li>`).join('')}
          </ul>
        </div>`
          : ''
      }

      <div class="button-row software-actions">
        <a href="${sanitizeUrl(tool.downloadUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">
          ${icon('download')}Official download (${escapeHtml(tool.version)})<span class="sr-only"> (opens in a new tab)</span>
        </a>
        ${
          tool.id === 'equalizer-apo' || tool.id === 'peace-gui'
            ? `<button type="button" class="btn btn-sm" onclick="window.downloadSetupGuideTxt()">${icon('download')}Setup guide (.txt)</button>`
            : ''
        }
        <a href="${sanitizeUrl(tool.officialSite)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">
          Docs<span class="sr-only"> for ${escapeHtml(tool.name)} (opens in a new tab)</span>${icon('external-link')}
        </a>
      </div>
    </article>
  `
  ).join('');
}

function renderAudioSetupWizard() {
  const selectorGrid = document.getElementById('audioSetupSelectorGrid');
  const detailBox = document.getElementById('audioSetupDetailBox');
  if (!selectorGrid || !detailBox) return;

  selectorGrid.innerHTML = AUDIO_SETUPS.map((s) => {
    const active = activeAudioSetupId === s.id;
    return `
    <button type="button" class="setup-option${active ? ' active' : ''}" aria-pressed="${active}" onclick="window.selectAudioSetup('${s.id}')">
      ${icon(s.icon)}
      <span class="muted small">${escapeHtml(s.category)}</span>
      <span class="setup-option-title">${escapeHtml(s.shortTitle)}</span>
      <span class="muted small">${escapeHtml(s.badge)}</span>
    </button>`;
  }).join('');

  const setup = AUDIO_SETUPS.find((s) => s.id === activeAudioSetupId) || AUDIO_SETUPS[0];

  // steps / windowsSettings are trusted static markup from gameData.js
  detailBox.innerHTML = `
    <div class="setup-detail-head">
      <span class="software-icon">${icon(setup.icon)}</span>
      <div>
        <h3 class="panel-title">${escapeHtml(setup.title)}</h3>
        <p class="muted small">Typical gear: ${escapeHtml(setup.examples)}</p>
      </div>
      <span class="tag push-right">${escapeHtml(setup.badge)}</span>
    </div>

    ${specGrid([
      ['Equalizer APO target device', setup.configuratorCheck],
      ['Required install mode', setup.installMode],
      ['Recommended software', setup.softwareRecommendation],
    ])}

    <div class="setup-columns">
      <div>
        <h4 class="feature-title">Installation steps</h4>
        <ol class="step-list">
          ${setup.steps.map((st, i) => `<li>${stepDie(i)}<span>${st}</span></li>`).join('')}
        </ol>
      </div>
      <div>
        <h4 class="feature-title">Windows sound settings (mmsys.cpl)</h4>
        <ul class="tips-list">
          ${setup.windowsSettings.map((ws) => `<li>${ws}</li>`).join('')}
        </ul>
      </div>
    </div>

    <div class="callout is-warn">
      <strong class="ink">Common hardware trap and fix:</strong> <span class="muted">${escapeHtml(setup.pitfalls)}</span>
    </div>

    <div class="button-row">
      <button type="button" class="btn btn-primary btn-sm" onclick="window.downloadAudioSetupCheatSheet('${setup.id}')">${icon('download')}Download ${escapeHtml(setup.shortTitle)} guide (.txt)</button>
      <button type="button" class="btn btn-sm" onclick="window.copyAudioSetupChecklist('${setup.id}')">${icon('copy')}Copy setup checklist</button>
      <a href="#softwareSection" class="btn btn-ghost btn-sm">View software downloads</a>
    </div>
  `;
}

// ============================================================================
// Global Window Handlers
// ============================================================================
window.selectGame = function (gameId, { scroll = true, pushUrl = true } = {}) {
  if (!findGame(gameId)) return;
  selectedGameId = gameId;
  if (pushUrl && typeof window !== 'undefined' && window.history?.pushState) {
    const url = new URL(window.location.href);
    if (url.searchParams.get('game') !== gameId) {
      url.searchParams.set('game', gameId);
      window.history.pushState({ gameId }, '', url.toString());
    }
  }
  renderGameChips();
  renderHeroEq();
  renderGameDashboard();
  syncDiagnosticsToGame();
  document.querySelectorAll('.game-card').forEach((card) => {
    card.classList.toggle('is-selected', card.querySelector('.game-card-link')?.getAttribute('onclick')?.includes(`'${gameId}'`) || false);
  });
  if (scroll) {
    const dashEl = document.getElementById('gameDashboardSection');
    if (dashEl) dashEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // Move keyboard focus to the newly opened profile so screen reader users land on it
    document.getElementById('dashboardGameTitle')?.focus({ preventScroll: true });
  }
};

// Kept for legacy chip markup / deep links; chips now wrap instead of scrolling
window.scrollGameChips = function (offset) {
  document.getElementById('gameChipsRow')?.scrollBy({ left: offset, behavior: 'smooth' });
};

window.selectGameChip = function (chipId) {
  if (chipId === 'all') {
    const input = document.getElementById('gameSearchInput');
    if (input) input.value = '';
    renderGamesCatalog('');
    const catalogEl = document.getElementById('gamesCatalogSection');
    if (catalogEl) catalogEl.scrollIntoView({ behavior: 'smooth' });
  } else {
    window.selectGame(chipId);
  }
};

// Switch tabs in place (no re-render) so keyboard focus stays on the tab
window.switchDashboardTab = function (tabName) {
  if (!DASHBOARD_TABS.some((t) => t.id === tabName)) return;
  activeDashboardTab = tabName;
  DASHBOARD_TABS.forEach((t) => {
    const btn = document.getElementById(`dashTab-${t.id}`);
    const panel = document.getElementById(t.panel);
    const active = t.id === tabName;
    if (btn) {
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
    }
    if (panel) panel.hidden = !active;
  });
  renderFeedbackSlot();
  if (tabName === 'audio') {
    requestAnimationFrame(() => drawEqCurve(document.getElementById('eqCanvas'), currentGame().audioProfile.bands));
  }
};

window.downloadApoTxtConfig = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  const content = `# ==============================================================================
# Dangling Dice Gaming Lab™ — Equalizer APO Native Configuration
# Game: ${game.title}
# Profile: ${game.audioProfile.profileName}
# Target Mix: ${game.audioProfile.targetMix}
# Status: untested starting point. Adjust by ear for your headphones.
#
# QUICK INSTALLATION:
# Option 1: Open C:\\Program Files\\EqualizerAPO\\config\\config.txt in Notepad,
#           paste lines below, and press Ctrl+S. (Updates in real-time!)
# Option 2: Place this file in C:\\Program Files\\EqualizerAPO\\config\\
#           and add this line to your config.txt:
#           Include: ${fileSlug(game.shortName)}_eq.txt
# ==============================================================================

${apoConfigText(game.audioProfile.bands)}
`;
  downloadTextFile(`${fileSlug(game.shortName)}_eq.txt`, content);
};

window.copyApoTxtConfig = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  const content = `# Dangling Dice — ${game.shortName} footstep EQ (untested starting point)
${apoConfigText(game.audioProfile.bands)}`;
  copyToClipboard(content, `Copied Equalizer APO config text for ${game.shortName}`);
};

window.downloadSetupGuideTxt = function () {
  const guideContent = `==============================================================================
DANGLING DICE GAMING LAB™ — EQUALIZER APO & PEACE GUI SETUP CHEAT SHEET
Website: https://games.dangling-dice-studios.com/
Discord: https://discord.gg/uFYMQahNZz
==============================================================================

WHAT IS EQUALIZER APO?
----------------------
Equalizer APO is a free, open-source system-wide equalizer for Windows.
It adds very little delay or CPU load.

WHAT IS PEACE GUI?
------------------
Peace is the graphical slider interface and preset manager for Equalizer APO.
Equalizer APO runs purely as a background text engine; Peace provides visual
equalizer sliders, instant hotkeys, and 1-click preset importing.

------------------------------------------------------------------------------
STEP-BY-STEP INSTALLATION GUIDE (WINDOWS 10 / 11)
------------------------------------------------------------------------------
STEP 1: INSTALL EQUALIZER APO
  1. Download EqualizerAPO64 from https://sourceforge.net/projects/equalizerapo/
  2. Run the installer.
  3. During setup, the "Configurator" window opens. Click the "Playback devices" tab.
  4. Check the box ONLY for your active output device (e.g. Headphones or USB DAC).
  5. Click OK.
  6. CRITICAL: Restart your computer when prompted. The Windows audio filter
     driver requires a reboot to hook into your sound card.

STEP 2: INSTALL PEACE GUI
  1. Download PeaceSetup.exe from https://sourceforge.net/projects/peace-equalizer-apo-extension/
  2. Run PeaceSetup.exe and click "Install".
  3. Choose "Start with Peace" and select the standard 10-band interface.

STEP 3: HOW TO USE THE .TXT OR .PEACE FILES
  METHOD A (Peace GUI - Easiest):
    1. On https://games.dangling-dice-studios.com/, click "Download .peace" for your game.
    2. In Peace GUI, click the "Import" button (bottom right).
    3. Select your downloaded .peace (or .txt) file.
    4. The 10 frequency sliders will immediately load. Click "Save".

  METHOD B (Native Equalizer APO without Peace):
    1. On our website, click "Download .txt" for your game (e.g. warzone_eq.txt).
    2. Move the file to:
       C:\\Program Files\\EqualizerAPO\\config\\
    3. Open "config.txt" in Notepad from that same folder.
    4. Add this single line to the bottom:
       Include: warzone_eq.txt
    5. Press Ctrl + S. The change applies straight away.

------------------------------------------------------------------------------
TROUBLESHOOTING & COMMON FIXES
------------------------------------------------------------------------------
PROBLEM: "I don't hear any difference when moving sliders in Peace."
FIX:
  1. Open C:\\Program Files\\EqualizerAPO\\Configurator.exe as Administrator.
  2. Click on your active headphone device.
  3. Check "Troubleshooting options".
  4. Change "Install as" from "SFX/EFX" to "Install as LFX/GFX".
  5. Click OK and restart your PC or the Windows Audio service.

PROBLEM: "My volume is clipping or distorting when firing weapons."
FIX:
  Set the "Preamp" slider at least as low as the biggest boost in the
  profile (our files do this for you) so boosted bands can't clip.

Need help or want custom EQ for your specific headset?
Join our Discord: https://discord.gg/uFYMQahNZz
==============================================================================
`;
  downloadTextFile('EQUALIZER_APO_SETUP_GUIDE.txt', guideContent);
};

window.downloadPeaceConfig = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  downloadTextFile(`${fileSlug(game.shortName)}_peace_eq.peace`, apoConfigText(game.audioProfile.bands));
};

window.copySonarValues = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  copyToClipboard(sonarValues(game.audioProfile.bands).join('\n'), 'Copied SteelSeries Sonar parametric values');
};

window.copyDolbyValues = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  copyToClipboard(dolbyApproxValues(game.audioProfile.bands), 'Copied approximate Dolby Access EQ values');
};

window.copyDs4Config = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  copyToClipboard(game.controllerProfile.ds4xmlSnippet, 'Copied DS4Windows XML snippet');
};

window.copyControllerValues = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  const p = game.controllerProfile;
  const txt = `Curve: ${p.curveType}\nLeft Min Deadzone: ${p.leftStickDeadzoneMin}\nRight Min Deadzone: ${p.rightStickDeadzoneMin}\nTriggers: ${p.leftTriggerDeadzone}\nSens: ${p.horizontalSens}`;
  copyToClipboard(txt, 'Copied deadzone and controller tuning specs');
};

window.downloadGameConfigFile = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  downloadTextFile(game.configProfile.fileName, game.configProfile.fileContent);
};

window.copyConfigFileContent = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  copyToClipboard(game.configProfile.fileContent, `Copied ${game.configProfile.fileName} contents`);
};

window.copyTargetFilePath = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  copyToClipboard(game.configProfile.targetPath, `Copied target path for ${game.shortName}`);
};

window.copySensValues = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  const p = game.controllerProfile;
  copyToClipboard(`Horizontal Sens: ${p.horizontalSens}\nVertical Sens: ${p.verticalSens}\nMode: ${p.aimAssistType}`, 'Copied sensitivity specs');
};

// Plain-text console guide shared by the copy and download actions
function buildConsoleGuide(game) {
  const cp = game.controllerProfile;
  return `================================================================================\n` +
    `DANGLING DICE GAMING LAB™ — CONSOLE SETUP QUICK-GUIDE (PS5 & XBOX)\n` +
    `Game: ${game.title}\n` +
    `Target In-Game Audio Mix: ${game.audioProfile.targetMix}\n` +
    `Website: https://games.dangling-dice-studios.com/\n` +
    `================================================================================\n\n` +
    `[PLAYSTATION 5] TEMPEST 3D NATIVE 5-BAND EQ\n` +
    `Location: Settings > Sound > Audio Output > Headphone Equalizer > Custom\n` +
    `  • 100 Hz:  -3 dB (less low-end rumble)\n` +
    `  • 400 Hz:  -1 dB (slightly less boxy)\n` +
    `  • 1 kHz:    0 dB (unchanged)\n` +
    `  • 4 kHz:   +6 dB (upper mids, where much footstep detail sits)\n` +
    `  • 10 kHz:  -3 dB (softens harsh treble)\n\n` +
    `[XBOX] SERIES X|S & ONE (DOLBY ACCESS)\n` +
    `Location: Xbox Store > Dolby Access app\n` +
    `  • Approximate values (if your Dolby Access version has a custom EQ): ${dolbyApproxValues(game.audioProfile.bands)}\n\n` +
    `[CONTROLLER] CONSOLE IN-GAME CONTROLLER SETTINGS\n` +
    `  • Response Curve: ${cp.curveType}\n` +
    `  • Left Stick Deadzone: ${cp.leftStickDeadzoneMin}\n` +
    `  • Right Stick Deadzone: ${cp.rightStickDeadzoneMin}\n` +
    `  • Max Deadzone: ${cp.stickDeadzoneMax}\n` +
    `  • Sensitivity: Look (${cp.horizontalSens}) / ADS (${cp.verticalSens})\n` +
    `  • Aim Assist Mode: ${cp.aimAssistType}\n\n` +
    `[GRAPHICS] CONSOLE GRAPHICS & FPS TIPS:\n` +
    `  • Turn OFF Motion Blur & Depth of Field in game settings.\n` +
    `  • Enable 120Hz / Performance Mode in console display settings.\n` +
    `  • Set Field of View (FOV) to 105 - 115 if supported.`;
}

window.copyConsoleCheatSheet = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  copyToClipboard(buildConsoleGuide(game), `Copied PS5 & Xbox console cheat sheet for ${game.shortName}`);
};

window.downloadConsoleGuideTxt = function (gameId) {
  const game = findGame(gameId);
  if (!game) return;
  const filename = `${game.shortName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_console_setup.txt`;
  downloadTextFile(filename, buildConsoleGuide(game));
};

// Audio Setup Wizard Handlers
window.selectAudioSetup = function (setupId) {
  activeAudioSetupId = setupId;
  renderAudioSetupWizard();
  // Re-rendering replaced the pressed button; keep keyboard focus on the new one
  document.querySelector('#audioSetupSelectorGrid .setup-option.active')?.focus();
};

window.downloadAudioSetupCheatSheet = function (setupId) {
  const setup = AUDIO_SETUPS.find((s) => s.id === setupId) || AUDIO_SETUPS[0];
  const content = `==============================================================================
DANGLING DICE GAMING LAB™ — AUDIO HARDWARE SETUP GUIDE
Hardware Configuration: ${setup.title}
Compatibility: ${setup.badge}
Website: https://games.dangling-dice-studios.com/
Discord: https://discord.gg/uFYMQahNZz
==============================================================================

CONNECTED HARDWARE EXAMPLES:
${setup.examples}

WINDOWS PLAYBACK DEVICE:
${setup.windowsDeviceName}

EQUALIZER APO CONFIGURATOR INSTRUCTIONS:
- Target Device to Check: ${setup.configuratorCheck}
- Install Mode: ${setup.installMode}

RECOMMENDED SOFTWARE STACK:
${setup.softwareRecommendation}

STEP-BY-STEP SETUP INSTRUCTIONS:
${setup.steps.map((st, i) => `${i + 1}. ${st.replace(/<[^>]+>/g, '')}`).join('\n')}

WINDOWS SOUND CONTROL PANEL SETTINGS (mmsys.cpl):
${setup.windowsSettings.map((ws) => `- ${ws.replace(/<[^>]+>/g, '')}`).join('\n')}

CRITICAL PITFALL & HARDWARE TRAP:
${setup.pitfalls}

==============================================================================
`;
  downloadTextFile(`AUDIO_SETUP_${setup.id.toUpperCase().replace(/-/g, '_')}.txt`, content);
};

window.copyAudioSetupChecklist = function (setupId) {
  const setup = AUDIO_SETUPS.find((s) => s.id === setupId) || AUDIO_SETUPS[0];
  const text = `Setup: ${setup.title}\n` +
    `Target: ${setup.configuratorCheck}\n` +
    `Mode: ${setup.installMode}\n` +
    `Pitfall: ${setup.pitfalls}`;
  copyToClipboard(text, `Copied setup checklist for ${setup.shortTitle}`);
};

// ============================================================================
// Search input, combobox keyboard handling
// ============================================================================
const searchInput = document.getElementById('gameSearchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');

function updateDropdownFocus(items) {
  items.forEach((item, idx) => {
    const focused = idx === focusedDropdownIndex;
    item.classList.toggle('focused', focused);
    item.setAttribute('aria-selected', String(focused));
    if (focused) {
      item.scrollIntoView({ block: 'nearest' });
      searchInput?.setAttribute('aria-activedescendant', item.id);
    }
  });
}

if (searchInput) {
  searchInput.addEventListener('input', (e) => {
    const val = e.target.value;
    if (clearSearchBtn) clearSearchBtn.style.display = val ? 'inline-flex' : 'none';
    renderSearchDropdown(val);
    renderGamesCatalog(val);
  });

  searchInput.addEventListener('keydown', (e) => {
    const dropdown = document.getElementById('searchResultsDropdown');
    const isDropdownOpen = dropdown && dropdown.style.display !== 'none';
    const items = dropdown ? dropdown.querySelectorAll('.search-option') : [];

    if (e.key === 'ArrowDown' && isDropdownOpen) {
      e.preventDefault();
      if (items.length > 0) {
        focusedDropdownIndex = (focusedDropdownIndex + 1) % items.length;
        updateDropdownFocus(items);
      }
    } else if (e.key === 'ArrowUp' && isDropdownOpen) {
      e.preventDefault();
      if (items.length > 0) {
        focusedDropdownIndex = (focusedDropdownIndex - 1 + items.length) % items.length;
        updateDropdownFocus(items);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isDropdownOpen && items.length > 0) {
        const target = items[focusedDropdownIndex >= 0 ? focusedDropdownIndex : 0];
        const gameId = target?.getAttribute('data-game-id');
        if (gameId) window.selectGameFromSearch(gameId);
      } else {
        const val = searchInput.value.trim();
        const firstMatch = GAMES_CATALOG.find((g) => matchesGameQuery(g, val));
        if (firstMatch) window.selectGameFromSearch(firstMatch.id);
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  });

  searchInput.addEventListener('focus', () => {
    if (searchInput.value.trim()) {
      renderSearchDropdown(searchInput.value);
    }
  });
}

if (clearSearchBtn) {
  clearSearchBtn.addEventListener('click', () => {
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }
    clearSearchBtn.style.display = 'none';
    renderSearchDropdown('');
    renderGamesCatalog('');
  });
}

// Close search dropdown when clicking outside
document.addEventListener('click', (e) => {
  const searchContainer = document.querySelector('.search');
  if (searchContainer && !searchContainer.contains(e.target)) {
    setDropdownOpen(false);
  }
});

// Gear Filter Pills Listener
const gearPills = document.querySelectorAll('.gear-filter-pill');
gearPills.forEach((pill) => {
  pill.addEventListener('click', () => {
    gearPills.forEach((p) => {
      p.classList.remove('active');
      p.setAttribute('aria-pressed', 'false');
    });
    pill.classList.add('active');
    pill.setAttribute('aria-pressed', 'true');
    activeGearCategory = pill.getAttribute('data-cat') || 'all';
    renderMasterAccessories(activeGearCategory);
  });
});

// Hero preview download uses whichever game is selected
document.getElementById('heroEqDownloadBtn')?.addEventListener('click', () => window.downloadApoTxtConfig(selectedGameId));

// Dashboard tabs: arrow keys / Home / End (delegated, survives re-renders)
initTabKeyboard(document.getElementById('gameDashboardSection'));

// ============================================================================
// Hardware & EQ Diagnostics (Gamepad API stick drift + Web Audio biquad A/B)
// ============================================================================
const diagState = {
  gamepadIndex: null,
  pollRaf: 0,
  left: { x: 0, y: 0 },
  right: { x: 0, y: 0 },
  measuringDrift: false,
  driftEndAt: 0,
  leftRestSamples: [],
  rightRestSamples: [],
  leftRestResult: null,
  rightRestResult: null,
  circularityActive: false,
  leftCircSamples: [],
  rightCircSamples: [],
  eqPlayer: null,
  eqPlaying: false,
  eqActive: true,
  eqSignal: 'footstep',
};

function drawStickPlot(canvas, pos, restResult, circSamples) {
  if (!canvas) return;
  const styles = getComputedStyle(document.documentElement);
  const token = (name) => styles.getPropertyValue(name).trim();
  const accent = token('--dds-accent');
  const grid = token('--dds-border-color');
  const axis = token('--dds-border-control');
  const ink = token('--dds-ink');
  const muted = token('--dds-ink-muted');

  const size = canvas.clientWidth || canvas.width || 180;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 12;

  // Outer unit circle & 50% guide ring
  ctx.lineWidth = 1;
  ctx.strokeStyle = axis;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = grid;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair axes
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx, cy + radius);
  ctx.stroke();

  // Recommended deadzone ring (after resting drift test)
  if (restResult && restResult.recommendedDeadzone > 0) {
    const dzR = Math.min(1, restResult.recommendedDeadzone) * radius;
    ctx.beginPath();
    ctx.arc(cx, cy, dzR, 0, Math.PI * 2);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Circularity trace dots
  if (circSamples.length > 0) {
    ctx.fillStyle = muted;
    ctx.globalAlpha = 0.65;
    for (let i = 0; i < circSamples.length; i++) {
      const s = circSamples[i];
      const sx = cx + Math.max(-1.05, Math.min(1.05, s.x)) * radius;
      const sy = cy + Math.max(-1.05, Math.min(1.05, s.y)) * radius;
      ctx.fillRect(sx - 1, sy - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Current stick vector & dot
  const px = cx + Math.max(-1.05, Math.min(1.05, pos.x)) * radius;
  const py = cy + Math.max(-1.05, Math.min(1.05, pos.y)) * radius;

  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(px, py);
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(px, py, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawStickCanvases() {
  drawStickPlot(
    document.getElementById('leftStickCanvas'),
    diagState.left,
    diagState.leftRestResult,
    diagState.leftCircSamples
  );
  drawStickPlot(
    document.getElementById('rightStickCanvas'),
    diagState.right,
    diagState.rightRestResult,
    diagState.rightCircSamples
  );
}

function updateDriftComparisonUi() {
  const compareEl = document.getElementById('driftGameCompare');
  if (!compareEl) return;
  const game = currentGame();
  const cp = game.controllerProfile;
  if (!diagState.leftRestResult && !diagState.rightRestResult) {
    compareEl.textContent = `Release both sticks and run the 3-second resting test to compare your measured drift against ${game.shortName}'s inner deadzone (${cp.rightStickDeadzoneMin}).`;
    return;
  }
  const rightDz = diagState.rightRestResult ? diagState.rightRestResult.recommendedDeadzone : 0.02;
  const leftDz = diagState.leftRestResult ? diagState.leftRestResult.recommendedDeadzone : 0.02;
  const rightMsg = compareDeadzoneToGame(rightDz, cp.rightStickDeadzoneMin);
  const leftMsg = compareDeadzoneToGame(leftDz, cp.leftStickDeadzoneMin);
  compareEl.textContent = `${game.shortName} — Right stick: ${rightMsg} Left stick: ${leftMsg}`;
}

function syncDiagnosticsToGame() {
  const game = currentGame();
  const ap = game.audioProfile;
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  set('eqTesterGameName', game.title);
  set('eqTesterProfileName', ap.profileName);

  const resp = computeCompositeResponse(ap.bands);
  set('eqPeakBoostReadout', `${resp.maxBoostBand.freq} (${formatGain(resp.maxBoostBand.gain)})`);
  set('eqDeepestCutReadout', `${resp.maxCutBand.freq} (${formatGain(resp.maxCutBand.gain)})`);
  set('eqPreampReadout', `${resp.preampDb.toFixed(1)} dB`);

  if (diagState.eqPlayer) {
    diagState.eqPlayer.setBands(ap.bands);
  }
  updateDriftComparisonUi();
}

function setGamepadConnectedUi(gamepad) {
  const tag = document.getElementById('gamepadStatusTag');
  const nameEl = document.getElementById('gamepadNameText');
  const measureBtn = document.getElementById('measureDriftBtn');
  const circBtn = document.getElementById('circularityToggleBtn');
  const resetBtn = document.getElementById('resetDriftBtn');
  const connected = Boolean(gamepad);

  if (tag) tag.textContent = connected ? 'Connected' : 'No controller';
  if (nameEl) {
    nameEl.textContent = connected
      ? `${gamepad.id} (${gamepad.axes.length} axes)`
      : 'Plug in a controller (USB or Bluetooth) and press any button to wake the browser Gamepad API.';
  }
  if (measureBtn) measureBtn.disabled = !connected;
  if (circBtn) circBtn.disabled = !connected;
  if (resetBtn) resetBtn.disabled = !connected;
}

function pollGamepadFrame() {
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
  const pad = pads.find((p) => p.index === diagState.gamepadIndex) || pads[0] || null;
  if (!pad) {
    diagState.gamepadIndex = null;
    diagState.pollRaf = 0;
    setGamepadConnectedUi(null);
    return;
  }

  diagState.gamepadIndex = pad.index;
  const lx = Number(pad.axes[0]) || 0;
  const ly = Number(pad.axes[1]) || 0;
  const rx = Number(pad.axes[2]) || 0;
  const ry = Number(pad.axes[3]) || 0;
  diagState.left = { x: lx, y: ly };
  diagState.right = { x: rx, y: ry };

  const leftCoords = document.getElementById('leftStickCoords');
  const rightCoords = document.getElementById('rightStickCoords');
  if (leftCoords) leftCoords.textContent = `${lx.toFixed(3)}, ${ly.toFixed(3)}`;
  if (rightCoords) rightCoords.textContent = `${rx.toFixed(3)}, ${ry.toFixed(3)}`;

  // 3-second resting drift capture
  if (diagState.measuringDrift) {
    diagState.leftRestSamples.push({ x: lx, y: ly });
    diagState.rightRestSamples.push({ x: rx, y: ry });
    const remainingMs = diagState.driftEndAt - performance.now();
    const btn = document.getElementById('measureDriftBtn');
    if (remainingMs <= 0) {
      diagState.measuringDrift = false;
      diagState.leftRestResult = analyzeRestingSamples(diagState.leftRestSamples);
      diagState.rightRestResult = analyzeRestingSamples(diagState.rightRestSamples);
      if (btn) btn.textContent = 'Measure resting drift (3s)';
      const fmt = (r) => `${(r.peakRadial * 100).toFixed(1)}% · DZ ${r.recommendedDeadzone.toFixed(2)} (${r.severity})`;
      const leftOut = document.getElementById('leftDriftReadout');
      const rightOut = document.getElementById('rightDriftReadout');
      if (leftOut) leftOut.textContent = fmt(diagState.leftRestResult);
      if (rightOut) rightOut.textContent = fmt(diagState.rightRestResult);
      updateDriftComparisonUi();
    } else if (btn) {
      btn.textContent = `Hands off sticks… ${(remainingMs / 1000).toFixed(1)}s`;
    }
  }

  // Outer-ring circularity trace
  if (diagState.circularityActive) {
    if (Math.hypot(lx, ly) > 0.7 && diagState.leftCircSamples.length < 1800) {
      diagState.leftCircSamples.push({ x: lx, y: ly });
    }
    if (Math.hypot(rx, ry) > 0.7 && diagState.rightCircSamples.length < 1800) {
      diagState.rightCircSamples.push({ x: rx, y: ry });
    }
    const leftC = analyzeCircularitySamples(diagState.leftCircSamples);
    const rightC = analyzeCircularitySamples(diagState.rightCircSamples);
    const circOut = document.getElementById('circularityReadout');
    if (circOut) {
      const lTxt = leftC.coveragePct > 0 ? `L ${leftC.avgErrorPct.toFixed(1)}% (${leftC.coveragePct}%)` : 'L —';
      const rTxt = rightC.coveragePct > 0 ? `R ${rightC.avgErrorPct.toFixed(1)}% (${rightC.coveragePct}%)` : 'R —';
      circOut.textContent = `${lTxt} · ${rTxt}`;
    }
  }

  drawStickCanvases();
  diagState.pollRaf = requestAnimationFrame(pollGamepadFrame);
}

function startGamepadPolling(pad) {
  if (!pad) return;
  diagState.gamepadIndex = pad.index;
  setGamepadConnectedUi(pad);
  if (!diagState.pollRaf) {
    diagState.pollRaf = requestAnimationFrame(pollGamepadFrame);
  }
}

function updateEqTesterUi() {
  const playBtn = document.getElementById('eqPlayToggleBtn');
  const bypassBtn = document.getElementById('eqBypassToggleBtn');
  const stateTag = document.getElementById('eqTesterStateTag');
  const footstepBtn = document.getElementById('eqSignalFootstepBtn');
  const pinkBtn = document.getElementById('eqSignalPinkBtn');

  if (playBtn) {
    playBtn.setAttribute('aria-pressed', String(diagState.eqPlaying));
    playBtn.innerHTML = `${icon('headphones')}${diagState.eqPlaying ? 'Stop test signal' : 'Play test signal'}`;
  }
  if (bypassBtn) {
    bypassBtn.setAttribute('aria-pressed', String(diagState.eqActive));
    bypassBtn.classList.toggle('active', diagState.eqActive);
    bypassBtn.textContent = diagState.eqActive ? 'EQ active' : 'Flat bypass';
  }
  if (stateTag) {
    stateTag.textContent = !diagState.eqPlaying ? 'Stopped' : diagState.eqActive ? 'EQ active' : 'Flat bypass';
  }
  if (footstepBtn) {
    const active = diagState.eqSignal === 'footstep';
    footstepBtn.classList.toggle('active', active);
    footstepBtn.setAttribute('aria-pressed', String(active));
  }
  if (pinkBtn) {
    const active = diagState.eqSignal === 'pink';
    pinkBtn.classList.toggle('active', active);
    pinkBtn.setAttribute('aria-pressed', String(active));
  }
}

function initDiagnosticsSection() {
  drawStickCanvases();
  syncDiagnosticsToGame();
  updateEqTesterUi();

  window.addEventListener('gamepadconnected', (e) => startGamepadPolling(e.gamepad));
  window.addEventListener('gamepaddisconnected', () => {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    if (pads.length > 0) {
      startGamepadPolling(pads[0]);
    } else {
      cancelAnimationFrame(diagState.pollRaf);
      diagState.pollRaf = 0;
      diagState.gamepadIndex = null;
      setGamepadConnectedUi(null);
    }
  });

  // Pick up an already-connected gamepad if the browser exposes it
  const initialPads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
  if (initialPads.length > 0) startGamepadPolling(initialPads[0]);

  document.getElementById('measureDriftBtn')?.addEventListener('click', () => {
    if (diagState.measuringDrift) return;
    diagState.leftRestSamples = [];
    diagState.rightRestSamples = [];
    diagState.measuringDrift = true;
    diagState.driftEndAt = performance.now() + 3000;
  });

  document.getElementById('circularityToggleBtn')?.addEventListener('click', (e) => {
    diagState.circularityActive = !diagState.circularityActive;
    const btn = e.currentTarget;
    btn.classList.toggle('active', diagState.circularityActive);
    btn.setAttribute('aria-pressed', String(diagState.circularityActive));
    btn.textContent = diagState.circularityActive ? 'Stop circularity trace' : 'Circularity trace';
  });

  document.getElementById('resetDriftBtn')?.addEventListener('click', () => {
    diagState.measuringDrift = false;
    diagState.circularityActive = false;
    diagState.leftRestSamples = [];
    diagState.rightRestSamples = [];
    diagState.leftRestResult = null;
    diagState.rightRestResult = null;
    diagState.leftCircSamples = [];
    diagState.rightCircSamples = [];
    const circBtn = document.getElementById('circularityToggleBtn');
    if (circBtn) {
      circBtn.classList.remove('active');
      circBtn.setAttribute('aria-pressed', 'false');
      circBtn.textContent = 'Circularity trace';
    }
    const leftOut = document.getElementById('leftDriftReadout');
    const rightOut = document.getElementById('rightDriftReadout');
    const circOut = document.getElementById('circularityReadout');
    if (leftOut) leftOut.textContent = '—';
    if (rightOut) rightOut.textContent = '—';
    if (circOut) circOut.textContent = '—';
    updateDriftComparisonUi();
    drawStickCanvases();
  });

  document.getElementById('eqPlayToggleBtn')?.addEventListener('click', async () => {
    try {
      if (!diagState.eqPlayer) {
        diagState.eqPlayer = createEqPreviewPlayer();
      }
      if (diagState.eqPlaying) {
        diagState.eqPlayer.stop();
        diagState.eqPlaying = false;
      } else {
        diagState.eqPlayer.setEqActive(diagState.eqActive);
        await diagState.eqPlayer.start(currentGame().audioProfile.bands, diagState.eqSignal);
        diagState.eqPlaying = true;
      }
      updateEqTesterUi();
    } catch (err) {
      showToast('Web Audio playback is unavailable in this browser.', 'error');
    }
  });

  document.getElementById('eqBypassToggleBtn')?.addEventListener('click', () => {
    diagState.eqActive = !diagState.eqActive;
    if (diagState.eqPlayer) {
      diagState.eqPlayer.setEqActive(diagState.eqActive);
    }
    updateEqTesterUi();
  });

  const setSignalMode = (mode) => {
    diagState.eqSignal = mode;
    if (diagState.eqPlayer && diagState.eqPlaying) {
      diagState.eqPlayer.setSignalMode(mode);
    }
    updateEqTesterUi();
  };
  document.getElementById('eqSignalFootstepBtn')?.addEventListener('click', () => setSignalMode('footstep'));
  document.getElementById('eqSignalPinkBtn')?.addEventListener('click', () => setSignalMode('pink'));
}

// App Startup
document.addEventListener('DOMContentLoaded', () => {
  const urlGame = new URLSearchParams(window.location.search).get('game');
  if (urlGame && findGame(urlGame)) {
    selectedGameId = urlGame;
  }

  renderGameChips();
  renderHeroEq();
  renderGamesCatalog('');
  renderGameDashboard();
  initDiagnosticsSection();
  renderSoftwareGuide();
  renderAudioSetupWizard();
  renderMasterAccessories('all');

  window.addEventListener('popstate', () => {
    const nextGame = new URLSearchParams(window.location.search).get('game') || 'warzone';
    if (findGame(nextGame) && nextGame !== selectedGameId) {
      window.selectGame(nextGame, { scroll: false, pushUrl: false });
    }
  });

  let resizeFrame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(redrawCharts);
  });
});

// Shared ecosystem shell behavior + hidden staff command palette (Ctrl+K)
initStudioShell();
initStaffCommandPalette();
