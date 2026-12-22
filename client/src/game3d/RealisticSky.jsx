import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const SKY_VERT = `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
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

    // Soft atmospheric sun glow & crisp glowing disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunDot, 12.0) * 0.28;
    col += uSunColor * pow(sunDot, 220.0) * 1.15;
    col += vec3(1.0, 0.99, 0.94) * smoothstep(0.9975, 0.9992, sunDot) * 1.4;

    gl_FragColor = vec4(col, 1.0);
  }
`;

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

/**
 * Pure Three.js atmospheric gradient sky dome with glowing sun disc, soft horizon
 * haze, and gently drifting fluffy cumulus clouds. Zero external assets.
 */
export const RealisticSky = memo(function RealisticSky({ preset = "day" }) {
  const cloudsGroupRef = useRef(null);
  const isDusk = preset === "dusk";

  const uniforms = useMemo(() => {
    if (isDusk) {
      return {
        uTopColor: { value: new THREE.Color("#1E3A5F") },
        uMidColor: { value: new THREE.Color("#52749C") },
        uHorizonColor: { value: new THREE.Color("#F4B27A") },
        uGroundColor: { value: new THREE.Color("#3D352E") },
        uSunDir: { value: new THREE.Vector3(-42, 11.5, -56).normalize() },
        uSunColor: { value: new THREE.Color("#FFD59A") },
      };
    }
    return {
      uTopColor: { value: new THREE.Color("#1D6FE0") },
      uMidColor: { value: new THREE.Color("#5AA8F5") },
      uHorizonColor: { value: new THREE.Color("#DCEEFF") },
      uGroundColor: { value: new THREE.Color("#5A7A48") },
      uSunDir: { value: new THREE.Vector3(36, 26, -42).normalize() },
      uSunColor: { value: new THREE.Color("#FFF4C8") },
    };
  }, [isDusk]);

  const clouds = useMemo(() => buildCloudConfigs(isDusk ? 41 : 7), [isDusk]);

  useFrame((_, delta) => {
    if (cloudsGroupRef.current) {
      cloudsGroupRef.current.rotation.y += Math.min(delta, 0.05) * 0.0045;
    }
  });

  const cloudColor = isDusk ? "#FDE2C4" : "#FFFFFF";
  const cloudEmissive = isDusk ? "#F59E56" : "#DBEAFE";

  return (
    <group>
      {/* Gradient Sky Dome */}
      <mesh frustumCulled={false}>
        <sphereGeometry args={[180, 32, 20]} />
        <shaderMaterial
          vertexShader={SKY_VERT}
          fragmentShader={SKY_FRAG}
          uniforms={uniforms}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {/* Soft Gently Drifting Cumulus Clouds */}
      <group ref={cloudsGroupRef}>
        {clouds.map((c) => (
          <group key={c.id} position={[c.x, c.y, c.z]} rotation={[0, c.rotY, 0]} scale={c.scale}>
            {c.puffs.map((p, idx) => (
              <mesh key={idx} position={[p.ox, p.oy, p.oz]} scale={[p.rx, p.ry, p.rz]}>
                <sphereGeometry args={[1, 10, 8]} />
                <meshStandardMaterial
                  color={cloudColor}
                  emissive={cloudEmissive}
                  emissiveIntensity={isDusk ? 0.28 : 0.18}
                  roughness={1}
                  transparent
                  opacity={isDusk ? 0.86 : 0.9}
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
