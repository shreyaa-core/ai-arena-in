import * as THREE from "three";

/** Canvas-drawn surfaces for the city, tinted per building by vertex colour. */
const cache = {};
let seed = 7;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function texture(key, w, h, draw) {
  if (cache[key]) return cache[key];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return (cache[key] = t);
}

function speckle(g, w, h, count, dark, light, size = 2) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = rand() < 0.5 ? dark : light;
    g.fillRect(rand() * w, rand() * h, 1 + rand() * size, 1 + rand() * size);
  }
}

/** 8 x 8 bays of old Calcutta windows: green louvres, stone frames, balconies. */
export const facadeTexture = () =>
  texture("facade", 1024, 1024, (g, w) => {
    g.fillStyle = "#F4F0E8";
    g.fillRect(0, 0, w, w);
    speckle(g, w, w, 5000, "rgba(90,70,50,.07)", "rgba(255,255,255,.2)", 5);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const x = col * 128;
        const y = row * 128;
        g.fillStyle = "#D8CFBF";
        g.fillRect(x, y + 118, 128, 7);
        g.fillStyle = "rgba(60,45,35,.35)";
        g.fillRect(x, y + 125, 128, 3);
        g.fillStyle = "#FFFDF6";
        g.fillRect(x + 32, y + 18, 64, 86);
        g.fillRect(x + 27, y + 12, 74, 9);
        const kind = rand();
        if (kind < 0.42) {
          for (const sx of [37, 65]) {
            const shutter = ["#2F6B4F", "#3B7F63", "#2B5C6E", "#7A4A2E"][Math.floor(rand() * 4)];
            g.fillStyle = shutter;
            g.fillRect(x + sx, y + 24, 26, 78);
            g.fillStyle = "rgba(0,0,0,.28)";
            for (let k = 0; k < 13; k++) g.fillRect(x + sx + 3, y + 28 + k * 5.6, 20, 2);
          }
        } else {
          const lit = kind > 0.88;
          const grad = g.createLinearGradient(0, y + 24, 0, y + 102);
          grad.addColorStop(0, lit ? "#FFE3A0" : "#5E7486");
          grad.addColorStop(1, lit ? "#E9AE55" : "#26333F");
          g.fillStyle = grad;
          g.fillRect(x + 37, y + 24, 54, 78);
          g.fillStyle = "#EFE7D8";
          g.fillRect(x + 62, y + 24, 4, 78);
          g.fillRect(x + 37, y + 48, 54, 3);
        }
        if (rand() < 0.3) {
          g.fillStyle = "#4A423A";
          g.fillRect(x + 18, y + 78, 92, 4);
          g.fillRect(x + 18, y + 108, 92, 4);
          for (let k = 0; k <= 11; k++) g.fillRect(x + 18 + k * 8.1, y + 78, 2.4, 32);
        } else if (rand() < 0.22) {
          g.fillStyle = "#E5E7EA";
          g.fillRect(x + 100, y + 84, 25, 18);
          g.fillStyle = "#7C858E";
          g.fillRect(x + 103, y + 87, 14, 12);
        }
      }
    }
    // Monsoon streaks
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(50,45,38,${0.03 + rand() * 0.05})`;
      g.fillRect(rand() * w, rand() * w, 3 + rand() * 9, 60 + rand() * 220);
    }
  });

export const glassTexture = () =>
  texture("glass", 512, 512, (g, w) => {
    g.fillStyle = "#E4E9EC";
    g.fillRect(0, 0, w, w);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const v = 60 + rand() * 45;
        g.fillStyle = rand() < 0.08 ? "#F6DFA6" : `rgb(${v * 0.75},${v * 1.15},${v * 1.45})`;
        g.fillRect(col * 64 + 3, row * 64 + 6, 58, 44);
      }
    }
  });

const SHOPS = ["SWEETS", "SAREES", "BOOKS", "CHA", "TAILORS", "ELECTRICALS", "SHOES", "MEDICINES", "ROLLS", "JEWELLERS", "OPTICIANS", "STATIONERY", "MUSIC", "WATCHES", "BAKERY", "TEXTILES"];
const SIGN = ["#B3261E", "#14532D", "#1D3B7A", "#C2410C", "#111827", "#7A1F4F", "#A16207", "#0F5E63"];

/** 32 m of pavement-level shopfronts, one every 4 m. */
export const shopTexture = () =>
  texture("shop", 2048, 230, (g, w, h) => {
    g.fillStyle = "#CFC6B6";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, 3000, "rgba(60,40,30,.12)", "rgba(255,255,255,.18)", 4);
    for (let i = 0; i < 8; i++) {
      const x = i * 256;
      g.fillStyle = "#8C7F6D";
      g.fillRect(x, 0, 12, h);
      g.fillStyle = SIGN[i];
      g.fillRect(x + 18, 8, 226, 42);
      g.fillStyle = "#FFF7E0";
      g.font = "bold 30px Arial";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(SHOPS[i * 2], x + 131, 30, 206);
      const kind = i % 4;
      if (kind === 1) {
        // Rolled-down shutter
        g.fillStyle = ["#7C8A94", "#5F7F6B"][i % 2];
        g.fillRect(x + 24, 58, 214, h - 62);
        g.fillStyle = "rgba(0,0,0,.2)";
        for (let y = 62; y < h - 6; y += 8) g.fillRect(x + 24, y, 214, 2.5);
      } else {
        g.fillStyle = kind === 3 ? "#3A2A1E" : "#2A2622";
        g.fillRect(x + 24, 58, 214, h - 62);
        const glow = g.createLinearGradient(0, 58, 0, h);
        glow.addColorStop(0, "rgba(255,214,140,.75)");
        glow.addColorStop(1, "rgba(255,180,90,.12)");
        g.fillStyle = glow;
        g.fillRect(x + 28, 58, 206, h - 66);
        for (let shelf = 0; shelf < 3; shelf++) {
          for (let k = 0; k < 11; k++) {
            g.fillStyle = `hsl(${Math.floor(rand() * 360)} 60% ${40 + rand() * 25}%)`;
            const ih = 14 + rand() * 14;
            g.fillRect(x + 34 + k * 18, 104 + shelf * 38 - ih, 14, ih);
          }
          g.fillStyle = "#5A4030";
          g.fillRect(x + 28, 104 + shelf * 38, 206, 4);
        }
      }
    }
    g.fillStyle = "rgba(40,32,26,.55)";
    g.fillRect(0, h - 10, w, 10);
  });

const ground = (key, base, dark, light, draw) =>
  texture(key, 512, 512, (g, w) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, w);
    speckle(g, w, w, 14000, dark, light, 2.4);
    draw?.(g, w);
  });

export const roadTexture = () =>
  ground("road", "#6A6C70", "rgba(20,20,24,.16)", "rgba(220,220,220,.12)", (g, w) => {
    for (let i = 0; i < 7; i++) {
      g.fillStyle = `rgba(30,30,34,${0.06 + rand() * 0.08})`;
      g.fillRect(rand() * w * 0.8, rand() * w * 0.8, 40 + rand() * 110, 30 + rand() * 80);
    }
  });
export const pavementTexture = () =>
  ground("pavement", "#C4B8A6", "rgba(90,70,50,.12)", "rgba(255,255,255,.14)", (g, w) => {
    g.strokeStyle = "rgba(70,55,42,.45)";
    g.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      for (let j = 0; j <= 8; j++) g.strokeRect(i * 64 + (j % 2 ? 32 : 0) - 32, j * 64, 64, 64);
    }
  });
export const yardTexture = () => ground("yard", "#ADA69A", "rgba(70,62,52,.14)", "rgba(240,235,225,.12)", (g, w) => {
    g.strokeStyle = "rgba(60,54,46,.28)";
    g.lineWidth = 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) g.strokeRect(i * 256, j * 256, 256, 256);
  });
export const grassTexture = () => ground("grass", "#6F9A45", "rgba(34,66,20,.28)", "rgba(178,206,96,.26)");

const SIGN_COLS = 4;
const SIGN_ROWS = 32;
/** One sheet with every street name; `cell(name)` gives its place on it. */
export function streetSignSheet(names) {
  const list = [...new Set(names)].slice(0, SIGN_COLS * SIGN_ROWS);
  const map = texture("signs", 2048, 2048, (g) => {
    list.forEach((name, i) => {
      const x = (i % SIGN_COLS) * 512;
      const y = Math.floor(i / SIGN_COLS) * 64;
      g.fillStyle = "#12407F";
      g.fillRect(x, y, 512, 64);
      g.strokeStyle = "#FFFFFF";
      g.lineWidth = 4;
      g.strokeRect(x + 5, y + 5, 502, 54);
      g.fillStyle = "#FFFFFF";
      g.font = "bold 34px Arial";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(name.toUpperCase(), x + 256, y + 34, 480);
    });
  });
  const cell = (name) => {
    const i = list.indexOf(name);
    if (i < 0) return null;
    const u = (i % SIGN_COLS) / SIGN_COLS;
    const v = 1 - (Math.floor(i / SIGN_COLS) + 1) / SIGN_ROWS;
    return [u, v, u + 1 / SIGN_COLS, v + 1 / SIGN_ROWS];
  };
  return { map, cell };
}
