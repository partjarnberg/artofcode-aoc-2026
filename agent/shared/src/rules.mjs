import config from "../../config.json" with { type: "json" };
export { config };

export const MICROS = 1_000_000;
export const BUDGET = config.budgetUsdPerPuzzle * MICROS;
// Covers Sonnet 5.5's full 1M context at $2/MTok plus 8,192 output tokens at $10/MTok.
export const REQUEST_RESERVE = 2_200_000;
const LEASE_DURATION = 60 * 60 * 1_000;
const SUBMISSION_INTERVAL = 65_000;
const MAX_COOLDOWN = 24 * 60 * 60 * 1_000;

export function availableDays(now = new Date()) {
  const days = Array.from(
    { length: config.lastDay - config.firstDay + 1 },
    (_, index) => config.firstDay + index,
  );
  return days.filter(
    (day) => now >= new Date(Date.UTC(config.year, 11, day, 5)),
  );
}

export function isCronDate(now) {
  return (
    now.getUTCFullYear() === config.year &&
    now.getUTCMonth() === 11 &&
    now.getUTCDate() >= config.firstDay &&
    now.getUTCDate() <= config.lastDay
  );
}

export function validDay(day) {
  if (!Number.isInteger(day) || day < config.firstDay || day > config.lastDay)
    throw new Error("invalid_day");
  return day;
}

export function reservedCost(state) {
  return Object.values(state.reservations).reduce(
    (total, reservation) => total + reservation.amount,
    0,
  );
}

export function requireAvailableBudget(state) {
  if (state.spent + reservedCost(state) + REQUEST_RESERVE > BUDGET)
    throw new Error("budget_exhausted");
}

export function actualCost(usage) {
  for (const key of ["input_tokens", "output_tokens"]) {
    if (!Number.isSafeInteger(usage?.[key]) || usage[key] < 0)
      throw new Error("missing_usage");
  }
  if (usage.cache_creation_input_tokens)
    throw new Error("unexpected_cache_write");
  const cached = usage.cache_read_input_tokens || 0;
  if (!Number.isSafeInteger(cached) || cached < 0)
    throw new Error("invalid_usage");
  return (usage.input_tokens + cached) * 2 + usage.output_tokens * 10;
}

export function emptyDay() {
  return {
    spent: 0,
    reservations: {},
    models: {},
    approved: [],
    attempts: {},
    published: null,
    lease: null,
  };
}

export function transition(original, operation, run, now = Date.now()) {
  const state = structuredClone(original || emptyDay());
  switch (operation.op) {
    case "status":
      break;
    case "claim":
      claimDay(state, run, now);
      break;
    case "release":
      releaseDay(state, run, now);
      break;
    case "reserve":
      reserveRequest(state, operation, run, now);
      break;
    case "reject":
      rejectRequest(state, operation, run);
      break;
    case "settle":
      settleRequest(state, operation, run);
      break;
    case "attempt":
      recordAttempt(state, operation, run, now);
      break;
    case "cooldown":
      recordCooldown(state, operation, run, now);
      break;
    case "approve":
      approvePart(state, operation, run, now);
      break;
    case "final_star":
      requireLease(state, run, now);
      if (operation.day !== config.lastDay || state.approved.length !== 1 || state.approved[0] !== 1)
        throw new Error("invalid_final_star");
      state.finalStar = true;
      break;
    case "published":
      recordPublication(state, operation);
      break;
    default:
      throw new Error("unknown_operation");
  }
  return state;
}

function requireLease(state, run, now) {
  if (state.lease?.run !== run || state.lease.until < now)
    throw new Error("lease_required");
}

function claimDay(state, run, now) {
  if (state.lease?.run !== run && state.lease?.until > now)
    throw new Error("already_running");
  state.lease = { run, until: now + LEASE_DURATION };
}

function releaseDay(state, run, now) {
  requireLease(state, run, now);
  state.lease = null;
}

function reserveRequest(state, operation, run, now) {
  requireLease(state, run, now);
  if (!/^[a-f0-9-]{36}$/.test(operation.id))
    throw new Error("invalid_request_id");
  if (state.reservations[operation.id])
    throw new Error("duplicate_reservation");
  requireAvailableBudget(state);
  state.reservations[operation.id] = { amount: REQUEST_RESERVE, run };
  state.lease.until = now + LEASE_DURATION;
}

function ownedReservation(state, id, run) {
  const reservation = state.reservations[id];
  if (!reservation || reservation.run !== run)
    throw new Error("unknown_reservation");
  return reservation;
}

function rejectRequest(state, { id, status }, run) {
  ownedReservation(state, id, run);
  if (!Number.isInteger(status) || status < 400 || status > 599)
    throw new Error("invalid_rejection");
  delete state.reservations[id];
}

function settleRequest(state, { id, usage, model }, run) {
  const reservation = ownedReservation(state, id, run);
  const cost = actualCost(usage);
  if (cost > reservation.amount) throw new Error("cost_exceeded_reservation");
  if (!/^claude-sonnet-5-5(?:-\d{8})?$/.test(model))
    throw new Error("unexpected_model");
  state.spent += cost;
  delete state.reservations[id];
  const totals = (state.models[model] ||= {
    requests: 0,
    input_tokens: 0,
    output_tokens: 0,
  });
  totals.requests++;
  totals.input_tokens +=
    usage.input_tokens + (usage.cache_read_input_tokens || 0);
  totals.output_tokens += usage.output_tokens;
}

function recordAttempt(state, { part, hash }, run, now) {
  requireLease(state, run, now);
  if (![1, 2].includes(part) || !/^[a-f0-9]{64}$/.test(hash))
    throw new Error("invalid_attempt");
  if (part === 2 && !state.approved.includes(1))
    throw new Error("part_one_required");
  if (state.finalStar) throw new Error("day_already_complete");
  const attempts = (state.attempts[part] ||= []);
  if (attempts.length >= config.maxSubmissionsPerPart)
    throw new Error("submission_limit");
  if (attempts.some((attempt) => attempt.hash === hash))
    throw new Error("answer_already_attempted");
  if (state.nextSubmissionAt > now) throw new Error("submission_cooldown");
  attempts.push({ hash, at: now });
  state.nextSubmissionAt = now + SUBMISSION_INTERVAL;
}

function recordCooldown(state, { until }, run, now) {
  requireLease(state, run, now);
  if (!Number.isFinite(until) || until < now || until > now + MAX_COOLDOWN)
    throw new Error("invalid_cooldown");
  state.nextSubmissionAt = Math.max(state.nextSubmissionAt || 0, until);
}

function approvePart(state, { part }, run, now) {
  requireLease(state, run, now);
  if (![1, 2].includes(part) || (part === 2 && !state.approved.includes(1)))
    throw new Error("invalid_part");
  if (state.finalStar && part === 2) throw new Error("day_already_complete");
  if (!state.approved.includes(part)) state.approved.push(part);
}

export function isComplete(state) {
  return Boolean(state?.approved?.includes(1) &&
    (state.approved.includes(2) || state.finalStar === true));
}

function recordPublication(state, { commit }) {
  if (!isComplete(state) || !/^[a-f0-9]{40}$/.test(commit))
    throw new Error("not_complete");
  state.published = commit;
}

export function report(state) {
  return {
    schema_version: 1,
    source: "participant_report",
    tool: { name: "claude-agent-sdk", version: "0.3.337" },
    human_interventions: null,
    models: Object.entries(state.models).map(([model_id, usage]) => ({
      provider: "anthropic",
      model_id,
      ...usage,
    })),
  };
}
