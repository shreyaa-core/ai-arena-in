import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { weaponById } from "../data/armory.js";

useGLTF.preload("/assets/models/HumanMale.glb");
useGLTF.preload("/assets/models/HumanFemale.glb");
useGLTF.preload("/assets/models/HostileHuman.glb");

const EYE_IGNORE_BONES = new Set([
  "LeftEye",
  "LeftEye_end",
  "LeftEye_end_end",
  "RightEye",
  "RightEye_end",
  "RightEye_end_end",
]);

const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _vWorldAxis = new THREE.Vector3();
const _qGroupWorld = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();
const _qBoneWorld = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();

/**
 * Applies a rotation delta specified in the character group's canonical coordinate frame
 * (+Z forward, +Y up, +X left) onto any nested skeletal bone regardless of rest axes.
 */
function applyCharSpaceBoneRotation(bone, groupObj, localAxis, angleRad) {
  if (!bone || !bone.parent || !groupObj || Math.abs(angleRad) < 0.001) return;
  groupObj.getWorldQuaternion(_qGroupWorld);
  _vWorldAxis.copy(localAxis).normalize().applyQuaternion(_qGroupWorld);
  _qDelta.setFromAxisAngle(_vWorldAxis, angleRad);
  bone.parent.getWorldQuaternion(_qParentWorld);
  bone.getWorldQuaternion(_qBoneWorld);
  _qBoneWorld.premultiply(_qDelta);
  bone.quaternion.copy(_qParentWorld.invert().multiply(_qBoneWorld));
  bone.updateMatrixWorld(true);
}

/**
 * Retargets Mixamo FBX clips (exported at cm scale with Reference root) onto VALID human GLB meshes.
 */
function retargetValidHumanClip(skinnedMesh, clip, targetName, options = {}) {
  if (!skinnedMesh?.skeleton || !clip) return null;
  const bones = skinnedMesh.skeleton.bones || [];
  const boneSet = new Set(bones.map((b) => b.name));
  const positionMultiplier = options.positionMultiplier ?? 0.01;
  const positionOffset = options.positionOffset ?? 0;
  const removeHipsForward = Boolean(options.removeHipsForwardAnimation);
  const tracks = [];

  for (const track of clip.tracks) {
    const [rawBone, prop] = track.name.split(".");
    const boneName = rawBone === "Reference" ? "Armature" : rawBone;
    if (EYE_IGNORE_BONES.has(boneName)) continue;
    if (boneName !== "Armature" && !boneSet.has(boneName)) continue;

    if (track instanceof THREE.VectorKeyframeTrack && prop === "position" && boneName === "Hips") {
      const scaled = track.values.map((v, idx) => {
        let out = v * positionMultiplier;
        if (removeHipsForward && idx % 3 === 1) out = 0;
        if (positionOffset !== 0 && idx % 3 === 2) out += positionOffset;
        return out;
      });
      tracks.push(new THREE.VectorKeyframeTrack(`${boneName}.${prop}`, track.times, scaled));
    } else if (track instanceof THREE.QuaternionKeyframeTrack) {
      tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.${prop}`, track.times, track.values.slice()));
    }
  }

  return new THREE.AnimationClip(targetName, clip.duration, tracks);
}

/**
 * Renders normal, realistically proportioned 3D human operators & hostile personnel
 * (VALID realistic human GLBs with Mixamo mocap clips, tactical gear, and CQC punch/kick solver).
 */
export function CharacterModel({
  archetype = "male-operator",
  animState = "idle",
  aimPitch = 0,
  outfitHex = "#4A5842",
  accentHex = "#D99B26",
  weaponId = "weapon-mk18",
  scopeId = null,
  isHostile = false,
  isAiming = false,
  isShooting = false,
  scale = 1,
}) {
  const groupRef = useRef(null);
  const mixerRef = useRef(null);
  const actionsRef = useRef({});
  const currentClipRef = useRef("");
  const meleeClockRef = useRef(0);
  const stateClockRef = useRef(0);
  const rootVisualRef = useRef(null);
  const weaponMeshRef = useRef(null);
  const packMeshRef = useRef(null);
  const poseWeightsRef = useRef({
    crouch: 0,
    jump: 0,
    sprint: 0,
    run: 0,
    aim: 0,
    inspect: 0,
    reload: 0,
    interact: 0,
    hit: 0,
    victory: 0,
    hipDrop: 0,
  });

  const isFemale = !isHostile && archetype === "female-sentinel";
  const modelUrl = isHostile
    ? "/assets/models/HostileHuman.glb"
    : isFemale
      ? "/assets/models/HumanFemale.glb"
      : "/assets/models/HumanMale.glb";

  const gltf = useGLTF(modelUrl);
  const idleFbx = useLoader(FBXLoader, "/assets/anims/BreathingIdle.fbx");
  const walkFbx = useLoader(FBXLoader, "/assets/anims/Walking.fbx");
  const dieFbx = useLoader(FBXLoader, "/assets/anims/Dying.fbx");

  const {
    clonedScene,
    skinnedMesh,
    rightHandBone,
    spineBone,
    chestBone,
    rightArmBone,
    rightForeArmBone,
    leftArmBone,
    leftForeArmBone,
    rightUpLegBone,
    rightLegBone,
    rightFootBone,
    leftUpLegBone,
    leftLegBone,
    leftFootBone,
    headBone,
  } = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene);
    clone.name = "Armature";

    let bodySkinned = null;
    let rHand = null;
    let spine = null;
    let chest = null;
    let rArm = null;
    let rForeArm = null;
    let lArm = null;
    let lForeArm = null;
    let rUpLeg = null;
    let rLeg = null;
    let rFoot = null;
    let lUpLeg = null;
    let lLeg = null;
    let lFoot = null;
    let head = null;

    clone.traverse((child) => {
      if (child.isBone) {
        if (/^RightHand$/i.test(child.name)) rHand = child;
        if (/^Spine1$/i.test(child.name)) spine = child;
        if (/^Spine2$/i.test(child.name)) chest = child;
        if (/^RightArm$/i.test(child.name)) rArm = child;
        if (/^RightForeArm$/i.test(child.name)) rForeArm = child;
        if (/^LeftArm$/i.test(child.name)) lArm = child;
        if (/^LeftForeArm$/i.test(child.name)) lForeArm = child;
        if (/^RightUpLeg$/i.test(child.name)) rUpLeg = child;
        if (/^RightLeg$/i.test(child.name)) rLeg = child;
        if (/^RightFoot$/i.test(child.name)) rFoot = child;
        if (/^LeftUpLeg$/i.test(child.name)) lUpLeg = child;
        if (/^LeftLeg$/i.test(child.name)) lLeg = child;
        if (/^LeftFoot$/i.test(child.name)) lFoot = child;
        if (/^Head$/i.test(child.name)) head = child;
      }
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.frustumCulled = false;
        if (child.isSkinnedMesh && child.name === "H_DDS_HighRes") {
          bodySkinned = child;
        }
      }
    });

    return {
      clonedScene: clone,
      skinnedMesh: bodySkinned,
      rightHandBone: rHand,
      spineBone: spine,
      chestBone: chest,
      rightArmBone: rArm,
      rightForeArmBone: rForeArm,
      leftArmBone: lArm,
      leftForeArmBone: lForeArm,
      rightUpLegBone: rUpLeg,
      rightLegBone: rLeg,
      rightFootBone: rFoot,
      leftUpLegBone: lUpLeg,
      leftLegBone: lLeg,
      leftFootBone: lFoot,
      headBone: head,
    };
  }, [gltf.scene]);

  // Bind Mixamo FBX mocap clips retargeted cleanly onto VALID human skeleton
  useEffect(() => {
    const mixer = new THREE.AnimationMixer(clonedScene);
    mixerRef.current = mixer;

    const yOffset = isFemale ? -0.168 : -0.1;
    const byName = {};

    const idleClip = retargetValidHumanClip(skinnedMesh, idleFbx?.animations?.[0], "idle", {
      positionMultiplier: 0.01,
      positionOffset: yOffset,
    });
    const walkClip = retargetValidHumanClip(skinnedMesh, walkFbx?.animations?.[0], "walk", {
      positionMultiplier: 0.01,
      positionOffset: yOffset,
      removeHipsForwardAnimation: true,
    });
    const dieClip = retargetValidHumanClip(skinnedMesh, dieFbx?.animations?.[0], "defeat", {
      positionMultiplier: 0.01,
      positionOffset: 0,
    });

    if (idleClip) byName.idle = mixer.clipAction(idleClip);
    if (walkClip) byName.walk = mixer.clipAction(walkClip);
    if (dieClip) {
      const act = mixer.clipAction(dieClip);
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = true;
      byName.defeat = act;
    }

    actionsRef.current = byName;
    if (byName.idle) {
      byName.idle.play();
      currentClipRef.current = "idle";
    }

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
    };
  }, [clonedScene, skinnedMesh, isFemale, idleFbx, walkFbx, dieFbx]);

  // Smooth cross-faded locomotion / combat transitions
  useEffect(() => {
    const actions = actionsRef.current;
    if (!actions || Object.keys(actions).length === 0) return;

    const clipPriority = {
      idle: ["idle"],
      walk: ["walk", "idle"],
      run: ["walk", "idle"],
      sprint: ["walk", "idle"],
      jump: ["idle"],
      crouch: ["idle"],
      crouch_walk: ["walk", "idle"],
      aim: ["idle"],
      shoot: ["idle"],
      punch: ["idle"],
      kick: ["idle"],
      reload: ["idle"],
      inspect: ["idle"],
      interact: ["idle"],
      hit: ["idle"],
      victory: ["idle"],
      defeat: ["defeat", "idle"],
    };

    const candidates = clipPriority[animState] || ["idle"];
    const nextKey = candidates.find((k) => Boolean(actions[k])) || "idle";
    const nextAction = actions[nextKey] || Object.values(actions)[0];
    if (!nextAction) return;

    const prevAction = actions[currentClipRef.current];
    if (prevAction !== nextAction) {
      if (prevAction) prevAction.fadeOut(0.18);
      nextAction.reset();
      nextAction.fadeIn(0.18).play();
      currentClipRef.current = nextKey;
    }

    nextAction.timeScale =
      animState === "sprint"
        ? 2.05
        : animState === "run"
          ? 1.55
          : animState === "walk"
            ? 1.05
            : animState === "crouch_walk"
              ? 0.95
              : animState === "crouch"
                ? 0.75
                : 1.0;
    stateClockRef.current = 0;
    if (animState === "punch" || animState === "kick") {
      meleeClockRef.current = 0;
    }
  }, [animState]);

  const weapon = weaponById(weaponId);

  useFrame((state, delta) => {
    const stepDt = Math.min(delta, 0.05);
    if (mixerRef.current) {
      mixerRef.current.update(stepDt);
    }

    const t = state.clock.elapsedTime;
    stateClockRef.current += stepDt;
    const pw = poseWeightsRef.current;
    const blendAlpha = Math.min(1, stepDt * 12);
    const lerpW = (key, active) => {
      pw[key] += ((active ? 1 : 0) - pw[key]) * blendAlpha;
    };

    const isCrouching = animState === "crouch" || animState === "crouch_walk";
    const isMelee = animState === "punch" || animState === "kick";
    const isDead = animState === "defeat";
    lerpW("crouch", isCrouching);
    lerpW("jump", animState === "jump");
    lerpW("sprint", animState === "sprint");
    lerpW("run", animState === "run");
    lerpW("inspect", animState === "inspect");
    lerpW("reload", animState === "reload");
    lerpW("interact", animState === "interact");
    lerpW("hit", animState === "hit");
    lerpW("victory", animState === "victory");
    lerpW("aim", !isDead && !isMelee && animState !== "reload" && animState !== "inspect" && (isAiming || isShooting || animState === "aim" || animState === "shoot"));

    const hipTarget = animState === "jump" ? 0.14 : isCrouching ? -0.34 : animState === "interact" ? -0.18 : 0;
    pw.hipDrop += (hipTarget - pw.hipDrop) * Math.min(1, stepDt * 14);
    if (rootVisualRef.current) {
      rootVisualRef.current.position.y = pw.hipDrop;
    }

    if (isMelee) {
      meleeClockRef.current += stepDt;
      const dur = animState === "kick" ? 0.6 : 0.5;
      const tNorm = Math.min(1, meleeClockRef.current / dur);
      const phase =
        tNorm < 0.18 ? tNorm / 0.18 : tNorm < 0.8 ? 1.0 : Math.max(0, (1 - tNorm) / 0.2);
      if (groupRef.current) {
        groupRef.current.updateWorldMatrix(true, true);
        if (animState === "punch") {
          applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.34 * phase);
          applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisY, -0.82 * phase);
          applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisZ, -0.25 * phase);
          applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, -1.65 * phase);
          applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisY, 0.45 * phase);
          applyCharSpaceBoneRotation(leftForeArmBone, groupRef.current, _axisX, -0.22 * phase);
          applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, -0.62 * phase);
          applyCharSpaceBoneRotation(rightForeArmBone, groupRef.current, _axisX, -0.55 * phase);
        } else {
          applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, -0.34 * phase);
          applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisZ, 0.28 * phase);
          applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisY, 0.48 * phase);
          applyCharSpaceBoneRotation(rightUpLegBone, groupRef.current, _axisX, -1.82 * phase);
          applyCharSpaceBoneRotation(rightUpLegBone, groupRef.current, _axisZ, -0.58 * phase);
          applyCharSpaceBoneRotation(rightLegBone, groupRef.current, _axisX, 0.22 * phase);
          applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, -0.85 * phase);
          applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, -0.65 * phase);
        }
      }
    } else if (groupRef.current && !isDead) {
      groupRef.current.updateWorldMatrix(true, true);

      // 1. Tactical Low-Ready / Weapon Carry Base Stance (so guns don't dangle at ankle level when walking/idle)
      const isLongGun = weapon.kind !== "pistol";
      const movingLocomotion = animState === "walk" || animState === "run" || animState === "sprint" || animState === "crouch_walk";
      const sway = movingLocomotion ? Math.sin(t * (animState === "sprint" ? 13 : 9)) : Math.sin(t * 1.4) * 0.35;
      const carrySuppressed = Math.max(pw.aim, pw.inspect, pw.reload, pw.sprint, pw.jump, pw.interact);
      const carryWeight = Math.max(0, 1 - carrySuppressed) * (isLongGun ? 1.0 : 0.45);
      if (carryWeight > 0.02) {
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, (-0.42 + sway * 0.06) * carryWeight);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisY, 0.18 * carryWeight);
        applyCharSpaceBoneRotation(rightForeArmBone, groupRef.current, _axisX, -0.55 * carryWeight);
        if (isLongGun) {
          applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, (-0.48 - sway * 0.05) * carryWeight);
          applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisY, -0.34 * carryWeight);
          applyCharSpaceBoneRotation(leftForeArmBone, groupRef.current, _axisX, -0.52 * carryWeight);
        }
      }

      // 2. Alert Tactical Breathing Scan on stationary Idle
      if (animState === "idle") {
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisY, Math.sin(t * 0.8) * 0.16);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisY, Math.sin(t * 0.45) * 0.04);
      }

      // 3. Athletic Combat Run & High-Ready Sprint (forward lean + across-chest rifle pump)
      if (pw.run > 0.02) {
        const pump = Math.sin(t * 10.5);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.12 * pw.run);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, (-0.52 + pump * 0.12) * pw.run);
        applyCharSpaceBoneRotation(rightForeArmBone, groupRef.current, _axisX, -0.68 * pw.run);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, (-0.56 - pump * 0.12) * pw.run);
        applyCharSpaceBoneRotation(leftForeArmBone, groupRef.current, _axisX, -0.62 * pw.run);
      }
      if (pw.sprint > 0.02) {
        const pump = Math.sin(t * 14.5);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.25 * pw.sprint);
        applyCharSpaceBoneRotation(chestBone, groupRef.current, _axisY, -0.14 * pw.sprint);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, (-0.72 + pump * 0.16) * pw.sprint);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisY, 0.42 * pw.sprint);
        applyCharSpaceBoneRotation(rightForeArmBone, groupRef.current, _axisX, -0.82 * pw.sprint);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, (-0.78 - pump * 0.16) * pw.sprint);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisY, -0.46 * pw.sprint);
        applyCharSpaceBoneRotation(leftForeArmBone, groupRef.current, _axisX, -0.78 * pw.sprint);
      }

      // 4. Full-Body Crouch & Crouch-Walk (bent thighs, bent knees, flat boots, hunched torso)
      if (pw.crouch > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.26 * pw.crouch);
        applyCharSpaceBoneRotation(rightUpLegBone, groupRef.current, _axisX, -0.78 * pw.crouch);
        applyCharSpaceBoneRotation(leftUpLegBone, groupRef.current, _axisX, -0.68 * pw.crouch);
        applyCharSpaceBoneRotation(rightLegBone, groupRef.current, _axisX, 1.32 * pw.crouch);
        applyCharSpaceBoneRotation(leftLegBone, groupRef.current, _axisX, 1.24 * pw.crouch);
        applyCharSpaceBoneRotation(rightFootBone, groupRef.current, _axisX, -0.45 * pw.crouch);
        applyCharSpaceBoneRotation(leftFootBone, groupRef.current, _axisX, -0.45 * pw.crouch);
      }

      // 5. Airborne Athletic Jump Pose (lead knee tucked, trail leg trailed, balanced arms)
      if (pw.jump > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.18 * pw.jump);
        applyCharSpaceBoneRotation(rightUpLegBone, groupRef.current, _axisX, -0.88 * pw.jump);
        applyCharSpaceBoneRotation(rightLegBone, groupRef.current, _axisX, 1.05 * pw.jump);
        applyCharSpaceBoneRotation(leftUpLegBone, groupRef.current, _axisX, 0.22 * pw.jump);
        applyCharSpaceBoneRotation(leftLegBone, groupRef.current, _axisX, 0.62 * pw.jump);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, -0.68 * pw.jump);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisZ, -0.35 * pw.jump);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, -0.52 * pw.jump);
        applyCharSpaceBoneRotation(rightForeArmBone, groupRef.current, _axisX, -0.55 * pw.jump);
      }

      // 6. Multi-Stage Reload (lift rifle, drop left hand to belt mag pouch, insert mag & rack)
      if (pw.reload > 0.02) {
        const rPhase = Math.min(1, stateClockRef.current / 1.1);
        const magDip = rPhase < 0.4 ? rPhase / 0.4 : rPhase < 0.8 ? 1 - (rPhase - 0.4) / 0.4 : 0;
        const rackPull = rPhase > 0.8 ? Math.sin(((rPhase - 0.8) / 0.2) * Math.PI) : 0;
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisY, -0.18 * pw.reload);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, -0.78 * pw.reload);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisY, 0.34 * pw.reload);
        applyCharSpaceBoneRotation(rightForeArmBone, groupRef.current, _axisX, (-0.72 + rackPull * 0.22) * pw.reload);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, (-0.82 + magDip * 0.55) * pw.reload);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisY, (-0.42 + magDip * 0.25) * pw.reload);
        applyCharSpaceBoneRotation(leftForeArmBone, groupRef.current, _axisX, (-0.75 + magDip * 0.45) * pw.reload);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, 0.24 * pw.reload);
      }

      // 7. Tactical Weapon Inspect & Perimeter Scan (Lobby + manual [G])
      if (pw.inspect > 0.02) {
        const inspectWave = 0.5 - 0.5 * Math.cos(t * 1.45);
        const tiltWave = Math.sin(t * 2.1);
        const scanHead = Math.sin(t * 0.95);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisY, scanHead * 0.14 * pw.inspect);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, (-0.62 - 0.46 * inspectWave) * pw.inspect);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisY, (0.3 + 0.22 * tiltWave) * pw.inspect);
        applyCharSpaceBoneRotation(rightForeArmBone, groupRef.current, _axisX, (-0.52 - 0.34 * inspectWave) * pw.inspect);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, (-0.66 - 0.38 * inspectWave) * pw.inspect);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisY, -0.38 * pw.inspect);
        applyCharSpaceBoneRotation(leftForeArmBone, groupRef.current, _axisX, (-0.45 - 0.26 * inspectWave) * pw.inspect);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, 0.22 * inspectWave * pw.inspect);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisY, scanHead * 0.26 * pw.inspect);
      }

      // 8. Aim / Scoped ADS & Recoil-Animated Shooting
      if (pw.aim > 0.02) {
        const recoil = isShooting ? Math.sin(t * 48) * 0.12 : 0;
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, aimPitch * 0.35 * pw.aim);
        applyCharSpaceBoneRotation(chestBone, groupRef.current, _axisY, -0.18 * pw.aim);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, (-1.22 - aimPitch * 0.35 + recoil) * pw.aim);
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisY, 0.16 * pw.aim);
        applyCharSpaceBoneRotation(rightForeArmBone, groupRef.current, _axisX, (-0.42 + recoil * 0.6) * pw.aim);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, (-0.98 - aimPitch * 0.25) * pw.aim);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisY, -0.46 * pw.aim);
        applyCharSpaceBoneRotation(leftForeArmBone, groupRef.current, _axisX, -0.52 * pw.aim);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, aimPitch * 0.25 * pw.aim);
      }

      // 9. Interact / Loot / Claim Reach
      if (pw.interact > 0.02) {
        const reach = Math.sin(Math.min(1, stateClockRef.current / 0.55) * Math.PI);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.42 * reach * pw.interact);
        applyCharSpaceBoneRotation(rightUpLegBone, groupRef.current, _axisX, -0.35 * reach * pw.interact);
        applyCharSpaceBoneRotation(rightLegBone, groupRef.current, _axisX, 0.62 * reach * pw.interact);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, -1.25 * reach * pw.interact);
        applyCharSpaceBoneRotation(leftForeArmBone, groupRef.current, _axisX, -0.25 * reach * pw.interact);
      }

      // 10. Hit Stagger & Victory Salute
      if (pw.hit > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, -0.26 * pw.hit);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, -0.22 * pw.hit);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisZ, Math.sin(t * 28) * 0.22 * pw.hit);
      }
      if (pw.victory > 0.02) {
        const cheer = Math.sin(t * 4.5) * 0.1;
        applyCharSpaceBoneRotation(rightArmBone, groupRef.current, _axisX, (-1.85 + cheer) * pw.victory);
        applyCharSpaceBoneRotation(rightForeArmBone, groupRef.current, _axisX, -0.35 * pw.victory);
        applyCharSpaceBoneRotation(leftArmBone, groupRef.current, _axisX, -0.45 * pw.victory);
      }
    }

    // Mount rifle cleanly to RightHand bone in character local space
    if (weaponMeshRef.current && rightHandBone && groupRef.current) {
      const wPos = new THREE.Vector3();
      const wQuat = new THREE.Quaternion();
      groupRef.current.getWorldQuaternion(_qGroupWorld).invert();
      rightHandBone.getWorldPosition(wPos);
      rightHandBone.getWorldQuaternion(wQuat);
      groupRef.current.worldToLocal(wPos);
      weaponMeshRef.current.position.copy(wPos);
      weaponMeshRef.current.quaternion.copy(_qGroupWorld).multiply(wQuat);
    }

    // Mount tactical field pack centered dead-on the spine in canonical character space (+Z forward, -Z back)
    if (packMeshRef.current && spineBone && groupRef.current) {
      const sPos = new THREE.Vector3();
      spineBone.getWorldPosition(sPos);
      groupRef.current.worldToLocal(sPos);
      const leanFwd = pw.crouch * 0.28 + pw.sprint * 0.25 + pw.run * 0.12 + pw.interact * 0.35;
      packMeshRef.current.position.set(sPos.x, sPos.y + 0.04, sPos.z);
      packMeshRef.current.rotation.set(leanFwd, 0, 0);
    }
  });

  const packColor = isHostile ? "#7F1D1D" : "#333A36";

  return (
    <group ref={groupRef} scale={scale}>
      <group ref={rootVisualRef} rotation={[0, 0, 0]}>
        <primitive object={clonedScene} />
      </group>

      {/* Contoured Tactical Field Backpack & Hostile Shoulder Indicator */}
      <group ref={packMeshRef}>
        <group scale={isFemale ? 0.8 : 0.88} position={[0, 0.02, -0.11]}>
          <mesh castShadow>
            <boxGeometry args={[0.22, 0.3, 0.09]} />
            <meshStandardMaterial color={packColor} roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.05, -0.07]} castShadow>
            <boxGeometry args={[0.18, 0.16, 0.05]} />
            <meshStandardMaterial color={isHostile ? "#450A0A" : "#272D26"} roughness={0.78} />
          </mesh>
          {isHostile && (
            <mesh position={[0, 0.2, 0.12]}>
              <boxGeometry args={[0.28, 0.04, 0.04]} />
              <meshStandardMaterial color="#EF4444" emissive="#991B1B" emissiveIntensity={0.6} />
            </mesh>
          )}
          <mesh position={[0.09, 0.24, -0.04]} castShadow>
            <cylinderGeometry args={[0.006, 0.006, 0.22, 6]} />
            <meshStandardMaterial color="#181C22" />
          </mesh>
        </group>
      </group>

      {/* Contoured Tactical Firearm mounted cleanly along Right Hand */}
      <group ref={weaponMeshRef}>
        <group position={[0, 0.03, 0.1]} rotation={[Math.PI * 0.48, 0, 0]}>
          {/* Receiver body */}
          <mesh castShadow>
            <boxGeometry
              args={[
                weapon.kind === "pistol" ? 0.032 : 0.044,
                weapon.kind === "pistol" ? 0.048 : 0.072,
                weapon.length * 0.78,
              ]}
            />
            <meshStandardMaterial color={weapon.color || "#222730"} metalness={0.72} roughness={0.32} />
          </mesh>
          {/* Extended barrel */}
          <mesh position={[0, 0.012, -weapon.length * 0.45]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry
              args={[
                weapon.kind === "shotgun" ? 0.015 : 0.011,
                weapon.kind === "shotgun" ? 0.016 : 0.013,
                weapon.length * 0.4,
                8,
              ]}
            />
            <meshStandardMaterial color="#161A20" metalness={0.82} roughness={0.26} />
          </mesh>
          {/* Pump action tube for Shotgun */}
          {weapon.kind === "shotgun" && (
            <mesh position={[0, -0.02, -weapon.length * 0.32]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.018, 0.018, 0.24, 8]} />
              <meshStandardMaterial color="#5C4028" roughness={0.75} />
            </mesh>
          )}
          {/* Top Optical Scopes & Sights mounted per selected Scope Option or weapon default */}
          {weapon.kind === "pistol" ? (
            <mesh position={[0, 0.036, -0.02]} castShadow>
              <boxGeometry args={[0.02, 0.018, 0.04]} />
              <meshStandardMaterial color="#181C22" metalness={0.75} roughness={0.3} />
            </mesh>
          ) : scopeId === "scope-sniper" || (!scopeId && weapon.kind === "marksman") ? (
            <group position={[0, 0.064, -0.04]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.02, 0.024, 0.3, 12]} />
                <meshStandardMaterial color="#0F172A" metalness={0.85} roughness={0.22} />
              </mesh>
              <mesh position={[0, 0, -0.15]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.022, 0.022, 0.02, 10]} />
                <meshBasicMaterial color="#38BDF8" />
              </mesh>
            </group>
          ) : scopeId === "scope-acog" ? (
            <group position={[0, 0.06, -0.03]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.018, 0.021, 0.21, 10]} />
                <meshStandardMaterial color="#16212C" metalness={0.82} roughness={0.24} />
              </mesh>
              <mesh position={[0, 0, -0.105]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.018, 0.018, 0.016, 8]} />
                <meshBasicMaterial color="#4ADE80" />
              </mesh>
            </group>
          ) : scopeId === "scope-iron" ? (
            <mesh position={[0, 0.048, -0.02]} castShadow>
              <boxGeometry args={[0.018, 0.018, 0.05]} />
              <meshStandardMaterial color="#1E242B" metalness={0.78} roughness={0.28} />
            </mesh>
          ) : scopeId === "scope-reddot" || (!scopeId && weapon.kind !== "rifle") ? (
            <group position={[0, 0.056, -0.02]}>
              <mesh castShadow>
                <boxGeometry args={[0.028, 0.028, 0.075]} />
                <meshStandardMaterial color="#11161C" metalness={0.8} roughness={0.28} />
              </mesh>
              <mesh position={[0, 0.002, -0.04]}>
                <sphereGeometry args={[0.009, 6, 6]} />
                <meshBasicMaterial color="#EF4444" />
              </mesh>
            </group>
          ) : (
            <group position={[0, 0.058, -0.02]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.016, 0.018, 0.16, 10]} />
                <meshStandardMaterial color="#11161C" metalness={0.82} roughness={0.25} />
              </mesh>
              <mesh position={[0, 0, -0.082]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.014, 8]} />
                <meshBasicMaterial color="#38BDF8" />
              </mesh>
            </group>
          )}
          {/* Vertical foregrip for SMG */}
          {weapon.kind === "smg" && (
            <mesh position={[0, -0.06, -0.14]} castShadow>
              <boxGeometry args={[0.024, 0.09, 0.028]} />
              <meshStandardMaterial color="#181C22" roughness={0.68} />
            </mesh>
          )}
          {/* Buttstock (omitted on compact sidearms) */}
          {weapon.kind !== "pistol" && (
            <mesh position={[0, -0.01, weapon.length * 0.42]} castShadow>
              <boxGeometry args={[0.038, 0.095, 0.18]} />
              <meshStandardMaterial color="#1A1E24" roughness={0.68} />
            </mesh>
          )}
          {/* Grip / Magazine */}
          <mesh position={[0, -0.08, -0.05]} rotation={[0.16, 0, 0]} castShadow>
            <boxGeometry args={[0.028, weapon.kind === "smg" ? 0.16 : 0.12, 0.052]} />
            <meshStandardMaterial color={accentHex} roughness={0.62} />
          </mesh>
          {/* Active Muzzle Flash burst while firing */}
          {isShooting && (
            <mesh position={[0, 0.014, -weapon.length * 0.68]}>
              <sphereGeometry args={[0.065, 8, 8]} />
              <meshBasicMaterial color="#FDE047" transparent opacity={0.92} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
}
