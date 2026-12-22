import type {
  CodeLine,
  GraphEdgeState,
  GraphNodeState,
  GridHighlight,
  HighlightKind,
  LinkedListNode,
  RecursionTreeNode,
  Step,
  TreeNodeState,
  VisualizerConfig,
} from "../../../shared/visualizerConfig.js";

export type SupportedLanguage = "python" | "javascript";

export interface BuilderContext {
  rawCode: string;
  language: SupportedLanguage;
  code: CodeLine[];
  rawLines: string[];
  functionName: string;
  findLine: (predicate: (line: string, index: number) => boolean, fallback: number) => number;
  findLastLine: (predicate: (line: string, index: number) => boolean, fallback: number) => number;
}

export function buildLinkedListConfig(ctx: BuilderContext): VisualizerConfig {
  const lower = ctx.rawCode.toLowerCase();
  const isReverse = lower.includes("reverse") || (lower.includes("prev") && lower.includes("next"));
  const isCycle = lower.includes("cycle") || (lower.includes("slow") && lower.includes("fast"));
  const isInsert = !isReverse && !isCycle && (lower.includes("insert") || lower.includes("add"));
  const isDelete = !isReverse && !isCycle && !isInsert && (lower.includes("delete") || lower.includes("remove"));

  const loopLine = ctx.findLine((l) => /\b(while|for)\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);
  const initLine = ctx.findLine((l) => /head|prev|slow|curr/.test(l), 1);

  const steps: Step[] = [];

  if (isCycle) {
    const baseNodes = [
      { id: "n0", value: 10, nextId: "n1" },
      { id: "n1", value: 20, nextId: "n2" },
      { id: "n2", value: 30, nextId: "n3" },
      { id: "n3", value: 40, nextId: "n1" },
    ];
    const makeState = (slowId: string, fastId: string, hlMap: Record<string, HighlightKind> = {}) => ({
      headId: "n0",
      nodes: baseNodes.map((n) => ({
        ...n,
        hl: hlMap[n.id] ?? (n.id === slowId || n.id === fastId ? "current" : "default"),
      })),
      pointers: [
        { name: "slow", nodeId: slowId, color: "sky" as const },
        { name: "fast", nodeId: fastId, color: "amber" as const },
      ],
    });

    const tracePairs: Array<[string, string, number, string, "init" | "loop" | "compare" | "done"]> = [
      ["n0", "n0", initLine, "Initialize slow and fast pointers at head (10).", "init"],
      ["n1", "n2", loopLine, "Advance slow by 1 (20) and fast by 2 (30).", "loop"],
      ["n2", "n1", loopLine, "Advance slow by 1 (30) and fast by 2 around cycle back to 20.", "loop"],
      ["n3", "n3", retLine, "slow and fast meet at node 40 — cycle detected!", "done"],
    ];

    tracePairs.forEach(([sId, fId, line, explanation, ev], idx) => {
      const isMet = idx === tracePairs.length - 1;
      steps.push({
        line,
        title: isMet ? "Cycle Detected" : `Step ${idx}: Floyd's Two Pointers`,
        explanation,
        badge: isMet ? { text: "CYCLE FOUND", color: "emerald" } : { text: "TRAVERSE", color: "sky" },
        vars: {
          slow: baseNodes.find((n) => n.id === sId)?.value ?? null,
          fast: baseNodes.find((n) => n.id === fId)?.value ?? null,
        },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        linkedList: makeState(sId, fId, isMet ? { [sId]: "found" } : {}),
        ...(isMet ? { output: ["True"] } : {}),
        eventType: ev,
      });
    });

    return {
      meta: {
        title: "Linked List Cycle Detection",
        algorithm: "linked-list-cycle",
        functionName: ctx.functionName || "hasCycle",
        language: ctx.language,
        timeComplexity: "O(n)",
        spaceComplexity: "O(1)",
        template: "linked-list",
      },
      code: ctx.code,
      watchVars: [
        { name: "slow", sublabel: "1x pointer", color: "sky", role: "current" },
        { name: "fast", sublabel: "2x pointer", color: "amber", role: "running" },
      ],
      inputArray: [],
      steps,
    };
  }

  if (isReverse) {
    const vals = [10, 20, 30, 40];
    const nexts: Array<string | null> = ["n1", "n2", "n3", null];
    const visited = new Set<string>();

    const buildSnapshot = (
      prevId: string | null,
      currId: string | null,
      nextId: string | null,
      flippedId?: string
    ) => {
      const nodes: LinkedListNode[] = vals.map((v, i) => {
        const id = `n${i}`;
        let hl: HighlightKind = "default";
        if (id === flippedId) hl = "swap";
        else if (id === currId) hl = "current";
        else if (visited.has(id)) hl = "visited";
        return { id, value: v, nextId: nexts[i] ?? null, hl };
      });
      return {
        headId: prevId ?? "n0",
        nodes,
        pointers: [
          { name: "prev", nodeId: prevId, color: "emerald" as const },
          { name: "curr", nodeId: currId, color: "amber" as const },
          ...(nextId ? [{ name: "next", nodeId: nextId, color: "sky" as const }] : []),
        ],
      };
    };

    steps.push({
      line: initLine,
      title: "Initialize prev = null, curr = head",
      explanation: "Start reversal with <code>prev = null</code> and <code>curr</code> at node <code>10</code>.",
      badge: { text: "INIT", color: "slate" },
      vars: { prev: null, curr: 10 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      linkedList: buildSnapshot(null, "n0", "n1"),
      eventType: "init",
    });

    for (let i = 0; i < vals.length; i += 1) {
      const currId = `n${i}`;
      const prevId = i > 0 ? `n${i - 1}` : null;
      const savedNextId = i + 1 < vals.length ? `n${i + 1}` : null;

      nexts[i] = prevId;
      visited.add(currId);

      steps.push({
        line: loopLine,
        title: `Flip ${vals[i]}.next -> ${prevId ? vals[i - 1] : "null"}`,
        explanation: `Save <code>next = ${savedNextId ? vals[i + 1] : "null"}</code>, reverse <code>curr.next</code> to <code>${prevId ? vals[i - 1] : "null"}</code>, and advance pointers.`,
        badge: { text: `REVERSE (${vals[i]})`, color: "amber" },
        vars: { prev: prevId ? vals[i - 1]! : null, curr: vals[i]! },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        linkedList: buildSnapshot(prevId, currId, savedNextId, currId),
        eventType: "swap",
      });

      const nextPrevId = currId;
      const nextCurrId = savedNextId;
      steps.push({
        line: loopLine,
        title: `Advance prev = ${vals[i]}, curr = ${nextCurrId ? vals[i + 1] : "null"}`,
        explanation: `Move <code>prev</code> to <code>${vals[i]}</code> and <code>curr</code> to <code>${nextCurrId ? vals[i + 1] : "null"}</code>.`,
        badge: { text: "ADVANCE", color: "sky" },
        vars: { prev: vals[i]!, curr: nextCurrId ? vals[i + 1]! : null },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        linkedList: buildSnapshot(nextPrevId, nextCurrId, null),
        eventType: "loop",
      });
    }

    steps.push({
      line: retLine,
      title: "Return Reversed Head (40)",
      explanation: "Reversal complete. New head is node <code>40</code> -> <code>30</code> -> <code>20</code> -> <code>10</code>.",
      badge: { text: "DONE", color: "emerald" },
      vars: { prev: 40, curr: null },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      linkedList: {
        headId: "n3",
        nodes: [
          { id: "n3", value: 40, nextId: "n2", hl: "found" },
          { id: "n2", value: 30, nextId: "n1", hl: "visited" },
          { id: "n1", value: 20, nextId: "n0", hl: "visited" },
          { id: "n0", value: 10, nextId: null, hl: "visited" },
        ],
        pointers: [{ name: "head", nodeId: "n3", color: "emerald" }],
      },
      output: ["[40, 30, 20, 10]"],
      eventType: "done",
    });

    return {
      meta: {
        title: "Reverse Linked List Visualizer",
        algorithm: "linked-list-reverse",
        functionName: ctx.functionName || "reverseList",
        language: ctx.language,
        timeComplexity: "O(n)",
        spaceComplexity: "O(1)",
        template: "linked-list",
      },
      code: ctx.code,
      watchVars: [
        { name: "prev", sublabel: "reversed head", color: "emerald", role: "best" },
        { name: "curr", sublabel: "current node", color: "amber", role: "current" },
      ],
      inputArray: [],
      steps,
    };
  }

  if (isInsert) {
    steps.push({
      line: initLine,
      title: "Initial Linked List",
      explanation: "Start with <code>10 -> 20 -> 40</code>; insert <code>30</code> after node <code>20</code>.",
      badge: { text: "INIT", color: "slate" },
      vars: { curr: 10, val: 30 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      linkedList: {
        headId: "n0",
        nodes: [
          { id: "n0", value: 10, nextId: "n1", hl: "current" },
          { id: "n1", value: 20, nextId: "n2", hl: "default" },
          { id: "n2", value: 40, nextId: null, hl: "default" },
        ],
        pointers: [{ name: "curr", nodeId: "n0", color: "sky" }],
      },
      eventType: "init",
    });
    steps.push({
      line: loopLine,
      title: "Reach Insertion Position (20)",
      explanation: "Advance <code>curr</code> to predecessor node <code>20</code>.",
      badge: { text: "AT 20", color: "amber" },
      vars: { curr: 20, val: 30 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      linkedList: {
        headId: "n0",
        nodes: [
          { id: "n0", value: 10, nextId: "n1", hl: "visited" },
          { id: "n1", value: 20, nextId: "n2", hl: "current" },
          { id: "n2", value: 40, nextId: null, hl: "default" },
        ],
        pointers: [{ name: "curr", nodeId: "n1", color: "sky" }],
      },
      eventType: "loop",
    });
    steps.push({
      line: retLine,
      title: "Insert New Node (30)",
      explanation: "Link <code>30.next = 40</code> and <code>20.next = 30</code>.",
      badge: { text: "INSERTED", color: "emerald" },
      vars: { curr: 30, val: 30 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      linkedList: {
        headId: "n0",
        nodes: [
          { id: "n0", value: 10, nextId: "n1", hl: "visited" },
          { id: "n1", value: 20, nextId: "n_new", hl: "visited" },
          { id: "n_new", value: 30, nextId: "n2", hl: "insert" },
          { id: "n2", value: 40, nextId: null, hl: "default" },
        ],
        pointers: [{ name: "newNode", nodeId: "n_new", color: "emerald" }],
      },
      output: ["[10, 20, 30, 40]"],
      eventType: "done",
    });
  } else if (isDelete) {
    steps.push({
      line: initLine,
      title: "Initial Linked List",
      explanation: "Start at head <code>10 -> 20 -> 30 -> 40</code> to remove target node <code>30</code>.",
      badge: { text: "INIT", color: "slate" },
      vars: { curr: 10, target: 30 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      linkedList: {
        headId: "n0",
        nodes: [
          { id: "n0", value: 10, nextId: "n1", hl: "current" },
          { id: "n1", value: 20, nextId: "n2", hl: "default" },
          { id: "n2", value: 30, nextId: "n3", hl: "default" },
          { id: "n3", value: 40, nextId: null, hl: "default" },
        ],
        pointers: [{ name: "curr", nodeId: "n0", color: "sky" }],
      },
      eventType: "init",
    });
    steps.push({
      line: loopLine,
      title: "Mark Target Node (30) for Removal",
      explanation: "Stop at <code>curr = 20</code> whose <code>next</code> is target <code>30</code>.",
      badge: { text: "DELETE 30", color: "rose" },
      vars: { curr: 20, target: 30 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      linkedList: {
        headId: "n0",
        nodes: [
          { id: "n0", value: 10, nextId: "n1", hl: "visited" },
          { id: "n1", value: 20, nextId: "n2", hl: "current" },
          { id: "n2", value: 30, nextId: "n3", hl: "delete" },
          { id: "n3", value: 40, nextId: null, hl: "default" },
        ],
        pointers: [{ name: "curr", nodeId: "n1", color: "sky" }],
      },
      eventType: "compare",
    });
    steps.push({
      line: retLine,
      title: "Bypass Deleted Node",
      explanation: "Update <code>20.next = 40</code> cleanly removing <code>30</code>.",
      badge: { text: "DONE", color: "emerald" },
      vars: { curr: 20, target: 30 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      linkedList: {
        headId: "n0",
        nodes: [
          { id: "n0", value: 10, nextId: "n1", hl: "visited" },
          { id: "n1", value: 20, nextId: "n3", hl: "found" },
          { id: "n3", value: 40, nextId: null, hl: "default" },
        ],
        pointers: [{ name: "curr", nodeId: "n1", color: "emerald" }],
      },
      output: ["[10, 20, 40]"],
      eventType: "done",
    });
  } else {
    // Linked list traversal
    const vals = [10, 20, 30, 40];
    const visitedVals: number[] = [];
    for (let i = 0; i < vals.length; i += 1) {
      visitedVals.push(vals[i]!);
      steps.push({
        line: i === 0 ? initLine : loopLine,
        title: `Visit Node ${vals[i]}`,
        explanation: `Read <code>curr.val = ${vals[i]}</code> and follow <code>curr.next</code>.`,
        badge: { text: `NODE ${vals[i]}`, color: "sky" },
        vars: { curr: vals[i]!, visited: visitedVals.length },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        linkedList: {
          headId: "n0",
          nodes: vals.map((v, j) => ({
            id: `n${j}`,
            value: v,
            nextId: j + 1 < vals.length ? `n${j + 1}` : null,
            hl: j === i ? "current" : j < i ? "visited" : "default",
          })),
          pointers: [{ name: "curr", nodeId: `n${i}`, color: "amber" }],
        },
        output: visitedVals.map(String),
        eventType: i === 0 ? "init" : "loop",
      });
    }
    steps.push({
      line: retLine,
      title: "Traversal Complete",
      explanation: `Visited all <code>${vals.length}</code> nodes until <code>curr === null</code>.`,
      badge: { text: "DONE", color: "emerald" },
      vars: { curr: null, visited: vals.length },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      linkedList: {
        headId: "n0",
        nodes: vals.map((v, j) => ({
          id: `n${j}`,
          value: v,
          nextId: j + 1 < vals.length ? `n${j + 1}` : null,
          hl: "visited",
        })),
        pointers: [{ name: "curr", nodeId: null, color: "slate" }],
      },
      output: visitedVals.map(String),
      eventType: "done",
    });
  }

  return {
    meta: {
      title: isInsert
        ? "Linked List Insert Visualizer"
        : isDelete
        ? "Linked List Delete Visualizer"
        : "Linked List Traversal Visualizer",
      algorithm: isInsert
        ? "linked-list-insert"
        : isDelete
        ? "linked-list-delete"
        : "linked-list-traversal",
      functionName: ctx.functionName || "traverse",
      language: ctx.language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "linked-list",
    },
    code: ctx.code,
    watchVars: isInsert || isDelete
      ? [
          { name: "curr", sublabel: "cursor node", color: "sky", role: "current" },
          { name: isInsert ? "val" : "target", sublabel: isInsert ? "inserted" : "target", color: "emerald", role: "best" },
        ]
      : [
          { name: "curr", sublabel: "current node", color: "amber", role: "current" },
          { name: "visited", sublabel: "nodes seen", color: "emerald", role: "best" },
        ],
    inputArray: [],
    steps,
  };
}

export function buildTreeConfig(ctx: BuilderContext): VisualizerConfig {
  const lower = ctx.rawCode.toLowerCase();
  const isInorder = lower.includes("inorder");
  const isPreorder = lower.includes("preorder");
  const isPostorder = lower.includes("postorder");
  const isLevelOrder = lower.includes("levelorder") || lower.includes("level_order");
  const isBstInsert = !isInorder && !isPreorder && !isPostorder && !isLevelOrder && lower.includes("insert");

  const defLine = ctx.findLine((l) => /\b(def|function)\b/.test(l), 1);
  const cmpLine = ctx.findLine((l) => /\bif\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  // Sample BST:        10
  //                 /      \
  //                5        15
  //               / \      /  \
  //              2   7    12   20
  const baseTree: TreeNodeState[] = [
    { id: "t10", value: 10, leftId: "t5", rightId: "t15" },
    { id: "t5", value: 5, leftId: "t2", rightId: "t7" },
    { id: "t15", value: 15, leftId: "t12", rightId: "t20" },
    { id: "t2", value: 2, leftId: null, rightId: null },
    { id: "t7", value: 7, leftId: null, rightId: null },
    { id: "t12", value: 12, leftId: null, rightId: null },
    { id: "t20", value: 20, leftId: null, rightId: null },
  ];

  const steps: Step[] = [];

  if (isBstInsert) {
    const targetVal = 17;
    const withNew = (currentId: string | null, visited: Set<string>, inserted = false): TreeNodeState[] => {
      const nodes: TreeNodeState[] = baseTree.map((n) => ({
        ...n,
        rightId: inserted && n.id === "t20" ? n.rightId : n.rightId,
        leftId: inserted && n.id === "t20" ? "t17" : n.leftId,
        hl:
          n.id === currentId
            ? "current"
            : visited.has(n.id)
            ? "visited"
            : "default",
      }));
      if (inserted) {
        nodes.push({ id: "t17", value: 17, leftId: null, rightId: null, hl: "insert" });
      }
      return nodes;
    };

    const visited = new Set<string>();
    const path: Array<{ id: string; val: number; note: string }> = [
      { id: "t10", val: 10, note: "Compare 17 > 10 -> descend to right subtree (15)." },
      { id: "t15", val: 15, note: "Compare 17 > 15 -> descend to right subtree (20)." },
      { id: "t20", val: 20, note: "Compare 17 < 20 -> left child is null, insert here." },
    ];

    path.forEach((p, idx) => {
      steps.push({
        line: idx === 0 ? defLine : cmpLine,
        title: `Inspect Node ${p.val}`,
        explanation: p.note,
        badge: { text: `AT ${p.val}`, color: "sky" },
        vars: { curr: p.val, target: targetVal },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        treeState: {
          rootId: "t10",
          currentId: p.id,
          nodes: withNew(p.id, visited, false),
        },
        eventType: idx === 0 ? "init" : "compare",
      });
      visited.add(p.id);
    });

    steps.push({
      line: retLine,
      title: `Inserted BST Node ${targetVal}`,
      explanation: `Created node <code>17</code> as left child of <code>20</code> maintaining BST invariant.`,
      badge: { text: "INSERTED 17", color: "emerald" },
      vars: { curr: targetVal, target: targetVal },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      treeState: {
        rootId: "t10",
        currentId: "t17",
        nodes: withNew("t17", visited, true),
      },
      output: ["17"],
      eventType: "done",
    });

    return {
      meta: {
        title: "BST Insertion Visualizer",
        algorithm: "bst-insert",
        functionName: ctx.functionName || "insert",
        language: ctx.language,
        timeComplexity: "O(h)",
        spaceComplexity: "O(h)",
        template: "tree",
      },
      code: ctx.code,
      watchVars: [
        { name: "curr", sublabel: "current node", color: "sky", role: "current" },
        { name: "target", sublabel: "insert value", color: "emerald", role: "best" },
      ],
      inputArray: [],
      steps,
    };
  }

  if (isInorder || isPreorder || isPostorder || isLevelOrder) {
    const orderIds = isInorder
      ? ["t2", "t5", "t7", "t10", "t12", "t15", "t20"]
      : isPreorder
      ? ["t10", "t5", "t2", "t7", "t15", "t12", "t20"]
      : isPostorder
      ? ["t2", "t7", "t5", "t12", "t20", "t15", "t10"]
      : ["t10", "t5", "t15", "t2", "t7", "t12", "t20"];
    const modeLabel = isInorder
      ? "Inorder (Left -> Root -> Right)"
      : isPreorder
      ? "Preorder (Root -> Left -> Right)"
      : isPostorder
      ? "Postorder (Left -> Right -> Root)"
      : "Level-Order (BFS)";

    const visitedIds = new Set<string>();
    const orderVals: number[] = [];

    orderIds.forEach((id, idx) => {
      const nodeVal = Number(baseTree.find((n) => n.id === id)?.value ?? 0);
      orderVals.push(nodeVal);
      steps.push({
        line: idx === 0 ? defLine : cmpLine,
        title: `Visit ${nodeVal} (${idx + 1}/${orderIds.length})`,
        explanation: `${modeLabel}: emit node <code>${nodeVal}</code>.`,
        badge: { text: `VISIT ${nodeVal}`, color: "amber" },
        vars: { curr: nodeVal, count: orderVals.length },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        treeState: {
          rootId: "t10",
          currentId: id,
          traversalOrder: [...orderVals],
          nodes: baseTree.map((n) => ({
            ...n,
            hl: n.id === id ? "current" : visitedIds.has(n.id) ? "visited" : "default",
          })),
        },
        output: orderVals.map(String),
        eventType: idx === 0 ? "init" : "loop",
      });
      visitedIds.add(id);
    });

    steps.push({
      line: retLine,
      title: "Traversal Complete",
      explanation: `${modeLabel} result: <code>[${orderVals.join(", ")}]</code>.`,
      badge: { text: "SORTED", color: "emerald" },
      vars: { curr: null, count: orderVals.length },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      treeState: {
        rootId: "t10",
        currentId: null,
        traversalOrder: [...orderVals],
        nodes: baseTree.map((n) => ({ ...n, hl: isInorder ? "sorted" : "visited" })),
      },
      output: orderVals.map(String),
      eventType: "done",
    });

    return {
      meta: {
        title: `${modeLabel.split(" ")[0]} Tree Traversal`,
        algorithm: isInorder
          ? "tree-inorder"
          : isPreorder
          ? "tree-preorder"
          : isPostorder
          ? "tree-postorder"
          : "tree-level-order",
        functionName: ctx.functionName || "traverse",
        language: ctx.language,
        timeComplexity: "O(n)",
        spaceComplexity: "O(h)",
        template: "tree",
      },
      code: ctx.code,
      watchVars: [
        { name: "curr", sublabel: "visited node", color: "amber", role: "current" },
        { name: "count", sublabel: "visited count", color: "emerald", role: "best" },
      ],
      inputArray: [],
      steps,
    };
  }

  // Default: BST Search for 7
  const searchTarget = 7;
  const searchPath = [
    { id: "t10", val: 10, note: "Compare 7 < 10 -> search left subtree." },
    { id: "t5", val: 5, note: "Compare 7 > 5 -> search right subtree." },
    { id: "t7", val: 7, note: "Match! Node 7 equals target." },
  ];
  const visited = new Set<string>();
  searchPath.forEach((p, idx) => {
    const isFound = p.val === searchTarget;
    steps.push({
      line: isFound ? retLine : cmpLine,
      title: isFound ? `Found Target ${searchTarget}` : `Compare with Node ${p.val}`,
      explanation: p.note,
      badge: isFound ? { text: "FOUND 7", color: "emerald" } : { text: `CHECK ${p.val}`, color: "sky" },
      vars: { curr: p.val, target: searchTarget },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      treeState: {
        rootId: "t10",
        currentId: p.id,
        nodes: baseTree.map((n) => ({
          ...n,
          hl: n.id === p.id ? (isFound ? "found" : "current") : visited.has(n.id) ? "visited" : "default",
        })),
      },
      ...(isFound ? { output: ["7"] } : {}),
      eventType: idx === 0 ? "init" : isFound ? "done" : "compare",
    });
    visited.add(p.id);
  });

  return {
    meta: {
      title: "BST Search Visualizer",
      algorithm: "bst-search",
      functionName: ctx.functionName || "searchBST",
      language: ctx.language,
      timeComplexity: "O(h)",
      spaceComplexity: "O(h)",
      template: "tree",
    },
    code: ctx.code,
    watchVars: [
      { name: "curr", sublabel: "current node", color: "sky", role: "current" },
      { name: "target", sublabel: "search target", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

export function buildGraphConfig(ctx: BuilderContext): VisualizerConfig {
  const lower = ctx.rawCode.toLowerCase();
  const isDijkstra = lower.includes("dijkstra") || lower.includes("dist") && (lower.includes("heap") || lower.includes("pq") || lower.includes("priority"));
  const isDfs = !isDijkstra && (lower.includes("dfs") || lower.includes("depth"));

  const defLine = ctx.findLine((l) => /\b(def|function)\b/.test(l), 1);
  const loopLine = ctx.findLine((l) => /\b(while|for)\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  const baseNodes: GraphNodeState[] = [
    { id: "A", label: "A", x: 90, y: 130 },
    { id: "B", label: "B", x: 240, y: 55 },
    { id: "C", label: "C", x: 240, y: 205 },
    { id: "D", label: "D", x: 400, y: 55 },
    { id: "E", label: "E", x: 400, y: 205 },
  ];

  const steps: Step[] = [];

  if (isDijkstra) {
    const baseEdges: GraphEdgeState[] = [
      { from: "A", to: "C", weight: 1, directed: true },
      { from: "A", to: "B", weight: 4, directed: true },
      { from: "C", to: "B", weight: 2, directed: true },
      { from: "B", to: "D", weight: 1, directed: true },
      { from: "C", to: "D", weight: 5, directed: true },
      { from: "D", to: "E", weight: 3, directed: true },
    ];

    const snapshots: Array<{
      title: string;
      explanation: string;
      currentId: string | null;
      visited: string[];
      frontier: string[];
      distances: Record<string, number | string>;
      activeEdge?: [string, string];
      pathEdges?: Array<[string, string]>;
      curDist: number;
      line: number;
      ev: Step["eventType"];
    }> = [
      {
        title: "Initialize Distances",
        explanation: "Set <code>dist[A] = 0</code> and all other nodes to <code>∞</code>; push <code>(0, A)</code> to min-heap.",
        currentId: "A",
        visited: [],
        frontier: ["A"],
        distances: { A: 0, B: "∞", C: "∞", D: "∞", E: "∞" },
        curDist: 0,
        line: defLine,
        ev: "init",
      },
      {
        title: "Relax Edges from A (dist = 0)",
        explanation: "Pop <code>A</code>. Relax <code>A->C (1)</code> and <code>A->B (4)</code>.",
        currentId: "A",
        visited: ["A"],
        frontier: ["C", "B"],
        distances: { A: 0, B: 4, C: 1, D: "∞", E: "∞" },
        activeEdge: ["A", "C"],
        curDist: 0,
        line: loopLine,
        ev: "loop",
      },
      {
        title: "Relax Edges from C (dist = 1)",
        explanation: "Pop minimum <code>C</code>. Relax <code>C->B</code>: <code>1 + 2 = 3 &lt; 4</code> improves <code>dist[B]</code> to <code>3</code>; update <code>dist[D] = 6</code>.",
        currentId: "C",
        visited: ["A", "C"],
        frontier: ["B", "D"],
        distances: { A: 0, B: 3, C: 1, D: 6, E: "∞" },
        activeEdge: ["C", "B"],
        curDist: 1,
        line: loopLine,
        ev: "add",
      },
      {
        title: "Relax Edges from B (dist = 3)",
        explanation: "Pop <code>B</code>. Relax <code>B->D</code>: <code>3 + 1 = 4 &lt; 6</code> improves <code>dist[D]</code> to <code>4</code>.",
        currentId: "B",
        visited: ["A", "C", "B"],
        frontier: ["D"],
        distances: { A: 0, B: 3, C: 1, D: 4, E: "∞" },
        activeEdge: ["B", "D"],
        curDist: 3,
        line: loopLine,
        ev: "add",
      },
      {
        title: "Relax Edges from D (dist = 4)",
        explanation: "Pop <code>D</code>. Relax <code>D->E</code>: <code>4 + 3 = 7</code>.",
        currentId: "D",
        visited: ["A", "C", "B", "D"],
        frontier: ["E"],
        distances: { A: 0, B: 3, C: 1, D: 4, E: 7 },
        activeEdge: ["D", "E"],
        curDist: 4,
        line: loopLine,
        ev: "loop",
      },
      {
        title: "Shortest Paths Settled",
        explanation: "Shortest path <code>A -> C -> B -> D -> E</code> has total distance <code>7</code>.",
        currentId: "E",
        visited: ["A", "C", "B", "D", "E"],
        frontier: [],
        distances: { A: 0, B: 3, C: 1, D: 4, E: 7 },
        pathEdges: [
          ["A", "C"],
          ["C", "B"],
          ["B", "D"],
          ["D", "E"],
        ],
        curDist: 7,
        line: retLine,
        ev: "done",
      },
    ];

    for (const snap of snapshots) {
      const pathSet = new Set((snap.pathEdges ?? []).map(([u, v]) => `${u}->${v}`));
      const nodes: GraphNodeState[] = baseNodes.map((n) => ({
        ...n,
        hl:
          n.id === snap.currentId
            ? snap.ev === "done"
              ? "found"
              : "current"
            : snap.visited.includes(n.id)
            ? "visited"
            : snap.frontier.includes(n.id)
            ? "frontier"
            : "default",
      }));
      const edges: GraphEdgeState[] = baseEdges.map((e) => {
        const key = `${e.from}->${e.to}`;
        const isActive = snap.activeEdge && snap.activeEdge[0] === e.from && snap.activeEdge[1] === e.to;
        return {
          ...e,
          hl: pathSet.has(key) ? "path" : isActive ? "current" : "default",
        };
      });
      steps.push({
        line: snap.line,
        title: snap.title,
        explanation: snap.explanation,
        badge: { text: `DIST = ${snap.curDist}`, color: snap.ev === "done" ? "emerald" : "sky" },
        vars: {
          visitedCount: snap.visited.length,
          currentDist: snap.curDist,
        },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        graphState: {
          nodes,
          edges,
          visited: snap.visited,
          frontier: snap.frontier,
          currentId: snap.currentId,
          distances: snap.distances,
        },
        ...(snap.ev === "done" ? { output: ["dist[E]=7"] } : {}),
        eventType: snap.ev,
      });
    }

    return {
      meta: {
        title: "Dijkstra Shortest Path Visualizer",
        algorithm: "graph-dijkstra",
        functionName: ctx.functionName || "dijkstra",
        language: ctx.language,
        timeComplexity: "O((V+E) log V)",
        spaceComplexity: "O(V)",
        template: "graph",
      },
      code: ctx.code,
      watchVars: [
        { name: "visitedCount", sublabel: "settled nodes", color: "emerald", role: "best" },
        { name: "currentDist", sublabel: "active distance", color: "sky", role: "current" },
      ],
      inputArray: [],
      steps,
    };
  }

  const unweightedEdges: GraphEdgeState[] = [
    { from: "A", to: "B", directed: false },
    { from: "A", to: "C", directed: false },
    { from: "B", to: "D", directed: false },
    { from: "C", to: "E", directed: false },
    { from: "D", to: "E", directed: false },
  ];

  const order = isDfs ? ["A", "B", "D", "E", "C"] : ["A", "B", "C", "D", "E"];
  const frontiers: Record<string, string[]> = isDfs
    ? {
        A: ["C", "B"],
        B: ["C", "D"],
        D: ["C", "E"],
        E: ["C"],
        C: [],
      }
    : {
        A: ["B", "C"],
        B: ["C", "D"],
        C: ["D", "E"],
        D: ["E"],
        E: [],
      };
  const visitedAcc: string[] = [];

  order.forEach((nodeId, idx) => {
    visitedAcc.push(nodeId);
    const frontier = frontiers[nodeId] ?? [];
    steps.push({
      line: idx === 0 ? defLine : loopLine,
      title: `${isDfs ? "DFS" : "BFS"} Visit ${nodeId}`,
      explanation: `${isDfs ? "Pop stack and visit" : "Dequeue and visit"} vertex <code>${nodeId}</code>. Frontier: [${frontier.join(", ")}].`,
      badge: { text: `VISIT ${nodeId}`, color: "amber" },
      vars: { visitedCount: visitedAcc.length, frontierSize: frontier.length },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      ...(isDfs ? { stack: frontier.map((f) => `dfs(${f})`) } : {}),
      graphState: {
        nodes: baseNodes.map((n) => ({
          ...n,
          hl:
            n.id === nodeId
              ? "current"
              : visitedAcc.includes(n.id)
              ? "visited"
              : frontier.includes(n.id)
              ? "frontier"
              : "default",
        })),
        edges: unweightedEdges.map((e) => ({
          ...e,
          hl:
            visitedAcc.includes(e.from) && visitedAcc.includes(e.to)
              ? "visited"
              : e.from === nodeId || e.to === nodeId
              ? "compare"
              : "default",
        })),
        visited: [...visitedAcc],
        frontier: [...frontier],
        currentId: nodeId,
      },
      output: [...visitedAcc],
      eventType: idx === 0 ? "init" : "loop",
    });
  });

  steps.push({
    line: retLine,
    title: `${isDfs ? "DFS" : "BFS"} Traversal Complete`,
    explanation: `Visited all reachable vertices in order <code>[${order.join(" -> ")}]</code>.`,
    badge: { text: "DONE", color: "emerald" },
    vars: { visitedCount: order.length, frontierSize: 0 },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    graphState: {
      nodes: baseNodes.map((n) => ({ ...n, hl: "visited" })),
      edges: unweightedEdges.map((e) => ({ ...e, hl: "visited" })),
      visited: [...order],
      frontier: [],
      currentId: null,
    },
    output: [...order],
    eventType: "done",
  });

  return {
    meta: {
      title: isDfs ? "Graph DFS Visualizer" : "Graph BFS Visualizer",
      algorithm: isDfs ? "graph-dfs-traversal" : "graph-bfs-traversal",
      functionName: ctx.functionName || (isDfs ? "dfs" : "bfs"),
      language: ctx.language,
      timeComplexity: "O(V + E)",
      spaceComplexity: "O(V)",
      template: "graph",
    },
    code: ctx.code,
    watchVars: [
      { name: "visitedCount", sublabel: "visited nodes", color: "emerald", role: "best" },
      { name: "frontierSize", sublabel: isDfs ? "stack size" : "queue size", color: "sky", role: "current" },
    ],
    inputArray: [],
    steps,
  };
}

export function buildRecursionTreeConfig(ctx: BuilderContext): VisualizerConfig {
  const isFactorial = ctx.rawCode.toLowerCase().includes("fact");
  const defLine = ctx.findLine((l) => /\b(def|function)\b/.test(l), 1);
  const baseLine = ctx.findLine((l) => /\bif\b/.test(l), Math.min(defLine + 1, ctx.code.length));
  const recLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  const treeNodes = new Map<string, RecursionTreeNode>();
  const stack: string[] = [];
  const steps: Step[] = [];
  let seq = 0;

  const snapshotTree = (): RecursionTreeNode[] =>
    Array.from(treeNodes.values()).map((n) => ({ ...n }));

  if (isFactorial) {
    const fn = ctx.functionName || "factorial";
    const evalFact = (n: number, parentId: string | null): number => {
      const id = `c${++seq}`;
      const baseLabel = `${fn}(${n})`;
      treeNodes.set(id, { id, parentId, label: baseLabel, status: "active" });
      stack.push(baseLabel);
      steps.push({
        line: defLine,
        title: `Call ${baseLabel}`,
        explanation: `Push call <code>${baseLabel}</code> onto the recursion tree.`,
        badge: { text: `CALL (${n})`, color: "sky" },
        vars: { n, res: null },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        recursionTree: { nodes: snapshotTree() },
        eventType: steps.length === 0 ? "init" : "add",
      });
      if (n <= 1) {
        treeNodes.set(id, { id, parentId, label: `${baseLabel} = 1`, status: "returned" });
        steps.push({
          line: baseLine,
          title: `Base Case ${baseLabel} = 1`,
          explanation: `Base case reached; return <code>1</code>.`,
          badge: { text: "BASE = 1", color: "emerald" },
          vars: { n, res: 1 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: [...stack],
          recursionTree: { nodes: snapshotTree() },
          eventType: "check-true",
        });
        stack.pop();
        return 1;
      }
      const sub = evalFact(n - 1, id);
      const val = n * sub;
      treeNodes.set(id, { id, parentId, label: `${baseLabel} = ${val}`, status: "returned" });
      steps.push({
        line: recLine,
        title: `Return ${baseLabel} = ${val}`,
        explanation: `Compute <code>${n} * ${sub} = ${val}</code>.`,
        badge: { text: `RET ${val}`, color: "indigo" },
        vars: { n, res: val },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        recursionTree: { nodes: snapshotTree() },
        eventType: n === 4 ? "done" : "loop",
      });
      stack.pop();
      return val;
    };
    const finalVal = evalFact(4, null);
    steps[steps.length - 1]!.output = [String(finalVal)];
  } else {
    const fn = ctx.functionName || "fib";
    const evalFib = (n: number, parentId: string | null): number => {
      const id = `c${++seq}`;
      const baseLabel = `${fn}(${n})`;
      treeNodes.set(id, { id, parentId, label: baseLabel, status: "active" });
      stack.push(baseLabel);
      steps.push({
        line: defLine,
        title: `Call ${baseLabel}`,
        explanation: `Branch recursive call <code>${baseLabel}</code>.`,
        badge: { text: `CALL (${n})`, color: "sky" },
        vars: { n, res: null },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        recursionTree: { nodes: snapshotTree() },
        eventType: steps.length === 0 ? "init" : "add",
      });
      if (n <= 1) {
        treeNodes.set(id, { id, parentId, label: `${baseLabel} = ${n}`, status: "returned" });
        steps.push({
          line: baseLine,
          title: `Base Case ${baseLabel} = ${n}`,
          explanation: `Return base value <code>${n}</code>.`,
          badge: { text: `BASE = ${n}`, color: "emerald" },
          vars: { n, res: n },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: [...stack],
          recursionTree: { nodes: snapshotTree() },
          eventType: "check-true",
        });
        stack.pop();
        return n;
      }
      const left = evalFib(n - 1, id);
      const right = evalFib(n - 2, id);
      const val = left + right;
      treeNodes.set(id, { id, parentId, label: `${baseLabel} = ${val}`, status: "returned" });
      steps.push({
        line: recLine,
        title: `Return ${baseLabel} = ${val}`,
        explanation: `Combine <code>${left} + ${right} = ${val}</code>.`,
        badge: { text: `RET ${val}`, color: "indigo" },
        vars: { n, res: val },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        recursionTree: { nodes: snapshotTree() },
        eventType: n === 4 ? "done" : "loop",
      });
      stack.pop();
      return val;
    };
    const finalVal = evalFib(4, null);
    steps[steps.length - 1]!.output = [String(finalVal)];
  }

  return {
    meta: {
      title: isFactorial ? "Factorial Recursion Tree" : "Fibonacci Recursion Tree",
      algorithm: isFactorial ? "factorial-recursion" : "fibonacci-recursion",
      functionName: ctx.functionName || (isFactorial ? "factorial" : "fib"),
      language: ctx.language,
      timeComplexity: isFactorial ? "O(n)" : "O(2ⁿ)",
      spaceComplexity: "O(n)",
      template: "recursion-tree",
    },
    code: ctx.code,
    watchVars: [
      { name: "n", sublabel: "argument", color: "sky", role: "index" },
      { name: "res", sublabel: "return value", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

export function buildDpTableConfig(ctx: BuilderContext): VisualizerConfig {
  const lower = ctx.rawCode.toLowerCase();
  const isKnapsack = lower.includes("knapsack") || (lower.includes("weights") && lower.includes("values"));
  const isLcs = lower.includes("lcs") || lower.includes("longestcommonsubsequence") || lower.includes("longest_common");
  const isFibTab = !isKnapsack && !isLcs && (lower.includes("fib") || lower.includes("climb"));

  const loopLine = ctx.findLine((l) => /\b(for|while)\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  const steps: Step[] = [];

  if (isKnapsack) {
    // 0/1 Knapsack: items (w,v) = [(1,1), (2,6), (3,10)], capacity W = 4
    const weights = [1, 2, 3];
    const values = [1, 6, 10];
    const cap = 4;
    const rows = weights.length + 1;
    const cols = cap + 1;
    const dp: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
    const rowHeaders = ["0 items", "w=1,v=1", "w=2,v=6", "w=3,v=10"];
    const colHeaders = ["W=0", "W=1", "W=2", "W=3", "W=4"];
    const snap = (m: number[][]) => m.map((r) => r.map((v) => String(v)));

    steps.push({
      line: 1,
      title: "Initialize 0/1 Knapsack DP Table",
      explanation: "Initialize <code>4×5</code> DP table with <code>0</code> along base row and capacity <code>0</code>.",
      badge: { text: "INIT 4×5", color: "slate" },
      vars: { i: 0, w: 0, val: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: { rows, cols, cells: snap(dp), rowHeaders, colHeaders, label: "0/1 Knapsack DP" },
      eventType: "init",
    });

    for (let i = 1; i <= weights.length; i += 1) {
      const wt = weights[i - 1]!;
      const val = values[i - 1]!;
      for (let w = 1; w <= cap; w += 1) {
        const hl: Record<string, GridHighlight> = { [`${i},${w}`]: "current", [`${i - 1},${w}`]: "prev" };
        if (wt <= w) {
          const take = val + dp[i - 1]![w - wt]!;
          const skip = dp[i - 1]![w]!;
          dp[i]![w] = Math.max(skip, take);
          hl[`${i - 1},${w - wt}`] = "dependency";
        } else {
          dp[i]![w] = dp[i - 1]![w]!;
        }
        steps.push({
          line: loopLine,
          title: `dp[${i}][${w}] = ${dp[i]![w]}`,
          explanation: wt <= w
            ? `Item ${i} (w=${wt}, v=${val}) fits: <code>max(skip=${dp[i - 1]![w]}, take=${val + dp[i - 1]![w - wt]}) = ${dp[i]![w]}</code>.`
            : `Item ${i} (w=${wt}) > capacity <code>${w}</code>; carry <code>dp[${i - 1}][${w}] = ${dp[i]![w]}</code>.`,
          badge: { text: `dp[${i}][${w}] = ${dp[i]![w]}`, color: "amber" },
          vars: { i, w, val: dp[i]![w]! },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          grid: { rows, cols, cells: snap(dp), hl, rowHeaders, colHeaders, label: "0/1 Knapsack DP" },
          eventType: "loop",
        });
      }
    }

    steps.push({
      line: retLine,
      title: `Optimal Value = ${dp[3]![4]}`,
      explanation: `Maximum knapsack value at capacity <code>4</code> is <code>dp[3][4] = ${dp[3]![4]}</code> (items w=1,w=3 -> v=11 or... w=1+w=3=11).`,
      badge: { text: `BEST = ${dp[3]![4]}`, color: "emerald" },
      vars: { i: 3, w: 4, val: dp[3]![4]! },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows,
        cols,
        cells: snap(dp),
        hl: { "3,4": "result" },
        rowHeaders,
        colHeaders,
        label: "0/1 Knapsack DP",
      },
      output: [String(dp[3]![4]!)],
      eventType: "done",
    });

    return {
      meta: {
        title: "0/1 Knapsack DP Table",
        algorithm: "knapsack-dp",
        functionName: ctx.functionName || "knapsack",
        language: ctx.language,
        timeComplexity: "O(n·W)",
        spaceComplexity: "O(n·W)",
        template: "dp-table",
      },
      code: ctx.code,
      watchVars: [
        { name: "i", sublabel: "item row", color: "sky", role: "index" },
        { name: "w", sublabel: "capacity", color: "amber", role: "current" },
        { name: "val", sublabel: "best value", color: "emerald", role: "best" },
      ],
      inputArray: [],
      steps,
    };
  }

  if (isLcs) {
    // LCS of "ABC" and "AC"
    const s1 = "ABC";
    const s2 = "AC";
    const rows = s1.length + 1;
    const cols = s2.length + 1;
    const dp: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
    const rowHeaders = ["∅", "A", "B", "C"];
    const colHeaders = ["∅", "A", "C"];
    const snap = (m: number[][]) => m.map((r) => r.map((v) => String(v)));

    steps.push({
      line: 1,
      title: "Initialize LCS Table",
      explanation: `Compare <code>"${s1}"</code> vs <code>"${s2}"</code> in a <code>4×3</code> DP table.`,
      badge: { text: "INIT 4×3", color: "slate" },
      vars: { i: 0, j: 0, val: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: { rows, cols, cells: snap(dp), rowHeaders, colHeaders, label: `LCS("${s1}", "${s2}")` },
      eventType: "init",
    });

    for (let i = 1; i <= s1.length; i += 1) {
      for (let j = 1; j <= s2.length; j += 1) {
        const match = s1[i - 1] === s2[j - 1];
        const hl: Record<string, GridHighlight> = { [`${i},${j}`]: "current" };
        if (match) {
          dp[i]![j] = dp[i - 1]![j - 1]! + 1;
          hl[`${i - 1},${j - 1}`] = "dependency";
        } else {
          dp[i]![j] = Math.max(dp[i - 1]![j]!, dp[i]![j - 1]!);
          hl[`${i - 1},${j}`] = "prev";
          hl[`${i},${j - 1}`] = "prev";
        }
        steps.push({
          line: loopLine,
          title: `dp[${i}][${j}] = ${dp[i]![j]} (${s1[i - 1]} vs ${s2[j - 1]})`,
          explanation: match
            ? `Match <code>'${s1[i - 1]}' === '${s2[j - 1]}'</code>: <code>dp[${i - 1}][${j - 1}] + 1 = ${dp[i]![j]}</code>.`
            : `Mismatch: <code>max(top=${dp[i - 1]![j]}, left=${dp[i]![j - 1]}) = ${dp[i]![j]}</code>.`,
          badge: { text: match ? "MATCH +1" : "MAX", color: match ? "emerald" : "sky" },
          vars: { i, j, val: dp[i]![j]! },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          grid: { rows, cols, cells: snap(dp), hl, rowHeaders, colHeaders, label: `LCS("${s1}", "${s2}")` },
          eventType: "loop",
        });
      }
    }

    steps.push({
      line: retLine,
      title: `LCS Length = ${dp[3]![2]}`,
      explanation: `Longest common subsequence length is <code>${dp[3]![2]}</code> ("AC").`,
      badge: { text: `LCS = ${dp[3]![2]}`, color: "emerald" },
      vars: { i: 3, j: 2, val: dp[3]![2]! },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows,
        cols,
        cells: snap(dp),
        hl: { "3,2": "result" },
        rowHeaders,
        colHeaders,
        label: `LCS("${s1}", "${s2}")`,
      },
      output: [String(dp[3]![2]!)],
      eventType: "done",
    });

    return {
      meta: {
        title: "LCS DP Table Visualizer",
        algorithm: "lcs-dp",
        functionName: ctx.functionName || "lcs",
        language: ctx.language,
        timeComplexity: "O(m·n)",
        spaceComplexity: "O(m·n)",
        template: "dp-table",
      },
      code: ctx.code,
      watchVars: [
        { name: "i", sublabel: "s1 index", color: "sky", role: "index" },
        { name: "j", sublabel: "s2 index", color: "amber", role: "current" },
        { name: "val", sublabel: "LCS length", color: "emerald", role: "best" },
      ],
      inputArray: [],
      steps,
    };
  }

  // Fibonacci tabulation (1 x 7 DP row)
  if (isFibTab) {
    const n = 6;
    const cols = n + 1;
    const dp: number[] = Array(cols).fill(0);
    dp[0] = 0;
    dp[1] = 1;
    const colHeaders = Array.from({ length: cols }, (_, idx) => `dp[${idx}]`);
    const snap = () => [dp.map((v, idx) => (idx <= 1 || v > 0 ? String(v) : null))];

    steps.push({
      line: 1,
      title: "Initialize Base Cases dp[0]=0, dp[1]=1",
      explanation: "Seed 1D Fibonacci DP table with <code>dp[0] = 0</code> and <code>dp[1] = 1</code>.",
      badge: { text: "BASE", color: "slate" },
      vars: { i: 1, val: 1 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows: 1,
        cols,
        cells: snap(),
        hl: { "0,0": "prev", "0,1": "prev" },
        rowHeaders: ["fib(i)"],
        colHeaders,
        label: "Fibonacci Tabulation",
      },
      eventType: "init",
    });

    for (let i = 2; i <= n; i += 1) {
      dp[i] = dp[i - 1]! + dp[i - 2]!;
      steps.push({
        line: loopLine,
        title: `dp[${i}] = dp[${i - 1}] + dp[${i - 2}] = ${dp[i]}`,
        explanation: `Add dependencies <code>${dp[i - 1]} + ${dp[i - 2]} = ${dp[i]}</code>.`,
        badge: { text: `dp[${i}] = ${dp[i]}`, color: "amber" },
        vars: { i, val: dp[i]! },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        grid: {
          rows: 1,
          cols,
          cells: snap(),
          hl: {
            [`0,${i}`]: "current",
            [`0,${i - 1}`]: "prev",
            [`0,${i - 2}`]: "dependency",
          },
          rowHeaders: ["fib(i)"],
          colHeaders,
          label: "Fibonacci Tabulation",
        },
        eventType: "loop",
      });
    }

    steps.push({
      line: retLine,
      title: `fib(${n}) = ${dp[n]}`,
      explanation: `Bottom-up tabulation completed: <code>dp[${n}] = ${dp[n]}</code>.`,
      badge: { text: `DONE = ${dp[n]}`, color: "emerald" },
      vars: { i: n, val: dp[n]! },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows: 1,
        cols,
        cells: snap(),
        hl: { [`0,${n}`]: "result" },
        rowHeaders: ["fib(i)"],
        colHeaders,
        label: "Fibonacci Tabulation",
      },
      output: [String(dp[n]!)],
      eventType: "done",
    });

    return {
      meta: {
        title: "Fibonacci DP Table Visualizer",
        algorithm: "fibonacci-dp-table",
        functionName: ctx.functionName || "fibDP",
        language: ctx.language,
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        template: "dp-table",
      },
      code: ctx.code,
      watchVars: [
        { name: "i", sublabel: "index", color: "sky", role: "index" },
        { name: "val", sublabel: "dp[i]", color: "emerald", role: "best" },
      ],
      inputArray: [],
      steps,
    };
  }

  // Fallback 2D Prefix Sum DP table with headers
  const mat = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
  ];
  const dp = mat.map((r) => [...r]);
  const toCells = (m: number[][]): (string | null)[][] => m.map((r) => r.map(String));
  const rowHeaders = ["r0", "r1", "r2"];
  const colHeaders = ["c0", "c1", "c2"];

  steps.push({
    line: 1,
    title: "Initialize 2D Prefix Sum DP Table",
    explanation: "Start with <code>3×3</code> input matrix before computing cumulative sums.",
    badge: { text: "INIT 3×3", color: "slate" },
    vars: { r: 0, c: 0, val: mat[0]![0]! },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    grid: { rows: 3, cols: 3, cells: toCells(dp), rowHeaders, colHeaders, label: "2D Prefix Sum DP" },
    eventType: "init",
  });

  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      const up = r > 0 ? dp[r - 1]![c]! : 0;
      const left = c > 0 ? dp[r]![c - 1]! : 0;
      const diag = r > 0 && c > 0 ? dp[r - 1]![c - 1]! : 0;
      dp[r]![c] = mat[r]![c]! + up + left - diag;
      const hl: Record<string, GridHighlight> = { [`${r},${c}`]: "current" };
      if (r > 0) hl[`${r - 1},${c}`] = "prev";
      if (c > 0) hl[`${r},${c - 1}`] = "prev";
      if (r > 0 && c > 0) hl[`${r - 1},${c - 1}`] = "dependency";
      steps.push({
        line: loopLine,
        title: `dp[${r}][${c}] = ${dp[r]![c]}`,
        explanation: `Compute <code>dp[${r}][${c}] = ${dp[r]![c]}</code> using top, left, and diagonal neighbors.`,
        badge: { text: `(${r},${c})=${dp[r]![c]}`, color: "sky" },
        vars: { r, c, val: dp[r]![c]! },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        grid: { rows: 3, cols: 3, cells: toCells(dp), hl, rowHeaders, colHeaders, label: "2D Prefix Sum DP" },
        eventType: "loop",
      });
    }
  }

  steps.push({
    line: retLine,
    title: `2D Prefix Sum = ${dp[2]![2]}`,
    explanation: `Total 3×3 matrix prefix sum at bottom-right cell is <code>${dp[2]![2]}</code>.`,
    badge: { text: "DONE", color: "emerald" },
    vars: { r: 2, c: 2, val: dp[2]![2]! },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    grid: {
      rows: 3,
      cols: 3,
      cells: toCells(dp),
      hl: { "2,2": "result" },
      rowHeaders,
      colHeaders,
      label: "2D Prefix Sum DP",
    },
    output: [String(dp[2]![2]!)],
    eventType: "done",
  });

  return {
    meta: {
      title: "2D Prefix Sum Visualizer",
      algorithm: "grid-prefix-sum-dp",
      functionName: ctx.functionName || "prefixSum2D",
      language: ctx.language,
      timeComplexity: "O(r·c)",
      spaceComplexity: "O(r·c)",
      template: "dp-table",
    },
    code: ctx.code,
    watchVars: [
      { name: "r", sublabel: "row", color: "sky", role: "index" },
      { name: "c", sublabel: "col", color: "amber", role: "current" },
      { name: "val", sublabel: "cell value", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

export function buildMergeSortConfig(
  ctx: BuilderContext,
  arrInput: number[] = [8, 3, 5, 2, 7, 1]
): VisualizerConfig {
  const arr = [...arrInput];
  const n = arr.length;
  const defLine = ctx.findLine((l) => /\b(def|function)\b/.test(l), 1);
  const cmpLine = ctx.findLine((l) => /\bwhile\b|\bif\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  const steps: Step[] = [
    {
      line: defLine,
      title: "Initialize Merge Sort",
      explanation: `Split and merge <code>[${arr.join(", ")}]</code> recursively.`,
      badge: { text: "INIT", color: "slate" },
      vars: { left: 0, right: n - 1, mid: Math.floor((n - 1) / 2) },
      currentIndex: null,
      activeRange: [0, n - 1],
      bestRange: null,
      array: [...arr],
      eventType: "init",
    },
  ];

  const mergeSortRec = (l: number, r: number) => {
    if (l >= r) return;
    const m = Math.floor((l + r) / 2);
    steps.push({
      line: defLine,
      title: `Split Range [${l}..${r}] at mid=${m}`,
      explanation: `Divide subarray <code>[${l}..${r}]</code> into <code>[${l}..${m}]</code> and <code>[${m + 1}..${r}]</code>.`,
      badge: { text: `SPLIT [${l},${r}]`, color: "sky" },
      vars: { left: l, right: r, mid: m },
      currentIndex: m,
      activeRange: [l, r],
      bestRange: null,
      array: [...arr],
      eventType: "loop",
    });

    mergeSortRec(l, m);
    mergeSortRec(m + 1, r);

    const leftSlice = arr.slice(l, m + 1);
    const rightSlice = arr.slice(m + 1, r + 1);
    let i = 0;
    let j = 0;
    let k = l;
    while (i < leftSlice.length && j < rightSlice.length) {
      if (leftSlice[i]! <= rightSlice[j]!) {
        arr[k++] = leftSlice[i++]!;
      } else {
        arr[k++] = rightSlice[j++]!;
      }
    }
    while (i < leftSlice.length) arr[k++] = leftSlice[i++]!;
    while (j < rightSlice.length) arr[k++] = rightSlice[j++]!;

    const hl: Record<string, HighlightKind> = {};
    for (let idx = l; idx <= r; idx += 1) {
      hl[String(idx)] = idx === l || idx === r ? "compare" : "sorted";
    }
    steps.push({
      line: cmpLine,
      title: `Merged [${l}..${r}]`,
      explanation: `Merge sorted halves into <code>[${arr.slice(l, r + 1).join(", ")}]</code>.`,
      badge: { text: `MERGE [${l},${r}]`, color: "amber" },
      vars: { left: l, right: r, mid: m },
      currentIndex: l,
      activeRange: [l, r],
      bestRange: null,
      sortedRange: [l, r],
      hl,
      array: [...arr],
      eventType: "add",
    });
  };

  mergeSortRec(0, n - 1);

  const doneHl: Record<string, HighlightKind> = {};
  for (let idx = 0; idx < n; idx += 1) doneHl[String(idx)] = "sorted";
  steps.push({
    line: retLine,
    title: "Merge Sort Complete",
    explanation: `All subarrays merged into sorted order: <code>[${arr.join(", ")}]</code>.`,
    badge: { text: "SORTED", color: "emerald" },
    vars: { left: 0, right: n - 1, mid: Math.floor((n - 1) / 2) },
    currentIndex: null,
    activeRange: null,
    bestRange: [0, n - 1],
    sortedRange: [0, n - 1],
    hl: doneHl,
    array: [...arr],
    output: [`[${arr.join(", ")}]`],
    eventType: "done",
  });

  return {
    meta: {
      title: "Merge Sort Visualizer",
      algorithm: "merge-sort",
      functionName: ctx.functionName || "mergeSort",
      language: ctx.language,
      timeComplexity: "O(n log n)",
      spaceComplexity: "O(n)",
      template: "sort",
    },
    code: ctx.code,
    watchVars: [
      { name: "left", sublabel: "start idx", color: "sky", role: "index" },
      { name: "mid", sublabel: "split point", color: "amber", role: "current" },
      { name: "right", sublabel: "end idx", color: "emerald", role: "best" },
    ],
    inputArray: arrInput,
    steps,
  };
}

export function buildQuickSortConfig(
  ctx: BuilderContext,
  arrInput: number[] = [7, 2, 9, 4, 1, 5]
): VisualizerConfig {
  const arr = [...arrInput];
  const n = arr.length;
  const defLine = ctx.findLine((l) => /\b(def|function)\b/.test(l), 1);
  const swapLine = ctx.findLine((l) => /\bswap\b|,\s*arr\[|\btmp\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  const steps: Step[] = [
    {
      line: defLine,
      title: "Initialize Quick Sort",
      explanation: `Partition <code>[${arr.join(", ")}]</code> around end pivots.`,
      badge: { text: "INIT", color: "slate" },
      vars: { pivot: arr[n - 1]!, i: -1, j: 0 },
      currentIndex: n - 1,
      activeRange: [0, n - 1],
      bestRange: null,
      array: [...arr],
      eventType: "init",
    },
  ];

  const qsort = (lo: number, hi: number) => {
    if (lo >= hi) return;
    const pivot = arr[hi]!;
    let i = lo - 1;

    for (let j = lo; j < hi; j += 1) {
      steps.push({
        line: defLine,
        title: `Compare arr[${j}]=${arr[j]} <= pivot (${pivot})`,
        explanation: `Test if <code>${arr[j]} &le; ${pivot}</code> inside range <code>[${lo}..${hi}]</code>.`,
        badge: { text: `PIVOT ${pivot}`, color: "amber" },
        vars: { pivot, i, j },
        currentIndex: j,
        activeRange: [j, hi],
        bestRange: null,
        hl: { [String(j)]: "compare", [String(hi)]: "current" },
        array: [...arr],
        eventType: "compare",
      });

      if (arr[j]! <= pivot) {
        i += 1;
        if (i !== j) {
          const tmp = arr[i]!;
          arr[i] = arr[j]!;
          arr[j] = tmp;
          steps.push({
            line: swapLine,
            title: `Swap [${i}] and [${j}]`,
            explanation: `Move <code>${arr[i]}</code> into the left partition at index <code>${i}</code>.`,
            badge: { text: `SWAP (${i},${j})`, color: "rose" },
            vars: { pivot, i, j },
            currentIndex: i,
            activeRange: [lo, hi],
            bestRange: null,
            swapPair: [i, j],
            array: [...arr],
            eventType: "swap",
          });
        }
      }
    }

    const pIdx = i + 1;
    if (pIdx !== hi) {
      const tmp = arr[pIdx]!;
      arr[pIdx] = arr[hi]!;
      arr[hi] = tmp;
      steps.push({
        line: swapLine,
        title: `Place Pivot ${pivot} at [${pIdx}]`,
        explanation: `Swap pivot <code>${pivot}</code> into final position <code>[${pIdx}]</code>.`,
        badge: { text: `PIVOT @ ${pIdx}`, color: "emerald" },
        vars: { pivot, i: pIdx, j: hi },
        currentIndex: pIdx,
        activeRange: [lo, hi],
        bestRange: [pIdx, pIdx],
        swapPair: [pIdx, hi],
        array: [...arr],
        eventType: "swap",
      });
    }

    qsort(lo, pIdx - 1);
    qsort(pIdx + 1, hi);
  };

  qsort(0, n - 1);

  const doneHl: Record<string, HighlightKind> = {};
  for (let idx = 0; idx < n; idx += 1) doneHl[String(idx)] = "sorted";
  steps.push({
    line: retLine,
    title: "Quick Sort Complete",
    explanation: `All partitions resolved: <code>[${arr.join(", ")}]</code>.`,
    badge: { text: "SORTED", color: "emerald" },
    vars: { pivot: arr[n - 1]!, i: n - 1, j: n - 1 },
    currentIndex: null,
    activeRange: null,
    bestRange: [0, n - 1],
    sortedRange: [0, n - 1],
    hl: doneHl,
    array: [...arr],
    output: [`[${arr.join(", ")}]`],
    eventType: "done",
  });

  return {
    meta: {
      title: "Quick Sort Visualizer",
      algorithm: "quick-sort",
      functionName: ctx.functionName || "quickSort",
      language: ctx.language,
      timeComplexity: "O(n log n)",
      spaceComplexity: "O(log n)",
      template: "sort",
    },
    code: ctx.code,
    watchVars: [
      { name: "pivot", sublabel: "partition pivot", color: "amber", role: "current" },
      { name: "i", sublabel: "left boundary", color: "sky", role: "index" },
      { name: "j", sublabel: "scan cursor", color: "emerald", role: "best" },
    ],
    inputArray: arrInput,
    steps,
  };
}

export function buildStackQueueConfig(ctx: BuilderContext): VisualizerConfig {
  const lower = ctx.rawCode.toLowerCase();
  const isNextGreater = lower.includes("nextgreater") || lower.includes("next_greater");
  const loopLine = ctx.findLine((l) => /\b(for|while)\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  if (isNextGreater) {
    const nums = [2, 1, 5, 3, 6];
    const ans = Array(nums.length).fill(-1);
    const mono: number[] = [];
    const steps: Step[] = [
      {
        line: 1,
        title: "Initialize Monotonic Stack",
        explanation: `Find next greater element for <code>[${nums.join(", ")}]</code> using a decreasing stack.`,
        badge: { text: "INIT", color: "slate" },
        vars: { idx: 0, top: null },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [],
        output: ans.map(String),
        eventType: "init",
      },
    ];

    for (let i = 0; i < nums.length; i += 1) {
      while (mono.length > 0 && nums[mono[mono.length - 1]!]! < nums[i]!) {
        const poppedIdx = mono.pop()!;
        ans[poppedIdx] = nums[i]!;
        steps.push({
          line: loopLine,
          title: `Resolve Next Greater for ${nums[poppedIdx]} -> ${nums[i]}`,
          explanation: `<code>${nums[i]} &gt; ${nums[poppedIdx]}</code>: pop index <code>${poppedIdx}</code> and set <code>ans[${poppedIdx}] = ${nums[i]}</code>.`,
          badge: { text: `POP ${nums[poppedIdx]}`, color: "emerald" },
          vars: { idx: i, top: nums[poppedIdx]! },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: mono.map((m) => `idx=${m} (val=${nums[m]})`),
          output: ans.map(String),
          eventType: "check-true",
        });
      }
      mono.push(i);
      steps.push({
        line: loopLine,
        title: `Push idx=${i} (${nums[i]})`,
        explanation: `Push <code>${nums[i]}</code> onto monotonic decreasing stack.`,
        badge: { text: `PUSH ${nums[i]}`, color: "sky" },
        vars: { idx: i, top: nums[i]! },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: mono.map((m) => `idx=${m} (val=${nums[m]})`),
        output: ans.map(String),
        eventType: "add",
      });
    }

    steps.push({
      line: retLine,
      title: "Next Greater Complete",
      explanation: `Result array: <code>[${ans.join(", ")}]</code>.`,
      badge: { text: "DONE", color: "emerald" },
      vars: { idx: nums.length - 1, top: mono.length ? nums[mono[mono.length - 1]!]! : null },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      stack: mono.map((m) => `idx=${m} (val=${nums[m]})`),
      output: [`[${ans.join(", ")}]`],
      eventType: "done",
    });

    return {
      meta: {
        title: "Monotonic Stack · Next Greater Element",
        algorithm: "monotonic-stack-nge",
        functionName: ctx.functionName || "nextGreater",
        language: ctx.language,
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        template: "recursion",
      },
      code: ctx.code,
      watchVars: [
        { name: "idx", sublabel: "array index", color: "sky", role: "index" },
        { name: "top", sublabel: "stack top", color: "amber", role: "current" },
      ],
      inputArray: [],
      steps,
    };
  }

  // Valid Parentheses on "([{}])"
  const chars = ["(", "[", "{", "}", "]", ")"];
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const st: string[] = [];
  const steps: Step[] = [
    {
      line: 1,
      title: "Initialize Empty Stack",
      explanation: `Validate balanced brackets in <code>"([{}])"</code> using a LIFO stack.`,
      badge: { text: "INIT", color: "slate" },
      vars: { idx: 0, depth: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      stack: [],
      eventType: "init",
    },
  ];

  chars.forEach((ch, idx) => {
    if (ch === "(" || ch === "[" || ch === "{") {
      st.push(ch);
      steps.push({
        line: loopLine,
        title: `Push Opening '${ch}'`,
        explanation: `Read <code>'${ch}'</code> at index <code>${idx}</code> and push onto stack.`,
        badge: { text: `PUSH '${ch}'`, color: "sky" },
        vars: { idx, depth: st.length },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...st],
        eventType: "add",
      });
    } else {
      const top = st.pop() ?? "";
      const matched = top === pairs[ch];
      steps.push({
        line: loopLine,
        title: matched ? `Match '${top}${ch}'` : `Mismatch '${top}' vs '${ch}'`,
        explanation: `Pop <code>'${top}'</code> and match against closing <code>'${ch}'</code>.`,
        badge: { text: matched ? `POP '${top}'` : "MISMATCH", color: matched ? "emerald" : "rose" },
        vars: { idx, depth: st.length },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...st],
        eventType: matched ? "check-true" : "check-false",
      });
    }
  });

  steps.push({
    line: retLine,
    title: "Valid Parentheses = True",
    explanation: `Stack is empty at end of string — all brackets matched properly.`,
    badge: { text: "VALID = TRUE", color: "emerald" },
    vars: { idx: chars.length - 1, depth: 0 },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    stack: [],
    output: ["True"],
    eventType: "done",
  });

  return {
    meta: {
      title: "Valid Parentheses Stack Visualizer",
      algorithm: "valid-parentheses-stack",
      functionName: ctx.functionName || "isValid",
      language: ctx.language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(n)",
      template: "recursion",
    },
    code: ctx.code,
    watchVars: [
      { name: "idx", sublabel: "char index", color: "sky", role: "index" },
      { name: "depth", sublabel: "stack depth", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

export function buildHeapConfig(ctx: BuilderContext): VisualizerConfig {
  const heap = [15, 20, 8, 10, 4, 30];
  const defLine = ctx.findLine((l) => /\b(def|function)\b/.test(l), 1);
  const loopLine = ctx.findLine((l) => /\b(while|for|if)\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  const toTreeNodes = (arr: number[], activeIdx: number | null, sortedSet: Set<number> = new Set()): TreeNodeState[] =>
    arr.map((val, i) => ({
      id: `h${i}`,
      value: val,
      leftId: 2 * i + 1 < arr.length ? `h${2 * i + 1}` : null,
      rightId: 2 * i + 2 < arr.length ? `h${2 * i + 2}` : null,
      hl: i === activeIdx ? "current" : sortedSet.has(i) ? "sorted" : "default",
    }));

  const steps: Step[] = [
    {
      line: defLine,
      title: "Initial Binary Tree Array",
      explanation: `Heapify array <code>[${heap.join(", ")}]</code> bottom-up into a Max-Heap.`,
      badge: { text: "INIT", color: "slate" },
      vars: { idx: Math.floor(heap.length / 2) - 1, root: heap[0]! },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      treeState: { rootId: "h0", currentId: "h2", nodes: toTreeNodes(heap, 2) },
      eventType: "init",
    },
  ];

  // Sift down index 2: swap 8 and 30
  [heap[2], heap[5]] = [heap[5]!, heap[2]!];
  steps.push({
    line: loopLine,
    title: "Sift Down idx=2: Swap 8 <-> 30",
    explanation: `Promote larger child <code>30</code> above <code>8</code> in subtree rooted at index 2.`,
    badge: { text: "HEAPIFY idx=2", color: "amber" },
    vars: { idx: 2, root: heap[0]! },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    treeState: { rootId: "h0", currentId: "h2", nodes: toTreeNodes(heap, 2, new Set([5])) },
    eventType: "swap",
  });

  // Sift down index 0: swap 15 and 30
  [heap[0], heap[2]] = [heap[2]!, heap[0]!];
  steps.push({
    line: loopLine,
    title: "Sift Down idx=0: Swap 15 <-> 30",
    explanation: `Promote largest child <code>30</code> to root index 0, settling Max-Heap property.`,
    badge: { text: "HEAPIFY idx=0", color: "amber" },
    vars: { idx: 0, root: heap[0]! },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    treeState: { rootId: "h0", currentId: "h0", nodes: toTreeNodes(heap, 0, new Set([2])) },
    eventType: "swap",
  });

  steps.push({
    line: retLine,
    title: "Max-Heap Built",
    explanation: `Every parent is &ge; its children: <code>[${heap.join(", ")}]</code>.`,
    badge: { text: "MAX = 30", color: "emerald" },
    vars: { idx: 0, root: heap[0]! },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    treeState: {
      rootId: "h0",
      currentId: null,
      nodes: toTreeNodes(heap, null, new Set([0, 1, 2, 3, 4, 5])),
      traversalOrder: [...heap],
    },
    output: [`[${heap.join(", ")}]`],
    eventType: "done",
  });

  return {
    meta: {
      title: "Max-Heapify Tree Visualizer",
      algorithm: "heap-build",
      functionName: ctx.functionName || "heapify",
      language: ctx.language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "tree",
    },
    code: ctx.code,
    watchVars: [
      { name: "idx", sublabel: "sift index", color: "sky", role: "index" },
      { name: "root", sublabel: "heap max", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

export function buildTopologicalSortConfig(ctx: BuilderContext): VisualizerConfig {
  const defLine = ctx.findLine((l) => /\b(def|function)\b/.test(l), 1);
  const loopLine = ctx.findLine((l) => /\b(while|for)\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  const nodes: GraphNodeState[] = [
    { id: "A", label: "A", x: 90, y: 80 },
    { id: "B", label: "B", x: 90, y: 190 },
    { id: "C", label: "C", x: 245, y: 135 },
    { id: "D", label: "D", x: 395, y: 135 },
  ];
  const edges: GraphEdgeState[] = [
    { from: "A", to: "C", directed: true },
    { from: "B", to: "C", directed: true },
    { from: "C", to: "D", directed: true },
  ];

  const trace: Array<{
    title: string;
    exp: string;
    curr: string | null;
    visited: string[];
    frontier: string[];
    inDeg: Record<string, number>;
    ev: Step["eventType"];
    line: number;
  }> = [
    {
      title: "Compute In-Degrees & Seed Zero-Degree Queue",
      exp: "<code>A</code> and <code>B</code> have in-degree <code>0</code>; enqueue both.",
      curr: null,
      visited: [],
      frontier: ["A", "B"],
      inDeg: { A: 0, B: 0, C: 2, D: 1 },
      ev: "init",
      line: defLine,
    },
    {
      title: "Pop A -> Decrement C In-Degree",
      exp: "Emit <code>A</code> and reduce <code>inDegree[C]</code> from <code>2</code> to <code>1</code>.",
      curr: "A",
      visited: ["A"],
      frontier: ["B"],
      inDeg: { A: 0, B: 0, C: 1, D: 1 },
      ev: "loop",
      line: loopLine,
    },
    {
      title: "Pop B -> Enqueue C (In-Degree 0)",
      exp: "Emit <code>B</code>; <code>inDegree[C]</code> hits <code>0</code>, so enqueue <code>C</code>.",
      curr: "B",
      visited: ["A", "B"],
      frontier: ["C"],
      inDeg: { A: 0, B: 0, C: 0, D: 1 },
      ev: "loop",
      line: loopLine,
    },
    {
      title: "Pop C -> Enqueue D (In-Degree 0)",
      exp: "Emit <code>C</code>; <code>inDegree[D]</code> hits <code>0</code>, so enqueue <code>D</code>.",
      curr: "C",
      visited: ["A", "B", "C"],
      frontier: ["D"],
      inDeg: { A: 0, B: 0, C: 0, D: 0 },
      ev: "loop",
      line: loopLine,
    },
    {
      title: "Topological Order Complete",
      exp: "Emit <code>D</code>. Valid topological order: <code>[A, B, C, D]</code>.",
      curr: "D",
      visited: ["A", "B", "C", "D"],
      frontier: [],
      inDeg: { A: 0, B: 0, C: 0, D: 0 },
      ev: "done",
      line: retLine,
    },
  ];

  const steps: Step[] = trace.map((t) => ({
    line: t.line,
    title: t.title,
    explanation: t.exp,
    badge: { text: t.curr ? `POP ${t.curr}` : "SEED Q", color: t.ev === "done" ? "emerald" : "sky" },
    vars: { emitted: t.visited.length, queueSize: t.frontier.length },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    graphState: {
      nodes: nodes.map((n) => ({
        ...n,
        hl:
          n.id === t.curr
            ? t.ev === "done"
              ? "found"
              : "current"
            : t.visited.includes(n.id)
            ? "visited"
            : t.frontier.includes(n.id)
            ? "frontier"
            : "default",
      })),
      edges: edges.map((e) => ({
        ...e,
        hl:
          t.visited.includes(e.from) && t.visited.includes(e.to)
            ? "path"
            : e.from === t.curr
            ? "current"
            : "default",
      })),
      visited: t.visited,
      frontier: t.frontier,
      currentId: t.curr,
      distances: t.inDeg,
    },
    ...(t.ev === "done" ? { output: ["[A, B, C, D]"] } : {}),
    eventType: t.ev,
  }));

  return {
    meta: {
      title: "Topological Sort (Kahn's BFS) Visualizer",
      algorithm: "graph-topological-sort",
      functionName: ctx.functionName || "topologicalSort",
      language: ctx.language,
      timeComplexity: "O(V + E)",
      spaceComplexity: "O(V)",
      template: "graph",
    },
    code: ctx.code,
    watchVars: [
      { name: "emitted", sublabel: "sorted count", color: "emerald", role: "best" },
      { name: "queueSize", sublabel: "zero-deg queue", color: "sky", role: "current" },
    ],
    inputArray: [],
    steps,
  };
}

export function buildCoinChangeConfig(ctx: BuilderContext): VisualizerConfig {
  const coins = [1, 3, 4];
  const amount = 6;
  const cols = amount + 1;
  const dp: number[] = [0, 99, 99, 99, 99, 99, 99];
  const colHeaders = Array.from({ length: cols }, (_, a) => `amt=${a}`);
  const loopLine = ctx.findLine((l) => /\b(for|while)\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  const snap = () => [dp.map((v) => (v >= 99 ? "∞" : String(v)))];
  const steps: Step[] = [
    {
      line: 1,
      title: "Initialize Coin Change DP",
      explanation: `Set <code>dp[0] = 0</code> and unreachable entries to <code>∞</code> for coins <code>[1, 3, 4]</code>, target <code>6</code>.`,
      badge: { text: "INIT 1×7", color: "slate" },
      vars: { amt: 0, coins: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows: 1,
        cols,
        cells: snap(),
        hl: { "0,0": "prev" },
        rowHeaders: ["minCoins"],
        colHeaders,
        label: "Coin Change DP",
      },
      eventType: "init",
    },
  ];

  for (let a = 1; a <= amount; a += 1) {
    let bestPrev = a - 1;
    for (const c of coins) {
      if (a - c >= 0 && dp[a - c]! + 1 < dp[a]!) {
        dp[a] = dp[a - c]! + 1;
        bestPrev = a - c;
      }
    }
    steps.push({
      line: loopLine,
      title: `dp[${a}] = ${dp[a]}`,
      explanation: `Minimum coins for amount <code>${a}</code> is <code>dp[${a}] = ${dp[a]}</code> (using <code>dp[${bestPrev}] + 1</code>).`,
      badge: { text: `dp[${a}] = ${dp[a]}`, color: "amber" },
      vars: { amt: a, coins: dp[a]! },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows: 1,
        cols,
        cells: snap(),
        hl: { [`0,${a}`]: "current", [`0,${bestPrev}`]: "dependency" },
        rowHeaders: ["minCoins"],
        colHeaders,
        label: "Coin Change DP",
      },
      eventType: "loop",
    });
  }

  steps.push({
    line: retLine,
    title: `Minimum Coins = ${dp[amount]}`,
    explanation: `Optimal coin count for amount <code>6</code> is <code>${dp[amount]}</code> (coins 3 + 3).`,
    badge: { text: `BEST = ${dp[amount]}`, color: "emerald" },
    vars: { amt: amount, coins: dp[amount]! },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    grid: {
      rows: 1,
      cols,
      cells: snap(),
      hl: { [`0,${amount}`]: "result" },
      rowHeaders: ["minCoins"],
      colHeaders,
      label: "Coin Change DP",
    },
    output: [String(dp[amount]!)],
    eventType: "done",
  });

  return {
    meta: {
      title: "Coin Change DP Table",
      algorithm: "coin-change-dp",
      functionName: ctx.functionName || "coinChange",
      language: ctx.language,
      timeComplexity: "O(amount·k)",
      spaceComplexity: "O(amount)",
      template: "dp-table",
    },
    code: ctx.code,
    watchVars: [
      { name: "amt", sublabel: "sub-amount", color: "sky", role: "index" },
      { name: "coins", sublabel: "min coins", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

export function buildLisConfig(ctx: BuilderContext): VisualizerConfig {
  const nums = [10, 9, 2, 5, 3, 7];
  const cols = nums.length;
  const dp = Array(cols).fill(1);
  const colHeaders = nums.map((v, i) => `a[${i}]=${v}`);
  const loopLine = ctx.findLine((l) => /\b(for|while)\b/.test(l), Math.min(2, ctx.code.length));
  const retLine = ctx.findLastLine((l) => /\breturn\b/.test(l), ctx.code.length);

  const snap = () => [dp.map(String)];
  const steps: Step[] = [
    {
      line: 1,
      title: "Initialize LIS Array to 1s",
      explanation: `Every single element in <code>[${nums.join(", ")}]</code> has minimum LIS length <code>1</code>.`,
      badge: { text: "INIT", color: "slate" },
      vars: { i: 0, best: 1 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows: 1,
        cols,
        cells: snap(),
        rowHeaders: ["lis[i]"],
        colHeaders,
        label: "Longest Increasing Subsequence DP",
      },
      eventType: "init",
    },
  ];

  let best = 1;
  for (let i = 1; i < cols; i += 1) {
    let bestJ: number | null = null;
    for (let j = 0; j < i; j += 1) {
      if (nums[j]! < nums[i]! && dp[j]! + 1 > dp[i]!) {
        dp[i] = dp[j]! + 1;
        bestJ = j;
      }
    }
    best = Math.max(best, dp[i]!);
    const hl: Record<string, GridHighlight> = { [`0,${i}`]: "current" };
    if (bestJ !== null) hl[`0,${bestJ}`] = "dependency";
    steps.push({
      line: loopLine,
      title: `dp[${i}] = ${dp[i]} (nums[${i}]=${nums[i]})`,
      explanation:
        bestJ !== null
          ? `Extend subsequence from <code>nums[${bestJ}]=${nums[bestJ]}</code> -> <code>dp[${i}] = ${dp[i]}</code>.`
          : `No smaller predecessor improves <code>dp[${i}] = 1</code>.`,
      badge: { text: `BEST = ${best}`, color: "amber" },
      vars: { i, best },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows: 1,
        cols,
        cells: snap(),
        hl,
        rowHeaders: ["lis[i]"],
        colHeaders,
        label: "Longest Increasing Subsequence DP",
      },
      eventType: "loop",
    });
  }

  steps.push({
    line: retLine,
    title: `LIS Length = ${best}`,
    explanation: `Longest strictly increasing subsequence length is <code>${best}</code> (e.g., [2, 3, 7]).`,
    badge: { text: `LIS = ${best}`, color: "emerald" },
    vars: { i: cols - 1, best },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    grid: {
      rows: 1,
      cols,
      cells: snap(),
      hl: { [`0,${cols - 1}`]: "result" },
      rowHeaders: ["lis[i]"],
      colHeaders,
      label: "Longest Increasing Subsequence DP",
    },
    output: [String(best)],
    eventType: "done",
  });

  return {
    meta: {
      title: "Longest Increasing Subsequence DP",
      algorithm: "lis-dp",
      functionName: ctx.functionName || "lengthOfLIS",
      language: ctx.language,
      timeComplexity: "O(n²)",
      spaceComplexity: "O(n)",
      template: "dp-table",
    },
    code: ctx.code,
    watchVars: [
      { name: "i", sublabel: "index", color: "sky", role: "index" },
      { name: "best", sublabel: "max LIS", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

