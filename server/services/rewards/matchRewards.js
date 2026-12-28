/** What a finished match is worth, whichever game it was played in. */
export function matchRewards({ kills, tasksUnlocked = 0, won }) {
  return {
    xpAwarded: Math.min(350, kills * 18 + tasksUnlocked * 15 + (won ? 80 : 25)),
    creditsAwarded: Math.min(200, kills * 10 + tasksUnlocked * 10 + (won ? 45 : 10)),
    gameplayScore: Math.min(100, kills * 12 + tasksUnlocked * 8 + (won ? 30 : 10)),
  };
}
