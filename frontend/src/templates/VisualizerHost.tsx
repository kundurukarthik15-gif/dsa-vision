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
  VisualizerStepEvent,
} from './displayOptions';

interface VisualizerHostProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
}

export function VisualizerHost({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
}: VisualizerHostProps) {
  const { array, steps } = getActivePreset(config, presetIndex);
  const hasGridSteps = steps.some((step) => Boolean(step.grid));
  const hasRecursionTreeSteps = steps.some((step) => Boolean(step.recursionTree));

  switch (config.meta.template) {
    case 'linked-list':
      return (
        <LinkedListTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'tree':
      return (
        <TreeTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'graph':
      return (
        <GraphTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'recursion-tree':
      return (
        <RecursionTreeTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'dp-table':
      return (
        <DPTableTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'grid':
      return (
        <GridTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'sort':
      return (
        <SortTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'search':
      return (
        <SearchTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'two-pointer':
      return (
        <TwoPointerTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'recursion':
    case 'generic':
      if (hasRecursionTreeSteps) {
        return (
          <RecursionTreeTemplate
            config={config}
            presetIndex={presetIndex}
            embedded={embedded}
            displayOptions={displayOptions}
            onStepChange={onStepChange}
          />
        );
      }
      if (hasGridSteps) {
        return (
          <GridTemplate
            config={config}
            presetIndex={presetIndex}
            embedded={embedded}
            displayOptions={displayOptions}
            onStepChange={onStepChange}
          />
        );
      }
      return (
        <RecursionTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
    case 'array-scan':
    default:
      if (array.length === 0) {
        return (
          <RecursionTemplate
            config={config}
            presetIndex={presetIndex}
            embedded={embedded}
            displayOptions={displayOptions}
            onStepChange={onStepChange}
          />
        );
      }
      return (
        <ArrayScanTemplate
          config={config}
          presetIndex={presetIndex}
          embedded={embedded}
          displayOptions={displayOptions}
          onStepChange={onStepChange}
        />
      );
  }
}
