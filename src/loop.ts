/**
 * Main polling loop for gogreen - monitors branch CI status and triggers fixes
 */

import { buildFixPrompt, type ClaudeConfig, runClaudeCode } from "./claude.ts";
import { type CheckResult, getFailureLogs, getPrChecks } from "./github.ts";
import {
  hasWorkingCopyChanges,
  pushBookmark,
  setBookmark,
  snapshotChanges,
  verifyBookmarkAncestor,
} from "./jj.ts";

export interface LoopConfig {
  /** Branch to monitor (also used as jj bookmark) */
  branch: string;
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
 * Trigger a fix cycle: snapshot existing work, run Claude Code to fix failures, push changes
 */
async function triggerFix(
  failures: CheckResult[],
  config: LoopConfig,
): Promise<void> {
  const cwd = config.workingDirectory;

  // 1. Snapshot existing changes before Claude modifies anything
  if (await hasWorkingCopyChanges(cwd)) {
    console.log("📸 Snapshotting existing changes...");
    await snapshotChanges("snapshot from gogreen", cwd);
  }

  // 2. Fetch failure details
  console.log("📋 Fetching CI failure logs...");
  const logs = await getFailureLogs(config.branch);

  // 3. Build prompt and run Claude Code
  const prompt = buildFixPrompt(failures, logs);
  console.log("🤖 Running Claude Code to fix...");
  const result = await runClaudeCode(prompt, config.claudeConfig);

  if (!result.success) {
    console.log(`⚠️ Claude Code exited with error: ${result.error}`);
    // Continue anyway - loop will retry
  }

  // 4. Set bookmark and push
  // Move bookmark to the commit Claude just made (assuming @ is a new empty change, @- is the commit)
  console.log(`🔖 Setting bookmark '${config.branch}' to @-...`);
  const setResult = await setBookmark(config.branch, "@-", cwd);
  if (!setResult.success) {
    console.log(`⚠️ Failed to set bookmark: ${setResult.error}`);
  }

  console.log(`📤 Pushing bookmark '${config.branch}'...`);
  const pushResult = await pushBookmark(config.branch, cwd);
  if (!pushResult.success) {
    console.log(`⚠️ Push failed: ${pushResult.error}`);
  }
}

/**
 * Main loop that monitors a branch and fixes failing checks.
 *
 * Polls branch CI status every N seconds:
 * - If passing: exit with success
 * - If pending: wait and poll again
 * - If failing: trigger fix cycle
 */
export async function runLoop(config: LoopConfig): Promise<LoopResult> {
  console.log("🟢 Starting gogreen loop...");
  console.log(`📋 Monitoring branch: ${config.branch}`);
  console.log(`⏱️ Polling interval: ${config.interval / 1000}s`);

  // Verify branch/bookmark ancestry
  console.log(`🔖 Verifying bookmark '${config.branch}' is an ancestor of current change...`);
  const ancestorError = await verifyBookmarkAncestor(config.branch, config.workingDirectory);
  if (ancestorError) {
    return { success: false, error: ancestorError };
  }
  console.log(`✓ Bookmark '${config.branch}' verified`);

  while (true) {
    try {
      const checks = await getPrChecks(config.branch);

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
