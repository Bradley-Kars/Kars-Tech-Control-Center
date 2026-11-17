# Frontend verification — T1–T5 (web-dev)

Date: 2026-11-16 · Backend PID 1533040 (8799, health ok) · Frontend PID 1135904 (5173, vite preview on main-tree `dist/`)

Checks performed once per touched page via a single CDP pass (no screenshot loop).
`npx tsc --noEmit` → exit 0 · `npx vite build` → ✓ built.

## Results (automated assertions)

| Page | Check | Result |
|------|-------|--------|
| /kts-master-control | row count | 5 rows |
| /kts-master-control | rows are `role=button` (clickable/Enter) | true |
| /kts-master-control | per-row "Open" button removed | false (gone) |
| /kts-master-control | "Unassigned" resolves/visible | true |
| /kts-master-control | error banner present | false |
| /kts-master-control | clicking a row opens detail modal | true |
| /device/unraid | Docker/Storage/System/Network tabs present | true |
| /device/unraid | page renders without crash | true |
| /device/unraid | Array tile present | true |
| /device/unraid | Services group removed from sidebar | true |
| /alerts | "Failed to fetch" occurrences | 0 |
| /alerts | "Failed to load alerts" occurrences | 0 |
| /alerts | page renders without crash | true |
| /fleet-command | "SSH transport" badge | true |
| /fleet-command | "MC-first" gone | true |
| /fleet-command | targets present | true |
| /service/system | redirects to /device/unraid | true |
| /service/system | no crash on redirect | true |

## What each change does
- **T5 error boundary** — `src/components/ErrorBoundary.tsx` wraps `<Outlet/>` in `App.tsx` keyed by pathname, so a single page error shows an inline fallback and never takes down the shell.
- **T5 sidebar/routes** — removed the Services group from `Sidebar.tsx`; `/service/:serviceId` → `<Navigate to="/device/unraid">`.
- **T5 Unraid tabs** — Docker/Storage/System/Network rendered in-page (data via `getDockerContainers/getDisks/getShares/getProcesses/getNetworkInterfaces`), defensive empty/error states; Array tile fed by `getArrayInfo().array_state`.
- **T2 alerts** — `alertEvaluate()` (POST /alerts/evaluate) on mount; toast dedupe via `loadErrorRef` (one toast per failure streak).
- **T3 fleet** — badge/labels/toast now say SSH (real transport), not MeshCentral.
- **T4 ticketing** — removed Open column; whole row opens detail modal (click + Enter/Space, focus ring); contrast raised on ID / Unassigned / placeholders; Closed chip → info variant.

## Unverified / blocked
- **T4 data fix (ticket 664ce338 → link customer, move notes→fields, scan all tickets)** — domain/data lane (@kts-ops) + data gate (@change-guard). Not executed by web-dev; needs pg_dump gate + explicit approval.
- **T4 "block save with no customer unless internal"** — needs a schema `internal` flag (backend). `customer_id` is already NOT NULL; the internal-flag field does not exist yet.
- **GitHub push via omnigit-mcp** — BLOCKED: omnigit-mcp not installed/available; `gh` CLI forbidden by directive. Local commits made; remote push pending tool availability.
- **T1 live values for ROG Ally / Galaxy S24** — backend transports report offline/timeout; no live success path from frontend.

## T4 follow-up — "no customer unless internal" (post backend migration 007)
- Create modal now has an **Internal ticket (no customer)** checkbox; customer select disables when ticked.
- Submit sends `{ internal: true }` (omits customer_id) when internal, else requires a customer.
- Client guard surfaces "Select a customer, or mark the ticket Internal." before the API 422.
- Detail shows "Internal ticket — no customer by design" for internal tickets.
- Verified once live: checkbox present=True, Create disabled with empty title=True, Create enabled after tick+title (no customer)=True.
- `npx tsc --noEmit` → 0 · `npx vite build` → ✓
