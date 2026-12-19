import { z } from "zod";
import { query, withTransaction } from "../config/db.js";
import { fetchLeaderboard, fetchPlayerStateSnapshot } from "../repositories/gameRepository.js";
import {
  recordFormalAssessment,
  recordMissionAttempt,
  unlockSkillNode,
} from "../services/progression/progressionService.js";
import { claimDailyReward, purchaseShopItem } from "../services/rewards/rewardService.js";
import { assessmentSubmitSchema, attemptSchema, shopPurchaseSchema } from "../validators/schemas.js";

export async function getGameState(req, res, next) {
  try {
    const snapshot = await fetchPlayerStateSnapshot(req.user.id);
    return res.json(snapshot);
  } catch (err) {
    return next(err);
  }
}

export async function submitAttempt(req, res, next) {
  try {
    const parsed = attemptSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid mission attempt payload", issues: parsed.error.issues });
    }
    const progress = await recordMissionAttempt(req.user.id, parsed.data);
    return res.status(201).json({ progress });
  } catch (err) {
    return next(err);
  }
}

export async function submitAssessment(req, res, next) {
  try {
    const parsed = assessmentSubmitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid assessment payload", issues: parsed.error.issues });
    }
    const assessment = await recordFormalAssessment(req.user.id, parsed.data);
    return res.status(201).json({ assessment });
  } catch (err) {
    return next(err);
  }
}

export async function listShopCatalog(_req, res, next) {
  try {
    const { rows } = await query(`SELECT id, name, slot, price_coins, description, metadata_json FROM items ORDER BY price_coins ASC`);
    return res.json({ items: rows });
  } catch (err) {
    return next(err);
  }
}

export async function buyShopItem(req, res, next) {
  try {
    const parsed = shopPurchaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid shop purchase request" });
    }
    const result = await purchaseShopItem({
      userId: req.user.id,
      itemId: parsed.data.itemId,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function claimDailyBonus(req, res, next) {
  try {
    const result = await claimDailyReward(req.user.id);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function unlockSkill(req, res, next) {
  try {
    const skillId = req.body?.skillId;
    if (!skillId || typeof skillId !== "string") {
      return res.status(400).json({ error: "skillId required" });
    }
    const result = await unlockSkillNode(req.user.id, skillId);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function getLeaderboard(_req, res, next) {
  try {
    const rows = await fetchLeaderboard(50);
    return res.json({ entries: rows });
  } catch (err) {
    return next(err);
  }
}

const loadoutSchema = z.object({
  characterArchetype: z.string().min(1).max(48).default("male-operator"),
  skinTone: z.string().max(16).default("#D6A582"),
  hairStyle: z.string().max(32).default("tactical-short"),
  outfitId: z.string().max(64).default("outfit-olive-recon"),
  primaryWeaponId: z.string().max(64).default("weapon-mk18"),
  secondaryWeaponId: z.string().max(64).default("weapon-p226"),
  armorId: z.string().max(64).default("armor-kevlar-1"),
});

export async function getEquipmentCatalog(_req, res, next) {
  try {
    const { rows } = await query(`SELECT id, name, slot, tier, price_credits, description, stats_json FROM equipment_catalog ORDER BY tier ASC, price_credits ASC`);
    return res.json({ equipment: rows });
  } catch (err) {
    return next(err);
  }
}

export async function savePlayerLoadout(req, res, next) {
  try {
    const parsed = loadoutSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid loadout payload" });
    }
    const d = parsed.data;
    await query(
      `INSERT INTO player_loadouts (user_id, character_archetype, skin_tone, hair_style, outfit_id, primary_weapon_id, secondary_weapon_id, armor_id, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         character_archetype = EXCLUDED.character_archetype,
         skin_tone = EXCLUDED.skin_tone,
         hair_style = EXCLUDED.hair_style,
         outfit_id = EXCLUDED.outfit_id,
         primary_weapon_id = EXCLUDED.primary_weapon_id,
         secondary_weapon_id = EXCLUDED.secondary_weapon_id,
         armor_id = EXCLUDED.armor_id,
         updated_at = NOW()`,
      [req.user.id, d.characterArchetype, d.skinTone, d.hairStyle, d.outfitId, d.primaryWeaponId, d.secondaryWeaponId, d.armorId],
    );
    return res.json({ saved: true, loadout: d });
  } catch (err) {
    return next(err);
  }
}

const matchCompleteSchema = z.object({
  mode: z.enum(["solo-survival", "training-ground", "battle-royale", "squad", "ranked", "mission"]).default("solo-survival"),
  mapId: z.string().max(48).default("sector-zero-outpost"),
  kills: z.number().int().min(0).max(30).default(0),
  tasksUnlocked: z.number().int().min(0).max(20).default(0),
  aeiMatchScore: z.number().int().min(0).max(100).default(0),
  survivedSeconds: z.number().int().min(0).max(7200).default(0),
  placement: z.number().int().min(1).max(32).default(1),
  won: z.boolean().default(false),
});

export async function completeMatch(req, res, next) {
  try {
    const parsed = matchCompleteSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid match summary payload" });
    }
    const m = parsed.data;
    const xpAwarded = Math.min(350, m.kills * 18 + m.tasksUnlocked * 15 + (m.won ? 80 : 25));
    const creditsAwarded = Math.min(200, m.kills * 10 + m.tasksUnlocked * 10 + (m.won ? 45 : 10));
    const gameplayScore = Math.min(100, m.kills * 12 + m.tasksUnlocked * 8 + (m.won ? 30 : 10));

    const matchRecord = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO game_matches (mode, map_id, status, host_user_id, ended_at, summary_json)
         VALUES ($1,$2,'finished',$3,NOW(),$4::jsonb) RETURNING id`,
        [m.mode, m.mapId, req.user.id, JSON.stringify(m)],
      );
      const matchId = rows[0].id;
      await client.query(
        `INSERT INTO match_participants (match_id, user_id, kills, tasks_unlocked, gameplay_score, aei_match_score, xp_awarded, credits_awarded, placement, survived_seconds)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [matchId, req.user.id, m.kills, m.tasksUnlocked, gameplayScore, m.aeiMatchScore, xpAwarded, creditsAwarded, m.placement, m.survivedSeconds],
      );
      await client.query(
        `UPDATE player_progress SET xp = xp + $2, coins = coins + $3, updated_at = NOW() WHERE user_id = $1`,
        [req.user.id, xpAwarded, creditsAwarded],
      );
      return { matchId, xpAwarded, creditsAwarded, gameplayScore };
    });

    return res.status(201).json(matchRecord);
  } catch (err) {
    return next(err);
  }
}
