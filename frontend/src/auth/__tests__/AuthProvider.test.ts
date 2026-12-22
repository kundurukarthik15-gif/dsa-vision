import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';

vi.mock('../../lib/supabase.js', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
  },
}));

import { AuthProvider } from '../AuthProvider.js';
import { useAuth, type AuthContextValue, type SupabaseAuthLike } from '../authContext.js';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';

const originalFetch = globalThis.fetch;

function makeSession(overrides: {
  accessToken?: string;
  emailConfirmedAt?: string | null;
  email?: string;
  id?: string;
} = {}): Session {
  const user: User = {
    id: overrides.id ?? 'user-1',
    email: overrides.email ?? 'alice@example.com',
    email_confirmed_at:
      overrides.emailConfirmedAt === undefined
        ? '2026-12-07T08:00:00Z'
        : overrides.emailConfirmedAt ?? undefined,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-07T08:00:00Z',
  };

  return {
    access_token: overrides.accessToken ?? 'valid-token',
    refresh_token: 'refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user,
  };
}

function createMockClient(initialSession: Session | null = null) {
  let listener: ((event: AuthChangeEvent, session: Session | null) => void) | null = null;
  const unsubscribe = vi.fn();

  const client: SupabaseAuthLike = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: initialSession }, error: null })),
      onAuthStateChange: vi.fn((cb: (event: AuthChangeEvent, session: Session | null) => void) => {
        listener = cb;
        return { data: { subscription: { unsubscribe } } } as any;
      }),
      signInWithPassword: vi.fn(async () => ({
        data: { session: makeSession(), user: makeSession().user },
        error: null,
      })),
      signUp: vi.fn(async ({ email }: { email: string }) => ({
        data: {
          user: { ...makeSession({ emailConfirmedAt: null, email }).user },
          session: null,
        },
        error: null,
      })),
      resend: vi.fn(async () => ({ data: {}, error: null })),
      resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
      updateUser: vi.fn(async () => ({
        data: { user: makeSession().user },
        error: null,
      })),
      signOut: vi.fn(async () => ({ error: null })),
    } as any,
  };

  return {
    client,
    unsubscribe,
    emit(event: AuthChangeEvent, session: Session | null) {
      if (!listener) throw new Error('Auth listener not registered');
      return listener(event, session);
    },
  };
}

async function mountWithAuth(client: SupabaseAuthLike) {
  setupDomGlobals();
  const container = (globalThis as any).document.createElement('div');
  const root = createRoot(container);
  let latestAuth!: AuthContextValue;

  function Consumer() {
    latestAuth = useAuth();
    return null;
  }

  await act(async () => {
    root.render(
      React.createElement(AuthProvider, { client }, React.createElement(Consumer))
    );
  });

  return {
    get auth() {
      return latestAuth;
    },
    async unmount() {
      await act(async () => {
        root.unmount();
      });
    },
  };
}

describe('AuthProvider', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/me' && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({
            profile: {
              id: 'user-1',
              display_name: 'Alice',
              role: 'student',
              created_at: '2026-12-07T08:00:00Z',
              updated_at: '2026-12-07T08:00:00Z',
            },
            user: { id: 'user-1', email: 'alice@example.com' },
          }),
        } as Response;
      }
      if (url === '/api/me' && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body));
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({
            profile: {
              id: 'user-1',
              display_name: body.display_name,
              role: 'student',
              created_at: '2026-12-07T08:00:00Z',
              updated_at: '2026-12-07T09:00:00Z',
            },
          }),
        } as Response;
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('subscribes to onAuthStateChange, loads profile on SIGNED_IN, clears on SIGNED_OUT, and unsubscribes on unmount', async () => {
    const mock = createMockClient(null);
    const harness = await mountWithAuth(mock.client);

    expect(harness.auth.loading).toBe(false);
    expect(harness.auth.session).toBeNull();
    expect(harness.auth.profile).toBeNull();

    await act(async () => {
      await mock.emit('SIGNED_IN', makeSession());
    });

    expect(harness.auth.user?.email).toBe('alice@example.com');
    expect(harness.auth.profile?.display_name).toBe('Alice');
    expect(harness.auth.needsEmailVerification).toBe(false);

    await act(async () => {
      await mock.emit('SIGNED_OUT', null);
    });

    expect(harness.auth.session).toBeNull();
    expect(harness.auth.user).toBeNull();
    expect(harness.auth.profile).toBeNull();

    await harness.unmount();
    expect(mock.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('handles PASSWORD_RECOVERY event and updates password', async () => {
    const mock = createMockClient(null);
    const harness = await mountWithAuth(mock.client);

    await act(async () => {
      await mock.emit('PASSWORD_RECOVERY', makeSession());
    });

    expect(harness.auth.isPasswordRecovery).toBe(true);

    await act(async () => {
      const res = await harness.auth.updatePassword('new-strong-password');
      expect(res.ok).toBe(true);
    });

    expect(harness.auth.isPasswordRecovery).toBe(false);
    expect(mock.client.auth.updateUser).toHaveBeenCalledWith({
      password: 'new-strong-password',
    });

    await harness.unmount();
  });

  it('marks unverified users without calling /api/me and supports signup verification flow', async () => {
    const unverifiedSession = makeSession({ emailConfirmedAt: null });
    const mock = createMockClient(unverifiedSession);
    const harness = await mountWithAuth(mock.client);

    expect(harness.auth.needsEmailVerification).toBe(true);
    expect(harness.auth.profile).toBeNull();
    expect(globalThis.fetch).not.toHaveBeenCalled();

    await act(async () => {
      const res = await harness.auth.signUpWithPassword('new@example.com', 'secret123');
      expect(res.ok).toBe(true);
      expect(res.needsEmailVerification).toBe(true);
    });
    expect(harness.auth.pendingVerificationEmail).toBe('new@example.com');

    await harness.unmount();
  });

  it('signs out locally and reports error when /api/me returns 401 expired session', async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({ message: 'JWT expired' }),
    })) as typeof fetch;

    const mock = createMockClient(makeSession());
    const harness = await mountWithAuth(mock.client);

    expect(harness.auth.session).toBeNull();
    expect(harness.auth.profile).toBeNull();
    expect(harness.auth.error).toMatch(/expired/i);
    expect(mock.client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });

    await harness.unmount();
  });

  it('updates display_name via PATCH /api/me and supports forgot-password flow', async () => {
    const mock = createMockClient(makeSession());
    const harness = await mountWithAuth(mock.client);

    await act(async () => {
      const updateRes = await harness.auth.updateDisplayName('Alice V2');
      expect(updateRes.ok).toBe(true);
    });
    expect(harness.auth.profile?.display_name).toBe('Alice V2');

    await act(async () => {
      const resetRes = await harness.auth.sendPasswordResetEmail('alice@example.com');
      expect(resetRes.ok).toBe(true);
    });
    expect(mock.client.auth.resetPasswordForEmail).toHaveBeenCalled();

    await harness.unmount();
  });
});
