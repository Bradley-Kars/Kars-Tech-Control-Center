# Spec — Desktop-to-Web Migration (Workstream B), Retroactive

**Status:** Retroactive — documents what was actually built in commit `ab54f5d`
(branch `migration/superpowers`, from baseline `d0fbe9d`). Written after
implementation to provide a contract for future work and a merge-gate input.
**Scope:** Changed files only in diff `d0fbe9d..ab54f5d`.

---

## Problem Statement

The frontend's data layer was built on Tauri `invoke('<command>', ...)` calls
(~130 wrappers in `src/lib/tauri-commands.ts`, 838 lines) plus Node `fs`-based
config loading (`src/config/loader.ts`). With `src-tauri/` deleted and the
target being a pure-web bundle:

1. `TicketingPage.tsx` bypassed `tauri-commands.ts` entirely and called
   `invoke('ticketing_*')` string commands directly — so the `tauri-commands`
   delegation layer did not cover it.
2. `@tauri-apps/api` and `@tauri-apps/cli` were still in `package.json`, and
   `TAURI_` was still in `vite.config.ts` `envPrefix` — Tauri remnants in a
   web-only build.
3. The committed baseline was already broken: `TicketingPage.tsx` imported a
   missing `src/components/ui/Label`, causing `TicketingPage.test.tsx` to fail
   to load.

---

## Goals

- Replace every Tauri `invoke` call with a typed fetch-based HTTP bridge client
  (`src/lib/bridge.ts`), preserving the existing wrapper function names so all
  callers keep working unchanged.
- Keep `tauri-commands.ts` as a re-export shim (`export * from './bridge'`)
  during the migration, so no import site needs to change immediately.
- Migrate tests off `@tauri-apps/api/core` `invoke` mocking onto global
  `fetch` stubbing (`src/test/setup.ts`), using `importOriginal` spread so
  real bridge functions are exercised with per-test overrides.
- Fix the pre-existing baseline breakage: add the missing `Label` primitive.
- Drop Tauri remnants from `package.json` and `vite.config.ts`.
- Verify: full test suite green, `vite build` succeeds, `tsc --noEmit`
  introduces no new errors vs. baseline.

## Non-Goals (explicitly out of scope)

- **`src/config/loader.ts` Node-`fs` → fetch conversion (B2).** Verified dead
  code: no frontend source imports `src/config/`. Converting it is drive-by
  refactoring and out of scope. Address separately if browser config loading is
  ever needed.
- **`@tauri-apps` removal from `review:all` script** (cargo/clippy lines) —
  deferred; `src-tauri/` is already deleted.
- **Big-bang rewrite** of pages/components — only the data-fetch boundary
  changed.
- **Confirming bridge endpoint paths against a real bridge contract** — paths
  are best-guess REST, concentrated in `bridge.ts` for single-point re-pointing
  (documented in `bridge.ts:1-8`).

---

## Proposed Solution

A single fetch entry point `bridgeRequest(method, path, body?)` that:
- resolves base URL from `<meta name="bridge-url">` (default
  `http://127.0.0.1:8799`),
- attaches `X-API-Token` from `<meta name="bridge-token">`,
- applies a 10s timeout via `AbortController`,
- throws `BridgeError` (with `.status`) on non-ok responses,
- parses JSON when `content-type` is `application/json`, else `text()`.

~130 thin wrapper functions mirror the former `invoke` command names and
signatures (servers, docker, unraid, tailscale, meshcentral, homeassistant,
lidarr, adguard, myspeed, nextcloud, steamdeck, ticketing, terminal, opencode,
plex, rest health).

`tauri-commands.ts` → `export * from './bridge'` + type re-exports
(`Alert`, `AlertFilter`, `AlertSeverity`, `MetricPoint`, `MetricSeries`).

`setup.ts` → stubs global `fetch` (fresh `Response` per call, JSON 200 default)
instead of mocking `@tauri-apps/*`. Removed dead `event`/`window` mocks.

All 9 page tests converted from `vi.mock(..., () => ({...}))` partial mocks to
`vi.mock(..., async (importOriginal) => ({...actual, ...overrides}))` with a
`Record<string, unknown>` cast.

`TicketingPage.tsx` → calls `ticketingOverview`/`ticketingCreateTicket`/
`ticketingAddWorklog`/`ticketingChangeStatus` from `bridge.ts` instead of
`invoke('ticketing_*')` strings.

New `Label` primitive (`src/components/ui/Label.tsx` + test) fixes the
committed-baseline breakage.

---

## Interface Changes

**New public surface (`src/lib/bridge.ts`):**
- `class BridgeError extends Error { readonly status: number }`
- `async bridgeRequest(method: string, path: string, body?: unknown): Promise<any>`
- ~130 wrapper async functions returning `Promise<any>` (see `bridge.test.ts`
  `EXPECTED` list for the full enumeration).

**Removed:**
- `@tauri-apps/api` / `@tauri-apps/cli` dependencies.
- `invoke`-based wrappers in `tauri-commands.ts` (now a re-export shim).
- `tauri` npm script; `TAURI_` from vite `envPrefix`.

**Changed call sites:**
- `src/components/ticketing/TicketingPage.tsx` — `invoke('ticketing_*')` →
  bridge functions.
- All page tests — `@tauri-apps/api/core` mock → `importOriginal` bridge mock.

---

## Data Flow

```
Component (e.g. TicketingPage)
  → bridge function (bridge.ts)
    → bridgeRequest(method, path, body?)
      → fetch(baseUrl + path, {headers: {X-API-Token}, signal})
        → Bridge HTTP backend (127.0.0.1:8799)
      → BridgeError on non-ok / abort on 10s timeout
    → parsed JSON or text
  → component state
```

Tests mock `fetch` globally (`setup.ts`) or per-test (`bridge.test.ts`, page
tests via `importOriginal` override), so no network is required.

---

## Migration / Compatibility Plan

1. `tauri-commands.ts` remains a re-export shim indefinitely during migration;
   all existing import sites compile unchanged.
2. When the real bridge contract is known, re-point endpoint paths in
   `bridge.ts` only (single point of change).
3. `tauri-commands.ts` can be deleted once every consumer is confirmed to import
   directly from `bridge.ts` (or once the re-export shim is deemed redundant).
   No consumer currently imports from `tauri-commands` anything outside the
   re-exported surface (build-green evidence).
4. `config/loader.ts` (Node `fs`) is out of scope; leave as-is.

---

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Bridge returns `Promise<any>` → untyped callers, `any` casts in TicketingPage | Type `bridgeRequest` generically and annotate wrapper responses (follow-up; tracked). |
| Global fetch stub returns `{}` 200 for everything → error paths untested | Individual tests override `fetch` per-case; add error-path tests to `bridge.test.ts`. |
| Endpoint paths unverified against real bridge | Concentrated in `bridge.ts`; re-point when contract known. |
| `tauri-commands.ts` symbol parity | `vite build` + `tsc` pass → all imports resolve; do a symbol grep audit before deleting the shim. |
| `ticketingCreateTicket` field `title` vs old `text` | Confirm bridge contract field name before production use. |
