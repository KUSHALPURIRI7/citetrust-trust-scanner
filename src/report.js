import { VERSION } from "./scanner.js";
import { trustCenterFileLine } from "./trust-center-file.js";

export const CTA = "Gaps found? CiteTrust drafts your security-questionnaire answers from your own policies and gives you a public trust page: https://citetrust-app.cloud.run";

export function makeColors(enabled) {
  const wrap = (code) => (s) => (enabled ? "\x1b[" + code + "m" + s + "\x1b[0m" : String(s));
  return { bold: wrap("1"), dim: wrap("2"), green: wrap("32"), red: wrap("31"), yellow: wrap("33"), cyan: wrap("36"), magenta: wrap("35") };
}

export function grade(score) {
  if (score >= 11) return "Excellent";
  if (score >= 9) return "Strong";
  if (score >= 6) return "Moderate";
  if (score >= 3) return "Weak";
  return "Very weak";
}

function bar(score, width = 24) {
  const filled = Math.round((score / 12) * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

export function formatTerminal(r, { color = true } = {}) {
  const c = makeColors(color);
  const out = [];
  out.push("");
  out.push(c.bold(c.cyan("  CiteTrust Trust Scanner")) + c.dim("  v" + VERSION));
  out.push(c.dim("  Public trust-readiness signals for ") + c.bold(r.domain));
  out.push("");
  if (!r.reachable) {
    out.push("  " + c.red("✖ ") + r.error);
    out.push("");
    return out.join("\n");
  }
  for (const s of r.signals) {
    const mark = s.pass ? c.green("✔ PASS") : c.red("✘ GAP ");
    out.push("  " + mark + "  " + (s.pass ? s.label : c.bold(s.label)));
    if (s.pass && s.evidence) out.push("          " + c.dim(s.evidence));
    if (!s.pass) out.push("          " + c.yellow("Fix: ") + c.dim(s.fix));
  }
  out.push("");
  const scoreColor = r.score >= 9 ? c.green : r.score >= 6 ? c.yellow : c.red;
  out.push("  " + c.bold("Score: ") + scoreColor(c.bold(r.score + "/" + r.maxScore)) + "  " + scoreColor(bar(r.score)) + "  " + grade(r.score));
  if (r.trustCenterFile) out.push("  " + c.bold("Bonus (not scored): ") + "trust-center.json: " + trustCenterFileLine(r.trustCenterFile));
  for (const n of r.notes || []) out.push("  " + c.dim("Note: " + n));
  out.push("  " + c.dim(r.disclaimer));
  out.push("  " + c.magenta(CTA));
  out.push("");
  return out.join("\n");
}

export function badgeMarkdown(r) {
  const color = r.score >= 9 ? "brightgreen" : r.score >= 6 ? "yellow" : "red";
  const label = encodeURIComponent("trust score");
  return "![CiteTrust trust score](https://img.shields.io/badge/" + label + "-" + r.score + "%2F" + r.maxScore + "-" + color + ")";
}

export function formatMarkdown(r, { badge = true } = {}) {
  const out = [];
  out.push("## CiteTrust Trust Scanner: " + r.domain);
  out.push("");
  if (!r.reachable) {
    out.push("**Could not scan:** " + r.error);
    out.push("");
    out.push(CTA);
    return out.join("\n") + "\n";
  }
  if (badge) { out.push(badgeMarkdown(r)); out.push(""); }
  out.push("**Score: " + r.score + "/" + r.maxScore + "** (" + grade(r.score) + ")");
  out.push("");
  out.push("| | Signal | Evidence |");
  out.push("|---|---|---|");
  for (const s of r.signals) {
    out.push("| " + (s.pass ? "✅" : "❌") + " | " + s.label + " | " + (s.pass && s.evidence ? "[link](" + s.evidence + ")" : "Gap: " + s.fix) + " |");
  }
  out.push("");
  if (r.trustCenterFile) { out.push("**Bonus (not scored):** trust-center.json: " + trustCenterFileLine(r.trustCenterFile)); out.push(""); }
  if (r.pagesChecked.length) out.push("Pages checked: " + r.pagesChecked.map((u) => "<" + u + ">").join(", "));
  for (const n of r.notes || []) out.push("- Note: " + n);
  out.push("");
  out.push("_" + r.disclaimer + " Scanned " + r.scannedAt + "._");
  out.push("");
  out.push(CTA);
  return out.join("\n") + "\n";
}
