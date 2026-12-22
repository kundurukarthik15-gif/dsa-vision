import { useEffect, useState, type CSSProperties } from 'react';
import {
  buildEmbedSnippet,
  deleteSavedVisualizer,
  fetchMyVisualizers,
  type ProgressProblemSummary,
  type ProgressStatus,
  type SavedVisualizerSummary,
  type TraceMetadata,
  type UserProgressRow,
} from '../api';
import {
  buildDashboardData,
  formatUpdatedAt,
  type DashboardAlgorithmItem,
} from '../dashboard/dashboardMetrics';
import type { AuthModalView } from './auth/AuthModal';
import {
  authErrorBannerStyle,
  authPrimaryButtonStyle,
  authSecondaryButtonStyle,
} from './auth/authStyles';

export interface LearningDashboardProps {
  isAuthenticated: boolean;
  authLoading?: boolean;
  needsEmailVerification: boolean;
  accessToken?: string | null;
  displayName: string | null;
  userEmail: string | null;
  algorithms: TraceMetadata[];
  publishedProblems?: ProgressProblemSummary[];
  progressBySlug: Record<string, UserProgressRow>;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onContinueLearning: (slug: string) => void;
  onOpenAuthModal: (view: AuthModalView) => void;
  onBackToVisualizer: () => void;
  onOpenGenerator?: () => void;
}

const cardStyle: CSSProperties = {
  backgroundColor: '#121517',
  border: '1px solid rgba(255, 255, 255, 0.08)',
  borderRadius: 16,
  padding: 20,
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  boxSizing: 'border-box',
  color: '#F3F5F7',
};

const subtleBadgeStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '3px 10px',
  borderRadius: 9999,
  fontSize: '11px',
  fontWeight: 600,
  backgroundColor: 'rgba(91, 130, 255, 0.14)',
  color: '#93B0FF',
  border: '1px solid rgba(91, 130, 255, 0.3)',
};

function getStatusBadgeProps(status: ProgressStatus): {
  label: string;
  style: CSSProperties;
} {
  if (status === 'completed') {
    return {
      label: 'Completed',
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 9px',
        borderRadius: 9999,
        fontSize: '11px',
        fontWeight: 600,
        backgroundColor: 'rgba(45, 212, 167, 0.15)',
        color: '#2DD4A7',
        border: '1px solid rgba(45, 212, 167, 0.35)',
      },
    };
  }
  if (status === 'in_progress') {
    return {
      label: 'In Progress',
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 9px',
        borderRadius: 9999,
        fontSize: '11px',
        fontWeight: 600,
        backgroundColor: 'rgba(240, 138, 75, 0.16)',
        color: '#F08A4B',
        border: '1px solid rgba(240, 138, 75, 0.35)',
      },
    };
  }
  return {
    label: 'Not Started',
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      padding: '2px 9px',
      borderRadius: 9999,
      fontSize: '11px',
      fontWeight: 600,
      backgroundColor: '#171B1E',
      color: '#9BA3AE',
      border: '1px solid rgba(255, 255, 255, 0.08)',
    },
  };
}

function getCategoryActionLabel(item: DashboardAlgorithmItem): string {
  if (item.status === 'in_progress') {
    return 'Continue Learning';
  }
  if (item.status === 'completed') {
    return 'Review';
  }
  return 'Start';
}

export default function LearningDashboard({
  isAuthenticated,
  authLoading = false,
  needsEmailVerification,
  accessToken = null,
  displayName,
  userEmail,
  algorithms,
  publishedProblems = [],
  progressBySlug,
  loading,
  error,
  onRetry,
  onContinueLearning,
  onOpenAuthModal,
  onBackToVisualizer,
  onOpenGenerator,
}: LearningDashboardProps) {
  const [savedVisualizersState, setSavedVisualizersState] = useState<{
    token: string;
    items: SavedVisualizerSummary[];
  }>({ token: '', items: [] });
  const [visualizersLoading, setVisualizersLoading] = useState(false);
  const [visualizersError, setVisualizersError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const savedVisualizers =
    isAuthenticated && accessToken && savedVisualizersState.token === accessToken
      ? savedVisualizersState.items
      : [];

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      return;
    }

    let cancelled = false;
    void (async () => {
      setVisualizersLoading(true);
      setVisualizersError(null);
      try {
        const list = await fetchMyVisualizers(accessToken);
        if (!cancelled) {
          setSavedVisualizersState({ token: accessToken, items: list });
        }
      } catch (err) {
        if (!cancelled) {
          setVisualizersError(
            err instanceof Error ? err.message : 'Unable to load your visualizers.'
          );
        }
      } finally {
        if (!cancelled) {
          setVisualizersLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, accessToken]);

  const handleDeleteVisualizer = async (id: string) => {
    if (!accessToken) return;
    setVisualizersError(null);
    try {
      await deleteSavedVisualizer(accessToken, id);
      setSavedVisualizersState((prev) => ({
        token: prev.token,
        items: prev.items.filter((item) => item.id !== id),
      }));
    } catch (err) {
      setVisualizersError(
        err instanceof Error ? err.message : 'Failed to delete visualizer.'
      );
    }
  };

  const handleCopyEmbed = async (id: string) => {
    try {
      await navigator.clipboard.writeText(buildEmbedSnippet(id));
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setVisualizersError('Clipboard unavailable.');
    }
  };
  const dashboard = buildDashboardData({
    algorithms,
    publishedProblems,
    progressBySlug: isAuthenticated ? progressBySlug : {},
  });

  if (authLoading) {
    return (
      <section aria-busy="true" aria-label="Learning Dashboard" style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#f8fafc' }}>
          Student Learning Dashboard
        </h2>
        <p style={{ margin: 0, fontSize: '14px', color: '#94a3b8' }}>
          Checking your authentication session...
        </p>
      </section>
    );
  }

  if (needsEmailVerification) {
    return (
      <section aria-label="Learning Dashboard" style={cardStyle}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: '20px', fontWeight: 700, color: '#f8fafc' }}>
              Verify Your Email to Unlock Your Dashboard
            </h2>
            <p style={{ margin: 0, fontSize: '14px', color: '#94a3b8' }}>
              Confirm your email address to track completion metrics, category progress, and resume
              algorithms across sessions.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onOpenAuthModal('verify')}
              style={authPrimaryButtonStyle}
            >
              Verify Email
            </button>
            <button
              type="button"
              onClick={onBackToVisualizer}
              style={authSecondaryButtonStyle}
            >
              Back to Visualizer
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section aria-label="Learning Dashboard" style={cardStyle}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div>
            <span style={subtleBadgeStyle}>Guest Mode</span>
            <h2
              style={{
                margin: '10px 0 6px',
                fontSize: '22px',
                fontWeight: 700,
                color: '#f8fafc',
              }}
            >
              Sign in to view your Student Learning Dashboard
            </h2>
            <p style={{ margin: 0, fontSize: '14px', color: '#94a3b8', lineHeight: 1.5 }}>
              Sign in or create an account to save your visualization steps, track category-wise
              completion across {dashboard.overview.totalAlgorithms} published algorithms, and
              continue learning where you left off.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onOpenAuthModal('signin')}
              style={authPrimaryButtonStyle}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuthModal('signup')}
              style={authSecondaryButtonStyle}
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={onBackToVisualizer}
              style={authSecondaryButtonStyle}
            >
              Continue in Guest Visualizer
            </button>
          </div>
          <div
            style={{
              marginTop: 6,
              padding: 12,
              borderRadius: 8,
              backgroundColor: '#020617',
              border: '1px dashed #334155',
              fontSize: '13px',
              color: '#94a3b8',
            }}
          >
            <strong style={{ color: '#e2e8f0' }}>My Visualizers:</strong> Sign in to view your
            saved visualizers.
          </div>
        </div>
      </section>
    );
  }

  const studentLabel = displayName?.trim() || userEmail || 'Student';
  const { overview, categories, databaseCategories, recentlyPracticed } = dashboard;

  return (
    <section
      aria-label="Learning Dashboard"
      style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      {/* ── Dashboard Header ─────────────────────────────────────────────── */}
      <div
        style={{
          ...cardStyle,
          backgroundColor: '#121517',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2
              className="font-serif-editorial"
              style={{ margin: 0, fontSize: '26px', fontWeight: 500, color: '#F3F5F7' }}
            >
              Learning Dashboard
            </h2>
            {databaseCategories.map((dbLabel) => (
              <span key={dbLabel} style={subtleBadgeStyle}>
                {dbLabel}
              </span>
            ))}
          </div>
          <p style={{ margin: 0, fontSize: '14px', color: '#9BA3AE' }}>
            Signed in as <strong style={{ color: '#F3F5F7' }}>{studentLabel}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenGenerator ?? onBackToVisualizer}
          className="editorial-pill-btn"
          style={{
            padding: '9px 18px',
            fontSize: '13px',
            backgroundColor: '#5B82FF',
            border: '1px solid #5B82FF',
            color: '#080A0F',
          }}
        >
          Open Generator
        </button>
      </div>

      {/* ── Error Banner ─────────────────────────────────────────────────── */}
      {error && (
        <div
          role="alert"
          style={{
            ...authErrorBannerStyle,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <span>
            <strong>Unable to load learning progress:</strong> {error}
          </span>
          <button
            type="button"
            onClick={onRetry}
            style={{
              ...authSecondaryButtonStyle,
              borderColor: '#991b1b',
              color: '#fecaca',
              backgroundColor: 'rgba(127, 29, 29, 0.45)',
              padding: '6px 12px',
              fontSize: '13px',
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* ── Loading State ────────────────────────────────────────────────── */}
      {loading && !error ? (
        <div aria-busy="true" style={cardStyle}>
          <p style={{ margin: 0, fontSize: '14px', color: '#94a3b8' }}>
            Loading your learning progress...
          </p>
        </div>
      ) : null}

      {/* ── Overview Metrics ─────────────────────────────────────────────── */}
      {!loading && !error && (
        <>
          <section aria-label="Progress overview" style={cardStyle}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#f8fafc' }}>
                Overview
              </h3>
              <span style={{ fontSize: '14px', fontWeight: 700, color: '#818cf8' }}>
                {overview.completionPercentage}% Complete
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Overall algorithm completion percentage"
              aria-valuenow={overview.completionPercentage}
              aria-valuemin={0}
              aria-valuemax={100}
              style={{
                width: '100%',
                height: 10,
                backgroundColor: '#1e293b',
                borderRadius: 9999,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${overview.completionPercentage}%`,
                  height: '100%',
                  backgroundColor:
                    overview.completionPercentage === 100 ? '#10b981' : '#6366f1',
                  transition: 'width 0.25s ease',
                }}
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: 12,
              }}
            >
              <div
                style={{
                  padding: 14,
                  borderRadius: 8,
                  backgroundColor: '#020617',
                  border: '1px solid #1e293b',
                }}
              >
                <div style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 600 }}>
                  Total Algorithms
                </div>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#f8fafc', marginTop: 4 }}>
                  {overview.totalAlgorithms}
                </div>
              </div>

              <div
                style={{
                  padding: 14,
                  borderRadius: 8,
                  backgroundColor: 'rgba(6, 78, 59, 0.25)',
                  border: '1px solid #047857',
                }}
              >
                <div style={{ fontSize: '12px', color: '#6ee7b7', fontWeight: 600 }}>
                  Completed
                </div>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#34d399', marginTop: 4 }}>
                  {overview.completedAlgorithms}
                </div>
              </div>

              <div
                style={{
                  padding: 14,
                  borderRadius: 8,
                  backgroundColor: 'rgba(120, 53, 15, 0.25)',
                  border: '1px solid #b45309',
                }}
              >
                <div style={{ fontSize: '12px', color: '#fcd34d', fontWeight: 600 }}>
                  In Progress
                </div>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#fbbf24', marginTop: 4 }}>
                  {overview.inProgressAlgorithms}
                </div>
              </div>

              <div
                style={{
                  padding: 14,
                  borderRadius: 8,
                  backgroundColor: 'rgba(14, 116, 144, 0.2)',
                  border: '1px solid #0284c7',
                }}
              >
                <div style={{ fontSize: '12px', color: '#7dd3fc', fontWeight: 600 }}>
                  Saved Visualizers
                </div>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#38bdf8', marginTop: 4 }}>
                  {savedVisualizers.length}
                </div>
              </div>
            </div>
          </section>

          {/* ── My Visualizers (Saved Library) ────────────────────────────── */}
          <section aria-label="My Visualizers" style={cardStyle}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#f8fafc' }}>
                My Visualizers
              </h3>
              {onOpenGenerator && (
                <button
                  type="button"
                  onClick={onOpenGenerator}
                  style={{
                    ...authSecondaryButtonStyle,
                    padding: '5px 12px',
                    fontSize: '12px',
                  }}
                >
                  + New in Generator
                </button>
              )}
            </div>

            {visualizersError && (
              <div role="alert" style={authErrorBannerStyle}>
                {visualizersError}
              </div>
            )}

            {visualizersLoading ? (
              <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8' }}>
                Loading saved visualizers...
              </p>
            ) : savedVisualizers.length === 0 ? (
              <div
                style={{
                  padding: 16,
                  borderRadius: 8,
                  backgroundColor: '#020617',
                  border: '1px dashed #334155',
                  fontSize: '13px',
                  color: '#94a3b8',
                }}
              >
                No saved visualizers yet. Go to Generator and save your first one.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
                  gap: 12,
                }}
              >
                {savedVisualizers.map((vis) => (
                  <div
                    key={vis.id}
                    style={{
                      padding: 14,
                      borderRadius: 8,
                      border: '1px solid #1e293b',
                      backgroundColor: '#020617',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <strong style={{ fontSize: '15px', color: '#f8fafc' }}>
                        {vis.title}
                      </strong>
                      <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                        {vis.algorithm} · {formatUpdatedAt(vis.created_at)}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span style={subtleBadgeStyle}>{vis.template}</span>
                        <span
                          style={{
                            ...subtleBadgeStyle,
                            backgroundColor: '#1e293b',
                            color: '#cbd5e1',
                            border: '1px solid #334155',
                          }}
                        >
                          {vis.language}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <a
                        href={`/v/${vis.id}`}
                        style={{
                          ...authPrimaryButtonStyle,
                          fontSize: '12px',
                          padding: '6px 12px',
                          textDecoration: 'none',
                        }}
                      >
                        Open
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyEmbed(vis.id)}
                        style={{
                          ...authSecondaryButtonStyle,
                          fontSize: '12px',
                          padding: '5px 10px',
                        }}
                      >
                        {copiedId === vis.id ? 'Embed Copied!' : 'Copy Embed'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVisualizer(vis.id)}
                        style={{
                          padding: '5px 10px',
                          fontSize: '12px',
                          fontWeight: 600,
                          borderRadius: 6,
                          border: '1px solid #7f1d1d',
                          backgroundColor: 'rgba(127, 29, 29, 0.3)',
                          color: '#fca5a5',
                          cursor: 'pointer',
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── Recently Practiced ────────────────────────────────────────── */}
          <section aria-label="Recently practiced algorithms" style={cardStyle}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#f8fafc' }}>
                Recently Practiced
              </h3>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                Ordered by most recently saved step
              </span>
            </div>

            {recentlyPracticed.length === 0 ? (
              <div
                style={{
                  padding: 20,
                  borderRadius: 8,
                  backgroundColor: '#020617',
                  border: '1px dashed #334155',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#f1f5f9' }}>
                  No practiced algorithms yet
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8' }}>
                  Open any algorithm in the visualizer and step through it—your progress will
                  sync automatically here.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const first = dashboard.algorithms[0];
                    if (first) {
                      onContinueLearning(first.slug);
                    } else {
                      onBackToVisualizer();
                    }
                  }}
                  style={authPrimaryButtonStyle}
                >
                  Start First Algorithm
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {recentlyPracticed.map((item) => {
                  const statusBadge = getStatusBadgeProps(item.status);
                  return (
                    <div
                      key={item.slug}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 12,
                        padding: 14,
                        borderRadius: 8,
                        border: '1px solid #1e293b',
                        backgroundColor: '#020617',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <strong style={{ fontSize: '15px', color: '#f8fafc' }}>
                            {item.title}
                          </strong>
                          <span style={subtleBadgeStyle}>{item.topicCategory}</span>
                          <span style={statusBadge.style}>{statusBadge.label}</span>
                        </div>
                        <div style={{ fontSize: '13px', color: '#94a3b8' }}>
                          Last saved step: <strong style={{ color: '#e2e8f0' }}>Step {item.lastStepIndex + 1}</strong> · Updated{' '}
                          {formatUpdatedAt(item.updatedAt)}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onContinueLearning(item.slug)}
                        style={{
                          ...authPrimaryButtonStyle,
                          fontSize: '13px',
                          padding: '7px 14px',
                        }}
                      >
                        Continue Learning
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* ── Category-Wise Progress ────────────────────────────────────── */}
          <section aria-label="Category-wise progress" style={cardStyle}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#f8fafc' }}>
                Category-wise Progress
              </h3>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                Based on {overview.totalAlgorithms} published catalogue records
              </span>
            </div>

            {categories.length === 0 ? (
              <p style={{ margin: 0, fontSize: '14px', color: '#94a3b8' }}>
                No published algorithm categories are currently available.
              </p>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                  gap: 14,
                }}
              >
                {categories.map((cat) => (
                  <div
                    key={cat.category}
                    style={{
                      padding: 14,
                      borderRadius: 8,
                      border: '1px solid #1e293b',
                      backgroundColor: '#020617',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: '15px', color: '#f8fafc' }}>
                          {cat.category}
                        </strong>
                        {cat.dbCategories.map((track) => (
                          <span
                            key={track}
                            style={{
                              fontSize: '11px',
                              color: '#cbd5e1',
                              backgroundColor: '#1e293b',
                              padding: '1px 6px',
                              borderRadius: 4,
                              fontWeight: 600,
                            }}
                          >
                            {track}
                          </span>
                        ))}
                      </div>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#818cf8' }}>
                        {cat.completed}/{cat.total} ({cat.completionPercentage}%)
                      </span>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`${cat.category} completion`}
                      aria-valuenow={cat.completionPercentage}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      style={{
                        width: '100%',
                        height: 6,
                        backgroundColor: '#1e293b',
                        borderRadius: 9999,
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${cat.completionPercentage}%`,
                          height: '100%',
                          backgroundColor:
                            cat.completionPercentage === 100 ? '#10b981' : '#6366f1',
                        }}
                      />
                    </div>

                    <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                      {cat.completed} completed · {cat.inProgress} in progress · {cat.notStarted} not
                      started
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {cat.algorithms.map((alg) => {
                        const badge = getStatusBadgeProps(alg.status);
                        return (
                          <div
                            key={alg.slug}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              padding: '8px 10px',
                              borderRadius: 6,
                              backgroundColor: '#0f172a',
                              border: '1px solid #1e293b',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 2,
                                minWidth: 0,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '13px',
                                  fontWeight: 600,
                                  color: '#f1f5f9',
                                }}
                              >
                                {alg.title}
                              </span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={badge.style}>{badge.label}</span>
                                {alg.status !== 'not_started' && (
                                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                                    Step {alg.lastStepIndex + 1}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => onContinueLearning(alg.slug)}
                              style={{
                                ...(alg.status === 'in_progress'
                                  ? authPrimaryButtonStyle
                                  : authSecondaryButtonStyle),
                                fontSize: '12px',
                                padding: '5px 10px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {getCategoryActionLabel(alg)}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
