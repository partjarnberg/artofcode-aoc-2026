import { readFile, cp, access, readdir, lstat, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config, validDay, availableDays } from "@julstok/shared/rules";
import { execute } from "./process.mjs";
import { languageForDay } from "./languages.mjs";
import { dispatchWorkflow } from "@julstok/shared/github";
import { allowedFile } from "./files.mjs";
import { stateClient } from "./state-client.mjs";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));
const publishRoot = path.join(repositoryRoot, ".private/agent/publish");

async function main() {
  const plan = await readPublishPlan();
  if (!plan.length) {
    console.log("Nothing verified for publication.");
    return;
  }
  if (!process.env.GH_TOKEN || process.env.GITHUB_ACTIONS !== "true") {
    throw new Error("Publication requires the GitHub workflow token.");
  }
  const git = gitClient(process.env.GH_TOKEN);
  await updateCheckout(git, plan);
  for (const item of plan) await copyVerifiedSolution(git, item);
  await commitAndPush(git, plan);
  const commit = await git(["rev-parse", "HEAD"]);
  await startAnalysis();
  await markPublished(plan, commit);
  console.log(`Pushed ${commit} and started Publicera Advent-lösningar.`);
}

async function readPublishPlan() {
  const file = path.join(repositoryRoot, ".private/agent/publish-plan.json");
  if (
    !(await access(file).then(
      () => true,
      () => false,
    ))
  )
    return [];
  const plan = JSON.parse(await readFile(file, "utf8"));
  for (const item of plan) validDay(item.day);
  return plan;
}

function gitClient(token) {
  const credentials = Buffer.from(`x-access-token:${token}`).toString("base64");
  const env = {
    ...process.env,
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${credentials}`,
  };
  return async (args) => {
    const result = await execute("git", args, { cwd: repositoryRoot, env });
    if (result.code !== 0)
      throw new Error(
        `Git ${args[0]} failed; no force push will be attempted.`,
      );
    return result.stdout.trim();
  };
}

function solutionPath(day) {
  return `days/${String(day).padStart(2, "0")}/agent`;
}

async function updateCheckout(git, plan) {
  if (await git(["status", "--porcelain"]))
    throw new Error("Checkout must be clean before publication.");
  const initial = await git(["rev-parse", "HEAD"]);
  await git(["fetch", "origin", config.branch]);
  const remote = `origin/${config.branch}`;
  if ((await git(["rev-parse", remote])) === initial) return;
  const protectedPaths = [
    "agent/",
    ".github/",
    "advent.json",
    ...plan.map((item) => solutionPath(item.day)),
  ];
  if (
    await git(["diff", "--name-only", initial, remote, "--", ...protectedPaths])
  ) {
    throw new Error(
      "Agent files changed during this run. Download the verified artifact; no existing work will be overwritten.",
    );
  }
  await git(["merge", "--ff-only", remote]);
}

async function copyVerifiedSolution(git, item) {
  const relative = solutionPath(item.day);
  const staged = path.join(publishRoot, relative);
  const destination = path.join(repositoryRoot, relative);
  await checkPublishFiles(staged, languageForDay(item.day));
  await checkDestination(relative);
  await cp(staged, destination, { recursive: true, dereference: false });
  if (item.parts.includes(2)) await removePartialConfiguration(destination);
  await git(["add", "--", relative]);
}

async function checkPublishFiles(directory, language, prefix = "") {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new Error("Cannot publish symlinks.");
    if (entry.isDirectory()) {
      await checkPublishFiles(path.join(directory, entry.name), language, name);
    } else if (
      !allowedFile(name, language) &&
      !["run.json", "solution.json", "Dockerfile"].includes(name)
    ) {
      throw new Error("Unexpected publish file.");
    }
  }
}

async function checkDestination(relative) {
  let parent = repositoryRoot;
  for (const component of relative.split("/")) {
    parent = path.join(parent, component);
    if ((await lstat(parent).catch(() => null))?.isSymbolicLink())
      throw new Error("Unsafe destination.");
  }
}

async function removePartialConfiguration(destination) {
  const file = path.join(destination, "solution.json");
  if (
    !(await access(file).then(
      () => true,
      () => false,
    ))
  )
    return;
  const previous = JSON.parse(await readFile(file, "utf8"));
  if (Object.keys(previous).some((key) => key !== "parts")) {
    throw new Error("An existing custom solution.json needs review.");
  }
  await rm(file);
}

async function commitAndPush(git, plan) {
  if (!(await git(["diff", "--cached", "--name-only"]))) return;
  await git([
    "-c",
    "user.name=ART of Code agent",
    "-c",
    "user.email=41898282+github-actions[bot]@users.noreply.github.com",
    "commit",
    "-m",
    `Add agent solutions for day ${plan.map((item) => item.day).join(", ")}`,
  ]);
  await git(["push", "origin", `HEAD:${config.branch}`]);
}

async function startAnalysis() {
  const response = await dispatchWorkflow("advent.yml", process.env.GH_TOKEN);
  if (response.status !== 204) {
    throw new Error(
      "Code was pushed, but publication workflow dispatch failed. Rerun Publicera Advent-lösningar on main.",
    );
  }
}

async function markPublished(plan, commit) {
  const state = stateClient(process.env.AGENT_WORKER_URL);
  for (const item of plan) {
    if (item.complete) await state(item.day, "published", { commit });
  }
}

async function notifyPublishedSolutions() {
  const state = stateClient(process.env.AGENT_WORKER_URL);
  for (const day of availableDays()) {
    if (day < config.discussions.firstDay) continue;
    const result = await state(day, "announce");
    console.log(`Discussion day ${day}: ${result.status}${result.url ? ` ${result.url}` : ""}`);
  }
}

if (process.argv.includes("--notify")) await notifyPublishedSolutions();
else await main();
