// Run with: node --test scripts/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseSections, parseReport, parseIssueTitle, labelsFor, mergeLabels,
  renderReportComment, buildData, SENTINEL,
} from "./compat.mjs";

// The body GitHub writes for a filled-in issue form.
const formBody = (over = {}) => {
  const f = {
    "Checklist": "- [X] I tested on Windows\n- [X] Not tech support",
    "Game name": "Halo 3",
    "Title ID": "4d5307e6",
    "Title type": "Retail disc / Games on Demand",
    "Status": "In-Game — reaches gameplay but has significant issues",
    "Performance": "OK — playable with noticeable drops",
    "Xenia Edge version": "https://github.com/has207/xenia-edge/commit/9e0c1df",
    "Build channel": "CI / nightly build",
    "Windows version": "Windows 11 24H2",
    "CPU": "_No response_",
    "GPU": "RTX 3070",
    "GPU backend": "Vulkan",
    "Non-default settings": "```toml\nvsync = false\n```",
    "Notes": "Shadows flicker.\n\n### not a heading inside notes? it is, but harmless",
    "Canary issue": "https://github.com/xenia-canary/game-compatibility/issues/42",
    "Screenshots": "![img](https://github.com/user-attachments/assets/abc)\n![x](https://evil.example/x.png)",
    ...over,
  };
  return Object.entries(f).map(([k, v]) => `### ${k}\n\n${v}`).join("\n\n");
};

test("parses a form body", () => {
  const { report, errors } = parseReport(formBody());
  assert.deepEqual(errors, []);
  assert.equal(report.titleId, "4D5307E6");
  assert.equal(report.status, "ingame");
  assert.equal(report.perf, "ok");
  assert.equal(report.type, "retail");
  assert.equal(report.channel, "ci");
  assert.equal(report.backend, "vulkan");
  assert.equal(report.cpu, "");
  assert.equal(report.settings, "vsync = false");
  assert.equal(report.canary, "https://github.com/xenia-canary/game-compatibility/issues/42");
  assert.deepEqual(report.screenshots, ["https://github.com/user-attachments/assets/abc"]);
});

test("reports every problem with a bad form", () => {
  const { errors } = parseReport(formBody({ "Title ID": "Halo", "GPU backend": "Metal", "Notes": "_No response_" }));
  assert.equal(errors.length, 3);
});

test("N/A performance only for games that don't reach gameplay", () => {
  assert.equal(parseReport(formBody({ "Performance": "N/A — doesn't reach gameplay" })).errors.length, 1);
  assert.deepEqual(parseReport(formBody({
    "Status": "Doesn't boot — doesn't start or crashes immediately",
    "Performance": "N/A — doesn't reach gameplay",
  })).errors, []);
  assert.deepEqual(parseReport(formBody({
    "Status": "Loads — boots and shows menus but can't reach gameplay",
    "Performance": "N/A — doesn't reach gameplay",
  })).errors, []);
});

test("accepts a short answer and other dashes", () => {
  const { report } = parseReport(formBody({ "Status": "Playable", "Performance": "Great - at or near full speed" }));
  assert.equal(report.status, "playable");
  assert.equal(report.perf, "great");
});

test("bot comment round-trips through the parser", () => {
  const { report } = parseReport(formBody());
  const body = renderReportComment(report, { author: "someone", sourceIssue: 7 });
  assert.ok(body.startsWith(SENTINEL));
  const again = parseReport(body);
  assert.deepEqual(again.errors, []);
  assert.deepEqual(again.report, report);
});

test("issue titles", () => {
  assert.deepEqual(parseIssueTitle("4D5307E6 — Halo 3"), { titleId: "4D5307E6", title: "Halo 3" });
  assert.deepEqual(parseIssueTitle("58410954 - Castle Crashers"), { titleId: "58410954", title: "Castle Crashers" });
  assert.equal(parseIssueTitle("[Report] Halo"), null);
});

test("labels keep unmanaged ones", () => {
  const { report } = parseReport(formBody());
  assert.deepEqual(
    mergeLabels(["status:playable", "needs-config", "invalid-report", "compat-report"], labelsFor(report)).sort(),
    ["compat-report", "gpu:vulkan", "needs-config", "perf:ok", "status:ingame", "type:retail"],
  );
});

test("buildData: latest report wins, only bot comments count, Edge format", () => {
  const first = parseReport(formBody()).report;
  const newer = parseReport(formBody({
    "Status": "Playable — can be finished, minor issues at most", "Performance": "Great — at or near full speed",
    "GPU backend": "D3D12",
  })).report;
  const issues = [
    {
      number: 3, title: "4D5307E6 — Halo 3", html_url: "u/3", created_at: "2026-12-01T10:00:00Z",
      user: { login: "joao" }, body: formBody(),
      comments: [
        { user: { login: "github-actions[bot]" }, created_at: "2026-12-05T10:00:00Z", html_url: "c/1",
          body: renderReportComment(newer, { author: "ana", sourceIssue: 9 }) },
        // A user pasting a report-looking comment is ignored.
        { user: { login: "troll" }, created_at: "2026-12-06T10:00:00Z", html_url: "c/2",
          body: renderReportComment({ ...first, status: "nothing", perf: "na" }, { author: "troll" }) },
      ],
    },
    { number: 4, title: "41560817 — Bad", html_url: "u/4", created_at: "2026-12-02T00:00:00Z",
      user: { login: "x" }, body: formBody({ "Title ID": "nope" }), comments: [] },
  ];
  const { site, edge } = buildData(issues);
  assert.equal(site.length, 1);
  const g = site[0];
  assert.equal(g.status, "playable");
  assert.equal(g.perf, "great");
  assert.deepEqual(g.backends.sort(), ["d3d12", "vulkan"]);
  assert.equal(g.reports.length, 2);
  assert.equal(g.reports[0].author, "ana");
  assert.equal(edge[0].id, "4D5307E6");
  assert.equal(edge[0].state, "Playable");
  assert.equal(edge[0].url, "u/3");
});

test("parseSections ignores HTML comments and _No response_", () => {
  assert.deepEqual(parseSections("### A\n\n<!-- x -->hi\n\n### B\n\n_No response_"), { A: "hi", B: "" });
});
