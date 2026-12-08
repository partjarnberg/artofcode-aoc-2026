import { config } from "@julstok/shared/rules";
import { providerError, publicErrorCode } from "./errors.mjs";
import { prepareMessage } from "./model-proxy.mjs";
import { pathToFileURL } from "node:url";

// Read model metadata and count a synthetic message. Neither call generates tokens.
// This check needs no AoC session, puzzle input or access to the budget ledger.
export async function checkProvider(apiKey, fetcher = fetch) {
  if (!apiKey) throw new Error("missing_anthropic_key");
  const headers = {
    "x-api-key": apiKey,
    "anthropic-version": config.apiVersion,
    "Content-Type": "application/json",
  };
  const request = async (endpoint, options = {}) => {
    const response = await fetcher(`https://api.anthropic.com/v1/${endpoint}`, {
      ...options,
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw await providerError(response);
    return response.json();
  };
  await request(`models/${config.model}`);
  const { model, messages, thinking } = prepareMessage({
    model: config.model,
    max_tokens: config.maxOutputTokens,
    thinking: { type: "adaptive", display: "updates" },
    messages: [{ role: "user", content: "Reply with OK." }],
  });
  const counted = await request("messages/count_tokens", {
    method: "POST",
    body: JSON.stringify({ model, messages, thinking }),
  });
  if (!Number.isSafeInteger(counted.input_tokens))
    throw new Error("missing_usage");
  return { model: config.model, access: "ok", generatedTokens: 0 };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    console.log(
      JSON.stringify(await checkProvider(process.env.ANTHROPIC_API_KEY)),
    );
  } catch (error) {
    console.error(
      `::error::Claude access check failed (${publicErrorCode(error)}). No model generation was requested.`,
    );
    process.exitCode = 1;
  }
}
