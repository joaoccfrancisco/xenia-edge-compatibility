// Minimal GitHub REST client for the workflows (Node 20+, no dependencies).

const API = process.env.GITHUB_API_URL || "https://api.github.com";
const TOKEN = process.env.GITHUB_TOKEN;
export const REPO = process.env.GITHUB_REPOSITORY;

if (!REPO) throw new Error("GITHUB_REPOSITORY is not set (owner/repo)");

export async function gh(method, path, body) {
  const url = path.startsWith("http") ? path : `${API}${path.replace("{repo}", `repos/${REPO}`)}`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      method,
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "xenia-edge-compatibility",
        ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) {
      const text = await res.text();
      return { data: text ? JSON.parse(text) : null, link: res.headers.get("link") || "" };
    }
    if (attempt < 3 && (res.status >= 500 || res.status === 429)) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    throw new Error(`${method} ${url} -> ${res.status} ${await res.text()}`);
  }
}

export async function paginate(path) {
  const out = [];
  let url = path;
  while (url) {
    const { data, link } = await gh("GET", url);
    out.push(...data);
    const next = link.split(",").find((p) => p.includes('rel="next"'));
    url = next ? next.slice(next.indexOf("<") + 1, next.indexOf(">")) : null;
  }
  return out;
}
