import type {
  DeliveryClassification,
  DeliveryHealthResult,
  DeliveryMetrics,
  DeliverySprintSummary,
  Finding,
} from '../../../shared/contracts';
import type {
  NormalizedSprint,
  NormalizedSprintIssue,
} from '../../services/jira/software';

export interface AnalyzeDeliveryHealthInput {
  projectKey: string;
  sprint: NormalizedSprint | null;
  issues: readonly NormalizedSprintIssue[];
  limitations?: string[];
  now?: Date;
}

const DONE_CATEGORY_KEYS = new Set(['done', 'complete']);
const DONE_STATUSES = new Set(['done', 'closed', 'resolved', 'complete', 'completed']);

function isCompletedIssue(issue: NormalizedSprintIssue): boolean {
  if (issue.statusCategory && DONE_CATEGORY_KEYS.has(issue.statusCategory.toLowerCase())) {
    return true;
  }
  return issue.status !== null && DONE_STATUSES.has(issue.status.toLowerCase());
}

function isValidDate(value: string | null): value is string {
  if (!value) return false;
  const ts = Date.parse(value);
  return Number.isFinite(ts);
}

function computeDaysRemaining(endDate: string | null, now: Date): number | null {
  if (!isValidDate(endDate)) return null;
  const diffMs = Date.parse(endDate) - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Deterministic Delivery Health analyzer (independent of IssueReadinessResult).
 * Follows docs/READINESS_SCORING.md §6.
 */
export function analyzeDeliveryHealth(
  input: AnalyzeDeliveryHealthInput
): DeliveryHealthResult {
  const now = input.now ?? new Date();
  const analyzedAt = now.toISOString();
  const limitations = [...(input.limitations ?? [])];
  const findings: Finding[] = [];

  if (!input.sprint) {
    limitations.push('No active sprint was found or selected for this project.');
    return {
      status: 'INSUFFICIENT_DATA',
      projectKey: input.projectKey,
      classification: 'UNKNOWN',
      sprint: null,
      metrics: null,
      findings,
      limitations,
      analyzedAt,
    };
  }

  const daysRemaining = computeDaysRemaining(input.sprint.endDate, now);
  const sprintSummary: DeliverySprintSummary = {
    sprintId: input.sprint.id,
    name: input.sprint.name,
    state: input.sprint.state,
    startDate: input.sprint.startDate,
    endDate: input.sprint.endDate,
    goal: input.sprint.goal,
    daysRemaining,
  };

  if (input.issues.length === 0) {
    limitations.push(`Active sprint "${input.sprint.name}" has no retrieved issues.`);
    return {
      status: 'INSUFFICIENT_DATA',
      projectKey: input.projectKey,
      classification: 'UNKNOWN',
      sprint: sprintSummary,
      metrics: {
        totalIssues: 0,
        completedIssues: 0,
        incompleteIssues: 0,
        completionRate: null,
        overdueCount: 0,
        unassignedCount: 0,
        blockedCount: 0,
      },
      findings,
      limitations,
      analyzedAt,
    };
  }

  let completedIssues = 0;
  let overdueCount = 0;
  let unassignedCount = 0;
  let blockedCount = 0;
  const blockedIssues: NormalizedSprintIssue[] = [];
  const overdueIssues: NormalizedSprintIssue[] = [];

  const nowDateMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  for (const issue of input.issues) {
    const done = isCompletedIssue(issue);
    if (done) {
      completedIssues += 1;
      continue;
    }

    if (!issue.assigneeName) {
      unassignedCount += 1;
    }

    if (issue.hasUnresolvedBlocker) {
      blockedCount += 1;
      blockedIssues.push(issue);
    }

    if (isValidDate(issue.dueDate) && Date.parse(issue.dueDate) < nowDateMs) {
      overdueCount += 1;
      overdueIssues.push(issue);
    }
  }

  const totalIssues = input.issues.length;
  const incompleteIssues = totalIssues - completedIssues;
  const completionRate = Math.round((completedIssues / totalIssues) * 100);

  const metrics: DeliveryMetrics = {
    totalIssues,
    completedIssues,
    incompleteIssues,
    completionRate,
    overdueCount,
    unassignedCount,
    blockedCount,
  };

  if (blockedCount > 0) {
    findings.push({
      id: `${input.projectKey}-sprint-${input.sprint.id}-blockers`,
      category: 'Blockers',
      severity: blockedCount >= 2 ? 'CRITICAL' : 'HIGH',
      title: `${blockedCount} blocked issue${blockedCount > 1 ? 's' : ''} in active sprint`,
      description: `Unresolved blocking dependencies affect: ${blockedIssues.map((i) => i.key).slice(0, 5).join(', ')}.`,
      recommendation: 'Resolve or escalate blocking dependencies to protect sprint delivery.',
      evidence: blockedIssues.slice(0, 5).map((i) => ({
        source: 'JIRA',
        id: i.key,
        title: i.summary ?? i.key,
      })),
    });
  }

  if (overdueCount > 0) {
    findings.push({
      id: `${input.projectKey}-sprint-${input.sprint.id}-overdue`,
      category: 'Schedule',
      severity: 'HIGH',
      title: `${overdueCount} overdue incomplete issue${overdueCount > 1 ? 's' : ''}`,
      description: `Past due date: ${overdueIssues.map((i) => i.key).slice(0, 5).join(', ')}.`,
      recommendation: 'Review due dates, reassign or re-scope overdue work.',
      evidence: overdueIssues.slice(0, 5).map((i) => ({
        source: 'JIRA',
        id: i.key,
        title: i.summary ?? i.key,
      })),
    });
  }

  if (unassignedCount > 0) {
    findings.push({
      id: `${input.projectKey}-sprint-${input.sprint.id}-unassigned`,
      category: 'Workload',
      severity: 'MEDIUM',
      title: `${unassignedCount} unassigned incomplete issue${unassignedCount > 1 ? 's' : ''}`,
      description: 'Incomplete sprint issues without an assignee may delay execution.',
      recommendation: 'Assign owners for active sprint work.',
      evidence: [],
    });
  }

  let classification: DeliveryClassification;
  if (blockedCount >= 2) {
    classification = 'NO_GO';
  } else if (
    blockedCount === 1 ||
    overdueCount > 0 ||
    (incompleteIssues > 0 && unassignedCount === incompleteIssues) ||
    (daysRemaining !== null && daysRemaining <= 2 && completionRate < 70)
  ) {
    classification = 'AT_RISK';
  } else {
    classification = 'GO';
  }

  return {
    status: limitations.length > 0 ? 'PARTIAL' : 'COMPLETE',
    projectKey: input.projectKey,
    classification,
    sprint: sprintSummary,
    metrics,
    findings,
    limitations,
    analyzedAt,
  };
}
