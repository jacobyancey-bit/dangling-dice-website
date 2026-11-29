// ============================================================================
// Keyboard ownership: one key press plays exactly one thing.
//
// Three parts of the page listen for the same letter and number keys: the instrument controller
// (drum pads / piano / guitar), the quick sampler pads, and the sample chopper. Each listener asks
// keyboardOwner() first and ignores the key unless it owns it. A small chip shows the current owner.
// ============================================================================

const inView = new Map(); // zone name -> currently on screen

const ZONES = {
  controller: 'mpcDeck',
  quickpads: 'quickPads',
  chopper: 'chopperView',
};

const OWNER_LABELS = {
  instrument: () => {
    const inst = window.touchController?.activeInstrument || 'drums';
    return { drums: 'Drum pads', piano: 'Piano', guitar: 'Guitar' }[inst] || 'Instrument';
  },
  quickpads: () => 'Quick pads (1–4, Q–R)',
  chopper: () => 'Sample chopper',
};

const isShown = (el) => !!el && el.style.display !== 'none' && !el.hidden;

/**
 * Who gets the keyboard right now:
 * - the chopper, while its panel is open and on screen;
 * - the quick pads, while they're on screen and the instrument controller isn't;
 * - otherwise the instrument controller (the default, so playing works from anywhere).
 */
export function keyboardOwner() {
  if (inView.get('chopper') && isShown(document.getElementById(ZONES.chopper))) return 'chopper';
  if (inView.get('quickpads') && !inView.get('controller')) return 'quickpads';
  return 'instrument';
}

let chip = null;
let lastLabel = '';

export function refreshKeyboardOwnerChip() {
  if (!chip) return;
  const label = OWNER_LABELS[keyboardOwner()]();
  if (label === lastLabel) return;
  lastLabel = label;
  chip.textContent = `Keyboard plays: ${label}`;
}

export function initKeyboardOwner() {
  chip = document.createElement('div');
  chip.id = 'keyboardOwnerChip';
  chip.className = 'key-owner-chip';
  chip.setAttribute('role', 'status');
  chip.setAttribute('aria-live', 'polite');
  document.body.appendChild(chip);

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => inView.set(entry.target.dataset.keyZone, entry.isIntersecting));
      refreshKeyboardOwnerChip();
    });
    Object.entries(ZONES).forEach(([name, id]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.dataset.keyZone = name;
      observer.observe(el);
    });
  }

  // Instrument switches and tab changes don't scroll anything, so also refresh on clicks
  document.addEventListener('click', () => requestAnimationFrame(refreshKeyboardOwnerChip));
  refreshKeyboardOwnerChip();
}

window.ddsKeyboardOwner = keyboardOwner;
