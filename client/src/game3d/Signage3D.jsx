import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { getBannerTexture } from "./textures3d.js";
import { createWaterShaderMaterial } from "./shaders/waterShader.js";
import { applyWindShader, stepWindTime } from "./shaders/windShader.js";

// Block letterforms on a 1-unit cap height: outline, optional counter, advance width.
const GLYPHS = {
  A: {
    w: 0.78,
    pts: [[0, 0], [0.28, 1], [0.5, 1], [0.78, 0], [0.56, 0], [0.5, 0.22], [0.28, 0.22], [0.22, 0]],
    hole: [[0.335, 0.4], [0.445, 0.4], [0.39, 0.64]],
  },
  I: { w: 0.2, pts: [[0, 0], [0, 1], [0.2, 1], [0.2, 0]] },
  R: {
    w: 0.74,
    pts: [[0, 0], [0, 1], [0.52, 1], [0.7, 0.84], [0.7, 0.52], [0.56, 0.38], [0.74, 0], [0.5, 0], [0.34, 0.35], [0.21, 0.35], [0.21, 0]],
    hole: [[0.21, 0.54], [0.43, 0.54], [0.49, 0.6], [0.49, 0.76], [0.43, 0.81], [0.21, 0.81]],
  },
  E: {
    w: 0.64,
    pts: [[0, 0], [0, 1], [0.64, 1], [0.64, 0.8], [0.21, 0.8], [0.21, 0.6], [0.56, 0.6], [0.56, 0.41], [0.21, 0.41], [0.21, 0.2], [0.64, 0.2], [0.64, 0]],
  },
  N: {
    w: 0.73,
    pts: [[0, 0], [0, 1], [0.21, 1], [0.52, 0.38], [0.52, 1], [0.73, 1], [0.73, 0], [0.52, 0], [0.21, 0.62], [0.21, 0]],
  },
};
const LETTER_GAP = 0.11;
const WORD_GAP = 0.36;

const toVecs = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));

function polygonShape(pts, hole) {
  const shape = new THREE.Shape(toVecs(pts));
  if (hole) shape.holes.push(new THREE.Path(toVecs(hole)));
  return shape;
}

function extrude(shapes, depth, bevel) {
  return new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.6,
    bevelSegments: 2,
  });
}

function buildWordGeometry(text, capHeight, depth) {
  const shapes = [];
  let x = 0;
  for (const ch of text) {
    const glyph = GLYPHS[ch];
    if (!glyph) {
      x += WORD_GAP;
      continue;
    }
    const at = ([px, py]) => [px + x, py];
    shapes.push(polygonShape(glyph.pts.map(at), glyph.hole?.map(at)));
    x += glyph.w + LETTER_GAP;
  }
  const geo = extrude(shapes, depth / capHeight, 0.02);
  geo.translate(-(x - LETTER_GAP) / 2, -0.5, 0);
  geo.scale(capHeight, capHeight, capHeight);
  return geo;
}

function octagon(w, h, cut) {
  const x = w / 2;
  const y = h / 2;
  return [[-x, y - cut], [-x + cut, y], [x - cut, y], [x, y - cut], [x, -y + cut], [x - cut, -y], [-x + cut, -y], [-x, -y + cut]];
}

/**
 * Fully modelled AI ARENA sign: recessed backing, extruded neon frame, beveled
 * emblem and raised lettering. Faces +Z with its back resting on z = 0.
 */
export const ArenaSign3D = memo(function ArenaSign3D({ width = 10.2, height = 5.2, ...groupProps }) {
  const geo = useMemo(() => {
    const cut = height * 0.15;
    const rail = height * 0.028;
    const d = Math.min(0.42, height * 0.1);
    const casing = extrude(
      polygonShape(octagon(width, height, cut), octagon(width - rail * 5, height - rail * 5, cut * 0.92).reverse()),
      d,
      rail * 0.4,
    );
    const neon = extrude(
      polygonShape(octagon(width - rail * 5.4, height - rail * 5.4, cut * 0.9), octagon(width - rail * 7.6, height - rail * 7.6, cut * 0.84).reverse()),
      d * 0.72,
      0,
    );
    const e = height * 0.5;
    const emblem = extrude(
      polygonShape([[0, 0.5], [0.46, -0.5], [0.235, -0.5], [0, 0.07], [-0.235, -0.5], [-0.46, -0.5]].map(([x, y]) => [x * e, y * e])),
      d * 0.5,
      e * 0.02,
    );
    const core = extrude(
      polygonShape([[0, -0.1], [0.17, -0.47], [-0.17, -0.47]].map(([x, y]) => [x * e, y * e])),
      d * 0.66,
      e * 0.015,
    );
    const word = buildWordGeometry("AI ARENA", Math.min(height * 0.21, width * 0.115), d * 0.36);
    return { casing, neon, emblem, core, word };
  }, [width, height]);

  return (
    <group {...groupProps}>
      <mesh position={[0, 0, 0.03]} receiveShadow>
        <boxGeometry args={[width * 0.96, height * 0.88, 0.06]} />
        <meshStandardMaterial color="#141A24" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh geometry={geo.casing} castShadow receiveShadow>
        <meshStandardMaterial color="#3A4657" metalness={0.65} roughness={0.36} />
      </mesh>
      <mesh geometry={geo.neon}>
        <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={1.35} roughness={0.35} />
      </mesh>
      <group position={[0, height * 0.12, 0.06]}>
        <mesh geometry={geo.emblem} castShadow>
          <meshStandardMaterial attach="material-0" color="#EF4444" emissive="#DC2626" emissiveIntensity={0.6} metalness={0.3} roughness={0.35} />
          <meshStandardMaterial attach="material-1" color="#7F1D1D" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh geometry={geo.core} castShadow>
          <meshStandardMaterial color="#FCA5A5" emissive="#F87171" emissiveIntensity={0.45} metalness={0.25} roughness={0.35} />
        </mesh>
      </group>
      <mesh geometry={geo.word} position={[0, -height * 0.29, 0.06]} castShadow>
        <meshStandardMaterial attach="material-0" color="#F8FAFC" emissive="#F8FAFC" emissiveIntensity={0.3} metalness={0.1} roughness={0.45} />
        <meshStandardMaterial attach="material-1" color="#475569" metalness={0.6} roughness={0.38} />
      </mesh>
    </group>
  );
});

/**
 * Heavy cloth banner with real folds, hung from a steel rod on wall brackets.
 * Faces +Z with the wall at z = 0.
 */
export const HangingBanner3D = memo(function HangingBanner3D({ width = 1.5, height = 2.8, ...groupProps }) {
  const map = useMemo(() => getBannerTexture(), []);
  const clothMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map,
      color: map ? "#FFFFFF" : "#B91C1C",
      side: THREE.DoubleSide,
      roughness: 0.78,
    });
    return applyWindShader(mat, {
      mode: "cloth",
      amplitude: 0.032,
      frequency: 2.0,
      heightScale: height,
      doubleSidedNormals: false,
    });
  }, [map, height]);
  const cloth = useMemo(() => {
    const geo = new THREE.PlaneGeometry(width, height, 22, 16);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / width + 0.5;
      const drop = 0.5 - pos.getY(i) / height;
      const fold = Math.sin(u * Math.PI * 5 + drop * 0.9) * (0.018 + drop * 0.05);
      const billow = Math.sin(drop * Math.PI) * 0.07;
      pos.setZ(i, fold + billow);
    }
    geo.computeVertexNormals();
    return geo;
  }, [width, height]);

  useFrame(({ clock }) => {
    stepWindTime(clock.elapsedTime);
  });

  return (
    <group {...groupProps}>
      <mesh geometry={cloth} material={clothMat} position={[0, 0, 0.14]} castShadow receiveShadow />
      {[[height / 2 + 0.02, 0.045], [-height / 2, 0.03]].map(([y, r]) => (
        <mesh key={r} position={[0, y, 0.14]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[r, r, width + 0.24, 12]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.75} roughness={0.32} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (width / 2 + 0.06), height / 2 + 0.02, 0.07]} castShadow>
          <boxGeometry args={[0.06, 0.12, 0.16]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
});

/**
 * GPU-shader water surface with multi-wave Gerstner displacement, Schlick Fresnel
 * sky reflection, depth-based color absorption, caustics, and shoreline foam.
 */
export const RippleWater = memo(function RippleWater({
  radius = null,
  size = [10, 10],
  segments = [36, 36],
  amplitude = 0.035,
  waveScale = 0.95,
  sunDir = [36, 26, -42],
  sunColor = "#FFF4C8",
  skyColor = "#6CB4F5",
  shallowColor = "#2DD4BF",
  deepColor = "#0C4A6E",
  fogColor = "#CFE5FA",
  fogNear = 32,
  fogFar = 105,
  opacity = 0.9,
  position = [0, 0, 0],
  children = null,
}) {
  const geo = useMemo(
    () => (radius ? new THREE.RingGeometry(0.001, radius, 56, 20) : new THREE.PlaneGeometry(size[0], size[1], segments[0], segments[1])),
    [radius, size[0], size[1], segments[0], segments[1]],
  );

  const shaderMat = useMemo(
    () =>
      createWaterShaderMaterial({
        radius,
        size,
        amplitude,
        waveScale,
        sunDir,
        sunColor,
        skyColor,
        shallowColor,
        deepColor,
        fogColor,
        fogNear,
        fogFar,
        opacity,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [radius, size[0], size[1], amplitude, waveScale, sunColor, skyColor, shallowColor, deepColor, fogColor, fogNear, fogFar, opacity],
  );

  useFrame((_, delta) => {
    shaderMat.uniforms.uTime.value += Math.min(delta, 0.05);
  });

  return (
    <mesh
      geometry={geo}
      material={children ? undefined : shaderMat}
      position={position}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
    >
      {children}
    </mesh>
  );
});

/**
 * One-shot procedural reflection probe (no remote HDRI). Without it every metallic
 * surface has nothing to reflect and collapses into a flat black silhouette.
 */
export const StudioReflections = memo(function StudioReflections({ intensity = 0.5 }) {
  return (
    <Environment resolution={64} frames={1} environmentIntensity={intensity}>
      <Lightformer form="rect" intensity={2.2} color="#F1F5F9" position={[0, 8, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[14, 14, 1]} />
      <Lightformer form="rect" intensity={2.6} color="#FFE8C2" position={[7, 2.5, 6]} rotation={[0, Math.PI * 1.25, 0]} scale={[7, 4, 1]} />
      <Lightformer form="rect" intensity={1.8} color="#93C5FD" position={[-8, 2, 3]} rotation={[0, Math.PI / 2, 0]} scale={[8, 3, 1]} />
      <Lightformer form="rect" intensity={1.2} color="#CBD5E1" position={[0, 1.5, -9]} scale={[12, 3, 1]} />
    </Environment>
  );
});
