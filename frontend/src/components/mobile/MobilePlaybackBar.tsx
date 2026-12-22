interface MobilePlaybackBarProps {
  stepIndex: number;
  totalSteps: number;
  isPlaying: boolean;
  speedMs: number;
  onPrev: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onJumpTo: (index: number) => void;
  onSpeedChange: (ms: number) => void;
  onOpenOptions: () => void;
}

const SPEED_OPTIONS = [
  { label: '0.5x', ms: 1300 },
  { label: '1x', ms: 750 },
  { label: '2x', ms: 350 },
] as const;

export function MobilePlaybackBar({
  stepIndex,
  totalSteps,
  isPlaying,
  speedMs,
  onPrev,
  onTogglePlay,
  onNext,
  onJumpTo,
  onSpeedChange,
  onOpenOptions,
}: MobilePlaybackBarProps) {
  const safeMax = Math.max(0, totalSteps - 1);
  const safeIdx = Math.min(Math.max(0, stepIndex), safeMax);

  return (
    <div
      role="region"
      aria-label="Mobile playback controls"
      className="mobile-playback-bar"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <input
          type="range"
          aria-label="Mobile execution timeline scrubber"
          min={0}
          max={safeMax}
          value={safeIdx}
          onChange={(e) => onJumpTo(Number(e.target.value))}
          style={{
            flex: 1,
            height: 6,
            accentColor: '#5B82FF',
            cursor: 'pointer',
            margin: 0,
          }}
        />
        <span
          style={{
            fontSize: '11px',
            fontFamily: 'var(--mono)',
            fontWeight: 600,
            color: '#93B0FF',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          Step {safeIdx + 1} / {Math.max(1, totalSteps)}
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            onClick={onPrev}
            disabled={safeIdx === 0}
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
            disabled={safeIdx >= safeMax}
            aria-label="Next step"
            className="editorial-circle-btn"
          >
            ›
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <select
            aria-label="Playback speed"
            value={String(speedMs)}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            style={{
              minHeight: 44,
              padding: '0 10px',
              borderRadius: 9999,
              border: '1px solid rgba(255, 255, 255, 0.12)',
              backgroundColor: '#171B1E',
              color: '#F3F5F7',
              fontSize: '12px',
              fontFamily: 'var(--mono)',
              fontWeight: 600,
            }}
          >
            {SPEED_OPTIONS.map((opt) => (
              <option key={opt.ms} value={String(opt.ms)}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenOptions}
            aria-label="Open stage options"
            style={{
              minHeight: 44,
              minWidth: 44,
              padding: '0 12px',
              borderRadius: 9999,
              border: '1px solid rgba(255, 255, 255, 0.12)',
              backgroundColor: '#171B1E',
              color: '#F3F5F7',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ⚙
          </button>
        </div>
      </div>
    </div>
  );
}
