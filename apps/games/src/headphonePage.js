// Buttons on the generated /headphones/<id> pages (scripts/build-headphone-pages.js writes the HTML).
import './page.js';
import { headphoneById } from './headphoneData.js';
import { GAMES_CATALOG } from './gameData.js';
import { apoCorrectionText, apoCombinedText } from './headphoneEq.js';

const section = document.querySelector('[data-headphone]');
const hp = section && headphoneById(section.dataset.headphone);
const status = document.getElementById('hpCombinedStatus');

function download(filename, text) {
  const url = URL.createObjectURL(new Blob([`${text}\n`], { type: 'text/plain' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copy(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    const label = btn.lastChild.textContent;
    btn.lastChild.textContent = 'Copied';
    setTimeout(() => (btn.lastChild.textContent = label), 1500);
  } catch {
    window.prompt('Copy these settings:', text);
  }
}

const fixedText = () =>
  [`Preamp: ${hp.fixedBand.preamp.toFixed(1)} dB`, ...hp.fixedBand.bands.map((b) => `${b.hz} Hz: ${b.gain > 0 ? '+' : ''}${b.gain.toFixed(1)} dB`)].join('\n');

if (hp) {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hp-action]');
    if (!btn) return;
    const action = btn.dataset.hpAction;
    if (action === 'download-correction') download(`${hp.id}-correction.txt`, apoCorrectionText(hp));
    if (action === 'copy-correction') copy(apoCorrectionText(hp), btn);
    if (action === 'copy-fixed') copy(fixedText(), btn);
    if (action === 'download-combined') {
      const game = GAMES_CATALOG.find((g) => g.id === document.getElementById('hpGameSelect').value);
      if (!game) return;
      download(`${hp.id}-${game.id}.txt`, apoCombinedText(hp, game));
      status.textContent = `Downloaded ${hp.shortName} correction + ${game.shortName} footstep EQ.`;
    }
  });
}
