// Xenia Edge compatibility list. Plain DOM, no build step.
// All text from reports goes in with textContent, never innerHTML.

const STATUSES = [
  { key: "playable", label: "Playable", lit: 4, help: "Can be finished, minor issues at most" },
  { key: "ingame", label: "In-Game", lit: 3, help: "Reaches gameplay with significant issues" },
  { key: "intro", label: "Intro", lit: 2, help: "Crashes before or during gameplay" },
  { key: "loads", label: "Loads", lit: 1, help: "Menus, but no gameplay" },
  { key: "nothing", label: "Doesn't boot", lit: 0, help: "Doesn't start or crashes at once" },
];
const STATUS = Object.fromEntries(STATUSES.map((s, i) => [s.key, { ...s, order: i }]));
const TYPES = { retail: "Retail", xbla: "XBLA", xblig: "XBLIG (XNA)", "og-xbox": "Original Xbox", demo: "Demo / other" };
const GPUS = { d3d12: "D3D12", vulkan: "Vulkan" };
const PERFS = { great: "Great speed", ok: "OK speed", poor: "Poor speed", na: "" };
const CHANNELS = { release: "Release", ci: "CI build", "self-built": "Self-built" };

const $ = (sel) => document.querySelector(sel);
const NS = "http://www.w3.org/2000/svg";
const state = { q: "", status: null, types: new Set(), gpus: new Set(), sort: "title", games: [], repo: "" };

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("aria-") || k === "role" || k === "type") node.setAttribute(k, v);
    else node[k] = v;
  }
  for (const c of children) if (c != null) node.append(c);
  return node;
}

/* Rings ------------------------------------------------------------------ */

// Four quarter arcs with a small gap, starting at the top, clockwise.
function quarterPath(cx, cy, r, i, gapDeg) {
  const a0 = (-90 + i * 90 + gapDeg / 2) * Math.PI / 180;
  const a1 = (-90 + (i + 1) * 90 - gapDeg / 2) * Math.PI / 180;
  const p = (a) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M${p(a0)}A${r} ${r} 0 0 1 ${p(a1)}`;
}

function ring(statusKey, size = 28) {
  const s = STATUS[statusKey];
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("class", "ring");
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", s ? s.label : "Unknown");
  for (let i = 0; i < 4; i++) {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", quarterPath(16, 16, 12, i, 22));
    path.setAttribute("class", !s ? "seg-off" : s.lit === 0 ? "seg-red" : i < s.lit ? "seg-on" : "seg-off");
    svg.append(path);
  }
  return svg;
}

// The big ring: one arc per status, sized by how many games have it.
function drawBigRing(games) {
  const svg = $("#big-ring");
  svg.replaceChildren();
  const cx = 110, cy = 110, r = 88, total = games.length;
  const colors = {
    playable: "var(--lit)", ingame: "color-mix(in srgb, var(--lit) 55%, var(--unlit))",
    intro: "color-mix(in srgb, var(--lit) 20%, var(--unlit))", loads: "var(--unlit)", nothing: "var(--red)",
  };
  const base = document.createElementNS(NS, "circle");
  Object.entries({ cx, cy, r, fill: "none", stroke: "var(--unlit)", "stroke-width": 20, opacity: total ? 0 : 1 })
    .forEach(([k, v]) => base.setAttribute(k, v));
  svg.append(base);
  let start = -90;
  const gap = total > 1 ? 3 : 0;
  for (const s of STATUSES) {
    const n = games.filter((g) => g.status === s.key).length;
    if (!n) continue;
    const sweep = (n / total) * 360;
    const a0 = (start + gap / 2) * Math.PI / 180;
    const a1 = (start + sweep - gap / 2) * Math.PI / 180;
    const path = document.createElementNS(NS, "path");
    if (sweep >= 359.9) {
      path.setAttribute("d", `M${cx} ${cy - r}a${r} ${r} 0 1 1 0 ${2 * r}a${r} ${r} 0 1 1 0 ${-2 * r}`);
    } else {
      const p = (a) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
      path.setAttribute("d", `M${p(a0)}A${r} ${r} 0 ${sweep - gap > 180 ? 1 : 0} 1 ${p(a1)}`);
    }
    Object.entries({ fill: "none", stroke: colors[s.key], "stroke-width": 20, class: "big-seg" })
      .forEach(([k, v]) => path.setAttribute(k, v));
    const title = document.createElementNS(NS, "title");
    title.textContent = `${s.label}: ${n}`;
    path.append(title);
    svg.append(path);
    start += sweep;
  }
  const playable = games.filter((g) => g.status === "playable").length;
  const pct = document.createElementNS(NS, "text");
  Object.entries({ x: cx, y: cy - 4, "text-anchor": "middle", class: "big-center", style: "font-size:34px;fill:var(--ink)" })
    .forEach(([k, v]) => pct.setAttribute(k, v));
  pct.textContent = total ? `${Math.round((playable / total) * 100)}%` : "–";
  const sub = document.createElementNS(NS, "text");
  Object.entries({ x: cx, y: cy + 22, "text-anchor": "middle", class: "big-center" })
    .forEach(([k, v]) => sub.setAttribute(k, v));
  sub.textContent = "playable";
  svg.append(pct, sub);
  svg.setAttribute("aria-label", total
    ? STATUSES.map((s) => `${s.label}: ${games.filter((g) => g.status === s.key).length}`).join(", ")
    : "No games reported yet");
  $("#total-count").textContent = total;
}

/* Filters ---------------------------------------------------------------- */

function drawLegend(games) {
  const ul = $("#legend");
  ul.replaceChildren(...STATUSES.map((s) => {
    const n = games.filter((g) => g.status === s.key).length;
    const btn = el("button", { type: "button", "aria-pressed": String(state.status === s.key), title: s.help },
      ring(s.key, 24), el("span", { text: s.label }), el("span", { class: "count", text: String(n) }));
    btn.addEventListener("click", () => {
      state.status = state.status === s.key ? null : s.key;
      drawLegend(state.games);
      render();
    });
    return el("li", {}, btn);
  }));
}

function drawChips(container, map, set) {
  container.replaceChildren(...Object.entries(map).map(([key, label]) => {
    const b = el("button", { type: "button", class: "chip", text: label, "aria-pressed": String(set.has(key)) });
    b.addEventListener("click", () => {
      set.has(key) ? set.delete(key) : set.add(key);
      b.setAttribute("aria-pressed", String(set.has(key)));
      render();
    });
    return b;
  }));
}

/* List ------------------------------------------------------------------- */

const fmtDate = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

function matches(g) {
  if (state.status && g.status !== state.status) return false;
  if (state.types.size && !state.types.has(g.type)) return false;
  if (state.gpus.size && !g.backends.some((b) => state.gpus.has(b))) return false;
  const q = state.q.trim().toLowerCase();
  if (!q) return true;
  return g.title.toLowerCase().includes(q) || g.titleId.toLowerCase().includes(q.replace(/^0x/, ""));
}

function sorted(list) {
  const by = {
    title: (a, b) => a.title.localeCompare(b.title),
    status: (a, b) => STATUS[a.status].order - STATUS[b.status].order || a.title.localeCompare(b.title),
    updated: (a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)),
  }[state.sort];
  return [...list].sort(by);
}

function reportItem(r) {
  const li = el("li", { class: "report" });
  li.append(el("div", { class: "report-head" },
    el("strong", { text: STATUS[r.status]?.label || r.status }),
    el("span", { text: [PERFS[r.perf], GPUS[r.backend]].filter(Boolean).join(", ") }),
    el("span", { text: fmtDate(r.date) }),
    r.author ? el("a", { href: r.url, text: `@${r.author}` }) : null));
  if (r.notes) li.append(el("p", { text: r.notes }));
  const dl = el("dl");
  const add = (k, v) => { if (v) dl.append(el("dt", { text: k }), el("dd", { text: v })); };
  add("Edge build", `${r.version}${r.channel ? ` (${CHANNELS[r.channel] || r.channel})` : ""}`);
  add("Windows", r.windows);
  add("CPU", r.cpu);
  add("GPU", r.gpu);
  li.append(dl);
  if (r.settings) li.append(el("pre", { text: r.settings }));
  return li;
}

function gameBody(g) {
  const s = STATUS[g.status];
  const body = el("div");
  body.append(el("p", { class: "game-summary" },
    el("span", { class: "status-word", text: s.label }),
    el("span", { text: TYPES[g.type] || "" }),
    el("a", { href: g.issueUrl, text: `Issue #${g.issueNumber}` }),
    g.canary ? el("a", { href: g.canary, text: "Canary report" }) : null,
    el("a", { href: reportUrl(g), text: "Add your report" })));
  if (g.screenshots?.length) {
    body.append(el("div", { class: "shots" }, ...g.screenshots.map((u) =>
      el("a", { href: u }, el("img", { src: u, alt: `${g.title} screenshot`, loading: "lazy" })))));
  }
  body.append(el("ol", { class: "reports", "aria-label": "Reports, newest first" }, ...g.reports.map(reportItem)));
  return body;
}

function setOpen(li, g, open) {
  const head = li.querySelector(".game-head");
  const body = li.querySelector(".game-body");
  head.setAttribute("aria-expanded", String(open));
  if (open && !body.firstChild) body.append(gameBody(g));
  body.hidden = !open;
}

function render() {
  const tpl = $("#row-tpl");
  const list = sorted(state.games.filter(matches));
  const openId = location.hash.slice(1).toUpperCase();
  const rows = list.map((g) => {
    const li = tpl.content.firstElementChild.cloneNode(true);
    li.id = g.titleId;
    li.querySelector(".ring-slot").replaceWith(ring(g.status));
    li.querySelector(".game-title").textContent = g.title;
    li.querySelector(".game-id").textContent = g.titleId;
    li.querySelector(".game-meta").append(...[
      el("span", { class: "tag", text: TYPES[g.type] || g.type }),
      PERFS[g.perf] ? el("span", { class: `tag perf-${g.perf}`, text: PERFS[g.perf] }) : null,
      ...g.backends.map((b) => el("span", { class: "tag", text: GPUS[b] || b })),
    ].filter(Boolean));
    const date = li.querySelector(".game-date");
    date.textContent = fmtDate(g.updatedAt);
    li.querySelector(".game-head").addEventListener("click", () => {
      const open = li.querySelector(".game-head").getAttribute("aria-expanded") !== "true";
      setOpen(li, g, open);
      history.replaceState(null, "", open ? `#${g.titleId}` : location.pathname + location.search);
    });
    if (g.titleId === openId) setOpen(li, g, true);
    return li;
  });
  $("#games").replaceChildren(...rows);
  $("#games").hidden = rows.length === 0;
  $("#result-count").textContent = state.games.length
    ? `${list.length} of ${state.games.length} games`
    : "";
  const empty = $("#empty");
  empty.hidden = rows.length > 0;
  if (!rows.length) {
    empty.replaceChildren(
      el("p", { text: state.games.length
        ? "No game matches these filters. Clear the search or the filters, or report the game."
        : "No reports yet. Tested a game on Xenia Edge for Windows? Yours can be the first." }),
      el("a", { class: "btn", href: reportUrl(), text: "Report a game" }));
  }
}

function reportUrl(g) {
  const base = `https://github.com/${state.repo}/issues/new?template=compatibility_report.yml`;
  if (!g) return base;
  const p = new URLSearchParams({ "game-name": g.title, "title-id": g.titleId });
  return `${base}&${p}`;
}

/* Start ------------------------------------------------------------------ */

async function getJSON(url, fallback) {
  try {
    const r = await fetch(url, { cache: "no-cache" });
    return r.ok ? await r.json() : fallback;
  } catch { return fallback; }
}

async function main() {
  const [games, config] = await Promise.all([
    getJSON("data/compatibility.json", null),
    getJSON("data/config.json", {}),
  ]);
  state.repo = config.repo || "joaoccfrancisco/xenia-edge-compatibility";
  state.games = (Array.isArray(games) ? games : []).filter((g) => STATUS[g.status]);
  $("#link-repo").href = `https://github.com/${state.repo}/issues`;
  $("#link-report").href = reportUrl();

  if (games === null) {
    $("#empty").hidden = false;
    $("#empty").replaceChildren(el("p", { text: "The game list couldn't be loaded. Reload the page to try again." }));
  }

  drawBigRing(state.games);
  drawLegend(state.games);
  drawChips($("#type-filters"), TYPES, state.types);
  drawChips($("#gpu-filters"), GPUS, state.gpus);

  $("#q").addEventListener("input", (e) => { state.q = e.target.value; render(); });
  $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
  window.addEventListener("hashchange", render);

  if (games !== null) render();
  const target = location.hash && document.getElementById(location.hash.slice(1).toUpperCase());
  if (target) target.scrollIntoView({ block: "center" });
}

main();
