import type { CodeAnalysis } from '../../api';

interface AnalysisPanelProps {
  analysis: CodeAnalysis | null;
  loading: boolean;
  error: string | null;
  onJumpToLine?: (line: number) => void;
  onRunAnalyze: () => void;
}

const CONFIDENCE_STYLE: Record<'low' | 'medium' | 'high', { bg: string; color: string; border: string }> = {
  high: {
    bg: 'rgba(244, 63, 94, 0.16)',
    color: '#fda4af',
    border: '1px solid rgba(244, 63, 94, 0.4)',
  },
  medium: {
    bg: 'rgba(245, 158, 11, 0.16)',
    color: '#fcd34d',
    border: '1px solid rgba(245, 158, 11, 0.4)',
  },
  low: {
    bg: 'rgba(56, 189, 248, 0.14)',
    color: '#7dd3fc',
    border: '1px solid rgba(56, 189, 248, 0.35)',
  },
};

export function AnalysisPanel({
  analysis,
  loading,
  error,
  onJumpToLine,
  onRunAnalyze,
}: AnalysisPanelProps) {
  if (loading) {
    return (
      <div style={{ padding: 14, color: '#94a3b8', fontSize: '13px' }}>
        Analyzing syntax, complexity, and edge cases...
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        style={{
          padding: 12,
          borderRadius: 8,
          backgroundColor: 'rgba(127, 29, 29, 0.35)',
          border: '1px solid #991b1b',
          color: '#fecaca',
          fontSize: '13px',
        }}
      >
        {error}
      </div>
    );
  }

  if (!analysis) {
    return (
      <div
        style={{
          padding: 16,
          borderRadius: 8,
          border: '1px dashed #334155',
          backgroundColor: '#020617',
          color: '#94a3b8',
          fontSize: '13px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          alignItems: 'flex-start',
        }}
      >
        <span>
          Click <strong style={{ color: '#e2e8f0' }}>Analyze Code</strong> to inspect syntax
          errors, suspected bugs, Big-O complexity, and edge cases.
        </span>
        <button
          type="button"
          onClick={onRunAnalyze}
          style={{
            padding: '6px 12px',
            fontSize: '12px',
            fontWeight: 600,
            borderRadius: 6,
            border: '1px solid #0284c7',
            backgroundColor: 'rgba(14, 165, 233, 0.16)',
            color: '#7dd3fc',
            cursor: 'pointer',
          }}
        >
          Analyze Code
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: '13px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <span
          style={{
            padding: '3px 9px',
            borderRadius: 999,
            fontSize: '11px',
            fontWeight: 700,
            backgroundColor: analysis.syntaxValid
              ? 'rgba(16, 185, 129, 0.16)'
              : 'rgba(244, 63, 94, 0.18)',
            color: analysis.syntaxValid ? '#6ee7b7' : '#fda4af',
            border: analysis.syntaxValid
              ? '1px solid rgba(16, 185, 129, 0.4)'
              : '1px solid rgba(244, 63, 94, 0.45)',
          }}
        >
          {analysis.syntaxValid
            ? 'Syntax Valid'
            : `${analysis.confirmedErrors.length} Syntax Error(s)`}
        </span>

        <span
          style={{
            padding: '3px 9px',
            borderRadius: 999,
            fontSize: '11px',
            fontWeight: 600,
            backgroundColor: 'rgba(99, 102, 241, 0.16)',
            color: '#c7d2fe',
            border: '1px solid rgba(99, 102, 241, 0.35)',
          }}
        >
          Time: {analysis.complexity.time}
        </span>
        <span
          style={{
            padding: '3px 9px',
            borderRadius: 999,
            fontSize: '11px',
            fontWeight: 600,
            backgroundColor: 'rgba(56, 189, 248, 0.14)',
            color: '#7dd3fc',
            border: '1px solid rgba(56, 189, 248, 0.35)',
          }}
        >
          Space: {analysis.complexity.space}
        </span>
      </div>

      <div
        style={{
          padding: 10,
          borderRadius: 8,
          backgroundColor: '#020617',
          border: '1px solid #1e293b',
          color: '#e2e8f0',
          lineHeight: 1.5,
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>
          ALGORITHM SUMMARY
        </div>
        <div>{analysis.algorithmSummary}</div>
        <div style={{ marginTop: 6, fontSize: '12px', color: '#94a3b8' }}>
          {analysis.complexity.explanation}
        </div>
      </div>

      {analysis.confirmedErrors.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#fda4af' }}>
            CONFIRMED SYNTAX ERRORS
          </div>
          {analysis.confirmedErrors.map((err, idx) => (
            <button
              key={`${err.line}-${idx}`}
              type="button"
              onClick={() => onJumpToLine?.(err.line)}
              style={{
                textAlign: 'left',
                padding: '8px 10px',
                borderRadius: 8,
                backgroundColor: 'rgba(127, 29, 29, 0.25)',
                border: '1px solid rgba(244, 63, 94, 0.45)',
                color: '#fecaca',
                fontSize: '12px',
                cursor: onJumpToLine ? 'pointer' : 'default',
              }}
            >
              <strong>Line {err.line}:</strong> {err.message}
            </button>
          ))}
        </div>
      )}

      {analysis.suspectedIssues.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#cbd5e1' }}>
            SUSPECTED ISSUES
          </div>
          {analysis.suspectedIssues.map((issue, idx) => {
            const st = CONFIDENCE_STYLE[issue.confidence];
            return (
              <div
                key={`${issue.message}-${idx}`}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  backgroundColor: '#020617',
                  border: '1px solid #334155',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontWeight: 600, color: '#f8fafc', fontSize: '12px' }}>
                    {issue.line ? `Line ${issue.line}: ` : ''}
                    {issue.message}
                  </span>
                  <span
                    style={{
                      padding: '1px 6px',
                      borderRadius: 4,
                      fontSize: '10px',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      backgroundColor: st.bg,
                      color: st.color,
                      border: st.border,
                    }}
                  >
                    {issue.confidence}
                  </span>
                </div>
                <span style={{ fontSize: '12px', color: '#94a3b8' }}>{issue.reason}</span>
              </div>
            );
          })}
        </div>
      )}

      {analysis.edgeCases.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8' }}>
            EDGE CASES TO TEST
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, color: '#cbd5e1', fontSize: '12px', lineHeight: 1.55 }}>
            {analysis.edgeCases.map((ec, idx) => (
              <li key={`${ec}-${idx}`}>{ec}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
