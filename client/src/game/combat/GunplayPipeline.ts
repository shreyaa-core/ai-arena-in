import type { Vec3 } from "../core/types.ts";
import { type WeaponId, WEAPON_CATALOG } from "../weapons/WeaponCatalog.ts";
import { WeaponController } from "../weapons/WeaponController.ts";

export interface AuthoritativeShotAck {
  seq: number;
  accepted: boolean;
  hit: boolean;
  hitZone: "head" | "body" | "none";
  serverAmmoInMag: number;
  damageApplied: number;
  eliminated: boolean;
  reason?: string;
}

export interface GunplayFeedbackEvent {
  phase: "local_cosmetic" | "server_confirmed" | "server_rejected";
  seq: number;
  weaponId: WeaponId;
  timestampMs: number;
  localFeedbackMs: number;
  confirmLatencyMs?: number;
  hit?: boolean;
  hitZone?: "head" | "body" | "none";
  damageApplied?: number;
  eliminated?: boolean;
  ammoSynced?: boolean;
}

export interface HitMarkerState {
  kind: "none" | "body" | "head" | "kill";
  damageText: number;
  ttlSec: number;
}

/**
 * Separates immediate local cosmetic shooting feedback (0ms muzzle flash,
 * recoil, sound, tracer) from authoritative server combat outcomes
 * (hit markers, damage numbers, eliminations, and ammo reconciliation).
 */
export class GunplayPipeline {
  readonly weapons = new WeaponController();
  hitMarker: HitMarkerState = { kind: "none", damageText: 0, ttlSec: 0 };
  private readonly pendingSeqTimes = new Map<number, number>();
  private readonly events: GunplayFeedbackEvent[] = [];

  getEvents(): readonly GunplayFeedbackEvent[] {
    return this.events;
  }

  /**
   * Triggers immediate local cosmetic shot feedback and returns the ShotIntent
   * to send to the authoritative server. Never applies authoritative damage locally.
   */
  fireLocal(origin: Vec3, direction: Vec3, nowMs = performance.now()) {
    const start = performance.now();
    const shot = this.weapons.fire(origin, direction, nowMs);
    if (!shot) return null;

    const spec = WEAPON_CATALOG[shot.intent.weaponId as WeaponId];
    const endPt: Vec3 = {
      x: origin.x + direction.x * spec.maxRange,
      y: origin.y + direction.y * spec.maxRange,
      z: origin.z + direction.z * spec.maxRange,
    };

    // Immediate local cosmetic VFX (muzzle flash + tracer)
    this.weapons.effects.spawnShot(origin, endPt, false, false);
    this.pendingSeqTimes.set(shot.intent.seq, start);

    const localFeedbackMs = Number((performance.now() - start).toFixed(3));
    this.events.push({
      phase: "local_cosmetic",
      seq: shot.intent.seq,
      weaponId: spec.id,
      timestampMs: nowMs,
      localFeedbackMs,
    });

    return {
      ...shot,
      localFeedbackMs,
    };
  }

  /**
   * Applies an authoritative server shot acknowledgment.
   * Reconciles magazine ammo against server truth and triggers confirmed
   * hit marker / damage / kill feedback.
   */
  applyServerAck(ack: AuthoritativeShotAck, nowMs = performance.now()): GunplayFeedbackEvent {
    const sentAt = this.pendingSeqTimes.get(ack.seq) ?? nowMs;
    this.pendingSeqTimes.delete(ack.seq);
    const confirmLatencyMs = Number(Math.max(0, nowMs - sentAt).toFixed(2));

    const slot = this.weapons.inventory.getActiveSlot();
    const weaponId = (this.weapons.inventory.getEquippedId() ?? "assault") as WeaponId;
    let ammoSynced = false;

    // Server ammo ALWAYS wins over local client prediction
    if (slot && typeof ack.serverAmmoInMag === "number" && slot.ammoInMag !== ack.serverAmmoInMag) {
      slot.ammoInMag = Math.max(0, ack.serverAmmoInMag);
      ammoSynced = true;
    }

    if (!ack.accepted) {
      const evt: GunplayFeedbackEvent = {
        phase: "server_rejected",
        seq: ack.seq,
        weaponId,
        timestampMs: nowMs,
        localFeedbackMs: 0,
        confirmLatencyMs,
        ammoSynced,
      };
      this.events.push(evt);
      return evt;
    }

    if (ack.hit) {
      const kind = ack.eliminated ? "kill" : ack.hitZone === "head" ? "head" : "body";
      this.hitMarker = {
        kind,
        damageText: ack.damageApplied,
        ttlSec: ack.eliminated ? 0.42 : 0.24,
      };
      this.weapons.audio.playHitConfirm(ack.hitZone === "head" || ack.eliminated);
    }

    const evt: GunplayFeedbackEvent = {
      phase: "server_confirmed",
      seq: ack.seq,
      weaponId,
      timestampMs: nowMs,
      localFeedbackMs: 0,
      confirmLatencyMs,
      hit: ack.hit,
      hitZone: ack.hitZone,
      damageApplied: ack.damageApplied,
      eliminated: ack.eliminated,
      ammoSynced,
    };
    this.events.push(evt);
    return evt;
  }

  update(dtSec: number, speed = 0) {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    if (this.hitMarker.ttlSec > 0) {
      this.hitMarker.ttlSec = Math.max(0, this.hitMarker.ttlSec - dt);
      if (this.hitMarker.ttlSec === 0) {
        this.hitMarker.kind = "none";
        this.hitMarker.damageText = 0;
      }
    }
    return this.weapons.update(dt, speed);
  }
}
