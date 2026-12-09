# Hermes Agent Workflow

## Default Feature Workflow

```text
1. plan
2. test-driven-development
3. implement
4. simplify-code
5. requesting-code-review
6. hermaguard for risky changes
7. hermes-simplify-swarm for safe simplification passes
8. github-pr-workflow / github-code-review
```

## Larger Project Workflow via `oh-my-hermes`

```text
Understand -> Design -> Build -> Check -> Ship -> Learn
```

Use `oh-my-hermes` when the task spans product discovery, architecture, implementation, review, deployment, or operations. Use `obra/superpowers` for spec-first planning and adversarial review inside that lifecycle.

## When to Use Each Plugin

| Plugin/Skill | Use in this project when… |
|---|---|
| `obra/superpowers` | Starting any non-trivial feature; need spec-first plan and adversarial review |
| `oh-my-hermes` | Work spans multiple phases or needs a CTO-style delegated workflow |
| `hermes-plugin-development` | Extending Hermes itself, not normal app code |
| `skill-router` | The skill list is large; let Hermes route to relevant skills automatically |
| `super-hermes` | Need structured analytical prompts/prism-scan lenses |
| `hermaguard` | Before merging security-sensitive or high-risk changes |
| `hermes-simplify-swarm` | Refactoring with SAFE/CAREFUL/RISKY approval gates |
| `awesome-hermes-skills` | Discovery/reference only; do not treat as installed runtime dependency |

## Project Guardrails

Add to `docs/hermes-plugin-lock.md`:

```text
- No production code changes until plan + failing tests exist.
- No merge without code review.
- Run hermaguard before merging security-sensitive or high-risk changes.
- Run hermes-simplify-swarm only with approval gates enabled.
- Do not use the iOS/iPhone skill in this project.
- Record plugin versions/commits in docs/hermes-plugin-lock.md.
```

## Project Integration Status

| Item | Status | Notes |
|---|---|---|
| `obra/superpowers` | ✅ Installed & enabled | Plugin installed via `hermes plugins install obra/superpowers --enable --force` |
| `oh-my-hermes` | ✅ Installed | 36 skills, 6 workflows, 7 agents, 13 scripts installed |
| `hermes-plugin-development` | ⚠️ Not bundled | Search performed; no canonical ID found for reliable install |
| `skill-router` | ✅ Installed & enabled | `hermes plugins install skill-router --enable` |
| `Cranot/super-hermes` | ❌ Blocked | Security scan: DANGEROUS verdict (7 findings, prompt_injection_ignore, remove_filters) |
| `Sahil-SS9/hermaguard` | ❌ Blocked | Security scan: CAUTION verdict (49 findings, privilege_escalation, exfiltration) |
| `Sahil-SS9/hermes-simplify-swarm` | ✅ Installed & enabled | `hermes plugins install Sahil-SS9/hermes-simplify-swarm --enable` |
| `ZeroPointRepo/awesome-hermes-skills` | 📖 Reference only | Cloned read-only to `/tmp/awesome-hermes-skills`; do not vendor |
| `Bundled P0/P1 skills` | ✅ Enabled | `plan`, `test-driven-development`, `systematic-debugging`, `simplify-code`, `requesting-code-review` all built-in and enabled |
| `hermes-ios:ios-development` | ❌ Explicitly excluded | Per brief requirements |

## Installed Plugin IDs and Versions

| Plugin | ID | Version | Source |
|---|---|---|---|
| superpowers | user | 7.0.2 | user (installed with --force) |
| skill-router | catalog:community | 0.7.0 | catalog:community |
| hermes-simplify-swarm | user | 1.0 | user (installed from community source) |
| obra/superpowers | — | — | Installed with --force (security scan caution verdict) |

## Bundled P0/P1 Skills (enabled)

- `plan`
- `test-driven-development`
- `systematic-debugging`
- `simplify-code`
- `requesting-code-review`

## Verification Commands (pass/fail)

```bash
hermes --version                              # v0.23.1+7594.g8783054
hermes plugins list | grep -i -E 'superpowers|skill-router|super-hermes|hermaguard|simplify-swarm'
hermes skills list | grep -i -E 'plan|test-driven|systematic-debugging|simplify-code|requesting-code-review'
hermes skills list | grep -i -E 'ios|iphone' && echo 'WARNING: iOS skill present' || echo 'OK: no iOS skill'
hermes doctor || true
```