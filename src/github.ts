/**
 * GitHub PR CI status checker using gh CLI
 */

export interface CheckResult {
  name: string;
  state: string;
  bucket: "pass" | "fail" | "pending" | "skipping";
  link: string;
  workflow: string;
}

/**
 * Run gh CLI command and return parsed JSON output
 */
async function runGhCommand<T>(args: string[]): Promise<T> {
  const command = new Deno.Command("gh", {
    args,
    stdout: "piped",
    stderr: "piped",
  });

  const { code, stdout, stderr } = await command.output();

  if (code !== 0) {
    const errorText = new TextDecoder().decode(stderr);
    throw new Error(`gh command failed: ${errorText}`);
  }

  const output = new TextDecoder().decode(stdout);
  return JSON.parse(output) as T;
}

/**
 * Get all PR check statuses
 * @param prRef - Optional PR reference (number, URL, or branch). Defaults to current branch's PR.
 */
export async function getPrChecks(prRef?: string): Promise<CheckResult[]> {
  const args = ["pr", "checks", "--json", "bucket,state,name,link,workflow"];

  if (prRef) {
    args.push(prRef);
  }

  return await runGhCommand<CheckResult[]>(args);
}

/**
 * Check if all PR checks are passing
 * @param prRef - Optional PR reference (number, URL, or branch). Defaults to current branch's PR.
 */
export async function isPrPassing(prRef?: string): Promise<boolean> {
  const checks = await getPrChecks(prRef);

  if (checks.length === 0) {
    return true;
  }

  return checks.every(
    (check) => check.bucket === "pass" || check.bucket === "skipping",
  );
}

/**
 * Get only failed checks with details
 * @param prRef - Optional PR reference (number, URL, or branch). Defaults to current branch's PR.
 */
export async function getFailedChecks(prRef?: string): Promise<CheckResult[]> {
  const checks = await getPrChecks(prRef);
  return checks.filter((check) => check.bucket === "fail");
}

interface PrInfo {
  headRefName: string;
  headRefOid: string;
}

interface WorkflowRun {
  databaseId: number;
  conclusion: string;
  status: string;
  name: string;
}

/**
 * Run gh CLI command and return raw text output
 */
async function runGhCommandText(args: string[]): Promise<string> {
  const command = new Deno.Command("gh", {
    args,
    stdout: "piped",
    stderr: "piped",
  });

  const { code, stdout, stderr } = await command.output();

  if (code !== 0) {
    const errorText = new TextDecoder().decode(stderr);
    throw new Error(`gh command failed: ${errorText}`);
  }

  return new TextDecoder().decode(stdout);
}

const MAX_LOG_LENGTH = 4000;

/**
 * Truncate log output to fit within context limits.
 * Keeps the end of the log (most relevant error info).
 */
function truncateLogs(
  logs: string,
  maxLength: number = MAX_LOG_LENGTH,
): string {
  if (logs.length <= maxLength) {
    return logs;
  }

  const truncated = logs.slice(-maxLength);
  const firstNewline = truncated.indexOf("\n");

  // Start at a line boundary if possible
  if (firstNewline > 0 && firstNewline < 200) {
    return `[...truncated...]\n${truncated.slice(firstNewline + 1)}`;
  }

  return `[...truncated...]\n${truncated}`;
}

/**
 * Get failure logs from failed CI runs for a PR.
 * @param prRef - Optional PR reference (number, URL, or branch). Defaults to current branch's PR.
 * @returns Formatted failure output suitable for prompting Claude, or null if no failures.
 */
export async function getFailureLogs(prRef?: string): Promise<string | null> {
  // 1. Get PR info to find the branch
  const prArgs = ["pr", "view", "--json", "headRefName,headRefOid"];
  if (prRef) {
    prArgs.push(prRef);
  }

  const prInfo = await runGhCommand<PrInfo>(prArgs);
  const branch = prInfo.headRefName;

  // 2. Find failed workflow runs on this branch
  const runsArgs = [
    "run",
    "list",
    "--branch",
    branch,
    "--status",
    "failure",
    "--json",
    "databaseId,conclusion,status,name",
    "--limit",
    "5",
  ];

  const runs = await runGhCommand<WorkflowRun[]>(runsArgs);

  if (runs.length === 0) {
    return null;
  }

  // 3. Get failure details for each failed run
  const logSections: string[] = [];

  for (const run of runs) {
    try {
      const logOutput = await runGhCommandText([
        "run",
        "view",
        String(run.databaseId),
        "--log-failed",
      ]);

      if (logOutput.trim()) {
        logSections.push(
          `## ${run.name} (run ${run.databaseId})\n\n${logOutput}`,
        );
      }
    } catch {
      // Some runs may not have accessible logs, skip them
      continue;
    }
  }

  if (logSections.length === 0) {
    return null;
  }

  const combinedLogs = logSections.join("\n\n---\n\n");
  return truncateLogs(combinedLogs);
}
