// Entry point for the GitHub Action. Runs the scanner, writes the job summary,
// sets outputs, and fails when the score is below min-score.
import fs from "node:fs";
import { scan } from "../src/scanner.js";
import { formatMarkdown, formatTerminal } from "../src/report.js";

const domain = (process.env.CITETRUST_DOMAIN || "").trim();
const minRaw = (process.env.CITETRUST_MIN_SCORE || "0").trim();
const minScore = Number(minRaw);

function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, name + "=" + value + "\n");
}

if (!domain) {
  console.error("Input 'domain' is required.");
  process.exit(2);
}
if (!Number.isInteger(minScore) || minScore < 0 || minScore > 12) {
  console.error("Input 'min-score' must be an integer from 0 to 12.");
  process.exit(2);
}

const result = await scan(domain);
process.stdout.write(formatTerminal(result, { color: false }));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, formatMarkdown(result) + "\n");
setOutput("score", result.score);
setOutput("max-score", result.maxScore);

if (!result.reachable) {
  console.error("::error::" + result.error);
  process.exit(minScore > 0 ? 1 : 3);
}
if (result.score < minScore) {
  console.error("::error::Trust score " + result.score + "/12 is below min-score " + minScore + ".");
  process.exit(1);
}
