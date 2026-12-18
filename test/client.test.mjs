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
  assert.deepEqual(Array.from(exports.inject), ['slots', 'locale']);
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
