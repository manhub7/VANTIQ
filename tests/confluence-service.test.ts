import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractConfluencePageId,
  extractLinkedConfluenceReferences,
} from '../src/services/confluence/links.ts';
import { normalizeConfluencePage } from '../src/services/confluence/normalize.ts';
import {
  getConfluencePage,
  getLinkedConfluencePages,
} from '../src/services/confluence/client.ts';
import type { NormalizedRemoteLink } from '../src/services/jira/types.ts';
import { AppError } from '../src/utils/errors.ts';

function makeLink(overrides: Partial<NormalizedRemoteLink> = {}): NormalizedRemoteLink {
  return {
    id: '1',
    globalId: null,
    title: 'Spec',
    url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/12345/Auth+Spec',
    applicationType: 'com.atlassian.confluence',
    applicationName: 'Confluence',
    relationship: 'Wiki Page',
    ...overrides,
  };
}

describe('Confluence link extraction', () => {
  it('extracts page IDs from valid Atlassian Confluence URLs', () => {
    assert.equal(extractConfluencePageId(makeLink()), '12345');
    assert.equal(
      extractConfluencePageId(
        makeLink({ url: 'https://vantiq.atlassian.net/wiki/pages/viewpage.action?pageId=67890' })
      ),
      '67890'
    );
  });

  it('rejects unrelated hosts, non-HTTPS, and malformed URLs', () => {
    assert.equal(
      extractConfluencePageId(makeLink({ url: 'https://evil.example.com/wiki/spaces/ENG/pages/12345' })),
      null
    );
    assert.equal(
      extractConfluencePageId(makeLink({ url: 'http://vantiq.atlassian.net/wiki/spaces/ENG/pages/12345' })),
      null
    );
    assert.equal(extractConfluencePageId(makeLink({ url: 'not-a-url' })), null);
    assert.equal(extractConfluencePageId(makeLink({ url: null })), null);
  });

  it('deduplicates linked pages while preserving multiple source links', () => {
    const refs = extractLinkedConfluenceReferences([
      makeLink({ id: '1', title: null }),
      makeLink({
        id: '2',
        title: 'Auth Spec v2',
        url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/12345',
      }),
      makeLink({ id: '3', url: 'https://other.example.com/page/99' }),
    ]);

    assert.equal(refs.length, 1);
    assert.equal(refs[0].pageId, '12345');
    assert.equal(refs[0].title, 'Auth Spec v2');
    assert.equal(refs[0].sourceLinks.length, 2);
  });
});

describe('Confluence normalization', () => {
  it('normalizes ADF page body and metadata', () => {
    const page = normalizeConfluencePage(
      {
        id: '12345',
        title: 'Auth Spec',
        spaceId: 'ENG',
        version: { number: 3 },
        _links: { base: 'https://vantiq.atlassian.net/wiki', webui: '/spaces/ENG/pages/12345' },
        body: {
          atlas_doc_format: {
            value: JSON.stringify({
              type: 'doc',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Require MFA for admins.' }] },
              ],
            }),
          },
        },
      },
      '12345',
      null,
      '2026-12-19T18:00:00.000Z'
    );

    assert.deepEqual(page, {
      pageId: '12345',
      title: 'Auth Spec',
      url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/12345',
      spaceId: 'ENG',
      version: 3,
      bodyText: 'Require MFA for admins.',
      retrievedAt: '2026-12-19T18:00:00.000Z',
    });
  });

  it('normalizes storage representation fallback', () => {
    const page = normalizeConfluencePage(
      {
        id: '55',
        title: 'Storage Spec',
        body: { storage: { value: '<p>Hello <strong>world</strong></p>' } },
      },
      '55',
      'https://vantiq.atlassian.net/wiki/pages/55',
      '2026-12-19T18:00:00.000Z'
    );
    assert.equal(page.bodyText, 'Hello world');
  });

  it('throws UPSTREAM_FAILURE on malformed non-object payload', () => {
    assert.throws(
      () => normalizeConfluencePage(null, '1'),
      (err) => err instanceof AppError && err.code === 'UPSTREAM_FAILURE'
    );
  });
});

describe('Confluence client', () => {
  it('validates numeric page IDs before calling API', async () => {
    let called = false;
    await assert.rejects(
      () =>
        getConfluencePage('abc', null, {
          requestConfluence: async () => {
            called = true;
            return { ok: true, status: 200, json: async () => ({}) };
          },
        }),
      (err) => err instanceof AppError && err.code === 'VALIDATION_ERROR'
    );
    assert.equal(called, false);
  });

  it('reports LOADED, INACCESSIBLE, and NOT_FOUND per linked page', async () => {
    const links = [
      makeLink({ id: '1', url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/1' }),
      makeLink({ id: '2', url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/2' }),
      makeLink({ id: '3', url: 'https://vantiq.atlassian.net/wiki/spaces/ENG/pages/3' }),
    ];

    let call = 0;
    const results = await getLinkedConfluencePages(links, {
      now: () => '2026-12-19T18:00:00.000Z',
      requestConfluence: async () => {
        call += 1;
        if (call === 1) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: '1', title: 'Loaded Spec', body: {} }),
          };
        }
        if (call === 2) {
          return { ok: false, status: 403, json: async () => ({}) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      },
    });

    assert.equal(results.length, 3);
    assert.equal(results[0].status, 'LOADED');
    assert.equal(results[0].page?.title, 'Loaded Spec');
    assert.equal(results[1].status, 'INACCESSIBLE');
    assert.equal(results[1].errorCode, 'PERMISSION_DENIED');
    assert.equal(results[2].status, 'NOT_FOUND');
    assert.equal(results[2].errorCode, 'RESOURCE_NOT_FOUND');
  });
});
