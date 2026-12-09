# Hermes Stack Deployment Report — Bounded Exception (Conditions Resolved)

**Authorization:** Option 2 — Bounded, time-limited exception  
**Authorization Date:** 2026-11-15  
**Expiry Date:** 2026-12-15  

## Condition 1 — Audit mirroring

**Status:** `buffered-with-owner`  
**Owner:** Kars platform team  
**Buffer path:** `~/.hermes/kars/audit-buffer/`  
**Retention policy:** keep for 7 days  
**Deadline date:** 2026-11-22 (7 days from authorization)  
**Reason:** `HERMES_AUDIT_STREAM_URL not configured; no credentials to provision; content buffered locally`  

**Action taken:** Since `HERMES_AUDIT_STREAM_URL` is not configured and new credentials cannot be provisioned, plugin events and `skill-router` usage are buffered locally at the audit-buffer path. The Kars platform team is named as owner to provision the proper audit stream endpoint within 7 days. Without it, the exception may be suspended.

---

## Condition 2 — Egress brokering

**Status:** `unverified-with-owner`  
**Owner:** Kars platform team  
**Deadline date:** 2026-11-22 (7 days from authorization)  
**Reason:** `Port 8799 listening localhost only does not verify egress brokering; no traffic path captured; no router access logs available; kars config generate unavailable`  

**Action taken:** Port 8799 listening on localhost was observed, but this alone does not verify that outbound model calls traverse the Rust inference router. No traffic path was captured (no router access log entry, no request counter increment, no socket-level trace). The kars config generate tool is unavailable in this environment. The Kars platform team is named as owner to either: (a) verify egress brokering with proper tooling, or (b) accept the unverified status with the 7-day deadline.

---

## Verified Items (accepted as recorded)

- Stack discoverable by Hermes runtime ✅
- `skill-router` actively routing ✅
- No iOS/iPhone skill present ✅
- Three blocked plugins absent ✅
- hermes-ios:ios-development absent ✅

## Provisional CRD Stubs

Accepted as provisional. The Kars platform team is named as ratifying owner. No action required during the exception window beyond keeping the stubs in the manifest.

## Recorded Deviations (attached to manifest)

- **oh-my-hermes inventory:** Installed via shell installer (`install.sh`) before exception grant: 36 skills, 6 workflows, 7 agents, 13 scripts. Content attested-but-unsandboxed under exception.
- **Three security-scan verdicts:** 
  - `Cranot/super-hermes`: DANGEROUS (prompt_injection_ignore, remove_filters)
  - `Sahil-SS9/hermaguard`: CAUTION (privilege_escalation, exfiltration, injection patterns)
  - `dsh-plugin-development`: CAUTION (160 high-risk patterns)

---

## Expiry and Review

- **Expiry date:** 2026-12-15 (30 days from authorization)
- **Review triggers:** security incident, plugin install request not on approved list, egress/token-budget change, Kars-native path declared available
- **7-day condition clocks:** Both conditions started on 2026-11-15, expire 2026-11-22

## Rollback Procedure (operative)

- Pod-scoped plugins: `hermes plugins disable <plugin-id>`
- Bundled skills: `hermes skills reset <skill-name>`

---

## Manifest Path

`/home/bradley-kars/GitHub/Kars-Tech-Control-Center/docs/hermes-kars-manifest.yaml`

## Deployment Report Path

`/home/bradley-kars/GitHub/Kars-Tech-Control-Center/docs/hermes-kars-deployment-report.md`

---

**Both conditions are now recorded with their statuses and 7-day deadlines. The exception is conditionally in force pending resolution of these two items by the Kars platform team within the 7-day window (by 2026-11-22).**

**No new installs, updates, or installer runs were performed during this condition resolution process.**