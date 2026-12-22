# VANTIQ â€” Implementation & Test Plan

**Version:** 1.0
**Status:** Implementation specification
**Developer:** Solo
**Primary coding agent:** Antigravity
**Implementation strategy:** 12 controlled prompts

## 1. Implementation Rules

Antigravity must:

1. Inspect existing files before editing.
2. Preserve working implementation and existing app identity.
3. Follow `AGENTS.md` and `.antigravity/rules.md`, after checking for conflicts.
4. Read only documentation relevant to the current task.
5. Follow the seven documents in `docs/`.
6. Avoid duplicating existing functionality.
7. Use TypeScript and existing dependencies.
8. Avoid unnecessary package installation.
9. Never invent Forge APIs, manifest properties or OAuth scopes.
10. Run relevant tests after each implementation phase.
11. Update `.antigravity/progress.md` after completing each phase.
12. Stop and report blockers instead of silently introducing architectural changes.

If documentation conflicts with the existing scaffold or official Forge requirements, report the conflict before making a consequential change.

## 2. Implementation Sequence

Complete the following 12 prompts in order.

| Prompt | Implementation phase | Main deliverable |
|---|---|---|
| 1 | Workspace audit | Verified baseline and implementation plan |
| 2 | Foundation and tooling | Clean TypeScript and build configuration |
| 3 | Shared contracts and backend structure | Validated resolver/service foundation |
| 4 | Jira integration | Working issue data retrieval |
| 5 | Confluence linked-page discovery | Linked specification retrieval |
| 6 | Confluence search fallback | Contextual specification discovery |
| 7 | Readiness analysis engine | Deterministic issue assessments and scoring |
| 8 | Issue Intelligence UI | Functional Jira issue panel |
| 9 | Delivery backend | Project, sprint and delivery analysis |
| 10 | Delivery Radar UI | Functional Jira project dashboard |
| 11 | Rovo integration | Agent, Skill and two Actions |
| 12 | Integration and submission readiness | Tested, hardened, demo-ready application |

## 3. Prompt Requirements

### Prompt 1 â€” Workspace Audit

- Inspect the complete existing project structure.
- Inspect manifest, packages, TypeScript configurations and existing modules.
- Inspect existing frontend and backend implementations.
- Inspect existing documentation and progress files.
- Identify conflicts, incomplete files and unnecessary duplication.
- Run existing checks without modifying working code.
- Report the actual project state.

**Deliverable:** Verified baseline report.

Do not start feature implementation.

### Prompt 2 â€” Foundation

- Resolve verified configuration problems.
- Preserve existing Forge app ID and module keys.
- Confirm Node.js and package compatibility.
- Establish consistent build and type-check commands.
- Preserve the existing Custom UI architecture.
- Remove unnecessary configuration duplication only when safe.

**Deliverable:** Stable development foundation.

### Prompt 3 â€” Contracts and Backend Structure

- Finalize `shared/contracts.ts`.
- Establish resolver response conventions.
- Create service boundaries.
- Add runtime input validation.
- Establish normalized data models.
- Create focused unit tests.

**Deliverable:** Reusable backend foundation.

### Prompt 4 â€” Jira Integration

Implement:

- Issue retrieval.
- Required issue-field normalization.
- Remote-link retrieval.
- Issue relationship handling.
- Permission and API error handling.
- Relevant pagination.

Test with accessible Jira issues.

**Deliverable:** Verified Jira data service.

### Prompt 5 â€” Linked Confluence Discovery

Implement:

- Remote-link inspection.
- Confluence page identification.
- Accessible page retrieval.
- Page content normalization.
- Source metadata preservation.
- Permission failure handling.

Do not introduce unrelated page selection.

**Deliverable:** Linked specification discovery.

### Prompt 6 â€” Contextual Confluence Search

Implement:

- Issue-key-based CQL search.
- Contextual fallback search.
- Candidate filtering.
- Relevance assessment.
- Ambiguous candidate handling.
- Search pagination.

Verify the current Confluence API and scopes before implementation.

**Deliverable:** Complete specification discovery workflow.

### Prompt 7 â€” Readiness Analysis

Implement:

- Specification alignment.
- Acceptance criteria assessment.
- QA hygiene.
- Security hygiene.
- Dependency hygiene.
- Category assessments.
- Readiness calculation.
- Coverage and classification.
- Evidence references.
- Partial and insufficient-data handling.

Follow `READINESS_SCORING.md` exactly.

**Deliverable:** Deterministic issue analysis engine with unit tests.

### Prompt 8 â€” Issue Intelligence UI

Implement the Jira issue panel using the existing Custom UI resource.

Include:

- Issue overview.
- Readiness score.
- Category breakdown.
- Specification alignment.
- Findings and severity.
- Evidence details.
- Recommendations.
- Loading, empty and error states.
- Refresh functionality.

Do not calculate authoritative scores in React.

**Deliverable:** End-to-end Issue Intelligence workflow.

### Prompt 9 â€” Delivery Backend

Implement:

- Project context retrieval.
- Board discovery where required.
- Sprint retrieval.
- Sprint issue retrieval.
- Pagination.
- Blocker detection.
- Overdue work calculation.
- Available workload indicators.
- Delivery classification.

Handle non-Scrum projects and missing sprint data.

Follow `READINESS_SCORING.md` for delivery classification.

**Deliverable:** Delivery analysis service.

### Prompt 10 â€” Delivery Radar UI

Implement the Jira project page.

Include:

- Project overview.
- Sprint status.
- Completion metrics.
- Blockers.
- Overdue issues.
- Workload indicators where supported.
- Delivery classification.
- Risks and recommendations.
- Loading, empty and error states.

Do not display invented metrics or unsupported capacity estimates.

**Deliverable:** End-to-end Delivery Radar workflow.

### Prompt 11 â€” Rovo Integration

Implement:

- VANTIQ Agent.
- VANTIQ Skill.
- Issue readiness Action.
- Sprint health Action.
- Agent-to-Skill integration.
- Skill Action dependencies.
- Valid manifest function mappings.

Reuse existing analysis services.

Test both Actions and actual Agent workflows.

**Deliverable:** Working conversational engineering assistant.

### Prompt 12 â€” Integration and Submission Readiness

Perform:

- Full TypeScript checks.
- Frontend production build.
- Forge lint.
- Unit tests.
- Resolver integration tests.
- Permission and failure tests.
- End-to-end functional verification.
- Manifest validation.
- UI consistency review.
- Security review.
- README update.
- Demo preparation.
- Devpost submission preparation.

Fix verified defects before declaring completion.

**Deliverable:** Tested and submission-ready VANTIQ application.

## 4. Testing Strategy

### 4.1 Static Checks

Run the appropriate existing project commands:

```bash
npx tsc --noEmit
npm --prefix static/main-custom-ui run build
forge lint
```

Use the actual configured scripts where they differ.

### 4.2 Unit Tests

Test:

- Scoring calculations.
- Category assessments.
- Classification boundaries.
- Missing-data behavior.
- Evidence normalization.
- Date calculations.
- Blocker detection.
- Resolver input validation.

### 4.3 Integration Tests

Test:

- Jira issue retrieval.
- Jira remote links.
- Confluence linked pages.
- Confluence contextual search.
- Confluence page retrieval.
- Sprint retrieval.
- Resolver responses.
- Rovo Action responses.

Use controlled fixtures for deterministic tests.

### 4.4 Functional Tests

Verify these user workflows:

**Issue Intelligence**

1. Open an accessible Jira issue.
2. Load issue data.
3. Discover a linked specification.
4. Perform fallback search when needed.
5. Display readiness assessment.
6. Display evidence and recommendations.
7. Handle unavailable Confluence access.

**Delivery Radar**

1. Open a supported Jira project.
2. Retrieve available project and sprint data.
3. Calculate delivery metrics.
4. Identify blockers and risks.
5. Display delivery classification.
6. Handle projects without sprints.

**Rovo**

1. Ask for issue readiness.
2. Verify correct Action execution.
3. Ask for sprint health.
4. Verify correct Action execution.
5. Confirm responses match backend results.
6. Verify missing-data and permission handling.

## 5. Definition of Done

A feature is complete only when:

- Its implementation matches the relevant specification.
- TypeScript checks pass.
- Relevant tests pass.
- Error and empty states work.
- Permissions are respected.
- No fabricated data is displayed.
- Existing features remain functional.
- Progress documentation is updated.

A successful frontend build alone does not establish feature completion.

## 6. Deployment Controls

- Do not create a new Forge app.
- Preserve the existing app ID.
- Do not change production configuration without justification.
- Do not deploy or install without explicit user authorization.
- Verify the target Atlassian environment before deployment.
- Never commit credentials or local environment secrets.
- Verify actual installed behavior after an authorized deployment.

Deployment must follow the current Forge CLI and Atlassian documentation.

## 7. Demo Preparation

The final demo should demonstrate actual working functionality.

Recommended sequence:

1. Introduce VANTIQ and its engineering problem.
2. Open a Jira issue and demonstrate Issue Intelligence.
3. Show specification discovery.
4. Explain the evidence-backed readiness assessment.
5. Open Delivery Radar and demonstrate sprint risks.
6. Ask the Rovo Agent an engineering question.
7. Show how its response uses the same analysis engine.

Do not present mock functionality as a working integration.

Prepare realistic test data without overwriting unrelated customer data.

## 8. Progress Tracking

Use `.antigravity/progress.md` as the canonical implementation progress file.

After each prompt, record:

- Prompt number.
- Files created or modified.
- Implemented functionality.
- Commands executed.
- Test results.
- Remaining blockers.
- Next recommended prompt.

If another progress file exists, reconcile its unique information before choosing the canonical file.

## 9. Documentation Ownership

| Document | Authority |
|---|---|
| `PRODUCT_REQUIREMENTS.md` | Product behavior and scope |
| `SYSTEM_ARCHITECTURE.md` | Components and boundaries |
| `API_AND_DATA_CONTRACTS.md` | APIs and data contracts |
| `READINESS_SCORING.md` | Scoring and classification |
| `SECURITY_AND_PRIVACY.md` | Security and data handling |
| `ROVO_DESIGN.md` | Agent, Skill and Action behavior |
| `IMPLEMENTATION_AND_TEST_PLAN.md` | Implementation sequence and verification |

Do not copy entire sections between documents.

Read the relevant document when implementing its corresponding feature.

## 10. Final Project Acceptance

VANTIQ is considered submission-ready when:

- [ ] All four primary Forge modules are implemented.
- [ ] Issue Intelligence works end to end.
- [ ] Linked Confluence discovery works.
- [ ] Contextual Confluence search works as fallback.
- [ ] Readiness scoring is deterministic.
- [ ] Delivery Radar works end to end.
- [ ] Rovo Agent works.
- [ ] Rovo Skill works.
- [ ] Both Rovo Actions work.
- [ ] Evidence is displayed for confirmed findings.
- [ ] Permissions and security controls are enforced.
- [ ] Missing-data scenarios are handled.
- [ ] Static checks pass.
- [ ] Relevant automated tests pass.
- [ ] README and demo are ready.
- [ ] Devpost submission requirements are satisfied.

**Final principle:** Build working engineering intelligence, not a collection of impressive-looking screens.
