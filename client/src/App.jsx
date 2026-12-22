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
    <div className="relative flex h-screen w-screen flex-col items-center justify-end overflow-hidden bg-[#070A0F] pb-10 text-[#E6EBF2]">
      <img
        src="/assets/loading-bg.jpg"
        alt="AI Arena Bharat Sector Ops"
        className="absolute inset-0 h-full w-full scale-105 object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#070A0F]/95 via-[#070A0F]/35 to-transparent" />
      <div className="relative z-10 flex flex-col items-center gap-2.5">
        <div className="h-2.5 w-[min(420px,80vw)] -skew-x-20 overflow-hidden border border-[#F2A900]/80 bg-[#0A0E16]/85 shadow-[0_0_16px_rgba(242,169,0,0.28)]">
          <div className="h-full w-3/4 animate-pulse bg-gradient-to-r from-[#D97706] via-[#F2A900] to-[#FDE047]" />
        </div>
        <div className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#FDE68A]">
          Deploying to Bharat Sector...
        </div>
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
