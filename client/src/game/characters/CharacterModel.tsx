import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { AnimationState, CameraMode } from "../core/types.ts";
import {
  type ResolvedCharacterAnimation,
  CharacterStateMachine,
} from "../animation/CharacterStateMachine.ts";
import { CharacterAnimationController } from "../animation/CharacterAnimationController.ts";
import {
  DEFAULT_CHARACTER_MODEL_URL,
  resolveWeaponMount,
} from "./CharacterEquipment.ts";

export interface CharacterModelProps {
  modelUrl?: string;
  weaponSlot?: string;
  cameraMode?: CameraMode;
  stateOverride?: AnimationState;
  position?: [number, number, number];
  rotationY?: number;
  castShadow?: boolean;
}

function AttachedWeaponGlb({
  weaponSlot,
  cameraMode,
}: {
  weaponSlot: string;
  cameraMode: CameraMode;
}) {
  const mount = resolveWeaponMount(weaponSlot, cameraMode);
  const { scene } = useGLTF(mount.config.glbUrl);
  const clonedWeapon = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material instanceof THREE.MeshStandardMaterial) {
          child.material.metalness = Math.max(0.55, child.material.metalness);
          child.material.roughness = Math.min(0.52, child.material.roughness);
          child.material.envMapIntensity = 1.05;
        }
      }
    });
    return clone;
  }, [scene]);

  return (
    <primitive
      object={clonedWeapon}
      position={mount.offset}
      rotation={mount.rotation}
      scale={mount.config.scale}
    />
  );
}

function RiggedOperatorInner({
  modelUrl = DEFAULT_CHARACTER_MODEL_URL,
  weaponSlot = "assault",
  cameraMode = "tps",
  stateOverride = "idle",
  position = [0, 0, 0],
  rotationY = 0,
  castShadow = true,
}: CharacterModelProps) {
  const groupRef = useRef<THREE.Group>(null);
  const weaponContainerRef = useRef<THREE.Group>(null);
  const gltf = useGLTF(modelUrl);

  const clonedScene = useMemo(() => {
    const root = SkeletonUtils.clone(gltf.scene);
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = castShadow;
        obj.receiveShadow = true;
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.roughness = Math.max(0.36, Math.min(0.88, mat.roughness));
          mat.envMapIntensity = 0.85;
        }
      }
    });
    return root;
  }, [gltf.scene, castShadow]);

  const animController = useMemo(
    () => new CharacterAnimationController(clonedScene, gltf.animations ?? []),
    [clonedScene, gltf.animations],
  );

  const stateMachine = useMemo(() => new CharacterStateMachine(), []);

  useEffect(() => {
    const rightHand = animController.getBoneRig().rightHand;
    const weaponObj = weaponContainerRef.current;
    if (rightHand && weaponObj) {
      rightHand.add(weaponObj);
    }
    return () => {
      if (rightHand && weaponObj) {
        rightHand.remove(weaponObj);
      }
      animController.dispose();
    };
  }, [animController]);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const speedMap: Record<AnimationState, number> = {
      idle: 0,
      walk: 3.1,
      run: 6.2,
      sprint: 9.8,
      walk_backward: 3.8,
      strafe_left: 4.5,
      strafe_right: 4.5,
      turn: 0,
      crouch: 0,
      crouch_walk: 2.6,
      jump: 2.5,
      fall: 2.5,
      land: 0,
      aim: 0,
      shoot: 0,
      reload: 0,
      hit: 0,
      dead: 0,
    };

    const resolved: ResolvedCharacterAnimation = stateMachine.update({
      alive: stateOverride !== "dead",
      hitTimerSec: stateOverride === "hit" ? 0.2 : 0,
      reloadTimerSec: stateOverride === "reload" ? 0.5 : 0,
      shootTimerSec: stateOverride === "shoot" ? 0.1 : 0,
      landTimerSec: stateOverride === "land" ? 0.15 : 0,
      isAiming: stateOverride === "aim",
      grounded: stateOverride !== "jump" && stateOverride !== "fall",
      verticalVelocity: stateOverride === "jump" ? 4.5 : stateOverride === "fall" ? -4.5 : 0,
      isCrouched: stateOverride === "crouch" || stateOverride === "crouch_walk",
      isSprinting: stateOverride === "sprint",
      localForward:
        stateOverride === "walk_backward"
          ? -0.6
          : stateOverride === "walk" ||
              stateOverride === "run" ||
              stateOverride === "sprint" ||
              stateOverride === "crouch_walk"
            ? 0.8
            : 0,
      localStrafe:
        stateOverride === "strafe_left" ? -0.75 : stateOverride === "strafe_right" ? 0.75 : 0,
      speed: speedMap[stateOverride] ?? 0,
      turnRateRadPerSec: stateOverride === "turn" ? 1.8 : 0,
      cameraMode,
    });

    animController.update(dt, resolved, 0);

    if (groupRef.current && stateOverride === "turn") {
      groupRef.current.rotation.y += dt * 1.4;
    }
  });

  return (
    <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
      <primitive object={clonedScene} />
      <group ref={weaponContainerRef}>
        <Suspense fallback={null}>
          <AttachedWeaponGlb weaponSlot={weaponSlot} cameraMode={cameraMode} />
        </Suspense>
      </group>
    </group>
  );
}

/**
 * Reusable rigged GLB 3D character component with skeletal animation blending
 * and bone-mounted 3D weapon equipment.
 */
export function CharacterModel(props: CharacterModelProps) {
  return (
    <Suspense fallback={null}>
      <RiggedOperatorInner {...props} />
    </Suspense>
  );
}
