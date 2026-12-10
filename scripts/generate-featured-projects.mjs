import { mkdir, writeFile } from "node:fs/promises";

const username = process.env.GITHUB_USERNAME || "kahoera";
const count = Math.max(1, Math.min(3, Number(process.env.PROJECT_COUNT || 3)));
const token = process.env.GITHUB_TOKEN;

const headers = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "mufiijs-featured-projects",
};
if (token) headers.Authorization = `Bearer ${token}`;

async function getRepositories() {
  const all = [];

  // Fetch up to 300 repositories so accounts with many repos are handled.
  for (let page = 1; page <= 3; page++) {
    const url = `https://api.github.com/users/${encodeURIComponent(username)}/repos?type=owner&sort=updated&per_page=100&page=${page}`;
    const response = await fetch(url, { headers });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`GitHub API returned ${response.status}: ${details}`);
    }

    const repos = await response.json();
    all.push(...repos);
    if (repos.length < 100) break;
  }

  return all
    .filter((repo) =>
      !repo.fork &&
      !repo.archived &&
      !repo.disabled &&
      repo.name.toLowerCase() !== username.toLowerCase()
    )
    .sort((a, b) =>
      (b.stargazers_count - a.stargazers_count) ||
      (b.forks_count - a.forks_count) ||
      (new Date(b.pushed_at) - new Date(a.pushed_at))
    )
    .slice(0, count);
}

function escapeXml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[char]);
}

function truncate(value, max) {
  const text = String(value || "").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

const languageColors = {
  JavaScript: "#F1E05A",
  TypeScript: "#3178C6",
  HTML: "#E34C26",
  CSS: "#563D7C",
  Python: "#3572A5",
  Java: "#B07219",
  C: "#555555",
  "C++": "#F34B7D",
  "C#": "#178600",
  PHP: "#4F5D95",
  Go: "#00ADD8",
  Rust: "#DEA584",
  Shell: "#89E051",
  Vue: "#41B883",
  Svelte: "#FF3E00",
};

function card(repo, index) {
  const x = 40 + index * 380;
  const language = repo.language || "Other";
  const languageColor = languageColors[language] || "#38BDF8";
  const description = truncate(repo.description || "An open-source project built with curiosity.", 52);
  const name = truncate(repo.name, 27);
  const number = String(index + 1).padStart(2, "0");

  return `
    <g transform="translate(${x},142)">
      <rect width="360" height="258" rx="18" fill="#101D33" stroke="#24466F" stroke-width="1.2"/>
      <rect x="0" y="0" width="4" height="258" rx="2" fill="#38BDF8"/>
      <text x="24" y="34" fill="#6F91B8" font-size="12" font-family="Segoe UI, Arial, sans-serif" font-weight="700" letter-spacing="2">${number} / SELECTED REPOSITORY</text>
      <text x="24" y="78" fill="#F4F8FF" font-size="23" font-family="Segoe UI, Arial, sans-serif" font-weight="700">${escapeXml(name)}</text>
      <text x="24" y="116" fill="#A9BCD5" font-size="13" font-family="Segoe UI, Arial, sans-serif">${escapeXml(description)}</text>
      <rect x="24" y="145" width="${Math.min(180, 42 + truncate(language, 18).length * 7)}" height="27" rx="13.5" fill="#172D4B" stroke="#294F79"/>
      <circle cx="38" cy="158.5" r="4" fill="${languageColor}"/>
      <text x="50" y="163" fill="#D8E7F8" font-size="12" font-family="Segoe UI, Arial, sans-serif">${escapeXml(truncate(language, 18))}</text>
      <line x1="24" y1="195" x2="336" y2="195" stroke="#24415F"/>
      <text x="24" y="226" fill="#F5C96A" font-size="14" font-family="Segoe UI, Arial, sans-serif">★</text>
      <text x="44" y="226" fill="#C4D3E5" font-size="13" font-family="Segoe UI, Arial, sans-serif">${repo.stargazers_count.toLocaleString("en-US")} stars</text>
      <text x="175" y="226" fill="#38BDF8" font-size="14" font-family="Segoe UI, Arial, sans-serif">⑂</text>
      <text x="195" y="226" fill="#C4D3E5" font-size="13" font-family="Segoe UI, Arial, sans-serif">${repo.forks_count.toLocaleString("en-US")} forks</text>
      <a href="${escapeXml(repo.html_url)}">
        <rect x="0" y="0" width="360" height="258" rx="18" fill="transparent"/>
      </a>
    </g>`;
}

async function main() {
  const repos = await getRepositories();

  const cards = repos.length
    ? repos.map(card).join("\n")
    : `<text x="600" y="260" text-anchor="middle" fill="#A9BCD5" font-size="18" font-family="Segoe UI, Arial, sans-serif">No public repositories found.</text>`;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="440" viewBox="0 0 1200 440" role="img" aria-labelledby="title desc">
  <title id="title">${escapeXml(username)} — Featured Projects</title>
  <desc id="desc">Top ${count} public repositories sorted by stars, generated from the GitHub API.</desc>
  <defs>
    <linearGradient id="background" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0D1B3D"/>
      <stop offset="55%" stop-color="#102849"/>
      <stop offset="100%" stop-color="#0B1426"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="0%" r="85%">
      <stop offset="0%" stop-color="#2455A4" stop-opacity=".42"/>
      <stop offset="100%" stop-color="#2455A4" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="440" rx="24" fill="url(#background)"/>
  <rect width="1200" height="440" rx="24" fill="url(#glow)"/>
  <circle cx="1120" cy="62" r="100" fill="#38BDF8" opacity=".035"/>
  <circle cx="1080" cy="60" r="65" fill="none" stroke="#38BDF8" opacity=".12"/>
  <text x="40" y="48" fill="#38BDF8" font-size="12" font-family="Segoe UI, Arial, sans-serif" font-weight="700" letter-spacing="3">MUFIIJS  /  OPEN-SOURCE WORK</text>
  <text x="40" y="91" fill="#FFFFFF" font-size="31" font-family="Segoe UI, Arial, sans-serif" font-weight="750">Featured Projects</text>
  <text x="40" y="119" fill="#9FB4CE" font-size="13" font-family="Segoe UI, Arial, sans-serif">A selection of my most-starred public repositories.</text>
  <text x="1160" y="48" text-anchor="end" fill="#8EA9C9" font-size="11" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1.5">AUTO-UPDATED VIA GITHUB API</text>
  ${cards}
  <text x="40" y="426" fill="#6F89A8" font-size="10" font-family="Segoe UI, Arial, sans-serif">github.com/${escapeXml(username)}</text>
  <text x="1160" y="426" text-anchor="end" fill="#6F89A8" font-size="10" font-family="Segoe UI, Arial, sans-serif">SORTED BY STARS · TOP ${count}</text>
</svg>`;

  await mkdir("assets", { recursive: true });
  await writeFile("assets/featured-projects.svg", svg, "utf8");
  console.log(`Generated cards for ${repos.length} repositories.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
