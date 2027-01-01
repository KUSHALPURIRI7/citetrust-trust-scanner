// Crawler + scorer. Page discovery and signal rules follow the CiteTrust
// Global SaaS Trust Readiness Report 2027 crawler (fetch_saas.js, score_saas.js).
import { htmlToText, extractTitle, extractLinks, looksLikeBlockPage, looksLikeNotFound, isLoginUrl } from "./html.js";
import { robotsPolicy } from "./robots.js";
import { SIGNALS, PATTERNS } from "./signals.js";
import { detectTrustCenterFile } from "./trust-center-file.js";

export const VERSION = "0.2.0";
export const USER_AGENT = "CiteTrustTrustScanner/0.2 (+https://github.com/KUSHALPURIRI7/citetrust-trust-scanner)";
const UA_TOKEN = "citetrusttrustscanner";

const PRIVACY_PATHS = ["/privacy", "/privacy-policy", "/legal/privacy-policy", "/legal/privacy", "/en/privacy", "/en/legal/privacy-policy", "/policies/privacy-policy"];
const SECURITY_PATHS = ["/security", "/trust", "/trust-center", "/legal/security"];
const SUB_PATHS = ["/subprocessors", "/legal/subprocessors", "/legal/sub-processors", "/privacy/subprocessors", "/trust/subprocessors"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function normalizeDomain(input) {
  let s = String(input || "").trim();
  if (!s) throw new Error("No domain given.");
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  let u;
  try { u = new URL(s); } catch { throw new Error("Invalid domain: " + input); }
  const host = u.hostname.toLowerCase();
  if (!host || (!host.includes(".") && host !== "localhost")) throw new Error("Invalid domain: " + input);
  if (!/^[a-z0-9.-]+$/.test(host)) throw new Error("Invalid domain: " + input);
  return { host, origin: u.protocol + "//" + u.host };
}

function registrable(host) {
  const p = host.replace(/^www\./, "").split(".");
  if (p.length <= 2) return p.join(".");
  const sld = ["co", "com", "org", "net", "ac", "gov", "edu"];
  if (sld.includes(p[p.length - 2]) && p[p.length - 1].length === 2) return p.slice(-3).join(".");
  return p.slice(-2).join(".");
}

class Fetcher {
  constructor({ delayMs = 500, timeoutMs = 12000, maxBytes = 1_500_000 } = {}) {
    this.delayMs = delayMs;
    this.timeoutMs = timeoutMs;
    this.maxBytes = maxBytes;
    this.last = new Map();
    this.robots = new Map();
    this.log = [];
    this.count = 0;
  }

  async loadRobots(origin) {
    if (this.robots.has(origin)) return this.robots.get(origin);
    const r = await this.raw(origin + "/robots.txt");
    let policy = robotsPolicy("");
    if (r.ok && r.body && !(r.contentType || "").includes("text/html") && !/<html/i.test(r.body.slice(0, 500))) {
      policy = robotsPolicy(r.body, UA_TOKEN);
    }
    this.robots.set(origin, policy);
    return policy;
  }

  async raw(url, redirects = 0) {
    let host;
    try { host = new URL(url).host; } catch { return { ok: false, status: 0, url, error: "bad url" }; }
    const policy = this.robots.get(new URL(url).origin);
    const delay = Math.max(this.delayMs, policy && policy.crawlDelay ? Math.min(policy.crawlDelay, 10) * 1000 : 0);
    const last = this.last.get(host) || 0;
    const wait = delay - (Date.now() - last);
    if (wait > 0) await sleep(wait);
    this.last.set(host, Date.now());
    this.count++;
    try {
      const res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9" },
      });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const loc = res.headers.get("location");
        if (loc && redirects < 6) {
          const next = new URL(loc, url).href;
          this.log.push({ url, status: res.status, redirect: next });
          // Respect robots.txt on the redirect target's host too.
          const nu = new URL(next);
          if (nu.protocol === "http:" || nu.protocol === "https:") {
            const pol = await this.loadRobots(nu.origin);
            if (!pol.isAllowed(nu.pathname)) {
              this.log.push({ url: next, skipped: "robots.txt" });
              return { ok: false, status: 451, url: next, robotsBlocked: true };
            }
            return this.raw(next, redirects + 1);
          }
        }
        return { ok: false, status: res.status, url };
      }
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      const buf = await res.arrayBuffer();
      const body = new TextDecoder("utf-8").decode(buf.slice(0, this.maxBytes));
      this.log.push({ url, status: res.status });
      return { ok: res.ok, status: res.status, url, body, contentType: ct };
    } catch (e) {
      this.log.push({ url, status: 0, error: e.name === "TimeoutError" ? "timeout" : e.message });
      return { ok: false, status: 0, url, error: e.message };
    }
  }

  // GET a page, honouring robots.txt for its origin.
  async get(url) {
    let u;
    try { u = new URL(url); } catch { return { ok: false, status: 0, url }; }
    const pol = await this.loadRobots(u.origin);
    if (!pol.isAllowed(u.pathname)) {
      this.log.push({ url, skipped: "robots.txt" });
      return { ok: false, status: 451, url, robotsBlocked: true };
    }
    const r = await this.raw(url);
    if (!r.ok) return { ...r, text: "", title: "" };
    const isHtml = (r.contentType || "").includes("html") || /<html/i.test(r.body.slice(0, 1000));
    return { ...r, isHtml, text: isHtml ? htmlToText(r.body) : r.body, title: isHtml ? extractTitle(r.body) : "" };
  }
}

function usable(r) {
  return r.ok && !looksLikeBlockPage(r.text, r.body) && !looksLikeNotFound(r.title, r.text) && !isLoginUrl(r.url);
}

export async function scan(input, options = {}) {
  const { host, origin: givenOrigin } = normalizeDomain(input);
  const f = new Fetcher(options);
  const notes = [];
  const bare = host.replace(/^www\./, "");
  const reg = registrable(bare);

  // Homepage (try the given origin, then https bare, then https www, then http).
  const homeCandidates = [...new Set([givenOrigin + "/", "https://" + bare + "/", "https://www." + bare + "/", "http://" + bare + "/"])];
  let home = null;
  for (const c of homeCandidates) {
    const r = await f.get(c);
    if (r.robotsBlocked) { notes.push("robots.txt disallows the homepage at " + c); continue; }
    if (r.ok && r.body) { home = r; break; }
  }
  if (!home) {
    return {
      tool: "citetrust-trust-scanner", version: VERSION, domain: bare, reachable: false,
      error: "Could not load the homepage (unreachable, blocked, or disallowed by robots.txt).",
      score: 0, maxScore: 12,
      signals: SIGNALS.map((s) => ({ id: s.id, label: s.label, pass: false, evidence: null, quote: null, fix: s.fix })),
      pagesChecked: [], notes, requests: f.count, scannedAt: new Date().toISOString(),
      trustCenterFile: { path: "/.well-known/trust-center.json", found: false, scored: false, note: "Not checked because the homepage could not be loaded." },
    };
  }
  const homeUrl = home.url;
  const base = new URL(homeUrl).origin;
  const homeLinks = extractLinks(home.body, homeUrl);
  const sameSite = (u) => { try { return registrable(new URL(u).hostname) === reg; } catch { return false; } };

  const pages = []; // {kind, url, text}
  const addPage = (kind, r) => { if (!pages.some((p) => p.url === r.url && p.kind === kind)) pages.push({ kind, url: r.url, text: r.text || "", body: r.body || "" }); };

  // Privacy policy
  let privacy = null;
  for (const p of PRIVACY_PATHS) {
    const r = await f.get(base + p);
    if (usable(r) && r.text.length >= 1500 && /privacy|personal data|personal information/i.test(r.text.slice(0, 4000))) { privacy = r; break; }
  }
  if (!privacy) {
    const link = homeLinks.find((l) => (/privacy/i.test(l.label) || /privacy/i.test(l.url)) && !/cookie/i.test(l.label) && sameSite(l.url));
    if (link) {
      const r = await f.get(link.url);
      if (usable(r) && r.text.length >= 1200) privacy = r;
    }
  }
  if (privacy) addPage("privacy", privacy);

  // Some sites use /privacy as a hub that links to the full privacy statement
  // (for example on a docs subdomain). Follow up to 2 such links.
  {
    const pool = homeLinks.concat(privacy ? extractLinks(privacy.body, privacy.url) : []);
    const cands = [];
    for (const l of pool) {
      if (!sameSite(l.url) || isLoginUrl(l.url)) continue;
      if (privacy && l.url.replace(/\/$/, "") === privacy.url.replace(/\/$/, "")) continue;
      if (/privacy (statement|policy|notice)|privacy-?(statement|policy|notice)/i.test(l.label + " " + l.url) && !/cookie/i.test(l.label + " " + l.url)) {
        if (!cands.includes(l.url)) cands.push(l.url);
      }
    }
    let added = 0;
    for (const c of cands) {
      if (added >= 2) break;
      const r = await f.get(c);
      if (usable(r) && r.text.length >= 1500 && /privacy|personal data|personal information/i.test(r.text.slice(0, 4000))) {
        addPage("privacy", r);
        added++;
        if (!privacy) privacy = r;
      }
    }
  }

  // Trust center subdomain + security/trust pages
  let trustCenter = null;
  const trustSub = await f.get("https://trust." + bare + "/");
  if (trustSub.ok && isTrustCenterHtml(trustSub.url, trustSub.body, trustSub.text) && !looksLikeNotFound(trustSub.title, trustSub.text)) {
    trustCenter = trustSub;
    addPage("trust", trustSub);
  }
  let security = null;
  for (const p of SECURITY_PATHS) {
    const r = await f.get(base + p);
    if (usable(r) && r.url.replace(/\/$/, "") !== homeUrl.replace(/\/$/, "") && r.text.length >= 500 && /security|soc 2|iso 27001|compliance|encryption|trust/i.test(r.text.slice(0, 5000))) {
      security = r;
      addPage("security", r);
      break;
    }
  }
  if (!trustCenter && !security) {
    const link = homeLinks.find((l) => (/\b(security|trust center|trust)\b/i.test(l.label) || /\/(security|trust)/i.test(l.url)) && !/trustpilot/i.test(l.url));
    if (link) {
      const r = await f.get(link.url);
      if (usable(r) && isTrustCenterHtml(r.url, r.body, r.text)) {
        security = r;
        addPage("security", r);
      }
    }
  }

  // Subprocessors
  let subprocessors = null;
  for (const p of SUB_PATHS) {
    const r = await f.get(base + p);
    if (usable(r) && r.url.replace(/\/$/, "") !== homeUrl.replace(/\/$/, "") && r.text.length >= 400 && /sub-?processor|aws|amazon web services|google cloud|cloudflare|stripe|datadog|snowflake/i.test(r.text.slice(0, 6000))) {
      subprocessors = r;
      break;
    }
  }
  if (!subprocessors) {
    const pool = [privacy, security, trustCenter].filter(Boolean).flatMap((r) => extractLinks(r.body, r.url)).concat(homeLinks);
    const link = pool.find((l) => /sub-?processor/i.test(l.label) || /sub-?processor/i.test(l.url));
    if (link) {
      const r = await f.get(link.url);
      if (usable(r) && r.text.length >= 300) subprocessors = r;
    }
  }
  if (subprocessors) addPage("subprocessors", subprocessors);

  // security.txt (RFC 9116)
  let securityTxt = null;
  for (const p of ["/.well-known/security.txt", "/security.txt"]) {
    const r = await f.get(base + p);
    if (r.ok && r.body && !(r.contentType || "").includes("text/html") && !/<html/i.test(r.body.slice(0, 500)) && /^\s*contact:/im.test(r.body)) {
      securityTxt = { url: r.url, text: r.body.slice(0, 4000) };
      break;
    }
  }

  // Extra public pages that often carry DPA, subprocessors or AI statements.
  const extraPool = homeLinks.concat([privacy, security, trustCenter].filter(Boolean).flatMap((r) => extractLinks(r.body, r.url)));
  const seen = new Set(pages.map((p) => p.url));
  let extras = 0;
  for (const l of extraPool) {
    if (extras >= 3) break;
    if (!sameSite(l.url) && !/citetrust/i.test(l.url)) continue;
    if (!/\b(dpa|data processing)|legal|terms|ai[- ]?(policy|principles|terms)|responsible[- ]ai/i.test(l.label + " " + l.url)) continue;
    if (/privacy|cookie/i.test(l.url) && !/dpa|data-processing/i.test(l.url)) continue;
    if (/\.(pdf|zip|png|jpg)$/i.test(l.url) || seen.has(l.url) || isLoginUrl(l.url)) continue;
    seen.add(l.url);
    const r = await f.get(l.url);
    if (usable(r) && r.text.length >= 400) { addPage("legal", r); extras++; }
  }

  // ---- scoring ----
  const corpus = pages.map((p) => ({ url: p.url, text: p.text.toLowerCase() }));
  if (securityTxt) corpus.push({ url: securityTxt.url, text: securityTxt.text.toLowerCase() });
  const find = (re) => {
    for (const p of corpus) {
      const m = p.text.match(re);
      if (m) {
        const start = Math.max(0, m.index - 60);
        return { url: p.url, quote: p.text.slice(start, m.index + m[0].length + 80).replace(/\s+/g, " ").trim() };
      }
    }
    return null;
  };

  const results = {};
  const hasTrustOrSec = Boolean(trustCenter || security);
  results.trust_center_or_security_page = hasTrustOrSec ? { url: (trustCenter || security).url, quote: (trustCenter || security).title || null } : null;
  for (const id of ["soc2_claim", "iso27001_claim", "dpa_available", "gdpr_mention", "ccpa_cpra_mention", "ai_data_disclosure", "data_retention_stated", "breach_notification", "data_residency_stated"]) {
    results[id] = find(PATTERNS[id]);
  }
  results.subprocessor_list = subprocessors ? { url: subprocessors.url, quote: subprocessors.title || null } : find(PATTERNS.subprocessor_text);
  const secContact = find(PATTERNS.security_contact_text);
  results.security_contact_or_vdp = securityTxt ? { url: securityTxt.url, quote: (securityTxt.text.match(/^\s*contact:.*$/im) || [""])[0].trim() } : secContact;

  const signals = SIGNALS.map((s) => {
    const ev = results[s.id];
    return { id: s.id, label: s.label, pass: Boolean(ev), evidence: ev ? ev.url : null, quote: ev && ev.quote ? ev.quote.slice(0, 220) : null, fix: s.fix };
  });
  const score = signals.filter((s) => s.pass).length;
  const robotsSkipped = f.log.filter((l) => l.skipped === "robots.txt").map((l) => l.url);
  if (robotsSkipped.length) notes.push("Skipped " + robotsSkipped.length + " URL(s) disallowed by robots.txt.");
  if (!privacy) notes.push("No privacy policy page was found; text signals were checked on the pages that were reachable.");

  // Bonus signal, reported separately and NOT counted in the 12-point score.
  const trustCenterFile = await detectTrustCenterFile(f, base);

  return {
    tool: "citetrust-trust-scanner",
    version: VERSION,
    domain: bare,
    reachable: true,
    trustCenterFile,
    homeUrl,
    score,
    maxScore: 12,
    signals,
    pages: {
      privacy: privacy ? privacy.url : null,
      security: security ? security.url : null,
      trustCenter: trustCenter ? trustCenter.url : null,
      subprocessors: subprocessors ? subprocessors.url : null,
      securityTxt: securityTxt ? securityTxt.url : null,
    },
    pagesChecked: [...new Set(pages.map((p) => p.url).concat(securityTxt ? [securityTxt.url] : []))],
    robotsSkipped,
    notes,
    requests: f.count,
    scannedAt: new Date().toISOString(),
    disclaimer: "Automated check of public web pages only. Not a security audit, certification or legal opinion.",
  };
}

function isTrustCenterHtml(url, html, text) {
  const lowerUrl = (url || "").toLowerCase();
  const lowerHtml = (html || "").toLowerCase();
  const lowerText = (text || "").toLowerCase();
  const trustHost = /trust\.|security\.|vanta\.com|drata\.com|safebase\.io|whistic\.com|secureframe\.com|conveyor\.com|hypercomply\.com|trustpage\.com|sprinto\.com|citetrust/.test(lowerUrl);
  const trustMarkers = /trust center|trust centre|trust portal|security & compliance|security and compliance|soc 2|iso 27001|vanta|drata|safebase|secureframe|whistic|conveyor/.test(lowerHtml + " " + lowerText);
  if (looksLikeBlockPage(text, html)) return false;
  if (trustHost) return true;
  if (trustMarkers && (text || "").length > 350) return true;
  return false;
}
