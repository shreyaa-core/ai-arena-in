import type { WeaponId } from "./WeaponCatalog.ts";

/**
 * Lightweight procedural Web Audio synthesizer for weapon & combat feedback.
 * Safely no-ops in headless/test environments without AudioContext.
 */
export class WeaponAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  playShot(weaponId: WeaponId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freqMap: Record<WeaponId, number> = {
      assault: 155,
      smg: 215,
      sniper: 82,
      shotgun: 68,
      pistol: 245,
    };
    const durMap: Record<WeaponId, number> = {
      assault: 0.09,
      smg: 0.06,
      sniper: 0.24,
      shotgun: 0.19,
      pistol: 0.075,
    };
    osc.type = weaponId === "sniper" || weaponId === "shotgun" ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(freqMap[weaponId], now);
    osc.frequency.exponentialRampToValueAtTime(34, now + durMap[weaponId]);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durMap[weaponId]);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durMap[weaponId]);
  }

  playReload(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.setValueAtTime(480, now + 0.09);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playHitConfirm(headshot: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(headshot ? 980 : 620, now);
    gain.gain.setValueAtTime(headshot ? 0.14 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (headshot ? 0.12 : 0.065));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }
}
