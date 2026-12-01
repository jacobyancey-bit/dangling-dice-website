/**
 * Dangling Dice Studios — shared ecosystem navigation shell (56px sticky top bar).
 *
 * The markup is rendered at BUILD time into each app's index.html by scripts/build-shell.js
 * (between <!-- dds-shell:start --> and <!-- dds-shell:end -->), so navigation works without
 * JavaScript, is crawlable, and causes no layout shift. `npm test` fails if any page drifts.
 * initStudioShell() only adds behavior: the mobile menu, the "More" menu and keyboard handling.
 */
import { icon } from './icons.js';

const ROOT = 'https://dangling-dice-studios.com';

export const SHELL_SITES = {
  web: { name: 'Studio', icon: 'dice-5', url: `${ROOT}/`, cta: { label: 'Get the app', href: 'https://play.google.com/store/apps/details?id=com.danglingdicestudios.aicalculator&utm_source=website&utm_campaign=nav_cta', external: true } },
  beats: { name: 'Beats', icon: 'dice-2', url: 'https://beats.dangling-dice-studios.com/', cta: { label: 'Open sequencer', href: '#projectSequencerWorkspace' } },
  games: { name: 'Games', icon: 'dice-3', url: 'https://games.dangling-dice-studios.com/', cta: { label: 'Browse games', href: '/#gamesCatalogSection' } },
  dev: { name: 'Dev', icon: 'dice-4', url: 'https://dev.dangling-dice-studios.com/', cta: { label: 'Open sandboxes', href: '/#sandboxes' } },
};

// "Get the apps" points at the homepage app section from every site
export const SHELL_APPS_LINK = { label: 'Get the apps', href: `${ROOT}/#apps` };

// Secondary destinations in the "More" menu
export const SHELL_MORE_LINKS = [
  { label: 'Discord', href: 'https://discord.gg/uFYMQahNZz', icon: 'external-link', external: true },
  { label: 'YouTube', href: 'https://www.youtube.com/@danglingdicestudios', icon: 'external-link', external: true },
];

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * @param {keyof SHELL_SITES} site
 * @param {{ landmark?: boolean }} options
 *   landmark: render as the page <header> (apps migrated in Phase 3 that no longer ship legacy header CSS)
 * @returns {string} shell HTML
 */
export function renderShell(site, { landmark = false } = {}) {
  const current = SHELL_SITES[site];
  if (!current) throw new Error(`Unknown shell site "${site}"`);
  const brandHref = site === 'web' ? '/' : `${ROOT}/`;
  // On the root site, same-site links stay relative so they work on localhost and previews
  const hubHref = (key) => (key === site ? '/' : SHELL_SITES[key].url);
  const ext = (l) => (l.external ? ' target="_blank" rel="noopener noreferrer"' : '');

  // On the homepage the apps link is a same-page anchor
  const appsHref = site === 'web' ? '/#apps' : SHELL_APPS_LINK.href;
  const hubLinks =
    Object.entries(SHELL_SITES)
      .map(([key, s]) => `<a class="dds-shell-link" href="${esc(hubHref(key))}"${key === site ? ' aria-current="page"' : ''}>${esc(s.name)}</a>`)
      .join('') + `<a class="dds-shell-link" href="${esc(appsHref)}">${esc(SHELL_APPS_LINK.label)}</a>`;

  const moreItems = SHELL_MORE_LINKS.map(
    (l) => `<a class="dds-shell-menu-item" href="${esc(l.href)}"${ext(l)}>${icon(l.icon)}<span>${esc(l.label)}</span>${l.external ? '<span class="dds-sr-only"> (opens in a new tab)</span>' : ''}</a>`
  ).join('');

  const mobileHubs =
    Object.entries(SHELL_SITES)
      .map(([key, s]) => `<a class="dds-shell-menu-item" href="${esc(hubHref(key))}"${key === site ? ' aria-current="page"' : ''}><span>${esc(s.name)}</span></a>`)
      .join('') + `<a class="dds-shell-menu-item" href="${esc(appsHref)}"><span>${esc(SHELL_APPS_LINK.label)}</span></a>`;

  // Legacy app CSS styles bare `header` elements with !important rules, so unmigrated apps get a
  // <div>; migrated apps (landmark: true) get the real page <header> landmark.
  const tag = landmark ? 'header' : 'div';
  return `<${tag} class="dds-shell" data-dds-shell="${esc(site)}">
  <div class="dds-shell-inner">
    <a class="dds-shell-brand" href="${brandHref}">
      ${icon(current.icon || 'dice-5', { className: 'dds-shell-mark' })}
      <span class="dds-shell-name">Dangling Dice Studios</span>${site === 'web' ? '' : `<span class="dds-shell-sep" aria-hidden="true">/</span><span class="dds-shell-site">${esc(site)}</span>`}
    </a>
    <nav class="dds-shell-nav" aria-label="Studio subdomains">
      ${hubLinks}
      <div class="dds-shell-more">
        <button type="button" class="dds-shell-link dds-shell-more-btn" aria-expanded="false" aria-controls="ddsShellMoreMenu">More${icon('chevron-down')}</button>
        <div class="dds-shell-menu" id="ddsShellMoreMenu" hidden>${moreItems}</div>
      </div>
    </nav>
    <div class="dds-shell-actions">
      <span id="ddsShellStaffSlot" class="dds-shell-staff-slot"></span>
      <a class="dds-shell-cta" href="${esc(current.cta.href)}"${ext(current.cta)}>${esc(current.cta.label)}${current.cta.external ? '<span class="dds-sr-only">: Tutor Math Solver on Google Play (opens in a new tab)</span>' : ''}</a>
      <button type="button" class="dds-shell-icon-btn dds-shell-menu-btn" aria-expanded="false" aria-controls="ddsShellMobileMenu" aria-label="Open menu">${icon('menu')}</button>
    </div>
  </div>
  <div class="dds-shell-mobile" id="ddsShellMobileMenu" hidden>
    <nav aria-label="Studio subdomains (mobile)">${mobileHubs}</nav>
    <div class="dds-shell-mobile-divider"></div>
    ${moreItems}
  </div>
</${tag}>`;
}

/** Wires up the build-time shell: More menu, mobile menu, Escape / outside-click to close. */
export function initStudioShell() {
  if (typeof document === 'undefined') return;
  const shell = document.querySelector('.dds-shell');
  if (!shell || shell.dataset.ddsShellReady) return;
  shell.dataset.ddsShellReady = 'true';

  const pairs = [
    [shell.querySelector('.dds-shell-more-btn'), shell.querySelector('#ddsShellMoreMenu')],
    [shell.querySelector('.dds-shell-menu-btn'), shell.querySelector('#ddsShellMobileMenu')],
  ].filter(([btn, panel]) => btn && panel);

  const setOpen = (btn, panel, open) => {
    btn.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    if (btn.classList.contains('dds-shell-menu-btn')) btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  const closeAll = (except) => pairs.forEach(([b, p]) => b !== except && setOpen(b, p, false));

  for (const [btn, panel] of pairs) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = btn.getAttribute('aria-expanded') !== 'true';
      closeAll(btn);
      setOpen(btn, panel, open);
      if (open) panel.querySelector('a, button')?.focus();
    });
    panel.addEventListener('click', (e) => {
      if (e.target.closest('a')) setOpen(btn, panel, false);
    });
  }

  document.addEventListener('click', (e) => {
    if (!shell.contains(e.target)) closeAll();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const openPair = pairs.find(([b]) => b.getAttribute('aria-expanded') === 'true');
    if (openPair) {
      setOpen(openPair[0], openPair[1], false);
      openPair[0].focus();
    }
  });
}
