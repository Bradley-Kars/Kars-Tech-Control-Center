# Brainstorming Options — Kars-Tech-Control-Center

**Workstreams selected by user:** A (ticketing, PLANNING_MASTER.md Tasks 1-6) and B (finish desktop-to-web migration). Both start from the same clean baseline (`d0fbe9d`) in isolated worktrees (`.worktrees/ticketing`, `.worktrees/migration`). They touch mostly disjoint files (ticketing page/mockData vs. bridge layer `tauri-commands.ts` + `config/loader.ts`), so they can be sequenced safely: A first (smaller, fixes a crashing page, quick user value), then B.

---

## Workstream A — Ticketing (Tasks 1-6: data models, lifecycle state machine, CLI commands)

**Current state:** `src/components/ticketing/TicketingPage.tsx` is a pure-web page that POSTs to a bridge (`/tickets`, `/tickets/{id}/worklog`, `/tickets/{id}/status`) with meta-tag URL/token config and an offline/mock fallback. `src/components/ticketing/mockData.ts` has pure, testable helpers (`computeOverview`, `invoiceForTicket`, `fetchMockOverview`). The CLI (`cli/`, Rust MCP server) has alert ticketing tools but no `ticket new`/`client new`/`ticket status` commands. The page has a CRITICAL crash (`dataForDetail` undefined) and imports a missing `Label` component.

### Approach A1 — Web-first ticketing on the bridge (RECOMMENDED)
Fix the crashing page, make it fully functional end-to-end over the existing bridge contract, and model clients/devices/users + lifecycle state machine + type/priority enums + auto-assignment in the web layer. The bridge endpoints the page already calls (`POST /tickets`, `/worklog`, `/status`) become the contract; no new Rust backend required.
- **Trade-offs:** Fast, low risk, uses the existing fetch pattern and `useResource` hook; delivers a working ticketing UI immediately. Deferring the Rust CLI `ticket new`/`status` commands means PLANNING_MASTER.md's "CLI" wording is satisfied later (the MCP `mc_alert_create` tool already covers alert ticketing).
- **Effort/risk:** Low-medium. One worktree, ~10-15 TDD tasks.

### Approach A2 — CLI-first ticketing (Rust `master_control_lib::commands`)
Implement `ticket new`, `client new`, `device new`, `user create --admin`, `ticket status` transitions in Rust (`cli/src/tools.rs` → `master_control_lib::commands`), persisted as YAML frontmatter + markdown body per PLANNING_MASTER.md Task 1, with the web page as a later consumer.
- **Trade-offs:** Matches PLANNING_MASTER.md wording literally, but requires building a parallel Rust ticketing backend + file store that doesn't exist, plus a web→CLI bridge. High risk, slow, duplicates the bridge contract the page already uses.
- **Effort/risk:** High.

### Recommendation
**A1.** The codebase is web-first; the bridge contract already exists in the page; the immediate user-visible defect is the crashing ticketing page. A1 fixes it and builds the model on top with minimal new surface. A2 is deferred.

---

## Workstream B — Desktop-to-web migration (finish what `src-tauri/` deletion started)

**Current state:** `src-tauri/` deleted from working tree; `package.json` still has a `tauri` script and `vite.config.ts:12` keeps `envPrefix: ['VITE_', 'TAURI_']`. `src/lib/tauri-commands.ts` (~838 functions) wraps every operation in Tauri `invoke()`. `src/config/loader.ts` reads Node `fs` from disk. Nothing in the frontend bundle resolves without Tauri/Node.

### Approach B1 — Incremental `invoke()`→fetch replacement (RECOMMENDED)
Add a typed bridge client (`src/lib/bridge.ts`: fetch + timeout + consistent error shape). Replace `tauri-commands.ts` functions domain-by-domain (servers → stats → docker → storage/system/network → services → alerts → metrics → terminal → opencode), replacing `config/loader.ts` with a public-config loader. Drop `@tauri-apps` refs and the Tauri vite config. Each domain is a verifiable, committable task; the `useResource` hook (`src/hooks/useResource.ts`) is the reuse target.
- **Trade-offs:** Incremental, testable per domain, low risk, no Tauri runtime to preserve (already deleted). Requires deciding the bridge endpoint shape (the ticketing page already implies `/tickets` etc. with `X-API-Token`).
- **Effort/risk:** Medium-high effort (many call sites), low risk per step.

### Approach B2 — Tauri/fetch adapter layer
Keep `tauri-commands.ts` signatures, add an adapter that routes to Tauri when present and fetch otherwise. Preserves the option to ship Tauri later.
- **Trade-offs:** Higher complexity; YAGNI since the target is web-only and `src-tauri` is deleted; the adapter itself becomes untested dead code.
- **Effort/risk:** Medium effort, medium risk.

### Approach B3 — Big-bang rewrite
Write the full bridge client + all service adapters, swap every caller in one change.
- **Trade-offs:** High risk, hard to verify incrementally, large unreviewable diff.
- **Effort/risk:** High effort, high risk.

### Recommendation
**B1.** Incremental and committable; matches the existing `useResource` pattern; `src-tauri` is already gone so there's nothing to preserve.

---

## Ordering & gate

Run **A first** (ticketing) in `.worktrees/ticketing`, then **B** (migration) in `.worktrees/migration`. They're independent enough that B doesn't block on A, but sequencing keeps each diff reviewable and avoids context pollution.

Per the Superpowers HARD-GATE: no implementation code is written until a `SPEC.md` is written for each workstream and the plan is fixed. Implementation follows this document only after the spec/planning phase.

**Proceeding with recommendations A1 and B1** (user requested autonomous execution; corrections welcome before SPEC.md).
