import api, { route } from '@forge/api';
import type { SpecificationCandidate, SpecificationRelevance } from '../../../shared/contracts';
import { AppError, mapHttpStatusToErrorCode } from '../../utils/errors';
import { validateIssueKey } from '../../validation/input';
import type { NormalizedJiraIssue } from '../jira/types';
import type { ConfluenceClientDeps } from './client';
import type { LinkedConfluencePageResult, NormalizedConfluencePage } from './types';

export const DEFAULT_SEARCH_LIMIT = 10;
export const MAX_SEARCH_PAGES = 2;

export interface ConfluenceSearchCandidate extends SpecificationCandidate {
  spaceKey: string | null;
  excerpt: string | null;
  lastModified: string | null;
  rationale: string;
}

export type DiscoveryStatus = 'FOUND' | 'AMBIGUOUS' | 'NOT_FOUND' | 'INACCESSIBLE';

export interface SpecificationDiscoveryResult {
  status: DiscoveryStatus;
  usedFallbackSearch: boolean;
  candidates: ConfluenceSearchCandidate[];
  limitations: string[];
}

export interface SelectedSpecificationPage {
  page: NormalizedConfluencePage;
  source: 'LINKED' | 'SEARCH';
}

export interface SearchConfluenceOptions {
  limit?: number;
  maxPages?: number;
  excludePageIds?: ReadonlySet<string>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Escapes a string literal for safe embedding inside double-quoted CQL values.
 * Strips control characters and escapes backslashes and double quotes.
 */
export function escapeCqlLiteral(input: string): string {
  return input
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds a narrow, safe CQL query targeting Confluence pages only.
 * Never accepts raw CQL from external input.
 */
export function buildContextualCql(issueKey: string, summary: string | null): string {
  const validation = validateIssueKey(issueKey);
  if (!validation.ok) {
    throw new AppError(validation.error.code, validation.error.message, {
      retryable: validation.error.retryable,
    });
  }

  const safeKey = escapeCqlLiteral(validation.value);
  const terms: string[] = [`text ~ "${safeKey}"`];

  if (summary) {
    const cleanWords = summary
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z0-9_-]/g, ''))
      .filter((w) => w.length >= 4)
      .slice(0, 3);

    if (cleanWords.length > 0) {
      const safePhrase = escapeCqlLiteral(cleanWords.join(' '));
      if (safePhrase.length > 0) {
        terms.push(`title ~ "${safePhrase}"`);
      }
    }
  }

  return `type = "page" AND (${terms.join(' OR ')})`;
}

function extractCursorFromNextLink(nextLink: string | null): string | null {
  if (!nextLink) return null;
  try {
    const parsed = new URL(nextLink, 'https://example.atlassian.net');
    const cursor = parsed.searchParams.get('cursor');
    return cursor && cursor.trim().length > 0 ? cursor.trim() : null;
  } catch {
    return null;
  }
}

function rankCandidate(
  issueKey: string,
  summary: string | null,
  title: string,
  excerpt: string | null
): { relevance: SpecificationRelevance; rationale: string } {
  const upperKey = issueKey.toUpperCase();
  const haystack = `${title} ${excerpt ?? ''}`.toUpperCase();

  if (haystack.includes(upperKey)) {
    return {
      relevance: 'HIGH',
      rationale: `Matches Jira issue key ${upperKey}.`,
    };
  }

  if (summary) {
    const summaryTokens = summary
      .toLowerCase()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-z0-9]/g, ''))
      .filter((w) => w.length >= 4);
    const searchableText = `${title} ${excerpt ?? ''}`.toLowerCase();
    const matched = summaryTokens.filter((token) => searchableText.includes(token));
    if (matched.length > 0) {
      return {
        relevance: 'MEDIUM',
        rationale: `Title or excerpt matches issue summary terms: ${matched.slice(0, 3).join(', ')}.`,
      };
    }
  }

  return {
    relevance: 'LOW',
    rationale: 'Returned by contextual Confluence search.',
  };
}

const RELEVANCE_ORDER: Record<SpecificationRelevance, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

function normalizeSearchResultItem(
  item: unknown,
  issueKey: string,
  summary: string | null,
  baseUrl: string | null
): ConfluenceSearchCandidate | null {
  const rec = asRecord(item);
  if (!rec) return null;

  const content = asRecord(rec.content);
  const pageId = content ? asStringOrNull(content.id) : null;
  if (!pageId || !/^\d+$/.test(pageId)) return null;

  const title = asStringOrNull(rec.title) ?? (content ? asStringOrNull(content.title) : null) ?? `Page ${pageId}`;
  const rawUrl = asStringOrNull(rec.url) ?? (content ? asStringOrNull(asRecord(content._links)?.webui) : null);
  const url = rawUrl
    ? rawUrl.startsWith('https://')
      ? rawUrl
      : baseUrl
        ? `${baseUrl.replace(/\/$/, '')}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`
        : rawUrl
    : '';

  const spaceRec = content ? asRecord(content.space) : null;
  const resultGlobalContainer = asRecord(rec.resultGlobalContainer);
  const spaceKey =
    (spaceRec ? asStringOrNull(spaceRec.key) : null) ??
    (resultGlobalContainer ? asStringOrNull(resultGlobalContainer.title) : null);

  const excerpt = asStringOrNull(rec.excerpt);
  const lastModified = asStringOrNull(rec.lastModified);
  const { relevance, rationale } = rankCandidate(issueKey, summary, title, excerpt);

  return {
    pageId,
    title,
    url,
    source: 'SEARCH',
    relevance,
    spaceKey,
    excerpt,
    lastModified,
    rationale,
  };
}

function getDefaultDeps(): ConfluenceClientDeps {
  return {
    requestConfluence: (path) => api.asUser().requestConfluence(path),
  };
}

export function getAutomaticallySelectedLinkedPage(
  discovery: SpecificationDiscoveryResult,
  linkedResults: readonly LinkedConfluencePageResult[]
): NormalizedConfluencePage | null {
  if (
    discovery.status !== 'FOUND' ||
    discovery.candidates.length !== 1 ||
    discovery.candidates[0].source !== 'LINKED'
  ) {
    return null;
  }

  const linked = linkedResults.find(
    (result) =>
      result.pageId === discovery.candidates[0].pageId &&
      result.status === 'LOADED' &&
      result.page
  );
  return linked?.page ?? null;
}

export async function loadSelectedSpecificationPage(
  pageId: string,
  discovery: SpecificationDiscoveryResult,
  linkedResults: readonly LinkedConfluencePageResult[],
  loadPage: (pageId: string) => Promise<NormalizedConfluencePage>
): Promise<SelectedSpecificationPage> {
  const candidate = discovery.candidates.find((item) => item.pageId === pageId);
  if (!candidate) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Selected Confluence page was not discovered for this Jira issue.'
    );
  }

  if (candidate.source === 'LINKED') {
    const linked = linkedResults.find(
      (result) =>
        result.pageId === candidate.pageId &&
        result.status === 'LOADED' &&
        result.page
    );
    if (!linked?.page) {
      throw new AppError('RESOURCE_NOT_FOUND', 'Selected linked Confluence page is unavailable.');
    }
    return { page: linked.page, source: 'LINKED' };
  }

  return { page: await loadPage(candidate.pageId), source: 'SEARCH' };
}

/**
 * Performs bounded contextual CQL search via GET /wiki/rest/api/search.
 * Deduplicates by pageId and ranks deterministically.
 */
export async function searchConfluenceSpecs(
  issue: Pick<NormalizedJiraIssue, 'key' | 'summary'>,
  options: SearchConfluenceOptions = {},
  deps: ConfluenceClientDeps = getDefaultDeps()
): Promise<ConfluenceSearchCandidate[]> {
  const cql = buildContextualCql(issue.key, issue.summary);
  const limit = Math.min(Math.max(options.limit ?? DEFAULT_SEARCH_LIMIT, 1), DEFAULT_SEARCH_LIMIT);
  const maxPages = Math.min(Math.max(options.maxPages ?? MAX_SEARCH_PAGES, 1), MAX_SEARCH_PAGES);
  const seen = new Set<string>(options.excludePageIds ?? []);
  const candidates: ConfluenceSearchCandidate[] = [];

  let cursor: string | null = null;
  for (let pageIndex = 0; pageIndex < maxPages; pageIndex += 1) {
    const res = cursor
      ? await deps.requestConfluence(
          route`/wiki/rest/api/search?cql=${cql}&limit=${limit}&cursor=${cursor}`
        )
      : await deps.requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=${limit}`);

    if (!res.ok) {
      throw new AppError(mapHttpStatusToErrorCode(res.status), undefined, {
        httpStatus: res.status,
      });
    }

    let data: unknown;
    try {
      data = await res.json();
    } catch {
      throw new AppError('UPSTREAM_FAILURE', 'Malformed search response from Confluence.');
    }

    const body = asRecord(data);
    if (!body || !Array.isArray(body.results)) {
      throw new AppError('UPSTREAM_FAILURE', 'Malformed search response from Confluence.');
    }

    const linksRec = asRecord(body._links);
    const baseUrl = linksRec ? asStringOrNull(linksRec.base) : null;

    for (const item of body.results) {
      const candidate = normalizeSearchResultItem(item, issue.key, issue.summary, baseUrl);
      if (!candidate || seen.has(candidate.pageId)) continue;
      seen.add(candidate.pageId);
      candidates.push(candidate);
      if (candidates.length >= limit) break;
    }

    if (candidates.length >= limit) break;
    const nextLink = linksRec ? asStringOrNull(linksRec.next) : null;
    cursor = extractCursorFromNextLink(nextLink);
    if (!cursor) break;
  }

  candidates.sort((a, b) => {
    const relDiff = RELEVANCE_ORDER[a.relevance] - RELEVANCE_ORDER[b.relevance];
    if (relDiff !== 0) return relDiff;
    return a.title.localeCompare(b.title);
  });

  return candidates;
}

/**
 * Linked-first specification discovery:
 * - Uses loaded linked Confluence pages when available.
 * - Falls back to bounded contextual CQL search only when no usable linked page exists.
 * - Marks multiple plausible candidates as AMBIGUOUS rather than silently picking one.
 */
export async function discoverSpecifications(
  issue: Pick<NormalizedJiraIssue, 'key' | 'summary'>,
  linkedResults: readonly LinkedConfluencePageResult[],
  deps: ConfluenceClientDeps = getDefaultDeps()
): Promise<SpecificationDiscoveryResult> {
  const loadedLinked: ConfluenceSearchCandidate[] = [];
  const excludedIds = new Set<string>();
  const limitations: string[] = [];

  for (const res of linkedResults) {
    excludedIds.add(res.pageId);
    if (res.status === 'LOADED' && res.page) {
      loadedLinked.push({
        pageId: res.page.pageId,
        title: res.page.title ?? `Page ${res.page.pageId}`,
        url: res.page.url ?? '',
        source: 'LINKED',
        relevance: 'HIGH',
        spaceKey: res.page.spaceId,
        excerpt: res.page.bodyText ? res.page.bodyText.slice(0, 200) : null,
        lastModified: res.page.retrievedAt,
        rationale: 'Explicitly linked from the Jira issue.',
      });
    } else if (res.status === 'INACCESSIBLE') {
      limitations.push(`Linked Confluence page ${res.pageId} is inaccessible to the current user.`);
    } else if (res.status === 'NOT_FOUND') {
      limitations.push(`Linked Confluence page ${res.pageId} was not found.`);
    } else {
      limitations.push(`Linked Confluence page ${res.pageId} could not be retrieved.`);
    }
  }

  if (loadedLinked.length > 0) {
    return {
      status: loadedLinked.length === 1 ? 'FOUND' : 'AMBIGUOUS',
      usedFallbackSearch: false,
      candidates: loadedLinked,
      limitations,
    };
  }

  try {
    const searchCandidates = await searchConfluenceSpecs(
      issue,
      { excludePageIds: excludedIds },
      deps
    );
    const relevantCandidates = searchCandidates.filter(
      (candidate) => candidate.relevance !== 'LOW'
    );
    if (relevantCandidates.length === 0) {
      return {
        status: 'NOT_FOUND',
        usedFallbackSearch: true,
        candidates: [],
        limitations,
      };
    }
    return {
      status: relevantCandidates.length === 1 ? 'FOUND' : 'AMBIGUOUS',
      usedFallbackSearch: true,
      candidates: relevantCandidates,
      limitations,
    };
  } catch (err) {
    const code = err instanceof AppError ? err.code : 'INTERNAL_ERROR';
    limitations.push(`Confluence fallback search unavailable (${code}).`);
    const status: DiscoveryStatus =
      code === 'PERMISSION_DENIED' || code === 'AUTHORIZATION_REQUIRED'
        ? 'INACCESSIBLE'
        : 'NOT_FOUND';
    return {
      status,
      usedFallbackSearch: true,
      candidates: [],
      limitations,
    };
  }
}
