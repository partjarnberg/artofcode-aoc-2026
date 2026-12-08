import { config } from "@julstok/shared/rules";

export async function dispatchWorkflow(
  workflow,
  token,
  inputs = {},
  fetcher = fetch,
) {
  const url = `https://api.github.com/repos/${config.repository}/actions/workflows/${workflow}/dispatches`;
  return fetcher(url, {
    method: "POST",
    redirect: "manual",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": config.userAgent,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ ref: config.branch, inputs }),
    signal: AbortSignal.timeout(20_000),
  });
}
