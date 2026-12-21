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
  const key = `asphalt-v2:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    c.fillStyle = "#242930";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800; i++) {
      const v = 28 + Math.floor(Math.random() * 34);
      c.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    c.strokeStyle = "rgba(12,15,20,0.65)";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(22, 36);
    c.lineTo(94, 118);
    c.lineTo(148, 218);
    c.stroke();
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getGrassMeadowTexture(repeatX = 36, repeatY = 36) {
  const key = `forest-floor-v3:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(512, (c, s) => {
    // Realistic dark woodland earth, pine needle litter, and moss patches
    c.fillStyle = "#252D1F";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 220; i++) {
      c.fillStyle =
        i % 3 === 0
          ? "rgba(56, 46, 34, 0.38)"
          : i % 3 === 1
            ? "rgba(38, 52, 28, 0.42)"
            : "rgba(22, 28, 18, 0.45)";
      c.fillRect(Math.random() * s, Math.random() * s, 16 + Math.random() * 36, 12 + Math.random() * 28);
    }
    for (let i = 0; i < 4200; i++) {
      const g = 34 + Math.floor(Math.random() * 36);
      c.fillStyle = `rgb(${Math.floor(g * 0.82)},${g},${Math.floor(g * 0.56)})`;
      c.fillRect(Math.random() * s, Math.random() * s, 3, 3);
    }
    for (let i = 0; i < 600; i++) {
      const pebble = 56 + Math.floor(Math.random() * 34);
      c.fillStyle = `rgba(${pebble},${pebble - 6},${pebble - 12},0.55)`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getTerrainBumpTexture(repeatX = 36, repeatY = 36) {
  const key = `terrain-bump:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 2400; i++) {
      const v = 70 + Math.floor(Math.random() * 115);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.fillRect(Math.random() * s, Math.random() * s, 3, 3);
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getStoneMasonryTexture(repeatX = 6, repeatY = 2) {
  const key = `stone:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    c.fillStyle = "#22262C";
    c.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 4;
    const rh = s / rows;
    const cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const shade = 58 + Math.floor(Math.random() * 32);
        c.fillStyle = `rgb(${shade},${shade + 3},${shade + 7})`;
        c.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
    for (let i = 0; i < 65; i++) {
      c.fillStyle = "rgba(38, 52, 30, 0.24)";
      c.fillRect(Math.random() * s, Math.random() * s, 14, 8);
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getWoodPlankTexture(repeatX = 3, repeatY = 4) {
  const key = `wood:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    c.fillStyle = "#3E2C1E";
    c.fillRect(0, 0, s, s);
    const planks = 8;
    const pw = s / planks;
    for (let i = 0; i < planks; i++) {
      const tone = 54 + Math.floor(Math.random() * 24);
      c.fillStyle = `rgb(${tone + 18},${tone + 4},${Math.max(16, tone - 12)})`;
      c.fillRect(i * pw + 2, 0, pw - 4, s);
      c.fillStyle = "rgba(18, 12, 8, 0.65)";
      c.fillRect(i * pw, 0, 2, s);
    }
    for (let i = 0; i < 160; i++) {
      c.fillStyle = "rgba(24, 16, 10, 0.22)";
      c.fillRect(Math.random() * s, Math.random() * s, 2, 24);
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getWaterTexture(repeatX = 18, repeatY = 1) {
  const key = `water-v2:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    const grad = c.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, "#15384E");
    grad.addColorStop(0.18, "#0D293B");
    grad.addColorStop(0.5, "#113A52");
    grad.addColorStop(0.82, "#0D293B");
    grad.addColorStop(1, "#15384E");
    c.fillStyle = grad;
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 280; i++) {
      const y = Math.random() * s;
      const w = 16 + Math.random() * 44;
      c.fillStyle = i % 4 === 0 ? "rgba(186, 230, 253, 0.14)" : "rgba(6, 22, 34, 0.35)";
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

export function getConcretePanelTexture(repeatX = 4, repeatY = 4) {
  const key = `concrete-panel:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(512, (c, s) => {
    c.fillStyle = "#36404D";
    c.fillRect(0, 0, s, s);
    const step = s / 4;
    for (let gx = 0; gx < 4; gx++) {
      for (let gy = 0; gy < 4; gy++) {
        const shade = 52 + ((gx * 7 + gy * 13) % 14);
        c.fillStyle = `rgb(${shade},${shade + 7},${shade + 15})`;
        c.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);
        c.fillStyle = "rgba(18, 22, 28, 0.55)";
        c.fillRect(gx * step + 8, gy * step + 8, 4, 4);
        c.fillRect((gx + 1) * step - 12, (gy + 1) * step - 12, 4, 4);
      }
    }
    for (let i = 0; i < 1600; i++) {
      const v = 42 + Math.floor(Math.random() * 44);
      c.fillStyle = `rgba(${v},${v + 5},${v + 10},0.28)`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    textureCache.set(key, tex);
  }
  return tex;
}
