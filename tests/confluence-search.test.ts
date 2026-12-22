import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildContextualCql,
  discoverSpecifications,
  escapeCqlLiteral,
  getAutomaticallySelectedLinkedPage,
  loadSelectedSpecificationPage,
  searchConfluenceSpecs,
} from '../src/services/confluence/search.ts';
import type { LinkedConfluencePageResult } from '../src/services/confluence/types.ts';
import { AppError } from '../src/utils/errors.ts';

describe('CQL escaping and query construction', () => {
  it('escapes quotes, backslashes, and control characters', () => {
    assert.equal(escapeCqlLiteral('a"b\\c\nd'), 'a\\"b\\\\c d');
  });

  it('builds narrow page-only CQL from validated issue key and summary', () => {
    const cql = buildContextualCql('van-101', 'Authentication "SSO" flow');
    assert.equal(cql.startsWith('type = "page" AND ('), true);
    assert.equal(cql.includes('text ~ "VAN-101"'), true);
    assert.equal(cql.includes('title ~ "Authentication flow"'), true);
  });

  it('rejects invalid issue keys', () => {
    assert.throws(
      () => buildContextualCql('bad key" OR 1=1 --', 'Summary'),
      (err) => err instanceof AppError && err.code === 'VALIDATION_ERROR'
    );
  });
});

describe('searchConfluenceSpecs', () => {
  it('normalizes, deduplicates, ranks deterministically, and follows cursor pagination', async () => {
    let call = 0;
    const candidates = await searchConfluenceSpecs(
      { key: 'VAN-101', summary: 'Authentication flow' },
      { limit: 10, maxPages: 2, excludePageIds: new Set(['999']) },
      {
        requestConfluence: async () => {
          call += 1;
          if (call === 1) {
            return {
              ok: true,
              status: 200,
              json: async () => ({
                _links: {
                  base: 'https://vantiq.atlassian.net/wiki',
                  next: '/wiki/rest/api/search?cursor=next-page-token',
                },
                results: [
                  {
                    title: 'General Notes',
                    excerpt: 'Unrelated text',
                    url: '/spaces/ENG/pages/2',
                    content: { id: '2', space: { key: 'ENG' } },
                  },
                  {
                    title: 'Excluded Linked Page',
                    url: '/spaces/ENG/pages/999',
                    content: { id: '999', space: { key: 'ENG' } },
                  },
                ],
              }),
            };
          }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              _links: { base: 'https://vantiq.atlassian.net/wiki' },
              results: [
                {
                  title: 'VAN-101 Auth Spec',
                  excerpt: 'Detailed specification for VAN-101',
                  url: '/spaces/ENG/pages/1',
                  lastModified: '2026-12-10T10:00:00.000Z',
                  content: { id: '1', space: { key: 'ENG' } },
                },
                {
                  title: 'Authentication Architecture',
                  excerpt: 'Overview',
                  url: '/spaces/ENG/pages/3',
                  content: { id: '3', space: { key: 'ENG' } },
                },
                {
                  title: 'Duplicate VAN-101',
                  url: '/spaces/ENG/pages/1',
                  content: { id: '1', space: { key: 'ENG' } },
                },
              ],
            }),
          };
        },
      }
    );

    assert.equal(call, 2);
    assert.equal(candidates.length, 3);
    assert.equal(candidates[0].pageId, '1');
    assert.equal(candidates[0].relevance, 'HIGH');
    assert.equal(candidates[1].pageId, '3');
    assert.equal(candidates[1].relevance, 'MEDIUM');
    assert.equal(candidates[2].pageId, '2');
    assert.equal(candidates[2].relevance, 'LOW');
  });

  it('maps 400, 401, 403, and 404 responses to sanitized AppErrors', async () => {
    const cases: Array<[number, string]> = [
      [400, 'VALIDATION_ERROR'],
      [401, 'AUTHORIZATION_REQUIRED'],
      [403, 'PERMISSION_DENIED'],
      [404, 'RESOURCE_NOT_FOUND'],
    ];

    for (const [status, expectedCode] of cases) {
      await assert.rejects(
        () =>
          searchConfluenceSpecs(
            { key: 'VAN-10', summary: null },
            {},
            {
              requestConfluence: async () => ({ ok: false, status, json: async () => ({}) }),
            }
          ),
        (err) => err instanceof AppError && err.code === expectedCode && err.httpStatus === status
      );
    }
  });
});

describe('discoverSpecifications linked-first behavior', () => {
  it('preserves the explicitly linked SCRUM-5 page and does not invoke fallback search', async () => {
    let searchCalled = false;
    const linked: LinkedConfluencePageResult[] = [
      {
        pageId: '852233',
        sourceLinks: [],
        status: 'LOADED',
        errorCode: null,
        page: {
          pageId: '852233',
          title: 'User Authentication API Specification',
          url: 'https://vantiq.atlassian.net/wiki/pages/viewpage.action?pageId=852233',
          spaceId: 'ENG',
          version: 1,
          bodyText: 'Related Jira Issue: SCRUM-5. Requirements here.',
          retrievedAt: '2026-12-19T18:00:00.000Z',
        },
      },
    ];

    const result = await discoverSpecifications(
      { key: 'SCRUM-5', summary: 'User authentication API' },
      linked,
      {
        requestConfluence: async () => {
          searchCalled = true;
          return { ok: true, status: 200, json: async () => ({ results: [] }) };
        },
      }
    );

    assert.equal(searchCalled, false);
    assert.equal(result.usedFallbackSearch, false);
    assert.equal(result.status, 'FOUND');
    assert.equal(result.candidates[0].source, 'LINKED');
    assert.equal(result.candidates[0].pageId, '852233');
    assert.equal(getAutomaticallySelectedLinkedPage(result, linked), linked[0].page);

    const selected = await loadSelectedSpecificationPage(
      '852233',
      result,
      linked,
      async () => {
        throw new Error('An explicitly linked page must not be fetched a second time.');
      }
    );
    assert.equal(selected.source, 'LINKED');
    assert.equal(selected.page, linked[0].page);
  });

  it('falls back to search and returns AMBIGUOUS when multiple candidates match', async () => {
    const result = await discoverSpecifications(
      { key: 'VAN-101', summary: 'Authentication flows' },
      [],
      {
        requestConfluence: async () => ({
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              { title: 'Authentication Spec A', content: { id: '1' } },
              { title: 'Authentication Spec B', content: { id: '2' } },
            ],
          }),
        }),
      }
    );

    assert.equal(result.usedFallbackSearch, true);
    assert.equal(result.status, 'AMBIGUOUS');
    assert.equal(result.candidates.length, 2);
  });

  it('suppresses unrelated LOW-confidence candidates for SCRUM-6 and SCRUM-7', async () => {
    const cases = [
      { key: 'SCRUM-6', summary: 'Improve dashboard performance' },
      { key: 'SCRUM-7', summary: 'Integrate payment gateway' },
    ];

    for (const issue of cases) {
      const result = await discoverSpecifications(issue, [], {
        requestConfluence: async () => ({
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                title: 'User Authentication API Specification',
                excerpt: 'Related Jira Issue: SCRUM-5',
                content: { id: '852233' },
              },
            ],
          }),
        }),
      });

      assert.equal(result.usedFallbackSearch, true);
      assert.equal(result.status, 'NOT_FOUND');
      assert.deepEqual(result.candidates, []);
    }
  });

  it('loads a user-selected fallback only when it is a discovered candidate', async () => {
    const discovery = await discoverSpecifications(
      { key: 'SCRUM-6', summary: 'Improve dashboard performance' },
      [],
      {
        requestConfluence: async () => ({
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                title: 'Dashboard Performance Specification',
                excerpt: 'SCRUM-6 dashboard performance requirements',
                content: { id: '42' },
              },
            ],
          }),
        }),
      }
    );
    const selectedPage = {
      pageId: '42',
      title: 'Dashboard Performance Specification',
      url: 'https://vantiq.atlassian.net/wiki/pages/42',
      spaceId: 'ENG',
      version: 1,
      bodyText: 'SCRUM-6 dashboard performance requirements.',
      retrievedAt: '2026-12-19T18:00:00.000Z',
    };
    let fetchedPageId: string | null = null;

    const selected = await loadSelectedSpecificationPage(
      '42',
      discovery,
      [],
      async (pageId) => {
        fetchedPageId = pageId;
        return selectedPage;
      }
    );

    assert.equal(discovery.status, 'FOUND');
    assert.equal(discovery.candidates[0].source, 'SEARCH');
    assert.equal(fetchedPageId, '42');
    assert.equal(selected.source, 'SEARCH');
    assert.equal(selected.page, selectedPage);
    assert.equal(getAutomaticallySelectedLinkedPage(discovery, []), null);
  });

  it('rejects arbitrary page IDs before fetching', async () => {
    const discovery = await discoverSpecifications(
      { key: 'SCRUM-6', summary: 'Improve dashboard performance' },
      [],
      {
        requestConfluence: async () => ({
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                title: 'Dashboard Performance Specification',
                excerpt: 'SCRUM-6 dashboard performance requirements',
                content: { id: '42' },
              },
            ],
          }),
        }),
      }
    );
    let fetched = false;

    await assert.rejects(
      () =>
        loadSelectedSpecificationPage('999', discovery, [], async () => {
          fetched = true;
          throw new Error('Should not fetch an undiscovered page.');
        }),
      (err) =>
        err instanceof AppError &&
        err.code === 'VALIDATION_ERROR' &&
        err.message === 'Selected Confluence page was not discovered for this Jira issue.'
    );
    assert.equal(fetched, false);
  });

  it('handles search permission errors gracefully without throwing', async () => {
    const result = await discoverSpecifications(
      { key: 'VAN-101', summary: 'Auth' },
      [],
      {
        requestConfluence: async () => ({ ok: false, status: 403, json: async () => ({}) }),
      }
    );

    assert.equal(result.usedFallbackSearch, true);
    assert.equal(result.status, 'INACCESSIBLE');
    assert.equal(result.candidates.length, 0);
    assert.equal(result.limitations.length, 1);
  });
});
