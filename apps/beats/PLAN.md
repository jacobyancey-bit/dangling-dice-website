# Dangling Beats Studio: upgrade plan

Status: approved 2026-12-02; Phase 0 in PR #33, Phase 1 in PR #34, Phase 2 in PR #35, Phase 2.5 in PR #36, Phase 5a in PR #37, Phase 3 in PR #38, Phase 4 in PR #39, Phase 5b–f in PR #40, pre-merge fixes in the PR after it, Phase 6 skipped for now (decision 6). Facts checked 2026-12-02 against the code, the live site and the source repositories.
**Measured** = I ran it. **Read** = from the code. **Estimate** = not yet tested.

## 1. How it works today

| Area | Where | Notes |
|---|---|---|
| Pitched sounds | `src/sampleEngine.js` (loading), `src/instrumentEngine.js` `InstrumentVoice` (playing, synth fallback) | One velocity layer; velocity only changes gain |
| Drums | `instrumentEngine.playDrumSound*` (~1,100 lines of synthesis) + 11 WAVs | Only acoustic-style keys have WAVs; the other kits are mostly synthesized |
| Transport | `src/projectTransport.js` | 25 ms timer, 100 ms lookahead; 16th-note grid only |
| Data model | `projectTransport.tracks = { piano, drums, chords }` | Arrays of `{step, note/type, durationSteps, velocity}`; `chords` is never played |
| MIDI out / in | `src/midiFile.js` / `src/midiEngine.js` | Out: 2 tracks. In: notes and CC64 |
| Takes | `src/studioRecorder.js` | MediaRecorder on the master bus, decoded, then written as WAV |
| Mixer | `setupMasterBus()` | One gain and one compressor. `reverbWet` is a setting; nothing builds a reverb |
| User sampler, chopper, 808, Euclidean, calculators | one file each in `src/` | Several open their own AudioContext or go straight to `destination` |
| UI | `index.html`, `src/main.js` (3,088 lines), `src/touchController.js` (3,204 lines) | Inline `onclick` calling `window.*` |
| Hosting | Express on Render behind Cloudflare; CSP in `apps/api/server.js` | Shared by all sites |

First load, gzipped (**measured**): JS 84 KB, CSS 10 KB, HTML 17 KB. Then up to 1.4 MB of samples load before the visitor touches anything.

### Your observations

| Observation | Result |
|---|---|
| Two sample folders, C/E/G/B, one layer, no round robins | **Right on the files**, with gaps: piano has B4 but no B2, B3 or B5 |
| 14 presets come from those two sets | **Wrong.** Two use the bundled files. The other 12 stream FluidR3 notes from `gleitz.github.io`. Mandolin plays *banjo*, toy piano plays *music box*, "Rhodes" and "Wurlitzer" play GM Electric Piano 1 and 2 |
| One WAV per drum hit | **Partly.** 11 WAVs shared by 22 pad names; 808, 909, lo-fi and Latin are mostly code |
| 2 tracks, 16 bars, no mixer, FX, automation or save | **Right.** Also no undo; the piano roll shows one octave (C4–C5) with fixed 2-step notes |

## 2. Bugs found (fix first, as Phase 0)

1. **Most piano and guitar notes never load.** A missing file returns the HTML page with status 200, so the code decodes HTML and never reaches the CDN. Measured in Chromium: 10 of the 34 preload notes failed with 0 CDN requests. Live site: `piano/B2.mp3`, `B3` and `B5` return `text/html`. This is why the piano sounds so stretched.
2. **The service worker can cache that HTML as an `.mp3` permanently** (`public/sw.js` is cache-first, never versioned). Same flaw would strand visitors on old samples. (Read)
3. **Melodic notes are not sample-accurate.** `playNoteScheduled` uses `setTimeout`. Measured at 120 BPM, gap error: piano 7.7 ms RMS, 20 ms worst; drums 0. `evals/beats/README.md` says every step is on the audio clock; its test used drums only, so it needs a correction.
4. **Recorded pads export as kicks in MIDI** when the sound isn't in the 12-entry map (toms, rides, 808 hits): they get note 36. (Read)
5. **Takes are lossy and incomplete.** Audio goes through MediaRecorder's codec before WAV. The sampler, quick pads, 808 designer and calculators bypass the master bus, so they're missing. (Read)
6. `setTimeout`/`setInterval` also time chords, strums, grooves, slices, the progression loop, the Euclidean loop and quick pads. (Read)

## 3. Licences checked at the source

| Library | Licence found | Plan |
|---|---|---|
| Salamander v3 | CC BY 3.0 (repo LICENSE, archive.org, FreePats agree) | Use, with credit |
| VCSL | CC0 1.0 (repo LICENSE) | Use: 5 harpsichords, 2 organs, Steinway B, uprights, TX81Z FM piano, harps, mallets, snares, toms, hi-hat, congas, bongos |
| VSCO 2 CE | CC0 1.0 (repo LICENSE) | Use for orchestral |
| Splendid Grand | Public domain *claimed* ("by AKAI") in a README; no licence file | **Skip**: unverifiable and not needed |
| jRhodes3d | Sources disagree. LICENSE at commit `4508215a` (2026-11-22, by Jeff Learman, "Revise sample licensing from CC BY-NC to CC BY") says samples are CC BY 4.0; the sfzinstruments page still says CC-BY-NC-4.0, and the mono and stereo `.sfz` headers say CC-SA-BY | **Out** until the owner decides |
| GeneralUser GS 2.0.3 | Free for software, but its author can't confirm every sample's origin and warns about commercial use | Not the default |
| MuseScore_General 0.2 | MIT (`MuseScore_General_License.md`, read in full). Its piano is the Splendid Grand below; its trumpet and Synth Bass 2 samples name no author | Use, without those presets |
| spessasynth_core 4.4.15 | Apache-2.0 | Use, in our own worklet: spessasynth_lib starts notes only at 128-sample block edges |
| WAM sdk 0.0.12 / api 2.0.0-alpha.6 | Both declare MIT in package.json; neither repo has a LICENSE file. sdk also contains `RingBuffer.js` with an MPL-2.0 licence file | Phase 6, skipped |
| wam-examples (plugins) | Repo LICENSE is MIT, but livegain, pingpongdelay and quadrafuzz say UNLICENSED and csoundPitchShifter says LGPL. synth101 says MIT | Phase 6, skipped |
| WAM-Studio | MIT | Reference |
| faustwasm | LGPL-2.1 | Not needed: Phase 4 is plain worklets |

Not checked yet: Accurate-Salamander, VSCO/VCSL per-folder exceptions. Each file's source and licence go in `SOUNDS.md` (the existing audit; I'd extend it rather than add a second file) and in an on-page credits section.

## 4. Phases

Phase 3 needs tracks and a mixer, which your order puts in Phase 5. So the track graph moves forward as **Phase 2.5**. Every phase is one or more PRs from `main`; I don't merge or deploy.

| Phase | What ships | Main files |
|---|---|---|
| **0. Fix the base** | Bugs 1–6: real 404s for missing assets, service worker v2, a shared note scheduler, one audio context and master bus, worklet take recorder, full drum-to-MIDI map | `sampleEngine`, `instrumentEngine`, `projectTransport`, `studioRecorder`, `sw.js`, `server.js`, one-context fixes in `samplerEngine`, `quickPads`, `beatmaker808` |
| **1. Sampler engine** | JSON manifests; key and velocity zones with crossfade; round robins; release samples; pedal; ADSR; voice limit and stealing; lazy loading with progress; Cache API | New `src/engine/` (`manifest`, `sampler`, `voices`, `loader`, `scheduler`); `instrumentEngine` becomes a thin adapter so the current UI keeps working |
| **2. Sounds** | Salamander (5 layers, minor thirds, releases), then VCSL keys and drums, then VSCO; honest preset names | New `scripts/build-instruments.mjs` + recipes; `public/instruments/`; `index.html`; `SOUNDS.md` |
| **2.5 Track graph** | Track → inserts → sends → master limiter; project model v1 and a migration from today's two tracks | New `src/project/`, `src/mixer/` |
| **3. SoundFonts** | spessasynth as a track instrument; default bank; load your own file | `src/engine/soundfont.js`, CSP |
| **4. Synths** | Karplus-Strong, FM electric piano, drawbar organ with rotary | `src/worklets/` |
| **5. Workflow** | a: save/load, autosave, undo. b: piano roll. c: arrangement. d: mixer UI and FX. e: automation. f: offline mixdown, stems, MIDI | `src/ui/`, pulled out of `main.js` as each view is rebuilt |
| **6. WAM host** | Self-hosted, reviewed plugins only | `src/wam/` |

Technical choices:
- **Voices:** pooled `AudioBufferSourceNode`s, not a custom worklet. Scheduling is sample-accurate and the work stays off the main thread.
- **Formats:** Ogg Opus plus an AAC fallback, chosen by a test decode at runtime, not by browser name. AAC adds padding at the start, so the builder must record a trim offset.
- **Sources:** downloaded to a git-ignored cache; only finished assets and manifests are kept.

Size targets (**estimates**): first load at or below today's, with no samples before the first gesture. Piano about 15 MB in full, with a 2 MB starter layer playable first; other instruments 1–5 MB; spessasynth worklet 266 KB gzipped (measured, plus its 109 KB unminified main-thread file), loaded on demand.

## 5. Checks per phase

- `npm test`, Playwright, and the existing MIDI and tempo checks, plus a melodic-timing check (bug 3's test) that must show 0 scheduling error.
- Node tests for zones, crossfade, round robins and stealing; a 16-track dense-pattern dropout test.
- Old and new WAV renders of one phrase, with loudness and spectrum numbers. **You do the listening.**
- Guardrails that will fail if ignored: `DRUM-01`–`04` (only generated files in `samples/drums/`), copy lint (bans "MPC", "zero", "verified", "studio-grade"), design-lint ratchet.

## 6. Risks

- **Safari and iOS:** I can't test them here. Playwright's Windows WebKit has no Web Audio, so you need to try a real device each phase.
- **CSP is shared.** The spessasynth Vorbis (SF3) decoder calls `WebAssembly.compile`, which needs `'wasm-unsafe-eval'`. I'd add it for Beats only. SF2 may work without it (untested).
- **WAM plugins run as our code**, with access to the page and its storage. Hence the self-hosted allowlist.
- **iOS memory:** decoded samples are far larger than their files. Cap loaded layers on phones.
- **Trademarks:** "Fender Rhodes" and "Wurlitzer" labels change even if jRhodes3d is approved.
- **Size of the job:** Phase 5 is bigger than 0–4 combined and rebuilds most of the workspace UI.
- **Existing users' links and shortcuts** depend on `window.*` functions; I'll keep those names until each view is replaced.

## 7. Decisions (2026-12-02)

1. **Instrument files:** only manifests and a tiny default kit in the repo. Packs go on Cloudflare R2 from the start: CORS set, immutable cache headers, versioned paths (`/packs/salamander/v1/`). CI enforces a size budget (`scripts/check-beats-size.js`).
2. **jRhodes3d:** out for now; the preset is "FM Electric Piano".
3. **Drums:** keep our synthesized 808/909; add VCSL CC0 acoustic drums.
4. **Order:** 0, 1, 2, 2.5, 5a, 3, 4, rest of 5, 6.
5. **SoundFont:** MuseScore_General first, then FluidR3_GM, with the full COPYING/credits text in THIRD_PARTY_LICENSES. Not GeneralUser GS.
6. **Phase 6 (WAM plugins), 2026-12-02:** skipped for now. The WAM SDK and API repos have no LICENSE file (they only say MIT in package.json, and the SDK includes an MPL-2.0 file), and several example plugins are marked UNLICENSED or LGPL. Revisit if upstream adds licence files.
