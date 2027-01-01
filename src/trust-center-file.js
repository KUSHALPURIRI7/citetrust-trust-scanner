// Bonus signal (not part of the 12-point score): does the site publish a
// trust-center.json file (draft open standard v0.1)?
// Spec: https://kushalpuriri7.github.io/trust-center-json-spec/

export const TRUST_CENTER_FILE_PATH = "/.well-known/trust-center.json";
export const TRUST_CENTER_FILE_SPEC = "https://kushalpuriri7.github.io/trust-center-json-spec/";

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// Light structural check of the required members of draft v0.1.
export function checkTrustCenterFile(text) {
  let doc;
  try { doc = JSON.parse(text); } catch { return { validJson: false, valid: false, problems: ["The file is not valid JSON."] }; }
  const problems = [];
  if (!isObj(doc)) return { validJson: true, valid: false, problems: ["The file is not a JSON object."] };
  if (typeof doc.trust_center_version !== "string" || !/^\d+\.\d+$/.test(doc.trust_center_version)) problems.push("trust_center_version is missing or not like \"0.1\".");
  if (!isObj(doc.organization) || typeof doc.organization.name !== "string" || !doc.organization.name) problems.push("organization.name is missing.");
  if (typeof doc.last_updated !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(doc.last_updated)) problems.push("last_updated is missing or not YYYY-MM-DD.");
  const expired = typeof doc.expires === "string" && !Number.isNaN(Date.parse(doc.expires)) && Date.parse(doc.expires) < Date.now();
  return {
    validJson: true,
    valid: problems.length === 0,
    problems,
    version: typeof doc.trust_center_version === "string" ? doc.trust_center_version : null,
    organization: isObj(doc.organization) && typeof doc.organization.name === "string" ? doc.organization.name : null,
    certifications: Array.isArray(doc.certifications) ? doc.certifications.length : null,
    expires: typeof doc.expires === "string" ? doc.expires : null,
    expired,
  };
}

// fetcher.get honours robots.txt. Returns a separate object; never affects the score.
export async function detectTrustCenterFile(fetcher, base) {
  const url = base + TRUST_CENTER_FILE_PATH;
  const r = await fetcher.get(url);
  const base_ = { path: TRUST_CENTER_FILE_PATH, spec: TRUST_CENTER_FILE_SPEC, scored: false };
  if (r.robotsBlocked) return { ...base_, found: false, url, status: r.status, note: "Skipped: disallowed by robots.txt." };
  if (!r.ok || !r.body) return { ...base_, found: false, url, status: r.status || 0 };
  const body = r.body.trim();
  if ((r.contentType || "").includes("text/html") || /^\s*</.test(body)) return { ...base_, found: false, url, status: r.status, note: "The URL returned an HTML page, not a JSON file." };
  const check = checkTrustCenterFile(body);
  return { ...base_, found: check.validJson && check.valid, url: r.url || url, status: r.status, ...check };
}

export function trustCenterFileLine(info) {
  if (!info) return "";
  if (info.found) {
    const bits = [];
    if (info.organization) bits.push("organization: " + info.organization);
    if (info.certifications !== null && info.certifications !== undefined) bits.push(info.certifications + " certification(s) listed");
    if (info.expired) bits.push("expires date has passed");
    return "Found at " + info.url + (bits.length ? " (" + bits.join(", ") + ")" : "");
  }
  if (info.validJson === true && info.valid === false) return "A file exists at " + info.url + " but is missing required members: " + info.problems.join(" ");
  if (info.validJson === false) return "A file exists at " + info.url + " but is not valid JSON.";
  return "Not found. Publishing " + TRUST_CENTER_FILE_PATH + " is optional (draft standard: " + TRUST_CENTER_FILE_SPEC + ")." + (info.note ? " " + info.note : "");
}
