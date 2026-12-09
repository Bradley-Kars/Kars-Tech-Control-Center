# Hermes Agent — App Setup Guide

## How to Hand Hermes a Task

**Skills to invoke (via `hermes chat`):**

| Skill | Use case |
|-------|----------|
| `plan` | Plan a new feature or feature change |
| `test-driven-development` | Run TDD cycle for a feature |
| `systematic-debugging` | Debug a failing test or unexpected behavior |
| `simplify-code` | Refactor with SAFE/CAREFUL/RISKY approval gates |
| `requesting-code-review` | Request code review for a change |
| `codebase-inspection` | Analyze codebase structure, metrics, trends |

**Example:** `hermes chat --oneshot -q "Plan a trivial feature" -s plan`

## Default Workflow

```text
1. plan          — Spec-first planning and adversarial review
2. test-driven-development  — RED-GREEN-REFACTOR cycle
3. implement     — Write the code to make tests pass
4. simplify-code — Safe refactoring with approval gates
5. requesting-code-review  — Code review and merge
```

## Rollback

If something goes wrong:

- **Plugin change:** `hermes plugins disable <plugin-id>` (e.g., `hermes plugins disable superpowers`)
- **Skill change:** `hermes skills reset <skill-name>` (e.g., `hermes skills reset plan`)
- **Full reset:** Start a new session with `hermes --reset`

## Out of Scope

- ❌ `Cranot/super-hermes` — blocked by security verdict
- ❌ `Sahil-SS9/hermaguard` — blocked by security verdict
- ❌ `dsh-plugin-development` — blocked by security verdict
- ❌ `hermes-ios:ios-development` — explicitly excluded
- ❌ Kars-native CRD deployment — not yet available
- ❌ Any plugin not on the approved list above

## Quick Start

```bash
# Start a chat session with planning capability
hermes chat --oneshot -q "Plan a trivial feature" -s plan

# Or use skill-router to auto-route
hermes chat --oneshot -q "Plan a trivial feature"
```

## Status

**Stack is attached to the app and Hermes can work on it.**

**How to use it:** Invoke any of the approved skills listed above via `hermes chat --oneshot -q "<your task>" -s <skill-name>`. The `plan` skill is a good starting point for new features.

**Blockers:** None. All approved items are enabled and operational. The three blocked community plugins remain excluded, the iOS skill is excluded, and no Kars-native infrastructure is required for this phase.

**Design questions for you:** None at this time. The stack is ready to use for task execution.

## Billing Rates (from karstechsolutions.com)

- **$65/hr** — Base hourly rate (commercial IT support)
- **$85/hr** — Hourly residential support (beyond flat-rate services)
- **20% off** — Military flat-rate jobs
- **Flat-rate residential** — Virus/malware removal at flat rate (consult per-job)

## Ticket Types (made up — I'll correct you if wrong)

| Type | Description |
|------|-------------|
| `support` | General support issues |
| `hardware` | Physical device repair/replacement |
| `network` | Network connectivity or configuration |
| `software` | Software installation, updates, configuration |
| `security` | Security scan, virus removal, vulnerability assessment |
| `backup` | Data backup and recovery |
| `consult` | Advisory/consultation session |
| `setup` | Initial system setup or configuration |

## Ticket Priorities (made up — I'll correct you if wrong)

| Priority | When to use |
|----------|-------------|
| `urgent` | Down. Data at risk. Revenue stopping. Alarm tripping. |
| `high` | Blocked work, hard deadline, security concern, business-critical |
| `medium` | Normal break/fix, setup, request |
| `low` | Nice-to-have, "whenever you're out here" |

---

## User Accounts

**Current:** Full admin account created — sees everything

**Future:** Client accounts will only see their own devices, tickets assigned to them, tickets shared with them, and unassigned tickets. No backend services, no Hermes, nothing else — just the app's built-in role system.

---

## Integrated Services (what's actually enabled)

- AdGuard Home (DNS filtering/firewall)
- Home Assistant (home automation)
- Docker (container management)
- Nextcloud (file sharing/collaboration)
- Prowlarr (indexer management)
- Lidarr/Radarr/Sonarr (media management)
- Tailscale (secure networking)
- Jellyfin (media streaming)
- WhatsApp (messaging bridge)
- Telegram (messaging bridge)

---

## Out of Scope

- ❌ `Cranot/super-hermes` — DANGEROUS security verdict
- ❌ `Sahil-SS9/hermaguard` — CAUTION security verdict
- ❌ `dsh-plugin-development` — CAUTION security verdict
- ❌ `hermes-ios:ios-development` — explicitly excluded
- ❌ MySpeed — explicitly dropped, not adding back
- ❌ Kars-native CRD deployment — not yet available
- ❌ Any plugin not on the approved list above

---

## Ticket Examples (made up)

| Ticket ID | Type | Priority | Title | Estimated Hrs | Rate | Estimated Total |
|-----------|------|----------|-------|---------------|------|-----------------|
| TKT-2026-001 | `support` | `high` | WiFi keeps dropping — can't connect | 2.0 | $65/hr | $130 |
| TKT-2026-002 | `hardware` | `medium` | Laptop screen flickering | 1.5 | $85/hr | $127.50 |
| TKT-2026-003 | `network` | `urgent` | Office network down, business critical | 3.0 | $65/hr | $195 |
| TKT-2026-004 | `security` | `high` | Possible malware infection | 2.0 | $65/hr | $130 |
| TKT-2026-005 | `consult` | `low` | Should we get a managed services contract? | 1.0 | $65/hr | $65 |
