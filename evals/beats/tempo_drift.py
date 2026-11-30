#!/usr/bin/env python3
"""
Measures tempo accuracy and drift in a Beats take (trust plan, Phase 2B). Standard library only.

    node e2e/tools/record-tempo-take.mjs http://127.0.0.1:3002 take.wav 120 4 8
    python evals/beats/tempo_drift.py take.wav --bpm 120

The take is a kick on every quarter note. The script finds each kick's onset, fits a straight line
through onset time vs. beat number (the line's slope is the real tempo), and reports:
  - tempo:  the measured BPM and its error in parts per million
  - drift:  how far the last kick is from where the requested tempo says it should be
  - jitter: how far individual kicks sit from the fitted line (timing wobble)
"""
import argparse
import math
import struct
import sys
import wave


def read_mono(path):
    with wave.open(path, "rb") as w:
        n, ch, rate, width = w.getnframes(), w.getnchannels(), w.getframerate(), w.getsampwidth()
        if width != 2:
            sys.exit(f"expected 16-bit PCM, got {8 * width}-bit")
        raw = struct.unpack(f"<{n * ch}h", w.readframes(n))
    mono = [sum(raw[i:i + ch]) / (ch * 32768.0) for i in range(0, len(raw), ch)]
    return mono, rate


def onsets(x, rate, threshold=0.35, refractory=0.15):
    """Times (s) where the 1 ms-smoothed level first crosses `threshold` of its peak."""
    win = max(1, rate // 1000)
    env, acc = [], 0.0
    for i, v in enumerate(x):
        acc += abs(v)
        if i >= win:
            acc -= abs(x[i - win])
        env.append(acc / win)
    level = threshold * max(env)
    out, last = [], -1e9
    for i in range(1, len(env)):
        if env[i] >= level > env[i - 1] and i - last > refractory * rate:
            # interpolate the crossing for sub-sample timing
            frac = (level - env[i - 1]) / (env[i] - env[i - 1])
            out.append((i - 1 + frac) / rate)
            last = i
    return out


def fit(xs, ys):
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx
    return slope, my - slope * mx


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("wav")
    ap.add_argument("--bpm", type=float, default=120)
    ap.add_argument("--max-jitter-ms", type=float, default=2.0)
    ap.add_argument("--max-drift-ms", type=float, default=5.0)
    args = ap.parse_args()

    x, rate = read_mono(args.wav)
    t = onsets(x, rate)
    beat = 60.0 / args.bpm
    if len(t) < 8:
        sys.exit(f"only {len(t)} kicks found; is this a kick-on-every-beat take?")

    # Number the kicks by beat (allows a skipped beat without breaking the fit)
    idx = [round((ti - t[0]) / beat) for ti in t]
    slope, intercept = fit(idx, t)
    resid_ms = [(ti - (intercept + slope * k)) * 1000 for k, ti in zip(idx, t)]
    measured_bpm = 60.0 / slope
    ppm = (measured_bpm - args.bpm) / args.bpm * 1e6
    expected_last = t[0] + idx[-1] * beat
    drift_ms = (t[-1] - expected_last) * 1000
    jitter_rms = math.sqrt(sum(r * r for r in resid_ms) / len(resid_ms))
    jitter_max = max(abs(r) for r in resid_ms)
    iois = [(b - a) * 1000 for a, b in zip(t, t[1:])]
    missing = (idx[-1] + 1) - len(set(idx))

    print(f"{args.wav}: {len(x) / rate:.2f} s at {rate} Hz, {len(t)} kicks over {idx[-1] + 1} beats ({missing} missing)")
    print(f"  tempo:  {measured_bpm:.4f} BPM measured vs {args.bpm:g} requested ({ppm:+.0f} ppm)")
    print(f"  drift:  last kick {drift_ms:+.2f} ms from where {args.bpm:g} BPM puts it, after {t[-1] - t[0]:.1f} s")
    print(f"  jitter: {jitter_rms:.3f} ms RMS, {jitter_max:.3f} ms worst, from the fitted tempo")
    print(f"  beat-to-beat: {min(iois):.2f}–{max(iois):.2f} ms (ideal {beat * 1000:.1f} ms)")

    ok = abs(drift_ms) <= args.max_drift_ms and jitter_max <= args.max_jitter_ms and missing == 0
    print("PASS" if ok else "FAIL", f"(limits: drift ±{args.max_drift_ms:g} ms, jitter ≤{args.max_jitter_ms:g} ms, no missing beats)")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
