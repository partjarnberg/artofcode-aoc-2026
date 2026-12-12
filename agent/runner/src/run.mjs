import { readFile, mkdir, writeFile, cp, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  config,
  availableDays,
  report,
  reservedCost,
  isComplete,
} from "@julstok/shared/rules";
import { selectRunDays } from "./run-selection.mjs";
import { stateClient } from "./state-client.mjs";
import { Aoc } from "./aoc.mjs";
import { startModelProxy } from "./model-proxy.mjs";
import { exportSolution } from "./files.mjs";
import { pullImage } from "./container.mjs";
import { runWithFeedback } from "./feedback.mjs";
import { canResumeWithoutModel, verifyWorkspace } from "./verification.mjs";
import { languageForDay, loadInstructions } from "./languages.mjs";
import { runSolver } from "./solver.mjs";
import { publicErrorCode } from "./errors.mjs";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));
const privateRoot = path.join(repositoryRoot, ".private/agent");
const planPath = path.join(privateRoot, "publish-plan.json");

async function main(mode) {
  const days = availableDays();
  switch (mode) {
    case "--plan":
      return printPlan(days);
    case "--status":
      return printStatus(days);
    case "--verify":
      return solveReleasedDays(days, true);
    case "--live":
      return solveReleasedDays(days);
    default:
      throw new Error("Usage: node agent/runner/src/run.mjs --plan|--status|--verify|--live");
  }
}

function printPlan(days) {
  console.log(
    `Year ${config.year}; model ${config.model}; at most $${config.budgetUsdPerPuzzle} per puzzle, shared by both parts and reruns.`,
  );
  for (let day = config.firstDay; day <= config.lastDay; day++) {
    console.log(
      `Day ${day}: ${languageForDay(day).name}; ${days.includes(day) ? "released" : "not yet released"}.`,
    );
  }
  console.log(
    "Plan only: no model calls, AoC requests, submissions or pushes.",
  );
}

async function printStatus(days) {
  const state = stateClient(process.env.AGENT_WORKER_URL);
  for (const day of days) {
    const saved = await state(day, "status");
    console.log(
      JSON.stringify({
        day,
        language: languageForDay(day).name,
        spentUsd: saved.spent / 1e6,
        reservedUsd: reservedCost(saved) / 1e6,
        acceptedParts: saved.approved,
        finalStar: Boolean(saved.finalStar),
        complete: isComplete(saved),
        publishedCommit: saved.published,
        attempts: Object.fromEntries(
          Object.entries(saved.attempts).map(([part, attempts]) => [
            part,
            attempts.length,
          ]),
        ),
        cooldownUntil: saved.nextSubmissionAt
          ? new Date(saved.nextSubmissionAt).toISOString()
          : null,
      }),
    );
  }
}

async function solveReleasedDays(days, verifyOnly = false) {
  const manifest = await checkLiveConfiguration(verifyOnly);
  const state = stateClient(process.env.AGENT_WORKER_URL);
  const { days: pending, improve } = await selectRunDays(
    days,
    state,
    verifyOnly ? "none" : process.env.IMPROVE_DAY,
  );
  if (!pending.length) {
    console.log(
      "All released puzzles are already published. No model or AoC calls needed.",
    );
    return;
  }
  const account = new Aoc({
    day: pending[0],
    session: process.env.AOC_SESSION,
    state,
  });
  await account.verifyAccount(manifest.aoc_user_id);
  await mkdir(privateRoot, { recursive: true });
  await writeFile(planPath, "[]\n");
  const readme = await readFile(path.join(repositoryRoot, "README.md"), "utf8");
  const plan = [];
  for (const day of pending) {
    if (verifyOnly && !(await state(day, "status")).approved.length) continue;
    const completed = await solveDay({ day, state, readme, plan, improve, verifyOnly });
    if (!completed) break;
  }
}

async function checkLiveConfiguration(verifyOnly) {
  if (process.env.GITHUB_ACTIONS !== "true")
    throw new Error("Live runs are restricted to GitHub Actions.");
  const required = ["AOC_SESSION", "AGENT_WORKER_URL"];
  if (!verifyOnly) required.push("ANTHROPIC_API_KEY");
  for (const name of required) {
    if (!process.env[name]) throw new Error(`Missing ${name}.`);
  }
  const manifest = JSON.parse(
    await readFile(path.join(repositoryRoot, "advent.json"), "utf8"),
  );
  if (
    manifest.year !== config.year ||
    String(manifest.aoc_user_id) !== "1487429"
  ) {
    throw new Error("Unexpected advent.json account or year.");
  }
  return manifest;
}

async function solveDay({ day, state, readme, plan, improve, verifyOnly }) {
  const language = languageForDay(day);
  const number = String(day).padStart(2, "0");
  const workspace = path.join(privateRoot, `work-${number}`);
  const home = path.join(privateRoot, `home-${number}`);
  const staged = path.join(privateRoot, "publish", `days/${number}/agent`);
  const aoc = new Aoc({ day, session: process.env.AOC_SESSION, state });
  const initial = await state(day, "claim");
  const context = { day, language, workspace, aoc, state };
  let verified;
  let started = false;
  let failure;
  try {
    await pullImage(language);
    await restorePublishedCode(number, workspace);
    await aoc.getPage();
    const status = initial.approved.includes(1) ? await aoc.partTwo() : "locked";
    const hasSource = await access(path.join(workspace, language.entryFile))
      .then(() => true, () => false);
    const resume = !improve && hasSource && canResumeWithoutModel(initial, status);
    if (verifyOnly || resume) {
      console.log(`Day ${day}: checking existing code without Claude or submissions.`);
      verified = await verifyWorkspace(context);
    } else {
      if (improve) {
        if (!hasSource || !canResumeWithoutModel(initial, status))
          throw new Error("improvement_requires_accepted_answers");
      }
      const instructions = await loadInstructions(language);
      await aoc.input();
      console.log(`Day ${day}: started with ${language.name} and agent/runner/skills/${language.id}/SKILL.md.`);
      await runWithFeedback({
        day,
        state,
        run: limits => {
          started = true;
          verified = undefined;
          return runSession({ ...context, home, instructions, readme, improve, ...limits });
        },
        verify: async () => {
          verified = await verifyWorkspace(context);
          if (!verified.complete) throw new Error("part_two_missing");
        },
      });
    }
    if (!verified.complete) throw new Error("part_two_missing");
  } catch (error) {
    failure = error;
  } finally {
    try {
      if (failure && started && !improve) {
        verified ??= await verifyWorkspace({ ...context, partialOnly: true });
      }
      if (verified && (!failure || (started && !improve && !verified.complete)))
        await stageApprovedSolution({ ...context, staged, plan, verified });
    } catch (error) {
      failure ||= error;
    } finally {
      await state(day, "release");
    }
  }
  if (failure) {
    console.error(
      `::error::Day ${day} stopped (${publicErrorCode(failure)}). No further puzzles will run in this job. Use the workflow's status mode before retrying.`,
    );
    process.exitCode = 1;
    return false;
  }
  return true;
}

async function runSession(options) {
  const proxy = await startModelProxy({
    day: options.day,
    state: options.state,
    apiKey: process.env.ANTHROPIC_API_KEY,
    initialPromptIsPublic: true,
  });
  try {
    return await runSolver({ ...options, proxy });
  } finally {
    await proxy.close();
  }
}

async function restorePublishedCode(number, workspace) {
  await mkdir(workspace, { recursive: true });
  const published = path.join(repositoryRoot, `days/${number}/agent`);
  for (const name of ["src", "tests", "README.md"]) {
    const source = path.join(published, name);
    if (
      await access(source).then(
        () => true,
        () => false,
      )
    ) {
      await cp(source, path.join(workspace, name), {
        recursive: true,
        dereference: false,
      });
    }
  }
}

async function stageApprovedSolution({
  day, language, workspace, staged, plan, verified,
}) {
  const { saved, page, input, complete } = verified;
  await exportSolution({
    source: workspace,
    target: staged,
    language,
    parts: saved.approved,
    metadata: report(saved),
    privateTexts: [
      input,
      ...page.puzzles,
      process.env.AOC_SESSION,
      process.env.ANTHROPIC_API_KEY,
    ],
  });
  plan.push({
    day,
    parts: saved.approved,
    complete,
  });
  await writeFile(planPath, JSON.stringify(plan, null, 2) + "\n");
  console.log(
    `Day ${day}: verified parts ${saved.approved.join(", ")} staged for publication. Recorded model cost: $${(saved.spent / 1e6).toFixed(4)}.`,
  );
}

await main(process.argv[2]);
