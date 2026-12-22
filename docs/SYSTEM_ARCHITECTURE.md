# VANTIQ â€” System Architecture

**Product:** VANTIQ
**Document:** System Architecture
**Version:** 1.0
**Status:** Initial architecture specification
**Platform:** Atlassian Forge
**Architecture Style:** Modular monolithic application

---

# 1. Architecture Overview

## 1.1 Architectural Objective

VANTIQ is built as a modular Atlassian Forge application that integrates Jira, Confluence and Rovo.

The architecture separates:

- User interfaces.
- Forge backend resolvers.
- Atlassian API integrations.
- Engineering analysis and scoring.
- Rovo Agent, Skills and Actions.
- Shared data contracts.

The system must remain maintainable, testable, secure and suitable for a solo developer to implement within the Codegeist hackathon.

## 1.2 Architectural Decisions

| Area | Decision |
|---|---|
| Platform | Atlassian Forge Cloud |
| Application architecture | Modular monolith |
| Frontend | React 18 + TypeScript |
| Frontend build | Vite |
| UI integration | Forge Custom UI |
| Backend | TypeScript |
| Backend execution | Forge serverless functions |
| Resolver | `@forge/resolver` |
| Atlassian API access | `@forge/api` |
| Frontend bridge | `@forge/bridge` |
| Shared contracts | TypeScript |
| Runtime | Node.js 26 |
| Persistent storage | Not required for initial MVP |
| External backend | None |
| External database | None |

## 1.3 Architecture Principles

1. Keep all application execution within Forge.
2. Separate UI rendering from business logic.
3. Centralize Jira and Confluence API integration.
4. Reuse the same analysis engine across Custom UI and Rovo workflows.
5. Prefer deterministic calculations for engineering assessments.
6. Preserve evidence and source references for findings.
7. Respect Atlassian user permissions.
8. Require explicit approval for operations that modify Jira data.
9. Avoid unnecessary data persistence.
10. Design components for independent testing.

---

# 2. High-Level System Architecture

The application contains four primary Forge modules:

1. Jira Issue Panel â€” Issue Intelligence.
2. Jira Project Page â€” Delivery Radar.
3. Rovo Agent â€” Conversational engineering assistant.
4. Rovo Skill â€” Reusable engineering-analysis workflow.

All modules reuse common backend services.

## 2.1 Logical Architecture

```mermaid
flowchart TB
    USER["Engineering Team"]

    subgraph FORGE["Atlassian Forge Application"]
        subgraph UI["Custom UI Layer"]
            ISSUE["Issue Intelligence UI"]
            RADAR["Delivery Radar UI"]
        end

        subgraph ROVO["Rovo Layer"]
            AGENT["VANTIQ Rovo Agent"]
            SKILL["VANTIQ Rovo Skill"]
            ACTIONS["Rovo Actions"]
        end

        subgraph BACKEND["Forge Backend"]
            RESOLVER["Forge Resolvers"]
            CONTEXT["Context and Validation"]
            JIRA["Jira API Service"]
            CONFLUENCE["Confluence API Service"]
            ANALYSIS["Engineering Analysis Engine"]
            SCORING["Readiness and Delivery Scoring"]
            FORMATTER["Evidence and Response Formatter"]
        end

        CONTRACTS["Shared TypeScript Contracts"]
    end

    subgraph ATLASSIAN["Atlassian Cloud"]
        JIRA_API["Jira REST APIs"]
        CONF_API["Confluence REST APIs"]
    end

    USER --> ISSUE
    USER --> RADAR
    USER --> AGENT

    ISSUE --> RESOLVER
    RADAR --> RESOLVER
    AGENT --> ACTIONS
    SKILL --> ACTIONS
    ACTIONS --> RESOLVER

    RESOLVER --> CONTEXT
    CONTEXT --> JIRA
    CONTEXT --> CONFLUENCE

    JIRA --> JIRA_API
    CONFLUENCE --> CONF_API

    JIRA --> ANALYSIS
    CONFLUENCE --> ANALYSIS

    ANALYSIS --> SCORING
    SCORING --> FORMATTER

    FORMATTER --> RESOLVER
    CONTRACTS -.-> UI
    CONTRACTS -.-> BACKEND
```

This diagram represents logical responsibilities. It does not require every component to be a separate Forge function.

---

# 3. Forge Application Modules

## 3.1 Jira Issue Panel â€” Issue Intelligence

**Manifest module:** `jira:issuePanel`

**Frontend resource:** Existing `main-custom-ui/entry`

**Backend resolver:** Existing issue-panel resolver mapping.

### Responsibilities

- Obtain the current Jira issue context.
- Request issue information from the backend.
- Display issue details and analysis.
- Display specification discovery results.
- Display readiness scores.
- Display findings, evidence and recommendations.
- Allow users to refresh analysis.
- Support explicit approval for supported remediation actions.

### Data flow

```mermaid
sequenceDiagram
    actor User
    participant UI as Issue Intelligence UI
    participant Bridge as Forge Bridge
    participant Resolver as Issue Resolver
    participant Jira as Jira Service
    participant Confluence as Confluence Service
    participant Engine as Analysis Engine

    User->>UI: Open Jira issue panel
    UI->>Bridge: Invoke issue analysis
    Bridge->>Resolver: Send analysis request
    Resolver->>Jira: Retrieve issue context
    Jira-->>Resolver: Normalized issue data
    Resolver->>Confluence: Discover linked specifications
    Confluence-->>Resolver: Specification candidates
    Resolver->>Engine: Analyze available evidence
    Engine-->>Resolver: Findings and readiness result
    Resolver-->>Bridge: Typed analysis response
    Bridge-->>UI: Return results
    UI-->>User: Display readiness and evidence
```

### Important constraints

- Use the issue context supplied by Forge rather than trusting an arbitrary issue key from the frontend.
- Validate requested issue operations against the authenticated context.
- Do not silently use unrelated Confluence pages.
- Do not generate a score when essential analysis inputs are unavailable.
- Distinguish partial analysis from complete analysis.

### Jira issue panel visibility consideration

Atlassian documents that the Jira issue panel button is visible only to users with permission to edit the issue.

This platform behavior must be considered when designing the demo and explaining product availability.

---

## 3.2 Jira Project Page â€” Delivery Radar

**Manifest module:** `jira:projectPage`

**Frontend resource:** Existing `main-custom-ui/entry-2`

**Backend resolver:** Existing project-page resolver mapping.

### Responsibilities

- Identify the current Jira project.
- Retrieve relevant project and sprint information.
- Retrieve relevant issues and their statuses.
- Identify blocking relationships.
- Identify overdue work where due dates are available.
- Summarize workload using available assignments.
- Calculate delivery health.
- Display delivery recommendations.

### Data flow

```mermaid
sequenceDiagram
    actor User
    participant UI as Delivery Radar UI
    participant Bridge as Forge Bridge
    participant Resolver as Project Resolver
    participant Jira as Jira Services
    participant Engine as Delivery Analysis Engine

    User->>UI: Open project page
    UI->>Bridge: Request project overview
    Bridge->>Resolver: Invoke project resolver
    Resolver->>Jira: Retrieve project and sprint data
    Jira-->>Resolver: Project and issue information
    Resolver->>Engine: Analyze delivery health
    Engine-->>Resolver: Risks and delivery assessment
    Resolver-->>Bridge: Typed response
    Bridge-->>UI: Render dashboard data
    UI-->>User: Display delivery intelligence
```

### Important constraints

- Use the project context supplied by Forge.
- Do not assume every Jira project has an active sprint.
- Handle projects that do not use Scrum.
- Handle missing sprint dates and missing due dates.
- Do not invent workload capacity.
- Distinguish missing information from actual delivery failure.

---

# 4. Backend Architecture

The backend is responsible for authentication-aware data retrieval, validation, engineering analysis and response generation.

## 4.1 Backend Layers

### Layer 1 â€” Resolver Entry Points

Existing entry-point responsibilities:

- `src/jira-issue-panel.ts`
- `src/jira-project-page.ts`
- `src/rovo-agent.ts`
- `src/rovo-skill.ts`

Resolvers should remain thin.

They should:

1. Receive the request.
2. Validate the payload.
3. Obtain trusted Forge context.
4. Call the appropriate service.
5. Return a predictable response.
6. Handle and report errors safely.

Complex business logic must not be embedded directly inside resolver definitions.

### Layer 2 â€” Context and Validation

Responsibilities:

- Validate incoming requests.
- Identify the current user and Forge context.
- Verify the target issue or project.
- Validate requested operations.
- Check required input fields.
- Prevent unauthorized cross-context operations.

### Layer 3 â€” Atlassian API Services

**Jira Service**

Responsible for:

- Retrieving issue details.
- Retrieving issue relationships.
- Retrieving project information.
- Retrieving sprint information where supported.
- Retrieving relevant issue status and assignment data.
- Supporting approved Jira write operations in later phases.

**Confluence Service**

Responsible for:

- Discovering explicitly linked pages.
- Retrieving accessible page content.
- Extracting relevant specification information.
- Performing contextual search when linked specifications are insufficient.
- Returning source metadata and retrieval limitations.

These services must normalize external API responses before passing data to the analysis engine.

### Layer 4 â€” Engineering Analysis Engine

Responsible for:

- Requirement comparison.
- Specification alignment.
- Acceptance criteria analysis.
- QA hygiene checks.
- Security hygiene checks.
- Dependency analysis.
- Blocker analysis.
- Delivery risk identification.

The engine should be deterministic wherever the result can be derived from structured evidence.

AI-assisted interpretation may be introduced for genuinely semantic comparisons, but must not replace evidence validation.

### Layer 5 â€” Scoring Engine

Responsible for:

- Issue readiness scoring.
- Delivery health classification.
- Category-level assessments.
- Missing-data handling.
- Severity interpretation.

The scoring formulas are defined separately in `READINESS_SCORING.md`.

### Layer 6 â€” Evidence and Response Formatter

Responsible for generating consistent response objects containing:

- Assessment results.
- Scores and classifications.
- Findings.
- Severity.
- Evidence references.
- Recommendations.
- Analysis completeness.
- Errors and warnings.

The same response contracts should be reusable by Custom UI and Rovo Actions.

---

# 5. Frontend Architecture

## 5.1 Technology

- React 18.
- TypeScript.
- Vite.
- Forge Custom UI.
- `@forge/bridge`.
- Custom CSS and reusable UI components.

The application must not be converted to UI Kit.

## 5.2 Frontend Responsibilities

The frontend is responsible for:

- Rendering the user interface.
- Reading supported Forge extension context.
- Calling backend resolvers.
- Displaying loading states.
- Displaying analysis results.
- Handling errors and empty states.
- Allowing supported user interactions.
- Requesting confirmation before approved write operations.

The frontend must not independently calculate authoritative readiness scores.

## 5.3 Frontend Component Boundaries

**Issue Intelligence**

Suggested component responsibilities:

- IssueHeader.
- ReadinessOverview.
- SpecificationAlignment.
- QualityChecks.
- SecurityHygiene.
- FindingsList.
- EvidenceDetails.
- RecommendationsPanel.

**Delivery Radar**

Suggested component responsibilities:

- ProjectHeader.
- SprintOverview.
- DeliveryStatus.
- SprintProgress.
- BlockerSummary.
- OverdueIssues.
- WorkloadOverview.
- DeliveryRecommendations.

These are logical component boundaries. Components may be combined when implementation simplicity justifies it.

## 5.4 Shared Frontend Infrastructure

Both Custom UI entry points should reuse:

- Shared design tokens.
- Common loading components.
- Common error components.
- Common evidence components.
- Shared API invocation utilities.
- Shared TypeScript response types.

Do not create duplicate implementations of the same functionality.

---

# 6. Jira and Confluence Integration Architecture

## 6.1 Authentication Strategy

Use Forge authenticated product API access.

Preferred initial strategy:

- Use `api.asUser()` for Jira and Confluence operations that should respect the initiating user's permissions.
- Do not use `api.asApp()` as a shortcut around user authorization.
- If an app-context operation is genuinely necessary, implement the required authorization checks.
- Handle missing authorization, insufficient scopes and inaccessible content explicitly.

The exact API operations and required OAuth scopes must be verified and documented in `API_AND_DATA_CONTRACTS.md`.

## 6.2 Jira Integration

Jira is the primary application context.

The integration should support:

- Issue retrieval.
- Project retrieval.
- Issue link retrieval.
- Issue status and assignment retrieval.
- Sprint retrieval where applicable.
- Relevant JQL-based queries where required.

Use supported Jira Cloud REST APIs.

Do not assume that every Jira project has the same issue fields or workflow configuration.

## 6.3 Confluence Integration

Confluence is the specification source.

The discovery strategy is:

**Stage 1: Linked Pages**

1. Inspect Jira issue links and available contextual references.
2. Identify explicit Confluence page references.
3. Retrieve accessible candidate pages.
4. Preserve page IDs, titles and source URLs.
5. Evaluate relevance before using content.

**Stage 2: Contextual Search**

1. Search using the Jira issue key.
2. Search using the issue summary and relevant keywords.
3. Consider project context.
4. Return candidate pages.
5. Allow the user to confirm the relevant specification where ambiguity exists.

**Stage 3: Specification Processing**

1. Retrieve the relevant page content.
2. Extract useful requirement information.
3. Preserve source references.
4. Normalize the extracted information.
5. Pass it to the analysis engine.

### Important architectural constraint: multi-app compatibility

VANTIQ is a Jira-centered app that also needs Confluence integration.

Atlassian's Forge app compatibility documentation distinguishes single-app and multiple-app compatibility.

The intended compatibility model is:

- Jira: required application.
- Confluence: optional connected application.

This must be verified and configured in the manifest before relying on cross-product functionality.

An optional Confluence connection is not automatic. The app administrator must connect/install the optional Atlassian application as required by Forge.

If Confluence is not connected or the user cannot access a page, VANTIQ must still provide its available Jira-only functionality and clearly report the missing specification context.

Do not silently assume that installing VANTIQ in Jira automatically grants access to Confluence.

---

# 7. Rovo Architecture

## 7.1 Rovo Agent

The Rovo Agent is the conversational entry point.

It should:

- Understand engineering questions.
- Identify the requested issue or project context.
- Select relevant Skills.
- Invoke supported Actions.
- Explain returned analysis results.
- Distinguish facts from recommendations.
- Respect user permissions.

The Agent prompt defines its overall role, boundaries and behavior.

It should not duplicate the complete analysis engine inside its prompt.

## 7.2 Rovo Skill

The Skill defines reusable workflows.

Initial workflows:

- Issue readiness analysis.
- Sprint health analysis.

The Skill provides the procedure for gathering context, using Actions, interpreting evidence and reporting limitations.

## 7.3 Rovo Actions

Actions are executable operations exposed to the Rovo Agent.

Potential actions:

- Retrieve issue readiness analysis.
- Retrieve sprint health analysis.
- Retrieve relevant specification context.
- Prepare a remediation recommendation.
- Execute an approved remediation operation when supported.

Actions should reuse the same backend services and analysis logic as the Custom UI.

## 7.4 Rovo Data Access

An app-based Rovo Agent does not automatically gain access to all Atlassian products.

The multiple-app compatibility model and the Agent's actual data-access capabilities must be verified.

When cross-product data is needed, the Agent should use supported application Actions that retrieve data through the Forge backend and respect the authenticated user's permissions.

Never assume the Agent can access Confluence content solely because the user can open Confluence in another browser tab.

## 7.5 Human Approval

Any Action that changes Jira data must:

1. Explain the intended change.
2. Identify the affected Jira object.
3. Obtain explicit user confirmation.
4. Validate authorization.
5. Execute the approved operation.
6. Return the actual operation result.

A recommendation is not permission to modify data.

---

# 8. Shared Data and Contracts

The existing `shared/contracts.ts` file is the starting point for shared frontend/backend contracts.

It should define:

- Resolver request types.
- Resolver response types.
- Issue analysis types.
- Specification candidate types.
- Evidence types.
- Finding types.
- Readiness result types.
- Delivery analysis types.
- Rovo Action input/output types.
- Standard error types.

## 8.1 Contract Principles

- Use consistent naming.
- Keep frontend and backend contracts synchronized.
- Avoid duplicate type definitions.
- Avoid untyped API responses.
- Validate external API data at runtime.
- Treat optional Jira and Confluence fields as genuinely optional.
- Do not expose internal implementation details to the frontend.

TypeScript types provide compile-time guarantees only. External API responses and user input must still be validated at runtime.

---

# 9. Data Storage Strategy

## 9.1 Initial MVP

The initial MVP should avoid persistent application storage unless a real requirement justifies it.

Primary data sources:

- Jira Cloud.
- Confluence Cloud.

Analysis results should be computed from currently accessible data.

## 9.2 Caching

Caching may be considered only when it provides measurable value.

Potential future uses:

- Repeated specification retrieval.
- Expensive analysis operations.
- User preferences.
- Temporary analysis metadata.

Any cache must consider:

- User permissions.
- Content updates.
- Data retention.
- Cache expiration.
- Cross-user information leakage.

Do not cache sensitive customer content without a defined security and invalidation strategy.

## 9.3 Storage Restrictions

Do not introduce:

- Firebase.
- External PostgreSQL infrastructure.
- External Redis.
- An independent backend service.
- Unnecessary data warehouses.

Forge Storage may be evaluated for a later requirement, but it is not mandatory for the initial MVP.

---

# 10. Error Handling and Reliability

Every integration boundary must handle errors.

Expected cases:

- Jira API failure.
- Confluence API failure.
- Missing scopes.
- Missing product connection.
- Permission denied.
- Issue not found.
- Project not found.
- No active sprint.
- No linked specification.
- Empty search results.
- Incomplete issue data.
- Malformed API response.
- Rate limiting.
- Network or invocation failure.

## 10.1 Standard Error Categories

Use a consistent internal error classification:

- `AUTHORIZATION_REQUIRED`
- `PERMISSION_DENIED`
- `RESOURCE_NOT_FOUND`
- `PRODUCT_NOT_CONNECTED`
- `MISSING_CONFIGURATION`
- `RATE_LIMITED`
- `UPSTREAM_FAILURE`
- `VALIDATION_ERROR`
- `INSUFFICIENT_DATA`
- `INTERNAL_ERROR`

These are application-level classifications, not claims about native Atlassian error codes.

## 10.2 Partial Analysis

If one data source is unavailable, VANTIQ should determine whether a valid partial analysis is possible.

Examples:

- Jira available, Confluence unavailable: provide Jira-only checks and mark specification analysis unavailable.
- Confluence available, issue data incomplete: report the missing issue information.
- Sprint unavailable: do not invent sprint health metrics.

Never present a partial assessment as a complete assessment.

---

# 11. Performance and API Efficiency

- Retrieve only fields required for each analysis.
- Use pagination where supported.
- Avoid repeatedly retrieving identical data within one analysis request.
- Prefer batched or appropriately filtered retrieval when supported.
- Handle Atlassian API rate limits.
- Avoid excessive resolver invocations.
- Do not block the interface without a loading indicator.
- Keep large API responses away from the frontend when only normalized results are required.

Do not introduce complicated caching or background processing before the core workflow works.

---

# 12. Suggested Project Structure

Preserve the existing generated project structure where possible.

Target logical structure:

```text
VANTIQ/
â”‚
â”œâ”€â”€ AGENTS.md
â”œâ”€â”€ manifest.yml
â”œâ”€â”€ package.json
â”œâ”€â”€ tsconfig.json
â”‚
â”œâ”€â”€ .antigravity/
â”‚   â”œâ”€â”€ progress.md
â”‚   â””â”€â”€ rules.md
â”‚
â”œâ”€â”€ docs/
â”‚   â”œâ”€â”€ PRODUCT_REQUIREMENTS.md
â”‚   â”œâ”€â”€ SYSTEM_ARCHITECTURE.md
â”‚   â”œâ”€â”€ API_AND_DATA_CONTRACTS.md
â”‚   â”œâ”€â”€ READINESS_SCORING.md
â”‚   â”œâ”€â”€ SECURITY_AND_PRIVACY.md
â”‚   â”œâ”€â”€ ROVO_DESIGN.md
â”‚   â””â”€â”€ IMPLEMENTATION_AND_TEST_PLAN.md
â”‚
â”œâ”€â”€ shared/
â”‚   â””â”€â”€ contracts.ts
â”‚
â”œâ”€â”€ src/
â”‚   â”œâ”€â”€ jira-issue-panel.ts
â”‚   â”œâ”€â”€ jira-project-page.ts
â”‚   â”œâ”€â”€ rovo-agent.ts
â”‚   â”œâ”€â”€ rovo-skill.ts
â”‚   â”‚
â”‚   â”œâ”€â”€ services/
â”‚   â”‚   â”œâ”€â”€ jira/
â”‚   â”‚   â”œâ”€â”€ confluence/
â”‚   â”‚   â””â”€â”€ context/
â”‚   â”‚
â”‚   â”œâ”€â”€ analysis/
â”‚   â”‚   â”œâ”€â”€ specification/
â”‚   â”‚   â”œâ”€â”€ issue-readiness/
â”‚   â”‚   â””â”€â”€ delivery-health/
â”‚   â”‚
â”‚   â”œâ”€â”€ scoring/
â”‚   â”œâ”€â”€ validation/
â”‚   â””â”€â”€ utils/
â”‚
â”œâ”€â”€ static/
â”‚   â””â”€â”€ main-custom-ui/
â”‚       â”œâ”€â”€ package.json
â”‚       â”œâ”€â”€ tsconfig.json
â”‚       â”œâ”€â”€ vite.config.js
â”‚       â”œâ”€â”€ jira-issue-panel.html
â”‚       â”œâ”€â”€ jira-project-page.html
â”‚       â””â”€â”€ src/
â”‚           â”œâ”€â”€ common.tsx
â”‚           â”œâ”€â”€ components/
â”‚           â”œâ”€â”€ hooks/
â”‚           â”œâ”€â”€ lib/
â”‚           â”œâ”€â”€ styles/
â”‚           â”œâ”€â”€ jira-issue-panel/
â”‚           â”‚   â”œâ”€â”€ App.tsx
â”‚           â”‚   â””â”€â”€ index.tsx
â”‚           â””â”€â”€ jira-project-page/
â”‚               â”œâ”€â”€ App.tsx
â”‚               â””â”€â”€ index.tsx
â”‚
â””â”€â”€ skills/
    â””â”€â”€ rovo-skill/
        â””â”€â”€ SKILL.md
```

This is the intended logical organization, not an instruction to create every directory immediately.

Create files only when their implementation task requires them.

Do not reorganize the working scaffold without a clear reason.

---

# 13. Security Boundaries

The following boundaries are mandatory:

| Boundary | Requirement |
|---|---|
| Frontend to backend | Validate every resolver input |
| Backend to Jira | Respect authenticated user permissions |
| Backend to Confluence | Respect product access and page restrictions |
| Rovo to Actions | Validate every action payload |
| Analysis engine | Treat external content as untrusted data |
| Write operations | Require explicit confirmation |
| Logs | Do not expose sensitive customer content |
| Shared contracts | Never treat TypeScript types as runtime validation |

Detailed security requirements are defined in `SECURITY_AND_PRIVACY.md`.

---

# 14. Architectural Constraints and Decisions Requiring Verification

The following must be checked before implementation:

1. Verify Jira-required and Confluence-optional compatibility in the existing app manifest.
2. Verify that the development site supports the required Jira and Confluence products.
3. Verify the exact Jira and Confluence REST operations.
4. Verify OAuth scopes for each selected operation.
5. Verify cross-product API access from the Jira-installed Forge application.
6. Verify Rovo Agent cross-product access and Skill support.
7. Verify the available Jira Software sprint APIs and required permissions.
8. Verify resolver context properties for each module.
9. Verify current Forge invocation and runtime limits.

Do not add speculative manifest configuration based only on this architecture document.

The implementation plan and API contract document must resolve these points before relevant code is generated.

---

# 15. Architecture Acceptance Criteria

The architecture is accepted when:

- [ ] The four primary Forge modules have clearly defined responsibilities.
- [ ] The two Custom UI entry points reuse common frontend infrastructure.
- [ ] Resolver entry points remain thin.
- [ ] Jira and Confluence API access is centralized.
- [ ] The analysis engine is independent of UI rendering.
- [ ] Scoring logic is independent and testable.
- [ ] Rovo Actions reuse backend services.
- [ ] Shared contracts define frontend/backend communication.
- [ ] User permissions are enforced.
- [ ] Cross-product compatibility is explicitly addressed.
- [ ] Missing data and partial analysis are represented correctly.
- [ ] No unnecessary external backend or database is introduced.

---

# 16. Official Technical References

Use current official Atlassian documentation when implementing this architecture.

1. Forge Custom UI:
   https://developer.atlassian.com/platform/forge/how-to-use-custom-ui-with-the-forge-module-command/

2. Forge Resolver:
   https://developer.atlassian.com/platform/forge/runtime-reference/forge-resolver/

3. Forge Bridge Invoke:
   https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/invoke/

4. Jira Issue Panel:
   https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/

5. Jira Project Page:
   https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-project-page/

6. Forge App Compatibility:
   https://developer.atlassian.com/platform/forge/app-compatibility/

7. Migrating to Multiple-App Compatibility:
   https://developer.atlassian.com/platform/forge/migrating-a-forge-app-to-support-multiple-atlassian-apps/

8. Confluence Request API:
   https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestconfluence/

9. Rovo Agent:
   https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/

10. Rovo Skill:
    https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-skill/

11. Rovo Actions:
    https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/

---

# 17. Final Architecture Principle

VANTIQ is not four independent applications.

It is one engineering-intelligence platform with four Forge entry points sharing the same integration services, analysis engine, evidence model and security boundaries.

The Jira interface, project dashboard and Rovo Agent must all communicate with the same underlying source of engineering truth.

**One platform. One analysis engine. Four integrated experiences.**
