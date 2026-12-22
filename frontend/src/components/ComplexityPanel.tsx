import { memo } from 'react';
import { usePlaybackStore } from '../store/playbackStore';

const MONO_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

interface MetricCardProps {
  label: string;
  value: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
}

const MetricCard = ({
  label,
  value,
  accentBg,
  accentBorder,
  accentText,
}: MetricCardProps) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      padding: '8px 12px',
      borderRadius: 6,
      backgroundColor: '#020617',
      border: '1px solid #1e293b',
      minWidth: 0,
    }}
  >
    <span
      style={{
        fontSize: '11px',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        color: '#94a3b8',
      }}
    >
      {label}
    </span>
    <span
      style={{
        fontFamily: MONO_FONT,
        fontSize: '14px',
        fontWeight: 700,
        color: accentText,
        backgroundColor: accentBg,
        border: `1px solid ${accentBorder}`,
        borderRadius: 4,
        padding: '2px 8px',
        alignSelf: 'flex-start',
        whiteSpace: 'nowrap',
      }}
    >
      {value}
    </span>
  </div>
);

const ComplexityPanel = () => {
  const trace = usePlaybackStore((state) => state.trace);
  const complexity = trace?.complexity;

  return (
    <section
      style={{
        padding: '12px 16px',
        fontSize: '13px',
        backgroundColor: '#0f172a',
        border: '1px solid #1e293b',
        borderRadius: 8,
        boxSizing: 'border-box',
        color: '#e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        width: '100%',
      }}
      aria-label="Complexity Analysis Panel"
    >
      {/* Panel Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          paddingBottom: 8,
          borderBottom: '1px solid #1e293b',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              display: 'inline-block',
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: '#6366f1',
            }}
            aria-hidden="true"
          />
          <h3
            style={{
              fontSize: '13px',
              fontWeight: 600,
              margin: 0,
              color: '#f8fafc',
            }}
          >
            Complexity Analysis
          </h3>
        </div>

        {trace?.algorithm && (
          <span
            style={{
              fontFamily: MONO_FONT,
              fontSize: '11px',
              fontWeight: 500,
              color: '#cbd5e1',
              backgroundColor: '#1e293b',
              padding: '2px 8px',
              borderRadius: 9999,
            }}
          >
            {trace.algorithm}
          </span>
        )}
      </div>

      {/* Complexity Content or Graceful Empty State */}
      {!trace ? (
        <div
          style={{
            padding: '10px 8px',
            color: '#94a3b8',
            fontStyle: 'italic',
            textAlign: 'center',
          }}
        >
          No active algorithm trace
        </div>
      ) : !complexity ? (
        <div
          style={{
            padding: '10px 8px',
            color: '#94a3b8',
            fontStyle: 'italic',
            textAlign: 'center',
          }}
        >
          Complexity metadata is not available for this trace
        </div>
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))',
              gap: 10,
              width: '100%',
            }}
          >
            <MetricCard
              label="Best Time"
              value={complexity.time.best}
              accentBg="rgba(6, 78, 59, 0.4)"
              accentBorder="#047857"
              accentText="#6ee7b7"
            />
            <MetricCard
              label="Average Time"
              value={complexity.time.average}
              accentBg="rgba(30, 58, 138, 0.4)"
              accentBorder="#1d4ed8"
              accentText="#93c5fd"
            />
            <MetricCard
              label="Worst Time"
              value={complexity.time.worst}
              accentBg="rgba(127, 29, 29, 0.4)"
              accentBorder="#b91c1c"
              accentText="#fca5a5"
            />
            <MetricCard
              label="Space (Auxiliary)"
              value={complexity.space}
              accentBg="rgba(76, 29, 149, 0.4)"
              accentBorder="#6d28d9"
              accentText="#c4b5fd"
            />
          </div>

          {complexity.notes && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                backgroundColor: '#020617',
                border: '1px solid #1e293b',
                fontSize: '12px',
                color: '#94a3b8',
                lineHeight: 1.5,
              }}
            >
              <strong style={{ color: '#e2e8f0', fontWeight: 600 }}>Notes: </strong>
              {complexity.notes}
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default memo(ComplexityPanel);
