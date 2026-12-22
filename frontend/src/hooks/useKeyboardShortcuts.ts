import { useEffect } from 'react';
import { usePlaybackStore } from '../store/playbackStore';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }

  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };

  const tagName = typeof el.tagName === 'string' ? el.tagName.toLowerCase() : '';
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return true;
  }

  if (el.isContentEditable) {
    return true;
  }

  if (typeof el.getAttribute === 'function') {
    const attr = el.getAttribute('contenteditable');
    if (attr === '' || attr === 'true' || attr === 'plaintext-only') {
      return true;
    }
  }

  if (
    typeof el.closest === 'function' &&
    el.closest('[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]')
  ) {
    return true;
  }

  return false;
}

function isNativeActivationTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }

  const el = target as {
    tagName?: string;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };

  const tagName = typeof el.tagName === 'string' ? el.tagName.toLowerCase() : '';
  if (tagName === 'button' || tagName === 'a' || tagName === 'summary') {
    return true;
  }

  if (typeof el.getAttribute === 'function' && el.getAttribute('role') === 'button') {
    return true;
  }

  if (typeof el.closest === 'function' && el.closest('button, a, [role="button"]')) {
    return true;
  }

  return false;
}

/**
 * Registers global keyboard shortcuts for visualization playback:
 * - Space: Play / Pause
 * - ArrowRight: Next step
 * - ArrowLeft: Previous step
 * - Home: First step
 * - End: Last step
 * - R: Reset visualization
 */
export function useKeyboardShortcuts(enabled = true): void {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (isEditableTarget(event.target)) {
        return;
      }

      const state = usePlaybackStore.getState();
      const { trace } = state;

      if (!trace || trace.steps.length === 0) {
        return;
      }

      const maxIndex = trace.steps.length - 1;
      const isSpace = event.key === ' ' || event.code === 'Space';
      const isResetKey = event.key === 'r' || event.key === 'R';

      if (isSpace) {
        if (isNativeActivationTarget(event.target)) {
          return;
        }
        event.preventDefault();
        if (event.repeat) {
          return;
        }
        if (state.isPlaying) {
          state.pause();
        } else if (state.currentStep < maxIndex) {
          state.play();
        }
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (event.repeat) {
          return;
        }
        if (state.isPlaying) {
          state.pause();
        }
        state.nextStep();
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (event.repeat) {
          return;
        }
        if (state.isPlaying) {
          state.pause();
        }
        state.prevStep();
        return;
      }

      if (event.key === 'Home') {
        event.preventDefault();
        if (event.repeat) {
          return;
        }
        if (state.isPlaying) {
          state.pause();
        }
        state.goToStep(0);
        return;
      }

      if (event.key === 'End') {
        event.preventDefault();
        if (event.repeat) {
          return;
        }
        if (state.isPlaying) {
          state.pause();
        }
        state.goToStep(maxIndex);
        return;
      }

      if (isResetKey) {
        event.preventDefault();
        if (event.repeat) {
          return;
        }
        state.reset();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [enabled]);
}
