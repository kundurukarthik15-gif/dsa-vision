import type { VisualizerConfig } from '../lib/types/visualizer';

function escapeTitle(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function serializeConfigSafely(config: VisualizerConfig): string {
  return JSON.stringify(config)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildStandaloneFilename(config: VisualizerConfig): string {
  const slug = config.meta.algorithm
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `visualizer-${slug || 'algorithm'}.html`;
}

export function createStandaloneHtml(config: VisualizerConfig): string {
  const safeTitle = escapeTitle(config.meta.title);
  const serializedConfig = serializeConfigSafely(config);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — DSA Vision</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased">
  <div id="app"></div>
  <script id="visualizer-config" type="application/json">${serializedConfig}</script>
  <script>
    (function () {
      var configEl = document.getElementById('visualizer-config');
      var root = document.getElementById('app');
      if (!configEl || !root) return;

      var config = JSON.parse(configEl.textContent || '{}');
      var template = (config.meta && config.meta.template) || 'array-scan';
      var presetIdx = config.defaultPreset || 0;
      var preset = (config.presets && config.presets[presetIdx]) || null;
      var nums = (preset && preset.array) || config.inputArray || [];
      var steps = (preset && preset.steps) || config.steps || [];

      if (!steps.length) {
        root.innerHTML = '<div class="p-8 text-slate-400">No steps found in config.</div>';
        return;
      }

      var currentStepIndex = 0;
      var isPlaying = false;
      var playbackSpeed = 750;
      var timerId = null;

      var COLOR_TEXT = {
        amber: 'text-amber-400',
        sky: 'text-sky-400',
        emerald: 'text-emerald-400',
        rose: 'text-rose-400',
        indigo: 'text-indigo-400',
        slate: 'text-slate-400'
      };

      var BADGE_CLASS = {
        amber: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
        sky: 'bg-sky-500/20 text-sky-300 border border-sky-500/30',
        emerald: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
        rose: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',
        indigo: 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30',
        slate: 'bg-slate-700/70 text-slate-300 border border-slate-600'
      };

      var POINTER_BADGE = {
        amber: 'bg-amber-400 text-slate-950',
        sky: 'bg-sky-400 text-slate-950',
        emerald: 'bg-emerald-400 text-slate-950',
        rose: 'bg-rose-400 text-slate-950',
        indigo: 'bg-indigo-400 text-slate-950',
        slate: 'bg-slate-300 text-slate-950'
      };

      function esc(val) {
        return String(val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function stopPlay() {
        isPlaying = false;
        if (timerId !== null) {
          clearInterval(timerId);
          timerId = null;
        }
      }

      function startPlay() {
        stopPlay();
        if (currentStepIndex >= steps.length - 1) {
          currentStepIndex = 0;
        }
        isPlaying = true;
        timerId = setInterval(function () {
          if (currentStepIndex >= steps.length - 1) {
            stopPlay();
            render();
            return;
          }
          currentStepIndex += 1;
          render();
        }, playbackSpeed);
      }

      function resolveSortArray(idx) {
        if (steps[idx] && Array.isArray(steps[idx].array) && steps[idx].array.length) {
          return steps[idx].array;
        }
        var arr = nums.slice();
        for (var i = 0; i <= idx; i += 1) {
          var sw = steps[i] && steps[i].swapPair;
          if (sw && sw[0] >= 0 && sw[1] >= 0 && sw[0] < arr.length && sw[1] < arr.length && sw[0] !== sw[1]) {
            var tmp = arr[sw[0]];
            arr[sw[0]] = arr[sw[1]];
            arr[sw[1]] = tmp;
          }
        }
        return arr;
      }

      function inRanges(idx, ranges) {
        if (!Array.isArray(ranges)) return false;
        for (var i = 0; i < ranges.length; i += 1) {
          if (idx >= ranges[i][0] && idx <= ranges[i][1]) return true;
        }
        return false;
      }

      function renderSortStage(step) {
        var vals = resolveSortArray(currentStepIndex);
        var minV = vals.length ? Math.min.apply(null, vals.concat([0])) : 0;
        var maxV = vals.length ? Math.max.apply(null, vals.concat([1])) : 1;
        var span = Math.max(1, maxV - minV);

        var barsHtml = vals.map(function (val, idx) {
          var state = (step.hl && step.hl[String(idx)]) || null;
          if (!state) {
            if (step.swapPair && (step.swapPair[0] === idx || step.swapPair[1] === idx)) state = 'swap';
            else if (step.sortedRange && idx >= step.sortedRange[0] && idx <= step.sortedRange[1]) state = 'sorted';
            else if (step.activeRange && idx >= step.activeRange[0] && idx <= step.activeRange[1]) state = 'compare';
            else if (step.currentIndex === idx) state = 'current';
            else state = 'default';
          }
          var barCls = state === 'swap'
            ? 'bg-rose-500/40 border-2 border-rose-400 text-rose-100 -translate-y-1.5 scale-105'
            : state === 'compare'
            ? 'bg-amber-500/30 border-2 border-amber-400 text-amber-200'
            : state === 'sorted'
            ? 'bg-emerald-500/35 border-2 border-emerald-400 text-emerald-100'
            : state === 'current'
            ? 'bg-sky-500/35 border-2 border-sky-400 text-sky-100'
            : 'bg-slate-700/80 border border-slate-600 text-slate-200';
          var heightPct = Math.max(16, Math.round(((val - minV) / span) * 78 + 16));
          return '<div class="flex flex-col items-center justify-end h-full min-w-[2.25rem] sm:min-w-[2.75rem] gap-1.5">' +
            '<span class="text-xs font-mono font-bold text-slate-200">' + esc(val) + '</span>' +
            '<div class="w-full rounded-t-lg transition-all duration-200 flex items-end justify-center pb-1 ' + barCls + '" style="height:' + heightPct + '%">' +
            (state === 'swap' ? '<span class="text-[10px] font-bold">⇄</span>' : '') + '</div>' +
            '<span class="text-[10px] font-mono text-slate-500">[' + idx + ']</span></div>';
        }).join('');

        return '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-4">' +
          '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">Sorting Bars</h2>' +
          '<div class="flex items-end justify-center gap-2 sm:gap-3 pt-6 pb-3 px-3 h-56 max-w-full bg-slate-950/60 rounded-xl border border-slate-800/80 overflow-x-auto">' + barsHtml + '</div></div>';
      }

      function renderSearchOrTwoPointerStage(step, isSearch) {
        var ptrMap = {};
        (step.pointers || []).forEach(function (p) {
          if (!ptrMap[p.index]) ptrMap[p.index] = [];
          ptrMap[p.index].push(p);
        });
        var windowRange = step.activeRange || null;
        if (!isSearch && !windowRange && step.pointers && step.pointers.length >= 2) {
          var idxs = step.pointers.map(function (p) { return p.index; });
          windowRange = [Math.min.apply(null, idxs), Math.max.apply(null, idxs)];
        }

        var boxesHtml = nums.map(function (val, idx) {
          var ptrs = ptrMap[idx] || [];
          var discarded = isSearch && inRanges(idx, step.discardedRanges);
          var inWin = !discarded && windowRange && idx >= windowRange[0] && idx <= windowRange[1];
          var isFound = (step.hl && step.hl[String(idx)] === 'found') ||
            (step.bestRange && idx >= step.bestRange[0] && idx <= step.bestRange[1]);
          var isCur = step.currentIndex === idx || ptrs.some(function (p) { return p.name === 'mid'; });

          var cls = isFound
            ? 'bg-emerald-500/25 border-2 border-emerald-400 scale-105 text-emerald-200'
            : (isSearch ? isCur : ptrs.length > 0)
            ? 'bg-amber-500/20 border-2 border-amber-400 scale-105 -translate-y-1 text-white'
            : discarded
            ? 'bg-slate-950 border border-slate-900 text-slate-600 opacity-40'
            : inWin
            ? 'bg-sky-500/15 border border-sky-400/60 text-white'
            : 'bg-slate-900 border border-slate-800 text-slate-300';

          var ptrHtml = ptrs.map(function (p) {
            return '<span class="px-1.5 py-0.5 text-[10px] font-bold font-mono rounded shadow ' + (POINTER_BADGE[p.color] || POINTER_BADGE.amber) + '">' + esc(p.name) + '</span>';
          }).join('');

          return '<div class="flex flex-col items-center gap-1.5">' +
            '<div class="min-h-[1.25rem] flex flex-wrap items-center justify-center gap-1">' + ptrHtml + '</div>' +
            '<div class="relative flex flex-col items-center justify-center w-12 sm:w-14 h-14 sm:h-16 rounded-xl font-mono transition-all duration-200 ' + cls + '">' +
            '<span class="text-base sm:text-lg font-bold">' + esc(val) + '</span>' +
            '<span class="text-[10px] opacity-70">[' + idx + ']</span></div></div>';
        }).join('');

        return '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-4">' +
          '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">' + (isSearch ? 'Search Space & Pointers' : 'Two-Pointer Window') + '</h2>' +
          '<div class="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 py-5 px-2 min-h-[150px] max-w-full bg-slate-950/60 rounded-xl border border-slate-800/80">' + boxesHtml + '</div></div>';
      }

      function drawChart(canvas) {
        if (!canvas || !(config.chart && config.chart.enabled)) return;
        var dpr = window.devicePixelRatio || 1;
        var rect = canvas.getBoundingClientRect();
        var W = rect.width || 560;
        var H = rect.height || 170;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        var ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, W, H);

        var chartPoints = [];
        for (var s = 0; s <= currentStepIndex; s += 1) {
          if (steps[s] && steps[s].chartPoint) chartPoints.push(steps[s].chartPoint);
        }

        var allPts = [];
        for (var j = 0; j < steps.length; j += 1) {
          if (steps[j] && steps[j].chartPoint) allPts.push(steps[j].chartPoint);
        }

        var vals = [0];
        for (var k = 0; k < allPts.length; k += 1) vals.push(allPts[k].total, allPts[k].res);
        var minV = Math.min.apply(null, vals);
        var maxV = Math.max.apply(null, vals);
        if (minV === maxV) maxV = minV + 1;

        var padL = 34, padR = 16, padT = 16, padB = 26;
        var plotW = Math.max(10, W - padL - padR);
        var plotH = Math.max(10, H - padT - padB);
        var xOf = function (idx) { return padL + (nums.length > 1 ? (idx / (nums.length - 1)) * plotW : plotW / 2); };
        var yOf = function (val) { return padT + ((maxV - val) / (maxV - minV)) * plotH; };

        ctx.strokeStyle = 'rgba(148,163,184,0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, padT); ctx.lineTo(W - padR, padT);
        ctx.moveTo(padL, padT + plotH); ctx.lineTo(W - padR, padT + plotH);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(padL, yOf(0)); ctx.lineTo(W - padR, yOf(0)); ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#64748b';
        ctx.font = '10px monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(maxV), padL - 6, padT);
        ctx.fillText('0', padL - 6, yOf(0));
        if (minV < 0) ctx.fillText(String(minV), padL - 6, padT + plotH);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (var idx = 0; idx < nums.length; idx += 1) {
          ctx.fillStyle = idx < chartPoints.length ? '#94a3b8' : '#475569';
          ctx.fillText(String(nums[idx]), xOf(idx), H - padB + 6);
        }

        if (!chartPoints.length) {
          ctx.fillStyle = '#64748b';
          ctx.font = '12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Step forward to plot the trajectory', W / 2, H / 2 - 8);
          return;
        }

        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        chartPoints.forEach(function (p, i) {
          var x = xOf(i), y = yOf(p.res);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        chartPoints.forEach(function (p, i) {
          var x = xOf(i), y = yOf(p.total);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();

        chartPoints.forEach(function (p, i) {
          var x = xOf(i), y = yOf(p.total);
          ctx.beginPath();
          ctx.arc(x, y, p.isNewMax ? 5 : 3.5, 0, Math.PI * 2);
          ctx.fillStyle = p.isNewMax ? '#10b981' : p.wasReset ? '#f43f5e' : '#38bdf8';
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
      }

      function renderGridStage(step) {
        var grid = step.grid;
        if (!grid) {
          return renderArrayScanStage(step);
        }
        var hlMap = {
          placed: 'bg-sky-500/25 border-sky-400 text-sky-200 ring-2 ring-sky-400/70',
          safe: 'bg-emerald-500/30 border-emerald-400 text-emerald-100 ring-2 ring-emerald-400',
          conflict: 'bg-rose-500/30 border-rose-400 text-rose-200 ring-2 ring-rose-400',
          current: 'bg-amber-500/25 border-amber-400 text-amber-200 ring-2 ring-amber-400',
          found: 'bg-emerald-500/35 border-emerald-300 text-emerald-100 ring-2 ring-emerald-300',
          prev: 'bg-sky-500/20 border-sky-400/80 text-sky-100',
          dependency: 'bg-indigo-500/25 border-indigo-400 text-indigo-100',
          result: 'bg-emerald-500/30 border-emerald-400 text-emerald-100 ring-2 ring-emerald-400',
          compare: 'bg-indigo-500/25 border-indigo-400 text-indigo-200',
          dim: 'bg-slate-950/90 border-slate-800/60 text-slate-600 opacity-45'
        };
        var alg = (config.meta && config.meta.algorithm ? String(config.meta.algorithm) : '').toLowerCase();
        var lbl = (grid.label ? String(grid.label) : '').toLowerCase();
        var isChess = alg.indexOf('queen') !== -1 || lbl.indexOf('chess') !== -1 || lbl.indexOf('queen') !== -1;
        var hasHeaders = Array.isArray(grid.rowHeaders) || Array.isArray(grid.colHeaders);
        var headerRowHtml = hasHeaders
          ? '<div class="flex items-center gap-1">' +
            '<span class="w-16 text-right pr-2 text-[10px] font-mono text-slate-500"></span>' +
            Array.apply(null, Array(grid.cols)).map(function (_, c) {
              var ch = grid.colHeaders && grid.colHeaders[c] ? grid.colHeaders[c] : ('c' + c);
              return '<span class="min-w-[3rem] text-center text-[10px] font-mono text-slate-400">' + esc(ch) + '</span>';
            }).join('') + '</div>'
          : '';
        var rowsHtml = headerRowHtml;
        for (var r = 0; r < grid.rows; r += 1) {
          var colsHtml = '';
          for (var c = 0; c < grid.cols; c += 1) {
            var val = grid.cells && grid.cells[r] ? grid.cells[r][c] : null;
            var hk = grid.hl ? grid.hl[r + ',' + c] : null;
            var baseCls = isChess
              ? (((r + c) % 2 === 1) ? 'bg-slate-950/95 border-slate-800 text-slate-200' : 'bg-slate-800/65 border-slate-700/70 text-slate-100')
              : 'bg-slate-900 border-slate-800 text-slate-200';
            var cls = hk && hlMap[hk] ? hlMap[hk] : baseCls;
            var sizeCls = hasHeaders ? 'min-w-[3rem] h-10 px-2 text-xs' : (grid.cols <= 4 ? 'w-14 h-14 text-2xl' : 'w-10 h-10 text-base');
            var content = val !== null && val !== undefined ? esc(val) : (isChess && hk === 'conflict' ? '<span class="text-rose-300 text-xs font-bold">✕</span>' : (!isChess ? '<span class="text-slate-600 text-xs">·</span>' : ''));
            colsHtml += '<div class="' + sizeCls + ' rounded-lg border font-mono font-bold flex items-center justify-center ' + cls + '">' + content + '</div>';
          }
          var rLbl = grid.rowHeaders && grid.rowHeaders[r] ? grid.rowHeaders[r] : String(r);
          rowsHtml += '<div class="flex items-center gap-1">' +
            '<span class="' + (hasHeaders ? 'w-16' : 'w-5') + ' text-right pr-1.5 text-[10px] font-mono text-slate-400">' + esc(rLbl) + '</span>' +
            colsHtml + '</div>';
        }
        var stackHtml = (step.stack && step.stack.length)
          ? '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3">' +
            '<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-bold uppercase tracking-wider text-slate-400 m-0">Call Stack</h2>' +
            '<span class="text-[11px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">Depth ' + step.stack.length + '</span></div>' +
            '<div class="flex flex-col-reverse gap-1.5 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3">' +
            step.stack.map(function (frame, i) {
              var isTop = i === step.stack.length - 1;
              return '<div class="px-3 py-2 rounded-lg font-mono text-xs flex items-center justify-between gap-2 border ' +
                (isTop ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200 font-semibold' : 'bg-slate-900 border-slate-800 text-slate-300') + '">' +
                '<span>' + esc(frame) + '</span>' +
                '<span class="text-[10px] text-slate-400">' + (isTop ? 'ACTIVE' : '#' + (i + 1)) + '</span></div>';
            }).join('') + '</div></div>'
          : '';
        return '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3">' +
          '<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-bold uppercase tracking-wider text-slate-400 m-0">' + esc(grid.label || (isChess ? 'Chessboard' : '2D Grid')) + '</h2>' +
          '<span class="text-[11px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">' + grid.rows + '×' + grid.cols + '</span></div>' +
          '<div class="w-full overflow-x-auto bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 flex justify-center"><div class="inline-flex flex-col gap-1">' + rowsHtml + '</div></div></div>' +
          stackHtml;
      }

      function renderLinkedListStage(step) {
        var ll = step.linkedList;
        if (!ll || !ll.nodes) return renderArrayScanStage(step);
        var ptrMap = {};
        (ll.pointers || []).forEach(function (p) {
          if (!p.nodeId) return;
          ptrMap[p.nodeId] = ptrMap[p.nodeId] || [];
          ptrMap[p.nodeId].push(p);
        });
        var byId = {};
        ll.nodes.forEach(function (n) { byId[n.id] = n; });
        var ordered = [];
        var seen = {};
        var cur = (ll.headId && byId[ll.headId]) || ll.nodes[0];
        while (cur && !seen[cur.id]) {
          seen[cur.id] = true;
          ordered.push(cur);
          cur = cur.nextId ? byId[cur.nextId] : null;
        }
        ll.nodes.forEach(function (n) { if (!seen[n.id]) ordered.push(n); });
        var hlMap = {
          current: 'bg-amber-500/20 border-amber-400 text-amber-100',
          visited: 'bg-sky-500/15 border-sky-400/70 text-sky-200',
          insert: 'bg-emerald-500/25 border-emerald-400 text-emerald-100',
          'delete': 'bg-rose-500/25 border-rose-400 text-rose-200',
          swap: 'bg-indigo-500/25 border-indigo-400 text-indigo-100',
          found: 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
        };
        var itemsHtml = ordered.map(function (n) {
          var ptrs = (ptrMap[n.id] || []).map(function (p) {
            return '<span class="px-1.5 py-0.5 text-[10px] font-bold font-mono rounded ' + (POINTER_BADGE[p.color] || POINTER_BADGE.sky) + '">' + esc(p.name) + '</span>';
          }).join(' ');
          var nxt = n.nextId && byId[n.nextId] ? byId[n.nextId].value : 'null';
          var cls = hlMap[n.hl] || 'bg-slate-900 border-slate-700 text-slate-200';
          return '<div class="flex items-center gap-2">' +
            '<div class="flex flex-col items-center gap-1">' +
            '<div class="min-h-[1rem] flex gap-1">' + ptrs + '</div>' +
            '<div class="flex rounded-xl border font-mono overflow-hidden ' + cls + '">' +
            '<div class="px-3 py-2 font-bold">' + esc(n.value) + '</div>' +
            '<div class="px-2 py-2 border-l border-slate-700 text-xs text-sky-300">' + esc(nxt) + '</div>' +
            '</div></div><span class="text-sky-400 font-mono font-bold mt-3">' + (n.nextId ? '→' : '→ null') + '</span></div>';
        }).join('');
        return '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3">' +
          '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">Linked List & Next Pointers</h2>' +
          '<div class="flex flex-wrap items-center justify-center gap-3 bg-slate-950/60 border border-slate-800/80 rounded-xl p-5">' + itemsHtml + '</div></div>';
      }

      function renderTreeStage(step) {
        var ts = step.treeState;
        if (!ts || !ts.nodes || !ts.nodes.length) return renderArrayScanStage(step);
        var byId = {};
        var childIds = {};
        ts.nodes.forEach(function (n) {
          byId[n.id] = n;
          if (n.leftId) childIds[n.leftId] = true;
          if (n.rightId) childIds[n.rightId] = true;
        });
        var root = (ts.rootId && byId[ts.rootId]) || ts.nodes.filter(function (n) { return !childIds[n.id]; })[0] || ts.nodes[0];
        var coords = {};
        var slot = 0, maxD = 0, vis = {};
        function dfs(id, d) {
          if (!id || vis[id] || !byId[id]) return;
          vis[id] = true;
          if (d > maxD) maxD = d;
          dfs(byId[id].leftId, d + 1);
          coords[id] = { x: 55 + slot * 64, y: 42 + d * 70 };
          slot += 1;
          dfs(byId[id].rightId, d + 1);
        }
        dfs(root.id, 0);
        var w = Math.max(400, slot * 64 + 60), h = Math.max(180, (maxD + 1) * 70 + 40);
        var linesHtml = '';
        ts.nodes.forEach(function (n) {
          var p = coords[n.id];
          if (!p) return;
          [n.leftId, n.rightId].forEach(function (cid) {
            if (cid && coords[cid]) {
              linesHtml += '<line x1="' + p.x + '" y1="' + p.y + '" x2="' + coords[cid].x + '" y2="' + coords[cid].y + '" stroke="#475569" stroke-width="2" />';
            }
          });
        });
        var nodesHtml = ts.nodes.map(function (n) {
          var p = coords[n.id] || { x: 60, y: 42 };
          var col = n.hl === 'current' ? '#fbbf24' : (n.hl === 'found' || n.hl === 'sorted' ? '#34d399' : (n.hl === 'visited' ? '#38bdf8' : '#334155'));
          var bg = n.hl === 'current' ? '#78350f' : (n.hl === 'found' || n.hl === 'sorted' ? '#064e3b' : (n.hl === 'visited' ? '#0c4a6e' : '#0f172a'));
          return '<circle cx="' + p.x + '" cy="' + p.y + '" r="20" fill="' + bg + '" stroke="' + col + '" stroke-width="2.5" />' +
            '<text x="' + p.x + '" y="' + (p.y + 4) + '" text-anchor="middle" fill="#e2e8f0" font-size="12" font-family="monospace" font-weight="700">' + esc(n.value) + '</text>';
        }).join('');
        return '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3">' +
          '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">Binary Tree / BST</h2>' +
          '<div class="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 flex justify-center overflow-x-auto">' +
          '<svg viewBox="0 0 ' + w + ' ' + h + '" class="w-full max-w-[620px] h-auto">' + linesHtml + nodesHtml + '</svg></div></div>';
      }

      function renderGraphStage(step) {
        var gs = step.graphState;
        if (!gs || !gs.nodes || !gs.nodes.length) return renderArrayScanStage(step);
        var pos = {};
        gs.nodes.forEach(function (n, idx) {
          pos[n.id] = (typeof n.x === 'number' && typeof n.y === 'number')
            ? { x: n.x, y: n.y }
            : { x: 250 + 150 * Math.cos((2 * Math.PI * idx) / gs.nodes.length), y: 135 + 85 * Math.sin((2 * Math.PI * idx) / gs.nodes.length) };
        });
        var edgesHtml = (gs.edges || []).map(function (e) {
          var p1 = pos[e.from], p2 = pos[e.to];
          if (!p1 || !p2) return '';
          var st = e.hl === 'path' ? '#34d399' : (e.hl === 'current' ? '#fbbf24' : (e.hl === 'visited' ? '#0ea5e9' : '#334155'));
          var mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
          var wLbl = e.weight !== undefined ? '<circle cx="' + mx + '" cy="' + my + '" r="10" fill="#020617" stroke="#334155"/><text x="' + mx + '" y="' + (my + 3.5) + '" text-anchor="middle" fill="#cbd5e1" font-size="10" font-family="monospace">' + esc(e.weight) + '</text>' : '';
          return '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '" stroke="' + st + '" stroke-width="2.5" />' + wLbl;
        }).join('');
        var nodesHtml = gs.nodes.map(function (n) {
          var p = pos[n.id];
          var st = n.hl === 'current' ? '#fbbf24' : (n.hl === 'visited' || n.hl === 'found' ? '#34d399' : (n.hl === 'frontier' ? '#38bdf8' : '#475569'));
          var bg = n.hl === 'current' ? '#78350f' : (n.hl === 'visited' || n.hl === 'found' ? '#064e3b' : (n.hl === 'frontier' ? '#0c4a6e' : '#0f172a'));
          return '<circle cx="' + p.x + '" cy="' + p.y + '" r="21" fill="' + bg + '" stroke="' + st + '" stroke-width="2.5" />' +
            '<text x="' + p.x + '" y="' + (p.y + 4) + '" text-anchor="middle" fill="#f8fafc" font-size="12" font-family="monospace" font-weight="700">' + esc(n.label) + '</text>';
        }).join('');
        return '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3">' +
          '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">Graph Topology</h2>' +
          '<div class="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 flex justify-center overflow-x-auto">' +
          '<svg viewBox="0 0 500 265" class="w-full max-w-[600px] h-auto">' + edgesHtml + nodesHtml + '</svg></div>' +
          '<div class="text-xs font-mono text-slate-300 flex flex-wrap gap-4"><span>Visited: [' + esc((gs.visited || []).join(', ')) + ']</span><span>Frontier: [' + esc((gs.frontier || []).join(', ')) + ']</span></div></div>';
      }

      function renderRecursionTreeStage(step) {
        var rt = step.recursionTree;
        if (!rt || !rt.nodes || !rt.nodes.length) return renderArrayScanStage(step);
        var childrenMap = {}, roots = [];
        rt.nodes.forEach(function (n) {
          if (!n.parentId) roots.push(n);
          else { childrenMap[n.parentId] = childrenMap[n.parentId] || []; childrenMap[n.parentId].push(n); }
        });
        if (!roots.length) roots = [rt.nodes[0]];
        var coords = {}, leafX = 65, maxD = 0, vis = {};
        function place(node, d) {
          if (vis[node.id]) return leafX;
          vis[node.id] = true;
          if (d > maxD) maxD = d;
          var kids = childrenMap[node.id] || [];
          var x;
          if (!kids.length) { x = leafX; leafX += 110; }
          else {
            var xs = kids.map(function (k) { return place(k, d + 1); });
            x = (xs[0] + xs[xs.length - 1]) / 2;
          }
          coords[node.id] = { x: x, y: 36 + d * 60 };
          return x;
        }
        roots.forEach(function (r) { place(r, 0); });
        var w = Math.max(420, leafX + 30), h = Math.max(180, (maxD + 1) * 60 + 34);
        var edgesHtml = rt.nodes.map(function (n) {
          if (!n.parentId || !coords[n.parentId] || !coords[n.id]) return '';
          var p = coords[n.parentId], c = coords[n.id];
          return '<line x1="' + p.x + '" y1="' + (p.y + 14) + '" x2="' + c.x + '" y2="' + (c.y - 14) + '" stroke="#475569" stroke-width="1.75" />';
        }).join('');
        var nodesHtml = rt.nodes.map(function (n) {
          var p = coords[n.id] || { x: 65, y: 36 };
          var st = n.status === 'active' ? '#fbbf24' : (n.status === 'returned' ? '#34d399' : '#64748b');
          var bg = n.status === 'active' ? '#78350f' : (n.status === 'returned' ? '#064e3b' : '#1e293b');
          return '<rect x="' + (p.x - 44) + '" y="' + (p.y - 14) + '" width="88" height="28" rx="7" fill="' + bg + '" stroke="' + st + '" stroke-width="2" />' +
            '<text x="' + p.x + '" y="' + (p.y + 4) + '" text-anchor="middle" fill="#f8fafc" font-size="11" font-family="monospace">' + esc(n.label) + '</text>';
        }).join('');
        return '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3">' +
          '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">Recursion Call Tree</h2>' +
          '<div class="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 flex justify-center overflow-x-auto">' +
          '<svg viewBox="0 0 ' + w + ' ' + h + '" class="w-full max-w-[680px] h-auto">' + edgesHtml + nodesHtml + '</svg></div></div>';
      }

      function renderArrayScanStage(step) {
        if (!nums.length) {
          var stackHtml = (step.stack && step.stack.length)
            ? '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3 min-w-0 overflow-hidden">' +
              '<div class="flex items-center justify-between gap-2 min-w-0"><h2 class="text-xs font-bold uppercase tracking-wider text-slate-400 m-0 truncate">Call Stack</h2>' +
              '<span class="text-[11px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shrink-0">Depth ' + step.stack.length + '</span></div>' +
              '<div class="flex flex-col-reverse gap-1.5 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 min-w-0">' +
              step.stack.map(function (frame, i) {
                var isTop = i === step.stack.length - 1;
                return '<div class="px-3 py-2 rounded-lg font-mono text-xs flex items-center justify-between gap-2 border min-w-0 overflow-hidden ' +
                  (isTop ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200 font-semibold' : 'bg-slate-900 border-slate-800 text-slate-300') + '">' +
                  '<span class="truncate min-w-0">' + esc(frame) + '</span>' +
                  '<span class="text-[10px] text-slate-400 shrink-0">' + (isTop ? 'ACTIVE' : '#' + (i + 1)) + '</span></div>';
              }).join('') + '</div></div>'
            : '';
          return stackHtml +
            '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-2.5 min-w-0 overflow-hidden">' +
            '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400 m-0">Execution State</h2>' +
            '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs min-w-0">' +
            (config.watchVars || []).map(function (w) {
              var rawVal = step.vars ? step.vars[w.name] : null;
              return '<div class="bg-slate-950/70 border border-slate-800/90 rounded-xl px-3 py-2 flex items-center justify-between gap-2 min-w-0 overflow-hidden">' +
                '<span class="font-mono text-slate-400 truncate min-w-0">' + esc(w.name) + '</span>' +
                '<span class="font-mono font-semibold text-sky-300 shrink-0 text-right truncate max-w-[45%]">' + esc(rawVal === null || rawVal === undefined ? '—' : rawVal) + '</span></div>';
            }).join('') +
            '</div></div>';
        }
        var arrayHtml = nums.map(function (val, idx) {
          var isCurrent = step.currentIndex === idx;
          var inActive = step.activeRange && idx >= step.activeRange[0] && idx <= step.activeRange[1];
          var inBest = step.bestRange && idx >= step.bestRange[0] && idx <= step.bestRange[1];
          var boxBase = 'relative flex flex-col items-center justify-center w-12 sm:w-14 h-14 sm:h-16 rounded-xl font-mono transition-all duration-200 ';
          var boxBg = inActive ? 'bg-sky-500/20 text-white ' : 'bg-slate-900 text-slate-300 ';
          var boxRing = inBest ? 'ring-2 ring-emerald-400 shadow-lg shadow-emerald-500/10 ' : (inActive ? 'border border-sky-400/60 ' : 'border border-slate-800 ');
          var curRing = isCurrent ? 'scale-105 -translate-y-1 bg-amber-500/20 border-amber-400 ' : '';
          var valColor = val < 0 ? 'text-rose-300' : val > 0 ? 'text-emerald-300' : 'text-slate-200';
          var topPointer = isCurrent ? '<span class="px-1.5 py-0.5 text-[10px] font-bold font-mono rounded bg-amber-400 text-slate-950 shadow">n</span>' : '';
          var bestBadge = inBest ? '<span class="text-[9px] font-bold text-emerald-400 uppercase">' + esc((config.labels && config.labels.bestBadgeText) || 'BEST') + '</span>' : '';
          return '<div class="flex flex-col items-center gap-1.5">' +
            '<div class="h-4 flex items-center justify-center">' + topPointer + '</div>' +
            '<div class="' + boxBase + boxBg + boxRing + curRing + '">' +
            '<span class="text-base sm:text-lg font-bold ' + (isCurrent ? 'text-amber-300' : valColor) + '">' + esc(val) + '</span>' +
            '<span class="text-[10px] text-slate-500">[' + idx + ']</span>' +
            '</div><div class="h-4 flex items-center justify-center">' + bestBadge + '</div></div>';
        }).join('');

        var chartHtml = (config.chart && config.chart.enabled)
          ? '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl">' +
            '<div class="flex items-center justify-between mb-3">' +
            '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">Trajectory Over Iterations</h2>' +
            '<span class="text-[11px] text-slate-500 font-mono">x-axis: ' + esc(config.chart.xAxisLabel || 'index') + '</span>' +
            '</div><div class="relative h-44 w-full"><canvas id="trajectory-canvas" class="w-full h-full"></canvas></div></div>'
          : '';

        return '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-4">' +
          '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">Array & Subarray Windows</h2>' +
          '<div class="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 py-4 px-2 min-h-[140px] max-w-full bg-slate-950/60 rounded-xl border border-slate-800/80">' + arrayHtml + '</div></div>' +
          chartHtml;
      }

      function render() {
        var step = steps[currentStepIndex];
        var ext = config.meta.language === 'python' ? 'py' : 'js';
        var pct = steps.length > 1 ? Math.round((currentStepIndex / (steps.length - 1)) * 100) : 100;

        var rawCode = config.code || [];
        var nonEmptyLevels = rawCode
          .filter(function (c) { return String(c.html || '').replace(/<[^>]+>/g, '').trim().length > 0; })
          .map(function (c) { return Number(c.indent || 0); });
        var minCodeIndent = nonEmptyLevels.length ? Math.min.apply(null, nonEmptyLevels) : 0;

        var codeHtml = rawCode.map(function (item) {
          var active = item.line === step.line;
          var activeClasses =
            step.eventType === 'reset' || step.eventType === 'swap'
              ? 'bg-rose-500/15 border-rose-400'
              : (step.eventType === 'new-max' || step.eventType === 'done')
              ? 'bg-emerald-500/15 border-emerald-400'
              : 'bg-indigo-500/15 border-indigo-400';
          var strippedHtml = String(item.html || '')
            .replace(/^[ \t\r\n\u00A0]+/, '')
            .replace(/^(<span\b[^>]*>)[ \t\r\n\u00A0]+/i, '$1');
          var isBlank = strippedHtml.replace(/<[^>]+>/g, '').trim().length === 0;
          var level = isBlank ? 0 : Math.max(0, Math.min(5, Number(item.indent || 0) - minCodeIndent));
          return '<div class="flex items-center px-3 py-0.5 border-l-2 ' +
            (active ? activeClasses : 'border-transparent') + '">' +
            '<span class="w-7 text-right pr-3 text-slate-600 select-none shrink-0 text-xs leading-5">' + item.line + '</span>' +
            '<span class="w-4 text-indigo-400 font-bold select-none shrink-0 leading-5">' + (active ? '▶' : '') + '</span>' +
            '<pre class="m-0 p-0 bg-transparent border-0 font-mono text-[13px] leading-5 whitespace-pre text-slate-200" style="margin:0;padding:0;padding-left:' + (level * 12) + 'px;background:transparent;border:0;line-height:20px;font-size:13px;tab-size:2">' +
            (isBlank ? ' ' : strippedHtml) + '</pre></div>';
        }).join('');

        var watchCount = (config.watchVars || []).length;
        var watchCols = watchCount >= 4 ? 'grid-cols-2' : watchCount === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2';
        var watchHtml = (config.watchVars || []).map(function (w) {
          var rawVal = step.vars ? step.vars[w.name] : null;
          var display = rawVal === null || rawVal === undefined ? '—' : String(rawVal);
          var delta = step.varDeltas && step.varDeltas[w.name];
          return '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 shadow-lg min-w-0 overflow-hidden">' +
            '<div class="flex items-center justify-between gap-2 mb-1 min-w-0">' +
            '<span class="text-[11px] font-mono uppercase tracking-wider ' + (COLOR_TEXT[w.color] || 'text-slate-300') + ' font-bold shrink-0">' + esc(w.name) + '</span>' +
            '<span class="text-[10px] font-mono text-slate-400 truncate min-w-0 text-right">' + esc(w.sublabel) + '</span>' +
            '</div>' +
            '<div class="text-xl sm:text-2xl font-bold font-mono text-white truncate">' + esc(display) + '</div>' +
            '<div class="text-[11px] text-slate-400 mt-1 h-4 truncate">' + esc(delta || '') + '</div>' +
            '</div>';
        }).join('');

        var badgeHtml = step.badge
          ? '<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ' + (BADGE_CLASS[step.badge.color] || BADGE_CLASS.slate) + '">' + esc(step.badge.text) + '</span>'
          : '';

        var speedButtons = [
          { label: '0.5x', ms: 1300 },
          { label: '1x', ms: 750 },
          { label: '2x', ms: 350 }
        ].map(function (opt) {
          var cls = playbackSpeed === opt.ms ? 'bg-slate-700 text-white font-semibold' : 'text-slate-400 hover:text-white';
          return '<button data-speed="' + opt.ms + '" class="px-2 py-1 text-[11px] font-mono rounded-lg transition ' + cls + '">' + opt.label + '</button>';
        }).join('');

        var stageHtml = template === 'linked-list'
          ? renderLinkedListStage(step)
          : template === 'tree'
          ? renderTreeStage(step)
          : template === 'graph'
          ? renderGraphStage(step)
          : template === 'recursion-tree'
          ? renderRecursionTreeStage(step)
          : template === 'dp-table' || template === 'grid' || step.grid
          ? renderGridStage(step)
          : template === 'sort'
          ? renderSortStage(step)
          : template === 'search'
          ? renderSearchOrTwoPointerStage(step, true)
          : template === 'two-pointer'
          ? renderSearchOrTwoPointerStage(step, false)
          : renderArrayScanStage(step);

        var outputHtml = (step.output && step.output.length)
          ? '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">' +
            '<h2 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Output</h2>' +
            '<div class="font-mono text-xs text-emerald-300 bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2">' +
            step.output.map(esc).join(' ') + '</div></div>'
          : '';

        root.innerHTML =
          '<header class="border-b border-slate-800/80 bg-slate-900/70 backdrop-blur-md sticky top-0 z-30">' +
          '<div class="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">' +
          '<div><h1 class="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">' +
          esc(config.meta.title) +
          '<span class="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">' +
          esc(config.meta.timeComplexity) + ' Time · ' + esc(config.meta.spaceComplexity) + ' Space</span></h1>' +
          '<p class="text-xs text-slate-400">Interactive line-by-line execution trace for <code class="text-slate-300">' + esc(config.meta.functionName) + '</code></p></div></div></header>' +
          '<main class="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5">' +
          '<section class="lg:col-span-5 min-w-0 flex flex-col gap-4">' +
          '<div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">' +
          '<div class="px-4 py-2.5 bg-slate-800/60 border-b border-slate-800 flex items-center justify-between">' +
          '<span class="text-xs font-mono text-slate-400">solution.' + ext + '</span>' +
          '<span class="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-lg bg-slate-950 text-indigo-400 border border-slate-800">Step ' + (currentStepIndex + 1) + ' / ' + steps.length + '</span></div>' +
          '<div class="w-full overflow-x-auto select-none"><div class="min-w-full w-max py-2 font-mono text-[13px] leading-5">' + codeHtml + '</div></div></div>' +
          '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col gap-3.5">' +
          '<div class="flex flex-col gap-1.5"><div class="flex justify-between text-[11px] font-medium text-slate-400"><span>Execution Timeline</span><span>' + pct + '%</span></div>' +
          '<input id="step-scrub" type="range" min="0" max="' + (steps.length - 1) + '" value="' + currentStepIndex + '" class="w-full h-1.5 bg-slate-800 rounded-lg cursor-pointer accent-indigo-500" /></div>' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="flex items-center gap-1.5">' +
          '<button id="btn-reset" class="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/80 transition">⟲</button>' +
          '<button id="btn-back" ' + (currentStepIndex === 0 ? 'disabled ' : '') + 'class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700/80 text-xs font-semibold transition">◀ Back</button>' +
          '<button id="btn-play" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition">' + (isPlaying ? '⏸ Pause' : '▶ Play') + '</button>' +
          '<button id="btn-next" ' + (currentStepIndex === steps.length - 1 ? 'disabled ' : '') + 'class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700/80 text-xs font-semibold transition">Next ▶</button>' +
          '</div><div class="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700/70">' + speedButtons + '</div></div></div></section>' +
          '<section class="lg:col-span-7 min-w-0 flex flex-col gap-4">' +
          '<div class="bg-gradient-to-r from-indigo-950/70 via-slate-900 to-slate-900 border border-indigo-500/30 rounded-2xl p-4 shadow-lg">' +
          '<div class="flex items-center gap-2 mb-1"><span class="text-xs font-bold uppercase tracking-wider text-indigo-300">' + esc(step.title) + '</span>' + badgeHtml + '</div>' +
          '<p class="text-sm text-slate-200 leading-relaxed">' + step.explanation + '</p></div>' +
          '<div class="grid gap-3 ' + watchCols + '">' + watchHtml + '</div>' +
          stageHtml + outputHtml + '</section></main>';

        var scrub = document.getElementById('step-scrub');
        if (scrub) scrub.addEventListener('input', function (e) { stopPlay(); currentStepIndex = Number(e.target.value); render(); });
        var btnReset = document.getElementById('btn-reset');
        if (btnReset) btnReset.addEventListener('click', function () { stopPlay(); currentStepIndex = 0; render(); });
        var btnBack = document.getElementById('btn-back');
        if (btnBack) btnBack.addEventListener('click', function () { stopPlay(); currentStepIndex = Math.max(0, currentStepIndex - 1); render(); });
        var btnNext = document.getElementById('btn-next');
        if (btnNext) btnNext.addEventListener('click', function () { stopPlay(); currentStepIndex = Math.min(steps.length - 1, currentStepIndex + 1); render(); });
        var btnPlay = document.getElementById('btn-play');
        if (btnPlay) btnPlay.addEventListener('click', function () { if (isPlaying) { stopPlay(); render(); } else { startPlay(); render(); } });

        root.querySelectorAll('[data-speed]').forEach(function (el) {
          el.addEventListener('click', function () {
            playbackSpeed = Number(el.getAttribute('data-speed')) || 750;
            if (isPlaying) startPlay();
            render();
          });
        });

        drawChart(document.getElementById('trajectory-canvas'));
      }

      document.addEventListener('keydown', function (e) {
        if (e.code === 'Space') { e.preventDefault(); if (isPlaying) { stopPlay(); render(); } else { startPlay(); render(); } }
        if (e.key === 'ArrowRight') { e.preventDefault(); stopPlay(); currentStepIndex = Math.min(steps.length - 1, currentStepIndex + 1); render(); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); stopPlay(); currentStepIndex = Math.max(0, currentStepIndex - 1); render(); }
        if (e.key === 'r' || e.key === 'R') { e.preventDefault(); stopPlay(); currentStepIndex = 0; render(); }
      });

      window.addEventListener('resize', function () {
        drawChart(document.getElementById('trajectory-canvas'));
      });

      render();
    })();
  </script>
</body>
</html>`;
}

export function downloadStandaloneHtml(config: VisualizerConfig): string {
  const filename = buildStandaloneFilename(config);
  const html = createStandaloneHtml(config);
  const canUseBlobUrl =
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function';

  const url = canUseBlobUrl
    ? URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
    : `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';

  const parent = document.body ?? document.documentElement;
  parent?.appendChild(anchor);
  anchor.click();
  if (typeof anchor.remove === 'function') {
    anchor.remove();
  } else {
    parent?.removeChild(anchor);
  }

  if (canUseBlobUrl && url.startsWith('blob:') && typeof URL.revokeObjectURL === 'function') {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return filename;
}
