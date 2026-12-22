import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  analyzeIssueReadiness,
  CATEGORY_WEIGHTS,
  classifyReadinessScore,
  computeReadinessScore,
  SCORING_VERSION,
} from '../src/analysis/issue-readiness/index.ts';
import type { NormalizedConfluencePage } from '../src/services/confluence/types.ts';
import { normalizeJiraIssue } from '../src/services/jira/normalize.ts';
import type { NormalizedJiraIssue } from '../src/services/jira/types.ts';
import { formatScoringVersion } from '../static/main-custom-ui/src/jira-issue-panel/format-scoring-version.ts';

function makeIssue(overrides: Partial<NormalizedJiraIssue> = {}): NormalizedJiraIssue {
  return {
    key: 'VAN-101',
    summary: 'Implement SSO authentication flow',
    description: 'Acceptance criteria: Given a valid user, when they sign in with SSO, then access is granted. Verify via integration tests. Must enforce OAuth permissions.',
    status: 'In Progress',
    issueType: 'Story',
    priority: 'High',
    assignee: { accountId: 'acc-1', displayName: 'Alex' },
    reporter: { accountId: 'acc-2', displayName: 'Jordan' },
    labels: ['qa', 'security'],
    created: '2026-12-01T10:00:00.000Z',
    updated: '2026-12-10T10:00:00.000Z',
    dueDate: null,
    parentKey: 'VAN-100',
    issueLinks: [],
    ...overrides,
  };
}

function makeSpec(overrides: Partial<NormalizedConfluencePage> = {}): NormalizedConfluencePage {
  return {
    pageId: '5001',
    title: 'SSO Auth Spec',
    url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/5001',
    spaceId: 'ENG',
    version: 2,
    bodyText: 'VAN-101 requires SSO authentication with OAuth permissions and integration testing.',
    retrievedAt: '2026-12-19T18:00:00.000Z',
    ...overrides,
  };
}

describe('readiness scoring formula', () => {
  it('propagates scoring version 1.2 for complete and insufficient analyzer results', () => {
    const complete = analyzeIssueReadiness({
      issue: makeIssue(),
      specification: makeSpec(),
    });
    const insufficient = analyzeIssueReadiness({
      issue: makeIssue(),
      specification: null,
    });

    assert.equal(complete.scoringVersion, '1.2');
    assert.equal(insufficient.scoringVersion, '1.2');
  });

  it('does not label a missing scoring version as verified', () => {
    assert.equal(formatScoringVersion(undefined), 'Version unavailable');
    assert.equal(formatScoringVersion(null), 'Version unavailable');
    assert.equal(formatScoringVersion('1.2'), 'v1.2');
  });

  it('sums category weights to 100', () => {
    const total = Object.values(CATEGORY_WEIGHTS).reduce((acc, w) => acc + w, 0);
    assert.equal(total, 100);
  });

  it('matches the documented READINESS_SCORING.md worked example (60/85 = 71)', () => {
    const result = computeReadinessScore(
      [
        { key: 'specificationAlignment', assessment: 'PASS', explanation: 'ok' },
        { key: 'acceptanceCriteria', assessment: 'PARTIAL', explanation: 'partial' },
        { key: 'qaTestingHygiene', assessment: 'PASS', explanation: 'ok' },
        { key: 'securityHygiene', assessment: 'NOT_ASSESSED', explanation: 'n/a' },
        { key: 'dependencyHygiene', assessment: 'FAIL', explanation: 'blocked' },
      ],
      { hasEssentialIssueData: true, hasCriticalFinding: false }
    );

    assert.equal(result.assessedWeight, 85);
    assert.equal(result.coverage, 85);
    assert.equal(result.score, 71);
    assert.equal(result.classification, 'NEEDS_ATTENTION');
    assert.equal(result.status, 'PARTIAL');
    assert.equal(result.scoringVersion, SCORING_VERSION);
  });

  it('returns null score and UNKNOWN when coverage is below 60 or spec is NOT_ASSESSED', () => {
    const lowCoverage = computeReadinessScore(
      [
        { key: 'specificationAlignment', assessment: 'PASS', explanation: 'ok' },
        { key: 'acceptanceCriteria', assessment: 'PASS', explanation: 'ok' },
        { key: 'qaTestingHygiene', assessment: 'NOT_ASSESSED', explanation: 'n/a' },
        { key: 'securityHygiene', assessment: 'NOT_ASSESSED', explanation: 'n/a' },
        { key: 'dependencyHygiene', assessment: 'NOT_ASSESSED', explanation: 'n/a' },
      ],
      { hasEssentialIssueData: true, hasCriticalFinding: false }
    );
    assert.equal(lowCoverage.coverage, 50);
    assert.equal(lowCoverage.score, null);
    assert.equal(lowCoverage.classification, 'UNKNOWN');
    assert.equal(lowCoverage.status, 'INSUFFICIENT_DATA');

    const noSpec = computeReadinessScore(
      [
        { key: 'specificationAlignment', assessment: 'NOT_ASSESSED', explanation: 'missing' },
        { key: 'acceptanceCriteria', assessment: 'PASS', explanation: 'ok' },
        { key: 'qaTestingHygiene', assessment: 'PASS', explanation: 'ok' },
        { key: 'securityHygiene', assessment: 'PASS', explanation: 'ok' },
        { key: 'dependencyHygiene', assessment: 'PASS', explanation: 'ok' },
      ],
      { hasEssentialIssueData: true, hasCriticalFinding: false }
    );
    assert.equal(noSpec.score, null);
    assert.equal(noSpec.classification, 'UNKNOWN');
    assert.equal(noSpec.status, 'INSUFFICIENT_DATA');
  });

  it('enforces readiness thresholds and critical finding override', () => {
    assert.equal(classifyReadinessScore(85, false), 'READY');
    assert.equal(classifyReadinessScore(85, true), 'NEEDS_ATTENTION');
    assert.equal(classifyReadinessScore(84, false), 'NEEDS_ATTENTION');
    assert.equal(classifyReadinessScore(70, false), 'NEEDS_ATTENTION');
    assert.equal(classifyReadinessScore(69, false), 'AT_RISK');
    assert.equal(classifyReadinessScore(50, false), 'AT_RISK');
    assert.equal(classifyReadinessScore(49, false), 'NOT_READY');
    assert.equal(classifyReadinessScore(null, false), 'UNKNOWN');
  });
});

describe('analyzeIssueReadiness', () => {
  it('produces COMPLETE READY result for well-specified issue with aligned spec', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue(),
      specification: makeSpec(),
      analyzedAt: '2026-12-19T18:00:00.000Z',
    });

    assert.equal(res.status, 'COMPLETE');
    assert.equal(res.score, 100);
    assert.equal(res.classification, 'READY');
    assert.equal(res.coverage, 100);
    assert.equal(res.scoringVersion, SCORING_VERSION);
    assert.equal(res.evidence.length, 2);
  });

  it('fails VSL-2 explicit absence of acceptance criteria and testing details', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        key: 'VSL-2',
        summary: 'Optimize dashboard loading performance',
        description:
          'Optimize dashboard loading performance. No acceptance criteria or testing details provided.',
        assignee: null,
        parentKey: null,
        labels: [],
        issueLinks: [],
      }),
      specification: makeSpec({
        bodyText: 'VSL-2 covers dashboard loading performance.',
      }),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'Acceptance criteria')?.assessment,
      'FAIL'
    );
    assert.equal(
      res.breakdown?.find((item) => item.category === 'QA and testing hygiene')?.assessment,
      'NOT_ASSESSED'
    );
    assert.equal(
      res.breakdown?.find((item) => item.category === 'Dependency and implementation hygiene')
        ?.assessment,
      'NOT_ASSESSED'
    );
  });

  it('preserves affirmative acceptance criteria detection', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        description:
          'Acceptance criteria: The dashboard displays all widgets and loads in under two seconds.',
      }),
      specification: makeSpec(),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'Acceptance criteria')?.assessment,
      'PASS'
    );
  });

  it('preserves VSL-1 acceptance criteria and AUTH test-plan evidence', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        key: 'VSL-1',
        summary: 'Implement SSO registration',
        description: [
          'Acceptance criteria: Given a valid SSO profile, when the user signs in, then the dashboard loads.',
          'Test ID',
          'Test Scenario',
          'Expected Result',
          'AUTH-01',
          'Register with valid SSO details',
          'The account is created successfully',
          'AUTH-02',
          'Register with invalid SSO details',
          'The request is rejected with a validation error',
        ].join('\n'),
        labels: [],
        issueLinks: [],
      }),
      specification: makeSpec({
        bodyText: 'VSL-1 requires SSO registration with dashboard access.',
      }),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'Acceptance criteria')?.assessment,
      'PASS'
    );
    assert.equal(
      res.breakdown?.find((item) => item.category === 'QA and testing hygiene')?.assessment,
      'PASS'
    );
  });

  it('does not treat an explicit absence of testing details as QA evidence', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        description: 'No testing details provided.',
        labels: [],
        issueLinks: [],
      }),
      specification: makeSpec({
        bodyText: 'VAN-101 covers general dashboard behavior.',
      }),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'QA and testing hygiene')?.assessment,
      'NOT_ASSESSED'
    );
  });

  it('preserves positive QA label and linked-testing signals', () => {
    for (const issueLinks of [
      [],
      [
        {
          id: 'qa-1',
          relation: 'outward' as const,
          type: 'relates to',
          linkedIssueKey: 'VAN-202',
          linkedIssueSummary: 'QA verification for dashboard',
          linkedIssueStatus: 'To Do',
        },
      ],
    ]) {
      const res = analyzeIssueReadiness({
        issue: makeIssue({
          description: 'Verify dashboard loading after the UI change.',
          labels: issueLinks.length === 0 ? ['qa'] : [],
          issueLinks,
        }),
        specification: makeSpec(),
      });

      assert.equal(
        res.breakdown?.find((item) => item.category === 'QA and testing hygiene')?.assessment,
        'PASS'
      );
    }
  });

  it('does not pass dependency hygiene for assignment or unrelated links alone', () => {
    const cases: Partial<NormalizedJiraIssue>[] = [
      { assignee: { accountId: 'acc-1', displayName: 'Alex' } },
      { status: 'Done', assignee: null, parentKey: null, issueLinks: [] },
      {
        issueLinks: [
          {
            id: 'rel-1',
            relation: 'outward',
            type: 'relates to',
            linkedIssueKey: 'VAN-202',
            linkedIssueSummary: 'Related dashboard work',
            linkedIssueStatus: 'In Progress',
          },
        ],
      },
    ];

    for (const overrides of cases) {
      const res = analyzeIssueReadiness({
        issue: makeIssue({
          assignee: null,
          parentKey: null,
          issueLinks: [],
          ...overrides,
        }),
        specification: makeSpec(),
      });

      assert.equal(
        res.breakdown?.find((item) => item.category === 'Dependency and implementation hygiene')
          ?.assessment,
        'NOT_ASSESSED'
      );
    }
  });

  it('passes QA hygiene for identified test cases with scenarios and expected results', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        description: [
          'TC-01',
          'Scenario: user submits valid credentials',
          'Expected result: access is granted',
        ].join('\n'),
        labels: [],
        issueLinks: [],
      }),
      specification: makeSpec(),
    });

    const qa = res.breakdown?.find((item) => item.category === 'QA and testing hygiene');
    assert.equal(qa?.assessment, 'PASS');
    assert.equal(qa?.earnedPoints, 20);
    assert.match(qa?.explanation ?? '', /execution is not verified/i);
  });

  it('passes VSL-style custom IDs only in a complete Test ID table', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        description: [
          'QA Test Cases and Expected Results',
          'Test ID',
          'Test Scenario',
          'Expected Result',
          'AUTH-01',
          'Register with valid details',
          'Account is created successfully',
          'AUTH-02',
          'Register with invalid details',
          'Request is rejected with validation errors',
        ].join('\n'),
        labels: [],
        issueLinks: [],
      }),
      specification: makeSpec(),
    });

    const qa = res.breakdown?.find((item) => item.category === 'QA and testing hygiene');
    assert.equal(qa?.assessment, 'PASS');
    assert.equal(qa?.earnedPoints, 20);
    assert.match(qa?.explanation ?? '', /execution is not verified/i);
  });

  it('keeps a custom-ID test table partial when its expected-result cell is missing', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        description: [
          'Test ID',
          'Test Scenario',
          'Expected Result',
          'AUTH-01',
          'Register with valid details',
        ].join('\n'),
        labels: [],
        issueLinks: [],
      }),
      specification: makeSpec(),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'QA and testing hygiene')?.assessment,
      'PARTIAL'
    );
  });

  it('does not treat an ordinary Jira issue key as a test-case ID', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        key: 'VSL-1',
        description: [
          'Test ID',
          'Test Scenario',
          'Expected Result',
          'VSL-1',
          'Register with valid details',
          'Account is created successfully',
        ].join('\n'),
        labels: [],
        issueLinks: [],
      }),
      specification: makeSpec(),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'QA and testing hygiene')?.assessment,
      'PARTIAL'
    );
  });

  it('preserves the TEST-CASE ID format for documented plans', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        description: [
          'TEST-CASE-02',
          'Scenario: user registers with valid details',
          'Expected result: account is created',
        ].join('\n'),
        labels: [],
        issueLinks: [],
      }),
      specification: makeSpec(),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'QA and testing hygiene')?.assessment,
      'PASS'
    );
  });

  it('keeps QA partial when a documented test case is missing expected results', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        description: 'TC-01 Scenario: user submits valid credentials',
        labels: [],
        issueLinks: [],
      }),
      specification: makeSpec(),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'QA and testing hygiene')?.assessment,
      'PARTIAL'
    );
  });

  it('advises review for sensitive data exposure in API logs without awarding security points', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Fix sensitive data exposure in API logs',
        description: null,
        labels: [],
      }),
      specification: makeSpec({ bodyText: 'VAN-101 covers general API behavior.' }),
    });

    const security = res.breakdown?.find((item) => item.category === 'Security hygiene');
    assert.equal(security?.assessment, 'NOT_ASSESSED');
    assert.equal(res.advisories.length, 1);
    assert.equal(res.advisories[0].code, 'SECURITY_REVIEW_REQUIRED');
    assert.deepEqual(
      res.advisories[0].evidence.map((item) => item.excerpt),
      ['sensitive data exposure']
    );
    assert.match(res.advisories[0].description, /does not confirm a vulnerability/i);
  });

  it('detects a standalone data exposure signal', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Investigate data exposure in analytics',
        description: null,
        labels: [],
      }),
      specification: makeSpec({ bodyText: 'VAN-101 covers general API behavior.' }),
    });

    assert.equal(res.advisories.length, 1);
    assert.deepEqual(
      res.advisories[0].evidence.map((item) => item.excerpt),
      ['data exposure']
    );
  });

  it('preserves distinct security signals as separate evidence', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Investigate token leakage and unauthorized access',
        description: null,
        labels: [],
      }),
      specification: makeSpec({ bodyText: 'VAN-101 covers general API behavior.' }),
    });

    assert.deepEqual(
      res.advisories[0].evidence.map((item) => item.excerpt),
      ['token leakage', 'unauthorized access']
    );
  });

  it('advises review for credential leakage described in the issue', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Investigate API log handling',
        description: 'Credential leakage was found in the service logs.',
        labels: [],
      }),
      specification: makeSpec({ bodyText: 'VAN-101 covers general API behavior.' }),
    });

    assert.equal(res.advisories.length, 1);
    assert.ok(
      res.advisories[0].evidence.some((item) =>
        item.excerpt?.toLowerCase().includes('credential leakage')
      )
    );
    assert.equal(
      res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
      'NOT_ASSESSED'
    );
  });

  it('detects secrets in logs, token leakage, and unauthorized access', () => {
    const cases = [
      'Fix secrets in API logs',
      'Investigate credentials exposed in service logs',
      'Investigate token leakage',
      'Resolve unauthorized access',
    ];

    for (const summary of cases) {
      const res = analyzeIssueReadiness({
        issue: makeIssue({ summary, description: null, labels: [] }),
        specification: makeSpec({ bodyText: 'VAN-101 covers general API behavior.' }),
      });

      assert.equal(res.advisories[0]?.code, 'SECURITY_REVIEW_REQUIRED', summary);
      assert.ok(res.advisories[0]?.evidence[0]?.excerpt, summary);
    }
  });

  it('does not award security points for an authentication title or security label alone', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Implement authentication flow',
        description: null,
        labels: ['security'],
      }),
      specification: makeSpec({ bodyText: 'VAN-101 covers general API behavior.' }),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
      'NOT_ASSESSED'
    );
    assert.equal(res.advisories.length, 0);
  });

  it('assesses explicit testable security requirements as documentation, not implementation', () => {
    const issue = makeIssue({
      summary: 'Harden API log handling',
      description:
        'Acceptance criteria: API logs must redact credentials and tokens before storage.',
      labels: [],
    });
    const res = analyzeIssueReadiness({
      issue,
      specification: makeSpec({
        bodyText:
          'VAN-101: API logs must redact credentials and tokens before storage.',
      }),
    });

    const security = res.breakdown?.find((item) => item.category === 'Security hygiene');
    assert.equal(security?.assessment, 'PASS');
    assert.match(security?.explanation ?? '', /implementation is not verified/i);
  });

  it('passes when the issue documents the same security controls required by the specification', () => {
    const control = 'Credentials must be encrypted at rest.';
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Document credential protection',
        description: control,
        labels: [],
      }),
      specification: makeSpec({ bodyText: `VAN-101: ${control}` }),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
      'PASS'
    );
    assert.equal(res.findings.some((finding) => finding.id.endsWith('-security-gap')), false);
  });

  it('fails when a security control required by the specification is absent from the issue', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Document credential handling',
        description: 'Acceptance criteria: API responses return valid JSON.',
        labels: [],
      }),
      specification: makeSpec({
        bodyText: 'VAN-101: Credentials must be encrypted at rest.',
      }),
    });

    const security = res.breakdown?.find((item) => item.category === 'Security hygiene');
    assert.equal(security?.assessment, 'FAIL');
    assert.match(security?.explanation ?? '', /encryption/i);
    assert.equal(res.findings.some((finding) => finding.id.endsWith('-security-gap')), true);
  });

  it('fails when a different documented control does not satisfy the specification control', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Document API data protection',
        description: 'Sensitive data must be redacted before logging.',
        labels: [],
      }),
      specification: makeSpec({
        bodyText:
          'VAN-101: Credentials must be encrypted at rest. Sensitive data must be redacted before logging.',
      }),
    });

    const security = res.breakdown?.find((item) => item.category === 'Security hygiene');
    assert.equal(security?.assessment, 'FAIL');
    assert.match(security?.explanation ?? '', /encryption/i);
    assert.equal(res.findings.some((finding) => finding.id.endsWith('-security-gap')), true);
  });

  it('does not assess provider credential prerequisites as security requirements', () => {
    const descriptions = [
      'Payment gateway API credentials are required from the external provider.',
      'Sandbox access is required before integration can begin.',
    ];

    for (const description of descriptions) {
      const res = analyzeIssueReadiness({
        issue: makeIssue({
          summary: 'Integrate payment provider',
          description,
          labels: [],
        }),
        specification: makeSpec({ bodyText: 'VAN-101 covers general API behavior.' }),
      });

      assert.equal(
        res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
        'NOT_ASSESSED',
        description
      );
    }
  });

  it('assesses explicit protective controls including encryption, redaction, and log prevention', () => {
    const descriptions = [
      'Credentials are encrypted at rest.',
      'Passwords are never logged.',
      'Sensitive data must be redacted before logging.',
      'Access control must be enforced for administrative endpoints.',
      'Credentials are stored securely.',
    ];

    for (const description of descriptions) {
      const res = analyzeIssueReadiness({
        issue: makeIssue({
          summary: 'Document API security controls',
          description,
          labels: [],
        }),
        specification: makeSpec({ bodyText: 'VAN-101 covers general API behavior.' }),
      });

      assert.equal(
        res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
        'PASS',
        description
      );
      assert.match(
        res.breakdown?.find((item) => item.category === 'Security hygiene')?.explanation ?? '',
        /implementation is not verified/i
      );
    }
  });

  it('keeps SCRUM-8 security advisory independent from documented security controls', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        key: 'SCRUM-8',
        summary: 'Fix sensitive data exposure in API logs',
        description:
          'API logs currently contain sensitive user information. Sensitive information must be redacted before logging. Verify that passwords, access tokens and personal information are not written to application logs.',
        labels: [],
      }),
      specification: makeSpec({ bodyText: 'SCRUM-8 covers general API behavior.' }),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
      'PASS'
    );
    assert.equal(res.advisories.length, 1);
    assert.equal(res.advisories[0].code, 'SECURITY_REVIEW_REQUIRED');
    assert.ok(
      res.advisories[0].evidence.some((item) =>
        item.excerpt?.includes('sensitive data exposure')
      )
    );
    assert.match(res.advisories[0].description, /does not confirm a vulnerability/i);
    assert.match(
      res.breakdown?.find((item) => item.category === 'Security hygiene')?.explanation ?? '',
      /implementation is not verified/i
    );
  });

  it('does not pass or fail security hygiene for negated control statements', () => {
    const cases = [
      {
        description: 'Credentials are not encrypted at rest.',
        specText: 'VAN-101 covers general API behavior.',
      },
      {
        description: null,
        specText: 'VAN-101: Credentials are not encrypted at rest.',
      },
      {
        description: 'OAuth is not required for this issue.',
        specText: 'VAN-101 covers general API behavior.',
      },
      {
        description: 'No access control is enforced for this endpoint.',
        specText: 'VAN-101 covers general API behavior.',
      },
    ];

    for (const testCase of cases) {
      const res = analyzeIssueReadiness({
        issue: makeIssue({
          summary: 'Update API integration',
          description: testCase.description,
          labels: [],
        }),
        specification: makeSpec({ bodyText: testCase.specText }),
      });

      assert.equal(
        res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
        'NOT_ASSESSED',
        testCase.description ?? testCase.specText
      );
      assert.equal(res.findings.some((finding) => finding.id.endsWith('-security-gap')), false);
    }
  });

  it('does not create a security advisory for an ordinary issue', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Improve board loading performance',
        description: 'Reduce the time required to render the project board.',
        labels: [],
      }),
      specification: makeSpec({ bodyText: 'VAN-101 covers general UI behavior.' }),
    });

    assert.equal(res.advisories.length, 0);
    assert.equal(
      res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
      'NOT_ASSESSED'
    );
  });

  it('does not fail security hygiene for negated or non-requirement mentions', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Improve board loading',
        description:
          'Existing service logs contain credentials. OAuth is not required for this issue. The report must mention authentication as background.',
        labels: [],
      }),
      specification: makeSpec({
        bodyText: 'VAN-101: No security requirements apply to this issue.',
      }),
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
      'NOT_ASSESSED'
    );
    assert.equal(res.findings.some((finding) => finding.id.endsWith('-security-gap')), false);
  });

  it('keeps security hygiene NOT_ASSESSED when requirement evidence is missing', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        summary: 'Update board labels',
        description: null,
        labels: [],
      }),
      specification: null,
    });

    assert.equal(
      res.breakdown?.find((item) => item.category === 'Security hygiene')?.assessment,
      'NOT_ASSESSED'
    );
  });

  it('returns null score and INSUFFICIENT_DATA when specification is missing or empty', () => {
    const missing = analyzeIssueReadiness({
      issue: makeIssue(),
      specification: null,
      analyzedAt: '2026-12-19T18:00:00.000Z',
    });
    assert.equal(missing.score, null);
    assert.equal(missing.classification, 'UNKNOWN');
    assert.equal(missing.status, 'INSUFFICIENT_DATA');

    const emptyBody = analyzeIssueReadiness({
      issue: makeIssue(),
      specification: makeSpec({ bodyText: '   ' }),
      analyzedAt: '2026-12-19T18:00:00.000Z',
    });
    assert.equal(emptyBody.score, null);
    assert.equal(emptyBody.classification, 'UNKNOWN');
    assert.equal(emptyBody.status, 'INSUFFICIENT_DATA');
  });

  it('prevents READY classification when an unresolved blocker exists', () => {
    const res = analyzeIssueReadiness({
      issue: makeIssue({
        issueLinks: [
          {
            id: 'blk-1',
            relation: 'inward',
            type: 'is blocked by',
            linkedIssueKey: 'VAN-99',
            linkedIssueSummary: 'Identity provider setup',
            linkedIssueStatus: 'In Progress',
          },
        ],
      }),
      specification: makeSpec(),
      analyzedAt: '2026-12-19T18:00:00.000Z',
    });

    assert.equal(res.score, 85);
    assert.equal(res.classification, 'NEEDS_ATTENTION');
    assert.equal(res.findings.some((f) => f.severity === 'CRITICAL'), true);
    assert.equal(
      res.breakdown?.find((item) => item.category === 'Dependency and implementation hygiene')
        ?.assessment,
      'FAIL'
    );
  });

  it('normalizes the VSL-3 inward blocker and does not treat VSL-5 outward link as blocked', () => {
    const vsl3 = normalizeJiraIssue(
      {
        key: 'VSL-3',
        fields: {
          summary: 'Integrate the external payment gateway',
          description: 'Integrate the external payment gateway.',
          parent: null,
          issuelinks: [
            {
              id: 'fixture-link',
              type: {
                name: 'Blocks',
                inward: 'is blocked by',
                outward: 'blocks',
              },
              inwardIssue: {
                key: 'VSL-5',
                fields: { status: { name: 'To Do' } },
              },
            },
          ],
        },
      },
      'VSL-3'
    );
    const vsl5 = normalizeJiraIssue(
      {
        key: 'VSL-5',
        fields: {
          summary: 'Payment provider dependency',
          description: 'Payment provider dependency.',
          parent: null,
          issuelinks: [
            {
              id: 'fixture-link',
              type: {
                name: 'Blocks',
                inward: 'is blocked by',
                outward: 'blocks',
              },
              outwardIssue: { key: 'VSL-3' },
            },
          ],
        },
      },
      'VSL-5'
    );

    assert.deepEqual(vsl3.issueLinks, [
      {
        id: 'fixture-link',
        relation: 'inward',
        type: 'is blocked by',
        linkedIssueKey: 'VSL-5',
        linkedIssueSummary: null,
        linkedIssueStatus: 'To Do',
      },
    ]);
    assert.deepEqual(vsl5.issueLinks, [
      {
        id: 'fixture-link',
        relation: 'outward',
        type: 'blocks',
        linkedIssueKey: 'VSL-3',
        linkedIssueSummary: null,
        linkedIssueStatus: null,
      },
    ]);

    const vsl3Result = analyzeIssueReadiness({
      issue: vsl3,
      specification: makeSpec(),
    });
    const vsl5Result = analyzeIssueReadiness({
      issue: vsl5,
      specification: makeSpec(),
    });

    assert.equal(
      vsl3Result.breakdown?.find(
        (item) => item.category === 'Dependency and implementation hygiene'
      )?.assessment,
      'FAIL'
    );
    assert.equal(vsl3Result.findings.some((finding) => finding.id === 'VSL-3-blocker'), true);
    assert.equal(
      vsl5Result.breakdown?.find(
        (item) => item.category === 'Dependency and implementation hygiene'
      )?.assessment,
      'NOT_ASSESSED'
    );
    assert.equal(vsl5Result.findings.some((finding) => finding.id === 'VSL-5-blocker'), false);
  });
});
