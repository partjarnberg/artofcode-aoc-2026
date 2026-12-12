import { isComplete } from "@julstok/shared/rules";
import { partTwoStatus } from "./aoc.mjs";
import { listFiles } from "./files.mjs";
import { testSolution, solve } from "./container.mjs";

export function canResumeWithoutModel(saved, status) {
  return saved.approved.includes(1) &&
    (status === "complete_without_second_answer" ||
     (status === "accepted" && saved.approved.includes(2)));
}

export async function verifyWorkspace(
  { day, aoc, state, workspace, language, partialOnly = false },
  { test = testSolution, compute = solve } = {},
) {
  let saved = await state(day, "status");
  if (partialOnly && (isComplete(saved) || !saved.approved.length ||
      !aoc.page?.answers[0] || aoc.cachedInput === null)) return;
  if (!saved.approved.includes(1)) throw new Error("part_one_missing");
  const files = await listFiles(workspace, language);
  if (![language.entryFile, language.testFile, "README.md"].every(file => files.includes(file)))
    throw new Error("missing_files");
  if (!(await test(workspace, language)).passed) throw new Error("tests_failed");

  const page = await aoc.getPage(!partialOnly);
  const input = await aoc.input();
  for (const part of saved.approved) {
    if (!page.answers[part - 1]) throw new Error("aoc_completion_uncertain");
    if (await compute(workspace, part, input, language) !== page.answers[part - 1])
      throw new Error("accepted_solution_changed");
  }

  if (partialOnly) return { saved, input, page, complete: false };
  const status = partTwoStatus(day, page);
  if (status === "complete_without_second_answer") {
    if (!saved.finalStar) saved = await state(day, "final_star");
    console.log(`Day ${day}: AoC confirms two stars with one recorded answer. Verified part 1 only.`);
  } else if (saved.finalStar || status === "unconfirmed") {
    throw new Error("aoc_completion_uncertain");
  }
  return { saved, input, page, complete: isComplete(saved) };
}
