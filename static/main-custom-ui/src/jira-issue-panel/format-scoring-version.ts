import type { ReadinessScoringVersion } from '../../../../shared/contracts';

export function formatScoringVersion(
  version: ReadinessScoringVersion | null | undefined
): string {
  return version ? `v${version}` : 'Version unavailable';
}
