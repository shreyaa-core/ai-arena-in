import { withTransaction } from "../../config/db.js";
import { matchRewards } from "../rewards/matchRewards.js";

export const CITY_MAP = "kolkata-esplanade";

/**
 * Saves one finished round and rewards its players. The match server repeats a report
 * when it hears no answer; the round's id makes sure each round counts once.
 */
export async function saveCityRound(round, db = { withTransaction }) {
  return db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO game_matches (id, mode, map_id, status, started_at, ended_at, summary_json)
       VALUES ($1, 'battle-royale', $2, 'finished', NOW() - make_interval(secs => $3), NOW(), $4::jsonb)
       ON CONFLICT (id) DO NOTHING RETURNING id`,
      [round.id, CITY_MAP, round.seconds, JSON.stringify({ seconds: round.seconds, fighters: round.fighters })],
    );
    if (!rows.length) return { saved: 0, repeated: true };

    let saved = 0;
    // Always in the same order, so two rounds that end together never wait for each other
    for (const player of [...round.players].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const { xpAwarded, creditsAwarded, gameplayScore } = matchRewards({
        kills: player.eliminations,
        won: player.place === 1,
      });
      // From `users`, so an account that was deleted meanwhile does not spoil it for the others
      const added = await client.query(
        `INSERT INTO match_participants (match_id, user_id, kills, gameplay_score, xp_awarded, credits_awarded, placement, survived_seconds)
         SELECT $1, id, $3, $4, $5, $6, $7, $8 FROM users WHERE id = $2 AND is_active
         ON CONFLICT DO NOTHING RETURNING user_id`,
        [round.id, player.id, player.eliminations, gameplayScore, xpAwarded, creditsAwarded, player.place, player.seconds],
      );
      if (!added.rows.length) continue;
      await client.query(
        `UPDATE player_progress SET xp = xp + $2, coins = coins + $3, updated_at = NOW() WHERE user_id = $1`,
        [player.id, xpAwarded, creditsAwarded],
      );
      saved += 1;
    }
    return { saved, repeated: false };
  });
}
