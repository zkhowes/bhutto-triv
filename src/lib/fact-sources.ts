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
