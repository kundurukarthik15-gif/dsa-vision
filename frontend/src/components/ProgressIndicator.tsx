import { memo } from 'react';
import { usePlaybackStore } from '../store/playbackStore';

const MONO_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

interface ProgressMetrics {
  currentDisplay: number;
  totalDisplay: number;
  percentage: number;
}

/**
 * Computes safe display step counts and percentage progress [0..100].
 * - Empty trace: 0%
 * - Single-step trace: 100%
 * - Multi-step trace: Math.round(((safeStep + 1) / total) * 100)
 */
function calculateProgress(
  currentStep: number,
  totalSteps: number
): ProgressMetrics {
  if (!Number.isFinite(totalSteps) || totalSteps <= 0) {
    return { currentDisplay: 0, totalDisplay: 0, percentage: 0 };
  }

  const total = Math.floor(totalSteps);
  const safeStep = Number.isFinite(currentStep)
    ? Math.max(0, Math.min(Math.floor(currentStep), total - 1))
    : 0;

  const percentage =
    total === 1
      ? 100
      : Math.max(0, Math.min(100, Math.round(((safeStep + 1) / total) * 100)));

  return {
    currentDisplay: safeStep + 1,
    totalDisplay: total,
    percentage,
  };
}

const ProgressIndicator = () => {
  const trace = usePlaybackStore((state) => state.trace);
  const currentStep = usePlaybackStore((state) => state.currentStep);

  const totalSteps = trace?.steps.length ?? 0;
  const { currentDisplay, totalDisplay, percentage } = calculateProgress(
    currentStep,
    totalSteps
  );

  const hasTrace = totalSteps > 0;
  const barColor = percentage === 100 ? '#10b981' : '#6366f1';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '10px 16px',
        backgroundColor: '#0f172a',
        border: '1px solid #1e293b',
        borderRadius: 8,
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      {/* Top row: Title + Step & Percentage summary */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              display: 'inline-block',
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: hasTrace ? barColor : '#475569',
              transition: 'background-color 0.25s ease',
            }}
            aria-hidden="true"
          />
          <span
            style={{
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: '#94a3b8',
            }}
          >
            Progress
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontFamily: MONO_FONT,
            fontSize: '12px',
            fontWeight: 600,
            color: '#e2e8f0',
          }}
        >
          <span>
            Step {currentDisplay} / {totalDisplay}
          </span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 9999,
              backgroundColor:
                hasTrace && percentage === 100
                  ? 'rgba(6, 78, 59, 0.45)'
                  : 'rgba(49, 46, 129, 0.45)',
              color: hasTrace && percentage === 100 ? '#6ee7b7' : '#a5b4fc',
              border:
                hasTrace && percentage === 100
                  ? '1px solid #047857'
                  : '1px solid #4338ca',
              minWidth: 42,
              textAlign: 'center',
              transition: 'background-color 0.25s ease, color 0.25s ease',
            }}
          >
            {percentage}%
          </span>
        </div>
      </div>

      {/* Horizontal Progress Bar */}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
        aria-label="Visualization progress"
        style={{
          width: '100%',
          height: 8,
          borderRadius: 9999,
          backgroundColor: '#1e293b',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${percentage}%`,
            height: '100%',
            borderRadius: 9999,
            backgroundColor: barColor,
            transition: 'width 0.25s ease, background-color 0.25s ease',
          }}
        />
      </div>
    </div>
  );
};

export default memo(ProgressIndicator);
