import { writeFixture } from "./fixtures.mjs";
import assert from "node:assert/strict";
import { mkdtemp, chmod, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { languages } from "../src/languages.mjs";
import {
  pullImage,
  testSolution,
  solve,
  runInContainer,
} from "../src/container.mjs";
import { execute } from "../src/process.mjs";
import { exportSolution } from "../src/files.mjs";

for (const [id, language] of Object.entries(languages)) {
  const root = await mkdtemp(path.join(tmpdir(), `aoc-${id}-`));
  const workspace = path.join(root, "work");
  const image = `aoc-agent-smoke-${id}`;
  try {
    await chmod(root, 0o755);
    await writeFixture(workspace, id);
    await pullImage(language);
    const tests = await testSolution(workspace, language);
    assert.equal(
      tests.passed,
      true,
      `${id}: tests and isolation: ${tests.stderr} ${tests.stdout}`,
    );
    assert.equal(await solve(workspace, 1, "4\n7\n", language), "11");
    assert.equal(await solve(workspace, 2, "4\n7\n", language), "22");
    const uid = await runInContainer(workspace, language, ["id", "-u"]);
    assert.equal(uid.stdout.trim(), "65532", `${id}: unprivileged user`);
    const isolation = await runInContainer(workspace, language, [
      "sh",
      "-ec",
      'test -z "${ANTHROPIC_API_KEY+x}"; test -z "${AOC_SESSION+x}"; test -z "${GH_TOKEN+x}"; test -z "${ACTIONS_ID_TOKEN_REQUEST_TOKEN+x}"; ! touch /app/forbidden.txt',
    ]);
    assert.equal(
      isolation.code,
      0,
      `${id}: container must withhold secrets and reject writes`,
    );
    const target = path.join(root, "days/09/agent");
    await exportSolution({
      source: workspace,
      target,
      language,
      parts: [1, 2],
      metadata: { models: [] },
      privateTexts: [],
    });
    const built = await execute(
      "docker",
      ["build", "-f", path.join(target, "Dockerfile"), "-t", image, root],
      { timeout: 180_000 },
    );
    assert.equal(
      built.code,
      0,
      `${id}: exported Dockerfile must build: ${built.stderr}`,
    );
    for (const part of [1, 2]) {
      const result = await execute(
        "docker",
        [
          "run",
          "--rm",
          "--network",
          "none",
          "-i",
          image,
          "--part",
          String(part),
        ],
        { input: "4\n7\n" },
      );
      assert.equal(result.code, 0, result.stderr);
      assert.equal(result.stdout.trim(), String(11 * part));
    }
    console.log(
      `${language.name}: isolation, tests, stdin, both parts and exported Docker image passed.`,
    );
  } catch (error) {
    console.error(
      `::error::${error.message.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`,
    );
    throw error;
  } finally {
    await execute("docker", ["image", "rm", "--force", image]);
    await rm(root, { recursive: true, force: true });
  }
}
