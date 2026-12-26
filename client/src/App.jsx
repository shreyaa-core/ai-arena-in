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

const CityGameScreen = lazy(() =>
  import("./components/game3d/CityGameScreen.jsx").then((m) => ({
    default: m.CityGameScreen,
  })),
);

const RenderLabPreview = lazy(() =>
  import("./game/scene/RenderLabPreview.tsx").then((m) => ({
    default: m.RenderLabPreview,
  })),
);

const TrainingScene = lazy(() =>
  import("./game/scene/TrainingScene.tsx").then((m) => ({
    default: m.TrainingScene,
  })),
);

const ShootingRangeScene = lazy(() =>
  import("./game/scene/ShootingRangeScene.tsx").then((m) => ({
    default: m.ShootingRangeScene,
  })),
);

const NeonDistrictScene = lazy(() =>
  import("./game/scene/NeonDistrictScene.tsx").then((m) => ({
    default: m.NeonDistrictScene,
  })),
);

const MovementTestScene = lazy(() =>
  import("./game/scene/MovementTestScene.tsx").then((m) => ({
    default: m.MovementTestScene,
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
  if (screen === "city") {
    return (
      <Suspense fallback={<MatchLoadingFallback label="Opening the city..." />}>
        <CityGameScreen />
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
          <Route
            path="/render-lab"
            element={
              <Suspense fallback={<MatchLoadingFallback label="Loading 3D Render Lab..." />}>
                <RenderLabPreview />
              </Suspense>
            }
          />
          <Route
            path="/training"
            element={
              <Suspense fallback={<MatchLoadingFallback label="Loading Training Ground..." />}>
                <TrainingScene />
              </Suspense>
            }
          />
          <Route
            path="/shooting-range"
            element={
              <Suspense fallback={<MatchLoadingFallback label="Loading Shooting Range..." />}>
                <ShootingRangeScene />
              </Suspense>
            }
          />
          <Route
            path="/neon-district"
            element={
              <Suspense fallback={<MatchLoadingFallback label="Deploying to NEON DISTRICT..." />}>
                <NeonDistrictScene />
              </Suspense>
            }
          />
          <Route
            path="/movement-lab"
            element={
              <Suspense fallback={<MatchLoadingFallback label="Loading Movement Lab..." />}>
                <MovementTestScene />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </GameProvider>
    </BrowserRouter>
  );
}

export default App;
