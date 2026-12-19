import React, { Suspense, memo, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { HAIR_STYLES, HOSTILE_MODEL_URL, archetypeById, weaponById } from "../data/armory.js";

const OUTFIT_PARTS = {
  original: ["Outfit_original", "Skin_original"],
  formal: ["Outfit_formal", "Skin_formal"],
  shirt: ["Top_shirt", "Skin_shirt", "Trousers", "Shoes"],
  tee: ["Top_tee", "Skin_tee", "Trousers", "Shoes"],
};

const NOT_CLOTHES_RE = /^(Body|Skin|Shoes|Trousers|Eyes|Eyebrows|Eyelashes|Teeth|Tongue|Hair)/i;
const BLINK_UNITS = ["eyeBlinkLeft", "eyeBlinkRight"];

const ARKIT_EXPRESSIONS = {
  neutral: {},
  confident: {
    mouthSmileLeft: 0.24,
    mouthSmileRight: 0.24,
    browOuterUpRight: 0.28,
    eyeSquintLeft: 0.16,
    eyeSquintRight: 0.16,
  },
  smile: {
    mouthSmileLeft: 0.65,
    mouthSmileRight: 0.65,
    cheekSquintLeft: 0.28,
    cheekSquintRight: 0.28,
    eyeSquintLeft: 0.14,
    eyeSquintRight: 0.14,
  },
  serious: {
    browDownLeft: 0.45,
    browDownRight: 0.45,
    mouthPressLeft: 0.35,
    mouthPressRight: 0.35,
  },
  combat: {
    browDownLeft: 0.52,
    browDownRight: 0.52,
    mouthPressLeft: 0.38,
    mouthPressRight: 0.38,
    eyeSquintLeft: 0.24,
    eyeSquintRight: 0.24,
  },
  victory: {
    mouthSmileLeft: 0.78,
    mouthSmileRight: 0.78,
    browInnerUp: 0.4,
    cheekSquintLeft: 0.35,
    cheekSquintRight: 0.35,
  },
  hit: {
    browDownLeft: 0.75,
    browDownRight: 0.75,
    eyeSquintLeft: 0.65,
    eyeSquintRight: 0.65,
    jawOpen: 0.28,
    mouthFrownLeft: 0.45,
    mouthFrownRight: 0.45,
  },
};

const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _vWorldAxis = new THREE.Vector3();
const _qGroupWorld = new THREE.Quaternion();
const _qGroupWorldInv = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();
const _qBoneWorld = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qWorldDelta = new THREE.Quaternion();
const _ikS = new THREE.Vector3();
const _ikE = new THREE.Vector3();
const _ikH = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikPerp = new THREE.Vector3();
const _ikTargetE = new THREE.Vector3();
const _ikCurDir = new THREE.Vector3();
const _ikDesDir = new THREE.Vector3();
const _ikTargetR = new THREE.Vector3();
const _ikTargetL = new THREE.Vector3();
const _ikPoleR = new THREE.Vector3();
const _ikPoleL = new THREE.Vector3();
const _ikSr = new THREE.Vector3();
const _ikSl = new THREE.Vector3();
const _ikBarrelTarget = new THREE.Vector3();
const _mLook = new THREE.Matrix4();
const _qIdentity = new THREE.Quaternion();
const _qTmp = new THREE.Quaternion();
const _vPackPos = new THREE.Vector3();
const _tintColor = new THREE.Color();

function meshLabel(o) {
  return o.name && !/^mesh_\d|_\d+$/.test(o.name) ? o.name : o.parent?.name ?? o.name;
}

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
  bone.updateMatrix();
  bone.updateWorldMatrix(false, false);
}

/**
 * Aims a bone so its child-offset segment points along `desiredCharDir` in `groupObj` local space.
 */
function alignBoneTowardCharDir(bone, childBone, groupObj, desiredCharDir, weight = 1) {
  if (!bone || !childBone || !bone.parent || !groupObj || weight <= 0.01) return;
  bone.getWorldPosition(_ikS);
  childBone.getWorldPosition(_ikE);
  groupObj.worldToLocal(_ikS);
  groupObj.worldToLocal(_ikE);

  _ikCurDir.subVectors(_ikE, _ikS);
  if (_ikCurDir.lengthSq() < 1e-6) return;
  _ikCurDir.normalize();

  _ikDesDir.copy(desiredCharDir);
  if (_ikDesDir.lengthSq() < 1e-6) return;
  _ikDesDir.normalize();

  _qDelta.setFromUnitVectors(_ikCurDir, _ikDesDir);
  if (weight < 0.999) {
    _qDelta.slerp(_qIdentity, 1 - weight);
  }

  groupObj.getWorldQuaternion(_qGroupWorld);
  _qGroupWorldInv.copy(_qGroupWorld).invert();
  _qWorldDelta.copy(_qGroupWorld).multiply(_qDelta).multiply(_qGroupWorldInv);

  bone.parent.getWorldQuaternion(_qParentWorld);
  bone.getWorldQuaternion(_qBoneWorld);
  _qBoneWorld.premultiply(_qWorldDelta);
  bone.quaternion.copy(_qParentWorld.invert().multiply(_qBoneWorld));
  bone.updateMatrix();
  bone.updateWorldMatrix(false, false);
  childBone.updateMatrix();
  childBone.updateWorldMatrix(false, false);
}

/**
 * Analytical 2-Bone Arm IK in character local space (+Z forward, +Y up, +X left).
 * Guarantees natural elbow tuck along `poleCharDir` and hand placement at `targetCharPos`.
 */
function solveTwoBoneArmIK(upperBone, foreBone, handBone, groupObj, targetCharPos, poleCharDir, weight = 1) {
  if (!upperBone || !foreBone || !handBone || !groupObj || weight <= 0.01) return;

  upperBone.getWorldPosition(_ikS);
  foreBone.getWorldPosition(_ikE);
  handBone.getWorldPosition(_ikH);
  groupObj.worldToLocal(_ikS);
  groupObj.worldToLocal(_ikE);
  groupObj.worldToLocal(_ikH);

  const l1 = Math.max(0.12, _ikE.distanceTo(_ikS));
  const l2 = Math.max(0.12, _ikH.distanceTo(_ikE));

  _ikDir.subVectors(targetCharPos, _ikS);
  const rawDist = _ikDir.length();
  const maxReach = (l1 + l2) * 0.97;
  const dist = THREE.MathUtils.clamp(rawDist, 0.08, maxReach);
  if (rawDist < 1e-5) _ikDir.set(0, 0, 1);
  else _ikDir.divideScalar(rawDist);

  const cosAlpha = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  _ikPole.copy(poleCharDir).normalize();
  _ikPerp.copy(_ikPole).addScaledVector(_ikDir, -_ikPole.dot(_ikDir));
  if (_ikPerp.lengthSq() < 1e-5) {
    _ikPerp.set(0, -1, 0).addScaledVector(_ikDir, _ikDir.y);
  }
  _ikPerp.normalize();

  _ikTargetE
    .copy(_ikS)
    .addScaledVector(_ikDir, l1 * cosAlpha)
    .addScaledVector(_ikPerp, l1 * sinAlpha);

  _ikDesDir.subVectors(_ikTargetE, _ikS);
  alignBoneTowardCharDir(upperBone, foreBone, groupObj, _ikDesDir, weight);

  foreBone.getWorldPosition(_ikE);
  groupObj.worldToLocal(_ikE);
  _ikDesDir.subVectors(targetCharPos, _ikE);
  alignBoneTowardCharDir(foreBone, handBone, groupObj, _ikDesDir, weight);
}

/**
 * Clones an embedded Rocketbox AnimationClip and zeroes horizontal X/Z root motion on Hips
 * so Walk/Cheer loops cleanly in-place under physics/navigation transforms.
 */
function buildInPlaceClip(sourceClip, targetName, pinHorizontalHips = false) {
  if (!sourceClip) return null;
  const clip = sourceClip.clone();
  clip.name = targetName;
  if (!pinHorizontalHips) return clip;

  clip.tracks = clip.tracks.map((track) => {
    const [nodeName, prop] = track.name.split(".");
    if (prop === "position" && /^(mixamorig:?)?Hips$/i.test(nodeName)) {
      const vals = track.values.slice();
      for (let i = 0; i < vals.length; i += 3) {
        vals[i] = 0;
        vals[i + 2] = 0;
      }
      return new THREE.VectorKeyframeTrack(track.name, track.times, vals);
    }
    return track;
  });
  return clip;
}

function CharacterStandIn({ isHostile = false, outfitHex = "#4A5842", scale = 1 }) {
  const bodyColor = isHostile ? "#7F1D1D" : outfitHex || "#4A5842";
  return (
    <group scale={scale}>
      <mesh position={[0, 1.56, 0]}>
        <sphereGeometry args={[0.13, 10, 10]} />
        <meshStandardMaterial color="#D6A582" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.08, 0]}>
        <capsuleGeometry args={[0.21, 0.56, 4, 8]} />
        <meshStandardMaterial color={bodyColor} roughness={0.8} />
      </mesh>
      <mesh position={[-0.11, 0.42, 0]}>
        <capsuleGeometry args={[0.08, 0.62, 4, 6]} />
        <meshStandardMaterial color="#1E242C" roughness={0.85} />
      </mesh>
      <mesh position={[0.11, 0.42, 0]}>
        <capsuleGeometry args={[0.08, 0.62, 4, 6]} />
        <meshStandardMaterial color="#1E242C" roughness={0.85} />
      </mesh>
    </group>
  );
}

class CharacterErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.failed) {
      this.setState({ failed: false });
    }
  }
  render() {
    if (this.state.failed) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Renders realistic Microsoft Rocketbox human avatars from Avatar Studio
 * with embedded mocap clips, modular outfits, ARKit expressions/blinking, and 2-bone weapon IK.
 */
const CharacterModelInner = memo(function CharacterModelInner({
  archetype = "male-operator",
  animState = "idle",
  aimPitch = 0,
  skinTone = "#FFFFFF",
  hairStyle = "tactical-short",
  trouserColor = "#2E3138",
  expression = "confident",
  outfitHex = "#4A5842",
  accentHex = "#D99B26",
  avatarTop = "original",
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
  const targetTimeScaleRef = useRef(1.0);
  const smoothStrideRef = useRef(0);
  const smoothPitchRef = useRef(0);
  const rootVisualRef = useRef(null);
  const weaponMeshRef = useRef(null);
  const packMeshRef = useRef(null);
  const blinkNextRef = useRef(1.4 + Math.random() * 2.2);
  const faceWeightsRef = useRef({});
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
    defeatFall: 0,
  });

  const archInfo = archetypeById(archetype);
  const isFemale = !isHostile && archInfo.gender === "Female";
  const modelUrl = isHostile ? HOSTILE_MODEL_URL : archInfo.modelUrl;

  const gltf = useGLTF(modelUrl);

  const {
    clonedScene,
    morphMeshes,
    rightHandBone,
    leftHandBone,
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
    fingerCurlBones,
  } = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene);

    let rHand = null;
    let spine = null;
    let chest = null;
    let rArm = null;
    let rForeArm = null;
    let lArm = null;
    let lForeArm = null;
    let lHand = null;
    let rUpLeg = null;
    let rLeg = null;
    let rFoot = null;
    let lUpLeg = null;
    let lLeg = null;
    let lFoot = null;
    let head = null;
    const curls = [];
    const morphTargets = [];

    clone.traverse((child) => {
      if (child.isBone) {
        if (/^(mixamorig:?)?RightHand$/i.test(child.name)) rHand = child;
        if (/^(mixamorig:?)?LeftHand$/i.test(child.name)) lHand = child;
        if (/^(mixamorig:?)?Spine1$/i.test(child.name)) spine = child;
        if (/^(mixamorig:?)?Spine2$/i.test(child.name)) chest = child;
        if (/^(mixamorig:?)?RightArm$/i.test(child.name)) rArm = child;
        if (/^(mixamorig:?)?RightForeArm$/i.test(child.name)) rForeArm = child;
        if (/^(mixamorig:?)?LeftArm$/i.test(child.name)) lArm = child;
        if (/^(mixamorig:?)?LeftForeArm$/i.test(child.name)) lForeArm = child;
        if (/^(mixamorig:?)?RightUpLeg$/i.test(child.name)) rUpLeg = child;
        if (/^(mixamorig:?)?RightLeg$/i.test(child.name)) rLeg = child;
        if (/^(mixamorig:?)?RightFoot$/i.test(child.name)) rFoot = child;
        if (/^(mixamorig:?)?LeftUpLeg$/i.test(child.name)) lUpLeg = child;
        if (/^(mixamorig:?)?LeftLeg$/i.test(child.name)) lLeg = child;
        if (/^(mixamorig:?)?LeftFoot$/i.test(child.name)) lFoot = child;
        if (/^(mixamorig:?)?Head$/i.test(child.name)) head = child;
        if (/^(mixamorig:?)?(Right|Left)Hand(Index|Middle|Ring|Pinky)[123]$/i.test(child.name)) {
          curls.push({ bone: child, restQuat: child.quaternion.clone() });
        }
      }

      if (child.isMesh) {
        const label = meshLabel(child);
        if (child.material) {
          child.material = child.material.clone();
          if (/^Hair/i.test(label)) {
            child.material.alphaTest = 0.5;
            child.material.side = THREE.DoubleSide;
            child.material.roughness = 0.78;
          } else if (/^(Eyebrows|Eyelashes)/i.test(label)) {
            child.material.transparent = true;
            child.material.depthWrite = false;
            child.material.alphaTest = 0.01;
            child.material.side = THREE.DoubleSide;
          } else if (/^Eyes/i.test(label)) {
            child.material.alphaTest = 0.5;
            child.material.roughness = 0.12;
          }
          child.userData.baseColor = child.material.color.clone();
        }
        child.castShadow = !isHostile && /^(Body|Outfit_|Top_|Trousers)/i.test(label);
        child.receiveShadow = false;
        child.frustumCulled = false;
        if (child.morphTargetDictionary) {
          morphTargets.push(child);
        }
      }
    });

    return {
      clonedScene: clone,
      morphMeshes: morphTargets,
      rightHandBone: rHand,
      leftHandBone: lHand,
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
      fingerCurlBones: curls,
    };
  }, [gltf.scene, isHostile]);

  // Apply modular outfit visibility & fabric / skin / hair / trouser tinting
  useEffect(() => {
    const hasFormal = Boolean(clonedScene.getObjectByName("Outfit_formal"));
    const hasShirt = Boolean(clonedScene.getObjectByName("Top_shirt"));
    let activeTop = isHostile ? "original" : avatarTop || "original";
    if (activeTop === "formal" && !hasFormal) activeTop = "original";
    if ((activeTop === "shirt" || activeTop === "tee") && !hasShirt) activeTop = "original";

    const showSet = new Set(OUTFIT_PARTS[activeTop] || OUTFIT_PARTS.original);
    const allOutfitSet = new Set(Object.values(OUTFIT_PARTS).flat());
    const targetHex = isHostile ? "#7F1D1D" : outfitHex;
    _tintColor.set(targetHex || "#4A5842");

    const hairObj = HAIR_STYLES.find((h) => h.id === hairStyle);
    const hairTint = !isHostile && hairObj?.tint && hairObj.tint !== "#FFFFFF" ? new THREE.Color(hairObj.tint) : null;
    const skinTint = !isHostile && skinTone && skinTone !== "#FFFFFF" ? new THREE.Color(skinTone) : null;
    const trouserTint = new THREE.Color(isHostile ? "#2A2B30" : trouserColor || "#2E3138");

    clonedScene.traverse((child) => {
      if (!child.isMesh) return;
      const label = meshLabel(child);
      if (allOutfitSet.has(label)) {
        child.visible = showSet.has(label);
      }
      if (!child.userData.baseColor) return;
      child.material.color.copy(child.userData.baseColor);

      if (/^Hair/i.test(label)) {
        if (hairTint) child.material.color.multiply(hairTint);
      } else if (/^(Body|Skin)/i.test(label)) {
        if (skinTint) child.material.color.multiply(skinTint);
      } else if (label === "Trousers") {
        child.material.color.multiply(trouserTint);
      } else if (!NOT_CLOTHES_RE.test(label)) {
        if (/^Top_/.test(label)) {
          child.material.color.multiply(_tintColor);
        } else if (isHostile) {
          child.material.color.lerp(_tintColor, 0.52);
        } else if (outfitHex && outfitHex !== "#4A5842") {
          child.material.color.lerp(_tintColor, 0.35);
        }
      }
    });
  }, [clonedScene, avatarTop, outfitHex, skinTone, hairStyle, trouserColor, isHostile]);

  // Bind embedded Rocketbox mocap clips directly (no FBX retargeting needed)
  useEffect(() => {
    const mixer = new THREE.AnimationMixer(clonedScene);
    mixerRef.current = mixer;

    const anims = gltf.animations || [];
    const findAnim = (name) => anims.find((a) => a.name.toLowerCase() === name.toLowerCase());

    const byName = {};
    const idleSrc = findAnim("Idle") || anims[0];
    const walkSrc = findAnim("Walk");
    const cheerSrc = findAnim("Cheer") || findAnim("Confident");

    const idleClip = buildInPlaceClip(idleSrc, "idle", true);
    const walkClip = buildInPlaceClip(walkSrc, "walk", true);
    const victoryClip = buildInPlaceClip(cheerSrc, "victory", true);

    if (idleClip) byName.idle = mixer.clipAction(idleClip);
    if (walkClip) byName.walk = mixer.clipAction(walkClip);
    if (victoryClip) byName.victory = mixer.clipAction(victoryClip);

    actionsRef.current = byName;
    if (byName.idle) {
      byName.idle.play();
      currentClipRef.current = "idle";
    }

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
    };
  }, [clonedScene, gltf.animations]);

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
      victory: ["victory", "idle"],
      defeat: ["idle"],
    };

    const candidates = clipPriority[animState] || ["idle"];
    const nextKey = candidates.find((k) => Boolean(actions[k])) || "idle";
    const nextAction = actions[nextKey] || Object.values(actions)[0];
    if (!nextAction) return;

    const fadeDur = animState === "punch" || animState === "kick" || animState === "hit" ? 0.1 : 0.22;
    const prevAction = actions[currentClipRef.current];
    if (prevAction !== nextAction) {
      if (prevAction) prevAction.fadeOut(fadeDur);
      nextAction.reset();
      nextAction.fadeIn(fadeDur).play();
      currentClipRef.current = nextKey;
    }

    targetTimeScaleRef.current =
      animState === "sprint"
        ? 2.1
        : animState === "run"
          ? 1.55
          : animState === "walk"
            ? 1.05
            : animState === "crouch_walk"
              ? 0.9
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
    const isDead = animState === "defeat";
    const stepDt = Math.min(delta, 0.05);

    const curAct = actionsRef.current[currentClipRef.current];
    if (curAct) {
      curAct.timeScale += (targetTimeScaleRef.current - curAct.timeScale) * (1 - Math.exp(-10 * stepDt));
    }
    if (mixerRef.current && (!isDead || stateClockRef.current < 0.5)) {
      mixerRef.current.update(stepDt);
    }

    const t = state.clock.elapsedTime;
    stateClockRef.current += stepDt;
    const pw = poseWeightsRef.current;
    const blendAlpha = 1 - Math.exp(-13 * stepDt);
    const lerpW = (key, active) => {
      pw[key] += ((active ? 1 : 0) - pw[key]) * blendAlpha;
    };

    const isCrouching = animState === "crouch" || animState === "crouch_walk";
    const isMelee = animState === "punch" || animState === "kick";
    lerpW("crouch", isCrouching);
    lerpW("jump", animState === "jump");
    lerpW("sprint", animState === "sprint");
    lerpW("run", animState === "run");
    lerpW("inspect", animState === "inspect");
    lerpW("reload", animState === "reload");
    lerpW("interact", animState === "interact");
    lerpW("hit", animState === "hit");
    lerpW("victory", animState === "victory");
    lerpW(
      "aim",
      !isDead &&
        !isMelee &&
        animState !== "reload" &&
        animState !== "inspect" &&
        (isAiming || isShooting || animState === "aim" || animState === "shoot"),
    );

    // Smooth procedural defeat collapse onto ground
    pw.defeatFall += ((isDead ? 1 : 0) - pw.defeatFall) * (1 - Math.exp(-8 * stepDt));

    // ARKit blinking + expression morph targets
    if (morphMeshes.length > 0) {
      const exprKey = isDead
        ? "neutral"
        : animState === "hit"
          ? "hit"
          : animState === "victory"
            ? "victory"
            : pw.aim > 0.3 || pw.sprint > 0.4 || isMelee
              ? "combat"
              : expression || "confident";
      const exprTarget = ARKIT_EXPRESSIONS[exprKey] || ARKIT_EXPRESSIONS.neutral;

      let blink = 0;
      if (!isDead) {
        if (t > blinkNextRef.current + 0.18) {
          blinkNextRef.current = t + 2.2 + Math.random() * 3.2;
        }
        if (t > blinkNextRef.current) {
          blink = Math.sin(((t - blinkNextRef.current) / 0.18) * Math.PI);
        }
      }

      const faceLerp = 1 - Math.exp(-10 * stepDt);
      const curFace = faceWeightsRef.current;
      const keys = new Set([...Object.keys(curFace), ...Object.keys(exprTarget), ...BLINK_UNITS]);
      for (const unit of keys) {
        const nextVal = (curFace[unit] ?? 0) + ((exprTarget[unit] ?? 0) - (curFace[unit] ?? 0)) * faceLerp;
        curFace[unit] = nextVal;
        const applied = BLINK_UNITS.includes(unit) ? Math.min(1, Math.max(nextVal, blink)) : nextVal;
        for (const m of morphMeshes) {
          const idx = m.morphTargetDictionary?.[unit];
          if (idx !== undefined) m.morphTargetInfluences[idx] = applied;
        }
      }
    }

    let rawStride = Math.sin(t * (animState === "sprint" ? 13.5 : 10.0));
    if (groupRef.current && rightFootBone && leftFootBone) {
      rightFootBone.getWorldPosition(_ikS);
      leftFootBone.getWorldPosition(_ikE);
      groupRef.current.worldToLocal(_ikS);
      groupRef.current.worldToLocal(_ikE);
      const dz = (_ikS.z - _ikE.z) * 2.35;
      if (Math.abs(dz) > 0.04) {
        rawStride = THREE.MathUtils.clamp(dz, -1, 1);
      }
    }
    smoothStrideRef.current += (rawStride - smoothStrideRef.current) * (1 - Math.exp(-18 * stepDt));
    smoothPitchRef.current += (aimPitch - smoothPitchRef.current) * (1 - Math.exp(-20 * stepDt));
    const stridePhase = smoothStrideRef.current;
    const activePitch = smoothPitchRef.current;

    const runStride = Math.max(0, pw.run * 0.62 + pw.sprint * 1.0) * (1 - pw.crouch) * (1 - pw.jump);
    const runBounce =
      runStride > 0.01
        ? (pw.run * 0.046 + pw.sprint * 0.088) * (0.5 - Math.cos(Math.abs(stridePhase) * Math.PI) * 0.5) -
          pw.sprint * 0.024
        : 0;

    const hipTarget =
      (animState === "jump" ? 0.14 : isCrouching ? -0.34 : animState === "interact" ? -0.18 : 0) +
      runBounce +
      pw.defeatFall * 0.16;
    pw.hipDrop += (hipTarget - pw.hipDrop) * (1 - Math.exp(-16 * stepDt));
    if (rootVisualRef.current) {
      rootVisualRef.current.position.y = pw.hipDrop;
      rootVisualRef.current.rotation.x = -pw.defeatFall * (Math.PI * 0.48);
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

      if (animState === "idle") {
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisY, Math.sin(t * 0.8) * 0.12);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisY, Math.sin(t * 0.45) * 0.035);
      }

      if (pw.run > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.15 * pw.run);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisZ, stridePhase * 0.035 * pw.run);
        applyCharSpaceBoneRotation(chestBone, groupRef.current, _axisY, -stridePhase * 0.075 * pw.run);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, -0.11 * pw.run);
      }
      if (pw.sprint > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.31 * pw.sprint);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisZ, stridePhase * 0.065 * pw.sprint);
        applyCharSpaceBoneRotation(chestBone, groupRef.current, _axisY, (-0.1 - stridePhase * 0.14) * pw.sprint);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, -0.24 * pw.sprint);
      }
      if (runStride > 0.02) {
        const thighSwing = 0.24 * pw.run + 0.42 * pw.sprint;
        applyCharSpaceBoneRotation(rightUpLegBone, groupRef.current, _axisX, -stridePhase * thighSwing - 0.1 * pw.sprint);
        applyCharSpaceBoneRotation(leftUpLegBone, groupRef.current, _axisX, stridePhase * thighSwing - 0.1 * pw.sprint);

        const rKnee =
          (0.14 + Math.max(0, -stridePhase) * 0.54 + Math.max(0, stridePhase) * 0.26) * pw.run +
          (0.24 + Math.max(0, -stridePhase) * 0.84 + Math.max(0, stridePhase) * 0.46) * pw.sprint;
        const lKnee =
          (0.14 + Math.max(0, stridePhase) * 0.54 + Math.max(0, -stridePhase) * 0.26) * pw.run +
          (0.24 + Math.max(0, stridePhase) * 0.84 + Math.max(0, -stridePhase) * 0.46) * pw.sprint;
        applyCharSpaceBoneRotation(rightLegBone, groupRef.current, _axisX, rKnee);
        applyCharSpaceBoneRotation(leftLegBone, groupRef.current, _axisX, lKnee);

        const footDrive = 0.22 * pw.run + 0.36 * pw.sprint;
        applyCharSpaceBoneRotation(
          rightFootBone,
          groupRef.current,
          _axisX,
          Math.max(0, -stridePhase) * footDrive - Math.max(0, stridePhase) * 0.12 * runStride,
        );
        applyCharSpaceBoneRotation(
          leftFootBone,
          groupRef.current,
          _axisX,
          Math.max(0, stridePhase) * footDrive - Math.max(0, -stridePhase) * 0.12 * runStride,
        );
      }
      if (pw.crouch > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.26 * pw.crouch);
        applyCharSpaceBoneRotation(rightUpLegBone, groupRef.current, _axisX, -0.78 * pw.crouch);
        applyCharSpaceBoneRotation(leftUpLegBone, groupRef.current, _axisX, -0.68 * pw.crouch);
        applyCharSpaceBoneRotation(rightLegBone, groupRef.current, _axisX, 1.32 * pw.crouch);
        applyCharSpaceBoneRotation(leftLegBone, groupRef.current, _axisX, 1.24 * pw.crouch);
        applyCharSpaceBoneRotation(rightFootBone, groupRef.current, _axisX, -0.45 * pw.crouch);
        applyCharSpaceBoneRotation(leftFootBone, groupRef.current, _axisX, -0.45 * pw.crouch);
      }
      if (pw.jump > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.18 * pw.jump);
        applyCharSpaceBoneRotation(rightUpLegBone, groupRef.current, _axisX, -0.88 * pw.jump);
        applyCharSpaceBoneRotation(rightLegBone, groupRef.current, _axisX, 1.05 * pw.jump);
        applyCharSpaceBoneRotation(leftUpLegBone, groupRef.current, _axisX, 0.22 * pw.jump);
        applyCharSpaceBoneRotation(leftLegBone, groupRef.current, _axisX, 0.62 * pw.jump);
      }
      if (pw.aim > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, activePitch * 0.3 * pw.aim);
        applyCharSpaceBoneRotation(chestBone, groupRef.current, _axisY, -0.12 * pw.aim);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, activePitch * 0.22 * pw.aim);
      }
      if (pw.inspect > 0.02) {
        const inspectWave = 0.5 - 0.5 * Math.cos(t * 1.45);
        const scanHead = Math.sin(t * 0.95);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisY, scanHead * 0.1 * pw.inspect);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, (0.14 + 0.08 * inspectWave) * pw.inspect);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisY, scanHead * 0.24 * pw.inspect);
      }
      if (pw.reload > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisY, -0.12 * pw.reload);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, 0.22 * pw.reload);
      }
      if (pw.interact > 0.02) {
        const reach = Math.sin(Math.min(1, stateClockRef.current / 0.55) * Math.PI);
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, 0.38 * reach * pw.interact);
        applyCharSpaceBoneRotation(rightUpLegBone, groupRef.current, _axisX, -0.35 * reach * pw.interact);
        applyCharSpaceBoneRotation(rightLegBone, groupRef.current, _axisX, 0.62 * reach * pw.interact);
      }
      if (pw.hit > 0.02) {
        applyCharSpaceBoneRotation(spineBone, groupRef.current, _axisX, -0.26 * pw.hit);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisX, -0.22 * pw.hit);
        applyCharSpaceBoneRotation(headBone, groupRef.current, _axisZ, Math.sin(t * 28) * 0.22 * pw.hit);
      }

      if (rightArmBone && leftArmBone && rightForeArmBone && leftForeArmBone && rightHandBone && leftHandBone) {
        rightArmBone.getWorldPosition(_ikSr);
        leftArmBone.getWorldPosition(_ikSl);
        groupRef.current.worldToLocal(_ikSr);
        groupRef.current.worldToLocal(_ikSl);

        const isLongGun = weapon.kind !== "pistol";
        const movingLocomotion =
          animState === "walk" || animState === "run" || animState === "sprint" || animState === "crouch_walk";
        const walkBounce = movingLocomotion ? Math.sin(t * (animState === "sprint" ? 14 : 9.5)) : Math.sin(t * 1.4) * 0.25;

        let rX = _ikSr.x + 0.05;
        let rY = _ikSr.y - (isLongGun ? 0.27 : 0.34) + walkBounce * 0.014;
        let rZ = _ikSr.z + (isLongGun ? 0.23 : 0.14);
        let lX = _ikSl.x - (isLongGun ? 0.05 : -0.04);
        let lY = _ikSl.y - (isLongGun ? 0.23 : 0.38) - walkBounce * 0.012;
        let lZ = _ikSl.z + (isLongGun ? 0.32 : 0.12);

        if (pw.run > 0.02) {
          if (isLongGun) {
            rY += (0.055 + Math.abs(stridePhase) * 0.028) * pw.run;
            rZ += (0.03 - stridePhase * 0.05) * pw.run;
            lY += (0.055 + Math.max(0, stridePhase) * 0.038) * pw.run;
            lZ += (-0.02 + stridePhase * 0.045) * pw.run;
          } else {
            rY += (0.045 + Math.max(0, -stridePhase) * 0.055) * pw.run;
            rZ += (0.04 - stridePhase * 0.13) * pw.run;
            lY += (0.045 + Math.max(0, stridePhase) * 0.06) * pw.run;
            lZ += (0.02 + stridePhase * 0.15) * pw.run;
          }
        }
        if (pw.sprint > 0.02) {
          if (isLongGun) {
            rX += (0.04 - stridePhase * 0.02) * pw.sprint;
            rY += (0.11 + Math.abs(stridePhase) * 0.035) * pw.sprint;
            rZ += (0.035 - stridePhase * 0.07) * pw.sprint;
            lX += (-0.09 + stridePhase * 0.02) * pw.sprint;
            lY += (0.13 + Math.max(0, stridePhase) * 0.045) * pw.sprint;
            lZ += (-0.06 + stridePhase * 0.075) * pw.sprint;
          } else {
            rX += 0.03 * pw.sprint;
            rY += (0.09 + Math.max(0, -stridePhase) * 0.09) * pw.sprint;
            rZ += (0.05 - stridePhase * 0.2) * pw.sprint;
            lX -= 0.02 * pw.sprint;
            lY += (0.09 + Math.max(0, stridePhase) * 0.09) * pw.sprint;
            lZ += (0.03 + stridePhase * 0.22) * pw.sprint;
          }
        }
        if (pw.inspect > 0.02) {
          const checkWave = Math.sin(t * 1.9);
          rY += 0.09 * pw.inspect;
          rZ += 0.06 * pw.inspect;
          lY += (0.1 + checkWave * 0.025) * pw.inspect;
          lZ += 0.04 * pw.inspect;
        }
        if (pw.reload > 0.02) {
          const rPhase = Math.min(1, stateClockRef.current / 1.1);
          const magDip = rPhase < 0.4 ? rPhase / 0.4 : rPhase < 0.8 ? 1 - (rPhase - 0.4) / 0.4 : 0;
          rY += 0.1 * pw.reload;
          rZ += 0.05 * pw.reload;
          lX += (-0.06 + magDip * 0.08) * pw.reload;
          lY += (0.04 - magDip * 0.22) * pw.reload;
          lZ += (-0.02 - magDip * 0.14) * pw.reload;
        }
        if (pw.aim > 0.02) {
          const recoil = isShooting ? Math.sin(t * 48) * 0.03 : 0;
          const aimPitchSin = Math.sin(activePitch);
          const aimRX = _ikSr.x + 0.04;
          const aimRY = _ikSr.y - 0.08 - aimPitchSin * 0.08;
          const aimRZ = _ikSr.z + 0.21 - recoil;
          const aimLX = _ikSr.x + 0.06;
          const aimLY = _ikSr.y - 0.09 - aimPitchSin * 0.24;
          const aimLZ = _ikSr.z + (isLongGun ? 0.47 : 0.27) - recoil * 0.5;
          rX = THREE.MathUtils.lerp(rX, aimRX, pw.aim);
          rY = THREE.MathUtils.lerp(rY, aimRY, pw.aim);
          rZ = THREE.MathUtils.lerp(rZ, aimRZ, pw.aim);
          lX = THREE.MathUtils.lerp(lX, aimLX, pw.aim);
          lY = THREE.MathUtils.lerp(lY, aimLY, pw.aim);
          lZ = THREE.MathUtils.lerp(lZ, aimLZ, pw.aim);
        }
        if (pw.interact > 0.02) {
          const reach = Math.sin(Math.min(1, stateClockRef.current / 0.55) * Math.PI);
          lX = THREE.MathUtils.lerp(lX, _ikSl.x - 0.06, pw.interact * reach);
          lY = THREE.MathUtils.lerp(lY, _ikSl.y - 0.36, pw.interact * reach);
          lZ = THREE.MathUtils.lerp(lZ, _ikSl.z + 0.44, pw.interact * reach);
        }
        if (pw.jump > 0.02) {
          rY += 0.08 * pw.jump;
          lX += 0.12 * pw.jump;
          lY += 0.12 * pw.jump;
          lZ -= 0.1 * pw.jump;
        }
        if (pw.victory > 0.02) {
          rY += 0.28 * pw.victory;
          rZ += 0.05 * pw.victory;
        }

        _ikTargetR.set(rX, rY, rZ);
        _ikTargetL.set(lX, lY, lZ);
        _ikPoleR.set(-0.42, -0.82, -0.38);
        _ikPoleL.set(0.42, -0.82, -0.38);

        const ikStrength = Math.max(0, 1 - pw.hit);
        solveTwoBoneArmIK(rightArmBone, rightForeArmBone, rightHandBone, groupRef.current, _ikTargetR, _ikPoleR, ikStrength);
        solveTwoBoneArmIK(leftArmBone, leftForeArmBone, leftHandBone, groupRef.current, _ikTargetL, _ikPoleL, ikStrength);

        const curlAmt = isLongGun ? 0.62 : 0.42;
        _qDelta.setFromAxisAngle(_axisX, curlAmt);
        for (const { bone: fb, restQuat } of fingerCurlBones) {
          fb.quaternion.copy(restQuat).multiply(_qDelta);
        }
      }
    }

    if (weaponMeshRef.current && rightHandBone && groupRef.current) {
      rightHandBone.getWorldPosition(_ikH);
      groupRef.current.worldToLocal(_ikH);
      weaponMeshRef.current.position.copy(_ikH);

      if (isDead || isMelee) {
        groupRef.current.getWorldQuaternion(_qGroupWorld).invert();
        rightHandBone.getWorldQuaternion(_qTmp);
        weaponMeshRef.current.quaternion.copy(_qGroupWorld).multiply(_qTmp);
      } else if (weapon.kind === "pistol" && pw.aim < 0.35) {
        _ikBarrelTarget.set(_ikH.x + 0.04, _ikH.y - 0.16, _ikH.z + 0.4);
        _mLook.lookAt(_ikH, _ikBarrelTarget, _axisY);
        weaponMeshRef.current.quaternion.setFromRotationMatrix(_mLook);
      } else if (pw.aim > 0.35) {
        const pitchSin = Math.sin(activePitch);
        const pitchCos = Math.cos(activePitch);
        _ikBarrelTarget.set(_ikH.x, _ikH.y - pitchSin * 0.6, _ikH.z + pitchCos * 0.6);
        _mLook.lookAt(_ikH, _ikBarrelTarget, _axisY);
        weaponMeshRef.current.quaternion.setFromRotationMatrix(_mLook);
      } else if (pw.reload > 0.35) {
        _ikBarrelTarget.set(_ikH.x + 0.24, _ikH.y + 0.04, _ikH.z + 0.2);
        _mLook.lookAt(_ikH, _ikBarrelTarget, _axisY);
        weaponMeshRef.current.quaternion.setFromRotationMatrix(_mLook);
      } else if (leftHandBone) {
        leftHandBone.getWorldPosition(_ikBarrelTarget);
        groupRef.current.worldToLocal(_ikBarrelTarget);
        if (_ikBarrelTarget.distanceToSquared(_ikH) < 0.02) {
          _ikBarrelTarget.set(_ikH.x + 0.18, _ikH.y + 0.03, _ikH.z + 0.18);
        }
        _mLook.lookAt(_ikH, _ikBarrelTarget, _axisY);
        weaponMeshRef.current.quaternion.setFromRotationMatrix(_mLook);
      }
    }

    if (packMeshRef.current && spineBone && groupRef.current) {
      spineBone.getWorldPosition(_vPackPos);
      groupRef.current.worldToLocal(_vPackPos);
      const leanFwd = pw.crouch * 0.28 + pw.sprint * 0.34 + pw.run * 0.16 + pw.interact * 0.35;
      const packBounce = (pw.run * 0.012 + pw.sprint * 0.024) * Math.abs(stridePhase);
      packMeshRef.current.position.set(_vPackPos.x, _vPackPos.y + 0.04 + packBounce, _vPackPos.z);
      packMeshRef.current.rotation.set(leanFwd, -stridePhase * (pw.run * 0.05 + pw.sprint * 0.1), 0);
    }
  });

  const packColor = isHostile ? "#7F1D1D" : "#333A36";

  return (
    <group ref={groupRef} scale={scale}>
      {isHostile && animState !== "defeat" && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <circleGeometry args={[0.42, 10]} />
          <meshBasicMaterial color="#0F172A" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      )}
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

      {/* Contoured Tactical Firearm aligned cleanly from Right Grip toward Left Hand / Aim */}
      <group ref={weaponMeshRef}>
        <group position={[0, 0.01, -weapon.length * 0.24]} rotation={[0, 0, 0]}>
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
          {weapon.kind === "shotgun" && (
            <mesh position={[0, -0.02, -weapon.length * 0.32]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.018, 0.018, 0.24, 8]} />
              <meshStandardMaterial color="#5C4028" roughness={0.75} />
            </mesh>
          )}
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
          {weapon.kind === "smg" && (
            <mesh position={[0, -0.06, -0.14]} castShadow>
              <boxGeometry args={[0.024, 0.09, 0.028]} />
              <meshStandardMaterial color="#181C22" roughness={0.68} />
            </mesh>
          )}
          {weapon.kind !== "pistol" && (
            <mesh position={[0, -0.01, weapon.length * 0.42]} castShadow>
              <boxGeometry args={[0.038, 0.095, 0.18]} />
              <meshStandardMaterial color="#1A1E24" roughness={0.68} />
            </mesh>
          )}
          <mesh position={[0, -0.08, -0.05]} rotation={[0.16, 0, 0]} castShadow>
            <boxGeometry args={[0.028, weapon.kind === "smg" ? 0.16 : 0.12, 0.052]} />
            <meshStandardMaterial color={accentHex} roughness={0.62} />
          </mesh>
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
});

export const CharacterModel = memo(function CharacterModel(props) {
  const standIn = <CharacterStandIn isHostile={props.isHostile} outfitHex={props.outfitHex} scale={props.scale} />;
  return (
    <CharacterErrorBoundary resetKey={`${props.archetype}-${props.isHostile}`} fallback={standIn}>
      <Suspense fallback={standIn}>
        <CharacterModelInner {...props} />
      </Suspense>
    </CharacterErrorBoundary>
  );
});
