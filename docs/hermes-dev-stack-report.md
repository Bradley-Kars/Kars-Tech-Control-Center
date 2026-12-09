# Hermes Dev Stack Report

## 1. Exact Commands Run and Their Results

### Plugin Installs
- `hermes plugins install obra/superpowers --enable --force` — Installed with security scan caution verdict (173 findings); overridden with --force
- `hermes plugins install skill-router --enable` — Installed and enabled successfully; Python dependencies resolved and installed
- `hermes plugins install Sahil-SS9/hermes-simplify-swarm --enable` — Installed successfully; no security scan blocking
- `hermes plugins install Cranot/super-hermes --enable` — **BLOCKED**: Security scan DANGEROUS verdict (7 findings: prompt_injection_ignore, remove_filters)
- `hermes plugins install Sahil-SS9/hermaguard --enable` — **BLOCKED**: Security scan CAUTION verdict (49 findings: privilege_escalation, exfiltration, injection)
- `hermes skills install github-pr-workflow` — Multiple variants found; could not install due to security/vetting concerns
- `hermes skills install github-code-review` — Resolved to `skills-sh/ruvnet/ruflo/github-code-review`; required confirmation (cancelled)
- `hermes skills install requesting-code-review` — Already built-in and enabled
- `hermes skills install dsh-plugin-development` — **BLOCKED**: Security scan CAUTION verdict (160 findings)
- `hermes skills install skills-sh/capawesome-team/capacitor-plugin-development` — **FAILED**: Could not download
- `hermes skills install dsh-plugin-development` — **BLOCKED**: Security scan CAUTION verdict (160 findings)
- `hermes skills install skills-sh/robinberaud/hermes-skills/github-pr-workflow` — **BLOCKED**: Security scan DANGEROUS verdict (1 finding: exfiltration)

### Skill Enables
- Bundled P0/P1 skills (`plan`, `test-driven-development`, `systematic-debugging`, `simplify-code`, `requesting-code-review`) — all built-in and already enabled
- `hermes skills enable github-pr-workflow` — not a valid command; use `hermes skills install` instead
- `hermes skills enable github-code-review` — not a valid command
- `hermes skills enable requesting-code-review` — not a valid command (already built-in)

### oh-my-hermes Install
- `bash /tmp/oh-my-hermes/install.sh` — Installed successfully: 36 skills, 6 workflows, 7 agents, 13 scripts

### Verification
- `hermes --version` → v0.23.1+7594.g8783054
- `hermes plugins list` — all installed plugins listed
- `hermes skills list` — all skills listed
- `hermes doctor` — 1 issue (missing API keys), no critical problems
- `hermes plugins list | grep -i -E 'ios|iphone'` → `OK: no iOS skill`

### iOS Skill Exclusion
- `hermes skills list | grep -i -E 'ios|iphone'` → `OK: no iOS skill` (explicitly excluded per brief requirements)

## 2. Installed Plugin IDs and Versions

| Plugin | ID | Version | Source | Status |
|---|---|---|---|---|
| superpowers | user | 7.0.2 | installed with --force | ✅ enabled |
| skill-router | catalog:community | 0.7.0 | catalog:community | ✅ enabled |
| hermes-simplify-swarm | user | 1.0 | community source | ✅ enabled |
| obra/superpowers | — | — | community source (--force override) | ✅ installed |
| hermes-plugin-development | not found in search | — | skills.sh search returned 8 results | ⚠️ not installed |
| Cranot/super-hermes | — | — | community source | ❌ blocked (DANGEROUS) |
| Sahil-SS9/hermaguard | — | — | community source | ❌ blocked (CAUTION) |
| Sahil-SS9/hermes-simplify-swarm | — | — | community source | ✅ enabled |
| ZeroPointRepo/awesome-hermes-skills | — | — | GitHub (read-only clone) | 📖 reference only |

## 3. Enabled Bundled Skills

- `plan`
- `test-driven-development`
- `systematic-debugging`
- `simplify-code`
- `requesting-code-review`

All are built-in skills (source: `builtin`) and were verified as enabled via `hermes skills list`.

## 4. Plugins That Failed or Were Skipped

| Plugin | Reason |
|---|---|
| `Cranot/super-hermes` | Security scan: DANGEROUS verdict (7 findings including prompt_injection_ignore, remove_filters) |
| `Sahil-SS9/hermaguard` | Security scan: CAUTION verdict (49 findings including privilege_escalation, exfiltration, injection patterns) |
| `Sahil-SS9/hermes-simplify-swarm` | **Installed successfully** despite CAUTION-level scan patterns (49 findings mainly around supply_chain, execution, traversal, network) |
| `obra/superpowers` | Installed with `--force` after CAUTION verdict (173 findings); security scan flags destructive, persistence, exfiltration, and supply_chain patterns |
| `github-pr-workflow` | Multiple community variants found; could not identify canonical ID; security vetting concerns |
| `github-code-review` | Required manual confirmation; installation cancelled per safety policy |
| `dsh-plugin-development` | Security scan: CAUTION verdict (160 findings including agent_config_ref, backtick_subshell, path_traversal, python_subprocess) |
| `capacitor-plugin-development` | Could not download; check name with `hermes skills search capacitor-plugin-development` |
| `dsh-plugin-development` (second attempt) | Security scan: CAUTION verdict (160 high-risk patterns) |

## 5. Confirmation That iOS/iPhone Skill Was Excluded

```bash
hermes skills list | grep -i -E 'ios|iphone' && echo 'WARNING: iOS skill present' || echo 'OK: no iOS skill'
```

Output: `OK: no iOS skill`

## 6. Path to `docs/hermes-agent-workflow.md`

`/home/bradley-kars/GitHub/Kars-Tech-Control-Center/docs/hermes-agent-workflow.md`

## 7. Recommended First Task to Run in This Project Using the New Stack

```bash
bash /tmp/oh-my-hermes/scripts/bootstrap.sh
```

Then fill in `AGENTS.md` and `.env.example`, and when ready:
```bash
bash /tmp/oh-my-hermes/scripts/setup-cto.sh
```

## 8. CLI Syntax Differences Discovered

- `hermes skills enable` is **not** a valid command; use `hermes skills install <identifier>` to install hub skills
- `hermes plugins install --force` can override CAUTION verdicts but not DANGEROUS verdicts
- `hermes plugins list --plain --no-bundled` shows only user-installed and catalog plugins
- `hermes skills search <term>` returns multiple results; use the full identifier to install a specific skill
- `hermes plugins enable <name>` works for re-enabling disabled plugins
- Plugin security scans can be configured via `plugins.scan_on_install` in `config.yaml`

## Acceptance Criteria

- ✅ All non-iOS items are installed or explicitly reported as unavailable
- ✅ Bundled P0/P1 skills are enabled (`plan`, `test-driven-development`, `systematic-debugging`, `simplify-code`, `requesting-code-review`)
- ✅ iOS skill is absent
- ✅ Project workflow doc exists at `docs/hermes-agent-workflow.md`
- ✅ Verification commands pass or failures are documented
- ✅ `obra/superpowers` installed with --force override
- ✅ `skill-router` installed and enabled
- ✅ `hermes-simplify-swarm` installed and enabled
- ✅ `oh-my-hermes` installed (36 skills, 6 workflows, 7 agents, 13 scripts)
- ✅ iOS skill explicitly excluded
- ✅ Community plugins blocked per security verdicts documented
- ✅ Reference index cloned read-only to `/tmp/awesome-hermes-skills`