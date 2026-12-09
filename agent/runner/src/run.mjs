import { readFile, mkdir, writeFile, cp, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  config,
  availableDays,
  report,
  reservedCost,
  requireAvailableBudget,
} from "@julstok/shared/rules";
import { selectRunDays } from "./run-selection.mjs";
import { stateClient } from "./state-client.mjs";
import { Aoc } from "./aoc.mjs";
import { startModelProxy } from "./model-proxy.mjs";
import { exportSolution } from "./files.mjs";
import { pullImage, testSolution, solve } from "./container.mjs";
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
    case "--live":
      return solveReleasedDays(days);
    default:
      throw new Error("Usage: node agent/runner/src/run.mjs --plan|--status|--live");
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

async function solveReleasedDays(days) {
  const manifest = await checkLiveConfiguration();
  const state = stateClient(process.env.AGENT_WORKER_URL);
  const { days: pending, improve } = await selectRunDays(
    days,
    state,
    process.env.IMPROVE_DAY,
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
    const completed = await solveDay({ day, state, readme, plan, improve });
    if (!completed) break;
  }
}

async function checkLiveConfiguration() {
  if (process.env.GITHUB_ACTIONS !== "true")
    throw new Error("Live runs are restricted to GitHub Actions.");
  for (const name of ["ANTHROPIC_API_KEY", "AOC_SESSION", "AGENT_WORKER_URL"]) {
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

async function solveDay({ day, state, readme, plan, improve }) {
  const language = languageForDay(day);
  const number = String(day).padStart(2, "0");
  const workspace = path.join(privateRoot, `work-${number}`);
  const home = path.join(privateRoot, `home-${number}`);
  const staged = path.join(privateRoot, "publish", `days/${number}/agent`);
  const aoc = new Aoc({ day, session: process.env.AOC_SESSION, state });
  const initial = await state(day, "claim");
  let proxy;
  let failure;
  try {
    requireAvailableBudget(initial);
    await pullImage(language);
    await restorePublishedCode(number, workspace);
    const instructions = await loadInstructions(language);
    const page = await aoc.getPage();
    await aoc.input();
    if (improve) {
      await access(path.join(workspace, language.entryFile));
      if (page.answers.length !== 2)
        throw new Error("improvement_requires_accepted_answers");
      console.log(`Day ${day}: improving the published solution within its existing budget.`);
    }
    proxy = await startModelProxy({
      day,
      state,
      apiKey: process.env.ANTHROPIC_API_KEY,
      initialPromptIsPublic: true,
    });
    console.log(
      `Day ${day}: started with ${language.name} and agent/runner/skills/${language.id}/SKILL.md.`,
    );
    await runSolver({
      improve,
      day,
      language,
      workspace,
      home,
      instructions,
      readme,
      aoc,
      proxy,
      state,
    });
  } catch (error) {
    failure = error;
  } finally {
    try {
      await proxy?.close();
    } catch (error) {
      failure = error;
    }
    try {
      if (!improve || !failure) {
        await stageApprovedSolution({
          day,
          language,
          workspace,
          staged,
          aoc,
          state,
          plan,
        });
      }
    } catch (error) {
      failure ||= error;
    } finally {
      await state(day, "release");
    }
  }
  const completed = (await state(day, "status")).approved.includes(2);
  if (failure || !completed) {
    console.error(
      `::error::Day ${day} stopped (${publicErrorCode(failure)}). No further puzzles will run in this job. Use the workflow's status mode before retrying.`,
    );
    process.exitCode = 1;
    return false;
  }
  return true;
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
  day,
  language,
  workspace,
  staged,
  aoc,
  state,
  plan,
}) {
  const saved = await state(day, "status");
  if (!saved.approved.length) return;
  if (!(await testSolution(workspace, language)).passed)
    throw new Error("tests_failed");
  const page = await aoc.getPage(true);
  const input = await aoc.input();
  for (const part of saved.approved) {
    if (
      (await solve(workspace, part, input, language)) !== page.answers[part - 1]
    ) {
      throw new Error("accepted_solution_changed");
    }
  }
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
    complete: saved.approved.length === 2,
  });
  await writeFile(planPath, JSON.stringify(plan, null, 2) + "\n");
  console.log(
    `Day ${day}: verified parts ${saved.approved.join(", ")} staged for publication. Recorded model cost: $${(saved.spent / 1e6).toFixed(4)}.`,
  );
}

await main(process.argv[2]);
