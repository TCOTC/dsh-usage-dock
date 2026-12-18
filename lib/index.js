/**
 * dsh-usage-dock — host half.
 *
 * Registers one incremental session projection for the per-session cost pill.
 * The projection follows committed usage samples, prices each at its own
 * timestamp and model route, and exposes a small client-safe view. No HTTP
 * route, polling, request-time log scan, or diagnostic file is involved.
 */

import { costProjectionDefinition, PROJECTION_KEY } from './cost.js';

export const name = 'dsh-usage-dock';

/** The projection registry drives the fold; its handle belongs to this fiber. */
export const inject = ['sessionProjections'];

/**
 * Register the cost unit and let the registry own its lifecycle.
 * @param ctx - host cordis context.
 */
export async function apply(ctx) {
  await ctx.sessionProjections.register(costProjectionDefinition);
}

export { costProjectionDefinition, PROJECTION_KEY };
