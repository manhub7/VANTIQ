import type { ErrorCode, ResolverError, ResolverResponse } from '../../shared/contracts';

const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  AUTHORIZATION_REQUIRED: 'Authorization is required to perform this action.',
  PERMISSION_DENIED: 'You do not have permission to access this resource.',
  RESOURCE_NOT_FOUND: 'The requested resource could not be found.',
  PRODUCT_NOT_CONNECTED: 'The required Atlassian product is not connected.',
  MISSING_CONFIGURATION: 'Required application configuration is missing.',
  RATE_LIMITED: 'The service is temporarily rate limited. Please retry shortly.',
  UPSTREAM_FAILURE: 'An upstream Atlassian service request failed.',
  VALIDATION_ERROR: 'The request payload is invalid.',
  INSUFFICIENT_DATA: 'There is insufficient data to complete the analysis.',
  INTERNAL_ERROR: 'An unexpected internal error occurred.',
};

const RETRYABLE_CODES: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'RATE_LIMITED',
  'UPSTREAM_FAILURE',
]);

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly httpStatus?: number;

  constructor(
    code: ErrorCode,
    message?: string,
    options?: { retryable?: boolean; httpStatus?: number }
  ) {
    super(message ?? DEFAULT_MESSAGES[code]);
    this.name = 'AppError';
    this.code = code;
    this.retryable = options?.retryable ?? RETRYABLE_CODES.has(code);
    this.httpStatus = options?.httpStatus;
  }
}

export function createResolverError(
  code: ErrorCode,
  message?: string,
  retryable?: boolean
): ResolverError {
  return {
    code,
    message: message ?? DEFAULT_MESSAGES[code],
    retryable: retryable ?? RETRYABLE_CODES.has(code),
  };
}

export function mapHttpStatusToErrorCode(status: number): ErrorCode {
  if (status === 401) return 'AUTHORIZATION_REQUIRED';
  if (status === 403) return 'PERMISSION_DENIED';
  if (status === 404) return 'RESOURCE_NOT_FOUND';
  if (status === 429) return 'RATE_LIMITED';
  if (status >= 400 && status < 500) return 'VALIDATION_ERROR';
  if (status >= 500) return 'UPSTREAM_FAILURE';
  return 'INTERNAL_ERROR';
}

export function toResolverSuccessResponse<T>(data: T): ResolverResponse<T> {
  return { success: true, data };
}

/**
 * Converts any thrown value into a safe, standardized ResolverResponse.
 * Never exposes stack traces, raw Atlassian error bodies, tokens, or secrets.
 */
export function toResolverErrorResponse(err: unknown): ResolverResponse<never> {
  if (err instanceof AppError) {
    return {
      success: false,
      error: createResolverError(err.code, err.message, err.retryable),
    };
  }

  return {
    success: false,
    error: createResolverError('INTERNAL_ERROR'),
  };
}
