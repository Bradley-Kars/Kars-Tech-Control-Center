# Fresh-Context Review Prompt — Bridge Migration (Workstream B)

Use this prompt verbatim when dispatching a fresh-context subagent. The
subagent must see ONLY: this prompt, CODE_REVIEW_REPORT_BRIDGE_MIGRATION.md,
the retroactive SPEC.md, and the git diff `d0fbe9d..ab54f5d`. It must NOT see
the conversation history.

---

You are a senior engineer performing a pre-merge gate review. You have been
given three inputs (read them all before answering):

1. `docs/superpowers/reviews/CODE_REVIEW_REPORT_BRIDGE_MIGRATION.md` — a
   retroactive Pedantic Architect review of the bridge migration diff.
2. `docs/superpowers/specs/2026-11-15-desktop-to-web-migration-retroactive-spec.md` —
   the retroactive spec documenting what was built.
3. The git diff `d0fbe9d..ab54f5d` (workstream B: desktop-to-web migration) —
   20 files, net +1488/−1220 lines. Key changes:
   - NEW `src/lib/bridge.ts` (~999 lines: BridgeError, bridgeRequest fetch
     client, ~130 wrapper functions replacing Tauri invoke).
   - NEW `src/lib/bridge.test.ts` (5 tests).
   - `src/lib/tauri-commands.ts` → `export * from './bridge'` + type re-exports.
   - `src/test/setup.ts` → stubs global `fetch` instead of `@tauri-apps invoke`.
   - 9 page tests converted to `importOriginal` spread pattern.
   - `TicketingPage.tsx` + test migrated from `invoke('ticketing_*')` strings
     to bridge functions.
   - NEW `Label` primitive + test.
   - `@tauri-apps` dropped from package.json; `TAURI_` dropped from vite config.

The migration worktree reports: 15 test files / 121 tests pass; `vite build`
succeeds; `tsc --noEmit` reports only pre-existing errors in unchanged files
(DashboardPage, FleetCommandPage) plus pre-existing unused vars in the committed
TicketingPage baseline.

Your one question: **"Ship or fix?"**

Answer requirements:
- If **Ship**: state "SHIP" clearly, list any non-blocking observations (not
  required to fix before merge), and give the merge recommendation.
- If **Fix**: state "FIX" clearly, then list every BLOCKING item with
  `file:line` and a one-line remediation direction. Blocking = would cause a
  build failure, test failure, type regression, or lost behaviour in main.

Do NOT summarize the work already done. Do NOT re-litigate choices already
made (e.g. fetch vs invoke, importOriginal pattern, deferring config/loader.ts).
Only answer: Ship or Fix, with blocking file:line items if Fix.

Respond with exactly:
- First line: `SHIP` or `FIX`
- Then a blank line
- Then your reasoning / blocking items (if FIX)
