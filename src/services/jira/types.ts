export interface NormalizedJiraUser {
  accountId: string | null;
  displayName: string | null;
}

export interface NormalizedJiraIssueLink {
  id: string;
  relation: 'inward' | 'outward' | 'unknown';
  type: string | null;
  linkedIssueKey: string | null;
  linkedIssueSummary: string | null;
  linkedIssueStatus: string | null;
}

export interface NormalizedJiraIssue {
  key: string;
  summary: string | null;
  description: string | null;
  status: string | null;
  issueType: string | null;
  priority: string | null;
  assignee: NormalizedJiraUser | null;
  reporter: NormalizedJiraUser | null;
  labels: string[];
  created: string | null;
  updated: string | null;
  dueDate: string | null;
  parentKey: string | null;
  issueLinks: NormalizedJiraIssueLink[];
}

export interface NormalizedRemoteLink {
  id: string | null;
  globalId: string | null;
  title: string | null;
  url: string | null;
  applicationType: string | null;
  applicationName: string | null;
  relationship: string | null;
}
