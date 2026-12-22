import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('../../lib/supabase.js', () => ({
  supabase: { auth: {} },
}));

import { AuthContext, type AuthContextValue } from '../../auth/authContext.js';
import AccountMenu from '../auth/AccountMenu.js';
import AuthModal, { type AuthModalView } from '../auth/AuthModal.js';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';

function extractText(node: any): string {
  if (!node) return '';
  if (node.nodeType === 3) return String(node.nodeValue ?? '');
  const parts: string[] = [];
  if (typeof node.textContent === 'string') {
    parts.push(node.textContent);
  }
  if (Array.isArray(node.childNodes)) {
    parts.push(...node.childNodes.map(extractText));
  }
  return parts.join(' ');
}

function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    session: null,
    user: null,
    profile: null,
    loading: false,
    needsEmailVerification: false,
    pendingVerificationEmail: null,
    isPasswordRecovery: false,
    error: null,
    signInWithPassword: vi.fn(async () => ({ ok: true })),
    signUpWithPassword: vi.fn(async () => ({ ok: true, needsEmailVerification: true })),
    resendVerificationEmail: vi.fn(async () => ({ ok: true })),
    sendPasswordResetEmail: vi.fn(async () => ({ ok: true })),
    updatePassword: vi.fn(async () => ({ ok: true })),
    updateDisplayName: vi.fn(async () => ({ ok: true })),
    refreshProfile: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    clearPasswordRecovery: vi.fn(),
    clearError: vi.fn(),
    ...overrides,
  };
}

async function renderWithAuth(
  element: React.ReactElement,
  authValue: AuthContextValue
): Promise<string> {
  setupDomGlobals();
  const container = (globalThis as any).document.createElement('div');
  const root = createRoot(container);

  await act(async () => {
    root.render(React.createElement(AuthContext.Provider, { value: authValue }, element));
  });

  const text = extractText(container);

  await act(async () => {
    root.unmount();
  });

  return text;
}

describe('Auth UI Components', () => {
  it('renders guest sign-in and sign-up controls in AccountMenu when signed out', async () => {
    const text = await renderWithAuth(
      React.createElement(AccountMenu, { onOpenAuthModal: vi.fn() }),
      makeAuthValue()
    );

    expect(text).toContain('Guest');
    expect(text).toContain('Sign In');
    expect(text).toContain('Sign Up');
  });

  it('renders verification badge when user email is unverified', async () => {
    const text = await renderWithAuth(
      React.createElement(AccountMenu, { onOpenAuthModal: vi.fn() }),
      makeAuthValue({ needsEmailVerification: true })
    );

    expect(text).toContain('Email unverified');
    expect(text).toContain('Verify Email');
  });

  it('renders authenticated user display name in AccountMenu', async () => {
    const text = await renderWithAuth(
      React.createElement(AccountMenu, { onOpenAuthModal: vi.fn() }),
      makeAuthValue({
        user: { id: 'u1', email: 'alice@example.com' } as any,
        profile: {
          id: 'u1',
          display_name: 'Alice Dev',
          role: 'student',
          created_at: '2026-12-07T00:00:00Z',
          updated_at: '2026-12-07T00:00:00Z',
        },
      })
    );

    expect(text).toContain('Alice Dev');
  });

  it('renders AuthModal across signin, signup, verify, forgot, and reset views', async () => {
    const expectedHeadings: Record<AuthModalView, string> = {
      signin: 'Sign in to DSA Vision',
      signup: 'Create your DSA Vision account',
      verify: 'Verify your email address',
      forgot: 'Reset your password',
      reset: 'Set a new password',
    };

    for (const [view, heading] of Object.entries(expectedHeadings) as Array<
      [AuthModalView, string]
    >) {
      const text = await renderWithAuth(
        React.createElement(AuthModal, {
          isOpen: true,
          view,
          onChangeView: vi.fn(),
          onClose: vi.fn(),
        }),
        makeAuthValue({ pendingVerificationEmail: 'alice@example.com' })
      );

      expect(text).toContain(heading);
    }
  });
});
