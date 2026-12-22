import type {
  GraphState,
  GridState,
  LinkedListState,
  RecursionTreeState,
  Step,
  TreeState,
  VisualizerConfig,
} from './visualizerConfig.js';

export interface TraceValidationResult {
  valid: boolean;
  errors: string[];
}

function isFiniteOrNull(val: unknown): boolean {
  if (val === null) return true;
  if (typeof val === 'number') return Number.isFinite(val);
  return false;
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, '').trim();
}

function hasRawUndefinedArtifact(explanation: string): boolean {
  const plain = stripTags(explanation);
  return /\bundefined\b/.test(plain);
}

function validateQueensBoardCells(
  cells: (string | null)[][],
  expectedQueens?: number
): boolean {
  const usedRows = new Set<number>();
  const usedCols = new Set<number>();
  const usedDiag1 = new Set<number>();
  const usedDiag2 = new Set<number>();
  let queenCount = 0;

  for (let r = 0; r < cells.length; r += 1) {
    const row = cells[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c += 1) {
      const val = row[c];
      if (val === null || val === undefined || val.trim() === '') continue;
      queenCount += 1;
      if (
        usedRows.has(r) ||
        usedCols.has(c) ||
        usedDiag1.has(r - c) ||
        usedDiag2.has(r + c)
      ) {
        return false;
      }
      usedRows.add(r);
      usedCols.add(c);
      usedDiag1.add(r - c);
      usedDiag2.add(r + c);
    }
  }

  if (expectedQueens !== undefined && queenCount !== expectedQueens) {
    return false;
  }
  return true;
}

function validateGridStep(
  step: Step,
  stepLabel: string,
  expectedRows: number | null,
  expectedCols: number | null,
  errors: string[]
): { rows: number; cols: number } | null {
  const grid: GridState | null | undefined = step.grid;
  if (!grid) return null;

  if (expectedRows !== null && grid.rows !== expectedRows) {
    errors.push(`${stepLabel}: grid.rows (${grid.rows}) differs from initial rows (${expectedRows}).`);
  }
  if (expectedCols !== null && grid.cols !== expectedCols) {
    errors.push(`${stepLabel}: grid.cols (${grid.cols}) differs from initial cols (${expectedCols}).`);
  }
  if (grid.cells.length !== grid.rows) {
    errors.push(`${stepLabel}: grid.cells row count (${grid.cells.length}) !== grid.rows (${grid.rows}).`);
  }

  for (let r = 0; r < grid.cells.length; r += 1) {
    const row = grid.cells[r];
    if (!row || row.length !== grid.cols) {
      errors.push(
        `${stepLabel}: grid.cells[${r}] length (${row?.length ?? 0}) !== grid.cols (${grid.cols}).`
      );
      continue;
    }
    for (let c = 0; c < row.length; c += 1) {
      const cell = row[c];
      if (cell !== null && typeof cell !== 'string') {
        errors.push(`${stepLabel}: grid.cells[${r}][${c}] has invalid non-string value.`);
      } else if (typeof cell === 'string' && (cell === 'NaN' || cell === 'Infinity' || cell === 'undefined')) {
        errors.push(`${stepLabel}: grid.cells[${r}][${c}] contains invalid literal "${cell}".`);
      }
    }
  }

  if (grid.hl) {
    for (const key of Object.keys(grid.hl)) {
      const match = /^(\d+),(\d+)$/.exec(key);
      if (!match) {
        errors.push(`${stepLabel}: grid.hl key "${key}" is not in "r,c" format.`);
        continue;
      }
      const r = Number(match[1]);
      const c = Number(match[2]);
      if (r < 0 || r >= grid.rows || c < 0 || c >= grid.cols) {
        errors.push(`${stepLabel}: grid.hl coordinate "${key}" is out of bounds for ${grid.rows}x${grid.cols}.`);
      }
    }
  }

  if (grid.rowHeaders && grid.rowHeaders.length > grid.rows) {
    errors.push(
      `${stepLabel}: grid.rowHeaders length (${grid.rowHeaders.length}) exceeds grid.rows (${grid.rows}).`
    );
  }
  if (grid.colHeaders && grid.colHeaders.length > grid.cols) {
    errors.push(
      `${stepLabel}: grid.colHeaders length (${grid.colHeaders.length}) exceeds grid.cols (${grid.cols}).`
    );
  }

  return { rows: grid.rows, cols: grid.cols };
}

function validateLinkedListStep(
  linkedList: LinkedListState,
  stepLabel: string,
  errors: string[]
): void {
  const ids = new Set<string>();
  for (const node of linkedList.nodes) {
    if (ids.has(node.id)) {
      errors.push(`${stepLabel}: duplicate linkedList node id "${node.id}".`);
    }
    ids.add(node.id);
  }
  for (const node of linkedList.nodes) {
    if (node.nextId && !ids.has(node.nextId)) {
      errors.push(
        `${stepLabel}: linkedList node "${node.id}" references missing nextId "${node.nextId}".`
      );
    }
  }
  if (linkedList.headId && !ids.has(linkedList.headId)) {
    errors.push(
      `${stepLabel}: linkedList headId "${linkedList.headId}" does not match any node.`
    );
  }
  for (const ptr of linkedList.pointers ?? []) {
    if (ptr.nodeId && !ids.has(ptr.nodeId)) {
      errors.push(
        `${stepLabel}: linkedList pointer "${ptr.name}" targets missing node "${ptr.nodeId}".`
      );
    }
  }
}

function validateTreeStep(
  treeState: TreeState,
  stepLabel: string,
  errors: string[]
): void {
  const ids = new Set<string>();
  for (const node of treeState.nodes) {
    if (ids.has(node.id)) {
      errors.push(`${stepLabel}: duplicate treeState node id "${node.id}".`);
    }
    ids.add(node.id);
  }
  for (const node of treeState.nodes) {
    if (node.leftId) {
      if (node.leftId === node.id) {
        errors.push(`${stepLabel}: treeState node "${node.id}" cannot have leftId pointing to itself.`);
      } else if (!ids.has(node.leftId)) {
        errors.push(
          `${stepLabel}: treeState node "${node.id}" references missing leftId "${node.leftId}".`
        );
      }
    }
    if (node.rightId) {
      if (node.rightId === node.id) {
        errors.push(`${stepLabel}: treeState node "${node.id}" cannot have rightId pointing to itself.`);
      } else if (!ids.has(node.rightId)) {
        errors.push(
          `${stepLabel}: treeState node "${node.id}" references missing rightId "${node.rightId}".`
        );
      }
    }
  }
  if (treeState.currentId && !ids.has(treeState.currentId)) {
    errors.push(
      `${stepLabel}: treeState.currentId "${treeState.currentId}" does not match any node.`
    );
  }
  if (treeState.rootId && !ids.has(treeState.rootId)) {
    errors.push(
      `${stepLabel}: treeState.rootId "${treeState.rootId}" does not match any node.`
    );
  }
}

function validateGraphStep(
  graphState: GraphState,
  stepLabel: string,
  errors: string[]
): void {
  const ids = new Set<string>();
  for (const node of graphState.nodes) {
    if (ids.has(node.id)) {
      errors.push(`${stepLabel}: duplicate graphState node id "${node.id}".`);
    }
    ids.add(node.id);
  }
  for (const edge of graphState.edges) {
    if (!ids.has(edge.from)) {
      errors.push(`${stepLabel}: graphState edge from "${edge.from}" references missing node.`);
    }
    if (!ids.has(edge.to)) {
      errors.push(`${stepLabel}: graphState edge to "${edge.to}" references missing node.`);
    }
    if (edge.weight !== undefined && !Number.isFinite(edge.weight)) {
      errors.push(`${stepLabel}: graphState edge (${edge.from}->${edge.to}) weight is not finite.`);
    }
  }
  for (const vId of graphState.visited) {
    if (!ids.has(vId)) {
      errors.push(`${stepLabel}: graphState.visited references missing node "${vId}".`);
    }
  }
  for (const fId of graphState.frontier) {
    if (!ids.has(fId)) {
      errors.push(`${stepLabel}: graphState.frontier references missing node "${fId}".`);
    }
  }
  if (graphState.currentId && !ids.has(graphState.currentId)) {
    errors.push(
      `${stepLabel}: graphState.currentId "${graphState.currentId}" does not match any node.`
    );
  }
}

function validateRecursionTreeStep(
  recursionTree: RecursionTreeState,
  stepLabel: string,
  errors: string[]
): void {
  const ids = new Set<string>();
  for (const node of recursionTree.nodes) {
    if (ids.has(node.id)) {
      errors.push(`${stepLabel}: duplicate recursionTree node id "${node.id}".`);
    }
    ids.add(node.id);
  }
  for (const node of recursionTree.nodes) {
    if (node.parentId) {
      if (node.parentId === node.id) {
        errors.push(`${stepLabel}: recursionTree node "${node.id}" cannot be its own parent.`);
      } else if (!ids.has(node.parentId)) {
        errors.push(
          `${stepLabel}: recursionTree node "${node.id}" references missing parentId "${node.parentId}".`
        );
      }
    }
  }
}

function validateStepSequence(
  config: VisualizerConfig,
  steps: Step[],
  baseArray: number[],
  errors: string[]
): void {
  const template = config.meta.template;
  const watchNames = config.watchVars.map((w) => w.name);
  const runningVarName = config.watchVars.find((w) => w.role === 'running')?.name;
  const chartSeries = config.chart?.enabled ? config.chart.series : [];

  const isNQueens =
    config.meta.algorithm.toLowerCase().includes('queen') ||
    config.meta.title.toLowerCase().includes('queen');
  const isDpGrid =
    (template === 'grid' || template === 'dp-table') &&
    !isNQueens &&
    (template === 'dp-table' ||
      config.meta.algorithm.toLowerCase().includes('dp') ||
      config.meta.algorithm.toLowerCase().includes('prefix') ||
      config.meta.title.toLowerCase().includes('dp'));

  let hasLinkedListStep = false;
  let hasTreeStep = false;
  let hasGraphStep = false;
  let hasRecursionTreeStep = false;
  let hasGridOrDpStep = false;

  let expectedArrayLen: number | null = baseArray.length > 0 ? baseArray.length : null;
  let prevArray: number[] = [...baseArray];
  let expectedGridRows: number | null = null;
  let expectedGridCols: number | null = null;
  let prevQueensCount = 0;
  const nQueensSolutions: number[][] = [];
  let prevDpGrid: (string | null)[][] | null = null;

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i]!;
    const label = `step[${i}]`;

    // Global step checks
    if (!Number.isInteger(step.line) || step.line < 1 || step.line > config.code.length) {
      errors.push(`${label}: step.line (${step.line}) is outside code lines 1..${config.code.length}.`);
    } else {
      const targetLine = config.code[step.line - 1];
      if (!targetLine || stripTags(targetLine.html).length === 0) {
        errors.push(`${label}: step.line (${step.line}) points to an empty or missing code line.`);
      }
    }

    if (!step.explanation || stripTags(step.explanation).length === 0) {
      errors.push(`${label}: explanation must be non-empty.`);
    } else if (hasRawUndefinedArtifact(step.explanation)) {
      errors.push(`${label}: explanation contains raw "undefined" artifact.`);
    }

    for (const name of watchNames) {
      if (!Object.prototype.hasOwnProperty.call(step.vars, name)) {
        errors.push(`${label}: missing watchVar "${name}" in step.vars.`);
      }
    }

    for (const [k, v] of Object.entries(step.vars)) {
      if (!isFiniteOrNull(v)) {
        errors.push(`${label}: step.vars["${k}"] is not finite/null.`);
      }
    }

    if (step.array) {
      for (let j = 0; j < step.array.length; j += 1) {
        if (!Number.isFinite(step.array[j])) {
          errors.push(`${label}: step.array[${j}] is not a finite number.`);
        }
      }
      if (expectedArrayLen === null) {
        expectedArrayLen = step.array.length;
      } else if (step.array.length !== expectedArrayLen) {
        errors.push(
          `${label}: array length changed (${step.array.length} !== ${expectedArrayLen}).`
        );
      }
    }

    const currentArray = step.array ?? prevArray;
    const arrLen = currentArray.length;

    if (step.pointers) {
      for (const ptr of step.pointers) {
        if (!Number.isFinite(ptr.index)) {
          errors.push(`${label}: pointer "${ptr.name}" index is not finite.`);
        }
      }
    }

    // Check active/best ranges globally when non-null
    if (step.activeRange) {
      const [s, e] = step.activeRange;
      if (s > e || (arrLen > 0 && (s < 0 || e >= arrLen))) {
        errors.push(`${label}: activeRange [${s}, ${e}] is invalid for array length ${arrLen}.`);
      }
    }
    if (step.bestRange) {
      const [s, e] = step.bestRange;
      if (s > e || (arrLen > 0 && (s < 0 || e >= arrLen))) {
        errors.push(`${label}: bestRange [${s}, ${e}] is invalid for array length ${arrLen}.`);
      }
    }

    if (step.linkedList) {
      hasLinkedListStep = true;
      validateLinkedListStep(step.linkedList, label, errors);
    }
    if (step.treeState) {
      hasTreeStep = true;
      validateTreeStep(step.treeState, label, errors);
    }
    if (step.graphState) {
      hasGraphStep = true;
      validateGraphStep(step.graphState, label, errors);
    }
    if (step.recursionTree) {
      hasRecursionTreeStep = true;
      validateRecursionTreeStep(step.recursionTree, label, errors);
    }

    // Template-specific invariants
    if (template === 'linked-list') {
      // Handled via linkedList invariant checks above & presence check after loop
    } else if (template === 'tree') {
      // Handled via treeState invariant checks above & presence check after loop
    } else if (template === 'graph') {
      // Handled via graphState invariant checks above & presence check after loop
    } else if (template === 'recursion-tree') {
      if (step.stack) {
        for (const frame of step.stack) {
          if (frame.trim().length === 0) {
            errors.push(`${label}: stack contains empty frame.`);
          }
        }
      }
    } else if (template === 'array-scan') {
      if (step.currentIndex !== null && arrLen > 0) {
        if (step.currentIndex < -1 || step.currentIndex >= arrLen) {
          errors.push(`${label}: currentIndex (${step.currentIndex}) out of range [-1, ${arrLen - 1}].`);
        }
      }
      if (
        step.eventType === 'reset' &&
        runningVarName &&
        typeof step.vars[runningVarName] === 'number' &&
        step.vars[runningVarName] !== 0
      ) {
        errors.push(
          `${label}: eventType is "reset" but running variable "${runningVarName}" is ${step.vars[runningVarName]} instead of 0.`
        );
      }
      if (step.chartPoint && chartSeries.length >= 2) {
        const s0 = step.vars[chartSeries[0]!.variable];
        const s1 = step.vars[chartSeries[1]!.variable];
        if (typeof s0 === 'number' && step.chartPoint.total !== s0) {
          errors.push(
            `${label}: chartPoint.total (${step.chartPoint.total}) !== vars["${chartSeries[0]!.variable}"] (${s0}).`
          );
        }
        if (typeof s1 === 'number' && step.chartPoint.res !== s1) {
          errors.push(
            `${label}: chartPoint.res (${step.chartPoint.res}) !== vars["${chartSeries[1]!.variable}"] (${s1}).`
          );
        }
      }
    } else if (template === 'sort') {
      if (arrLen === 0) {
        errors.push(`${label}: sort template requires a non-empty array.`);
      }
      if (step.swapPair) {
        const [a, b] = step.swapPair;
        if (a < 0 || a >= arrLen || b < 0 || b >= arrLen) {
          errors.push(`${label}: swapPair [${a}, ${b}] out of bounds for length ${arrLen}.`);
        } else if (step.array && prevArray.length === arrLen) {
          if (prevArray[a] !== step.array[b] || prevArray[b] !== step.array[a]) {
            errors.push(
              `${label}: swapPair [${a}, ${b}] does not match array transition (${prevArray[a]},${prevArray[b]} -> ${step.array[a]},${step.array[b]}).`
            );
          }
        }
      }
      if (step.sortedRange) {
        const [s, e] = step.sortedRange;
        if (s < 0 || e >= arrLen || s > e) {
          errors.push(`${label}: sortedRange [${s}, ${e}] out of bounds.`);
        } else {
          for (let k = s; k < e; k += 1) {
            if ((currentArray[k] ?? 0) > (currentArray[k + 1] ?? 0)) {
              errors.push(
                `${label}: sortedRange [${s}, ${e}] is not sorted at index ${k} (${currentArray[k]} > ${currentArray[k + 1]}).`
              );
              break;
            }
          }
        }
      }
      if (i === steps.length - 1 && arrLen > 1) {
        for (let k = 0; k < arrLen - 1; k += 1) {
          if ((currentArray[k] ?? 0) > (currentArray[k + 1] ?? 0)) {
            errors.push(
              `${label}: final sort array is not non-decreasing at index ${k} (${currentArray[k]} > ${currentArray[k + 1]}).`
            );
            break;
          }
        }
      }
    } else if (template === 'search') {
      const loPtr = step.pointers?.find((p) => p.name === 'lo' || p.name === 'low');
      const hiPtr = step.pointers?.find((p) => p.name === 'hi' || p.name === 'high');
      const midPtr = step.pointers?.find((p) => p.name === 'mid');

      for (const ptr of [loPtr, hiPtr, midPtr]) {
        if (ptr && arrLen > 0 && (ptr.index < 0 || ptr.index >= arrLen)) {
          errors.push(`${label}: search pointer "${ptr.name}" (${ptr.index}) out of bounds [0, ${arrLen - 1}].`);
        }
      }
      if (
        loPtr &&
        hiPtr &&
        step.eventType !== 'done' &&
        loPtr.index > hiPtr.index
      ) {
        errors.push(`${label}: search pointer lo (${loPtr.index}) > hi (${hiPtr.index}) while searching.`);
      }
      if (step.discardedRanges) {
        for (const [ds, de] of step.discardedRanges) {
          if (ds < 0 || de >= arrLen || ds > de) {
            errors.push(`${label}: discardedRange [${ds}, ${de}] out of bounds for length ${arrLen}.`);
          } else if (
            loPtr &&
            hiPtr &&
            loPtr.index <= hiPtr.index &&
            ds <= hiPtr.index &&
            de >= loPtr.index
          ) {
            errors.push(
              `${label}: discardedRange [${ds}, ${de}] overlaps active search range [${loPtr.index}, ${hiPtr.index}].`
            );
          }
        }
      }
      if (
        step.eventType === 'done' &&
        step.currentIndex !== null &&
        step.currentIndex >= 0 &&
        step.currentIndex < arrLen &&
        typeof step.vars.target === 'number' &&
        currentArray[step.currentIndex] !== step.vars.target
      ) {
        errors.push(
          `${label}: search finished at index ${step.currentIndex} (${currentArray[step.currentIndex]}) != target (${step.vars.target}).`
        );
      }
    } else if (template === 'two-pointer') {
      const leftPtr = step.pointers?.find((p) => p.name === 'left' || p.name === 'l');
      const rightPtr = step.pointers?.find((p) => p.name === 'right' || p.name === 'r');
      if (leftPtr && arrLen > 0 && (leftPtr.index < 0 || leftPtr.index >= arrLen)) {
        errors.push(`${label}: left pointer (${leftPtr.index}) out of bounds.`);
      }
      if (rightPtr && arrLen > 0 && (rightPtr.index < 0 || rightPtr.index >= arrLen)) {
        errors.push(`${label}: right pointer (${rightPtr.index}) out of bounds.`);
      }
      if (leftPtr && rightPtr && step.eventType !== 'done' && leftPtr.index > rightPtr.index) {
        errors.push(`${label}: left pointer (${leftPtr.index}) > right pointer (${rightPtr.index}).`);
      }
    } else if (template === 'recursion') {
      if (step.stack) {
        for (const frame of step.stack) {
          if (frame.trim().length === 0) {
            errors.push(`${label}: stack contains empty frame.`);
          }
        }
      }
    } else if (template === 'grid' || template === 'dp-table' || step.grid) {
      if (step.grid) hasGridOrDpStep = true;
      const dims = validateGridStep(step, label, expectedGridRows, expectedGridCols, errors);
      if (dims && expectedGridRows === null) {
        expectedGridRows = dims.rows;
        expectedGridCols = dims.cols;
      }

      if (isNQueens) {
        const countVal = typeof step.vars.count === 'number' ? step.vars.count : prevQueensCount;
        if (countVal < prevQueensCount) {
          errors.push(`${label}: N-Queens count decreased (${prevQueensCount} -> ${countVal}).`);
        }
        if (countVal > prevQueensCount) {
          if (!step.grid || !validateQueensBoardCells(step.grid.cells, step.grid.rows)) {
            errors.push(`${label}: N-Queens count increased on an invalid/conflicting board.`);
          } else {
            const colsList = step.grid.cells.map((row) =>
              row.findIndex((c) => c !== null && c.trim() !== '')
            );
            nQueensSolutions.push(colsList);
          }
        } else if (step.grid && !validateQueensBoardCells(step.grid.cells)) {
          errors.push(`${label}: N-Queens board contains conflicting queens.`);
        }

        if (
          step.eventType === 'check-false' &&
          typeof step.vars.row === 'number' &&
          typeof step.vars.col === 'number' &&
          step.grid
        ) {
          const r = step.vars.row;
          const c = step.vars.col;
          if (step.grid.cells[r]?.[c]) {
            errors.push(`${label}: N-Queens conflict cell (${r},${c}) still has a placed queen.`);
          }
        }
        prevQueensCount = countVal;
      } else if (isDpGrid && step.grid && prevDpGrid) {
        // Ensure numeric DP cells change reasonably and contain finite values
        for (let r = 0; r < step.grid.cells.length; r += 1) {
          for (let c = 0; c < (step.grid.cells[r]?.length ?? 0); c += 1) {
            const val = step.grid.cells[r]?.[c];
            if (val !== null && val !== undefined && /^-?\d+(\.\d+)?$/.test(val.trim())) {
              const num = Number(val);
              if (!Number.isFinite(num)) {
                errors.push(`${label}: DP cell (${r},${c}) is not finite.`);
              }
            }
          }
        }
      }

      if (step.grid) {
        prevDpGrid = step.grid.cells;
      }
    } else if (template === 'generic') {
      if (step.currentIndex !== null && arrLen > 0) {
        if (step.currentIndex < -1 || step.currentIndex >= arrLen) {
          errors.push(`${label}: generic currentIndex (${step.currentIndex}) out of bounds.`);
        }
      }
    }

    if (step.array) {
      prevArray = [...step.array];
    }
  }

  if (template === 'linked-list' && !hasLinkedListStep) {
    errors.push('linked-list template requires at least one step with linkedList state.');
  }
  if (template === 'tree' && !hasTreeStep) {
    errors.push('tree template requires at least one step with treeState.');
  }
  if (template === 'graph' && !hasGraphStep) {
    errors.push('graph template requires at least one step with graphState.');
  }
  if (template === 'recursion-tree' && !hasRecursionTreeStep) {
    errors.push('recursion-tree template requires at least one step with recursionTree state.');
  }
  if (template === 'dp-table' && !hasGridOrDpStep) {
    errors.push('dp-table template requires at least one step with grid state.');
  }

  if (isNQueens && expectedGridRows === 4) {
    if (prevQueensCount !== 2) {
      errors.push(`n-queens(4): final solution count (${prevQueensCount}) !== 2.`);
    }
    const serialized = nQueensSolutions.map((sol) => sol.join(','));
    if (
      serialized.length !== 2 ||
      serialized[0] !== '1,3,0,2' ||
      serialized[1] !== '2,0,3,1'
    ) {
      errors.push(
        `n-queens(4): expected solutions ["1,3,0,2","2,0,3,1"], got ${JSON.stringify(serialized)}.`
      );
    }
  }
}

export function validateTraceInvariants(config: VisualizerConfig): TraceValidationResult {
  const errors: string[] = [];

  if (!config.code || config.code.length === 0) {
    errors.push('config.code must contain at least one line.');
  } else {
    for (let i = 0; i < config.code.length; i += 1) {
      const line = config.code[i]!;
      if (line.indent < 0 || line.indent > 6) {
        errors.push(`code[${i}]: indent (${line.indent}) must be between 0 and 6.`);
      }
      if (/^[\s\u00A0]+/.test(line.html)) {
        errors.push(`code[${i}]: code html must not contain leading whitespace.`);
      }
    }
  }

  const presetIndex = config.defaultPreset ?? 0;
  const activePreset = config.presets?.[presetIndex];
  const steps = activePreset?.steps ?? config.steps ?? [];
  const baseArray = activePreset?.array ?? config.inputArray ?? [];

  if (steps.length === 0) {
    errors.push('VisualizerConfig must contain at least 1 step.');
  } else {
    validateStepSequence(config, steps, baseArray, errors);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function assertValidTrace(config: VisualizerConfig): void {
  const result = validateTraceInvariants(config);
  if (!result.valid) {
    throw new Error(`Trace invariant validation failed: ${result.errors.join(' | ')}`);
  }
}
