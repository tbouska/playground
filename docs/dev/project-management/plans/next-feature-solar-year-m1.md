# Worktree plan: solar-year M1 (Earth pilot)

Scope: spec 00019-solar-year, tasks T-021 to T-044 only, in `edu/solar-year`. No new spec, no other app.
Each step below is one fresh session. A session ends at its checkpoint: tick the tasks in `tasks.md`, commit, then stop.
Start each session with: `/specflow:spec-workflow continue spec 00019-solar-year`, then say which step you run.

1. Decide the SvelteKit 3 design differences (design amendment or implementation notes) DONE 2026-12-23.
   Source: "Open items" 2 in `specs/00019-solar-year/m0-evidence.md`.
   Recommended: accept as implementation notes. An amendment of `design.md` stales the design and tasks approvals.
   Do this before step 2 so a session does not stop on a stale plan.
2. Session A: T-021 to T-024 (messages, formatting, preferences, observer presets) DONE 2026-12-23.
   Checkpoint: `npm test`, `npm run check` and `npm run build` pass; T-021 to T-024 checked with Outcome lines.
   T-024 supplies the site table and the `resolveObserver` seam that T-019 left open.
3. Session B: T-025 to T-027 (scenario bar, day rows and event table, delta plot) DONE 2026-12-23.
   First use of the worker. Add a Playwright check that a real Worker answers under the CSP, and Back/Forward restores the link.
   Checkpoint: same three commands plus `npx playwright test`.
   From Session A, when T-025 creates the store: call `store.setLang` from `LangSwitch`.
   Dispatch `set-clock`, then `set-observer`, for a custom site from `createCustomSite`.
   Refuse a link with an unknown preset id (observer or compare) as `invalid`.
   T-027: `initialState` sets `magnifyK` 1; the design and `Prefs.magnify` say 10.
4. Session C: T-028 to T-031 (clock and noon panels, sundial, teaching variants and analemma, site comparison) DONE 2026-12-24.
   Annual and analemma groups stop returning `group-unavailable`.
   From Session B: a new result group or compare slot must join the slot list of `ui/session.svelte.ts`,
   or its views never swap in. Pick dates with `selectInstant`; show times with `wallAt` or `toMinute`.
   Checkpoint: same four commands.
5. Session D: St Lucy lesson, Calendar, How we know, start screen, progress (T-032 to T-036) DONE 2026-12-25.
   The lesson and source records are T-032.
   T-032 must record the USNO and Horizons terms of use (open item 5 of the M0 evidence).
   Checkpoint: same four commands.
>>> 6. Session E: T-037 to T-040 (service worker, offline status, size gate, privacy and CSP checks)
   Use `$app/manifest`, `$app/env` and `$app/paths`, not `$service-worker`. Add the service worker URL to the `pages.yml` smoke step.
   Gap found in Session B: `design.md` puts custom coordinates in a link only after a share preview, and no task
   builds one (`design.md` line 205). Today they are in the address bar.
   Decided 2026-12-24 (user): build the preview with T-040, no design change. The address bar leaves out custom
   coordinates; a Share button shows what the link holds, then copies it. Reload and Back must still restore a
   custom place (for example from history state). Check in a browser test: the address holds no coordinates
   before the learner confirms. If `tasks.md` needs a new task, that needs a tasks re-approval.
   From Session C: a comparison place in a link can be custom (`view.compare`), so hide its coordinates too.
   From Session D: offline status on every route is not built (REQ-010 criterion 3 is half met); T-038 adds it.
   Checkpoint: same four commands plus the size gate.
7. Review the Czech text (waiting for the user)
   Wait check: `false`
   Why: the strings in `messages/cs.json` are agent drafts, and step 9 publishes them (A7 in `tasks.md`).
   Decided 2026-12-25 (user): developer-only review, by the user.
   Do: the user reads the lesson and the strings in `edu/solar-year/src/lib/content/messages/cs.json` and corrects them.
   Check: the reviewer and the date are recorded for `m1-evidence.md`.
   Order: after step 6, because steps 5 and 6 both add Czech strings; step 8 records the review.
   Strings that step 8 adds need a second look by the user before step 9 publishes them.
   From Session D: also read the verse and English sense in `content/lessons/st-lucy.json`. The verse as worded
   was not found in a source; Čelakovský 1852 has "Lucie noci upije (a dne nepřidá)." Keep it "candidate" or change it.
   From Session D: no explicit data license was found for JPL Horizons; its reference values are already in the
   public repo (`tests/fixtures/horizons-sun.json`). See `m0-evidence.md`, open item 5.
   Decided: keep those values, with the citation. Why: no term found forbids it. Undo: delete the fixture and its test.
8. Session F: T-041 to T-044 (accessibility suite, performance, print, final verification)
   Writes `m1-evidence.md`. T-042 needs CPU slowdown calibration (A6).
   The Czech text reviewer (A7) is the user; see step 7.
   Not checked in Session B, for T-041: screen reader and narrow screen.
   2026-12-24: the browser suite passed 31 of 31 in Playwright WebKit (with Option+Tab, Safari's default for buttons).
   Firefox crashes on start in the agent sandbox: open Light & Time in Firefox once (waiting for the user).
   Not checked in Session C, for T-041: screen reader for the new panels (VoiceOver pass of T-041).
   2026-12-25: WebKit passed 50 of 51; the one failure is the Tab test, which passes with Option+Tab.
   2026-12-25, for T-042: without a worker no task is over 50 ms on a day change. At 4x CPU slowdown the load
   has one task of about 120 ms, with or without a worker.
   Not checked in Session D, for T-041: screen reader for Calendar and How we know; WebKit and Firefox.
   Checkpoint: same four commands; every box under "Completion criteria" in `tasks.md` is ticked except the deploy line.
9. Merge `feature/solar-year-m1` to `master` and push
   Waits for step 8. A push to `master` starts the Pages workflow.
   Check the Pages run, its smoke step, and the Solar year CI run; direct requests to all routes and `poker/` return 200.
   Then tick the last box in `tasks.md` and run `validate_spec.py status` (the spec must show no open task).
10. Clean up: remove this worktree and branch, the scratch files and this plan
   Run `git worktree remove` from the main checkout, then `git branch -d feature/solar-year-m1`.
