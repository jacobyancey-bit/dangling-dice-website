# Sound sources and licences

Audit of every sound the studio's sites play or hand out. Trust plan, Phase 2B. Checked 2026-11-29; preset names corrected and instrument packs added 2026-12-02.

Each bundled file in `apps/beats/public/samples/` was matched to its source by SHA-256, not by file name.

**Updated 2026-11-29:** the 11 drum samples without a licence or source were replaced with our own synthesis (`scripts/generate-drum-samples.js`). Every sound in Beats now has a clear licence.

**Updated 2026-12-02:** instrument packs replace some of those synthesized drums and several FluidR3 instruments. See "Instrument packs" below.

## Summary

| Source | Licence | Where it's used | OK for |
|---|---|---|---|
| **Our own synthesis**: `scripts/generate-sound-kit.js`, `scripts/generate-drum-samples.js` and the in-browser synth engines (808/909, sub, sampler presets) | Ours | The free sound kit; the acoustic kick and the 808, 909 and lo-fi pads; every drum pad when a pack can't load; synth instruments | Everything, including paid packs |
| **FluidR3 GM SoundFont** by Frank Wen, as MP3s from Benjamin Gleitzman's [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts) | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/), with credit required. The conversion code is MIT | Guitars, bass, banjo and music box, and any instrument whose pack can't load: 24 bundled files, plus others fetched at runtime | Playing in the app (credited on the Beats page). Music made with them can be released. Don't sell the raw samples as a pack |
| **Salamander Grand Piano V3** by Alexander Holm ([repo](https://github.com/sfzinstruments/SalamanderGrandPiano), [source](https://archive.org/details/SalamanderGrandPianoV3)) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): repo `LICENSE` read in full at commit `3382bf94` | Grand piano packs (full and lite) | Playing in the app, commercially too, with credit and a note that it is adapted. Don't sell the raw samples without the same credit |
| **Versilian Community Sample Library** ([repo](https://github.com/sgossner/VCSL)) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): repo `LICENSE` and README at commit `c1ea7bcc` | Upright, FM piano, harpsichord, organ, harp, sax, mallets, thumb piano, acoustic drums, percussion packs | Anything. Credited anyway. The organ's `Info.txt` says Ivy Audio recorded it and credit is encouraged; the FM piano's `Origin.txt` says its patches are user-created |
| **VS Chamber Orchestra: Community Edition** ([repo](https://github.com/sgossner/VSCO-2-CE)) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): repo `LICENSE` at commit `44030090`. Its 2016 `Readme.txt` also says any use is permitted, *asks* people not to sell the samples directly, and asks for credit and a link | Strings, woodwinds and brass packs | Playing in the app. Credited and linked. **Don't put these in a paid sample pack**, to honour the request |
| **MuseScore_General SoundFont 0.2** by S. Christian Collins, built on FluidR3 (Frank Wen) and FluidR3Mono (Michael Cowgill) ([source](https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/)) | MIT: `MuseScore_General_License.md` read in full 2026-12-02; full text in `apps/beats/public/THIRD_PARTY_LICENSES.txt` | General MIDI sounds (`gm` pack), one file per preset | Anything, with the notices kept. Built by `scripts/build-soundfont.mjs`. Left out: the pianos (AKAI samples, public domain only by the author's word), the trumpet and Synth Bass 2 and 4 (samples with no named author), dummy, expressive and marching presets |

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

## Instrument packs (Cloudflare R2, `https://sounds.dangling-dice-studios.com/packs/`)

Built by `scripts/build-instruments.mjs` from the commits and folders in `scripts/instrument-recipes.mjs`, and published by `scripts/publish-instruments.mjs`. Each pack's `manifest.json` carries its licence, credit, source commit and what was changed. Not in the repository. Not used: VSCO 1 and legacy recordings, Splendid Grand, jRhodes3d, GeneralUser GS.

## The free sound kit (`apps/web/public/downloads/`)

Every file is synthesized by `scripts/generate-sound-kit.js`, which uses a seeded random generator, so running it reproduces the published files byte for byte.

**Fixed 2026-11-29:** `05_Dangling_Stereo_Clap.wav` was a renamed copy of JavaScript30's `clap.wav`, shipped under our "royalty-free" licence. It's replaced by a synthesized `05_Dangling_Clap.wav`.

## Before selling any pack (trust plan, Phase 4)

1. Build it only from sounds marked "Ours" above. Re-run this audit on the pack's files by SHA-256 against every source listed here.
2. Done: the in-app drum pads are ours (see above). Any new sample needs its source and licence added to this file, and a SHA-256 match if it's a third-party file.
3. Keep the FluidR3 credit on any page that plays its sounds.
