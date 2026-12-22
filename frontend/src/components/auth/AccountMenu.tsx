import { useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/authContext';
import type { AuthModalView } from './AuthModal';
import {
  authErrorBannerStyle,
  authInputStyle,
  authLabelStyle,
  authPrimaryButtonStyle,
  authSecondaryButtonStyle,
  authSuccessBannerStyle,
} from './authStyles';

export interface AccountMenuProps {
  onOpenAuthModal: (view: AuthModalView) => void;
  onOpenDashboard?: () => void;
}

export default function AccountMenu({
  onOpenAuthModal,
  onOpenDashboard,
}: AccountMenuProps) {
  const {
    user,
    profile,
    loading,
    needsEmailVerification,
    updateDisplayName,
    signOut,
  } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSavedMessage, setProfileSavedMessage] = useState<string | null>(null);

  if (loading) {
    return (
      <span
        style={{
          height: 36,
          padding: '0 12px',
          borderRadius: 9999,
          border: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: '#121517',
          color: '#9BA3AE',
          fontSize: '12px',
          display: 'inline-flex',
          alignItems: 'center',
        }}
      >
        Checking session...
      </span>
    );
  }

  if (needsEmailVerification) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span
          style={{
            height: 36,
            fontSize: '12px',
            padding: '0 12px',
            borderRadius: 9999,
            backgroundColor: 'rgba(240, 138, 75, 0.14)',
            border: '1px solid rgba(240, 138, 75, 0.35)',
            color: '#F08A4B',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
          }}
        >
          Email unverified
        </span>
        <button
          type="button"
          onClick={() => onOpenAuthModal('verify')}
          style={authSecondaryButtonStyle}
        >
          Verify Email
        </button>
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span
          style={{
            height: 36,
            padding: '0 12px',
            borderRadius: 9999,
            backgroundColor: '#121517',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            color: '#9BA3AE',
            fontSize: '12px',
            fontWeight: 500,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            boxSizing: 'border-box',
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: 9999,
              backgroundColor: '#2DD4A7',
            }}
          />
          Guest
        </span>
        <button
          type="button"
          onClick={() => onOpenAuthModal('signin')}
          style={{
            ...authSecondaryButtonStyle,
            backgroundColor: 'transparent',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            color: '#F3F5F7',
          }}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => onOpenAuthModal('signup')}
          style={authPrimaryButtonStyle}
        >
          Sign Up
        </button>
      </div>
    );
  }

  const accountLabel = profile.display_name?.trim() || user.email || 'Account';
  const avatarInitial = accountLabel.slice(0, 1).toUpperCase();

  function toggleMenu() {
    const nextOpen = !menuOpen;
    if (nextOpen) {
      setDisplayNameDraft(profile?.display_name ?? '');
      setProfileError(null);
      setProfileSavedMessage(null);
    }
    setMenuOpen(nextOpen);
  }

  async function handleSaveDisplayName(e: FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileSavedMessage(null);

    const trimmed = displayNameDraft.trim();
    if (trimmed.length > 100) {
      setProfileError('Display name must be 100 characters or fewer.');
      return;
    }

    setSavingProfile(true);
    try {
      const result = await updateDisplayName(trimmed === '' ? null : trimmed);
      if (result.ok) {
        setProfileSavedMessage('Display name updated.');
      } else {
        setProfileError(result.error ?? 'Failed to update display name.');
      }
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        aria-expanded={menuOpen}
        aria-haspopup="true"
        onClick={toggleMenu}
        style={{
          ...authSecondaryButtonStyle,
          backgroundColor: '#121517',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          gap: 8,
          padding: '0 12px 0 6px',
        }}
      >
        <span
          style={{
            width: 24,
            height: 24,
            borderRadius: 9999,
            backgroundColor: 'rgba(91, 130, 255, 0.22)',
            border: '1px solid rgba(91, 130, 255, 0.4)',
            color: '#93B0FF',
            fontSize: '12px',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {avatarInitial}
        </span>
        <span style={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {accountLabel}
        </span>
        <span style={{ fontSize: '10px', color: '#9BA3AE' }}>{menuOpen ? '▲' : '▼'}</span>
      </button>

      {menuOpen && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            width: 300,
            backgroundColor: '#121517',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: 14,
            boxShadow: '0 24px 48px -12px rgba(0, 0, 0, 0.75)',
            padding: 16,
            zIndex: 500,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: 10 }}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#F3F5F7' }}>
              {profile.display_name || 'Student Account'}
            </div>
            <div style={{ fontSize: '12px', color: '#9BA3AE', wordBreak: 'break-all' }}>
              {user.email}
            </div>
          </div>

          {onOpenDashboard && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenDashboard();
              }}
              style={{
                ...authSecondaryButtonStyle,
                width: '100%',
                justifyContent: 'flex-start',
                fontSize: '13px',
                borderRadius: 10,
              }}
            >
              Dashboard
            </button>
          )}

          {profileError && (
            <div role="alert" style={authErrorBannerStyle}>
              {profileError}
            </div>
          )}

          {profileSavedMessage && (
            <div role="status" style={authSuccessBannerStyle}>
              {profileSavedMessage}
            </div>
          )}

          <form
            onSubmit={handleSaveDisplayName}
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <label htmlFor="profile-display-name" style={authLabelStyle}>
              Settings · Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={displayNameDraft}
              onChange={(e) => setDisplayNameDraft(e.target.value)}
              disabled={savingProfile}
              placeholder="Your name"
              style={authInputStyle}
              maxLength={100}
            />
            <button
              type="submit"
              disabled={savingProfile}
              style={{
                ...authPrimaryButtonStyle,
                width: '100%',
                opacity: savingProfile ? 0.7 : 1,
              }}
            >
              {savingProfile ? 'Saving...' : 'Save Display Name'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              void signOut();
            }}
            style={{
              ...authSecondaryButtonStyle,
              width: '100%',
              borderRadius: 10,
              color: '#fca5a5',
              borderColor: '#7f1d1d',
              backgroundColor: 'rgba(127, 29, 29, 0.25)',
            }}
          >
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}
