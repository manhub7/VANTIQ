import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  runGetIssueReadinessAction,
  runGetSprintHealthAction,
} from '../src/rovo-actions.ts';
import type { NormalizedJiraIssue } from '../src/services/jira/types.ts';
import { AppError } from '../src/utils/errors.ts';

function makeIssue(overrides: Partial<NormalizedJiraIssue> = {}): NormalizedJiraIssue {
  return {
    key: 'VAN-101',
    summary: 'Implement SSO authentication',
    description: 'Acceptance criteria: Given user, when SSO login, then granted. Verify via integration tests. Enforce OAuth.',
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

describe('runGetIssueReadinessAction', () => {
  it('validates issueKey before invoking services', async () => {
    let called = false;
    const res = await runGetIssueReadinessAction(
      { issueKey: 'BAD KEY' },
      {
        getJiraIssue: async () => {
          called = true;
          return makeIssue();
        },
        getJiraRemoteLinks: async () => [],
        getLinkedConfluencePages: async () => [],
        discoverSpecifications: async () => ({
          status: 'NOT_FOUND',
          usedFallbackSearch: false,
          candidates: [],
          limitations: [],
        }),
      }
    );
    assert.equal(called, false);
    assert.equal(res.success, false);
    if (!res.success) {
      assert.equal(res.error.code, 'VALIDATION_ERROR');
    }
  });

  it('returns deterministic readiness when a single linked spec is loaded', async () => {
    const res = await runGetIssueReadinessAction(
      { issueKey: 'van-101' },
      {
        getJiraIssue: async () => makeIssue(),
        getJiraRemoteLinks: async () => [],
        getLinkedConfluencePages: async () => [
          {
            pageId: '500',
            sourceLinks: [],
            status: 'LOADED',
            errorCode: null,
            page: {
              pageId: '500',
              title: 'SSO Spec',
              url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/500',
              spaceId: 'ENG',
              version: 1,
              bodyText: 'VAN-101 SSO authentication with OAuth and integration tests.',
              retrievedAt: '2026-12-19T18:00:00.000Z',
            },
          },
        ],
        discoverSpecifications: async () => ({
          status: 'FOUND',
          usedFallbackSearch: false,
          candidates: [
            {
              pageId: '500',
              title: 'SSO Spec',
              url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/500',
              source: 'LINKED',
              relevance: 'HIGH',
              spaceKey: 'ENG',
              excerpt: null,
              lastModified: null,
              rationale: 'Linked',
            },
          ],
          limitations: [],
        }),
      }
    );
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.score, 100);
      assert.equal(res.data.scoringVersion, '1.2');
      assert.equal(res.data.classification, 'READY');
    }
  });

  it('reports partial evidence and readiness classification independently', async () => {
    const res = await runGetIssueReadinessAction(
      { issueKey: 'VAN-101' },
      {
        getJiraIssue: async () =>
          makeIssue({
            description:
              'Acceptance criteria: Given a valid user, when they sign in, then access is granted. Verify via integration tests.',
            labels: [],
            issueLinks: [
              {
                id: 'link-1',
                relation: 'inward',
                type: 'is blocked by',
                linkedIssueKey: 'VAN-99',
                linkedIssueSummary: 'Blocking dependency',
                linkedIssueStatus: 'In Progress',
              },
            ],
          }),
        getJiraRemoteLinks: async () => [],
        getLinkedConfluencePages: async () => [
          {
            pageId: '500',
            sourceLinks: [],
            status: 'LOADED',
            errorCode: null,
            page: {
              pageId: '500',
              title: 'SSO Spec',
              url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/500',
              spaceId: 'ENG',
              version: 1,
              bodyText: 'VAN-101 requires SSO authentication with integration tests.',
              retrievedAt: '2026-12-19T18:00:00.000Z',
            },
          },
        ],
        discoverSpecifications: async () => ({
          status: 'FOUND',
          usedFallbackSearch: false,
          candidates: [
            {
              pageId: '500',
              title: 'SSO Spec',
              url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/500',
              source: 'LINKED',
              relevance: 'HIGH',
              spaceKey: 'ENG',
              excerpt: null,
              lastModified: null,
              rationale: 'Linked',
            },
          ],
          limitations: [],
        }),
      }
    );

    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.status, 'PARTIAL');
      assert.equal(res.data.coverage, 85);
      assert.equal(res.data.score, 71);
      assert.equal(res.data.classification, 'NEEDS_ATTENTION');
      assert.notEqual(res.data.classification, 'NOT_READY');
    }
  });

  it('returns the security review advisory from the shared readiness analyzer', async () => {
    const res = await runGetIssueReadinessAction(
      { issueKey: 'van-101' },
      {
        getJiraIssue: async () =>
          makeIssue({
            summary: 'Fix credential leakage',
            description: null,
            labels: [],
          }),
        getJiraRemoteLinks: async () => [],
        getLinkedConfluencePages: async () => [],
        discoverSpecifications: async () => ({
          status: 'NOT_FOUND',
          usedFallbackSearch: false,
          candidates: [],
          limitations: [],
        }),
      }
    );

    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.advisories[0]?.code, 'SECURITY_REVIEW_REQUIRED');
      assert.equal(
        res.data.breakdown?.find((item) => item.category === 'Security hygiene')
          ?.assessment,
        'NOT_ASSESSED'
      );
    }
  });

  it('returns sanitized error on permission denied', async () => {
    const res = await runGetIssueReadinessAction(
      { issueKey: 'VAN-101' },
      {
        getJiraIssue: async () => {
          throw new AppError('PERMISSION_DENIED', 'Forbidden', { httpStatus: 403 });
        },
        getJiraRemoteLinks: async () => [],
        getLinkedConfluencePages: async () => [],
        discoverSpecifications: async () => ({
          status: 'NOT_FOUND',
          usedFallbackSearch: false,
          candidates: [],
          limitations: [],
        }),
      }
    );
    assert.equal(res.success, false);
    if (!res.success) {
      assert.equal(res.error.code, 'PERMISSION_DENIED');
    }
  });
});

describe('runGetSprintHealthAction', () => {
  it('validates projectKey and returns DeliveryRadarPayload', async () => {
    const bad = await runGetSprintHealthAction(
      { projectKey: '' },
      {
        getProjectBoards: async () => [],
        getActiveSprints: async () => [],
        getSprintIssues: async () => [],
      }
    );
    assert.equal(bad.success, false);
    if (!bad.success) assert.equal(bad.error.code, 'VALIDATION_ERROR');

    const ok = await runGetSprintHealthAction(
      { projectKey: 'van' },
      {
        getProjectBoards: async () => [{ id: '1', name: 'Board 1', type: 'scrum' }],
        getActiveSprints: async () => [
          { id: '10', name: 'Sprint 10', state: 'active', startDate: null, endDate: null, goal: null },
        ],
        getSprintIssues: async () => [
          {
            key: 'VAN-1',
            summary: 'Done',
            status: 'Done',
            statusCategory: 'done',
            priority: 'Medium',
            assigneeName: 'Alex',
            dueDate: null,
            hasUnresolvedBlocker: false,
          },
        ],
      }
    );
    assert.equal(ok.success, true);
    if (ok.success) {
      assert.equal(ok.data.state, 'READY');
      assert.equal(ok.data.delivery?.classification, 'GO');
    }
  });

  it('routes optional boardId and sprintId selections into the Delivery Radar result', async () => {
    let selectedBoardId: string | null = null;
    let selectedSprintId: string | null = null;
    const res = await runGetSprintHealthAction(
      { projectKey: 'VAN', boardId: '2', sprintId: '21' },
      {
        getProjectBoards: async () => [
          { id: '1', name: 'Board 1', type: 'scrum' },
          { id: '2', name: 'Board 2', type: 'scrum' },
        ],
        getActiveSprints: async (boardId) => {
          selectedBoardId = boardId;
          return [
            { id: '20', name: 'Sprint 20', state: 'active', startDate: null, endDate: null, goal: null },
            { id: '21', name: 'Sprint 21', state: 'active', startDate: null, endDate: null, goal: null },
          ];
        },
        getSprintIssues: async (sprintId) => {
          selectedSprintId = sprintId;
          return [];
        },
      }
    );

    assert.equal(res.success, true);
    assert.equal(selectedBoardId, '2');
    assert.equal(selectedSprintId, '21');
    if (res.success) {
      assert.equal(res.data.state, 'READY');
      assert.equal(res.data.selectedBoardId, '2');
      assert.equal(res.data.selectedSprintId, '21');
      assert.equal(res.data.delivery?.projectKey, 'VAN');
    }
  });
});
