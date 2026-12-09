# KTS Master Control — Ticketing Design (Workstream A)

**Spec:** `docs/superpowers/specs/2026-11-15-ticketing-design.md`
**Approach:** A1 (web-first ticketing on the bridge) — see `BRAINSTORM_OPTIONS.md`.
**Derived from:** `CODE_REVIEW_REPORT.md` findings C1, C2, H1, H2, H6, H7, M1, M2; PLANNING_MASTER.md Tasks 1-6.

---

## Problem Statement

The ticketing page (`src/components/ticketing/TicketingPage.tsx`) crashes on mount because `dataForDetail` is referenced but never defined (ReferenceError), and it imports a missing `ui/Label` component. Beyond the crash, the page has no client/device/user data model, no ticket lifecycle state machine, no type/priority enums, and no auto-assignment — so users cannot create, classify, or progress tickets through a defined lifecycle. The bridge-backed fetch contract (`POST /tickets`, `/tickets/{id}/worklog`, `/tickets/{id}/status`) already exists in the page; the models and lifecycle need to be built on top of it.

## Goals & Non-Goals

**Goals:**
1. Fix the ticketing page crash: define `dataForDetail`, add the missing `Label` component, fix the `creating`/`selected` state wiring, add input validation.
2. Ticket data model: YAML frontmatter-shaped ticket record (id, title, status, type, priority, client, device, assignee, hours, total, invoice, timestamps) — PLANNING_MASTER.md Task 1.
3. Client data model (name, address, email, phone, preferred contact, notes) — Task 2.
4. Device data model (hostname, IP, MAC, OS, status, location, tags) — Task 3.
5. User data model (name, role, permissions, admin flag, UUID; admin cannot be deleted, only cancelled) — Tasks 4 & 7.
6. Ticket lifecycle state machine: `new → triaged → in-progress → waiting → resolved → closed → cancelled`; forbidden transitions rejected with a clear message — Task 5.
7. Ticket type enum (`support, hardware, network, software, security, backup, consult, setup`) + priority enum (`urgent, high, medium, low`) + auto-assignment of type/priority from description keywords — Task 6.
8. All new code test-covered; web-first, talks to the existing bridge over `fetch` with `X-API-Token`.

**Non-Goals:**
- Rust CLI `ticket new` / `ticket status` commands (PLANNING_MASTER.md wording; deferred — MCP `mc_alert_create` already covers alert ticketing; the web page is the primary interface).
- Billing engine / invoices / worklog payment tracking (Tasks 8-10).
- Bridge backend implementation (assumed to exist; the page consumes it).
- Persistence of clients/devices/users beyond the bridge contract (they're sent to/returned from the bridge).

## Proposed Solution

**Layer 1 — domain model** (new file `src/lib/ticketing.ts`):
- `Ticket`, `Client`, `Device`, `User` interfaces.
- `TicketStatus` = `new | triaged | in-progress | waiting | resolved | closed | cancelled`.
- `allowedTransitions(status): TicketStatus[]` — the state machine.
- `transitionStatus(from, to): TicketStatus` — returns next status or throws on a forbidden transition with a clear message.
- `TicketType` = 8 enums; `TicketPriority` = `urgent | high | medium | low` with documented response SLAs.
- `autoAssignTypeAndPriority(description): { type, priority }` — keyword rules (e.g. "down"/"alarm" → urgent; "deadline" → high).
- `validateTicket(input): Ticket` — required title; type/priority defaulting; returns normalized ticket or throws `ValidationError`.

**Layer 2 — UI components:**
- New `src/components/ui/Label.tsx` — form label element (resolves H1, unblocks the page).
- Fix `TicketingPage.tsx`: define `dataForDetail` from existing state; wire `setCreating(true)` on form open; move `selected` declaration above its handlers; sanitize title/category on create; pass `type`/`priority`/`category` in the create body; render status badge via the state machine; status-change dropdown only offers `allowedTransitions(current)`.

**Layer 3 — bridge contract (unchanged):** `POST /tickets {title, priority, category, type}`, `POST /tickets/{id}/status {status}`, `POST /tickets/{id}/worklog {...}`; token from meta tag; offline/mock fallback preserved.

## Interface Changes

| Interface | Location | Notes |
|-----------|----------|-------|
| `TicketStatus`, `allowedTransitions`, `transitionStatus` | `src/lib/ticketing.ts` | State machine core |
| `Ticket`, `Client`, `Device`, `User` | `src/lib/ticketing.ts` | Data models |
| `TicketType` (8), `TicketPriority` (4), `autoAssignTypeAndPriority` | `src/lib/ticketing.ts` | Classification |
| `validateTicket` | `src/lib/ticketing.ts` | Input validation |
| `Label` component | `src/components/ui/Label.tsx` | Missing primitive |
| `TicketingPage` fixes (dataForDetail, creating, selected, validation) | `src/components/ticketing/TicketingPage.tsx` | Crash fix + lifecycle UI |

## Data Flow

1. User opens "New Ticket", enters title (+optional category). `autoAssignTypeAndPriority` pre-fills type/priority from the title; user can override.
2. On submit: `validateTicket` → `POST /tickets` with `X-API-Token` → on success, refresh overview (`GET /tickets?all=true`) → new row appears in the table with a state-badge.
3. User selects a ticket → detail strip shows status dropdown populated only with `allowedTransitions(current)`; on change → `POST /tickets/{id}/status` → update row in place.
4. User adds worklog → `POST /tickets/{id}/worklog` → refresh.
5. Bridge unreachable/401 → existing offline/mock fallback (no crash, offline banner shows reason).

## Migration / Compatibility Plan

- Existing mock fixture (`mockData.ts`, 4 closed tickets) is unchanged; new models are additive.
- Bridge contract is backward compatible: new `type`/`priority` fields are additive; if the bridge rejects unknown fields, the page tolerates a 400 and shows the error (already handled pattern).
- No client data migration (web-only, no local DB yet).

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Bridge doesn't accept `type`/`priority` on `POST /tickets` | Page sends them but tolerates 400/unknown-field errors; auto-assignment still works client-side for display. |
| Forbidden status transition attempted | Client-side `transitionStatus` guard + clear error toast; bridge is expected to enforce too. |
| `Label` component conflicts with a future official one | Named `Label` in `ui/`, single export; easy to rename/replace. |
| Test coverage of state machine | Unit tests for `allowedTransitions`/`transitionStatus` covering every edge (all 7 statuses × forbidden pairs). |
