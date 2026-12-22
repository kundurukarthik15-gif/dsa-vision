import { useEffect } from 'react';
import {
  DEFAULT_VISUALIZER_DISPLAY_OPTIONS,
  type VisualizerDensity,
  type VisualizerDisplayOptions,
} from '../../templates/displayOptions';
import { registerOverlayBackHandler } from '../../utils/capacitorMobile';

export type MaxStepsLimit = 20 | 50 | 'all';

interface MobileStageOptionsSheetProps {
  open: boolean;
  onClose: () => void;
  displayOptions: VisualizerDisplayOptions;
  onChangeOptions: (next: VisualizerDisplayOptions) => void;
  maxStepsLimit: MaxStepsLimit;
  onChangeMaxSteps: (next: MaxStepsLimit) => void;
}

const TOGGLES = [
  { key: 'showCodePanel', label: 'Code panel' },
  { key: 'showVariableCards', label: 'Variable cards' },
  { key: 'showExecutionState', label: 'Execution State / Call stack' },
  { key: 'showExplanation', label: 'Explanation' },
  { key: 'showChart', label: 'Chart' },
] as const;

const DENSITIES: ReadonlyArray<{ id: VisualizerDensity; label: string }> = [
  { id: 'compact', label: 'Compact' },
  { id: 'normal', label: 'Normal' },
  { id: 'comfortable', label: 'Comfortable' },
];

export function MobileStageOptionsSheet({
  open,
  onClose,
  displayOptions,
  onChangeOptions,
  maxStepsLimit,
  onChangeMaxSteps,
}: MobileStageOptionsSheetProps) {
  useEffect(() => {
    if (!open) return;
    return registerOverlayBackHandler(onClose);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Stage Options"
      className="mobile-bottom-sheet-backdrop"
      onClick={onClose}
    >
      <div
        className="mobile-bottom-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <div
          style={{
            width: 38,
            height: 4,
            borderRadius: 9999,
            backgroundColor: 'rgba(255, 255, 255, 0.2)',
            margin: '0 auto',
          }}
        />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <h2
            className="font-serif-editorial"
            style={{ margin: 0, fontSize: '20px', fontWeight: 500, color: '#F3F5F7' }}
          >
            Stage Options
          </h2>
          <button
            type="button"
            onClick={onClose}
            style={{
              minHeight: 40,
              minWidth: 40,
              padding: '6px 12px',
              borderRadius: 9999,
              border: '1px solid rgba(255, 255, 255, 0.12)',
              backgroundColor: '#171B1E',
              color: '#F3F5F7',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Done
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: '#9BA3AE' }}>
            Visible Panels
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {TOGGLES.map((t) => {
              const active = displayOptions[t.key];
              return (
                <button
                  key={t.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChangeOptions({
                      ...displayOptions,
                      [t.key]: !displayOptions[t.key],
                    })
                  }
                  style={{
                    minHeight: 40,
                    padding: '6px 12px',
                    borderRadius: 9999,
                    border: active
                      ? '1px solid #5B82FF'
                      : '1px solid rgba(255, 255, 255, 0.12)',
                    backgroundColor: active ? 'rgba(91, 130, 255, 0.2)' : '#171B1E',
                    color: active ? '#F3F5F7' : '#9BA3AE',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {active ? '✓ ' : ''}
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: '#9BA3AE' }}>
            Stage Density
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {DENSITIES.map((d) => {
              const active = displayOptions.density === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChangeOptions({ ...displayOptions, density: d.id })
                  }
                  style={{
                    minHeight: 42,
                    padding: '6px 8px',
                    borderRadius: 10,
                    border: active
                      ? '1px solid #2DD4A7'
                      : '1px solid rgba(255, 255, 255, 0.1)',
                    backgroundColor: active ? 'rgba(45, 212, 167, 0.16)' : '#171B1E',
                    color: active ? '#2DD4A7' : '#9BA3AE',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label
              htmlFor="mobile-options-max-steps"
              style={{ fontSize: '12px', fontWeight: 600, color: '#9BA3AE' }}
            >
              Max steps shown
            </label>
            <select
              id="mobile-options-max-steps"
              value={String(maxStepsLimit)}
              onChange={(e) => {
                const v = e.target.value;
                onChangeMaxSteps(v === 'all' ? 'all' : (Number(v) as 20 | 50));
              }}
              style={{
                minHeight: 42,
                padding: '6px 10px',
                borderRadius: 10,
                border: '1px solid rgba(255, 255, 255, 0.12)',
                backgroundColor: '#0A0C0D',
                color: '#F3F5F7',
                fontSize: '13px',
              }}
            >
              <option value="20">20 steps</option>
              <option value="50">50 steps</option>
              <option value="all">All steps</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label
              htmlFor="mobile-options-speed"
              style={{ fontSize: '12px', fontWeight: 600, color: '#9BA3AE' }}
            >
              Default Speed
            </label>
            <select
              id="mobile-options-speed"
              value={String(displayOptions.defaultSpeedMs)}
              onChange={(e) =>
                onChangeOptions({
                  ...displayOptions,
                  defaultSpeedMs: Number(e.target.value),
                })
              }
              style={{
                minHeight: 42,
                padding: '6px 10px',
                borderRadius: 10,
                border: '1px solid rgba(255, 255, 255, 0.12)',
                backgroundColor: '#0A0C0D',
                color: '#F3F5F7',
                fontSize: '13px',
              }}
            >
              <option value="1300">0.5x</option>
              <option value="750">1x</option>
              <option value="350">2x</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onChangeOptions(DEFAULT_VISUALIZER_DISPLAY_OPTIONS);
            onChangeMaxSteps('all');
          }}
          style={{
            minHeight: 42,
            borderRadius: 10,
            border: '1px solid rgba(255, 255, 255, 0.1)',
            backgroundColor: '#0A0C0D',
            color: '#9BA3AE',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Reset Stage Defaults
        </button>
      </div>
    </div>
  );
}
