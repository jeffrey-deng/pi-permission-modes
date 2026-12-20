/**
 * How a command reaches a bash process for an unsandboxed background shell.
 *
 * pi 1.8 changed `getShellConfig()` on Windows: Git Bash and other non-WSL
 * `bash.exe` receive the command in the environment variable named by
 * `SHELL_COMMAND_ENV_VAR` (`commandTransport: "env"`), and legacy WSL
 * launchers read it from stdin (`"stdin"`), because Windows' Cygwin argument
 * parsing truncates long `-c` arguments. Older pi returns no
 * `commandTransport` and expects the command appended to `args` (`"argv"`).
 *
 * This module is pure and SDK-free so the three transports are unit-testable.
 */

export interface ShellConfigLike {
  shell: string;
  args: readonly string[];
  /** pi >= 1.8. Missing on older pi, where the command is an argv entry. */
  commandTransport?: "argv" | "stdin" | "env";
}

export interface ShellLaunchPlan {
  args: string[];
  env: NodeJS.ProcessEnv;
  /** The command to write to stdin, or undefined when it travels in args/env. */
  stdin?: string;
}

/** Fallback for pi versions before `SHELL_COMMAND_ENV_VAR` was exported (1.8). */
export const FALLBACK_SHELL_COMMAND_ENV_VAR = "PI_BASH_COMMAND";

export function shellLaunchPlan(
  config: ShellConfigLike,
  command: string,
  baseEnv: NodeJS.ProcessEnv,
  envVar = FALLBACK_SHELL_COMMAND_ENV_VAR,
): ShellLaunchPlan {
  const args = [...config.args];
  const env: NodeJS.ProcessEnv = { ...baseEnv };
  switch (config.commandTransport ?? "argv") {
    case "env":
      env[envVar] = command;
      return { args, env };
    case "stdin":
      return { args, env, stdin: command };
    case "argv":
    default:
      args.push(command);
      return { args, env };
  }
}
