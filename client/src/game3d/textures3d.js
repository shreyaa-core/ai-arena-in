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
  const key = `meadow-sunlit-v5:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(512, (c, s) => {
    // Base rich natural turf tone
    c.fillStyle = "#3E622A";
    c.fillRect(0, 0, s, s);

    // Soft layered sunlight / shadow / dry-earth organic patches
    for (let i = 0; i < 160; i++) {
      const px = Math.random() * s;
      const py = Math.random() * s;
      const rad = 18 + Math.random() * 44;
      const grad = c.createRadialGradient(px, py, 2, px, py, rad);
      if (i % 3 === 0) {
        grad.addColorStop(0, "rgba(108, 152, 62, 0.34)");
        grad.addColorStop(1, "rgba(108, 152, 62, 0)");
      } else if (i % 3 === 1) {
        grad.addColorStop(0, "rgba(38, 66, 24, 0.42)");
        grad.addColorStop(1, "rgba(38, 66, 24, 0)");
      } else {
        grad.addColorStop(0, "rgba(104, 88, 52, 0.22)");
        grad.addColorStop(1, "rgba(104, 88, 52, 0)");
      }
      c.fillStyle = grad;
      c.beginPath();
      c.arc(px, py, rad, 0, Math.PI * 2);
      c.fill();
    }

    // Crisp individual directional grass blade strokes for realistic turf grain
    c.lineCap = "round";
    for (let i = 0; i < 5200; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const len = 5 + Math.random() * 11;
      const tilt = (Math.random() - 0.5) * 6;
      const r = 56 + Math.floor(Math.random() * 58);
      const g = 88 + Math.floor(Math.random() * 76);
      const b = 32 + Math.floor(Math.random() * 34);
      c.strokeStyle = `rgba(${r},${g},${b},${(0.45 + Math.random() * 0.45).toFixed(2)})`;
      c.lineWidth = 1 + Math.random() * 1.4;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + tilt * 0.5, y - len * 0.55, x + tilt, y - len);
      c.stroke();
    }

    // Subtle sunlit grass tips & tiny wildflower flecks
    for (let i = 0; i < 180; i++) {
      c.fillStyle = i % 4 === 0 ? "rgba(232, 238, 200, 0.42)" : "rgba(164, 198, 92, 0.36)";
      c.beginPath();
      c.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 1.4, 0, Math.PI * 2);
      c.fill();
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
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
  const key = `stone-v2:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(512, (c, s) => {
    c.fillStyle = "#1B2027";
    c.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 4;
    const rh = s / rows;
    const cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * cw + off + 3;
        const y = r * rh + 3;
        const w = cw - 6;
        const h = rh - 6;
        const shade = 64 + Math.floor(Math.random() * 28);
        c.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
        c.fillRect(x, y, w, h);
        // Subtle bevel highlight (top/left) & shadow (bottom/right)
        c.fillStyle = "rgba(255,255,255,0.12)";
        c.fillRect(x, y, w, 3);
        c.fillRect(x, y, 3, h);
        c.fillStyle = "rgba(0,0,0,0.28)";
        c.fillRect(x, y + h - 3, w, 3);
        c.fillRect(x + w - 3, y, 3, h);
      }
    }
    for (let i = 0; i < 900; i++) {
      const v = 40 + Math.floor(Math.random() * 48);
      c.fillStyle = `rgba(${v},${v + 2},${v + 4},0.16)`;
      c.fillRect(Math.random() * s, Math.random() * s, 3, 3);
    }
    for (let i = 0; i < 80; i++) {
      c.fillStyle = "rgba(38, 52, 32, 0.2)";
      c.fillRect(Math.random() * s, Math.random() * s, 20, 12);
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    textureCache.set(key, tex);
  }
  return tex;
}

/**
 * Generates paired 512px PBR textures (color map, bumpMap, roughnessMap) for
 * fortified futuristic military perimeter walls & pilasters.
 */
export function getFortressWallTextures(repeatX = 16, repeatY = 1) {
  const key = `fortress-wall:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const map = makeCanvas(512, (c, s) => {
    // Base armored concrete gradient (darker damp splash zone at bottom)
    const bg = c.createLinearGradient(0, 0, 0, s);
    bg.addColorStop(0, "#4B5665");
    bg.addColorStop(0.18, "#434E5D");
    bg.addColorStop(0.76, "#394350");
    bg.addColorStop(1, "#272F3A");
    c.fillStyle = bg;
    c.fillRect(0, 0, s, s);

    // Subtle concrete surface aggregate variation
    for (let i = 0; i < 3600; i++) {
      const v = 50 + Math.floor(Math.random() * 42);
      c.fillStyle = `rgba(${v},${v + 5},${v + 12},0.16)`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }

    // Staggered precast concrete panel seams (beveled dark groove + crisp highlight edge)
    const rows = [0, 108, 256, 396, s];
    for (let r = 0; r < rows.length - 1; r++) {
      const y0 = rows[r];
      const y1 = rows[r + 1];
      const h = y1 - y0;
      const cols = r % 2 === 0 ? 4 : 2;
      const cw = s / cols;
      const xOff = r % 2 === 0 ? 0 : cw * 0.5;

      // Subtle per-panel tone shift for real precast variation
      for (let col = -1; col <= cols; col++) {
        const px = col * cw + xOff;
        const delta = ((r * 13 + col * 19 + 40) % 14) - 7;
        c.fillStyle = delta >= 0 ? `rgba(255,255,255,${(delta * 0.008).toFixed(3)})` : `rgba(0,0,0,${(-delta * 0.01).toFixed(3)})`;
        c.fillRect(px + 4, y0 + 4, cw - 8, h - 8);

        // Panel seam groove
        c.fillStyle = "rgba(12, 16, 22, 0.72)";
        c.fillRect(px, y0, 4, h);
        // Bevel highlight on left edge inside panel
        c.fillStyle = "rgba(215, 228, 242, 0.14)";
        c.fillRect(px + 4, y0 + 4, 2, h - 8);

        // Corner tie-rod bolt recesses
        const inset = 14;
        for (const [bx, by] of [
          [px + inset, y0 + inset],
          [px + cw - inset, y0 + inset],
          [px + inset, y1 - inset],
          [px + cw - inset, y1 - inset],
        ]) {
          c.fillStyle = "rgba(15, 20, 28, 0.65)";
          c.beginPath();
          c.arc(bx, by, 4, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "rgba(180, 198, 218, 0.25)";
          c.beginPath();
          c.arc(bx - 1, by - 1, 1.5, 0, Math.PI * 2);
          c.fill();
        }
      }

      // Horizontal seam groove + upper lip highlight
      c.fillStyle = "rgba(10, 14, 20, 0.78)";
      c.fillRect(0, y0, s, 4);
      c.fillStyle = "rgba(220, 232, 245, 0.16)";
      c.fillRect(0, y0 + 4, s, 2);
    }

    // Subtle rain-grime vertical weathering streaks from top coping
    for (let i = 0; i < 42; i++) {
      const sx = Math.random() * s;
      const sh = 60 + Math.random() * 190;
      const grad = c.createLinearGradient(0, 0, 0, sh);
      grad.addColorStop(0, "rgba(18, 22, 28, 0.34)");
      grad.addColorStop(1, "rgba(18, 22, 28, 0)");
      c.fillStyle = grad;
      c.fillRect(sx, 0, 3 + Math.random() * 6, sh);
    }

    // Subtle weathered amber-slate hazard stripe near lower splash band
    c.fillStyle = "rgba(217, 155, 38, 0.34)";
    c.fillRect(0, 396, s, 10);
    c.fillStyle = "rgba(15, 23, 42, 0.65)";
    for (let hx = -16; hx < s + 16; hx += 28) {
      c.beginPath();
      c.moveTo(hx, 406);
      c.lineTo(hx + 12, 396);
      c.lineTo(hx + 22, 396);
      c.lineTo(hx + 10, 406);
      c.closePath();
      c.fill();
    }
  });

  const bumpMap = makeCanvas(512, (c, s) => {
    c.fillStyle = "#A0A0A0";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 3200; i++) {
      const v = 132 + Math.floor(Math.random() * 48);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    const rows = [0, 108, 256, 396, s];
    for (let r = 0; r < rows.length - 1; r++) {
      const y0 = rows[r];
      const y1 = rows[r + 1];
      const cols = r % 2 === 0 ? 4 : 2;
      const cw = s / cols;
      const xOff = r % 2 === 0 ? 0 : cw * 0.5;
      c.fillStyle = "#202020";
      c.fillRect(0, y0, s, 5);
      for (let col = -1; col <= cols; col++) {
        const px = col * cw + xOff;
        c.fillStyle = "#202020";
        c.fillRect(px, y0, 5, y1 - y0);
        const inset = 14;
        for (const [bx, by] of [
          [px + inset, y0 + inset],
          [px + cw - inset, y0 + inset],
          [px + inset, y1 - inset],
          [px + cw - inset, y1 - inset],
        ]) {
          c.fillStyle = "#282828";
          c.beginPath();
          c.arc(bx, by, 4, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  });

  const roughnessMap = makeCanvas(256, (c, s) => {
    c.fillStyle = "#D4D4D4";
    c.fillRect(0, 0, s, s);
    // Darker/smoother lower damp band & slight sheen on seams
    const g = c.createLinearGradient(0, s * 0.72, 0, s);
    g.addColorStop(0, "rgba(180,180,180,0)");
    g.addColorStop(1, "rgba(95,95,95,0.6)");
    c.fillStyle = g;
    c.fillRect(0, s * 0.72, s, s * 0.28);
    for (let i = 0; i < 600; i++) {
      const v = 175 + Math.floor(Math.random() * 55);
      c.fillStyle = `rgba(${v},${v},${v},0.28)`;
      c.fillRect(Math.random() * s, Math.random() * s, 4, 4);
    }
  });

  for (const t of [map, bumpMap, roughnessMap]) {
    if (!t) continue;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = 8;
    if (t !== map) t.colorSpace = THREE.NoColorSpace;
  }

  const bundle = { map, bumpMap, roughnessMap };
  textureCache.set(key, bundle);
  return bundle;
}

export function getArenaBillboardTexture() {
  const key = "ai-arena-billboard";
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(1024, (c, s) => {
    // Sleek dark obsidian tech panel with subtle red ambient glow
    c.fillStyle = "#11161F";
    c.fillRect(0, 0, s, s);
    const glow = c.createRadialGradient(s * 0.5, s * 0.46, 30, s * 0.5, s * 0.46, s * 0.48);
    glow.addColorStop(0, "rgba(239, 68, 68, 0.34)");
    glow.addColorStop(0.55, "rgba(185, 28, 28, 0.12)");
    glow.addColorStop(1, "rgba(17, 22, 31, 0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, s, s);

    // Subtle horizontal scanlines
    c.fillStyle = "rgba(255,255,255,0.03)";
    for (let y = 0; y < s; y += 10) c.fillRect(0, y, s, 2);

    // Angled neon-red frame accents
    c.strokeStyle = "#EF4444";
    c.lineWidth = 14;
    c.beginPath();
    c.moveTo(40, 180);
    c.lineTo(140, 40);
    c.lineTo(s - 140, 40);
    c.lineTo(s - 40, 180);
    c.lineTo(s - 40, s - 180);
    c.lineTo(s - 140, s - 40);
    c.lineTo(140, s - 40);
    c.lineTo(40, s - 180);
    c.closePath();
    c.stroke();

    // Stylized geometric red 'A' emblem
    const cx = s * 0.5;
    c.fillStyle = "#EF4444";
    c.beginPath();
    c.moveTo(cx, 130);
    c.lineTo(cx + 185, 535);
    c.lineTo(cx + 95, 535);
    c.lineTo(cx, 305);
    c.lineTo(cx - 95, 535);
    c.lineTo(cx - 185, 535);
    c.closePath();
    c.fill();

    c.fillStyle = "#FCA5A5";
    c.beginPath();
    c.moveTo(cx, 375);
    c.lineTo(cx + 68, 520);
    c.lineTo(cx - 68, 520);
    c.closePath();
    c.fill();

    // Crisp bold 'AI ARENA' typography
    c.fillStyle = "#F8FAFC";
    c.font = "900 132px 'Chakra Petch', sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("AI ARENA", cx, 710);
  });
  if (tex) {
    tex.anisotropy = 8;
    textureCache.set(key, tex);
  }
  return tex;
}

export function getBannerTexture() {
  const key = "ai-arena-banner";
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    c.fillStyle = "#B91C1C";
    c.fillRect(0, 0, s, s);
    c.fillStyle = "#DC2626";
    c.fillRect(14, 0, s - 28, s - 28);
    // White geometric 'A' emblem
    const cx = s * 0.5;
    c.fillStyle = "#F8FAFC";
    c.beginPath();
    c.moveTo(cx, 54);
    c.lineTo(cx + 66, 174);
    c.lineTo(cx + 34, 174);
    c.lineTo(cx, 108);
    c.lineTo(cx - 34, 174);
    c.lineTo(cx - 66, 174);
    c.closePath();
    c.fill();
    c.fillStyle = "#F8FAFC";
    c.beginPath();
    c.moveTo(cx, 136);
    c.lineTo(cx + 22, 176);
    c.lineTo(cx - 22, 176);
    c.closePath();
    c.fill();
    // Bottom chevron notch accent
    c.fillStyle = "#1E293B";
    c.fillRect(0, s - 20, s, 20);
  });
  if (tex) {
    tex.anisotropy = 4;
    textureCache.set(key, tex);
  }
  return tex;
}

export function getHazardStripeTexture(repeatX = 4) {
  const key = `hazard:${repeatX}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(256, (c, s) => {
    c.fillStyle = "#F59E0B";
    c.fillRect(0, 0, s, s);
    c.fillStyle = "#1E293B";
    for (let x = -s; x < s * 2; x += 64) {
      c.beginPath();
      c.moveTo(x, s);
      c.lineTo(x + 32, 0);
      c.lineTo(x + 64, 0);
      c.lineTo(x + 32, s);
      c.closePath();
      c.fill();
    }
  });
  if (tex) {
    tex.repeat.set(repeatX, 1);
    tex.anisotropy = 4;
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

export function getTunnelStencilTexture(label = "B1") {
  const key = `tunnel-stencil:${label}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = makeCanvas(512, (c, s) => {
    c.fillStyle = "#3A424D";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 1200; i++) {
      const v = 46 + Math.floor(Math.random() * 34);
      c.fillStyle = `rgba(${v},${v + 4},${v + 8},0.28)`;
      c.fillRect(Math.random() * s, Math.random() * s, 3, 3);
    }
    c.fillStyle = "rgba(18, 24, 32, 0.5)";
    c.fillRect(0, s * 0.68, s, 14);
    c.fillStyle = "rgba(226, 232, 240, 0.78)";
    c.font = "900 180px 'Chakra Petch', sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(label, s * 0.5, s * 0.42);
  });
  if (tex) {
    tex.anisotropy = 8;
    textureCache.set(key, tex);
  }
  return tex;
}

/**
 * Neutral grayscale masonry/stucco texture + bumpMap that multiplies cleanly
 * with any player-selected paint color tint.
 */
export function getTintableMasonryTexture(repeatX = 1, repeatY = 1) {
  const key = `tint-masonry:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const map = makeCanvas(256, (c, s) => {
    c.fillStyle = "#B8B8B8";
    c.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 4;
    const bh = s / rows;
    const bw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const shade = 212 + Math.floor(Math.random() * 34);
        c.fillStyle = `rgb(${shade},${shade},${shade})`;
        c.fillRect(col * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
    for (let i = 0; i < 900; i++) {
      const v = 185 + Math.floor(Math.random() * 65);
      c.fillStyle = `rgba(${v},${v},${v},0.22)`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
  const bumpMap = makeCanvas(256, (c, s) => {
    c.fillStyle = "#505050";
    c.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 4;
    const bh = s / rows;
    const bw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw * 0.5);
      for (let col = -1; col <= cols; col++) {
        c.fillStyle = "#EAEAEA";
        c.fillRect(col * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
  });
  for (const t of [map, bumpMap]) {
    if (!t) continue;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = 8;
    if (t !== map) t.colorSpace = THREE.NoColorSpace;
  }
  const bundle = { map, bumpMap };
  textureCache.set(key, bundle);
  return bundle;
}

/**
 * Neutral grayscale staggered roof shingle/tile texture + bumpMap.
 */
export function getRoofShingleTexture(repeatX = 2, repeatY = 2) {
  const key = `roof-shingle:${repeatX}:${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const map = makeCanvas(256, (c, s) => {
    c.fillStyle = "#C8C8C8";
    c.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 6;
    const rh = s / rows;
    const cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const shade = 192 + Math.floor(Math.random() * 52);
        c.fillStyle = `rgb(${shade},${shade},${shade})`;
        c.fillRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
        c.fillStyle = "rgba(0,0,0,0.18)";
        c.fillRect(col * cw + off + 1, (r + 1) * rh - 3, cw - 2, 3);
      }
    }
  });
  const bumpMap = makeCanvas(256, (c, s) => {
    c.fillStyle = "#606060";
    c.fillRect(0, 0, s, s);
    const rows = 8;
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      const grad = c.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
      grad.addColorStop(0, "#B8B8B8");
      grad.addColorStop(0.85, "#F2F2F2");
      grad.addColorStop(1, "#404040");
      c.fillStyle = grad;
      c.fillRect(0, r * rh, s, rh);
    }
  });
  for (const t of [map, bumpMap]) {
    if (!t) continue;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = 8;
    if (t !== map) t.colorSpace = THREE.NoColorSpace;
  }
  const bundle = { map, bumpMap };
  textureCache.set(key, bundle);
  return bundle;
}
