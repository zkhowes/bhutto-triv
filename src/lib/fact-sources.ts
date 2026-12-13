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

export function trustedFactUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password &&
      FACT_SOURCES.some(host => url.hostname === host || url.hostname.endsWith("." + host));
  } catch { return false; }
}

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
