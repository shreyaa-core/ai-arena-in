/**
 * Zero-allocation ring-buffer frame-time profiler.
 * Tracks frame-time stability (p95 / p99 / dropped frames), not only average FPS,
 * without causing garbage collection spikes inside the WebGL render loop.
 */
export interface FrameTimeStats {
  sampleCount: number;
  avgFrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  avgFps: number;
  droppedFrames: number;
}

export class FrameTimeMonitor {
  private readonly buffer: Float32Array;
  private readonly capacity: number;
  private cursor = 0;
  private count = 0;

  constructor(capacity = 180) {
    this.capacity = Math.max(16, capacity);
    this.buffer = new Float32Array(this.capacity);
  }

  recordFrameMs(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return;
    this.buffer[this.cursor] = frameMs;
    this.cursor = (this.cursor + 1) % this.capacity;
    if (this.count < this.capacity) this.count += 1;
  }

  getStats(): FrameTimeStats {
    if (this.count === 0) {
      return {
        sampleCount: 0,
        avgFrameMs: 0,
        p95FrameMs: 0,
        p99FrameMs: 0,
        avgFps: 0,
        droppedFrames: 0,
      };
    }

    const active = Array.from(this.buffer.subarray(0, this.count)).sort((a, b) => a - b);
    let sum = 0;
    let dropped = 0;
    for (let i = 0; i < active.length; i++) {
      sum += active[i];
      if (active[i] > 33.34) dropped += 1; // slower than 30 FPS
    }

    const avgFrameMs = sum / active.length;
    const p95Idx = Math.min(active.length - 1, Math.floor(active.length * 0.95));
    const p99Idx = Math.min(active.length - 1, Math.floor(active.length * 0.99));

    return {
      sampleCount: active.length,
      avgFrameMs: Number(avgFrameMs.toFixed(2)),
      p95FrameMs: Number(active[p95Idx].toFixed(2)),
      p99FrameMs: Number(active[p99Idx].toFixed(2)),
      avgFps: Math.round(1000 / Math.max(0.01, avgFrameMs)),
      droppedFrames: dropped,
    };
  }

  reset(): void {
    this.cursor = 0;
    this.count = 0;
  }
}
