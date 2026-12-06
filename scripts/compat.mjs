// Pure helpers for the Xenia Edge (Windows) compatibility tracker.
// No dependencies and no network access, so they can be tested locally.

export const REPORT_LABEL = "compat-report";
export const INVALID_LABEL = "invalid-report";
export const SENTINEL = "<!-- edge-compat-report -->";
export const ERROR_SENTINEL = "<!-- edge-compat-error -->";

// Labels the workflows own. Anything else on an issue is left alone.
export const MANAGED_PREFIXES = ["status:", "perf:", "type:", "gpu:"];

export const STATUSES = {
  playable: { label: "Playable", edge: "Playable", rank: 4,
    form: "Playable — can be finished, minor issues at most" },
  ingame: { label: "In-Game", edge: "Gameplay", rank: 3,
    form: "In-Game — reaches gameplay but has significant issues" },
  intro: { label: "Intro", edge: "Loads", rank: 2,
    form: "Intro — gets past loading, crashes before or during gameplay" },
  loads: { label: "Loads", edge: "Loads", rank: 1,
    form: "Loads — boots and shows menus but can't reach gameplay" },
  nothing: { label: "Doesn't boot", edge: "Unplayable", rank: 0,
    form: "Doesn't boot — doesn't start or crashes immediately" },
};

export const PERFS = {
  great: { label: "Great", form: "Great — at or near full speed" },
  ok: { label: "OK", form: "OK — playable with noticeable drops" },
  poor: { label: "Poor", form: "Poor — significant performance issues" },
  na: { label: "N/A", form: "N/A — doesn't reach gameplay" },
};

export const TYPES = {
  retail: { label: "Retail / Games on Demand", form: "Retail disc / Games on Demand" },
  xbla: { label: "XBLA", form: "Xbox Live Arcade (XBLA)" },
  xblig: { label: "XBLIG (XNA)", form: "Xbox Live Indie Game (XBLIG / XNA)" },
  "og-xbox": { label: "Original Xbox", form: "Original Xbox (via xefu)" },
  demo: { label: "Demo / other", form: "Demo / other" },
};

export const GPUS = {
  d3d12: { label: "D3D12", form: "D3D12" },
  vulkan: { label: "Vulkan", form: "Vulkan" },
};

export const CHANNELS = {
  release: { label: "Release", form: "Release (GitHub Releases)" },
  ci: { label: "CI build", form: "CI / nightly build" },
  "self-built": { label: "Self-built", form: "Self-built / fork / PR build" },
};

// Form field labels, shared with .github/ISSUE_TEMPLATE/compatibility_report.yml.
export const FIELDS = {
  name: "Game name",
  titleId: "Title ID",
  type: "Title type",
  status: "Status",
  perf: "Performance",
  version: "Xenia Edge version",
  channel: "Build channel",
  windows: "Windows version",
  cpu: "CPU",
  gpu: "GPU",
  backend: "GPU backend",
  settings: "Non-default settings",
  notes: "Notes",
  canary: "Canary issue",
  screenshots: "Screenshots",
};

const NO_RESPONSE = /^_no response_$/i;

/** Splits an issue-form body ("### Label\n\nvalue") into {label: value}. */
export function parseSections(body) {
  const sections = {};
  const text = String(body || "").replace(/\r\n/g, "\n");
  const re = /^###[ \t]+(.+?)[ \t]*\n([\s\S]*?)(?=^###[ \t]+|(?![\s\S]))/gm;
  let m;
  while ((m = re.exec(text))) {
    const value = m[2].replace(/<!--[\s\S]*?-->/g, "").trim();
    sections[m[1].trim()] = NO_RESPONSE.test(value) ? "" : value;
  }
  return sections;
}

/** Maps a form answer back to its key, by exact form text, label or key. */
function pick(map, answer) {
  const a = String(answer || "").trim().toLowerCase();
  if (!a) return null;
  for (const [key, v] of Object.entries(map)) {
    if (a === key || a === v.form.toLowerCase() || a === v.label.toLowerCase()) return key;
  }
  for (const [key, v] of Object.entries(map)) {
    // Tolerate an answer cut at the dash ("Playable") or a different dash.
    const head = v.form.split(/\s+[—–-]\s+/)[0].toLowerCase();
    if (a === head || a.startsWith(head + " ")) return key;
  }
  return null;
}

export function normalizeTitleId(raw) {
  const m = String(raw || "").trim().match(/^(?:0x)?([0-9a-f]{8})$/i);
  return m ? m[1].toUpperCase() : null;
}

/** Turns an issue body (form or bot comment) into a report, with any errors. */
export function parseReport(body) {
  const s = parseSections(body);
  const errors = [];
  const report = {
    title: (s[FIELDS.name] || "").split("\n")[0].trim().slice(0, 120),
    titleId: normalizeTitleId(s[FIELDS.titleId]),
    type: pick(TYPES, s[FIELDS.type]),
    status: pick(STATUSES, s[FIELDS.status]),
    perf: pick(PERFS, s[FIELDS.perf]),
    version: (s[FIELDS.version] || "").trim().slice(0, 200),
    channel: pick(CHANNELS, s[FIELDS.channel]),
    windows: (s[FIELDS.windows] || "").trim().slice(0, 80),
    cpu: (s[FIELDS.cpu] || "").trim().slice(0, 120),
    gpu: (s[FIELDS.gpu] || "").trim().slice(0, 120),
    backend: pick(GPUS, s[FIELDS.backend]),
    settings: stripFence(s[FIELDS.settings]).slice(0, 2000),
    notes: (s[FIELDS.notes] || "").trim().slice(0, 4000),
    canary: canaryUrl(s[FIELDS.canary]),
    screenshots: extractImageUrls(s[FIELDS.screenshots] || ""),
  };
  if (!report.title) errors.push(`**${FIELDS.name}** is required.`);
  if (!report.titleId) errors.push(`**${FIELDS.titleId}** must be 8 hexadecimal characters, e.g. \`4D5307E6\`.`);
  if (!report.type) errors.push(`**${FIELDS.type}** must be one of the listed options.`);
  if (!report.status) errors.push(`**${FIELDS.status}** must be one of the listed options.`);
  if (!report.perf) errors.push(`**${FIELDS.perf}** must be one of the listed options.`);
  if (!report.version) errors.push(`**${FIELDS.version}** is required.`);
  if (!report.channel) errors.push(`**${FIELDS.channel}** must be one of the listed options.`);
  if (!report.windows) errors.push(`**${FIELDS.windows}** is required.`);
  if (!report.gpu) errors.push(`**${FIELDS.gpu}** is required.`);
  if (!report.backend) errors.push(`**${FIELDS.backend}** must be D3D12 or Vulkan.`);
  if (!report.notes) errors.push(`**${FIELDS.notes}** is required.`);
  if ((report.status === "playable" || report.status === "ingame") && report.perf === "na") {
    errors.push(`**${FIELDS.perf}** can't be N/A for a game that reaches gameplay.`);
  }
  return { report, errors };
}

function stripFence(raw) {
  return String(raw || "").trim().replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/, "").trim();
}

function canaryUrl(raw) {
  const m = String(raw || "").match(/https:\/\/github\.com\/xenia-canary\/game-compatibility\/issues\/\d+/);
  return m ? m[0] : "";
}

export function extractImageUrls(text) {
  const urls = new Set();
  const re = /(?:!\[[^\]]*\]\((https:\/\/[^)\s]+)\)|<img[^>]+src="(https:\/\/[^"]+)")/g;
  let m;
  while ((m = re.exec(String(text || "")))) urls.add(m[1] || m[2]);
  return [...urls].filter((u) =>
    /^https:\/\/(github\.com\/user-attachments\/|user-images\.githubusercontent\.com\/|private-user-images\.githubusercontent\.com\/)/.test(u)
  ).slice(0, 10);
}

/** "4D5307E6 — Halo 3" from an issue title, or null. */
export function parseIssueTitle(title) {
  const m = String(title || "").match(/^\s*([0-9A-Fa-f]{8})\s*[—–:-]\s*(.+?)\s*$/);
  return m ? { titleId: m[1].toUpperCase(), title: m[2] } : null;
}

export function canonicalTitle(report) {
  return `${report.titleId} — ${report.title}`;
}

export function labelsFor(report) {
  return [
    REPORT_LABEL,
    `status:${report.status}`,
    `perf:${report.perf}`,
    `type:${report.type}`,
    `gpu:${report.backend}`,
  ];
}

/** Keeps unmanaged labels and replaces the managed ones. */
export function mergeLabels(current, wanted) {
  const keep = current.filter((l) =>
    l !== INVALID_LABEL && !MANAGED_PREFIXES.some((p) => l.startsWith(p)));
  return [...new Set([...keep, ...wanted])];
}

/** Renders a report as a bot comment the parser can read back. */
export function renderReportComment(report, { author, sourceIssue }) {
  const lines = [
    SENTINEL,
    `**New report** by @${author}${sourceIssue ? ` (from #${sourceIssue})` : ""}`,
    "",
  ];
  const row = (k, v) => { if (v) lines.push(`### ${k}`, "", v, ""); };
  row(FIELDS.name, report.title);
  row(FIELDS.titleId, report.titleId);
  row(FIELDS.type, TYPES[report.type].form);
  row(FIELDS.status, STATUSES[report.status].form);
  row(FIELDS.perf, PERFS[report.perf].form);
  row(FIELDS.version, report.version);
  row(FIELDS.channel, CHANNELS[report.channel].form);
  row(FIELDS.windows, report.windows);
  row(FIELDS.cpu, report.cpu);
  row(FIELDS.gpu, report.gpu);
  row(FIELDS.backend, GPUS[report.backend].form);
  row(FIELDS.settings, report.settings && "```toml\n" + report.settings + "\n```");
  row(FIELDS.notes, report.notes);
  row(FIELDS.canary, report.canary);
  if (report.screenshots.length) row(FIELDS.screenshots, report.screenshots.map((u) => `![screenshot](${u})`).join("\n"));
  return lines.join("\n").trimEnd() + "\n";
}

export function renderErrorComment(errors) {
  return [
    ERROR_SENTINEL,
    "⚠️ This report couldn't be processed:",
    "",
    ...errors.map((e) => `- ${e}`),
    "",
    "Edit the issue to fix it; it will be checked again automatically.",
  ].join("\n");
}

/** True for a comment the workflows wrote (only those count as reports). */
export function isBotReport(comment) {
  return comment?.user?.login === "github-actions[bot]" &&
    String(comment.body || "").startsWith(SENTINEL);
}

/**
 * Builds the site data and the Edge-format data from open report issues.
 * `issues`: [{number, title, html_url, created_at, updated_at, body,
 *             user:{login}, comments:[{body, created_at, user:{login}, html_url}]}]
 */
export function buildData(issues) {
  const games = new Map();
  for (const issue of [...issues].sort((a, b) => a.number - b.number)) {
    const parsedTitle = parseIssueTitle(issue.title);
    const sources = [{
      body: issue.body, date: issue.created_at, author: issue.user?.login, url: issue.html_url,
    }];
    for (const c of issue.comments || []) {
      if (isBotReport(c)) {
        const by = String(c.body).match(/by @([A-Za-z0-9-]+)/);
        sources.push({ body: c.body, date: c.created_at, author: by ? by[1] : "", url: c.html_url });
      }
    }
    const reports = [];
    for (const src of sources) {
      const { report, errors } = parseReport(src.body);
      if (errors.length) continue;
      reports.push({ ...report, date: src.date, author: src.author, url: src.url });
    }
    if (!reports.length) continue;
    const titleId = reports[0].titleId || parsedTitle?.titleId;
    if (!titleId || games.has(titleId)) continue; // lowest issue number wins
    reports.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const latest = reports[0];
    games.set(titleId, {
      titleId,
      title: parsedTitle?.title || latest.title,
      slug: titleId.toLowerCase(),
      type: latest.type,
      status: latest.status,
      perf: latest.perf,
      backend: latest.backend,
      backends: [...new Set(reports.map((r) => r.backend))],
      updatedAt: latest.date,
      issueNumber: issue.number,
      issueUrl: issue.html_url,
      canary: reports.find((r) => r.canary)?.canary || "",
      screenshots: [...new Set(reports.flatMap((r) => r.screenshots))].slice(0, 12),
      reports: reports.map((r) => ({
        date: r.date, author: r.author, url: r.url, status: r.status, perf: r.perf,
        version: r.version, channel: r.channel, windows: r.windows, cpu: r.cpu, gpu: r.gpu,
        backend: r.backend, settings: r.settings, notes: r.notes,
      })),
    });
  }
  const site = [...games.values()].sort((a, b) => a.title.localeCompare(b.title));
  // Same shape as xenia-canary/game-compatibility's compatibility_data.json,
  // so Xenia Edge can embed it with the code it already has.
  const edge = [...site]
    .sort((a, b) => b.issueNumber - a.issueNumber)
    .map((g) => ({
      issue: g.issueNumber,
      id: g.titleId,
      title: g.title,
      updated: g.updatedAt,
      state: STATUSES[g.status].edge,
      labels: { state: [`status:${g.status}`], others: [`type:${g.type}`, `perf:${g.perf}`, ...g.backends.map((b) => `gpu:${b}`)] },
      url: g.issueUrl,
    }));
  return { site, edge };
}
