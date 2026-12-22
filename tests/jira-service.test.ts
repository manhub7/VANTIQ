import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  JIRA_ISSUE_FIELDS,
  JIRA_ISSUE_FIELDS_PARAM,
  normalizeJiraIssue,
  normalizeRemoteLinks,
} from '../src/services/jira/normalize.ts';
import { getJiraIssue, getJiraRemoteLinks } from '../src/services/jira/client.ts';
import { AppError } from '../src/utils/errors.ts';

describe('Jira normalization', () => {
  it('requests only the required issue fields', () => {
    assert.deepEqual([...JIRA_ISSUE_FIELDS], [
      'summary',
      'description',
      'status',
      'issuetype',
      'priority',
      'assignee',
      'reporter',
      'labels',
      'created',
      'updated',
      'duedate',
      'parent',
      'issuelinks',
    ]);
    assert.equal(JIRA_ISSUE_FIELDS_PARAM.includes('summary'), true);
    assert.equal(JIRA_ISSUE_FIELDS_PARAM.includes('issuelinks'), true);
  });

  it('normalizes a complete Jira issue payload with ADF description and links', () => {
    const issue = normalizeJiraIssue(
      {
        key: 'VAN-101',
        fields: {
          summary: 'Implement auth flow',
          description: {
            type: 'doc',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'Support SSO login.' }] },
            ],
          },
          status: { name: 'In Progress' },
          issuetype: { name: 'Story' },
          priority: { name: 'High' },
          assignee: { accountId: 'acc-1', displayName: 'Alex' },
          reporter: { accountId: 'acc-2', displayName: 'Jordan' },
          labels: ['backend', 'security'],
          created: '2026-12-01T10:00:00.000Z',
          updated: '2026-12-10T12:00:00.000Z',
          duedate: '2026-12-20',
          parent: { key: 'VAN-100' },
          issuelinks: [
            {
              id: 'link-1',
              type: { name: 'Blocks', outward: 'blocks', inward: 'is blocked by' },
              outwardIssue: {
                key: 'VAN-102',
                fields: { summary: 'Release SSO', status: { name: 'To Do' } },
              },
            },
          ],
        },
      },
      'VAN-101'
    );

    assert.equal(issue.key, 'VAN-101');
    assert.equal(issue.summary, 'Implement auth flow');
    assert.equal(issue.description, 'Support SSO login.');
    assert.equal(issue.status, 'In Progress');
    assert.equal(issue.issueType, 'Story');
    assert.equal(issue.priority, 'High');
    assert.deepEqual(issue.assignee, { accountId: 'acc-1', displayName: 'Alex' });
    assert.deepEqual(issue.labels, ['backend', 'security']);
    assert.equal(issue.parentKey, 'VAN-100');
    assert.equal(issue.issueLinks.length, 1);
    assert.deepEqual(issue.issueLinks[0], {
      id: 'link-1',
      relation: 'outward',
      type: 'blocks',
      linkedIssueKey: 'VAN-102',
      linkedIssueSummary: 'Release SSO',
      linkedIssueStatus: 'To Do',
    });
  });

  it('handles null and missing Jira issue fields safely', () => {
    const issue = normalizeJiraIssue({ key: 'VAN-200', fields: {} }, 'VAN-200');
    assert.equal(issue.key, 'VAN-200');
    assert.equal(issue.summary, null);
    assert.equal(issue.description, null);
    assert.equal(issue.assignee, null);
    assert.deepEqual(issue.labels, []);
    assert.deepEqual(issue.issueLinks, []);
  });

  it('normalizes remote links as metadata only', () => {
    const links = normalizeRemoteLinks([
      {
        id: 42,
        globalId: 'appId=1&pageId=999',
        relationship: 'Wiki Page',
        application: { type: 'com.atlassian.confluence', name: 'Confluence' },
        object: {
          title: 'Auth Spec',
          url: 'https://example.atlassian.net/wiki/spaces/ENG/pages/999',
        },
      },
    ]);

    assert.deepEqual(links, [
      {
        id: '42',
        globalId: 'appId=1&pageId=999',
        title: 'Auth Spec',
        url: 'https://example.atlassian.net/wiki/spaces/ENG/pages/999',
        applicationType: 'com.atlassian.confluence',
        applicationName: 'Confluence',
        relationship: 'Wiki Page',
      },
    ]);
  });

  it('rejects malformed non-object issue and non-array remote links payloads', () => {
    assert.throws(() => normalizeJiraIssue(null, 'VAN-1'), (err) => err instanceof AppError && err.code === 'UPSTREAM_FAILURE');
    assert.throws(() => normalizeRemoteLinks({}), (err) => err instanceof AppError && err.code === 'UPSTREAM_FAILURE');
  });
});

describe('Jira client', () => {
  it('validates issue keys before issuing requests', async () => {
    let called = false;
    await assert.rejects(
      () =>
        getJiraIssue('INVALID', {
          requestJira: async () => {
            called = true;
            return { ok: true, status: 200, json: async () => ({}) };
          },
        }),
      (err) => err instanceof AppError && err.code === 'VALIDATION_ERROR'
    );
    assert.equal(called, false);
  });

  it('maps 401, 403, and 404 responses to distinct error codes', async () => {
    const cases: Array<[number, string]> = [
      [401, 'AUTHORIZATION_REQUIRED'],
      [403, 'PERMISSION_DENIED'],
      [404, 'RESOURCE_NOT_FOUND'],
    ];

    for (const [status, expectedCode] of cases) {
      await assert.rejects(
        () =>
          getJiraIssue('VAN-10', {
            requestJira: async () => ({ ok: false, status, json: async () => ({}) }),
          }),
        (err) => err instanceof AppError && err.code === expectedCode && err.httpStatus === status
      );
    }
  });

  it('handles malformed JSON safely', async () => {
    await assert.rejects(
      () =>
        getJiraRemoteLinks('VAN-10', {
          requestJira: async () => ({
            ok: true,
            status: 200,
            json: async () => {
              throw new SyntaxError('Unexpected token');
            },
          }),
        }),
      (err) => err instanceof AppError && err.code === 'UPSTREAM_FAILURE'
    );
  });
});
