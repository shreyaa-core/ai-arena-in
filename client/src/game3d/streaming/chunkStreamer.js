/**
 * Parses a `"cx:cz"` chunk grid key into integer cell coordinates.
 */
export function parseChunkKey(key) {
  const [cxStr, czStr] = String(key).split(":");
  return { cx: Number(cxStr) || 0, cz: Number(czStr) || 0 };
}

/**
 * Computes world-space center of a grid chunk `"cx:cz"`.
 */
export function computeChunkCenter(key, chunkSize = 280) {
  const { cx, cz } = parseChunkKey(key);
  return {
    x: (cx + 0.5) * chunkSize,
    z: (cz + 0.5) * chunkSize,
  };
}

/**
 * Spatial Chunk Streaming Manager with hysteresis (`unloadRadius > loadRadius`),
 * view-direction priority sorting, and per-frame load budgeting to eliminate
 * frame-time spikes when traversing large worlds.
 */
export class ChunkStreamer {
  constructor({
    chunks = [],
    chunkSize = 280,
    loadRadius = 680,
    unloadRadius = 860,
    maxLoadsPerFrame = 2,
  } = {}) {
    this.chunkSize = chunkSize;
    this.loadRadius = loadRadius;
    this.unloadRadius = Math.max(unloadRadius, loadRadius + chunkSize * 0.25);
    this.maxLoadsPerFrame = Math.max(1, maxLoadsPerFrame);

    this.descriptors = chunks.map((chunk) => {
      const center =
        chunk.centerX !== undefined && chunk.centerZ !== undefined
          ? { x: chunk.centerX, z: chunk.centerZ }
          : computeChunkCenter(chunk.key, chunkSize);
      return {
        key: chunk.key,
        centerX: center.x,
        centerZ: center.z,
        radius: chunk.radius ?? chunkSize * 0.72,
        data: chunk,
      };
    });

    this.loaded = new Map();
    this.pendingCount = 0;
  }

  /**
   * Advances streaming state for focus `(x, z)` and optional view forward `(fx, fz)`.
   * Returns `{ activeChunks, changed, stats }`.
   */
  update(focusX = 0, focusZ = 0, { forwardX = 0, forwardZ = 0, budget = this.maxLoadsPerFrame } = {}) {
    let changed = false;
    const toLoad = [];

    for (const desc of this.descriptors) {
      const dx = desc.centerX - focusX;
      const dz = desc.centerZ - focusZ;
      const edgeDist = Math.max(0, Math.hypot(dx, dz) - desc.radius);
      const isLoaded = this.loaded.has(desc.key);

      if (isLoaded) {
        if (edgeDist > this.unloadRadius) {
          this.loaded.delete(desc.key);
          changed = true;
        }
      } else if (edgeDist <= this.loadRadius) {
        const dist = Math.hypot(dx, dz) || 1;
        const align = (dx / dist) * forwardX + (dz / dist) * forwardZ;
        // Prioritize chunks ahead of the camera and closest to player
        const priorityScore = edgeDist - align * this.chunkSize * 0.35;
        toLoad.push({ desc, priorityScore });
      }
    }

    toLoad.sort((a, b) => a.priorityScore - b.priorityScore);
    const loadLimit = Math.min(budget, toLoad.length);
    for (let i = 0; i < loadLimit; i++) {
      const { desc } = toLoad[i];
      this.loaded.set(desc.key, desc.data);
      changed = true;
    }

    this.pendingCount = Math.max(0, toLoad.length - loadLimit);

    return {
      activeChunks: Array.from(this.loaded.values()),
      loadedKeys: Array.from(this.loaded.keys()),
      changed,
      stats: {
        active: this.loaded.size,
        total: this.descriptors.length,
        pending: this.pendingCount,
      },
    };
  }

  /**
   * Immediately streams in all chunks within `loadRadius` (useful for initial spawn).
   */
  prime(focusX = 0, focusZ = 0) {
    return this.update(focusX, focusZ, { budget: this.descriptors.length });
  }
}
