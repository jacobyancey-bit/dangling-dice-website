/**
 * Free sounds: the quick 4-pad sampler and groove demo (moved from the homepage playground).
 * The loop and one-shot downloads are plain links in index.html, so they work without JavaScript.
 */

// Toast shim: beats shows its own toasts through window.showToast when present
const notify = (msg, type) => (typeof window.showToast === "function" ? window.showToast(msg, type) : undefined);

let miniSynthCtx = null;

function getMiniSynthContext() {
  if (!miniSynthCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      miniSynthCtx = new AudioCtx();
    }
  }
  if (miniSynthCtx && miniSynthCtx.state === "suspended") {
    miniSynthCtx.resume();
  }
  return miniSynthCtx;
}

// 3. WebAudio 4-Pad Sampler Synthesis
function triggerSamplerPad(padName) {
  // Light the pad first so a press always shows, even where Web Audio is missing
  const padBtn = document.querySelector(`.pad-${padName}`);
  if (padBtn) {
    padBtn.classList.add("pad-active");
    setTimeout(() => padBtn.classList.remove("pad-active"), 120);
  }
  const ctx = getMiniSynthContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  if (padName === "kick") {
    // 808 Sub Kick
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    gain.gain.setValueAtTime(1.0, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  } else if (padName === "snare") {
    // Crisp Lo-Fi Snare (Noise + Tone burst)
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.18, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(1000, now);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.8, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);

    const tone = ctx.createOscillator();
    const toneGain = ctx.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(180, now);
    tone.frequency.exponentialRampToValueAtTime(80, now + 0.08);
    toneGain.gain.setValueAtTime(0.6, now);
    toneGain.gain.exponentialRampToValueAtTime(0.01, now + 0.09);
    tone.connect(toneGain);
    toneGain.connect(ctx.destination);
    tone.start(now);
    tone.stop(now + 0.1);
  } else if (padName === "hihat") {
    // Tape Sizzle Hi-Hat (Bandpassed short noise burst)
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.06, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(7500, now);
    filter.Q.setValueAtTime(2.5, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  } else if (padName === "chord") {
    // Chill Dm9 Chord (D3, F3, A3, C4, E4)
    const freqs = [146.83, 174.61, 220.0, 261.63, 329.63];
    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1400, now);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.0);
    });
  }
}

let grooveTimer = null;
function playSamplerGrooveDemo() {
  if (grooveTimer) return;
  const ctx = getMiniSynthContext();
  if (!ctx) return;

  notify("Playing a 4-bar lo-fi groove", "info");
  const stepMs = 240; // ~125 BPM 8th notes
  const pattern = [
    ["kick", "chord"],
    ["hihat"],
    ["snare", "hihat"],
    ["hihat"],
    ["kick", "hihat"],
    ["kick"],
    ["snare", "hihat", "chord"],
    ["hihat"],
  ];

  let currentStep = 0;
  const totalReps = 2;
  let rep = 0;

  grooveTimer = setInterval(() => {
    const hits = pattern[currentStep];
    hits.forEach((pad) => triggerSamplerPad(pad));
    currentStep++;
    if (currentStep >= pattern.length) {
      currentStep = 0;
      rep++;
      if (rep >= totalReps) {
        clearInterval(grooveTimer);
        grooveTimer = null;
      }
    }
  }, stepMs);
}

// Only react to 1-4 / Q-W-E-R while the quick pads are visible on screen
let padsVisible = false;
function isPadsInView() {
  return padsVisible;
}

// Keyboard shortcuts for sampler pads (1-4, Q/W/E/R) while the quick pads are on screen
window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = e.target.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable) return;
  if (!isPadsInView()) return;
  // Only when the quick pads own the keyboard (see keyboardOwner.js), so a key never also hits a drum pad
  if (window.ddsKeyboardOwner && window.ddsKeyboardOwner() !== "quickpads") return;

  const key = e.key.toLowerCase();
  if (key === "1" || key === "q") triggerSamplerPad("kick");
  if (key === "2" || key === "w") triggerSamplerPad("snare");
  if (key === "3" || key === "e") triggerSamplerPad("hihat");
  if (key === "4" || key === "r") triggerSamplerPad("chord");
});

export function initQuickPads() {
  const pads = document.getElementById("quickPads");
  if (!pads) return;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      padsVisible = entries.some((e) => e.isIntersecting);
    }).observe(pads);
  }
  window.triggerSamplerPad = triggerSamplerPad;
  window.playSamplerGrooveDemo = playSamplerGrooveDemo;
}
