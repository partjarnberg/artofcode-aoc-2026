import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const script = await readFile(new URL("../dist/worker.js", import.meta.url), "utf8");
let dispatches = 0;
const runtime = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script,
  compatibilityDate: "2026-12-08",
  bindings: { ENABLED: "true", GITHUB_DISPATCH_TOKEN: "synthetic-test-token" },
  durableObjects: { STATE: { className: "AgentState", useSQLite: true } },
  outboundService: async (request) => {
    assert.equal(request.url, "https://api.github.com/repos/partjarnberg/artofcode-aoc-2026/actions/workflows/agent.yml/dispatches");
    assert.equal(request.method, "POST");
    assert.equal(request.headers.get("Authorization"), "Bearer synthetic-test-token");
    assert.deepEqual(await request.json(), { ref: "main", inputs: { live: "true" } });
    dispatches++;
    return new Response(null, { status: 204 });
  },
}));

try {
  const namespace = await runtime.getDurableObjectNamespace("STATE");
  const state = namespace.get(namespace.idFromName("fixture"));
  const dispatch = () => state.fetch("https://state/dispatch", {
    method: "POST",
    body: JSON.stringify({ date: "2026-12-08" }),
  });
  const first = await dispatch();
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { dispatched: true });
  const repeated = await dispatch();
  assert.equal((await repeated.json()).already_dispatched, true);
  assert.equal(dispatches, 1);
  console.log("Worker runtime: dispatch and duplicate protection passed without external requests.");
} finally {
  await runtime.dispose();
}
