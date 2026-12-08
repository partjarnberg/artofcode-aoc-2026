import { spawn } from "node:child_process";

export function execute(
  command,
  args,
  {
    cwd,
    input = "",
    timeout = 60000,
    maxOutput = 32000,
    env = process.env,
  } = {},
) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "",
      stderr = "",
      truncated = false,
      timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeout);
    const add = (target, chunk) => {
      const text = target + chunk;
      if (text.length > maxOutput) truncated = true;
      return text.slice(0, maxOutput);
    };
    child.stdout.on("data", (chunk) => {
      stdout = add(stdout, chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr = add(stderr, chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut, truncated });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}
