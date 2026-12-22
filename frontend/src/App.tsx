import { useState, useEffect, useCallback, useRef } from 'react';
import { usePlaybackStore, useCurrentStep } from './store/playbackStore';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useIsMobile } from './hooks/useViewport';
import {
  configureNativeStatusBar,
  setupAndroidBackButton,
  triggerLightHaptic,
} from './utils/capacitorMobile';
import VisualizationCanvas from './components/VisualizationCanvas';
import SourceCodePanel from './components/SourceCodePanel';
import ProgressIndicator from './components/ProgressIndicator';
import PlaybackControls from './components/PlaybackControls';
import StepScrubber from './components/StepScrubber';
import VariableWatchPanel from './components/VariableWatchPanel';
import ComplexityPanel from './components/ComplexityPanel';
import VisualizationDashboardSkeleton from './components/SkeletonLoader';
import ErrorBoundary from './components/ErrorBoundary';
import {
  useTraces,
  useTrace,
  generateCustomLinearSearchTrace,
  matchSharedVisualizerId,
} from './api';
import CodeGeneratorTab, { type StudioPresetPayload } from './components/CodeGeneratorTab';
import { type LearningTopic } from './data/learningCatalog';
import LearnHome from './pages/LearnHome';
import PracticeView from './pages/PracticeView';
import ShareView from './pages/ShareView';

// ---------------------------------------------------------------------------
// Input parsing helpers for Linear Search custom form
// ---------------------------------------------------------------------------

function parseArrayInput(raw: string): { values: number[] } | { error: string } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { error: 'Array cannot be empty. Enter at least one integer, e.g. 5, 2, 9, 1' };
  }

  const parts = trimmed.split(',').map((s) => s.trim());

  for (const part of parts) {
    if (part === '') {
      return { error: 'Array contains an empty entry. Remove trailing commas or extra spaces.' };
    }
    if (!/^-?\d+$/.test(part)) {
      return {
        error: `"${part}" is not a valid integer. Use comma-separated whole numbers only, e.g. 5, 2, 9, 1`,
      };
    }
  }

  return { values: parts.map(Number) };
}

function parseTargetInput(raw: string): { value: number } | { error: string } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { error: 'Target cannot be empty. Enter a whole number.' };
  }
  if (!/^-?\d+$/.test(trimmed)) {
    return { error: `"${trimmed}" is not a valid integer. Enter a single whole number.` };
  }
  return { value: Number(trimmed) };
}

// ---------------------------------------------------------------------------
// Default linear search inputs
// ---------------------------------------------------------------------------

const DEFAULT_ARRAY = '5, 2, 9, 1';
const DEFAULT_TARGET = '9';
const DEFAULT_ALGORITHM_ID = 'array-linear-search';

// ---------------------------------------------------------------------------
// App Component
// ---------------------------------------------------------------------------

function MainApp() {
  const isMobile = useIsMobile();
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<string>(DEFAULT_ALGORITHM_ID);
  const [localFormError, setLocalFormError] = useState<string | null>(null);

  // Linear search custom form state
  const [arrayInput, setArrayInput] = useState(DEFAULT_ARRAY);
  const [targetInput, setTargetInput] = useState(DEFAULT_TARGET);
  const [arrayError, setArrayError] = useState('');
  const [targetError, setTargetError] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const setTrace = usePlaybackStore((state) => state.setTrace);
  const pause = usePlaybackStore((state) => state.pause);
  const trace = usePlaybackStore((state) => state.trace);
  const currentStepData = useCurrentStep();

  const [activeView, setActiveView] = useState<
    'learn' | 'generator' | 'visualizer'
  >('learn');
  const [practiceSubMode, setPracticeSubMode] = useState<'problems' | 'classic'>('problems');
  const [studioPreset, setStudioPreset] = useState<StudioPresetPayload | null>(null);
  const viewHistoryRef = useRef<Array<'learn' | 'generator' | 'visualizer'>>([]);

  const selectTab = useCallback(
    (nextView: 'learn' | 'generator' | 'visualizer') => {
      if (nextView !== 'visualizer') {
        pause();
      } else {
        setPracticeSubMode('problems');
      }
      setActiveView((prev) => {
        if (prev !== nextView) {
          viewHistoryRef.current = [...viewHistoryRef.current.slice(-10), prev];
        }
        return nextView;
      });
      void triggerLightHaptic();
    },
    [pause]
  );

  useEffect(() => {
    void configureNativeStatusBar();
    return setupAndroidBackButton(() => {
      if (activeView === 'visualizer' && practiceSubMode === 'classic') {
        setPracticeSubMode('problems');
        return true;
      }
      const prev = viewHistoryRef.current.pop();
      if (prev) {
        pause();
        setActiveView(prev);
        return true;
      }
      if (activeView !== 'learn') {
        pause();
        setActiveView('learn');
        return true;
      }
      return false;
    });
  }, [activeView, practiceSubMode, pause]);

  const handleOpenLearningTopic = useCallback(
    (topic: LearningTopic, autoGenerate = true) => {
      pause();
      setStudioPreset({
        key: Date.now() + Math.random(),
        slug: topic.id,
        title: topic.title,
        code: topic.code,
        language: topic.language,
        instructions: topic.instructions,
        autoGenerate,
      });
      setActiveView((prev) => {
        if (prev !== 'generator') {
          viewHistoryRef.current = [...viewHistoryRef.current.slice(-10), prev];
        }
        return 'generator';
      });
    },
    [pause]
  );

  // Register global keyboard shortcuts only while visualizer view is active
  useKeyboardShortcuts(activeView === 'visualizer');

  // ── API Integration ───────────────────────────────────────────────────────
  const {
    traces: algorithmList,
    loading: tracesLoading,
    error: tracesError,
    refetch: refetchTraces,
  } = useTraces();

  const {
    trace: apiTrace,
    loading: traceLoading,
    error: traceError,
    refetch: refetchTrace,
  } = useTrace(selectedAlgorithm);

  // When API trace successfully loads, synchronize it with the playback store
  useEffect(() => {
    if (apiTrace) {
      setTrace(apiTrace);
      setLocalFormError(null);
    }
  }, [apiTrace, setTrace]);

  // ── Custom Linear Search Trace Generation via Backend API ─────────────────
  const generateAndLoad = useCallback(
    async (rawArray: string, rawTarget: string): Promise<boolean> => {
      const arrResult = parseArrayInput(rawArray);
      const tgtResult = parseTargetInput(rawTarget);

      let valid = true;

      if ('error' in arrResult) {
        setArrayError(arrResult.error);
        valid = false;
      } else {
        setArrayError('');
      }

      if ('error' in tgtResult) {
        setTargetError(tgtResult.error);
        valid = false;
      } else {
        setTargetError('');
      }

      if (!valid) return false;

      pause();
      setIsGenerating(true);
      setLocalFormError(null);

      try {
        const customTrace = await generateCustomLinearSearchTrace({
          values: (arrResult as { values: number[] }).values,
          target: (tgtResult as { value: number }).value,
        });
        setTrace(customTrace);
        setLocalFormError(null);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setLocalFormError(msg);
        return false;
      } finally {
        setIsGenerating(false);
      }
    },
    [pause, setTrace]
  );

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    await generateAndLoad(arrayInput, targetInput);
  }

  // ── Derived Loading & Mode Flags ──────────────────────────────────────────
  const isTraceLoading = traceLoading || isGenerating;
  const showSkeleton = isTraceLoading && !traceError;
  const isLinearSearchActive =
    selectedAlgorithm === 'array-linear-search' || selectedAlgorithm === 'linear-search';

  const inputStyle: React.CSSProperties = {
    padding: '7px 10px',
    fontSize: '14px',
    borderRadius: 6,
    border: '1px solid #334155',
    backgroundColor: '#020617',
    color: '#f8fafc',
    fontFamily: 'inherit',
    minWidth: 0,
    flex: 1,
  };

  const inputErrorStyle: React.CSSProperties = {
    ...inputStyle,
    borderColor: '#ef4444',
    outlineColor: '#ef4444',
  };

  const labelStyle: React.CSSProperties = {
    fontSize: '13px',
    fontWeight: 600,
    color: '#cbd5e1',
    marginBottom: 4,
    display: 'block',
  };

  const errorMsgStyle: React.CSSProperties = {
    fontSize: '12px',
    color: '#fca5a5',
    marginTop: 4,
  };

  const buttonStyle: React.CSSProperties = {
    padding: '7px 16px',
    fontSize: '14px',
    fontWeight: 600,
    borderRadius: 6,
    border: '1px solid #4338ca',
    backgroundColor: '#4f46e5',
    color: '#ffffff',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    lineHeight: '20px',
  };

  const retryButtonStyle: React.CSSProperties = {
    padding: '6px 14px',
    fontSize: '13px',
    fontWeight: 600,
    borderRadius: 6,
    border: '1px solid #b91c1c',
    backgroundColor: '#dc2626',
    color: '#ffffff',
    cursor: 'pointer',
    lineHeight: '18px',
  };

  return (
    <ErrorBoundary title="DSA Vision Application Error">
      <div
        style={{
          width: '100%',
          minHeight: '100vh',
          backgroundColor: '#0A0C0D',
          color: '#F3F5F7',
        }}
      >
        {/* ── Editorial Sticky Top Navigation ────────────────────────────── */}
        <header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 30,
            backgroundColor: 'rgba(10, 12, 13, 0.86)',
            backdropFilter: 'blur(12px)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <div
            className="app-header-inner"
            style={{
              width: '100%',
              maxWidth: 1200,
              margin: '0 auto',
              padding: '12px 24px',
              boxSizing: 'border-box',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  pause();
                  setActiveView('learn');
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  color: '#F3F5F7',
                }}
              >
                <span
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    backgroundColor: '#121517',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="3" y="13" width="4" height="7" rx="1.5" fill="#5B82FF" />
                    <rect x="10" y="7" width="4" height="13" rx="1.5" fill="#F08A4B" />
                    <rect x="17" y="4" width="4" height="16" rx="1.5" fill="#2DD4A7" />
                  </svg>
                </span>
                <span
                  className="font-serif-editorial"
                  style={{ fontSize: '21px', fontWeight: 500, letterSpacing: '-0.02em' }}
                >
                  DSA Vision
                </span>
              </button>
            </div>

            {/* Center Cohesive Navigation Pill */}
            <nav
              aria-label="Primary views"
              className="desktop-only-nav"
              style={{
                display: 'inline-flex',
                padding: 4,
                borderRadius: 9999,
                backgroundColor: '#121517',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                gap: 2,
                flexWrap: 'wrap',
              }}
            >
              {(
                [
                  { id: 'learn', label: 'Learn' },
                  { id: 'generator', label: 'Studio' },
                  { id: 'visualizer', label: 'Practice' },
                ] as const
              ).map((tab) => {
                const active = activeView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectTab(tab.id)}
                    style={{
                      padding: '6px 14px',
                      fontSize: '13px',
                      fontWeight: active ? 600 : 500,
                      borderRadius: 9999,
                      border: 'none',
                      cursor: 'pointer',
                      backgroundColor: active ? '#5B82FF' : 'transparent',
                      color: active ? '#080A0F' : '#9BA3AE',
                      transition: 'background-color 140ms ease, color 140ms ease',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Right Desktop Spacer to Keep 3-Tab Pill Centered */}
            <div aria-hidden="true" className="desktop-only-pill" style={{ width: 130 }} />

            {/* Compact Mobile Top Meta (< 768px) */}
            {isMobile && (
              <div className="mobile-only-header-meta">
                <span
                  style={{
                    padding: '4px 9px',
                    borderRadius: 9999,
                    fontSize: '11px',
                    fontWeight: 600,
                    backgroundColor: 'rgba(91, 130, 255, 0.16)',
                    border: '1px solid rgba(91, 130, 255, 0.35)',
                    color: '#93B0FF',
                  }}
                >
                  {activeView === 'learn'
                    ? 'Learn'
                    : activeView === 'generator'
                    ? 'Studio'
                    : 'Practice'}
                </span>
                <span
                  style={{
                    padding: '4px 8px',
                    borderRadius: 9999,
                    fontSize: '10px',
                    fontWeight: 500,
                    backgroundColor: '#121517',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    color: '#9BA3AE',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Open Source
                </span>
              </div>
            )}
          </div>
        </header>

        <div
          className="app-main-shell"
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            maxWidth: 1200,
            margin: '0 auto',
            padding: '22px 24px 48px',
            boxSizing: 'border-box',
            gap: 20,
            textAlign: 'left',
          }}
        >
          {activeView === 'visualizer' && practiceSubMode === 'classic' && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <label
                  htmlFor="algorithm-select"
                  style={{ fontSize: '13px', fontWeight: 600, color: '#9BA3AE' }}
                >
                  Practice Algorithm:
                </label>
                <select
                  id="algorithm-select"
                  value={selectedAlgorithm}
                  onChange={(e) => {
                    pause();
                    setSelectedAlgorithm(e.target.value);
                    setLocalFormError(null);
                  }}
                  disabled={tracesLoading || Boolean(tracesError)}
                  style={{
                    padding: '7px 12px',
                    fontSize: '13px',
                    borderRadius: 9999,
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    backgroundColor: '#121517',
                    color: '#F3F5F7',
                    cursor: tracesLoading ? 'wait' : 'pointer',
                    fontWeight: 500,
                  }}
                  aria-label="Select visualization algorithm"
                >
                  {tracesLoading && <option value="">Loading algorithms...</option>}
                  {tracesError && <option value="">Algorithms unavailable</option>}
                  {!tracesLoading &&
                    !tracesError &&
                    algorithmList.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.label}
                      </option>
                    ))}
                </select>
                {tracesLoading && (
                  <span style={{ fontSize: '12px', color: '#9BA3AE' }}>Loading...</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPracticeSubMode('problems')}
                className="editorial-pill-btn"
                style={{
                  padding: '6px 14px',
                  fontSize: '12px',
                  backgroundColor: '#121517',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  color: '#F3F5F7',
                }}
              >
                ← Back to Problem Set
              </button>
            </div>
          )}

          {activeView === 'learn' ? (
            <LearnHome
              onOpenTopic={handleOpenLearningTopic}
              onOpenStudio={() => {
                pause();
                setActiveView('generator');
              }}
            />
          ) : activeView === 'generator' ? (
            <CodeGeneratorTab initialPreset={studioPreset} />
          ) : activeView === 'visualizer' && practiceSubMode === 'problems' ? (
            <PracticeView
              onOpenTopic={handleOpenLearningTopic}
              onOpenClassicPlayground={() => setPracticeSubMode('classic')}
            />
          ) : (
            <>

              {/* ── Metadata Loading Error Banner ─────────────────────────────── */}
              {tracesError && (
                <div
                  role="alert"
                  style={{
                    padding: '12px 16px',
                    borderRadius: 8,
                    backgroundColor: 'rgba(127, 29, 29, 0.35)',
                    border: '1px solid #991b1b',
                    color: '#fecaca',
                    fontSize: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div>
                    <strong>Failed to load algorithms list:</strong> {tracesError}
                    <div style={{ fontSize: '12px', color: '#fca5a5', marginTop: 4 }}>
                      Ensure backend API is running on port 3001.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => refetchTraces()}
                    style={retryButtonStyle}
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* ── Local Form Error Banner ───────────────────────────────────── */}
              {localFormError && (
                <div
                  role="alert"
                  style={{
                    padding: '12px 16px',
                    borderRadius: 8,
                    backgroundColor: 'rgba(127, 29, 29, 0.35)',
                    border: '1px solid #b91c1c',
                    color: '#fecaca',
                    fontSize: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span>
                    <strong>Error:</strong> {localFormError}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLocalFormError(null)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#fecaca',
                      cursor: 'pointer',
                      fontWeight: 700,
                      fontSize: '14px',
                    }}
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* ── Trace Fetch Error Banner ──────────────────────────────────── */}
              {traceError && (
                <div
                  role="alert"
                  style={{
                    padding: '14px 18px',
                    borderRadius: 8,
                    backgroundColor: 'rgba(127, 29, 29, 0.35)',
                    border: '1px solid #991b1b',
                    color: '#fecaca',
                    fontSize: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: '18px' }}>⚠️</span>
                    <strong>Error loading trace:</strong>
                    <span>{traceError}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      type="button"
                      onClick={() => refetchTrace()}
                      style={retryButtonStyle}
                    >
                      Retry Request
                    </button>
                    {isLinearSearchActive && (
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => generateAndLoad(arrayInput, targetInput)}
                        style={{
                          ...buttonStyle,
                          backgroundColor: '#334155',
                          borderColor: '#475569',
                          fontSize: '13px',
                          padding: '6px 14px',
                          opacity: isGenerating ? 0.7 : 1,
                          cursor: isGenerating ? 'wait' : 'pointer',
                        }}
                      >
                        {isGenerating ? 'Generating...' : 'Retry Custom Generation'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* ── Linear Search Custom Input Form ───────────────────────────── */}
              {isLinearSearchActive && (
                <form
                  onSubmit={handleGenerate}
                  noValidate
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'flex-end',
                    gap: 16,
                    padding: '14px 16px',
                    backgroundColor: '#0f172a',
                    border: '1px solid #1e293b',
                    borderRadius: 8,
                  }}
                  aria-label="Linear search input form"
                >
                  {/* Array field */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      flex: '2 1 220px',
                      minWidth: 0,
                    }}
                  >
                    <label htmlFor="array-input" style={labelStyle}>
                      Array{' '}
                      <span style={{ fontWeight: 400, color: '#94a3b8' }}>
                        (comma-separated integers)
                      </span>
                    </label>
                    <input
                      id="array-input"
                      type="text"
                      value={arrayInput}
                      disabled={isGenerating}
                      onChange={(e) => {
                        setArrayInput(e.target.value);
                        if (arrayError) setArrayError('');
                      }}
                      placeholder="e.g. 5, 2, 9, 1"
                      style={arrayError ? inputErrorStyle : inputStyle}
                      aria-describedby={arrayError ? 'array-error' : undefined}
                      aria-invalid={Boolean(arrayError)}
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {arrayError && (
                      <span id="array-error" role="alert" style={errorMsgStyle}>
                        {arrayError}
                      </span>
                    )}
                  </div>

                  {/* Target field */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      flex: '1 1 110px',
                      minWidth: 0,
                    }}
                  >
                    <label htmlFor="target-input" style={labelStyle}>
                      Target <span style={{ fontWeight: 400, color: '#94a3b8' }}>(integer)</span>
                    </label>
                    <input
                      id="target-input"
                      type="text"
                      value={targetInput}
                      disabled={isGenerating}
                      onChange={(e) => {
                        setTargetInput(e.target.value);
                        if (targetError) setTargetError('');
                      }}
                      placeholder="e.g. 9"
                      style={targetError ? inputErrorStyle : inputStyle}
                      aria-describedby={targetError ? 'target-error' : undefined}
                      aria-invalid={Boolean(targetError)}
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {targetError && (
                      <span id="target-error" role="alert" style={errorMsgStyle}>
                        {targetError}
                      </span>
                    )}
                  </div>

                  {/* Generate button */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end',
                    }}
                  >
                    <button
                      type="submit"
                      disabled={isGenerating}
                      style={{
                        ...buttonStyle,
                        opacity: isGenerating ? 0.7 : 1,
                        cursor: isGenerating ? 'wait' : 'pointer',
                      }}
                    >
                      {isGenerating ? 'Generating...' : 'Generate Visualization'}
                    </button>
                  </div>
                </form>
              )}

              {/* ── Dashboard Skeleton Loader vs Active Workspace ────────────── */}
              {showSkeleton ? (
                <VisualizationDashboardSkeleton
                  label={
                    isGenerating
                      ? 'Generating custom visualization'
                      : 'Loading algorithm visualization'
                  }
                />
              ) : activeView === 'visualizer' && practiceSubMode === 'problems' ? (
                <PracticeView
                  onOpenTopic={handleOpenLearningTopic}
                  onOpenClassicPlayground={() => setPracticeSubMode('classic')}
                />
              ) : (
                <>
                  {/* ── Visualization Title and Description ──────────────────────── */}
                  <section
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <h2
                        style={{
                          fontSize: '20px',
                          fontWeight: 600,
                          margin: 0,
                          color: '#f8fafc',
                        }}
                      >
                        {trace?.title ?? 'Algorithm Visualization'}
                      </h2>
                    </div>
                    {trace?.description && (
                      <p style={{ fontSize: '14px', color: '#94a3b8', margin: 0 }}>
                        {trace.description}
                      </p>
                    )}
                  </section>

                  {/* ── Teaching UI Layout Wrapped in Error Boundary ─────────────── */}
                  <ErrorBoundary title="Visualization Canvas Error">
                    <main
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 16,
                        width: '100%',
                      }}
                    >
                      {/* Split Layout: Visualization Canvas on Left, Source Code Tracking on Right */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))',
                          gap: 16,
                          width: '100%',
                        }}
                      >
                        <VisualizationCanvas />
                        <SourceCodePanel />
                      </div>

                      {/* Progress Indicator, Playback Controls & Timeline Scrubber */}
                      <ProgressIndicator />
                      <PlaybackControls />
                      <StepScrubber />

                      {/* Variables Watch Panel & Step Explanation */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
                          gap: 16,
                          width: '100%',
                          alignItems: 'start',
                        }}
                      >
                        <VariableWatchPanel />

                        {/* Current Step Explanation & Concept Tag */}
                        {currentStepData ? (
                          <div
                            style={{
                              padding: '12px 16px',
                              borderRadius: 8,
                              backgroundColor: '#0f172a',
                              border: '1px solid #1e293b',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6,
                              minHeight: '100%',
                              boxSizing: 'border-box',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span
                                  style={{
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    textTransform: 'uppercase',
                                    color: '#94a3b8',
                                    letterSpacing: '0.05em',
                                  }}
                                >
                                  Step Explanation
                                </span>
                                {currentStepData.conceptTag && (
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      fontWeight: 500,
                                      padding: '2px 8px',
                                      borderRadius: 9999,
                                      backgroundColor: 'rgba(49, 46, 129, 0.45)',
                                      color: '#c7d2fe',
                                      border: '1px solid #4338ca',
                                      textTransform: 'capitalize',
                                    }}
                                  >
                                    {currentStepData.conceptTag}
                                  </span>
                                )}
                              </div>

                              {currentStepData.sourceLine && (
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 500,
                                    color: '#94a3b8',
                                  }}
                                >
                                  Line {currentStepData.sourceLine}
                                </span>
                              )}
                            </div>
                            <p
                              style={{
                                fontSize: '14px',
                                color: '#e2e8f0',
                                margin: 0,
                                lineHeight: 1.5,
                              }}
                            >
                              {currentStepData.explanation}
                            </p>
                          </div>
                        ) : (
                          <div
                            style={{
                              padding: '16px',
                              borderRadius: 8,
                              backgroundColor: '#0f172a',
                              border: '1px solid #1e293b',
                              color: '#94a3b8',
                              fontStyle: 'italic',
                              fontSize: '13px',
                            }}
                          >
                            No active step
                          </div>
                        )}
                      </div>

                      {/* Algorithm Complexity Analysis */}
                      <ComplexityPanel />
                    </main>
                  </ErrorBoundary>
                </>
              )}
            </>
          )}

          {/* ── Editorial Full-Width Array Footer ──────────────────────────── */}
          <footer
            aria-label="Site footer"
            style={{
              marginTop: 28,
              paddingTop: 24,
              paddingBottom: 12,
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              width: '100%',
            }}
          >
            <div
              role="list"
              aria-label="KARTHIK array"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                gap: 'clamp(6px, 1.2vw, 14px)',
                width: '100%',
              }}
            >
              {(['K', 'A', 'R', 'T', 'H', 'I', 'K'] as const).map((ch, idx) => {
                const isPointerEdge = idx === 0 || idx === 3 || idx === 6;
                const accent =
                  idx === 0
                    ? '#5B82FF'
                    : idx === 3
                    ? '#F08A4B'
                    : idx === 6
                    ? '#2DD4A7'
                    : 'rgba(255, 255, 255, 0.14)';
                const bg =
                  idx === 0
                    ? 'rgba(91, 130, 255, 0.14)'
                    : idx === 3
                    ? 'rgba(240, 138, 75, 0.14)'
                    : idx === 6
                    ? 'rgba(45, 212, 167, 0.14)'
                    : '#121517';
                return (
                  <div
                    key={`${ch}-${idx}`}
                    role="listitem"
                    style={{
                      width: '100%',
                      height: 'clamp(64px, 11vw, 128px)',
                      borderRadius: 'clamp(10px, 1.4vw, 18px)',
                      border: `2px solid ${accent}`,
                      backgroundColor: bg,
                      color: '#F3F5F7',
                      fontFamily: 'var(--mono)',
                      fontSize: 'clamp(1.5rem, 4.2vw, 3.25rem)',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxSizing: 'border-box',
                      boxShadow: isPointerEdge
                        ? `0 10px 28px -10px ${accent}`
                        : 'none',
                    }}
                  >
                    {ch}
                  </div>
                );
              })}
            </div>
          </footer>
        </div>

        {/* ── Mobile Bottom Tab Navigation (< 768px) ───────────────────────── */}
        <nav
          aria-label="Mobile navigation"
          className="mobile-bottom-nav"
        >
          {(
            [
              { id: 'learn', label: 'Learn' },
              { id: 'generator', label: 'Studio' },
              { id: 'visualizer', label: 'Practice' },
            ] as const
          ).map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={`mob-${tab.id}`}
                type="button"
                aria-pressed={active}
                onClick={() => selectTab(tab.id)}
                style={{
                  flex: 1,
                  minHeight: 48,
                  padding: '6px 8px',
                  borderRadius: 12,
                  border: active
                    ? '1px solid rgba(91, 130, 255, 0.35)'
                    : '1px solid transparent',
                  cursor: 'pointer',
                  backgroundColor: active ? 'rgba(91, 130, 255, 0.16)' : 'transparent',
                  color: active ? '#5B82FF' : '#9BA3AE',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 3,
                  fontSize: '11px',
                  fontWeight: active ? 700 : 500,
                }}
              >
                <span aria-hidden="true" style={{ display: 'inline-flex', lineHeight: 1 }}>
                  {tab.id === 'learn' ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                    </svg>
                  ) : tab.id === 'generator' ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="16 18 22 12 16 6" />
                      <polyline points="8 6 2 12 8 18" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="7" height="7" rx="1.5" />
                      <rect x="14" y="3" width="7" height="7" rx="1.5" />
                      <rect x="14" y="14" width="7" height="7" rx="1.5" />
                      <rect x="3" y="14" width="7" height="7" rx="1.5" />
                    </svg>
                  )}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </ErrorBoundary>
  );
}

function App() {
  const pathname =
    typeof window !== 'undefined' && window.location ? window.location.pathname : '/';
  const sharedId = matchSharedVisualizerId(pathname);

  if (sharedId) {
    return (
      <ErrorBoundary title="DSA Vision Shared Visualizer Error">
        <ShareView id={sharedId} />
      </ErrorBoundary>
    );
  }

  return <MainApp />;
}

export default App;
