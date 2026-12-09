import { writeFixture } from "./fixtures.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  languages,
  languageForDay,
  loadInstructions,
} from "../src/languages.mjs";
import { allowedFile, writeSource, exportSolution } from "../src/files.mjs";

test("every day selects a supported language and loads only its skill", async () => {
  const expected = {
    7: "python",
    8: "python",
    9: "java",
    10: "erlang",
    11: "rust",
    12: "zig",
  };
  for (const [day, id] of Object.entries(expected)) {
    const language = languageForDay(Number(day));
    assert.equal(language.id, id);
    const instructions = await loadInstructions(language);
    assert.ok(instructions.includes("submit_solution(part=1)"));
    assert.ok(instructions.includes(`## Selected language: ${language.name}`));
    assert.ok(instructions.includes(`# ${language.name}`));
    assert.ok(!instructions.includes(`name: ${id}`), "skill frontmatter is stripped");
    assert.equal(typeof language.image, "string");
    for (const other of Object.keys(languages).filter((name) => name !== id)) {
      assert.ok(!instructions.includes(`# ${languages[other].name}\n`));
    }
  }
  assert.throws(() => languageForDay(13), /invalid_day/);
});

test("each language limits source files and exports the matching Docker image", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "aoc-languages-"));
  try {
    for (const [id, language] of Object.entries(languages)) {
      assert.equal(allowedFile(language.entryFile, language), true);
      assert.equal(allowedFile(language.testFile, language), true);
      for (const name of [
        "../secret",
        "src/../README.md",
        "src/input.txt",
        "Dockerfile",
        ".env",
      ]) {
        assert.equal(allowedFile(name, language), false, `${id}: ${name}`);
      }
      for (const other of Object.values(languages).filter(
        (other) => other !== language,
      )) {
        assert.equal(allowedFile(other.entryFile, language), false);
      }
      const source = path.join(root, id, "work");
      await writeFixture(source, id);
      await assert.rejects(writeSource(source, "../secret", "x", language));
      const target = path.join(root, id, "days/09/agent");
      await exportSolution({
        source,
        target,
        language,
        parts: [1, 2],
        metadata: { models: [] },
        privateTexts: [],
      });
      const docker = await readFile(path.join(target, "Dockerfile"), "utf8");
      assert.ok(docker.startsWith(`FROM ${language.image}\n`));
      assert.ok(docker.includes(JSON.stringify(language.entrypoint)));
      assert.equal(
        await readFile(path.join(target, language.entryFile), "utf8"),
        await readFile(path.join(source, language.entryFile), "utf8"),
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("test summaries reject empty, skipped and failed suites", () => {
  assert.equal(languages.python.testsPassed("Ran 0 tests"), false);
  assert.equal(languages.python.testsPassed("Ran 3 tests; skipped=1"), false);
  assert.equal(languages.python.testsPassed("Ran 3 tests\n\nOK"), true);
  assert.equal(languages.java.testsPassed("Passed 0 tests."), false);
  assert.equal(languages.java.testsPassed("Passed 3 tests."), true);
  assert.equal(
    languages.erlang.testsPassed("There were no tests to run."),
    false,
  );
  assert.equal(languages.erlang.testsPassed("All 2 tests passed."), true);
  assert.equal(languages.erlang.testsPassed("Test passed."), true);
  assert.equal(
    languages.erlang.testsPassed("All 2 tests passed. Test cancelled"),
    false,
  );
});


test("native test summaries reject empty, skipped, failed and leaking suites", () => {
  assert.equal(languages.rust.testsPassed("test result: ok. 2 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out;"), true);
  for (const summary of ["test result: ok. 0 passed; 0 failed; 0 ignored;", "test result: ok. 1 passed; 0 failed; 1 ignored;", "test result: FAILED. 1 passed; 1 failed; 0 ignored;"]) {
    assert.equal(languages.rust.testsPassed(summary), false);
  }
  assert.equal(languages.zig.testsPassed("1/1 test.parts...OK\nAll 1 tests passed.\n"), true);
  for (const summary of ["All 0 tests passed.", "1 passed; 1 skipped; 0 failed.", "1 passed; 0 skipped; 1 failed.", "All 1 tests passed.\n1 tests leaked memory."]) {
    assert.equal(languages.zig.testsPassed(summary), false);
  }
});
