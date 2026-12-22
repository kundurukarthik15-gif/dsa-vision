import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  ApiHttpError,
  fetchMyProfile,
  updateMyDisplayName,
  fetchUserProgress,
  saveProblemProgress,
} from '../index.js';
import { buildApiUrl } from '../httpClient.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockJsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    json: async () => body,
  } as Response;
}

describe('Frontend Auth & Progress API Clients', () => {
  it('sends Bearer token to GET /api/me and returns profile + user', async () => {
    const fetchMock = vi.fn(async () =>
      mockJsonResponse(200, {
        profile: {
          id: 'user-1',
          display_name: 'Alice',
          role: 'student',
          created_at: '2026-12-07T00:00:00Z',
          updated_at: '2026-12-07T00:00:00Z',
        },
        user: { id: 'user-1', email: 'alice@example.com' },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await fetchMyProfile('access-token-123');
    expect(result.profile.display_name).toBe('Alice');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/me',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer access-token-123' },
      })
    );
  });

  it('sends only display_name on PATCH /api/me (never user_id or role)', async () => {
    const fetchMock = vi.fn(async () =>
      mockJsonResponse(200, {
        profile: {
          id: 'user-1',
          display_name: 'Alice Updated',
          role: 'student',
          created_at: '2026-12-07T00:00:00Z',
          updated_at: '2026-12-07T01:00:00Z',
        },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const profile = await updateMyDisplayName('access-token-123', 'Alice Updated');
    expect(profile.display_name).toBe('Alice Updated');

    const callInit = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(callInit.method).toBe('PATCH');
    expect(callInit.headers).toEqual({
      Authorization: 'Bearer access-token-123',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(callInit.body))).toEqual({ display_name: 'Alice Updated' });
  });

  it('fetches and saves /api/progress without sending user_id or role', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          progress: [
            {
              id: 'prog-1',
              user_id: 'user-1',
              problem_id: 'prob-1',
              status: 'in_progress',
              last_step_index: 3,
              completed_at: null,
              created_at: '2026-12-07T00:00:00Z',
              updated_at: '2026-12-07T00:00:00Z',
              problem: {
                id: 'prob-1',
                slug: 'array-linear-search',
                title: 'Linear Search',
                category: 'dsa',
              },
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          progress: {
            id: 'prog-1',
            user_id: 'user-1',
            problem_id: 'prob-1',
            status: 'completed',
            last_step_index: 5,
            completed_at: '2026-12-07T01:00:00Z',
            created_at: '2026-12-07T00:00:00Z',
            updated_at: '2026-12-07T01:00:00Z',
          },
        })
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const list = await fetchUserProgress('token-abc');
    expect(list).toHaveLength(1);
    expect(list[0].problem.slug).toBe('array-linear-search');

    const saved = await saveProblemProgress('token-abc', 'array-linear-search', {
      status: 'completed',
      last_step_index: 5,
    });
    expect(saved.status).toBe('completed');

    const putInit = (fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1];
    expect(putInit.method).toBe('PUT');
    const parsedPutBody = JSON.parse(String(putInit.body));
    expect(parsedPutBody).toEqual({ status: 'completed', last_step_index: 5 });
    expect('user_id' in parsedPutBody).toBe(false);
    expect('role' in parsedPutBody).toBe(false);
  });

  it('throws typed ApiHttpError for 401, 403, and 404 responses', async () => {
    for (const status of [401, 403, 404]) {
      globalThis.fetch = vi.fn(async () =>
        mockJsonResponse(status, { message: `Status ${status} error` })
      ) as typeof fetch;

      let caught: unknown;
      try {
        await fetchMyProfile('token-abc');
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ApiHttpError);
      expect((caught as ApiHttpError).status).toBe(status);
      expect((caught as ApiHttpError).message).toBe(`Status ${status} error`);
    }
  });

  it('builds relative paths locally and prefixes normalized VITE_API_BASE_URL in production', () => {
    expect(buildApiUrl('/api/visualizers/123', '')).toBe('/api/visualizers/123');
    expect(
      buildApiUrl('/api/visualizers/123', 'https://dsa-vision-api.up.railway.app/')
    ).toBe('https://dsa-vision-api.up.railway.app/api/visualizers/123');
    expect(
      buildApiUrl('api/generator/status', 'https://api.example.com')
    ).toBe('https://api.example.com/api/generator/status');
  });
});
