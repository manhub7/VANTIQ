import { AppError } from '../../utils/errors';
import type {
  NormalizedJiraIssue,
  NormalizedJiraIssueLink,
  NormalizedJiraUser,
  NormalizedRemoteLink,
} from './types';

export const JIRA_ISSUE_FIELDS = [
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
] as const;

export const JIRA_ISSUE_FIELDS_PARAM = JIRA_ISSUE_FIELDS.join(',');

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function asNamedField(value: unknown): string | null {
  const obj = asRecord(value);
  return obj ? asStringOrNull(obj.name) : null;
}

function normalizeUser(value: unknown): NormalizedJiraUser | null {
  const obj = asRecord(value);
  if (!obj) return null;
  const accountId = asStringOrNull(obj.accountId);
  const displayName = asStringOrNull(obj.displayName);
  if (!accountId && !displayName) return null;
  return { accountId, displayName };
}

/**
 * Extracts plain text from a Jira Cloud ADF document or string description.
 * Treats content strictly as untrusted data.
 */
function extractDescriptionText(value: unknown): string | null {
  if (typeof value === 'string') {
    return asStringOrNull(value);
  }
  const doc = asRecord(value);
  if (!doc) return null;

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

  walk(doc);
  const combined = parts.join('').replace(/\n{3,}/g, '\n\n').trim();
  return combined.length > 0 ? combined : null;
}

function normalizeIssueLink(raw: unknown, index: number): NormalizedJiraIssueLink {
  const obj = asRecord(raw);
  if (!obj) {
    return {
      id: String(index),
      relation: 'unknown',
      type: null,
      linkedIssueKey: null,
      linkedIssueSummary: null,
      linkedIssueStatus: null,
    };
  }

  const id = asStringOrNull(obj.id) ?? String(index);
  const typeObj = asRecord(obj.type);
  const inward = asRecord(obj.inwardIssue);
  const outward = asRecord(obj.outwardIssue);

  let relation: 'inward' | 'outward' | 'unknown' = 'unknown';
  let linked: Record<string, unknown> | null = null;
  let relationName: string | null = null;

  if (inward) {
    relation = 'inward';
    linked = inward;
    relationName = typeObj ? asStringOrNull(typeObj.inward) ?? asStringOrNull(typeObj.name) : null;
  } else if (outward) {
    relation = 'outward';
    linked = outward;
    relationName = typeObj ? asStringOrNull(typeObj.outward) ?? asStringOrNull(typeObj.name) : null;
  } else if (typeObj) {
    relationName = asStringOrNull(typeObj.name);
  }

  const linkedFields = linked ? asRecord(linked.fields) : null;

  return {
    id,
    relation,
    type: relationName,
    linkedIssueKey: linked ? asStringOrNull(linked.key) : null,
    linkedIssueSummary: linkedFields ? asStringOrNull(linkedFields.summary) : null,
    linkedIssueStatus: linkedFields ? asNamedField(linkedFields.status) : null,
  };
}

export function normalizeJiraIssue(raw: unknown, fallbackKey: string): NormalizedJiraIssue {
  const obj = asRecord(raw);
  if (!obj) {
    throw new AppError('UPSTREAM_FAILURE', 'Malformed issue response from Jira.');
  }

  const fields = asRecord(obj.fields) ?? {};
  const parentObj = asRecord(fields.parent);

  const rawLabels = Array.isArray(fields.labels) ? fields.labels : [];
  const labels = rawLabels.filter((label): label is string => typeof label === 'string');

  const rawLinks = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const issueLinks = rawLinks.map((link, idx) => normalizeIssueLink(link, idx));

  return {
    key: asStringOrNull(obj.key) ?? fallbackKey,
    summary: asStringOrNull(fields.summary),
    description: extractDescriptionText(fields.description),
    status: asNamedField(fields.status),
    issueType: asNamedField(fields.issuetype),
    priority: asNamedField(fields.priority),
    assignee: normalizeUser(fields.assignee),
    reporter: normalizeUser(fields.reporter),
    labels,
    created: asStringOrNull(fields.created),
    updated: asStringOrNull(fields.updated),
    dueDate: asStringOrNull(fields.duedate),
    parentKey: parentObj ? asStringOrNull(parentObj.key) : null,
    issueLinks,
  };
}

export function normalizeRemoteLinks(raw: unknown): NormalizedRemoteLink[] {
  if (!Array.isArray(raw)) {
    throw new AppError('UPSTREAM_FAILURE', 'Malformed remote links response from Jira.');
  }

  return raw.map((item) => {
    const rec = asRecord(item) ?? {};
    const objectRec = asRecord(rec.object) ?? {};
    const appRec = asRecord(rec.application) ?? {};

    const rawId = rec.id;
    const id =
      typeof rawId === 'number'
        ? String(rawId)
        : asStringOrNull(rawId);

    return {
      id,
      globalId: asStringOrNull(rec.globalId),
      title: asStringOrNull(objectRec.title),
      url: asStringOrNull(objectRec.url),
      applicationType: asStringOrNull(appRec.type),
      applicationName: asStringOrNull(appRec.name),
      relationship: asStringOrNull(rec.relationship),
    };
  });
}
