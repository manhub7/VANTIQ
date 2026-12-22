import api, { route } from '@forge/api';
import { AppError, mapHttpStatusToErrorCode } from '../../utils/errors';
import type { NormalizedRemoteLink } from '../jira/types';
import { extractLinkedConfluenceReferences } from './links';
import { normalizeConfluencePage } from './normalize';
import type { LinkedConfluencePageResult, NormalizedConfluencePage } from './types';

const PAGE_ID_PATTERN = /^\d+$/;

export interface ConfluenceResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export interface ConfluenceClientDeps {
  requestConfluence: (path: ReturnType<typeof route>) => Promise<ConfluenceResponseLike>;
  now?: () => string;
}

function getDefaultDeps(): ConfluenceClientDeps {
  return {
    requestConfluence: (path) => api.asUser().requestConfluence(path),
    now: () => new Date().toISOString(),
  };
}

/**
 * Retrieves a single Confluence page via GET /wiki/api/v2/pages/{id}
 * using the initiating user's permissions.
 */
export async function getConfluencePage(
  pageId: string,
  fallbackUrl: string | null = null,
  deps: ConfluenceClientDeps = getDefaultDeps()
): Promise<NormalizedConfluencePage> {
  const trimmedId = typeof pageId === 'string' ? pageId.trim() : '';
  if (!PAGE_ID_PATTERN.test(trimmedId)) {
    throw new AppError('VALIDATION_ERROR', 'Confluence page ID must be a numeric string.');
  }

  const res = await deps.requestConfluence(
    route`/wiki/api/v2/pages/${trimmedId}?body-format=atlas_doc_format`
  );

  if (!res.ok) {
    throw new AppError(mapHttpStatusToErrorCode(res.status), undefined, {
      httpStatus: res.status,
    });
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new AppError('UPSTREAM_FAILURE', 'Malformed page response from Confluence.');
  }

  const retrievedAt = deps.now ? deps.now() : new Date().toISOString();
  return normalizeConfluencePage(data, trimmedId, fallbackUrl, retrievedAt);
}

/**
 * Resolves Confluence pages explicitly linked from Jira remote links.
 * Deduplicates by page ID and reports inaccessible/missing pages cleanly.
 */
export async function getLinkedConfluencePages(
  remoteLinks: readonly NormalizedRemoteLink[],
  deps: ConfluenceClientDeps = getDefaultDeps()
): Promise<LinkedConfluencePageResult[]> {
  const refs = extractLinkedConfluenceReferences(remoteLinks);
  const results: LinkedConfluencePageResult[] = [];

  for (const ref of refs) {
    try {
      const page = await getConfluencePage(ref.pageId, ref.url, deps);
      results.push({
        pageId: ref.pageId,
        sourceLinks: ref.sourceLinks,
        status: 'LOADED',
        page,
        errorCode: null,
      });
    } catch (err) {
      if (err instanceof AppError) {
        const status =
          err.code === 'PERMISSION_DENIED' || err.code === 'AUTHORIZATION_REQUIRED'
            ? 'INACCESSIBLE'
            : err.code === 'RESOURCE_NOT_FOUND'
              ? 'NOT_FOUND'
              : 'FAILED';
        results.push({
          pageId: ref.pageId,
          sourceLinks: ref.sourceLinks,
          status,
          page: null,
          errorCode: err.code,
        });
      } else {
        results.push({
          pageId: ref.pageId,
          sourceLinks: ref.sourceLinks,
          status: 'FAILED',
          page: null,
          errorCode: 'INTERNAL_ERROR',
        });
      }
    }
  }

  return results;
}
