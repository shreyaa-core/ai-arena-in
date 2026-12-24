import * as THREE from "three";
import type { AnimationState } from "../core/types.ts";
import type { ResolvedCharacterAnimation } from "./CharacterStateMachine.ts";

/**
 * Mixamo / Three.js GLB clip name aliases for automatic animation retargeting.
 */
const CLIP_ALIASES: Record<string, string[]> = {
  idle: ["idle", "standing", "breath"],
  walk: ["walk", "walking"],
  run: ["run", "running", "jog"],
  sprint: ["sprint", "run", "fast"],
  jump: ["jump", "air"],
};

export interface SkeletonBones {
  spine: THREE.Bone | null;
  chest: THREE.Bone | null;
  head: THREE.Bone | null;
  rightHand: THREE.Bone | null;
  rightForeArm: THREE.Bone | null;
  leftForeArm: THREE.Bone | null;
  hips: THREE.Bone | null;
}

export function discoverSkeletonBones(root: THREE.Object3D): SkeletonBones {
  const bones: SkeletonBones = {
    spine: null,
    chest: null,
    head: null,
    rightHand: null,
    rightForeArm: null,
    leftForeArm: null,
    hips: null,
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Bone)) return;
    const n = obj.name.toLowerCase();
    if (!bones.hips && (n.includes("hips") || n.includes("pelvis"))) bones.hips = obj;
    else if (!bones.rightHand && n.includes("righthand")) bones.rightHand = obj;
    else if (!bones.rightForeArm && n.includes("rightforearm")) bones.rightForeArm = obj;
    else if (!bones.leftForeArm && n.includes("leftforearm")) bones.leftForeArm = obj;
    else if (!bones.head && n.includes("head") && !n.includes("top")) bones.head = obj;
    else if (!bones.chest && (n.includes("spine2") || n.includes("chest") || n.includes("upperchest"))) {
      bones.chest = obj;
    } else if (!bones.spine && n.includes("spine")) bones.spine = obj;
  });

  return bones;
}

/**
 * Real Three.js AnimationMixer controller supporting:
 * - Cross-faded GLB animation clips with anti-foot-sliding playbackRate
 * - Automatic Mixamo/Three.js clip alias matching
 * - Upper-body procedural bone layers for aim, shoot recoil, reload, hit, crouch, and death
 */
export class CharacterAnimationController {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private activeAction: THREE.AnimationAction | null = null;
  private activeClipKey: string | null = null;
  private readonly bones: SkeletonBones;
  private recoilKick = 0;
  private timeAcc = 0;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    this.bones = discoverSkeletonBones(root);

    for (const [key, aliases] of Object.entries(CLIP_ALIASES)) {
      const clip = clips.find((c) => {
        const lower = c.name.toLowerCase();
        return aliases.some((a) => lower.includes(a));
      });
      if (clip) {
        const action = this.mixer.clipAction(clip);
        action.enabled = true;
        action.setEffectiveWeight(0);
        this.actions.set(key, action);
      }
    }
  }

  getBoneRig(): SkeletonBones {
    return this.bones;
  }

  private resolveClipKey(state: AnimationState): string {
    if (this.actions.has(state)) return state;
    switch (state) {
      case "sprint":
      case "walk_backward":
      case "strafe_left":
      case "strafe_right":
        return this.actions.has("run") ? "run" : "walk";
      case "crouch_walk":
        return this.actions.has("walk") ? "walk" : "idle";
      case "jump":
      case "fall":
      case "land":
        return this.actions.has("jump") ? "jump" : "idle";
      default:
        return this.actions.has("idle") ? "idle" : Array.from(this.actions.keys())[0] ?? "idle";
    }
  }

  update(dtSec: number, resolved: ResolvedCharacterAnimation, pitchRad = 0): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.timeAcc += dt;

    const targetKey = this.resolveClipKey(resolved.lowerBodyState);
    const nextAction = this.actions.get(targetKey) ?? null;

    if (nextAction && nextAction !== this.activeAction) {
      const fade = Math.max(0.06, resolved.blendDurationSec);
      if (this.activeAction) {
        this.activeAction.fadeOut(fade);
      }
      nextAction.reset().setEffectiveWeight(1).fadeIn(fade).play();
      this.activeAction = nextAction;
      this.activeClipKey = targetKey;
    } else if (nextAction && !nextAction.isRunning()) {
      nextAction.play();
    }

    if (this.activeAction) {
      const isBackward = resolved.lowerBodyState === "walk_backward";
      this.activeAction.timeScale = isBackward
        ? -resolved.playbackRate
        : resolved.playbackRate;
    }

    this.mixer.update(dt);

    // Upper-body procedural layer overlays so all 17 states animate naturally
    if (resolved.upperBodyState === "shoot") {
      this.recoilKick = Math.min(1, this.recoilKick + dt * 16);
    } else {
      this.recoilKick = Math.max(0, this.recoilKick - dt * 8);
    }

    const upperBone = this.bones.chest ?? this.bones.spine;
    if (upperBone) {
      const crouchLean = resolved.sync.isCrouched ? 0.24 : 0;
      const aimPitch = resolved.upperBodyState === "aim" || resolved.upperBodyState === "shoot"
        ? -pitchRad * 0.45
        : 0;
      const hitJolt = resolved.upperBodyState === "hit"
        ? Math.sin(this.timeAcc * 32) * 0.14
        : 0;
      const reloadTilt = resolved.upperBodyState === "reload" ? 0.18 : 0;
      const recoil = -this.recoilKick * 0.1;

      upperBone.rotation.x += crouchLean + aimPitch + recoil + reloadTilt;
      upperBone.rotation.z += hitJolt;
    }

    if (this.bones.hips && resolved.lowerBodyState === "dead") {
      this.bones.hips.rotation.x = THREE.MathUtils.lerp(
        this.bones.hips.rotation.x,
        -Math.PI / 2,
        1 - Math.exp(-6 * dt),
      );
    }

    if (this.bones.hips && resolved.sync.isCrouched && resolved.lowerBodyState !== "dead") {
      this.bones.hips.position.y -= 0.18;
    }
  }

  getActiveClipKey(): string | null {
    return this.activeClipKey;
  }

  dispose(): void {
    this.mixer.stopAllAction();
  }
}
