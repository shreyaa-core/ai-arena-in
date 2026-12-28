/** Where the exported Godot game is. Set VITE_CITY_GAME_URL if it is hosted elsewhere. */
export const CITY_GAME_URL = import.meta.env?.VITE_CITY_GAME_URL || "/city-game/";

/**
 * Address of the matchmaker, or "" when there is none this page may use: a page opened
 * over https can only reach wss:// addresses, so set VITE_MATCHMAKER_URL there.
 */
export function matchmakerUrl(location, configured = import.meta.env?.VITE_MATCHMAKER_URL) {
  if (configured) return configured;
  return location.protocol === "http:" ? `ws://${location.hostname}:4190` : "";
}

/** The two characters that have another name in the game; the rest are the same. */
const CHARACTERS = { "male-operator": "vikram", "female-sentinel": "ananya" };

/** Address that opens the game as this player, straight in a match if there is a matchmaker. */
export function cityGameSrc({ base = CITY_GAME_URL, name, character, match, pass }) {
  const wishes = new URLSearchParams();
  if (name) wishes.set("name", name);
  if (character) wishes.set("character", CHARACTERS[character] || character);
  if (match) wishes.set("match", match);
  // After "#", as browsers do not send that part to any server
  const proof = match && pass ? `#pass=${pass}` : "";
  return `${base.replace(/\/?$/, "/")}index.html?${wishes}${proof}`;
}
