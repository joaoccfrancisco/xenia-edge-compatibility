// Rebuilds data/compatibility.json (site) and data/compatibility_data.json
// (Xenia Edge format) from the open report issues, and keeps each issue's
// status labels in step with its latest report.
import { writeFileSync } from "node:fs";
import { gh, paginate } from "./github.mjs";
import { REPORT_LABEL, buildData, labelsFor, mergeLabels } from "./compat.mjs";

const issues = (await paginate(`/{repo}/issues?state=open&labels=${REPORT_LABEL}&per_page=100`))
  .filter((i) => !i.pull_request);

for (const issue of issues) {
  issue.comments = issue.comments > 0
    ? await paginate(`/{repo}/issues/${issue.number}/comments?per_page=100`)
    : [];
}

const { site, edge } = buildData(issues);

for (const game of site) {
  const issue = issues.find((i) => i.number === game.issueNumber);
  const current = issue.labels.map((l) => l.name);
  const wanted = mergeLabels(current, labelsFor({ ...game, backend: game.backend }));
  if (wanted.length !== current.length || wanted.some((l) => !current.includes(l))) {
    await gh("PUT", `/{repo}/issues/${game.issueNumber}/labels`, { labels: wanted });
    console.log(`#${game.issueNumber} labels -> ${wanted.join(", ")}`);
  }
}

const json = (v) => JSON.stringify(v, null, 2) + "\n";
writeFileSync("data/compatibility.json", json(site));
writeFileSync("data/compatibility_data.json", json(edge));
console.log(`${issues.length} open reports -> ${site.length} games`);
