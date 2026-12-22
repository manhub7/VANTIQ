# VANTIQ â€” Judges Testing Guide

## Prerequisites
- An Atlassian Cloud site with **Jira Software** (Scrum project with an active sprint and at least a few issues).
- Optional: **Confluence** connected to the same site for specification alignment testing.
- User permissions to view and edit Jira issues (the Jira issue panel button is visible only to users with edit permission on the issue).

## Setup Steps (After Authorized Deployment)
1. Install or upgrade VANTIQ using the provided Forge installation link.
2. Confirm the app's read-only scopes are approved by the site admin.
3. Optional: Create a Confluence page referencing a Jira issue key (e.g., `VAN-101`) and link it as a remote web link on the Jira issue.

## Test Scenarios

### 1. Issue Intelligence (`jira:issuePanel`)
1. Open a Jira issue and click **VANTIQ Issue Intelligence**.
2. **Expected:** Displays issue key, summary, status, priority, readiness score (`0â€“100` or `UNKNOWN`), coverage, 5-category breakdown, findings sorted by severity, and expandable evidence.
3. If no linked Confluence page exists and fallback search finds multiple matches, **expected:** VANTIQ displays candidates for explicit user selection rather than silently picking one.
4. If no specification is available, **expected:** `score: null` rendered as `UNKNOWN` / `INSUFFICIENT_DATA`.

### 2. Delivery Radar (`jira:projectPage`)
1. Open a Jira project and navigate to **VANTIQ Delivery Radar**.
2. **Expected:** Displays board/sprint selectors (when multiple exist), delivery classification (`GO` / `AT_RISK` / `NO_GO` / `UNKNOWN`), completion %, blocked count, overdue count, unassigned count, and linked Jira issue references.

### 3. Rovo Assistant (`rovo:agent` + `rovo:skill`)
1. Open Rovo Chat and select **VANTIQ Assistant**.
2. Ask: *"Is VAN-101 ready for development?"* â†’ invokes `get-issue-readiness`.
3. Ask: *"What is putting project VAN's sprint at risk?"* â†’ invokes `get-sprint-health`.
4. **Expected:** Grounded answers citing Action outputs and clearly reporting missing data or permissions.

## Known Limitations
- Confluence is optional; Jira-only sites still get Jira hygiene checks and Delivery Radar, while specification alignment reports `NOT_ASSESSED`.
- All functionality is read-only; no automatic Jira or Confluence edits occur.
