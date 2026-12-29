import * as THREE from "three";

export const ATMOSPHERIC_SKY_VERT = `
  varying vec3 vRayDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vRayDir = mat3(modelMatrix) * position;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const ATMOSPHERIC_SKY_FRAG = `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uCloudColor;
  uniform vec3 uCloudShadowColor;
  uniform float uCelestialScale;
  uniform float uIsNight;
  uniform float uRayleighStrength;
  uniform float uMieStrength;
  uniform float uCloudCoverage;
  uniform float uCloudDensity;
  uniform float uCloudOpacity;
  uniform float uCloudSteps;

  varying vec3 vRayDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbmClouds(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = rot * p * 2.04 + vec2(17.1, 9.7);
      a *= 0.5;
    }
    return v;
  }

  // Henyey-Greenstein scattering phase function
  float hgPhase(float cosTheta, float g) {
    float g2 = g * g;
    return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(0.001, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
  }

  // Physical Rayleigh + Mie atmospheric sky radiance
  vec3 computeAtmosphericSky(vec3 dir, vec3 sunDir) {
    float y = dir.y;
    if (y < 0.0) {
      return mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.35, y));
    }

    float zenith = clamp(y, 0.0, 1.0);
    float sunHeight = clamp(sunDir.y, -0.15, 1.0);
    float cosTheta = dot(dir, sunDir);

    // Optical air mass & Rayleigh wavelength extinction (R < G < B scatter)
    float opticalDepth = 1.0 / (zenith + 0.14);
    vec3 betaR = vec3(0.28, 0.58, 1.18) * uRayleighStrength;
    vec3 rayleighTrans = exp(-betaR * opticalDepth * 0.42);
    float rayleighPhase = 0.75 * (1.0 + cosTheta * cosTheta);

    vec3 baseGrad = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.25, zenith));
    baseGrad = mix(baseGrad, uTopColor, smoothstep(0.20, 0.86, zenith));

    // Warm horizon Mie forward scatter when sun is low
    float sunsetFactor = 1.0 - smoothstep(0.05, 0.55, max(0.0, sunHeight));
    float miePhase = hgPhase(cosTheta, 0.76);
    vec3 scatterCol = baseGrad * (0.72 + 0.28 * rayleighTrans * rayleighPhase);
    scatterCol += uSunColor * miePhase * uMieStrength * (0.55 + 0.9 * sunsetFactor) * uCelestialScale;

    // Horizon atmospheric aerial glow
    float horizonBand = exp(-zenith * 6.5);
    scatterCol = mix(scatterCol, uHorizonColor, horizonBand * (0.42 + 0.25 * sunsetFactor) * (1.0 - uIsNight * 0.5));

    // Crisp sun / moon disc
    float sunDot = max(cosTheta, 0.0);
    scatterCol += uSunColor * pow(sunDot, 220.0) * (1.25 * uCelestialScale);
    scatterCol += vec3(1.0, 0.99, 0.95) * smoothstep(0.9978, 0.9993, sunDot) * (1.45 * uCelestialScale);

    return scatterCol;
  }

  // Raymarched volumetric cloud slab between altitudes H0 and H1
  vec4 raymarchVolumetricClouds(vec3 dir, vec3 sunDir, vec2 fragCoord) {
    if (dir.y < 0.03 || uCloudOpacity <= 0.01) {
      return vec4(0.0);
    }

    const float H0 = 240.0;
    const float H1 = 360.0;
    float tStart = H0 / max(dir.y, 0.04);
    float tEnd = H1 / max(dir.y, 0.04);
    float steps = clamp(uCloudSteps, 6.0, 28.0);
    float dt = (tEnd - tStart) / steps;

    // Interleaved gradient noise jitter prevents banding at grazing angles
    float jitter = fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
    float t = tStart + jitter * dt;

    float cosTheta = dot(dir, sunDir);
    float phase = mix(hgPhase(cosTheta, 0.65), hgPhase(cosTheta, -0.25), 0.35);

    vec3 accumLight = vec3(0.0);
    float transmittance = 1.0;
    vec2 windShift = vec2(uTime * 3.8, uTime * 1.6);

    for (int i = 0; i < 28; i++) {
      if (float(i) >= steps || transmittance < 0.03) break;
      vec3 pos = dir * t;
      float hNorm = clamp((pos.y - H0) / (H1 - H0), 0.0, 1.0);

      // Vertical cloud anvil / cumulus envelope
      float heightProfile = smoothstep(0.0, 0.22, hNorm) * smoothstep(1.0, 0.55, hNorm);
      vec2 sampleUV = pos.xz * 0.00145 + windShift * 0.0022;
      float n = fbmClouds(sampleUV + vec2(hNorm * 0.12, -hNorm * 0.08));
      float density = max(0.0, n - (1.0 - uCloudCoverage)) * heightProfile * uCloudDensity;

      if (density > 0.002) {
        // One-step directional light march for self-shadowing
        vec3 sunSamplePos = pos + sunDir * 42.0;
        float sunN = fbmClouds(sunSamplePos.xz * 0.00145 + windShift * 0.0022);
        float sunOcc = max(0.0, sunN - (1.0 - uCloudCoverage)) * 1.35;
        float lightEnergy = exp(-sunOcc * 2.4);

        vec3 cloudLit = mix(uCloudShadowColor, uCloudColor, lightEnergy);
        cloudLit += uSunColor * phase * lightEnergy * 0.65 * (1.0 - uIsNight * 0.75);

        float stepAlpha = 1.0 - exp(-density * 1.45);
        accumLight += transmittance * cloudLit * stepAlpha;
        transmittance *= (1.0 - stepAlpha);
      }
      t += dt;
    }

    float horizonFade = smoothstep(0.03, 0.22, dir.y);
    float alpha = (1.0 - transmittance) * horizonFade * uCloudOpacity;
    return vec4(accumLight * horizonFade, alpha);
  }

  void main() {
    vec3 dir = normalize(vRayDir);
    vec3 sunDir = normalize(uSunDir);

    vec3 skyCol = computeAtmosphericSky(dir, sunDir);
    vec4 clouds = raymarchVolumetricClouds(dir, sunDir, gl_FragCoord.xy);
    vec3 finalCol = skyCol * (1.0 - clouds.a) + clouds.rgb * uCloudOpacity;

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export function createAtmosphericSkyUniforms(preset, quality = "high") {
  const isNight = preset.id === "night" ? 1.0 : 0.0;
  const steps = quality === "low" ? 8 : quality === "medium" ? 16 : 24;
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(...preset.sunPos).normalize() },
    uSunColor: { value: new THREE.Color(preset.sunColor) },
    uTopColor: { value: new THREE.Color(preset.top) },
    uMidColor: { value: new THREE.Color(preset.mid) },
    uHorizonColor: { value: new THREE.Color(preset.horizon) },
    uGroundColor: { value: new THREE.Color(preset.ground) },
    uCloudColor: { value: new THREE.Color(preset.cloudColor) },
    uCloudShadowColor: {
      value: new THREE.Color(preset.cloudEmissive || preset.mid).lerp(new THREE.Color(preset.top), 0.35),
    },
    uCelestialScale: { value: preset.celestialScale },
    uIsNight: { value: isNight },
    uRayleighStrength: { value: isNight ? 0.45 : 1.0 },
    uMieStrength: { value: preset.id === "evening" ? 0.95 : preset.id === "morning" ? 0.85 : isNight ? 0.35 : 0.65 },
    uCloudCoverage: { value: isNight ? 0.42 : preset.id === "day" ? 0.56 : 0.52 },
    uCloudDensity: { value: isNight ? 1.1 : 1.85 },
    uCloudOpacity: { value: preset.cloudOpacity ?? 0.85 },
    uCloudSteps: { value: steps },
  };
}
