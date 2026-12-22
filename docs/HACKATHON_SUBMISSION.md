# VANTIQ â€” Hackathon Submission (Codegeist 2026)

## Project Summary
- **Name:** VANTIQ
- **Tagline:** Build with context. Ship with confidence.
- **Primary Category:** Apps for Software Teams
- **Bonus Prize Evaluation:** Best Agents â€” Rovo (qualifies conceptually via `rovo:agent`, `rovo:skill`, and two read-only `action` modules grounded in deterministic backend services; requires live verification before claiming final production readiness).

## Problem
Engineering teams lose alignment between requirements in Confluence, implementation work in Jira, and sprint health. Issues get moved forward with missing acceptance criteria, unlinked specifications, or hidden blocking dependencies.

## Solution
VANTIQ brings deterministic, evidence-backed delivery intelligence directly inside Jira and Rovo:
- **Issue Intelligence (`jira:issuePanel`):** Discovers linked Confluence specifications first (with bounded CQL search fallback), requires explicit selection when ambiguous, and computes a reproducible 0â€“100 readiness score across five weighted categories.
- **Delivery Radar (`jira:projectPage`):** Discovers Scrum boards and active sprints, uses Jira Software's current token-paginated sprint-issues endpoint, and classifies delivery health (`GO` / `AT_RISK` / `NO_GO` / `UNKNOWN`).
- **Rovo Assistant (`rovo:agent` + `rovo:skill`):** Exposes `get-issue-readiness` and `get-sprint-health` read-only Actions so teams can ask conversational questions backed strictly by verified Action data.

## Key Differentiators
- **Deterministic over fabricated AI:** Scoring formulas, coverage percentages, null-score rules, and critical-blocker overrides are implemented deterministically in TypeScript (`scoringVersion: "1.2"`).
- **Security signal separation:** Security-sensitive issue text produces an evidence-backed review advisory, independently from documented-requirement scoring; implementation is not implied.
- **Evidence traceability:** Every finding cites its Jira issue or Confluence page with sanitized excerpts.
- **Graceful uncertainty:** Missing specs, low coverage (< 60%), empty sprints, or permission errors produce `UNKNOWN` / `INSUFFICIENT_DATA`, never fake `0%` or healthy `GO` results.
- **Read-only & least-privilege:** Uses `api.asUser()` with minimal read-only scopes and zero external databases or third-party AI egress.

## Verification Status
- **Local verification (2026-12-21):** `npm test` passed (81/81); backend and UI TypeScript checks, Custom UI production build, and `forge lint` passed. The root `npm audit` reported zero vulnerabilities.
- **Dependency audit finding:** The Custom UI audit reported five high-severity findings associated with GHSA-c8x8-7fp4-3x9w in transitive ProseMirror dependencies. The current production bundle scan found no affected-code markers, but the dependency findings remain unresolved; see [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).
- **Pending live verification:** No live Jira, Confluence, or Rovo behavior is claimed as verified. Authorized deployment/installation and checks against an Atlassian Cloud site with Jira Software and optional Confluence access remain pending.
