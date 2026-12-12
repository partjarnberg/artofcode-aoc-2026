import { setTimeout as sleep } from "node:timers/promises";
import { config, requireAvailableBudget, reservedCost } from "@julstok/shared/rules";

const fixes = new Map([
  ["missing_files", "Complete the entry file, tests and Swedish README."],
  ["tests_failed", "Run run_tests, inspect the failure and fix the code or tests."],
  ["invalid_solution_output", "Make sure the program finishes with one answer line."],
  ["accepted_solution_changed", "Restore the previously accepted behaviour and add a regression test."],
  ["part_one_missing", "Part 1 is still pending. Diagnose it and use submit_solution when ready."],
  ["part_two_missing", "Re-read Part 2. Implement and verify the missing calculation."],
]);

async function checkLimits(saved) {
  requireAvailableBudget(saved);
  if (reservedCost(saved)) throw new Error("incomplete_model_response");
  const delay = (saved.nextSubmissionAt || 0) - Date.now();
  if (delay > 65_000) throw new Error("submission_cooldown");
  for (const part of [1, 2]) {
    const attempts = saved.attempts[part]?.length || 0;
    if (!saved.approved.includes(part) && attempts >= config.maxSubmissionsPerPart)
      throw new Error("submission_limit");
  }
  if (delay > 0) await sleep(delay);
}

export async function runWithFeedback({ day, state, run, verify }) {
  const deadline = Date.now() + 20 * 60 * 1000;
  let maxTurns = config.maxTurnsPerPuzzle;
  let feedback = "";
  for (;;) {
    await checkLimits(await state(day, "status"));
    const timeoutMs = deadline - Date.now();
    if (timeoutMs <= 0) throw new Error("runtime_limit");
    const turns = await run({ feedback, maxTurns, timeoutMs });
    try {
      return await verify();
    } catch (error) {
      if (feedback || !fixes.has(error.message)) throw error;
      if (!Number.isSafeInteger(turns) || turns < 1 || turns >= maxTurns)
        throw new Error("turn_limit");
      maxTurns -= turns;
      feedback = fixes.get(error.message);
      console.log(`Day ${day}: host check failed (${error.message}). Checking limits for one repair.`);
    }
  }
}
