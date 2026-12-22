import type {
  DeliveryRadarPayload,
  IssueReadinessResult,
  ResolverResponse,
} from '../shared/contracts';
import {
  type DeliveryRadarDeps,
  resolveDeliveryRadar,
} from './analysis/delivery-health/orchestrator';
import { analyzeIssueReadiness } from './analysis/issue-readiness/index';
import {
  discoverSpecifications,
  type LinkedConfluencePageResult,
  type SpecificationDiscoveryResult,
} from './services/confluence/index';
import type { NormalizedJiraIssue, NormalizedRemoteLink } from './services/jira/types';
import {
  AppError,
  toResolverErrorResponse,
  toResolverSuccessResponse,
} from './utils/errors';
import { validateIssueKey, validateProjectKey } from './validation/input';

export interface IssueReadinessActionDeps {
  getJiraIssue: (issueKey: string) => Promise<NormalizedJiraIssue>;
  getJiraRemoteLinks: (issueKey: string) => Promise<NormalizedRemoteLink[]>;
  getLinkedConfluencePages: (
    links: readonly NormalizedRemoteLink[]
  ) => Promise<LinkedConfluencePageResult[]>;
  discoverSpecifications: (
    issue: Pick<NormalizedJiraIssue, 'key' | 'summary'>,
    linkedResults: readonly LinkedConfluencePageResult[]
  ) => Promise<SpecificationDiscoveryResult>;
}

export async function runGetIssueReadinessAction(
  payload: unknown,
  deps: IssueReadinessActionDeps
): Promise<ResolverResponse<IssueReadinessResult>> {
  try {
    const rawKey =
      typeof payload === 'object' && payload !== null
        ? (payload as Record<string, unknown>).issueKey
        : undefined;
    const validation = validateIssueKey(rawKey);
    if (!validation.ok) {
      throw new AppError(validation.error.code, validation.error.message, {
        retryable: validation.error.retryable,
      });
    }

    const issueKey = validation.value;
    const [issue, remoteLinks] = await Promise.all([
      deps.getJiraIssue(issueKey),
      deps.getJiraRemoteLinks(issueKey),
    ]);

    const linkedResults = await deps.getLinkedConfluencePages(remoteLinks);
    const discovery = await deps.discoverSpecifications(issue, linkedResults);

    const singleLinked =
      discovery.status === 'FOUND' &&
      discovery.candidates.length === 1 &&
      discovery.candidates[0].source === 'LINKED'
        ? linkedResults.find(
            (r) =>
              r.pageId === discovery.candidates[0].pageId &&
              r.status === 'LOADED' &&
              r.page
          )?.page ?? null
        : null;

    const readiness = analyzeIssueReadiness({
      issue,
      specification: singleLinked,
    });

    const limitations = Array.from(
      new Set([...discovery.limitations, ...readiness.limitations])
    );
    if (discovery.status === 'AMBIGUOUS') {
      limitations.push(
        'Multiple specification candidates matched. Confirm a page in the Issue Intelligence panel.'
      );
    }

    return toResolverSuccessResponse({
      ...readiness,
      limitations,
    });
  } catch (err) {
    return toResolverErrorResponse(err);
  }
}

export async function runGetSprintHealthAction(
  payload: unknown,
  deps: DeliveryRadarDeps
): Promise<ResolverResponse<DeliveryRadarPayload>> {
  try {
    const rec =
      typeof payload === 'object' && payload !== null
        ? (payload as Record<string, unknown>)
        : {};
    const validation = validateProjectKey(rec.projectKey);
    if (!validation.ok) {
      throw new AppError(validation.error.code, validation.error.message, {
        retryable: validation.error.retryable,
      });
    }

    const result = await resolveDeliveryRadar(
      validation.value,
      {
        boardId: rec.boardId,
        sprintId: rec.sprintId,
      },
      deps
    );
    return toResolverSuccessResponse(result);
  } catch (err) {
    return toResolverErrorResponse(err);
  }
}
