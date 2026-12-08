import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  query,
  tool,
  createSdkMcpServer,
} from "@anthropic-ai/claude-agent-sdk";
import { startModelProxy } from "../src/model-proxy.mjs";
import { config, transition } from "../src/core.mjs";

test(
  "real Agent SDK can call an in-process tool through the guarded mock API without real credentials",
  { timeout: 60000 },
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), "aoc-sdk-"));
    await mkdir(path.join(root, "tmp"));
    let state = transition(null, { op: "claim" }, "1"),
      requests = 0,
      toolCalls = 0;
    const proxy = await startModelProxy({
      day: 7,
      apiKey: "mock-only",
      state: async (day, op, body) => {
        state = transition(state, { op, ...body }, "1");
        return state;
      },
      fetcher: async (url, options) => {
        requests++;
        assert.ok(!options.headers["anthropic-beta"]);
        const body = JSON.parse(options.body);
        assert.equal(body.model, config.model);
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
                  name: "mcp__puzzle__ping",
                  input: {},
                }
              : { type: "text", text: "" },
          },
          {
            type: "content_block_delta",
            index: 0,
            delta: first
              ? { type: "input_json_delta", partial_json: "{}" }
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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const mcp = createSdkMcpServer({
        name: "puzzle",
        version: "1.0.0",
        tools: [
          tool("ping", "Test tool", {}, async () => {
            toolCalls++;
            return { content: [{ type: "text", text: "pong" }] };
          }),
        ],
      });
      let result;
      for await (const message of query({
        prompt: "Call ping then finish.",
        options: {
          model: config.model,
          cwd: root,
          systemPrompt: "Use the provided ping tool.",
          tools: [],
          mcpServers: { puzzle: mcp },
          allowedTools: ["mcp__puzzle__ping"],
          permissionMode: "dontAsk",
          settingSources: [],
          persistSession: false,
          maxTurns: 3,
          abortController: controller,
          env: {
            PATH: process.env.PATH,
            HOME: root,
            TMPDIR: path.join(root, "tmp"),
            ANTHROPIC_API_KEY: proxy.key,
            ANTHROPIC_BASE_URL: proxy.url,
            CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
            DISABLE_TELEMETRY: "1",
            DISABLE_ERROR_REPORTING: "1",
            DISABLE_AUTOUPDATER: "1",
          },
          stderr: () => {},
        },
      }))
        if (message.type === "result") result = message;
      assert.equal(result?.subtype, "success");
      assert.equal(toolCalls, 1);
      assert.equal(requests, 2);
      assert.equal(state.spent, 600);
    } finally {
      clearTimeout(timeout);
      await proxy.close();
      await rm(root, { recursive: true, force: true });
    }
  },
);
