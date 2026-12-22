import type { ResolverError, RovoMessagePayload } from '../../shared/contracts';
import { createResolverError } from '../utils/errors';

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: ResolverError };

const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]*-\d+$/;
const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]*$/;

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateIssueKey(value: unknown): ValidationResult<string> {
  if (!isNonEmptyString(value)) {
    return {
      ok: false,
      error: createResolverError('VALIDATION_ERROR', 'Issue key must be a non-empty string.'),
    };
  }

  const normalized = value.trim().toUpperCase();
  if (!ISSUE_KEY_PATTERN.test(normalized)) {
    return {
      ok: false,
      error: createResolverError('VALIDATION_ERROR', 'Issue key format is invalid.'),
    };
  }

  return { ok: true, value: normalized };
}

export function validateProjectKey(value: unknown): ValidationResult<string> {
  if (!isNonEmptyString(value)) {
    return {
      ok: false,
      error: createResolverError('VALIDATION_ERROR', 'Project key must be a non-empty string.'),
    };
  }

  const normalized = value.trim().toUpperCase();
  if (!PROJECT_KEY_PATTERN.test(normalized)) {
    return {
      ok: false,
      error: createResolverError('VALIDATION_ERROR', 'Project key format is invalid.'),
    };
  }

  return { ok: true, value: normalized };
}

export function validateRovoMessagePayload(
  payload: unknown
): ValidationResult<RovoMessagePayload> {
  if (typeof payload !== 'object' || payload === null) {
    return {
      ok: false,
      error: createResolverError('VALIDATION_ERROR', 'Payload must be an object.'),
    };
  }

  const rawMessage = (payload as Record<string, unknown>).message;
  if (!isNonEmptyString(rawMessage)) {
    return {
      ok: false,
      error: createResolverError('VALIDATION_ERROR', 'Message must be a non-empty string.'),
    };
  }

  return { ok: true, value: { message: rawMessage.trim() } };
}

export function extractIssueKeyFromContext(context: unknown): string | null {
  if (typeof context !== 'object' || context === null) return null;
  const extension = (context as Record<string, unknown>).extension;
  if (typeof extension !== 'object' || extension === null) return null;
  const issue = (extension as Record<string, unknown>).issue;
  if (typeof issue !== 'object' || issue === null) return null;
  const key = (issue as Record<string, unknown>).key;
  const result = validateIssueKey(key);
  return result.ok ? result.value : null;
}

export function extractProjectKeyFromContext(context: unknown): string | null {
  if (typeof context !== 'object' || context === null) return null;
  const extension = (context as Record<string, unknown>).extension;
  if (typeof extension !== 'object' || extension === null) return null;
  const project = (extension as Record<string, unknown>).project;
  if (typeof project !== 'object' || project === null) return null;
  const key = (project as Record<string, unknown>).key;
  const result = validateProjectKey(key);
  return result.ok ? result.value : null;
}
