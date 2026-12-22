import { useEffect, useState } from 'react';

export const MOBILE_BREAKPOINT_PX = 767;

export function getIsMobileViewport(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  if (typeof window.matchMedia === 'function') {
    try {
      return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`).matches;
    } catch {
      // Fallback to innerWidth check below
    }
  }
  return typeof window.innerWidth === 'number' && window.innerWidth > 0
    ? window.innerWidth <= MOBILE_BREAKPOINT_PX
    : false;
}

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => getIsMobileViewport());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const update = () => {
      setIsMobile(getIsMobileViewport());
    };
    update();

    let mql: MediaQueryList | null = null;
    if (typeof window.matchMedia === 'function') {
      try {
        mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`);
        if (typeof mql.addEventListener === 'function') {
          mql.addEventListener('change', update);
        }
      } catch {
        mql = null;
      }
    }

    if (typeof window.addEventListener === 'function') {
      window.addEventListener('resize', update);
    }

    return () => {
      if (mql && typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', update);
      }
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('resize', update);
      }
    };
  }, []);

  return isMobile;
}

export interface KeyboardViewportState {
  keyboardOpen: boolean;
  keyboardInset: number;
}

export function useKeyboardViewport(): KeyboardViewportState {
  const [state, setState] = useState<KeyboardViewportState>({
    keyboardOpen: false,
    keyboardInset: 0,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let disposed = false;
    let removeNativeListeners: (() => void) | null = null;

    const updateFromVisualViewport = () => {
      if (disposed) return;
      const vv = window.visualViewport;
      if (!vv) return;
      const diff = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setState({
        keyboardOpen: diff > 110,
        keyboardInset: diff > 110 ? diff : 0,
      });
    };

    const vv = window.visualViewport;
    if (vv && typeof vv.addEventListener === 'function') {
      vv.addEventListener('resize', updateFromVisualViewport);
      vv.addEventListener('scroll', updateFromVisualViewport);
    }

    void (async () => {
      try {
        const { Capacitor } = await import('@capacitor/core');
        if (!Capacitor.isNativePlatform() || disposed) return;
        const { Keyboard } = await import('@capacitor/keyboard');
        const showHandle = await Keyboard.addListener('keyboardWillShow', (info) => {
          if (disposed) return;
          const height = Math.max(0, Math.round(info.keyboardHeight ?? 0));
          setState({ keyboardOpen: height > 0, keyboardInset: height });
        });
        const hideHandle = await Keyboard.addListener('keyboardWillHide', () => {
          if (disposed) return;
          setState({ keyboardOpen: false, keyboardInset: 0 });
        });
        removeNativeListeners = () => {
          void showHandle.remove();
          void hideHandle.remove();
        };
      } catch {
        // Native keyboard plugin unavailable on web / test environment
      }
    })();

    return () => {
      disposed = true;
      if (vv && typeof vv.removeEventListener === 'function') {
        vv.removeEventListener('resize', updateFromVisualViewport);
        vv.removeEventListener('scroll', updateFromVisualViewport);
      }
      removeNativeListeners?.();
    };
  }, []);

  return state;
}
