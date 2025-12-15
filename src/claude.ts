/**
 * Claude Code runner module - execute claude CLI with streaming output
 */

import { bold, cyan, dim, green, red, yellow } from "@std/fmt/colors";
import type { CheckResult } from "./github.ts";

export interface ClaudeConfig {
  workingDirectory: string;
  model?: string;
  maxTurns?: number;
  dangerouslySkipPermissions: boolean;
}

export interface ClaudeResult {
  success: boolean;
  output: string;
  error: string;
  exitCode: number;
}

/**
 * Run Claude Code CLI with --print flag and streaming output
 */
export function runClaudeCode(
  prompt: string,
  config: ClaudeConfig,
): Promise<ClaudeResult> {
  // Skip user config (including hooks) to avoid interference
  const args = ["--setting-sources", "project", "--print"];

  if (config.dangerouslySkipPermissions) {
    args.push("--dangerously-skip-permissions");
  }

  if (config.model) {
    args.push("--model", config.model);
  }

  if (config.maxTurns) {
    args.push("--max-turns", config.maxTurns.toString());
  }

  args.push("--output-format", "stream-json", "--verbose");
  args.push(prompt);

  return runClaudeCodeStreaming(args, config.workingDirectory);
}

/**
 * Run Claude Code with streaming output to console
 */
async function runClaudeCodeStreaming(
  args: string[],
  cwd: string,
): Promise<ClaudeResult> {
  const command = new Deno.Command("claude", {
    args,
    cwd,
    stdout: "piped",
    stderr: "piped",
  });

  const process = command.spawn();

  let finalResult = "";
  let error = "";

  const stdoutReader = process.stdout.getReader();
  const stderrReader = process.stderr.getReader();
  const decoder = new TextDecoder();

  const readStdout = async () => {
    let buffer = "";
    while (true) {
      const { done, value } = await stdoutReader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // Process complete JSON lines
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const event = JSON.parse(line);
          displayStreamEvent(event);

          if (event.type === "result" && event.result) {
            finalResult = event.result;
          }
        } catch {
          // Not JSON, print raw
          console.log(line);
        }
      }
    }
  };

  const readStderr = async () => {
    while (true) {
      const { done, value } = await stderrReader.read();
      if (done) break;
      const text = decoder.decode(value);
      error += text;
      Deno.stderr.writeSync(new TextEncoder().encode(text));
    }
  };

  await Promise.all([readStdout(), readStderr()]);

  const { code } = await process.status;

  return {
    success: code === 0,
    output: finalResult,
    error,
    exitCode: code,
  };
}

/**
 * Extract meaningful argument for tool display
 */
function getToolArg(
  toolName: string,
  input?: Record<string, unknown>,
): string {
  if (!input) return "";
  switch (toolName) {
    case "Read":
      return (input.file_path as string) || "";
    case "Glob":
      return (input.pattern as string) || "";
    case "Grep":
      return (input.pattern as string) || "";
    case "Edit":
      return (input.file_path as string) || "";
    case "Write":
      return (input.file_path as string) || "";
    case "Bash":
      return (input.command as string)?.slice(0, 40) || "";
    case "WebFetch":
      return (input.url as string) || "";
    case "TodoWrite":
      return "";
    default:
      return "";
  }
}

/**
 * Display a stream-json event in a human-readable format
 */
function displayStreamEvent(event: Record<string, unknown>): void {
  const type = event.type as string;
  const subtype = event.subtype as string | undefined;

  switch (type) {
    case "assistant": {
      const message = event.message as Record<string, unknown> | undefined;
      if (message?.content) {
        const content = message.content as Array<Record<string, unknown>>;
        for (const block of content) {
          if (block.type === "text" && block.text) {
            Deno.stdout.writeSync(
              new TextEncoder().encode(block.text as string),
            );
          } else if (block.type === "tool_use") {
            const name = block.name as string;
            const input = block.input as Record<string, unknown> | undefined;
            const toolArg = getToolArg(name, input);
            const coloredName = getToolColor(name);
            const argDisplay = toolArg ? dim(` ${toolArg}`) : "";
            console.log(`\n${bold(cyan("▶"))} ${coloredName}${argDisplay}`);
          }
        }
      }
      break;
    }
    case "user":
      // Tool results - skip to keep output clean
      break;
    case "result":
      if (subtype === "success") {
        console.log(`\n${bold(green("✓"))} ${green("Done")}`);
      } else if (subtype === "error") {
        const errorMsg = event.error as string || "Unknown error";
        console.log(`\n${bold(red("✗"))} ${red(`Error: ${errorMsg}`)}`);
      }
      break;
    case "system":
      // Skip system events
      break;
  }
}

/**
 * Get colored tool name based on tool type
 */
function getToolColor(toolName: string): string {
  switch (toolName) {
    case "Read":
    case "Glob":
    case "Grep":
      return cyan(toolName);
    case "Edit":
    case "Write":
      return yellow(toolName);
    case "Bash":
      return bold(yellow(toolName));
    case "TodoWrite":
      return dim(toolName);
    default:
      return toolName;
  }
}

/**
 * Build a prompt for Claude Code to fix CI failures
 */
export function buildFixPrompt(
  failures: CheckResult[],
  logs: string | null,
): string {
  const parts = [
    "Fix the failing CI checks for this PR.",
    "",
    "## Failed checks:",
  ];

  for (const check of failures) {
    parts.push(`- ${check.name} (${check.workflow})`);
  }

  if (logs) {
    parts.push("", "## Failure logs:", "```", logs, "```");
  }

  parts.push(
    "",
    "## Instructions:",
    "- Analyze the failure logs to understand what went wrong",
    "- If the error is from a formatter or linter, run the auto-fix command (e.g. `deno fmt`, `prettier --write`, `eslint --fix`) instead of manually editing files",
    "- Fix the issues causing CI to fail",
    "- Run the failing commands locally to verify your fixes work",
    "- Keep changes minimal and focused on fixing the CI failures",
  );

  return parts.join("\n");
}
