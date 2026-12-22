import type { TemplateType } from "../../../shared/visualizerConfig.js";

export type CatalogDifficulty = "Easy" | "Medium" | "Hard";

export interface CatalogPracticeQuestion {
  id: string;
  slug: string;
  topicSlug: string;
  title: string;
  category: string;
  categoryTitle: string;
  pattern: string;
  difficulty: CatalogDifficulty;
  timeComplexity: string;
  spaceComplexity: string;
  description: string;
  sampleInput: string;
  sampleOutput: string;
  leetcodeSlug?: string;
  hints: string[];
  starterCode: {
    python: string;
    javascript: string;
  };
}

export interface CatalogCategory {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
}

export interface CatalogTopic {
  slug: string;
  title: string;
  category: string;
  categoryTitle: string;
  pattern: string;
  difficulty: CatalogDifficulty;
  description: string;
  timeComplexity: string;
  spaceComplexity: string;
  template: TemplateType;
  stepsLabel: string;
  illustration: string;
  sampleCode: {
    python: string;
    javascript: string;
  };
  instructions?: string;
  defaultInput: string;
  hints: string[];
  practiceQuestions: CatalogPracticeQuestion[];
}

export const CATALOG_CATEGORIES: readonly CatalogCategory[] = [
  {
    id: "foundations",
    title: "Foundations",
    subtitle: "Complexity growth curves, recursion trees, and systematic backtracking.",
    icon: "◎",
  },
  {
    id: "linear-structures",
    title: "Linear Structures",
    subtitle: "Arrays, sliding windows, two pointers, linked lists, and monotonic stacks.",
    icon: "▤",
  },
  {
    id: "sorting-searching",
    title: "Sorting & Searching",
    subtitle: "Elementary & divide-and-conquer sorts plus logarithmic interval search.",
    icon: "⇅",
  },
  {
    id: "trees-heaps",
    title: "Trees & Heaps",
    subtitle: "Binary tree traversals, BST operations, and heapify sifting.",
    icon: "⑂",
  },
  {
    id: "graphs",
    title: "Graphs",
    subtitle: "Breadth-first, depth-first, Dijkstra shortest paths, and Kahn's topological sort.",
    icon: "◈",
  },
  {
    id: "dp-backtracking",
    title: "DP & Backtracking",
    subtitle: "State transition tables, knapsack optimization, and string DP.",
    icon: "▦",
  },
] as const;

interface RawTopicInput {
  slug: string;
  title: string;
  category: string;
  pattern: string;
  difficulty: CatalogDifficulty;
  description: string;
  timeComplexity: string;
  spaceComplexity: string;
  template: TemplateType;
  stepsLabel: string;
  illustration: string;
  python: string;
  javascript: string;
  instructions?: string;
  defaultInput: string;
  sampleOutput: string;
  leetcodeSlug?: string;
  hints: string[];
}

const RAW_TOPICS: readonly RawTopicInput[] = [
  {
    slug: "big-o-notation",
    title: "Big-O Notation",
    category: "foundations",
    pattern: "Complexity & Prefix Scan",
    difficulty: "Easy",
    description: "Observe how linear single-pass scans scale directly with array length n.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "array-scan",
    stepsLabel: "6 steps",
    illustration: "big-o",
    python: "def runningSum(nums):\n    total = 0\n    for n in nums:\n        total += n\n    return total",
    javascript: "function runningSum(nums) {\n  let total = 0;\n  for (const n of nums) {\n    total += n;\n  }\n  return total;\n}",
    instructions: "Show running sum accumulation step by step",
    defaultInput: "nums = [2, 4, 6, 8, 10]",
    sampleOutput: "30",
    leetcodeSlug: "running-sum-of-1d-array",
    hints: ["Keep a single accumulator variable instead of slicing arrays inside the loop."],
  },
  {
    slug: "recursion-fibonacci-tree",
    title: "Recursion Call Tree",
    category: "foundations",
    pattern: "Recursion",
    difficulty: "Easy",
    description: "Watch recursive frames branch and unwind from base cases back to the root.",
    timeComplexity: "O(2ⁿ)",
    spaceComplexity: "O(n)",
    template: "recursion-tree",
    stepsLabel: "9 nodes",
    illustration: "recursion",
    python: "def fib(n):\n    if n <= 1:\n        return n\n    return fib(n - 1) + fib(n - 2)",
    javascript: "function fib(n) {\n  if (n <= 1) return n;\n  return fib(n - 1) + fib(n - 2);\n}",
    defaultInput: "n = 4",
    sampleOutput: "3",
    leetcodeSlug: "fibonacci-number",
    hints: ["Always define base cases n <= 1 before spawning recursive branches."],
  },
  {
    slug: "backtracking-n-queens",
    title: "N-Queens Backtracking",
    category: "foundations",
    pattern: "Backtracking",
    difficulty: "Hard",
    description: "Place queens row by row while pruning column and diagonal conflicts.",
    timeComplexity: "O(n!)",
    spaceComplexity: "O(n)",
    template: "grid",
    stepsLabel: "Valid 4×4",
    illustration: "queens",
    python: "def totalNQueens(n):\n    cols, diag1, diag2 = set(), set(), set()\n    count = 0\n    def solve(row):\n        nonlocal count\n        if row == n:\n            count += 1\n            return\n        for col in range(n):\n            if col in cols or (row - col) in diag1 or (row + col) in diag2:\n                continue\n            cols.add(col); diag1.add(row - col); diag2.add(row + col)\n            solve(row + 1)\n            cols.remove(col); diag1.remove(row - col); diag2.remove(row + col)\n    solve(0)\n    return count",
    javascript: "function totalNQueens(n) {\n  let count = 0;\n  const cols = new Set(), d1 = new Set(), d2 = new Set();\n  function solve(row) {\n    if (row === n) { count++; return; }\n    for (let col = 0; col < n; col++) {\n      if (cols.has(col) || d1.has(row - col) || d2.has(row + col)) continue;\n      cols.add(col); d1.add(row - col); d2.add(row + col);\n      solve(row + 1);\n      cols.delete(col); d1.delete(row - col); d2.delete(row + col);\n    }\n  }\n  solve(0);\n  return count;\n}",
    defaultInput: "n = 4",
    sampleOutput: "2",
    leetcodeSlug: "n-queens-ii",
    hints: ["Track occupied diagonals in O(1) using row - col and row + col sets."],
  },
  {
    slug: "arrays-prefix-sum",
    title: "Arrays & Prefix Sum",
    category: "linear-structures",
    pattern: "Prefix Sum",
    difficulty: "Easy",
    description: "Accumulate prefix totals so any range query resolves in constant time.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "array-scan",
    stepsLabel: "6 steps",
    illustration: "array",
    python: "def runningSum(nums):\n    res = 0\n    for n in nums:\n        res += n\n    return res",
    javascript: "function runningSum(nums) {\n  let res = 0;\n  for (const n of nums) res += n;\n  return res;\n}",
    defaultInput: "nums = [3, 1, 4, 1, 5]",
    sampleOutput: "14",
    leetcodeSlug: "running-sum-of-1d-array",
    hints: ["Update running sum as each element enters the active window."],
  },
  {
    slug: "kadane-max-subarray",
    title: "Kadane's Max Subarray",
    category: "linear-structures",
    pattern: "Kadane / Greedy Scan",
    difficulty: "Medium",
    description: "Reset negative running sums and compare against the global maximum window.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "array-scan",
    stepsLabel: "41 steps",
    illustration: "array",
    python: "class Solution:\n    def maxSubArray(self, nums):\n        res = nums[0]\n        total = 0\n        for n in nums:\n            if total < 0:\n                total = 0\n            total += n\n            res = max(res, total)\n        return res",
    javascript: "function maxSubArray(nums) {\n  let res = nums[0], total = 0;\n  for (const n of nums) {\n    if (total < 0) total = 0;\n    total += n;\n    res = Math.max(res, total);\n  }\n  return res;\n}",
    defaultInput: "nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4]",
    sampleOutput: "6",
    leetcodeSlug: "maximum-subarray",
    hints: ["A negative prefix never helps a future subarray—reset total to 0 before adding n."],
  },
  {
    slug: "two-pointers-two-sum",
    title: "Two Pointers · Sorted Two Sum",
    category: "linear-structures",
    pattern: "Two Pointers",
    difficulty: "Easy",
    description: "Converge left and right indices toward a sorted pair matching target sum.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "two-pointer",
    stepsLabel: "9 steps",
    illustration: "two-pointer",
    python: "def twoSum(nums, target):\n    left, right = 0, len(nums) - 1\n    while left < right:\n        s = nums[left] + nums[right]\n        if s == target:\n            return [left, right]\n        if s < target:\n            left += 1\n        else:\n            right -= 1\n    return []",
    javascript: "function twoSum(nums, target) {\n  let left = 0, right = nums.length - 1;\n  while (left < right) {\n    const s = nums[left] + nums[right];\n    if (s === target) return [left, right];\n    if (s < target) left++;\n    else right--;\n  }\n  return [];\n}",
    defaultInput: "nums = [1, 2, 4, 6, 8], target = 10",
    sampleOutput: "[1, 4]",
    leetcodeSlug: "two-sum-ii-input-array-is-sorted",
    hints: ["If nums[left] + nums[right] is too small, increment left; otherwise decrement right."],
  },
  {
    slug: "strings-palindrome",
    title: "Strings · Palindrome Check",
    category: "linear-structures",
    pattern: "Two Pointers",
    difficulty: "Easy",
    description: "Verify symmetric characters from both ends until pointers meet.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "two-pointer",
    stepsLabel: "7 steps",
    illustration: "string",
    python: "def isPalindrome(s):\n    left, right = 0, len(s) - 1\n    while left < right:\n        if s[left] != s[right]:\n            return False\n        left += 1\n        right -= 1\n    return True",
    javascript: "function isPalindrome(s) {\n  let left = 0, right = s.length - 1;\n  while (left < right) {\n    if (s[left] !== s[right]) return false;\n    left++; right--;\n  }\n  return true;\n}",
    defaultInput: 's = "racecar"',
    sampleOutput: "true",
    leetcodeSlug: "valid-palindrome",
    hints: ["Compare outer ends first and exit immediately on the first mismatch."],
  },
  {
    slug: "sliding-window-max-sum",
    title: "Sliding Window · Max Sum K",
    category: "linear-structures",
    pattern: "Sliding Window",
    difficulty: "Easy",
    description: "Slide a fixed-size window across the array adding incoming and dropping outgoing items.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "array-scan",
    stepsLabel: "8 steps",
    illustration: "array",
    python: "def slidingWindow(nums, k):\n    win = sum(nums[:k])\n    best = win\n    for i in range(k, len(nums)):\n        win += nums[i] - nums[i - k]\n        best = max(best, win)\n    return best",
    javascript: "function slidingWindow(nums, k) {\n  let win = 0;\n  for (let i = 0; i < k; i++) win += nums[i];\n  let best = win;\n  for (let i = k; i < nums.length; i++) {\n    win += nums[i] - nums[i - k];\n    best = Math.max(best, win);\n  }\n  return best;\n}",
    defaultInput: "nums = [2, 1, 5, 1, 3, 2], k = 3",
    sampleOutput: "9",
    leetcodeSlug: "maximum-average-subarray-i",
    hints: ["Reuse the previous window total by subtracting nums[i - k] and adding nums[i]."],
  },
  {
    slug: "linked-list-reverse",
    title: "Reverse Linked List",
    category: "linear-structures",
    pattern: "Linked List",
    difficulty: "Easy",
    description: "Rewire next pointers one node at a time using prev, curr, and next cursors.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "linked-list",
    stepsLabel: "10 steps",
    illustration: "linked-list",
    python: "def reverseList(head):\n    prev = None\n    curr = head\n    while curr:\n        nxt = curr.next\n        curr.next = prev\n        prev = curr\n        curr = nxt\n    return prev",
    javascript: "function reverseList(head) {\n  let prev = null, curr = head;\n  while (curr !== null) {\n    const next = curr.next;\n    curr.next = prev;\n    prev = curr;\n    curr = next;\n  }\n  return prev;\n}",
    defaultInput: "head = [10, 20, 30, 40]",
    sampleOutput: "[40, 30, 20, 10]",
    leetcodeSlug: "reverse-linked-list",
    hints: ["Save curr.next before overwriting curr.next = prev so you do not lose the remaining list."],
  },
  {
    slug: "linked-list-cycle",
    title: "Linked List Cycle Detection",
    category: "linear-structures",
    pattern: "Linked List",
    difficulty: "Medium",
    description: "Advance slow (1x) and fast (2x) pointers until they collide inside a cycle.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "linked-list",
    stepsLabel: "4 steps",
    illustration: "linked-list",
    python: "def hasCycle(head):\n    slow = fast = head\n    while fast and fast.next:\n        slow = slow.next\n        fast = fast.next.next\n        if slow == fast:\n            return True\n    return False",
    javascript: "function hasCycle(head) {\n  let slow = head, fast = head;\n  while (fast && fast.next) {\n    slow = slow.next;\n    fast = fast.next.next;\n    if (slow === fast) return true;\n  }\n  return false;\n}",
    defaultInput: "head = [10, 20, 30, 40], pos = 1",
    sampleOutput: "true",
    leetcodeSlug: "linked-list-cycle",
    hints: ["If fast catches slow from behind inside a loop, a cycle definitely exists."],
  },
  {
    slug: "stacks-valid-parentheses",
    title: "Stacks · Valid Parentheses",
    category: "linear-structures",
    pattern: "Stack & Queue",
    difficulty: "Easy",
    description: "Push opening brackets and match closing brackets against the stack top.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
    template: "recursion",
    stepsLabel: "8 steps",
    illustration: "stack",
    python: "def isValid(s):\n    stack = []\n    pairs = {')': '(', ']': '[', '}': '{'}\n    for ch in s:\n        if ch in '([{':\n            stack.append(ch)\n        elif not stack or stack.pop() != pairs[ch]:\n            return False\n    return len(stack) == 0",
    javascript: "function isValid(s) {\n  const stack = [], pairs = { ')': '(', ']': '[', '}': '{' };\n  for (const ch of s) {\n    if ('([{'.includes(ch)) stack.push(ch);\n    else if (stack.pop() !== pairs[ch]) return false;\n  }\n  return stack.length === 0;\n}",
    defaultInput: 's = "([{}])"',
    sampleOutput: "true",
    leetcodeSlug: "valid-parentheses",
    hints: ["A valid string ends with an empty stack."],
  },
  {
    slug: "stacks-next-greater",
    title: "Monotonic Stack · Next Greater",
    category: "linear-structures",
    pattern: "Stack & Queue",
    difficulty: "Medium",
    description: "Maintain a decreasing monotonic stack to resolve next larger values in O(n).",
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
    template: "recursion",
    stepsLabel: "9 steps",
    illustration: "stack",
    python: "def nextGreater(nums):\n    ans = [-1] * len(nums)\n    stack = []\n    for i, val in enumerate(nums):\n        while stack and nums[stack[-1]] < val:\n            ans[stack.pop()] = val\n        stack.append(i)\n    return ans",
    javascript: "function nextGreater(nums) {\n  const ans = Array(nums.length).fill(-1), stack = [];\n  for (let i = 0; i < nums.length; i++) {\n    while (stack.length && nums[stack[stack.length - 1]] < nums[i]) {\n      ans[stack.pop()] = nums[i];\n    }\n    stack.push(i);\n  }\n  return ans;\n}",
    defaultInput: "nums = [2, 1, 5, 3, 6]",
    sampleOutput: "[5, 5, 6, 6, -1]",
    leetcodeSlug: "next-greater-element-i",
    hints: ["Each index is pushed once and popped at most once, keeping total time O(n)."],
  },
  {
    slug: "bubble-sort",
    title: "Bubble Sort",
    category: "sorting-searching",
    pattern: "Sorting",
    difficulty: "Easy",
    description: "Compare adjacent bars and swap upward until the largest value settles each pass.",
    timeComplexity: "O(n²)",
    spaceComplexity: "O(1)",
    template: "sort",
    stepsLabel: "15 steps",
    illustration: "sort",
    python: "def bubbleSort(arr):\n    n = len(arr)\n    for i in range(n - 1):\n        for j in range(n - 1 - i):\n            if arr[j] > arr[j + 1]:\n                arr[j], arr[j + 1] = arr[j + 1], arr[j]\n    return arr",
    javascript: "function bubbleSort(arr) {\n  for (let i = 0; i < arr.length - 1; i++) {\n    for (let j = 0; j < arr.length - 1 - i; j++) {\n      if (arr[j] > arr[j + 1]) [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];\n    }\n  }\n  return arr;\n}",
    defaultInput: "arr = [5, 1, 4, 2, 8]",
    sampleOutput: "[1, 2, 4, 5, 8]",
    hints: ["After pass i, the last i elements are already in final sorted order."],
  },
  {
    slug: "selection-sort",
    title: "Selection Sort",
    category: "sorting-searching",
    pattern: "Sorting",
    difficulty: "Easy",
    description: "Find the minimum in the unsorted tail and swap it into the next prefix slot.",
    timeComplexity: "O(n²)",
    spaceComplexity: "O(1)",
    template: "sort",
    stepsLabel: "14 steps",
    illustration: "sort",
    python: "def selectionSort(arr):\n    for i in range(len(arr)):\n        min_idx = i\n        for j in range(i + 1, len(arr)):\n            if arr[j] < arr[min_idx]:\n                min_idx = j\n        arr[i], arr[min_idx] = arr[min_idx], arr[i]\n    return arr",
    javascript: "function selectionSort(arr) {\n  for (let i = 0; i < arr.length; i++) {\n    let minIdx = i;\n    for (let j = i + 1; j < arr.length; j++) if (arr[j] < arr[minIdx]) minIdx = j;\n    [arr[i], arr[minIdx]] = [arr[minIdx], arr[i]];\n  }\n  return arr;\n}",
    defaultInput: "arr = [6, 2, 8, 1, 4]",
    sampleOutput: "[1, 2, 4, 6, 8]",
    hints: ["Only one swap occurs per outer iteration."],
  },
  {
    slug: "insertion-sort",
    title: "Insertion Sort",
    category: "sorting-searching",
    pattern: "Sorting",
    difficulty: "Easy",
    description: "Shift larger elements right to insert each key into its sorted left prefix.",
    timeComplexity: "O(n²)",
    spaceComplexity: "O(1)",
    template: "sort",
    stepsLabel: "14 steps",
    illustration: "sort",
    python: "def insertionSort(arr):\n    for i in range(1, len(arr)):\n        key = arr[i]\n        j = i - 1\n        while j >= 0 and arr[j] > key:\n            arr[j + 1] = arr[j]\n            j -= 1\n        arr[j + 1] = key\n    return arr",
    javascript: "function insertionSort(arr) {\n  for (let i = 1; i < arr.length; i++) {\n    const key = arr[i];\n    let j = i - 1;\n    while (j >= 0 && arr[j] > key) { arr[j + 1] = arr[j]; j--; }\n    arr[j + 1] = key;\n  }\n  return arr;\n}",
    defaultInput: "arr = [5, 3, 4, 1, 2]",
    sampleOutput: "[1, 2, 3, 4, 5]",
    leetcodeSlug: "insertion-sort-list",
    hints: ["Runs in O(n) best-case time on nearly sorted inputs."],
  },
  {
    slug: "merge-sort",
    title: "Merge Sort",
    category: "sorting-searching",
    pattern: "Sorting",
    difficulty: "Medium",
    description: "Divide the array in half recursively and merge sorted subarrays bottom-up.",
    timeComplexity: "O(n log n)",
    spaceComplexity: "O(n)",
    template: "sort",
    stepsLabel: "12 steps",
    illustration: "sort",
    python: "def mergeSort(arr):\n    if len(arr) <= 1:\n        return arr\n    mid = len(arr) // 2\n    left = mergeSort(arr[:mid])\n    right = mergeSort(arr[mid:])\n    return merge(left, right)",
    javascript: "function mergeSort(arr) {\n  if (arr.length <= 1) return arr;\n  const mid = Math.floor(arr.length / 2);\n  return merge(mergeSort(arr.slice(0, mid)), mergeSort(arr.slice(mid)));\n}",
    defaultInput: "arr = [8, 3, 5, 2, 7, 1]",
    sampleOutput: "[1, 2, 3, 5, 7, 8]",
    leetcodeSlug: "sort-an-array",
    hints: ["Guaranteed O(n log n) worst-case time because splits are always balanced."],
  },
  {
    slug: "quick-sort",
    title: "Quick Sort",
    category: "sorting-searching",
    pattern: "Sorting",
    difficulty: "Medium",
    description: "Partition elements around a pivot into smaller-left and larger-right segments.",
    timeComplexity: "O(n log n)",
    spaceComplexity: "O(log n)",
    template: "sort",
    stepsLabel: "15 steps",
    illustration: "sort",
    python: "def quickSort(arr, lo, hi):\n    if lo >= hi:\n        return arr\n    pivot = arr[hi]\n    i = lo - 1\n    for j in range(lo, hi):\n        if arr[j] <= pivot:\n            i += 1\n            arr[i], arr[j] = arr[j], arr[i]\n    arr[i + 1], arr[hi] = arr[hi], arr[i + 1]\n    return arr",
    javascript: "function quickSort(arr, lo, hi) {\n  if (lo >= hi) return arr;\n  const pivot = arr[hi];\n  let i = lo - 1;\n  for (let j = lo; j < hi; j++) if (arr[j] <= pivot) { i++; [arr[i], arr[j]] = [arr[j], arr[i]]; }\n  [arr[i + 1], arr[hi]] = [arr[hi], arr[i + 1]];\n  return arr;\n}",
    defaultInput: "arr = [7, 2, 9, 4, 1, 5]",
    sampleOutput: "[1, 2, 4, 5, 7, 9]",
    leetcodeSlug: "sort-an-array",
    hints: ["Once the pivot is placed at i + 1, its final index never changes again."],
  },
  {
    slug: "linear-search",
    title: "Linear Search",
    category: "sorting-searching",
    pattern: "Searching",
    difficulty: "Easy",
    description: "Inspect elements left to right until the target matches or the array ends.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "search",
    stepsLabel: "6 steps",
    illustration: "search",
    python: "def linearSearch(nums, target):\n    for i in range(len(nums)):\n        if nums[i] == target:\n            return i\n    return -1",
    javascript: "function linearSearch(nums, target) {\n  for (let i = 0; i < nums.length; i++) {\n    if (nums[i] === target) return i;\n  }\n  return -1;\n}",
    defaultInput: "nums = [5, 2, 9, 1], target = 9",
    sampleOutput: "2",
    hints: ["Works on unsorted inputs with zero preprocessing."],
  },
  {
    slug: "binary-search",
    title: "Binary Search",
    category: "sorting-searching",
    pattern: "Searching",
    difficulty: "Easy",
    description: "Discard half the search interval each iteration using lo, mid, and hi pointers.",
    timeComplexity: "O(log n)",
    spaceComplexity: "O(1)",
    template: "search",
    stepsLabel: "7 steps",
    illustration: "search",
    python: "def binarySearch(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1",
    javascript: "function binarySearch(nums, target) {\n  let lo = 0, hi = nums.length - 1;\n  while (lo <= hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}",
    defaultInput: "nums = [1, 3, 5, 7, 9, 11], target = 7",
    sampleOutput: "3",
    leetcodeSlug: "binary-search",
    hints: ["Check lo <= hi so single-element intervals are not skipped."],
  },
  {
    slug: "search-insert-position",
    title: "Search Insert Position",
    category: "sorting-searching",
    pattern: "Searching",
    difficulty: "Easy",
    description: "Locate target or return the exact sorted index where it should be inserted.",
    timeComplexity: "O(log n)",
    spaceComplexity: "O(1)",
    template: "search",
    stepsLabel: "7 steps",
    illustration: "search",
    python: "def searchInsert(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return lo",
    javascript: "function searchInsert(nums, target) {\n  let lo = 0, hi = nums.length - 1;\n  while (lo <= hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return lo;\n}",
    defaultInput: "nums = [1, 3, 5, 6], target = 5",
    sampleOutput: "2",
    leetcodeSlug: "search-insert-position",
    hints: ["When the loop finishes without a match, lo points to the lower-bound insertion slot."],
  },
  {
    slug: "binary-tree-traversals",
    title: "Binary Tree Inorder Traversal",
    category: "trees-heaps",
    pattern: "Tree Traversal",
    difficulty: "Easy",
    description: "Visit Left subtree, Root node, then Right subtree to produce sorted BST keys.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(h)",
    template: "tree",
    stepsLabel: "8 steps",
    illustration: "tree",
    python: "def inorder(root):\n    if not root:\n        return []\n    return inorder(root.left) + [root.val] + inorder(root.right)",
    javascript: "function inorder(root) {\n  if (!root) return [];\n  return [...inorder(root.left), root.val, ...inorder(root.right)];\n}",
    defaultInput: "root = [10, 5, 15, 2, 7, 12, 20]",
    sampleOutput: "[2, 5, 7, 10, 12, 15, 20]",
    leetcodeSlug: "binary-tree-inorder-traversal",
    hints: ["Inorder traversal of any valid Binary Search Tree yields ascending values."],
  },
  {
    slug: "bst-insert-search",
    title: "BST Insert & Search",
    category: "trees-heaps",
    pattern: "Binary Search Tree",
    difficulty: "Medium",
    description: "Compare keys against each subtree root and descend left or right to insert.",
    timeComplexity: "O(h)",
    spaceComplexity: "O(h)",
    template: "tree",
    stepsLabel: "4 steps",
    illustration: "tree",
    python: "def insertIntoBST(root, val):\n    if root is None:\n        return TreeNode(val)\n    if val < root.val:\n        root.left = insertIntoBST(root.left, val)\n    else:\n        root.right = insertIntoBST(root.right, val)\n    return root",
    javascript: "function insertIntoBST(root, val) {\n  if (!root) return new TreeNode(val);\n  if (val < root.val) root.left = insertIntoBST(root.left, val);\n  else root.right = insertIntoBST(root.right, val);\n  return root;\n}",
    defaultInput: "root = [10, 5, 15, 2, 7, 12, 20], val = 17",
    sampleOutput: "Inserted 17 under 20",
    leetcodeSlug: "insert-into-a-binary-search-tree",
    hints: ["Every comparison halves the remaining BST height on balanced trees."],
  },
  {
    slug: "heap-min-max",
    title: "Max-Heap & Heapify",
    category: "trees-heaps",
    pattern: "Heap / Priority Queue",
    difficulty: "Medium",
    description: "Sift parent nodes down to restore max-heap order across parent-child pairs.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    template: "tree",
    stepsLabel: "4 steps",
    illustration: "heap",
    python: "def heapify(arr, n, i):\n    largest = i\n    left, right = 2 * i + 1, 2 * i + 2\n    if left < n and arr[left] > arr[largest]: largest = left\n    if right < n and arr[right] > arr[largest]: largest = right\n    if largest != i:\n        arr[i], arr[largest] = arr[largest], arr[i]\n        heapify(arr, n, largest)",
    javascript: "function heapify(arr, n, i) {\n  let largest = i, left = 2 * i + 1, right = 2 * i + 2;\n  if (left < n && arr[left] > arr[largest]) largest = left;\n  if (right < n && arr[right] > arr[largest]) largest = right;\n  if (largest !== i) { [arr[i], arr[largest]] = [arr[largest], arr[i]]; heapify(arr, n, largest); }\n}",
    defaultInput: "arr = [15, 20, 8, 10, 4, 30]",
    sampleOutput: "[30, 20, 15, 10, 4, 8]",
    leetcodeSlug: "kth-largest-element-in-an-array",
    hints: ["Bottom-up buildHeap starts at floor(n/2) - 1 and runs in linear O(n) time."],
  },
  {
    slug: "graph-bfs",
    title: "Graph BFS",
    category: "graphs",
    pattern: "Graph Traversal",
    difficulty: "Medium",
    description: "Explore graph layers outward using a FIFO frontier queue and visited set.",
    timeComplexity: "O(V + E)",
    spaceComplexity: "O(V)",
    template: "graph",
    stepsLabel: "6 steps",
    illustration: "graph",
    python: "def bfs(graph, start):\n    visited = set([start])\n    queue = [start]\n    order = []\n    while queue:\n        node = queue.pop(0)\n        order.append(node)\n    return order",
    javascript: "function bfs(graph, start) {\n  const visited = new Set([start]), queue = [start], order = [];\n  while (queue.length) {\n    const node = queue.shift();\n    order.push(node);\n  }\n  return order;\n}",
    defaultInput: "V = {A,B,C,D,E}, start = A",
    sampleOutput: "[A, B, C, D, E]",
    leetcodeSlug: "shortest-path-in-binary-matrix",
    hints: ["Mark nodes visited when enqueuing so duplicates never flood the queue."],
  },
  {
    slug: "graph-dfs",
    title: "Graph DFS",
    category: "graphs",
    pattern: "Graph Traversal",
    difficulty: "Medium",
    description: "Follow each path deeply before backtracking across unvisited neighbors.",
    timeComplexity: "O(V + E)",
    spaceComplexity: "O(V)",
    template: "graph",
    stepsLabel: "6 steps",
    illustration: "graph",
    python: "def dfs(graph, start):\n    visited = set()\n    order = []\n    def visit(u):\n        visited.add(u)\n        order.append(u)\n    visit(start)\n    return order",
    javascript: "function dfs(graph, start) {\n  const visited = new Set(), order = [];\n  function visit(u) {\n    visited.add(u); order.push(u);\n  }\n  visit(start);\n  return order;\n}",
    defaultInput: "V = {A,B,C,D,E}, start = A",
    sampleOutput: "[A, B, D, E, C]",
    leetcodeSlug: "number-of-islands",
    hints: ["Use either explicit stack frames or recursion to explore depth-first."],
  },
  {
    slug: "graph-dijkstra",
    title: "Dijkstra Shortest Path",
    category: "graphs",
    pattern: "Shortest Path",
    difficulty: "Medium",
    description: "Relax weighted directed edges greedily from the lowest tentative distance.",
    timeComplexity: "O((V+E) log V)",
    spaceComplexity: "O(V)",
    template: "graph",
    stepsLabel: "6 steps",
    illustration: "dijkstra",
    python: "def dijkstra(graph, src):\n    dist = {src: 0}\n    pq = [(0, src)]\n    while pq:\n        d, u = heappop(pq)\n    return dist",
    javascript: "function dijkstra(graph, src) {\n  const dist = { [src]: 0 }, pq = [[0, src]];\n  while (pq.length) {\n    const [d, u] = pq.shift();\n  }\n  return dist;\n}",
    defaultInput: "Weighted DAG A -> E",
    sampleOutput: "dist[E] = 7 (A->C->B->D->E)",
    leetcodeSlug: "network-delay-time",
    hints: ["Edge relaxation succeeds whenever dist[u] + w < dist[v]."],
  },
  {
    slug: "graph-topological-sort",
    title: "Topological Sort (Kahn's)",
    category: "graphs",
    pattern: "DAG Ordering",
    difficulty: "Medium",
    description: "Order prerequisite tasks by repeatedly peeling zero in-degree vertices.",
    timeComplexity: "O(V + E)",
    spaceComplexity: "O(V)",
    template: "graph",
    stepsLabel: "5 steps",
    illustration: "graph",
    python: "def topologicalSort(numNodes, edges):\n    indegree = {i: 0 for i in range(numNodes)}\n    queue = [u for u in indegree if indegree[u] == 0]\n    order = []\n    while queue:\n        u = queue.pop(0)\n        order.append(u)\n    return order",
    javascript: "function topologicalSort(numNodes, edges) {\n  const indegree = {}, queue = [], order = [];\n  while (queue.length) {\n    const u = queue.shift();\n    order.push(u);\n  }\n  return order;\n}",
    defaultInput: "A->C, B->C, C->D",
    sampleOutput: "[A, B, C, D]",
    leetcodeSlug: "course-schedule-ii",
    hints: ["If fewer than V nodes are emitted, the directed graph contains a cycle."],
  },
  {
    slug: "dp-fibonacci",
    title: "Fibonacci Tabulation DP",
    category: "dp-backtracking",
    pattern: "1D Dynamic Programming",
    difficulty: "Easy",
    description: "Build fib(n) iteratively by summing the two preceding table entries.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
    template: "dp-table",
    stepsLabel: "7 steps",
    illustration: "dp",
    python: "def fibDP(n):\n    dp = [0] * (n + 1)\n    dp[1] = 1\n    for i in range(2, n + 1):\n        dp[i] = dp[i - 1] + dp[i - 2]\n    return dp[n]",
    javascript: "function fibDP(n) {\n  const dp = Array(n + 1).fill(0);\n  dp[1] = 1;\n  for (let i = 2; i <= n; i++) dp[i] = dp[i - 1] + dp[i - 2];\n  return dp[n];\n}",
    defaultInput: "n = 6",
    sampleOutput: "8",
    leetcodeSlug: "climbing-stairs",
    hints: ["Tabulation avoids overlapping recursive recomputation."],
  },
  {
    slug: "dp-knapsack-01",
    title: "0/1 Knapsack DP",
    category: "dp-backtracking",
    pattern: "2D Dynamic Programming",
    difficulty: "Medium",
    description: "Evaluate take vs skip transitions across weight capacities row by row.",
    timeComplexity: "O(n·W)",
    spaceComplexity: "O(n·W)",
    template: "dp-table",
    stepsLabel: "14 steps",
    illustration: "dp",
    python: "def knapsack(weights, values, W):\n    n = len(weights)\n    dp = [[0] * (W + 1) for _ in range(n + 1)]\n    for i in range(1, n + 1):\n        for w in range(1, W + 1):\n            if weights[i - 1] <= w:\n                dp[i][w] = max(dp[i - 1][w], values[i - 1] + dp[i - 1][w - weights[i - 1]])\n            else:\n                dp[i][w] = dp[i - 1][w]\n    return dp[n][W]",
    javascript: "function knapsack(weights, values, W) {\n  const n = weights.length;\n  const dp = Array.from({ length: n + 1 }, () => Array(W + 1).fill(0));\n  for (let i = 1; i <= n; i++) {\n    for (let w = 1; w <= W; w++) {\n      dp[i][w] = weights[i - 1] <= w ? Math.max(dp[i - 1][w], values[i - 1] + dp[i - 1][w - weights[i - 1]]) : dp[i - 1][w];\n    }\n  }\n  return dp[n][W];\n}",
    defaultInput: "weights=[1,2,3], values=[1,6,10], W=4",
    sampleOutput: "11",
    leetcodeSlug: "partition-equal-subset-sum",
    hints: ["Taking item i adds value[i-1] to dp[i-1][w - weight[i-1]]."],
  },
  {
    slug: "dp-coin-change",
    title: "Coin Change DP",
    category: "dp-backtracking",
    pattern: "Unbounded Knapsack DP",
    difficulty: "Medium",
    description: "Compute minimum coins needed for each sub-amount from 0 up to target.",
    timeComplexity: "O(amount·k)",
    spaceComplexity: "O(amount)",
    template: "dp-table",
    stepsLabel: "8 steps",
    illustration: "dp",
    python: "def coinChange(coins, amount):\n    dp = [float('inf')] * (amount + 1)\n    dp[0] = 0\n    for a in range(1, amount + 1):\n        for c in coins:\n            if a - c >= 0:\n                dp[a] = min(dp[a], dp[a - c] + 1)\n    return dp[amount]",
    javascript: "function coinChange(coins, amount) {\n  const dp = Array(amount + 1).fill(Infinity);\n  dp[0] = 0;\n  for (let a = 1; a <= amount; a++) {\n    for (const c of coins) if (a - c >= 0) dp[a] = Math.min(dp[a], dp[a - c] + 1);\n  }\n  return dp[amount];\n}",
    defaultInput: "coins = [1, 3, 4], amount = 6",
    sampleOutput: "2",
    leetcodeSlug: "coin-change",
    hints: ["Each coin c transitions dp[a] from dp[a - c] + 1."],
  },
  {
    slug: "dp-lcs",
    title: "Longest Common Subsequence (LCS)",
    category: "dp-backtracking",
    pattern: "2D Dynamic Programming",
    difficulty: "Medium",
    description: "Match string characters diagonally or take the maximum of top/left prefixes.",
    timeComplexity: "O(m·n)",
    spaceComplexity: "O(m·n)",
    template: "dp-table",
    stepsLabel: "8 steps",
    illustration: "dp",
    python: "def lcs(s1, s2):\n    m, n = len(s1), len(s2)\n    dp = [[0] * (n + 1) for _ in range(m + 1)]\n    for i in range(1, m + 1):\n        for j in range(1, n + 1):\n            if s1[i - 1] == s2[j - 1]:\n                dp[i][j] = dp[i - 1][j - 1] + 1\n            else:\n                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])\n    return dp[m][n]",
    javascript: "function lcs(s1, s2) {\n  const dp = Array.from({ length: s1.length + 1 }, () => Array(s2.length + 1).fill(0));\n  for (let i = 1; i <= s1.length; i++) {\n    for (let j = 1; j <= s2.length; j++) {\n      dp[i][j] = s1[i - 1] === s2[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);\n    }\n  }\n  return dp[s1.length][s2.length];\n}",
    defaultInput: 's1 = "ABC", s2 = "AC"',
    sampleOutput: "2",
    leetcodeSlug: "longest-common-subsequence",
    hints: ["Matching characters extend dp[i-1][j-1] by 1."],
  },
  {
    slug: "dp-lis",
    title: "Longest Increasing Subsequence",
    category: "dp-backtracking",
    pattern: "1D Dynamic Programming",
    difficulty: "Medium",
    description: "Extend previous increasing subsequences wherever nums[j] < nums[i].",
    timeComplexity: "O(n²)",
    spaceComplexity: "O(n)",
    template: "dp-table",
    stepsLabel: "7 steps",
    illustration: "dp",
    python: "def lengthOfLIS(nums):\n    dp = [1] * len(nums)\n    for i in range(1, len(nums)):\n        for j in range(i):\n            if nums[j] < nums[i]:\n                dp[i] = max(dp[i], dp[j] + 1)\n    return max(dp)",
    javascript: "function lengthOfLIS(nums) {\n  const dp = Array(nums.length).fill(1);\n  for (let i = 1; i < nums.length; i++) {\n    for (let j = 0; j < i; j++) if (nums[j] < nums[i]) dp[i] = Math.max(dp[i], dp[j] + 1);\n  }\n  return Math.max(...dp);\n}",
    defaultInput: "nums = [10, 9, 2, 5, 3, 7]",
    sampleOutput: "3",
    leetcodeSlug: "longest-increasing-subsequence",
    hints: ["Initialize dp[i] = 1 because each number alone is an increasing subsequence of length 1."],
  },
  {
    slug: "dp-grid-paths",
    title: "2D Grid Prefix Sum DP",
    category: "dp-backtracking",
    pattern: "2D Matrix DP",
    difficulty: "Medium",
    description: "Compute 2D cumulative sums via top + left - top-left inclusion-exclusion.",
    timeComplexity: "O(r·c)",
    spaceComplexity: "O(r·c)",
    template: "dp-table",
    stepsLabel: "11 steps",
    illustration: "dp",
    python: "def prefixSum2D(dp):\n    for r in range(3):\n        for c in range(3):\n            dp[r][c] += 0\n    return dp",
    javascript: "function prefixSum2D(dp) {\n  for (let r = 0; r < 3; r++) {\n    for (let c = 0; c < 3; c++) dp[r][c] += 0;\n  }\n  return dp;\n}",
    defaultInput: "3x3 matrix [[1,2,3],[4,5,6],[7,8,9]]",
    sampleOutput: "45",
    leetcodeSlug: "range-sum-query-2d-immutable",
    hints: ["Subtract dp[r-1][c-1] so the overlapping corner is counted once."],
  },
];

const CATEGORY_TITLE_MAP = new Map(CATALOG_CATEGORIES.map((c) => [c.id, c.title]));

export const CATALOG_TOPICS: readonly CatalogTopic[] = RAW_TOPICS.map((item) => {
  const categoryTitle = CATEGORY_TITLE_MAP.get(item.category) ?? item.category;
  const question: CatalogPracticeQuestion = {
    id: `pq-${item.slug}`,
    slug: item.slug,
    topicSlug: item.slug,
    title: item.title,
    category: item.category,
    categoryTitle,
    pattern: item.pattern,
    difficulty: item.difficulty,
    timeComplexity: item.timeComplexity,
    spaceComplexity: item.spaceComplexity,
    description: item.description,
    sampleInput: item.defaultInput,
    sampleOutput: item.sampleOutput,
    ...(item.leetcodeSlug ? { leetcodeSlug: item.leetcodeSlug } : {}),
    hints: item.hints,
    starterCode: { python: item.python, javascript: item.javascript },
  };
  return {
    slug: item.slug,
    title: item.title,
    category: item.category,
    categoryTitle,
    pattern: item.pattern,
    difficulty: item.difficulty,
    description: item.description,
    timeComplexity: item.timeComplexity,
    spaceComplexity: item.spaceComplexity,
    template: item.template,
    stepsLabel: item.stepsLabel,
    illustration: item.illustration,
    sampleCode: { python: item.python, javascript: item.javascript },
    ...(item.instructions ? { instructions: item.instructions } : {}),
    defaultInput: item.defaultInput,
    hints: item.hints,
    practiceQuestions: [question],
  };
});

export interface CatalogFilters {
  category?: string;
  pattern?: string;
  search?: string;
  difficulty?: string;
}

function matchesCategoryFilter(topic: CatalogTopic, rawCategory: string): boolean {
  const c = rawCategory.trim().toLowerCase();
  if (!c || c === "all") return true;
  if (topic.category === c) return true;
  if (c === "sorting") return topic.pattern.toLowerCase().includes("sort");
  if (c === "searching") return topic.pattern.toLowerCase().includes("search");
  return false;
}

export function listCatalog(filters: CatalogFilters = {}): {
  categories: readonly CatalogCategory[];
  topics: CatalogTopic[];
  totalTopics: number;
} {
  const q = filters.search?.trim().toLowerCase() ?? "";
  const pat = filters.pattern?.trim().toLowerCase() ?? "";
  const diff = filters.difficulty?.trim().toLowerCase() ?? "";

  const topics = CATALOG_TOPICS.filter((topic) => {
    if (filters.category && !matchesCategoryFilter(topic, filters.category)) return false;
    if (pat && pat !== "all" && !topic.pattern.toLowerCase().includes(pat)) return false;
    if (diff && diff !== "all" && topic.difficulty.toLowerCase() !== diff) return false;
    if (
      q &&
      !topic.title.toLowerCase().includes(q) &&
      !topic.description.toLowerCase().includes(q) &&
      !topic.pattern.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  return {
    categories: CATALOG_CATEGORIES,
    topics,
    totalTopics: CATALOG_TOPICS.length,
  };
}

export function getCatalogTopic(slug: string): CatalogTopic | null {
  return CATALOG_TOPICS.find((t) => t.slug === slug) ?? null;
}

export function listPracticeProblems(filters: CatalogFilters = {}): CatalogPracticeQuestion[] {
  const { topics } = listCatalog(filters);
  return topics.flatMap((t) => t.practiceQuestions);
}

export function getPracticeSummary(): {
  totalProblems: number;
  byCategory: Array<{ category: string; title: string; count: number }>;
  byPattern: Array<{ pattern: string; count: number }>;
  byDifficulty: Record<CatalogDifficulty, number>;
} {
  const all = CATALOG_TOPICS.flatMap((t) => t.practiceQuestions);
  const byCategory = CATALOG_CATEGORIES.map((cat) => ({
    category: cat.id,
    title: cat.title,
    count: all.filter((p) => p.category === cat.id).length,
  }));

  const patternCounts = new Map<string, number>();
  const byDifficulty: Record<CatalogDifficulty, number> = {
    Easy: 0,
    Medium: 0,
    Hard: 0,
  };

  for (const p of all) {
    patternCounts.set(p.pattern, (patternCounts.get(p.pattern) ?? 0) + 1);
    byDifficulty[p.difficulty] += 1;
  }

  return {
    totalProblems: all.length,
    byCategory,
    byPattern: Array.from(patternCounts.entries()).map(([pattern, count]) => ({
      pattern,
      count,
    })),
    byDifficulty,
  };
}
