import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

let definition;
const source = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
vm.runInNewContext(source, {
  window: {
    __ModuleLoader__: {
      load(value) { definition = value; },
    },
  },
}, { filename: 'lib/client.js' });

const exports = definition.factory((id) => {
  if (id === 'react') return { createElement() {} };
  if (id === 'react-dom') return { createPortal(value) { return value; } };
  throw new Error(`unexpected module ${id}`);
});
const { __internals: client } = exports;

test('client registers under its own current-slot identity and locale namespace', () => {
  assert.equal(definition.id, 'dsh-usage-dock');
  assert.equal(client.COST_KEY, 'usageCostDock');
  assert.deepEqual(Array.from(exports.inject), ['slots', 'locale', 'sessions']);
  assert.equal(client.NS, 'dsh-usage-dock');
  assert.deepEqual(Object.keys(client.zh).sort(), Object.keys(client.en).sort());
  const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const key of Object.keys(client.zh)) {
    assert.deepEqual(placeholders(client.zh[key]), placeholders(client.en[key]), `placeholder mismatch for ${key}`);
  }
  assert.equal(client.zh.infoLabel, '查看计价说明');
  assert.equal(client.zh.infoTitle, '计价说明');
  assert.equal(client.zh.infoStats, '共 {count} 次模型回复参与计价，缓存命中 {percent}。');
  assert.equal('平峰计价' in client.zh, false);
});

const translateZh = (key, params = {}) => Object.entries(params).reduce(
  (text, [name, value]) => text.replace(`{${name}}`, String(value)),
  client.zh[key],
);

test('the help bubble explains an all off-peak session in plain language', () => {
  const view = { steps: 12, peakSteps: 0, offSteps: 12, peakCost: 0, offCost: 1.2 };
  const summary = client.pricingSummary(view, translateZh);
  assert.equal(summary, '本会话全部按优惠时段价计费：标准价的一半。');
  assert.equal(summary.includes('平峰计价'), false);
  assert.equal(client.pricingStats(view, '96%', translateZh), '共 12 次模型回复参与计价，缓存命中 96%。');
  assert.equal(client.pricingStats(view, null, translateZh), '共 12 次模型回复参与计价。');
});

test('mixed peak and off-peak costs are itemized separately in the help bubble', () => {
  const view = { steps: 5, peakSteps: 2, offSteps: 3, peakCost: 1.5, offCost: 0.75 };
  assert.equal(
    client.pricingSummary(view, translateZh),
    '本会话：高峰时段 ¥1.50，优惠时段 ¥0.75。',
  );
  assert.equal(
    client.pricingSummary({ ...view, peakSteps: 5, offSteps: 0, peakCost: 2.25, offCost: 0 }, translateZh),
    '本会话全部按高峰时段的标准价计费。',
  );
});

test('money formatting stays exact near zero and shows two decimals for zero', () => {
  assert.equal(client.fmtMoney(0), '¥0.00');
  assert.equal(client.fmtMoney(-1), '¥0.00');
  assert.equal(client.fmtMoney(NaN), '-');
  assert.equal(client.fmtMoney(0.4), '¥0.40');
  assert.equal(client.fmtMoney(0.0004), '¥0.0004');
  assert.equal(client.fmtMoney(10.04), '¥10.04');
});

test('bucket amounts are allocated so they sum exactly to the displayed total', () => {
  const total = 0.4;
  const weights = [0.209, 0.098, 0.093];
  const parts = Array.from(client.moneySplit(total, weights));
  assert.deepEqual(parts, [0.21, 0.1, 0.09]);
  const sum = parts.reduce((value, part) => value + Math.round(part * 100), 0);
  assert.equal(sum, 40);
  assert.equal(client.moneyText(parts[0], total), '¥0.21');
  assert.equal(client.moneySplit(0, [1, 1, 1]).reduce((a, b) => a + b, 0), 0);
});

test('rates are derived from actual bucket money and token counts', () => {
  assert.equal(client.rateOf(0.04, 1e6), '¥0.04');
  assert.equal(client.rateOf(0.18, 1e6), '¥0.18');
  assert.equal(client.rateOf(0, 1e6), null);
  assert.equal(client.rateOf(1, 0), null);
  assert.equal(client.fmtRate(0.00001), '¥<0.0001');
});

test('cache-hit text widens precision only when integer rounding would say 100%', () => {
  assert.equal(client.hitText(0, 100), null);
  assert.equal(client.hitText(50, 100), '50%');
  assert.equal(client.hitText(100, 100), '100%');
  assert.equal(client.hitText(996, 1000), '99.6%');
  assert.equal(client.hitText(9999, 10000), '99.99%');
});

test('performance usage mode follows the live form value with detailed fallback', () => {
  let value = { performanceUsage: 'compact' };
  const form = { getSnapshot: () => ({ value }) };
  assert.equal(client.usageMode(form), 'compact');
  value = { performanceUsage: 'detailed' };
  assert.equal(client.usageMode(form), 'detailed');
  value = undefined;
  assert.equal(client.usageMode(form), 'detailed');
  assert.equal(client.usageMode(null), 'detailed');
  assert.equal(client.usageMode({ getSnapshot() { throw new Error('not ready'); } }), 'detailed');
});

/** One complete usageCostDock wire view for tree-aggregation tests. */
function costView(total, peak, tokens = { uncached: 10, cacheRead: 0, output: 0, cacheWrite: 0 }) {
  return {
    supported: true,
    steps: 1,
    peakSteps: peak ? 1 : 0,
    offSteps: peak ? 0 : 1,
    totalCost: total,
    peakCost: peak ? total : 0,
    offCost: peak ? 0 : total,
    buckets: { uncached: total, cacheRead: 0, output: 0 },
    tokens,
  };
}

test('aggregateCostTree sums the root and all priced descendants exactly once', () => {
  const root = costView(1, true, { uncached: 100, cacheRead: 0, output: 10, cacheWrite: 0 });
  const a = costView(1.5, false, { uncached: 200, cacheRead: 50, output: 20, cacheWrite: 0 });
  const b = costView(2.25, true, { uncached: 300, cacheRead: 0, output: 30, cacheWrite: 0 });
  const c = costView(0.75, false, { uncached: 400, cacheRead: 0, output: 40, cacheWrite: 0 });
  const projections = {
    a: {
      state: 'ready',
      values: {
        usageCostDock: a,
        subagentCatalog: [
          { id: 'c', mode: 'continuable' },
          { id: 'root', mode: 'continuable' }, // a cycle must not add the root again
        ],
      },
    },
    b: { state: 'ready', values: { usageCostDock: b, subagentCatalog: [] } },
    c: { state: 'ready', values: { usageCostDock: c, subagentCatalog: [] } },
  };
  const tree = client.aggregateCostTree(
    'root',
    root,
    [
      { id: 'a', mode: 'continuable' },
      { id: 'a', mode: 'continuable' }, // duplicate catalog rows count once
      { id: 'b', mode: 'one-shot' },
    ],
    projections,
  );

  assert.equal(tree.complete, true);
  assert.equal(tree.subagentCount, 3);
  assert.equal(tree.subagentCost, 4.5);
  assert.deepEqual(Array.from(tree.pending), []);
  assert.deepEqual(Array.from(tree.failed), []);
  assert.deepEqual(Array.from(tree.unsupported), []);
  assert.equal(tree.view.totalCost, 5.5);
  assert.equal(tree.view.peakCost, 3.25);
  assert.equal(tree.view.offCost, 2.25);
  assert.equal(tree.view.steps, 4);
  assert.equal(tree.view.peakSteps, 2);
  assert.equal(tree.view.offSteps, 2);
  assert.equal(tree.view.buckets.uncached, 5.5);
  assert.deepEqual(
    JSON.parse(JSON.stringify(tree.view.tokens)),
    { uncached: 1000, cacheRead: 50, output: 100, cacheWrite: 0 },
  );
});

test('aggregateCostTree keeps a partial tree incomplete until every descendant is readable', () => {
  const root = costView(1, false);
  const pending = client.aggregateCostTree(
    'root',
    root,
    [{ id: 'new-child', mode: 'continuable' }],
    {},
  );
  assert.equal(pending.complete, false);
  assert.deepEqual(Array.from(pending.pending), ['new-child']);
  assert.equal(pending.view.totalCost, 1);

  const failed = client.aggregateCostTree(
    'root',
    root,
    [{ id: 'gone', mode: 'continuable' }],
    { gone: { state: 'ready', values: {} } },
  );
  assert.equal(failed.complete, false);
  assert.deepEqual(Array.from(failed.failed), ['gone']);

  const unsupported = client.aggregateCostTree(
    'root',
    root,
    [{ id: 'other-provider', mode: 'continuable' }],
    {
      'other-provider': {
        state: 'ready',
        values: { usageCostDock: { ...costView(2, false), supported: false } },
      },
    },
  );
  assert.equal(unsupported.complete, false);
  assert.deepEqual(Array.from(unsupported.unsupported), ['other-provider']);

  const external = client.aggregateCostTree(
    'root',
    root,
    [{ id: 'external-child', mode: 'external' }],
    {},
  );
  assert.equal(external.complete, false);
  assert.deepEqual(Array.from(external.external), ['external-child']);

  const noRoot = client.aggregateCostTree('root', undefined, [{ id: 'a', mode: 'continuable' }], {});
  assert.equal(noRoot.complete, false);
  assert.equal(noRoot.view, null);
});

test('the included-subagent note uses the same Chinese and English placeholders', () => {
  assert.equal(client.zh.infoSubagents, '其中 {count} 个子 agent 合计 {amount}。');
  assert.equal(client.en.infoSubagents, '{count} subagent(s) included: {amount}.');
  assert.match(client.zh.infoRule, /子 agent/);
  assert.match(client.en.infoRule, /subagents/);
  assert.match(client.zh.ariaScope, /含 \{count\} 个子 agent/);
  assert.match(client.en.ariaScope, /including \{count\} subagent\(s\)/);
  assert.match(client.zh.statusExternal, /外部 provider/);
});

test('an incomplete subtree reports a visible loading or unavailable state', () => {
  const tree = (changes) => ({
    pending: [], failed: [], unsupported: [], external: [], ...changes,
  });
  assert.equal(client.treeStatusOf(tree({}), translateZh), null);
  assert.equal(client.treeStatusOf(tree({ pending: ['a'] }), translateZh).text, client.zh.pillLoading);
  assert.equal(
    client.treeStatusOf(tree({ pending: ['a'], failed: ['b'] }), translateZh).text,
    client.zh.pillLoading,
  );
  assert.equal(
    client.treeStatusOf(tree({ unsupported: ['a'] }), translateZh).title,
    client.zh.statusUnsupported,
  );
  assert.equal(client.treeStatusOf(tree({ external: ['a'] }), translateZh).title, client.zh.statusExternal);
  assert.equal(
    client.treeStatusOf(tree({ failed: ['a', 'b'] }), translateZh).title,
    '有 2 个子 agent 的费用暂时无法读取。',
  );
  assert.equal(client.treeStatusOf(tree({ pending: ['a'] }), translateZh).text, '费用计算中…');
  assert.equal(client.treeStatusOf(tree({ failed: ['a'] }), translateZh).text, '费用暂不可用');
});
