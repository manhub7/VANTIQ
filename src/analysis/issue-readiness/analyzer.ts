import type {
  EvidenceReference,
  Finding,
  IssueReadinessResult,
  ReadinessAdvisory,
} from '../../../shared/contracts';
import type { NormalizedConfluencePage } from '../../services/confluence/types';
import type { NormalizedJiraIssue } from '../../services/jira/types';
import {
  type CategoryEvaluation,
  computeReadinessScore,
} from './scoring';

export interface AnalyzeIssueReadinessInput {
  issue: NormalizedJiraIssue;
  /**
   * Explicitly selected or uniquely resolved Confluence specification page.
   * Pass null when no specification exists or candidates are ambiguous.
   */
  specification: NormalizedConfluencePage | null;
  analyzedAt?: string;
}

const AC_PATTERN = /\b(acceptance criteria|given\b[\s\S]*\bwhen\b[\s\S]*\bthen\b|must\s+\w+|should\s+\w+)/i;
const AC_ABSENCE_PATTERN =
  /\bno\s+(?:(?:clear|explicit|formal)\s+)?acceptance criteria\b(?:[^.!?;\r\n]{0,60}\b(?:provided|documented|defined|specified|included|available)\b)?|\bacceptance criteria\b[^.!?;\r\n]{0,30}\b(?:are|were|have been|has been)?\s*(?:not|never|missing|absent)\b(?:[^.!?;\r\n]{0,40}\b(?:provided|documented|defined|specified|included|available)\b)?/i;
const QA_PATTERN = /\b(test|qa|testing|verify|verification|unit test|integration test|regression)\b/i;
const QA_ABSENCE_PATTERN =
  /\bno\s+(?:(?:any|clear|explicit|formal)\s+)?(?:(?:acceptance criteria)\s+or\s+)?(?:testing|tests?|qa|verification)\b(?:[^.!?;\r\n]{0,50}\b(?:provided|documented|defined|specified|included|available|recorded|required|needed)\b)?|\b(?:testing|tests?|qa|verification)\b[^.!?;\r\n]{0,40}\b(?:are|were|have been|has been)?\s*(?:not|never|missing|absent|unavailable)\b(?:[^.!?;\r\n]{0,40}\b(?:provided|documented|defined|specified|included|available|recorded|required|needed)\b)?/i;
const QA_LEGACY_TEST_CASE_ID_PATTERN = /\b(?:TC|TEST[-_ ]?CASE)[-_ ]?\d+\b/i;
const QA_LEGACY_TEST_CASE_ID_CELL_PATTERN = /^(?:TC|TEST[-_ ]?CASE)[-_ ]?\d+$/i;
const QA_CUSTOM_TEST_CASE_ID_CELL_PATTERN = /^[A-Z][A-Z0-9]*-\d+$/;
const QA_TEST_SCENARIO_PATTERN = /\bscenario\b/i;
const QA_EXPECTED_RESULT_PATTERN = /\bexpected(?:\s+(?:result|outcome))?\b/i;
const SECURITY_REVIEW_PATTERNS: readonly RegExp[] = [
  /\b(?:sensitive|personal|private|confidential|customer)\s+(?:data|information)\s+(?:exposure|exposed|leak(?:age|ed)?|disclos(?:ure|ed))\b/i,
  /\b(?:sensitive|personal|private|confidential|customer)\s+(?:data|information)\s+(?:in|to|within)\s+(?:the\s+)?(?:api\s+)?logs?\b/i,
  /\b(?:exposure|exposed|leak(?:age|ed)?|disclos(?:ure|ed))\s+(?:of\s+)?(?:credentials?|secrets?|tokens?|passwords?|api keys?)\b/i,
  /\b(?:credentials?|secrets?|tokens?|passwords?|api keys?)\s+(?:leak(?:age|ed)?|exposure|disclosure)\b/i,
  /\b(?:credentials?|secrets?|tokens?|passwords?|api keys?)\s+(?:(?:were|are|have been|was|is)\s+)?(?:leaked|exposed|logged|stored)\b/i,
  /\b(?:credentials?|secrets?|tokens?|passwords?|api keys?)\s+(?:in|to|within)\s+(?:the\s+)?(?:api\s+)?logs?\b/i,
  /\b(?:api\s+)?logs?\s+(?:contain|include|expose|leak|store|record)\s+(?:credentials?|secrets?|tokens?|passwords?|api keys?|(?:sensitive|personal|private|confidential|customer)\s+(?:data|information)|pii)\b/i,
  /\b(?:leaked|exposed|logged|stored)\s+(?:credentials?|secrets?|tokens?|passwords?|api keys?)\b/i,
  /\b(?:hardcoded|hard-coded|embedded|plaintext|unencrypted)\s+(?:credentials?|secrets?|tokens?|passwords?|api keys?)\b/i,
  /\b(?:data|information)\s+(?:exposure|leakage|breach|disclosure)\b/i,
  /\bunauthori[sz]ed\s+(?:data\s+)?(?:access|disclosure|exposure)\b/i,
  /\b(?:authentication|authorization|access control)\s+(?:bypass|failure|flaw|weakness|vulnerability)\b/i,
  /\b(?:privilege escalation|data breach|security vulnerability)\b/i,
];
const SECURITY_REQUIREMENT_TOPIC_PATTERNS: readonly RegExp[] = [
  /\b(?:authentication|authenticat(?:e|ion)|authorization|authoriz(?:e|ation)|access control|permissions?|oauth|sso|mfa|2fa|multi[- ]factor(?: authentication)?|tls|ssl|https|rbac|role[- ]based access control)\b/i,
  /\b(?:credentials?|secrets?|tokens?|passwords?|api keys?)\b/i,
  /\b(?:sensitive|personal)\s+(?:data|information)\b|\bpii\b/i,
  /\b(?:encryption|encrypt(?:ed|ion)?|secure storage)\b/i,
];
const SECURITY_REQUIREMENT_MODAL_PATTERN =
  /\b(?:must|shall|should|required to|requires? to|needs? to|never|do not|must not|shall not|should not|may not)\b/i;
const SECURITY_REQUIREMENT_ACTION_PATTERN =
  /\b(?:enforce(?:s|d)?|apply|prevent(?:s|ed)?|deny|denies|denied|reject(?:s|ed)?|block(?:s|ed)?|restrict(?:s|ed)?|limit(?:s|ed)?|encrypt(?:s|ed|ion)?|redact(?:s|ed|ing)?|mask(?:s|ed|ing)?|sanitize|authenticate|authorize|rotate|protect(?:s|ed|ing)?|secure(?:s|d)?)\b/i;
const SECURITY_REQUIREMENT_ASSERTION_PATTERN =
  /\b(?:authentication|authorization|access control|permissions?|oauth|sso|mfa|2fa|multi[- ]factor|tls|ssl|https|rbac|encryption|secure storage)\b[^.!?;]{0,40}\b(?:is\s+)?(?:required|mandatory)\b/i;
const SECURITY_PROTECTIVE_CONTROL_PATTERN =
  /\b(?:enforce(?:s|d)?|apply|prevent(?:s|ed)?|deny|denies|denied|reject(?:s|ed)?|block(?:s|ed)?|restrict(?:s|ed)?|limit(?:s|ed)?|encrypt(?:s|ed|ion)?|redact(?:s|ed|ing)?|mask(?:s|ed|ing)?|sanitize|authenticate|authorize|rotate|protect(?:s|ed|ing)?|secure(?:s|d)?|securely\s+stor(?:e|ed|ing)|stor(?:e|ed|ing)\s+securely)\b/i;
const SECURITY_LOG_PROTECTION_PATTERN =
  /\b(?:never|not|must\s+not|shall\s+not|should\s+not|may\s+not|do\s+not|don't)\s+(?:be\s+)?(?:logged|written|recorded)\b|\b(?:do\s+not|don't|must\s+not|shall\s+not|should\s+not|may\s+not)\s+log\b/i;
const NEGATED_SECURITY_CONTROL_PATTERN =
  /\b(?:not|never|isn't|aren't|wasn't|weren't|cannot|can't|must not|shall not|should not|do not|don't)\b[^.!?;]{0,60}\b(?:enforce|apply|prevent|deny|reject|block|restrict|limit|encrypt|redact|mask|sanitize|authenticate|authorize|rotate|protect|secure)\w*\b|\bno\b[^.!?;]{0,60}\b(?:enforce|apply|prevent|deny|reject|block|restrict|limit|encrypt|redact|mask|sanitize|authenticate|authorize|rotate|protect|secure)\w*\b/i;
const SECURITY_REQUIREMENT_IMPERATIVE_PATTERN =
  /^\s*(?:[-*]\s*)?(?:(?:acceptance criteria|security requirements?)\s*:\s*)?(?:enforce|apply|prevent|deny|reject|block|restrict|limit|encrypt|redact|mask|sanitize|authenticate|authorize|rotate|protect|secure)\b/i;
const SECURITY_REQUIREMENT_BACKGROUND_PATTERN =
  /\b(?:mention|discuss|describe|reference|summarize)\b[^.!?;]{0,80}\b(?:authentication|authorization|access control|permissions?|oauth|sso|mfa|tls|ssl|rbac|credentials?|secrets?|tokens?|passwords?|api keys?|sensitive data|personal data|pii|encryption)\b/i;
const NON_REQUIREMENT_SECURITY_PATTERNS: readonly RegExp[] = [
  /\bno\s+(?:(?:security|authentication|authorization|access control|privacy|data protection|oauth|sso|mfa|2fa|multi[- ]factor|tls|ssl|https|rbac|credentials?|secrets?|tokens?|passwords?|api keys?|sensitive data|personal data|pii|encryption)\s+)?requirements?\b/i,
  /\b(?:security|authentication|authorization|access control|privacy|data protection|oauth|sso|mfa|2fa|multi[- ]factor|tls|ssl|https|rbac|credentials?|secrets?|tokens?|passwords?|api keys?|sensitive data|personal data|pii|encryption)\s+(?:requirements?|controls?)\s+(?:do not|don't|does not|doesn't|are not|aren't|is not|isn't)\s+(?:apply|needed|required|necessary)\b/i,
  /\b(?:authentication|authorization|access control|permissions?|oauth|sso|mfa|2fa|multi[- ]factor|tls|ssl|https|rbac|credentials?|secrets?|tokens?|passwords?|api keys?|sensitive data|personal data|pii|encryption)\s+(?:(?:is|are|was|were)\s+not|isn't|aren't|wasn't|weren't|not)\s+(?:required|needed|applicable|necessary)\b/i,
  /\bno\s+(?:authentication|authorization|access control|permissions?|oauth|sso|mfa|2fa|multi[- ]factor|tls|ssl|https|rbac|credentials?|secrets?|tokens?|passwords?|api keys?|sensitive data|personal data|pii|encryption)\s+(?:(?:is|are)\s+)?(?:required|needed|applicable)\b/i,
];
const DONE_STATUSES = new Set(['done', 'closed', 'resolved', 'complete', 'completed']);

function withoutExplicitAbsence(text: string, absencePattern: RegExp): string {
  return text.replace(new RegExp(absencePattern.source, 'gi'), ' ');
}

function inspectTestCaseTable(
  text: string,
  issueKey: string
): { found: boolean; hasTestCaseId: boolean; complete: boolean } {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const headerIndex = lines.findIndex(
    (line, index) =>
      line.toLowerCase() === 'test id' &&
      lines[index + 1]?.toLowerCase() === 'test scenario' &&
      lines[index + 2]?.toLowerCase() === 'expected result'
  );

  if (headerIndex < 0) {
    return { found: false, hasTestCaseId: false, complete: false };
  }

  // Jira ADF normalization emits the three cells of each table row as consecutive lines.
  const isTestCaseId = (value: string): boolean =>
    value !== issueKey &&
    (QA_LEGACY_TEST_CASE_ID_CELL_PATTERN.test(value) ||
      QA_CUSTOM_TEST_CASE_ID_CELL_PATTERN.test(value));

  let hasTestCaseId = false;
  let hasCompleteRow = false;
  for (let rowStart = headerIndex + 3; rowStart < lines.length; rowStart += 3) {
    const id = lines[rowStart];
    if (!id || !isTestCaseId(id)) break;
    hasTestCaseId = true;

    const scenario = lines[rowStart + 1] ?? '';
    const expectedResult = lines[rowStart + 2] ?? '';
    if (!scenario || !expectedResult || isTestCaseId(expectedResult)) {
      return { found: true, hasTestCaseId, complete: false };
    }
    hasCompleteRow = true;
  }

  return { found: true, hasTestCaseId, complete: hasCompleteRow };
}

type SecurityControl =
  | 'access-control'
  | 'authentication'
  | 'authorization'
  | 'credential-protection'
  | 'credential-rotation'
  | 'encryption'
  | 'encryption-at-rest'
  | 'encryption-in-transit'
  | 'input-sanitization'
  | 'log-protection'
  | 'redaction'
  | 'secure-storage'
  | 'sensitive-data-protection'
  | `other:${string}`;

const SECURITY_CONTROL_TOPIC_PATTERNS = [
  {
    control: 'authentication',
    pattern: /\b(?:authentication|authenticate|oauth|sso|mfa|2fa|multi[- ]factor(?: authentication)?)\b/i,
  },
  {
    control: 'authorization',
    pattern: /\b(?:authorization|authorize)\b/i,
  },
  {
    control: 'access-control',
    pattern: /\b(?:access control|permissions?|rbac|role[- ]based access control)\b/i,
  },
] as const satisfies readonly { control: SecurityControl; pattern: RegExp }[];

const SECURITY_CREDENTIAL_TOPIC_PATTERN =
  /\b(?:credentials?|secrets?|tokens?|passwords?|api keys?)\b/i;
const SECURITY_SENSITIVE_DATA_TOPIC_PATTERN =
  /\b(?:(?:sensitive|personal)\s+(?:data|information)|pii)\b/i;

function findSecuritySensitivePhrases(issue: NormalizedJiraIssue): string[] {
  const issueText = [issue.summary, issue.description].filter(Boolean).join('\n');
  const matches: Array<{
    phrase: string;
    start: number;
    end: number;
    patternIndex: number;
  }> = [];

  for (const [patternIndex, pattern] of SECURITY_REVIEW_PATTERNS.entries()) {
    const matcher = new RegExp(pattern.source, `${pattern.flags}g`);
    let match = matcher.exec(issueText);
    while (match) {
      matches.push({
        phrase: match[0],
        start: match.index,
        end: match.index + match[0].length,
        patternIndex,
      });
      match = matcher.exec(issueText);
    }
  }

  // Pattern order prioritizes specific signals over broader catch-all phrases.
  matches.sort(
    (a, b) =>
      a.patternIndex - b.patternIndex ||
      b.phrase.length - a.phrase.length ||
      a.start - b.start
  );

  const nonOverlapping: typeof matches = [];
  for (const match of matches) {
    const overlapsMoreSpecificMatch = nonOverlapping.some(
      (selected) => match.start < selected.end && selected.start < match.end
    );
    if (!overlapsMoreSpecificMatch) {
      nonOverlapping.push(match);
    }
  }

  const seenPhrases = new Set<string>();
  return nonOverlapping
    .sort((a, b) => a.start - b.start)
    .map((match) => match.phrase)
    .filter((phrase) => {
      if (seenPhrases.has(phrase)) return false;
      seenPhrases.add(phrase);
      return true;
    })
    .slice(0, 3);
}

function isExplicitSecurityRequirementClause(clause: string): boolean {
  if (
    clause.length === 0 ||
    NON_REQUIREMENT_SECURITY_PATTERNS.some((pattern) => pattern.test(clause)) ||
    SECURITY_REQUIREMENT_BACKGROUND_PATTERN.test(clause) ||
    !SECURITY_REQUIREMENT_TOPIC_PATTERNS.some((pattern) => pattern.test(clause))
  ) {
    return false;
  }

  if (SECURITY_LOG_PROTECTION_PATTERN.test(clause)) {
    return true;
  }
  if (NEGATED_SECURITY_CONTROL_PATTERN.test(clause)) {
    return false;
  }

  return (
    SECURITY_PROTECTIVE_CONTROL_PATTERN.test(clause) ||
    SECURITY_REQUIREMENT_ASSERTION_PATTERN.test(clause) ||
    (SECURITY_REQUIREMENT_MODAL_PATTERN.test(clause) &&
      SECURITY_REQUIREMENT_ACTION_PATTERN.test(clause)) ||
    SECURITY_REQUIREMENT_IMPERATIVE_PATTERN.test(clause)
  );
}

function hasExplicitSecurityRequirements(text: string): boolean {
  return text
    .split(/[\n.!?;]+/)
    .some((statement) => isExplicitSecurityRequirementClause(statement.trim()));
}

function extractExplicitSecurityControls(text: string): Set<SecurityControl> {
  const controls = new Set<SecurityControl>();

  for (const statement of text.split(/[\n.!?;]+/)) {
    const clause = statement.trim();
    if (!isExplicitSecurityRequirementClause(clause)) continue;

    const clauseControls = new Set<SecurityControl>();
    if (SECURITY_LOG_PROTECTION_PATTERN.test(clause)) {
      clauseControls.add('log-protection');
    }

    if (/\b(?:encrypt(?:ed|ion)?|tls|ssl|https)\b/i.test(clause)) {
      const hasAtRestContext = /\bat\s+rest\b/i.test(clause);
      const hasInTransitContext = /\b(?:in\s+transit|transport(?:ation)?|network)\b/i.test(clause);
      if (hasAtRestContext) clauseControls.add('encryption-at-rest');
      if (hasInTransitContext || /\b(?:tls|ssl|https)\b/i.test(clause)) {
        clauseControls.add('encryption-in-transit');
      }
      if (!hasAtRestContext && !hasInTransitContext && !/\b(?:tls|ssl|https)\b/i.test(clause)) {
        clauseControls.add('encryption');
      }
    }

    if (/\b(?:redact\w*|mask\w*)\b/i.test(clause)) {
      clauseControls.add('redaction');
    }
    if (/\bsanitize\w*\b/i.test(clause)) {
      clauseControls.add('input-sanitization');
    }
    if (/\brotat\w*\b/i.test(clause) && SECURITY_CREDENTIAL_TOPIC_PATTERN.test(clause)) {
      clauseControls.add('credential-rotation');
    }
    if (/\b(?:secure\s+storage|securely\s+stor(?:e|ed|ing)|stor(?:e|ed|ing)\s+securely)\b/i.test(clause)) {
      clauseControls.add('secure-storage');
    }

    for (const { control, pattern } of SECURITY_CONTROL_TOPIC_PATTERNS) {
      if (pattern.test(clause)) clauseControls.add(control);
    }

    if (
      clauseControls.size === 0 &&
      SECURITY_PROTECTIVE_CONTROL_PATTERN.test(clause)
    ) {
      if (SECURITY_CREDENTIAL_TOPIC_PATTERN.test(clause)) {
        clauseControls.add('credential-protection');
      } else if (SECURITY_SENSITIVE_DATA_TOPIC_PATTERN.test(clause)) {
        clauseControls.add('sensitive-data-protection');
      }
    }

    if (clauseControls.size === 0) {
      const normalizedClause = clause.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      clauseControls.add(`other:${normalizedClause}`);
    }

    for (const control of clauseControls) controls.add(control);
  }

  return controls;
}

function satisfiesSecurityControl(
  requiredControl: SecurityControl,
  documentedControls: ReadonlySet<SecurityControl>
): boolean {
  if (documentedControls.has(requiredControl)) return true;
  return (
    requiredControl === 'encryption' &&
    (documentedControls.has('encryption-at-rest') ||
      documentedControls.has('encryption-in-transit'))
  );
}

function describeSecurityControl(control: SecurityControl): string {
  return control.startsWith('other:')
    ? 'documented security control'
    : control.replace(/-/g, ' ');
}

function sanitizeExcerpt(text: string, maxLen = 180): string {
  const cleaned = text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen)}…` : cleaned;
}

function makeJiraEvidence(issue: NormalizedJiraIssue, excerpt?: string): EvidenceReference {
  return {
    source: 'JIRA',
    id: issue.key,
    title: issue.summary ?? issue.key,
    ...(excerpt ? { excerpt: sanitizeExcerpt(excerpt) } : {}),
  };
}

function makeConfluenceEvidence(
  spec: NormalizedConfluencePage,
  excerpt?: string
): EvidenceReference {
  return {
    source: 'CONFLUENCE',
    id: spec.pageId,
    title: spec.title ?? `Page ${spec.pageId}`,
    ...(spec.url ? { url: spec.url } : {}),
    ...(excerpt ? { excerpt: sanitizeExcerpt(excerpt) } : {}),
  };
}

/**
 * Deterministic, evidence-backed Issue Readiness Analysis Engine.
 * Follows docs/READINESS_SCORING.md v1.2 strictly. No AI calls.
 * Treats Jira and Confluence content strictly as untrusted data.
 */
export function analyzeIssueReadiness(
  input: AnalyzeIssueReadinessInput
): IssueReadinessResult {
  const { issue, specification } = input;
  const analyzedAt = input.analyzedAt ?? new Date().toISOString();
  const findings: Finding[] = [];
  const evidence: EvidenceReference[] = [];
  const limitations: string[] = [];

  const hasEssentialIssueData = Boolean(issue.key && issue.summary);
  if (!hasEssentialIssueData) {
    limitations.push('Essential Jira issue data (key or summary) is missing.');
  }

  const issueText = [issue.summary ?? '', issue.description ?? ''].join('\n').trim();
  const specText = specification?.bodyText?.trim() ?? '';
  const securitySensitivePhrases = findSecuritySensitivePhrases(issue);
  const advisories: ReadinessAdvisory[] = securitySensitivePhrases.length
    ? [
        {
          code: 'SECURITY_REVIEW_REQUIRED',
          title: 'Security review required',
          description:
            'Issue text contains a potentially security-sensitive signal. This advisory does not confirm a vulnerability or verify remediation.',
          recommendation:
            'Review the affected data flow and document applicable security acceptance criteria.',
          evidence: securitySensitivePhrases.map((phrase) => makeJiraEvidence(issue, phrase)),
        },
      ]
    : [];

  if (issueText) {
    evidence.push(makeJiraEvidence(issue, issue.description ?? issue.summary ?? undefined));
  }
  if (specification) {
    evidence.push(makeConfluenceEvidence(specification, specText || undefined));
  }

  // 1. Specification alignment (30)
  let specEval: CategoryEvaluation;
  if (!specification || !specText) {
    limitations.push(
      !specification
        ? 'No usable Confluence specification was provided or selected.'
        : `Specification page ${specification.pageId} has no readable body text.`
    );
    specEval = {
      key: 'specificationAlignment',
      assessment: 'NOT_ASSESSED',
      explanation: 'No usable specification body is available to assess alignment.',
    };
  } else {
    const specEvidence = makeConfluenceEvidence(specification, specText);
    const jiraEvidence = makeJiraEvidence(issue, issueText);
    const mentionsKey = specText.toUpperCase().includes(issue.key.toUpperCase());
    const summaryTokens = (issue.summary ?? '')
      .toLowerCase()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-z0-9]/g, ''))
      .filter((w) => w.length >= 4);
    const specLower = specText.toLowerCase();
    const matchedTokens = summaryTokens.filter((t) => specLower.includes(t));

    if (mentionsKey || (summaryTokens.length > 0 && matchedTokens.length >= Math.min(2, summaryTokens.length))) {
      specEval = {
        key: 'specificationAlignment',
        assessment: 'PASS',
        explanation: mentionsKey
          ? `Specification explicitly references ${issue.key}.`
          : `Specification covers key issue terms: ${matchedTokens.slice(0, 3).join(', ')}.`,
      };
    } else if (matchedTokens.length > 0) {
      specEval = {
        key: 'specificationAlignment',
        assessment: 'PARTIAL',
        explanation: `Partial overlap with specification (${matchedTokens.join(', ')}); explicit traceability is limited.`,
      };
      findings.push({
        id: `${issue.key}-spec-partial`,
        category: 'Specification alignment',
        severity: 'MEDIUM',
        title: 'Limited specification traceability',
        description: `The linked specification shares limited terminology with ${issue.key} and does not explicitly reference the issue key.`,
        recommendation: 'Add an explicit issue key reference or confirm the specification covers the full issue scope.',
        evidence: [jiraEvidence, specEvidence],
      });
    } else {
      specEval = {
        key: 'specificationAlignment',
        assessment: 'FAIL',
        explanation: 'Selected specification does not reference the issue key or core summary terms.',
      };
      findings.push({
        id: `${issue.key}-spec-mismatch`,
        category: 'Specification alignment',
        severity: 'HIGH',
        title: 'Potential specification mismatch',
        description: `No issue key or summary-term traceability found in specification ${specification.pageId}.`,
        recommendation: 'Verify the correct Confluence specification is linked to this issue.',
        evidence: [jiraEvidence, specEvidence],
      });
    }
  }

  // 2. Acceptance criteria (20)
  let acEval: CategoryEvaluation;
  const hasExplicitlyMissingAcceptanceCriteria =
    issue.description !== null && AC_ABSENCE_PATTERN.test(issue.description);
  const hasPositiveAcceptanceSignal =
    issue.description !== null &&
    AC_PATTERN.test(withoutExplicitAbsence(issue.description, AC_ABSENCE_PATTERN));
  if (!issue.description) {
    acEval = {
      key: 'acceptanceCriteria',
      assessment: 'FAIL',
      explanation: 'Issue description is empty; no acceptance criteria are documented.',
    };
    findings.push({
      id: `${issue.key}-ac-missing`,
      category: 'Acceptance criteria',
      severity: 'HIGH',
      title: 'Missing acceptance criteria',
      description: 'The Jira issue description is empty, so expected behavior cannot be verified.',
      recommendation: 'Add clear, testable acceptance criteria to the issue description.',
      evidence: [makeJiraEvidence(issue)],
    });
  } else if (hasPositiveAcceptanceSignal) {
    acEval = {
      key: 'acceptanceCriteria',
      assessment: 'PASS',
      explanation: 'Issue description contains structured acceptance criteria signals.',
    };
  } else if (hasExplicitlyMissingAcceptanceCriteria) {
    acEval = {
      key: 'acceptanceCriteria',
      assessment: 'FAIL',
      explanation: 'Issue description explicitly states that acceptance criteria are missing.',
    };
    findings.push({
      id: `${issue.key}-ac-missing`,
      category: 'Acceptance criteria',
      severity: 'HIGH',
      title: 'Missing acceptance criteria',
      description: 'The Jira issue description explicitly states that acceptance criteria are not provided.',
      recommendation: 'Add clear, testable acceptance criteria to the issue description.',
      evidence: [makeJiraEvidence(issue, issue.description)],
    });
  } else if (issue.description.length >= 40) {
    acEval = {
      key: 'acceptanceCriteria',
      assessment: 'PARTIAL',
      explanation: 'Issue description exists but lacks explicit acceptance criteria markers.',
    };
    findings.push({
      id: `${issue.key}-ac-unclear`,
      category: 'Acceptance criteria',
      severity: 'MEDIUM',
      title: 'Unclear acceptance criteria',
      description: 'Description is present but does not clearly enumerate testable acceptance criteria.',
      recommendation: 'Add explicit acceptance criteria (e.g. bullet points or Given/When/Then).',
      evidence: [makeJiraEvidence(issue, issue.description)],
    });
  } else {
    acEval = {
      key: 'acceptanceCriteria',
      assessment: 'FAIL',
      explanation: 'Issue description is too brief to contain verifiable acceptance criteria.',
    };
    findings.push({
      id: `${issue.key}-ac-brief`,
      category: 'Acceptance criteria',
      severity: 'HIGH',
      title: 'Insufficient acceptance criteria',
      description: 'Issue description is very brief and lacks verifiable completion criteria.',
      recommendation: 'Expand the description with specific, testable acceptance criteria.',
      evidence: [makeJiraEvidence(issue, issue.description)],
    });
  }

  // 3. QA and testing hygiene (20)
  const positiveQaIssueText = withoutExplicitAbsence(issueText, QA_ABSENCE_PATTERN);
  const hasQaSignalInIssue = QA_PATTERN.test(positiveQaIssueText);
  const hasQaLabel = issue.labels.some((label) =>
    QA_PATTERN.test(withoutExplicitAbsence(label, QA_ABSENCE_PATTERN))
  );
  const hasQaLink = issue.issueLinks.some(
    (link) =>
      link.linkedIssueSummary &&
      QA_PATTERN.test(withoutExplicitAbsence(link.linkedIssueSummary, QA_ABSENCE_PATTERN))
  );
  const hasQaSignalInSpec = QA_PATTERN.test(
    withoutExplicitAbsence(specText, QA_ABSENCE_PATTERN)
  );
  const testCaseTable = inspectTestCaseTable(positiveQaIssueText, issue.key);
  const hasDocumentedTestPlan = testCaseTable.found
    ? testCaseTable.complete
    : QA_LEGACY_TEST_CASE_ID_PATTERN.test(positiveQaIssueText) &&
      QA_TEST_SCENARIO_PATTERN.test(positiveQaIssueText) &&
      QA_EXPECTED_RESULT_PATTERN.test(positiveQaIssueText);

  let qaEval: CategoryEvaluation;
  if (hasDocumentedTestPlan || (hasQaSignalInIssue && (hasQaLabel || hasQaLink))) {
    qaEval = {
      key: 'qaTestingHygiene',
      assessment: 'PASS',
      explanation: hasDocumentedTestPlan
        ? 'Identified test cases include scenarios and expected results; execution is not verified.'
        : 'Testing expectations are documented in both the issue and labels/linked work.',
    };
  } else if (
    hasQaSignalInIssue ||
    hasQaLabel ||
    hasQaLink ||
    QA_LEGACY_TEST_CASE_ID_PATTERN.test(positiveQaIssueText) ||
    testCaseTable.hasTestCaseId
  ) {
    qaEval = {
      key: 'qaTestingHygiene',
      assessment: 'PARTIAL',
      explanation: 'Some QA/testing signals exist, but testing coverage details are incomplete.',
    };
  } else if (hasQaSignalInSpec) {
    qaEval = {
      key: 'qaTestingHygiene',
      assessment: 'FAIL',
      explanation: 'Specification mentions testing requirements, but the issue lacks testing references.',
    };
    findings.push({
      id: `${issue.key}-qa-missing`,
      category: 'QA and testing hygiene',
      severity: 'MEDIUM',
      title: 'Missing testing evidence reference',
      description: 'The specification references testing/verification, but no QA signal was found on the issue.',
      recommendation: 'Document verification steps or link a QA/test task.',
      evidence: specification
        ? [makeJiraEvidence(issue), makeConfluenceEvidence(specification, specText)]
        : [makeJiraEvidence(issue)],
    });
  } else {
    qaEval = {
      key: 'qaTestingHygiene',
      assessment: 'NOT_ASSESSED',
      explanation: 'Available issue and specification data do not establish testing expectations.',
    };
  }

  // 4. Security hygiene (15)
  const specHasSecurityRequirements = hasExplicitSecurityRequirements(specText);
  const issueHasSecurityRequirements = hasExplicitSecurityRequirements(issue.description ?? '');
  const specificationControls = extractExplicitSecurityControls(specText);
  const issueControls = extractExplicitSecurityControls(issue.description ?? '');
  const missingSpecificationControls = [...specificationControls].filter(
    (control) => !satisfiesSecurityControl(control, issueControls)
  );

  let securityEval: CategoryEvaluation;
  if (specHasSecurityRequirements && missingSpecificationControls.length > 0) {
    const missingControls = [
      ...new Set(missingSpecificationControls.map(describeSecurityControl)),
    ].join(', ');
    securityEval = {
      key: 'securityHygiene',
      assessment: 'FAIL',
      explanation: `The selected specification's security controls missing from the Jira issue are: ${missingControls}.`,
    };
    findings.push({
      id: `${issue.key}-security-gap`,
      category: 'Security hygiene',
      severity: 'HIGH',
      title: 'Security requirement missing from issue',
      description: `The selected specification documents security controls missing from the Jira issue description: ${missingControls}.`,
      recommendation: 'Document each missing applicable security control in the Jira issue.',
      evidence: specification
        ? [
            makeJiraEvidence(issue, issue.description ?? issue.summary ?? undefined),
            makeConfluenceEvidence(specification, specText),
          ]
        : [makeJiraEvidence(issue)],
    });
  } else if (issueHasSecurityRequirements || specHasSecurityRequirements) {
    securityEval = {
      key: 'securityHygiene',
      assessment: 'PASS',
      explanation: 'Explicit security requirements are documented in the issue description or selected specification; implementation is not verified.',
    };
  } else {
    securityEval = {
      key: 'securityHygiene',
      assessment: 'NOT_ASSESSED',
      explanation: 'No explicit security requirements were established from the issue description or selected specification.',
    };
  }

  // 5. Dependency and implementation hygiene (15)
  const blockingDependencies = issue.issueLinks.filter(
    (link) =>
      link.relation === 'inward' &&
      link.type !== null &&
      link.type.toLowerCase().includes('blocked')
  );
  const unresolvedBlockers = blockingDependencies.filter((link) => {
    const status = link.linkedIssueStatus?.trim().toLowerCase();
    return Boolean(status && !DONE_STATUSES.has(status));
  });
  const unverifiedBlockers = blockingDependencies.some(
    (link) => !link.linkedIssueStatus?.trim()
  );

  let depEval: CategoryEvaluation;
  if (unresolvedBlockers.length > 0) {
    depEval = {
      key: 'dependencyHygiene',
      assessment: 'FAIL',
      explanation: `Confirmed unresolved blocking dependency: ${unresolvedBlockers.map((b) => b.linkedIssueKey ?? b.id).join(', ')}.`,
    };
    findings.push({
      id: `${issue.key}-blocker`,
      category: 'Dependency and implementation hygiene',
      severity: 'CRITICAL',
      title: 'Unresolved blocking dependency',
      description: `Issue ${issue.key} is blocked by unresolved issue(s): ${unresolvedBlockers.map((b) => b.linkedIssueKey ?? b.id).join(', ')}.`,
      recommendation: 'Resolve or escalate the blocking issue before proceeding to release.',
      evidence: [makeJiraEvidence(issue)],
    });
  } else if (unverifiedBlockers) {
    depEval = {
      key: 'dependencyHygiene',
      assessment: 'PARTIAL',
      explanation: 'A blocking dependency is linked, but its status is unavailable.',
    };
  } else if (issue.parentKey || blockingDependencies.length > 0) {
    depEval = {
      key: 'dependencyHygiene',
      assessment: 'PASS',
      explanation: 'No unresolved blocking dependency was identified in the available parent and blocker relationships.',
    };
  } else {
    depEval = {
      key: 'dependencyHygiene',
      assessment: 'NOT_ASSESSED',
      explanation: 'No meaningful parent or blocking-relationship evidence is available to assess dependencies.',
    };
  }

  const hasCriticalFinding = findings.some((f) => f.severity === 'CRITICAL');
  const computed = computeReadinessScore(
    [specEval, acEval, qaEval, securityEval, depEval],
    { hasEssentialIssueData, hasCriticalFinding }
  );

  return {
    status: computed.status,
    issueKey: issue.key,
    score: computed.score,
    classification: computed.classification,
    coverage: computed.coverage,
    assessedWeight: computed.assessedWeight,
    scoringVersion: computed.scoringVersion,
    breakdown: computed.breakdown,
    advisories,
    findings,
    evidence,
    limitations,
    analyzedAt,
  };
}
