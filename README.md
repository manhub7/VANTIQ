# VANTIQ

**Build with context. Ship with confidence.**

VANTIQ is an **Engineering Delivery Intelligence** application built on **Atlassian Forge** for Jira, Confluence, and Rovo. It helps engineering teams answer three questions before committing or shipping:

1. **Are we building the right thing?** — Compares Jira issues against linked Confluence specifications.
2. **Can we deliver it on time?** — Surfaces active sprint blockers, overdue work, and unassigned items.
3. **Are we ready to ship?** — Computes a deterministic, evidence-backed readiness score (0–100) with transparent coverage and limitations.

## Capabilities (Four Forge Modules)

| Module | Type | Purpose |
|---|---|---|
| **Issue Intelligence** | `jira:issuePanel` | Analyzes a Jira issue against its linked (or search-discovered) Confluence specification with a deterministic 5-category readiness breakdown and expandable evidence. |
| **Delivery Radar** | `jira:projectPage` | Discovers Scrum boards and active sprints, computes completion/blocker/overdue/unassigned metrics, and classifies delivery health (`GO` / `AT_RISK` / `NO_GO` / `UNKNOWN`). |
| **VANTIQ Assistant** | `rovo:agent` | Conversational assistant grounded exclusively in verified Action outputs. |
| **VANTIQ Skill** | `rovo:skill` | Reusable workflows (`get-issue-readiness`, `get-sprint-health`) enforcing evidence-first and read-only boundaries. |

## Architecture & Stack

- **Platform:** Atlassian Forge Cloud (`nodejs26.x`, `arm64`, `256 MB`)
- **UI:** Forge Custom UI — React 18, TypeScript, Vite 8 (`static/main-custom-ui/`)
- **Backend:** TypeScript, `@forge/resolver`, `@forge/api`
- **Shared Contracts:** `shared/contracts.ts` (zero Forge-only imports)
- **Persistence:** None (read-only MVP; no external database or third-party AI provider)

See [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) and [docs/API_AND_DATA_CONTRACTS.md](docs/API_AND_DATA_CONTRACTS.md) for full details.

## Permissions & Scopes (Read-Only)

- `read:jira-work`
- `read:page:confluence`
- `search:confluence`
- `read:sprint:jira-software`
- `read:board-scope:jira-software`
- `read:project:jira`
- `read:issue-details:jira`
- `read:jql:jira`

No write scopes are requested. All API calls execute with `api.asUser()` to enforce the initiating user's permissions.

## Local Development & Verification

```bash
npm run typecheck      # Backend TypeScript check
npm run typecheck:ui   # Frontend TypeScript check
npm run build:ui       # Vite production build -> static/main-custom-ui/build
npm test               # Node.js built-in test runner (81 unit tests; checked 2026-12-21)
npm run lint           # Forge manifest & scope linter
```

## Known Limitations

- **Confluence is optional:** Jira is required. A site admin must connect VANTIQ to Confluence separately through Atlassian Administration. Confluence access remains subject to each user's permissions; when it is unavailable or unauthorized, VANTIQ reports `INSUFFICIENT_DATA` / `UNKNOWN` rather than fabricating a score.
- **No write operations:** Remediation recommendations are advisory only.
- **Live verification pending:** Backend services, scoring rules, and Rovo action handlers are unit-tested locally with mocks; live Jira/Confluence/Rovo verification requires an authorized deployment and, for Confluence use, a site-admin connection to the optional product.
- **Dependency audit:** On 2026-12-21, the root `npm audit` reported zero vulnerabilities. The Custom UI audit reported five high-severity findings in its transitive ProseMirror dependency chain; no ProseMirror implementation markers were found in the current production JS bundle. The dependency findings remain unresolved; see [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

## Documentation

- [Product Requirements](docs/PRODUCT_REQUIREMENTS.md)
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [API & Data Contracts](docs/API_AND_DATA_CONTRACTS.md)
- [Readiness Scoring](docs/READINESS_SCORING.md)
- [Security & Privacy](docs/SECURITY_AND_PRIVACY.md)
- [Rovo Design](docs/ROVO_DESIGN.md)
- [Implementation & Test Plan](docs/IMPLEMENTATION_AND_TEST_PLAN.md)
- [Hackathon Submission](docs/HACKATHON_SUBMISSION.md)
- [Judges Testing Guide](docs/JUDGES_TESTING.md)
- [Demo Script](docs/DEMO_SCRIPT.md)
- [Release Checklist](docs/RELEASE_CHECKLIST.md)
