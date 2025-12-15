/**
 * gogreen - PR merge monitor for Claude Code
 *
 * Main loop that monitors a GitHub PR and runs Claude Code when checks fail.
 */

export interface GoGreenOptions {
  /** PR number or URL to monitor */
  pr?: string;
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
  /** Whether the PR was successfully merged or is mergeable */
  success: boolean;
  /** Error message if any */
  error?: string;
}

/**
 * Main loop that monitors a PR and fixes failing checks.
 * This is a placeholder that will be implemented in a future issue.
 */
export function runGoGreen(
  _options: GoGreenOptions,
): Promise<GoGreenResult> {
  // TODO: Implement PR monitoring and fix loop
  return Promise.resolve({ success: true });
}
