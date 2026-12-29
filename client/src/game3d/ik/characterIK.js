import * as THREE from "three";

const _qGroupWorld = new THREE.Quaternion();
const _qGroupWorldInv = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();
const _qBoneWorld = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qWorldDelta = new THREE.Quaternion();
const _qIdentity = new THREE.Quaternion();
const _vWorldAxis = new THREE.Vector3();

const _ikS = new THREE.Vector3();
const _ikE = new THREE.Vector3();
const _ikH = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikPerp = new THREE.Vector3();
const _ikTargetE = new THREE.Vector3();
const _ikCurDir = new THREE.Vector3();
const _ikDesDir = new THREE.Vector3();
const _footL = new THREE.Vector3();
const _footR = new THREE.Vector3();
const _kneePole = new THREE.Vector3(0, 0.25, 0.95);

/**
 * Applies a rotation delta specified in the character group's canonical coordinate frame
 * (+Z forward, +Y up, +X left) onto any nested skeletal bone regardless of rest axes.
 */
export function applyCharSpaceBoneRotation(bone, groupObj, localAxis, angleRad) {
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
export function alignBoneTowardCharDir(bone, childBone, groupObj, desiredCharDir, weight = 1) {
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
 * Analytical 2-Bone IK in character local space (+Z forward, +Y up, +X left).
 * Shared by both arms (two-handed firearm grip & aiming) and legs (terrain foot placement).
 */
export function solveTwoBoneIK(rootBone, midBone, endBone, groupObj, targetCharPos, poleCharDir, weight = 1) {
  if (!rootBone || !midBone || !endBone || !groupObj || weight <= 0.01) return;

  rootBone.getWorldPosition(_ikS);
  midBone.getWorldPosition(_ikE);
  endBone.getWorldPosition(_ikH);
  groupObj.worldToLocal(_ikS);
  groupObj.worldToLocal(_ikE);
  groupObj.worldToLocal(_ikH);

  const l1 = Math.max(0.12, _ikE.distanceTo(_ikS));
  const l2 = Math.max(0.12, _ikH.distanceTo(_ikE));

  _ikDir.subVectors(targetCharPos, _ikS);
  const rawDist = _ikDir.length();
  const maxReach = (l1 + l2) * 0.985;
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
  alignBoneTowardCharDir(rootBone, midBone, groupObj, _ikDesDir, weight);

  midBone.getWorldPosition(_ikE);
  groupObj.worldToLocal(_ikE);
  _ikDesDir.subVectors(targetCharPos, _ikE);
  alignBoneTowardCharDir(midBone, endBone, groupObj, _ikDesDir, weight);
}

/**
 * Pure-JS terrain foot placement solver: given a character's world transform and
 * local foot positions, samples terrain elevation under each foot and computes
 * pelvis drop plus per-foot vertical offsets so feet rest cleanly on slopes/curbs.
 */
export function computeFootPlacement({
  worldX = 0,
  worldY = 0,
  worldZ = 0,
  rotY = 0,
  leftFootLocal = { x: 0.11, y: 0.08, z: 0 },
  rightFootLocal = { x: -0.11, y: 0.08, z: 0 },
  sampleGroundY,
  maxStep = 0.42,
} = {}) {
  if (typeof sampleGroundY !== "function") {
    return { pelvisOffset: 0, leftOffsetY: 0, rightOffsetY: 0 };
  }
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);

  const lwx = worldX + leftFootLocal.x * cos + leftFootLocal.z * sin;
  const lwz = worldZ - leftFootLocal.x * sin + leftFootLocal.z * cos;
  const rwx = worldX + rightFootLocal.x * cos + rightFootLocal.z * sin;
  const rwz = worldZ - rightFootLocal.x * sin + rightFootLocal.z * cos;

  const lDelta = THREE.MathUtils.clamp(sampleGroundY(lwx, lwz) - worldY, -maxStep, maxStep);
  const rDelta = THREE.MathUtils.clamp(sampleGroundY(rwx, rwz) - worldY, -maxStep, maxStep);
  const pelvisOffset = Math.min(0, lDelta, rDelta);

  return {
    pelvisOffset,
    leftOffsetY: lDelta - pelvisOffset,
    rightOffsetY: rDelta - pelvisOffset,
  };
}

/**
 * Applies analytical 2-bone leg IK onto the character's hips/knees/ankles
 * to plant each foot on uneven terrain or slopes.
 */
export function solveFootPlacementIK({
  groupObj,
  leftUpLegBone,
  leftLegBone,
  leftFootBone,
  rightUpLegBone,
  rightLegBone,
  rightFootBone,
  sampleGroundY,
  weight = 1,
}) {
  if (
    !groupObj ||
    typeof sampleGroundY !== "function" ||
    weight <= 0.02 ||
    !leftUpLegBone ||
    !leftLegBone ||
    !leftFootBone ||
    !rightUpLegBone ||
    !rightLegBone ||
    !rightFootBone
  ) {
    return 0;
  }

  leftFootBone.getWorldPosition(_footL);
  rightFootBone.getWorldPosition(_footR);

  const baseY = groupObj.getWorldPosition(_ikS).y;
  const lGround = sampleGroundY(_footL.x, _footL.z);
  const rGround = sampleGroundY(_footR.x, _footR.z);

  const lDelta = THREE.MathUtils.clamp(lGround - baseY, -0.4, 0.4);
  const rDelta = THREE.MathUtils.clamp(rGround - baseY, -0.4, 0.4);
  const pelvisDrop = Math.min(0, lDelta, rDelta);

  groupObj.worldToLocal(_footL);
  groupObj.worldToLocal(_footR);

  const leftLift = lDelta - pelvisDrop;
  const rightLift = rDelta - pelvisDrop;

  if (Math.abs(leftLift) > 0.015) {
    _footL.y += leftLift;
    solveTwoBoneIK(leftUpLegBone, leftLegBone, leftFootBone, groupObj, _footL, _kneePole, weight);
  }
  if (Math.abs(rightLift) > 0.015) {
    _footR.y += rightLift;
    solveTwoBoneIK(rightUpLegBone, rightLegBone, rightFootBone, groupObj, _footR, _kneePole, weight);
  }

  return pelvisDrop;
}
