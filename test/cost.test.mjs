import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DSH_USAGE_DOCK_CALENDAR = 'off';

const {
  PROJECTION_KEY,
  STATE_VERSION,
  contributionOf,
  costProjectionDefinition,
  foldCostEvent,
  initCostState,
  normalizeUsage,
} = await import('../lib/cost.js');

const PEAK = Date.parse('2026-06-15T10:00:00+08:00');
const OFF_PEAK = Date.parse('2026-06-15T13:00:00+08:00');
const LATER_PEAK = Date.parse('2026-06-16T15:00:00+08:00');

const header = (provider, model) => ({
  type: 'request/header',
  data: { header: { config: { provider, model } } },
});

const usage = (inputTokens, cacheReadTokens, outputTokens, cacheWriteTokens = 0) => ({
  inputTokens,
  cacheReadTokens,
  outputTokens,
  cacheWriteTokens,
});

const message = (turn, step, time, sample, source = undefined) => ({
  type: 'assistant/message',
  time,
  data: {
    turn,
    step,
    usage: sample,
    ...(source === undefined ? {} : { message: { role: 'assistant', source } }),
  },
});

const attempt = (turn, step, time, sample) => ({
  type: 'assistant/attempt',
  time,
  data: {
    turn,
    step,
    stream: [{ type: 'chunk', time, chunk: { type: 'usage', usage: sample } }],
  },
});

const flashSource = { kind: 'model', provider: 'deepseek-account', model: 'deepseek-flash' };
const proSource = { kind: 'model', provider: 'deepseek-account', model: 'deepseek-pro' };

test('projection definition has the current registry contract', () => {
  assert.equal(PROJECTION_KEY, 'usageCostDock');
  assert.equal(costProjectionDefinition.key, 'usageCostDock');
  assert.equal(costProjectionDefinition.stateVersion, STATE_VERSION);
  assert.equal(costProjectionDefinition.wire.summary, false);
  assert.equal(costProjectionDefinition.stateSchema.parse(initCostState()).route, null);
  assert.throws(() => costProjectionDefinition.stateSchema.parse({ route: null, last: null, view: {} }));
  assert.equal(normalizeUsage(null), null);
  assert.equal(normalizeUsage({ inputTokens: -1, outputTokens: 0 }), null);
});

test('unrelated events keep state identity; a route update keeps the view identity', () => {
  const initial = initCostState();
  const routed = foldCostEvent(initial, header('deepseek-account', 'deepseek-flash'));
  assert.notEqual(routed, initial);
  assert.strictEqual(routed.view, initial.view);
  assert.deepEqual(routed.route, { provider: 'deepseek-account', model: 'deepseek-flash' });
  assert.strictEqual(foldCostEvent(routed, header('deepseek-account', 'deepseek-flash')), routed);
  assert.strictEqual(foldCostEvent(routed, { type: 'tool/call', data: {} }), routed);
});

test('prices each sample at its own peak or off-peak timestamp', () => {
  const initial = initCostState();
  const routed = foldCostEvent(initial, header('deepseek-account', 'deepseek-flash'));
  const peak = foldCostEvent(routed, message(1, 1, PEAK, usage(1e6, 1e6, 1e6), flashSource));
  assert.equal(peak.view.supported, true);
  assert.equal(peak.view.steps, 1);
  assert.equal(peak.view.peakSteps, 1);
  assert.equal(peak.view.offSteps, 0);
  assert.equal(peak.view.peakCost, 10.04);
  assert.equal(peak.view.offCost, 0);
  assert.equal(peak.view.totalCost, 10.04);
  assert.deepEqual(peak.view.buckets, { uncached: 2, cacheRead: 0.04, output: 8 });
  assert.deepEqual(peak.view.tokens, { uncached: 1e6, cacheRead: 1e6, output: 1e6, cacheWrite: 0 });

  const both = foldCostEvent(peak, message(1, 2, OFF_PEAK, usage(1e6, 1e6, 1e6), flashSource));
  assert.equal(both.view.steps, 2);
  assert.equal(both.view.peakSteps, 1);
  assert.equal(both.view.offSteps, 1);
  assert.equal(both.view.peakCost, 10.04);
  assert.equal(both.view.offCost, 5.02);
  assert.equal(both.view.totalCost, 15.06);
  assert.deepEqual(both.view.buckets, { uncached: 3, cacheRead: 0.06, output: 12 });
});

test('uses the model recorded on each reply, not the session\'s current model', () => {
  let state = initCostState();
  state = foldCostEvent(state, header('deepseek-account', 'deepseek-flash'));
  state = foldCostEvent(state, message(1, 1, PEAK, usage(1e6, 1e6, 1e6), flashSource));
  state = foldCostEvent(state, header('deepseek-account', 'deepseek-pro'));
  state = foldCostEvent(state, message(1, 2, OFF_PEAK, usage(1e6, 1e6, 1e6), proSource));
  assert.equal(state.view.totalCost, 28.19);
  assert.equal(state.view.peakCost, 10.04);
  assert.equal(state.view.offCost, 18.15);
  assert.deepEqual(state.view.buckets, { uncached: 6.5, cacheRead: 0.19, output: 21.5 });
});

test('a streaming attempt is replaced by its final message and priced once', () => {
  let state = foldCostEvent(initCostState(), header('deepseek-account', 'deepseek-flash'));
  state = foldCostEvent(state, attempt(1, 1, PEAK, usage(0, 0, 1e6)));
  assert.equal(state.view.totalCost, 8);
  state = foldCostEvent(state, message(1, 1, OFF_PEAK, usage(1e6, 1e6, 1e6), flashSource));
  assert.equal(state.view.steps, 1);
  assert.equal(state.view.peakSteps, 0);
  assert.equal(state.view.offSteps, 1);
  assert.equal(state.view.peakCost, 0);
  assert.equal(state.view.offCost, 5.02);
  assert.equal(state.view.totalCost, 5.02);
  assert.deepEqual(state.view.buckets, { uncached: 1, cacheRead: 0.02, output: 4 });
  assert.strictEqual(foldCostEvent(state, message(1, 1, OFF_PEAK, usage(1e6, 1e6, 1e6), flashSource)), state);
});

test('a retry closes the replacement slot, so both attempts contribute', () => {
  let state = foldCostEvent(initCostState(), header('deepseek-account', 'deepseek-flash'));
  state = foldCostEvent(state, attempt(1, 1, PEAK, usage(0, 0, 1e6)));
  state = foldCostEvent(state, { type: 'llm/retry-started', data: { turn: 1, step: 1 } });
  state = foldCostEvent(state, message(1, 1, OFF_PEAK, usage(1e6, 0, 0), flashSource));
  assert.equal(state.view.steps, 2);
  assert.equal(state.view.peakSteps, 1);
  assert.equal(state.view.offSteps, 1);
  assert.equal(state.view.peakCost, 8);
  assert.equal(state.view.offCost, 1);
  assert.equal(state.view.totalCost, 9);
  assert.deepEqual(state.view.buckets, { uncached: 1, cacheRead: 0, output: 8 });
  assert.deepEqual(state.view.tokens, { uncached: 1e6, cacheRead: 0, output: 1e6, cacheWrite: 0 });
});

test('a fork-inherited prefix is not charged again; only its own suffix counts', () => {
  const inheritedHeader = { ...header('deepseek-account', 'deepseek-flash'), seq: 0 };
  const inheritedReply = { ...message(1, 1, PEAK, usage(1e6, 0, 1e6), flashSource), seq: 1 };
  const ownReply = { ...message(2, 1, OFF_PEAK, usage(1e6, 0, 0), flashSource), seq: 2 };

  // A fork copies seq 0 and 1 from its parent. They remain in its log, but
  // the parent already paid for them.
  let state = initCostState(2);
  assert.equal(state.inheritedEventCount, 2);
  state = foldCostEvent(state, inheritedHeader);
  state = foldCostEvent(state, inheritedReply);
  assert.equal(state.view.steps, 0);
  assert.equal(state.view.totalCost, 0);
  assert.equal(state.route, null);

  state = foldCostEvent(state, ownReply);
  assert.equal(state.view.steps, 1);
  assert.equal(state.view.offSteps, 1);
  assert.equal(state.view.totalCost, 1);
  assert.deepEqual(state.view.tokens, { uncached: 1e6, cacheRead: 0, output: 0, cacheWrite: 0 });

  // The seeded parent history is already gone from this Session's own total,
  // so a root + descendants sum never charges the copied replies twice.
  assert.equal(costProjectionDefinition.stateVersion, 2);
  assert.equal(costProjectionDefinition.init({ formatVersion: 4 }, 2).inheritedEventCount, 2);
});

test('a stream-only settlement uses its raw usage chunk and recorded timestamp', () => {
  const event = {
    type: 'assistant/message',
    time: PEAK,
    data: {
      turn: 1,
      step: 1,
      stream: [
        { type: 'text-chunks', time: PEAK, texts: ['hello'] },
        { type: 'chunk', time: OFF_PEAK, chunk: { type: 'usage', usage: usage(1e6, 0, 0) } },
      ],
    },
  };
  let state = foldCostEvent(initCostState(), header('deepseek-account', 'deepseek-flash'));
  state = foldCostEvent(state, event);
  assert.equal(state.view.totalCost, 1);
  assert.equal(state.view.peakSteps, 0);
  assert.equal(state.view.offSteps, 1);
});

test('cache writes are counted as tokens but currently carry the zero write tariff', () => {
  let state = foldCostEvent(initCostState(), header('deepseek-account', 'deepseek-flash'));
  state = foldCostEvent(state, message(1, 1, PEAK, usage(1e6, 0, 0, 500000), flashSource));
  assert.equal(state.view.totalCost, 2);
  assert.equal(state.view.tokens.cacheWrite, 500000);
});

test('an unknown provider hides the whole reading instead of showing a partial cost', () => {
  let state = foldCostEvent(initCostState(), header('other-provider', 'some-model'));
  const unsupported = foldCostEvent(state, message(1, 1, PEAK, usage(1e6, 0, 1e6), {
    kind: 'model', provider: 'other-provider', model: 'some-model',
  }));
  assert.equal(unsupported.view.supported, false);
  assert.equal(unsupported.view.totalCost, 0);
  assert.strictEqual(foldCostEvent(unsupported, message(1, 2, PEAK, usage(1e6, 0, 0), flashSource)), unsupported);

  state = foldCostEvent(initCostState(), header('deepseek-account', 'deepseek-flash'));
  const priced = foldCostEvent(state, message(1, 1, PEAK, usage(1e6, 0, 0), flashSource));
  const mixed = foldCostEvent(priced, message(1, 2, PEAK, usage(1e6, 0, 0), {
    kind: 'model', provider: 'other-provider', model: 'some-model',
  }));
  assert.equal(mixed.view.supported, false);
});

test('contribution math matches the rate card and only uses finite nonnegative counts', () => {
  const normalized = normalizeUsage(usage(1e6, 1e6, 1e6, 1e6));
  assert.deepEqual(normalized, { uncached: 1e6, cacheRead: 1e6, output: 1e6, cacheWrite: 1e6 });
  const peak = contributionOf(normalized, 'deepseek-flash', PEAK);
  assert.equal(peak.peak, true);
  assert.equal(peak.total, 10.04);
  const off = contributionOf(normalized, 'deepseek-flash', OFF_PEAK);
  assert.equal(off.peak, false);
  assert.equal(off.total, 5.02);
  const later = contributionOf(normalized, 'deepseek-flash', LATER_PEAK);
  assert.equal(later.peak, true);
});

test('state schema rejects an invalid inherited prefix boundary', () => {
  assert.throws(() => costProjectionDefinition.stateSchema.parse({ ...initCostState(), inheritedEventCount: -1 }));
  assert.throws(() => costProjectionDefinition.stateSchema.parse({ route: null, last: null, view: initCostState().view }));
  assert.equal(costProjectionDefinition.stateSchema.parse(initCostState(3)).inheritedEventCount, 3);
});
