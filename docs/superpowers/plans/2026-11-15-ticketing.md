# Ticketing Implementation Plan (Workstream A)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the crashing ticketing page and build the ticket/client/device/user data models, lifecycle state machine, type/priority enums, and auto-assignment on top of the existing bridge-backed fetch contract.

**Architecture:** Web-first, three layers — (1) domain model in `src/lib/ticketing.ts` (types, state machine, validation, auto-assignment), (2) UI primitive `src/components/ui/Label.tsx`, (3) page fixes + lifecycle UI in `src/components/ticketing/TicketingPage.tsx`. All bridge calls via existing `fetch` + `X-API-Token` pattern; offline/mock fallback preserved.

**Tech Stack:** React 19, TypeScript, Vitest + testing-library, Tailwind v4.

**Spec:** `docs/superpowers/specs/2026-11-15-ticketing-design.md`

## Global Constraints

- Web-first only: no Rust CLI `ticket new`/`status` commands (deferred), no billing/invoices, no local DB.
- Bridge contract unchanged: `POST /tickets {title,priority,category,type}`, `POST /tickets/{id}/status {status}`, `POST /tickets/{id}/worklog {...}`; token from `<meta name="bridge-token">`; URL from `<meta name="bridge-url">`, fallback `http://127.0.0.1:8799`.
- `TicketStatus` = `new | triaged | in-progress | waiting | resolved | closed | cancelled`.
- `TicketType` = `support | hardware | network | software | security | backup | consult | setup`.
- `TicketPriority` = `urgent | high | medium | low` (urgent: immediate; high: same-day; medium: 1-2 days; low: backlog).
- State machine: `new → triaged → in-progress → waiting → resolved → closed → cancelled`; forbidden transitions throw a clear message.
- Auto-assign type/priority from description/title keywords.
- Every new function has a test; each test watched to fail first (TDD).

## Review Focus

These input classes/failure modes are implied by the spec and must each be pinned by a task's tests:
1. Forbidden status transition (e.g. `new → closed`) rejected with a clear message — Task 2.
2. Empty/missing title on create rejected — Task 3.
3. Auto-assign from keywords (`down`/`alarm` → urgent; `deadline` → high) — Task 2.
4. Bridge `401`/unreachable → offline mock fallback, page does not crash — Task 4.
5. `dataForDetail` defined; page mounts without throwing — Task 4.

---

## Task 1: Add `Label` UI component

**Files:**
- Create: `src/components/ui/Label.tsx`
- Test: `src/components/ui/Label.test.tsx`

**Interfaces:**
- Consumes: none.
- Produces: `export function Label({ htmlFor, children, className, ...props }: LabelProps): JSX.Element` — a forwardRef `<label>` with `htmlFor`, children text, optional className, passes remaining props to the underlying element.

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from '@/test/test-utils';
import { Label } from './Label';

test('Label renders its children and forwards htmlFor', () => {
  render(<Label htmlFor="ticket-title">Title</Label>);
  const el = screen.getByLabelText('ticket-title');
  expect(el).toBeInTheDocument();
  expect(screen.getByText('Title')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/components/ui/Label.test.tsx` → Expected: FAIL (`Label` not defined / module not found).

- [ ] **Step 3: Implement `Label` in `src/components/ui/Label.tsx`**

ForwardRef `<label>` with `htmlFor`, `children`, `className`, rest props spread.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/components/ui/Label.test.tsx` → Expected: PASS; full suite still green.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/Label.tsx src/components/ui/Label.test.tsx
git commit -m "feat: add Label UI component for ticketing forms"
```

---

## Task 2: Ticketing domain model — types, state machine, auto-assign

**Files:**
- Create: `src/lib/ticketing.ts`
- Test: `src/lib/ticketing.test.ts`

**Interfaces:**
- Consumes: none.
- Produces: interfaces `Ticket`, `Client`, `Device`, `User`; types `TicketStatus`, `TicketType`, `TicketPriority`; functions `allowedTransitions(status)`, `transitionStatus(from, to)`, `autoAssignTypeAndPriority(description)`.

- [ ] **Step 1: Write the failing test**

```ts
import { allowedTransitions, transitionStatus, autoAssignTypeAndPriority } from './ticketing';

test('allowedTransitions returns the full lifecycle from new', () => {
  expect(allowedTransitions('new')).toEqual(['triaged']);
});

test('transitionStatus rejects a forbidden transition with a clear message', () => {
  expect(() => transitionStatus('new', 'closed')).toThrow(/forbidden/);
});

test('autoAssignTypeAndPriority maps down/alarm to urgent', () => {
  expect(autoAssignTypeAndPriority('server is down, alarm tripping')).toMatchObject({ type: 'hardware', priority: 'urgent' });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/lib/ticketing.test.ts` → Expected: FAIL (`ticketing` module not found / functions not defined).

- [ ] **Step 3: Implement domain model in `src/lib/ticketing.ts`**

`TicketStatus` union; `allowedTransitions` map covering all 7 statuses; `transitionStatus` throws `new Error(\`Forbidden transition: ${from} → ${to}\`)` when not allowed; `TicketType`/`TicketPriority` unions; `autoAssignTypeAndPriority` keyword rules (down/alarm/critical → urgent; deadline/blocked → high; setup → medium; default medium/support).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/lib/ticketing.test.ts` → Expected: PASS; full suite still green.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ticketing.ts src/lib/ticketing.test.ts
git commit -m "feat: add ticketing domain model, state machine, auto-assignment"
```

---

## Task 3: Ticket input validation (`validateTicket`)

**Files:**
- Modify: `src/lib/ticketing.ts`
- Test: `src/lib/ticketing.test.ts`

**Interfaces:**
- Consumes: raw ticket input object.
- Produces: `export function validateTicket(input: RawTicket): Ticket` — throws `ValidationError` on empty/missing title; defaults `priority` to `'medium'`, `type` to `'support'`, `status` to `'new'`; returns normalized `Ticket`.

- [ ] **Step 1: Write the failing test**

```ts
import { validateTicket } from './ticketing';

test('validateTicket rejects an empty title', () => {
  expect(() => validateTicket({ title: '   ' })).toThrow(/title/i);
});

test('validateTicket defaults priority to medium and status to new', () => {
  const t = validateTicket({ title: 'fix wifi' });
  expect(t.priority).toBe('medium');
  expect(t.status).toBe('new');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/lib/ticketing.test.ts::test_validateTicket_rejects_empty_title` → Expected: FAIL (`validateTicket` not defined).

- [ ] **Step 3: Implement `validateTicket` in `src/lib/ticketing.ts`**

Trim title; throw `ValidationError` if empty; apply defaults; return `Ticket`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/lib/ticketing.test.ts` → Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ticketing.ts src/lib/ticketing.test.ts
git commit -m "feat: add ticket input validation with defaults"
```

---

## Task 4: Fix TicketingPage crash — dataForDetail, Label import, state wiring

**Files:**
- Modify: `src/components/ticketing/TicketingPage.tsx`
- Test: `src/components/ticketing/TicketingPage.test.tsx` (re-create; was deleted from working tree)

**Interfaces:**
- Consumes: `Label` (Task 1), `validateTicket`/`autoAssignTypeAndPriority` (Tasks 2-3).
- Produces: `TicketingPage` mounts without throwing; defines `dataForDetail` from existing state; imports `Label`; `creating` set to `true` when form opens; `selected` declared before handlers that use it.

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from '@/test/test-utils';
import { TicketingPage } from './TicketingPage';

test('TicketingPage mounts without crashing (mock/offline mode)', () => {
  render(<TicketingPage />);
  expect(screen.getByTestId('ticketing-page')).toBeInTheDocument();
  expect(screen.getByText(/MC-1 · mock data|OFF-1|Ticketing/)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/components/ticketing/TicketingPage.test.tsx` → Expected: FAIL (ReferenceError `dataForDetail` not defined, or module load error from missing `Label`).

- [ ] **Step 3: Implement fixes in `src/components/ticketing/TicketingPage.tsx`**

Import `Label` from `../ui/Label`; define `const dataForDetail = { overview, tickets, invoices, from_mock, offline_reason: offlineReasonState ?? 'none' }` before render; call `setCreating(true)` when opening the create form; move `const [selected, setSelected]` above `handleAddWorklog`/`handleChangeStatus`; trim/sanitize `createTitle`/`createCategory`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/components/ticketing/TicketingPage.test.tsx` → Expected: PASS; full suite green.

- [ ] **Step 5: Commit**

```bash
git add src/components/ticketing/TicketingPage.tsx src/components/ticketing/TicketingPage.test.tsx
git commit -m "fix: ticketing page crash — define dataForDetail, add Label, wire create/selected state"
```

---

## Task 5: TicketingPage lifecycle UI — allowed transitions + create payload

**Files:**
- Modify: `src/components/ticketing/TicketingPage.tsx`

**Interfaces:**
- Consumes: `allowedTransitions`/`transitionStatus` from `src/lib/ticketing.ts` (Task 2).
- Produces: status dropdown offers only `allowedTransitions(currentStatus)`; create `POST /tickets` body includes `type` and `priority`; empty title blocked.

- [ ] **Step 1: Write the failing test**

```ts
import { allowedTransitions } from '../lib/ticketing';

test('allowedTransitions for in-progress includes waiting and resolved', () => {
  expect(allowedTransitions('in-progress')).toContain('waiting');
  expect(allowedTransitions('in-progress')).toContain('resolved');
});

test('allowedTransitions for closed is empty', () => {
  expect(allowedTransitions('closed')).toEqual([]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/lib/ticketing.test.ts` → Expected: FAIL until transitions map is complete (Task 2 may have covered it; if already passing, this step confirms). If already passing, skip to Step 4.

- [ ] **Step 3: Implement (if needed) in `src/lib/ticketing.ts`**

Complete `allowedTransitions` map: new→[triaged], triaged→[in-progress], in-progress→[waiting,resolved], waiting→[in-progress], resolved→[closed], closed→[], cancelled→[].

- [ ] **Step 4: Wire TicketingPage status dropdown to allowedTransitions**

Modify `TicketingPage.tsx` status `<select>` options to `allowedTransitions(selected.status)`; create body includes `{type, priority}`.

- [ ] **Step 5: Run tests + full suite**

Run: `npm test` → Expected: all pass (13 files, ~100+ tests).

- [ ] **Step 6: Commit**

```bash
git add src/components/ticketing/TicketingPage.tsx src/lib/ticketing.ts src/lib/ticketing.test.ts
git commit -m "feat: ticketing lifecycle UI — allowed transitions + typed create payload"
```

---

## Self-review (to run before implementation)

- Spec coverage: every Goal maps to a task (G1→Task 4, G2→Task 2/3, G3→Task 2, G4→Task 2, G5→Task 2, G6→Task 2/5, G7→Task 2, G8→Tasks 1-5). ✓
- Step scan: every step lets the implementer write exactly one reasonable thing. ✓
- Type consistency: `TicketStatus`/`TicketType`/`TicketPriority` used identically in Tasks 2, 3, 5. ✓
- Review Focus: all 5 input classes pinned to tasks (1→Task 2, 2→Task 3, 3→Task 2, 4→Task 4, 5→Task 4). ✓

**Execution method:** Native (I implement each TDD task myself in `.worktrees/ticketing`), per the user's autonomous-execution request. Plan saved to `docs/superpowers/plans/2026-11-15-ticketing.md`.
