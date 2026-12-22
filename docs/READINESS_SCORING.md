# VANTIQ â€” Readiness Scoring

**Version:** 1.2
**Status:** Implementation specification

## 1. Purpose

Define deterministic scoring rules for:

1. Individual Jira issue readiness.
2. Project and sprint delivery health.

All findings must be traceable to retrieved evidence.

No fabricated metrics, unsupported assumptions or arbitrary AI-generated scores.

## 2. Issue Readiness Score

Range: `0â€“100`

### 2.1 Category Weights

| Category | Weight |
|---|---:|
| Specification alignment | 30 |
| Acceptance criteria | 20 |
| QA and testing hygiene | 20 |
| Security hygiene | 15 |
| Dependency and implementation hygiene | 15 |
| **Total** | **100** |

### 2.2 Assessment Values

Each category receives one assessment:

| Assessment | Earned points |
|---|---:|
| PASS | 100% of category weight |
| PARTIAL | 50% of category weight |
| FAIL | 0% of category weight |
| NOT_ASSESSED | Excluded from calculation |

Do not treat missing evidence as an automatic failure.

Do not award PASS without supporting evidence.

### 2.3 Score Formula

```text
assessedWeight =
  sum(weights of assessed categories)

earnedPoints =
  sum(points earned by assessed categories)

score =
  (earnedPoints / assessedWeight) * 100
```

Round the final score to the nearest integer.

Example:

```text
Specification alignment: PASS = 30
Acceptance criteria: PARTIAL = 10
QA and testing: PASS = 20
Security hygiene: NOT_ASSESSED
Dependencies: FAIL = 0

assessedWeight = 85
earnedPoints = 60

score = (60 / 85) * 100
score = 71
```

### 2.4 Minimum Evidence Requirement

Return `score: null` when:

- Specification alignment cannot be assessed.
- Less than 60% of total category weight is assessed.
- Essential issue data is unavailable.
- The analysis fails.

A score calculated with incomplete evidence must have:

```text
status = PARTIAL
```

A fully assessable result can have:

```text
status = COMPLETE
```

Always return assessed weight and assessment coverage alongside the score.

```text
coverage = assessedWeight / 100 * 100
```

Do not hide missing categories behind a high score.

## 3. Category Assessment Rules

### 3.1 Specification Alignment â€” 30 points

Compare Jira issue requirements with the selected Confluence specification.

Check:

- Relevant requirements exist in the specification.
- Issue scope is consistent with the specification.
- Important requirements are not contradicted.
- Identifiable scope differences are documented.

Assessment:

- `PASS`: Relevant requirements are supported and no material conflict is found.
- `PARTIAL`: Some requirements align, but gaps or unclear mappings exist.
- `FAIL`: Evidence shows a material contradiction or scope mismatch.
- `NOT_ASSESSED`: No usable specification is available.

Do not claim that two documents align simply because they contain similar keywords.

### 3.2 Acceptance Criteria â€” 20 points

Inspect the Jira issue description and available acceptance criteria.

Check:

- Acceptance criteria are identifiable.
- Expected behavior is understandable.
- Criteria are sufficiently specific to verify.
- Important conditions are not obviously missing.

Assessment:

- `PASS`: Criteria are clear and testable.
- `PARTIAL`: Criteria exist but contain ambiguity or gaps.
- `FAIL`: Required criteria are absent or unusable.
- `NOT_ASSESSED`: Issue content could not be retrieved or interpreted reliably.

Do not assume a specific Jira custom field exists.
Explicit statements that acceptance criteria are absent count as missing criteria, not as positive evidence. A separate affirmative, testable criterion remains valid evidence.

### 3.3 QA and Testing Hygiene â€” 20 points

Inspect available Jira information for:

- Testing requirements.
- Test scenarios.
- QA tasks or linked testing work.
- Verification expectations.
- Relevant test evidence.

Assessment:

- `PASS`: Relevant testing and verification expectations are documented, either through identified test cases with scenarios and expected results in the Jira issue or through testing expectations recorded in both the issue and QA labels/linked work.
- `PARTIAL`: Testing information exists but is incomplete.
- `FAIL`: Testing is explicitly required but no usable testing or verification plan is documented.
- `NOT_ASSESSED`: Available data cannot establish testing expectations.

Negated absence statements such as â€œNo testing details providedâ€ are not positive QA evidence. Do not assign `PARTIAL` based only on such a statement; use `NOT_ASSESSED` unless the selected specification explicitly requires testing, in which case assess the missing issue-side testing evidence as `FAIL`.

Custom uppercase test-case IDs are recognized in a structured table with `Test ID`, `Test Scenario`, and `Expected Result` headers. A Jira issue key by itself is not a test-case ID; table rows must include an ID, scenario, and expected result.

`PASS` for a documented test plan does not mean the tests were executed or passed. Do not claim that code tests passed unless actual test results are available through a verified integration.

### 3.4 Security Hygiene â€” 15 points

This category evaluates security-related issue documentation, not actual code security.

Check where relevant:

- Authentication requirements.
- Authorization and permission requirements.
- Sensitive data handling.
- Security acceptance criteria.
- Explicitly documented security constraints.

Assessment:

- `PASS`: Applicable security requirements are explicitly documented in the Jira issue description, with no selected-specification requirement omitted.
- `PARTIAL`: Some relevant security requirements are documented, but gaps remain.
- `FAIL`: The selected specification documents an applicable security requirement that is missing from the Jira issue description.
- `NOT_ASSESSED`: Neither the issue description nor selected specification establishes an explicit security requirement.

Only explicit, applicable security requirements in the Jira issue description or selected specification count toward this category. Authentication/security keywords, labels, and issue titles alone do not establish requirements. Negated statements and background mentions do not establish missing requirements. A passing assessment evaluates documentation only; it does not verify implementation or remediation.

Security-sensitive wording in the Jira summary or description may produce a separate `SECURITY_REVIEW_REQUIRED` advisory with Jira evidence. This advisory does not affect the score and does not confirm a vulnerability or verify implementation/remediation.

Do not claim vulnerability detection, penetration testing or code scanning.

### 3.5 Dependency and Implementation Hygiene â€” 15 points

Inspect:

- Linked blocking issues.
- Unresolved dependencies.
- Parent and subtask relationships.
- Implementation-related information.
- Missing dependency references when explicitly indicated.

Assessment:

- `PASS`: No unresolved blocking dependency is identified, and relevant implementation context is available.
- `PARTIAL`: Dependencies or implementation details require clarification.
- `FAIL`: A confirmed unresolved blocker prevents the issue from progressing.
- `NOT_ASSESSED`: Relevant relationships or implementation information are unavailable.

Do not assume that an issue with no links has no dependencies.
An assignee or unrelated issue link alone is not meaningful dependency or implementation context and cannot establish `PASS`. A blocker link with no linked-issue status requires clarification and is `PARTIAL`; use `NOT_ASSESSED` when no meaningful relationship evidence is available.

## 4. Readiness Classification

| Score | Classification |
|---|---|
| 85â€“100 | READY |
| 70â€“84 | NEEDS_ATTENTION |
| 50â€“69 | AT_RISK |
| 0â€“49 | NOT_READY |

Rules:

- Classification requires a valid score.
- `score: null` produces `UNKNOWN`.
- Display coverage with every score.
- A confirmed critical blocker must prevent a `READY` classification.
- Never override evidence-based findings just to produce a favorable classification.

## 5. Critical Findings

A critical finding represents a confirmed issue that materially prevents safe or reliable delivery.

Examples:

- A documented critical requirement contradiction.
- A confirmed unresolved blocker.
- An explicitly identified critical security requirement violation.

Rules:

- Critical findings require evidence.
- Do not invent critical findings.
- Critical findings must be displayed prominently.
- Critical findings prevent `READY` classification.
- The underlying score must remain mathematically consistent with category assessments.

## 6. Delivery Health Assessment

Delivery Radar uses a separate classification.

It must not reuse the Issue Readiness Score.

### 6.1 Inputs

Use available evidence from:

- Sprint status.
- Sprint start and end dates.
- Issue statuses.
- Blocked issues.
- Overdue due dates.
- Remaining work, where available.
- Assignment distribution.
- Sprint scope changes, where available.

Missing information must be reported.

### 6.2 Delivery Classification

**GO**

Use when:

- No confirmed critical delivery blocker exists.
- Available sprint data does not show material delivery risk.
- Required information is sufficiently complete.

**AT_RISK**

Use when:

- One or more material blockers exist.
- Overdue work creates delivery risk.
- Sprint scope or progress indicates potential delivery problems.
- All incomplete sprint issues are unassigned. Partial unassignment alone does not trigger this condition.
- Available evidence is incomplete but still supports a meaningful risk assessment.

**NO_GO**

Use when:

- A confirmed critical blocker prevents the planned delivery.
- A critical dependency is unresolved.
- Available evidence establishes that the planned delivery cannot reasonably proceed.

**UNKNOWN**

Use when:

- Essential project or sprint information is unavailable.
- The project does not use sprint-based delivery and no suitable alternative assessment is available.
- The available evidence is insufficient for a defensible classification.

### 6.3 Delivery Metrics

Calculate only when required inputs are available.

Examples:

```text
completionRate =
  completedIssues / totalIssues * 100
```

```text
overdueCount =
  count(unfinished issues with dueDate before currentDate)
```

```text
blockedCount =
  count(issues with confirmed unresolved blocking relationships)
```

Rules:

- Exclude invalid or missing dates.
- Do not count completed issues as overdue.
- Do not infer blockers from ordinary issue links.
- Do not equate issue count with story points.
- Do not estimate team capacity without actual capacity data.
- Do not interpret assignment count as employee productivity.
- Use the project's timezone and date semantics consistently.

Delivery metrics are descriptive indicators, not guaranteed delivery predictions.

## 7. Evidence Requirements

Every finding must include:

- Unique finding ID.
- Category.
- Severity.
- Short title.
- Explanation.
- Supporting evidence.
- Recommended action, where appropriate.

Evidence should identify:

- Source product.
- Source object ID.
- Source title.
- Source URL, when available.
- Relevant excerpt, when safe and necessary.

A finding without supporting evidence must not be presented as confirmed.

## 8. AI Responsibilities

AI may:

- Interpret natural-language requirements.
- Compare semantic meaning between issue and specification.
- Identify potential ambiguities.
- Summarize findings.
- Generate remediation suggestions.

AI must not:

- Invent missing evidence.
- Invent test execution results.
- Override deterministic calculations.
- Assign unsupported category assessments.
- Convert uncertainty into a confirmed failure.
- Generate numerical scores independently.

The scoring engine owns the final calculation.

AI-generated interpretations must be traceable to their source evidence.

## 9. Reproducibility

For identical normalized input data and identical scoring rules:

- Category assessments must remain consistent.
- Calculated scores must remain consistent.
- Classifications must remain consistent.

Store the scoring rules version in analysis output:

```text
scoringVersion = "1.2"
```

Do not change scoring weights without updating this document and its version.

## 10. Required Output

Issue readiness results must include:

```ts
interface ReadinessBreakdown {
  category: string;
  weight: number;
  assessment:
    | "PASS"
    | "PARTIAL"
    | "FAIL"
    | "NOT_ASSESSED";
  earnedPoints: number | null;
  explanation: string;
}

interface ReadinessScore {
  score: number | null;
  classification:
    | "READY"
    | "NEEDS_ATTENTION"
    | "AT_RISK"
    | "NOT_READY"
    | "UNKNOWN";
  coverage: number;
  scoringVersion: "1.2";
  breakdown: ReadinessBreakdown[];
}
```

Delivery results must separately include:

- Classification.
- Available metrics.
- Confirmed blockers.
- Material risks.
- Missing data.
- Evidence references.

## 11. Acceptance Tests

- [ ] Category weights total 100.
- [ ] PASS earns full category weight.
- [ ] PARTIAL earns half category weight.
- [ ] FAIL earns zero.
- [ ] NOT_ASSESSED is excluded from the denominator.
- [ ] Scores below minimum evidence coverage return null.
- [ ] Missing specifications prevent issue score generation.
- [ ] Critical findings prevent READY classification.
- [ ] Identical inputs produce identical scores.
- [ ] Delivery health is calculated independently.
- [ ] Missing sprint data does not create fabricated metrics.
- [ ] Every confirmed finding includes evidence.
- [ ] AI cannot override the scoring engine.

**Core rule: VANTIQ must prefer UNKNOWN over a misleading score.**
