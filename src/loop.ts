/**
 * Main polling loop for gogreen - monitors PR CI status and triggers fixes
 */

import { buildFixPrompt, type ClaudeConfig, runClaudeCode } from "./claude.ts";
import { type CheckResult, getFailureLogs, getPrChecks } from "./github.ts";
import { pushChanges, snapshotChanges } from "./jj.ts";

export interface LoopConfig {
  /** PR number or URL to monitor */
  prRef?: string;
  /** Polling interval in milliseconds */
  interval: number;
  /** Working directory */
  workingDirectory: string;
  /** Claude configuration */
  claudeConfig: ClaudeConfig;
}

export interface LoopResult {
  /** Whether CI is now passing */
  success: boolean;
  /** Error message if any */
  error?: string;
}

/**
 * Check if all checks are passing or skipped
 */
function allPassing(checks: CheckResult[]): boolean {
  if (checks.length === 0) {
    return true;
  }
  return checks.every(
    (check) => check.bucket === "pass" || check.bucket === "skipping",
  );
}

/**
 * Check if all checks are either pending, passing, or skipped (no failures)
 */
function allPendingOrPassing(checks: CheckResult[]): boolean {
  if (checks.length === 0) {
    return true;
  }
  return checks.every(
    (check) =>
      check.bucket === "pass" ||
      check.bucket === "pending" ||
      check.bucket === "skipping",
  );
}

/**
 * Sleep for a given number of milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Trigger a fix cycle: run Claude Code to fix failures, then push changes
 */
async function triggerFix(
  failures: CheckResult[],
  config: LoopConfig,
): Promise<void> {
  // Get failure logs for context
  const logs = await getFailureLogs(config.prRef);

  // Build prompt and run Claude Code
  const prompt = buildFixPrompt(failures, logs);
  const result = await runClaudeCode(prompt, config.claudeConfig);

  if (!result.success) {
    console.log(`⚠️ Claude Code exited with code ${result.exitCode}`);
    return;
  }

  // Snapshot and push any changes
  const snapshotResult = await snapshotChanges(
    "gogreen: fix CI failures",
    config.workingDirectory,
  );

  if (
    snapshotResult.success &&
    snapshotResult.message !== "No changes to snapshot"
  ) {
    console.log("📸 Snapshotted changes");

    const pushResult = await pushChanges(config.workingDirectory);
    if (pushResult.success) {
      console.log("🚀 Pushed changes");
    } else {
      console.log(`⚠️ Push failed: ${pushResult.error}`);
    }
  }
}

/**
 * Main loop that monitors a PR and fixes failing checks.
 *
 * Polls PR CI status every N seconds:
 * - If passing: exit with success
 * - If pending: wait and poll again
 * - If failing: trigger fix cycle
 */
export async function runLoop(config: LoopConfig): Promise<LoopResult> {
  console.log("🟢 Starting gogreen loop...");
  if (config.prRef) {
    console.log(`📋 Monitoring PR: ${config.prRef}`);
  } else {
    console.log("📋 Monitoring current branch's PR");
  }
  console.log(`⏱️ Polling interval: ${config.interval / 1000}s`);

  while (true) {
    try {
      const checks = await getPrChecks(config.prRef);

      if (allPassing(checks)) {
        console.log("✅ CI passing!");
        return { success: true };
      }

      if (allPendingOrPassing(checks)) {
        const pendingCount = checks.filter((c) =>
          c.bucket === "pending"
        ).length;
        console.log(`⏳ CI pending (${pendingCount} checks), waiting...`);
        await sleep(config.interval);
        continue;
      }

      // Has failures - trigger fix
      const failures = checks.filter((c) => c.bucket === "fail");
      console.log(
        `❌ CI failing (${failures.length} checks), attempting fix...`,
      );
      await triggerFix(failures, config);
      await sleep(config.interval);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.log(`⚠️ Error: ${message}`);
      return { success: false, error: message };
    }
  }
}
