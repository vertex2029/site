export const REPO_BASE = "https://raw.githubusercontent.com/vertex2029/vertex-providers/main";
export const MANIFEST_REMOTE = `${REPO_BASE}/manifest.json`;
export const URLS_REMOTE = `${REPO_BASE}/urls.json`;

export const TYPE_LABELS = {
  all: "All",
  global: "Global",
  india: "India",
  english: "English",
  italy: "Italy",
  anime: "Anime",
  other: "Other",
};

export const URL_ALIASES = {
  vega: "vega",
  mod: "moviesmod",
  uhd: "uhdmovies",
  hdhub4u: "hdhub",
  katmovies: "kat",
  world4u: "w4u",
  luxmovies: "lux",
  netflixmirror: "nfmirror",
  extraflix: "extra",
  rareanimes: "rareanimes",
  "1cinevood": "1cinevood",
  cinevood: "cinevood",
  topmovies: "topmovies",
  movielinkdb: "movielinkdb",
};

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatTypeLabel(type) {
  const key = String(type || "other").toLowerCase();
  if (TYPE_LABELS[key]) return TYPE_LABELS[key];
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function getInitials(item) {
  const text = (item.display_name || item.value || "?").trim();
  const parts = text.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return text.slice(0, 2).toUpperCase();
}
