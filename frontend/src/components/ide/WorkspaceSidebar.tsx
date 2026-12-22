import type {
  LocalExecutionRunRecord,
  LocalProjectRecord,
} from '../../utils/localWorkspace';

interface WorkspaceSidebarProps {
  loading?: boolean;
  error: string | null;
  projects: LocalProjectRecord[];
  runs: LocalExecutionRunRecord[];
  activeProjectId: string | null;
  activeRunId: string | null;
  onOpenProject: (project: LocalProjectRecord) => void;
  onDeleteProject: (id: string) => void;
  onOpenRun: (run: LocalExecutionRunRecord) => void;
  onDeleteRun: (id: string) => void;
  onNewProject: () => void;
}

export function WorkspaceSidebar({
  loading = false,
  error,
  projects,
  runs,
  activeProjectId,
  activeRunId,
  onOpenProject,
  onDeleteProject,
  onOpenRun,
  onDeleteRun,
  onNewProject,
}: WorkspaceSidebarProps) {
  return (
    <aside
      aria-label="Workspace Projects and Execution Runs"
      className="editorial-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        padding: 16,
        minWidth: 0,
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
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#F3F5F7' }}>
          Workspace Files
        </span>
        <button
          type="button"
          onClick={onNewProject}
          style={{
            padding: '3px 9px',
            fontSize: '11px',
            fontWeight: 600,
            borderRadius: 9999,
            border: '1px solid rgba(255, 255, 255, 0.12)',
            backgroundColor: '#171B1E',
            color: '#F3F5F7',
            cursor: 'pointer',
          }}
        >
          + New
        </button>
      </div>

      <div style={{ fontSize: '11px', color: '#9BA3AE' }}>
        Saved locally in this browser · no login required
      </div>

      {error && (
        <div role="alert" style={{ fontSize: '12px', color: '#fda4af' }}>
          {error}
        </div>
      )}

      {loading && (
        <div style={{ fontSize: '12px', color: '#94a3b8' }}>
          Loading workspace history...
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: '#94a3b8',
            textTransform: 'uppercase',
          }}
        >
          Projects ({projects.length})
        </div>
        {projects.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            No saved projects yet.
          </div>
        ) : (
          projects.map((proj) => {
            const isActive = activeProjectId === proj.id;
            return (
              <div
                key={proj.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  padding: '6px 8px',
                  borderRadius: 6,
                  border: isActive ? '1px solid #6366f1' : '1px solid #1e293b',
                  backgroundColor: isActive ? 'rgba(79, 70, 229, 0.2)' : '#0f172a',
                }}
              >
                <button
                  type="button"
                  onClick={() => onOpenProject(proj)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    textAlign: 'left',
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: '#e2e8f0',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {proj.name}
                  </div>
                  <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 500 }}>
                    {proj.language}
                    {proj.config ? ` · ${proj.config.meta.template}` : ''}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={`Delete project ${proj.name}`}
                  onClick={() => onDeleteProject(proj.id)}
                  style={{
                    padding: '2px 6px',
                    fontSize: '11px',
                    borderRadius: 4,
                    border: '1px solid #334155',
                    backgroundColor: '#1e293b',
                    color: '#fda4af',
                    cursor: 'pointer',
                  }}
                >
                  Del
                </button>
              </div>
            );
          })
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: '#94a3b8',
            textTransform: 'uppercase',
          }}
        >
          Recent Runs ({runs.length})
        </div>
        {runs.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            No saved execution runs yet.
          </div>
        ) : (
          runs.map((run) => {
            const isActive = activeRunId === run.id;
            return (
              <div
                key={run.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  padding: '6px 8px',
                  borderRadius: 6,
                  border: isActive ? '1px solid #0284c7' : '1px solid #1e293b',
                  backgroundColor: isActive ? 'rgba(14, 165, 233, 0.16)' : '#0f172a',
                }}
              >
                <button
                  type="button"
                  onClick={() => onOpenRun(run)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    textAlign: 'left',
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: '#e2e8f0',
                    fontSize: '12px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {run.title}
                  </div>
                  <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                    {run.template} · {run.language}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={`Delete run ${run.title}`}
                  onClick={() => onDeleteRun(run.id)}
                  style={{
                    padding: '2px 6px',
                    fontSize: '11px',
                    borderRadius: 4,
                    border: '1px solid #334155',
                    backgroundColor: '#1e293b',
                    color: '#fda4af',
                    cursor: 'pointer',
                  }}
                >
                  Del
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
