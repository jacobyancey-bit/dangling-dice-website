# Sound sources and licences

Audit of every sound the studio's sites play or hand out. Trust plan, Phase 2B. Checked 2026-11-29.

Each bundled file in `apps/beats/public/samples/` was matched to its source by SHA-256, not by file name.

## Summary

| Source | Licence | Where it's used | OK for |
|---|---|---|---|
| **Our own synthesis**: `scripts/generate-sound-kit.js` and the in-browser synth engines (808/909, sub, sampler presets) | Ours | The free sound kit; synth drums and instruments | Everything, including paid packs |
| **FluidR3 GM SoundFont** by Frank Wen, as MP3s from Benjamin Gleitzman's [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts) | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/), with credit required. The conversion code is MIT | Piano and guitar: 24 bundled files, plus the other instruments fetched at runtime | Playing in the app (credited on the Beats page). Music made with them can be released. Don't sell the raw samples as a pack |
| **Tone.js audio**, `drum-samples/acoustic-kit`, which says it was taken from [cwilso/web-audio-samples](https://github.com/cwilso/web-audio-samples) | **None stated**: neither repository has a licence | 6 bundled drums: kick, snare, hihat, tom1–3 | Unclear. Never put these in a downloadable or paid pack |
| **JavaScript30** drum kit, [wesbos/JavaScript30](https://github.com/wesbos/JavaScript30) | **None stated**: the repository has no licence | 4 bundled drums: clap, openhat, ride, tink | Unclear. Never put these in a downloadable or paid pack |
| **Unknown** | ? | `drums/woodblock.mp3`, added 2026-11-10 with the other samples and no source recorded | Unclear. Replace it, or find its source |

A repository with no licence means "all rights reserved" by default. Public code samples like these are widely reused, but that isn't permission.

## Bundled files (`apps/beats/public/samples/`)

| File | Source |
|---|---|
| `piano/{B4,C2,C3,C4,C5,C6,E2,E3,E4,E5,G2,G3,G4,G5}.mp3` | FluidR3 GM, `acoustic_grand_piano-mp3` |
| `guitar/{B2,B3,B4,E2,E3,E4,E5,G2,G3,G4}.mp3` | FluidR3 GM, `acoustic_guitar_steel-mp3` |
| `drums/{kick,snare,hihat,tom1,tom2,tom3}.mp3` | Tone.js `drum-samples/acoustic-kit` |
| `drums/{clap,openhat,ride,tink}.wav` | JavaScript30 `01 - JavaScript Drum Kit/sounds` |
| `drums/woodblock.mp3` | Unknown |

At runtime, `apps/beats/src/sampleEngine.js` also fetches other FluidR3 instruments from `gleitz.github.io`, the Tone.js acoustic kit from `tonejs.github.io`, and the JavaScript30 sounds from `raw.githubusercontent.com`.

## The free sound kit (`apps/web/public/downloads/`)

Every file is synthesized by `scripts/generate-sound-kit.js`, which uses a seeded random generator, so running it reproduces the published files byte for byte.

**Fixed 2026-11-29:** `05_Dangling_Stereo_Clap.wav` was a renamed copy of JavaScript30's `clap.wav`, shipped under our "royalty-free" licence. It's replaced by a synthesized `05_Dangling_Clap.wav`.

## Before selling any pack (trust plan, Phase 4)

1. Build it only from sounds marked "Ours" above. Re-run this audit on the pack's files by SHA-256 against every source listed here.
2. For the in-app drum pads, replace the Tone.js, JavaScript30 and woodblock samples with our own synthesis or with CC0 recordings, recording the source of each. Then this table can say "Ours" or "CC0" for everything.
3. Keep the FluidR3 credit on any page that plays its sounds.
