import { languageForDay, loadInstructions } from "../src/languages.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runSolver } from "../src/solver.mjs";
import { startModelProxy } from "../src/model-proxy.mjs";
import { config, transition } from "@julstok/shared/rules";

test(
  "production solver options and real MCP schemas work with a mock model API",
  { timeout: 60000 },
  async () => {
    const language = languageForDay(9);
    const instructions = await loadInstructions(language);
    const root = await mkdtemp(path.join(tmpdir(), "aoc-solver-"));
    const workspace = path.join(root, "work");
    await mkdir(workspace);
    let saved = transition(null, { op: "claim" }, "1"),
      requests = 0,
      puzzleReads = 0;
    const state = async (day, op, body) => {
      saved = transition(saved, { op, ...body }, "1");
      return saved;
    };
    const aoc = {
      getPage: async () => {
        puzzleReads++;
        return { puzzles: ["Our synthetic fixture"], answers: [] };
      },
    };
    const proxy = await startModelProxy({
      day: 7,
      apiKey: "mock-only",
      state,
      fetcher: async (url, options) => {
        requests++;
        assert.ok(!options.headers["anthropic-beta"]);
        const body = JSON.parse(options.body);
        assert.equal(body.model, config.model);
        assert.ok(JSON.stringify(body.system).includes("## Selected language: Java"));
        assert.ok(JSON.stringify(body.messages[0]).includes("in Java"));
        assert.ok(JSON.stringify(body.messages[0]).includes("Improve the existing accepted solution"));
        assert.ok(body.max_tokens <= config.maxOutputTokens);
        assert.equal(body.tools.length, 8);
        assert.ok(
          body.tools.every(
            (tool) =>
              !tool.defer_loading && tool.name.startsWith("mcp__puzzle__"),
          ),
        );
        assert.notEqual(
          body.thinking?.display,
          "updates",
          "Beta-only display requires a header the proxy deliberately does not forward",
        );
        if (body.thinking?.type === "enabled")
          assert.ok(
            body.thinking.budget_tokens < body.max_tokens,
            "Thinking must fit inside max_tokens",
          );
        const first = requests === 1;
        const events = [
          {
            type: "message_start",
            message: {
              id: `msg_test_${requests}`,
              type: "message",
              role: "assistant",
              content: [],
              model: config.model,
              stop_reason: null,
              stop_sequence: null,
              usage: { input_tokens: 100, output_tokens: 0 },
            },
          },
          {
            type: "content_block_start",
            index: 0,
            content_block: first
              ? {
                  type: "tool_use",
                  id: "toolu_test",
                  name: "mcp__puzzle__read_puzzle",
                  input: {},
                }
              : { type: "text", text: "" },
          },
          {
            type: "content_block_delta",
            index: 0,
            delta: first
              ? { type: "input_json_delta", partial_json: '{"part":1}' }
              : { type: "text_delta", text: "Done." },
          },
          { type: "content_block_stop", index: 0 },
          {
            type: "message_delta",
            delta: {
              stop_reason: first ? "tool_use" : "end_turn",
              stop_sequence: null,
            },
            usage: { output_tokens: 10 },
          },
          { type: "message_stop" },
        ];
        return new Response(
          events
            .map(
              (value) =>
                `event: ${value.type}\ndata: ${JSON.stringify(value)}\n\n`,
            )
            .join(""),
          { headers: { "Content-Type": "text/event-stream" } },
        );
      },
    });
    try {
      await runSolver({
        improve: true,
        workspace,
        home: path.join(root, "home"),
        instructions,
        language,
        readme: "Synthetic repository.",
        aoc,
        proxy,
        state,
        day: 7,
      });
      assert.equal(puzzleReads, 1);
      assert.equal(requests, 2);
      assert.equal(saved.spent, 600);
    } finally {
      await proxy.close();
      await rm(root, { recursive: true, force: true });
    }
  },
);
