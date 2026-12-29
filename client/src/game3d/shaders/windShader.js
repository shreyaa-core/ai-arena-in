import * as THREE from "three";

/**
 * Shared global wind uniforms updated once per frame across all foliage,
 * grass fields, and cloth banners.
 */
export const WIND_UNIFORMS = {
  uWindTime: { value: 0 },
  uWindStrength: { value: 1.0 },
  uWindDir: { value: new THREE.Vector2(0.84, 0.54).normalize() },
};

export function stepWindTime(elapsedTime, strength = 1.0) {
  WIND_UNIFORMS.uWindTime.value = elapsedTime;
  WIND_UNIFORMS.uWindStrength.value = strength;
}

const UP_NORMAL_CHUNK = THREE.ShaderChunk.normal_fragment_begin.replace(
  "gl_FrontFacing ? 1.0 : - 1.0",
  "1.0",
);

/**
 * Enhances any Three.js MeshStandardMaterial or MeshLambertMaterial with a GPU
 * traveling gust-field vertex wind shader while keeping PBR lighting & shadows.
 */
export function applyWindShader(
  material,
  {
    mode = "grass", // "grass" | "foliage" | "cloth"
    amplitude = 0.065,
    frequency = 1.65,
    heightScale = 0.22,
    doubleSidedNormals = true,
  } = {},
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = WIND_UNIFORMS.uWindTime;
    shader.uniforms.uWindStrength = WIND_UNIFORMS.uWindStrength;
    shader.uniforms.uWindDir = WIND_UNIFORMS.uWindDir;
    shader.uniforms.uWindAmp = { value: amplitude };
    shader.uniforms.uWindFreq = { value: frequency };
    shader.uniforms.uWindHeight = { value: heightScale };

    const displacementGLSL =
      mode === "foliage"
        ? `
          #ifdef USE_INSTANCING
            vec2 anchorXZ = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
          #else
            vec2 anchorXZ = vec2(modelMatrix[3].x, modelMatrix[3].z);
          #endif
          float hNorm = clamp(position.y / max(0.001, uWindHeight), 0.0, 1.0);
          float gust = uWindTime * uWindFreq + dot(anchorXZ, uWindDir) * 0.35;
          float wave = sin(gust + position.y * 3.8) * 0.72 + sin(gust * 2.4 + position.z * 26.0) * 0.28;
          float crossWave = cos(gust * 0.82 + position.x * 5.2) * 0.48;
          transformed.x += (wave * uWindDir.x + crossWave * -uWindDir.y) * uWindAmp * uWindStrength * hNorm;
          transformed.z += (wave * uWindDir.y + crossWave * uWindDir.x) * uWindAmp * uWindStrength * hNorm;
        `
        : mode === "cloth"
          ? `
            float dropNorm = clamp(0.5 - position.y / max(0.001, uWindHeight), 0.0, 1.0);
            float billow = sin(uWindTime * uWindFreq + position.x * 3.2 - dropNorm * 2.8)
              + 0.45 * cos(uWindTime * (uWindFreq * 1.9) + position.y * 4.5);
            transformed.z += billow * uWindAmp * uWindStrength * dropNorm;
            transformed.x += sin(uWindTime * uWindFreq * 0.7 + dropNorm * 2.2) * uWindAmp * 0.35 * dropNorm;
          `
          : `
            #ifdef USE_INSTANCING
              vec2 anchorXZ = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
            #else
              vec2 anchorXZ = vec2(modelMatrix[3].x, modelMatrix[3].z);
            #endif
            float hNorm = clamp(position.y / max(0.001, uWindHeight), 0.0, 1.0);
            float bend = hNorm * hNorm;
            float spatialPhase = dot(anchorXZ, uWindDir) * 0.38;
            float gustField = sin(uWindTime * uWindFreq - spatialPhase) * 0.65
              + sin(uWindTime * (uWindFreq * 1.85) + anchorXZ.x * 0.7 - anchorXZ.y * 0.5) * 0.35;
            float flutter = sin(uWindTime * 4.4 + position.x * 19.0 + spatialPhase) * 0.16;
            float sway = (gustField + flutter) * uWindAmp * uWindStrength * bend;
            transformed.x += uWindDir.x * sway;
            transformed.z += uWindDir.y * sway;
            transformed.y -= abs(sway) * 0.22;
          `;

    shader.vertexShader = `
      uniform float uWindTime;
      uniform float uWindStrength;
      uniform vec2 uWindDir;
      uniform float uWindAmp;
      uniform float uWindFreq;
      uniform float uWindHeight;
      ${shader.vertexShader}
    `.replace("#include <begin_vertex>", `#include <begin_vertex>\n${displacementGLSL}`);

    if (doubleSidedNormals) {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        UP_NORMAL_CHUNK,
      );
    }
  };

  material.customProgramCacheKey = () => `ai-arena-wind-${mode}-${doubleSidedNormals ? 1 : 0}`;
  return material;
}
