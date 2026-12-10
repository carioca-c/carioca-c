import json
import os
import urllib.request
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from xml.sax.saxutils import escape

OWNER = "carioca-c"
REPOSITORIES = ["carioca-c", "TCC_Bayeux", "AdultLife", "MC-Estetica-e-Saude"]
TOKEN = os.environ.get("GITHUB_TOKEN", "")
API = "https://api.github.com"
OUT = Path("assets")
OUT.mkdir(exist_ok=True)

def api(path):
    req = urllib.request.Request(
        API + path,
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {TOKEN}",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "profile-readme-stats"
        }
    )
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))

def svg_text(x, y, value, size=14, fill="#f8fafc", weight="400", anchor="start"):
    return f'<text x="{x}" y="{y}" fill="{fill}" font-family="Arial, sans-serif" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}">{escape(str(value))}</text>'

def language_chart():
    totals = Counter()
    for repo in REPOSITORIES:
        try:
            totals.update(api(f"/repos/{OWNER}/{repo}/languages"))
        except Exception as exc:
            print(f"Could not read languages for {repo}: {exc}")

    total = sum(totals.values())
    width, height = 760, max(190, 105 + 42 * len(totals))
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 {width} {height}">',
             '<rect width="100%" height="100%" rx="14" fill="#0d1117"/>',
             svg_text(28, 38, "Most Used Languages", 22, "#f8fafc", "700")]
    if not total:
        parts.append(svg_text(28, 90, "No language data available yet.", 15, "#c9d1d9"))
    else:
        colors = ["#3178c6", "#f1e05a", "#e34c26", "#563d7c", "#2b7489", "#3572A5", "#89e051", "#4F5D95", "#dea584", "#b07219"]
        y = 72
        for index, (name, amount) in enumerate(totals.most_common(10)):
            pct = amount / total * 100
            color = colors[index % len(colors)]
            parts.append(svg_text(28, y + 15, name, 14, "#c9d1d9", "600"))
            parts.append(f'<rect x="190" y="{y}" width="430" height="16" rx="8" fill="#30363d"/>')
            parts.append(f'<rect x="190" y="{y}" width="{430*pct/100:.1f}" height="16" rx="8" fill="{color}"/>')
            parts.append(svg_text(650, y + 14, f"{pct:.1f}%", 13, "#c9d1d9", "600"))
            y += 38
    parts.append("</svg>")
    (OUT / "languages.svg").write_text("\n".join(parts), encoding="utf-8")

def commits_chart():
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=364)
    counts = Counter()
    total_commits = 0
    for repo in REPOSITORIES:
        try:
            page = 1
            while page <= 3:
                items = api(f"/repos/{OWNER}/{repo}/commits?since={start.isoformat()}T00:00:00Z&per_page=100&page={page}")
                if not items:
                    break
                for item in items:
                    raw = item.get("commit", {}).get("author", {}).get("date")
                    if raw:
                        day = datetime.fromisoformat(raw.replace("Z", "+00:00")).date()
                        if start <= day <= today:
                            counts[day] += 1
                            total_commits += 1
                if len(items) < 100:
                    break
                page += 1
        except Exception as exc:
            print(f"Could not read commits for {repo}: {exc}")

    width, height = 760, 250
    left, right, top, bottom = 48, 22, 65, 42
    plot_w, plot_h = width-left-right, height-top-bottom
    weeks = 52
    weekly = [0] * weeks
    for day, count in counts.items():
        idx = min(weeks-1, max(0, (day-start).days // 7))
        weekly[idx] += count
    max_value = max(weekly) if weekly else 0
    points = []
    for i, value in enumerate(weekly):
        x = left + i * plot_w / (weeks-1)
        y = top + plot_h - (value / max_value * plot_h if max_value else 0)
        points.append(f"{x:.1f},{y:.1f}")
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 {width} {height}">',
             '<rect width="100%" height="100%" rx="14" fill="#0d1117"/>',
             svg_text(28, 35, "Commit Activity — Last 12 Months", 21, "#f8fafc", "700"),
             svg_text(width-25, 35, f"{total_commits} commits", 14, "#58a6ff", "700", "end")]
    for fraction in (0, .5, 1):
        y = top + plot_h * fraction
        parts.append(f'<line x1="{left}" y1="{y:.1f}" x2="{width-right}" y2="{y:.1f}" stroke="#30363d" stroke-width="1"/>')
    parts.append(f'<polyline points="{" ".join(points)}" fill="none" stroke="#58a6ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>')
    parts.append(svg_text(left, height-12, start.strftime("%b %Y"), 11, "#8b949e"))
    parts.append(svg_text(width-right, height-12, today.strftime("%b %Y"), 11, "#8b949e", anchor="end"))
    parts.append("</svg>")
    (OUT / "commits.svg").write_text("\n".join(parts), encoding="utf-8")

language_chart()
commits_chart()
