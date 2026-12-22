# VANTIQ â€” Product Requirements Document (PRD)

**Product:** VANTIQ
**Tagline:** Build with context. Ship with confidence.
**Platform:** Atlassian Forge
**Hackathon:** Atlassian Codegeist 2026
**Document:** Product Requirements Document
**Version:** 1.0
**Status:** Initial specification

---

# 1. Product Overview

## 1.1 What is VANTIQ?

VANTIQ is an Engineering Delivery Intelligence application built on Atlassian Forge.

It connects engineering requirements, Jira implementation work, Confluence specifications, and delivery progress to help engineering teams make better development and release decisions.

VANTIQ addresses three fundamental engineering questions:

1. Are we building the right thing?
2. Can we deliver it on time?
3. Are we ready to ship?

Rather than acting as another task-management dashboard, VANTIQ analyzes available engineering context and produces actionable, evidence-backed findings.

## 1.2 Product Vision

Help engineering teams identify specification gaps, implementation inconsistencies, delivery risks, and release-readiness issues before they become expensive problems.

## 1.3 Core Value Proposition

VANTIQ transforms disconnected engineering information into understandable and actionable delivery intelligence.

It combines:

- Jira issue and project information.
- Confluence requirements and specifications.
- Deterministic engineering analysis.
- Rovo-powered explanations and assistance.
- Human-approved remediation workflows.

## 1.4 Target Users

**Primary users:**

- Software engineers.
- Technical leads.
- Engineering managers.
- Project managers.
- QA engineers.
- Product owners.

**Secondary users:**

- Scrum masters.
- Release managers.
- Development team leads.

---

# 2. Problems VANTIQ Solves

## 2.1 Specification and Implementation Drift

Engineering requirements are documented in Confluence, while implementation work is tracked in Jira.

Teams can lose alignment between these sources.

Examples:

- Jira issue requirements do not reflect the latest specification.
- Acceptance criteria are incomplete.
- An implementation task does not address all documented requirements.
- Requirements change without corresponding Jira updates.

**VANTIQ solution:**

Analyze available Jira issue information against relevant Confluence specifications and identify potential inconsistencies, missing information, and traceability gaps.

## 2.2 Hidden Delivery Risks

A sprint can appear healthy while important delivery risks remain hidden.

Examples:

- Blocked issues.
- Overdue work.
- Unresolved dependencies.
- Excessive work assigned to individual team members.
- Critical work remaining incomplete.

**VANTIQ solution:**

Analyze available project and sprint information to identify delivery risks and explain their potential impact.

## 2.3 Incomplete Release Readiness

A Jira issue may be marked Done without sufficient evidence that the intended work has been completed properly.

Examples:

- Missing acceptance criteria.
- No linked test evidence.
- Unresolved blocking dependencies.
- Incomplete security-related checks.
- Missing specification traceability.

**VANTIQ solution:**

Evaluate available engineering evidence and produce a readiness assessment with transparent findings.

VANTIQ must not claim that software is secure or production-ready merely because Jira fields are complete.

---

# 3. Product Architecture â€” Four Modules

VANTIQ consists of four primary Forge modules.

## 3.1 Module One: Issue Intelligence

**Forge module:** `jira:issuePanel`

**Purpose:**

Provide contextual engineering analysis directly inside a Jira issue.

### Functional requirements

**II-01: Issue Context Retrieval**

Retrieve relevant information about the currently selected Jira issue.

Information may include:

- Issue key and summary.
- Description.
- Status and priority.
- Issue type.
- Assignee.
- Labels.
- Components.
- Linked issues and dependencies.
- Available acceptance criteria.
- Relevant comments or other approved evidence when required.

Only retrieve information needed for the analysis.

**II-02: Specification Discovery**

Identify the relevant Confluence specification for the current Jira issue.

Discovery priority:

1. Inspect explicitly linked Confluence pages first.
2. If no suitable linked specification exists, offer or perform contextual Confluence search.
3. Use issue key, title, project context, and relevant terms to identify potential matches.
4. Display the selected specification and its source.
5. Avoid silently treating an unrelated page as the authoritative specification.

**II-03: Specification Alignment**

Compare available Jira implementation information against the relevant specification.

Identify:

- Potential requirement mismatches.
- Missing acceptance criteria.
- Incomplete requirement coverage.
- Outdated or inconsistent issue descriptions.
- Missing traceability between requirements and implementation tasks.

Findings must distinguish verified inconsistencies from uncertain inferences.

**II-04: QA and Testing Hygiene**

Inspect available QA-related evidence.

Examples:

- Linked test issues.
- Test-related subtasks.
- Testing status.
- Available test documentation.
- Missing testing references.

Absence of linked testing evidence must not automatically be interpreted as proof that testing was not performed.

**II-05: Security Hygiene**

Identify observable security-related gaps in available engineering information.

Examples:

- Security requirements mentioned in the specification but not represented in implementation tasks.
- Missing security-related acceptance criteria.
- Unresolved security-related Jira issues.
- Missing references to required security review activities.

This is a project-management hygiene assessment, not a vulnerability scanner or penetration-testing tool.

**II-06: Readiness Assessment**

Produce a deterministic readiness score from 0 to 100 using the separately defined scoring methodology.

Display:

- Overall readiness score.
- Readiness classification.
- Category-level results.
- Findings and severity.
- Evidence supporting each finding.
- Recommended next actions.
- Analysis limitations and missing data.

**II-07: Remediation Recommendations**

Suggest practical actions for identified problems.

Potential actions include:

- Update acceptance criteria.
- Link missing specification pages.
- Create missing testing tasks.
- Resolve blocking dependencies.
- Request clarification from the product owner.

Any Jira write operation must require explicit user confirmation.

### Expected outcome

An engineer can open a Jira issue and understand its engineering readiness, specification alignment, and outstanding risks without manually searching multiple Atlassian pages.

---

## 3.2 Module Two: Delivery Radar

**Forge module:** `jira:projectPage`

**Purpose:**

Provide project-level visibility into sprint health and delivery risks.

### Functional requirements

**DR-01: Project Context**

Retrieve relevant information about the selected Jira project.

**DR-02: Sprint Health**

Analyze available sprint information, including:

- Sprint name and dates.
- Sprint status.
- Total relevant issues.
- Completed issues.
- In-progress issues.
- Unresolved issues.
- Overdue work where due dates are available.

**DR-03: Blocker Detection**

Identify unresolved issues with blocking relationships.

Inspect available Jira issue links and distinguish blocking relationships from ordinary dependencies.

**DR-04: Delivery Risk Detection**

Identify risks such as:

- Overdue critical issues.
- Unresolved blockers.
- Work approaching sprint end.
- Important tasks remaining incomplete.
- Dependency chains affecting delivery.
- All remaining incomplete sprint issues are unassigned; partial unassignment alone does not trigger this risk.

**DR-05: Workload Visibility**

Summarize assigned work using available Jira data.

Identify potential workload concentration.

Do not claim precise individual capacity or productivity without reliable capacity data.

**DR-06: Delivery Status**

Provide an overall delivery assessment:

- GO
- AT RISK
- NO-GO

These are VANTIQ recommendations based on available evidence, not official Jira statuses.

**DR-07: Actionable Recommendations**

Suggest actions to reduce delivery risk.

Examples:

- Resolve a blocking dependency.
- Reassign or review overloaded work.
- Escalate an overdue critical issue.
- Clarify incomplete requirements.
- Review sprint scope.

### Expected outcome

Engineering managers and team leads can understand sprint health and identify the most important delivery risks from one project-level interface.

---

## 3.3 Module Three: VANTIQ Rovo Agent

**Forge module:** `rovo:agent`

**Purpose:**

Provide conversational access to VANTIQ engineering intelligence.

### Functional requirements

**RA-01: Issue Readiness Assistance**

Allow users to ask questions about issue readiness.

Examples:

- Why is VANI-101 not ready?
- What requirements are missing?
- Which findings have the highest severity?

**RA-02: Sprint Health Assistance**

Answer questions about project delivery risks.

Examples:

- What is blocking this sprint?
- Which overdue issues are affecting delivery?
- Why is this sprint classified as AT RISK?

**RA-03: Evidence-Based Explanations**

Explain findings using available Jira and Confluence evidence.

The agent must distinguish:

- Verified facts.
- Inferred risks.
- Missing information.
- Recommendations.

**RA-04: Remediation Assistance**

Recommend practical remediation actions.

If an action changes Jira data, the user must explicitly approve it.

**RA-05: Graceful Failure**

The agent must communicate when:

- Information is unavailable.
- Permissions are insufficient.
- No relevant specification is found.
- Analysis cannot be completed.
- A tool or API request fails.

It must never fabricate successful analysis results.

### Expected outcome

Users can interact conversationally with VANTIQ to understand engineering readiness and delivery risks.

---

## 3.4 Module Four: VANTIQ Rovo Skill

**Forge module:** `rovo:skill`

**Purpose:**

Provide reusable instructions for performing consistent VANTIQ engineering-analysis workflows.

### Functional requirements

**RS-01: Issue Readiness Workflow**

Define a reusable workflow for:

1. Identifying the target Jira issue.
2. Gathering available issue information.
3. Discovering its relevant Confluence specification.
4. Examining requirement and testing evidence.
5. Interpreting deterministic analysis results.
6. Presenting findings and recommendations.

**RS-02: Sprint Health Workflow**

Define a reusable workflow for:

1. Identifying the target project and sprint.
2. Gathering available delivery information.
3. Examining blockers and overdue issues.
4. Reviewing workload distribution.
5. Explaining the delivery assessment.
6. Presenting recommended next actions.

**RS-03: Evidence and Limitations**

The Skill must instruct the Agent to:

- Use available tools rather than inventing information.
- Explain evidence behind findings.
- Identify uncertainty.
- Respect permissions.
- Request clarification when context is insufficient.
- Avoid unauthorized write operations.

### Expected outcome

VANTIQ Agent uses consistent and reusable engineering-analysis procedures rather than relying on improvised instructions for every request.

---

# 4. Confluence Integration Strategy

VANTIQ uses a two-stage specification discovery strategy.

## 4.1 Stage One â€” Linked Specification Retrieval

This is the first implementation priority.

- Inspect Confluence links explicitly associated with the Jira issue.
- Identify candidate specification pages.
- Retrieve relevant content from accessible pages.
- Preserve source references.
- Allow users to inspect which page was used for analysis.

A page must not be considered authoritative merely because it is linked. Its relevance must be evaluated.

## 4.2 Stage Two â€” Contextual Confluence Search

This is the second implementation priority.

If an appropriate linked specification is unavailable:

- Search using Jira issue key.
- Search using issue summary and relevant terms.
- Consider project context.
- Return potential matching pages.
- Allow the user to select or confirm the relevant specification.

Do not silently merge unrelated Confluence pages into one specification.

## 4.3 Integration Limitations

VANTIQ must respect:

- Atlassian authentication.
- Product access permissions.
- Confluence page restrictions.
- Available Forge scopes.
- API limitations and pagination.
- Cross-product access restrictions.

If Confluence information cannot be accessed, explain the limitation rather than inventing a specification.

---

# 5. Readiness and Delivery Intelligence

## 5.1 Issue Readiness

Issue readiness is an evidence-based assessment of whether an engineering task appears sufficiently specified, supported, and prepared for its intended development or release stage.

The score must be deterministic.

The scoring categories and weights are defined in `READINESS_SCORING.md`.

## 5.2 Delivery Health

Delivery health evaluates available sprint and project information to identify delivery risks.

It must consider actual issue status, blockers, deadlines, dependencies and available workload information.

## 5.3 Evidence Requirements

Every important finding should contain:

- Finding title.
- Category.
- Severity.
- Explanation.
- Supporting evidence.
- Source reference where available.
- Recommended action.
- Confidence or uncertainty information where appropriate.

A missing data point must be reported as unknown or unavailable, not automatically treated as a confirmed failure.

---

# 6. User Experience Requirements

## 6.1 Design Direction

VANTIQ should look like a professional enterprise engineering-intelligence product.

Visual direction:

- Dark navy and charcoal foundation.
- Cyan accents.
- Emerald for positive states.
- Amber for warnings.
- Red for critical findings.
- Clear typography.
- Compact information density.
- Consistent spacing and hierarchy.

Avoid unnecessary animations, excessive gradients, oversized empty spaces, and decorative elements that reduce usability.

## 6.2 Issue Intelligence Interface

The issue panel should provide:

1. Issue identification.
2. Readiness score.
3. Readiness classification.
4. Specification alignment.
5. QA and security hygiene.
6. Critical findings.
7. Evidence and recommendations.
8. Analysis refresh control.

## 6.3 Delivery Radar Interface

The project page should provide:

1. Project identification.
2. Sprint selection and context.
3. Delivery status.
4. Sprint progress.
5. Blocker summary.
6. Overdue work.
7. Workload overview.
8. Highest-priority recommendations.

## 6.4 General UI Requirements

- Responsive layout.
- Accessible controls.
- Clear loading states.
- Clear error states.
- Meaningful empty states.
- Retry functionality where appropriate.
- No misleading placeholder metrics.
- No fabricated project information.

---

# 7. Non-Functional Requirements

## 7.1 Performance

- Retrieve only relevant data.
- Avoid unnecessary API requests.
- Handle pagination.
- Avoid duplicate requests where practical.
- Keep the interface responsive during analysis.
- Provide meaningful loading feedback.

## 7.2 Reliability

- Handle failed API requests.
- Handle missing Jira fields.
- Handle unavailable Confluence content.
- Handle permission errors.
- Handle empty results.
- Prevent invalid analysis from producing misleading scores.

## 7.3 Maintainability

- Use TypeScript.
- Keep business logic separate from UI rendering.
- Use shared resolver contracts.
- Keep scoring logic deterministic and testable.
- Use modular, reusable components.
- Document important architectural decisions.

## 7.4 Security

- Apply least-privilege permissions.
- Respect user-level access controls.
- Avoid exposing secrets.
- Protect customer data.
- Require approval before write operations.
- Do not treat AI-generated recommendations as verified facts.

Detailed requirements are defined in `SECURITY_AND_PRIVACY.md`.

---

# 8. MVP Scope and Priorities

## Priority 1 â€” Essential

- Forge Custom UI application foundation.
- Jira issue retrieval.
- Linked Confluence specification retrieval.
- Deterministic readiness engine.
- Evidence-backed findings.
- Functional Issue Intelligence panel.

## Priority 2 â€” Core Product Completion

- Contextual Confluence search fallback.
- Jira project and sprint analysis.
- Blocker and overdue detection.
- Workload overview.
- Delivery Radar interface.

## Priority 3 â€” Intelligence Layer

- Rovo Agent integration.
- Rovo Skill integration.
- Useful Rovo Actions.
- Contextual explanations and recommendations.

## Priority 4 â€” Quality and Submission

- Integration testing.
- Error handling.
- Security verification.
- UI polish.
- Demo data and reproducible demonstration.
- Documentation.
- Deployment and installation verification.
- Hackathon submission and video.

---

# 9. Explicitly Out of Scope

The following are not part of the initial VANTIQ MVP:

- Full vulnerability scanning.
- Automated penetration testing.
- Source-code repository scanning.
- Automated code review.
- AI-generated code modifications.
- Automatic Jira issue updates without approval.
- Automatic Confluence document editing.
- Predictive delivery dates without reliable historical data.
- Employee productivity scoring.
- Complex resource-planning algorithms.
- External database infrastructure.
- Separate microservices.
- Native mobile applications.
- Replacement of Jira or Confluence.

These features may be considered in future versions if technically and commercially justified.

---

# 10. Acceptance Criteria

The MVP is considered functionally complete only when the following conditions are met.

## Issue Intelligence

- [ ] Opens within a real Jira issue.
- [ ] Retrieves actual issue information.
- [ ] Identifies relevant linked Confluence specifications.
- [ ] Provides a contextual search fallback.
- [ ] Compares available requirements and issue information.
- [ ] Produces deterministic readiness results.
- [ ] Displays evidence-backed findings.
- [ ] Handles unavailable information correctly.

## Delivery Radar

- [ ] Opens within a real Jira project.
- [ ] Retrieves actual project information.
- [ ] Retrieves available sprint information.
- [ ] Identifies blocking dependencies.
- [ ] Identifies overdue work.
- [ ] Displays a meaningful workload overview.
- [ ] Produces an explainable delivery assessment.

## Rovo Agent and Skill

- [ ] Agent can access the intended VANTIQ workflows.
- [ ] Agent can use the configured Skill.
- [ ] Relevant Actions execute successfully.
- [ ] Responses use actual available evidence.
- [ ] Permission failures are handled correctly.
- [ ] Write operations require explicit approval.

## Engineering Quality

- [ ] TypeScript checks pass.
- [ ] Frontend production build passes.
- [ ] Forge lint passes.
- [ ] Relevant automated tests pass.
- [ ] Application installs in the intended Atlassian environment.
- [ ] Both Jira interfaces work in the deployed application.

## Hackathon Submission

- [ ] Public GitHub repository.
- [ ] Working Forge installation link.
- [ ] YouTube demonstration under five minutes.
- [ ] Clear product description.
- [ ] Implementation explanation.
- [ ] Setup instructions.
- [ ] Devpost submission completed.

---

# 11. Product Success Criteria

VANTIQ should demonstrate the following during its hackathon presentation:

1. A real Jira issue is analyzed using its available engineering context.
2. A linked Confluence specification is used as the first source of requirements.
3. Missing or inconsistent requirements are identified with supporting evidence.
4. A transparent readiness assessment is produced.
5. Delivery risks are demonstrated using actual Jira project/sprint information.
6. Rovo provides useful explanations based on the analysis.
7. The experience is understandable and useful to a real engineering team.

The primary success metric is not the number of AI features.

It is whether VANTIQ helps a team discover meaningful engineering and delivery risks that would otherwise require manual investigation.

---

# 12. Product Principle

VANTIQ must prioritize engineering truth over impressive-looking AI output.

It should never pretend to know something it cannot verify.

**Build with context. Ship with confidence.**
