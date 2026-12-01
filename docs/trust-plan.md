# Dangling Dice Studios: Four-Site Credibility & Testing Plan
Revised 2026-11-29 · replaces `games_trust_plan.md` (Games detail still applies; it's folded in below)

Sites: **Studio homepage** `apps/web` · **Games** `apps/games` · **Dev** `apps/dev` · **Beats** `apps/beats` · shared shell `packages/shared` · API `apps/api`

## Strategy in one paragraph
The homepage is already the model: plain copy, real screenshots, disclosures. It's also where the money is (Tutor Math Solver Pro). So: **(1)** remove every claim on every site that the code or data can't back up, **(2)** add the automated checks that stop those claims from coming back, **(3)** narrow each subsite to the one thing it does well, **(4)** do real-world testing and publish the evidence. Do the cleanup on all four sites in parallel. Do the field testing **one site at a time**, in revenue order: **Homepage → Beats → Games → Dev.**

---

## What I verified in the code (beyond the review)
| Site | Finding | Where |
|---|---|---|
| Dev | **The "Railway microVM sandbox" is fake.** `/ui/sandbox/run` returns hard-coded strings ("Booting Railway MicroVM… Provably Fair: VERIFIED (100%)"). The staff gate itself is sound (fails closed, constant-time compare), so the review's security worry about code execution doesn't apply. But it's theater. | `apps/api/routes/api.js:344+`, `apps/dev/index.html:596–630`, `apps/dev/src/main.js:882` |
| Dev | Internal pricing notes ("Matches the RapidAPI $9.99/$29.99 tier") | `apps/dev/index.html:553, 570` |
| Dev | "Defensive tip: timingSafeEqual" in user copy; the empty "Verified cloud infrastructure" section | `dev/index.html:334, 632–635` |
| Dev | Rx (FDA wording) and VPN promos on the dev page | `dev/index.html:690, 704` |
| Beats | **The scraper card comes from the DB seed**, not Beats code: `daas-scraper` (`isFeatured: true`, "Playwright Stealth… residential proxy failover") | `scripts/seed-projects.js:50–71` |
| Beats | "MPC" naming in UI ids/labels (Akai trademark) | `apps/beats/index.html:279, 1047`, `src/midiEngine.js` `MPC_PADS_CONFIG` |
| Games | Dice "provably fair" seed is generated **in the browser**; the leaderboard accepts any client-sent score | `games/src/main.js:1372, 1532`; `api/routes/v1Compute.js:492` |
| Games | EQ values contradict themselves (bands vs Dolby vs Sonar strings) | `games/src/gameData.js` (Warzone, lines 18–45) |
| Homepage | Title is "Tutor Math Solver"; "VPN · Coming soon" card | `apps/web/index.html:8, 248` |
| All | No tests for any front-end app; CI builds only `web` | `.github/workflows/ci.yml` |

---

## Phase 0: Remove what isn't true (all 4 sites, about 1 week, code only)

**Homepage (`apps/web`)**
- Pick one app name, **"Tutor Math Solver"**, and replace "Tutor Calculator/Explainer" (index.html, JSON-LD `name` line 56, Play listing).
- Swap the hero screenshot for a *finished* solution (not "Looking closely…"). Capture it on a real device.
- Show the Pro price after the trial. Delete the VPN card, or turn it into a Buttondown waitlist.
- Settle Rx Savings Watch's story: *caregiver med tracker* (what it is) vs. *savings*. Rename the app or rewrite the card to match.
- Keep the homepage as the Tutor landing page (it converts). **Don't add studio content to it.** The studio story goes on its own About page (below). The homepage gets only a footer link to it.

**About Dangling Dice Studios page (`apps/web/about.html`, new)**
Keep the landing page uncluttered; put the trust signals here instead.
- **Wiring** (same pattern as privacy/terms/tools):
  - add `about: './about.html'` to `apps/web/vite.config.js` `rollupOptions.input`
  - add `{ site: 'web', file: 'apps/web/about.html', options: { landmark: true } }` to `scripts/build-shell.js`
  - add an "About" link in the shared shell footer (`packages/shared/shell.js`), so all four sites link to `dangling-dice-studios.com/about` with one edit
  - add `/about` to `apps/web/public/sitemap.xml`, with its own title, description, canonical and OG tags
  - add JSON-LD `Organization` + `Person`
- **Content** (short, in your own voice, one screen on desktop plus one scroll):
  1. Who you are: name, a real photo, where you're based (Alabama is already in the terms) and a sentence on your background.
  2. Why the studio exists, and why the name "Dangling Dice". A real origin story is worth more than any feature list.
  3. What the studio makes: four one-line links (Tutor Math Solver, Rx Savings Watch, Beats, Games, plus Dev if kept). One sentence each; no badges, no eyebrow labels.
  4. How you work: "Everything is tested before it's claimed", linking to the Methodology and Changelog pages once they exist (Phase 3).
  5. Contact: an email, Discord, YouTube, and the Buttondown signup.
- **Leave out:** stats you can't back up, "team" language if it's just you (one real person beats an implied company), and "AI-powered" buzzwords.
- **Write it yourself.** Use Claude only for an edit pass afterwards. This page is the one place visitors look for a human voice.

**Games (`apps/games`)**: everything from the earlier plan's Phase 0:
- Soften the anti-cheat and 0ms claims, use one OmniSound name with a real SHA-256, drop all badges and hype tags.
- Add an inline affiliate line with the Amazon sentence, plain EQ band labels, the "Untested starting point" status pill and the `evidence` data model, and generate the EQ formats from a single source.
- **Dice arena:** remove it (recommended) or move it to the homepage as a plain toy without the "provably fair" wording. Remove or lock down `POST /v1/games/leaderboard/submit`.

**Dev (`apps/dev`)**
- **Delete the fake microVM playground**: the HTML section, the main.js runner, `/ui/sandbox/run`, and the `railwayMicroVMs` flag in `api.js`. Remove the "Staff" nav slot from the public shell (`packages/shared/shell.js` → `ddsShellStaffSlot`); keep the staff tools behind the Ctrl+K palette only.
- Delete the empty "Verified cloud infrastructure" section, the internal pricing notes and the timingSafeEqual aside. Hide the hero status/latency values until they're backed by a real health check (see Phase 2).
- **Narrow it to the schema converter + PII redactor.** Move the acreage, loan and chord sandboxes behind a single "More APIs on RapidAPI" link. Move the Rx and VPN promos off this page.
- Replace the PII demo data with obviously fake values (`555-0100`, `user@example.com`, card `4242 4242 4242 4242` labelled as a test number).

**Beats (`apps/beats`)**
- Set `daas-scraper` to `isFeatured: false` / `isAvailable: false` in `scripts/seed-projects.js` (or delete it), and **also update the live Mongo record**. Re-seeding alone won't change production. Filter showcase cards by `categoryGroup` so each subsite only shows its own projects.
- Rename "MPC" to "16-pad drum kit" everywhere a user can see it (internal ids can stay).
- **Fix the keyboard conflicts:** give the active instrument panel sole ownership of the keys, show which panel is active, and add a key-map overlay (`?` key). Delete the "Active Instrument Isolation" text note.
- Drop the decorative badges. Add a sample source/licence line next to the "not for resale" note.
- Move the extras (sample chopper, Euclidean, 808 designer, calculators) into a **Tools** tab. The main page keeps the sequencer, piano roll and export.

**Shared (`packages/shared`)**
- Cut the mono uppercase eyebrow labels down to at most one per page (`design.css`/`shell.css` and each index.html). Add one dice-themed design element. Then run `npm run lint:design:update`.
- Add an **About + contact** footer link on all four sites, pointing to the new `/about` page. It goes in the shared shell, so it's one edit. Footer only, not the top nav, so the headers stay clean.

## Phase 1: Automated checks so it stays fixed (about 3–4 days)
1. **Copy lint** (`scripts/lint-copy.js`, run in `npm test`). It fails on the banned list ("undisputed", "King", "100%", "zero", "ultra-", "pin-drop", "verified", "studio-grade", "MPC", "Staff only", "Matches the RapidAPI"). It runs on all four `index.html` files plus `gameData.js` and `studioCatalog.js`.
2. **Data contract tests** (node:test, like `apps/api/tests`):
   - games: `evidence` fields present, no `badge`, derived EQ strings match the bands
   - seed: no project shows up on a subsite outside its `categoryGroup`
3. **Playwright e2e** for all 4 apps: every button, copy, download and sandbox action works; there are no console errors; desktop + mobile; Chrome, Firefox and **WebKit** (catches the Safari Web MIDI gap on Beats). For Beats, also check that a key press triggers only the active panel.
4. **API tests:** `/ui/sandbox/run` is gone (404); the leaderboard rejects scores the client makes up (or is gone); rate limits apply to the anonymous `/v1/*` calls (extend `apps/api/tests/security_regression.test.js`).
5. **CI:** build all four apps (`npm run build`) and run lint-copy, Playwright and `scripts/audit-links.js`.

## Phase 2: Real-world testing, and where to get it done
Run these in order. Each block says **what to test → which tool or service → what to publish.**

### 2A. Homepage / Tutor Math Solver (first, because it earns money)
- **Accuracy:** build a test set of 200 problems across algebra, fractions, geometry and calculus, using public worksheets (Khan Academy and OpenStax exercise sets are free). Record the % correct with the right steps. *Publish:* "We checked 200 problems; 94% fully correct. Here's where it struggles."
- **Real-device testing:** **Firebase Test Lab** (free tier, real Android devices) and **Google Play pre-launch reports** (automatic in the Play Console).
- **Usability:** recruit 5–8 students through **Prolific** (filter by student status) or local tutoring groups, and screen-record them solving 3 problems. **Maze** or **Lookback** for unmoderated sessions.
- **Store page:** Play Console **store listing experiments** (A/B test the screenshots and short description). Pursue real ratings with Google's **in-app review API** after a successful solve.
- **Rx Savings Watch:** if it stores health data, check the Play **Data safety** form against what the app actually collects, and the **FTC Health Breach Notification Rule** (it applies to non-HIPAA health apps).

### 2B. Beats
- **Cross-browser/device:** **BrowserStack** or **LambdaTest** (free open-source plans) for real Safari/iOS/Android; **caniuse.com** for the Web MIDI support notes. Publish a "Works in" table.
- **Audio correctness:** export a 120 BPM loop and check the tempo and timing drift in **Audacity** or **REW**; open the exported .MID in **MuseScore** or **Reaper** (free trial) to confirm the notes and tempo.
- **Latency:** measure key-press-to-sound latency with the loopback method (Audacity recording the mic and output together). Publish it per browser.
- **Users:** 5 producers from **r/WeAreTheMusicMakers**, **r/makinghiphop** or the Discord make a beat in 10 minutes; screen-record it. This becomes the demo video.
- **Licensing:** confirm the source and licence of every sample and SoundFont (`packages/shared/licenses` already exists, so audit it), and only then sell packs.

### 2C. Games: same as the earlier plan's Phase 2, for 3 games (Warzone first)
- **EQ:** record with OBS/Audacity, analyze in **REW** / **Sonic Visualiser**, use **AutoEQ** / **squig.link** for headphone targets.
- **Blind tests:** an ABX/direction page on your site, or **foobar2000 ABX**. Testers from game subreddits and Discords, or **Prolific** (n ≥ 20).
- **Controllers:** **gamepad-tester.com**, **Aim Lab**.
- **FPS:** **CapFrameX**, **PresentMon**, **FrameView**.
- **Pro settings:** cite **prosettings.net** / **specs.gg** with a date.
- **OmniSound:**
  - own repo, with GitHub Actions builds plus `attest-build-provenance`
  - signing through **SignPath Foundation** (free for open source) or **Azure Trusted Signing**
  - **VirusTotal** per release, false positives to **Microsoft WDSI**
  - a clean-machine run in **Windows Sandbox**/VM with **Process Monitor** + **TCPView**
  - a dated unranked anti-cheat log, and a check of each game's ToS on audio-assist tools

### 2D. Dev (last; lowest revenue)
- **PII redactor accuracy:** benchmark against a labelled dataset (the **ai4privacy pii-masking** datasets on Hugging Face) and against **Microsoft Presidio** as the free baseline. Publish precision and recall per entity type. This is your strongest selling point if the numbers are good, and an honest "where it misses" if they aren't.
- **Schema converter:** run it against a corpus of real JSON (public API samples) and check the generated Zod/SQL compiles. Compare with **quicktype**.
- **Uptime/latency:** replace the fake hero stats with a real status page from **Better Stack**, **UptimeRobot** (free) or **Cloudflare health checks**. Publish its history.
- **Load and abuse:** use **k6** (free, scriptable) to confirm the rate limits hold; the `postman:performance-testing` tooling works too. Have someone outside run OWASP **ZAP** baseline scans.
- **Docs:** check the OpenAPI spec with **Spectral** lint and make sure every example in the docs is a real captured response.

## Phase 3: Publish the evidence (per site, after its Phase 2 block)
- **All sites:** a Methodology/"How we test" page, a changelog, and a corrections log. Add dates and versions to every result. Use a dated "Tested on" pill wherever a claim appears.
- **Homepage:** the accuracy report, real ratings, a sample solution, the Pro price. The studio story stays on `/about`.
- **About page:** link the new Methodology, Changelog and corrections pages from section 4, and add one dated "Recently" line (the latest test or release) so the page shows the studio is active.
- **Beats:** a demo video, example beats and a downloadable example .MID, the "Works in" browser table, then a free taster pack → email list → paid packs.
- **Games:** per-game static pages (`/warzone/` via a build script feeding Vite multi-page input, with `history.pushState` on switch), evidence assets, the OmniSound Security & Safety page.
- **Dev:** the status page, the PII benchmark page, versioned docs, published limits, data retention for PII, and a `security.txt` contact.
- **Web QA, every site:** **PageSpeed Insights**, **WebPageTest**, **axe DevTools/WAVE**, **opengraph.xyz**, **Google Search Console**.

## Phase 4: Money & community (ongoing)
- **Homepage:** Play listing experiments, SEO problem-type pages that funnel to the app, short videos, email cross-sell.
- **Beats:** sample/MIDI packs (only after the licensing audit), then a Pro tier. No display ads.
- **Games:** per-headphone EQ pages, a "worked / didn't work" feedback widget (`apps/api` + Turnstile), Discord, outside reviewers.
- **Dev:** if the PII benchmark is strong, a log/LLM-prompt redaction tier with volume pricing. Otherwise keep the RapidAPI listings passive and use the page as a portfolio.

---

## Critical files
- `apps/web/index.html` (title, JSON-LD, hero screenshot, VPN card, Rx card)
- New `apps/web/about.html`, plus `apps/web/vite.config.js` input, `scripts/build-shell.js` entry, `apps/web/public/sitemap.xml`
- `apps/games/src/gameData.js`, `src/main.js`, `index.html`, `vite.config.js`
- `apps/dev/index.html` (334, 553, 570, 596–635, 690, 704), `src/main.js` (~882), `src/apiStudio.js`
- `apps/beats/index.html` (279, 1047), `src/main.js`, `src/midiEngine.js`, `src/quickPads.js` (key handlers)
- `apps/api/routes/api.js` (sandbox + flags), `routes/v1Compute.js` (leaderboard, rate limits)
- `scripts/seed-projects.js` + the **live DB record** for daas-scraper
- `packages/shared/shell.js`, `design.css`, `licenses/`
- New: `scripts/lint-copy.js`, `apps/*/tests/`, Playwright config, `.github/workflows/ci.yml` updates

## Verification
- `npm test` passes: API tests, design lint, shell check, **new copy lint**, data contracts.
- `npm run build` builds all 4 apps; the Playwright suite passes on Chromium, Firefox and WebKit, desktop + mobile.
- Manual pass on each live subdomain after deploy:
  - no "Staff", "microVM", "MPC", "provably fair", scraper card, empty sections or internal notes
  - each page has an About/contact link and an affiliate disclosure next to each buy link
- `/about` loads directly with its own title and OG preview (check on opengraph.xyz). The footer link on all four subdomains reaches it. `node scripts/build-shell.js --check` passes. The homepage gained no new sections.
- `curl -X POST …/ui/sandbox/run` → 404; a forged leaderboard POST is rejected; k6 shows the rate limits working.
- Lighthouse ≥90 (perf, a11y, SEO) on each homepage. axe reports 0 serious issues.
- **Per-site definition of done:** at least one published, dated, repeatable test result linked from the page:
  - Homepage: the accuracy report
  - Beats: the browser table + demo
  - Games: the Warzone blind test
  - Dev: the PII benchmark

## Order of work
Week 1: Phase 0 on all four sites (small PRs, one per site) → Week 2: Phase 1 → then Phase 2/3 **Homepage → Beats → Games (Warzone) → Dev**, one site at a time → Phase 4 ongoing.

---

# TRACKER
Tick a box by changing `[ ]` to `[x]`. Each item is one small, checkable task.

## Phase 0: Remove what is not true (Week 1)

### Homepage (`apps/web`)
- [x] Use one app name ("Tutor Math Solver") in the page copy, JSON-LD and Play listing (page + JSON-LD done; Play listing, screenshots and in-app text are yours)
- [ ] Replace the hero screenshot with a finished solution captured on a real device (needs a real-device capture)
- [x] Show the Pro price after the trial (3-day trial, then $2.99/mo or $29.99/yr: homepage, llms.txt, tutor-calculator)
- [x] Remove the VPN card, or turn it into a Buttondown waitlist (removed on all four sites)
- [x] Decide Rx Savings Watch's story (caregiver tracker or savings) and make the name and card match (medication tracker with refill reminders and generic alerts; homepage, JSON-LD, llms.txt, About, affiliate API)
- [x] Confirm no new sections were added to the homepage

### About page (`apps/web/about.html`)
- [x] Write the copy yourself: who you are, the "Dangling Dice" origin, what you make, how you work, contact
- [x] Add a real photo (2026-11-30: added apps/web/public/images/jacob-founder.jpg to apps/web/about.html)
- [x] Create `about.html` and add it to `apps/web/vite.config.js` input
- [x] Add an entry to `scripts/build-shell.js`
- [x] Add title, description, canonical and OG tags
- [x] Add JSON-LD `Organization` + `Person`
- [x] Add `/about` to `apps/web/public/sitemap.xml`
- [x] Add the "About" link to the shared footer (`packages/shared/shell.js`) (footers are per page, so added to each site footer)

### Games (`apps/games`)
- [x] Rewrite the anti-cheat copy as an honest caveat (index.html:185, 243)
- [x] Remove the "0ms delay" and "zero input lag" claims
- [x] Use one name, OmniSound, and rename the release asset (release file is OmniSound.exe; release notes updated 2026-11-29: "Loud-Noise Limiting" instead of "Hearing Protection", SHA-256 published)
- [x] Show the real SHA-256 next to the download (GitHub release digest shown under the download button)
- [x] Remove `badge` from all 20 games
- [x] Rewrite the gear tags as facts; remove "Studio tested", "King" and unsourced ratings
- [x] Put an inline affiliate disclosure with the Amazon sentence next to each "Check deal"
- [x] Replace overclaiming EQ band labels with plain frequency ranges; fix the truncated tile text
- [x] Move WASAPI and WS_EX_TRANSPARENT details to a docs/FAQ block (removed from user copy)
- [x] Check whether Dolby Access has a custom EQ, then relabel or remove the "Copy Dolby Atmos" button (relabelled "approximate"; still confirm on a real Xbox)
- [x] Change "Verified competitive sensitivity" to "Suggested starting points"
- [x] Check that each `steam://controllerconfig` link resolves; remove the fake ones (all 20 were made-up IDs; removed)
- [x] Add the `evidence` data model and the "Untested starting point" status pill
- [x] Store each EQ once and generate the Peace, Sonar and Dolby strings from it
- [x] Remove the dice arena (or move it to the homepage without the "provably fair" wording)
- [x] Remove or lock down `POST /v1/games/leaderboard/submit` (locked down in Phase 1: API key or RapidAPI proxy secret, range checks, stored unverified)

### Dev (`apps/dev`)
- [x] Delete the fake microVM playground (dev/index.html:596–630, main.js ~882)
- [x] Delete `/ui/sandbox/run` and the `railwayMicroVMs` flag (`apps/api/routes/api.js`)
- [x] Remove the public "Staff" slot from the shell; keep staff tools behind Ctrl+K only
- [x] Delete the empty "Verified cloud infrastructure" section
- [x] Remove the "Matches the RapidAPI $X tier" notes (lines 553, 570)
- [x] Remove the timingSafeEqual "Defensive tip" (line 334)
- [x] Hide the hero status and latency values until there's a real health check (kept: it is a real /v1/health check; dropped the "engines" count)
- [x] Narrow the page to the schema converter + PII redactor; link the rest to RapidAPI
- [x] Move the Rx and VPN promos off the page
- [x] Replace the PII demo data with obviously fake values

### Beats (`apps/beats`)
- [x] Remove or unfeature `daas-scraper` in `scripts/seed-projects.js`
- [x] Update the **live database** record for `daas-scraper` (done by you)
- [x] Filter showcase cards by `categoryGroup` on each subsite (Beats catalog now shows only Beats & Audio items)
- [x] Rename "MPC" to "16-pad drum kit" in all visible text
- [x] Fix the keyboard conflicts so only the active panel gets the keys (keyboardOwner.js; checked in a headless browser)
- [x] Add the active-panel highlight and a `?` key-map overlay (on-screen "Keyboard plays:" chip; no ? overlay yet)
- [x] Delete the "Active Instrument Isolation" note
- [x] Remove the decorative status badges
- [x] Add a sample source and licence line (names sources only; licences still to audit (Phase 2B))
- [x] Move the extras into a Tools tab (already tabbed; renamed to "Tools")

### Shared (`packages/shared`)
- [x] Use at most one mono uppercase eyebrow label per page
- [x] Add one dice-themed design element (per-site die-face shell mark (1-4 pips) and a pip section divider)
- [x] Run `npm run lint:design:update` (not needed: lint passes with no regressions)

## Phase 1: Automated checks (Week 2)
- [x] `scripts/lint-copy.js` with the banned-phrase list, wired into `npm test` (15 phrases, 7 files; `npm run lint:copy`)
- [x] Games data contract test (`evidence`, no `badge`, EQ strings derived from bands) (apps/api/tests/gamesData.test.js)
- [x] Seed test: no cross-site projects (apps/api/tests/seedData.test.js; shared itemBelongsOn())
- [x] Playwright set up for all 4 apps (Chromium, Firefox, WebKit; desktop + mobile) (5 projects: Chromium, Firefox, WebKit, Pixel 7, iPhone 14; `npm run test:e2e`)
- [x] Playwright: every button and copy action works, no console errors (button sweep on every page, clipboard + download checks on Games, live sandbox calls on Dev)
- [x] Playwright: Beats keys trigger only the active panel
- [x] API test: `/ui/sandbox/run` returns 404 (apps/api/tests/phase1Api.test.js)
- [x] API test: forged leaderboard score rejected (or endpoint removed) (anonymous, spoofed RapidAPI and impossible scores all rejected)
- [x] API test: rate limits on anonymous `/v1/*` calls (301st request gets 429; X-Forwarded-For does not reset it)
- [x] CI: build all 4 apps and run lint-copy, Playwright and `audit-links.js` (.github/workflows/ci.yml; green on GitHub for PR #3 on 2026-11-29: 141 Playwright tests passed across 5 browser setups; actions on v7, Node 22)

## Phase 2: Real-world testing

### 2A. Homepage / Tutor Math Solver
- [x] Build a 200-problem test set (Khan Academy and OpenStax) (evals/tutor-accuracy: 200 original problems on OpenStax topics, answers computed with SymPy)
- [x] Score accuracy and log the failure types (evals/tutor-accuracy/RESULTS.md, run 4 on 2026-12-01 = the figure to publish: 199/200 typed on the live version, photos 10/14; the one typed miss is a factoring sign slip. Run 3 on 2026-11-29 had the same totals, with a swapped (x, y) pair as its miss)
- [ ] Firebase Test Lab run on real Android devices
- [ ] Review the Play pre-launch report
- [ ] 5–8 student usability sessions (Prolific, Maze or Lookback)
- [ ] Start a Play store listing experiment
- [ ] Add the in-app review prompt after a successful solve
- [ ] Rx: check the Data safety form against what the app actually collects
- [x] Rx: check the FTC Health Breach Notification Rule (done 2026-11-29; write-up kept private)

### 2B. Beats
- [ ] BrowserStack/LambdaTest run (Safari, iOS, Android)
- [x] Check Web MIDI support on caniuse and write the browser notes (evals/beats/README.md: Chrome/Edge/Firefox/Opera desktop and Chrome Android yes; Safari, iOS, Firefox Android no; in-app message updated)
- [x] Check tempo and drift on a 120 BPM export in Audacity (automated instead: 64 s take at 120 BPM, 0 ppm tempo error, 0.02 ms drift, 0.03 ms worst jitter)
- [x] Check an exported .MID in MuseScore or Reaper (checked with the mido library: fixed drums on channel 1, merged tracks, 16th-only piano notes, a tempo crash and off-beat Euclidean patterns)
- [ ] Measure key-to-sound latency per browser
- [ ] 5 producer sessions (r/WeAreTheMusicMakers, r/makinghiphop) with screen recordings
- [x] Audit the source and licence of every sample and SoundFont (`packages/shared/licenses`) (packages/shared/licenses/SOUNDS.md, 2026-11-29: FluidR3 CC BY 3.0, credited; 10 drum samples from Tone.js/JavaScript30 have no licence, plus 1 unknown; the free kit had a copied JavaScript30 clap, now synthesized. All 11 in-app drums since replaced with our own synthesis, `scripts/generate-drum-samples.js`, checked byte for byte by `apps/api/tests/drumSamples.test.js`)

### 2C. Games (Warzone first, then CS2, Valorant)
- [ ] Record footsteps, gunfire and explosions with OBS/Audacity; log the patch
- [ ] Spectrum analysis in REW / Sonic Visualiser; set the bands from the data
- [ ] Per-headphone correction (AutoEQ / squig.link) for 2–3 headphones you own (2026-11-30: 1 of 2–3 done — Razer BlackShark V2 HyperSpeed, checked by ear; add more to apps/games/src/headphoneData.js)
- [x] Build the ABX/direction test page (2026-11-30: live at apps/games/abx.html with exact one-tailed binomial p-value scoring & JSON log export)
- [ ] Run the blind test with n ≥ 20 (Reddit, Discord or Prolific)
- [ ] Controller drift log (gamepad-tester.com)
- [ ] Aim Lab drill, 5 sessions, default vs. recommended
- [ ] FPS benchmarks (CapFrameX/PresentMon), 3–5 runs each
- [ ] Source every pro setting (prosettings.net / specs.gg) with a date
- [x] OmniSound: separate repo with source and changelog (2026-11-30: public MIT repo at https://github.com/jacobyancey-bit/omnisound)
- [x] OmniSound: GitHub Actions build + build provenance attestation (2026-11-30: Windows x64 single-file + SHA-256 build passing on GitHub Actions)
- [ ] OmniSound: code signing (SignPath or Azure Trusted Signing)
- [ ] OmniSound: VirusTotal report per release
- [ ] OmniSound: clean-machine run with Process Monitor + TCPView
- [ ] OmniSound: dated unranked anti-cheat log + ToS check per game
- [ ] OmniSound: CPU, RAM and latency overhead + 8-direction radar accuracy

### 2D. Dev
- [x] PII benchmark vs. ai4privacy datasets and Microsoft Presidio (2026-11-30: run on NVIDIA Nemotron-PII instead, because ai4privacy's license is non-commercial only; 100,000 records vs. Presidio 2.2.366; results in evals/pii-benchmark/RESULTS.md)
- [x] Schema converter run against real JSON; output compiles; compared with quicktype (2026-11-30: 220 files from quicktype's Apache-2.0 corpus vs. quicktype-core 26.0.0; results in evals/schema-benchmark/RESULTS.md)
- [x] Real status page (UptimeRobot / Better Stack) (2026-11-30: live at https://stats.uptimerobot.com/tdl3EugDJc, linked from Dev footers and /methodology)
- [x] k6 load + rate-limit test (2026-11-30: production run — 490 requests, 0 5xx, anonymous 300/15 min limit held exactly with clean 429s; /v1 p95 297 ms missed the 250 ms target, mostly network RTT (/live p95 269 ms); results in evals/load-and-security/RESULTS.md, linked from /methodology)
- [x] OWASP ZAP baseline scan (2026-11-30: GitHub Actions ZAP Passive Baseline run 46488401471 against dev.dangling-dice-studios.com — 0 failures, 53 passed; hardened Helmet CSP & HSTS preload in apps/api/server.js)
- [x] Spectral lint on the OpenAPI spec; replace the docs examples with real responses (2026-11-30: Spectral runs in CI; 34 of the 42 endpoints in openapi.json (55 operations across all six specs) have real captured responses, checked against the API in CI; 8 that need a database, Stripe, R2 or the internet, report live connections, or return an image keep hand-written docs)

## Phase 3: Publish the evidence
- [ ] Methodology page
- [ ] Changelog page
- [ ] Corrections log
- [ ] Homepage: accuracy report, real ratings, sample solution (accuracy section added 2026-11-29, re-tested 2026-12-01: 199/200 typed, 10/14 photos, links to RESULTS.md; ratings and sample solution still to do)
- [ ] About: link the Methodology and Changelog pages, add a dated "Recently" line
- [ ] Beats: demo video, example .MID, "Works in" table, free taster pack (2026-11-30: "Works in" table on the Beats page from caniuse data, the free loop as an example .MID, free WAV loop and one-shots already up as the taster pack; demo video still to do)
- [x] Games: per-game static pages with `pushState` (2026-11-30: `?game=<id>` deep linking with `history.pushState` & `popstate`)
- [ ] Games: evidence assets on the Warzone page
- [x] Games: OmniSound Security & Safety page (2026-11-30: published at apps/games/omnisound-security.html)
- [ ] Dev: status page, PII benchmark page, versioned docs, limits, retention terms, `security.txt` (2026-11-30: PII benchmark page at /pii-benchmark and `security.txt` on the main and Dev sites done; plan limits enforced and the limits and retention page at /limits done 2026-11-30; status page and versioned docs still to do)
- [ ] QA each site: PageSpeed ≥90, WebPageTest, axe/WAVE 0 serious, OG check, Search Console (2026-11-30: Lighthouse mobile on all 4 homepages + 5 key pages — every score ≥91, homepages perf 98/91/99/100; axe WCAG 2.2 AA on all 16 public pages in light and dark — only Beats failed (unlabelled controls, accent-on-dark text contrast, shell outside a landmark), fixed; OG: added twitter:card to 15 pages and OG tags to /privacy and /terms. Beats best-practices 82 is from Cloudflare's injected challenge script, not our code. WebPageTest and Search Console still to do)

## Phase 4: Money & community (ongoing)
- [x] Homepage: SEO problem-type pages (2026-11-30: live — /math/ with 6 guides (linear, quadratic, systems, factoring, derivatives, fractions), each with checked worked examples and that topic's Tutor score from the published run in evals/tutor-accuracy/RESULTS.md, now run 4)
- [ ] Homepage: short videos + email cross-sell
- [ ] Beats: paid sample/MIDI packs (after the licence audit)
- [ ] Beats: Pro tier
- [x] Games: per-headphone EQ pages (2026-11-30: live at /headphones/ — Razer BlackShark V2 HyperSpeed, AutoEQ correction of the RTINGS B&K 5128 measurement, checked by ear on our own unit; Equalizer APO file, 10-band version and game-combined downloads)
- [x] Games: "worked / didn't work" widget (API + Turnstile) (2026-11-30: live — POST /api/games/feedback with Turnstile + 10/hour per-IP limit, public tallies at /api/games/feedback/summary, notes private, no IP stored)
- [ ] Games: Discord + outside reviewers
- [ ] Dev: decide between a paid PII tier and keeping it as a portfolio, based on the benchmark

## Done when
- [ ] `npm test` and `npm run build` pass; Playwright is green on all browsers
- [ ] No fake or internal content on any live site; `/about` linked from every footer
- [ ] Homepage: accuracy report published
- [ ] Beats: browser table + demo published (browser table published 2026-11-30; demo video still to do)
- [ ] Games: Warzone blind test published
- [x] Dev: PII benchmark published (results in evals/pii-benchmark/RESULTS.md and on dev.dangling-dice-studios.com/pii-benchmark, 2026-11-30)
