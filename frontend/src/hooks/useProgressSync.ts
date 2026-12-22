import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiHttpError,
  fetchUserProgress,
  saveProblemProgress,
  type ProgressStatus,
  type UserProgressRow,
} from '../api';
import type { Trace } from '../types/vep';

export const DEFAULT_PROGRESS_SYNC_DEBOUNCE_MS = 400;

export function normalizeProblemSlug(slug: string): string {
  return slug === 'linear-search' ? 'array-linear-search' : slug;
}

export interface UseProgressSyncOptions {
  userId: string | null;
  accessToken: string | null;
  selectedAlgorithm: string;
  trace: Trace | null;
  traceLoading: boolean;
  currentStep: number;
  goToStep: (index: number) => void;
  onSessionExpired?: () => void | Promise<void>;
  onAuthPrompt?: () => void;
  debounceMs?: number;
}

export interface SaveProgressOptions {
  completed?: boolean;
  reset?: boolean;
}

export interface UseProgressSyncResult {
  activeSavedProgress: UserProgressRow | null;
  progressBySlug: Record<string, UserProgressRow>;
  progressLoaded: boolean;
  progressSaving: boolean;
  progressNotice: string | null;
  progressError: string | null;
  saveProgress: (options: SaveProgressOptions) => Promise<void>;
  refreshProgress: () => void;
  clearProgressMessages: () => void;
}

const EMPTY_PROGRESS_BY_SLUG: Record<string, UserProgressRow> = {};

interface ProgressCacheState {
  ownerUserId: string;
  bySlug: Record<string, UserProgressRow>;
}

interface RestoredTraceMarker {
  userId: string;
  slug: string;
  trace: Trace;
}

interface InteractionMarker {
  userId: string;
  slug: string;
  trace: Trace;
  baseStep: number;
  interacted: boolean;
}

/**
 * Manages authenticated progress loading, step restoration upon algorithm load/switch,
 * debounced automatic step synchronization, explicit save/complete/reset actions,
 * and strict user-session isolation.
 */
export function useProgressSync(options: UseProgressSyncOptions): UseProgressSyncResult {
  const {
    userId,
    accessToken,
    selectedAlgorithm,
    trace,
    traceLoading,
    currentStep,
    goToStep,
    onSessionExpired,
    onAuthPrompt,
    debounceMs = DEFAULT_PROGRESS_SYNC_DEBOUNCE_MS,
  } = options;

  const isAuthenticated = Boolean(userId && accessToken);
  const canonicalSlug = normalizeProblemSlug(selectedAlgorithm);
  const traceSlug = trace ? normalizeProblemSlug(trace.id) : null;
  const isTraceAligned = Boolean(trace && !traceLoading && traceSlug === canonicalSlug);

  const [progressState, setProgressState] = useState<ProgressCacheState | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [settledUserId, setSettledUserId] = useState<string | null>(null);
  const [progressSaving, setProgressSaving] = useState(false);
  const [progressNotice, setProgressNotice] = useState<string | null>(null);
  const [progressError, setProgressError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const activeSessionRef = useRef<{ userId: string | null; accessToken: string | null }>({
    userId,
    accessToken,
  });
  const currentStepRef = useRef(currentStep);
  const onSessionExpiredRef = useRef(onSessionExpired);
  const onAuthPromptRef = useRef(onAuthPrompt);

  useEffect(() => {
    activeSessionRef.current = { userId, accessToken };
    currentStepRef.current = currentStep;
    onSessionExpiredRef.current = onSessionExpired;
    onAuthPromptRef.current = onAuthPrompt;
  }, [userId, accessToken, currentStep, onSessionExpired, onAuthPrompt]);

  const sessionEpochRef = useRef(0);
  const mutationSeqBySlugRef = useRef<Record<string, number>>({});
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedBySlugRef = useRef<Record<string, { status: ProgressStatus; step: number }>>({});
  const inFlightBySlugRef = useRef<Record<string, string>>({});
  const suppressedStepBySlugRef = useRef<Record<string, number>>({});
  const lastRestoredRef = useRef<RestoredTraceMarker | null>(null);
  const interactionRef = useRef<InteractionMarker | null>(null);
  const prevAuthUserIdRef = useRef<string | null>(null);

  const clearDebounceTimer = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearDebounceTimer();
    };
  }, [clearDebounceTimer]);

  // Reset user-scoped state cleanly whenever the authenticated user changes or signs out,
  // and fetch initial saved progress once per authenticated user session.
  useEffect(() => {
    const nextAuthUserId = isAuthenticated ? userId : null;
    const prevAuthUserId = prevAuthUserIdRef.current;

    if (prevAuthUserId !== nextAuthUserId) {
      prevAuthUserIdRef.current = nextAuthUserId;
      sessionEpochRef.current += 1;
      clearDebounceTimer();
      lastSyncedBySlugRef.current = {};
      inFlightBySlugRef.current = {};
      mutationSeqBySlugRef.current = {};
      suppressedStepBySlugRef.current = {};
      lastRestoredRef.current = null;
      interactionRef.current = null;
      setProgressState(null);
      setLoadedUserId(null);
      setSettledUserId(null);
      setProgressSaving(false);
      setProgressNotice(null);
      setProgressError(null);
    }

    if (!nextAuthUserId || !accessToken) {
      return;
    }

    // Do not re-fetch or disrupt playback when an access token refreshes for the same user.
    if (settledUserId === nextAuthUserId) {
      return;
    }

    const epoch = sessionEpochRef.current;
    const controller = new AbortController();

    void (async () => {
      try {
        const rows = await fetchUserProgress(accessToken, controller.signal);
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          epoch !== sessionEpochRef.current
        ) {
          return;
        }

        const mapped: Record<string, UserProgressRow> = {};
        for (const row of rows) {
          mapped[row.problem.slug] = row;
        }
        setProgressState({ ownerUserId: nextAuthUserId, bySlug: mapped });
        setLoadedUserId(nextAuthUserId);
        setSettledUserId(nextAuthUserId);
        setProgressError(null);
      } catch (err) {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          epoch !== sessionEpochRef.current
        ) {
          return;
        }

        if (err instanceof ApiHttpError && err.status === 401) {
          setProgressError('Session expired. Please sign in again.');
          setSettledUserId(nextAuthUserId);
          await onSessionExpiredRef.current?.();
          return;
        }

        setProgressError(
          err instanceof Error ? err.message : 'Unable to load saved progress.'
        );
        setSettledUserId(nextAuthUserId);
      }
    })();

    return () => {
      controller.abort();
    };
  }, [isAuthenticated, userId, accessToken, settledUserId, clearDebounceTimer]);

  // Track whether the user actively stepped before the initial GET /api/progress settled,
  // so late-arriving restoration never overrides intentional user navigation.
  useEffect(() => {
    if (!isAuthenticated || !userId || !isTraceAligned || !trace) {
      return;
    }

    if (settledUserId === userId) {
      return;
    }

    const marker = interactionRef.current;
    if (
      !marker ||
      marker.userId !== userId ||
      marker.slug !== canonicalSlug ||
      marker.trace !== trace
    ) {
      interactionRef.current = {
        userId,
        slug: canonicalSlug,
        trace,
        baseStep: currentStep,
        interacted: false,
      };
      return;
    }

    if (currentStep !== marker.baseStep) {
      marker.interacted = true;
    }
  }, [isAuthenticated, userId, settledUserId, isTraceAligned, canonicalSlug, trace, currentStep]);

  // Restore saved step once per (user, slug, trace) visit once initial progress has loaded.
  useEffect(() => {
    if (!isAuthenticated || !userId || loadedUserId !== userId || !isTraceAligned || !trace) {
      return;
    }

    const prevRestored = lastRestoredRef.current;
    if (
      prevRestored &&
      prevRestored.userId === userId &&
      prevRestored.slug === canonicalSlug &&
      prevRestored.trace === trace
    ) {
      return;
    }

    lastRestoredRef.current = { userId, slug: canonicalSlug, trace };

    const marker = interactionRef.current;
    const interactedBeforeLoad = Boolean(
      marker &&
        marker.userId === userId &&
        marker.slug === canonicalSlug &&
        marker.trace === trace &&
        marker.interacted
    );

    if (interactedBeforeLoad) {
      return;
    }

    const saved =
      progressState?.ownerUserId === userId ? progressState.bySlug[canonicalSlug] : undefined;

    if (saved && saved.status !== 'not_started' && saved.last_step_index > 0) {
      const maxStep = Math.max(0, trace.steps.length - 1);
      const targetStep = Math.min(saved.last_step_index, maxStep);
      lastSyncedBySlugRef.current[canonicalSlug] = {
        status: saved.status,
        step: targetStep,
      };
      delete suppressedStepBySlugRef.current[canonicalSlug];

      if (currentStep !== targetStep) {
        goToStep(targetStep);
      }
      return;
    }

    // Prevent a leftover step from guest browsing or a prior user from immediately auto-saving
    // onto a newly signed-in user who has no saved progress for this algorithm.
    if (currentStep > 0) {
      suppressedStepBySlugRef.current[canonicalSlug] = currentStep;
    }
  }, [
    isAuthenticated,
    userId,
    loadedUserId,
    isTraceAligned,
    canonicalSlug,
    trace,
    progressState,
    currentStep,
    goToStep,
  ]);

  const executeSave = useCallback(
    async (params: {
      targetUserId: string;
      slug: string;
      status: ProgressStatus;
      step: number;
      reset: boolean;
      manual: boolean;
      stepAtDispatch: number;
    }) => {
      const { targetUserId, slug, status, step, reset, manual, stepAtDispatch } = params;
      const epoch = sessionEpochRef.current;
      const token = activeSessionRef.current.accessToken;

      if (!token || activeSessionRef.current.userId !== targetUserId) {
        return;
      }

      const nextSeq = (mutationSeqBySlugRef.current[slug] ?? 0) + 1;
      mutationSeqBySlugRef.current[slug] = nextSeq;
      const flightKey = `${status}:${step}:${reset ? '1' : '0'}`;
      inFlightBySlugRef.current[slug] = flightKey;

      setProgressSaving(true);
      setProgressError(null);
      if (manual) {
        setProgressNotice(null);
      }

      try {
        const updated = await saveProblemProgress(token, slug, {
          status,
          last_step_index: step,
          reset,
        });

        if (inFlightBySlugRef.current[slug] === flightKey) {
          delete inFlightBySlugRef.current[slug];
        }

        if (
          !mountedRef.current ||
          epoch !== sessionEpochRef.current ||
          activeSessionRef.current.userId !== targetUserId ||
          mutationSeqBySlugRef.current[slug] !== nextSeq
        ) {
          return;
        }

        if (reset) {
          delete lastSyncedBySlugRef.current[slug];
          suppressedStepBySlugRef.current[slug] = currentStepRef.current;
        } else {
          lastSyncedBySlugRef.current[slug] = {
            status: updated.status,
            step: updated.last_step_index,
          };
          if (
            suppressedStepBySlugRef.current[slug] === stepAtDispatch ||
            suppressedStepBySlugRef.current[slug] === step
          ) {
            delete suppressedStepBySlugRef.current[slug];
          }
        }

        setProgressState((prev) => ({
          ownerUserId: targetUserId,
          bySlug: {
            ...(prev && prev.ownerUserId === targetUserId ? prev.bySlug : {}),
            [slug]: updated,
          },
        }));
        setLoadedUserId((prev) => prev ?? targetUserId);
        setProgressError(null);
        setProgressNotice(
          reset
            ? 'Saved progress reset.'
            : updated.status === 'completed'
              ? 'Progress saved as completed.'
              : `Progress saved at step ${updated.last_step_index + 1}.`
        );
      } catch (err) {
        if (inFlightBySlugRef.current[slug] === flightKey) {
          delete inFlightBySlugRef.current[slug];
        }

        if (
          !mountedRef.current ||
          epoch !== sessionEpochRef.current ||
          activeSessionRef.current.userId !== targetUserId ||
          mutationSeqBySlugRef.current[slug] !== nextSeq
        ) {
          return;
        }

        if (err instanceof ApiHttpError && err.status === 401) {
          setProgressError('Session expired. Please sign in again.');
          await onSessionExpiredRef.current?.();
          if (manual) {
            onAuthPromptRef.current?.();
          }
          return;
        }
        if (err instanceof ApiHttpError && err.status === 403) {
          setProgressError(err.message);
          return;
        }
        if (err instanceof ApiHttpError && err.status === 404) {
          setProgressError(
            'Progress sync unavailable: this problem is not registered in the catalogue yet.'
          );
          return;
        }

        setProgressError(err instanceof Error ? err.message : 'Failed to save progress.');
      } finally {
        if (
          mountedRef.current &&
          epoch === sessionEpochRef.current &&
          activeSessionRef.current.userId === targetUserId &&
          mutationSeqBySlugRef.current[slug] === nextSeq
        ) {
          setProgressSaving(false);
        }
      }
    },
    []
  );

  // Debounced automatic sync whenever an authenticated user advances to a new step.
  useEffect(() => {
    clearDebounceTimer();

    if (
      !isAuthenticated ||
      !userId ||
      !accessToken ||
      settledUserId !== userId ||
      !isTraceAligned ||
      !trace ||
      trace.steps.length === 0
    ) {
      return;
    }

    const restored = lastRestoredRef.current;
    if (
      loadedUserId === userId &&
      (!restored ||
        restored.userId !== userId ||
        restored.slug !== canonicalSlug ||
        restored.trace !== trace)
    ) {
      return;
    }

    const suppressedStep = suppressedStepBySlugRef.current[canonicalSlug];
    if (suppressedStep !== undefined) {
      if (currentStep === suppressedStep || currentStep <= 0) {
        return;
      }
      delete suppressedStepBySlugRef.current[canonicalSlug];
    }

    if (currentStep <= 0) {
      return;
    }

    const totalSteps = trace.steps.length;
    const isAtFinalStep = currentStep >= totalSteps - 1;
    const existingRow =
      progressState?.ownerUserId === userId ? progressState.bySlug[canonicalSlug] : undefined;
    const targetStatus: ProgressStatus =
      isAtFinalStep || existingRow?.status === 'completed' ? 'completed' : 'in_progress';
    const targetStep = Math.max(0, currentStep);

    const lastSynced = lastSyncedBySlugRef.current[canonicalSlug];
    if (lastSynced && lastSynced.status === targetStatus && lastSynced.step === targetStep) {
      return;
    }

    const nextFlightKey = `${targetStatus}:${targetStep}:0`;
    if (inFlightBySlugRef.current[canonicalSlug] === nextFlightKey) {
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void executeSave({
        targetUserId: userId,
        slug: canonicalSlug,
        status: targetStatus,
        step: targetStep,
        reset: false,
        manual: false,
        stepAtDispatch: targetStep,
      });
    }, debounceMs);

    return () => {
      clearDebounceTimer();
    };
  }, [
    isAuthenticated,
    userId,
    accessToken,
    settledUserId,
    loadedUserId,
    isTraceAligned,
    canonicalSlug,
    trace,
    currentStep,
    progressState,
    debounceMs,
    clearDebounceTimer,
    executeSave,
  ]);

  const saveProgress = useCallback(
    async (saveOptions: SaveProgressOptions) => {
      if (!isAuthenticated || !userId || !accessToken) {
        onAuthPromptRef.current?.();
        return;
      }

      clearDebounceTimer();

      const totalSteps = trace?.steps.length ?? 0;
      const isAtFinalStep = totalSteps > 0 && currentStep >= totalSteps - 1;
      const targetReset = Boolean(saveOptions.reset);
      const existingRow =
        progressState?.ownerUserId === userId ? progressState.bySlug[canonicalSlug] : undefined;
      const targetStatus: ProgressStatus = targetReset
        ? 'not_started'
        : saveOptions.completed || isAtFinalStep || existingRow?.status === 'completed'
          ? 'completed'
          : 'in_progress';
      const targetStep = targetReset ? 0 : Math.max(0, currentStep);

      await executeSave({
        targetUserId: userId,
        slug: canonicalSlug,
        status: targetStatus,
        step: targetStep,
        reset: targetReset,
        manual: true,
        stepAtDispatch: currentStep,
      });
    },
    [
      isAuthenticated,
      userId,
      accessToken,
      clearDebounceTimer,
      trace,
      currentStep,
      progressState,
      canonicalSlug,
      executeSave,
    ]
  );

  const clearProgressMessages = useCallback(() => {
    setProgressNotice(null);
    setProgressError(null);
  }, []);

  const refreshProgress = useCallback(() => {
    if (!isAuthenticated || !userId) {
      return;
    }
    setProgressError(null);
    setSettledUserId(null);
  }, [isAuthenticated, userId]);

  const progressBySlug =
    isAuthenticated && userId && progressState?.ownerUserId === userId
      ? progressState.bySlug
      : EMPTY_PROGRESS_BY_SLUG;

  const activeSavedProgress = progressBySlug[canonicalSlug] ?? null;

  return {
    activeSavedProgress,
    progressBySlug,
    progressLoaded: Boolean(isAuthenticated && userId && loadedUserId === userId),
    progressSaving,
    progressNotice,
    progressError,
    saveProgress,
    refreshProgress,
    clearProgressMessages,
  };
}
