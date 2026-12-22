# VANTIQ â€” API & Data Contracts

**Version:** 1.0
**Status:** Implementation specification

## 1. Rules

- Use Atlassian Cloud REST APIs only.
- Backend API access goes through `@forge/api`.
- Use `route` from `@forge/api` for safe API path construction.
- Request only required fields.
- Validate all external API responses at runtime.
- Normalize Atlassian responses before analysis.
- Respect user permissions and Forge app access rules.
- Do not add write scopes for the read-only MVP.
- Do not invent endpoints, scopes or response fields.
- Follow `SYSTEM_ARCHITECTURE.md` for component boundaries.

## 2. API Operations

### 2.1 Jira Platform APIs

| Purpose | Method and endpoint | Scope |
|---|---|---|
| Retrieve issue | `GET /rest/api/3/issue/{issueIdOrKey}` | `read:jira-work` |
| Retrieve remote links | `GET /rest/api/3/issue/{issueIdOrKey}/remotelink` | `read:jira-work` |
| Search issues | Enhanced JQL search | `read:jira-work` |
| Retrieve project data | Jira project REST API | Verify exact operation and scope before use |

**Issue retrieval requirements**

Request only fields needed by the analysis:

- Summary.
- Description.
- Issue type.
- Status.
- Priority.
- Assignee.
- Reporter, only if required.
- Labels.
- Components.
- Fix versions, if relevant.
- Due date.
- Issue links.
- Parent relationship, where applicable.

Do not assume custom fields exist.

**Remote link requirements**

- Retrieve remote links for the current issue.
- Identify links pointing to Confluence pages.
- Preserve link title and URL.
- Validate the destination against the connected Confluence site.
- Extract a valid page identifier where possible.
- Never fetch arbitrary external URLs.

### 2.2 Jira Software APIs

Delivery Radar requires Jira Software sprint data.

| Purpose | Method and endpoint | Scope |
|---|---|---|
| Retrieve board sprints | `GET /rest/agile/1.0/board/{boardId}/sprint` | `read:sprint:jira-software` |
| Retrieve sprint | `GET /rest/agile/1.0/sprint/{sprintId}` | `read:sprint:jira-software` |
| Retrieve sprint issues | `GET /rest/software/1.0/sprint/{sprintId}/issue` | `read:sprint:jira-software`, `read:issue-details:jira`, `read:jql:jira` |

Use token-based pagination for enhanced sprint-issue retrieval.

Do not implement the deprecated `/rest/agile/1.0/sprint/{sprintId}/issue` endpoint.

**Board requirements**

- Obtain a valid board ID before retrieving board sprints.
- Do not assume every project has a Scrum board.
- Handle Kanban projects and projects without sprints.
- Treat missing sprint data as unavailable, not as a failed sprint.

Additional Jira Software scopes must only be added when their corresponding API operations are implemented.

### 2.3 Confluence APIs

**Page retrieval**

`GET /wiki/api/v2/pages/{id}`

Required scope:

`read:page:confluence`

Request the appropriate page body representation and required metadata.

**Contextual page search**

`GET /wiki/rest/api/search?cql={query}`

Required scope:

`search:confluence`

The granular equivalent documented for search is `read:content-details:confluence`.

**Search requirements**

- Search for pages, not arbitrary content types.
- Search using the Jira issue key first.
- Use issue summary and project context as fallback terms.
- Limit result count.
- Follow cursor-based pagination.
- Return only pages accessible to the user.
- Do not select an ambiguous page silently.

**Page retrieval requirements**

Normalize:

- Page ID.
- Page title.
- Space ID or key, when available.
- Version, when available.
- Page URL.
- Body content.
- Retrieval timestamp.

Do not assume every page contains the same body representation.

## 3. Specification Discovery Contract

Follow this exact order:

1. Retrieve Jira issue remote links.
2. Identify valid Confluence page references.
3. Retrieve accessible linked pages.
4. Evaluate their relevance.
5. If no suitable linked page exists, perform contextual CQL search.
6. Return candidate pages with source metadata.
7. If multiple candidates are ambiguous, request user selection.
8. Retrieve and normalize the selected page.
9. Pass normalized content to the analysis engine.

**Candidate selection rules**

- Prefer explicitly linked pages.
- Never treat an unrelated search result as the official specification.
- Do not fabricate a missing specification.
- Preserve the original page URL and ID.
- Report `NOT_FOUND`, `AMBIGUOUS` or `INACCESSIBLE` when applicable.

## 4. OAuth Scope Plan

The current baseline includes:

```yaml
permissions:
  scopes:
    - read:jira-work
```

Additional scopes required by planned integrations:

| Integration | Scope |
|---|---|
| Confluence page retrieval | `read:page:confluence` |
| Confluence CQL search | `search:confluence` |
| Jira sprint retrieval | `read:sprint:jira-software` |
| Jira Software sprint issue details | `read:issue-details:jira` |
| Jira Software JQL filtering | `read:jql:jira` |

If the implementation uses granular scopes instead of classic scopes, declare the exact granular scopes required by the selected operations.

Do not blindly add both scope models.

Before changing `manifest.yml`:

1. Verify the endpoint's current scope requirements.
2. Verify the Forge manifest scope format.
3. Add only required scopes.
4. Run `forge lint`.
5. Document any additional permission requirement.

**No write scopes in the initial read-only implementation.**

## 5. Authentication and Authorization

- Use the supported Forge authentication context for each module.
- Do not assume `api.asUser()` is available in a Custom UI resolver; verify the current Forge runtime/API restrictions.
- If using `api.asApp()`, enforce the initiating user's authorization using the supported Forge authorization mechanism.
- Never use app permissions to bypass user permissions.
- Handle missing user consent and inaccessible resources explicitly.
- Use `route` for interpolated API paths and query parameters.

Reference: `SECURITY_AND_PRIVACY.md`.

## 6. Resolver Contracts

Use the existing resolver structure. Keep these logical operations available through the appropriate resolver entry points.

| Operation | Input | Output |
|---|---|---|
| `getIssueReadiness` | `issueKey` | `IssueReadinessResult` |
| `getSpecificationCandidates` | `issueKey` | `SpecificationCandidate[]` |
| `getDeliveryHealth` | `projectKey` | `DeliveryHealthResult` |
| `getSprintHealth` (Rovo Action) | Required `projectKey`; optional `boardId`, `sprintId` | `ResolverResponse<DeliveryRadarPayload>` |

Use Forge-provided context for UI module identity wherever available.

For Rovo Actions, validate explicitly supplied identifiers and authorization.

Do not create duplicate resolver implementations for Custom UI and Rovo.

## 7. Shared TypeScript Contracts

Define shared contracts in `shared/contracts.ts`.

Use these core structures:

```ts
export type AnalysisStatus =
  | "COMPLETE"
  | "PARTIAL"
  | "INSUFFICIENT_DATA"
  | "FAILED";

export type FindingSeverity =
  | "CRITICAL"
  | "HIGH"
  | "MEDIUM"
  | "LOW"
  | "INFO";

export interface EvidenceReference {
  source: "JIRA" | "CONFLUENCE";
  id: string;
  title: string;
  url?: string;
  excerpt?: string;
}

export interface Finding {
  id: string;
  category: string;
  severity: FindingSeverity;
  title: string;
  description: string;
  recommendation?: string;
  evidence: EvidenceReference[];
}

export interface SpecificationCandidate {
  pageId: string;
  title: string;
  url: string;
  source: "LINKED" | "SEARCH";
  relevance: "HIGH" | "MEDIUM" | "LOW";
}

export interface IssueReadinessResult {
  status: AnalysisStatus;
  issueKey: string;
  score: number | null;
  classification?: "READY" | "NEEDS_ATTENTION" | "AT_RISK" | "NOT_READY" | "UNKNOWN";
  coverage?: number | null;
  assessedWeight?: number;
  scoringVersion: "1.2";
  advisories: ReadinessAdvisory[];
  findings: Finding[];
  evidence: EvidenceReference[];
  limitations: string[];
  analyzedAt: string | null;
}

export interface ReadinessAdvisory {
  code: "SECURITY_REVIEW_REQUIRED";
  title: string;
  description: string;
  recommendation: string;
  evidence: EvidenceReference[];
}

export interface DeliveryHealthResult {
  status: AnalysisStatus;
  projectKey: string;
  classification: "GO" | "AT_RISK" | "NO_GO" | "UNKNOWN";
  findings: Finding[];
  limitations: string[];
  analyzedAt: string | null;
}
```

Extend these interfaces only when implementation requires additional fields.

The scoring rules belong in `READINESS_SCORING.md`.

Do not duplicate scoring formulas in contracts.

The Rovo `get-sprint-health` Action returns `DeliveryRadarPayload`; its nested `delivery` property is a `DeliveryHealthResult` when a sprint is analyzed, and `null` when board or sprint selection/data is unavailable.

## 8. Standard Resolver Response

Every resolver should return a predictable result.

```ts
export type ResolverResponse<T> =
  | {
      success: true;
      data: T;
    }
  | {
      success: false;
      error: {
        code: string;
        message: string;
        retryable: boolean;
      };
    };
```

Do not expose raw Atlassian error bodies to the frontend.

## 9. Error Mapping

| Condition | Application error |
|---|---|
| Missing authorization | `AUTHORIZATION_REQUIRED` |
| Insufficient permissions | `PERMISSION_DENIED` |
| Issue or page missing | `RESOURCE_NOT_FOUND` |
| Confluence unavailable | `PRODUCT_NOT_CONNECTED` |
| Missing required configuration | `MISSING_CONFIGURATION` |
| Rate limit | `RATE_LIMITED` |
| Atlassian API failure | `UPSTREAM_FAILURE` |
| Invalid payload | `VALIDATION_ERROR` |
| Insufficient evidence | `INSUFFICIENT_DATA` |
| Unexpected failure | `INTERNAL_ERROR` |

Preserve HTTP status internally for debugging.

Do not log credentials, authorization headers or full private page content.

## 10. Pagination and API Efficiency

- Implement pagination for every endpoint that returns paginated data.
- Follow the pagination mechanism documented for that endpoint.
- Set reasonable result limits.
- Request only required fields.
- Avoid repeated retrieval within one analysis request.
- Handle rate limits and transient failures.
- Never assume the first page contains all results.

## 11. Rovo Action Contracts

Initial read-only Actions:

| Action | Required input | Optional inputs | Output |
|---|---|---|---|
| Issue readiness | `issueKey: string` | â€” | `ResolverResponse<IssueReadinessResult>` |
| Sprint health | `projectKey: string` | `boardId: string`, `sprintId: string` | `ResolverResponse<DeliveryRadarPayload>` |

Issue readiness reports analysis status, evidence coverage, score, and readiness classification independently. `PARTIAL` means evidence is incomplete; it does not determine the returned classification. For example, a partial result can have `coverage: 85` and `classification: "NEEDS_ATTENTION"`. Do not infer `NOT_READY` from the status.

`boardId` and `sprintId` are numeric strings used to select a board or active sprint when selection is required. The request and response shapes are:

```json
{
  "projectKey": "VAN",
  "boardId": "42",
  "sprintId": "108"
}
```

```json
{
  "success": true,
  "data": {
    "projectKey": "VAN",
    "state": "READY",
    "boards": [{ "id": "42", "name": "VAN Scrum", "type": "scrum" }],
    "selectedBoardId": "42",
    "sprints": [{
      "id": "108",
      "name": "Sprint 108",
      "state": "active",
      "startDate": null,
      "endDate": null,
      "goal": null
    }],
    "selectedSprintId": "108",
    "delivery": {
      "status": "COMPLETE",
      "projectKey": "VAN",
      "classification": "GO",
      "sprint": {
        "sprintId": "108",
        "name": "Sprint 108",
        "state": "active",
        "startDate": null,
        "endDate": null,
        "goal": null,
        "daysRemaining": null
      },
      "metrics": {
        "totalIssues": 1,
        "completedIssues": 1,
        "incompleteIssues": 0,
        "completionRate": 100,
        "overdueCount": 0,
        "unassignedCount": 0,
        "blockedCount": 0
      },
      "findings": [],
      "limitations": [],
      "analyzedAt": "2026-12-20T12:00:00.000Z"
    },
    "limitations": []
  }
}
```

When selection is needed, the payload reports `BOARD_SELECTION_REQUIRED` or `SPRINT_SELECTION_REQUIRED`, includes the available choices, and leaves `delivery` null. `NO_BOARD` and `NO_ACTIVE_SPRINT` likewise return a radar payload with `delivery: null`; these are successful analysis responses, not `DeliveryHealthResult` objects.

Manifest requirements:

- Each Action must reference a valid Forge function.
- Use supported input types: `string`, `integer`, `number`, `boolean`.
- Define accurate descriptions.
- Validate all Action inputs.
- Return concise, structured results.
- Keep payloads within the documented 5 MB Action data limit.

Rovo Agent behavior and Skill workflows belong in `ROVO_DESIGN.md`.

## 12. Implementation Acceptance Criteria

- [ ] Jira issue retrieval works.
- [ ] Jira remote-link retrieval works.
- [ ] Linked Confluence page discovery works.
- [ ] Confluence contextual search works as fallback.
- [ ] Confluence page retrieval works.
- [ ] Jira Software sprint retrieval works.
- [ ] Enhanced sprint-issue pagination works.
- [ ] Required scopes are declared.
- [ ] User permissions are enforced.
- [ ] API responses are normalized.
- [ ] Resolver contracts are shared.
- [ ] Error responses follow the standard contract.
- [ ] No write operation is exposed in the read-only MVP.

## 13. Official API References

- Jira Issues: https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/
- Jira Remote Links: https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-remote-links/
- Jira JQL Search: https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/
- Jira Software Boards: https://developer.atlassian.com/cloud/jira/software/rest/api-group-board/
- Jira Software Sprints: https://developer.atlassian.com/cloud/jira/software/rest/api-group-sprint/
- Confluence Pages: https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/
- Confluence CQL Search: https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-search/
- Forge Jira API: https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestjira/
- Forge Confluence API: https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestconfluence/
- Rovo Actions: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/

**Implementation rule:** Verify the current API schema and required scopes before writing integration code.
