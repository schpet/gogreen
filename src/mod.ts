/**
 * gogreen - CI monitor for Claude Code
 *
 * Main loop that monitors a GitHub branch and runs Claude Code when checks fail.
 */

import { runLoop } from "./loop.ts";

export interface GoGreenOptions {
  /** Branch to monitor (also used as jj bookmark) */
  branch: string;
  /** Polling interval in milliseconds */
  interval: number;
  /** Claude model to use */
  model?: string;
  /** Max turns for Claude Code */
  maxTurns?: number;
  /** Working directory */
  workingDirectory: string;
}

export interface GoGreenResult {
  /** Whether CI is passing */
  success: boolean;
  /** Error message if any */
  error?: string;
}

/**
 * Main loop that monitors a branch and fixes failing checks.
 */
export function runGoGreen(
  options: GoGreenOptions,
): Promise<GoGreenResult> {
  return runLoop({
    branch: options.branch,
    interval: options.interval,
    workingDirectory: options.workingDirectory,
    claudeConfig: {
      workingDirectory: options.workingDirectory,
      model: options.model,
      maxTurns: options.maxTurns,
      dangerouslySkipPermissions: true,
    },
  });
}
