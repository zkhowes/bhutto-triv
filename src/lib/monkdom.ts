export const camps = [
  { level: 0, name: "Trailhead" },
  { level: 10, name: "Pilgrim" },
  { level: 25, name: "Novice" },
  { level: 50, name: "Keeper" },
  { level: 100, name: "Enlightened Bhutto Monk" },
];

export type QuestGame = {
  league: string;
  game: number;
  season: number;
  correct: number;
  absent: number;
  high: number;
  low: number;
  upheld: number;
  denied: number;
};

function rank(score: number) {
  return camps.filter(c => score >= c.level).length - 1;
}

function quests(g: QuestGame) {
  return {
    "Game completed": 1,
    "Correct guesses": g.correct,
    "Question ratings": 3 * g.high - 2 * g.low,
    "Flag decisions": 3 * (g.upheld - g.denied),
    "Missed turns": -2 * g.absent,
  };
}

// Rebuild from final, chronological results so a correction can also change
// where an earlier loss hit the floor. Never write a second score ledger.
export function climb(games: QuestGame[]) {
  let score = 0;
  let previous = 0;
  for (const game of games) {
    previous = score;
    score = Math.max(0, score + Object.values(quests(game)).reduce((a, b) => a + b, 0));
  }
  const last = games.at(-1);
  const current = rank(score);
  const change = score - previous;
  const quips = change > 0
    ? ["The summit just got a little closer.", "I see fresh footprints above camp.", "Your boots have earned their tea."]
    : change < 0
      ? ["The mountain keeps the odd toll.", "A slip on the trail.", "Even monks trip over their robes."]
      : ["Camp here tonight.", "A good spot to catch your breath.", "Holding steady."];
  const greeting = current > rank(previous) ? `You reached ${camps[current].name}! `
    : current < rank(previous) ? `Back at ${camps[current].name}. You know the way up. `
    : last ? quips[games.length % quips.length] + " " : "";
  const tip = !last ? "Even a last-place finish can start your climb. Try writing a question your friends will rate four stars."
    : last.denied ? "Before throwing a flag, check the key against a source you can share."
    : last.absent ? "A small wager keeps you moving. Answer before the next round closes."
    : last.low ? "Read your question out loud. Could a friend defend a different answer?"
    : last.upheld ? "A sharp eye kept the game fair. Bring that same care to your next answer key."
    : last.high ? "Your friends liked that question. Try the same twist in a different category."
    : last.correct ? "Those guesses add up. Keep answering even when your balance hits zero."
    : "You finished the game. Next time, try a clue that rewards a good guess.";
  return { score, current, coaching: greeting + tip, last: last && {
    league: last.league, season: last.season, game: last.game, change, quests: quests(last),
  } };
}
