export type MobileStudioMode = 'visual' | 'code' | 'ai' | 'workspace';

interface MobileStudioBarProps {
  mode: MobileStudioMode;
  onModeChange: (mode: MobileStudioMode) => void;
  hasConfig: boolean;
  hasAnalysisOrChatError?: boolean;
  onOpenOptions?: () => void;
}

const MODES: ReadonlyArray<{ id: MobileStudioMode; label: string }> = [
  { id: 'visual', label: 'Visual' },
  { id: 'code', label: 'Code' },
  { id: 'ai', label: 'AI & Analysis' },
  { id: 'workspace', label: 'Workspace' },
];

export function MobileStudioBar({
  mode,
  onModeChange,
  hasConfig,
  hasAnalysisOrChatError = false,
  onOpenOptions,
}: MobileStudioBarProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div
        role="tablist"
        aria-label="Mobile Studio modes"
        className="practice-chip-strip"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: 4,
          borderRadius: 14,
          backgroundColor: '#0A0C0D',
          border: '1px solid rgba(255, 255, 255, 0.09)',
        }}
      >
        {MODES.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onModeChange(m.id)}
              style={{
                flex: '1 0 auto',
                minHeight: 40,
                padding: '6px 12px',
                borderRadius: 10,
                border: active
                  ? '1px solid rgba(91, 130, 255, 0.45)'
                  : '1px solid transparent',
                backgroundColor: active ? '#5B82FF' : 'transparent',
                color: active ? '#080A0F' : '#9BA3AE',
                fontSize: '12px',
                fontWeight: active ? 700 : 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                whiteSpace: 'nowrap',
              }}
            >
              <span>{m.label}</span>
              {m.id === 'visual' && hasConfig && !active && (
                <span
                  aria-hidden="true"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 9999,
                    backgroundColor: '#2DD4A7',
                  }}
                />
              )}
              {m.id === 'ai' && hasAnalysisOrChatError && !active && (
                <span
                  aria-hidden="true"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 9999,
                    backgroundColor: '#F08A4B',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      {mode === 'visual' && hasConfig && onOpenOptions && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
          }}
        >
          <button
            type="button"
            onClick={onOpenOptions}
            className="editorial-pill-btn"
            style={{
              minHeight: 36,
              padding: '5px 12px',
              fontSize: '12px',
              backgroundColor: '#171B1E',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#F3F5F7',
            }}
          >
            ⚙ Stage Options
          </button>
        </div>
      )}
    </div>
  );
}
