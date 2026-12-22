import type { Step } from '../lib/types/visualizer';

interface EditorialStageBarProps {
  step: Step;
  stepIndex: number;
  totalSteps: number;
  isPlaying: boolean;
  playbackSpeed: number;
  onPrev: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onSpeedChange: (ms: number) => void;
}

const SPEED_OPTIONS = [
  { label: '0.5x', ms: 1300 },
  { label: '1x', ms: 750 },
  { label: '2x', ms: 350 },
] as const;

export function EditorialStageBar({
  step,
  stepIndex,
  totalSteps,
  isPlaying,
  playbackSpeed,
  onPrev,
  onTogglePlay,
  onNext,
  onSpeedChange,
}: EditorialStageBarProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '12px 14px',
        borderRadius: 14,
        backgroundColor: '#121517',
        border: '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      <div style={{ flex: '1 1 220px', minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 6,
            marginBottom: 4,
          }}
        >
          <span
            style={{
              fontSize: '11px',
              fontWeight: 600,
              fontFamily: 'var(--mono)',
              color: '#F08A4B',
              letterSpacing: '0.02em',
              flexShrink: 0,
            }}
          >
            Step {stepIndex + 1} / {totalSteps}
          </span>
          <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: '11px' }}>·</span>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: '#F3F5F7',
              wordBreak: 'break-word',
            }}
          >
            {step.title}
          </span>
        </div>
        <p
          className="m-0 text-xs text-[#9BA3AE] leading-relaxed break-words [&_code]:bg-[#171B1E] [&_code]:text-[#F3F5F7] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded"
          dangerouslySetInnerHTML={{ __html: step.explanation }}
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
            padding: '2px 4px',
            borderRadius: 9999,
            backgroundColor: '#171B1E',
            border: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          {SPEED_OPTIONS.map((opt) => {
            const active = playbackSpeed === opt.ms;
            return (
              <button
                key={opt.ms}
                type="button"
                onClick={() => onSpeedChange(opt.ms)}
                style={{
                  padding: '3px 7px',
                  borderRadius: 9999,
                  fontSize: '11px',
                  fontFamily: 'var(--mono)',
                  fontWeight: active ? 600 : 500,
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: active ? 'rgba(91, 130, 255, 0.2)' : 'transparent',
                  color: active ? '#F3F5F7' : '#9BA3AE',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onPrev}
          disabled={stepIndex === 0}
          aria-label="Previous step"
          className="editorial-circle-btn"
        >
          ‹
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause playback' : 'Play playback'}
          className="editorial-circle-btn editorial-circle-btn-primary"
        >
          {isPlaying ? '❚❚' : '▶'}
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={stepIndex >= totalSteps - 1}
          aria-label="Next step"
          className="editorial-circle-btn"
        >
          ›
        </button>
      </div>
    </div>
  );
}
