import api, { route } from '@forge/api';
import { AppError, mapHttpStatusToErrorCode } from '../../utils/errors';
import { validateProjectKey } from '../../validation/input';
import type { JiraClientDeps } from './client';

export const MAX_SPRINT_PAGES = 5;
export const MAX_SPRINT_ISSUES = 250;
export const SPRINT_PAGE_SIZE = 50;

export interface NormalizedBoard {
  id: string;
  name: string;
  type: string | null;
}

export interface NormalizedSprint {
  id: string;
  name: string;
  state: string;
  startDate: string | null;
  endDate: string | null;
  goal: string | null;
}

export interface NormalizedSprintIssue {
  key: string;
  summary: string | null;
  status: string | null;
  statusCategory: string | null;
  priority: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  hasUnresolvedBlocker: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

const DONE_STATUSES = new Set(['done', 'closed', 'resolved', 'complete', 'completed']);

function getDefaultDeps(): JiraClientDeps {
  return {
    requestJira: (path) => api.asUser().requestJira(path),
  };
}

async function parseJsonOrThrow(res: { json(): Promise<unknown> }, label: string): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    throw new AppError('UPSTREAM_FAILURE', `Malformed ${label} response from Jira Software.`);
  }
}

export async function getProjectBoards(
  projectKey: string,
  deps: JiraClientDeps = getDefaultDeps()
): Promise<NormalizedBoard[]> {
  const validation = validateProjectKey(projectKey);
  if (!validation.ok) {
    throw new AppError(validation.error.code, validation.error.message, {
      retryable: validation.error.retryable,
    });
  }

  const key = validation.value;
  const res = await deps.requestJira(
    route`/rest/agile/1.0/board?projectKeyOrId=${key}`
  );
  if (!res.ok) {
    throw new AppError(mapHttpStatusToErrorCode(res.status), undefined, {
      httpStatus: res.status,
    });
  }

  const body = asRecord(await parseJsonOrThrow(res, 'boards'));
  if (!body || !Array.isArray(body.values)) {
    throw new AppError('UPSTREAM_FAILURE', 'Malformed boards response from Jira Software.');
  }

  const boards: NormalizedBoard[] = [];
  for (const item of body.values) {
    const rec = asRecord(item);
    if (!rec) continue;
    const rawId = rec.id;
    const id = typeof rawId === 'number' ? String(rawId) : asStringOrNull(rawId);
    if (!id) continue;
    boards.push({
      id,
      name: asStringOrNull(rec.name) ?? `Board ${id}`,
      type: asStringOrNull(rec.type),
    });
  }
  return boards;
}

export async function getActiveSprints(
  boardId: string,
  deps: JiraClientDeps = getDefaultDeps()
): Promise<NormalizedSprint[]> {
  if (!/^\d+$/.test(boardId.trim())) {
    throw new AppError('VALIDATION_ERROR', 'Board ID must be numeric.');
  }

  const res = await deps.requestJira(
    route`/rest/agile/1.0/board/${boardId.trim()}/sprint?state=active`
  );
  if (!res.ok) {
    throw new AppError(mapHttpStatusToErrorCode(res.status), undefined, {
      httpStatus: res.status,
    });
  }

  const body = asRecord(await parseJsonOrThrow(res, 'sprints'));
  if (!body || !Array.isArray(body.values)) {
    throw new AppError('UPSTREAM_FAILURE', 'Malformed sprints response from Jira Software.');
  }

  const sprints: NormalizedSprint[] = [];
  for (const item of body.values) {
    const rec = asRecord(item);
    if (!rec) continue;
    const rawId = rec.id;
    const id = typeof rawId === 'number' ? String(rawId) : asStringOrNull(rawId);
    if (!id) continue;
    sprints.push({
      id,
      name: asStringOrNull(rec.name) ?? `Sprint ${id}`,
      state: asStringOrNull(rec.state) ?? 'unknown',
      startDate: asStringOrNull(rec.startDate),
      endDate: asStringOrNull(rec.endDate),
      goal: asStringOrNull(rec.goal),
    });
  }
  return sprints;
}

function hasUnresolvedBlockerLink(fields: Record<string, unknown>): boolean {
  if (!Array.isArray(fields.issuelinks)) return false;
  return fields.issuelinks.some((raw) => {
    const link = asRecord(raw);
    if (!link) return false;
    const typeRec = asRecord(link.type);
    const inward = asRecord(link.inwardIssue);
    if (!inward || !typeRec) return false;
    const inwardName = asStringOrNull(typeRec.inward)?.toLowerCase() ?? '';
    if (!inwardName.includes('blocked')) return false;
    const inwardFields = asRecord(inward.fields);
    const statusName = asStringOrNull(asRecord(inwardFields?.status)?.name)?.toLowerCase() ?? '';
    return !DONE_STATUSES.has(statusName);
  });
}

/**
 * Retrieves sprint issues via the current enhanced token-paginated endpoint:
 * GET /rest/software/1.0/sprint/{sprintId}/issue
 * Never uses the deprecated /rest/agile/1.0/sprint/{sprintId}/issue endpoint.
 */
export async function getSprintIssues(
  sprintId: string,
  deps: JiraClientDeps = getDefaultDeps()
): Promise<NormalizedSprintIssue[]> {
  const cleanId = sprintId.trim();
  if (!/^\d+$/.test(cleanId)) {
    throw new AppError('VALIDATION_ERROR', 'Sprint ID must be numeric.');
  }

  const seenKeys = new Set<string>();
  const seenTokens = new Set<string>();
  const issues: NormalizedSprintIssue[] = [];
  let nextPageToken: string | null = null;

  for (let page = 0; page < MAX_SPRINT_PAGES; page += 1) {
    const res = nextPageToken
      ? await deps.requestJira(
          route`/rest/software/1.0/sprint/${cleanId}/issue?maxResults=${SPRINT_PAGE_SIZE}&nextPageToken=${nextPageToken}`
        )
      : await deps.requestJira(
          route`/rest/software/1.0/sprint/${cleanId}/issue?maxResults=${SPRINT_PAGE_SIZE}`
        );

    if (!res.ok) {
      throw new AppError(mapHttpStatusToErrorCode(res.status), undefined, {
        httpStatus: res.status,
      });
    }

    const body = asRecord(await parseJsonOrThrow(res, 'sprint issues'));
    if (!body || !Array.isArray(body.issues)) {
      throw new AppError('UPSTREAM_FAILURE', 'Malformed sprint issues response from Jira Software.');
    }

    for (const rawIssue of body.issues) {
      const rec = asRecord(rawIssue);
      if (!rec) continue;
      const key = asStringOrNull(rec.key);
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);

      const fields = asRecord(rec.fields) ?? {};
      const statusRec = asRecord(fields.status);
      const statusCatRec = asRecord(statusRec?.statusCategory);
      const assigneeRec = asRecord(fields.assignee);

      issues.push({
        key,
        summary: asStringOrNull(fields.summary),
        status: asStringOrNull(statusRec?.name),
        statusCategory: asStringOrNull(statusCatRec?.key) ?? asStringOrNull(statusCatRec?.name),
        priority: asStringOrNull(asRecord(fields.priority)?.name),
        assigneeName: asStringOrNull(assigneeRec?.displayName),
        dueDate: asStringOrNull(fields.duedate),
        hasUnresolvedBlocker: hasUnresolvedBlockerLink(fields),
      });

      if (issues.length >= MAX_SPRINT_ISSUES) return issues;
    }

    const rawNext = asStringOrNull(body.nextPageToken);
    if (!rawNext || seenTokens.has(rawNext)) break;
    seenTokens.add(rawNext);
    nextPageToken = rawNext;
  }

  return issues;
}
