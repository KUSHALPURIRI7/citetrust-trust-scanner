import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { scan } from "../src/scanner.js";
import { checkTrustCenterFile, detectTrustCenterFile } from "../src/trust-center-file.js";
import { formatMarkdown, formatTerminal } from "../src/report.js";

let server, base;
let file = null; // { status, type, body }
let robots = "";
const requested = [];

before(async () => {
  server = http.createServer((req, res) => {
    requested.push(req.url);
    if (req.url === "/robots.txt") { res.writeHead(200, { "content-type": "text/plain" }); res.end(robots); return; }
    if (req.url === "/") { res.writeHead(200, { "content-type": "text/html" }); res.end("<html><head><title>Example</title></head><body><p>Welcome to Example.</p></body></html>"); return; }
    if (req.url === "/.well-known/trust-center.json" && file) { res.writeHead(file.status || 200, { "content-type": file.type || "application/json" }); res.end(file.body); return; }
    res.writeHead(404, { "content-type": "text/html" });
    res.end("<html><head><title>404 Not Found</title></head><body>Page not found</body></html>");
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = "http://127.0.0.1:" + server.address().port;
});
after(() => server.close());

const run = () => scan(base, { delayMs: 0 });
const doc = { trust_center_version: "0.1", organization: { name: "Example Corp" }, last_updated: "2027-01-01", certifications: [] };
const json = (d) => ({ body: JSON.stringify(d) });

function reset() { file = null; robots = ""; requested.length = 0; }

test("detects a valid trust-center.json and reports it separately without changing the score", async () => {
  reset();
  const without = await run();
  assert.equal(without.trustCenterFile.found, false);
  assert.equal(without.trustCenterFile.status, 404);
  file = json(doc);
  const withFile = await run();
  assert.equal(withFile.trustCenterFile.found, true);
  assert.equal(withFile.trustCenterFile.valid, true);
  assert.equal(withFile.trustCenterFile.scored, false);
  assert.equal(withFile.trustCenterFile.url, base + "/.well-known/trust-center.json");
  assert.equal(withFile.trustCenterFile.organization, "Example Corp");
  assert.equal(withFile.trustCenterFile.certifications, 0);
  assert.equal(withFile.score, without.score);
  assert.equal(withFile.maxScore, 12);
  assert.equal(withFile.signals.length, 12);
  assert.deepEqual(withFile.signals, without.signals);
  assert.match(formatMarkdown(withFile), /Bonus \(not scored\):\*\* trust-center\.json: Found at/);
  assert.match(formatTerminal(withFile, { color: false }), /Bonus \(not scored\): trust-center\.json: Found at/);
  assert.match(formatMarkdown(without), /trust-center\.json: Not found/);
});

test("HTML fallback pages are not treated as trust-center.json", async () => {
  reset();
  file = { type: "text/html", body: "<html><body>Home</body></html>" };
  const r = await run();
  assert.equal(r.trustCenterFile.found, false);
  assert.match(r.trustCenterFile.note, /HTML/);
});

test("invalid JSON and missing required members are reported", async () => {
  reset();
  file = { body: "{not json" };
  let r = await run();
  assert.equal(r.trustCenterFile.found, false);
  assert.match(formatMarkdown(r), /not valid JSON/);
  file = json({ trust_center_version: "0.1" });
  r = await run();
  assert.equal(r.trustCenterFile.found, false);
  assert.equal(r.trustCenterFile.problems.length, 2);
  assert.match(formatMarkdown(r), /missing required members/);
  assert.equal(checkTrustCenterFile("[]").valid, false);
});

test("expired trust-center.json is flagged", () => {
  const c = checkTrustCenterFile(JSON.stringify({ ...doc, expires: "2020-01-01T00:00:00Z" }));
  assert.equal(c.valid, true);
  assert.equal(c.expired, true);
});

test("trust-center.json detection respects robots.txt", async () => {
  reset();
  file = json(doc);
  robots = "User-agent: *\nDisallow: /.well-known/trust-center.json\n";
  const r = await run();
  assert.equal(r.trustCenterFile.found, false);
  assert.match(r.trustCenterFile.note, /robots/);
  assert.equal(requested.includes("/.well-known/trust-center.json"), false);
  const skipped = await detectTrustCenterFile({ get: async () => ({ ok: false, status: 451, robotsBlocked: true }) }, base);
  assert.equal(skipped.found, false);
  reset();
});
