# Desktop-to-Web Migration Implementation Plan (Workstream B)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Tauri IPC transport (`invoke` in `src/lib/tauri-commands.ts`) and the Node `fs` config loader (`src/config/loader.ts`) with an HTTP `fetch`-based typed bridge client (`src/lib/bridge.ts`), so the frontend builds and runs as pure web with `src-tauri/` deleted.

**Architecture:** Three layers — (1) `src/lib/bridge.ts` typed fetch client (`bridgeRequest` + one typed function per former `invoke` operation), (2) `src/lib/tauri-commands.ts` re-exporting/delegating to bridge so all callers are unchanged, (3) `src/config/loader.ts` fetching public config instead of Node `fs`. Tests mock `fetch` (replacing the `@tauri-apps` `invoke` mock).

**Tech Stack:** React 19, TypeScript, Vitest + testing-library, Vite.

**Spec:** `docs/superpowers/specs/2026-11-15-desktop-to-web-migration-design.md`

## Global Constraints

- Web-only: no Tauri, no Node `fs` in the client bundle.
- `src/lib/tauri-commands.ts` public names/signatures preserved exactly (callers in pages/components/hooks/hooks unchanged).
- `bridgeRequest(method, path, body?)`: resolves bridge base URL, attaches `X-API-Token`, applies a timeout, parses JSON, throws a consistent error on non-ok.
- Config loaded via `fetch`; secrets (`config.private.json`) never enter the client.
- Tests mock `fetch` globally (setup.ts), never `@tauri-apps/api/core` invoke.
- `npm run build` must pass.

## Review Focus

| Input class / failure mode | Pinned by task |
|---|---|
| `bridgeRequest` non-ok response → consistent thrown error | B1 |
| `fetch` not called with `X-API-Token` | B1 |
| Bridge base URL resolution | B1–B5 |
| Config load without Node `fs` | B7 |
| Existing page tests still pass after transport swap | B6–B8 |
| `npm run build` passes with Tauri refs removed | B9–B10 |

---

## Task B1: `bridge.ts` core — `bridgeRequest` + fetch mock in tests

**Files:**
- Create: `src/lib/bridge.ts`
- Create: `src/lib/bridge.test.ts`
- Modify: `src/test/setup.ts` (add global `fetch` mock)

**Interfaces:**
- Consumes: none.
- Produces: `export async function bridgeRequest(method: string, path: string, body?: any): Promise<any>` — builds `BASE_URL + path`, headers `{ 'X-API-Token': token, 'Content-Type': 'application/json' }`, 10s timeout, throws `BridgeError` with status/message on non-ok, returns parsed JSON.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { bridgeRequest } from './bridge';

const mockFetch = vi.fn();
beforeEach(() => { mockFetch.mockReset(); vi.stubGlobal('fetch', mockFetch as any); });
afterEach(() => { vi.unstubAllGlobals(); });

test('bridgeRequest GET calls fetch with base URL + path and X-API-Token', async () => {
  mockFetch.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
  await bridgeRequest('GET', '/servers');
  expect(mockFetch).toHaveBeenCalledWith(
    expect.stringContaining('/servers'),
    expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ 'X-API-Token': 'test-token' }) }),
  );
});

test('bridgeRequest throws on non-ok response', async () => {
  mockFetch.mockResolvedValue(new Response(JSON.stringify({ error: 'nope' }), { status: 500 }));
  await expect(bridgeRequest('GET', '/servers')).rejects.toThrow(/500/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/lib/bridge.test.ts` → Expected: FAIL (`bridge` module not found / `bridgeRequest` not defined; `fetch` not stubbed).

- [ ] **Step 3: Implement `bridgeRequest` in `src/lib/bridge.ts`**

Resolve base URL (`http://127.0.0.1:8799` default, overridable via env/meta), fetch with timeout + token header, throw on non-ok.

- [ ] **Step 4: Add `fetch` mock to `src/test/setup.ts`**

`vi.stubGlobal('fetch', vi.fn())` in `beforeEach`, `vi.unstubAllGlobals()` in `afterEach`.

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test src/lib/bridge.test.ts` → Expected: PASS; full suite still green.

- [ ] **Step 6: Commit**

```bash
git add src/lib/bridge.ts src/lib/bridge.test.ts src/test/setup.ts
git commit -m "feat: add bridge.ts fetch client core (bridgeRequest) with fetch-mocked tests"
```

---

## Task B2: bridge.ts server/device functions

**Files:**
- Modify: `src/lib/bridge.ts`
- Modify: `src/lib/bridge.test.ts`

**Interfaces:**
- Consumes: `bridgeRequest`.
- Produces: `getServers()`, `saveServer(config)`, `removeServer(id)`, `getSystemStats(serverId)`, `getLocalSystemStats()`, `meshcentralGetFleetStats()`, `meshcentralGetSystemStats(serverId)` — each a one-line `bridgeRequest('METHOD', '/path')`.

- [ ] **Step 1: Write failing tests** (mock fetch returns JSON, assert fetch called with right method/path/body).
- [ ] **Step 2: Run → FAIL**
- [ ] **Step 3: Implement** one-line `bridgeRequest` wrappers in `src/lib/bridge.ts`.
- [ ] **Step 4: Run → PASS**; full suite green.
- [ ] **Step 5: Commit**

---

## Task B3: bridge.ts alert functions

**Files:**
- Modify: `src/lib/bridge.ts`
- Modify: `src/lib/bridge.test.ts`

**Interfaces:**
- Produces: `alertList(filter?)`, `alertGet(id)`, `alertCreate(severity,title,message,deviceId?,source,autoAckRule?)`, `alertAcknowledge(id,by)`, `alertAcknowledgeAll(deviceId?,by)`, `alertAutoAckRun()`.

- [ ] **Steps 1–5:** TDD as in B2. Commit.

---

## Task B4: bridge.ts docker / storage / system / network + service functions

**Files:**
- Modify: `src/lib/bridge.ts`
- Modify: `src/lib/bridge.test.ts`

**Interfaces:**
- Produces: `getDockerContainers`, `dockerStart/Stop/Restart/Remove`, `getArrayInfo`, `getDisks`, `getSmartData`, `getShares`, `getProcesses`, `getSyslog`, `getUserScripts`, `runUserScript`, `getPlugins`, `getNetworkInterfaces`, `getTailscalePeers`, `rebootServer`, `shutdownServer`, `getNextcloudInfo/Status/Storage/Users/Activity`, `getLidarrStatus/Health/Artists/Albums/Wanted/Queue/Diskspace`, `lidarrRefreshArtist/SearchMissing`, `getHomeAssistantStates/Config/Areas/Devices/Entities`, `homeAssistantToggle/TurnOn/TurnOff`, `getMySpeedSummary/Tests/Servers`, `getAdGuardStatus/Stats/QueryLog/Clients/Filters/Dhcp`, `adguardEnable/Disable`, plus phone/kdeconnect/steamdeck/meshcentral-transport/opencode functions mirrored from `tauri-commands.ts`.

- [ ] **Steps 1–5:** TDD as in B2 (representative sample + full set). Commit.

---

## Task B5: Complete bridge.ts (ticketing + remaining)

**Files:**
- Modify: `src/lib/bridge.ts`
- Modify: `src/lib/bridge.test.ts`

**Interfaces:**
- Produces: `ticketingOverview()`, `ticketingCreateTicket({text,priority,type,category})`, `ticketingAddWorklog(ticketId,...)`, `ticketingChangeStatus(ticketId,status)`, and any remaining `tauri-commands` functions not yet covered.

- [ ] **Steps 1–5:** TDD as in B2. Commit.

---

## Task B6: `tauri-commands.ts` delegates to bridge; drop `invoke`

**Files:**
- Modify: `src/lib/tauri-commands.ts`

**Interfaces:**
- Consumes: `bridge.ts` functions.
- Produces: same exported names/signatures as today; each body calls the corresponding `bridge.*` function instead of `invoke(...)`. Remove the `invoke`/`Channel` import from `@tauri-apps/api/core`; keep `TerminalChunk` type + terminal functions if they route through bridge (or mark bridge-backed).

- [ ] **Step 1: Write failing test** — existing page tests (`TicketingPage`, `DashboardPage`, etc.) mock `fetch` now; assert they still pass.
- [ ] **Step 2: Run → FAIL** (setup.ts still mocks invoke; fetch not mocked → connection refused).
- [ ] **Step 3: Implement** — re-export/wrap bridge in `tauri-commands.ts`; remove `invoke` import.
- [ ] **Step 4: Run → PASS**; full suite green.
- [ ] **Step 5: Commit**

---

## Task B7: `config/loader.ts` — fetch public config (drop Node `fs`)

**Files:**
- Modify: `src/config/loader.ts`

**Interfaces:**
- Consumes: `fetch`.
- Produces: `loadConfig()` fetches `config.example.json` (public) via `fetch` relative to origin, merges private/secrets from a server-side endpoint (or keeps them out of client). No `fs`/`path`/`fileURLToPath` imports.

- [ ] **Steps 1–5:** TDD (mock fetch returns config JSON; assert `fs` imports removed). Commit.

---

## Task B8: `src/test/setup.ts` — mock `fetch`, remove `@tauri-apps` invoke mocks

**Files:**
- Modify: `src/test/setup.ts`

**Interfaces:**
- Replaces `vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))` etc. with a global `fetch` mock. All other setup (matchMedia, canvas) unchanged.

- [ ] **Step 1: Write failing test** — run full suite; page tests should already be passing via fetch mock from B1/B8.
- [ ] **Step 2: Run → PASS**; full suite green. Commit.

---

## Task B9: Cleanup — remove Tauri from package.json / vite.config.ts

**Files:**
- Modify: `package.json` (remove `@tauri-apps/api`, `@tauri-apps/cli`, `tauri` script).
- Modify: `vite.config.ts` (remove `envPrefix: ['VITE_', 'TAURI_']`).
- Confirm: `src-tauri/` remains deleted.

**Interfaces:**
- None (config cleanup).

- [ ] **Step 1: Run `npm run build`** → Expected: PASS (no Tauri refs).
- [ ] **Step 2: Run full test suite** → PASS.
- [ ] **Step 3: Commit**

---

## Task B10: Final verification

**Files:** none (verification only).

- [ ] **Step 1: Run `npm run lint`** → clean.
- [ ] **Step 2: Run `npm run test:coverage`** → thresholds met.
- [ ] **Step 3: Run `npm run build`** → PASS.
- [ ] **Step 4: Run full `npm test`** → all green.
- [ ] **Step 5: Commit** final state.

---

## Self-review

- Spec coverage: G1→B1–B5 (bridge fetch), G2→B7 (config fetch), G3→B9 (Tauri removal), G4→B6 (callers unchanged), G5→B10 (suite + build). ✓
- Step scan: each step writes exactly one reasonable thing. ✓
- Type consistency: `bridgeRequest` signature used identically across B1–B5 wrappers. ✓
- Review Focus: all 5 rows pinned to tasks (B1, B1, B1–B5, B7, B6–B8, B9–B10). ✓

**Execution method:** Native (executing-plans) in `.worktrees/migration`. Plan saved to `docs/superpowers/plans/2026-11-15-desktop-to-web-migration.md`.
