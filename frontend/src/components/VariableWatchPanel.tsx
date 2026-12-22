import { memo, useMemo } from 'react';
import { usePlaybackStore, useCurrentStep } from '../store/playbackStore';
import type { Variable } from '../types/vep';

const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

function formatValue(value: Variable['value']): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

const VariableWatchPanel = () => {
  const currentStep = useCurrentStep();
  const trace = usePlaybackStore((state) => state.trace);
  const currentStepIndex = usePlaybackStore((state) => state.currentStep);

  const variables = currentStep?.variables ?? [];

  // Determine previous step in the trace execution sequence
  const prevStep = currentStepIndex > 0 && trace?.steps ? trace.steps[currentStepIndex - 1] : null;

  // Build lookup map for previous step variables
  const prevVarMap = useMemo(() => {
    const map = new Map<string, Variable['value']>();
    if (!prevStep?.variables) return map;

    for (const v of prevStep.variables) {
      if (v.scope) {
        map.set(`${v.scope}:${v.name}`, v.value);
      }
      if (!map.has(v.name)) {
        map.set(v.name, v.value);
      }
    }
    return map;
  }, [prevStep]);

  return (
    <div
      style={{
        padding: '12px',
        minWidth: '220px',
        fontSize: '13px',
        backgroundColor: '#0f172a',
        border: '1px solid #1e293b',
        borderRadius: 8,
        boxSizing: 'border-box',
        color: '#e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
      aria-label="Variable Watch Panel"
    >
      {/* Panel Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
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
              backgroundColor: '#10b981',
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
            Variables
          </h3>
        </div>
        {variables.length > 0 && (
          <span
            style={{
              fontSize: '11px',
              fontWeight: 500,
              color: '#cbd5e1',
              backgroundColor: '#1e293b',
              padding: '1px 6px',
              borderRadius: 9999,
            }}
          >
            {variables.length}
          </span>
        )}
      </div>

      {/* Variables Content */}
      {variables.length === 0 ? (
        <div
          style={{
            padding: '16px 8px',
            color: '#94a3b8',
            fontStyle: 'italic',
            textAlign: 'center',
          }}
        >
          No variables in this step
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          {variables.map((variable, idx) => {
            const scopedKey = variable.scope ? `${variable.scope}:${variable.name}` : variable.name;
            const hasPrev =
              prevStep !== null &&
              (prevVarMap.has(scopedKey) || prevVarMap.has(variable.name));
            const prevValue = prevVarMap.has(scopedKey)
              ? prevVarMap.get(scopedKey)
              : prevVarMap.get(variable.name);

            const isChanged = prevStep !== null && (!hasPrev || prevValue !== variable.value);

            return (
              <div
                key={`${scopedKey}-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '6px 8px',
                  borderRadius: 6,
                  backgroundColor: isChanged ? 'rgba(245, 158, 11, 0.14)' : '#020617',
                  border: isChanged ? '1px solid #d97706' : '1px solid #1e293b',
                  transition: 'background-color 0.3s ease, border-color 0.3s ease',
                }}
              >
                {/* Variable metadata: name, type, scope */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    flexWrap: 'wrap',
                    minWidth: 0,
                  }}
                >
                  <span
                    style={{
                      fontFamily: MONO_FONT,
                      fontWeight: 600,
                      fontSize: '13px',
                      color: '#f8fafc',
                    }}
                  >
                    {variable.name}
                  </span>

                  {variable.type && (
                    <span
                      style={{
                        fontSize: '11px',
                        color: '#cbd5e1',
                        backgroundColor: '#1e293b',
                        padding: '1px 5px',
                        borderRadius: 4,
                      }}
                      title={`Type: ${variable.type}`}
                    >
                      {variable.type}
                    </span>
                  )}

                  {variable.scope && (
                    <span
                      style={{
                        fontSize: '11px',
                        color: '#c7d2fe',
                        backgroundColor: 'rgba(49, 46, 129, 0.45)',
                        padding: '1px 5px',
                        borderRadius: 4,
                      }}
                      title={`Scope: ${variable.scope}`}
                    >
                      {variable.scope}
                    </span>
                  )}
                </div>

                {/* Variable value */}
                <span
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: '13px',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 4,
                    backgroundColor: isChanged ? 'rgba(245, 158, 11, 0.25)' : '#1e293b',
                    color: isChanged ? '#fcd34d' : '#f1f5f9',
                    border: isChanged ? '1px solid #f59e0b' : '1px solid #334155',
                    transition: 'background-color 0.3s ease, border-color 0.3s ease, color 0.3s ease',
                    whiteSpace: 'nowrap',
                  }}
                  title={
                    variable.referencesNodeId
                      ? `References node "${variable.referencesNodeId}"`
                      : undefined
                  }
                >
                  {formatValue(variable.value)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default memo(VariableWatchPanel);
