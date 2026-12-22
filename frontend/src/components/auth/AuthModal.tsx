import { useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/authContext';
import {
  authErrorBannerStyle,
  authInputStyle,
  authLabelStyle,
  authLinkButtonStyle,
  authModalCardStyle,
  authModalOverlayStyle,
  authPrimaryButtonStyle,
  authSecondaryButtonStyle,
  authSuccessBannerStyle,
} from './authStyles';

export type AuthModalView = 'signin' | 'signup' | 'forgot' | 'verify' | 'reset';

export interface AuthModalProps {
  isOpen: boolean;
  view: AuthModalView;
  onChangeView: (view: AuthModalView) => void;
  onClose: () => void;
}

export default function AuthModal({
  isOpen,
  view,
  onChangeView,
  onClose,
}: AuthModalProps) {
  const {
    pendingVerificationEmail,
    user,
    error: authError,
    signInWithPassword,
    signUpWithPassword,
    resendVerificationEmail,
    sendPasswordResetEmail,
    updatePassword,
    signOut,
    clearPasswordRecovery,
    clearError,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const effectiveEmail = (email || pendingVerificationEmail || user?.email || '').trim();
  const displayError = localError ?? authError;

  function switchView(nextView: AuthModalView) {
    setLocalError(null);
    setInfoMessage(null);
    clearError();
    onChangeView(nextView);
  }

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);

    if (!email.trim() || !password) {
      setLocalError('Enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signInWithPassword(email, password);
      if (result.needsEmailVerification) {
        switchView('verify');
        return;
      }
      if (result.ok) {
        setPassword('');
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignUp(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setLocalError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUpWithPassword(email, password);
      if (result.ok && result.needsEmailVerification) {
        setPassword('');
        setConfirmPassword('');
        switchView('verify');
      } else if (result.ok) {
        setPassword('');
        setConfirmPassword('');
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendVerification() {
    setLocalError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const result = await resendVerificationEmail(effectiveEmail || undefined);
      if (result.ok) {
        setInfoMessage('Verification email sent. Check your inbox and spam folder.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setLocalError('Enter the email address for your account.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await sendPasswordResetEmail(email);
      if (result.ok) {
        setInfoMessage(
          'If an account exists for that email address, a password reset link has been sent.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);

    if (password.length < 6) {
      setLocalError('New password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await updatePassword(password);
      if (result.ok) {
        setPassword('');
        setConfirmPassword('');
        setInfoMessage('Your password has been updated.');
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  }

  const titleByView: Record<AuthModalView, string> = {
    signin: 'Sign in to DSA Vision',
    signup: 'Create your DSA Vision account',
    forgot: 'Reset your password',
    verify: 'Verify your email address',
    reset: 'Set a new password',
  };

  return (
    <div
      style={authModalOverlayStyle}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div style={authModalCardStyle}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <h2
            id="auth-modal-title"
            style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#f8fafc' }}
          >
            {titleByView[view]}
          </h2>
          <button
            type="button"
            aria-label="Close authentication modal"
            onClick={() => {
              if (view === 'reset') {
                clearPasswordRecovery();
              }
              onClose();
            }}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: '18px',
              color: '#94a3b8',
              cursor: 'pointer',
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        </div>

        {displayError && (
          <div role="alert" style={authErrorBannerStyle}>
            {displayError}
          </div>
        )}

        {infoMessage && (
          <div role="status" style={authSuccessBannerStyle}>
            {infoMessage}
          </div>
        )}

        {view === 'signin' && (
          <form
            onSubmit={handleSignIn}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            noValidate
          >
            <div>
              <label htmlFor="auth-signin-email" style={authLabelStyle}>
                Email
              </label>
              <input
                id="auth-signin-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                style={authInputStyle}
                placeholder="student@example.com"
              />
            </div>

            <div>
              <label htmlFor="auth-signin-password" style={authLabelStyle}>
                Password
              </label>
              <input
                id="auth-signin-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                style={authInputStyle}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => switchView('forgot')}
                style={authLinkButtonStyle}
              >
                Forgot password?
              </button>
              <button
                type="button"
                onClick={() => switchView('signup')}
                style={authLinkButtonStyle}
              >
                Create account
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{
                ...authPrimaryButtonStyle,
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {view === 'signup' && (
          <form
            onSubmit={handleSignUp}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            noValidate
          >
            <div>
              <label htmlFor="auth-signup-email" style={authLabelStyle}>
                Email
              </label>
              <input
                id="auth-signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                style={authInputStyle}
                placeholder="student@example.com"
              />
            </div>

            <div>
              <label htmlFor="auth-signup-password" style={authLabelStyle}>
                Password <span style={{ fontWeight: 400, color: '#94a3b8' }}>(min 6 chars)</span>
              </label>
              <input
                id="auth-signup-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                style={authInputStyle}
              />
            </div>

            <div>
              <label htmlFor="auth-signup-confirm" style={authLabelStyle}>
                Confirm Password
              </label>
              <input
                id="auth-signup-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting}
                style={authInputStyle}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => switchView('signin')}
                style={authLinkButtonStyle}
              >
                Already have an account? Sign in
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{
                ...authPrimaryButtonStyle,
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        {view === 'verify' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: '14px', color: '#cbd5e1', lineHeight: 1.5 }}>
              Please verify your email address
              {effectiveEmail ? (
                <>
                  {' '}
                  (<strong>{effectiveEmail}</strong>)
                </>
              ) : null}{' '}
              before syncing progress or accessing your profile. Open the verification link sent to
              your inbox, then sign in.
            </p>

            <button
              type="button"
              disabled={submitting || !effectiveEmail}
              onClick={handleResendVerification}
              style={{
                ...authPrimaryButtonStyle,
                opacity: submitting || !effectiveEmail ? 0.7 : 1,
              }}
            >
              {submitting ? 'Sending...' : 'Resend Verification Email'}
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => switchView('signin')}
                style={authLinkButtonStyle}
              >
                Back to Sign In
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    void signOut();
                    onClose();
                  }}
                  style={authSecondaryButtonStyle}
                >
                  Sign Out
                </button>
              )}
            </div>
          </div>
        )}

        {view === 'forgot' && (
          <form
            onSubmit={handleForgotPassword}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            noValidate
          >
            <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8', lineHeight: 1.5 }}>
              Enter your email address and we will send you a link to reset your password.
            </p>

            <div>
              <label htmlFor="auth-forgot-email" style={authLabelStyle}>
                Email
              </label>
              <input
                id="auth-forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                style={authInputStyle}
                placeholder="student@example.com"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{
                ...authPrimaryButtonStyle,
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? 'Sending reset link...' : 'Send Reset Link'}
            </button>

            <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
              <button
                type="button"
                onClick={() => switchView('signin')}
                style={authLinkButtonStyle}
              >
                Back to Sign In
              </button>
            </div>
          </form>
        )}

        {view === 'reset' && (
          <form
            onSubmit={handleResetPassword}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            noValidate
          >
            <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8', lineHeight: 1.5 }}>
              Choose a new password for your account.
            </p>

            <div>
              <label htmlFor="auth-reset-password" style={authLabelStyle}>
                New Password <span style={{ fontWeight: 400, color: '#94a3b8' }}>(min 6 chars)</span>
              </label>
              <input
                id="auth-reset-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                style={authInputStyle}
              />
            </div>

            <div>
              <label htmlFor="auth-reset-confirm" style={authLabelStyle}>
                Confirm New Password
              </label>
              <input
                id="auth-reset-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting}
                style={authInputStyle}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{
                ...authPrimaryButtonStyle,
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? 'Updating password...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
