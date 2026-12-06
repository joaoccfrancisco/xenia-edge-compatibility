// Runs on a new or edited issue: validates the form, fixes the title and
// labels, and folds a second report for the same game into the first issue.
import { readFileSync } from "node:fs";
import { gh, paginate } from "./github.mjs";
import {
  REPORT_LABEL, INVALID_LABEL, ERROR_SENTINEL, parseReport, parseIssueTitle,
  canonicalTitle, labelsFor, mergeLabels, renderReportComment, renderErrorComment,
} from "./compat.mjs";

const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
const issue = event.issue;
const labelNames = (issue.labels || []).map((l) => (typeof l === "string" ? l : l.name));

if (!labelNames.includes(REPORT_LABEL) || issue.pull_request || issue.state !== "open") {
  console.log("Not an open compatibility report; nothing to do.");
  process.exit(0);
}

const n = issue.number;
const comments = await paginate(`/{repo}/issues/${n}/comments?per_page=100`);
const errorComment = comments.find((c) =>
  c.user?.login === "github-actions[bot]" && String(c.body).startsWith(ERROR_SENTINEL));

const { report, errors } = parseReport(issue.body);

if (errors.length) {
  const body = renderErrorComment(errors);
  if (errorComment) await gh("PATCH", `/{repo}/issues/comments/${errorComment.id}`, { body });
  else await gh("POST", `/{repo}/issues/${n}/comments`, { body });
  if (!labelNames.includes(INVALID_LABEL)) {
    await gh("POST", `/{repo}/issues/${n}/labels`, { labels: [INVALID_LABEL] });
  }
  console.log(`#${n} invalid:\n- ${errors.join("\n- ")}`);
  process.exit(0);
}

if (errorComment) await gh("DELETE", `/{repo}/issues/comments/${errorComment.id}`);

// An earlier open issue for the same Title ID is the game's canonical issue.
const open = await paginate(`/{repo}/issues?state=open&labels=${REPORT_LABEL}&per_page=100`);
const canonical = open
  .filter((i) => !i.pull_request && i.number < n)
  .filter((i) => parseIssueTitle(i.title)?.titleId === report.titleId)
  .sort((a, b) => a.number - b.number)[0];

if (canonical) {
  await gh("POST", `/{repo}/issues/${canonical.number}/comments`, {
    body: renderReportComment(report, { author: issue.user.login, sourceIssue: n }),
  });
  await gh("POST", `/{repo}/issues/${n}/comments`, {
    body: `Thanks! ${report.titleId} already has an issue, so this report was added to #${canonical.number} as a comment. ` +
      `Use the form again for future reports; they will be merged the same way.`,
  });
  await gh("PATCH", `/{repo}/issues/${n}`, {
    state: "closed", state_reason: "completed",
    labels: labelNames.filter((l) => l !== REPORT_LABEL).concat("merged"),
  });
  console.log(`#${n} merged into #${canonical.number}`);
  process.exit(0);
}

await gh("PATCH", `/{repo}/issues/${n}`, {
  title: canonicalTitle(report),
  labels: mergeLabels(labelNames, labelsFor(report)),
});
console.log(`#${n} processed: ${canonicalTitle(report)} (${report.status})`);
