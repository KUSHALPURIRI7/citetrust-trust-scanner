# CiteTrust Trust Scanner

> CiteTrust is a B2B app that drafts security-questionnaire answers from a company's own policies, with a citation behind every answer, and offers a public trust page. https://citetrust-app.cloud.run

**Score any company's public trust-readiness signals out of 12, from the command line or in CI.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
![Node](https://img.shields.io/badge/node-%3E%3D18.17-brightgreen)

CiteTrust Trust Scanner reads a company's **public** web pages (homepage, privacy policy, security or trust page, subprocessors page and `/.well-known/security.txt`) and checks them against the same **12 public trust signals** used in the [Global SaaS Trust Readiness Report 2027](https://kushalpuriri7.github.io/global-saas-trust-report-2027/). For every signal it shows pass or gap, the evidence URL, and a fix tip for each gap.

Built by [Kushal Puri](https://github.com/KUSHALPURIRI7), founder of [CiteTrust](https://citetrust-app.cloud.run).

## Demo

Real output from v0.1.0 of `citetrust-trust-scanner github.com`, run on 1 Jan 2027 (colours omitted):

```text

  CiteTrust Trust Scanner  v0.1.0
  Public trust-readiness signals for github.com

  ✔ PASS  Trust center or security page
          https://github.com/security
  ✔ PASS  SOC 2 claim
          https://github.com/security
  ✘ GAP   ISO/IEC 27001 claim
          Fix: If you hold ISO/IEC 27001 certification, state it on your security or trust page. If you do not, do not claim it.
  ✔ PASS  Subprocessor list
          https://docs.github.com/en/site-policy/privacy-policies/github-subprocessors
  ✔ PASS  Data Processing Addendum (DPA)
          https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement
  ✔ PASS  GDPR mention
          https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement
  ✘ GAP   CCPA/CPRA mention
          Fix: If you serve California residents, add a CCPA/CPRA section to your privacy policy describing their rights and how to exercise them.
  ✔ PASS  AI data-use disclosure
          https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement
  ✔ PASS  Data retention stated
          https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement
  ✘ GAP   Breach-notification commitment
          Fix: Add a clear commitment to notify affected customers and, where required, regulators after a personal data breach, ideally with a timeframe.
  ✔ PASS  Security contact or vulnerability disclosure
          https://github.com/.well-known/security.txt
  ✔ PASS  Data residency stated
          https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement

  Score: 9/12  ██████████████████░░░░░░  Strong
  Automated check of public web pages only. Not a security audit, certification or legal opinion.
  Gaps found? CiteTrust drafts your security-questionnaire answers from your own policies and gives you a public trust page: https://citetrust-app.cloud.run
```

A gap means the scanner did not find that statement on the public pages it checked. It does not mean the company lacks the underlying practice. For example, a company can hold ISO/IEC 27001 and simply not name it on the pages scanned.

## Install and run

Requires Node.js 18.17 or newer. The package is not on the npm registry yet, so run it straight from GitHub:

```bash
npx github:KUSHALPURIRI7/citetrust-trust-scanner github.com
```

Or clone it:

```bash
git clone https://github.com/KUSHALPURIRI7/citetrust-trust-scanner.git
cd citetrust-trust-scanner
node bin/citetrust-trust-scanner.js example.com
```

Once published to npm, the same CLI will run as `npx citetrust-trust-scanner example.com`.

### Options

| Option | What it does |
|---|---|
| `--json` | Print the full result as JSON (score, signals, evidence URLs, quotes, pages checked) |
| `--markdown` | Print a Markdown report with a shields.io score badge |
| `--min-score N` | Exit with code 1 if the score is below N (0-12), for CI |
| `--delay MS` | Minimum delay between requests to the same host (default 500) |
| `--timeout MS` | Per-request timeout (default 12000) |
| `--no-color` | Turn off colours (`NO_COLOR` is respected too) |
| `-h, --help` | Show help |
| `-v, --version` | Show version |

Exit codes: `0` success, `1` score below `--min-score`, `2` bad usage, `3` site unreachable or disallowed by robots.txt.

```bash
npx github:KUSHALPURIRI7/citetrust-trust-scanner example.com --json
npx github:KUSHALPURIRI7/citetrust-trust-scanner example.com --markdown > trust-report.md
npx github:KUSHALPURIRI7/citetrust-trust-scanner example.com --min-score 8
```

## GitHub Action

Add a trust score check to any repository. The Action writes a score badge and a per-signal Markdown table to the job summary, and can fail the job when the score drops below a threshold.

```yaml
name: Trust score
on:
  workflow_dispatch:
  schedule:
    - cron: "0 6 * * 1"

permissions:
  contents: read

jobs:
  trust-score:
    runs-on: ubuntu-latest
    steps:
      - uses: KUSHALPURIRI7/citetrust-trust-scanner@v0.2.0
        with:
          domain: example.com
          min-score: 8
```

| Input | Required | Default | Description |
|---|---|---|---|
| `domain` | yes | | Domain to scan, for example `example.com` |
| `min-score` | no | `0` | Fail the step if the score is below this value (0-12) |

| Output | Description |
|---|---|
| `score` | Trust score out of 12 |
| `max-score` | Maximum score (12) |

## The 12 signals

These match the heuristic scoring rules of the Global SaaS Trust Readiness Report 2027.

| # | Signal | Counts as present when |
|---|---|---|
| 1 | Trust center or security page | A live public trust center (for example `trust.example.com`) or a dedicated `/security` or `/trust` page exists |
| 2 | SOC 2 claim | The text claims SOC 2 compliance, certification or an audit report |
| 3 | ISO/IEC 27001 claim | The text claims ISO/IEC 27001 certification or compliance |
| 4 | Subprocessor list | A public subprocessors page exists, or the text publishes or links a list of subprocessors |
| 5 | Data Processing Addendum (DPA) | A Data Processing Addendum or Agreement is mentioned or offered |
| 6 | GDPR mention | GDPR or the General Data Protection Regulation is mentioned |
| 7 | CCPA/CPRA mention | CCPA, CPRA or the California privacy acts are mentioned |
| 8 | AI data-use disclosure | The EU AI Act is mentioned, or the text discloses how data is or is not used for AI/ML training |
| 9 | Data retention stated | The text explains how long data is kept or the criteria for retention and deletion |
| 10 | Breach-notification commitment | The text commits to notifying customers, users or regulators of a breach or security incident |
| 11 | Security contact or vulnerability disclosure | A valid `/.well-known/security.txt`, a `security@` contact, a vulnerability disclosure policy or a bug bounty exists |
| 12 | Data residency stated | The text states where data is hosted or stored |

The score is the number of signals present, from 0 to 12.

### Bonus: trust-center.json (not scored)

Since v0.2.0, the scanner also checks `/.well-known/trust-center.json`, the draft open standard for machine-readable trust center information ([specification](https://kushalpuriri7.github.io/trust-center-json-spec/)). It reports whether the file exists and has the required members, in the terminal, Markdown and JSON output (`trustCenterFile`). This bonus check does not change the 12-point score.

## Privacy and ethics

- **Public pages only.** The scanner sends plain GET requests to public pages. It never logs in, never submits forms, and never tries to get past access controls or bot checks.
- **robots.txt is respected.** Before fetching any URL it reads that host's robots.txt and skips disallowed paths, including after redirects. `Crawl-delay` is honoured.
- **Rate limited.** Requests to the same host are spaced out (500 ms by default), with a clear User-Agent: `CiteTrustTrustScanner/0.2 (+https://github.com/KUSHALPURIRI7/citetrust-trust-scanner)`.
- **No data collection.** Results are printed to your terminal or job summary only. Nothing is sent to CiteTrust or anyone else.
- **Not an audit.** This is an automated, point-in-time keyword and page check of public pages. It is not a security audit, certification or legal opinion. Please do not use it to shame individual companies; use it to find and fix gaps on sites you own or are responsible for.

## Development

```bash
npm test
```

Tests run against local fixture sites only, never live websites.

## License

[MIT](./LICENSE) © 2027 Kushal Puri

---

Gaps found? CiteTrust drafts your security-questionnaire answers from your own policies and gives you a public trust page: https://citetrust-app.cloud.run
