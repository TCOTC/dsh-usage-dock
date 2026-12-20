window.__ModuleLoader__.load({
  id: 'dsh-usage-dock',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    var react = require('react');
    var reactDom = require('react-dom');
    var NS = 'dsh-usage-dock';
    var COST_KEY = 'usageCostDock';

    var zh = {
      pill: '费用 {amount}',
      aria: '费用估算：{amount}',
      ariaScope: '费用估算：{amount}，含 {count} 个子 agent',
      pillLoading: '费用计算中…',
      pillUnavailable: '费用暂不可用',
      statusLoading: '正在读取子 agent 的费用。',
      statusUnavailable: '部分子 agent 的费用无法完整读取，暂不显示合计。',
      statusUnsupported: '有子 agent 使用了未定价的模型供应商，无法显示完整合计。',
      statusExternal: '含由外部 provider 管理的子 agent，无法用 DSH 投影计价。',
      statusFailed: '有 {count} 个子 agent 的费用暂时无法读取。',
      title: '费用估算',
      'row.uncached': '未缓存输入',
      'row.cacheRead': '缓存读取',
      'row.output': '输出',
      perMillion: '百万 tok',
      infoLabel: '查看计价说明',
      infoTitle: '计价说明',
      infoRule: '每条模型回复按发生时刻单独计价；统计当前会话及其全部子 agent。',
      infoSubagents: '其中 {count} 个子 agent 合计 {amount}。',
      infoPeak: '高峰时段：北京时间法定工作日 9:00‑12:00、14:00‑18:00，按标准价计费。',
      infoOffPeak: '优惠时段：其余时间，按标准价的一半计费。',
      infoAllPeak: '本会话全部按高峰时段的标准价计费。',
      infoAllOffPeak: '本会话全部按优惠时段价计费：标准价的一半。',
      infoMixed: '本会话：高峰时段 {peak}，优惠时段 {offPeak}。',
      infoStats: '共 {count} 次模型回复参与计价，缓存命中 {percent}。',
      infoStatsNoHit: '共 {count} 次模型回复参与计价。',
      infoDisclaimer: '费用为估算值，实际账单以 DeepSeek 为准。'
    };

    var en = {
      pill: 'Cost {amount}',
      aria: 'Estimated cost: {amount}',
      ariaScope: 'Estimated cost: {amount}, including {count} subagent(s)',
      pillLoading: 'Cost loading…',
      pillUnavailable: 'Cost unavailable',
      statusLoading: 'Reading subagent costs.',
      statusUnavailable: 'Some subagent costs cannot be read, so no total is shown.',
      statusUnsupported: 'A subagent used an unpriced model provider, so the full total is unavailable.',
      statusExternal: 'This conversation includes an external-provider subagent that has no DSH cost projection.',
      statusFailed: 'Costs for {count} subagent(s) could not be read.',
      title: 'Estimated cost',
      'row.uncached': 'Uncached input',
      'row.cacheRead': 'Cache read',
      'row.output': 'Output',
      perMillion: 'M tok',
      infoLabel: 'About cost calculation',
      infoTitle: 'About cost calculation',
      infoRule: 'Each model reply is priced at the time it was sent; the total covers this conversation and all of its subagents.',
      infoSubagents: '{count} subagent(s) included: {amount}.',
      infoPeak: 'Peak: Beijing statutory working days 09:00‑12:00 and 14:00‑18:00, at the standard rate.',
      infoOffPeak: 'Off-peak: all other times, at half the standard rate.',
      infoAllPeak: 'Every reply in this conversation was billed at the peak standard rate.',
      infoAllOffPeak: 'Every reply in this conversation was billed at the off-peak rate: half the standard rate.',
      infoMixed: 'This conversation includes {peak} at the peak rate and {offPeak} at the off-peak rate.',
      infoStats: '{count} model replies priced · cache hit {percent}.',
      infoStatsNoHit: '{count} model replies priced.',
      infoDisclaimer: 'Estimate only; your DeepSeek bill is authoritative.'
    };

    /**
     * The dock copy follows the current Chat statistics pills. The dialog uses
     * the same shared surface tokens and anchor-positioned layout as the
     * shipped session statistics dialog, with plugin-owned class names.
     */
    var CSS = [
      '.dshu-root{display:inline-flex;min-width:0;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px);line-height:calc(20px + var(--dsh-content-font-delta-secondary,0px))}',
      '.dshu-pill{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;max-width:100%;padding:1px 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-variant-numeric:tabular-nums;line-height:inherit;white-space:nowrap}',
      '.dshu-pill svg{width:14px;height:14px;flex:none}',
      'button.dshu-pill{cursor:pointer}',
      'button.dshu-pill[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}',
      '@media (hover:hover){button.dshu-pill:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}}',
      '.dshu-label{min-width:0;overflow:hidden;text-overflow:ellipsis}',
      '.dshu-panel{position:fixed;z-index:1100;box-sizing:border-box;width:max-content;min-width:min(300px,calc(100vw - 24px));max-width:min(440px,calc(100vw - 24px));padding:16px;border:0;border-radius:var(--dsw-radius-lg);background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);cursor:default;max-height:calc(100dvh - 12px - max(12px,var(--dsh-frame-overlay-top,12px)));overflow-x:hidden;overflow-y:auto;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);position-area:none;top:max(12px,var(--dsh-frame-overlay-top,12px));bottom:calc(anchor(top) + 8px);left:anchor(left);right:12px;position-try-fallbacks:--dshu-stat-window,--dshu-stat-opposite,--dshu-stat-wide-opposite,--dshu-stat-tall,--dshu-stat-viewport;align-self:end;justify-self:start;height:fit-content;min-height:0;margin:0}',
      '.dshu-title{display:flex;justify-content:space-between;gap:16px;margin-bottom:8px;color:var(--dsw-alias-label-primary);font-weight:500}',
      '.dshu-titleLabel{display:inline-flex;align-items:center;gap:6px;min-width:0}',
      '.dshu-titleLabel svg{width:14px;height:14px;flex:none}',
      '.dshu-info{display:inline-flex;align-items:center;justify-content:center;flex:none;width:20px;height:20px;margin-left:-2px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);cursor:help}',
      'button.dshu-info:hover,button.dshu-info:focus-visible{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}',
      '.dshu-infoTip{position:fixed;z-index:1200;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;max-height:calc(100dvh - 24px);overflow:auto;padding:10px 12px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-tooltip-bg);color:var(--dsw-alias-tooltip-label);font-size:13px;line-height:20px;font-weight:400;text-align:left;white-space:normal;overflow-wrap:break-word;pointer-events:none;animation:dshu-tip-in 150ms var(--ds-ease-in-out)}',
      '.dshu-infoHeading{font-weight:600}',
      '.dshu-infoSession{display:flex;flex-direction:column;gap:1px;margin-top:2px}',
      '.dshu-infoDisclaimer{opacity:.78}',
      '@keyframes dshu-tip-in{from{opacity:0}}',
      '@media (prefers-reduced-motion:reduce){.dshu-infoTip{animation:none}}',
      '.dshu-titleValue{font-variant-numeric:tabular-nums}',
      '.dshu-titleRule{margin-bottom:10px;border-top:0.5px solid var(--dsw-alias-border-l2)}',
      '.dshu-details{display:grid;grid-template-columns:minmax(76px,auto) minmax(0,1fr);gap:6px 16px;margin:0;color:var(--dsw-alias-label-tertiary)}',
      '.dshu-details dt,.dshu-details dd{min-width:0;margin:0}',
      '.dshu-details dd{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;text-align:right}',
      '.dshu-rate{margin-left:6px;font-size:11px;white-space:nowrap}',
      '@position-try --dshu-stat-window{position-area:none;top:max(12px,var(--dsh-frame-overlay-top,12px));bottom:calc(anchor(top) + 8px);left:12px;right:12px;margin:0;align-self:safe end;justify-self:safe end}',
      '@position-try --dshu-stat-opposite{top:calc(anchor(bottom) + 8px);bottom:12px;align-self:start}',
      '@position-try --dshu-stat-wide-opposite{top:calc(anchor(bottom) + 8px);bottom:12px;left:12px;right:12px;align-self:start;justify-self:safe end}',
      '@position-try --dshu-stat-tall{position-area:none;top:max(12px,var(--dsh-frame-overlay-top,12px));bottom:12px;left:anchor(left);right:12px;margin:0;align-self:safe start;justify-self:start}',
      '@position-try --dshu-stat-viewport{position-area:none;inset:max(12px,var(--dsh-frame-overlay-top,12px)) 12px 12px;margin:0;align-self:safe start;justify-self:safe end}'
    ].join('\n');

    /** Decimal places needed to show a positive amount without rounding it to zero. */
    function moneyPlaces(n) {
      if (!Number.isFinite(n) || n <= 0) return 2;
      for (var d = 2; d <= 6; d += 1) {
        if (parseFloat(n.toFixed(d)) > 0) return d;
      }
      return 6;
    }

    /** CNY amount: widen decimals until the figure is honestly above zero. */
    function fmtMoney(n) {
      if (!Number.isFinite(n)) return '-';
      if (n <= 0) return '¥0.00';
      return '¥' + n.toFixed(moneyPlaces(n));
    }

    /** CNY per million tokens, at most four decimals and no trailing zeroes. */
    function fmtRate(rate) {
      if (!Number.isFinite(rate) || rate <= 0) return null;
      var text = rate.toFixed(4).replace(/\.?0+$/, '');
      if (parseFloat(text) <= 0) return '¥<0.0001';
      return '¥' + text;
    }

    /**
     * Round a set of amounts so they add up to the total exactly, at the
     * precision the total is shown with. The leftover units go to the largest
     * remainders, so the three bucket rows always agree with their header.
     */
    function moneySplit(total, weights) {
      var places = moneyPlaces(total);
      var unit = Math.pow(10, places);
      var sum = 0;
      var i;
      for (i = 0; i < weights.length; i += 1) sum += Math.max(0, Number(weights[i]) || 0);
      var scaled = Math.round(total * unit);
      var parts = [];
      var order = [];
      var used = 0;
      for (i = 0; i < weights.length; i += 1) {
        var exact = sum > 0 ? (scaled * Math.max(0, Number(weights[i]) || 0)) / sum : 0;
        var base = Math.floor(exact);
        parts.push(base);
        used += base;
        order.push({ index: i, rest: exact - base });
      }
      order.sort(function (a, b) { return b.rest - a.rest; });
      var left = sum > 0 ? scaled - used : 0;
      if (sum <= 0) parts[0] = scaled;
      for (i = 0; i < left && order.length > 0; i += 1) parts[order[i % order.length].index] += 1;
      var out = [];
      for (i = 0; i < parts.length; i += 1) out.push(parts[i] / unit);
      return out;
    }

    function moneyText(part, total) {
      return '¥' + part.toFixed(moneyPlaces(total));
    }

    /** Rate actually paid per million tokens for one bucket. */
    function rateOf(money, tokens) {
      if (!(money > 0) || !(tokens > 0)) return null;
      return fmtRate((money / tokens) * 1e6);
    }

    /** Cache-hit share of prompt-side input; precision widens only near 100%. */
    function hitText(cacheRead, promptSide) {
      if (promptSide <= 0 || cacheRead <= 0) return null;
      if (cacheRead >= promptSide) return '100%';
      var pct = (cacheRead / promptSide) * 100;
      if (Math.round(pct) < 100) return Math.round(pct) + '%';
      for (var d = 1; d <= 6; d += 1) {
        var text = pct.toFixed(d);
        if (parseFloat(text) < 100) return text + '%';
      }
      return '99.9999%';
    }

    /** Stable currency rounding for a sum of session views. */
    function roundCost(value) {
      return Math.max(0, Math.round(value * 1e12) / 1e12);
    }

    /** The zero total in the same shape as one usageCostDock wire view. */
    function emptyCostView() {
      return {
        supported: true,
        steps: 0,
        peakSteps: 0,
        offSteps: 0,
        totalCost: 0,
        peakCost: 0,
        offCost: 0,
        buckets: { uncached: 0, cacheRead: 0, output: 0 },
        tokens: { uncached: 0, cacheRead: 0, output: 0, cacheWrite: 0 }
      };
    }

    /** Add one already-priced session view into a tree total. */
    function addCostView(total, source) {
      total.steps += source.steps;
      total.peakSteps += source.peakSteps;
      total.offSteps += source.offSteps;
      total.peakCost = roundCost(total.peakCost + source.peakCost);
      total.offCost = roundCost(total.offCost + source.offCost);
      total.totalCost = roundCost(total.peakCost + total.offCost);
      total.buckets.uncached = roundCost(total.buckets.uncached + source.buckets.uncached);
      total.buckets.cacheRead = roundCost(total.buckets.cacheRead + source.buckets.cacheRead);
      total.buckets.output = roundCost(total.buckets.output + source.buckets.output);
      total.tokens.uncached += source.tokens.uncached;
      total.tokens.cacheRead += source.tokens.cacheRead;
      total.tokens.output += source.tokens.output;
      total.tokens.cacheWrite += source.tokens.cacheWrite;
    }

    /**
     * Fold the current Session and its priced descendants into one reading.
     *
     * Direct children come from the parent-owned subagentCatalog projection.
     * Each child read in turn yields its own catalog, so discovery walks the
     * whole tree without a separate host call. External provider entries have
     * no DSH session projection; they stay in `external` and make the tree
     * incomplete rather than silently leaving their spend out of a total.
     *
     * The result keeps loading and failure facts instead of silently summing a
     * partial tree: the caller only shows a total when `complete` is true.
     * @param rootId - current Session id.
     * @param rootView - current Session's usageCostDock view.
     * @param rootCatalog - current Session's direct subagentCatalog view.
     * @param projectionsBySession - client projection snapshots by Session id.
     * @returns aggregated view plus discovery/read state.
     */
    function aggregateCostTree(rootId, rootView, rootCatalog, projectionsBySession) {
      var result = {
        view: null,
        complete: false,
        subagentCount: 0,
        subagentCost: 0,
        pending: [],
        failed: [],
        unsupported: [],
        external: []
      };
      if (rootView === null || rootView === undefined) return result;
      if (rootView.supported !== true) {
        result.unsupported.push(rootId);
        return result;
      }

      var total = emptyCostView();
      addCostView(total, rootView);
      var visited = Object.create(null);
      visited[rootId] = true;
      var stack = [];
      var pushEntries = function (entries) {
        if (!Array.isArray(entries)) return;
        for (var index = entries.length - 1; index >= 0; index -= 1) stack.push(entries[index]);
      };
      pushEntries(rootCatalog);
      while (stack.length > 0) {
        var entry = stack.pop();
        if (entry === null || typeof entry !== 'object' || typeof entry.id !== 'string' || entry.id === '') continue;
        if (visited[entry.id]) continue;
        visited[entry.id] = true;
        if (entry.mode === 'external') {
          result.external.push(entry.id);
          continue;
        }
        var snapshot = projectionsBySession ? projectionsBySession[entry.id] : undefined;
        var values = snapshot ? snapshot.values : undefined;
        var childView = values ? values[COST_KEY] : undefined;
        if (childView !== undefined && childView !== null) {
          if (childView.supported !== true) {
            result.unsupported.push(entry.id);
            continue;
          }
          addCostView(total, childView);
          result.subagentCount += 1;
          result.subagentCost = roundCost(result.subagentCost + childView.totalCost);
          pushEntries(values.subagentCatalog);
        } else {
          var state = snapshot ? snapshot.state : undefined;
          if (state === 'ready' || state === 'error' || state === 'migration-required') {
            result.failed.push(entry.id);
          } else {
            result.pending.push(entry.id);
          }
        }
      }
      result.view = total;
      result.complete = result.pending.length === 0 && result.failed.length === 0
        && result.unsupported.length === 0 && result.external.length === 0;
      return result;
    }

    /** Visible placeholder while the subtree has no trustworthy total yet. */
    function treeStatusOf(tree, t) {
      if (tree.pending.length > 0) {
        return { text: t('pillLoading'), title: t('statusLoading') };
      }
      if (tree.unsupported.length > 0) {
        return { text: t('pillUnavailable'), title: t('statusUnsupported') };
      }
      if (tree.external.length > 0) {
        return { text: t('pillUnavailable'), title: t('statusExternal') };
      }
      if (tree.failed.length > 0) {
        return { text: t('pillUnavailable'), title: t('statusFailed', { count: tree.failed.length }) };
      }
      return null;
    }

    /** 14px currency mark in the same stroke grammar as the shipped stat icons. */
    function moneyIcon() {
      return react.createElement(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: 14,
          height: 14,
          fill: 'none',
          xmlns: 'http://www.w3.org/2000/svg',
          strokeWidth: 1,
          'aria-hidden': true,
          focusable: false
        },
        react.createElement('circle', { cx: 8, cy: 8, r: 6, stroke: 'currentColor' }),
        react.createElement('path', { d: 'M5.8 4.8 8 7.8', stroke: 'currentColor' }),
        react.createElement('path', { d: 'M10.2 4.8 8 7.8V11.3', stroke: 'currentColor' }),
        react.createElement('path', { d: 'M5.8 8.9h4.4', stroke: 'currentColor' })
      );
    }

    /** 14px information mark for the pricing-help trigger. */
    function infoIcon() {
      return react.createElement(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: 14,
          height: 14,
          fill: 'none',
          xmlns: 'http://www.w3.org/2000/svg',
          'aria-hidden': true,
          focusable: false
        },
        react.createElement('circle', { cx: 8, cy: 8, r: 6, stroke: 'currentColor' }),
        react.createElement('path', { d: 'M8 7.3v4.1', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
        react.createElement('circle', { cx: 8, cy: 4.8, r: 0.8, fill: 'currentColor' })
      );
    }

    function detailRow(label, value, hint) {
      return react.createElement(
        react.Fragment,
        null,
        react.createElement(
          'dt',
          null,
          label,
          hint === null ? null : react.createElement('span', { className: 'dshu-rate' }, hint)
        ),
        react.createElement('dd', null, value)
      );
    }

    /** Plain-language account of which rate window produced this session's total. */
    function pricingSummary(view, t) {
      if (view.peakSteps > 0 && view.offSteps > 0) {
        return t('infoMixed', { peak: fmtMoney(view.peakCost), offPeak: fmtMoney(view.offCost) });
      }
      return view.peakSteps > 0 ? t('infoAllPeak') : t('infoAllOffPeak');
    }

    /** Number of priced replies and cache hit shown in the same help bubble. */
    function pricingStats(view, hit, t) {
      return hit === null
        ? t('infoStatsNoHit', { count: view.steps })
        : t('infoStats', { count: view.steps, percent: hit });
    }

    /** The live ui-chat detail preference, consumed through the ordinary slot hook seat. */
    function usageMode(form) {
      if (form === null || form === undefined) return 'detailed';
      try {
        var value = form.getSnapshot().value;
        return value && value.performanceUsage === 'compact' ? 'compact' : 'detailed';
      } catch (error) {
        return 'detailed';
      }
    }

    function createPerformanceUsage(form) {
      var mode = usageMode(form);
      var listeners = new Set();
      var stop = function () {};
      if (form !== null && form !== undefined && typeof form.subscribe === 'function') {
        stop = form.subscribe(function () {
          var next = usageMode(form);
          if (next === mode) return;
          mode = next;
          Array.from(listeners).forEach(function (listener) { listener(); });
        });
      }
      return {
        source: {
          getSnapshot: function () { return mode; },
          subscribe: function (listener) {
            listeners.add(listener);
            return function () { listeners.delete(listener); };
          }
        },
        dispose: function () {
          listeners.clear();
          if (typeof stop === 'function') stop();
        }
      };
    }

    /**
     * The dock entry is a first-class current-slot contribution: it lives in
     * the composer's statistics row and never portals into another plugin's
     * DOM. Its own dialog portals to document.body and anchors to this pill.
     */
    function UsageCostPill(props) {
      var t = props.t;
      var rootView = props.useProjection(COST_KEY);
      var rootCatalog = props.useProjection('subagentCatalog');
      var projectionsBySession = props.useSessions(function (state) { return state.projectionsBySession; });
      var tree = aggregateCostTree(props.sessionId, rootView, rootCatalog, projectionsBySession);
      var view = tree.view;
      var mode = props.usePerformanceUsage(function (value) { return value; });
      var openPair = react.useState(false);
      var open = openPair[0];
      var setOpen = openPair[1];
      var rootRef = react.useRef(null);
      var panelRef = react.useRef(null);
      var infoRef = react.useRef(null);
      var tipPair = react.useState(null);
      var tip = tipPair[0];
      var setTip = tipPair[1];
      var tipTriggers = react.useRef({ hover: false, focus: false });
      var rawId = react.useId();
      var anchorName = '--dshu-cost-' + String(rawId).replace(/[^\w-]/g, '');
      var tipId = anchorName + '-tip';

      var rootAvailable = rootView !== undefined && rootView !== null && rootView.supported === true;
      var usable = tree.complete && rootAvailable
        && view.steps > 0
        && view.tokens.uncached + view.tokens.cacheRead + view.tokens.cacheWrite + view.tokens.output > 0;
      var compact = mode === 'compact';
      var pendingKey = tree.pending.join('|');

      /* Pull every newly discovered descendant's full projections once. The
       * client keeps them live afterwards through the Host control stream, so
       * running subagents update the same snapshot without polling. */
      react.useEffect(function () {
        if (pendingKey === '' || typeof props.refreshProjections !== 'function') return undefined;
        var ids = pendingKey.split('|');
        for (var index = 0; index < ids.length; index += 1) {
          try {
            var attempt = props.refreshProjections(ids[index]);
            if (attempt !== null && typeof attempt === 'object' && typeof attempt.then === 'function') {
              attempt.then(undefined, function (error) {
                console.warn('[dsh-usage-dock] subagent projection refresh failed:', error);
              });
            }
          } catch (error) {
            console.warn('[dsh-usage-dock] subagent projection refresh failed:', error);
          }
        }
        return undefined;
      }, [pendingKey]);

      /* Upgrading over 0.2.x through HMR can leave its head-level style tag in
       * the document. The current build owns its styles in React, so remove
       * that stale rule set once instead of letting it override this dialog. */
      react.useEffect(function () {
        var legacy = document.head && document.head.querySelector('style[data-dsh-usage-dock]');
        if (legacy !== null && legacy !== undefined && typeof legacy.remove === 'function') legacy.remove();
      }, []);

      react.useEffect(function () {
        if ((!usable || compact) && open) setOpen(false);
        if (!usable || compact || !open) {
          tipTriggers.current = { hover: false, focus: false };
          if (tip !== null) setTip(null);
        }
      }, [!usable, compact, open, tip]);

      react.useEffect(function () {
        if (tip === null) return undefined;
        function hideTip() { setTip(null); }
        window.addEventListener('resize', hideTip);
        return function () { window.removeEventListener('resize', hideTip); };
      }, [tip]);

      react.useEffect(function () {
        if (!open || compact) return undefined;
        function isInside(node, target) {
          return node !== null && node !== undefined && typeof node.contains === 'function' && node.contains(target);
        }
        function onOutsidePointer(event) {
          if (isInside(rootRef.current, event.target) || isInside(panelRef.current, event.target)) return;
          setOpen(false);
        }
        function onOutsideClick(event) {
          if (isInside(rootRef.current, event.target) || isInside(panelRef.current, event.target)) return;
          setOpen(false);
        }
        function onKey(event) {
          if (event.key === 'Escape') setOpen(false);
        }
        document.addEventListener('pointerdown', onOutsidePointer, true);
        document.addEventListener('click', onOutsideClick, true);
        document.addEventListener('keydown', onKey, true);
        return function () {
          document.removeEventListener('pointerdown', onOutsidePointer, true);
          document.removeEventListener('click', onOutsideClick, true);
          document.removeEventListener('keydown', onKey, true);
        };
      }, [open, compact]);

      function showTip(trigger) {
        var button = infoRef.current;
        if (button === null) return;
        tipTriggers.current[trigger] = true;
        var rect = button.getBoundingClientRect();
        var width = Math.min(340, window.innerWidth - 24);
        var left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - 12 - width));
        var above = rect.top >= 240;
        setTip({
          left: left,
          width: width,
          top: above ? undefined : rect.bottom + 8,
          bottom: above ? window.innerHeight - rect.top + 8 : undefined
        });
      }

      function hideTip(trigger) {
        tipTriggers.current[trigger] = false;
        if (!tipTriggers.current.hover && !tipTriggers.current.focus) setTip(null);
      }

      if (!usable) {
        if (!rootAvailable) return null;
        var status = treeStatusOf(tree, t);
        if (status === null) return null;
        return react.createElement(
          react.Fragment,
          null,
          react.createElement('style', { key: 'style' }, CSS),
          react.createElement(
            'span',
            { ref: rootRef, className: 'dshu-root', style: { anchorName: anchorName }, 'data-dsh-usage-dock': 'cost' },
            react.createElement(
              'span',
              { className: 'dshu-pill', role: 'status', title: status.title, 'aria-label': status.title },
              moneyIcon(),
              react.createElement('span', { className: 'dshu-label' }, status.text)
            )
          )
        );
      }

      var total = view.totalCost;
      var totalText = fmtMoney(total);
      var ariaText = tree.subagentCount > 0
        ? t('ariaScope', { amount: totalText, count: tree.subagentCount })
        : t('aria', { amount: totalText });
      var label = react.createElement('span', { className: 'dshu-label' }, t('pill', { amount: totalText }));
      var pill;
      var panel = null;
      var infoTip = null;

      if (compact) {
        pill = react.createElement(
          'span',
          { className: 'dshu-pill', title: ariaText, 'aria-label': ariaText },
          moneyIcon(),
          label
        );
      } else {
        pill = react.createElement(
          'button',
          {
            type: 'button',
            className: 'dshu-pill',
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            'aria-label': ariaText,
            title: ariaText,
            onClick: function () { setOpen(!open); }
          },
          moneyIcon(),
          label
        );

        if (open) {
          var split = moneySplit(total, [view.buckets.uncached, view.buckets.cacheRead, view.buckets.output]);
          var hit = hitText(
            view.tokens.cacheRead,
            view.tokens.uncached + view.tokens.cacheRead + view.tokens.cacheWrite
          );

          var rates = [
            [view.buckets.uncached, view.tokens.uncached],
            [view.buckets.cacheRead, view.tokens.cacheRead],
            [view.buckets.output, view.tokens.output]
          ].map(function (pair) {
            var rate = rateOf(pair[0], pair[1]);
            return rate === null ? null : rate + '/' + t('perMillion');
          });

          var sessionNote = pricingSummary(view, t);
          var statsNote = pricingStats(view, hit, t);
          var subagentNote = tree.subagentCount > 0
            ? react.createElement('div', null, t('infoSubagents', {
              count: tree.subagentCount,
              amount: fmtMoney(tree.subagentCost)
            }))
            : null;

          panel = reactDom.createPortal(
            react.createElement(
              'div',
              {
                ref: panelRef,
                className: 'dshu-panel',
                role: 'dialog',
                'aria-label': t('title'),
                style: { positionAnchor: anchorName }
              },
              react.createElement(
                'div',
                { className: 'dshu-title' },
                react.createElement(
                  'span',
                  { className: 'dshu-titleLabel' },
                  moneyIcon(),
                  react.createElement('span', null, t('title')),
                  react.createElement(
                    'button',
                    {
                      ref: infoRef,
                      type: 'button',
                      className: 'dshu-info',
                      'aria-label': t('infoLabel'),
                      'aria-describedby': tip === null ? undefined : tipId,
                      onMouseEnter: function () { showTip('hover'); },
                      onMouseLeave: function () { hideTip('hover'); },
                      onFocus: function () { showTip('focus'); },
                      onBlur: function () { hideTip('focus'); },
                      onKeyDown: function (event) {
                        if (event.key !== 'Escape') return;
                        event.preventDefault();
                        event.stopPropagation();
                        tipTriggers.current = { hover: false, focus: false };
                        setTip(null);
                        setOpen(false);
                      }
                    },
                    infoIcon()
                  )
                ),
                react.createElement('span', { className: 'dshu-titleValue' }, totalText)
              ),
              react.createElement('div', { className: 'dshu-titleRule', 'aria-hidden': true }),
              react.createElement(
                'dl',
                { className: 'dshu-details' },
                detailRow(t('row.uncached'), moneyText(split[0], total), rates[0]),
                detailRow(t('row.cacheRead'), moneyText(split[1], total), rates[1]),
                detailRow(t('row.output'), moneyText(split[2], total), rates[2])
              )
            ),
            document.body
          );

          if (tip !== null) {
            infoTip = reactDom.createPortal(
              react.createElement(
                'div',
                { id: tipId, role: 'tooltip', className: 'dshu-infoTip', style: tip },
                react.createElement('div', { className: 'dshu-infoHeading' }, t('infoTitle')),
                react.createElement('div', null, t('infoRule')),
                react.createElement('div', null, t('infoPeak')),
                react.createElement('div', null, t('infoOffPeak')),
                react.createElement(
                  'div',
                  { className: 'dshu-infoSession' },
                  react.createElement('div', null, sessionNote),
                  react.createElement('div', null, statsNote),
                  subagentNote
                ),
                react.createElement('div', { className: 'dshu-infoDisclaimer' }, t('infoDisclaimer'))
              ),
              document.body
            );
          }
        }
      }

      return react.createElement(
        react.Fragment,
        null,
        react.createElement('style', { key: 'style' }, CSS),
        react.createElement(
          'span',
          { ref: rootRef, className: 'dshu-root', style: { anchorName: anchorName }, 'data-dsh-usage-dock': 'cost' },
          pill
        ),
        panel,
        infoTip
      );
    }

    /** Client service dependencies. The preference form is optional. */
    var inject = ['slots', 'locale', 'sessions'];

    function apply(ctx) {
      var slots = ctx && ctx.slots;
      if (!slots || typeof slots.inject !== 'function' || typeof slots.register !== 'function') {
        console.warn('[dsh-usage-dock] slots service unavailable; cost pill not registered');
        return;
      }

      ctx.effect(function () { return ctx.locale.register(NS, 'zh', zh); }, 'dsh-usage-dock: zh dictionary');
      ctx.effect(function () { return ctx.locale.register(NS, 'en', en); }, 'dsh-usage-dock: en dictionary');

      var forms = typeof ctx.get === 'function' ? ctx.get('configForms') : null;
      var chatSettings = forms !== null && forms !== undefined && typeof forms.get === 'function' ? forms.get('ui-chat') : null;
      var performance = createPerformanceUsage(chatSettings);
      ctx.effect(function () { return performance.dispose; }, 'dsh-usage-dock: ui-chat performance preference');

      slots.inject('conversation.composer.dock', function () {
        return slots.register(
          {
            name: 'conversation.composer.dock',
            id: 'usage-dock',
            order: 2,
            locale: NS,
            inject: function () {
              return {
                hooks: { performanceUsage: performance.source },
                refreshProjections: function (sessionId) { return ctx.sessions.refreshProjections(sessionId); }
              };
            }
          },
          UsageCostPill
        );
      });
    }

    exports.apply = apply;
    exports.inject = inject;
    exports.__internals = {
      NS: NS,
      COST_KEY: COST_KEY,
      zh: zh,
      en: en,
      fmtMoney: fmtMoney,
      fmtRate: fmtRate,
      moneyPlaces: moneyPlaces,
      moneySplit: moneySplit,
      moneyText: moneyText,
      aggregateCostTree: aggregateCostTree,
      treeStatusOf: treeStatusOf,
      rateOf: rateOf,
      hitText: hitText,
      usageMode: usageMode,
      pricingSummary: pricingSummary,
      pricingStats: pricingStats
    };
    return module.exports;
  }
});
