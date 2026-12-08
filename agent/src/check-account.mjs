import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const config = readFileSync(
  new URL("../wrangler.jsonc", import.meta.url),
  "utf8",
);
const account = "237e39842efc17a2dd3d9966c1e28747";
if (JSON.parse(config).account_id !== account)
  throw new Error("Deploy must target the ART of Code company account.");
const identity = execFileSync("npx", ["--no-install", "wrangler", "whoami"], {
  encoding: "utf8",
});
if (!identity.includes(account))
  throw new Error(
    "Wrangler is not authorized for the ART of Code company account.",
  );
console.log("Verified ART of Code company account.");
