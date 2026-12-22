import type { CSSProperties } from 'react';

export const authModalOverlayStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(10, 12, 13, 0.8)',
  backdropFilter: 'blur(6px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
  zIndex: 1000,
};

export const authModalCardStyle: CSSProperties = {
  width: '100%',
  maxWidth: 420,
  backgroundColor: '#121517',
  borderRadius: 16,
  border: '1px solid rgba(255, 255, 255, 0.1)',
  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
  padding: 24,
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  textAlign: 'left',
  color: '#F3F5F7',
};

export const authInputStyle: CSSProperties = {
  width: '100%',
  padding: '9px 12px',
  fontSize: '14px',
  borderRadius: 10,
  border: '1px solid rgba(255, 255, 255, 0.12)',
  backgroundColor: '#0A0C0D',
  color: '#F3F5F7',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
};

export const authLabelStyle: CSSProperties = {
  display: 'block',
  fontSize: '13px',
  fontWeight: 600,
  color: '#9BA3AE',
  marginBottom: 4,
};

export const authPrimaryButtonStyle: CSSProperties = {
  height: 36,
  padding: '0 16px',
  fontSize: '13px',
  fontWeight: 600,
  borderRadius: 9999,
  border: '1px solid #5B82FF',
  backgroundColor: '#5B82FF',
  color: '#080A0F',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  lineHeight: 1,
};

export const authSecondaryButtonStyle: CSSProperties = {
  height: 36,
  padding: '0 16px',
  fontSize: '13px',
  fontWeight: 600,
  borderRadius: 9999,
  border: '1px solid rgba(255, 255, 255, 0.14)',
  backgroundColor: '#171B1E',
  color: '#F3F5F7',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  lineHeight: 1,
};

export const authLinkButtonStyle: CSSProperties = {
  background: 'transparent',
  border: 'none',
  padding: 0,
  color: '#5B82FF',
  fontSize: '13px',
  fontWeight: 500,
  cursor: 'pointer',
  textDecoration: 'underline',
};

export const authErrorBannerStyle: CSSProperties = {
  padding: '10px 12px',
  borderRadius: 10,
  backgroundColor: 'rgba(127, 29, 29, 0.35)',
  border: '1px solid #991b1b',
  color: '#fecaca',
  fontSize: '13px',
};

export const authSuccessBannerStyle: CSSProperties = {
  padding: '10px 12px',
  borderRadius: 10,
  backgroundColor: 'rgba(45, 212, 167, 0.14)',
  border: '1px solid rgba(45, 212, 167, 0.35)',
  color: '#2DD4A7',
  fontSize: '13px',
};
