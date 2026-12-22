import type { Step } from '../lib/types/visualizer';

export type VisualizerLayoutMode = 'split' | 'visualizer-only' | 'code-only';
export type VisualizerDensity = 'compact' | 'normal' | 'comfortable';

export interface VisualizerStepEvent {
  stepIndex: number;
  totalSteps: number;
  step: Step;
  isPlaying?: boolean;
  playbackSpeed?: number;
}

export interface VisualizerPlaybackController {
  prev: () => void;
  next: () => void;
  togglePlay: () => void;
  reset: () => void;
  jumpTo: (index: number) => void;
  setSpeed: (ms: number) => void;
}

export interface VisualizerDisplayOptions {
  layout: VisualizerLayoutMode;
  showCodePanel: boolean;
  showVariableCards: boolean;
  showExecutionState: boolean;
  showExplanation: boolean;
  showChart: boolean;
  density: VisualizerDensity;
  defaultSpeedMs: number;
  editorialCompact?: boolean;
  hideInlinePlayback?: boolean;
}

export const DEFAULT_VISUALIZER_DISPLAY_OPTIONS: VisualizerDisplayOptions = {
  layout: 'split',
  showCodePanel: true,
  showVariableCards: true,
  showExecutionState: true,
  showExplanation: true,
  showChart: true,
  density: 'normal',
  defaultSpeedMs: 750,
  editorialCompact: false,
  hideInlinePlayback: false,
};

export function resolveVisualizerDisplayOptions(
  partial?: Partial<VisualizerDisplayOptions>
): VisualizerDisplayOptions {
  return {
    ...DEFAULT_VISUALIZER_DISPLAY_OPTIONS,
    ...partial,
  };
}
