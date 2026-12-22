import type { CodeLine, EventType } from '../lib/types/visualizer';
import { INDENT_PX_PER_LEVEL, normalizeDisplayIndents } from './codeIndent';

interface CodePanelProps {
  code: CodeLine[];
  activeLine: number;
  eventType: EventType;
  language: 'python' | 'javascript';
  currentStepIndex: number;
  totalSteps: number;
}

export function CodePanel({
  code,
  activeLine,
  eventType,
  language,
  currentStepIndex,
  totalSteps,
}: CodePanelProps) {
  const lines = normalizeDisplayIndents(code);

  const activeClasses =
    eventType === 'reset' || eventType === 'swap'
      ? 'bg-rose-500/15 border-rose-400'
      : eventType === 'new-max' || eventType === 'done'
      ? 'bg-emerald-500/15 border-emerald-400'
      : 'bg-indigo-500/15 border-indigo-400';

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-w-0 w-full">
      <div className="px-4 py-2.5 bg-slate-800/60 border-b border-slate-800 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 shrink-0" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 shrink-0" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 shrink-0" />
          <span className="ml-1.5 text-xs font-mono text-slate-400 truncate">
            solution.{language === 'python' ? 'py' : 'js'}
          </span>
        </div>
        <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-lg bg-slate-950 text-indigo-400 border border-slate-800 shrink-0">
          Step {currentStepIndex + 1} / {totalSteps}
        </span>
      </div>

      {/* Single horizontal scroll wrapper so line numbers and code lines scroll together cleanly */}
      <div className="w-full overflow-x-auto select-none">
        <div className="min-w-full w-max py-2 font-mono text-[13px] leading-5">
          {lines.map((item) => {
            const active = item.line === activeLine;
            return (
              <div
                key={item.line}
                className={`flex items-center px-3 py-0.5 border-l-2 transition-colors duration-150 ${
                  active ? activeClasses : 'border-transparent'
                }`}
              >
                <span className="w-7 text-right pr-3 text-slate-600 select-none shrink-0 text-xs leading-5">
                  {item.line}
                </span>
                <span className="w-4 text-indigo-400 font-bold select-none shrink-0 leading-5">
                  {active ? '▶' : ''}
                </span>
                <pre
                  className="m-0 p-0 bg-transparent border-0 font-mono text-[13px] leading-5 whitespace-pre text-slate-200"
                  style={{
                    margin: 0,
                    padding: 0,
                    paddingLeft: `${item.level * INDENT_PX_PER_LEVEL}px`,
                    background: 'transparent',
                    border: 0,
                    lineHeight: '20px',
                    fontSize: '13px',
                    tabSize: 2,
                  }}
                  dangerouslySetInnerHTML={{ __html: item.isEmpty ? ' ' : item.html }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
