import { validDay, transition } from "@julstok/shared/rules";
import { dispatchWorkflow } from "@julstok/shared/github";

import { announceSolution } from "./discussions.mjs";

const DISPATCH_RETRY_MS = 15 * 60 * 1000;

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

  async startDailyRun(date, dispatch = dispatchWorkflow) {
    const key = `dispatch:${date}`;
    if (!(await this.claimDispatch(key))) {
      const saved = await this.storage.get(key);
      return Response.json({
        already_dispatched: saved === "sent",
        status: saved === "sent" ? "sent" : saved.status,
        retry_after: saved.retryAfter ?? null,
      });
    }

    let response;
    try {
      response = await dispatch("agent.yml", this.env.GITHUB_DISPATCH_TOKEN, {
        live: "true",
      });
    } catch (error) {
      console.error("agent_dispatch_uncertain", { date, error: error.name });
      return Response.json({ error: "dispatch_uncertain" }, { status: 502 });
    }
    if (response.status !== 204) {
      console.error("agent_dispatch_rejected", { date, status: response.status });
      return Response.json({ error: "dispatch_rejected" }, { status: 502 });
    }
    await this.storage.put(key, "sent");
    return Response.json({ dispatched: true });
  }

  async claimDispatch(key, now = Date.now()) {
    return this.storage.transaction(async (transaction) => {
      const saved = await transaction.get(key);
      if (saved === "sent" || saved?.retryAfter > now) return false;
      await transaction.put(key, {
        status: "started",
        retryAfter: now + DISPATCH_RETRY_MS,
      });
      return true;
    });
  }

  async updateDay(operation, run) {
    try {
      validDay(operation.day);
      if (operation.op === "announce") {
        return Response.json(await announceSolution(this.storage, this.env, operation.day));
      }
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
