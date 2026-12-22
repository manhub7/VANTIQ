import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deriveDeliveryChartData } from '../static/main-custom-ui/src/jira-project-page/chart-data.ts';

describe('Delivery Radar chart data', () => {
  it('derives completion and incomplete assignment counts from delivery metrics', () => {
    assert.deepEqual(
      deriveDeliveryChartData({
        totalIssues: 8,
        completedIssues: 3,
        incompleteIssues: 5,
        completionRate: 38,
        unassignedCount: 2,
        blockedCount: 0,
        overdueCount: 0,
      }),
      {
        completion: {
          kind: 'ready',
          completed: 3,
          remaining: 5,
          total: 8,
          percentage: 38,
          completedShare: 37.5,
        },
        assignment: {
          kind: 'ready',
          assigned: 3,
          unassigned: 2,
          total: 5,
          assignedShare: 60,
          unassignedShare: 40,
        },
      }
    );
  });

  it('returns empty states for a zero-issue sprint without dividing by zero', () => {
    assert.deepEqual(
      deriveDeliveryChartData({
        totalIssues: 0,
        completedIssues: 0,
        incompleteIssues: 0,
        completionRate: null,
        unassignedCount: 0,
      }),
      {
        completion: { kind: 'empty' },
        assignment: { kind: 'empty' },
      }
    );
  });

  it('handles missing or inconsistent metrics without inventing chart values', () => {
    assert.deepEqual(deriveDeliveryChartData(null), {
      completion: { kind: 'unavailable' },
      assignment: { kind: 'unavailable' },
    });

    const invalid = deriveDeliveryChartData({
      totalIssues: 4,
      completedIssues: 3,
      incompleteIssues: 2,
      completionRate: 75,
      unassignedCount: 3,
    });
    assert.deepEqual(invalid, {
      completion: { kind: 'unavailable' },
      assignment: { kind: 'unavailable' },
    });
  });

  it('validates the charts independently when one metric group is invalid', () => {
    const result = deriveDeliveryChartData({
      totalIssues: 4,
      completedIssues: 2,
      incompleteIssues: 2,
      completionRate: 50,
      unassignedCount: 3,
    });

    assert.equal(result.completion.kind, 'ready');
    assert.deepEqual(result.assignment, { kind: 'unavailable' });
  });
});
