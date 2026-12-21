import { mkdir, writeFile } from "node:fs/promises";

const username = (process.env.GITHUB_USERNAME || "kahoera").trim().replace(/^@/, "");
const requestedCount = Number.parseInt(process.env.PROJECT_COUNT || "3", 10);
const projectCount = Number.isFinite(requestedCount) ? Math.max(1, Math.min(3, requestedCount)) : 3;
const token = process.env.GITHUB_TOKEN;

const headers = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "kahoera-featured-projects",
};

if (token) headers.Authorization = "Bearer " + token;

async function getRepositories() {
  const all = [];

  // Only public repositories can be shown on a public profile README.
  for (let page = 1; page <= 10; page += 1) {
    const url = new URL("https://api.github.com/users/" + encodeURIComponent(username) + "/repos");
    url.search = new URLSearchParams({
      type: "owner",
      sort: "updated",
      per_page: "100",
      page: String(page),
    }).toString();

    const response = await fetch(url, { headers });
    const responseText = await response.text();

    let repositories;
    try {
      repositories = JSON.parse(responseText);
    } catch {
      throw new Error("GitHub API returned invalid JSON (HTTP " + response.status + ").");
    }

    if (!response.ok) {
      throw new Error("GitHub API returned " + response.status + ": " + (repositories.message || response.statusText));
    }

    if (!Array.isArray(repositories)) {
      throw new Error("GitHub API response was not a repository list.");
    }

    all.push(...repositories);
    if (repositories.length < 100) break;
  }

  return all
    .filter((repository) =>
      repository &&
      typeof repository.name === "string" &&
      !repository.private &&
      !repository.fork &&
      !repository.archived &&
      !repository.disabled &&
      repository.name.toLowerCase() !== username.toLowerCase()
    )
    .sort((a, b) =>
      (Number(b.stargazers_count || 0) - Number(a.stargazers_count || 0)) ||
      (Number(b.forks_count || 0) - Number(a.forks_count || 0)) ||
      ((Date.parse(b.pushed_at || "") || 0) - (Date.parse(a.pushed_at || "") || 0))
    )
    .slice(0, projectCount);
}

function escapeXml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[character]);
}

function truncate(value, maximum) {
  const text = String(value || "").trim();
  if (text.length <= maximum) return text;
  return text.slice(0, maximum - 1).trimEnd() + "…";
}

function wrapLines(value, maximumCharacters, maximumLines) {
  let remaining = String(value || "").trim().replace(/\s+/g, " ");
  const lines = [];

  while (remaining && lines.length < maximumLines) {
    if (remaining.length <= maximumCharacters) {
      lines.push(remaining);
      break;
    }

    let splitAt = remaining.lastIndexOf(" ", maximumCharacters);
    if (splitAt < Math.floor(maximumCharacters * 0.55)) splitAt = maximumCharacters;
    lines.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining && lines.length) {
    const last = lines.length - 1;
    lines[last] = truncate(lines[last] + " " + remaining, maximumCharacters);
  }

  return lines;
}

function compactNumber(value) {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value) || 0);
}

function updatedLabel(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "RECENTLY UPDATED";
  return "UPDATED " + date.toISOString().slice(0, 10);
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
  Kotlin: "#A97BFF",
  Swift: "#F05138",
  Dart: "#00B4AB",
};

function projectCard(repository, index, x) {
  const language = truncate(repository.language || "Other", 17);
  const languageColor = languageColors[repository.language] || "#38BDF8";
  const name = truncate(repository.name, 25);
  const description = wrapLines(
    repository.description || "A project built with curiosity, creativity, and code.",
    42,
    2
  );
  const number = String(index + 1).padStart(2, "0");

  return [
    '<g transform="translate(' + x + ',148)">',
    '<rect width="360" height="248" rx="20" fill="#101D33" stroke="#29496F" stroke-width="1.2"/>',
    '<path d="M20 1 H340" stroke="#38BDF8" stroke-opacity=".22" stroke-width="1"/>',
    '<rect x="0" y="20" width="4" height="54" rx="2" fill="#38BDF8"/>',
    '<text x="24" y="35" fill="#78A9D8" font-size="11" font-family="Segoe UI, Arial, sans-serif" font-weight="700" letter-spacing="1.8">PROJECT ' + number + '</text>',
    '<text x="336" y="35" text-anchor="end" fill="#6684A8" font-size="10" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1">PUBLIC REPOSITORY</text>',
    '<text x="24" y="79" fill="#F4F8FF" font-size="22" font-family="Segoe UI, Arial, sans-serif" font-weight="700">' + escapeXml(name) + '</text>',
    '<text x="24" y="113" fill="#AFC0D5" font-size="12.5" font-family="Segoe UI, Arial, sans-serif">' + escapeXml(description[0] || "") + '</text>',
    '<text x="24" y="133" fill="#AFC0D5" font-size="12.5" font-family="Segoe UI, Arial, sans-serif">' + escapeXml(description[1] || "") + '</text>',
    '<rect x="24" y="154" width="' + Math.max(88, Math.min(190, 49 + language.length * 7)) + '" height="27" rx="13.5" fill="#172D49" stroke="#2B4B70"/>',
    '<circle cx="39" cy="167.5" r="4" fill="' + languageColor + '"/>',
    '<text x="51" y="172" fill="#DCE8F6" font-size="11.5" font-family="Segoe UI, Arial, sans-serif">' + escapeXml(language) + '</text>',
    '<line x1="24" y1="198" x2="336" y2="198" stroke="#29415F" stroke-width="1"/>',
    '<text x="24" y="226" fill="#F5C96A" font-size="15" font-family="Segoe UI, Arial, sans-serif">★</text>',
    '<text x="44" y="226" fill="#D4DFED" font-size="12" font-family="Segoe UI, Arial, sans-serif">' + compactNumber(repository.stargazers_count) + ' stars</text>',
    '<text x="158" y="226" fill="#38BDF8" font-size="14" font-family="Segoe UI, Arial, sans-serif">⑂</text>',
    '<text x="178" y="226" fill="#D4DFED" font-size="12" font-family="Segoe UI, Arial, sans-serif">' + compactNumber(repository.forks_count) + ' forks</text>',
    '<text x="336" y="226" text-anchor="end" fill="#708EAE" font-size="9.5" font-family="Segoe UI, Arial, sans-serif">' + updatedLabel(repository.pushed_at) + '</text>',
    '</g>',
  ].join("\n");
}

function emptyState() {
  return [
    '<g transform="translate(40,148)">',
    '<rect width="1120" height="248" rx="20" fill="#101D33" stroke="#29496F" stroke-width="1.2"/>',
    '<circle cx="560" cy="65" r="27" fill="#173454" stroke="#2A5D8C" stroke-width="1.2"/>',
    '<path d="M549 58 h22 a4 4 0 0 1 4 4 v14 h-30 v-14 a4 4 0 0 1 4-4 Z" fill="none" stroke="#75C9F4" stroke-width="1.8" stroke-linejoin="round"/>',
    '<path d="M555 53 h10 M560 53 v5" stroke="#75C9F4" stroke-width="1.8" stroke-linecap="round"/>',
    '<text x="560" y="125" text-anchor="middle" fill="#F4F8FF" font-size="23" font-family="Segoe UI, Arial, sans-serif" font-weight="700">No public projects to showcase yet</text>',
    '<text x="560" y="155" text-anchor="middle" fill="#AFC0D5" font-size="13" font-family="Segoe UI, Arial, sans-serif">Projects are discovered automatically and ranked by stars.</text>',
    '<text x="560" y="179" text-anchor="middle" fill="#8EA9C9" font-size="12" font-family="Segoe UI, Arial, sans-serif">Bir projeyi herkese açık yaptığında burada otomatik olarak görünecek.</text>',
    '<rect x="420" y="198" width="280" height="27" rx="13.5" fill="#172D49" stroke="#2B4B70"/>',
    '<text x="560" y="216" text-anchor="middle" fill="#80C9F2" font-size="10" font-family="Segoe UI, Arial, sans-serif" font-weight="700" letter-spacing="1.2">PUBLIC REPOSITORIES ONLY</text>',
    '</g>',
  ].join("\n");
}

async function main() {
  const repositories = await getRepositories();
  const totalWidth = repositories.length * 360 + Math.max(0, repositories.length - 1) * 20;
  const startX = (1200 - totalWidth) / 2;
  const cards = repositories.length
    ? repositories.map((repository, index) => projectCard(repository, index, startX + index * 380)).join("\n")
    : emptyState();

  const description = repositories.length
    ? "Top " + repositories.length + " public repositories sorted by stars."
    : "No eligible public repositories are available yet.";

  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="440" viewBox="0 0 1200 440" role="img" aria-labelledby="title desc">',
    '  <title id="title">Kahoera — Featured Projects</title>',
    '  <desc id="desc">' + escapeXml(description) + '</desc>',
    '  <defs>',
    '    <linearGradient id="background" x1="0" y1="0" x2="1" y2="1">',
    '      <stop offset="0%" stop-color="#0B1730"/>',
    '      <stop offset="55%" stop-color="#102849"/>',
    '      <stop offset="100%" stop-color="#0A1425"/>',
    '    </linearGradient>',
    '    <radialGradient id="glow" cx="50%" cy="0%" r="85%">',
    '      <stop offset="0%" stop-color="#2C72C7" stop-opacity=".38"/>',
    '      <stop offset="100%" stop-color="#2C72C7" stop-opacity="0"/>',
    '    </radialGradient>',
    '    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">',
    '      <stop offset="0%" stop-color="#2455A4"/>',
    '      <stop offset="100%" stop-color="#38BDF8"/>',
    '    </linearGradient>',
    '  </defs>',
    '  <rect width="1200" height="440" rx="24" fill="url(#background)"/>',
    '  <rect width="1200" height="440" rx="24" fill="url(#glow)"/>',
    '  <circle cx="1120" cy="58" r="105" fill="#38BDF8" opacity=".035"/>',
    '  <circle cx="1080" cy="58" r="68" fill="none" stroke="#38BDF8" stroke-opacity=".13"/>',
    '  <path d="M0 0 H1200" stroke="url(#accent)" stroke-width="3"/>',
    '  <text x="40" y="49" fill="#54C5F5" font-size="11" font-family="Segoe UI, Arial, sans-serif" font-weight="700" letter-spacing="3">KAHOERA  /  OPEN-SOURCE COLLECTION</text>',
    '  <text x="40" y="91" fill="#FFFFFF" font-size="32" font-family="Segoe UI, Arial, sans-serif" font-weight="700">Featured Projects</text>',
    '  <text x="40" y="119" fill="#A6BBD5" font-size="13" font-family="Segoe UI, Arial, sans-serif">A selection of my most-starred public repositories.</text>',
    '  <rect x="1000" y="29" width="160" height="31" rx="15.5" fill="#122B48" stroke="#28547D"/>',
    '  <circle cx="1018" cy="44.5" r="4" fill="#38BDF8"/>',
    '  <text x="1030" y="49" fill="#AFC9E2" font-size="10" font-family="Segoe UI, Arial, sans-serif" font-weight="700" letter-spacing="1">DAILY SYNC</text>',
    cards,
    '  <text x="40" y="423" fill="#708EAE" font-size="10" font-family="Segoe UI, Arial, sans-serif">github.com/' + escapeXml(username) + '</text>',
    '  <text x="1160" y="423" text-anchor="end" fill="#708EAE" font-size="10" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1">PUBLIC REPOSITORIES  ·  SORTED BY STARS</text>',
    '</svg>',
  ].join("\n");

  await mkdir("assets", { recursive: true });
  await writeFile("assets/featured-projects.svg", svg, "utf8");
  console.log("Generated " + repositories.length + " of " + projectCount + " featured public repositories.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});