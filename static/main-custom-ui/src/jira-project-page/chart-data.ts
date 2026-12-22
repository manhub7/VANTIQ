interface MetricsRecord {
  [key: string]: unknown;
}

export type CompletionChartData =
  | {
      kind: 'ready';
      completed: number;
      remaining: number;
      total: number;
      percentage: number;
      completedShare: number;
    }
  | { kind: 'empty' | 'unavailable' };

export type AssignmentChartData =
  | {
      kind: 'ready';
      assigned: number;
      unassigned: number;
      total: number;
      assignedShare: number;
      unassignedShare: number;
    }
  | { kind: 'empty' | 'unavailable' };

export interface DeliveryChartData {
  completion: CompletionChartData;
  assignment: AssignmentChartData;
}

function asRecord(value: unknown): MetricsRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as MetricsRecord
    : null;
}

function readCount(record: MetricsRecord, key: string): number | null {
  const value = record[key];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

export function deriveDeliveryChartData(metrics: unknown): DeliveryChartData {
  const record = asRecord(metrics);
  if (!record) {
    return {
      completion: { kind: 'unavailable' },
      assignment: { kind: 'unavailable' },
    };
  }

  const completed = readCount(record, 'completedIssues');
  const remaining = readCount(record, 'incompleteIssues');
  const total = readCount(record, 'totalIssues');
  const unassigned = readCount(record, 'unassignedCount');

  let completion: CompletionChartData;
  const completionRate = record.completionRate;
  if (
    completed === null ||
    remaining === null ||
    total === null ||
    completed + remaining !== total
  ) {
    completion = { kind: 'unavailable' };
  } else if (total === 0) {
    completion = { kind: 'empty' };
  } else if (
    typeof completionRate !== 'number' ||
    !Number.isInteger(completionRate) ||
    completionRate < 0 ||
    completionRate > 100 ||
    completionRate !== Math.round((completed / total) * 100)
  ) {
    completion = { kind: 'unavailable' };
  } else {
    completion = {
      kind: 'ready',
      completed,
      remaining,
      total,
      percentage: completionRate,
      completedShare: (completed / total) * 100,
    };
  }

  let assignment: AssignmentChartData;
  if (remaining === null || unassigned === null || unassigned > remaining) {
    assignment = { kind: 'unavailable' };
  } else if (remaining === 0) {
    assignment = { kind: 'empty' };
  } else {
    const assigned = remaining - unassigned;
    assignment = {
      kind: 'ready',
      assigned,
      unassigned,
      total: remaining,
      assignedShare: (assigned / remaining) * 100,
      unassignedShare: (unassigned / remaining) * 100,
    };
  }

  return { completion, assignment };
}
