import type { SupportedCodeLanguage } from '../api';
import type { VisualizerConfig } from '../lib/types/visualizer';

export type IllustrationKind =
  | 'big-o'
  | 'recursion'
  | 'array'
  | 'string'
  | 'linked-list'
  | 'stack'
  | 'sort'
  | 'search'
  | 'two-pointer'
  | 'tree'
  | 'heap'
  | 'graph'
  | 'dijkstra'
  | 'queens'
  | 'dp';

export interface LearningTopic {
  id: string;
  partId: string;
  title: string;
  description: string;
  stepsLabel: string;
  illustration: IllustrationKind;
  language: SupportedCodeLanguage;
  code: string;
  instructions?: string;
}

export interface LearningPart {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
}

export const LEARNING_PARTS: readonly LearningPart[] = [
  {
    id: 'foundations',
    title: 'Foundations',
    subtitle: 'Understand time growth curves and how call stacks unwind.',
    icon: '◎',
  },
  {
    id: 'linear',
    title: 'Linear structures',
    subtitle: 'Master contiguous memory, pointer hops, and LIFO/FIFO order.',
    icon: '▤',
  },
  {
    id: 'sorting-searching',
    title: 'Sorting & Searching',
    subtitle: 'Compare elements, halve search spaces, and shrink windows.',
    icon: '⇅',
  },
  {
    id: 'trees-heaps',
    title: 'Trees & Heaps',
    subtitle: 'Follow hierarchical paths, BST invariants, and priority order.',
    icon: '⑂',
  },
  {
    id: 'graphs',
    title: 'Graphs',
    subtitle: 'Explore breadth-first frontiers, depth recursion, and shortest paths.',
    icon: '◈',
  },
  {
    id: 'dp-backtracking',
    title: 'DP & Backtracking',
    subtitle: 'Prune invalid branches and build optimal solutions bottom-up.',
    icon: '▦',
  },
] as const;

export const LEARNING_TOPICS: readonly LearningTopic[] = [
  {
    id: 'big-o',
    partId: 'foundations',
    title: 'Big O Notation',
    description: 'See how linear single-pass scans scale directly with input size.',
    stepsLabel: '5 steps',
    illustration: 'big-o',
    language: 'python',
    code: `def runningSum(nums):
    total = 0
    for n in nums:
        total += n
    return total`,
    instructions: 'Show running total accumulation over the array',
  },
  {
    id: 'recursion',
    partId: 'foundations',
    title: 'Recursion',
    description: 'Watch function frames push onto the call stack and return values upward.',
    stepsLabel: '9 nodes',
    illustration: 'recursion',
    language: 'python',
    code: `def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)`,
  },
  {
    id: 'arrays-prefix',
    partId: 'linear',
    title: 'Arrays & Prefix Sum',
    description: 'Track Kadane’s running subarray window alongside the global best.',
    stepsLabel: '41 steps',
    illustration: 'array',
    language: 'python',
    code: `class Solution:
    def maxSubArray(self, nums: List[int]) -> int:
        res = nums[0]
        total = 0
        for n in nums:
            if total < 0:
                total = 0
            total += n
            res = max(res, total)
        return res`,
  },
  {
    id: 'strings',
    partId: 'linear',
    title: 'Strings',
    description: 'Compare characters symmetrically from both ends until pointers cross.',
    stepsLabel: '7 steps',
    illustration: 'string',
    language: 'python',
    code: `def isPalindrome(s):
    left, right = 0, len(s) - 1
    while left < right:
        if s[left] != s[right]:
            return False
        left += 1
        right -= 1
    return True`,
  },
  {
    id: 'linked-lists',
    partId: 'linear',
    title: 'Linked Lists',
    description: 'Flip next pointers in-place with prev, curr, and next cursors.',
    stepsLabel: '10 steps',
    illustration: 'linked-list',
    language: 'python',
    code: `def reverseList(head):
    prev = None
    curr = head
    while curr:
        nxt = curr.next
        curr.next = prev
        prev = curr
        curr = nxt
    return prev`,
  },
  {
    id: 'stacks-queues',
    partId: 'linear',
    title: 'Stacks & Queues',
    description: 'Trace LIFO call stacks and FIFO graph frontiers side by side.',
    stepsLabel: '7 steps',
    illustration: 'stack',
    language: 'python',
    code: `def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)`,
  },
  {
    id: 'bubble-sort',
    partId: 'sorting-searching',
    title: 'Bubble Sort',
    description: 'Adjacent pairs swap upward each pass until the largest values settle.',
    stepsLabel: '12 steps',
    illustration: 'sort',
    language: 'python',
    code: `def bubbleSort(arr):
    n = len(arr)
    for i in range(n - 1):
        for j in range(n - 1 - i):
            if arr[j] > arr[j + 1]:
                arr[j], arr[j + 1] = arr[j + 1], arr[j]
    return arr`,
  },
  {
    id: 'selection-sort',
    partId: 'sorting-searching',
    title: 'Selection Sort',
    description: 'Scan the unsorted suffix for its minimum and lock it into place.',
    stepsLabel: '14 steps',
    illustration: 'sort',
    language: 'python',
    code: `def selectionSort(arr):
    for i in range(len(arr)):
        min_idx = i
        for j in range(i + 1, len(arr)):
            if arr[j] < arr[min_idx]:
                min_idx = j
        arr[i], arr[min_idx] = arr[min_idx], arr[i]
    return arr`,
  },
  {
    id: 'binary-search',
    partId: 'sorting-searching',
    title: 'Binary Search',
    description: 'Halve sorted intervals every step with lo, mid, and hi pointers.',
    stepsLabel: '7 steps',
    illustration: 'search',
    language: 'python',
    code: `def binarySearch(nums, target):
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
  },
  {
    id: 'two-pointers',
    partId: 'sorting-searching',
    title: 'Two Pointers',
    description: 'Move left or right inward based on sorted sum comparisons.',
    stepsLabel: '9 steps',
    illustration: 'two-pointer',
    language: 'python',
    code: `def twoSum(nums, target):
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
  },
  {
    id: 'binary-trees',
    partId: 'trees-heaps',
    title: 'Binary Trees',
    description: 'Insert values down left or right branches preserving BST ordering.',
    stepsLabel: '4 steps',
    illustration: 'tree',
    language: 'python',
    code: `def insertIntoBST(root, val):
    if root is None:
        return TreeNode(val)
    if val < root.val:
        root.left = insertIntoBST(root.left, val)
    else:
        root.right = insertIntoBST(root.right, val)
    return root`,
  },
  {
    id: 'bst-traversals',
    partId: 'trees-heaps',
    title: 'BST Traversals',
    description: 'Follow inorder Left -> Root -> Right traversal into sorted output.',
    stepsLabel: '8 steps',
    illustration: 'tree',
    language: 'python',
    code: `def inorder(root):
    if not root:
        return []
    return inorder(root.left) + [root.val] + inorder(root.right)`,
  },
  {
    id: 'heaps',
    partId: 'trees-heaps',
    title: 'Heaps & Priority',
    description: 'See how min-heap relaxation pops the nearest frontier node next.',
    stepsLabel: '6 steps',
    illustration: 'heap',
    language: 'python',
    code: `def dijkstra(graph, src):
    dist = {src: 0}
    pq = [(0, src)]
    while pq:
        d, u = heappop(pq)
    return dist`,
  },
  {
    id: 'bfs-dfs',
    partId: 'graphs',
    title: 'BFS & DFS',
    description: 'Watch layer-by-layer queue exploration vs depth-first recursion.',
    stepsLabel: '6 steps',
    illustration: 'graph',
    language: 'python',
    code: `def bfs(graph, start):
    visited = set([start])
    queue = [start]
    order = []
    while queue:
        node = queue.pop(0)
        order.append(node)
    return order`,
  },
  {
    id: 'dijkstra',
    partId: 'graphs',
    title: 'Dijkstra Shortest Path',
    description: 'Relax weighted directed edges and highlight the shortest route.',
    stepsLabel: '6 steps',
    illustration: 'dijkstra',
    language: 'python',
    code: `def dijkstra(graph, src):
    dist = {src: 0}
    pq = [(0, src)]
    while pq:
        d, u = heappop(pq)
    return dist`,
  },
  {
    id: 'n-queens',
    partId: 'dp-backtracking',
    title: 'N-Queens',
    description: 'Place queens row by row, check diagonal conflicts, and backtrack.',
    stepsLabel: 'Valid 4×4',
    illustration: 'queens',
    language: 'python',
    code: `def totalNQueens(n):
    cols, diag1, diag2 = set(), set(), set()
    count = 0
    def solve(row):
        nonlocal count
        if row == n:
            count += 1
            return
        for col in range(n):
            if col in cols or (row - col) in diag1 or (row + col) in diag2:
                continue
            cols.add(col); diag1.add(row - col); diag2.add(row + col)
            solve(row + 1)
            cols.remove(col); diag1.remove(row - col); diag2.remove(row + col)
    solve(0)
    return count`,
  },
  {
    id: 'knapsack-dp',
    partId: 'dp-backtracking',
    title: '0/1 Knapsack',
    description: 'Fill the 2D weight-capacity matrix comparing take vs skip choices.',
    stepsLabel: '14 steps',
    illustration: 'dp',
    language: 'python',
    code: `def knapsack(weights, values, W):
    n = len(weights)
    dp = [[0] * (W + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        for w in range(1, W + 1):
            if weights[i - 1] <= w:
                dp[i][w] = max(dp[i - 1][w], values[i - 1] + dp[i - 1][w - weights[i - 1]])
            else:
                dp[i][w] = dp[i - 1][w]
    return dp[n][W]`,
  },
  {
    id: 'lcs-dp',
    partId: 'dp-backtracking',
    title: 'LCS & Tabulation DP',
    description: 'Build subproblem answers cell by cell using top & diagonal dependencies.',
    stepsLabel: '8 steps',
    illustration: 'dp',
    language: 'python',
    code: `def lcs(s1, s2):
    m, n = len(s1), len(s2)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if s1[i - 1] == s2[j - 1]:
                dp[i][j] = dp[i - 1][j - 1] + 1
            else:
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])
    return dp[m][n]`,
  },
];

export const HERO_BUBBLE_SORT_CONFIG: VisualizerConfig = {
  meta: {
    title: 'Bubble Sort · One pass bubbles up the largest',
    algorithm: 'bubble-sort',
    functionName: 'bubbleSort',
    language: 'python',
    timeComplexity: 'O(n²)',
    spaceComplexity: 'O(1)',
    template: 'sort',
    verification: {
      source: 'deterministic',
      verified: true,
      note: 'Verified Bubble Sort trace',
    },
  },
  code: [
    { line: 1, indent: 0, html: 'def bubbleSort(arr):' },
    { line: 2, indent: 1, html: 'for i in range(len(arr) - 1):' },
    { line: 3, indent: 2, html: 'for j in range(len(arr) - 1 - i):' },
    { line: 4, indent: 3, html: 'if arr[j] > arr[j + 1]:' },
    { line: 5, indent: 4, html: 'arr[j], arr[j + 1] = arr[j + 1], arr[j]' },
    { line: 6, indent: 1, html: 'return arr' },
  ],
  watchVars: [
    { name: 'i', sublabel: 'pass', color: 'sky', role: 'index' },
    { name: 'j', sublabel: 'cursor', color: 'amber', role: 'current' },
  ],
  inputArray: [5, 3, 8, 4, 2],
  steps: [
    {
      line: 4,
      title: 'Compare index 0 and 1',
      explanation: 'Compare <code>5</code> and <code>3</code>: since <code>5 &gt; 3</code>, they are out of order.',
      vars: { i: 0, j: 0 },
      currentIndex: 0,
      activeRange: [0, 1],
      bestRange: null,
      array: [5, 3, 8, 4, 2],
      eventType: 'compare',
    },
    {
      line: 5,
      title: 'Swap 5 and 3',
      explanation: 'Swap adjacent pair <code>[5, 3] → [3, 5]</code> so the larger element moves right.',
      vars: { i: 0, j: 0 },
      currentIndex: 1,
      activeRange: [0, 1],
      bestRange: null,
      swapPair: [0, 1],
      array: [3, 5, 8, 4, 2],
      eventType: 'swap',
    },
    {
      line: 4,
      title: 'Compare 5 and 8',
      explanation: 'Compare <code>5</code> and <code>8</code>: already ordered (<code>5 &le; 8</code>), keep position.',
      vars: { i: 0, j: 1 },
      currentIndex: 1,
      activeRange: [1, 2],
      bestRange: null,
      array: [3, 5, 8, 4, 2],
      eventType: 'compare',
    },
    {
      line: 5,
      title: 'Swap 8 and 4',
      explanation: '<code>8 &gt; 4</code>, so bubble <code>8</code> rightward across index 3.',
      vars: { i: 0, j: 2 },
      currentIndex: 3,
      activeRange: [2, 3],
      bestRange: null,
      swapPair: [2, 3],
      array: [3, 5, 4, 8, 2],
      eventType: 'swap',
    },
    {
      line: 5,
      title: 'Bubble 8 to the end',
      explanation: '<code>8 &gt; 2</code>: swap <code>8</code> into the final position <code>[4]</code>.',
      vars: { i: 0, j: 3 },
      currentIndex: 4,
      activeRange: [3, 4],
      bestRange: null,
      swapPair: [3, 4],
      sortedRange: [4, 4],
      array: [3, 5, 4, 2, 8],
      eventType: 'swap',
    },
    {
      line: 6,
      title: 'Array Sorted',
      explanation: 'Remaining passes settle every value in ascending order: <code>[2, 3, 4, 5, 8]</code>.',
      vars: { i: 3, j: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: [0, 4],
      sortedRange: [0, 4],
      array: [2, 3, 4, 5, 8],
      eventType: 'done',
    },
  ],
};
