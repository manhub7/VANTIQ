/**
 * Shared TypeScript contracts between the Forge backend resolvers
 * and the Custom UI React frontend.
 *
 * This module must remain free of Forge-only backend imports so it can
 * be imported safely by both backend resolvers and the React frontend.
 */

// ---------------------------------------------------------------------------
// Existing foundation contracts (preserved for current UI/handlers)
// ---------------------------------------------------------------------------

export type FetchLabelsResponse = string[];

export interface ProjectStatusResponse {
  appName: string;
  phase: string;
  status: string;
  projectKey: string | null;
}

export interface RovoMessagePayload {
  message: string;
}

export interface RovoMessageResult {
  logged: boolean;
  message: string;
}

// ---------------------------------------------------------------------------
// Core VANTIQ enums and status types
// ---------------------------------------------------------------------------

export type AnalysisStatus =
  | 'COMPLETE'
  | 'PARTIAL'
  | 'INSUFFICIENT_DATA'
  | 'FAILED';

export type FindingSeverity =
  | 'CRITICAL'
  | 'HIGH'
  | 'MEDIUM'
  | 'LOW'
  | 'INFO';

export type DeliveryClassification =
  | 'GO'
  | 'AT_RISK'
  | 'NO_GO'
  | 'UNKNOWN';

export type CategoryAssessment =
  | 'PASS'
  | 'PARTIAL'
  | 'FAIL'
  | 'NOT_ASSESSED';

export type ReadinessClassification =
  | 'READY'
  | 'NEEDS_ATTENTION'
  | 'AT_RISK'
  | 'NOT_READY'
  | 'UNKNOWN';

export type ReadinessScoringVersion = '1.2';

export interface ReadinessBreakdown {
  category: string;
  weight: number;
  assessment: CategoryAssessment;
  earnedPoints: number | null;
  explanation: string;
}

export type EvidenceSource = 'JIRA' | 'CONFLUENCE';

export type SpecificationSource = 'LINKED' | 'SEARCH';

export type SpecificationRelevance = 'HIGH' | 'MEDIUM' | 'LOW';

export type ErrorCode =
  | 'AUTHORIZATION_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'RESOURCE_NOT_FOUND'
  | 'PRODUCT_NOT_CONNECTED'
  | 'MISSING_CONFIGURATION'
  | 'RATE_LIMITED'
  | 'UPSTREAM_FAILURE'
  | 'VALIDATION_ERROR'
  | 'INSUFFICIENT_DATA'
  | 'INTERNAL_ERROR';

// ---------------------------------------------------------------------------
// Domain contracts
// ---------------------------------------------------------------------------

export interface EvidenceReference {
  source: EvidenceSource;
  id: string;
  title: string;
  url?: string;
  excerpt?: string;
}

export interface Finding {
  id: string;
  category: string;
  severity: FindingSeverity;
  title: string;
  description: string;
  recommendation?: string;
  evidence: EvidenceReference[];
}

export interface ReadinessAdvisory {
  code: 'SECURITY_REVIEW_REQUIRED';
  title: string;
  description: string;
  recommendation: string;
  evidence: EvidenceReference[];
}

export interface SpecificationCandidate {
  pageId: string;
  title: string;
  url: string;
  source: SpecificationSource;
  relevance: SpecificationRelevance;
}

export interface IssueReadinessResult {
  status: AnalysisStatus;
  issueKey: string;
  score: number | null;
  classification?: ReadinessClassification;
  coverage?: number | null;
  assessedWeight?: number;
  scoringVersion: ReadinessScoringVersion;
  breakdown?: ReadinessBreakdown[];
  advisories: ReadinessAdvisory[];
  findings: Finding[];
  evidence: EvidenceReference[];
  limitations: string[];
  analyzedAt: string | null;
}

export interface DeliverySprintSummary {
  sprintId: string;
  name: string;
  state: string;
  startDate: string | null;
  endDate: string | null;
  goal: string | null;
  daysRemaining: number | null;
}

export interface DeliveryMetrics {
  totalIssues: number;
  completedIssues: number;
  incompleteIssues: number;
  completionRate: number | null;
  overdueCount: number;
  unassignedCount: number;
  blockedCount: number;
}

export interface DeliveryHealthResult {
  status: AnalysisStatus;
  projectKey: string;
  classification: DeliveryClassification;
  sprint?: DeliverySprintSummary | null;
  metrics?: DeliveryMetrics | null;
  findings: Finding[];
  limitations: string[];
  analyzedAt: string | null;
}

// ---------------------------------------------------------------------------
// Standard resolver response and error contracts
// ---------------------------------------------------------------------------

export interface ResolverError {
  code: ErrorCode;
  message: string;
  retryable: boolean;
}

export type ResolverResponse<T> =
  | {
      success: true;
      data: T;
    }
  | {
      success: false;
      error: ResolverError;
    };

export interface IssueSummaryMeta {
  key: string;
  summary: string | null;
  status: string | null;
  priority: string | null;
}

export interface IssueIntelligenceCandidate extends SpecificationCandidate {
  spaceKey: string | null;
  excerpt: string | null;
  lastModified: string | null;
  rationale: string;
}

export interface IssueIntelligencePayload {
  issue: IssueSummaryMeta;
  discoveryStatus: 'FOUND' | 'AMBIGUOUS' | 'NOT_FOUND' | 'INACCESSIBLE';
  usedFallbackSearch: boolean;
  candidates: IssueIntelligenceCandidate[];
  selectedSpecification: {
    pageId: string;
    title: string | null;
    url: string | null;
    source: SpecificationSource;
  } | null;
  readiness: IssueReadinessResult;
  limitations: string[];
}

export interface DeliveryBoardOption {
  id: string;
  name: string;
  type: string | null;
}

export interface DeliverySprintOption {
  id: string;
  name: string;
  state: string;
  startDate: string | null;
  endDate: string | null;
  goal: string | null;
}

export type DeliveryRadarState =
  | 'READY'
  | 'NO_BOARD'
  | 'BOARD_SELECTION_REQUIRED'
  | 'NO_ACTIVE_SPRINT'
  | 'SPRINT_SELECTION_REQUIRED';

export interface DeliveryRadarPayload {
  projectKey: string;
  state: DeliveryRadarState;
  boards: DeliveryBoardOption[];
  selectedBoardId: string | null;
  sprints: DeliverySprintOption[];
  selectedSprintId: string | null;
  delivery: DeliveryHealthResult | null;
  limitations: string[];
}

export interface ResolverContracts {
  fetchLabels: {
    request: Record<string, never> | undefined;
    response: FetchLabelsResponse;
  };
  getText: {
    request: Record<string, unknown> | undefined;
    response: ProjectStatusResponse;
  };
  getIssueIntelligence: {
    request: { selectedPageId?: string } | undefined;
    response: ResolverResponse<IssueIntelligencePayload>;
  };
  getDeliveryRadar: {
    request: { boardId?: string; sprintId?: string } | undefined;
    response: ResolverResponse<DeliveryRadarPayload>;
  };
  getIssueReadiness: {
    request: { issueKey?: string } | undefined;
    response: ResolverResponse<IssueReadinessResult>;
  };
  getSpecificationCandidates: {
    request: { issueKey?: string } | undefined;
    response: ResolverResponse<SpecificationCandidate[]>;
  };
  getDeliveryHealth: {
    request: { projectKey?: string } | undefined;
    response: ResolverResponse<DeliveryHealthResult>;
  };
  getSprintHealth: {
    request: { projectKey: string; boardId?: string; sprintId?: string };
    response: ResolverResponse<DeliveryRadarPayload>;
  };
}
