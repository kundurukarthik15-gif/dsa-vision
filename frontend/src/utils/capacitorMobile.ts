type OverlayCloseHandler = () => void;

const overlayBackStack: OverlayCloseHandler[] = [];

/**
 * Registers an active modal/drawer/bottom-sheet close callback on a LIFO stack
 * so the Android hardware back button closes open sheets before switching tabs.
 */
export function registerOverlayBackHandler(onClose: OverlayCloseHandler): () => void {
  overlayBackStack.push(onClose);
  return () => {
    const idx = overlayBackStack.lastIndexOf(onClose);
    if (idx !== -1) {
      overlayBackStack.splice(idx, 1);
    }
  };
}

export function consumeTopOverlayBackHandler(): boolean {
  const top = overlayBackStack[overlayBackStack.length - 1];
  if (!top) return false;
  top();
  return true;
}

export async function configureNativeStatusBar(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return;
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({ color: '#0A0C0D' });
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    // Ignore when running outside native Capacitor shell
  }
}

export function setupAndroidBackButton(onNavigateBack: () => boolean): () => void {
  if (typeof window === 'undefined') return () => {};
  let disposed = false;
  let removeFn: (() => void) | null = null;

  void (async () => {
    try {
      const { Capacitor } = await import('@capacitor/core');
      if (!Capacitor.isNativePlatform() || disposed) return;
      const { App } = await import('@capacitor/app');
      const handle = await App.addListener('backButton', ({ canGoBack }) => {
        if (consumeTopOverlayBackHandler()) {
          return;
        }
        if (onNavigateBack()) {
          return;
        }
        if (canGoBack && typeof window.history?.back === 'function' && window.history.length > 1) {
          window.history.back();
          return;
        }
        void App.exitApp();
      });
      removeFn = () => {
        void handle.remove();
      };
    } catch {
      // Ignore outside Capacitor Android runtime
    }
  })();

  return () => {
    disposed = true;
    removeFn?.();
  };
}

export async function triggerLightHaptic(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return;
    const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Haptics optional
  }
}
