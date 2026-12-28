// Starts the matchmaker of the city game with the settings in .env:
//   npm run matchmaker            this computer only
//   npm run matchmaker -- --address=*   anyone who can reach this computer
// Set CITY_GAME_PROGRAM if the game is somewhere else than godot/build.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const settings = path.join(root, ".env");
if (fs.existsSync(settings)) process.loadEnvFile(settings);

const program = process.env.CITY_GAME_PROGRAM || path.join(root, "godot/build/windows/AIArena.exe");
if (!fs.existsSync(program)) {
  console.error(`The game is not at ${program}. Export it first, see godot/README.md.`);
  process.exit(1);
}
if (!process.env.CITY_GAME_SECRET) {
  console.log("CITY_GAME_SECRET is not set in .env: everyone plays as a guest and nothing is saved.");
}

// The game gets only what it needs, not the other secrets in .env
const { PATH, SystemRoot, APPDATA, LOCALAPPDATA, USERPROFILE, TEMP, HOME } = process.env;
const { CITY_GAME_SECRET, CITY_GAME_WEBSITE } = process.env;
const wishes = process.argv.slice(2);
const address = wishes.some((one) => one.startsWith("--address=")) ? [] : ["--address=127.0.0.1"];
const game = spawn(program, ["--headless", "--", "--matchmaker", ...address, ...wishes], {
  stdio: "inherit",
  env: { PATH, SystemRoot, APPDATA, LOCALAPPDATA, USERPROFILE, TEMP, HOME, CITY_GAME_SECRET, CITY_GAME_WEBSITE },
});
game.on("exit", (code) => process.exit(code ?? 0));
