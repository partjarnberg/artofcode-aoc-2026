import { validDay, transition } from "./core.mjs";
import { dispatchWorkflow } from "./github.mjs";

export class AgentState {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.env = env;
  }

  async fetch(request) {
    const body = await request.json();
    if (new URL(request.url).pathname === "/dispatch") {
      return this.startDailyRun(body.date);
    }
    return this.updateDay(body.operation, body.run);
  }

  async startDailyRun(date) {
    const key = `dispatch:${date}`;
    if (!(await this.claimDispatch(key)))
      return Response.json({
        already_dispatched: true,
        status: await this.storage.get(key),
      });
    const response = await dispatchWorkflow(
      "agent.yml",
      this.env.GITHUB_DISPATCH_TOKEN,
      { live: "true" },
    );
    if (response.status !== 204) {
      await this.storage.put(key, `failed:${response.status}`);
      return new Response("Dispatch failed", { status: 502 });
    }
    await this.storage.put(key, "sent");
    return Response.json({ dispatched: true });
  }

  async claimDispatch(key) {
    return this.storage.transaction(async (transaction) => {
      if (await transaction.get(key)) return false;
      await transaction.put(key, "started");
      return true;
    });
  }

  async updateDay(operation, run) {
    try {
      validDay(operation.day);
      const state = await this.storage.transaction(async (transaction) => {
        const key = `day:${operation.day}`;
        const saved = await transaction.get(key);
        const next = transition(saved, operation, run);
        if (operation.op !== "status") await transaction.put(key, next);
        return next;
      });
      return Response.json(state);
    } catch (error) {
      return Response.json({ error: error.message }, { status: 409 });
    }
  }
}
