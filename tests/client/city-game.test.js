import { describe, expect, it } from "vitest";
import { CHARACTER_ARCHETYPES } from "../../client/src/data/armory.js";
import { cityGameSrc, matchmakerUrl } from "../../client/src/utils/cityGame.js";

describe("opening the city game", () => {
  it("hands over who is playing", () => {
    expect(cityGameSrc({ base: "/city-game", name: "Asha & Co", character: "leo", match: "ws://h:4190" })).toBe(
      "/city-game/index.html?name=Asha+%26+Co&character=leo&match=ws%3A%2F%2Fh%3A4190",
    );
  });
  it("hands over the pass where servers do not see it, and only with a match", () => {
    expect(cityGameSrc({ base: "/g", match: "ws://h:1", pass: "ab.cd" })).toBe("/g/index.html?match=ws%3A%2F%2Fh%3A1#pass=ab.cd");
    expect(cityGameSrc({ base: "/g", pass: "ab.cd" })).toBe("/g/index.html?");
  });
  it("knows every character by the name the game uses", () => {
    const names = CHARACTER_ARCHETYPES.map((one) => new URLSearchParams(cityGameSrc({ base: "/g", character: one.id }).split("?")[1]).get("character"));
    expect(names.sort()).toEqual(["aisha", "ananya", "kenji", "leo", "vikram"]);
  });
  it("only uses a matchmaker the page may reach", () => {
    expect(matchmakerUrl({ protocol: "http:", hostname: "localhost" }, "")).toBe("ws://localhost:4190");
    expect(matchmakerUrl({ protocol: "https:", hostname: "site.app" }, "")).toBe("");
    expect(matchmakerUrl({ protocol: "https:", hostname: "site.app" }, "wss://play.site.app")).toBe("wss://play.site.app");
  });
});
