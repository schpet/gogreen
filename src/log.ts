/**
 * Formatted logging helpers with timestamps and colored output
 */

import { dim, green, red, yellow } from "@std/fmt/colors";

/**
 * Log a timestamped message to the console
 */
export function systemLog(message: string): void {
  const timestamp = new Date().toISOString().slice(11, 19);
  console.log(`${dim(timestamp)} ${message}`);
}

/**
 * Log a success message with green checkmark
 */
export function logSuccess(message: string): void {
  systemLog(`${green("✅")} ${message}`);
}

/**
 * Log a pending/in-progress message with yellow hourglass
 */
export function logPending(message: string): void {
  systemLog(`${yellow("⏳")} ${message}`);
}

/**
 * Log an error message with red X
 */
export function logError(message: string): void {
  systemLog(`${red("❌")} ${message}`);
}
