import type { Color, Verification } from '../lib/types/visualizer';

export const TEMPLATE_COLOR_TEXT: Record<Color, string> = {
  amber: 'text-amber-400',
  sky: 'text-sky-400',
  emerald: 'text-emerald-400',
  rose: 'text-rose-400',
  indigo: 'text-indigo-400',
  slate: 'text-slate-400',
};

export const TEMPLATE_BADGE_CLASS: Record<Color, string> = {
  amber: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
  sky: 'bg-sky-500/20 text-sky-300 border border-sky-500/30',
  emerald: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
  rose: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',
  indigo: 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30',
  slate: 'bg-slate-700/70 text-slate-300 border border-slate-600',
};

export const POINTER_BADGE_CLASS: Record<Color, string> = {
  amber: 'bg-amber-400 text-slate-950',
  sky: 'bg-sky-400 text-slate-950',
  emerald: 'bg-emerald-400 text-slate-950',
  rose: 'bg-rose-400 text-slate-950',
  indigo: 'bg-indigo-400 text-slate-950',
  slate: 'bg-slate-300 text-slate-950',
};

export function formatVerificationBadge(verification?: Verification): string | null {
  if (!verification || !verification.verified) return null;
  switch (verification.source) {
    case 'deterministic':
      return '✓ Verified · Deterministic';
    case 'execution':
      return '✓ Verified · Real Execution';
    case 'llm-repaired':
      return '✓ Verified · Repaired';
    case 'llm-validated':
      return '✓ Verified · Invariant Checked';
    default:
      return '✓ Verified';
  }
}
