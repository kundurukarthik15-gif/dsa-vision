import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { ApiHttpError, fetchMyProfile, updateMyDisplayName, type UserProfile } from '../api';
import { supabase } from '../lib/supabase';
import {
  AuthContext,
  type AuthActionResult,
  type AuthContextValue,
  type SupabaseAuthLike,
} from './authContext';

export interface AuthProviderProps {
  children: ReactNode;
  client?: SupabaseAuthLike;
}

export function AuthProvider({ children, client = supabase }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [needsEmailVerification, setNeedsEmailVerification] = useState<boolean>(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);

  const loadVerifiedProfile = useCallback(
    async (nextSession: Session | null, event?: AuthChangeEvent) => {
      const seq = ++requestSeqRef.current;

      if (event === 'SIGNED_OUT' || !nextSession) {
        if (!mountedRef.current || seq !== requestSeqRef.current) return;
        setSession(null);
        setUser(null);
        setProfile(null);
        setNeedsEmailVerification(false);
        if (event === 'SIGNED_OUT') {
          setPendingVerificationEmail(null);
          setIsPasswordRecovery(false);
          setError(null);
        }
        setLoading(false);
        return;
      }

      if (event === 'PASSWORD_RECOVERY') {
        if (!mountedRef.current || seq !== requestSeqRef.current) return;
        setSession(nextSession);
        setUser(nextSession.user);
        setIsPasswordRecovery(true);
        setNeedsEmailVerification(false);
        setError(null);
        setLoading(false);
        return;
      }

      if (!nextSession.user.email_confirmed_at) {
        if (!mountedRef.current || seq !== requestSeqRef.current) return;
        setSession(nextSession);
        setUser(nextSession.user);
        setProfile(null);
        setNeedsEmailVerification(true);
        setPendingVerificationEmail(nextSession.user.email ?? null);
        setError(null);
        setLoading(false);
        return;
      }

      try {
        const me = await fetchMyProfile(nextSession.access_token);
        if (!mountedRef.current || seq !== requestSeqRef.current) return;
        setSession(nextSession);
        setUser(nextSession.user);
        setProfile(me.profile);
        setNeedsEmailVerification(false);
        setPendingVerificationEmail(null);
        setError(null);
        setLoading(false);
      } catch (err) {
        if (!mountedRef.current || seq !== requestSeqRef.current) return;

        if (err instanceof ApiHttpError && err.status === 401) {
          try {
            await client.auth.signOut({ scope: 'local' });
          } catch {
            // Ignore local sign-out cleanup failure
          }
          if (!mountedRef.current || seq !== requestSeqRef.current) return;
          setSession(null);
          setUser(null);
          setProfile(null);
          setNeedsEmailVerification(false);
          setError('Your session has expired. Please sign in again.');
          setLoading(false);
          return;
        }

        if (err instanceof ApiHttpError && err.status === 403) {
          setSession(nextSession);
          setUser(nextSession.user);
          setProfile(null);
          if (/verif/i.test(err.message)) {
            setNeedsEmailVerification(true);
            setPendingVerificationEmail(nextSession.user.email ?? null);
            setError(null);
          } else {
            setNeedsEmailVerification(false);
            setError(err.message);
          }
          setLoading(false);
          return;
        }

        setSession(nextSession);
        setUser(nextSession.user);
        setProfile(null);
        setError(err instanceof Error ? err.message : 'Failed to load account profile.');
        setLoading(false);
      }
    },
    [client]
  );

  useEffect(() => {
    mountedRef.current = true;

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      void loadVerifiedProfile(nextSession, event);
    });

    void (async () => {
      try {
        const { data, error: sessionError } = await client.auth.getSession();
        if (!mountedRef.current) return;
        if (sessionError) {
          setError(sessionError.message);
          setLoading(false);
          return;
        }
        await loadVerifiedProfile(data.session ?? null);
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err instanceof Error ? err.message : 'Failed to initialize session.');
        setLoading(false);
      }
    })();

    return () => {
      mountedRef.current = false;
      requestSeqRef.current += 1;
      subscription.unsubscribe();
    };
  }, [client, loadVerifiedProfile]);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      setError(null);
      const normalizedEmail = email.trim();
      const { data, error: authError } = await client.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (authError) {
        const unverified = /confirm|verif/i.test(authError.message);
        if (unverified) {
          setNeedsEmailVerification(true);
          setPendingVerificationEmail(normalizedEmail);
        }
        setError(authError.message);
        return {
          ok: false,
          error: authError.message,
          needsEmailVerification: unverified,
        };
      }

      if (data.session) {
        await loadVerifiedProfile(data.session, 'SIGNED_IN');
        if (!data.session.user.email_confirmed_at) {
          return { ok: false, needsEmailVerification: true };
        }
      }

      return { ok: true };
    },
    [client, loadVerifiedProfile]
  );

  const signUpWithPassword = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      setError(null);
      const normalizedEmail = email.trim();
      const redirectTo =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : undefined;

      const { data, error: signUpError } = await client.auth.signUp({
        email: normalizedEmail,
        password,
        options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
      });

      if (signUpError) {
        setError(signUpError.message);
        return { ok: false, error: signUpError.message };
      }

      if (data.session && data.session.user.email_confirmed_at) {
        await loadVerifiedProfile(data.session, 'SIGNED_IN');
        return { ok: true, needsEmailVerification: false };
      }

      setPendingVerificationEmail(normalizedEmail);
      setNeedsEmailVerification(true);
      return { ok: true, needsEmailVerification: true };
    },
    [client, loadVerifiedProfile]
  );

  const resendVerificationEmail = useCallback(
    async (emailOverride?: string): Promise<AuthActionResult> => {
      setError(null);
      const targetEmail = (emailOverride ?? pendingVerificationEmail ?? user?.email ?? '').trim();
      if (!targetEmail) {
        const msg = 'Email address is required to resend verification.';
        setError(msg);
        return { ok: false, error: msg };
      }

      const redirectTo =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : undefined;

      const { error: resendError } = await client.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
      });

      if (resendError) {
        setError(resendError.message);
        return { ok: false, error: resendError.message };
      }

      return { ok: true };
    },
    [client, pendingVerificationEmail, user?.email]
  );

  const sendPasswordResetEmail = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      setError(null);
      const normalizedEmail = email.trim();
      const redirectTo =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : undefined;

      const { error: resetError } = await client.auth.resetPasswordForEmail(
        normalizedEmail,
        redirectTo ? { redirectTo } : undefined
      );

      if (resetError) {
        setError(resetError.message);
        return { ok: false, error: resetError.message };
      }

      return { ok: true };
    },
    [client]
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      setError(null);
      const { data, error: updateError } = await client.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setError(updateError.message);
        return { ok: false, error: updateError.message };
      }

      setIsPasswordRecovery(false);
      if (data.user) {
        setUser(data.user);
      }
      const { data: refreshed } = await client.auth.getSession();
      await loadVerifiedProfile(refreshed.session ?? null);
      return { ok: true };
    },
    [client, loadVerifiedProfile]
  );

  const updateDisplayName = useCallback(
    async (displayName: string | null): Promise<AuthActionResult> => {
      if (!session?.access_token) {
        const msg = 'You must be signed in to update your profile.';
        setError(msg);
        return { ok: false, error: msg };
      }

      setError(null);
      try {
        const updatedProfile = await updateMyDisplayName(
          session.access_token,
          displayName
        );
        setProfile(updatedProfile);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to update profile.';
        if (err instanceof ApiHttpError && err.status === 401) {
          await loadVerifiedProfile(null, 'SIGNED_OUT');
        }
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    [session, loadVerifiedProfile]
  );

  const refreshProfile = useCallback(async () => {
    await loadVerifiedProfile(session);
  }, [loadVerifiedProfile, session]);

  const signOut = useCallback(async () => {
    setError(null);
    await client.auth.signOut();
    await loadVerifiedProfile(null, 'SIGNED_OUT');
  }, [client, loadVerifiedProfile]);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      loading,
      needsEmailVerification,
      pendingVerificationEmail,
      isPasswordRecovery,
      error,
      signInWithPassword,
      signUpWithPassword,
      resendVerificationEmail,
      sendPasswordResetEmail,
      updatePassword,
      updateDisplayName,
      refreshProfile,
      signOut,
      clearPasswordRecovery,
      clearError,
    }),
    [
      session,
      user,
      profile,
      loading,
      needsEmailVerification,
      pendingVerificationEmail,
      isPasswordRecovery,
      error,
      signInWithPassword,
      signUpWithPassword,
      resendVerificationEmail,
      sendPasswordResetEmail,
      updatePassword,
      updateDisplayName,
      refreshProfile,
      signOut,
      clearPasswordRecovery,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
