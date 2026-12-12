import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFixture } from "./fixtures.mjs";
import { transition, emptyDay, config } from "@julstok/shared/rules";
import { Aoc, puzzlePage, partTwoStatus } from "../src/aoc.mjs";
import { verifyWorkspace, canResumeWithoutModel } from "../src/verification.mjs";
import { runWithFeedback } from "../src/feedback.mjs";
import { languageForDay } from "../src/languages.mjs";

const first = '<article class="day-desc">First</article><p>Your puzzle answer was <code>42</code>.</p>';
const second = '<article class="day-desc">Next</article>';
const done = '<p class="day-success">Both parts of this puzzle are complete! <span>**</span></p>';
const form = '<form><input type="hidden" name="level" value="2"><input name="answer"></form>';
const page = suffix => puzzlePage(`<main>${first}${suffix}</main>`);

test("only explicit finale completion permits one answer, even without a second article", () => {
  assert.equal(partTwoStatus(12, page(done)), "complete_without_second_answer");
  assert.equal(partTwoStatus(11, page(second + done)), "unconfirmed");
  assert.equal(partTwoStatus(12, page(second + form)), "open");
  assert.equal(partTwoStatus(12, page(second + form + done)), "unconfirmed");
  assert.equal(partTwoStatus(12, page(second + form.replace('name="answer"', 'type="hidden" name="answer"'))), "unconfirmed");
  assert.equal(partTwoStatus(12, page(`<article class="day-desc">${done}</article>`)), "unconfirmed");
  assert.equal(partTwoStatus(12, page(second + "<p>Your puzzle answer was <code>84</code>.</p>" + done)), "accepted");
});

test("a missing field never triggers a POST or consumes a submission", async () => {
  const aoc = new Aoc({ day: 12, session: "abc", state: () => assert.fail("state mutation") });
  let reads = 0;
  aoc.request = async (suffix, body) => {
    assert.equal(body, undefined);
    reads++;
    return `<main>${first}${second}</main>`;
  };
  await assert.rejects(aoc.submit(2, "42"), /aoc_completion_uncertain/);
  assert.equal(reads, 2);
  aoc.page = page(second + done);
  assert.deepEqual(await aoc.submit(2, "42"), { status: "complete_without_second_answer" });
  assert.equal(reads, 2);
});

test("a real second calculation on the final day still uses the normal submission path", async () => {
  const ops = [];
  const aoc = new Aoc({
    day: 12, session: "abc",
    state: async (_, op) => { ops.push(op); return {}; },
  });
  aoc.page = page(second + form);
  aoc.request = async (suffix, body) => {
    if (!suffix) return `<main>${first}${second}<p>Your puzzle answer was <code>84</code>.</p>${done}</main>`;
    assert.equal(suffix, "/answer");
    assert.equal(body.get("level"), "2");
    return "<article>That's the right answer!</article>";
  };
  assert.deepEqual(await aoc.submit(2, "84"), { status: "accepted" });
  assert.deepEqual(ops, ["status", "attempt", "approve"]);
  assert.ok(canResumeWithoutModel({ approved: [1, 2] }, await aoc.partTwo()));
});

test("resume verifies only the implemented calculation and preserves cost, attempts and parts", async t => {
  const workspace = await mkdtemp(join(tmpdir(), "julstok-final-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  await writeFixture(workspace, "zig");
  let saved = transition(null, { op: "claim" }, "run");
  saved.approved = [1];
  saved.spent = 5_000_000;
  saved.attempts = { 1: [{}], 2: [{}] };
  const state = async (day, op) => saved = transition(saved, { day, op }, "run");
  const aoc = { getPage: async () => page(second + done), input: async () => "synthetic" };
  const context = {
    day: 12, aoc, state, language: languageForDay(12),
    workspace,
  };
  assert.ok(canResumeWithoutModel(saved, partTwoStatus(12, await aoc.getPage())));
  assert.equal(canResumeWithoutModel(saved, "open"), false);
  const test = async () => ({ passed: true });
  await assert.rejects(verifyWorkspace(context, { test, compute: async () => "wrong" }), /accepted_solution_changed/);
  assert.ok(!saved.finalStar);
  const verified = await verifyWorkspace(context, { test, compute: async (_, part) => {
    assert.equal(part, 1);
    return "42";
  } });
  assert.equal(verified.complete, true);
  assert.deepEqual(saved.approved, [1]);
  assert.equal(saved.spent, 5_000_000);
  assert.deepEqual(saved.attempts, { 1: [{}], 2: [{}] });
  aoc.getPage = async () => page(second);
  await assert.rejects(verifyWorkspace(context, { test, compute: async () => "42" }), /aoc_completion_uncertain/);
});

test("the host returns one actionable repair with the remaining turns", async () => {
  const sessions = [];
  const result = await runWithFeedback({
    day: 11,
    state: async () => emptyDay(),
    run: async options => { sessions.push(options); return 6; },
    verify: async () => {
      if (sessions.length === 1) throw new Error("tests_failed");
      return "verified";
    },
  });
  assert.equal(result, "verified");
  assert.equal(sessions.length, 2);
  assert.match(sessions[1].feedback, /run_tests/);
  assert.equal(sessions[1].maxTurns, config.maxTurnsPerPuzzle - 6);
  assert.ok(sessions[1].timeoutMs <= sessions[0].timeoutMs);
});

test("no retry on an uncertain page, exhausted limits, cooldown or a failed repair", async () => {
  for (const [failure, changes, expected, limit] of [
    ["aoc_completion_uncertain", {}, /aoc_completion_uncertain/, 1],
    ["tests_failed", { spent: 5_000_000 }, /budget_exhausted/, 1],
    ["tests_failed", { nextSubmissionAt: Date.now() + 300_000 }, /submission_cooldown/, 1],
    ["part_one_missing", { attempts: { 1: [{}, {}] } }, /submission_limit/, 1],
    ["tests_failed", { reservations: { unknown: { amount: 1 } } }, /incomplete_model_response/, 1],
    ["part_two_missing", {}, /part_two_missing/, 2],
  ]) {
    let calls = 0;
    await assert.rejects(runWithFeedback({
      day: 11,
      state: async () => ({ ...emptyDay(), ...(calls ? changes : {}) }),
      run: async () => ++calls,
      verify: async () => { throw new Error(failure); },
    }), expected);
    assert.equal(calls, limit);
  }
});
