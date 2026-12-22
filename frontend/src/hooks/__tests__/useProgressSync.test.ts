import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { useProgressSync, type UseProgressSyncOptions } from '../useProgressSync.js';
import { renderHook } from '../../api/__tests__/testUtils.js';
import { generateLinearSearchTrace } from '../../generators/linearSearchTrace.js';
import { generateBubbleSortTrace } from '../../generators/bubbleSort.js';
import type { Trace } from '../../types/vep.js';
import type { UserProgressWithProblem, UserProgressRow, ProgressStatus } from '../../api/progress.js';

const originalFetch = globalThis.fetch;

function mockJsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    json: async () => body,
  } as Response;
}

function makeProgressWithProblem(
  userId: string,
  slug: string,
  status: ProgressStatus,
  lastStepIndex: number
): UserProgressWithProblem {
  return {
    id: `prog-${userId}-${slug}`,
    user_id: userId,
    problem_id: `prob-${slug}`,
    status,
    last_step_index: lastStepIndex,
    completed_at: status === 'completed' ? '2026-12-09T10:00:00Z' : null,
    created_at: '2026-12-09T09:00:00Z',
    updated_at: '2026-12-09T10:00:00Z',
    problem: {
      id: `prob-${slug}`,
      slug,
      title: slug,
      category: 'dsa',
    },
  };
}

function makeProgressRow(
  userId: string,
  slug: string,
  status: ProgressStatus,
  lastStepIndex: number
): UserProgressRow {
  return {
    id: `prog-${userId}-${slug}`,
    user_id: userId,
    problem_id: `prob-${slug}`,
    status,
    last_step_index: lastStepIndex,
    completed_at: status === 'completed' ? '2026-12-09T10:00:00Z' : null,
    created_at: '2026-12-09T09:00:00Z',
    updated_at: '2026-12-09T10:00:00Z',
  };
}

describe('useProgressSync', () => {
  let linearTrace: Trace;
  let bubbleTrace: Trace;

  beforeEach(() => {
    vi.useFakeTimers();
    linearTrace = { ...generateLinearSearchTrace({ array: [5, 2, 9, 1], target: 9 }), id: 'array-linear-search' };
    bubbleTrace = generateBubbleSortTrace([5, 2, 9, 1]);
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('allows guest playback without API requests and prompts on manual save', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    const goToStep = vi.fn();
    const onAuthPrompt = vi.fn();

    const baseProps: UseProgressSyncOptions = {
      userId: null,
      accessToken: null,
      selectedAlgorithm: 'array-linear-search',
      trace: linearTrace,
      traceLoading: false,
      currentStep: 0,
      goToStep,
      onAuthPrompt,
      debounceMs: 300,
    };

    const hook = await renderHook((props) => useProgressSync(props), baseProps);

    expect(hook.current.activeSavedProgress).toBeNull();
    expect(hook.current.progressLoaded).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    await hook.rerender({ ...baseProps, currentStep: 2 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(goToStep).not.toHaveBeenCalled();

    await act(async () => {
      await hook.current.saveProgress({});
    });
    expect(onAuthPrompt).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();

    await hook.unmount();
  });

  it('restores saved step on load and on algorithm switching without duplicate PUTs', async () => {
    const aliceLinear = makeProgressWithProblem('alice', 'array-linear-search', 'in_progress', 2);
    const aliceBubble = makeProgressWithProblem('alice', 'bubble-sort', 'in_progress', 3);

    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/progress') {
        return mockJsonResponse(200, { progress: [aliceLinear, aliceBubble] });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const goToStep = vi.fn();
    const baseProps: UseProgressSyncOptions = {
      userId: 'alice',
      accessToken: 'tok-alice',
      selectedAlgorithm: 'array-linear-search',
      trace: linearTrace,
      traceLoading: false,
      currentStep: 0,
      goToStep,
      debounceMs: 300,
    };

    const hook = await renderHook((props) => useProgressSync(props), baseProps);

    // Flush async GET /api/progress
    await act(async () => {
      await Promise.resolve();
    });

    expect(goToStep).toHaveBeenCalledWith(2);
    expect(hook.current.activeSavedProgress?.last_step_index).toBe(2);

    // Parent updates currentStep to restored step 2 -> should NOT schedule a redundant PUT
    await hook.rerender({ ...baseProps, currentStep: 2 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Token refresh for same user should not re-fetch or disrupt step
    await hook.rerender({ ...baseProps, accessToken: 'tok-alice-refreshed', currentStep: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Switch to bubble-sort: while traceLoading=true and old trace still in store, do nothing
    await hook.rerender({
      ...baseProps,
      selectedAlgorithm: 'bubble-sort',
      trace: linearTrace,
      traceLoading: true,
      currentStep: 2,
    });
    expect(goToStep).toHaveBeenCalledTimes(1);

    // New bubble-sort trace finishes loading at step 0 -> restores step 3
    await hook.rerender({
      ...baseProps,
      selectedAlgorithm: 'bubble-sort',
      trace: bubbleTrace,
      traceLoading: false,
      currentStep: 0,
    });
    expect(goToStep).toHaveBeenLastCalledWith(3);
    expect(hook.current.activeSavedProgress?.last_step_index).toBe(3);

    await hook.unmount();
  });

  it('debounces rapid step changes, prevents duplicates, and marks final step completed', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/progress' && init?.method === 'GET') {
        return mockJsonResponse(200, { progress: [] });
      }
      if (url === '/api/progress/array-linear-search' && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        return mockJsonResponse(200, {
          progress: makeProgressRow('alice', 'array-linear-search', body.status, body.last_step_index),
        });
      }
      throw new Error(`Unexpected call: ${init?.method} ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const props: UseProgressSyncOptions = {
      userId: 'alice',
      accessToken: 'tok-alice',
      selectedAlgorithm: 'linear-search', // Also tests legacy slug normalization
      trace: linearTrace,
      traceLoading: false,
      currentStep: 0,
      goToStep: vi.fn(),
      debounceMs: 300,
    };

    const hook = await renderHook((p) => useProgressSync(p), props);
    await act(async () => {
      await Promise.resolve();
    });

    // Rapid steps 1 -> 2 -> 3 within debounce window
    await hook.rerender({ ...props, currentStep: 1 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    await hook.rerender({ ...props, currentStep: 2 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    await hook.rerender({ ...props, currentStep: 3 });

    // Not saved yet before debounce completes
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    // Single coalesced PUT for step 3
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const put1Body = JSON.parse(String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body));
    expect(put1Body).toEqual({
      status: 'in_progress',
      last_step_index: 3,
      reset: false,
    });
    expect(hook.current.activeSavedProgress?.status).toBe('in_progress');
    expect(hook.current.activeSavedProgress?.last_step_index).toBe(3);

    // Rerender at same step 3 -> no duplicate PUT
    await hook.rerender({ ...props, currentStep: 3 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Advance to final step -> marks completed
    const finalStep = linearTrace.steps.length - 1;
    await hook.rerender({ ...props, currentStep: finalStep });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const put2Body = JSON.parse(String((fetchMock.mock.calls[2] as [string, RequestInit])[1].body));
    expect(put2Body).toEqual({
      status: 'completed',
      last_step_index: finalStep,
      reset: false,
    });
    expect(hook.current.activeSavedProgress?.status).toBe('completed');

    await hook.unmount();
  });

  it('preserves completed status on backward steps and suppresses immediate re-save after explicit reset', async () => {
    const completedRow = makeProgressWithProblem('alice', 'bubble-sort', 'completed', 5);
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/progress' && init?.method === 'GET') {
        return mockJsonResponse(200, { progress: [completedRow] });
      }
      if (url === '/api/progress/bubble-sort' && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        return mockJsonResponse(200, {
          progress: makeProgressRow('alice', 'bubble-sort', body.status, body.last_step_index),
        });
      }
      throw new Error(`Unexpected call: ${init?.method} ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const goToStep = vi.fn();
    const props: UseProgressSyncOptions = {
      userId: 'alice',
      accessToken: 'tok-alice',
      selectedAlgorithm: 'bubble-sort',
      trace: bubbleTrace,
      traceLoading: false,
      currentStep: 0,
      goToStep,
      debounceMs: 300,
    };

    const hook = await renderHook((p) => useProgressSync(p), props);
    await act(async () => {
      await Promise.resolve();
    });
    expect(goToStep).toHaveBeenCalledWith(5);

    // User scrubs back to step 2 -> should preserve status: 'completed'
    await hook.rerender({ ...props, currentStep: 2 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    const backBody = JSON.parse(String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body));
    expect(backBody).toEqual({
      status: 'completed',
      last_step_index: 2,
      reset: false,
    });

    // Explicit Reset Saved while still at step 2
    await act(async () => {
      await hook.current.saveProgress({ reset: true });
    });
    const resetBody = JSON.parse(String((fetchMock.mock.calls[2] as [string, RequestInit])[1].body));
    expect(resetBody).toEqual({
      status: 'not_started',
      last_step_index: 0,
      reset: true,
    });
    expect(hook.current.activeSavedProgress?.status).toBe('not_started');

    // Staying at step 2 after reset must NOT trigger an auto re-save
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Moving to a new step (step 3) resumes auto-sync
    await hook.rerender({ ...props, currentStep: 3 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const resumeBody = JSON.parse(String((fetchMock.mock.calls[3] as [string, RequestInit])[1].body));
    expect(resumeBody).toEqual({
      status: 'in_progress',
      last_step_index: 3,
      reset: false,
    });

    await hook.unmount();
  });

  it('isolates progress across user switches and discards stale in-flight responses', async () => {
    let resolveAlicePut!: (res: Response) => void;
    const alicePutPromise = new Promise<Response>((resolve) => {
      resolveAlicePut = resolve;
    });

    const aliceRow = makeProgressWithProblem('alice', 'array-linear-search', 'in_progress', 2);

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      if (url === '/api/progress' && init?.method === 'GET') {
        if (auth === 'Bearer tok-alice') {
          return mockJsonResponse(200, { progress: [aliceRow] });
        }
        return mockJsonResponse(200, { progress: [] });
      }
      if (url === '/api/progress/array-linear-search' && init?.method === 'PUT') {
        if (auth === 'Bearer tok-alice') {
          return alicePutPromise;
        }
        const body = JSON.parse(String(init?.body));
        return mockJsonResponse(200, {
          progress: makeProgressRow('bob', 'array-linear-search', body.status, body.last_step_index),
        });
      }
      throw new Error(`Unexpected call: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const goToStep = vi.fn();
    const aliceProps: UseProgressSyncOptions = {
      userId: 'alice',
      accessToken: 'tok-alice',
      selectedAlgorithm: 'array-linear-search',
      trace: linearTrace,
      traceLoading: false,
      currentStep: 0,
      goToStep,
      debounceMs: 200,
    };

    const hook = await renderHook((p) => useProgressSync(p), aliceProps);
    await act(async () => {
      await Promise.resolve();
    });
    expect(hook.current.activeSavedProgress?.user_id).toBe('alice');

    // Alice advances to step 3 -> PUT in flight
    await hook.rerender({ ...aliceProps, currentStep: 3 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    // Switch immediately to Bob while Alice's PUT is still pending and step=3 is on canvas
    const bobProps: UseProgressSyncOptions = {
      ...aliceProps,
      userId: 'bob',
      accessToken: 'tok-bob',
      currentStep: 3,
    };
    await hook.rerender(bobProps);
    await act(async () => {
      await Promise.resolve();
    });

    // Bob must NOT see Alice's row
    expect(hook.current.activeSavedProgress).toBeNull();

    // Now Alice's late PUT resolves -> must be discarded and not pollute Bob's state
    await act(async () => {
      resolveAlicePut(
        mockJsonResponse(200, {
          progress: makeProgressRow('alice', 'array-linear-search', 'in_progress', 3),
        })
      );
      await Promise.resolve();
    });
    expect(hook.current.activeSavedProgress).toBeNull();

    // Bob should NOT auto-save Alice's leftover step 3 until Bob himself advances
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    const bobPutCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        url === '/api/progress/array-linear-search' &&
        (init?.headers as Record<string, string>)?.Authorization === 'Bearer tok-bob'
    );
    expect(bobPutCalls).toHaveLength(0);

    await hook.unmount();
  });

  it('handles 401 expired sessions and network errors without breaking playback', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/progress' && init?.method === 'GET') {
        return mockJsonResponse(200, { progress: [] });
      }
      if (url === '/api/progress/array-linear-search' && init?.method === 'PUT') {
        return mockJsonResponse(401, { message: 'Token expired.' });
      }
      throw new Error(`Unexpected call: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const onSessionExpired = vi.fn();
    const onAuthPrompt = vi.fn();
    const props: UseProgressSyncOptions = {
      userId: 'alice',
      accessToken: 'expired-tok',
      selectedAlgorithm: 'array-linear-search',
      trace: linearTrace,
      traceLoading: false,
      currentStep: 0,
      goToStep: vi.fn(),
      onSessionExpired,
      onAuthPrompt,
      debounceMs: 200,
    };

    const hook = await renderHook((p) => useProgressSync(p), props);
    await act(async () => {
      await Promise.resolve();
    });

    await hook.rerender({ ...props, currentStep: 1 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(onAuthPrompt).not.toHaveBeenCalled();
    expect(hook.current.progressError).toBe('Session expired. Please sign in again.');

    await hook.unmount();
  });

  it('clamps restored step index, respects early user interaction, ignores out-of-order PUTs, and survives network failures', async () => {
    let resolveGet!: (res: Response) => void;
    const getPromise = new Promise<Response>((resolve) => {
      resolveGet = resolve;
    });

    let resolveSlowPut!: (res: Response) => void;
    const slowPutPromise = new Promise<Response>((resolve) => {
      resolveSlowPut = resolve;
    });

    let putAttempt = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/progress' && init?.method === 'GET') {
        return getPromise;
      }
      if (url === '/api/progress/array-linear-search' && init?.method === 'PUT') {
        putAttempt += 1;
        if (putAttempt === 1) {
          throw new Error('Network offline');
        }
        if (putAttempt === 2) {
          return slowPutPromise;
        }
        const body = JSON.parse(String(init.body));
        return mockJsonResponse(200, {
          progress: makeProgressRow('alice', 'array-linear-search', body.status, body.last_step_index),
        });
      }
      throw new Error(`Unexpected call: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const goToStep = vi.fn();
    const baseProps: UseProgressSyncOptions = {
      userId: 'alice',
      accessToken: 'tok-alice',
      selectedAlgorithm: 'array-linear-search',
      trace: linearTrace,
      traceLoading: false,
      currentStep: 0,
      goToStep,
      debounceMs: 200,
    };

    const hook = await renderHook((p) => useProgressSync(p), baseProps);

    // User steps forward while initial GET is still pending -> late GET must not override step 1
    await hook.rerender({ ...baseProps, currentStep: 1 });
    await act(async () => {
      resolveGet(
        mockJsonResponse(200, {
          progress: [
            makeProgressWithProblem('alice', 'array-linear-search', 'in_progress', 4),
            makeProgressWithProblem('alice', 'bubble-sort', 'in_progress', 999),
          ],
        })
      );
      await Promise.resolve();
    });
    expect(goToStep).not.toHaveBeenCalled();

    // Debounced auto-sync for step 1 fails with network error -> playback unaffected, error set
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(hook.current.progressError).toContain('Network offline');

    // Advancing to step 2 triggers slow PUT (attempt 2), then rapid step 3 triggers fast PUT (attempt 3)
    await hook.rerender({ ...baseProps, currentStep: 2 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    await hook.rerender({ ...baseProps, currentStep: 3 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(hook.current.activeSavedProgress?.last_step_index).toBe(3);
    expect(hook.current.progressError).toBeNull();

    // Slow PUT for step 2 resolves late -> must NOT overwrite newer step 3
    await act(async () => {
      resolveSlowPut(
        mockJsonResponse(200, {
          progress: makeProgressRow('alice', 'array-linear-search', 'in_progress', 2),
        })
      );
      await Promise.resolve();
    });
    expect(hook.current.activeSavedProgress?.last_step_index).toBe(3);

    // Switching to bubble-sort clamps saved step 999 to bubbleTrace.steps.length - 1
    await hook.rerender({
      ...baseProps,
      selectedAlgorithm: 'bubble-sort',
      trace: bubbleTrace,
      traceLoading: false,
      currentStep: 0,
    });
    expect(goToStep).toHaveBeenCalledWith(bubbleTrace.steps.length - 1);

    await hook.unmount();
  });
});
