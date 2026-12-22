import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveDeliveryRadar } from '../src/analysis/delivery-health/orchestrator.ts';
import { AppError } from '../src/utils/errors.ts';

describe('resolveDeliveryRadar orchestration', () => {
  it('returns NO_BOARD when project has no accessible Scrum boards', async () => {
    const res = await resolveDeliveryRadar('VAN', undefined, {
      getProjectBoards: async () => [],
      getActiveSprints: async () => [],
      getSprintIssues: async () => [],
    });
    assert.equal(res.state, 'NO_BOARD');
    assert.equal(res.delivery, null);
  });

  it('requires explicit selection when multiple boards exist', async () => {
    const res = await resolveDeliveryRadar('VAN', undefined, {
      getProjectBoards: async () => [
        { id: '1', name: 'Board A', type: 'scrum' },
        { id: '2', name: 'Board B', type: 'scrum' },
      ],
      getActiveSprints: async () => [],
      getSprintIssues: async () => [],
    });
    assert.equal(res.state, 'BOARD_SELECTION_REQUIRED');
    assert.equal(res.boards.length, 2);
    assert.equal(res.selectedBoardId, null);
  });

  it('requires explicit selection when multiple active sprints exist', async () => {
    const res = await resolveDeliveryRadar('VAN', undefined, {
      getProjectBoards: async () => [{ id: '1', name: 'Board A', type: 'scrum' }],
      getActiveSprints: async () => [
        { id: '10', name: 'Sprint 1', state: 'active', startDate: null, endDate: null, goal: null },
        { id: '11', name: 'Sprint 2', state: 'active', startDate: null, endDate: null, goal: null },
      ],
      getSprintIssues: async () => [],
    });
    assert.equal(res.state, 'SPRINT_SELECTION_REQUIRED');
    assert.equal(res.sprints.length, 2);
    assert.equal(res.selectedSprintId, null);
  });

  it('auto-selects single board and single sprint and returns READY', async () => {
    const res = await resolveDeliveryRadar('VAN', undefined, {
      getProjectBoards: async () => [{ id: '1', name: 'Board A', type: 'scrum' }],
      getActiveSprints: async () => [
        { id: '10', name: 'Sprint 1', state: 'active', startDate: null, endDate: null, goal: null },
      ],
      getSprintIssues: async () => [
        {
          key: 'VAN-1',
          summary: 'Done task',
          status: 'Done',
          statusCategory: 'done',
          priority: 'Medium',
          assigneeName: 'Alex',
          dueDate: null,
          hasUnresolvedBlocker: false,
        },
      ],
    });
    assert.equal(res.state, 'READY');
    assert.equal(res.delivery?.classification, 'GO');
    assert.equal(res.delivery?.metrics?.completionRate, 100);
  });

  it('rejects non-numeric boardId or sprintId with VALIDATION_ERROR', async () => {
    await assert.rejects(
      () =>
        resolveDeliveryRadar(
          'VAN',
          { boardId: 'not-a-number' },
          {
            getProjectBoards: async () => [],
            getActiveSprints: async () => [],
            getSprintIssues: async () => [],
          }
        ),
      (err) => err instanceof AppError && err.code === 'VALIDATION_ERROR'
    );
  });
});
