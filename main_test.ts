import { assertEquals, assertStringIncludes } from "@std/assert";

async function runCli(
  args: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  const command = new Deno.Command(Deno.execPath(), {
    args: [
      "run",
      "--allow-run",
      "--allow-read",
      "--allow-env",
      "main.ts",
      ...args,
    ],
    stdout: "piped",
    stderr: "piped",
  });
  const output = await command.output();
  return {
    code: output.code,
    stdout: new TextDecoder().decode(output.stdout),
    stderr: new TextDecoder().decode(output.stderr),
  };
}

Deno.test("CLI shows help", async () => {
  const result = await runCli(["--help"]);
  assertEquals(result.code, 0);
  assertStringIncludes(result.stdout, "gogreen");
  assertStringIncludes(result.stdout, "--interval");
  assertStringIncludes(result.stdout, "--model");
  assertStringIncludes(result.stdout, "--max-turns");
  assertStringIncludes(result.stdout, "--dangerously-skip-permissions");
});

Deno.test("CLI shows version", async () => {
  const result = await runCli(["--version"]);
  assertEquals(result.code, 0);
  assertStringIncludes(result.stdout, "0.1.0");
});

Deno.test("CLI requires --dangerously-skip-permissions", async () => {
  const result = await runCli([]);
  assertEquals(result.code, 1);
  assertStringIncludes(
    result.stderr,
    "requires --dangerously-skip-permissions",
  );
});
