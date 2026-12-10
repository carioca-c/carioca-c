const fs = require("node:fs");

const OWNER = "carioca-c";
const TOKEN = process.env.GITHUB_TOKEN;
const API = "https://api.github.com";
const OUT = "assets";

async function api(path) {
  const response = await fetch(API + path, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${TOKEN}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "github-profile-readme-stats"
    }
  });
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${path}`);
  return response.json();
}

const escapeXml = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
}[c]));

const text = (x, y, value, size = 14, fill = "#f8fafc", weight = "400", anchor = "start") =>
  `<text x="${x}" y="${y}" fill="${fill}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${escapeXml(value)}</text>`;

async function getRepositories() {
  const repos = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await api(`/users/${OWNER}/repos?per_page=100&page=${page}&type=owner`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  return repos.filter(repo => !repo.fork && !repo.archived && repo.name !== OWNER);
}

async function languageChart(repos) {
  const totals = new Map();
  for (const repo of repos) {
    try {
      const languages = await api(`/repos/${OWNER}/${repo.name}/languages`);
      for (const [name, bytes] of Object.entries(languages)) {
        totals.set(name, (totals.get(name) || 0) + bytes);
      }
    } catch (error) {
      console.error(`Languages unavailable for ${repo.name}:`, error.message);
    }
  }

  const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const total = sorted.reduce((sum, item) => sum + item[1], 0);
  const colors = ["#3178c6", "#f1e05a", "#e34c26", "#563d7c", "#2b7489", "#3572A5", "#89e051", "#4F5D95", "#dea584", "#b07219"];
  const height = Math.max(150, 75 + sorted.length * 38);
  const rows = sorted.map(([name, bytes], i) => {
    const pct = total ? bytes / total * 100 : 0;
    const y = 66 + i * 38;
    return text(28, y + 14, name, 14, "#c9d1d9", "600") +
      `<rect x="190" y="${y}" width="430" height="16" rx="8" fill="#30363d"/>` +
      `<rect x="190" y="${y}" width="${430 * pct / 100}" height="16" rx="8" fill="${colors[i % colors.length]}"/>` +
      text(650, y + 14, pct.toFixed(1) + "%", 13, "#c9d1d9", "600");
  }).join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 760 ${height}"><rect width="100%" height="100%" rx="14" fill="#0d1117"/>${text(28, 38, "Most Used Languages", 22, "#f8fafc", "700")}${rows || text(28, 85, "No language data available", 14, "#c9d1d9")}</svg>`;
  fs.writeFileSync(`${OUT}/languages.svg`, svg);
}

async function commitChart(repos) {
  const now = new Date();
  const start = new Date(now.getTime() - 364 * 86400000);
  const weekly = Array(52).fill(0);
  let total = 0;

  for (const repo of repos) {
    try {
      const since = start.toISOString();
      for (let page = 1; page <= 10; page++) {
        const commits = await api(`/repos/${OWNER}/${repo.name}/commits?since=${encodeURIComponent(since)}&per_page=100&page=${page}`);
        if (!commits.length) break;
        for (const item of commits) {
          const date = item.commit?.author?.date;
          if (!date) continue;
          const days = Math.floor((new Date(date) - start) / 86400000);
          if (days >= 0 && days < 365) {
            weekly[Math.min(51, Math.floor(days / 7))]++;
            total++;
          }
        }
        if (commits.length < 100) break;
      }
    } catch (error) {
      console.error(`Commits unavailable for ${repo.name}:`, error.message);
    }
  }

  const width = 760, height = 250, left = 48, right = 22, top = 65, bottom = 42;
  const plotW = width - left - right, plotH = height - top - bottom;
  const max = Math.max(...weekly, 1);
  const points = weekly.map((value, i) => {
    const x = left + i * plotW / 51;
    const y = top + plotH - value / max * plotH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" rx="14" fill="#0d1117"/>${text(28, 35, "Commit Activity — Last 12 Months", 21, "#f8fafc", "700")}${text(width - 25, 35, total + " commits", 14, "#58a6ff", "700", "end")}<line x1="${left}" y1="${top + plotH / 2}" x2="${width - right}" y2="${top + plotH / 2}" stroke="#30363d"/><polyline points="${points}" fill="none" stroke="#58a6ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${text(left, height - 12, start.toLocaleDateString("en", {month:"short",year:"numeric"}), 11, "#8b949e")}${text(width - right, height - 12, now.toLocaleDateString("en", {month:"short",year:"numeric"}), 11, "#8b949e", "400", "end")}</svg>`;
  fs.writeFileSync(`${OUT}/commits.svg`, svg);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const repos = await getRepositories();
  console.log("Repositories included:", repos.map(repo => repo.name));
  await languageChart(repos);
  await commitChart(repos);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
