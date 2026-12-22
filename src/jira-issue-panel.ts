import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import type {
  FetchLabelsResponse,
  IssueIntelligencePayload,
  ResolverResponse,
} from '../shared/contracts';
import { analyzeIssueReadiness } from './analysis/issue-readiness/index';
import {
  discoverSpecifications,
  getAutomaticallySelectedLinkedPage,
  getConfluencePage,
  getLinkedConfluencePages,
  loadSelectedSpecificationPage,
} from './services/confluence/index';
import type { NormalizedConfluencePage } from './services/confluence/types';
import { getJiraIssue, getJiraRemoteLinks } from './services/jira/index';
import {
  AppError,
  toResolverErrorResponse,
  toResolverSuccessResponse,
} from './utils/errors';
import { extractIssueKeyFromContext } from './validation/input';

interface JiraIssueLabelsResponse {
  fields?: {
    labels?: string[];
  };
}

interface GetIssueIntelligenceRequest {
  selectedPageId?: unknown;
}

const PAGE_ID_PATTERN = /^\d+$/;
const resolver = new Resolver();

resolver.define('fetchLabels', async (req): Promise<FetchLabelsResponse> => {
  const key = extractIssueKeyFromContext(req.context);
  if (!key) {
    throw new Error('Issue key is missing from resolver context.');
  }

  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${key}?fields=labels`);

  if (!res.ok) {
    throw new Error(`Failed to fetch labels for ${key} (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as JiraIssueLabelsResponse;
  const labels = data.fields?.labels;

  if (!Array.isArray(labels)) {
    console.warn(`${key}: Labels field was missing from Jira response.`);
    return [];
  }

  return labels;
});

resolver.define(
  'getIssueIntelligence',
  async (req): Promise<ResolverResponse<IssueIntelligencePayload>> => {
    try {
      const issueKey = extractIssueKeyFromContext(req.context);
      if (!issueKey) {
        throw new AppError('VALIDATION_ERROR', 'Issue key is missing from Forge context.');
      }

      const payload = req.payload as GetIssueIntelligenceRequest | undefined;
      let requestedPageId: string | null = null;
      if (payload?.selectedPageId !== undefined && payload.selectedPageId !== null) {
        if (typeof payload.selectedPageId !== 'string' || !PAGE_ID_PATTERN.test(payload.selectedPageId.trim())) {
          throw new AppError('VALIDATION_ERROR', 'Selected Confluence page ID must be numeric.');
        }
        requestedPageId = payload.selectedPageId.trim();
      }

      const [issue, remoteLinks] = await Promise.all([
        getJiraIssue(issueKey),
        getJiraRemoteLinks(issueKey),
      ]);

      const linkedResults = await getLinkedConfluencePages(remoteLinks);
      const discovery = await discoverSpecifications(issue, linkedResults);
      const limitations = [...discovery.limitations];

      let selectedPage: NormalizedConfluencePage | null = null;
      let selectedSource: 'LINKED' | 'SEARCH' | null = null;
      const automaticallySelectedLinkedPage = getAutomaticallySelectedLinkedPage(
        discovery,
        linkedResults
      );

      if (requestedPageId) {
        const selected = await loadSelectedSpecificationPage(
          requestedPageId,
          discovery,
          linkedResults,
          getConfluencePage
        );
        selectedPage = selected.page;
        selectedSource = selected.source;
      } else if (automaticallySelectedLinkedPage) {
        selectedPage = automaticallySelectedLinkedPage;
        selectedSource = 'LINKED';
      } else if (discovery.status === 'AMBIGUOUS') {
        limitations.push('Multiple specification candidates were found. Select one to analyze.');
      } else if (discovery.usedFallbackSearch && discovery.candidates.length > 0) {
        limitations.push('Fallback search found candidate page(s). Confirm one to analyze.');
      }

      const readiness = analyzeIssueReadiness({
        issue,
        specification: selectedPage,
      });

      const mergedLimitations = Array.from(new Set([...limitations, ...readiness.limitations]));

      return toResolverSuccessResponse<IssueIntelligencePayload>({
        issue: {
          key: issue.key,
          summary: issue.summary,
          status: issue.status,
          priority: issue.priority,
        },
        discoveryStatus: discovery.status,
        usedFallbackSearch: discovery.usedFallbackSearch,
        candidates: discovery.candidates,
        selectedSpecification: selectedPage
          ? {
              pageId: selectedPage.pageId,
              title: selectedPage.title,
              url: selectedPage.url,
              source: selectedSource ?? 'SEARCH',
            }
          : null,
        readiness: {
          ...readiness,
          limitations: mergedLimitations,
        },
        limitations: mergedLimitations,
      });
    } catch (err) {
      return toResolverErrorResponse(err);
    }
  }
);

export const handler = resolver.getDefinitions();
