interface EditorialFact {
  topic: RegExp;
  alreadyCovered: RegExp;
  text: string;
  source: string;
  corroboratingSource: string;
}

// Both publishers support the complete card. Topic matching is local and does
// not send a player's prompt, answer, or any other game data to a publisher.
const facts: EditorialFact[] = [
  {
    topic: /\b(?:periodic table|chemical elements|mendeleev)\b/,
    alreadyCovered: /(?:gaps?|blank spaces?|undiscovered|missing elements)/,
    text: "Dmitri Mendeleev left spaces in his periodic table for elements that nobody had discovered yet.",
    source: "https://www.sciencehistory.org/stories/magazine/an-element-of-order/",
    corroboratingSource: "https://www.acs.org/content/dam/acsorg/education/resources/highschool/chemmatters/documents/the-periodic-table-turns-150.pdf#page=3",
  },
  {
    topic: /\b(?:summer olympics|olympics|olympic games|olympic medals?)\b/,
    alreadyCovered: /(?:paintings?|sculptures?|art competitions?|architecture)/,
    text: "Painting and sculpture once earned Olympic medals. Both were events in the art competitions held between 1912 and 1948.",
    source: "https://library.olympics.com/digitalCollection/DigitalCollectionAttachmentDownloadHandler.ashx?documentId=2953290&parentDocumentId=2953288&skipCopyright=true&skipWatermark=true#page=3",
    corroboratingSource: "https://www.olympedia.org/sports/ART",
  },
  {
    topic: /\b(?:summer olympics|olympics|olympic games|olympic medals?)\b/,
    alreadyCovered: /(?:winans|shooting|sculptures?|trotter)/,
    text: "Walter Winans earned Olympic medals in shooting and in sculpture. His gold-medal sculpture was titled An American Trotter.",
    source: "https://digital.la84.org/digital/api/collection/p17103coll10/id/3708/download#page=1",
    corroboratingSource: "https://www.olympedia.org/results/920004",
  },
  {
    topic: /\b(?:baseball|major league baseball|world series)\b/,
    alreadyCovered: /(?:mud|gloss|blackburne)/,
    text: "Major-league baseballs get dirty before they enter a game. Mud rubbed into the leather takes the gloss off each new ball.",
    source: "https://baseballhall.org/discover/lena-blackburne-rubbing-mud-a-secret-of-the-game",
    corroboratingSource: "https://www.mlb.com/news/inside-the-clubhouse-mud-rub/c-107166472",
  },
  {
    topic: /\b(?:electric vehicles?|electric cars?|electric automobiles?)\b/,
    alreadyCovered: /(?:taxis?|taxicabs?|electric cabs?)/,
    text: "Battery-powered taxis carried passengers through New York City while horse-drawn traffic still filled its streets in the late nineteenth century.",
    source: "https://www.energy.gov/articles/history-electric-car",
    corroboratingSource: "https://time.com/4018590/brief-history-nyc-cabs/",
  },
  {
    topic: /\b(?:d day|normandy landings?|operation overlord)\b/,
    alreadyCovered: /(?:weather|postponed|june 5|delay)/,
    text: "The Normandy landings were scheduled for June 5. Bad weather pushed D-Day back to June 6.",
    source: "https://www.archives.gov/publications/prologue/2014/spring/d-day-ok-well-go",
    corroboratingSource: "https://www.iwm.org.uk/sites/default/files/files/2023-10/second_world_war_galleries_large_print.pdf#page=96",
  },
  {
    topic: /\b(?:tree rings?|tree species|dendrochronology)\b/,
    alreadyCovered: /(?:crossdating|overlapping|match.*rings|building timbers)/,
    text: "Wood from old buildings can extend a tree-ring calendar. Researchers line up the pattern of wide and narrow rings where two pieces of wood overlap in time.",
    source: "https://www.nps.gov/articles/000/tree-rings.htm",
    corroboratingSource: "https://kkh.ltrr.arizona.edu/kkh/natsgc/PDFs-2010/Intro-to-Tree-Rings-2010.pdf#page=30",
  },
  {
    topic: /\b(?:taylor swift)\b/,
    alreadyCovered: /(?:speak now|songwrit|co writ)/,
    text: "Taylor Swift wrote every song on the original 2010 edition of Speak Now herself.",
    source: "https://www.grammy.com/artists/taylor-swift/15450/",
    corroboratingSource: "https://www.theguardian.com/music/ng-interactive/2026/jun/12/taylor-swift-20-years-pop-culture-star-debut",
  },
  {
    topic: /\b(?:boy scouts?|scout movement|baden powell)\b/,
    alreadyCovered: /(?:brownsea|experimental camp)/,
    text: "Before he published Scouting for Boys, Robert Baden-Powell tried out his ideas at a camp on Brownsea Island in 1907.",
    source: "https://www.scout.org/who-we-are/scout-movement/scoutings-history",
    corroboratingSource: "https://www.nationaltrust.org.uk/visit/dorset/brownsea-island/history-of-brownsea-island",
  },
  {
    topic: /\b(?:kentucky derby|churchill downs)\b/,
    alreadyCovered: /(?:ben brush|shortened|distance)/,
    text: "When the Kentucky Derby shortened its course from a mile and a half to a mile and a quarter in 1896, Ben Brush won the first race at the new distance.",
    source: "https://www.kentuckyderby.com/about/",
    corroboratingSource: "https://www.pbs.org/wgbh/roadshow/episodes/churchill-downs-racetrack-hour-3/",
  },
  {
    topic: /\b(?:apollo 11|moon landing|lunar landing|apollo program)\b/,
    alreadyCovered: /(?:airstream|trailer|quarantine)/,
    text: "After splashdown, the Apollo 11 astronauts stayed in an Airstream trailer that NASA had converted into quarantine quarters.",
    source: "https://airandspace.si.edu/stories/editorial/want-insiders-view-national-air-and-space-museum-let-us-tell-you-story",
    corroboratingSource: "https://www.nasa.gov/history/50-years-ago-one-month-til-apollo-11-liftoff/",
  },
  {
    topic: /\b(?:hokusai|great wave off kanagawa|the great wave)\b/,
    alreadyCovered: /(?:fuji|mountain)/,
    text: "Look past the boats in Hokusai’s Great Wave and you can see Mount Fuji. The print belongs to his series of views of the mountain.",
    source: "https://www.metmuseum.org/essays/hokusai-great-wave",
    corroboratingSource: "https://www.fujibi.or.jp/en/collection/artwork/03628/",
  },
  {
    topic: /\b(?:celsius|fahrenheit)\b/,
    alreadyCovered: /(?:original|backward|freezing point|boiling point)/,
    text: "Anders Celsius’s own thermometer counted downward as water heated up. Freezing water read 100 degrees and boiling water read zero.",
    source: "https://www.uu.se/en/about-uu/history/prominent-people/anders-celsius",
    corroboratingSource: "https://www.nist.gov/si-redefinition/kelvin/kelvin-history",
  },
  {
    topic: /\b(?:coffee|arabica)\b/,
    alreadyCovered: /(?:seeds?|cherry|cherries)/,
    text: "A ripe Arabica coffee fruit usually holds a pair of seeds. Those two seeds are what we call coffee beans.",
    source: "https://edis.ifas.ufl.edu/publication/HS306/pdf#page=2",
    corroboratingSource: "https://www3.ctahr.hawaii.edu/oc/freepubs/pdf/coffee08.pdf#page=35",
  },
  {
    topic: /\b(?:ski resorts?|ski lifts?|chairlifts?|downhill skiing)\b/,
    alreadyCovered: /(?:banana|curran|chairlift invention)/,
    text: "James Curran adapted a system for carrying bananas aboard ships when he designed a chairlift for skiers.",
    source: "https://www.up.com/news/heritage/tr071719-ski-lift",
    corroboratingSource: "https://www.sunvalley.com/about",
  },
  {
    topic: /\b(?:enola gay|b 29 bomber)\b/,
    alreadyCovered: /(?:mother|tibbets)/,
    text: "Enola Gay was a person’s name before it appeared on the B-29. Pilot Paul Tibbets named the aircraft after his mother.",
    source: "https://airandspace.si.edu/collection-objects/boeing-b-29-superfortress-enola-gay/nasm_A19500100000",
    corroboratingSource: "https://npgallery.nps.gov/GetAsset/e4a9c94a-7aa2-4ed0-a5c8-b168d579d224/#page=13",
  },
  {
    topic: /\b(?:honey ?bees?|waggle dance)\b/,
    alreadyCovered: /(?:waggle|direction|angle)/,
    text: "A honey bee can give directions on a vertical honeycomb. In its waggle dance, a straight run upward points other bees toward food in the direction of the sun.",
    source: "https://www.ars.usda.gov/arsuserfiles/60360510/publications/Barron_et_al-2007%28M-4173%29.pdf#page=2",
    corroboratingSource: "https://www.pbs.org/wgbh/nova/bees/dancesdire.html",
  },
  {
    topic: /\b(?:pulp fiction|quentin tarantino)\b/,
    alreadyCovered: /(?:palme|cannes)/,
    text: "Pulp Fiction took the top prize at Cannes in 1994. The festival awarded Quentin Tarantino’s film the Palme d’Or.",
    source: "https://www.festival-cannes.com/en/f/pulp-fiction/",
    corroboratingSource: "https://www.bfi.org.uk/film/bd809f0e-d695-558b-bba3-cbdfbda41820/pulp-fiction",
  },
  {
    topic: /\b(?:world war i|world war one|first world war|wwi)\b/,
    alreadyCovered: /(?:christmas|truce|souvenirs?)/,
    text: "During the Christmas truce of 1914, some British and German soldiers met between their trenches to exchange keepsakes.",
    source: "https://exhibitions.theworldwar.org/christmas-truce/incidents/46/we-had-a-rather-sad-occurrence-on-christmas-day",
    corroboratingSource: "https://ww1.nam.ac.uk/1331/news/christmas-truce/",
  },
  {
    topic: /\b(?:ski resorts?|ski lifts?|chairlifts?|downhill skiing)\b/,
    alreadyCovered: /(?:roller skates?|truck|omaha)/,
    text: "An early ski chairlift got a road test in Omaha. Engineers used a truck and roller skates to try the pickup motion on dry land.",
    source: "https://www.up.com/news/heritage/ski-lift-exhibit-it-230115",
    corroboratingSource: "https://pnwc-nrhs.org/Trainmaster2012/TM-2012-02.pdf#page=4",
  },
];

function normalize(text: string) {
  return text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

export function editorialFact(question: string, answer: string) {
  const prompt = normalize(question);
  const key = normalize(answer);
  // Do not turn personal anecdotes, wordplay or references inside a title into
  // an unrelated public-topic card. Ambiguous prompts can have an empty recap.
  if (!prompt || !key) return null;
  if (/\b(?:coffee table|coffee tables|coffee cup|computer science olympiad|sales olympics|office olympics|baseball cap|baseball caps)\b/.test(prompt)) return null;
  if (/\b(?:my|our|your|family|grandma|grandpa|mom|dad|coworker|inside joke|classmate|nephew|niece|grandfather|grandmother|favorite|favourite|elementary school|riddle|brain teaser|anagram|rhymes?|wordplay|fictional|nickname|stage name|code name)\b/.test(prompt)) return null;
  const subjects = prompt + " " + key;
  // A key can identify the topic of an otherwise generic question. Require the
  // whole key in this case to avoid picking up incidental words in a long answer.
  const matches = facts.filter(fact => fact.topic.test(prompt));
  const topicFacts = matches.length ? matches : facts.filter(fact => key.match(fact.topic)?.[0] === key);
  const candidates = topicFacts.filter(fact => !fact.alreadyCovered.test(subjects));
  if (!candidates.length) return null;
  // Replays resolve to the same entry, independent of the round ID or date.
  let hash = 0;
  for (const char of subjects) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  hash ^= hash >>> 16;
  const { text, source, corroboratingSource } = candidates[(hash >>> 0) % candidates.length];
  return { text, source, corroboratingSource };
}
