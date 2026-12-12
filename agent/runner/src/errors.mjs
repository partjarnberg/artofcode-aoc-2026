const internalCode =
  /^(?:tests_failed|missing_files|invalid_solution_output|part_one_missing|part_two_missing|runtime_limit|turn_limit|aoc_account_not_verified|puzzle_unavailable_or_session_expired|unrecognized_aoc_response|aoc_completion_uncertain|budget_exhausted|submission_limit|submission_cooldown|answer_already_attempted|aoc_http_\d+|anthropic_http_\d+(?:_[a-z_]+)?|agent_did_not_finish|accepted_solution_changed|improvement_requires_accepted_answers|private_material_in_output|secret_in_output|cost_exceeded_reservation|incomplete_model_response|model_not_allowed|model_request_too_large|unsupported_model_feature_[a-z_]+|premium_service_not_allowed|server_tools_not_allowed|invalid_output_limit|missing_usage|unexpected_cache_write|unexpected_model|invalid_usage|unknown_reservation|lease_required)$/;

export function publicErrorCode(error) {
  return internalCode.test(error?.message || "")
    ? error.message
    : "run_incomplete";
}

// Translate provider messages into fixed codes. Never log the original error body:
// a validation error can contain snippets from the private prompt or input.
export async function providerError(
  response,
  { publicPrompt = false, secrets = [] } = {},
) {
  const body = await response.json().catch(() => ({}));
  const message = String(body.error?.message || "").toLowerCase();
  let reason = "";
  if (/credit balance|insufficient credit|billing|spend limit/.test(message))
    reason = "billing_limit";
  else if (/api.?key|authentication/.test(message)) reason = "authentication";
  else if (
    /model/.test(message) &&
    /not found|not exist|not available|access/.test(message)
  )
    reason = "model_access";
  else if (/thinking/.test(message) && /max_tokens|budget/.test(message))
    reason = "thinking_limit";
  else if (/beta/.test(message)) reason = "beta_feature";
  else if (/service_tier/.test(message)) reason = "service_tier";
  else if (/permission/.test(message)) reason = "permission";
  const error = new Error(
    `anthropic_http_${response.status}${reason ? "_" + reason : ""}`,
  );
  // Only the initial prompt is public repository instructions. Later tool results
  // can contain private AoC material, so their provider messages must stay hidden.
  if (publicPrompt) {
    let diagnostic = String(body.error?.message || "Non-JSON error response");
    for (const secret of secrets.filter(Boolean))
      diagnostic = diagnostic.replaceAll(secret, "[redacted]");
    error.publicDiagnostic = diagnostic.slice(0, 1000);
  }
  return error;
}
