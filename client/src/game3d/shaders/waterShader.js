import * as THREE from "three";

export const WATER_VERT = `
  uniform float uTime;
  uniform float uAmplitude;
  uniform float uWaveScale;
  uniform float uIsCircular;
  uniform float uRadius;
  uniform vec2 uSize;

  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;
  varying vec2 vWaterUv;
  varying float vShoreFactor;

  void main() {
    vec3 p = position;
    vec4 wpBase = modelMatrix * vec4(p, 1.0);
    float x = wpBase.x * uWaveScale;
    float z = wpBase.z * uWaveScale;

    // 4-wave directional harmonic/Gerstner-style swell
    float w1 = x * 1.5 + z * 0.7 + uTime * 1.65;
    float w2 = z * 2.1 - x * 0.65 + uTime * 1.25;
    float w3 = x * 3.4 - z * 2.2 - uTime * 2.1;
    float w4 = z * 4.3 + x * 1.8 + uTime * 2.7;

    float disp = uAmplitude * (
      sin(w1) * 0.42 +
      sin(w2) * 0.30 +
      sin(w3) * 0.17 +
      sin(w4) * 0.11
    );

    float dX = uAmplitude * uWaveScale * (
      cos(w1) * 1.5 * 0.42 -
      cos(w2) * 0.65 * 0.30 +
      cos(w3) * 3.4 * 0.17 +
      cos(w4) * 1.8 * 0.11
    );
    float dZ = uAmplitude * uWaveScale * (
      cos(w1) * 0.7 * 0.42 +
      cos(w2) * 2.1 * 0.30 -
      cos(w3) * 2.2 * 0.17 +
      cos(w4) * 4.3 * 0.11
    );

    // Local mesh lies in XY before rotation [-PI/2, 0, 0] -> +Z is world +Y
    p.z += disp;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vWaveNormal = normalize(vec3(-dX, 1.0, -dZ));
    vWaterUv = uv;

    if (uIsCircular > 0.5) {
      float rNorm = clamp(length(position.xy) / max(0.001, uRadius), 0.0, 1.0);
      vShoreFactor = smoothstep(0.62, 1.0, rNorm);
    } else {
      float edgeY = abs(position.y) / max(0.001, uSize.y * 0.5);
      vShoreFactor = smoothstep(0.58, 1.0, edgeY);
    }

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const WATER_FRAG = `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyColor;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uOpacity;

  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;
  varying vec2 vWaterUv;
  varying float vShoreFactor;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  vec3 rippleNormal(vec2 wp, float t) {
    vec2 uvA = wp * 1.35 + vec2(t * 0.34, -t * 0.22);
    vec2 uvB = wp * 2.45 + vec2(-t * 0.28, t * 0.41);
    float eps = 0.08;
    float h0 = valueNoise(uvA) * 0.6 + valueNoise(uvB) * 0.4;
    float hx = valueNoise(uvA + vec2(eps, 0.0)) * 0.6 + valueNoise(uvB + vec2(eps, 0.0)) * 0.4;
    float hz = valueNoise(uvA + vec2(0.0, eps)) * 0.6 + valueNoise(uvB + vec2(0.0, eps)) * 0.4;
    return normalize(vec3((h0 - hx) * 1.25, 1.0, (h0 - hz) * 1.25));
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    vec3 microN = rippleNormal(vWorldPos.xz, uTime);
    vec3 N = normalize(mix(vWaveNormal, microN, 0.42));

    // Schlick Fresnel reflection
    float NdotV = max(dot(N, V), 0.0);
    float fresnel = 0.03 + 0.97 * pow(1.0 - NdotV, 4.6);

    // Depth-based color absorption (shallow turquoise rim -> deep navy/azure center)
    vec3 waterBody = mix(uDeepColor, uShallowColor, vShoreFactor);

    // Specular solar glint & reflected sky radiance
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 160.0) * 1.65;
    float broadGlint = pow(max(dot(N, H), 0.0), 22.0) * 0.22;
    vec3 reflectedSky = mix(uSkyColor, uSunColor, 0.22 + broadGlint);

    // Subtle procedural caustics shimmer in shallow water
    float caustic = pow(valueNoise(vWorldPos.xz * 3.1 + vec2(uTime * 0.4, -uTime * 0.3)), 3.0);
    waterBody += uShallowColor * caustic * 0.26 * (0.35 + 0.65 * vShoreFactor);

    vec3 col = mix(waterBody, reflectedSky, clamp(fresnel * 0.85, 0.0, 0.92));
    col += uSunColor * spec;

    // Animated shoreline foam near bank/shoreline
    float foamNoise = valueNoise(vWorldPos.xz * 4.5 + vec2(uTime * 0.5, uTime * 0.25));
    float shoreFoam = smoothstep(0.66, 0.96, vShoreFactor + foamNoise * 0.22 - 0.14);
    col = mix(col, vec3(0.92, 0.96, 1.0), shoreFoam * 0.52);

    // Scene distance fog
    float camDist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(uFogNear, uFogFar, camDist);
    col = mix(col, uFogColor, fogFactor);

    float alpha = mix(uOpacity, 0.98, clamp(fresnel * 0.5 + shoreFoam * 0.4, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createWaterShaderMaterial({
  radius = null,
  size = [10, 10],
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
} = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uAmplitude: { value: amplitude },
      uWaveScale: { value: waveScale },
      uIsCircular: { value: radius ? 1.0 : 0.0 },
      uRadius: { value: radius || 1.0 },
      uSize: { value: new THREE.Vector2(size[0], size[1]) },
      uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
      uSunColor: { value: new THREE.Color(sunColor) },
      uSkyColor: { value: new THREE.Color(skyColor) },
      uShallowColor: { value: new THREE.Color(shallowColor) },
      uDeepColor: { value: new THREE.Color(deepColor) },
      uFogColor: { value: new THREE.Color(fogColor) },
      uFogNear: { value: fogNear },
      uFogFar: { value: fogFar },
      uOpacity: { value: opacity },
    },
  });
}
