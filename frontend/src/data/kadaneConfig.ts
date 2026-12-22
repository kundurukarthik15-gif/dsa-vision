import type { VisualizerConfig, Step } from '../lib/types/visualizer';

const NUMS = [-2, 1, -3, 4, -1, 2, 1, -5, 4];

function s(partial: Partial<Step> & Pick<Step, 'line' | 'title' | 'vars' | 'eventType'>): Step {
  return {
    explanation: '',
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    ...partial,
  } as Step;
}

const STEPS: Step[] = [
  s({ line: 3, title: 'Initialize Best Result', explanation: 'Set <code>res = nums[0]</code> (-2). Ensures algorithm works even when all numbers are negative.', vars: { n: null, total: 0, res: -2 }, bestRange: [0, 0], eventType: 'init' }),
  s({ line: 4, title: 'Initialize Running Sum', explanation: 'Set <code>total = 0</code>. Tracks the sum of the current contiguous subarray.', vars: { n: null, total: 0, res: -2 }, bestRange: [0, 0], eventType: 'init' }),

  s({ line: 6, title: 'Iteration 1 of 9', badge: { text: 'Index 0', color: 'amber' }, explanation: 'Pick <code>n = -2</code> at index <code>0</code>.', vars: { n: -2, total: 0, res: -2 }, currentIndex: 0, bestRange: [0, 0], eventType: 'loop' }),
  s({ line: 7, title: 'Check Negative Prefix', badge: { text: '0 < 0 (False)', color: 'slate' }, explanation: '<code>total</code> is <strong>0</strong> (non-negative). Keep it.', vars: { n: -2, total: 0, res: -2 }, currentIndex: 0, bestRange: [0, 0], eventType: 'check-false' }),
  s({ line: 10, title: 'Extend Current Subarray', badge: { text: '0 + (-2) = -2', color: 'sky' }, explanation: 'Add <code>n</code> (-2): <code>0 + -2 = -2</code>. Active subarray is <code>nums[0..0]</code>.', vars: { n: -2, total: -2, res: -2 }, currentIndex: 0, varDeltas: { total: '-2' }, activeRange: [0, 0], bestRange: [0, 0], eventType: 'add' }),
  s({ line: 11, title: 'Update Global Maximum', badge: { text: 'Keep res = -2', color: 'slate' }, explanation: '<code>total</code> (-2) does not exceed <code>res</code> (-2).', vars: { n: -2, total: -2, res: -2 }, currentIndex: 0, activeRange: [0, 0], bestRange: [0, 0], chartPoint: { total: -2, res: -2, wasReset: false, isNewMax: false }, eventType: 'compare' }),

  s({ line: 6, title: 'Iteration 2 of 9', badge: { text: 'Index 1', color: 'amber' }, explanation: 'Pick <code>n = 1</code> at index <code>1</code>.', vars: { n: 1, total: -2, res: -2 }, currentIndex: 1, activeRange: [0, 0], bestRange: [0, 0], eventType: 'loop' }),
  s({ line: 7, title: 'Check Negative Prefix', badge: { text: '-2 < 0 (True)', color: 'rose' }, explanation: '<code>total</code> is <strong>-2</strong> (negative). Carrying it forward would only hurt.', vars: { n: 1, total: -2, res: -2 }, currentIndex: 1, activeRange: [0, 0], bestRange: [0, 0], eventType: 'check-true' }),
  s({ line: 8, title: 'Reset Negative Sum', badge: { text: 'Reset -2 → 0', color: 'rose' }, explanation: 'Reset <code>total = 0</code>. Prepare a fresh subarray at <code>n = 1</code>.', vars: { n: 1, total: 0, res: -2 }, currentIndex: 1, varDeltas: { total: 'Reset from -2' }, bestRange: [0, 0], eventType: 'reset' }),
  s({ line: 10, title: 'Extend Current Subarray', badge: { text: '0 + (1) = 1', color: 'sky' }, explanation: 'Add <code>n</code> (1): <code>0 + 1 = 1</code>. Active subarray <code>nums[1..1]</code>.', vars: { n: 1, total: 1, res: -2 }, currentIndex: 1, varDeltas: { total: '+1' }, activeRange: [1, 1], bestRange: [0, 0], eventType: 'add' }),
  s({ line: 11, title: 'Update Global Maximum', badge: { text: 'New Max: 1!', color: 'emerald' }, explanation: '<code>total</code> (1) beats previous <code>res</code> (-2). Update <code>res = 1</code>.', vars: { n: 1, total: 1, res: 1 }, currentIndex: 1, varDeltas: { res: 'NEW MAX!' }, activeRange: [1, 1], bestRange: [1, 1], chartPoint: { total: 1, res: 1, wasReset: true, isNewMax: true }, eventType: 'new-max' }),

  s({ line: 6, title: 'Iteration 3 of 9', badge: { text: 'Index 2', color: 'amber' }, explanation: 'Pick <code>n = -3</code> at index <code>2</code>.', vars: { n: -3, total: 1, res: 1 }, currentIndex: 2, activeRange: [1, 1], bestRange: [1, 1], eventType: 'loop' }),
  s({ line: 7, title: 'Check Negative Prefix', badge: { text: '1 < 0 (False)', color: 'slate' }, explanation: '<code>total</code> is <strong>1</strong> (non-negative). Keep it.', vars: { n: -3, total: 1, res: 1 }, currentIndex: 2, activeRange: [1, 1], bestRange: [1, 1], eventType: 'check-false' }),
  s({ line: 10, title: 'Extend Current Subarray', badge: { text: '1 + (-3) = -2', color: 'sky' }, explanation: 'Add <code>n</code> (-3): <code>1 + -3 = -2</code>. Active subarray <code>nums[1..2]</code>.', vars: { n: -3, total: -2, res: 1 }, currentIndex: 2, varDeltas: { total: '-3' }, activeRange: [1, 2], bestRange: [1, 1], eventType: 'add' }),
  s({ line: 11, title: 'Update Global Maximum', badge: { text: 'Keep res = 1', color: 'slate' }, explanation: '<code>total</code> (-2) does not exceed <code>res</code> (1).', vars: { n: -3, total: -2, res: 1 }, currentIndex: 2, activeRange: [1, 2], bestRange: [1, 1], chartPoint: { total: -2, res: 1, wasReset: false, isNewMax: false }, eventType: 'compare' }),

  s({ line: 6, title: 'Iteration 4 of 9', badge: { text: 'Index 3', color: 'amber' }, explanation: 'Pick <code>n = 4</code> at index <code>3</code>.', vars: { n: 4, total: -2, res: 1 }, currentIndex: 3, activeRange: [1, 2], bestRange: [1, 1], eventType: 'loop' }),
  s({ line: 7, title: 'Check Negative Prefix', badge: { text: '-2 < 0 (True)', color: 'rose' }, explanation: '<code>total</code> is <strong>-2</strong> (negative). Reset.', vars: { n: 4, total: -2, res: 1 }, currentIndex: 3, activeRange: [1, 2], bestRange: [1, 1], eventType: 'check-true' }),
  s({ line: 8, title: 'Reset Negative Sum', badge: { text: 'Reset -2 → 0', color: 'rose' }, explanation: 'Reset <code>total = 0</code>. Start fresh at index 3.', vars: { n: 4, total: 0, res: 1 }, currentIndex: 3, varDeltas: { total: 'Reset from -2' }, bestRange: [1, 1], eventType: 'reset' }),
  s({ line: 10, title: 'Extend Current Subarray', badge: { text: '0 + (4) = 4', color: 'sky' }, explanation: 'Add <code>n</code> (4): <code>0 + 4 = 4</code>. Active subarray <code>nums[3..3]</code>.', vars: { n: 4, total: 4, res: 1 }, currentIndex: 3, varDeltas: { total: '+4' }, activeRange: [3, 3], bestRange: [1, 1], eventType: 'add' }),
  s({ line: 11, title: 'Update Global Maximum', badge: { text: 'New Max: 4!', color: 'emerald' }, explanation: '<code>total</code> (4) beats <code>res</code> (1). Update <code>res = 4</code>.', vars: { n: 4, total: 4, res: 4 }, currentIndex: 3, varDeltas: { res: 'NEW MAX!' }, activeRange: [3, 3], bestRange: [3, 3], chartPoint: { total: 4, res: 4, wasReset: true, isNewMax: true }, eventType: 'new-max' }),

  s({ line: 6, title: 'Iteration 5 of 9', badge: { text: 'Index 4', color: 'amber' }, explanation: 'Pick <code>n = -1</code> at index <code>4</code>.', vars: { n: -1, total: 4, res: 4 }, currentIndex: 4, activeRange: [3, 3], bestRange: [3, 3], eventType: 'loop' }),
  s({ line: 7, title: 'Check Negative Prefix', badge: { text: '4 < 0 (False)', color: 'slate' }, explanation: '<code>total</code> is <strong>4</strong> (non-negative). Keep it.', vars: { n: -1, total: 4, res: 4 }, currentIndex: 4, activeRange: [3, 3], bestRange: [3, 3], eventType: 'check-false' }),
  s({ line: 10, title: 'Extend Current Subarray', badge: { text: '4 + (-1) = 3', color: 'sky' }, explanation: 'Add <code>n</code> (-1): <code>4 + -1 = 3</code>. Active subarray <code>nums[3..4]</code>.', vars: { n: -1, total: 3, res: 4 }, currentIndex: 4, varDeltas: { total: '-1' }, activeRange: [3, 4], bestRange: [3, 3], eventType: 'add' }),
  s({ line: 11, title: 'Update Global Maximum', badge: { text: 'Keep res = 4', color: 'slate' }, explanation: '<code>total</code> (3) does not exceed <code>res</code> (4).', vars: { n: -1, total: 3, res: 4 }, currentIndex: 4, activeRange: [3, 4], bestRange: [3, 3], chartPoint: { total: 3, res: 4, wasReset: false, isNewMax: false }, eventType: 'compare' }),

  s({ line: 6, title: 'Iteration 6 of 9', badge: { text: 'Index 5', color: 'amber' }, explanation: 'Pick <code>n = 2</code> at index <code>5</code>.', vars: { n: 2, total: 3, res: 4 }, currentIndex: 5, activeRange: [3, 4], bestRange: [3, 3], eventType: 'loop' }),
  s({ line: 7, title: 'Check Negative Prefix', badge: { text: '3 < 0 (False)', color: 'slate' }, explanation: '<code>total</code> is <strong>3</strong> (non-negative). Keep it.', vars: { n: 2, total: 3, res: 4 }, currentIndex: 5, activeRange: [3, 4], bestRange: [3, 3], eventType: 'check-false' }),
  s({ line: 10, title: 'Extend Current Subarray', badge: { text: '3 + (2) = 5', color: 'sky' }, explanation: 'Add <code>n</code> (2): <code>3 + 2 = 5</code>. Active subarray <code>nums[3..5]</code>.', vars: { n: 2, total: 5, res: 4 }, currentIndex: 5, varDeltas: { total: '+2' }, activeRange: [3, 5], bestRange: [3, 3], eventType: 'add' }),
  s({ line: 11, title: 'Update Global Maximum', badge: { text: 'New Max: 5!', color: 'emerald' }, explanation: '<code>total</code> (5) beats <code>res</code> (4). Update <code>res = 5</code>.', vars: { n: 2, total: 5, res: 5 }, currentIndex: 5, varDeltas: { res: 'NEW MAX!' }, activeRange: [3, 5], bestRange: [3, 5], chartPoint: { total: 5, res: 5, wasReset: false, isNewMax: true }, eventType: 'new-max' }),

  s({ line: 6, title: 'Iteration 7 of 9', badge: { text: 'Index 6', color: 'amber' }, explanation: 'Pick <code>n = 1</code> at index <code>6</code>.', vars: { n: 1, total: 5, res: 5 }, currentIndex: 6, activeRange: [3, 5], bestRange: [3, 5], eventType: 'loop' }),
  s({ line: 7, title: 'Check Negative Prefix', badge: { text: '5 < 0 (False)', color: 'slate' }, explanation: '<code>total</code> is <strong>5</strong> (non-negative). Keep it.', vars: { n: 1, total: 5, res: 5 }, currentIndex: 6, activeRange: [3, 5], bestRange: [3, 5], eventType: 'check-false' }),
  s({ line: 10, title: 'Extend Current Subarray', badge: { text: '5 + (1) = 6', color: 'sky' }, explanation: 'Add <code>n</code> (1): <code>5 + 1 = 6</code>. Active subarray <code>nums[3..6]</code>.', vars: { n: 1, total: 6, res: 5 }, currentIndex: 6, varDeltas: { total: '+1' }, activeRange: [3, 6], bestRange: [3, 5], eventType: 'add' }),
  s({ line: 11, title: 'Update Global Maximum', badge: { text: 'New Max: 6!', color: 'emerald' }, explanation: '<code>total</code> (6) beats <code>res</code> (5). Update <code>res = 6</code>.', vars: { n: 1, total: 6, res: 6 }, currentIndex: 6, varDeltas: { res: 'NEW MAX!' }, activeRange: [3, 6], bestRange: [3, 6], chartPoint: { total: 6, res: 6, wasReset: false, isNewMax: true }, eventType: 'new-max' }),

  s({ line: 6, title: 'Iteration 8 of 9', badge: { text: 'Index 7', color: 'amber' }, explanation: 'Pick <code>n = -5</code> at index <code>7</code>.', vars: { n: -5, total: 6, res: 6 }, currentIndex: 7, activeRange: [3, 6], bestRange: [3, 6], eventType: 'loop' }),
  s({ line: 7, title: 'Check Negative Prefix', badge: { text: '6 < 0 (False)', color: 'slate' }, explanation: '<code>total</code> is <strong>6</strong> (non-negative). Keep it.', vars: { n: -5, total: 6, res: 6 }, currentIndex: 7, activeRange: [3, 6], bestRange: [3, 6], eventType: 'check-false' }),
  s({ line: 10, title: 'Extend Current Subarray', badge: { text: '6 + (-5) = 1', color: 'sky' }, explanation: 'Add <code>n</code> (-5): <code>6 + -5 = 1</code>. Active subarray <code>nums[3..7]</code>.', vars: { n: -5, total: 1, res: 6 }, currentIndex: 7, varDeltas: { total: '-5' }, activeRange: [3, 7], bestRange: [3, 6], eventType: 'add' }),
  s({ line: 11, title: 'Update Global Maximum', badge: { text: 'Keep res = 6', color: 'slate' }, explanation: '<code>total</code> (1) does not exceed <code>res</code> (6).', vars: { n: -5, total: 1, res: 6 }, currentIndex: 7, activeRange: [3, 7], bestRange: [3, 6], chartPoint: { total: 1, res: 6, wasReset: false, isNewMax: false }, eventType: 'compare' }),

  s({ line: 6, title: 'Iteration 9 of 9', badge: { text: 'Index 8', color: 'amber' }, explanation: 'Pick <code>n = 4</code> at index <code>8</code>.', vars: { n: 4, total: 1, res: 6 }, currentIndex: 8, activeRange: [3, 7], bestRange: [3, 6], eventType: 'loop' }),
  s({ line: 7, title: 'Check Negative Prefix', badge: { text: '1 < 0 (False)', color: 'slate' }, explanation: '<code>total</code> is <strong>1</strong> (non-negative). Keep it.', vars: { n: 4, total: 1, res: 6 }, currentIndex: 8, activeRange: [3, 7], bestRange: [3, 6], eventType: 'check-false' }),
  s({ line: 10, title: 'Extend Current Subarray', badge: { text: '1 + (4) = 5', color: 'sky' }, explanation: 'Add <code>n</code> (4): <code>1 + 4 = 5</code>. Active subarray <code>nums[3..8]</code>.', vars: { n: 4, total: 5, res: 6 }, currentIndex: 8, varDeltas: { total: '+4' }, activeRange: [3, 8], bestRange: [3, 6], eventType: 'add' }),
  s({ line: 11, title: 'Update Global Maximum', badge: { text: 'Keep res = 6', color: 'slate' }, explanation: '<code>total</code> (5) does not exceed <code>res</code> (6).', vars: { n: 4, total: 5, res: 6 }, currentIndex: 8, activeRange: [3, 8], bestRange: [3, 6], chartPoint: { total: 5, res: 6, wasReset: false, isNewMax: false }, eventType: 'compare' }),

  s({ line: 13, title: 'Algorithm Complete', badge: { text: 'Result: 6', color: 'emerald' }, explanation: 'Finished scanning all 9 elements. Return <code>res = 6</code>, from subarray <code>[4, -1, 2, 1]</code>.', vars: { n: null, total: 5, res: 6 }, activeRange: [3, 8], bestRange: [3, 6], eventType: 'done' }),
];

export const kadaneConfig: VisualizerConfig = {
  meta: {
    title: "Kadane's Algorithm Visualizer",
    algorithm: "Kadane's Algorithm",
    functionName: 'maxSubArray',
    language: 'python',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    template: 'array-scan',
  },
  code: [
    { line: 1, indent: 0, html: '<span class="text-purple-400">class</span> <span class="text-amber-300">Solution</span>:' },
    { line: 2, indent: 1, html: '<span class="text-purple-400">def</span> <span class="text-sky-400">maxSubArray</span>(<span class="text-slate-300">self</span>, nums: <span class="text-teal-300">List</span>[<span class="text-teal-300">int</span>]) -> <span class="text-teal-300">int</span>:' },
    { line: 3, indent: 2, html: 'res = nums[<span class="text-amber-300">0</span>]' },
    { line: 4, indent: 2, html: 'total = <span class="text-amber-300">0</span>' },
    { line: 5, indent: 0, html: '' },
    { line: 6, indent: 2, html: '<span class="text-purple-400">for</span> n <span class="text-purple-400">in</span> nums:' },
    { line: 7, indent: 3, html: '<span class="text-purple-400">if</span> total < <span class="text-amber-300">0</span>:' },
    { line: 8, indent: 4, html: 'total = <span class="text-amber-300">0</span>' },
    { line: 9, indent: 0, html: '' },
    { line: 10, indent: 3, html: 'total += n' },
    { line: 11, indent: 3, html: 'res = <span class="text-sky-400">max</span>(res, total)' },
    { line: 12, indent: 0, html: '' },
    { line: 13, indent: 2, html: '<span class="text-purple-400">return</span> res' },
  ],
  watchVars: [
    { name: 'n',     sublabel: '(current)', color: 'amber',   role: 'current' },
    { name: 'total', sublabel: '(window)',  color: 'sky',     role: 'running' },
    { name: 'res',   sublabel: '(best)',    color: 'emerald', role: 'best' },
  ],
  inputArray: NUMS,
  chart: {
    enabled: true,
    series: [
      { name: 'total', variable: 'total', color: '#38bdf8' },
      { name: 'res',   variable: 'res',   color: '#10b981', dashed: true },
    ],
    xAxisLabel: 'index',
  },
  labels: {
    runningLabel: 'Active Window',
    bestLabel: 'Best Subarray',
    bestBadgeText: 'BEST',
  },
  steps: STEPS,
};
