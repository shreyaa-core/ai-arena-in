// Exports the browser version of the city game and records which graphics programs it
// needs, so that its page can prepare them ahead (godot/web/graphics.mjs).
//   npm run export:web                  export and record
//   npm run export:web -- --record-only only record, after an export from the editor
// Needs GODOT (the engine, default "godot") and Chrome (CHROME, if in an unusual place).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pack } from "../godot/web/graphics.mjs";

const root = path.resolve(import.meta.dirname, "..");
const project = path.join(root, "godot");
const build = path.join(project, "build/web");
const list = path.join(build, "graphics.json");
const GODOT = process.env.GODOT || "godot";
const CHROME =
  process.env.CHROME ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find((one) => fs.existsSync(one));
const MATCH_PORT = 4299;
const SECONDS = 45; // Until a round has started and everything was seen once

if (!process.argv.includes("--record-only")) {
  fs.mkdirSync(build, { recursive: true });
  const { status, error } = spawnSync(GODOT, ["--headless", "--path", project, "--export-release", "Web", "build/web/index.html"], { stdio: "inherit" });
  if (status !== 0) throw error || new Error(`The export failed (${status})`);
}
fs.copyFileSync(path.join(project, "web/graphics.mjs"), path.join(build, "graphics.mjs"));
fs.rmSync(list, { force: true }); // Belongs to the build before
if (!CHROME) throw new Error("Chrome was not found, so the game will start slowly. Set CHROME and run this again.");

/** Runs in the page before the game: notes each program the game makes. */
function watch() {
  const gl = WebGL2RenderingContext.prototype;
  const made = new Map();
  const sources = new Map();
  window.programs = [];
  window.extensions = [];
  const wrap = (name, note) => {
    const original = gl[name];
    gl[name] = function (...args) {
      const result = original.apply(this, args);
      note(args, result);
      return result;
    };
  };
  wrap("getExtension", ([name]) => window.extensions.includes(name) || window.extensions.push(name));
  wrap("createShader", ([type], shader) => sources.set(shader, [type, ""]));
  wrap("shaderSource", ([shader, text]) => (sources.get(shader)[1] = text));
  wrap("createProgram", (_, program) => made.set(program, { shaders: [], names: [], feedback: null }));
  wrap("attachShader", ([program, shader]) => made.get(program).shaders.push(sources.get(shader)));
  wrap("bindAttribLocation", ([program, place, name]) => made.get(program).names.push([place, name]));
  wrap("transformFeedbackVaryings", ([program, names, mode]) => (made.get(program).feedback = [names, mode]));
  wrap("linkProgram", ([program]) => window.programs.push(made.get(program)));
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm" };
const site = http.createServer((req, res) => {
  const file = path.join(build, path.basename(new URL(req.url, "http://local").pathname));
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Content-Length": fs.statSync(file).size });
  return fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => site.listen(0, "127.0.0.1", resolve));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ai-arena-record-"));
const match = spawn(GODOT, ["--headless", "--path", project, "res://net/server.tscn", "--", `--port=${MATCH_PORT}`, "--address=127.0.0.1", "--opponents=9"], { stdio: "ignore" });
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--ignore-gpu-blocklist", "--window-size=1280,720", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
try {
  const browser = await new Promise((resolve, reject) => {
    let said = "";
    chrome.stderr.on("data", (text) => {
      said += text;
      const found = said.match(/ws:\/\/\S+/);
      if (found) resolve(found[0]);
    });
    chrome.on("error", reject);
    chrome.on("exit", () => reject(new Error("Chrome closed")));
  });
  const pages = await (await fetch(`http://${new URL(browser).host}/json`)).json();
  const line = new WebSocket(pages.find((one) => one.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve) => line.addEventListener("open", resolve));
  let number = 0;
  const ask = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++number;
      const hear = ({ data }) => {
        const answer = JSON.parse(data);
        if (answer.id !== id) return;
        line.removeEventListener("message", hear);
        resolve(answer.result);
      };
      line.addEventListener("message", hear);
      line.send(JSON.stringify({ id, method, params }));
    });
  await ask("Page.enable");
  await ask("Page.addScriptToEvaluateOnNewDocument", { source: `(${watch})()` });
  const wishes = new URLSearchParams({ name: "Recorder", character: "leo", match: `ws://127.0.0.1:${MATCH_PORT}` });
  await ask("Page.navigate", { url: `http://127.0.0.1:${site.address().port}/index.html?${wishes}` });
  console.log(`Playing for ${SECONDS} seconds to see what the game draws…`);
  await new Promise((resolve) => setTimeout(resolve, SECONDS * 1000));
  const { result } = await ask("Runtime.evaluate", { expression: "JSON.stringify([window.programs, window.extensions])", returnByValue: true });
  const [programs, extensions] = JSON.parse(result.value);
  if (programs.length < 20) throw new Error(`Only ${programs.length} graphics programs were seen. Did the game start?`);
  fs.writeFileSync(list, JSON.stringify({ extensions, ...pack(programs) }));
  console.log(`${programs.length} graphics programs noted in ${path.relative(root, list)}, ${Math.round(fs.statSync(list).size / 1024)} KB`);
} finally {
  match.kill();
  chrome.kill();
  site.close();
  site.closeAllConnections();
  await new Promise((resolve) => setTimeout(resolve, 1000)); // Until Chrome lets go of its files
  try {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    console.warn(`Could not remove ${profile}`);
  }
}
