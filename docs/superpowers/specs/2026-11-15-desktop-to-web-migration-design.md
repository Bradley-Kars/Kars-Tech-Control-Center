# KTS Master Control — Desktop-to-Web Migration Design (Workstream B)

**Spec:** `docs/superpowers/specs/2026-11-15-desktop-to-web-migration-design.md`
**Approach:** B1 (incremental `invoke()`→`fetch` via a typed bridge client) — see `BRAINSTORM_OPTIONS.md`.
**Derived from:** `CODE_REVIEW_REPORT.md` findings C2, C3, H2, H3; the deleted `src-tauri/` tree; the user's working-tree `package.json` (which removed `@tauri-apps`, vitest, etc.).

---

## Problem Statement

`src-tauri/` is deleted from the working tree, but the frontend still depends on Tauri IPC:
- `src/lib/tauri-commands.ts` (~838 functions) — every one is a thin `invoke(...)` from `@tauri-apps/api/core`.
- `src/config/loader.ts` — reads `config/*.json` with Node `fs`/`path`/`fileURLToPath` (won't bundle in Vite).
- `vite.config.ts:12` keeps `envPrefix: ['VITE_', 'TAURI_']`; `package.json` keeps a `tauri` script.

The user's working-tree `package.json` removed `@tauri-apps`, vitest, testing-library, etc., confirming the target is web-only. A pure-web build cannot resolve the Tauri bridge or Node `fs`, so the app does not run as web.

## Goals & Non-Goals

**Goals:**
1. Replace every Tauri `invoke()` transport call with HTTP `fetch` to a bridge backend via a typed client (`src/lib/bridge.ts`).
2. Replace the Node `fs`-based config loader with a public-config fetch (secrets stay out of the client bundle).
3. Remove `@tauri-apps/api`, the `tauri` script, `TAURI_` envPrefix, and `src-tauri` references from the web build.
4. Keep every existing page/component behavior identical — callers keep calling the same function names/signatures.
5. All new/changed code test-covered; full test suite green; `npm run build` passes.

**Non-Goals:**
- Build the bridge backend (FastAPI on `127.0.0.1:8799`, assumed to exist — endpoints are a contract to be matched later).
- Keep Tauri as a supported runtime (target is web-only).
- Migrate the Rust CLI (`cli/`).

## Proposed Solution (B1)

**Layer 1 — `src/lib/bridge.ts`**: typed fetch client.
- `bridgeRequest(method, path, body?)`: resolves the bridge base URL, attaches `X-API-Token`, applies a timeout, parses JSON, throws a consistent error on non-ok.
- One typed function per `tauri-commands` operation (`getServers`, `getSystemStats`, `alertList`, `alertCreate`, `ticketingOverview`, `ticketingCreateTicket`, `ticketingAddWorklog`, `ticketingChangeStatus`, docker/storage/system/network/service adguard/phone/meshcentral/opencode/…) — each a one-line `bridgeRequest` call.
- All functions pure over `fetch` — testable with `fetch` mocked.

**Layer 2 — `src/lib/tauri-commands.ts`**: same public names/signatures, bodies delegate to `bridge.ts`. All ~20 caller files (pages, components, hooks) are untouched.

**Layer 3 — `src/config/loader.ts`**: `loadConfig()` fetches public config from an endpoint instead of Node `fs`; secrets (`config.private.json`) remain server-side and never enter the client.

**Test infra:** `src/test/setup.ts` mocks `fetch` (replacing the `@tauri-apps/api/core` `invoke` mock). Existing page tests keep passing because they go through the same `tauri-commands` functions, now backed by mocked `fetch`.

**Cleanup:** remove `@tauri-apps/api` & `@tauri-apps/cli` from devDeps, the `tauri` script, `TAURI_` envPrefix from `vite.config.ts`, and `src-tauri` references from config.

## Interface Changes

| Interface | Location | Notes |
|-----------|----------|-------|
| `bridgeRequest(method, path, body?)` | `src/lib/bridge.ts` | Core fetch + auth + timeout + error shape |
| `getServers()`, `getSystemStats(serverId)`, `alertList(filter)`, `alertCreate(...)`, `ticketingOverview()`, `ticketingCreateTicket({text,priority,type,category})`, `ticketingAddWorklog(...)`, `ticketingChangeStatus(...)`, … | `src/lib/bridge.ts` | Mirrors `tauri-commands` signatures |
| Same names, bodies delegate to bridge | `src/lib/tauri-commands.ts` | Callers unchanged |
| `loadConfig()` fetches public config (no `fs`) | `src/config/loader.ts` | Secrets stay server-side |

## Data Flow

```
Page/component → tauri-commands.getServers() → bridge.getServers()
  → bridgeRequest('GET', '/servers')
    → fetch(BASE_URL + '/servers', { headers: { 'X-API-Token': token } }) → JSON
```

## Migration / Compatibility Plan

- Callers unchanged: function names and signatures preserved, so no page/component edits.
- Existing page tests move from mocking `invoke` to mocking `fetch` (setup.ts).
- Bridge endpoint paths are assumed REST paths concentrated in `bridge.ts` — one place to adjust when the real backend contract is known.
- `src-tauri/` remains deleted; nothing re-added.

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Bridge endpoint paths don't match the real backend | Paths concentrated in `bridge.ts` — one place to adjust. |
| CORS / auth on the bridge | `bridgeRequest` sends `X-API-Token`; CORS is a deployment concern. |
| `fetch` not mocked in tests → real connection refused | `setup.ts` mocks `fetch` globally. |
| Large mechanical change (~130 functions) | One domain per task, same test pattern; full suite + `npm run build` as the gate. |
