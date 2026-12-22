import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Animate loading progress bar and play cinematic close-zoom exit into the live 3D lobby
(function runArenaLoaderExit() {
  const loader = document.getElementById("ai-arena-loader");
  if (!loader) return;
  const fill = document.getElementById("ai-arena-loader-fill");
  const pct = document.getElementById("ai-arena-loader-pct");

  let progress = 18;
  const timer = window.setInterval(() => {
    progress = Math.min(100, progress + (progress < 72 ? 18 : 14));
    if (fill) fill.style.width = `${progress}%`;
    if (pct) pct.textContent = `${progress}%`;

    if (progress >= 100) {
      window.clearInterval(timer);
      window.setTimeout(() => {
        loader.classList.add("is-exiting");
        window.setTimeout(() => {
          loader.remove();
        }, 880);
      }, 180);
    }
  }, 150);
})();
