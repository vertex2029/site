import { REPO_BASE, URL_ALIASES } from "./config.js";

/** Fetch the first reachable JSON endpoint from candidate URLs. */
export async function fetchJsonFirst(candidates) {
  for (let i = 0; i < candidates.length; i++) {
    try {
      const res = await fetch(candidates[i]);
      if (!res.ok) continue;
      return await res.json();
    } catch {
      // Try next candidate
    }
  }
  throw new Error(`Could not load ${candidates[0]}`);
}

export function buildUrlsLookup(urlsObj) {
  const lookup = {};
  if (!urlsObj || typeof urlsObj !== "object") return lookup;
  for (const rawKey of Object.keys(urlsObj)) {
    const entry = urlsObj[rawKey];
    if (!entry || !entry.url) continue;
    lookup[rawKey.toLowerCase()] = entry;
    if (entry.name) {
      lookup[String(entry.name).toLowerCase().replace(/\s+/g, "")] = entry;
    }
  }
  return lookup;
}

export function resolveProviderDomainEntry(item, lookup) {
  if (!item || !lookup) return null;
  const val = String(item.value || "").toLowerCase();
  const dn = String(item.display_name || "").toLowerCase().replace(/\s+/g, "");
  const alias = URL_ALIASES[val];
  return lookup[val] || (alias && lookup[alias]) || lookup[dn] || null;
}

export function extractHost(url) {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return String(url).replace(/^https?:\/\//, "").split("/")[0];
  }
}

export function providerModuleUrl(item, moduleName) {
  return `${REPO_BASE}/dist/${item.value}/${moduleName}.js`;
}

export function compareVersions(a, b) {
  const pa = String(a || "0").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pb[i] || 0) - (pa[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function filterAndSortProviders(
  providers,
  { search = "", activeType = "all", showDisabled = false, sortBy = "default" } = {},
) {
  const query = search.trim().toLowerCase();
  const items = providers.filter((p) => {
    if (!showDisabled && p.disabled) return false;
    if (activeType !== "all" && (p.type || "other") !== activeType) return false;
    if (!query) return true;
    const domainHit = p._domainHost && p._domainHost.toLowerCase().includes(query);
    return (
      (p.display_name || "").toLowerCase().includes(query) ||
      (p.value || "").toLowerCase().includes(query) ||
      (p.type || "").toLowerCase().includes(query) ||
      Boolean(domainHit)
    );
  });

  if (sortBy === "name") {
    return items.slice().sort((a, b) =>
      String(a.display_name || a.value).localeCompare(String(b.display_name || b.value)),
    );
  }
  if (sortBy === "version") {
    return items.slice().sort((a, b) => compareVersions(a.version, b.version));
  }
  return items;
}
