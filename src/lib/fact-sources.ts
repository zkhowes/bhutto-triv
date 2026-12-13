export interface FactEvidence {
  source: string;
  excerpt: string;
}

// Retrieve article leads directly and pin the cited revision. Only public topic
// titles are sent to the encyclopedia, never the players' question or answer.
export async function encyclopediaEvidence(titles: string[]): Promise<FactEvidence[]> {
  const publicTitles = titles.filter(t => t.length > 1 && t.length <= 90 && !/[|#<>:\n]/.test(t)).slice(0, 3);
  if (!publicTitles.length) return [];
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", titles: publicTitles.join("|"),
    redirects: "1", prop: "extracts|revisions|pageprops", rvprop: "ids",
    exintro: "1", explaintext: "1", exlimit: "max", exchars: "1200",
  }).toString();
  const response = await fetch(url, {
    headers: { "User-Agent": "BhuttoTrivia/1.0 (https://bwiz.zkhowes.fun)" },
    cache: "no-store", signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) return [];
  type Page = { ns: number; title: string; extract?: string; revisions?: { revid: number }[]; pageprops?: { disambiguation?: string } };
  const result: { query?: { pages?: Page[] } } = await response.json();
  return (result.query?.pages ?? []).flatMap(page => {
    const revision = page.revisions?.[0]?.revid;
    if (page.ns !== 0 || !revision || !Number.isSafeInteger(revision) || page.pageprops?.disambiguation !== undefined || !page.extract?.trim()) return [];
    return [{ source: `https://en.wikipedia.org/w/index.php?oldid=${revision}`, excerpt: page.title + "\n" + page.extract }];
  });
}
// Editorial scope for optional post-round reading. Enforce on the search tool
// AND on returned citations, since not all provider configurations filter alike.
export const FACT_SOURCES = [
  "britannica.com", "si.edu", "smithsonianmag.com", "loc.gov", "archives.gov",
  "nasa.gov", "usgs.gov", "noaa.gov", "nist.gov", "energy.gov", "nps.gov",
  "kew.org", "nhm.ac.uk", "rsc.org", "acs.org", "medlineplus.gov", "cdc.gov",
  "genome.gov", "who.int", "sciencemuseum.org.uk", "metmuseum.org", "tate.org.uk",
  "bfi.org.uk", "oscars.org", "grammy.com", "olympics.com", "baseballhall.org",
  "mlb.com", "nba.com", "nfl.com", "fifa.com", "broadwayleague.com",
  "nationalww2museum.org", "iwm.org.uk", "canada.ca", "aeaweb.org",
];


export function trustedPublisher(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      FACT_SOURCES.some(domain => url.hostname === domain || url.hostname.endsWith("." + domain));
  } catch { return false; }
}

// Read the publisher itself. Search snippets and model quotations can be
// incomplete or misattributed. Give the reviewer the most relevant paragraphs.
export async function publisherEvidence(source: string, claim: string): Promise<FactEvidence[]> {
  if (!trustedPublisher(source)) return [];
  const response = await fetch(source, {
    signal: AbortSignal.timeout(4500), redirect: "error", cache: "no-store",
    headers: { "User-Agent": "BhuttoTrivia/1.0 (https://bwiz.zkhowes.fun)", Range: "bytes=0-524287" },
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html") || !response.body) return [];
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let html = "";
  try {
    while (size < 524288) {
      const { value, done } = await reader.read();
      if (done) break;
      html += decoder.decode(value.subarray(0, 524288 - size), { stream: true });
      size += value.length;
    }
  } finally { await reader.cancel(); }
  const tokens = new Set(claim.toLowerCase().match(/[\p{L}\d]{3,}/gu));
  const passages = Array.from(html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi), match => match[1]
    .replace(/<[^>]+>/g, " ").replace(/&(?:nbsp|#160);/g, " ").replace(/&amp;/g, "&")
    .replace(/&(?:quot|#34);/g, '"').replace(/&(?:apos|#39|#x27);/g, "'").replace(/\s+/g, " ").trim());
  return passages.filter(excerpt => excerpt.length > 30 && excerpt.length < 4000).map(excerpt => ({
    excerpt, score: [...new Set(excerpt.toLowerCase().match(/[\p{L}\d]{3,}/gu))].filter(word => tokens.has(word)).length,
  })).filter(p => p.score >= 2).sort((a, b) => b.score - a.score).slice(0, 2).map(p => ({ source, excerpt: p.excerpt }));
}

// Keep a large count attached to what was counted. Equal numbers for different
// groups are a common source of false corroboration (aircrew versus pilots).
export function quantitiesAgree(text: string, passage: string): boolean {
  const normalized = (s: string) => s.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\s+/g, " ");
  const counts = normalized(text).match(/\b\d{4,} [a-z]+(?: [a-z]+)?/g) ?? [];
  return counts.every(count => {
    const n = Number.parseInt(count, 10);
    return (n > 999 && n < 2100) || normalized(passage).includes(count);
  });
}

// Eliminate mismatched quotations before accepting the semantic verdict; an
// article can mention both subjects in wholly unrelated paragraphs.
export function coversClaim(text: string, passage: string): boolean {
  const words = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(word => word.length >= 4 && !/^(that|with|from|were|have|also|which|this|their|when|these|those|only|into|them|been|more|than|what|such|known|made)$/.test(word))
    .map(word => word.replace(/(?:ing|ed|es|s)$/, "")));
  const claim = words(text);
  const evidence = words(passage);
  return claim.size > 0 && [...claim].filter(w => evidence.has(w)).length >= Math.ceil(claim.size / 2);
}
