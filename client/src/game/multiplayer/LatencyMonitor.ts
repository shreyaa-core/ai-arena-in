/**
 * Rolling RTT latency monitor for multiplayer HUD diagnostics.
 */
export class LatencyMonitor {
  private readonly samples: number[] = [];
  private readonly maxSamples: number;

  constructor(maxSamples = 20) {
    this.maxSamples = maxSamples;
  }

  recordSample(rttMs: number): void {
    if (!Number.isFinite(rttMs) || rttMs < 0) return;
    this.samples.push(rttMs);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  getAverageMs(): number {
    if (this.samples.length === 0) return 0;
    const sum = this.samples.reduce((a, b) => a + b, 0);
    return Math.round(sum / this.samples.length);
  }

  getJitterMs(): number {
    if (this.samples.length < 2) return 0;
    const avg = this.getAverageMs();
    const variance =
      this.samples.reduce((acc, v) => acc + (v - avg) ** 2, 0) / this.samples.length;
    return Math.round(Math.sqrt(variance));
  }

  reset(): void {
    this.samples.length = 0;
  }
}
