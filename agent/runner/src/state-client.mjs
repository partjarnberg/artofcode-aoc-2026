export function workerOrigin(value) {
  const origin = String(value || "")
    .trim()
    .replace(/\/$/, "");
  if (
    !/^https:\/\/partjarnberg-aoc-2026-agent\.[a-z0-9-]+\.workers\.dev$/.test(
      origin,
    )
  )
    throw new Error("Set AGENT_WORKER_URL to the deployed agent Worker.");
  return origin;
}
export function stateClient(origin, env = process.env) {
  origin = workerOrigin(origin);
  let token,
    expires = 0;
  return async (day, op, details = {}) => {
    if (Date.now() > expires) {
      if (
        !env.ACTIONS_ID_TOKEN_REQUEST_URL ||
        !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN
      )
        throw new Error(
          "Run live mode in the authorized GitHub Actions workflow.",
        );
      const url = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
      url.searchParams.set("audience", origin);
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}`,
        },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error("github_identity_unavailable");
      token = (await response.json()).value;
      expires = Date.now() + 120000;
    }
    const response = await fetch(`${origin}/state`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ day, op, ...details }),
      signal: AbortSignal.timeout(op === "announce" ? 90_000 : 20_000),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "state_unavailable");
    return body;
  };
}
