import * as THREE from "three";

const textureCache = new Map();

function makeCanvas(size = 256, drawFn) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function getBrickTexture(repeatX = 4, repeatY = 2) {
  const key = `brick:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(512, (c, s) => {
    c.fillStyle = "#705346";
    c.fillRect(0, 0, s, s);
    const rows = 16;
    const cols = 8;
    const bh = s / rows;
    const bw = s / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const shade = 158 + Math.floor(Math.random() * 48);
        c.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.54)}, ${Math.floor(shade * 0.4)})`;
        c.fillRect(col * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(38,24,18,${(Math.random() * 0.1).toFixed(2)})`;
      c.fillRect(Math.random() * s, Math.random() * s, 18, 28);
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getAsphaltTexture(repeatX = 2, repeatY = 18) {
  const key = `asphalt:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    c.fillStyle = "#3B434E";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 1400; i++) {
      const v = 48 + Math.floor(Math.random() * 40);
      c.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    // Subtle cracks
    c.strokeStyle = "rgba(24,28,34,0.5)";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(20, 40);
    c.lineTo(95, 110);
    c.lineTo(140, 210);
    c.stroke();
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getGrassMeadowTexture(repeatX = 24, repeatY = 24) {
  const key = `meadow:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    c.fillStyle = "#568240";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const g = 92 + Math.floor(Math.random() * 52);
      c.fillStyle = `rgb(${Math.floor(g * 0.72)},${g},${Math.floor(g * 0.5)})`;
      c.fillRect(Math.random() * s, Math.random() * s, 4, 4);
    }
    for (let i = 0; i < 70; i++) {
      c.fillStyle = "rgba(138, 120, 74, 0.24)";
      c.fillRect(Math.random() * s, Math.random() * s, 18, 12);
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getCorrugatedDoorTexture(baseColor = "#2E6A8E") {
  const key = `door:${baseColor}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(128, (c, s) => {
    c.fillStyle = baseColor;
    c.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 8) {
      c.fillStyle = "rgba(0,0,0,0.22)";
      c.fillRect(0, y, s, 3);
      c.fillStyle = "rgba(255,255,255,0.08)";
      c.fillRect(0, y + 3, s, 2);
    }
  });
  if (tex) textureCache.set(key, tex);
  return tex;
}
