/**
 * jujutsu VCS integration for gogreen
 */

export interface JjResult {
  success: boolean;
  message: string;
  error?: string;
}

/**
 * Check if the working copy has uncommitted changes
 */
export async function hasWorkingCopyChanges(cwd: string): Promise<boolean> {
  const command = new Deno.Command("jj", {
    args: ["diff", "--git"],
    cwd,
    stdout: "piped",
    stderr: "piped",
  });

  const { code, stdout } = await command.output();

  if (code !== 0) {
    // If jj diff fails, assume there might be changes to be safe
    return true;
  }

  const output = new TextDecoder().decode(stdout);
  return output.trim().length > 0;
}

/**
 * Describe current change with message (snapshot existing work)
 */
export async function snapshotChanges(
  message: string,
  cwd: string,
): Promise<JjResult> {
  const hasChanges = await hasWorkingCopyChanges(cwd);
  if (!hasChanges) {
    return { success: true, message: "No changes to snapshot" };
  }

  const command = new Deno.Command("jj", {
    args: ["describe", "-m", message],
    cwd,
    stdout: "piped",
    stderr: "piped",
  });

  const { code, stdout, stderr } = await command.output();
  const output = new TextDecoder().decode(stdout);
  const error = new TextDecoder().decode(stderr);

  if (code === 0) {
    return {
      success: true,
      message: output || "Snapshot created successfully",
    };
  }

  return {
    success: false,
    message: "Snapshot failed",
    error: error || output,
  };
}

/**
 * Push tracked bookmarks to remote
 */
export async function pushChanges(cwd: string): Promise<JjResult> {
  const command = new Deno.Command("jj", {
    args: ["git", "push"],
    cwd,
    stdout: "piped",
    stderr: "piped",
  });

  const { code, stdout, stderr } = await command.output();
  const output = new TextDecoder().decode(stdout);
  const error = new TextDecoder().decode(stderr);

  if (code === 0) {
    return { success: true, message: output || "Pushed successfully" };
  }

  return {
    success: false,
    message: "Push failed",
    error: error || output,
  };
}
