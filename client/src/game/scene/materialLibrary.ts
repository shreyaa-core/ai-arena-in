import * as THREE from "three";

/**
 * Shared PBR Material & Geometry Library for AI Arena 3D environments.
 * Uses high-craft procedural 512px CanvasTextures with proper sRGB color space,
 * anisotropy, realistic roughness/metalness, and restrained emissive accents.
 */
export const TACTICAL_PALETTE = {
  obsidianBg: "#111a2b",
  fogTint: "#162238",
  asphalt: "#232a35",
  concrete: "#566070",
  gunmetal: "#283242",
  armorTrim: "#3e4a5c",
  sidewalk: "#6b7380",
  neonYellow: "#f0b429",
  neonPurple: "#7c5cd6",
  neonBlue: "#3b9fd8",
  skyFill: "#8fb2e6",
  groundBounce: "#2a2832",
} as const;

export interface SharedMaterialLibrary {
  asphalt: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  gunmetal: THREE.MeshStandardMaterial;
  armorTrim: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  neonYellow: THREE.MeshStandardMaterial;
  neonPurple: THREE.MeshStandardMaterial;
  neonBlue: THREE.MeshStandardMaterial;
  crate: THREE.MeshStandardMaterial;
  dispose: () => void;
}

let cachedLibrary: SharedMaterialLibrary | null = null;

function safeCreateCanvas(size: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof ctx.fillRect !== "function" || typeof ctx.strokeRect !== "function") {
    return null;
  }
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

function createAsphaltTexture(): THREE.CanvasTexture | null {
  const created = safeCreateCanvas(512);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = "#262d38";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + Math.floor(i / 7) * 31) % 512;
    const lum = 30 + (i % 24);
    ctx.fillStyle = `rgb(${lum},${lum + 4},${lum + 10})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle worn tire-track streaks
  ctx.fillStyle = "rgba(12,15,22,0.22)";
  ctx.fillRect(110, 0, 62, 512);
  ctx.fillRect(340, 0, 62, 512);

  // Faint asphalt seams
  ctx.strokeStyle = "rgba(10,13,18,0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 508, 508);

  return finalizeTexture(canvas, 18, 18, true);
}

function createConcretePanelTexture(): THREE.CanvasTexture | null {
  const created = safeCreateCanvas(512);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = "#5c6573";
  ctx.fillRect(0, 0, 512, 512);

  // Micro tonal variation
  for (let i = 0; i < 4200; i++) {
    const x = (i * 89) % 512;
    const y = (i * 131) % 512;
    const shade = 82 + (i % 26);
    ctx.fillStyle = `rgb(${shade},${shade + 6},${shade + 14})`;
    ctx.fillRect(x, y, 3, 3);
  }

  // Architectural formwork panel seams
  ctx.strokeStyle = "rgba(28,34,44,0.42)";
  ctx.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Tie holes
  ctx.fillStyle = "rgba(25,30,38,0.5)";
  for (let gx = 20; gx < 512; gx += 128) {
    for (let gy = 20; gy < 512; gy += 128) {
      ctx.fillRect(gx, gy, 5, 5);
      ctx.fillRect(gx + 88, gy, 5, 5);
      ctx.fillRect(gx, gy + 88, 5, 5);
      ctx.fillRect(gx + 88, gy + 88, 5, 5);
    }
  }

  return finalizeTexture(canvas, 2, 2, true);
}

function createCorrugatedMetalTexture(): THREE.CanvasTexture | null {
  const created = safeCreateCanvas(256);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = "#3a4556";
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(x + 9, 0, 4, 256);
  }
  ctx.strokeStyle = "rgba(18,24,32,0.4)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);

  return finalizeTexture(canvas, 3, 2, true);
}

/**
 * Returns a singleton shared PBR material pool.
 */
export function getSharedMaterialLibrary(): SharedMaterialLibrary {
  if (cachedLibrary) return cachedLibrary;

  const asphaltMap = createAsphaltTexture();
  const concreteMap = createConcretePanelTexture();
  const metalMap = createCorrugatedMetalTexture();

  const asphalt = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#cfd6e2"),
    map: asphaltMap,
    roughness: 0.88,
    metalness: 0.08,
  });

  const concrete = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#d5dce6"),
    map: concreteMap,
    roughness: 0.82,
    metalness: 0.1,
  });

  const sidewalk = new THREE.MeshStandardMaterial({
    color: new THREE.Color(TACTICAL_PALETTE.sidewalk),
    map: concreteMap,
    roughness: 0.86,
    metalness: 0.06,
  });

  const gunmetal = new THREE.MeshStandardMaterial({
    color: new THREE.Color(TACTICAL_PALETTE.gunmetal),
    roughness: 0.42,
    metalness: 0.78,
  });

  const armorTrim = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#cfd7e3"),
    map: metalMap,
    roughness: 0.46,
    metalness: 0.68,
  });

  const windowGlass = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#1f3452"),
    roughness: 0.18,
    metalness: 0.86,
  });

  const crate = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#4e564a"),
    roughness: 0.74,
    metalness: 0.22,
  });

  // Restrained, tasteful emissive accents (no blown-out bloom)
  const neonYellow = new THREE.MeshStandardMaterial({
    color: new THREE.Color(TACTICAL_PALETTE.neonYellow),
    emissive: new THREE.Color(TACTICAL_PALETTE.neonYellow),
    emissiveIntensity: 0.92,
    roughness: 0.3,
    metalness: 0.15,
    toneMapped: true,
  });

  const neonPurple = new THREE.MeshStandardMaterial({
    color: new THREE.Color(TACTICAL_PALETTE.neonPurple),
    emissive: new THREE.Color(TACTICAL_PALETTE.neonPurple),
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.15,
    toneMapped: true,
  });

  const neonBlue = new THREE.MeshStandardMaterial({
    color: new THREE.Color(TACTICAL_PALETTE.neonBlue),
    emissive: new THREE.Color(TACTICAL_PALETTE.neonBlue),
    emissiveIntensity: 0.88,
    roughness: 0.28,
    metalness: 0.15,
    toneMapped: true,
  });

  cachedLibrary = {
    asphalt,
    concrete,
    sidewalk,
    gunmetal,
    armorTrim,
    windowGlass,
    neonYellow,
    neonPurple,
    neonBlue,
    crate,
    dispose: () => {
      asphaltMap?.dispose();
      concreteMap?.dispose();
      metalMap?.dispose();
      asphalt.dispose();
      concrete.dispose();
      sidewalk.dispose();
      gunmetal.dispose();
      armorTrim.dispose();
      windowGlass.dispose();
      crate.dispose();
      neonYellow.dispose();
      neonPurple.dispose();
      neonBlue.dispose();
      cachedLibrary = null;
    },
  };

  return cachedLibrary;
}

export interface SharedGeometryLibrary {
  crateBox: THREE.BoxGeometry;
  barrierBox: THREE.BoxGeometry;
  pylonGeo: THREE.BoxGeometry;
  neonStrip: THREE.BoxGeometry;
  dispose: () => void;
}

let cachedGeometries: SharedGeometryLibrary | null = null;

export function getSharedGeometryLibrary(): SharedGeometryLibrary {
  if (cachedGeometries) return cachedGeometries;

  const crateBox = new THREE.BoxGeometry(1.5, 1.3, 1.5);
  const barrierBox = new THREE.BoxGeometry(3.4, 1.15, 0.7);
  const pylonGeo = new THREE.BoxGeometry(0.42, 3.6, 0.42);
  const neonStrip = new THREE.BoxGeometry(0.14, 2.2, 0.14);

  cachedGeometries = {
    crateBox,
    barrierBox,
    pylonGeo,
    neonStrip,
    dispose: () => {
      crateBox.dispose();
      barrierBox.dispose();
      pylonGeo.dispose();
      neonStrip.dispose();
      cachedGeometries = null;
    },
  };

  return cachedGeometries;
}
