// "Did this work for you?" widget for each game profile (trust plan, Phase 4).
//
// Shows the public tally for the profile on screen and lets a visitor report whether it worked, with
// optional platform, headphones and a short note. Posts to POST /api/games/feedback, guarded by
// Cloudflare Turnstile. The Turnstile script is only loaded once someone starts a report.

// On localhost use Cloudflare's public always-pass test key; the real key only works on our domains.
const TURNSTILE_SITEKEY = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  ? '1x00000000000000000000AA'
  : '0x4AAAAAAGTLV_EVOrymGKEf';
const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let summaryPromise = null;
let summary = null;
let turnstileLoad = null;
let widgetId = null;
let turnstileToken = '';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function loadSummary() {
  summaryPromise ||= fetch('/api/games/feedback/summary', { headers: { Accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (summary = d?.summary || {}))
    .catch(() => (summary = null));
  return summaryPromise;
}

export function tallyText(t, profileLabel) {
  const total = (t?.worked || 0) + (t?.didNotWork || 0);
  if (!total) return `No reports yet for the ${profileLabel} settings. Yours would be the first.`;
  if (total === 1) return `1 report so far: the ${profileLabel} settings ${t.worked ? 'worked' : "didn't work"}.`;
  return `${t.worked} of ${total} people said the ${profileLabel} settings worked for them.`;
}

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  turnstileLoad ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TURNSTILE_SRC;
    s.async = true;
    s.onload = () => resolve(window.turnstile);
    s.onerror = () => {
      turnstileLoad = null;
      reject(new Error('Turnstile failed to load'));
    };
    document.head.appendChild(s);
  });
  return turnstileLoad;
}

async function mountTurnstile(container) {
  turnstileToken = '';
  try {
    const ts = await loadTurnstile();
    if (!container.isConnected) return;
    if (widgetId !== null) {
      try { ts.remove(widgetId); } catch { /* already gone with the old DOM */ }
    }
    widgetId = ts.render(container, {
      sitekey: TURNSTILE_SITEKEY,
      action: 'games-feedback',
      theme: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
      callback: (token) => (turnstileToken = token),
      'expired-callback': () => (turnstileToken = ''),
      'error-callback': () => (turnstileToken = ''),
    });
  } catch {
    container.textContent = "The spam check couldn't load. Please refresh the page and try again.";
  }
}

/** HTML for the block under a game's profile tabs. */
export function feedbackBlockHtml(game, profileId, profileLabel) {
  return `
    <section class="dash-block feedback-block" id="feedbackBlock" aria-labelledby="feedbackTitle"
      data-game="${esc(game.id)}" data-profile="${esc(profileId)}" data-label="${esc(profileLabel)}">
      <h4 class="feature-title" id="feedbackTitle">Did the ${esc(profileLabel)} settings work for you?</h4>
      <p class="muted small" id="feedbackTally" aria-live="polite">${summary ? esc(tallyText(summary[game.id]?.[profileId], profileLabel)) : 'Loading reports…'}</p>
      <div class="button-row" role="group" aria-label="Report whether these settings worked">
        <button type="button" class="btn" data-feedback-worked="true">It worked</button>
        <button type="button" class="btn" data-feedback-worked="false">It didn't work</button>
      </div>
      <form class="feedback-form" id="feedbackForm" hidden novalidate>
        <p class="small" id="feedbackChoice"></p>
        <div class="feedback-fields">
          <label class="field"><span class="label">Platform (optional)</span>
            <select class="select" name="platform">
              <option value="">Choose…</option>
              <option value="pc">PC</option>
              <option value="ps5">PS5</option>
              <option value="xbox">Xbox</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label class="field"><span class="label">Headphones or headset (optional)</span>
            <input class="input" name="headphones" maxlength="80" autocomplete="off" placeholder="e.g. HyperX Cloud II" />
          </label>
        </div>
        <label class="field"><span class="label">What happened? (optional, only we see this)</span>
          <textarea class="textarea" name="note" rows="3" maxlength="500"></textarea>
        </label>
        <div class="feedback-turnstile" id="feedbackTurnstile"></div>
        <div class="button-row">
          <button type="submit" class="btn btn-primary">Send report</button>
          <button type="button" class="btn btn-ghost" data-feedback-cancel>Cancel</button>
        </div>
        <p class="muted small">We store your answer, platform, headphones and note, with no account, email or IP address. Counts are shown on this page. <a href="https://dangling-dice-studios.com/privacy">Privacy</a></p>
      </form>
      <p class="small" id="feedbackStatus" role="status" aria-live="polite"></p>
    </section>`;
}

/** Wire up the block after it's in the DOM. Safe to call after every re-render. */
export function initFeedbackBlock(root = document) {
  const block = root.querySelector('#feedbackBlock');
  if (!block) return;
  const { game: gameId, profile, label } = block.dataset;
  const form = block.querySelector('#feedbackForm');
  const status = block.querySelector('#feedbackStatus');
  const tallyEl = block.querySelector('#feedbackTally');
  let worked = null;

  loadSummary().then(() => {
    if (!block.isConnected) return;
    tallyEl.textContent = summary ? tallyText(summary[gameId]?.[profile], label) : '';
  });

  block.querySelectorAll('[data-feedback-worked]').forEach((btn) => {
    btn.addEventListener('click', () => {
      worked = btn.dataset.feedbackWorked === 'true';
      block.querySelectorAll('[data-feedback-worked]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      block.querySelector('#feedbackChoice').textContent = worked
        ? 'Thanks. Anything you can add helps other players with the same setup.'
        : 'Sorry it didn’t help. Telling us your setup helps us fix the profile.';
      status.textContent = '';
      if (form.hidden) {
        form.hidden = false;
        mountTurnstile(block.querySelector('#feedbackTurnstile'));
      }
      form.querySelector('select').focus();
    });
  });

  block.querySelector('[data-feedback-cancel]').addEventListener('click', () => {
    form.hidden = true;
    worked = null;
    block.querySelectorAll('[data-feedback-worked]').forEach((b) => b.removeAttribute('aria-pressed'));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (worked === null) return;
    if (!turnstileToken) {
      status.textContent = 'Please wait for the spam check to finish, then send again.';
      return;
    }
    const data = new FormData(form);
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    status.textContent = 'Sending…';
    try {
      const res = await fetch('/api/games/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId,
          profile,
          worked,
          platform: data.get('platform') || null,
          headphones: data.get('headphones') || null,
          note: data.get('note') || null,
          'cf-turnstile-response': turnstileToken,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 201) {
        if (summary) (summary[gameId] ||= {})[profile] = body.tally;
        tallyEl.textContent = tallyText(body.tally, label);
        form.hidden = true;
        form.reset();
        block.querySelectorAll('[data-feedback-worked]').forEach((b) => b.removeAttribute('aria-pressed'));
        status.textContent = 'Thanks, your report was saved.';
      } else if (res.status === 429) {
        status.textContent = body.message || 'Too many reports from this address. Please try again later.';
      } else {
        status.textContent = body.errors?.join('. ') || body.message || "Your report couldn't be sent. Please try again.";
        if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
        turnstileToken = '';
      }
    } catch {
      status.textContent = "Your report couldn't be sent. Check your connection and try again.";
    } finally {
      submit.disabled = false;
    }
  });
}
