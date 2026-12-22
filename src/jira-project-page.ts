import Resolver from '@forge/resolver';
import type {
  DeliveryRadarPayload,
  ProjectStatusResponse,
  ResolverResponse,
} from '../shared/contracts';
import {
  type GetDeliveryRadarRequest,
  resolveDeliveryRadar,
} from './analysis/delivery-health/orchestrator';
import {
  getActiveSprints,
  getProjectBoards,
  getSprintIssues,
} from './services/jira/software';
import {
  AppError,
  toResolverErrorResponse,
  toResolverSuccessResponse,
} from './utils/errors';
import { extractProjectKeyFromContext } from './validation/input';

const resolver = new Resolver();

resolver.define('getText', (req): ProjectStatusResponse => {
  const projectKey = extractProjectKeyFromContext(req.context);

  return {
    appName: 'VANTIQ',
    phase: 'Foundation',
    status: 'ready',
    projectKey,
  };
});

resolver.define(
  'getDeliveryRadar',
  async (req): Promise<ResolverResponse<DeliveryRadarPayload>> => {
    try {
      const projectKey = extractProjectKeyFromContext(req.context);
      if (!projectKey) {
        throw new AppError('VALIDATION_ERROR', 'Project key is missing from Forge context.');
      }

      const payload = req.payload as GetDeliveryRadarRequest | undefined;
      const result = await resolveDeliveryRadar(projectKey, payload, {
        getProjectBoards,
        getActiveSprints,
        getSprintIssues,
      });
      return toResolverSuccessResponse(result);
    } catch (err) {
      return toResolverErrorResponse(err);
    }
  }
);

export const handler = resolver.getDefinitions();
