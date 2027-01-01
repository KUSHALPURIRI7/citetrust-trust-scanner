import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { scan, normalizeDomain, USER_AGENT } from "../src/scanner.js";
import { robotsPolicy } from "../src/robots.js";
import { htmlToText, extractLinks } from "../src/html.js";
import { formatMarkdown, formatTerminal } from "../src/report.js";
import { SIGNALS } from "../src/signals.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(here, "fixtures");
const hits = [];
const servers = [];
const siteOfPort = new Map();
const siteUrl = {};

const TYPES = { ".html": "text/html; charset=utf-8", ".txt": "text/plain; charset=utf-8" };

before(async () => {
  const handler = function (req, res) {
    const u = new URL(req.url, "http://x");
    hits.push({ url: req.url, method: req.method, ua: req.headers["user-agent"], host: req.headers.host });
    // Each fixture site is served on its own port.
    const name = siteOfPort.get(req.socket.localPort) || "";
    let p = decodeURIComponent(u.pathname);
    if (p === "/") p = "/index.html";
    if (!path.extname(p)) p += ".html";
    const file = path.join(FIX, name, p);
    if (!file.startsWith(path.join(FIX, name)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { "content-type": "text/html" });
      res.end("<html><head><title>404 Not Found</title></head><body>Page not found</body></html>");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(fs.readFileSync(file));
  };
  for (const name of fs.readdirSync(FIX)) {
    const srv = http.createServer(handler);
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    siteOfPort.set(srv.address().port, name);
    siteUrl[name] = "http://127.0.0.1:" + srv.address().port;
    servers.push(srv);
  }
});

after(() => servers.forEach((s) => s.close()));

const url = (site) => siteUrl[site];

test("defines exactly the 12 report signals", () => {
  assert.equal(SIGNALS.length, 12);
  assert.deepEqual(SIGNALS.map((s) => s.id), [
    "trust_center_or_security_page", "soc2_claim", "iso27001_claim", "subprocessor_list", "dpa_available", "gdpr_mention",
    "ccpa_cpra_mention", "ai_data_disclosure", "data_retention_stated", "breach_notification", "security_contact_or_vdp", "data_residency_stated",
  ]);
});

test("normalizeDomain accepts domains and URLs", () => {
  assert.equal(normalizeDomain("example.com").host, "example.com");
  assert.equal(normalizeDomain("https://www.example.com/security").host, "www.example.com");
  assert.throws(() => normalizeDomain("not a domain"));
  assert.throws(() => normalizeDomain(""));
});

test("html helpers strip tags and extract links", () => {
  assert.equal(htmlToText("<p>Hello&nbsp;<b>world</b></p><script>x()</script>"), "Hello world");
  const links = extractLinks('<a class="x" href="/privacy">Privacy</a><a href="mailto:a@b.c">Mail</a>', "https://e.com/");
  assert.deepEqual(links, [{ url: "https://e.com/privacy", label: "privacy" }]);
});

test("robots.txt: longest match, Allow wins, specific agent group, crawl-delay", () => {
  const p = robotsPolicy("User-agent: *\nDisallow: /legal\nAllow: /legal/privacy\n");
  assert.equal(p.isAllowed("/legal/terms"), false);
  assert.equal(p.isAllowed("/legal/privacy"), true);
  assert.equal(p.isAllowed("/"), true);
  const q = robotsPolicy("User-agent: *\nDisallow: /\n\nUser-agent: CiteTrustTrustScanner\nDisallow: /admin\nCrawl-delay: 2\n");
  assert.equal(q.isAllowed("/"), true);
  assert.equal(q.isAllowed("/admin/x"), false);
  assert.equal(q.crawlDelay, 2);
  const w = robotsPolicy("User-agent: *\nDisallow: /*.pdf$\n");
  assert.equal(w.isAllowed("/a/b.pdf"), false);
  assert.equal(w.isAllowed("/a/b.pdf.html"), true);
});

test("full fixture scores 12/12 with evidence URLs", async () => {
  const r = await scan(url("full"), { delayMs: 0 });
  assert.equal(r.reachable, true);
  const failed = r.signals.filter((s) => !s.pass).map((s) => s.id);
  assert.deepEqual(failed, []);
  assert.equal(r.score, 12);
  for (const s of r.signals) assert.ok(s.evidence && s.evidence.startsWith("http"), s.id + " has evidence");
  assert.ok(r.pages.securityTxt.endsWith("/.well-known/security.txt"));
});

test("minimal fixture finds gaps with fix tips", async () => {
  const r = await scan(url("minimal"), { delayMs: 0 });
  assert.equal(r.reachable, true);
  assert.ok(r.score < 4, "score " + r.score);
  const sec = r.signals.find((s) => s.id === "trust_center_or_security_page");
  assert.equal(sec.pass, false, "a 404 /security page must not count");
  for (const s of r.signals.filter((x) => !x.pass)) assert.ok(s.fix.length > 10);
});

test("robots.txt Disallow: / stops the scan", async () => {
  const before = hits.length;
  const r = await scan(url("blocked"), { delayMs: 0 });
  assert.equal(r.reachable, false);
  const fetched = hits.slice(before).map((h) => h.url);
  assert.ok(fetched.every((u) => u === "/robots.txt"), "only robots.txt fetched: " + fetched.join(","));
});

test("robots.txt disallowed paths are skipped", async () => {
  const before = hits.length;
  const r = await scan(url("robotspartial"), { delayMs: 0 });
  const fetched = hits.slice(before).map((h) => h.url);
  assert.ok(!fetched.includes("/privacy"), "privacy skipped");
  assert.ok(!fetched.includes("/security"), "security skipped");
  assert.ok(r.robotsSkipped.length >= 1);
});

test("uses the declared User-Agent and only GET requests", async () => {
  const before = hits.length;
  await scan(url("full"), { delayMs: 0 });
  const h = hits.slice(before);
  assert.ok(h.length > 3);
  assert.ok(h.every((x) => x.method === "GET"));
  assert.ok(h.every((x) => x.ua === USER_AGENT));
  assert.equal(USER_AGENT, "CiteTrustTrustScanner/0.2 (+https://github.com/KUSHALPURIRI7/citetrust-trust-scanner)");
});

test("rate limiting spaces requests to the same host", async () => {
  const t0 = Date.now();
  await scan(url("minimal"), { delayMs: 150 });
  assert.ok(Date.now() - t0 >= 150 * 3, "elapsed " + (Date.now() - t0));
});

test("markdown and terminal formatters", async () => {
  const r = await scan(url("full"), { delayMs: 0 });
  const md = formatMarkdown(r);
  assert.match(md, /Score: 12\/12/);
  assert.match(md, /img\.shields\.io/);
  assert.ok(md.trim().endsWith("https://citetrust-app.cloud.run"));
  const txt = formatTerminal(r, { color: false });
  assert.match(txt, /Score: 12\/12/);
  assert.doesNotMatch(txt, /\x1b\[/);
  assert.match(formatTerminal(r, { color: true }), /\x1b\[/);
});

function runCli(args, env = {}) {
  return new Promise((resolve) => {
    execFile(process.execPath, [path.join(here, "..", "bin", "citetrust-trust-scanner.js"), ...args], { env: { ...process.env, ...env } }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, stdout, stderr });
    });
  });
}

test("CLI --json output", async () => {
  const r = await runCli([url("full"), "--json", "--delay", "0"]);
  assert.equal(r.code, 0);
  const j = JSON.parse(r.stdout);
  assert.equal(j.score, 12);
  assert.equal(j.signals.length, 12);
});

test("CLI --markdown output", async () => {
  const r = await runCli([url("full"), "--markdown", "--delay", "0"]);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /\| Signal \| Evidence \|/);
});

test("CLI --min-score exit codes", async () => {
  const ok = await runCli([url("full"), "--json", "--delay", "0", "--min-score", "10"]);
  assert.equal(ok.code, 0);
  const low = await runCli([url("minimal"), "--json", "--delay", "0", "--min-score", "10"]);
  assert.equal(low.code, 1);
  const bad = await runCli([url("full"), "--min-score", "99"]);
  assert.equal(bad.code, 2);
});

test("CLI with no domain exits 2, --version prints version", async () => {
  assert.equal((await runCli([])).code, 2);
  const v = await runCli(["--version"]);
  assert.equal(v.stdout.trim(), "0.2.0");
});

test("unreachable domain exits 3", async () => {
  const r = await runCli(["http://127.0.0.1:1", "--json", "--delay", "0", "--timeout", "2000"]);
  assert.equal(r.code, 3);
});

test("GitHub Action writes job summary, outputs and respects min-score", async () => {
  const os = await import("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cts-action-"));
  const run = (env) => new Promise((resolve) => {
    execFile(process.execPath, [path.join(here, "..", "bin", "action.js")], { env: { ...process.env, ...env } }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr }));
  });
  const summary = path.join(dir, "summary.md");
  const output = path.join(dir, "output.txt");
  const ok = await run({ CITETRUST_DOMAIN: url("full"), CITETRUST_MIN_SCORE: "12", GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output });
  assert.equal(ok.code, 0);
  assert.match(fs.readFileSync(summary, "utf8"), /Score: 12\/12/);
  assert.match(fs.readFileSync(output, "utf8"), /score=12/);
  const low = await run({ CITETRUST_DOMAIN: url("minimal"), CITETRUST_MIN_SCORE: "11", GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output });
  assert.equal(low.code, 1);
  const bad = await run({ CITETRUST_DOMAIN: "", CITETRUST_MIN_SCORE: "0" });
  assert.equal(bad.code, 2);
  fs.rmSync(dir, { recursive: true, force: true });
});
