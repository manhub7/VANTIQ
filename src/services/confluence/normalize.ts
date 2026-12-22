import { AppError } from '../../utils/errors';
import type { NormalizedConfluencePage } from './types';

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Extracts plain text from ADF JSON string/object or strips basic HTML tags
 * from Confluence storage representation. Content is strictly untrusted data.
 */
function extractBodyText(body: unknown): string | null {
  const bodyRec = asRecord(body);
  if (!bodyRec) return null;

  const adfContainer = asRecord(bodyRec.atlas_doc_format);
  if (adfContainer?.value !== undefined) {
    let adfRoot: unknown = adfContainer.value;
    if (typeof adfRoot === 'string') {
      try {
        adfRoot = JSON.parse(adfRoot);
      } catch {
        return asStringOrNull(adfRoot);
      }
    }
    const parts: string[] = [];
    const walk = (node: unknown): void => {
      const rec = asRecord(node);
      if (!rec) return;
      if (typeof rec.text === 'string') {
        parts.push(rec.text);
      }
      if (Array.isArray(rec.content)) {
        for (const child of rec.content) {
          walk(child);
        }
        if (rec.type === 'paragraph' || rec.type === 'heading' || rec.type === 'listItem') {
          parts.push('\n');
        }
      }
    };
    walk(adfRoot);
    const text = parts.join('').replace(/\n{3,}/g, '\n\n').trim();
    return text.length > 0 ? text : null;
  }

  const storageContainer = asRecord(bodyRec.storage);
  if (storageContainer && typeof storageContainer.value === 'string') {
    const stripped = storageContainer.value
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return stripped.length > 0 ? stripped : null;
  }

  return null;
}

export function normalizeConfluencePage(
  raw: unknown,
  fallbackPageId: string,
  fallbackUrl: string | null = null,
  retrievedAt: string = new Date().toISOString()
): NormalizedConfluencePage {
  const obj = asRecord(raw);
  if (!obj) {
    throw new AppError('UPSTREAM_FAILURE', 'Malformed page response from Confluence.');
  }

  const versionRec = asRecord(obj.version);
  const rawVersion = versionRec?.number;
  const version = typeof rawVersion === 'number' && Number.isFinite(rawVersion) ? rawVersion : null;

  const linksRec = asRecord(obj._links);
  const base = linksRec ? asStringOrNull(linksRec.base) : null;
  const webui = linksRec ? asStringOrNull(linksRec.webui) : null;
  const url = base && webui ? `${base}${webui}` : fallbackUrl;

  return {
    pageId: asStringOrNull(obj.id) ?? fallbackPageId,
    title: asStringOrNull(obj.title),
    url,
    spaceId: asStringOrNull(obj.spaceId),
    version,
    bodyText: extractBodyText(obj.body),
    retrievedAt,
  };
}
