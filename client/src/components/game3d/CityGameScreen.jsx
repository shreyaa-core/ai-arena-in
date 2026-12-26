import { useEffect, useState } from "react";
import { useGame } from "../../context/GameContext.jsx";
import { CITY_GAME_URL, cityGameSrc, matchmakerUrl } from "../../utils/cityGame.js";

/** The Godot game, full screen inside the website. */
export function CityGameScreen() {
  const { profile, loadout, setScreen } = useGame();
  const [state, setState] = useState("checking");
  // Kept from the first moment: a changed address would start the game again
  const [src] = useState(() =>
    cityGameSrc({
      name: profile?.alias,
      character: loadout?.characterArchetype,
      match: matchmakerUrl(window.location),
    }),
  );

  useEffect(() => {
    let gone = false;
    fetch(`${CITY_GAME_URL.replace(/\/?$/, "/")}index.pck`, { method: "HEAD" })
      .then((answer) => {
        // Sites often answer unknown addresses with their own start page
        const isGame = answer.ok && !(answer.headers.get("content-type") || "").includes("html");
        if (!gone) setState(isGame ? "ready" : "missing");
      })
      .catch(() => !gone && setState("missing"));
    return () => {
      gone = true;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-[#070A0F]">
      {state === "ready" && (
        <iframe
          title="AI Arena: Kolkata"
          src={src}
          className="h-full w-full border-0"
          allow="autoplay; fullscreen; pointer-lock; gamepad"
          onLoad={(event) => event.currentTarget.focus()}
        />
      )}
      {state === "missing" && (
        <p className="absolute inset-0 grid place-items-center px-6 text-center text-white">
          The city game is not installed on this site yet.
        </p>
      )}
      <button
        type="button"
        onClick={() => setScreen("lobby")}
        className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded bg-black/70 px-4 py-1.5 text-sm font-semibold text-white hover:bg-black"
      >
        Back to lobby
      </button>
    </div>
  );
}
