// HTML helpers, adapted from the Global SaaS Trust Readiness Report crawler.

const ENTITIES = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: "-", mdash: "-", hellip: "...",
};

export function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, name) => (name.toLowerCase() in ENTITIES ? ENTITIES[name.toLowerCase()] : m));
}

function safeChar(code) {
  try { return String.fromCodePoint(code); } catch { return " "; }
}

export function htmlToText(html) {
  if (!html) return "";
  let s = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|p|div|li|tr|h[1-6]|section|article|td|th)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  s = decodeEntities(s)
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return s;
}

export function extractTitle(html) {
  const m = (html || "").match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? htmlToText(m[1]).slice(0, 160) : "";
}

export function extractLinks(html, baseUrl) {
  const links = [];
  const re = /<a\s+[^>]*?href\s*=\s*(?:"([^"#]*)"|'([^'#]*)'|([^\s"'#>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html || "")) !== null) {
    const href = decodeEntities(m[1] ?? m[2] ?? m[3] ?? "").trim();
    if (!href || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
    try {
      const u = new URL(href, baseUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") continue;
      u.hash = "";
      links.push({ url: u.href, label: htmlToText(m[4]).toLowerCase() });
    } catch {}
  }
  return links;
}

export function looksLikeBlockPage(text, html) {
  const t = (text || "").toLowerCase();
  if (
    t.length < 400 &&
    (/just a moment|cloudflare|access denied|attention required|verify you are human|enable javascript and cookies|captcha/i.test(t) ||
      /cf-browser-verification/i.test(html || ""))
  ) {
    return true;
  }
  return false;
}

export function looksLikeNotFound(title, text) {
  if (/\b404\b|not found|page not found|page doesn.t exist|page does not exist/i.test(title || "")) return true;
  if ((text || "").length < 600 && /\b404\b|page not found|page (doesn.t|does not) exist/i.test(text || "")) return true;
  return false;
}

export function isLoginUrl(url) {
  try {
    const p = new URL(url).pathname.toLowerCase();
    return /\/(login|log-in|signin|sign-in|sign_in|auth|sso|session)(\/|$)/.test(p);
  } catch {
    return false;
  }
}
