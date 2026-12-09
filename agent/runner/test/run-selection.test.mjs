import test from "node:test";
import assert from "node:assert/strict";
import { selectRunDays } from "../src/run-selection.mjs";
import { solverPrompt } from "../src/solver.mjs";

const completed = { published: "original-commit", approved: [1, 2], spent: 600000 };

test("scheduled runs skip published days, explicit improvement selects only its target", async () => {
  const calls = [];
  const state = async (day, op) => {
    calls.push([day, op]);
    return day === 9 ? completed : { published: null, approved: [] };
  };
  assert.deepEqual(await selectRunDays([9, 10], state), { days: [10], improve: false });
  calls.length = 0;
  assert.deepEqual(await selectRunDays([9, 10], state, "9"), { days: [9], improve: true });
  assert.deepEqual(calls, [[9, "status"]]);
  assert.equal(completed.spent, 600000);
  assert.equal(completed.published, "original-commit");
});

test("improvement rejects unreleased days and incomplete or unpublished solutions", async () => {
  for (const value of ["10", "6", "9x", "0"])
    await assert.rejects(selectRunDays([7, 8, 9], async () => completed, value), /released day/);
  for (const saved of [{ approved: [1, 2] }, { published: "commit", approved: [1] }])
    await assert.rejects(selectRunDays([9], async () => saved, "9"), /accepted and published/);
});

test("improvement prompt asks for current skill, existing code and regression checks", () => {
  const args = { day: 9, language: { name: "Java" }, readme: "repository reference" };
  const improve = solverPrompt({ ...args, improve: true });
  assert.match(improve, /existing accepted solution.*day 9.*Java/);
  assert.match(improve, /current selected language skill/);
  assert.match(improve, /never posts answers to AoC/);
  assert.match(improve, /Work only on this day/);
  assert.match(solverPrompt(args), /^Solve Advent of Code/);
});
