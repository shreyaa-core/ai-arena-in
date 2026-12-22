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

function MatchLoadingFallback({ label = "Deploying to Bharat Sector..." }) {
  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#070A0F]">
      <img
        src="/assets/loading-bg.jpg"
        alt="AI Arena Bharat Sector Ops"
        className="arena-loader-bg"
      />
      <div className="arena-loader-vignette" />
      <div className="arena-loader-bar-dock">
        <div className="arena-loader-track">
          <div className="arena-loader-fill w-3/4 animate-pulse" />
        </div>
        <div className="arena-loader-text">
          <span>{label}</span>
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
      <Suspense fallback={<MatchLoadingFallback label="Entering Home Universe..." />}>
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
