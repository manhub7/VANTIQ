import type { NormalizedRemoteLink } from '../jira/types';

export interface LinkedConfluenceReference {
  pageId: string;
  title: string | null;
  url: string;
  sourceLinks: NormalizedRemoteLink[];
}

export interface NormalizedConfluencePage {
  pageId: string;
  title: string | null;
  url: string | null;
  spaceId: string | null;
  version: number | null;
  bodyText: string | null;
  retrievedAt: string;
}

export interface LinkedConfluencePageResult {
  pageId: string;
  sourceLinks: NormalizedRemoteLink[];
  status: 'LOADED' | 'INACCESSIBLE' | 'NOT_FOUND' | 'FAILED';
  page: NormalizedConfluencePage | null;
  errorCode: string | null;
}
