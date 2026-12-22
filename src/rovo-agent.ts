import type { IssueReadinessResult, ResolverResponse } from '../shared/contracts';
import { runGetIssueReadinessAction } from './rovo-actions';
import {
  discoverSpecifications,
  getLinkedConfluencePages,
} from './services/confluence/index';
import { getJiraIssue, getJiraRemoteLinks } from './services/jira/index';

export async function getIssueReadiness(
  payload: unknown
): Promise<ResolverResponse<IssueReadinessResult>> {
  return runGetIssueReadinessAction(payload, {
    getJiraIssue,
    getJiraRemoteLinks,
    getLinkedConfluencePages,
    discoverSpecifications,
  });
}
