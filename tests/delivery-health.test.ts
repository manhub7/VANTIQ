import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyzeDeliveryHealth } from '../src/analysis/delivery-health/index.ts';
import {
  getActiveSprints,
  getProjectBoards,
  getSprintIssues,
  type NormalizedSprint,
  type NormalizedSprintIssue,
} from '../src/services/jira/software.ts';
import { AppError } from '../src/utils/errors.ts';

function makeSprint(overrides: Partial<NormalizedSprint> = {}): NormalizedSprint {
  return {
    id: '42',
    name: 'Sprint 42',
    state: 'active',
    startDate: '2026-12-10T00:00:00.000Z',
    endDate: '2026-12-24T00:00:00.000Z',
    goal: 'Ship auth v1',
    ...overrides,
  };
}

function makeSprintIssue(overrides: Partial<NormalizedSprintIssue> = {}): NormalizedSprintIssue {
  return {
    key: 'VAN-1',
    summary: 'Task',
    status: 'In Progress',
    statusCategory: 'indeterminate',
    priority: 'Medium',
    assigneeName: 'Alex',
    dueDate: '2026-12-23',
    hasUnresolvedBlocker: false,
    ...overrides,
  };
}

describe('Jira Software service', () => {
  it('validates project keys and normalizes boards', async () => {
    await assert.rejects(
      () =>
        getProjectBoards('123-bad', {
          requestJira: async () => ({ ok: true, status: 200, json: async () => ({ values: [] }) }),
        }),
      (err) => err instanceof AppError && err.code === 'VALIDATION_ERROR'
    );

    const boards = await getProjectBoards('van', {
      requestJira: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ values: [{ id: 7, name: 'VANTIQ Scrum', type: 'scrum' }] }),
      }),
    });
    assert.deepEqual(boards, [{ id: '7', name: 'VANTIQ Scrum', type: 'scrum' }]);
  });

  it('discovers simple (team-managed), scrum, multiple, and empty board responses without filtering by type', async () => {
    let capturedPath = '';
    const simpleBoards = await getProjectBoards('scrum', {
      requestJira: async (path) => {
        capturedPath = String(path.value);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            values: [
              { id: 1, name: 'My Scrum Space', type: 'simple' },
              { id: 2, name: 'Classic Board', type: 'scrum' },
            ],
          }),
        };
      },
    });
    assert.equal(capturedPath.includes('type=scrum'), false);
    assert.equal(simpleBoards.length, 2);
    assert.equal(simpleBoards[0].type, 'simple');
    assert.equal(simpleBoards[1].type, 'scrum');

    const emptyBoards = await getProjectBoards('scrum', {
      requestJira: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ values: [] }),
      }),
    });
    assert.deepEqual(emptyBoards, []);

    await assert.rejects(
      () =>
        getProjectBoards('scrum', {
          requestJira: async () => ({ ok: false, status: 403, json: async () => ({}) }),
        }),
      (err) => err instanceof AppError && err.code === 'PERMISSION_DENIED'
    );
  });

  it('retrieves active sprints and maps 403 errors', async () => {
    const sprints = await getActiveSprints('7', {
      requestJira: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ values: [{ id: 42, name: 'Sprint 42', state: 'active' }] }),
      }),
    });
    assert.equal(sprints[0].id, '42');

    await assert.rejects(
      () =>
        getActiveSprints('7', {
          requestJira: async () => ({ ok: false, status: 403, json: async () => ({}) }),
        }),
      (err) => err instanceof AppError && err.code === 'PERMISSION_DENIED'
    );
  });

  it('paginates enhanced sprint issues, deduplicates keys, and stops on repeated token', async () => {
    let call = 0;
    const issues = await getSprintIssues('42', {
      requestJira: async () => {
        call += 1;
        if (call === 1) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              nextPageToken: 'tok-1',
              issues: [
                { key: 'VAN-1', fields: { summary: 'A', status: { name: 'Done', statusCategory: { key: 'done' } } } },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            nextPageToken: 'tok-1',
            issues: [
              { key: 'VAN-1', fields: { summary: 'Dup' } },
              {
                key: 'VAN-2',
                fields: {
                  summary: 'Blocked task',
                  status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
                  issuelinks: [
                    { type: { inward: 'is blocked by' }, inwardIssue: { fields: { status: { name: 'To Do' } } } },
                  ],
                },
              },
            ],
          }),
        };
      },
    });

    assert.equal(call, 2);
    assert.equal(issues.length, 2);
    assert.equal(issues[1].hasUnresolvedBlocker, true);
  });
});

describe('analyzeDeliveryHealth', () => {
  const fixedNow = new Date('2026-12-19T12:00:00.000Z');

  it('returns UNKNOWN when sprint or issues are missing', () => {
    const noSprint = analyzeDeliveryHealth({
      projectKey: 'VAN',
      sprint: null,
      issues: [],
      now: fixedNow,
    });
    assert.equal(noSprint.classification, 'UNKNOWN');
    assert.equal(noSprint.status, 'INSUFFICIENT_DATA');

    const empty = analyzeDeliveryHealth({
      projectKey: 'VAN',
      sprint: makeSprint(),
      issues: [],
      now: fixedNow,
    });
    assert.equal(empty.classification, 'UNKNOWN');
    assert.equal(empty.metrics?.completionRate, null);
  });

  it('classifies healthy sprint as GO', () => {
    const res = analyzeDeliveryHealth({
      projectKey: 'VAN',
      sprint: makeSprint(),
      issues: [
        makeSprintIssue({ key: 'VAN-1', status: 'Done', statusCategory: 'done' }),
        makeSprintIssue({ key: 'VAN-2' }),
      ],
      now: fixedNow,
    });
    assert.equal(res.classification, 'GO');
    assert.equal(res.metrics?.completionRate, 50);
    assert.equal(res.metrics?.overdueCount, 0);
    assert.equal(res.metrics?.blockedCount, 0);
  });

  it('classifies all remaining work unassigned as AT_RISK', () => {
    const res = analyzeDeliveryHealth({
      projectKey: 'VAN',
      sprint: makeSprint(),
      issues: [
        makeSprintIssue({
          key: 'VAN-1',
          status: 'Done',
          statusCategory: 'done',
          assigneeName: null,
        }),
        makeSprintIssue({ key: 'VAN-2', assigneeName: null }),
        makeSprintIssue({ key: 'VAN-3', assigneeName: null }),
        makeSprintIssue({ key: 'VAN-4', assigneeName: null }),
      ],
      now: fixedNow,
    });

    assert.equal(res.metrics?.incompleteIssues, 3);
    assert.equal(res.metrics?.unassignedCount, 3);
    assert.equal(res.classification, 'AT_RISK');
  });

  it('does not escalate when only some remaining work is unassigned', () => {
    const res = analyzeDeliveryHealth({
      projectKey: 'VAN',
      sprint: makeSprint(),
      issues: [
        makeSprintIssue({
          key: 'VAN-1',
          status: 'Done',
          statusCategory: 'done',
        }),
        makeSprintIssue({ key: 'VAN-2', assigneeName: null }),
        makeSprintIssue({ key: 'VAN-3' }),
        makeSprintIssue({ key: 'VAN-4' }),
      ],
      now: fixedNow,
    });

    assert.equal(res.metrics?.incompleteIssues, 3);
    assert.equal(res.metrics?.unassignedCount, 1);
    assert.equal(res.classification, 'GO');
  });

  it('does not escalate workload when no incomplete issues remain', () => {
    const res = analyzeDeliveryHealth({
      projectKey: 'VAN',
      sprint: makeSprint(),
      issues: [
        makeSprintIssue({
          key: 'VAN-1',
          status: 'Done',
          statusCategory: 'done',
          assigneeName: null,
        }),
        makeSprintIssue({
          key: 'VAN-2',
          status: 'Done',
          statusCategory: 'done',
          assigneeName: null,
        }),
      ],
      now: fixedNow,
    });

    assert.equal(res.metrics?.incompleteIssues, 0);
    assert.equal(res.metrics?.unassignedCount, 0);
    assert.equal(res.findings.some((finding) => finding.category === 'Workload'), false);
    assert.equal(res.classification, 'GO');
  });

  it('classifies overdue work and one blocker as AT_RISK, and 2+ blockers as NO_GO', () => {
    const overdue = analyzeDeliveryHealth({
      projectKey: 'VAN',
      sprint: makeSprint(),
      issues: [
        makeSprintIssue({ key: 'VAN-1', dueDate: '2026-12-01' }),
        makeSprintIssue({ key: 'VAN-2' }),
      ],
      now: fixedNow,
    });
    assert.equal(overdue.classification, 'AT_RISK');
    assert.equal(overdue.metrics?.overdueCount, 1);
    assert.equal(overdue.metrics?.blockedCount, 0);

    const oneBlocker = analyzeDeliveryHealth({
      projectKey: 'VAN',
      sprint: makeSprint(),
      issues: [
        makeSprintIssue({ key: 'VAN-1' }),
        makeSprintIssue({ key: 'VAN-2', hasUnresolvedBlocker: true }),
      ],
      now: fixedNow,
    });
    assert.equal(oneBlocker.classification, 'AT_RISK');
    assert.equal(oneBlocker.metrics?.overdueCount, 0);
    assert.equal(oneBlocker.metrics?.blockedCount, 1);

    const noGo = analyzeDeliveryHealth({
      projectKey: 'VAN',
      sprint: makeSprint(),
      issues: [
        makeSprintIssue({ key: 'VAN-1', hasUnresolvedBlocker: true, assigneeName: null }),
        makeSprintIssue({ key: 'VAN-2', hasUnresolvedBlocker: true, assigneeName: null }),
      ],
      now: fixedNow,
    });
    assert.equal(noGo.classification, 'NO_GO');
    assert.equal(noGo.findings.some((f) => f.severity === 'CRITICAL'), true);
  });
});
