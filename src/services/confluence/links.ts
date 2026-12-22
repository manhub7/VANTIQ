import type { NormalizedRemoteLink } from '../jira/types';
import type { LinkedConfluenceReference } from './types';

const PAGE_ID_PATTERN = /^\d+$/;
const PAGES_PATH_PATTERN = /^\/wiki\/(?:spaces\/[^/]+\/)?pages\/(\d+)(?:\/|$)/;

function isAllowedConfluenceHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower.endsWith('.atlassian.net') || lower === 'atlassian.net';
}

/**
 * Safely extracts a numeric Confluence Cloud page ID from a verified
 * Atlassian Confluence URL or globalId. Never fetches the URL.
 */
export function extractConfluencePageId(link: NormalizedRemoteLink): string | null {
  if (link.url) {
    let parsed: URL;
    try {
      parsed = new URL(link.url);
    } catch {
      return null;
    }

    if (parsed.protocol !== 'https:' || !isAllowedConfluenceHost(parsed.hostname)) {
      return null;
    }

    const pathMatch = parsed.pathname.match(PAGES_PATH_PATTERN);
    if (pathMatch?.[1]) {
      return pathMatch[1];
    }

    const queryPageId = parsed.searchParams.get('pageId');
    if (parsed.pathname.startsWith('/wiki/') && queryPageId && PAGE_ID_PATTERN.test(queryPageId)) {
      return queryPageId;
    }
  }

  return null;
}

/**
 * Extracts and deduplicates Confluence page references from Jira remote links.
 * Preserves all source remote links pointing to the same page ID.
 */
export function extractLinkedConfluenceReferences(
  remoteLinks: readonly NormalizedRemoteLink[]
): LinkedConfluenceReference[] {
  const byPageId = new Map<string, LinkedConfluenceReference>();

  for (const link of remoteLinks) {
    if (!link.url) continue;
    const pageId = extractConfluencePageId(link);
    if (!pageId) continue;

    const existing = byPageId.get(pageId);
    if (existing) {
      existing.sourceLinks.push(link);
      if (!existing.title && link.title) {
        existing.title = link.title;
      }
    } else {
      byPageId.set(pageId, {
        pageId,
        title: link.title,
        url: link.url,
        sourceLinks: [link],
      });
    }
  }

  return Array.from(byPageId.values());
}
