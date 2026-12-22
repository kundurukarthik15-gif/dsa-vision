import { useEffect, useState } from 'react';
import type { CodeAnalysis, SupportedCodeLanguage } from '../../api';
import type { VisualizerConfig } from '../../lib/types/visualizer';
import { registerOverlayBackHandler } from '../../utils/capacitorMobile';
import {
  deleteLocalProject,
  deleteLocalRun,
  deleteLocalVisualizer,
  loadLocalProjects,
  loadLocalRuns,
  loadLocalVisualizers,
  saveLocalProject,
  type LocalExecutionRunRecord,
  type LocalProjectRecord,
  type LocalVisualizerRecord,
} from '../../utils/localWorkspace';

export interface MobileSampleOption {
  id: string;
  label: string;
}

interface MobileWorkspaceSheetProps {
  currentTitle: string;
  currentLanguage: SupportedCodeLanguage;
  currentCode: string;
  currentInstructions: string;
  currentAnalysis: CodeAnalysis | null;
  currentConfig: VisualizerConfig | null;
  samples: ReadonlyArray<MobileSampleOption>;
  onSelectSample: (sampleId: string) => void;
  onNewBlank: () => void;
  onLoadProject: (project: LocalProjectRecord) => void;
  onLoadRun: (run: LocalExecutionRunRecord) => void;
  onLoadVisualizer: (viz: LocalVisualizerRecord) => void;
  onStatus?: (message: string) => void;
  onCloseToCode?: () => void;
}

export function MobileWorkspaceSheet({
  currentTitle,
  currentLanguage,
  currentCode,
  currentInstructions,
  currentAnalysis,
  currentConfig,
  samples,
  onSelectSample,
  onNewBlank,
  onLoadProject,
  onLoadRun,
  onLoadVisualizer,
  onStatus,
  onCloseToCode,
}: MobileWorkspaceSheetProps) {
  const [projects, setProjects] = useState<LocalProjectRecord[]>(() => loadLocalProjects());
  const [runs, setRuns] = useState<LocalExecutionRunRecord[]>(() => loadLocalRuns());
  const [visualizers, setVisualizers] = useState<LocalVisualizerRecord[]>(() =>
    loadLocalVisualizers()
  );

  useEffect(() => {
    if (!onCloseToCode) return;
    return registerOverlayBackHandler(onCloseToCode);
  }, [onCloseToCode]);

  const handleSaveCurrentProject = () => {
    const saved = saveLocalProject({
      name: currentTitle || `Workspace (${currentLanguage})`,
      language: currentLanguage,
      sourceCode: currentCode,
      instructions: currentInstructions || null,
      analysis: currentAnalysis,
      config: currentConfig,
    });
    setProjects(loadLocalProjects());
    onStatus?.(`Saved "${saved.name}" locally.`);
  };

  return (
    <div
      aria-label="Mobile Studio Workspace"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div>
          <h3
            className="font-serif-editorial"
            style={{ margin: 0, fontSize: '20px', fontWeight: 500, color: '#F3F5F7' }}
          >
            Workspace & Samples
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#9BA3AE' }}>
            Stored locally in this browser · no login required
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={onNewBlank}
            className="editorial-pill-btn"
            style={{
              minHeight: 40,
              padding: '6px 12px',
              fontSize: '12px',
              backgroundColor: '#171B1E',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              color: '#F3F5F7',
            }}
          >
            + New
          </button>
          <button
            type="button"
            onClick={handleSaveCurrentProject}
            className="editorial-pill-btn"
            style={{
              minHeight: 40,
              padding: '6px 12px',
              fontSize: '12px',
              backgroundColor: '#5B82FF',
              border: '1px solid #5B82FF',
              color: '#080A0F',
            }}
          >
            Save Snapshot
          </button>
        </div>
      </div>

      {/* Starter Templates */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          padding: 12,
          borderRadius: 14,
          backgroundColor: '#0A0C0D',
          border: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#9BA3AE' }}>
          Starter Algorithms
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {samples.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectSample(s.id)}
              style={{
                minHeight: 38,
                padding: '6px 12px',
                borderRadius: 9999,
                border: '1px solid rgba(255, 255, 255, 0.1)',
                backgroundColor: '#171B1E',
                color: '#F3F5F7',
                fontSize: '12px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Saved Visualizers */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          padding: 12,
          borderRadius: 14,
          backgroundColor: '#0A0C0D',
          border: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#9BA3AE' }}>
          Saved Library ({visualizers.length})
        </span>
        {visualizers.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            No saved visualizers yet. Generate one and tap Save to Library.
          </div>
        ) : (
          visualizers.slice(0, 8).map((v) => (
            <div
              key={v.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 10,
                backgroundColor: '#121517',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <button
                type="button"
                onClick={() => onLoadVisualizer(v)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  textAlign: 'left',
                  background: 'transparent',
                  border: 'none',
                  color: '#F3F5F7',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {v.title}
                <span style={{ display: 'block', fontSize: '11px', color: '#9BA3AE', fontWeight: 400 }}>
                  {v.template} · {v.language}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Delete ${v.title}`}
                onClick={() => setVisualizers(deleteLocalVisualizer(v.id))}
                style={{
                  minWidth: 36,
                  minHeight: 36,
                  borderRadius: 8,
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  backgroundColor: '#171B1E',
                  color: '#9BA3AE',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>

      {/* Saved Snapshots */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          padding: 12,
          borderRadius: 14,
          backgroundColor: '#0A0C0D',
          border: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#9BA3AE' }}>
          Saved Snapshots ({projects.length})
        </span>
        {projects.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>No saved snapshots yet.</div>
        ) : (
          projects.slice(0, 8).map((p) => (
            <div
              key={p.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 10,
                backgroundColor: '#121517',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <button
                type="button"
                onClick={() => onLoadProject(p)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  textAlign: 'left',
                  background: 'transparent',
                  border: 'none',
                  color: '#F3F5F7',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {p.name}
                <span style={{ display: 'block', fontSize: '11px', color: '#9BA3AE', fontWeight: 400 }}>
                  {p.language}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Delete ${p.name}`}
                onClick={() => setProjects(deleteLocalProject(p.id))}
                style={{
                  minWidth: 36,
                  minHeight: 36,
                  borderRadius: 8,
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  backgroundColor: '#171B1E',
                  color: '#9BA3AE',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>

      {/* Execution History */}
      {runs.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            padding: 12,
            borderRadius: 14,
            backgroundColor: '#0A0C0D',
            border: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#9BA3AE' }}>
            Execution History ({runs.length})
          </span>
          {runs.slice(0, 6).map((r) => (
            <div
              key={r.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 10,
                backgroundColor: '#121517',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <button
                type="button"
                onClick={() => onLoadRun(r)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  textAlign: 'left',
                  background: 'transparent',
                  border: 'none',
                  color: '#F3F5F7',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {r.title}
                <span style={{ display: 'block', fontSize: '11px', color: '#9BA3AE', fontWeight: 400 }}>
                  {r.template} · {r.language}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Delete run ${r.title}`}
                onClick={() => setRuns(deleteLocalRun(r.id))}
                style={{
                  minWidth: 36,
                  minHeight: 36,
                  borderRadius: 8,
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  backgroundColor: '#171B1E',
                  color: '#9BA3AE',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
