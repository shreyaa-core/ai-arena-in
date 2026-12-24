# AI ARENA — Windows PC Packaging Guide (Phase 10 / Tauri)

This project shares **one single React + Vite + Three.js codebase** between Browser and Windows PC (Tauri). No game logic is duplicated.

---

## 1. Local Environment Prerequisite Check (Verified 2026-12-24)

| Prerequisite | Status | Notes |
|---|---|---|
| **Microsoft Edge WebView2 Runtime** | ✅ Installed | Verified via registry key |
| **Node.js** | ✅ `v24.21.0` | Ready for Vite & Tauri CLI |
| **Rust (`rustc`) / Cargo (`cargo`)** | ❌ Not installed | Required to compile the Windows `.exe`/`.msi` installer |

> **Honest Status:** Because Rust/Cargo is not installed on this machine yet, the **Tauri project configuration (`src-tauri/`), shared platform adapter, and WebGL benchmark probe** are prepared and verified, while compiling the actual `.msi` / `.exe` installer requires installing Rustup first.

---

## 2. How to Build the Windows Installer

1. Install Rust (MSVC toolchain) from [https://rustup.rs](https://rustup.rs) and restart your terminal.
2. Convert the square app icon to `src-tauri/icons/icon.ico` & `icon.png`.
3. Install Tauri CLI in the repo root (or run via `npx`):
   ```powershell
   npx @tauri-apps/cli@latest build
   ```
4. Outputs (configured in `src-tauri/tauri.conf.json`):
   - `src-tauri/target/release/bundle/msi/AI Arena IN_2.0.0_x64_en-US.msi`
   - `src-tauri/target/release/bundle/nsis/AI Arena IN_2.0.0_x64-setup.exe`

---

## 3. Pre-Release WebView2 Benchmark Checklist

Do **not** assume desktop packaging automatically improves FPS. Before shipping the installer, verify on target Windows hardware:
- [ ] **WebGL2 Support:** Confirm `probeWebGLCapabilities().webgl2Supported === true`.
- [ ] **GPU Acceleration:** Confirm `rendererInfo` reports hardware GPU (not Microsoft Basic Render Driver / SwiftShader).
- [ ] **Mouse Pointer Lock:** Verify click-to-lock, smooth FPS/TPS rotation, and `ESC` unlock inside `/training` and `/neon-district`.
- [ ] **Input Handling:** Confirm `WASD`, `SHIFT`, `CTRL`, `SPACE`, `V`, `C`, `1–5`, `R`, `LMB`, `RMB` work with zero focus loss.
- [ ] **Frame Rate & Memory:** Compare FPS & Task Manager RAM against Chrome/Edge across `Low` / `Medium` / `High` presets.
- [ ] **Update Strategy:** Host signed release manifests on GitHub Releases and enable `@tauri-apps/plugin-updater` once code-signing keys are configured.
