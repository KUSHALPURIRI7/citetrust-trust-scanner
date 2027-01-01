// robots.txt parser (RFC 9309 style: groups, wildcards * and end anchor $, longest match wins, Allow wins ties).

export function parseRobots(txt) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const rawLine of String(txt || "").split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;
    const m = line.match(/^([^:]+):\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase().trim();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [], crawlDelay: null };
        groups.push(current);
      }
      current.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "disallow" || key === "allow") {
      if (val) current.rules.push({ allow: key === "allow", pattern: val });
    } else if (key === "crawl-delay") {
      const n = parseFloat(val);
      if (Number.isFinite(n) && n >= 0) current.crawlDelay = n;
    }
  }
  return groups;
}

function selectGroups(groups, uaToken) {
  const token = uaToken.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && token.includes(a)));
  if (specific.length) return specific;
  return groups.filter((g) => g.agents.includes("*"));
}

function patternToRegex(pattern) {
  let p = pattern;
  let anchored = false;
  if (p.endsWith("$")) { anchored = true; p = p.slice(0, -1); }
  const body = p.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp("^" + body + (anchored ? "$" : ""));
}

export function robotsPolicy(txt, uaToken = "citetrusttrustscanner") {
  const groups = parseRobots(txt);
  const selected = selectGroups(groups, uaToken);
  const rules = selected.flatMap((g) => g.rules);
  const delays = selected.map((g) => g.crawlDelay).filter((d) => d !== null);
  const crawlDelay = delays.length ? Math.max(...delays) : null;
  return {
    crawlDelay,
    isAllowed(pathname) {
      let best = null;
      for (const r of rules) {
        let re;
        try { re = patternToRegex(r.pattern); } catch { continue; }
        if (!re.test(pathname)) continue;
        const len = r.pattern.length;
        if (!best || len > best.len || (len === best.len && r.allow)) best = { len, allow: r.allow };
      }
      return best ? best.allow : true;
    },
  };
}
