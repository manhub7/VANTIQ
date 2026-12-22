import type { DeliveryRadarPayload, ResolverResponse } from '../shared/contracts';
import { runGetSprintHealthAction } from './rovo-actions';
import {
  getActiveSprints,
  getProjectBoards,
  getSprintIssues,
} from './services/jira/software';

export async function getSprintHealth(
  payload: unknown
): Promise<ResolverResponse<DeliveryRadarPayload>> {
  return runGetSprintHealthAction(payload, {
    getProjectBoards,
    getActiveSprints,
    getSprintIssues,
  });
}
