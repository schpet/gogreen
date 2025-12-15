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
