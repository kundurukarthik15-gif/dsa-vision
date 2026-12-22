import type { MutableRefObject } from 'react';
import { getActivePreset, type VisualizerConfig } from '../lib/types/visualizer';
import { ArrayScanTemplate } from './ArrayScanTemplate';
import { SortTemplate } from './SortTemplate';
import { SearchTemplate } from './SearchTemplate';
import { TwoPointerTemplate } from './TwoPointerTemplate';
import { RecursionTemplate } from './RecursionTemplate';
import { RecursionTreeTemplate } from './RecursionTreeTemplate';
import { GridTemplate } from './GridTemplate';
import { DPTableTemplate } from './DPTableTemplate';
import { LinkedListTemplate } from './LinkedListTemplate';
import { TreeTemplate } from './TreeTemplate';
import { GraphTemplate } from './GraphTemplate';
import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';

interface VisualizerHostProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

export function VisualizerHost({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: VisualizerHostProps) {
  const { array, steps } = getActivePreset(config, presetIndex);
  const hasGridSteps = steps.some((step) => Boolean(step.grid));
  const hasRecursionTreeSteps = steps.some((step) => Boolean(step.recursionTree));

  const commonProps = {
    config,
    presetIndex,
    embedded,
    displayOptions,
    onStepChange,
    controlRef,
  };

  switch (config.meta.template) {
    case 'linked-list':
      return <LinkedListTemplate {...commonProps} />;
    case 'tree':
      return <TreeTemplate {...commonProps} />;
    case 'graph':
      return <GraphTemplate {...commonProps} />;
    case 'recursion-tree':
      return <RecursionTreeTemplate {...commonProps} />;
    case 'dp-table':
      return <DPTableTemplate {...commonProps} />;
    case 'grid':
      return <GridTemplate {...commonProps} />;
    case 'sort':
      return <SortTemplate {...commonProps} />;
    case 'search':
      return <SearchTemplate {...commonProps} />;
    case 'two-pointer':
      return <TwoPointerTemplate {...commonProps} />;
    case 'recursion':
    case 'generic':
      if (hasRecursionTreeSteps) {
        return <RecursionTreeTemplate {...commonProps} />;
      }
      if (hasGridSteps) {
        return <GridTemplate {...commonProps} />;
      }
      return <RecursionTemplate {...commonProps} />;
    case 'array-scan':
    default:
      if (array.length === 0) {
        return <RecursionTemplate {...commonProps} />;
      }
      return <ArrayScanTemplate {...commonProps} />;
  }
}
