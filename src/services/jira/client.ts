import api, { route } from '@forge/api';
import { AppError, mapHttpStatusToErrorCode } from '../../utils/errors';
import { validateIssueKey } from '../../validation/input';
import {
  JIRA_ISSUE_FIELDS_PARAM,
  normalizeJiraIssue,
  normalizeRemoteLinks,
} from './normalize';
import type { NormalizedJiraIssue, NormalizedRemoteLink } from './types';

export interface JiraResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export interface JiraClientDeps {
  requestJira: (path: ReturnType<typeof route>) => Promise<JiraResponseLike>;
}

function getDefaultDeps(): JiraClientDeps {
  return {
    requestJira: (path) => api.asUser().requestJira(path),
  };
}

async function parseJsonOrThrow(res: JiraResponseLike, context: string): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    throw new AppError('UPSTREAM_FAILURE', `Malformed ${context} response from Jira.`);
  }
}

export async function getJiraIssue(
  issueKey: string,
  deps: JiraClientDeps = getDefaultDeps()
): Promise<NormalizedJiraIssue> {
  const validation = validateIssueKey(issueKey);
  if (!validation.ok) {
    throw new AppError(validation.error.code, validation.error.message, {
      retryable: validation.error.retryable,
    });
  }

  const key = validation.value;
  const res = await deps.requestJira(
    route`/rest/api/3/issue/${key}?fields=${JIRA_ISSUE_FIELDS_PARAM}`
  );

  if (!res.ok) {
    throw new AppError(mapHttpStatusToErrorCode(res.status), undefined, {
      httpStatus: res.status,
    });
  }

  const data = await parseJsonOrThrow(res, 'issue');
  return normalizeJiraIssue(data, key);
}

/**
 * Retrieves remote links as metadata only. Never fetches arbitrary external URLs.
 */
export async function getJiraRemoteLinks(
  issueKey: string,
  deps: JiraClientDeps = getDefaultDeps()
): Promise<NormalizedRemoteLink[]> {
  const validation = validateIssueKey(issueKey);
  if (!validation.ok) {
    throw new AppError(validation.error.code, validation.error.message, {
      retryable: validation.error.retryable,
    });
  }

  const key = validation.value;
  const res = await deps.requestJira(route`/rest/api/3/issue/${key}/remotelink`);

  if (!res.ok) {
    throw new AppError(mapHttpStatusToErrorCode(res.status), undefined, {
      httpStatus: res.status,
    });
  }

  const data = await parseJsonOrThrow(res, 'remote links');
  return normalizeRemoteLinks(data);
}
