import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Animate single live progress bar and trigger cinematic close-zoom reveal into lobby
(function runArenaLoaderExit() {
  const loader = document.getElementById("ai-arena-loader");
  if (!loader) return;
  const fill = document.getElementById("ai-arena-loader-fill");
  const pct = document.getElementById("ai-arena-loader-pct");
  let finished = false;

  const exitLoader = () => {
    if (finished) return;
    finished = true;
    if (fill) fill.style.width = "100%";
    if (pct) pct.textContent = "100%";
    loader.classList.add("is-exiting");
    window.setTimeout(() => {
      loader.remove();
    }, 880);
  };

  let progress = 20;
  const timer = window.setInterval(() => {
    progress = Math.min(100, progress + (progress < 72 ? 20 : 14));
    if (fill) fill.style.width = `${progress}%`;
    if (pct) pct.textContent = `${progress}%`;

    if (progress >= 100) {
      window.clearInterval(timer);
      window.setTimeout(exitLoader, 160);
    }
  }, 130);

  // Safety guard: never leave loader stuck on slow devices
  window.setTimeout(() => {
    window.clearInterval(timer);
    exitLoader();
  }, 3200);
})();
