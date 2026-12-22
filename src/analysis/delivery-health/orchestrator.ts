import type { DeliveryRadarPayload } from '../../../shared/contracts';
import type {
  NormalizedBoard,
  NormalizedSprint,
  NormalizedSprintIssue,
} from '../../services/jira/software';
import { AppError } from '../../utils/errors';
import { analyzeDeliveryHealth } from './analyzer';

export interface GetDeliveryRadarRequest {
  boardId?: unknown;
  sprintId?: unknown;
}

export interface DeliveryRadarDeps {
  getProjectBoards: (projectKey: string) => Promise<NormalizedBoard[]>;
  getActiveSprints: (boardId: string) => Promise<NormalizedSprint[]>;
  getSprintIssues: (sprintId: string) => Promise<NormalizedSprintIssue[]>;
}

const NUMERIC_ID_PATTERN = /^\d+$/;

function parseOptionalNumericId(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string' || !NUMERIC_ID_PATTERN.test(value.trim())) {
    throw new AppError('VALIDATION_ERROR', `${label} must be a numeric string.`);
  }
  return value.trim();
}

export async function resolveDeliveryRadar(
  projectKey: string,
  payload: GetDeliveryRadarRequest | undefined,
  deps: DeliveryRadarDeps
): Promise<DeliveryRadarPayload> {
  const requestedBoardId = parseOptionalNumericId(payload?.boardId, 'Board ID');
  const requestedSprintId = parseOptionalNumericId(payload?.sprintId, 'Sprint ID');

  const boards = await deps.getProjectBoards(projectKey);
  if (boards.length === 0) {
    return {
      projectKey,
      state: 'NO_BOARD',
      boards: [],
      selectedBoardId: null,
      sprints: [],
      selectedSprintId: null,
      delivery: null,
      limitations: ['No accessible Scrum board was found for this project.'],
    };
  }

  let selectedBoard: NormalizedBoard | null = null;
  if (requestedBoardId) {
    selectedBoard = boards.find((b) => b.id === requestedBoardId) ?? null;
    if (!selectedBoard) {
      throw new AppError('RESOURCE_NOT_FOUND', 'Selected board was not found in this project.');
    }
  } else if (boards.length === 1) {
    selectedBoard = boards[0];
  } else {
    return {
      projectKey,
      state: 'BOARD_SELECTION_REQUIRED',
      boards,
      selectedBoardId: null,
      sprints: [],
      selectedSprintId: null,
      delivery: null,
      limitations: ['Multiple Scrum boards exist. Select a board to inspect active sprints.'],
    };
  }

  const sprints = await deps.getActiveSprints(selectedBoard.id);
  if (sprints.length === 0) {
    return {
      projectKey,
      state: 'NO_ACTIVE_SPRINT',
      boards,
      selectedBoardId: selectedBoard.id,
      sprints: [],
      selectedSprintId: null,
      delivery: null,
      limitations: [`No active sprint found on board "${selectedBoard.name}".`],
    };
  }

  let selectedSprint: NormalizedSprint | null = null;
  if (requestedSprintId) {
    selectedSprint = sprints.find((s) => s.id === requestedSprintId) ?? null;
    if (!selectedSprint) {
      throw new AppError('RESOURCE_NOT_FOUND', 'Selected active sprint was not found on this board.');
    }
  } else if (sprints.length === 1) {
    selectedSprint = sprints[0];
  } else {
    return {
      projectKey,
      state: 'SPRINT_SELECTION_REQUIRED',
      boards,
      selectedBoardId: selectedBoard.id,
      sprints,
      selectedSprintId: null,
      delivery: null,
      limitations: ['Multiple active sprints exist. Select a sprint to analyze delivery health.'],
    };
  }

  const issues = await deps.getSprintIssues(selectedSprint.id);
  const delivery = analyzeDeliveryHealth({
    projectKey,
    sprint: selectedSprint,
    issues,
  });

  return {
    projectKey,
    state: 'READY',
    boards,
    selectedBoardId: selectedBoard.id,
    sprints,
    selectedSprintId: selectedSprint.id,
    delivery,
    limitations: delivery.limitations,
  };
}
