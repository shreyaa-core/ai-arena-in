import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LobbyScreen } from "./components/lobby/LobbyScreen.jsx";
import { Toaster } from "./components/ui/sonner.jsx";
import { GameProvider, useGame } from "./context/GameContext.jsx";

const ArenaMatchContainer = lazy(() =>
  import("./components/game3d/ArenaMatchContainer.jsx").then((m) => ({
    default: m.ArenaMatchContainer,
  })),
);

const HomeUniverseScreen = lazy(() =>
  import("./components/home/HomeUniverseScreen.jsx").then((m) => ({
    default: m.HomeUniverseScreen,
  })),
);

function MatchLoadingFallback() {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#0D1014] text-[#E6EBF2]">
      <div className="font-display text-xl font-bold uppercase tracking-[0.2em] text-white">
        AI ARENA <span className="text-[#FF9933]">IN</span>
      </div>
      <div className="font-mono text-xs uppercase tracking-[0.18em] text-[#D99B26]">
        Deploying to Bharat Sector...
      </div>
    </div>
  );
}

function GameViewportRouter() {
  const { screen } = useGame();
  if (screen === "playing") {
    return (
      <Suspense fallback={<MatchLoadingFallback />}>
        <ArenaMatchContainer />
      </Suspense>
    );
  }
  if (screen === "home") {
    return (
      <Suspense fallback={<MatchLoadingFallback />}>
        <HomeUniverseScreen />
      </Suspense>
    );
  }
  return <LobbyScreen />;
}

export function App() {
  return (
    <BrowserRouter>
      <GameProvider>
        <Toaster position="top-right" />
        <Routes>
          <Route path="/" element={<GameViewportRouter />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </GameProvider>
    </BrowserRouter>
  );
}

export default App;
