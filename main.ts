/**
 * gogreen CLI - PR merge monitor for Claude Code
 *
 * Monitors a GitHub PR and uses Claude Code to fix failing checks
 * until the PR is green and mergeable.
 */

import { Command } from "@cliffy/command";
import { runGoGreen } from "./src/mod.ts";

const command = new Command()
  .name("gogreen")
  .version("0.1.0")
  .description(
    "Monitor a GitHub PR and use Claude Code to fix failing checks until mergeable",
  )
  .arguments("[pr:string]")
  .option(
    "-i, --interval <ms:number>",
    "Polling interval in milliseconds",
    { default: 5000 },
  )
  .option("-m, --model <model:string>", "Claude model to use")
  .option("--max-turns <turns:number>", "Max turns for Claude Code")
  .option(
    "--dangerously-skip-permissions",
    "Skip permission prompts (required for autonomous operation)",
  )
  .action(async (options, pr?: string) => {
    if (!options.dangerouslySkipPermissions) {
      console.error(
        "Error: gogreen requires --dangerously-skip-permissions to run autonomously.",
      );
      console.error(
        "This tool runs Claude Code in a loop and cannot prompt for permissions.",
      );
      console.error(
        "\nUsage: gogreen [pr] --dangerously-skip-permissions [--interval 5000] [--model sonnet]",
      );
      Deno.exit(1);
    }

    console.log("gogreen - PR merge monitor for Claude Code");

    if (pr) {
      console.log(`Monitoring PR: ${pr}`);
    } else {
      console.log("Auto-detecting PR from current branch...");
    }

    console.log(`Polling interval: ${options.interval}ms`);

    if (options.model) {
      console.log(`Using model: ${options.model}`);
    }

    try {
      const result = await runGoGreen({
        pr,
        interval: options.interval,
        model: options.model,
        maxTurns: options.maxTurns,
        workingDirectory: Deno.cwd(),
      });

      if (!result.success) {
        console.error(`Error: ${result.error}`);
        Deno.exit(1);
      }

      console.log("PR is green!");
      Deno.exit(0);
    } catch (error) {
      console.error(`Error: ${error}`);
      Deno.exit(1);
    }
  });

if (import.meta.main) {
  await command.parse(Deno.args);
}
