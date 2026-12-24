import type { Vec3 } from "../core/types.ts";

export interface MuzzleFlashFx {
  position: Vec3;
  ttlSec: number;
}

export interface TracerFx {
  start: Vec3;
  end: Vec3;
  ttlSec: number;
}

export interface ImpactFx {
  position: Vec3;
  isHeadshot: boolean;
  hitTarget: boolean;
  ttlSec: number;
}

/**
 * Local VFX queue driven strictly by replicated/confirmed gameplay events
 * (never emits separate network packets per visual effect).
 */
export class WeaponEffects {
  readonly flashes: MuzzleFlashFx[] = [];
  readonly tracers: TracerFx[] = [];
  readonly impacts: ImpactFx[] = [];

  spawnShot(start: Vec3, end: Vec3, hitTarget: boolean, isHeadshot = false): void {
    this.flashes.push({ position: { ...start }, ttlSec: 0.055 });
    this.tracers.push({ start: { ...start }, end: { ...end }, ttlSec: 0.09 });
    if (hitTarget) {
      this.impacts.push({ position: { ...end }, isHeadshot, hitTarget, ttlSec: 0.25 });
    }
    if (this.tracers.length > 24) this.tracers.shift();
    if (this.impacts.length > 24) this.impacts.shift();
    if (this.flashes.length > 8) this.flashes.shift();
  }

  update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].ttlSec -= dt;
      if (this.flashes[i].ttlSec <= 0) this.flashes.splice(i, 1);
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].ttlSec -= dt;
      if (this.tracers[i].ttlSec <= 0) this.tracers.splice(i, 1);
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      this.impacts[i].ttlSec -= dt;
      if (this.impacts[i].ttlSec <= 0) this.impacts.splice(i, 1);
    }
  }
}
