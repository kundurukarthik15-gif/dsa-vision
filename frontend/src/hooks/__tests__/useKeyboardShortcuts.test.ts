import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useKeyboardShortcuts } from '../useKeyboardShortcuts.js';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { renderHook, setupDomGlobals } from '../../api/__tests__/testUtils.js';
import type { Trace } from '../../types/vep.js';

const sampleTrace: Trace = {
  id: 'shortcut-test-trace',
  title: 'Shortcut Test Trace',
  language: 'python',
  track: 'dsa',
  algorithm: 'linear-search',
  totalSteps: 4,
  steps: [
    { step: 0, nodes: [], edges: [], variables: [], explanation: 'Step 0' },
    { step: 1, nodes: [], edges: [], variables: [], explanation: 'Step 1' },
    { step: 2, nodes: [], edges: [], variables: [], explanation: 'Step 2' },
    { step: 3, nodes: [], edges: [], variables: [], explanation: 'Step 3' },
  ],
};

type KeyListener = (event: KeyboardEvent) => void;

function createMockEvent(
  overrides: Partial<{
    key: string;
    code: string;
    target: EventTarget | null;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    repeat: boolean;
    defaultPrevented: boolean;
  }> = {}
) {
  const preventDefault = vi.fn();
  const event = {
    key: '',
    code: '',
    target: { tagName: 'DIV' } as unknown as EventTarget,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    defaultPrevented: false,
    preventDefault,
    ...overrides,
  };
  return { event: event as unknown as KeyboardEvent, preventDefault };
}

describe('useKeyboardShortcuts Hook', () => {
  let listeners: Map<string, Set<KeyListener>>;
  let addSpy: ReturnType<typeof vi.fn>;
  let removeSpy: ReturnType<typeof vi.fn>;
  let origAdd: any;
  let origRemove: any;

  beforeEach(() => {
    setupDomGlobals();
    listeners = new Map();

    origAdd = (globalThis as any).window.addEventListener;
    origRemove = (globalThis as any).window.removeEventListener;

    addSpy = vi.fn((type: string, cb: KeyListener) => {
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type)!.add(cb);
    });

    removeSpy = vi.fn((type: string, cb: KeyListener) => {
      listeners.get(type)?.delete(cb);
    });

    (globalThis as any).window.addEventListener = addSpy;
    (globalThis as any).window.removeEventListener = removeSpy;

    usePlaybackStore.setState({
      trace: sampleTrace,
      currentStep: 0,
      isPlaying: false,
    });
  });

  afterEach(() => {
    (globalThis as any).window.addEventListener = origAdd;
    (globalThis as any).window.removeEventListener = origRemove;
    vi.restoreAllMocks();
  });

  function dispatchKeyDown(overrides: Parameters<typeof createMockEvent>[0]) {
    const { event, preventDefault } = createMockEvent(overrides);
    for (const cb of listeners.get('keydown') ?? []) {
      cb(event);
    }
    return { event, preventDefault };
  }

  it('registers a single window keydown listener and cleans it up on unmount', async () => {
    const hook = await renderHook(() => useKeyboardShortcuts());

    expect(addSpy).toHaveBeenCalledTimes(1);
    expect(addSpy.mock.calls[0][0]).toBe('keydown');
    expect(listeners.get('keydown')?.size).toBe(1);

    const registeredFn = addSpy.mock.calls[0][1];
    await hook.unmount();

    expect(removeSpy).toHaveBeenCalledWith('keydown', registeredFn);
    expect(listeners.get('keydown')?.size).toBe(0);
  });

  it('toggles Play/Pause with Space and avoids playing past the last step', async () => {
    const hook = await renderHook(() => useKeyboardShortcuts());

    // Start playing from step 0
    const res1 = dispatchKeyDown({ key: ' ', code: 'Space' });
    expect(res1.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().isPlaying).toBe(true);

    // Pause when playing
    const res2 = dispatchKeyDown({ key: ' ', code: 'Space' });
    expect(res2.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().isPlaying).toBe(false);

    // Move to last step: pressing Space when paused at end should not start playing
    usePlaybackStore.setState({ currentStep: 3, isPlaying: false });
    const res3 = dispatchKeyDown({ key: ' ', code: 'Space' });
    expect(res3.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().isPlaying).toBe(false);

    await hook.unmount();
  });

  it('supports ArrowRight, ArrowLeft, Home, End, and R navigation & pauses playback', async () => {
    const hook = await renderHook(() => useKeyboardShortcuts());

    // Start playing at step 0
    usePlaybackStore.setState({ currentStep: 0, isPlaying: true });

    // ArrowRight pauses playback and advances to step 1
    const rRight = dispatchKeyDown({ key: 'ArrowRight' });
    expect(rRight.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().isPlaying).toBe(false);
    expect(usePlaybackStore.getState().currentStep).toBe(1);

    // End pauses playback and jumps to last step (3)
    usePlaybackStore.setState({ isPlaying: true });
    const rEnd = dispatchKeyDown({ key: 'End' });
    expect(rEnd.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().isPlaying).toBe(false);
    expect(usePlaybackStore.getState().currentStep).toBe(3);

    // ArrowLeft pauses playback and moves back to step 2
    usePlaybackStore.setState({ isPlaying: true });
    const rLeft = dispatchKeyDown({ key: 'ArrowLeft' });
    expect(rLeft.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().isPlaying).toBe(false);
    expect(usePlaybackStore.getState().currentStep).toBe(2);

    // Home pauses playback and jumps to step 0
    usePlaybackStore.setState({ isPlaying: true });
    const rHome = dispatchKeyDown({ key: 'Home' });
    expect(rHome.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().isPlaying).toBe(false);
    expect(usePlaybackStore.getState().currentStep).toBe(0);

    // R (lowercase or uppercase) resets to step 0 and pauses playback
    usePlaybackStore.setState({ currentStep: 2, isPlaying: true });
    const rResetLower = dispatchKeyDown({ key: 'r' });
    expect(rResetLower.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().currentStep).toBe(0);
    expect(usePlaybackStore.getState().isPlaying).toBe(false);

    usePlaybackStore.setState({ currentStep: 3, isPlaying: true });
    const rResetUpper = dispatchKeyDown({ key: 'R' });
    expect(rResetUpper.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().currentStep).toBe(0);
    expect(usePlaybackStore.getState().isPlaying).toBe(false);

    await hook.unmount();
  });

  it('does nothing when there is no active trace or trace has no steps', async () => {
    const hook = await renderHook(() => useKeyboardShortcuts());
    usePlaybackStore.setState({ trace: null, currentStep: 0, isPlaying: false });

    const { preventDefault } = dispatchKeyDown({ key: ' ', code: 'Space' });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(usePlaybackStore.getState().isPlaying).toBe(false);

    dispatchKeyDown({ key: 'ArrowRight' });
    expect(usePlaybackStore.getState().currentStep).toBe(0);

    await hook.unmount();
  });

  it('ignores shortcuts when target is input, textarea, select, or contentEditable', async () => {
    const hook = await renderHook(() => useKeyboardShortcuts());

    const editableTargets = [
      { tagName: 'INPUT' },
      { tagName: 'TEXTAREA' },
      { tagName: 'SELECT' },
      { tagName: 'DIV', isContentEditable: true },
      {
        tagName: 'SPAN',
        closest: (selector: string) => (selector.includes('contenteditable') ? {} : null),
      },
    ];

    for (const target of editableTargets) {
      const resSpace = dispatchKeyDown({
        key: ' ',
        code: 'Space',
        target: target as unknown as EventTarget,
      });
      const resRight = dispatchKeyDown({
        key: 'ArrowRight',
        target: target as unknown as EventTarget,
      });
      const resReset = dispatchKeyDown({
        key: 'r',
        target: target as unknown as EventTarget,
      });

      expect(resSpace.preventDefault).not.toHaveBeenCalled();
      expect(resRight.preventDefault).not.toHaveBeenCalled();
      expect(resReset.preventDefault).not.toHaveBeenCalled();
    }

    expect(usePlaybackStore.getState().isPlaying).toBe(false);
    expect(usePlaybackStore.getState().currentStep).toBe(0);

    await hook.unmount();
  });

  it('ignores shortcuts when Ctrl, Meta, or Alt modifier keys are pressed', async () => {
    const hook = await renderHook(() => useKeyboardShortcuts());
    usePlaybackStore.setState({ currentStep: 2, isPlaying: true });

    const ctrlR = dispatchKeyDown({ key: 'r', ctrlKey: true });
    const metaR = dispatchKeyDown({ key: 'R', metaKey: true });
    const altArrow = dispatchKeyDown({ key: 'ArrowRight', altKey: true });

    expect(ctrlR.preventDefault).not.toHaveBeenCalled();
    expect(metaR.preventDefault).not.toHaveBeenCalled();
    expect(altArrow.preventDefault).not.toHaveBeenCalled();

    // State untouched
    expect(usePlaybackStore.getState().currentStep).toBe(2);
    expect(usePlaybackStore.getState().isPlaying).toBe(true);

    await hook.unmount();
  });

  it('does not override native button or link activation with Space', async () => {
    const hook = await renderHook(() => useKeyboardShortcuts());

    const buttonRes = dispatchKeyDown({
      key: ' ',
      code: 'Space',
      target: { tagName: 'BUTTON' } as unknown as EventTarget,
    });
    const linkRes = dispatchKeyDown({
      key: ' ',
      code: 'Space',
      target: { tagName: 'A' } as unknown as EventTarget,
    });

    expect(buttonRes.preventDefault).not.toHaveBeenCalled();
    expect(linkRes.preventDefault).not.toHaveBeenCalled();
    expect(usePlaybackStore.getState().isPlaying).toBe(false);

    await hook.unmount();
  });

  it('ignores repeated keydown events without triggering duplicate actions and prevents default only for handled keys', async () => {
    const hook = await renderHook(() => useKeyboardShortcuts());

    // First Space starts playback
    const firstSpace = dispatchKeyDown({ key: ' ', code: 'Space', repeat: false });
    expect(firstSpace.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().isPlaying).toBe(true);

    // Repeated Space prevents browser scroll, but does NOT toggle back to paused
    const repeatSpace = dispatchKeyDown({ key: ' ', code: 'Space', repeat: true });
    expect(repeatSpace.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().isPlaying).toBe(true);

    // Repeated ArrowRight prevents browser scroll, but does NOT advance step
    const repeatArrow = dispatchKeyDown({ key: 'ArrowRight', repeat: true });
    expect(repeatArrow.preventDefault).toHaveBeenCalledTimes(1);
    expect(usePlaybackStore.getState().currentStep).toBe(0);
    expect(usePlaybackStore.getState().isPlaying).toBe(true);

    // Unhandled key does not call preventDefault
    const unrelated = dispatchKeyDown({ key: 'k' });
    expect(unrelated.preventDefault).not.toHaveBeenCalled();

    await hook.unmount();
  });
});
