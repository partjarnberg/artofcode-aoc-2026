import { createRemoteJWKSet, jwtVerify } from "jose";
import { config } from "@julstok/shared/rules";

const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks`));

export function checkClaims(claims) {
  const expected = {
    repository: config.repository,
    repository_id: config.repositoryId,
    ref: `refs/heads/${config.branch}`,
    event_name: "workflow_dispatch",
    workflow_ref: `${config.repository}/.github/workflows/agent.yml@refs/heads/${config.branch}`,
  };
  const matches = Object.entries(expected).every(
    ([key, value]) => claims[key] === value,
  );
  if (!matches || !/^[1-9]\d*$/.test(claims.run_id || ""))
    throw new Error("wrong_workflow");
  return claims.run_id;
}

export async function identifyRun(request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token || token.length > 16_000) throw new Error("identity_required");
  const { payload } = await jwtVerify(token, keys, {
    issuer,
    audience: new URL(request.url).origin,
    algorithms: ["RS256"],
    maxTokenAge: "10 minutes",
  });
  return checkClaims(payload);
}
