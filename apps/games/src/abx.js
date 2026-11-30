/**
 * Blind ABX EQ listening test controller for apps/games/abx.html.
 */
import { initStudioShell, initPwaServiceWorker, hydrateIcons } from '@dangling-dice/shared';
import { GAMES_CATALOG } from './gameData.js';
import { createEqPreviewPlayer } from './eqAudio.js';
import { createAbxTrials, summarizeAbxSession } from './abxStats.js';

hydrateIcons();
initPwaServiceWorker();
initStudioShell();

const state = {
  gameId: 'warzone',
  trialCount: 10,
  trials: [],
  currentIndex: 0,
  activeChannel: null, // 'A' | 'B' | 'X' | null
  finished: false,
  player: null,
};

const getGame = () => GAMES_CATALOG.find((g) => g.id === state.gameId) || GAMES_CATALOG[0];

function stopAudio() {
  if (state.player) state.player.stop();
  state.activeChannel = null;
  updatePlaybackButtons();
}

function updatePlaybackButtons() {
  for (const ch of ['A', 'B', 'X']) {
    const btn = document.getElementById(`abxPlay${ch}`);
    if (!btn) continue;
    const active = state.activeChannel === ch;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
}

async function playChannel(ch) {
  const trial = state.trials[state.currentIndex];
  if (!trial || state.finished) return;
  const game = getGame();

  if (state.activeChannel === ch) {
    stopAudio();
    return;
  }

  if (!state.player) {
    state.player = createEqPreviewPlayer();
  }

  const resolved = ch === 'X' ? trial.actual : ch;
  const eqOn = resolved === 'B';
  state.player.setEqActive(eqOn);
  if (!state.player.isPlaying) {
    await state.player.start(game.audioProfile.bands, 'footstep');
  } else {
    state.player.setBands(game.audioProfile.bands);
    state.player.setEqActive(eqOn);
  }
  state.activeChannel = ch;
  updatePlaybackButtons();
}

function renderSession() {
  const game = getGame();
  const progressTag = document.getElementById('abxProgressTag');
  const promptEl = document.getElementById('abxPromptText');
  const controlsBox = document.getElementById('abxTrialControls');
  const resultsBox = document.getElementById('abxResultsSection');

  if (state.finished) {
    stopAudio();
    const summary = summarizeAbxSession(state.trials);
    if (progressTag) progressTag.textContent = `Complete (${summary.correct}/${summary.total})`;
    if (controlsBox) controlsBox.hidden = true;
    if (resultsBox) resultsBox.hidden = false;

    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set('abxScoreOut', `${summary.correct} / ${summary.total} (${summary.accuracyPct}%)`);
    set('abxPValueOut', `p = ${summary.pValue.toFixed(4)}`);
    set(
      'abxVerdictOut',
      summary.significant
        ? 'Statistically distinguishable (p < 0.05)'
        : 'Not statistically distinguishable from chance (p >= 0.05)'
    );

    const tbody = document.getElementById('abxLogBody');
    if (tbody) {
      tbody.innerHTML = state.trials
        .map((t) => {
          const ok = t.guess === t.actual;
          return `<tr>
            <th scope="row" class="mono">${t.index}</th>
            <td class="mono">${t.actual === 'A' ? 'A (Flat)' : 'B (Game EQ)'}</td>
            <td class="mono">${t.guess === 'A' ? 'A (Flat)' : 'B (Game EQ)'}</td>
            <td class="mono">${ok ? 'Match' : 'Miss'}</td>
          </tr>`;
        })
        .join('');
    }
    return;
  }

  if (controlsBox) controlsBox.hidden = false;
  if (resultsBox) resultsBox.hidden = true;
  if (progressTag) progressTag.textContent = `Trial ${state.currentIndex + 1} of ${state.trials.length}`;
  if (promptEl) {
    promptEl.textContent = `Listen to A (Flat), B (${game.shortName} EQ), and X (hidden). Decide whether X matches A or B.`;
  }
  updatePlaybackButtons();
}

function startNewSession() {
  stopAudio();
  state.trials = createAbxTrials(state.trialCount);
  state.currentIndex = 0;
  state.finished = false;
  renderSession();
}

function submitGuess(choice) {
  if (state.finished) return;
  const trial = state.trials[state.currentIndex];
  if (!trial) return;
  trial.guess = choice;
  stopAudio();

  if (state.currentIndex + 1 >= state.trials.length) {
    state.finished = true;
  } else {
    state.currentIndex += 1;
  }
  renderSession();
}

function downloadResultsJson() {
  const game = getGame();
  const summary = summarizeAbxSession(state.trials);
  const payload = {
    schema: 'dangling-dice-abx-v1',
    testedAt: new Date().toISOString(),
    gameId: game.id,
    gameTitle: game.title,
    profileName: game.audioProfile.profileName,
    summary,
    trials: state.trials,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `abx_${game.id}_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1000);
}

document.addEventListener('DOMContentLoaded', () => {
  const gameSelect = document.getElementById('abxGameSelect');
  const trialSelect = document.getElementById('abxTrialCountSelect');

  if (gameSelect) {
    gameSelect.innerHTML = GAMES_CATALOG.map(
      (g) => `<option value="${g.id}">${g.title} — ${g.audioProfile.profileName}</option>`
    ).join('');
    gameSelect.value = state.gameId;
    gameSelect.addEventListener('change', (e) => {
      state.gameId = e.target.value;
      startNewSession();
    });
  }

  if (trialSelect) {
    trialSelect.addEventListener('change', (e) => {
      state.trialCount = Number(e.target.value) || 10;
      startNewSession();
    });
  }

  document.getElementById('abxPlayA')?.addEventListener('click', () => playChannel('A'));
  document.getElementById('abxPlayB')?.addEventListener('click', () => playChannel('B'));
  document.getElementById('abxPlayX')?.addEventListener('click', () => playChannel('X'));
  document.getElementById('abxStopBtn')?.addEventListener('click', stopAudio);
  document.getElementById('abxGuessA')?.addEventListener('click', () => submitGuess('A'));
  document.getElementById('abxGuessB')?.addEventListener('click', () => submitGuess('B'));
  document.getElementById('abxRestartBtn')?.addEventListener('click', startNewSession);
  document.getElementById('abxDownloadBtn')?.addEventListener('click', downloadResultsJson);

  startNewSession();
});
