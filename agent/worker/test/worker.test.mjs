import { checkClaims } from "../src/identity.mjs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.mjs";
import { AgentState } from "../src/agent-state.mjs";
import { dispatchWorkflow } from "@julstok/shared/github";

function memoryStorage() {
  const values = new Map();
  let pending = Promise.resolve();
  const storage = {
    get: async (key) => structuredClone(values.get(key)),
    put: async (key, value) => values.set(key, structuredClone(value)),
    transaction: async (handler) => {
      const next = pending.then(() => handler(storage));
      pending = next.catch(() => {});
      return next;
    },
  };
  return storage;
}

test("Worker only dispatches once the schedule is enabled and within its year", async () => {
  const calls = [];
  const env = {
    ENABLED: "true",
    GITHUB_DISPATCH_TOKEN: "fixture",
    STATE: {
      idFromName: (name) => {
        assert.equal(name, "2026");
        return name;
      },
      get: () => ({
        fetch: async (request) => {
          calls.push(await request.json());
          return Response.json({ dispatched: true });
        },
      }),
    },
  };
  await worker.scheduled(
    { scheduledTime: Date.parse("2026-12-09T07:00:00Z") },
    { ...env, ENABLED: "false" },
  );
  await worker.scheduled(
    { scheduledTime: Date.parse("2027-12-09T07:00:00Z") },
    env,
  );
  assert.equal(calls.length, 0);
  await worker.scheduled(
    { scheduledTime: Date.parse("2026-12-09T07:00:00Z") },
    env,
  );
  assert.deepEqual(calls, [{ date: "2026-12-09" }]);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://worker/state", { method: "POST", body: "{}" }),
        env,
      )
    ).status,
    403,
  );
});

test("unfinished dispatch blocks concurrent retries but expires after 15 minutes", async () => {
  const storage = memoryStorage();
  const key = "dispatch:2026-12-09";
  const now = Date.parse("2026-12-09T07:00:00Z");
  const first = new AgentState({ storage }, {});
  assert.equal(await first.claimDispatch(key, now), true);
  const restarted = new AgentState({ storage }, {});
  assert.equal(await restarted.claimDispatch(key, now + 60_000), false);
  assert.equal(await restarted.claimDispatch(key, now + 15 * 60_000), true);
  await storage.put(key, "sent");
  assert.equal(await restarted.claimDispatch(key, now + 60 * 60_000), false);
});

test("legacy incomplete dispatch markers can recover without changing puzzle state", async () => {
  const storage = memoryStorage();
  const object = new AgentState({ storage }, {});
  await storage.put("day:7", { spent: 819594, published: "a".repeat(40) });
  for (const saved of ["started", "failed:503"]) {
    await storage.put("dispatch:2026-12-08", saved);
    assert.equal(await object.claimDispatch("dispatch:2026-12-08"), true);
  }
  assert.deepEqual(await storage.get("day:7"), {
    spent: 819594,
    published: "a".repeat(40),
  });
});

test("only a confirmed GitHub dispatch permanently marks the date as sent", async () => {
  for (const outcome of [204, 403, "timeout"]) {
    const storage = memoryStorage();
    const object = new AgentState({ storage }, { GITHUB_DISPATCH_TOKEN: "fixture" });
    let calls = 0;
    const dispatch = async (workflow, token, inputs) => {
      calls++;
      assert.equal(workflow, "agent.yml");
      assert.equal(token, "fixture");
      assert.deepEqual(inputs, { live: "true" });
      if (outcome === "timeout") throw new DOMException("fixture", "TimeoutError");
      return new Response(null, { status: outcome });
    };
    const response = await object.startDailyRun("2026-12-08", dispatch);
    assert.equal(response.status, outcome === 204 ? 200 : 502);
    const saved = await storage.get("dispatch:2026-12-08");
    if (outcome === 204) assert.equal(saved, "sent");
    else assert.equal(saved.status, "started");
    const repeated = await object.startDailyRun("2026-12-08", dispatch);
    assert.equal((await repeated.json()).already_dispatched, outcome === 204);
    assert.equal(calls, 1);
  }
});

test("state refactor preserves approved days, budget, publication and audit data", async () => {
  const storage = memoryStorage();
  const saved = {
    spent: 819594,
    reservations: {},
    models: {},
    approved: [1, 2],
    attempts: {},
    published: "a".repeat(40),
    lease: null,
    reconciledRejectedRun: { reason: "historical audit" },
  };
  await storage.put("day:7", saved);
  const object = new AgentState({ storage }, {});
  const response = await object.updateDay({ day: 7, op: "status" }, "123");
  assert.deepEqual(await response.json(), saved);
  assert.deepEqual(await storage.get("day:7"), saved);
  await object.updateDay({ day: 8, op: "claim" }, "123");
  assert.deepEqual(await storage.get("day:7"), saved);
  assert.equal((await storage.get("day:8")).lease.run, "123");
});

test("GitHub dispatch targets the intended workflow, branch and inputs", async () => {
  await dispatchWorkflow(
    "agent.yml",
    "fixture",
    { live: "true" },
    async (url, options) => {
      assert.equal(
        url,
        "https://api.github.com/repos/partjarnberg/artofcode-aoc-2026/actions/workflows/agent.yml/dispatches",
      );
      assert.deepEqual(JSON.parse(options.body), {
        ref: "main",
        inputs: { live: "true" },
      });
      assert.equal(options.headers.Authorization, "Bearer fixture");
      assert.equal(options.redirect, "manual");
      return new Response(null, { status: 204 });
    },
  );
});

test("deploy configuration is valid JSON and keeps the company account and persisted state binding", async () => {
  const config = JSON.parse(
    await readFile(new URL("../wrangler.json", import.meta.url), "utf8"),
  );
  assert.equal(config.account_id, "237e39842efc17a2dd3d9966c1e28747");
  assert.equal(config.name, "partjarnberg-aoc-2026-agent");
  assert.deepEqual(config.durable_objects.bindings, [
    { name: "STATE", class_name: "AgentState" },
  ]);
  assert.deepEqual(config.triggers.crons, ["0 7 7-12 12 *"]);
});

test("claims reject forks, other workflows, changed repository IDs and non-main branches", () => {
  const c = {
    repository: "partjarnberg/artofcode-aoc-2026",
    repository_id: "1453961460",
    ref: "refs/heads/main",
    event_name: "workflow_dispatch",
    workflow_ref:
      "partjarnberg/artofcode-aoc-2026/.github/workflows/agent.yml@refs/heads/main",
    run_id: "12345",
  };
  assert.equal(checkClaims(c), "12345");
  for (const key of [
    "repository",
    "repository_id",
    "ref",
    "event_name",
    "workflow_ref",
    "run_id",
  ])
    assert.throws(() => checkClaims({ ...c, [key]: "wrong" }));
});

import { announceSolution, solutionAnnouncement } from "../src/discussions.mjs";

function discussionFixture() {
  const storage = memoryStorage();
  const env = { DISCUSSIONS_ENABLED: "true", GITHUB_DISCUSSIONS_TOKEN: "synthetic" };
  const url = "https://github.com/artofcode-se/advent-starter/discussions/42";
  let creations = 0;
  const client = {
    viewer: async () => "partjarnberg",
    destination: async slug => { assert.equal(slug, "agentspåret"); return {}; },
    find: async () => null,
    create: async (_, post) => {
      creations++;
      assert.match(post.title, /Java/);
      assert.match(post.body, new RegExp(`/tree/${"a".repeat(40)}/days/09/agent`));
      return { url };
    },
  };
  return { storage, env, client, url, creations: () => creations };
}

test("agent reports require both approvals, a published commit, enablement and the configured first day", async () => {
  const f = discussionFixture();
  for (const state of [undefined, { approved: [1, 2] }, { approved: [1], published: "a".repeat(40) }]) {
    await f.storage.put("day:9", state);
    assert.equal((await announceSolution(f.storage, f.env, 9, f.client)).status, "not_published");
  }
  await f.storage.put("day:9", { approved: [1, 2], published: "a".repeat(40) });
  assert.equal((await announceSolution(f.storage, { ...f.env, DISCUSSIONS_ENABLED: "false" }, 9, f.client)).status, "disabled");
  assert.equal((await announceSolution(f.storage, f.env, 6, f.client)).status, "before_start");
  assert.equal(f.creations(), 0);
  assert.match(solutionAnnouncement(10, "b".repeat(40)).title, /Erlang/);
  assert.match(solutionAnnouncement(11, "b".repeat(40)).title, /Rust/);
  assert.match(solutionAnnouncement(12, "b".repeat(40)).title, /Zig/);
});

test("agent forum retries and concurrent calls create one post without changing solution state", async () => {
  const f = discussionFixture();
  const saved = { approved: [1, 2], published: "a".repeat(40), spent: 1234 };
  await f.storage.put("day:9", saved);
  await Promise.all([announceSolution(f.storage, f.env, 9, f.client), announceSolution(f.storage, f.env, 9, f.client)]);
  await announceSolution(f.storage, f.env, 9, f.client);
  assert.equal(f.creations(), 1);
  assert.deepEqual(await f.storage.get("day:9"), saved);
  assert.equal((await f.storage.get("discussion:2026:9")).url, f.url);
});

test("agent rejects a token belonging to another author before posting", async () => {
  const f = discussionFixture();
  await f.storage.put("day:9", { approved: [1, 2], published: "a".repeat(40) });
  f.client.viewer = async () => "someone-else";
  await assert.rejects(announceSolution(f.storage, f.env, 9, f.client), /discussion_wrong_author/);
  assert.equal(f.creations(), 0);
});

test("agent reconciles uncertain publication instead of creating duplicates", async () => {
  const f = discussionFixture();
  await f.storage.put("day:9", { approved: [1, 2], published: "a".repeat(40) });
  let calls = 0;
  f.client.create = async () => { calls++; throw new Error("lost response"); };
  await assert.rejects(announceSolution(f.storage, f.env, 9, f.client), /lost response/);
  await assert.rejects(announceSolution(f.storage, f.env, 9, f.client), /discussion_creation_uncertain/);
  assert.equal(calls, 1);
  f.client.find = async () => ({ url: f.url });
  assert.equal((await announceSolution(f.storage, f.env, 9, f.client)).url, f.url);
  assert.equal(calls, 1);
});

test("the finale report distinguishes two stars from two computations", async () => {
  const f = discussionFixture();
  await f.storage.put("day:12", { approved: [1], finalStar: true, published: "a".repeat(40) });
  f.client.create = async (_, post) => {
    assert.match(post.title, /Zig/);
    assert.match(post.body, /ett beräknat svar/);
    assert.doesNotMatch(post.title + post.body, /båda delarna/);
    return { url: f.url };
  };
  assert.equal((await announceSolution(f.storage, f.env, 12, f.client)).status, "posted");
});
