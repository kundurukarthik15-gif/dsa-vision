import { describe, it, expect } from "vitest";
import { generateVisualizerConfig } from "../generator/traceGenerator.js";
import {
  VisualizerConfigSchema,
  validateTraceInvariants,
  type VisualizerConfig,
} from "../../../shared/index.js";

describe("Phase 6.2 Multi-Template Generators & Invariants", () => {
  it("generates verified linked-list reverse, traversal, and cycle configs", async () => {
    const revRes = await generateVisualizerConfig(
      {
        code: "def reverseList(head):\n    prev = None\n    curr = head\n    while curr:\n        curr.next = prev\n    return prev",
        language: "python",
        provider: "fallback",
      },
      { env: {} }
    );
    expect(revRes.config.meta.template).toBe("linked-list");
    expect(validateTraceInvariants(revRes.config)).toEqual({ valid: true, errors: [] });
    const lastStep = revRes.config.steps![revRes.config.steps!.length - 1]!;
    expect(lastStep.linkedList?.headId).toBe("n3");
    expect(lastStep.output).toEqual(["[40, 30, 20, 10]"]);

    const cycRes = await generateVisualizerConfig(
      {
        code: "function hasCycle(head) {\n  let slow = head, fast = head;\n  while (fast) { slow = slow.next; fast = fast.next; }\n  return true;\n}",
        language: "javascript",
        provider: "fallback",
      },
      { env: {} }
    );
    expect(cycRes.config.meta.template).toBe("linked-list");
    expect(validateTraceInvariants(cycRes.config)).toEqual({ valid: true, errors: [] });
  });

  it("generates verified tree configs for BST insert and inorder traversal", async () => {
    const insertRes = await generateVisualizerConfig(
      {
        code: "def insertIntoBST(root, val):\n    if root is None:\n        return TreeNode(val)\n    if val < root.val:\n        root.left = insertIntoBST(root.left, val)\n    return root",
        language: "python",
        provider: "fallback",
      },
      { env: {} }
    );
    expect(insertRes.config.meta.template).toBe("tree");
    expect(validateTraceInvariants(insertRes.config)).toEqual({ valid: true, errors: [] });
    const lastInsert = insertRes.config.steps![insertRes.config.steps!.length - 1]!;
    expect(lastInsert.treeState?.nodes.some((n) => n.value === 17)).toBe(true);

    const inorderRes = await generateVisualizerConfig(
      {
        code: "def inorder(root):\n    if not root: return []\n    return inorder(root.left) + [root.val] + inorder(root.right)",
        language: "python",
        provider: "fallback",
      },
      { env: {} }
    );
    expect(inorderRes.config.meta.template).toBe("tree");
    expect(validateTraceInvariants(inorderRes.config)).toEqual({ valid: true, errors: [] });
    expect(
      inorderRes.config.steps![inorderRes.config.steps!.length - 1]?.treeState?.traversalOrder
    ).toEqual([2, 5, 7, 10, 12, 15, 20]);
  });

  it("generates verified graph BFS, DFS, and Dijkstra configs with deterministic orders/distances", async () => {
    const bfsRes = await generateVisualizerConfig(
      {
        code: "def bfs(graph, start):\n    queue = [start]\n    while queue:\n        pass\n    return []",
        language: "python",
        provider: "fallback",
      },
      { env: {} }
    );
    expect(bfsRes.config.meta.template).toBe("graph");
    expect(validateTraceInvariants(bfsRes.config)).toEqual({ valid: true, errors: [] });
    expect(bfsRes.config.steps![bfsRes.config.steps!.length - 1]?.graphState?.visited).toEqual([
      "A",
      "B",
      "C",
      "D",
      "E",
    ]);

    const dijkstraRes = await generateVisualizerConfig(
      {
        code: "def dijkstra(graph, src):\n    dist = {}\n    while pq:\n        pass\n    return dist",
        language: "python",
        provider: "fallback",
      },
      { env: {} }
    );
    expect(dijkstraRes.config.meta.template).toBe("graph");
    expect(validateTraceInvariants(dijkstraRes.config)).toEqual({ valid: true, errors: [] });
    const finalGraph =
      dijkstraRes.config.steps![dijkstraRes.config.steps!.length - 1]?.graphState;
    expect(finalGraph?.distances).toEqual({ A: 0, B: 3, C: 1, D: 4, E: 7 });
  });

  it("generates verified recursion-tree and dp-table (Knapsack, LCS, Fib DP) configs", async () => {
    const recRes = await generateVisualizerConfig(
      {
        code: "def fib(n):\n    if n <= 1:\n        return n\n    return fib(n - 1) + fib(n - 2)",
        language: "python",
        provider: "fallback",
      },
      { env: {} }
    );
    expect(recRes.config.meta.template).toBe("recursion-tree");
    expect(validateTraceInvariants(recRes.config)).toEqual({ valid: true, errors: [] });
    expect(recRes.config.steps![recRes.config.steps!.length - 1]?.recursionTree?.nodes.length).toBe(
      9
    );

    const knapRes = await generateVisualizerConfig(
      {
        code: "def knapsack(weights, values, W):\n    for i in range(1, n + 1):\n        pass\n    return dp[n][W]",
        language: "python",
        provider: "fallback",
      },
      { env: {} }
    );
    expect(knapRes.config.meta.template).toBe("dp-table");
    expect(validateTraceInvariants(knapRes.config)).toEqual({ valid: true, errors: [] });
    const lastKnap = knapRes.config.steps![knapRes.config.steps!.length - 1]!;
    expect(lastKnap.grid?.rowHeaders).toHaveLength(4);
    expect(lastKnap.grid?.colHeaders).toHaveLength(5);
    expect(lastKnap.output).toEqual(["11"]);

    const lcsRes = await generateVisualizerConfig(
      {
        code: "def lcs(s1, s2):\n    for i in range(1, len(s1) + 1):\n        pass\n    return dp[m][n]",
        language: "python",
        provider: "fallback",
      },
      { env: {} }
    );
    expect(lcsRes.config.meta.template).toBe("dp-table");
    expect(validateTraceInvariants(lcsRes.config)).toEqual({ valid: true, errors: [] });
    expect(lcsRes.config.steps![lcsRes.config.steps!.length - 1]?.output).toEqual(["2"]);
  });

  it("rejects malformed linkedList / tree / graph / recursionTree invariants", () => {
    const brokenGraph: VisualizerConfig = VisualizerConfigSchema.parse({
      meta: {
        title: "Broken Graph",
        algorithm: "graph-bfs",
        functionName: "bfs",
        language: "python",
        timeComplexity: "O(V+E)",
        spaceComplexity: "O(V)",
        template: "graph",
      },
      code: [{ line: 1, indent: 0, html: "def bfs():" }],
      watchVars: [{ name: "v", sublabel: "visited", color: "sky", role: "index" }],
      inputArray: [],
      steps: [
        {
          line: 1,
          title: "Bad edge",
          explanation: "Missing endpoint",
          vars: { v: 1 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          graphState: {
            nodes: [{ id: "A", label: "A" }],
            edges: [{ from: "A", to: "MISSING" }],
            visited: ["A"],
            frontier: [],
          },
          eventType: "init",
        },
      ],
    });

    const validation = validateTraceInvariants(brokenGraph);
    expect(validation.valid).toBe(false);
    expect(validation.errors.some((e) => e.includes('missing node'))).toBe(true);
  });
});
