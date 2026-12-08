import { config, validDay, isCronDate, availableDays } from "@julstok/shared/rules";
import { identifyRun } from "./identity.mjs";
export { AgentState } from "./agent-state.mjs";

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/health" && request.method === "GET") {
      return Response.json({
        status: "ok",
        enabled: env.ENABLED === "true",
        year: config.year,
        days: [config.firstDay, config.lastDay],
      });
    }
    if (path !== "/state" || request.method !== "POST") {
      return new Response("Not found", { status: 404 });
    }
    try {
      const run = await identifyRun(request);
      const operation = await readOperation(request);
      return sendToState(env, "operation", { operation, run });
    } catch {
      return Response.json(
        { error: "invalid_request_or_identity" },
        { status: 403 },
      );
    }
  },

  async scheduled(controller, env) {
    const now = new Date(controller.scheduledTime);
    if (env.ENABLED !== "true" || !isCronDate(now)) {
      console.info("agent_schedule_skipped", {
        enabled: env.ENABLED,
        date: now.toISOString(),
      });
      return;
    }
    if (!env.GITHUB_DISPATCH_TOKEN) throw new Error("missing_dispatch_token");
    const date = now.toISOString().slice(0, 10);
    const response = await sendToState(env, "dispatch", { date });
    if (!response.ok) throw new Error("dispatch_failed");
    console.info("agent_dispatch", { date, ...(await response.json()) });
  },
};

async function readOperation(request) {
  const text = await request.text();
  if (text.length > 8_000) throw new Error("body_too_large");
  const operation = JSON.parse(text);
  validDay(operation.day);
  if (!availableDays().includes(operation.day))
    throw new Error("day_not_released");
  return operation;
}

function sendToState(env, path, body) {
  const id = env.STATE.idFromName(String(config.year));
  return env.STATE.get(id).fetch(
    new Request(`https://state/${path}`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
}
