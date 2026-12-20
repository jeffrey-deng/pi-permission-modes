/** Tests for the unsandboxed background-shell launch plan and all three transports. */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";
import { FALLBACK_SHELL_COMMAND_ENV_VAR, shellLaunchPlan, type ShellConfigLike } from "./launch.ts";

const baseEnv = { PATH: process.env.PATH ?? "", PI_BASH_COMMAND: "stale" };

test("shellLaunchPlan: argv (old pi), env (Git Bash on Windows), stdin (legacy WSL)", () => {
  const argv = shellLaunchPlan({ shell: "/bin/bash", args: ["-c"] }, "echo hi", baseEnv);
  assert.deepEqual(argv.args, ["-c", "echo hi"]);
  assert.equal(argv.env.PI_BASH_COMMAND, "stale", "argv leaves the environment alone");
  assert.equal(argv.stdin, undefined);

  const env = shellLaunchPlan({ shell: "bash.exe", args: ["-c", "runner"], commandTransport: "env" }, "echo hi", baseEnv);
  assert.deepEqual(env.args, ["-c", "runner"], "the command is not appended to args");
  assert.equal(env.env.PI_BASH_COMMAND, "echo hi", "the command replaces a stale value");
  assert.equal(env.stdin, undefined);

  const stdin = shellLaunchPlan({ shell: "bash.exe", args: ["-s"], commandTransport: "stdin" }, "echo hi", baseEnv);
  assert.deepEqual(stdin.args, ["-s"]);
  assert.equal(stdin.env.PI_BASH_COMMAND, "stale");
  assert.equal(stdin.stdin, "echo hi");

  const custom = shellLaunchPlan({ shell: "bash.exe", args: [], commandTransport: "env" }, "echo hi", baseEnv, "MY_SHELL_COMMAND");
  assert.equal(custom.env.MY_SHELL_COMMAND, "echo hi");
  assert.equal(custom.env.PI_BASH_COMMAND, "stale");
  assert.equal(FALLBACK_SHELL_COMMAND_ENV_VAR, "PI_BASH_COMMAND");
});

const runPlan = (config: ShellConfigLike, command: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const plan = shellLaunchPlan(config, command, process.env);
    const child = spawn(config.shell, plan.args, {
      env: plan.env,
      stdio: [plan.stdin === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout?.on("data", (d) => (out += String(d)));
    child.stderr?.on("data", (d) => (err += String(d)));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) reject(new Error(`exit ${code}: ${err}`));
      else resolve(out.trim());
    });
    if (plan.stdin !== undefined) {
      child.stdin?.on("error", () => {});
      child.stdin?.end(plan.stdin);
    }
  });

test("shellLaunchPlan: spawning with each transport runs the command", async () => {
  // argv: node sees the command appended as the script argument.
  assert.equal(
    await runPlan({ shell: process.execPath, args: ["-e", "process.stdout.write(process.argv[1])"] }, "argv-ok"),
    "argv-ok",
  );
  // env: the command is in PI_BASH_COMMAND, args unchanged.
  assert.equal(
    await runPlan({ shell: process.execPath, args: ["-e", "process.stdout.write(process.env.PI_BASH_COMMAND ?? '')"], commandTransport: "env" }, "env-ok"),
    "env-ok",
  );
  // stdin: node reads the script from stdin.
  assert.equal(
    await runPlan({ shell: process.execPath, args: ["-"], commandTransport: "stdin" }, "process.stdout.write('stdin-ok')"),
    "stdin-ok",
  );
});
