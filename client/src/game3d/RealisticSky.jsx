import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const SKY_VERT = `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    // Direction from the dome's own centre, so the sky can travel with the player
    vWorldPos = mat3(modelMatrix) * position;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uCelestialScale;
  varying vec3 vWorldPos;

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = dir.y;

    vec3 col;
    if (h >= 0.0) {
      float t1 = smoothstep(0.0, 0.24, h);
      float t2 = smoothstep(0.20, 0.85, h);
      col = mix(uHorizonColor, uMidColor, t1);
      col = mix(col, uTopColor, t2);
    } else {
      col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.35, h));
    }

    // Soft atmospheric sun/moon glow & crisp glowing disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunDot, 10.0) * (0.28 * uCelestialScale);
    col += uSunColor * pow(sunDot, 200.0) * (1.15 * uCelestialScale);
    col += vec3(1.0, 0.99, 0.95) * smoothstep(0.9974, 0.9991, sunDot) * (1.35 * uCelestialScale);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const TIME_OF_DAY_PRESETS = {
  morning: {
    id: "morning",
    label: "Morning",
    short: "Morn",
    top: "#2E64A8",
    mid: "#7FA9D6",
    horizon: "#FAD4B2",
    ground: "#4A5A42",
    sunPos: [48, 12, -38],
    sunColor: "#FFE1B0",
    celestialScale: 1.0,
    cloudColor: "#FFF1E2",
    cloudEmissive: "#F9B886",
    cloudEmissiveIntensity: 0.22,
    cloudOpacity: 0.88,
    fogColor: "#E8CBB4",
    fogNear: 28,
    fogFar: 98,
    bg: "#6C97C4",
    ambient: 0.56,
    ambientColor: "#FFEAD2",
    hemiTop: "#CBE2FA",
    hemiBottom: "#3D4F32",
    hemiIntensity: 0.72,
    keyPos: [26, 16, -18],
    keyIntensity: 2.0,
    keyColor: "#FFD9A8",
    fillIntensity: 0.85,
    fillColor: "#B7D5F6",
    showStars: false,
  },
  day: {
    id: "day",
    label: "Day",
    short: "Day",
    top: "#1D6FE0",
    mid: "#5AA8F5",
    horizon: "#DCEEFF",
    ground: "#5A7A48",
    sunPos: [36, 26, -42],
    sunColor: "#FFF4C8",
    celestialScale: 1.0,
    cloudColor: "#FFFFFF",
    cloudEmissive: "#DBEAFE",
    cloudEmissiveIntensity: 0.18,
    cloudOpacity: 0.9,
    fogColor: "#CFE5FA",
    fogNear: 32,
    fogFar: 105,
    bg: "#6CB4F5",
    ambient: 0.58,
    ambientColor: "#F8FAFC",
    hemiTop: "#BAE6FD",
    hemiBottom: "#3B5E2A",
    hemiIntensity: 0.74,
    keyPos: [22, 26, 16],
    keyIntensity: 2.25,
    keyColor: "#FFF3D6",
    fillIntensity: 0.78,
    fillColor: "#BFDBFE",
    showStars: false,
  },
  evening: {
    id: "evening",
    label: "Evening",
    short: "Eve",
    top: "#1E3A5F",
    mid: "#52749C",
    horizon: "#F4B27A",
    ground: "#3D352E",
    sunPos: [-42, 11.5, -56],
    sunColor: "#FFD59A",
    celestialScale: 1.05,
    cloudColor: "#FDE2C4",
    cloudEmissive: "#F59E56",
    cloudEmissiveIntensity: 0.28,
    cloudOpacity: 0.86,
    fogColor: "#D49A6E",
    fogNear: 26,
    fogFar: 92,
    bg: "#4A6B8E",
    ambient: 0.44,
    ambientColor: "#D8C9B8",
    hemiTop: "#A8C4E0",
    hemiBottom: "#2C261F",
    hemiIntensity: 0.65,
    keyPos: [-18, 16, -18],
    keyIntensity: 2.4,
    keyColor: "#FFC987",
    fillIntensity: 1.25,
    fillColor: "#B8D4F2",
    showStars: false,
  },
  night: {
    id: "night",
    label: "Night",
    short: "Night",
    top: "#040814",
    mid: "#0B162C",
    horizon: "#1B2E4E",
    ground: "#0B111C",
    sunPos: [-32, 28, -48],
    sunColor: "#CFE4FF",
    celestialScale: 0.78,
    cloudColor: "#334766",
    cloudEmissive: "#1E3A5F",
    cloudEmissiveIntensity: 0.14,
    cloudOpacity: 0.42,
    fogColor: "#14223B",
    fogNear: 24,
    fogFar: 88,
    bg: "#070E1F",
    ambient: 0.24,
    ambientColor: "#8EAAD8",
    hemiTop: "#3B5998",
    hemiBottom: "#101826",
    hemiIntensity: 0.42,
    keyPos: [-18, 22, -16],
    keyIntensity: 0.95,
    keyColor: "#9CC2FF",
    fillIntensity: 0.45,
    fillColor: "#4B6B9C",
    showStars: true,
  },
};

export function resolveTimeOfDay(preset) {
  if (preset === "dusk") return TIME_OF_DAY_PRESETS.evening;
  return TIME_OF_DAY_PRESETS[preset] || TIME_OF_DAY_PRESETS.day;
}

function buildCloudConfigs(seedOffset = 0) {
  const seeded = (n) => {
    const s = Math.sin((n + seedOffset) * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  const clouds = [];
  const count = 18;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (seeded(i * 3) - 0.5) * 0.28;
    const dist = 54 + seeded(i * 3 + 1) * 46;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = 20 + seeded(i * 3 + 2) * 18;
    const scale = 0.85 + seeded(i * 5 + 1) * 1.25;
    const puffs = [
      { ox: 0, oy: 0.4, oz: 0, rx: 4.8, ry: 2.1, rz: 3.6 },
      { ox: -3.2, oy: -0.2, oz: 0.5, rx: 3.5, ry: 1.5, rz: 2.8 },
      { ox: 3.4, oy: -0.1, oz: -0.4, rx: 3.8, ry: 1.6, rz: 2.9 },
      { ox: -1.4, oy: 1.2, oz: -0.6, rx: 2.8, ry: 1.5, rz: 2.4 },
      { ox: 1.6, oy: 1.0, oz: 0.8, rx: 2.6, ry: 1.35, rz: 2.2 },
    ];
    clouds.push({ id: i, x, y, z, scale, rotY: seeded(i * 7) * Math.PI * 2, puffs });
  }
  return clouds;
}

function buildStarPositions(count = 420) {
  const positions = new Float32Array(count * 3);
  const seeded = (n) => {
    const s = Math.sin(n * 91.3 + 17.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  for (let i = 0; i < count; i++) {
    const theta = seeded(i * 3 + 1) * Math.PI * 2;
    const phi = Math.acos(0.08 + seeded(i * 3 + 2) * 0.9); // upper sky hemisphere
    const r = 148 + seeded(i * 3 + 3) * 18;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  return positions;
}

/**
 * Pure Three.js atmospheric gradient sky dome supporting Morning, Day, Evening,
 * and Night (with glowing moon + starfield) plus gently drifting cumulus clouds.
 */
export const RealisticSky = memo(function RealisticSky({ preset = "day" }) {
  const cloudsGroupRef = useRef(null);
  const starsRef = useRef(null);
  const p = resolveTimeOfDay(preset);

  const uniforms = useMemo(
    () => ({
      uTopColor: { value: new THREE.Color(p.top) },
      uMidColor: { value: new THREE.Color(p.mid) },
      uHorizonColor: { value: new THREE.Color(p.horizon) },
      uGroundColor: { value: new THREE.Color(p.ground) },
      uSunDir: { value: new THREE.Vector3(...p.sunPos).normalize() },
      uSunColor: { value: new THREE.Color(p.sunColor) },
      uCelestialScale: { value: p.celestialScale },
    }),
    // Recreate cleanly on preset change so shader uniforms update immediately
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.id],
  );

  const clouds = useMemo(() => buildCloudConfigs(p.id === "evening" ? 41 : p.id === "morning" ? 19 : p.id === "night" ? 63 : 7), [p.id]);
  const starPositions = useMemo(() => buildStarPositions(460), []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (cloudsGroupRef.current) {
      cloudsGroupRef.current.rotation.y += dt * 0.0045;
    }
    if (starsRef.current) {
      starsRef.current.rotation.y += dt * 0.001;
    }
  });

  return (
    <group>
      {/* Gradient Sky Dome */}
      <mesh frustumCulled={false} renderOrder={-30} key={p.id}>
        <sphereGeometry args={[180, 32, 20]} />
        <shaderMaterial
          vertexShader={SKY_VERT}
          fragmentShader={SKY_FRAG}
          uniforms={uniforms}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {/* Starfield (Night Mode) */}
      {p.showStars && (
        <points ref={starsRef} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[starPositions, 3]}
            />
          </bufferGeometry>
          <pointsMaterial color="#F1F5F9" size={1.15} sizeAttenuation transparent opacity={0.9} depthWrite={false} />
        </points>
      )}

      {/* Soft Gently Drifting Cumulus Clouds */}
      <group ref={cloudsGroupRef}>
        {clouds.map((c) => (
          <group key={c.id} position={[c.x, c.y, c.z]} rotation={[0, c.rotY, 0]} scale={c.scale}>
            {c.puffs.map((pf, idx) => (
              <mesh key={idx} position={[pf.ox, pf.oy, pf.oz]} scale={[pf.rx, pf.ry, pf.rz]}>
                <sphereGeometry args={[1, 14, 10]} />
                <meshStandardMaterial
                  color={p.cloudColor}
                  emissive={p.cloudEmissive}
                  emissiveIntensity={p.cloudEmissiveIntensity}
                  roughness={1}
                  transparent
                  opacity={p.cloudOpacity}
                  depthWrite={false}
                />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
});
