import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AppError,
  mapHttpStatusToErrorCode,
  toResolverErrorResponse,
  toResolverSuccessResponse,
} from '../src/utils/errors.ts';
import type { ResolverContracts } from '../shared/contracts.ts';
import {
  extractIssueKeyFromContext,
  extractProjectKeyFromContext,
  validateIssueKey,
  validateProjectKey,
  validateRovoMessagePayload,
} from '../src/validation/input.ts';

describe('input validation', () => {
  it('validates and normalizes issue keys', () => {
    assert.deepEqual(validateIssueKey('van-123'), { ok: true, value: 'VAN-123' });
    assert.deepEqual(validateIssueKey('  PROJ_1-42  '), { ok: true, value: 'PROJ_1-42' });
    assert.equal(validateIssueKey('').ok, false);
    assert.equal(validateIssueKey('INVALID').ok, false);
    assert.equal(validateIssueKey(123).ok, false);
  });

  it('validates and normalizes project keys', () => {
    assert.deepEqual(validateProjectKey('vani'), { ok: true, value: 'VANI' });
    assert.deepEqual(validateProjectKey('APP_2'), { ok: true, value: 'APP_2' });
    assert.equal(validateProjectKey('').ok, false);
    assert.equal(validateProjectKey('123-BAD').ok, false);
  });

  it('validates Rovo message payloads', () => {
    assert.deepEqual(validateRovoMessagePayload({ message: '  hello  ' }), {
      ok: true,
      value: { message: 'hello' },
    });
    assert.equal(validateRovoMessagePayload({ message: '   ' }).ok, false);
    assert.equal(validateRovoMessagePayload(null).ok, false);
  });

  it('extracts issue and project keys safely from Forge context', () => {
    assert.equal(
      extractIssueKeyFromContext({ extension: { issue: { key: 'van-7' } } }),
      'VAN-7'
    );
    assert.equal(extractIssueKeyFromContext({ extension: {} }), null);
    assert.equal(
      extractProjectKeyFromContext({ extension: { project: { key: 'van' } } }),
      'VAN'
    );
    assert.equal(extractProjectKeyFromContext(undefined), null);
  });
});

describe('error mapping and resolver responses', () => {
  it('models Rovo sprint health selectors and Delivery Radar response', () => {
    const requestWithoutSelections: ResolverContracts['getSprintHealth']['request'] = {
      projectKey: 'VAN',
    };
    const request: ResolverContracts['getSprintHealth']['request'] = {
      projectKey: 'VAN',
      boardId: '42',
      sprintId: '108',
    };
    const response: ResolverContracts['getSprintHealth']['response'] = {
      success: true,
      data: {
        projectKey: 'VAN',
        state: 'BOARD_SELECTION_REQUIRED',
        boards: [{ id: '42', name: 'VAN Scrum', type: 'scrum' }],
        selectedBoardId: null,
        sprints: [],
        selectedSprintId: null,
        delivery: null,
        limitations: [],
      },
    };

    assert.deepEqual(requestWithoutSelections, { projectKey: 'VAN' });
    assert.deepEqual(request, {
      projectKey: 'VAN',
      boardId: '42',
      sprintId: '108',
    });
    assert.equal(response.success, true);
    if (response.success) {
      assert.equal(response.data.state, 'BOARD_SELECTION_REQUIRED');
      assert.equal(response.data.boards[0]?.id, '42');
      assert.equal(response.data.delivery, null);
    }
  });

  it('maps HTTP statuses to application error codes', () => {
    assert.equal(mapHttpStatusToErrorCode(401), 'AUTHORIZATION_REQUIRED');
    assert.equal(mapHttpStatusToErrorCode(403), 'PERMISSION_DENIED');
    assert.equal(mapHttpStatusToErrorCode(404), 'RESOURCE_NOT_FOUND');
    assert.equal(mapHttpStatusToErrorCode(429), 'RATE_LIMITED');
    assert.equal(mapHttpStatusToErrorCode(502), 'UPSTREAM_FAILURE');
  });

  it('wraps success responses consistently', () => {
    assert.deepEqual(toResolverSuccessResponse({ ok: true }), {
      success: true,
      data: { ok: true },
    });
  });

  it('sanitizes unexpected errors without exposing raw messages or secrets', () => {
    const res = toResolverErrorResponse(new Error('secret-token-xyz'));
    assert.equal(res.success, false);
    if (!res.success) {
      assert.equal(res.error.code, 'INTERNAL_ERROR');
      assert.equal(res.error.retryable, false);
      assert.equal(res.error.message.includes('secret-token-xyz'), false);
    }
  });

  it('preserves structured AppError details', () => {
    const res = toResolverErrorResponse(
      new AppError('RATE_LIMITED', 'Slow down', { httpStatus: 429 })
    );
    assert.deepEqual(res, {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Slow down',
        retryable: true,
      },
    });
  });
});
