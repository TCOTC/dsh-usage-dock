/**
 * Pure cost fold for the usage-cost session projection.
 *
 * The projection follows the same durable usage samples as the built-in
 * `tokenUsage` projection: the final sample in an attempt replaces its
 * streaming predecessor, and a retry starts a new contribution. Each sample is
 * priced at its own timestamp and model route, so changing the tariff window
 * or the selected model never reprices earlier replies.
 *
 * A fork seeds a new Session with a copy of its parent's events. Those copied
 * replies were billed to the parent, not again to the fork, so the fold skips
 * everything before the exact `inheritedEventCount` cut. This makes one
 * session's view its own incremental spend and lets a parent tree sum its
 * descendants without double counting inherited history.
 */

import { peakAt } from './calendar.js';

export const PROJECTION_KEY = 'usageCostDock';
export const STATE_VERSION = 2;

/** DeepSeek providers whose CNY price card this plugin knows. A null provider is
 * accepted for older local logs that predate the source field on messages. */
export const PRICED_PROVIDERS = ['deepseek-official', 'deepseek-account'];

/** Official DeepSeek CNY price per 1M tokens at peak; off-peak is half. */
export const PRICES = {
  flash: { miss: 2, hit: 0.04, out: 8, write: 0 },
  pro: { miss: 9, hit: 0.3, out: 27, write: 0 },
};

const TOKEN_KEYS = ['uncached', 'cacheRead', 'output', 'cacheWrite'];
const MONEY_KEYS = ['uncached', 'cacheRead', 'output'];

/** Normalize provider-reported usage to the four disjoint counters. */
export function normalizeUsage(value) {
  if (value === null || typeof value !== 'object') return null;
  const count = (number) => {
    if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) return 0;
    return number;
  };
  const input = value.inputTokens;
  const output = value.outputTokens;
  if (typeof input !== 'number' || !Number.isFinite(input) || input < 0) return null;
  if (typeof output !== 'number' || !Number.isFinite(output) || output < 0) return null;
  return {
    uncached: input,
    output,
    cacheRead: count(value.cacheReadTokens),
    cacheWrite: count(value.cacheWriteTokens),
  };
}

/** Peak price row for a model id; unknown DeepSeek ids use the flash row, as before. */
export function priceRow(model) {
  const id = String(model || '').toLowerCase();
  return id.includes('pro') ? PRICES.pro : PRICES.flash;
}

/** Keep serialized costs stable across subtract-then-add on a replaced sample. */
function money(value) {
  return Math.max(0, Math.round(value * 1e12) / 1e12);
}

function emptyMoney() {
  return { uncached: 0, cacheRead: 0, output: 0 };
}

function emptyTokens() {
  return { uncached: 0, cacheRead: 0, output: 0, cacheWrite: 0 };
}

export function initialView() {
  return {
    supported: true,
    steps: 0,
    peakSteps: 0,
    offSteps: 0,
    totalCost: 0,
    peakCost: 0,
    offCost: 0,
    buckets: emptyMoney(),
    tokens: emptyTokens(),
  };
}

/**
 * Initial plain-JSON projection state.
 * @param inheritedEventCount - exact fork-inherited prefix length; copied
 *   prefix events were already billed to the ancestor that produced them.
 */
export function initCostState(inheritedEventCount = 0) {
  const inherited = typeof inheritedEventCount === 'number'
    && Number.isSafeInteger(inheritedEventCount) && inheritedEventCount > 0
    ? inheritedEventCount
    : 0;
  return { route: null, last: null, view: initialView(), inheritedEventCount: inherited };
}

function sameRoute(left, right) {
  return left !== null && right !== null && left.provider === right.provider && left.model === right.model;
}

function sameTokens(left, right) {
  return TOKEN_KEYS.every((key) => left[key] === right[key]);
}

function sourceOf(message) {
  const source = message !== null && typeof message === 'object' ? message.source : null;
  if (source === null || typeof source !== 'object' || source.kind !== 'model') return null;
  return {
    provider: typeof source.provider === 'string' ? source.provider : null,
    model: typeof source.model === 'string' ? source.model : null,
  };
}

function lastStreamUsage(stream) {
  if (!Array.isArray(stream)) return null;
  for (let index = stream.length - 1; index >= 0; index -= 1) {
    const record = stream[index];
    if (record === null || typeof record !== 'object') continue;
    if (record.type !== 'chunk' || record.chunk === null || typeof record.chunk !== 'object') continue;
    if (record.chunk.type !== 'usage') continue;
    return { usage: record.chunk.usage, time: record.time };
  }
  return null;
}

/**
 * Read the same billable usage samples as the built-in tokenUsage fold.
 * @returns `{ usage, time, source }` or null for an event with no usage sample.
 */
export function usageSampleOf(event) {
  if (event === null || typeof event !== 'object') return null;
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return null;
  const data = event.data;
  if (data === null || typeof data !== 'object' || typeof data.turn !== 'number' || typeof data.step !== 'number') return null;
  const source = event.type === 'assistant/message' ? sourceOf(data.message) : null;
  const direct = event.type === 'assistant/message' && data.usage !== undefined ? data.usage : undefined;
  if (direct !== undefined) {
    const usage = normalizeUsage(direct);
    return usage === null ? null : { usage, time: event.time, source };
  }
  const streamed = lastStreamUsage(data.stream);
  if (streamed === null) return null;
  const usage = normalizeUsage(streamed.usage);
  if (usage === null) return null;
  const time = typeof streamed.time === 'number' && Number.isFinite(streamed.time) ? streamed.time : event.time;
  return { usage, time, source };
}

/**
 * Price one normalized usage sample at its own timestamp.
 * @returns the contribution to add to, or subtract from, the aggregate view.
 */
export function contributionOf(usage, model, time) {
  const prices = priceRow(model);
  const peak = peakAt(time);
  const rate = peak ? 1 : 0.5;
  const buckets = {
    uncached: money((usage.uncached * prices.miss * rate) / 1e6),
    cacheRead: money((usage.cacheRead * prices.hit * rate) / 1e6),
    output: money((usage.output * prices.out * rate) / 1e6),
  };
  return {
    peak,
    tokens: { ...usage },
    money: buckets,
    total: money(buckets.uncached + buckets.cacheRead + buckets.output),
  };
}

function addContribution(view, contribution) {
  const buckets = { ...view.buckets };
  const tokens = { ...view.tokens };
  for (const key of MONEY_KEYS) buckets[key] = money(buckets[key] + contribution.money[key]);
  for (const key of TOKEN_KEYS) tokens[key] += contribution.tokens[key];
  const peakCost = money(view.peakCost + (contribution.peak ? contribution.total : 0));
  const offCost = money(view.offCost + (contribution.peak ? 0 : contribution.total));
  return {
    supported: true,
    steps: view.steps + 1,
    peakSteps: view.peakSteps + (contribution.peak ? 1 : 0),
    offSteps: view.offSteps + (contribution.peak ? 0 : 1),
    totalCost: money(peakCost + offCost),
    peakCost,
    offCost,
    buckets,
    tokens,
  };
}

function removeContribution(view, contribution) {
  const buckets = { ...view.buckets };
  const tokens = { ...view.tokens };
  for (const key of MONEY_KEYS) buckets[key] = money(buckets[key] - contribution.money[key]);
  for (const key of TOKEN_KEYS) tokens[key] = Math.max(0, tokens[key] - contribution.tokens[key]);
  const peakCost = money(view.peakCost - (contribution.peak ? contribution.total : 0));
  const offCost = money(view.offCost - (contribution.peak ? 0 : contribution.total));
  return {
    supported: true,
    steps: Math.max(0, view.steps - 1),
    peakSteps: Math.max(0, view.peakSteps - (contribution.peak ? 1 : 0)),
    offSteps: Math.max(0, view.offSteps - (contribution.peak ? 0 : 1)),
    totalCost: money(peakCost + offCost),
    peakCost,
    offCost,
    buckets,
    tokens,
  };
}

/** Apply one committed session event. Unrelated events return the same state reference. */
export function foldCostEvent(state, event) {
  if (event === null || typeof event !== 'object') return state;

  // Fork seed events are copies of replies billed to an ancestor. They stay
  // in the log for replay, but must not contribute cost a second time.
  if (state.inheritedEventCount > 0 && typeof event.seq === 'number' && event.seq < state.inheritedEventCount) {
    return state;
  }

  if (event.type === 'request/header') {
    const config = event.data && event.data.header && event.data.header.config;
    if (config === null || typeof config !== 'object') return state;
    const route = {
      provider: typeof config.provider === 'string' ? config.provider : null,
      model: typeof config.model === 'string' ? config.model : null,
    };
    if (sameRoute(state.route, route)) return state;
    return { ...state, route };
  }

  if (event.type === 'llm/retry-started') {
    const data = event.data;
    if (state.last === null || data === null || typeof data !== 'object') return state;
    if (state.last.turn !== data.turn || state.last.step !== data.step) return state;
    return { ...state, last: null };
  }

  const sample = usageSampleOf(event);
  if (sample === null) return state;

  if (!state.view.supported) return state;

  const route = sample.source || state.route;
  const provider = route === null ? null : route.provider;
  if (provider !== null && !PRICED_PROVIDERS.includes(provider)) {
    return { ...state, view: { ...state.view, supported: false } };
  }

  const { turn, step } = event.data;
  let working = state;
  if (state.last !== null && state.last.turn === turn && state.last.step === step) {
    if (sameTokens(state.last.tokens, sample.usage)) return state;
    working = {
      ...state,
      last: null,
      view: removeContribution(state.view, state.last),
    };
  }

  const contribution = contributionOf(sample.usage, route === null ? null : route.model, sample.time);
  return {
    ...state,
    last: { turn, step, ...contribution },
    view: addContribution(working.view, contribution),
  };
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonnegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isCount(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function validRoute(value) {
  if (value === null) return true;
  return isRecord(value)
    && (value.provider === null || typeof value.provider === 'string')
    && (value.model === null || typeof value.model === 'string');
}

function validTokens(value) {
  return isRecord(value) && TOKEN_KEYS.every((key) => isCount(value[key]));
}

function validMoney(value) {
  return isRecord(value) && MONEY_KEYS.every((key) => isNonnegative(value[key]));
}

function validView(value) {
  if (!isRecord(value) || typeof value.supported !== 'boolean') return false;
  if (!['steps', 'peakSteps', 'offSteps'].every((key) => isCount(value[key]))) return false;
  if (!['totalCost', 'peakCost', 'offCost'].every((key) => isNonnegative(value[key]))) return false;
  if (value.peakSteps + value.offSteps !== value.steps) return false;
  return validMoney(value.buckets) && validTokens(value.tokens);
}

const viewSchema = {
  parse(value) {
    if (!validView(value)) throw new TypeError('dsh-usage-dock: invalid usage cost view');
    return value;
  },
};

const stateSchema = {
  parse(value) {
    if (!isRecord(value) || !validRoute(value.route) || !validView(value.view)
      || !isCount(value.inheritedEventCount)) {
      throw new TypeError('dsh-usage-dock: invalid usage cost state');
    }
    if (value.last !== null) {
      const last = value.last;
      if (!isRecord(last) || !isCount(last.turn) || !isCount(last.step) || typeof last.peak !== 'boolean'
        || !validTokens(last.tokens) || !validMoney(last.money) || !isNonnegative(last.total)) {
        throw new TypeError('dsh-usage-dock: invalid last usage contribution');
      }
    }
    return value;
  },
};

/** Current session-projection definition for the per-session cost read model. */
export const costProjectionDefinition = {
  key: PROJECTION_KEY,
  stateVersion: STATE_VERSION,
  stateSchema,
  init: (_header, inheritedEventCount) => initCostState(inheritedEventCount),
  apply: foldCostEvent,
  wire: {
    viewSchema,
    view: (state) => state.view,
    // Only an opened conversation needs its cost reading; do not put it in
    // every Session-list summary.
    summary: false,
  },
};
