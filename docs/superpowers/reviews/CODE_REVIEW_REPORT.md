# Code Review Report — Kars-Tech-Control-Center (`master-control`)

**Scope:** Forensic ("Pedantic Architect") review of the React + Vite + Tailwind frontend and the Rust CLI (`cli/`).
**Baseline commit:** `d0fbe9d` (HEAD of `main`; `src-tauri/` deleted from working tree — desktop-to-web migration in flight).
**Working tree state (main):** `package.json` modified, `src-tauri/` deleted (~24k deletions), `src/components/ticketing/TicketingPage.tsx` modified, `TicketingPage.test.tsx` deleted, `PLANNING_MASTER.md` and `docs/` untracked. These pre-existing changes were left uncommitted; both worktrees (`.worktrees/ticketing`, `.worktrees/migration`) branch cleanly from `d0fbe9d`.

**Baseline test run:** `vitest run` → 12/13 files pass, 97 tests pass, 1 file fails to load: `src/components/ticketing/TicketingPage.test.tsx` cannot resolve `../ui/Label` from `TicketingPage.tsx:8`. That failure is pre-existing at HEAD.

---

## CRITICAL — broken core functionality / build

| # | Finding | Location | Remediation direction |
|---|---------|----------|----------------------|
| C1 | **`dataForDetail` is undefined.** `TicketingPage.tsx` reads `dataForDetail?.offline_reason` (line 365) and `dataForDetail.offline_reason` (line 384) but `dataForDetail` is never declared anywhere in the component. Renders → `ReferenceError`, the ticketing page crashes on mount. | `src/components/ticketing/TicketingPage.tsx:365,384` | Define `dataForDetail` (likely `{ overview, tickets, invoices, from_mock, offline_reason }`) or inline the references to the existing state variables. |
| C2 | **Missing `react-router-dom` dependency.** `package.json` lists only `react`/`react-dom`. `App.tsx:2`, `Sidebar.tsx:2`, `TopBar.tsx:2`, `CommandPalette.tsx:2`, `DevicePage.tsx:2`, `ServicePage.tsx:2` import `BrowserRouter`/`Routes`/`Link`/`useParams`/`useNavigate` from `react-router-dom`. The app cannot build or run in a pure-web bundle. | `package.json:23-32`; importers listed above | Add `react-router-dom` to `dependencies` in `package.json` and `npm install`. |
| C3 | **Missing `@tauri-apps/api` dependency.** `src/lib/tauri-commands.ts:1` imports `invoke`/`Channel` from `@tauri-apps/api/core`. The package is not in `package.json` and `src-tauri/` (the Rust host) is deleted. Every one of ~130 `invoke()` calls is unresolved in a web build. | `src/lib/tauri-commands.ts:1` + all callers | This is the core of workstream B (desktop-to-web migration): replace Tauri `invoke` bridge calls with HTTP/fetch to a bridge backend (or remove Tauri-only features). Do not re-add `@tauri-apps` — the target is web-only. |

---

## HIGH — logic errors / reliability / best-practice violations

| # | Finding | Location | Remediation direction |
|---|---------|----------|----------------------|
| H1 | **Missing `Label` component.** `TicketingPage.tsx:6` imports `Label` from `../ui/Label`. `src/components/ui/` contains no `Label.tsx` (only Avatar, Badge, Button, Card, Checkbox, Gauge, Input, Modal, Skeleton, Table, Toast, Tooltip). Causes the pre-existing test-file load failure. | `src/components/ticketing/TicketingPage.tsx:6` | Create `src/components/ui/Label.tsx` (or replace usages with a `<label>` element). |
| H2 | **No error handling / timeouts / validation in bridge layer.** `tauri-commands.ts` is ~838 lines of one-line `invoke(...)` wrappers with no try/catch, no timeouts, no input validation, no retry. Every caller assumes the bridge always responds. | `src/lib/tauri-commands.ts` (whole file, ~130 functions) | When migrating to fetch (workstream B), add a typed request helper with timeout, validation, and consistent error shape. |
| H3 | **Node-only config loader bundled into frontend.** `config/loader.ts:14-16` imports `fs`, `path`, `url` (`fileURLToPath`) and reads `config/*.json` from `PROJECT_ROOT`. Vite browser build cannot bundle Node `fs`; `config/index.ts:3` re-exports `loadConfig` etc. so any importer breaks the build. | `src/config/loader.ts:1-22,157-208`; `src/config/index.ts` | Move config loading to a Node-only backend/bridge endpoint, or ship a static public config and keep secrets out of the client bundle. |
| H4 | **False "online" status.** `useFleetStats` marks SSH (`hooks/index.ts:162`) and ADB (`:167`) devices `connected: true` merely because the server config exists — no connectivity is actually verified. | `src/hooks/index.ts:159-170` | Only mark connected after a successful stats ping; otherwise `connected: false`. |
| H5 | **Large plaintext credential surface.** `types.ts` `ServiceKeys` holds ~80 plaintext API keys/passwords/tokens in one interface; `config/types.ts` `ServicesConfig` mirrors this with `apiKey: ***` placeholders. Comment at `types.ts:196-201` admits the TS and Rust `ServiceKeys` halves can silently drift (serde drops keys present on only one side → credentials lost without error). | `src/lib/types.ts:163-265`, `src/config/types.ts:143-157` | Split secrets out of the client type; load via backend; add a startup consistency check between TS and Rust key sets. |
| H6 | **Ticketing `selected` TDZ-ordering fragility.** `handleAddWorklog` (:276) and `handleChangeStatus` (:314) reference `selected`, but `selected` is declared at :347 — after the function definitions. Works only because the functions run after render; reordering would break it. | `src/components/ticketing/TicketingPage.tsx:272-347` | Move `const [selected, setSelected]` declaration above the handlers that use it. |
| H7 | **Ticketing create form state never activated.** `creating` state (:230) is only toggled by the "New Ticket" button; `handleCreateTicket` never calls `setCreating(true)`, so the open/close state is decoupled from submission. | `src/components/ticketing/TicketingPage.tsx:230,236-269` | Set `setCreating(true)` at form open and reset after successful create. |

---

## MEDIUM — code smells / correctness gaps

| # | Finding | Location | Remediation direction |
|---|---------|----------|----------------------|
| M1 | **`computeOverview` guards on the wrong collection.** `mockData.ts:56` computes `collected` using `MOCK_INVOICES.length === 0 ? 0 : ...` instead of the `invoices` parameter → incorrect when called with a non-default invoice list. | `src/components/ticketing/mockData.ts:56` | Use the `invoices` parameter in the guard: `invoices.length === 0 ? 0 : billed.reduce(...)`. |
| M2 | **Dead code.** `MINIMAL_MOCK` (`TicketingPage.tsx:219-225`) is defined but never referenced; the component always sets empty `tickets`/`invoices` in fallback branches. | `src/components/ticketing/TicketingPage.tsx:219-225` | Remove or wire into the offline fallback. |
| M3 | **Silent error swallowing in App polling.** `metricCollectAll` (:63) and `pollAllAlertSources` (:80) catch and discard all errors — transient bridge failures are invisible. | `src/App.tsx:62-68,73-86` | Log failures to a dev console or a silent error counter; don't blanket-swallow. |
| M4 | **Duplicate device label/path mappings.** `DashboardPage:40-59`, `DevicePage:27-33`, `StatusBar:27-36` each re-derive device labels/paths/types. `serviceRegistry.ts` is the declared SSOT but components bypass it. | Multiple | Centralize in `serviceRegistry.ts` and import. |
| M5 | **No input validation/sanitization on ticket create.** `handleCreateTicket` posts `title`, `priority`, `category` raw; `t.title` is rendered in the ticket table (:488) — potential XSS if the bridge ever returns/stores unsanitized HTML. | `src/components/ticketing/TicketingPage.tsx:244-250,488` | Validate/sanitize title/category on submit and escape on render. |
| M6 | **Hardcoded loopback bridge URL fallback.** `getBridgeUrl` falls back to `http://127.0.0.1:8799` when no meta tag — works only on the host machine, not other Tailscale devices (documented but a functional gap). | `src/components/ticketing/TicketingPage.tsx:27` | Document clearly; consider a persisted admin-configured default. |
| M7 | **Misplaced import.** `useKiosk.ts:101` imports `useRef` at the bottom of the file after it's used at :6. Works via ES-module hoisting but is a style/readability violation. | `src/hooks/useKiosk.ts:101` | Move import to the top of the file. |

---

## LOW — style / docs / consistency

| # | Finding | Location | Remediation direction |
|---|---------|----------|----------------------|
| L1 | **Inconsistent version badges.** `SettingsPage:186` shows `v0.1.1`; `StatusBar:135` shows `v1.0.0-dev`; `package.json:4` shows `0.0.1`. | Multiple | Single source of truth (read from `package.json` version at build). |
| L2 | **Coverage gap on changed code.** `TicketingPage.test.tsx` was deleted; `vitest.config.ts:32-37` enforces 50% coverage but the heavily-modified ticketing page has no tests. | `vitest.config.ts`; deleted test | Re-add ticketing tests (including the `dataForDetail` fix verification) as part of workstream A. |
| L3 | **No `config.private.json` template documented.** `config.schema.json`/`config.example.json` exist; private config is gitignored but no example shows the bridge token/URL shape the ticketing page expects (`~/.config/master-control/config.private.json` referenced in UI at `TicketingPage.tsx:387`). | `config/`, `TicketingPage.tsx:387` | Add a documented example of the private config shape. |

---

## Observations on the two workstreams

**Workstream A — Ticketing (Tasks 1-6 in PLANNING_MASTER.md):**
- Ticketing is implemented as a pure-web React page (`TicketingPage.tsx`) talking to a bridge over `fetch` with `X-API-Token` auth, meta-tag config, and offline/mock fallback. The CLI (`cli/`, Rust MCP server) has alert ticketing tools (`mc_alert_create` etc.) but no `ticket new`/`ticket status` CLI commands yet — those are the greenfield work for Tasks 1-6.
- `src/components/ticketing/mockData.ts` has pure, unit-testable helpers (`computeOverview`, `invoiceForTicket`, `fetchMockOverview`) — good test target.

**Workstream B — Desktop-to-web migration:**
- `src-tauri/` deleted from the working tree; `package.json` still references `tauri` script and `envPrefix: ['VITE_', 'TAURI_']` in `vite.config.ts:12`. The entire data layer (`tauri-commands.ts`, `config/loader.ts`, hooks) assumes Tauri/Node and must be re-targeted to HTTP/fetch + a public config.
- `useResource` hook (`src/hooks/useResource.ts`) is a well-designed shared data-fetching primitive — reuse it during migration instead of per-component `useEffect`+`fetch` duplication.

---

## Test infrastructure (baseline)
- `vitest` + jsdom, `testing-library`, setup at `src/test/setup.ts` (mocks `@tauri-apps/*`, `matchMedia`, `HTMLCanvasElement`), `test-utils.tsx` wraps `@testing-library/react`.
- Coverage thresholds: 50% lines/functions/branches/statements (`vitest.config.ts:32-37`).
- E2E: Playwright (`e2e/`), shell smoke tests (`tests/*.sh`).
