# Sound sources and licences

Audit of every sound the studio's sites play or hand out. Trust plan, Phase 2B. Checked 2026-11-29; preset names corrected 2026-12-02.

Each bundled file in `apps/beats/public/samples/` was matched to its source by SHA-256, not by file name.

**Updated 2026-11-29:** the 11 drum samples without a licence or source were replaced with our own synthesis (`scripts/generate-drum-samples.js`). Every sound in Beats now has a clear licence.

## Summary

| Source | Licence | Where it's used | OK for |
|---|---|---|---|
| **Our own synthesis**: `scripts/generate-sound-kit.js`, `scripts/generate-drum-samples.js` and the in-browser synth engines (808/909, sub, sampler presets) | Ours | The free sound kit; every drum pad, acoustic and electronic; synth instruments | Everything, including paid packs |
| **FluidR3 GM SoundFont** by Frank Wen, as MP3s from Benjamin Gleitzman's [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts) | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/), with credit required. The conversion code is MIT | Piano and guitar: 24 bundled files, plus the other instruments fetched at runtime | Playing in the app (credited on the Beats page). Music made with them can be released. Don't sell the raw samples as a pack |

### Removed 2026-11-29

| Source | Licence | What it was |
|---|---|---|
| Tone.js audio, `drum-samples/acoustic-kit` (from [cwilso/web-audio-samples](https://github.com/cwilso/web-audio-samples)) | None stated in either repository | kick, snare, hihat, tom1–3 |
| [JavaScript30](https://github.com/wesbos/JavaScript30) drum kit | None stated | clap, openhat, ride, tink |
| Unknown | ? | woodblock, added 2026-11-10 with no source recorded |

A repository with no licence means "all rights reserved" by default. Public code samples like these are widely reused, but that isn't permission.

## Bundled files (`apps/beats/public/samples/`)

| File | Source |
|---|---|
| `piano/{B4,C2,C3,C4,C5,C6,E2,E3,E4,E5,G2,G3,G4,G5}.mp3` | FluidR3 GM, `acoustic_grand_piano-mp3` |
| `guitar/{B2,B3,B4,E2,E3,E4,E5,G2,G3,G4}.mp3` | FluidR3 GM, `acoustic_guitar_steel-mp3` |
| `drums/{kick,snare,hihat,openhat,tom1,tom2,tom3,ride,bell,clap,woodblock}.wav` | Ours: `scripts/generate-drum-samples.js`. Each sound has a fixed seed, and `apps/api/tests/drumSamples.test.js` checks the committed files are byte for byte what the script makes |

At runtime, `apps/beats/src/sampleEngine.js` also fetches other FluidR3 instruments from `gleitz.github.io`. It asks our own site only for the bundled files listed in `apps/beats/src/sampleManifest.js`, and fetches nothing else. Preset names now say what plays: the one called Mandolin is FluidR3's banjo, and the one called Fender Rhodes is our own FM synthesis. (An earlier version of this audit said it also fetched the Tone.js and JavaScript30 drums at runtime. Those URLs were defined in the code but never used, and they're now deleted.)

## The free sound kit (`apps/web/public/downloads/`)

Every file is synthesized by `scripts/generate-sound-kit.js`, which uses a seeded random generator, so running it reproduces the published files byte for byte.

**Fixed 2026-11-29:** `05_Dangling_Stereo_Clap.wav` was a renamed copy of JavaScript30's `clap.wav`, shipped under our "royalty-free" licence. It's replaced by a synthesized `05_Dangling_Clap.wav`.

## Before selling any pack (trust plan, Phase 4)

1. Build it only from sounds marked "Ours" above. Re-run this audit on the pack's files by SHA-256 against every source listed here.
2. Done: the in-app drum pads are ours (see above). Any new sample needs its source and licence added to this file, and a SHA-256 match if it's a third-party file.
3. Keep the FluidR3 credit on any page that plays its sounds.
