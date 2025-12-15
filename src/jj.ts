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
 * Verify that a bookmark is an ancestor of the current change (@)
 * Returns an error message if not, undefined if valid
 */
export async function verifyBookmarkAncestor(
  bookmark: string,
  cwd: string,
): Promise<string | undefined> {
  const command = new Deno.Command("jj", {
    args: ["log", "-r", `${bookmark} & ancestors(@)`, "--no-graph", "-T", "change_id"],
    cwd,
    stdout: "piped",
    stderr: "piped",
  });

  const { code, stdout, stderr } = await command.output();

  if (code !== 0) {
    const error = new TextDecoder().decode(stderr);
    return `Failed to verify bookmark: ${error}`;
  }

  const output = new TextDecoder().decode(stdout).trim();
  if (output.length === 0) {
    return `Current change is not a descendant of bookmark '${bookmark}'`;
  }

  return undefined; // Valid
}

/**
 * Set a bookmark to a specific revision
 */
export async function setBookmark(
  bookmark: string,
  revision: string,
  cwd: string,
): Promise<JjResult> {
  const command = new Deno.Command("jj", {
    args: ["bookmark", "set", bookmark, "-r", revision],
    cwd,
    stdout: "piped",
    stderr: "piped",
  });

  const { code, stdout, stderr } = await command.output();
  const output = new TextDecoder().decode(stdout);
  const error = new TextDecoder().decode(stderr);

  if (code === 0) {
    return { success: true, message: output || `Bookmark '${bookmark}' set to ${revision}` };
  }

  return {
    success: false,
    message: "Failed to set bookmark",
    error: error || output,
  };
}

/**
 * Push a specific bookmark to remote
 */
export async function pushBookmark(
  bookmark: string,
  cwd: string,
): Promise<JjResult> {
  const command = new Deno.Command("jj", {
    args: ["git", "push", "--bookmark", bookmark],
    cwd,
    stdout: "piped",
    stderr: "piped",
  });

  const { code, stdout, stderr } = await command.output();
  const output = new TextDecoder().decode(stdout);
  const error = new TextDecoder().decode(stderr);

  if (code === 0) {
    return { success: true, message: output || `Pushed bookmark '${bookmark}'` };
  }

  return {
    success: false,
    message: "Push failed",
    error: error || output,
  };
}

/**
 * Push tracked bookmarks to remote (legacy, use pushBookmark for explicit bookmark)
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
