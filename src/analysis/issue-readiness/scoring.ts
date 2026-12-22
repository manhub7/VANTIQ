import type {
  AnalysisStatus,
  CategoryAssessment,
  ReadinessBreakdown,
  ReadinessClassification,
  ReadinessScoringVersion,
} from '../../../shared/contracts';

export const SCORING_VERSION: ReadinessScoringVersion = '1.2';
export const MINIMUM_ASSESSED_COVERAGE = 60;

export const CATEGORY_WEIGHTS = {
  specificationAlignment: 30,
  acceptanceCriteria: 20,
  qaTestingHygiene: 20,
  securityHygiene: 15,
  dependencyHygiene: 15,
} as const;

export const CATEGORY_LABELS = {
  specificationAlignment: 'Specification alignment',
  acceptanceCriteria: 'Acceptance criteria',
  qaTestingHygiene: 'QA and testing hygiene',
  securityHygiene: 'Security hygiene',
  dependencyHygiene: 'Dependency and implementation hygiene',
} as const;

export interface CategoryEvaluation {
  key: keyof typeof CATEGORY_WEIGHTS;
  assessment: CategoryAssessment;
  explanation: string;
}

export interface ComputedReadiness {
  status: AnalysisStatus;
  score: number | null;
  classification: ReadinessClassification;
  assessedWeight: number;
  coverage: number;
  scoringVersion: ReadinessScoringVersion;
  breakdown: ReadinessBreakdown[];
}

export function earnedPointsForAssessment(
  weight: number,
  assessment: CategoryAssessment
): number | null {
  switch (assessment) {
    case 'PASS':
      return weight;
    case 'PARTIAL':
      return weight * 0.5;
    case 'FAIL':
      return 0;
    case 'NOT_ASSESSED':
      return null;
  }
}

export function classifyReadinessScore(
  score: number | null,
  hasCriticalFinding: boolean
): ReadinessClassification {
  if (score === null) return 'UNKNOWN';
  if (score >= 85) {
    return hasCriticalFinding ? 'NEEDS_ATTENTION' : 'READY';
  }
  if (score >= 70) return 'NEEDS_ATTENTION';
  if (score >= 50) return 'AT_RISK';
  return 'NOT_READY';
}

export function computeReadinessScore(
  evaluations: readonly CategoryEvaluation[],
  options: {
    hasEssentialIssueData: boolean;
    hasCriticalFinding: boolean;
  }
): ComputedReadiness {
  let assessedWeight = 0;
  let earnedPoints = 0;
  let specAssessed = false;

  const breakdown: ReadinessBreakdown[] = evaluations.map((ev) => {
    const weight = CATEGORY_WEIGHTS[ev.key];
    const points = earnedPointsForAssessment(weight, ev.assessment);
    if (points !== null) {
      assessedWeight += weight;
      earnedPoints += points;
      if (ev.key === 'specificationAlignment') {
        specAssessed = true;
      }
    }
    return {
      category: CATEGORY_LABELS[ev.key],
      weight,
      assessment: ev.assessment,
      earnedPoints: points,
      explanation: ev.explanation,
    };
  });

  const coverage = assessedWeight;

  if (
    !options.hasEssentialIssueData ||
    !specAssessed ||
    coverage < MINIMUM_ASSESSED_COVERAGE
  ) {
    return {
      status: 'INSUFFICIENT_DATA',
      score: null,
      classification: 'UNKNOWN',
      assessedWeight,
      coverage,
      scoringVersion: SCORING_VERSION,
      breakdown,
    };
  }

  const score = Math.round((earnedPoints / assessedWeight) * 100);
  const classification = classifyReadinessScore(score, options.hasCriticalFinding);
  const status: AnalysisStatus = coverage === 100 ? 'COMPLETE' : 'PARTIAL';

  return {
    status,
    score,
    classification,
    assessedWeight,
    coverage,
    scoringVersion: SCORING_VERSION,
    breakdown,
  };
}
