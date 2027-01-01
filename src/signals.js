// The 12 public trust signals, matching the scoring logic of the
// CiteTrust Global SaaS Trust Readiness Report 2027 crawler
// (heuristicScore in score_saas.js).

export const SIGNALS = [
  {
    id: "trust_center_or_security_page",
    label: "Trust center or security page",
    description: "A live public trust center, or a dedicated /security or /trust page.",
    fix: "Publish a public security or trust page (for example /security or trust.example.com) that summarises your security program, certifications and documents.",
  },
  {
    id: "soc2_claim",
    label: "SOC 2 claim",
    description: "Publicly states SOC 2 compliance, certification or an audit report (Type I or Type II).",
    fix: "If you have a SOC 2 report, say so on your security or trust page and explain how customers can request it. If you do not, do not claim it.",
  },
  {
    id: "iso27001_claim",
    label: "ISO/IEC 27001 claim",
    description: "Publicly states ISO/IEC 27001 certification or compliance.",
    fix: "If you hold ISO/IEC 27001 certification, state it on your security or trust page. If you do not, do not claim it.",
  },
  {
    id: "subprocessor_list",
    label: "Subprocessor list",
    description: "A live public subprocessors page, or text that publishes or links to a list of subprocessors.",
    fix: "Publish a public list of your subprocessors (vendors that process customer data), with their purpose and location, and link it from your privacy policy or trust page.",
  },
  {
    id: "dpa_available",
    label: "Data Processing Addendum (DPA)",
    description: "Mentions or offers a Data Processing Addendum or Data Processing Agreement.",
    fix: "Offer a Data Processing Addendum (DPA) and link to it from your legal, privacy or trust page.",
  },
  {
    id: "gdpr_mention",
    label: "GDPR mention",
    description: "Mentions GDPR, UK GDPR or the General Data Protection Regulation.",
    fix: "If you serve people in the EU or UK, explain in your privacy policy how you handle personal data under the GDPR, including legal bases and data-subject rights.",
  },
  {
    id: "ccpa_cpra_mention",
    label: "CCPA/CPRA mention",
    description: "Mentions CCPA, CPRA, the California Consumer Privacy Act or the California Privacy Rights Act.",
    fix: "If you serve California residents, add a CCPA/CPRA section to your privacy policy describing their rights and how to exercise them.",
  },
  {
    id: "ai_data_disclosure",
    label: "AI data-use disclosure",
    description: "Mentions the EU AI Act, or discloses how customer or user data is (or is not) used for AI/ML model training or AI features.",
    fix: "State clearly whether customer data is used to train AI or machine-learning models, and how customers can control that.",
  },
  {
    id: "data_retention_stated",
    label: "Data retention stated",
    description: "Explains how long personal or customer data is kept, or the criteria for retention and deletion.",
    fix: "Explain in your privacy policy how long you keep personal data, or the criteria you use to decide, and when it is deleted.",
  },
  {
    id: "breach_notification",
    label: "Breach-notification commitment",
    description: "Commits to notifying customers, users or regulators about a data breach or security incident.",
    fix: "Add a clear commitment to notify affected customers and, where required, regulators after a personal data breach, ideally with a timeframe.",
  },
  {
    id: "security_contact_or_vdp",
    label: "Security contact or vulnerability disclosure",
    description: "A valid /.well-known/security.txt (RFC 9116), a security contact such as security@, a vulnerability disclosure policy or a bug bounty.",
    fix: "Publish /.well-known/security.txt with a Contact field, and/or a vulnerability disclosure policy or security@ address.",
  },
  {
    id: "data_residency_stated",
    label: "Data residency stated",
    description: "States where data is hosted or stored (data residency, server or data-center locations, cloud regions).",
    fix: "State where customer data is hosted or stored (countries or cloud regions) on your privacy, security or subprocessors page.",
  },
];

export const PATTERNS = {
  soc2_claim: /\bsoc\s*2\b|\bsoc2\b|soc\s*ii\b/,
  iso27001_claim: /iso\s*\/?\s*iec\s*27001|iso\s*27001/,
  subprocessor_text: /sub-?processors?\s+(list|page|table|portal)|list of (our )?sub-?processors/,
  dpa_available: /data processing (addendum|agreement)|\bdpa\b/,
  gdpr_mention: /\bgdpr\b|general data protection regulation/,
  ccpa_cpra_mention: /\bccpa\b|\bcpra\b|california consumer privacy act|california privacy rights act/,
  ai_data_disclosure:
    /eu ai act|artificial intelligence act|(train|training).{0,60}(ai|artificial intelligence|machine learning|llm|foundation model)|(ai|machine learning).{0,60}(model|training|customer data)/,
  data_retention_stated: /(retain|retention).{0,120}(period|long as|years|months|days|delete|erasure|necessary)/,
  breach_notification:
    /(data breach|security breach|personal data breach|security incident).{0,140}(notif|inform|alert|report|hours|without undue delay)/,
  security_contact_text: /security@|vulnerability disclosure|bug bounty|hackerone|bugcrowd|responsible disclosure/,
  data_residency_stated:
    /(data residency|hosted (in|on)|servers (are )?located in|data centers? (in|located)|aws.{0,50}(us|eu|region)|eu.{0,30}data residency)/,
};
