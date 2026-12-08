import { createServer } from "node:http";
import { randomUUID, randomBytes } from "node:crypto";
import { config } from "@julstok/shared/rules";
import { providerError } from "./errors.mjs";

export function stripCaching(value) {
  if (Array.isArray(value)) return value.map(stripCaching);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "cache_control")
        .map(([key, v]) => [key, stripCaching(v)]),
    );
  return value;
}
export function prepareMessage(original) {
  if (original.model !== config.model) throw new Error("model_not_allowed");
  for (const key of ["speed", "inference_geo", "container", "mcp_servers"])
    if (original[key]) throw new Error(`unsupported_model_feature_${key}`);
  if (original.service_tier === "priority")
    throw new Error("premium_service_not_allowed");
  if (
    (original.tools || []).some((tool) => tool.type && tool.type !== "custom")
  )
    throw new Error("server_tools_not_allowed");
  if (!Number.isInteger(original.max_tokens) || original.max_tokens < 1)
    throw new Error("invalid_output_limit");
  const body = stripCaching(original);
  // SDK-side compaction still works; avoid server-side edits/beta features in this budgeted route.
  delete body.context_management;
  // Claude Code requests beta-only progress updates. This headless job does not
  // display them, so use the stable display mode without forwarding beta headers.
  if (body.thinking?.display === "updates") body.thinking.display = "omitted";
  body.max_tokens = Math.min(body.max_tokens, config.maxOutputTokens);
  body.service_tier = "standard_only";
  return body;
}
export function streamUsage() {
  let buffer = "",
    model,
    usage = {},
    finished = false;
  return {
    add(text) {
      buffer = (buffer + text).replaceAll("\r\n", "\n");
      let end;
      while ((end = buffer.indexOf("\n\n")) >= 0) {
        const event = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const data = event
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (!data) continue;
        const value = JSON.parse(data);
        if (value.type === "message_start") {
          model = value.message.model;
          usage = { ...value.message.usage };
        }
        if (value.type === "message_delta")
          usage = { ...usage, ...value.usage };
        if (value.type === "message_stop") finished = true;
      }
    },
    result() {
      if (!finished || !model) throw new Error("incomplete_model_response");
      return { model, usage };
    },
  };
}
export async function startModelProxy({
  day,
  state,
  apiKey,
  fetcher = fetch,
  initialPromptIsPublic = false,
}) {
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is missing.");
  const localKey = randomBytes(32).toString("hex");
  const pending = new Set();
  let failure;
  let requests = 0;
  const server = createServer((request, response) => {
    const task = (async () => {
      if (
        request.method !== "POST" ||
        !/^\/v1\/messages(?:\?.*)?$/.test(request.url) ||
        request.headers["x-api-key"] !== localKey
      ) {
        response.writeHead(403, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            type: "error",
            error: {
              type: "permission_error",
              message: "Endpoint not allowed.",
            },
          }),
        );
        return;
      }
      if (failure) throw failure;
      let text = "";
      for await (const chunk of request) {
        text += chunk;
        if (Buffer.byteLength(text) > 2_000_000)
          throw new Error("model_request_too_large");
      }
      const body = prepareMessage(JSON.parse(text));
      const firstRequest = requests++ === 0;
      const id = randomUUID();
      await state(day, "reserve", { id });
      // Reservations are persisted before the paid request; interrupted/unknown outcomes stay reserved.
      const upstream = await fetcher("https://api.anthropic.com/v1/messages", {
        method: "POST",
        redirect: "error",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": config.apiVersion,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(300000),
      });
      if (!upstream.ok) {
        const publicPrompt =
          initialPromptIsPublic &&
          firstRequest &&
          body.messages?.length === 1 &&
          body.messages[0].role === "user";
        const error = await providerError(upstream, {
          publicPrompt,
          secrets: [apiKey, localKey],
        });
        if (error.publicDiagnostic)
          console.error(
            JSON.stringify({ providerValidation: error.publicDiagnostic }),
          );
        failure ||= error;
        await state(day, "reject", { id, status: upstream.status });
        throw error;
      }
      if (body.stream) {
        response.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
        });
        const decoder = new TextDecoder(),
          collector = streamUsage();
        for await (const chunk of upstream.body) {
          collector.add(decoder.decode(chunk, { stream: true }));
          response.write(chunk);
        }
        collector.add(decoder.decode());
        await state(day, "settle", { id, ...collector.result() });
        response.end();
      } else {
        const result = await upstream.json();
        await state(day, "settle", {
          id,
          model: result.model,
          usage: result.usage,
        });
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify(result));
      }
    })()
      .catch((error) => {
        failure ||= error;
        if (!response.headersSent) {
          response.writeHead(400, { "Content-Type": "application/json" });
          response.end(
            JSON.stringify({
              type: "error",
              error: {
                type: "invalid_request_error",
                message: "Agent budget or API guard stopped this request.",
              },
            }),
          );
        } else response.destroy();
      })
      .finally(() => pending.delete(task));
    pending.add(task);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    key: localKey,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await Promise.allSettled([...pending]);
      if (failure) throw failure;
    },
  };
}
