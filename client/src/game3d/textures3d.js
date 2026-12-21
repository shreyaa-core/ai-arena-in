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
  const key = `meadow-v2:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    // Muted Himalayan olive-moss highland base with earthy soil & gravel breakup
    c.fillStyle = "#48583B";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 120; i++) {
      c.fillStyle = i % 2 === 0 ? "rgba(86, 76, 56, 0.28)" : "rgba(54, 68, 44, 0.34)";
      c.fillRect(Math.random() * s, Math.random() * s, 14 + Math.random() * 22, 10 + Math.random() * 18);
    }
    for (let i = 0; i < 1300; i++) {
      const shade = 56 + Math.floor(Math.random() * 34);
      c.fillStyle = `rgb(${Math.floor(shade * 0.85)},${shade},${Math.floor(shade * 0.62)})`;
      c.fillRect(Math.random() * s, Math.random() * s, 3, 3);
    }
    for (let i = 0; i < 240; i++) {
      const stone = 88 + Math.floor(Math.random() * 38);
      c.fillStyle = `rgba(${stone},${stone - 4},${stone - 10},0.45)`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getWaterTexture(repeatX = 16, repeatY = 1) {
  const key = `water:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    const grad = c.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, "#245573");
    grad.addColorStop(0.18, "#164666");
    grad.addColorStop(0.5, "#1A567C");
    grad.addColorStop(0.82, "#164666");
    grad.addColorStop(1, "#245573");
    c.fillStyle = grad;
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 240; i++) {
      const y = Math.random() * s;
      const w = 16 + Math.random() * 44;
      c.fillStyle = i % 3 === 0 ? "rgba(186, 230, 253, 0.16)" : "rgba(12, 42, 66, 0.28)";
      c.fillRect(Math.random() * s, y, w, 2);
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
