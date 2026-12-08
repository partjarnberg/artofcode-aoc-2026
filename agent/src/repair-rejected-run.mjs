// One-off reconciliation for the first live run. Both requests included the
// beta-only thinking.display="updates" without its required header (HTTP 400).
// Reproduced using the exact SDK and proxy from that commit. Anthropic usage
// checked 2026-12-08: zero input/output tokens, data through 11:58 UTC, after
// run 48046597047 completed. Preserve an audit record; never reset other runs.
export function repairRejectedRun(original, day) {
  if (day !== 7 || !original || original.reconciledRejectedRun) return original;
  const rejectedRun = '48046597047';
  const entries = Object.entries(original.reservations || {});
  if (entries.length !== 2 || original.spent !== 0 || original.approved.length || original.lease) return original;
  if (!entries.every(([, r]) => r.run === rejectedRun && r.amount === 2_200_000)) return original;
  const state = structuredClone(original);
  state.reconciledRejectedRun = {
    run: rejectedRun,
    reason: 'missing_thinking_display_beta_header',
    reservations: state.reservations,
    confirmedCostMicros: 0,
    usageDataThrough: '2026-12-08T11:58:00Z',
  };
  state.reservations = {};
  return state;
}
