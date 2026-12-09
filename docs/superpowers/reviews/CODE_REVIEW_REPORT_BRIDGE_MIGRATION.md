# Code Review Report — Bridge Migration (Workstream B)

**Scope:** Retroactive ("Pedantic Architect") review restricted to the changed
files in diff `d0fbe9d..ab54f5d` (the desktop-to-web bridge migration). The rest
of the codebase was not in scope for this workstream and is not re-reviewed here.
**Baseline commit:** `d0fbe9d` (HEAD of `main` at branch time).
**Reviewed commit:** `ab54f5d` (HEAD of `migration/superpowers`).
**Changed files (20):** see diff stat below. Net +1488 / −1220 lines.

```
package.json            -3   (dropped @tauri-apps/api, @tauri-apps/cli, tauri script)
vite.config.ts          -2   (dropped TAURI_ from envPrefix)
src/lib/bridge.ts       +999 (NEW — fetch bridge client, ~130 wrappers)
src/lib/bridge.test.ts  +252 (NEW — 5 tests)
src/lib/tauri-commands.ts -856 (replaced with `export * from './bridge'` + type re-exports)
src/test/setup.ts       -26  (stub global fetch; removed dead @tauri-apps event/window mocks)
src/components/ticketing/TicketingPage.tsx   +35/−35  (invoke -> bridge functions)
src/components/ticketing/TicketingPage.test.tsx +43/−43 (mock bridge instead of @tauri-apps)
src/components/ui/Label.tsx   +27 (NEW — fixes committed baseline breakage)
src/components/ui/Label.test.tsx +19 (NEW)
8 page test files       ~+130/−130 (vi.mock -> importOriginal spread + Record cast)
```

---

## CRITICAL — broken core functionality / build

None. The migration does not break the build, the test suite, or any runtime
behaviour covered by tests.

---

## HIGH — logic errors / reliability / best-practice violations

| # | Finding | Location | Severity | Remediation direction |
|---|---------|----------|----------|----------------------|
| H1 | **`bridgeRequest` and every wrapper return `Promise<any>`.** Callers receive untyped data; `TicketingPage.tsx` had to cast `(t: any)` at the two `tickets.find((t) => ...)` call sites (lines 151/166 after edit) because `bridge.ts` returns `any` where the old `invoke<TicketingOverview>()` was generic. This defeats type safety across all ~130 call sites and is the single largest typing regression of the migration. | `src/lib/bridge.ts:45` (signature), all wrappers, `src/components/ticketing/TicketingPage.tsx:151,166` (casts) | HIGH | Type the bridge return. Either (a) add generics `bridgeRequest<T>(...): Promise<T>` and type each wrapper's payload/response, or (b) define shared response interfaces (`TicketingOverview`, `ServerConfig[]`, etc.) and annotate wrappers. Remove the `(t: any)` casts in TicketingPage once typed. |
| H2 | **Global `fetch` stub in test setup returns `{}` 200 for every call, with no non-2xx coverage.** `setup.ts:9-12` stubs `fetch` with `mockImplementation` returning a fixed JSON 200 `Response`. Tests can never exercise `BridgeError` (non-ok), timeout/abort, or non-JSON error paths through the setup stub. A component that mishandles a 500 would still pass. | `src/test/setup.ts:9-12` | HIGH | Add per-test override support (already present via `vi.fn()` + `mockResolvedValue` in bridge.test.ts, but not in setup.ts). Either keep setup's stub as a lenient default and let individual tests `mockResolvedValueOnce`/`mockRejectedValue` for error paths, or document that component tests must override fetch per case. |
| H3 | **No consumer-relies check performed for removed `tauri-commands.ts` symbols.** The old 838-line file was deleted and replaced with `export * from './bridge'` plus type re-exports (`Alert`, `AlertFilter`, `AlertSeverity`, `MetricPoint`, `MetricSeries`). If any consumer imported a symbol that is neither a bridge function nor one of those five types, it would be a silent runtime `undefined` — but `vite build` and `tsc` pass, so all imports resolve. Verified by build, not by symbol audit. | `src/lib/tauri-commands.ts` | HIGH | (Build-green evidence exists.) Do a symbol audit: grep every `from '../../lib/tauri-commands'` (or equivalent) import site and confirm each imported name exists on `bridge.ts` or in the type re-exports. |

---

## MEDIUM — code smells / correctness gaps

| # | Finding | Location | Remediation direction |
|---|---------|----------|----------------------|
| M1 | **`bridge.test.ts` coverage gaps.** 5 tests: 3 for `bridgeRequest` (GET/POST/error), 1 shape test (all expected exports exist), 1 BridgeError-class test. No tests for: timeout/abort, non-JSON error body, empty/`text()` responses, individual wrapper functions, `BridgeError.message`/`name`, or `getBaseUrl`/`getToken` meta-tag override. | `src/lib/bridge.test.ts` | Add tests for abort/timeout, non-JSON 500, `res.text()` fallback, and a sample of wrappers (e.g. `ticketingCreateTicket` body shape, `meshcentralGetProcesses` query params). |
| M2 | **Bridge endpoint paths are best-guess REST.** `bridge.ts` header comment acknowledges paths are inferred from command names and concentrated here for single-point re-pointing. Unverified against a real bridge contract. | `src/lib/bridge.ts:1-8`, every wrapper path | When the real bridge contract is known, re-point paths in `bridge.ts` only. |
| M3 | **`bridgeRequest` returns `res.text()` for non-JSON content types.** Callers expecting JSON on a 200 with no/incorrect `content-type` header get a string, not parsed data. | `src/lib/bridge.ts:72-74` | Document; callers should ensure the bridge sends `application/json`. |
| M4 | **`importOriginal` spread cast loses typings.** Page tests cast `(await importOriginal()) as Record<string, unknown>` before spreading, so the real bridge functions are re-exposed without type info inside the mock. Works at runtime (vitest erases types), but a future wrapper renamed/removed won't be caught by the mock. | 9 page test files | Acceptable trade-off; the shape test in `bridge.test.ts` guards the export surface. |
| M5 | **`ticketingCreateTicket` payload uses `title`, but the old `invoke('ticketing_create_ticket', {text: ...})` used `text`.** The migration changed the field name to match the bridge's expected shape. Any existing bridge server expecting `text` would silently ignore `title`. | `src/components/ticketing/TicketingPage.tsx:111`, `bridge.ts:964-971` | Confirm bridge contract field name (`title` vs `text`) before production use. |

---

## LOW — style / docs / consistency

| # | Finding | Location | Remediation direction |
|---|---------|----------|----------------------|
| L1 | **Bridge wrapper naming convention is consistent** (`ticketing*`, `meshcentral*`, `docker*`, etc.) and mirrors the old command names. Good. | `src/lib/bridge.ts` | None. |
| L2 | **Header comment documents best-guess paths and single-point re-pointing.** Helpful for future maintainers. | `src/lib/bridge.ts:1-8` | None. |
| L3 | **`config/loader.ts` Node-`fs` migration (B2) was deferred** — verified dead code: no frontend source imports `src/config/`. Not in scope for this diff; no build impact. | `src/config/loader.ts` | Address separately if config ever needs to load in the browser. |
| L4 | **`@tauri-apps` removed from `package.json`/`vite.config.ts`** but `review:all` script still references `cd src-tauri && cargo ...`. Dead script now that `src-tauri/` is deleted. | `package.json:21` | Remove the tauri/cargo portion of `review:all` when cleaning up. |

---

## Summary

No CRITICAL findings. 3 HIGH (untyped `any` bridge returns, fetch stub with no non-2xx coverage, unverified symbol parity), 5 MEDIUM, 4 LOW. The migration is build-green and test-green (15 files / 121 tests). The two `any` casts in `TicketingPage.tsx` are symptoms of H1 and should be typed at the source (`bridge.ts`) before merge or filed as a tracked follow-up.
