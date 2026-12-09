import { realpath } from "node:fs/promises";
import { execute } from "./process.mjs";
import { listFiles } from "./files.mjs";
import { languages } from "./languages.mjs";

export async function pullImage(language) {
  const result = await execute("docker", ["pull", language.image], {
    timeout: 180_000,
  });
  if (result.code !== 0)
    throw new Error(
      `${language.name} Docker image ${language.image} is unavailable: ${result.stderr}`,
    );
}

export async function runInContainer(root, language, command, input = "") {
  const directory = await realpath(root);
  const name = `aoc-agent-${crypto.randomUUID()}`;
  const options = [
    "run",
    "--rm",
    "--name",
    name,
    "--network",
    "none",
    "--read-only",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--memory",
    "512m",
    "--cpus",
    "1",
    "--pids-limit",
    "64",
    "--user",
    "65532:65532",
    "--tmpfs",
    "/tmp:rw,noexec,nosuid,size=64m",
    ...(language.nativeBuild ? ["--tmpfs", "/build:rw,exec,nosuid,nodev,size=256m,mode=1777"] : []),
    "--mount",
    `type=bind,src=${directory},dst=/app,readonly`,
    "--workdir",
    "/app",
    ...language.environment.flatMap((variable) => ["--env", variable]),
    "-i",
    language.image,
    ...command,
  ];
  try {
    return await execute("docker", options, { input, timeout: 60_000 });
  } finally {
    await execute("docker", ["rm", "--force", name], { timeout: 10_000 });
  }
}

export async function testSolution(root, language = languages.python) {
  const files = await listFiles(root, language);
  if (!files.includes(language.testFile))
    throw new Error(`Write ${language.testFile} first.`);
  const result = await runInContainer(root, language, language.testCommand);
  const passed =
    result.code === 0 &&
    !result.timedOut &&
    !result.truncated &&
    language.testsPassed(result.stderr + result.stdout);
  return { ...result, passed };
}

export async function solve(root, part, input, language = languages.python) {
  if (![1, 2].includes(part)) throw new Error("invalid_part");
  const result = await runInContainer(
    root,
    language,
    language.runCommand(part),
    input,
  );
  const answer = result.stdout.trim();
  if (
    result.code !== 0 ||
    result.timedOut ||
    result.truncated ||
    !answer ||
    answer.length > 100 ||
    /[\r\n]/.test(answer)
  ) {
    throw new Error("Solution must finish and print exactly one answer line.");
  }
  return answer;
}
