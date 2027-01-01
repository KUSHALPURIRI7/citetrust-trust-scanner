#!/usr/bin/env node
import { scan, VERSION } from "../src/scanner.js";
import { formatTerminal, formatMarkdown } from "../src/report.js";

const HELP = `CiteTrust Trust Scanner v${VERSION}

Score a company's public trust-readiness signals out of 12.

Usage:
  citetrust-trust-scanner <domain> [options]
  npx citetrust-trust-scanner example.com

Options:
  --json             Print the full result as JSON
  --markdown         Print the result as Markdown (with a shields.io badge)
  --min-score <N>    Exit with code 1 if the score is below N (for CI)
  --delay <ms>       Minimum delay between requests to the same host (default 500)
  --timeout <ms>     Per-request timeout (default 12000)
  --no-color         Disable coloured output (NO_COLOR is also respected)
  -h, --help         Show this help
  -v, --version      Show the version

Only public pages are read (GET requests). robots.txt is respected, requests are
rate limited, and the scanner never logs in or submits forms.
`;

function parseArgs(argv) {
  const opts = { json: false, markdown: false, minScore: null, delay: 500, timeout: 12000, color: null, help: false, version: false, domain: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") opts.json = true;
    else if (a === "--markdown" || a === "--md") opts.markdown = true;
    else if (a === "--min-score") opts.minScore = argv[++i];
    else if (a.startsWith("--min-score=")) opts.minScore = a.slice(12);
    else if (a === "--delay") opts.delay = Number(argv[++i]);
    else if (a.startsWith("--delay=")) opts.delay = Number(a.slice(8));
    else if (a === "--timeout") opts.timeout = Number(argv[++i]);
    else if (a === "--no-color") opts.color = false;
    else if (a === "--color") opts.color = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else if (a === "-v" || a === "--version") opts.version = true;
    else if (a.startsWith("-")) throw new Error("Unknown option: " + a);
    else if (!opts.domain) opts.domain = a;
    else throw new Error("Unexpected argument: " + a);
  }
  return opts;
}

async function main() {
  let opts;
  try { opts = parseArgs(process.argv.slice(2)); }
  catch (e) { console.error(e.message + "\n\n" + HELP); process.exit(2); }
  if (opts.help) { process.stdout.write(HELP); return; }
  if (opts.version) { console.log(VERSION); return; }
  if (!opts.domain) { process.stderr.write(HELP); process.exit(2); }
  let minScore = null;
  if (opts.minScore !== null && opts.minScore !== undefined) {
    minScore = Number(opts.minScore);
    if (!Number.isInteger(minScore) || minScore < 0 || minScore > 12) {
      console.error("--min-score must be an integer from 0 to 12.");
      process.exit(2);
    }
  }
  let result;
  try {
    result = await scan(opts.domain, { delayMs: Number.isFinite(opts.delay) ? opts.delay : 500, timeoutMs: opts.timeout || 12000 });
  } catch (e) {
    console.error("Error: " + e.message);
    process.exit(2);
  }
  if (opts.json) console.log(JSON.stringify(result, null, 2));
  else if (opts.markdown) process.stdout.write(formatMarkdown(result));
  else {
    const color = opts.color === null ? Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && process.env.TERM !== "dumb" : opts.color;
    const force = process.env.FORCE_COLOR && process.env.FORCE_COLOR !== "0";
    process.stdout.write(formatTerminal(result, { color: color || (opts.color !== false && Boolean(force)) }));
  }
  if (!result.reachable) process.exit(minScore !== null && minScore > 0 ? 1 : 3);
  if (minScore !== null && result.score < minScore) {
    if (!opts.json) console.error("Score " + result.score + "/" + result.maxScore + " is below --min-score " + minScore + ".");
    process.exit(1);
  }
}

main();
