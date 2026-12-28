import crypto from "node:crypto";

/**
 * Signatures shared with the city game's match server (godot/net/player_pass.gd and
 * godot/net/result_post.gd). Each begins with what it is for, so that one kind never
 * passes for another.
 */
export const PASS_SECONDS = 12 * 60 * 60;
export const RESULT_SECONDS = 5 * 60;
const NAME_LENGTH = 16; // As in the game

function sign(secret, purpose, text) {
  return crypto.createHmac("sha256", secret).update(`${purpose}.`).update(text).digest("hex");
}

function isSame(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/** Proves to a match server who someone is. */
export function makePass({ id, name }, secret, now = Date.now()) {
  const text = Buffer.from(
    JSON.stringify({
      id,
      name: Array.from(name).slice(0, NAME_LENGTH).join(""),
      until: Math.floor(now / 1000) + PASS_SECONDS,
    }),
  ).toString("base64url");
  return `${text}.${sign(secret, "pass", text)}`;
}

export function signResult(body, secret, time) {
  return sign(secret, "result", Buffer.concat([Buffer.from(`${time}.`), Buffer.from(body)]));
}

/** `body` is the message exactly as it arrived. */
export function isResultGenuine({ body, time, signature }, secret, now = Date.now()) {
  if (!secret || !body || !/^\d{1,12}$/.test(time || "") || !signature) return false;
  if (Math.abs(now / 1000 - Number(time)) > RESULT_SECONDS) return false;
  return isSame(signature, signResult(body, secret, time));
}
