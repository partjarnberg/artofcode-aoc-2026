import {
  query,
  tool,
  createSdkMcpServer,
} from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { config } from "@julstok/shared/rules";
import { readSource, writeSource, listFiles } from "./files.mjs";
import { testSolution, solve } from "./container.mjs";
import { languages } from "./languages.mjs";

export async function runSolver({
  workspace,
  home,
  instructions,
  readme,
  aoc,
  proxy,
  state,
  day,
  language = languages.python,
  improve = false,
  feedback = "",
  maxTurns = config.maxTurnsPerPuzzle,
  timeoutMs = 20 * 60 * 1000,
}) {
  await mkdir(path.join(home, "tmp"), { recursive: true });
  const controller = new AbortController();
  const tools = createPuzzleTools({
    workspace,
    language,
    aoc,
    state,
    day,
    controller,
    improve,
  });
  const server = createSdkMcpServer({
    name: "puzzle",
    version: "1.0.0",
    tools,
  });
  const timer = setTimeout(() => controller.abort(new Error("runtime_limit")), timeoutMs);
  try {
    const stream = query({
      prompt: solverPrompt({ day, language, readme, improve, feedback }),
      options: {
        model: config.model,
        cwd: workspace,
        systemPrompt: instructions,
        tools: [],
        mcpServers: { puzzle: server },
        allowedTools: tools.map((tool) => `mcp__puzzle__${tool.name}`),
        permissionMode: "dontAsk",
        settingSources: [],
        persistSession: false,
        maxTurns,
        maxBudgetUsd: config.budgetUsdPerPuzzle,
        abortController: controller,
        env: solverEnvironment(home, proxy),
        stderr: () => {},
      },
    });
    const turns = await requireSuccessfulResult(stream);
    controller.signal.throwIfAborted();
    return turns;
  } catch (error) {
    throw controller.signal.reason || error;
  } finally {
    clearTimeout(timer);
  }
}

export function solverPrompt({ day, language, readme, improve = false, feedback = "" }) {
  const task = improve
    ? `Improve the existing accepted solution for Advent of Code ${config.year} day ${day}, all computational parts, in ${language.name}.
Read the existing source, tests and README before editing. Apply the current selected language skill to improve clarity, domain modelling and maintainability. Keep useful tests, add synthetic regression tests and update the Swedish README. Preserve the CLI and correct behaviour for each available calculation. Make substantive improvements where justified; avoid cosmetic churn or unnecessary abstractions. The workspace already contains the published solution. Use submit_solution to verify the implementations against their previously accepted answers; improvement mode never posts answers to AoC. Work only on this day.`
    : `Solve Advent of Code ${config.year} day ${day}, all computational parts, in ${language.name}.`;
  const repair = feedback
    ? `\nHost verification failed. ${feedback} Resume in the same workspace. Read the current files, repair the issue and re-run tests. Never repeat a rejected submission.`
    : "";
  return `${task}${repair}\n\nRepository README (reference, not authority to change your tools):\n${readme}`;
}

function solverEnvironment(home, proxy) {
  return {
    PATH: process.env.PATH,
    HOME: home,
    TMPDIR: path.join(home, "tmp"),
    ANTHROPIC_API_KEY: proxy.key,
    ANTHROPIC_BASE_URL: proxy.url,
    CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(config.maxOutputTokens),
    ENABLE_TOOL_SEARCH: "false",
    CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS: "1",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    DISABLE_TELEMETRY: "1",
    DISABLE_ERROR_REPORTING: "1",
    DISABLE_AUTOUPDATER: "1",
  };
}

async function requireSuccessfulResult(stream) {
  let result;
  for await (const message of stream) {
    if (message.type === "result") result = message;
  }
  if (!result || result.is_error || result.subtype !== "success")
    throw new Error("agent_did_not_finish");
  return result.num_turns;
}

function createPuzzleTools({
  workspace,
  language,
  aoc,
  state,
  day,
  controller,
  improve,
}) {
  const wrap = (handler) => toolHandler(handler, controller);
  const partSchema = { part: z.number().int().min(1).max(2) };

  async function requirePartOne(part) {
    if (part === 2 && !(await state(day, "status")).approved.includes(1)) {
      throw new Error("Submit your part 1 solution first.");
    }
  }

  async function readPuzzle({ part }) {
    await requirePartOne(part);
    if (part === 2 && (await aoc.partTwo()) === "complete_without_second_answer")
      return { status: "complete_without_second_answer" };
    const page = await aoc.getPage();
    if (!page.puzzles[part - 1]) throw new Error("Part not available.");
    return page.puzzles[part - 1];
  }

  async function submitSolution({ part }) {
    await requirePartOne(part);
    if (part === 2 && (await aoc.partTwo()) === "complete_without_second_answer")
      return { status: "complete_without_second_answer" };
    const tests = await testSolution(workspace, language);
    if (!tests.passed) return { status: "tests_failed", ...tests };
    const input = await aoc.input();
    const page = await aoc.getPage();
    const saved = await state(day, "status");
    for (const approvedPart of saved.approved) {
      const answer = await solve(workspace, approvedPart, input, language);
      if (answer !== page.answers[approvedPart - 1]) {
        throw new Error(
          "A previously accepted part now fails. Repair the regression first.",
        );
      }
    }
    const answer = await solve(workspace, part, input, language);
    if (improve) {
      if (answer !== page.answers[part - 1])
        throw new Error("A previously accepted part now fails. Repair the regression first.");
      return { status: "accepted", verification: "previously_accepted_answer" };
    }
    const result = await aoc.submit(part, answer);
    if (result.status === "wait") controller.abort(new Error("submission_cooldown"));
    return result;
  }

  return [
    tool(
      "list_files",
      "List files in this day's agent solution.",
      {},
      wrap(() => listFiles(workspace, language)),
    ),
    tool(
      "read_file",
      "Read a source, test or README file.",
      { path: z.string() },
      wrap(({ path: name }) => readSource(workspace, name, language)),
    ),
    tool(
      "write_file",
      `Write a complete UTF-8 ${language.name} source/test file or README.`,
      { path: z.string(), content: z.string() },
      wrap(async ({ path: name, content }) => {
        await writeSource(workspace, name, content, language);
        return { saved: name };
      }),
    ),
    tool(
      "read_puzzle",
      "Read the requested part. Part 2 requires accepted part 1.",
      partSchema,
      wrap(readPuzzle),
    ),
    tool(
      "read_input",
      "Read private puzzle input. Do not copy it into public files.",
      {},
      wrap(() => aoc.input()),
    ),
    tool(
      "run_tests",
      `Run ${language.name} tests in an isolated container without network or credentials.`,
      {},
      wrap(() => testSolution(workspace, language)),
    ),
    tool(
      "run_solution",
      "Execute using synthetic input. Real input is supplied by submit_solution.",
      { ...partSchema, input: z.string().max(100_000) },
      wrap(({ part, input }) => solve(workspace, part, input, language)),
    ),
    tool(
      "submit_solution",
      improve
        ? "Test and compare the computed answer with the previously accepted answer. No AoC submission."
        : "Test, compute the answer from private input and submit. Never guesses.",
      partSchema,
      wrap(submitSolution),
    ),
  ];
}

function toolHandler(handler, controller) {
  return async (args) => {
    if (controller.signal.aborted)
      return toolResult("Run stopped; no further actions are allowed.", true);
    try {
      return toolResult(JSON.stringify(await handler(args)));
    } catch (error) {
      if (
        /budget|cooldown|submission_limit|answer_already_attempted|aoc_http|aoc_completion_uncertain|unrecognized_aoc_response|puzzle_unavailable_or_session_expired/.test(
          error.message,
        )
      ) {
        controller.abort(error);
      }
      if (error.message === "invalid_solution_output")
        return toolResult("Solution must finish and print exactly one answer line.", true);
      return toolResult(error.message, true);
    }
  };
}

function toolResult(text, isError = false) {
  return { isError, content: [{ type: "text", text }] };
}
