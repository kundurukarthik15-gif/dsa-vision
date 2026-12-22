import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  analyzeCodeSnippet,
  fetchGeneratorStatus,
  generateCatalogVisualizer,
  generateVisualizerFromCode,
  type AssistantStepContext,
  type CodeAnalysis,
  type CodeLanguage,
  type LlmProvider,
  type SupportedCodeLanguage,
} from '../api';
import {
  saveLocalVisualizer,
} from '../utils/localWorkspace';
import { parseConfig, type VisualizerConfig } from '../lib/types/visualizer';
import {
  DEFAULT_VISUALIZER_DISPLAY_OPTIONS,
  type VisualizerDensity,
  type VisualizerDisplayOptions,
  type VisualizerLayoutMode,
  type VisualizerStepEvent,
} from '../templates/displayOptions';
import { VisualizerHost } from '../templates/VisualizerHost';
import { downloadStandaloneHtml } from '../utils/exportStandaloneHtml';
import { AnalysisPanel } from './ide/AnalysisPanel';
import { CodeEditorPane } from './ide/CodeEditorPane';
import { CoDeveloperChat } from './ide/CoDeveloperChat';

type SampleId =
  | 'kadane'
  | 'bubble-sort'
  | 'binary-search'
  | 'two-sum'
  | 'linked-list'
  | 'tree'
  | 'graph'
  | 'dp-table'
  | 'recursion-tree';
type MaxStepsLimit = 20 | 50 | 'all';

function buildPreviewConfig(
  config: VisualizerConfig,
  maxStepsLimit: MaxStepsLimit
): VisualizerConfig {
  if (maxStepsLimit === 'all') {
    return config;
  }
  return {
    ...config,
    ...(config.steps ? { steps: config.steps.slice(0, maxStepsLimit) } : {}),
        ...(config.presets
      ? {
          presets: config.presets.map((preset) => ({
            ...preset,
            ...(preset.steps ? { steps: preset.steps.slice(0, maxStepsLimit) } : {}),
          })),
        }
      : {}),
  };
}

const SAMPLES: Record<SampleId, Record<CodeLanguage, string>> = {
  kadane: {
    python: `class Solution:
    def maxSubArray(self, nums: List[int]) -> int:
        res = nums[0]
        total = 0

        for n in nums:
            if total < 0:
                total = 0

            total += n
            res = max(res, total)

        return res`,
    javascript: `function maxSubArray(nums) {
  let res = nums[0];
  let total = 0;

  for (const n of nums) {
    if (total < 0) {
      total = 0;
    }

    total += n;
    res = Math.max(res, total);
  }

  return res;
}`,
  },
  'bubble-sort': {
    python: `def bubbleSort(arr):
    n = len(arr)
    for i in range(n - 1):
        for j in range(n - 1 - i):
            if arr[j] > arr[j + 1]:
                arr[j], arr[j + 1] = arr[j + 1], arr[j]
    return arr`,
    javascript: `function bubbleSort(arr) {
  const n = arr.length;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1 - i; j++) {
      if (arr[j] > arr[j + 1]) {
        const tmp = arr[j];
        arr[j] = arr[j + 1];
        arr[j + 1] = tmp;
      }
    }
  }
  return arr;
}`,
  },
  'binary-search': {
    python: `def binarySearch(nums, target):
    lo = 0
    hi = len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1`,
    javascript: `function binarySearch(nums, target) {
  let lo = 0;
  let hi = nums.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (nums[mid] === target) {
      return mid;
    }
    if (nums[mid] < target) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return -1;
}`,
  },
  'two-sum': {
    python: `def twoSum(nums, target):
    left = 0
    right = len(nums) - 1
    while left < right:
        s = nums[left] + nums[right]
        if s == target:
            return [left, right]
        if s < target:
            left += 1
        else:
            right -= 1
    return []`,
    javascript: `function twoSum(nums, target) {
  let left = 0;
  let right = nums.length - 1;
  while (left < right) {
    const s = nums[left] + nums[right];
    if (s === target) {
      return [left, right];
    }
    if (s < target) {
      left += 1;
    } else {
      right -= 1;
    }
  }
  return [];
}`,
  },
  'linked-list': {
    python: `def reverseList(head):
    prev = None
    curr = head
    while curr:
        nxt = curr.next
        curr.next = prev
        prev = curr
        curr = nxt
    return prev`,
    javascript: `function reverseList(head) {
  let prev = null;
  let curr = head;
  while (curr !== null) {
    const next = curr.next;
    curr.next = prev;
    prev = curr;
    curr = next;
  }
  return prev;
}`,
  },
  tree: {
    python: `def insertIntoBST(root, val):
    if root is None:
        return TreeNode(val)
    if val < root.val:
        root.left = insertIntoBST(root.left, val)
    else:
        root.right = insertIntoBST(root.right, val)
    return root`,
    javascript: `function insertIntoBST(root, val) {
  if (root === null) {
    return new TreeNode(val);
  }
  if (val < root.val) {
    root.left = insertIntoBST(root.left, val);
  } else {
    root.right = insertIntoBST(root.right, val);
  }
  return root;
}`,
  },
  graph: {
    python: `def bfs(graph, start):
    visited = set([start])
    queue = [start]
    order = []
    while queue:
        node = queue.pop(0)
        order.append(node)
        for nei in graph[node]:
            if nei not in visited:
                visited.add(nei)
                queue.append(nei)
    return order`,
    javascript: `function bfs(graph, start) {
  const visited = new Set([start]);
  const queue = [start];
  const order = [];
  while (queue.length > 0) {
    const node = queue.shift();
    order.push(node);
    for (const nei of graph[node]) {
      if (!visited.has(nei)) {
        visited.add(nei);
        queue.push(nei);
      }
    }
  }
  return order;
}`,
  },
  'dp-table': {
    python: `def knapsack(weights, values, W):
    n = len(weights)
    dp = [[0] * (W + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        for w in range(1, W + 1):
            if weights[i - 1] <= w:
                dp[i][w] = max(dp[i - 1][w], values[i - 1] + dp[i - 1][w - weights[i - 1]])
            else:
                dp[i][w] = dp[i - 1][w]
    return dp[n][W]`,
    javascript: `function knapsack(weights, values, W) {
  const n = weights.length;
  const dp = Array.from({ length: n + 1 }, () => Array(W + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let w = 1; w <= W; w++) {
      if (weights[i - 1] <= w) {
        dp[i][w] = Math.max(dp[i - 1][w], values[i - 1] + dp[i - 1][w - weights[i - 1]]);
      } else {
        dp[i][w] = dp[i - 1][w];
      }
    }
  }
  return dp[n][W];
}`,
  },
  'recursion-tree': {
    python: `def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)`,
    javascript: `function fib(n) {
  if (n <= 1) {
    return n;
  }
  return fib(n - 1) + fib(n - 2);
}`,
  },
};

const SAMPLE_BUTTONS: { id: SampleId; label: string }[] = [
  { id: 'kadane', label: 'Kadane' },
  { id: 'bubble-sort', label: 'Bubble Sort' },
  { id: 'binary-search', label: 'Binary Search' },
  { id: 'two-sum', label: 'Two Sum' },
  { id: 'linked-list', label: 'Linked List' },
  { id: 'tree', label: 'Tree' },
  { id: 'graph', label: 'Graph' },
  { id: 'dp-table', label: 'DP Table' },
  { id: 'recursion-tree', label: 'Recursion Tree' },
];

export interface StudioPresetPayload {
  key: number;
  slug?: string;
  title: string;
  code: string;
  language: SupportedCodeLanguage;
  instructions?: string;
  autoGenerate?: boolean;
}

export interface CodeGeneratorTabProps {
  initialPreset?: StudioPresetPayload | null;
}

export default function CodeGeneratorTab({
  initialPreset = null,
}: CodeGeneratorTabProps = {}) {

  const [language, setLanguage] = useState<SupportedCodeLanguage>('python');
  const [activeSample, setActiveSample] = useState<SampleId>('kadane');
  const [provider, setProvider] = useState<LlmProvider | 'auto'>('auto');
  const [availableProviders, setAvailableProviders] = useState<LlmProvider[]>([]);
  const [activeBackendProvider, setActiveBackendProvider] = useState<LlmProvider | null>(null);
  const [code, setCode] = useState<string>(SAMPLES.kadane.python);
  const [instructions, setInstructions] = useState<string>('');
  const [appliedInstructions, setAppliedInstructions] = useState<string | null>(null);
  const [displayOptions, setDisplayOptions] = useState<VisualizerDisplayOptions>(
    DEFAULT_VISUALIZER_DISPLAY_OPTIONS
  );
  const [maxStepsLimit, setMaxStepsLimit] = useState<MaxStepsLimit>('all');
  const [generatedConfig, setGeneratedConfig] = useState<VisualizerConfig | null>(null);
  const [renderCount, setRenderCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedRecord, setSavedRecord] = useState<{ id: string; title: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [rightTab, setRightTab] = useState<'analysis' | 'chat'>('analysis');
  const [analysis, setAnalysis] = useState<CodeAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [syncedStep, setSyncedStep] = useState<AssistantStepContext | undefined>(undefined);
  const [editorFocusLine, setEditorFocusLine] = useState<{ line: number; seq: number } | null>(
    null
  );
  const [workspaceStatus, setWorkspaceStatus] = useState<string | null>(null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState<boolean>(true);

  const previewConfig = useMemo(
    () => (generatedConfig ? buildPreviewConfig(generatedConfig, maxStepsLimit) : null),
    [generatedConfig, maxStepsLimit]
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const status = await fetchGeneratorStatus();
      if (!cancelled && status) {
        setAvailableProviders(status.availableProviders);
        setActiveBackendProvider(status.provider);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!initialPreset) return;
    setLanguage(initialPreset.language);
    setCode(initialPreset.code);
    setInstructions(initialPreset.instructions ?? '');
    setAnalysis(null);
    setAnalysisError(null);
    setError(null);
    setSavedRecord(null);
    setWorkspaceStatus(`Loaded lesson "${initialPreset.title}".`);

    if (
      !initialPreset.autoGenerate ||
      (initialPreset.language !== 'python' && initialPreset.language !== 'javascript')
    ) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    const presetLang = initialPreset.language as CodeLanguage;
    const runGeneration = initialPreset.slug
      ? generateCatalogVisualizer(initialPreset.slug, presetLang)
          .then((r) => r.config)
          .catch(() =>
            generateVisualizerFromCode({
              code: initialPreset.code,
              language: presetLang,
              ...(initialPreset.instructions
                ? { instructions: initialPreset.instructions }
                : {}),
            })
          )
      : generateVisualizerFromCode({
          code: initialPreset.code,
          language: presetLang,
          ...(initialPreset.instructions ? { instructions: initialPreset.instructions } : {}),
        });

    void runGeneration
      .then((cfg) => {
        if (cancelled) return;
        const validated = parseConfig(cfg);
        setGeneratedConfig(validated);
        setAppliedInstructions(
          validated.meta.requestedInstructions ?? (initialPreset.instructions || null)
        );
        setRenderCount((prev) => prev + 1);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Failed to generate lesson visualizer.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialPreset]);

  const handleLoadSample = (sampleId: SampleId = activeSample) => {
    setError(null);
    setSavedRecord(null);
    setAnalysis(null);
    setAnalysisError(null);
    setActiveSample(sampleId);
    const sampleLang: CodeLanguage = language === 'javascript' ? 'javascript' : 'python';
    if (language !== 'python' && language !== 'javascript') {
      setLanguage('python');
    }
    setCode(SAMPLES[sampleId][sampleLang]);
  };

  const handleLanguageChange = (nextLang: SupportedCodeLanguage) => {
    setLanguage(nextLang);
    setError(null);
    setSavedRecord(null);
    setAnalysis(null);
    setAnalysisError(null);
    if (nextLang === 'python' || nextLang === 'javascript') {
      const currentSample = SAMPLES[activeSample];
      const prevSampleLang: CodeLanguage =
        language === 'javascript' ? 'javascript' : 'python';
      if (code.trim() === currentSample[prevSampleLang].trim()) {
        setCode(currentSample[nextLang]);
      }
    }
  };

  const handleStepChange = useCallback((ev: VisualizerStepEvent) => {
    const extraParts: string[] = [];
    if (ev.step.stack?.length) {
      extraParts.push(`stack=[${ev.step.stack.join(', ')}]`);
    }
    if (ev.step.graphState) {
      extraParts.push(
        `visited=[${ev.step.graphState.visited.join(',')}] frontier=[${ev.step.graphState.frontier.join(',')}]`
      );
    }
    if (ev.step.treeState?.traversalOrder?.length) {
      extraParts.push(`order=[${ev.step.treeState.traversalOrder.join(',')}]`);
    }
    const baseExp = ev.step.explanation;
    const enrichedExp =
      extraParts.length > 0
        ? `${baseExp} (${extraParts.join(' | ')})`.slice(0, 780)
        : baseExp;
    setSyncedStep({
      index: ev.stepIndex,
      totalSteps: ev.totalSteps,
      line: ev.step.line,
      title: ev.step.title,
      explanation: enrichedExp,
      vars: ev.step.vars,
    });
  }, []);

  const handleJumpToLine = useCallback((line: number) => {
    setEditorFocusLine((prev) => ({ line, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleAnalyzeCode = async () => {
    if (code.trim() === '') {
      setAnalysisError('Paste source code before analyzing.');
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    setRightTab('analysis');
    try {
      const result = await analyzeCodeSnippet({ code, language });
      setAnalysis(result);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Failed to analyze source code.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerate = async () => {
    if (code.trim() === '') {
      setError('Paste Python or JavaScript code before generating.');
      return;
    }
    if (language !== 'python' && language !== 'javascript') {
      setError(
        'Visualizer trace generation currently supports Python and JavaScript. Use Analyze Code or AI Co-Developer for Java/C/C++.'
      );
      return;
    }

    setLoading(true);
    setError(null);
    setSavedRecord(null);
    setWorkspaceStatus(null);
    setSyncedStep(undefined);

    const trimmedInstructions = instructions.trim();

    try {
      const config = await generateVisualizerFromCode({
        code,
        language,
        ...(trimmedInstructions ? { instructions: trimmedInstructions } : {}),
        ...(provider !== 'auto' ? { provider } : {}),
      });
      const validated = parseConfig(config);
      setGeneratedConfig(validated);
      setAppliedInstructions(
        validated.meta.requestedInstructions ?? (trimmedInstructions || null)
      );
      setRenderCount((prev) => prev + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate visualizer configuration.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadHtml = () => {
    if (!generatedConfig) return;
    downloadStandaloneHtml(generatedConfig);
  };

  const handleSaveToLibrary = () => {
    if (!generatedConfig) return;
    const saveLang: CodeLanguage = language === 'javascript' ? 'javascript' : 'python';
    setSaving(true);
    setError(null);
    try {
      const saved = saveLocalVisualizer({
        title: generatedConfig.meta.title,
        algorithm: generatedConfig.meta.algorithm,
        template: generatedConfig.meta.template,
        language: saveLang,
        sourceCode: code,
        config: generatedConfig,
      });
      setSavedRecord({ id: saved.id, title: saved.title });
      setWorkspaceStatus(`Saved "${saved.title}" to browser library.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save visualizer locally.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
      <section
        aria-label="Code to Visualizer Generator"
        className="editorial-card"
        style={{
          backgroundColor: '#121517',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: 16,
          padding: '22px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          color: '#F3F5F7',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <h2
              className="font-serif-editorial"
              style={{
                margin: 0,
                fontSize: '24px',
                fontWeight: 500,
                color: '#F3F5F7',
              }}
            >
              Visualizer Studio
            </h2>
            <p
              style={{
                margin: '4px 0 0',
                fontSize: '13px',
                color: '#9BA3AE',
              }}
            >
              Write or load an algorithm, inspect syntax & Big-O complexity, and step through
              verified execution with your AI Co-Developer.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => setMobileInspectorOpen((prev) => !prev)}
              className="mobile-only-toggle editorial-pill-btn"
              style={{
                padding: '6px 12px',
                fontSize: '12px',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                backgroundColor: '#171B1E',
                color: '#F3F5F7',
              }}
            >
              {mobileInspectorOpen ? 'Hide Inspector' : 'Show Inspector'}
            </button>

            <label
              htmlFor="generator-language-select"
              style={{ fontSize: '13px', fontWeight: 600, color: '#cbd5e1' }}
            >
              Language
            </label>
              <select
                id="generator-language-select"
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as SupportedCodeLanguage)}
                style={{
                  padding: '6px 10px',
                  fontSize: '13px',
                  fontWeight: 500,
                  borderRadius: 6,
                  border: '1px solid #334155',
                  backgroundColor: '#020617',
                  color: '#f8fafc',
                }}
              >
                <option value="python">Python</option>
                <option value="javascript">JavaScript</option>
                <option value="java">Java</option>
                <option value="c">C</option>
                <option value="cpp">C++</option>
              </select>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8' }}>
            Quick samples:
          </span>
          {SAMPLE_BUTTONS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={loading}
              onClick={() => handleLoadSample(sample.id)}
              style={{
                padding: '4px 10px',
                fontSize: '12px',
                fontWeight: 600,
                borderRadius: 6,
                border:
                  activeSample === sample.id ? '1px solid #6366f1' : '1px solid #334155',
                backgroundColor:
                  activeSample === sample.id ? 'rgba(79, 70, 229, 0.25)' : '#1e293b',
                color: activeSample === sample.id ? '#c7d2fe' : '#cbd5e1',
                cursor: 'pointer',
              }}
            >
              {sample.label}
            </button>
          ))}
        </div>

        <div
          className="studio-ide-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
            gap: 16,
            alignItems: 'stretch',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
            <CodeEditorPane
              value={code}
              onChange={(nextVal) => {
                setCode(nextVal);
                if (savedRecord) {
                  setSavedRecord(null);
                }
              }}
              language={language}
              activeLine={syncedStep?.line ?? null}
              focusLine={editorFocusLine}
              confirmedErrors={analysis?.confirmedErrors ?? []}
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <label
                  htmlFor="generator-instructions-input"
                  style={{ fontSize: '13px', fontWeight: 600, color: '#cbd5e1' }}
                >
                  How do you want the visualizer?
                </label>
                <span style={{ fontSize: '11px', color: '#64748b' }}>
                  {instructions.length}/300
                </span>
              </div>
              <textarea
                id="generator-instructions-input"
                value={instructions}
                onChange={(e) => {
                  setInstructions(e.target.value.slice(0, 300));
                  if (savedRecord) {
                    setSavedRecord(null);
                  }
                }}
                rows={2}
                maxLength={300}
                placeholder="e.g., Show as bars, highlight swaps, skip base cases, show call stack, keep explanations short"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #334155',
                  backgroundColor: '#020617',
                  color: '#f8fafc',
                  fontSize: '13px',
                  lineHeight: 1.45,
                  resize: 'vertical',
                }}
              />
            </div>
          </div>

          <aside
            aria-label="IDE Inspector"
            className={mobileInspectorOpen ? undefined : 'studio-mobile-collapsed'}
            style={{
              backgroundColor: '#020617',
              border: '1px solid #1e293b',
              borderRadius: 10,
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              minWidth: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid #1e293b', paddingBottom: 8 }}>
              <button
                type="button"
                aria-pressed={rightTab === 'analysis'}
                onClick={() => setRightTab('analysis')}
                style={{
                  padding: '5px 10px',
                  fontSize: '12px',
                  fontWeight: 600,
                  borderRadius: 6,
                  border: rightTab === 'analysis' ? '1px solid #0284c7' : '1px solid #334155',
                  backgroundColor: rightTab === 'analysis' ? 'rgba(14, 165, 233, 0.16)' : '#0f172a',
                  color: rightTab === 'analysis' ? '#7dd3fc' : '#94a3b8',
                  cursor: 'pointer',
                }}
              >
                Analysis Summary
              </button>
              <button
                type="button"
                aria-pressed={rightTab === 'chat'}
                onClick={() => setRightTab('chat')}
                style={{
                  padding: '5px 10px',
                  fontSize: '12px',
                  fontWeight: 600,
                  borderRadius: 6,
                  border: rightTab === 'chat' ? '1px solid #6366f1' : '1px solid #334155',
                  backgroundColor: rightTab === 'chat' ? 'rgba(79, 70, 229, 0.25)' : '#0f172a',
                  color: rightTab === 'chat' ? '#c7d2fe' : '#94a3b8',
                  cursor: 'pointer',
                }}
              >
                AI Co-Developer
              </button>
            </div>

            {rightTab === 'analysis' ? (
              <AnalysisPanel
                analysis={analysis}
                loading={analyzing}
                error={analysisError}
                onJumpToLine={handleJumpToLine}
                onRunAnalyze={() => void handleAnalyzeCode()}
              />
            ) : (
              <CoDeveloperChat
                code={code}
                language={language}
                analysis={analysis}
                currentStep={syncedStep}
                onJumpToLine={handleJumpToLine}
              />
            )}
          </aside>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              padding: '10px 14px',
              borderRadius: 8,
              backgroundColor: 'rgba(127, 29, 29, 0.35)',
              border: '1px solid #991b1b',
              color: '#fecaca',
              fontSize: '13px',
            }}
          >
            {error}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={loading}
            style={{
              padding: '8px 16px',
              fontSize: '14px',
              fontWeight: 600,
              borderRadius: 6,
              border: '1px solid #4338ca',
              backgroundColor: loading ? '#6366f1' : '#4f46e5',
              color: '#ffffff',
              cursor: loading ? 'wait' : 'pointer',
              opacity: loading ? 0.85 : 1,
            }}
          >
            {loading ? 'Generating...' : 'Generate Visualizer'}
          </button>

          <button
            type="button"
            onClick={() => void handleAnalyzeCode()}
            disabled={analyzing || loading}
            style={{
              padding: '8px 14px',
              fontSize: '14px',
              fontWeight: 600,
              borderRadius: 6,
              border: '1px solid #0284c7',
              backgroundColor: 'rgba(14, 165, 233, 0.16)',
              color: '#7dd3fc',
              cursor: analyzing ? 'wait' : 'pointer',
            }}
          >
            {analyzing ? 'Analyzing...' : 'Analyze Code'}
          </button>

          <button
            type="button"
            onClick={() => handleLoadSample()}
            disabled={loading}
            style={{
              padding: '8px 14px',
              fontSize: '14px',
              fontWeight: 500,
              borderRadius: 6,
              border: '1px solid #334155',
              backgroundColor: '#1e293b',
              color: '#e2e8f0',
              cursor: 'pointer',
            }}
          >
            Load Sample
          </button>

          <button
            type="button"
            onClick={handleDownloadHtml}
            disabled={!generatedConfig || loading}
            style={{
              padding: '8px 14px',
              fontSize: '14px',
              fontWeight: 500,
              borderRadius: 6,
              border: !generatedConfig || loading ? '1px solid #1e293b' : '1px solid #047857',
              backgroundColor:
                !generatedConfig || loading ? '#020617' : 'rgba(6, 78, 59, 0.35)',
              color: !generatedConfig || loading ? '#475569' : '#6ee7b7',
              cursor: !generatedConfig || loading ? 'not-allowed' : 'pointer',
            }}
          >
            Download Standalone HTML
          </button>

          {generatedConfig && (
            <button
              type="button"
              onClick={handleSaveToLibrary}
              disabled={saving || loading}
              style={{
                padding: '8px 14px',
                fontSize: '14px',
                fontWeight: 600,
                borderRadius: 6,
                border: '1px solid #0284c7',
                backgroundColor: saving
                  ? 'rgba(14, 116, 144, 0.35)'
                  : 'rgba(14, 165, 233, 0.18)',
                color: '#7dd3fc',
                cursor: saving ? 'wait' : 'pointer',
              }}
            >
              {saving
                ? 'Saving...'
                : savedRecord
                ? 'Saved Again'
                : 'Save to Library'}
            </button>
          )}
        </div>

        {workspaceStatus && (
          <div
            role="status"
            style={{
              fontSize: '12px',
              color: '#7dd3fc',
              fontWeight: 500,
            }}
          >
            {workspaceStatus}
          </div>
        )}

        {savedRecord && (
          <div
            role="status"
            style={{
              padding: '12px 14px',
              borderRadius: 8,
              backgroundColor: 'rgba(6, 78, 59, 0.3)',
              border: '1px solid #047857',
              color: '#a7f3d0',
              fontSize: '13px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div>
              <strong>Saved locally to Library!</strong>{' '}
              <span style={{ color: '#6ee7b7' }}>
                {savedRecord.title} (stored in this browser)
              </span>
            </div>
            <button
              type="button"
              onClick={handleDownloadHtml}
              style={{
                padding: '5px 10px',
                fontSize: '12px',
                fontWeight: 600,
                borderRadius: 6,
                border: '1px solid #059669',
                backgroundColor: '#020617',
                color: '#6ee7b7',
                cursor: 'pointer',
              }}
            >
              Download Standalone HTML
            </button>
          </div>
        )}

        {generatedConfig && appliedInstructions && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              alignSelf: 'flex-start',
              padding: '5px 10px',
              borderRadius: 6,
              backgroundColor: 'rgba(56, 189, 248, 0.1)',
              border: '1px solid rgba(56, 189, 248, 0.28)',
              color: '#bae6fd',
              fontSize: '12px',
            }}
          >
            <span style={{ fontWeight: 600, color: '#7dd3fc' }}>Applied instruction:</span>
            <span>{appliedInstructions}</span>
          </div>
        )}

        {availableProviders.length > 0 && (
          <details
            style={{
              borderRadius: 8,
              border: '1px solid #1e293b',
              backgroundColor: '#020617',
              padding: '8px 12px',
            }}
          >
            <summary
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: '#94a3b8',
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              Advanced
            </summary>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 10,
                marginTop: 10,
              }}
            >
              <label
                htmlFor="generator-provider-select"
                style={{ fontSize: '12px', fontWeight: 600, color: '#cbd5e1' }}
              >
                Engine Mode
              </label>
              <select
                id="generator-provider-select"
                value={provider}
                onChange={(e) => setProvider(e.target.value as LlmProvider | 'auto')}
                style={{
                  padding: '5px 10px',
                  fontSize: '12px',
                  fontWeight: 500,
                  borderRadius: 6,
                  border: '1px solid #334155',
                  backgroundColor: '#0f172a',
                  color: '#f8fafc',
                }}
              >
                <option value="auto">
                  Auto{activeBackendProvider ? ` (${activeBackendProvider})` : ''}
                </option>
                <option value="fallback">Built-in (Instant)</option>
                {availableProviders.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </details>
        )}
      </section>

      {previewConfig ? (
        <div
          className="studio-stage-first"
          style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}
        >
          <section
            aria-label="Visualizer Adjuster"
            style={{
              backgroundColor: '#0f172a',
              borderRadius: 12,
              border: '1px solid #1e293b',
              padding: '12px 14px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8' }}>
                Layout
              </span>
              {(
                [
                  { id: 'split', label: 'Split' },
                  { id: 'visualizer-only', label: 'Visualizer Only' },
                  { id: 'code-only', label: 'Code Only' },
                ] as const satisfies readonly { id: VisualizerLayoutMode; label: string }[]
              ).map((opt) => {
                const active = displayOptions.layout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setDisplayOptions((prev) => ({ ...prev, layout: opt.id }))
                    }
                    style={{
                      padding: '4px 10px',
                      fontSize: '12px',
                      fontWeight: 600,
                      borderRadius: 6,
                      border: active ? '1px solid #6366f1' : '1px solid #334155',
                      backgroundColor: active ? 'rgba(79, 70, 229, 0.25)' : '#1e293b',
                      color: active ? '#c7d2fe' : '#cbd5e1',
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8', marginRight: 2 }}>
                Panels
              </span>
              {(
                [
                  { key: 'showCodePanel', label: 'Code panel' },
                  { key: 'showVariableCards', label: 'Variable cards' },
                  { key: 'showExecutionState', label: 'Execution State / Call stack' },
                  { key: 'showExplanation', label: 'Explanation' },
                  { key: 'showChart', label: 'Chart' },
                ] as const
              ).map((toggle) => {
                const active = displayOptions[toggle.key];
                return (
                  <button
                    key={toggle.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setDisplayOptions((prev) => ({
                        ...prev,
                        [toggle.key]: !prev[toggle.key],
                      }))
                    }
                    style={{
                      padding: '4px 9px',
                      fontSize: '12px',
                      fontWeight: 500,
                      borderRadius: 6,
                      border: active ? '1px solid #0284c7' : '1px solid #334155',
                      backgroundColor: active ? 'rgba(14, 165, 233, 0.16)' : '#020617',
                      color: active ? '#7dd3fc' : '#64748b',
                      cursor: 'pointer',
                    }}
                  >
                    {toggle.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8' }}>
                  Density
                </span>
                {(
                  [
                    { id: 'compact', label: 'Compact' },
                    { id: 'normal', label: 'Normal' },
                    { id: 'comfortable', label: 'Comfortable' },
                  ] as const satisfies readonly { id: VisualizerDensity; label: string }[]
                ).map((d) => {
                  const active = displayOptions.density === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setDisplayOptions((prev) => ({ ...prev, density: d.id }))
                      }
                      style={{
                        padding: '4px 8px',
                        fontSize: '12px',
                        fontWeight: 500,
                        borderRadius: 6,
                        border: active ? '1px solid #10b981' : '1px solid #334155',
                        backgroundColor: active ? 'rgba(16, 185, 129, 0.18)' : '#020617',
                        color: active ? '#6ee7b7' : '#cbd5e1',
                        cursor: 'pointer',
                      }}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>

              <label
                htmlFor="adjuster-speed-select"
                style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8' }}
              >
                Speed
              </label>
              <select
                id="adjuster-speed-select"
                value={String(displayOptions.defaultSpeedMs)}
                onChange={(e) =>
                  setDisplayOptions((prev) => ({
                    ...prev,
                    defaultSpeedMs: Number(e.target.value),
                  }))
                }
                style={{
                  padding: '4px 8px',
                  fontSize: '12px',
                  fontWeight: 500,
                  borderRadius: 6,
                  border: '1px solid #334155',
                  backgroundColor: '#020617',
                  color: '#f8fafc',
                }}
              >
                <option value="1500">0.5x</option>
                <option value="750">1x</option>
                <option value="375">2x</option>
              </select>

              <label
                htmlFor="adjuster-max-steps-select"
                style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8' }}
              >
                Max steps shown
              </label>
              <select
                id="adjuster-max-steps-select"
                value={String(maxStepsLimit)}
                onChange={(e) => {
                  const val = e.target.value;
                  setMaxStepsLimit(val === 'all' ? 'all' : (Number(val) as 20 | 50));
                }}
                style={{
                  padding: '4px 8px',
                  fontSize: '12px',
                  fontWeight: 500,
                  borderRadius: 6,
                  border: '1px solid #334155',
                  backgroundColor: '#020617',
                  color: '#f8fafc',
                }}
              >
                <option value="20">20</option>
                <option value="50">50</option>
                <option value="all">All</option>
              </select>
            </div>
          </section>

          <VisualizerHost
            key={`${renderCount}-${maxStepsLimit}`}
            config={previewConfig}
            displayOptions={displayOptions}
            onStepChange={handleStepChange}
            embedded
          />
        </div>
      ) : (
        <div
          style={{
            padding: '28px 20px',
            borderRadius: 12,
            border: '1px dashed #334155',
            backgroundColor: '#0f172a',
            textAlign: 'center',
            color: '#94a3b8',
            fontSize: '14px',
          }}
        >
          Paste code or pick a sample above, then click <strong style={{ color: '#e2e8f0' }}>Generate Visualizer</strong> to preview interactive execution.
        </div>
      )}
    </div>
  );
}
