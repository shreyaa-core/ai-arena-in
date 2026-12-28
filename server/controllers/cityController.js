import { z } from "zod";
import { env } from "../config/env.js";
import { findUserById } from "../repositories/userRepository.js";
import { saveCityRound } from "../services/city/cityResults.js";
import { isResultGenuine, makePass } from "../services/city/signature.js";

const roundSchema = z.object({
  id: z.string().uuid(),
  seconds: z.number().int().min(0).max(7200),
  fighters: z.number().int().min(2).max(40),
  players: z
    .array(
      z.object({
        id: z.string().uuid(),
        eliminations: z.number().int().min(0).max(40),
        place: z.number().int().min(1).max(40),
        seconds: z.number().int().min(0).max(7200),
      }),
    )
    .min(1)
    .max(40),
});

/** Lets a signed-in player show the match server who they are. */
export async function getPass(req, res, next) {
  try {
    if (!env.cityGameSecret) {
      return res.status(503).json({ error: "The city game has no sign-in on this server", code: "CITY_SIGN_IN_OFF" });
    }
    const user = await findUserById(req.user.id);
    if (!user?.is_active) return res.status(403).json({ error: "This account cannot play" });
    return res.json({ pass: makePass({ id: user.id, name: user.alias || "Player" }, env.cityGameSecret) });
  } catch (err) {
    return next(err);
  }
}

/** Only match servers can call this: they sign what they send. */
export async function reportRound(req, res, next) {
  try {
    const genuine = isResultGenuine(
      { body: req.rawBody, time: req.get("x-city-time"), signature: req.get("x-city-signature") },
      env.cityGameSecret,
    );
    if (!genuine) return res.status(401).json({ error: "Not signed by a match server" });
    const parsed = roundSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid round" });
    return res.json(await saveCityRound(parsed.data));
  } catch (err) {
    return next(err);
  }
}
