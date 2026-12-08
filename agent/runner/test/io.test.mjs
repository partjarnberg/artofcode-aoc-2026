import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, symlink, readFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  puzzlePage,
  submissionResult,
  verifyAccountPage,
  Aoc,
} from "../src/aoc.mjs";
import {
  allowedFile,
  writeSource,
  readSource,
  checkPrivacy,
  exportSolution,
} from "../src/files.mjs";
import {
  prepareMessage,
  streamUsage,
  startModelProxy,
} from "../src/model-proxy.mjs";
import { config, transition } from "@julstok/shared/rules";

test("AoC parser separates private accepted answers from puzzle descriptions", () => {
  const page = puzzlePage(
    '<article class="day-desc"><h2>Own fixture</h2><p>Compute <code>x</code>.</p></article><p>Your puzzle answer was <code>1234</code>.</p>',
  );
  assert.equal(page.answers[0], "1234");
  assert.ok(!page.puzzles[0].includes("1234"));
  assert.match(page.puzzles[0], /`x`/);
  assert.throws(() => puzzlePage("<h1>Log in</h1>"));
  assert.equal(
    submissionResult("<article>That's the right answer!</article>").status,
    "accepted",
  );
  assert.deepEqual(
    submissionResult(
      "<article>That's not the right answer; too high.</article>",
    ),
    { status: "wrong", hint: "too high" },
  );
  assert.deepEqual(
    submissionResult(
      "<article>You gave an answer too recently; wait 2m 5s.</article>",
    ),
    { status: "wait", seconds: 130 },
  );
  assert.throws(() => submissionResult("<html>login required</html>"));
});
test("AoC session must belong to the configured account; unknown pages fail closed", () => {
  verifyAccountPage(
    "<main><label>Anonymous User #1487429</label></main>",
    1487429,
  );
  assert.throws(
    () => verifyAccountPage("<main>Anonymous User #123</main>", 1487429),
    /account_not_verified/,
  );
  assert.throws(
    () => verifyAccountPage("<main>Please log in.</main>", 1487429),
    /account_not_verified/,
  );
});
test("long AoC cooldown stops without another request or attempt", async () => {
  const aoc = new Aoc({
    day: 7,
    session: "abcdef",
    fetcher: () => {
      throw new Error("must not fetch");
    },
    state: async (day, op) => {
      assert.equal(op, "status");
      return { nextSubmissionAt: Date.now() + 3600000 };
    },
  });
  aoc.page = { puzzles: ["fixture"], answers: [] };
  await assert.rejects(aoc.submit(1, "42"), /submission_cooldown/);
});
test("model requests forbid premium and server tools, strip caches, and cap output", () => {
  const base = {
    model: config.model,
    max_tokens: 16000,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Hi",
            cache_control: { type: "ephemeral", ttl: "1h" },
          },
        ],
      },
    ],
  };
  const result = prepareMessage(base);
  assert.equal(result.max_tokens, 8192);
  assert.equal(result.service_tier, "standard_only");
  assert.equal(result.messages[0].content[0].cache_control, undefined);
  assert.ok(base.messages[0].content[0].cache_control);
  const withUpdates = {
    ...base,
    thinking: { type: "adaptive", display: "updates" },
  };
  assert.deepEqual(prepareMessage(withUpdates).thinking, {
    type: "adaptive",
    display: "omitted",
  });
  assert.equal(withUpdates.thinking.display, "updates");
  assert.throws(() => prepareMessage({ ...base, model: "another-model" }));
  assert.throws(() =>
    prepareMessage({
      ...base,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
    }),
  );
  assert.throws(() => prepareMessage({ ...base, speed: "fast" }));
});
test("streamed usage is cumulative, not added repeatedly, and requires a complete response", () => {
  const usage = streamUsage();
  const text = [
    {
      type: "message_start",
      message: {
        model: config.model,
        usage: { input_tokens: 100, output_tokens: 1 },
      },
    },
    { type: "message_delta", usage: { output_tokens: 8 } },
    { type: "message_delta", usage: { output_tokens: 12 } },
    { type: "message_stop" },
  ]
    .map((value) => `data: ${JSON.stringify(value)}\n\n`)
    .join("");
  const crlf = text.replaceAll("\n", "\r\n");
  for (let i = 0; i < crlf.length; i++) usage.add(crlf[i]);
  assert.equal(usage.result().usage.output_tokens, 12);
  assert.equal(usage.result().usage.input_tokens, 100);
  assert.throws(() => streamUsage().result(), /incomplete/);
});
test("generated files cannot escape their day; private fragments are blocked before export", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "aoc-files-"));
  try {
    for (const name of [
      "../secret",
      ".env",
      "src/input.txt",
      "src/../../README.md",
      "tests/a.js",
      "Dockerfile",
    ])
      assert.equal(allowedFile(name), false, name);
    await writeSource(root, "src/main.py", "print(1)\n");
    assert.equal(await readSource(root, "src/main.py"), "print(1)\n");
    await symlink("/tmp", path.join(root, "tests"));
    await assert.rejects(
      writeSource(root, "tests/test_escape.py", "x"),
      /Symlinks/,
    );
    assert.throws(
      () => checkPrivacy("hello " + "x".repeat(100), ["x".repeat(150)]),
      /private_material/,
    );
    assert.throws(() => checkPrivacy("sk-ant-" + "a".repeat(30), []), /secret/);
    await rm(path.join(root, "tests"));
    await writeSource(root, "tests/test_solution.py", "test = True\n");
    await writeSource(root, "README.md", "Original explanation.\n");
    const target = path.join(root, "output/days/07/agent");
    await exportSolution({
      source: root,
      target,
      parts: [1],
      metadata: { models: [] },
      privateTexts: [],
    });
    assert.deepEqual(
      JSON.parse(await readFile(path.join(target, "solution.json"), "utf8")),
      { parts: [1] },
    );
    assert.match(
      await readFile(path.join(target, "Dockerfile"), "utf8"),
      /COPY days\/07\/agent\/src/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("real local API proxy reserves before upstream, records usage, and withholds credentials", async () => {
  let s = transition(null, { op: "claim" }, "123");
  let calls = 0;
  const state = async (day, op, body) => {
    s = transition(s, { op, ...body }, "123");
    return s;
  };
  const proxy = await startModelProxy({
    day: 7,
    state,
    apiKey: "private-fixture-key",
    fetcher: async (url, options) => {
      calls++;
      assert.equal(options.headers["anthropic-version"], "2026-10-21");
      assert.equal(Object.keys(s.reservations).length, 1);
      assert.equal(options.headers["x-api-key"], "private-fixture-key");
      return Response.json({
        model: config.model,
        usage: { input_tokens: 10, output_tokens: 2 },
        content: [{ type: "text", text: "done" }],
      });
    },
  });
  try {
    const bad = await fetch(proxy.url + "/v1/messages", {
      method: "POST",
      headers: { "x-api-key": "wrong" },
      body: "{}",
    });
    assert.equal(bad.status, 403);
    assert.equal(calls, 0);
    const response = await fetch(proxy.url + "/v1/messages", {
      method: "POST",
      headers: { "x-api-key": proxy.key },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 100,
        messages: [],
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(s.spent, 40);
    assert.equal(Object.keys(s.reservations).length, 0);
    assert.ok(!(await response.text()).includes("private-fixture-key"));
  } finally {
    await proxy.close();
  }
});

test("provider diagnostics expose fixed error codes without private response content", async () => {
  const { providerError, publicErrorCode } = await import("../src/errors.mjs");
  const error = await providerError(
    Response.json(
      { error: { message: "Your credit balance is too low. private-fixture" } },
      { status: 400 },
    ),
  );
  assert.equal(error.message, "anthropic_http_400_billing_limit");
  assert.equal(error.publicDiagnostic, undefined);
  assert.equal(publicErrorCode(error), error.message);
  assert.equal(publicErrorCode(new Error("private-fixture")), "run_incomplete");
  const other = await providerError(
    Response.json(
      { error: { message: "Invalid input: private-fixture" } },
      { status: 400 },
    ),
  );
  assert.equal(other.message, "anthropic_http_400");
  const publicError = await providerError(
    Response.json(
      { error: { message: "Invalid metadata: fixture-secret" } },
      { status: 400 },
    ),
    { publicPrompt: true, secrets: ["fixture-secret"] },
  );
  assert.equal(publicError.publicDiagnostic, "Invalid metadata: [redacted]");
});

test("definitive API errors release only their reservation and stop SDK retries", async () => {
  let saved = transition(null, { op: "claim" }, "1");
  const previous = crypto.randomUUID();
  saved = transition(saved, { op: "reserve", id: previous }, "1");
  let calls = 0;
  const proxy = await startModelProxy({
    day: 7,
    apiKey: "fixture",
    state: async (day, op, body) =>
      (saved = transition(saved, { op, ...body }, "1")),
    fetcher: async () => {
      calls++;
      return Response.json(
        { error: { message: "Invalid API key: private fixture" } },
        { status: 401 },
      );
    },
  });
  const send = () =>
    fetch(proxy.url + "/v1/messages", {
      method: "POST",
      headers: { "x-api-key": proxy.key },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 100,
        messages: [],
      }),
    });
  try {
    assert.equal((await send()).status, 400);
    assert.equal((await send()).status, 400);
    assert.equal(calls, 1);
    assert.deepEqual(Object.keys(saved.reservations), [previous]);
    assert.equal(saved.spent, 0);
  } finally {
    await assert.rejects(proxy.close(), /anthropic_http_401_authentication/);
  }
});

test("network failures keep the reservation and preserve the original failure", async () => {
  let saved = transition(null, { op: "claim" }, "1");
  const proxy = await startModelProxy({
    day: 7,
    apiKey: "fixture",
    state: async (day, op, body) =>
      (saved = transition(saved, { op, ...body }, "1")),
    fetcher: async () => {
      throw new Error("incomplete_model_response");
    },
  });
  await fetch(proxy.url + "/v1/messages", {
    method: "POST",
    headers: { "x-api-key": proxy.key },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 100,
      messages: [],
    }),
  });
  await assert.rejects(proxy.close(), /incomplete_model_response/);
  assert.equal(Object.keys(saved.reservations).length, 1);
});

test("provider check only reads model metadata and counts a synthetic message", async () => {
  const { checkProvider } = await import("../src/provider-check.mjs");
  const calls = [];
  const result = await checkProvider("fixture", async (url, options) => {
    calls.push(url);
    assert.equal(options.headers["anthropic-version"], "2026-10-21");
    if (url.endsWith("/count_tokens")) {
      assert.deepEqual(JSON.parse(options.body).messages, [
        { role: "user", content: "Reply with OK." },
      ]);
      return Response.json({ input_tokens: 5 });
    }
    return Response.json({ id: config.model });
  });
  assert.equal(result.generatedTokens, 0);
  assert.deepEqual(calls, [
    `https://api.anthropic.com/v1/models/${config.model}`,
    "https://api.anthropic.com/v1/messages/count_tokens",
  ]);
});

test("Worker URLs accept a trailing slash and whitespace without changing the authentication audience", async () => {
  const { workerOrigin } = await import("../src/state-client.mjs");
  const origin =
    "https://partjarnberg-aoc-2026-agent.artofcode-advent.workers.dev";
  assert.equal(workerOrigin("  " + origin + "/\n"), origin);
  for (const value of [
    "",
    origin + "/state",
    origin + "?token=x",
    origin + "#fragment",
    origin.replace("https:", "http:"),
    "https://example.com",
  ])
    assert.throws(() => workerOrigin(value));
});

