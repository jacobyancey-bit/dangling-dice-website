# Beats checks (trust plan, Phase 2B)

These are automated checks of Dangling Beats' timing, MIDI files and browser support. Results are from 2026-11-29 unless dated otherwise.

## Tempo and drift

`e2e/tools/record-tempo-take.mjs` sets up a kick on every beat, records it with Beats' own take recorder in headless Chromium, and saves the WAV. `tempo_drift.py` then finds every kick and measures it against the requested tempo.

```powershell
node e2e/tools/record-tempo-take.mjs http://127.0.0.1:3002 take.wav 120 4 8   # 120 BPM, 4 bars, 8 passes
python evals/beats/tempo_drift.py take.wav --bpm 120

# the same with a piano C4 instead of the kick
node e2e/tools/record-tempo-take.mjs http://127.0.0.1:3002 take.wav 120 4 4 piano
```

| Take | Length | Tempo measured | Drift at the end | Timing wobble (jitter) | Missed beats |
|---|---|---|---|---|---|
| 120 BPM | 64 s, 129 kicks | 120.0000 BPM (0 ppm) | +0.02 ms | 0.010 ms RMS, 0.030 ms worst | 0 |
| 85 BPM | 34 s, 49 kicks | 85.0000 BPM (0 ppm) | −0.03 ms | 0.072 ms RMS, 0.258 ms worst | 0 |

| **2026-12-02**, piano at 120 BPM | 32 s, 65 notes | 120.0000 BPM (0 ppm) | 0.00 ms | 0.000 ms RMS, 0.000 ms worst | 0 |
| **2026-12-02**, kick at 120 BPM | 32 s, 65 kicks | 120.0000 BPM (0 ppm) | −0.01 ms | 0.007 ms RMS, 0.020 ms worst | 0 |

Drums and melodic notes are both scheduled on the audio clock, 100 ms ahead. So tempo holds to well under a millisecond, far below what anyone can hear (a few milliseconds). Playwright checks both stay under 1 ms while the main thread is kept busy (`e2e/beats-audio.spec.js`).

**Correction, 2026-12-02.** This page used to say every step was on the audio clock. That was only true of drums, the only thing the 2026-11-29 takes measured. Melodic notes were started by a browser timer: measured in headless Chromium at 120 BPM, the gaps between them were off by 7.7 ms RMS and 20 ms at worst. Strums, grooves, slices, the chord loop, the Euclidean loop and the quick pads had the same flaw. All now use the audio clock.

The 2026-12-02 takes are also recorded sample for sample. Earlier takes went through the browser's lossy recorder.

## MIDI export

`e2e/tools/capture-midi-exports.mjs` downloads the three exports (full project, Euclidean pattern, chord progression) from the real app. `check_midi.py` reads them with [mido](https://mido.readthedocs.io), an independent MIDI library, standing in for MuseScore or a DAW.

```powershell
pip install mido
node e2e/tools/capture-midi-exports.mjs http://127.0.0.1:3002 out/
python evals/beats/check_midi.py out/
```

The writer itself (`apps/beats/src/midiFile.js`) and the Euclidean rhythms (`apps/beats/src/euclidean.js`) also have Node tests in `apps/api/tests/beatsMidi.test.js`.

### Fixed while checking

| Problem | Effect | Fix |
|---|---|---|
| Drum notes exported on MIDI channel 1 | DAWs and notation apps played the kick and snare as low piano notes | Drums go on channel 10, the General MIDI drum channel |
| The project export merged piano and drums into one track, and wrote every piano note as a 16th | You couldn't separate parts, and held notes were cut short | Two tracks (piano on channel 1, drums on channel 10), each note at its real length, loop length kept |
| `progressionBpm` was never declared | Changing the tempo threw an error halfway through syncing the tempo boxes, and the Euclidean MIDI download didn't work at all | Uses the existing `currentBpm`; Playwright now tests both |
| Recorded pads other than 12 basic sounds exported as kicks (fixed 2026-12-02) | Toms, cymbals and 808/909 hits all came out as note 36 | Every pad has its General MIDI note (`apps/beats/src/drumMap.js`), with a round-trip test over every kit |
| Euclidean patterns started on a rest | The default 4-in-16 kick fell on the last 16th of each beat instead of on the beats | Patterns are rotated to start on a hit, matching Toussaint's published rhythms (tested) |

## Web MIDI (connecting a hardware keyboard)

Source: caniuse's data for the [Web MIDI API](https://caniuse.com/midi), read from its public repository on 2026-11-29.

| Browser | Web MIDI |
|---|---|
| Chrome, Edge, Opera (desktop) | Yes (Chrome 43+, Edge 79+, Opera 30+) |
| Firefox (desktop) | Yes, from version 108 |
| Safari (macOS) | No. A third-party Safari extension can add it on macOS (Safari 18.4+) |
| Any browser on iPhone or iPad | No |
| Chrome for Android, Samsung Internet | Yes |
| Firefox for Android | No |

Without Web MIDI, Beats still plays from the on-screen pads, the computer keyboard and touch. Only external MIDI keyboards are unavailable. The message shown when a visitor tries to connect one now names the browsers that work. (It used to say "Please use Chrome, Edge, or Opera", leaving out Firefox.)

## On the Beats page

The "Works in" section on the Beats page publishes a browser table built from caniuse data for the features Beats uses, checked 2026-11-30:
- [Web Audio](https://caniuse.com/audio-api) for playing, programming and exporting MIDI.
- [MediaRecorder](https://caniuse.com/mediarecorder) and [getUserMedia](https://caniuse.com/stream) for recording takes and sampling from the mic.
- [Web MIDI](https://caniuse.com/midi) for hardware keyboards.

caniuse lists no MediaRecorder support in Firefox for Android, so recording and sampling show as unavailable there. Beats shows a message instead of failing.

The example MIDI file (`apps/beats/public/examples/dangling-beats-lofi-loop-85bpm.mid`) is the free 8-bar loop as MIDI:
- Three tracks: keys, bass, and drums on channel 10.
- 22.59 s long, the same length as the WAV loop.

`scripts/generate-example-midi.js` makes it with the app's own MIDI writer, and test MIDI-06 checks that the committed file matches the script's output.

## Still to do

These need real devices or people:
- BrowserStack or LambdaTest runs on real Safari, iOS and Android.
- Key-to-sound latency measured per browser with a microphone loopback.
- Five producer sessions.
