# VANTIQ â€” Demo Script (Under 5 Minutes)

**Target length:** ~4 minutes 15 seconds. Show the real app running on Jira, Confluence, and Rovo.

## 0:00 â€“ 0:40 | Problem & Introduction
- Introduce **VANTIQ** (*Build with context. Ship with confidence.*).
- Briefly explain the gap between Confluence specs, Jira issues, and sprint health.

## 0:40 â€“ 2:00 | Issue Intelligence (`jira:issuePanel`)
- Open a real Jira issue linked to a Confluence specification.
- Open the **VANTIQ Issue Intelligence** panel.
- Highlight the deterministic readiness score, classification, coverage %, and 5-category breakdown.
- Expand a finding's evidence section to show the traceable Jira/Confluence reference and sanitized excerpt.
- Mention how missing or ambiguous specs return `UNKNOWN` / candidate selection instead of inventing a score.

## 2:00 â€“ 3:15 | Delivery Radar (`jira:projectPage`)
- Navigate to **VANTIQ Delivery Radar** in the Jira project sidebar.
- Show the board/sprint selector, delivery classification (`GO` / `AT_RISK` / `NO_GO`), completion rate, blocked/overdue/unassigned metrics, and clickable Jira issue chips.

## 3:15 â€“ 4:00 | Rovo Assistant (`rovo:agent` + `rovo:skill`)
- Open **VANTIQ Assistant** in Rovo Chat.
- Ask *"Is [ISSUE-KEY] ready for development?"* and *"What is putting [PROJECT-KEY]'s sprint at risk?"*.
- Point out that Rovo reuses the exact same read-only backend Actions (`get-issue-readiness`, `get-sprint-health`) and deterministic scoring engine.

## 4:00 â€“ 4:15 | Close
- Recap: read-only, least-privilege Forge app, deterministic scoring, zero external databases.
- End with tagline: **Build with context. Ship with confidence.**
