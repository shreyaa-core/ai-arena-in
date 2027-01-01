import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import fs from "node:fs";

const CITY_GAME = path.resolve(import.meta.dirname, "../godot/build/web");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png" };

/** Serves the exported Godot game at /city-game/, and copies it into the finished site. */
function cityGame() {
  let outDir = "";
  return {
    name: "city-game",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use("/city-game", (req, res) => {
        const name = path.basename(new URL(req.url, "http://local").pathname) || "index.html";
        const file = path.join(CITY_GAME, name);
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
          res.statusCode = 404;
          return res.end();
        }
        res.setHeader("Content-Type", TYPES[path.extname(name)] || "application/octet-stream");
        res.setHeader("Content-Length", fs.statSync(file).size);
        if (req.method === "HEAD") return res.end();
        return fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      if (outDir && fs.existsSync(path.join(CITY_GAME, "index.html"))) {
        fs.cpSync(CITY_GAME, path.join(outDir, "city-game"), {
          recursive: true,
          filter: (from) => !from.endsWith(".import"),
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), cityGame()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "react-router-dom"],
          "three-vendor": ["three", "@react-three/fiber", "@react-three/drei", "three-stdlib"],
          "rapier-vendor": ["@react-three/rapier", "@dimforge/rapier3d-compat"],
          "ui-vendor": ["lucide-react", "sonner"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
      "/socket.io": {
        target: "http://localhost:5000",
        ws: true,
      },
    },
  },
});
