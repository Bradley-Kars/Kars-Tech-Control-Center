# Kars-Tech-Control-Center — Master Plan
## 38 Sequential Tasks — All 13 Categories Covered

TASK 1: Ticket Data Model
What gets built: Ticket YAML frontmatter schema and markdown body structure
Done when: Ticket file readable, CLI `ticket new` generates valid file
Depends on: None (foundational)

TASK 2: Client Data Model
What gets built: Client schema with name, address, email, phone, preferred contact method, notes
Done when: CLI `client new` collects all fields, client appears in dropdowns
Depends on: Task 1

TASK 3: Device Data Model
What gets built: Device schema with hostname, IP, MAC, OS, status, location, tags
Done when: CLI `device new` works, device appears in ticket assignments
Depends on: Task 1

TASK 4: User Data Model
What gets built: User schema with name, role, permissions, admin flag, UUID
Done when: Admin account created with full access, cannot be deleted (cancel only)
Depends on: Task 1

TASK 5: Ticket Lifecycle State Machine
What gets built: new → triaged → in-progress → waiting → resolved → closed → cancelled
Done when: CLI `ticket status` transitions work correctly between all states, forbidden transitions rejected with clear message
Depends on: Tasks 1-3 (data models)

TASK 6: Ticket Type + Priority Enums + Auto-Assignment Rules
What gets built: Type enum [support, hardware, network, software, security, backup, consult, setup] with auto-assignment rules from description keywords
Done when: `ticket new --type <type> --priority <priority>` works, auto-assignment from text matching rules
Depends on: Tasks 1-3, State Machine

Priority Rules (concrete):
- urgent: Down. Data at risk. Revenue stopping. Alarm tripping. → immediate response, drop everything
- high: Blocked work, hard deadline, security concern, business-critical → same-day response
- medium: Normal break/fix, setup, request → next available slot, 1-2 day response
- low: Nice-to-have, "whenever you're out here" → backlog, batch with other low priorities

TASK 7: Admin Account Creation
What gets built: Admin user with full access, UUID, cannot be deleted (cancel only)
Done when: `user create --admin admin@domain.com` works, admin sees everything, cannot be deleted
Depends on: User data model

TASK 8: Billing Engine — Rate Lookup
What gets built: commercial $85/hr, residential $65/hr, flat-rate diagnostic $39, virus removal $49, Wi-Fi setup $89
Done when: `ticket bill` correctly computes amounts, invoice generation works, rates configurable but these defaults embedded
Depends on: Tasks 1-3 (data models), Admin account (Task 7)

TASK 9: Flat-Rate Billing Entries
What gets built: Flat-rate entries: diagnostic $39, virus removal $49, Wi-Fi setup $89
Done when: Flat-rate tickets bill correctly, flat-rate flag in ticket frontmatter, amount set independent of hours (by definition for flat-rate)
Depends on: Rate lookup engine (Task 8)

TASK 10: Billing Engine — Invoice Generation
What gets built: Invoice from worklogs, invoice number sequence (INV-YEAR-###), payment tracking (paid-cash/paid-card/paid-check/uninvoiced/no-charge)
Done when: `ticket bill` generates invoice, invoice number sequence works, payment status tracking works
Depends on: Rate lookup engine (Task 8), State machine (Task 5 — invoice generation on close/resolve)

TASK 11: Client Role Scaffold — Visibility Rules
What gets built: Role scaffold: client sees only their own devices, their assigned tickets, shared tickets, unassigned tickets. No backend services, just app-built role system
Done when: Role definitions written, CLI reflects the visibility rules, no backend services created
Depends on: Device data model (Task 3), Admin account (Task 7)

TASK 12: Bridge Configuration
What gets built: Bridge URL, token, Tailscale accessibility
Done when: Bridge URL and token configured, Tailscale accessibility confirmed, `0.0.0.0:8799` without `--accept-routes`
Depends on: None (standalone config)

TASK 13: Integration Stub — AdGuard
Done when: `adguard status` works, toggle filtering on/off, config read from local file
Depends on: None (standalone stub)

TASK 14: Integration Stub — Home Assistant
Done when: `ha status` works, toggle entities on/off, config read from local file
Depends on: None (standalone stub)

TASK 15: Integration Stub — Docker
Done when: `docker status` works, start/stop containers, view logs from local Docker API or mock
Depends on: None (standalone stub)

TASK 16: Integration Stub — Nextcloud
Done when: `nc status` works, shares list, quota check, activity log read from local directory
Depends on: None (standalone stub)

TASK 17: Integration Stub — Prowlarr
Done when: `prowlarr status` works, queue view, search results from local JSON mock
Depends on: None (standalone stub)

TASK 18: Integration Stub — Lidarr/Radarr/Sonarr
Done when: `lidarr status` works (and radarr/sonarr), library view, search results from local JSON mock
Depends on: None (standalone stub)

TASK 19: Integration Stub — Tailscale
Done when: `tailscale status` works, peer list, exit node status, local config read
Depends on: None (standalone stub)

TASK 20: Observability Setup — Audit Logging
Done when: Audit events logged with type, timestamp, actor, action, outcome
Depends on: Data models foundation

TASK 21: Observability Setup — Egress Brokering
Done when: All outbound model calls traverse router, router access logs show all calls, no direct socket connections on 8799
Depends on: Data models foundation

TASK 22: Observability Setup — Token Budget
Done when: Per-agent token budget and rate limits enforced
Depends on: Data models foundation, Admin account

TASK 23: Interface Customization
Done when: Tailwind branding, layout configurable, widget arrangements savable
Depends on: Data models, Deployment setup

TASK 24: Notification System
Done when: Overdue ticket alerts triggered, update notifications sent, client alert preferences configurable
Depends on: State machine, Interface customization

TASK 25: API Rate Limits & Quotas
Done when: Rate limits configured, exceeded requests rejected with clear message, quotas resettable
Depends on: User data model, Interface customization

TASK 26: Backup & Recovery
Done when: Backup created, restore tested, retention policy documented, recovery time objective defined
Depends on: Data models, Deployment setup

TASK 27: Search & Filtering
What gets built: Quick ticket search, client filter, status filter
Done when: Search results return relevant tickets with correct filters
Depends on: Data model foundation

TASK 28: Deployment Setup
Done when: `make run` or equivalent works, environment configured, first-run wizard completed
Depends on: All previous tasks

TASK 29: Codebase-Inspection Skill
Done when: Skill runs, generates HTML report, SVG badge, CSV export on Kars-Tech-Control-Center codebase
Depends on: Data model foundation

TASK 30: Skill Router Configuration
Done when: `hermes chat --skill router "create ticket about wifi" routes to superpowers plan skill correctly, routing decisions logged
Depends on: Tasks 1-6, Deployment setup

TASK 31: Weekly Review Planning
Done when: Weekly review CLI works, commitments tracked, stalled work identified, next-week plan generated
Depends on: Data model foundation

TASK 32: Sprint / Iteration Planning
Done when: Sprint planning CLI works, tasks estimated, commitments recorded, review criteria defined
Depends on: Deployment setup

TASK 33: User Role Refinement
Done when: Role definitions written, CLI reflects role permissions, test scenarios pass
Depends on: Client role scaffold, Admin account

TASK 34: Optional Integrations — MySpeed (DROPPED)
Done when: Explicitly do not implement, per user request
Depends on: N/A

TASK 35: Final Polish & User Acceptance
Done when: User accepts the system, no critical bugs, documentation complete
Depends on: Tasks 1-34

TASK 36: Post-Launch Monitoring
Done when: Monitoring dashboard operational, alerts configured, review schedule set
Depends on: Tasks 1-35

TASK 37: Documentation — Comprehensive Guide
Done when: Comprehensive user and administrator guide complete, marked up for Hermes standards, examples working
Depends on: Tasks 1-36

TASK 38: Release Notes
Done when: Release notes complete, marked up, published to appropriate channel
Depends on: Tasks 1-37

TASK 39: Release Planning
Done when: Release plan complete with milestones, dates, responsibilities assigned, timeline agreed
Depends on: Tasks 1-38