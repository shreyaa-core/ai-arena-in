import { Suspense, memo, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { outfitById } from "../data/armory.js";
import { CharacterModel } from "./CharacterModel.jsx";
import { ModKitProp } from "./ModKitAssets.jsx";
import { ShooterAssetProp } from "./ShooterLibAssets.jsx";
import { HouseModel3D } from "./HouseModel3D.jsx";
import { RealisticSky, resolveTimeOfDay } from "./RealisticSky.jsx";
import { AtmosphericMotes } from "./CombatVFX.jsx";
import {
  getArenaBillboardTexture,
  getAsphaltTexture,
  getBannerTexture,
  getBrickTexture,
  getCorrugatedDoorTexture,
  getGrassMeadowTexture,
  getTerrainBumpTexture,
} from "./textures3d.js";

const HERO_PATROL_ROUTE = [
  { x: 0.0, z: -0.3, pauseRotY: 0.14, holdSec: 3.4, action: "inspect" },
  { x: 0.32, z: -0.45, pauseRotY: -0.22, holdSec: 3.2, action: "reload", moveAnim: "walk", moveSpeed: 1.05 },
  { x: 0.0, z: -0.3, pauseRotY: 0.0, holdSec: 3.6, action: "idle", moveAnim: "walk", moveSpeed: 1.05 },
  { x: -0.32, z: -0.25, pauseRotY: 0.25, holdSec: 3.0, action: "inspect", moveAnim: "walk", moveSpeed: 1.05 },
];

const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);

function lerpAngle(current, target, alpha) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * Math.min(1, alpha);
}

/**
 * Animates a lobby operator through an autonomous patrol + gun-check routine,
 * yielding cleanly to WASD / Arrow player movement & manual gun checks when interactive.
 */
function LobbyPatrolOperator({
  route,
  initialPhaseTime = 0,
  walkSpeed = 1.05,
  interactive = false,
  activeMenu = null,
  keysRef = null,
  triggerRef = null,
  sprintToggleRef = null,
  lobbyTouchRef = null,
  orbitRef = null,
  archetype,
  skinTone,
  hairStyle,
  trouserColor,
  expression,
  avatarTop,
  outfitHex,
  accentHex,
  weaponId,
  scopeId,
}) {
  const { camera } = useThree();
  const opRef = useRef(null);
  const stateRef = useRef({
    wpIndex: 0,
    phase: "hold", // hold | walk
    timer: initialPhaseTime,
    x: route[0].x,
    z: route[0].z,
    rotY: route[0].pauseRotY,
    curSpeed: 0,
    vx: 0,
    vz: 0,
    manualUntil: 0,
    manualAction: "idle",
    manualActionUntil: 0,
    jumpUntil: 0,
  });
  const [animState, setAnimState] = useState(route[0].action);
  const lastAnimRef = useRef(route[0].action);

  const syncAnim = (nextAnim) => {
    if (lastAnimRef.current !== nextAnim) {
      lastAnimRef.current = nextAnim;
      setAnimState(nextAnim);
    }
  };

  useFrame((rootState, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = rootState.clock.elapsedTime;
    const s = stateRef.current;

    if (interactive && keysRef?.current) {
      const keys = keysRef.current;
      const touchState = lobbyTouchRef?.current || { fwd: 0, strafe: 0, crouch: false };
      const rawForwardIn =
        (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + touchState.fwd;
      const strafeIn =
        (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + touchState.strafe;
      if (keys.KeyS || keys.ArrowDown || keys.KeyC || touchState.crouch) {
        if (sprintToggleRef) sprintToggleRef.current = false;
      }
      const isCrouching = Boolean(keys.KeyC || touchState.crouch) && now >= s.jumpUntil;
      const autoLobbyRun =
        !isCrouching &&
        Boolean(sprintToggleRef?.current) &&
        Math.abs(rawForwardIn) < 0.05 &&
        Math.abs(strafeIn) < 0.05;
      const forwardIn = autoLobbyRun ? 1 : rawForwardIn;

      if (triggerRef?.current === "inspect" || keys.KeyG || keys.KeyE) {
        if (triggerRef) triggerRef.current = null;
        s.manualAction = "inspect";
        s.manualActionUntil = now + 3.4;
        s.manualUntil = now + 5.5;
      } else if (triggerRef?.current === "reload" || keys.KeyR) {
        if (triggerRef) triggerRef.current = null;
        s.manualAction = "reload";
        s.manualActionUntil = now + 1.25;
        s.manualUntil = now + 5.5;
      } else if (triggerRef?.current === "punch" || keys.KeyP) {
        if (triggerRef) triggerRef.current = null;
        s.manualAction = "punch";
        s.manualActionUntil = now + 0.55;
        s.manualUntil = now + 5.5;
      } else if (triggerRef?.current === "kick" || keys.KeyK) {
        if (triggerRef) triggerRef.current = null;
        s.manualAction = "kick";
        s.manualActionUntil = now + 0.65;
        s.manualUntil = now + 5.5;
      }
      if (triggerRef?.current === "jump" && now >= s.jumpUntil) {
        triggerRef.current = null;
        s.jumpUntil = now + 0.58;
        s.manualUntil = now + 5.5;
      }

      const isJumping = now < s.jumpUntil;
      const jumpArcY = isJumping ? Math.sin(((0.58 - (s.jumpUntil - now)) / 0.58) * Math.PI) * 0.62 : 0;

      const dtSafe = Math.min(delta, 0.04);
      const touchMag = Math.hypot(touchState.fwd || 0, touchState.strafe || 0);
      if (Math.abs(forwardIn) > 0.08 || Math.abs(strafeIn) > 0.08) {
        camera.getWorldDirection(_camFwd);
        _camFwd.y = 0;
        if (_camFwd.lengthSq() < 0.0001) _camFwd.set(0, 0, -1);
        _camFwd.normalize();
        _camRight.crossVectors(_camFwd, _upVec).normalize();

        const moveX = _camFwd.x * forwardIn + _camRight.x * strafeIn;
        const moveZ = _camFwd.z * forwardIn + _camRight.z * strafeIn;
        const mag = Math.hypot(moveX, moveZ) || 1;
        const nx = moveX / mag;
        const nz = moveZ / mag;

        const isSprinting =
          !isCrouching && Boolean(keys.ShiftLeft || keys.ShiftRight || sprintToggleRef?.current || touchMag > 0.78);
        const targetSpeed = isCrouching ? 1.35 : isSprinting ? 4.4 : 2.5;
        const accel = 1 - Math.exp(-10 * dtSafe);
        s.vx += (nx * targetSpeed - s.vx) * accel;
        s.vz += (nz * targetSpeed - s.vz) * accel;
        s.curSpeed = Math.hypot(s.vx, s.vz);

        const targetFov = isSprinting ? 48.5 : 44;
        if (Math.abs(camera.fov - targetFov) > 0.06) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-7 * dtSafe));
          camera.updateProjectionMatrix();
        }
        let nextX = s.x + s.vx * dtSafe;
        let nextZ = THREE.MathUtils.clamp(s.z + s.vz * dtSafe, -36.0, 34.0);

        // Inside the brick warehouse corridor stay between sidewalks; outside roam entire grass ground
        const inAlleyCorridor = nextZ >= -27.5 && nextZ <= 5.0;
        const maxX = inAlleyCorridor ? 4.0 : 28.0;
        nextX = THREE.MathUtils.clamp(nextX, -maxX, maxX);

        // Keep clear of parked 4x4 vehicle footprint in midground right
        if (nextX > 1.35 && nextZ < -6.1 && nextZ > -10.8) {
          if (Math.abs(s.x - 1.35) < Math.abs(s.z - -6.1)) {
            nextX = Math.min(nextX, 1.35);
          } else {
            nextZ = Math.max(nextZ, -6.1);
          }
        }

        s.x = nextX;
        s.z = nextZ;
        if (s.curSpeed > 0.12) {
          s.rotY = lerpAngle(s.rotY, Math.atan2(s.vx, s.vz), 1 - Math.exp(-11 * dtSafe));
        }
        s.manualUntil = now + 18.0;
        s.manualActionUntil = 0;
        syncAnim(isJumping ? "jump" : isCrouching ? "crouch_walk" : isSprinting ? "sprint" : "walk");

        if (opRef.current) {
          opRef.current.position.set(s.x, jumpArcY, s.z);
          opRef.current.rotation.y = s.rotY;
        }
        if (orbitRef?.current) {
          orbitRef.current.target.lerp(
            _camFwd.set(s.x, 0.94, s.z),
            1 - Math.exp(-7 * dtSafe),
          );
          orbitRef.current.update();
        }
        return;
      }

      // Smooth natural deceleration / coasting when releasing movement keys
      if (Math.abs(s.vx) > 0.03 || Math.abs(s.vz) > 0.03) {
        const decel = Math.exp(-10 * dtSafe);
        s.vx *= decel;
        s.vz *= decel;
        s.curSpeed = Math.hypot(s.vx, s.vz);
        s.z = THREE.MathUtils.clamp(s.z + s.vz * dtSafe, -36.0, 34.0);
        const maxX = s.z >= -27.5 && s.z <= 5.0 ? 4.0 : 28.0;
        s.x = THREE.MathUtils.clamp(s.x + s.vx * dtSafe, -maxX, maxX);
        if (opRef.current) opRef.current.position.set(s.x, jumpArcY, s.z);
        if (orbitRef?.current) {
          orbitRef.current.target.lerp(_camFwd.set(s.x, 0.94, s.z), 1 - Math.exp(-7 * dtSafe));
          orbitRef.current.update();
        }
      }

      if (now < s.manualUntil || isCrouching || isJumping) {
        if (isJumping) {
          syncAnim("jump");
          s.manualUntil = Math.max(s.manualUntil, now + 4.5);
        } else if (isCrouching) {
          syncAnim("crouch");
          s.manualUntil = Math.max(s.manualUntil, now + 4.5);
        } else if (now < s.manualActionUntil) {
          syncAnim(s.manualAction);
        } else {
          syncAnim("idle");
        }
        if (opRef.current) {
          opRef.current.position.set(s.x, jumpArcY, s.z);
          opRef.current.rotation.y = s.rotY;
        }
        return;
      }
    }

    const currentWp = route[s.wpIndex];
    if (s.phase === "hold") {
      s.timer += dt;
      s.curSpeed *= Math.exp(-8 * dt);
      s.rotY = lerpAngle(s.rotY, currentWp.pauseRotY, 1 - Math.exp(-6 * dt));
      syncAnim(currentWp.action);
      if (s.timer >= currentWp.holdSec) {
        s.timer = 0;
        s.phase = "walk";
        s.wpIndex = (s.wpIndex + 1) % route.length;
      }
    } else {
      const targetWp = route[s.wpIndex];
      const dx = targetWp.x - s.x;
      const dz = targetWp.z - s.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= 0.08) {
        s.x = targetWp.x;
        s.z = targetWp.z;
        s.phase = "hold";
        s.timer = 0;
        syncAnim(targetWp.action);
      } else {
        const moveYaw = Math.atan2(dx, dz);
        s.rotY = lerpAngle(s.rotY, moveYaw, 1 - Math.exp(-8 * dt));
        const legSpeed = targetWp.moveSpeed || walkSpeed;
        s.curSpeed += (legSpeed - s.curSpeed) * (1 - Math.exp(-8 * dt));
        const step = Math.min(dist, s.curSpeed * dt);
        s.x += (dx / dist) * step;
        s.z += (dz / dist) * step;
        syncAnim(targetWp.moveAnim || "walk");
      }
    }

    if (opRef.current) {
      opRef.current.position.set(s.x, 0, s.z);
      opRef.current.rotation.y = s.rotY;
    }
    if (interactive && orbitRef?.current) {
      // Smooth cinematic FOV & camera target transitions between Lobby, Customize, and Menus
      const isCustomize = activeMenu === "customize";
      const targetFov = isCustomize ? 36 : activeMenu ? 42 : 44;
      const targetX = isCustomize ? s.x : activeMenu ? 0.15 : 0.0;
      const targetY = isCustomize ? 1.18 : 0.94;
      const targetZ = isCustomize ? s.z : -0.3;
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-5 * dt));
        camera.updateProjectionMatrix();
      }
      orbitRef.current.target.lerp(_camFwd.set(targetX, targetY, targetZ), 1 - Math.exp(-3.5 * dt));
      orbitRef.current.update();
    }
  });

  return (
    <group ref={opRef} position={[route[0].x, 0, route[0].z]} rotation={[0, route[0].pauseRotY, 0]}>
      <CharacterModel
        archetype={archetype}
        animState={animState}
        skinTone={skinTone}
        hairStyle={hairStyle}
        trouserColor={trouserColor}
        expression={expression}
        avatarTop={avatarTop}
        outfitHex={outfitHex}
        accentHex={accentHex}
        weaponId={weaponId}
        scopeId={scopeId}
      />
    </group>
  );
}

/**
 * Lightweight single-draw-call GPU-instanced 3D grass clumps (splayed 3-blade
 * clusters merged into one BufferGeometry) densely framing the courtyard curb
 * and surrounding meadow so no flat green plane or spiky cones are visible.
 */
function buildGrassClumpGeometry() {
  const blades = [
    { rotY: 0.0, tiltZ: 0.32, tiltX: 0.14, h: 0.2, w: 0.08, x: -0.02, z: 0.0 },
    { rotY: 2.1, tiltZ: 0.36, tiltX: -0.1, h: 0.17, w: 0.075, x: 0.025, z: 0.02 },
    { rotY: 4.2, tiltZ: 0.28, tiltX: 0.18, h: 0.15, w: 0.07, x: 0.01, z: -0.025 },
  ];
  const positions = [];
  const normals = [];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const mat = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);

  for (const b of blades) {
    euler.set(b.tiltX, b.rotY, b.tiltZ);
    quat.setFromEuler(euler);
    pos.set(b.x, 0, b.z);
    mat.compose(pos, quat, one);

    // Tapered triangular grass blade (wider base, soft pointed tip)
    vA.set(-b.w * 0.5, 0, 0).applyMatrix4(mat);
    vB.set(b.w * 0.5, 0, 0).applyMatrix4(mat);
    vC.set(0, b.h, 0.03).applyMatrix4(mat);

    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    norm.crossVectors(e1, e2).normalize();

    positions.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
    normals.push(norm.x, norm.y, norm.z, norm.x, norm.y, norm.z, norm.x, norm.y, norm.z);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

function LobbyGrassField() {
  const meshRef = useRef(null);
  const count = 2200;

  const bladeGeo = useMemo(() => buildGrassClumpGeometry(), []);

  const bladeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#FFFFFF",
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    [],
  );

  const tufts = useMemo(() => {
    const palette = [
      new THREE.Color("#3A6326"),
      new THREE.Color("#48752E"),
      new THREE.Color("#568436"),
      new THREE.Color("#325621"),
      new THREE.Color("#638E3A"),
    ];
    const seeded = (n) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };

    const items = [];
    for (let i = 0; i < count; i++) {
      let x = 0;
      let z = 0;
      let scaleY = 1.0;

      if (i < 1100) {
        // Dense lush meadow carpet immediately behind the rear concrete curb
        const spread = seeded(i * 3 + 2);
        x = (seeded(i * 3 + 1) - 0.5) * 32;
        z = 18.08 + spread * spread * 14;
        scaleY = 0.65 + seeded(i * 3 + 3) * 0.85;
      } else if (i < 1650) {
        // Flanking grass strips outside the left & right brick walls
        const side = i % 2 === 0 ? -1 : 1;
        x = side * (7.1 + seeded(i * 3 + 4) * 14);
        z = -34 + seeded(i * 3 + 5) * 56;
        scaleY = 0.65 + seeded(i * 3 + 6) * 0.85;
      } else if (i < 1950) {
        // Curb-hugging dense low tufts right along the rear concrete seam
        x = (seeded(i * 3 + 7) - 0.5) * 15.2;
        z = 18.12 + seeded(i * 3 + 8) * 1.6;
        scaleY = 0.5 + seeded(i * 3 + 9) * 0.7;
      } else {
        // Rear lawn edge behind the distant outpost compound
        x = (seeded(i * 3 + 10) - 0.5) * 46;
        z = -38 - seeded(i * 3 + 11) * 12;
        scaleY = 0.7 + seeded(i * 3 + 12) * 0.9;
      }

      const scaleXZ = 0.85 + seeded(i * 7 + 2) * 1.35;
      const rotY = seeded(i * 5 + 3) * Math.PI * 2;
      const tiltX = (seeded(i * 5 + 4) - 0.5) * 0.18;
      const tiltZ = (seeded(i * 5 + 5) - 0.5) * 0.18;
      const color = palette[Math.floor(seeded(i * 11 + 1) * palette.length)];
      items.push({ x, z, scaleXZ, scaleY, rotY, tiltX, tiltZ, color });
    }
    return items;
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < tufts.length; i++) {
      const t = tufts[i];
      dummy.position.set(t.x, -0.02, t.z);
      dummy.rotation.set(t.tiltX, t.rotY, t.tiltZ);
      dummy.scale.set(t.scaleXZ, t.scaleY, t.scaleXZ);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, t.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [tufts]);

  useEffect(() => {
    return () => {
      bladeGeo.dispose();
      bladeMat.dispose();
    };
  }, [bladeGeo, bladeMat]);

  return <instancedMesh ref={meshRef} args={[bladeGeo, bladeMat, count]} receiveShadow />;
}

function AlleyLandingStage({ loadout, houseState, timeOfDay = "evening", graphicsPreset = "high", activeMenu = null, keysRef, triggerRef, sprintToggleRef, lobbyTouchRef, orbitRef }) {
  const outfit = outfitById(loadout.outfitId);
  const sky = resolveTimeOfDay(timeOfDay);

  const brickTex = useMemo(() => getBrickTexture(6, 2), []);
  const asphaltTex = useMemo(() => getAsphaltTexture(2, 12), []);
  const meadowTex = useMemo(() => getGrassMeadowTexture(22, 22), []);
  const terrainBump = useMemo(() => getTerrainBumpTexture(22, 22), []);
  const blueDoorTex = useMemo(() => getCorrugatedDoorTexture("#3685BD"), []);
  const bannerTex = useMemo(() => getBannerTexture(), []);
  const billboardTex = useMemo(() => getArenaBillboardTexture(), []);

  return (
    <>
      {/* Time-of-Day Dynamic Sky, Lighting & Atmospheric Dust Motes */}
      <color attach="background" args={[sky.bg]} />
      <fog attach="fog" args={[sky.fogColor, sky.fogNear, sky.fogFar]} />
      <RealisticSky preset={sky.id} />
      <AtmosphericMotes
        count={75}
        spread={16}
        height={4.8}
        color={sky.id === "night" ? "#9CC2FF" : "#FFE8B8"}
        opacity={sky.id === "night" ? 0.35 : 0.48}
      />

      {/* Dramatic Rim-Lit Hero Lighting */}
      <ambientLight intensity={sky.ambient} color={sky.ambientColor} />
      <hemisphereLight args={[sky.hemiTop, sky.hemiBottom, sky.hemiIntensity]} />
      <directionalLight position={sky.keyPos} intensity={sky.keyIntensity} castShadow shadow-mapSize={[1024, 1024]} color={sky.keyColor} />
      <directionalLight position={[14, 18, 16]} intensity={sky.fillIntensity} color={sky.fillColor} />
      <spotLight position={[1.8, 5.2, 5.2]} intensity={sky.id === "night" ? 4.4 : 3.2} angle={0.55} penumbra={0.68} color="#FFF1D0" />
      <pointLight position={[-4.5, 4.5, -7.8]} intensity={sky.id === "night" ? 11 : 6} distance={16} decay={2} color="#FBBF24" />
      <pointLight position={[4.5, 4.5, -7.8]} intensity={sky.id === "night" ? 11 : 6} distance={16} decay={2} color="#FBBF24" />

      {/* Cracked Asphalt Street Alley with subtle dusk sheen */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -10]} receiveShadow>
        <planeGeometry args={[14, 56]} />
        <meshStandardMaterial color={asphaltTex ? "#FFFFFF" : "#2E333B"} map={asphaltTex} metalness={0.14} roughness={0.78} />
      </mesh>
      {/* Grounded Ambient Occlusion Contact Shadows beneath hero launchpad (skipped on Low) */}
      {graphicsPreset !== "low" && (
        <ContactShadows
          position={[0, 0.05, -0.3]}
          opacity={0.48}
          scale={11}
          blur={1.8}
          far={4}
          resolution={graphicsPreset === "ultra" ? 512 : 256}
          color="#090D14"
        />
      )}
      {/* Textured Meadow Grass Ground Plane + Instanced 3D Grass Tufts + Concrete Curb */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -10]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial
          color={meadowTex ? "#FFFFFF" : "#4A7334"}
          map={meadowTex}
          bumpMap={terrainBump}
          bumpScale={0.14}
          roughness={0.94}
        />
      </mesh>
      <mesh position={[0, 0.04, 18.0]} receiveShadow>
        <boxGeometry args={[14.3, 0.12, 0.28]} />
        <meshStandardMaterial color="#68727E" roughness={0.86} />
      </mesh>
      {/* Raised Concrete Sidewalks along both brick warehouse walls */}
      <mesh position={[-4.55, 0.075, -12]} receiveShadow>
        <boxGeometry args={[0.85, 0.15, 34]} />
        <meshStandardMaterial color="#7C8591" roughness={0.88} />
      </mesh>
      <mesh position={[4.55, 0.075, -12]} receiveShadow>
        <boxGeometry args={[0.85, 0.15, 34]} />
        <meshStandardMaterial color="#7C8591" roughness={0.88} />
      </mesh>
      {/* Dashed Amber Tactical Road Center Markings */}
      {[-22, -18, -14, -10, -6, 6, 10, 14].map((rz) => (
        <mesh key={`road-dash-${rz}`} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, rz]}>
          <planeGeometry args={[0.22, 1.85]} />
          <meshBasicMaterial color="#F2A900" transparent opacity={0.68} />
        </mesh>
      ))}
      {/* Glowing Courtyard Bollard Lights leading toward Rear Meadow & Home */}
      {[[-2.6, 14.5], [2.6, 14.5], [-2.6, 17.6], [2.6, 17.6]].map(([bx, bz], i) => (
        <group key={`bollard-${i}`} position={[bx, 0, bz]}>
          <mesh position={[0, 0.36, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.09, 0.72, 10]} />
            <meshStandardMaterial color="#1E293B" metalness={0.55} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.72, 0]}>
            <cylinderGeometry args={[0.065, 0.065, 0.12, 10]} />
            <meshBasicMaterial color="#FDE047" />
          </mesh>
        </group>
      ))}
      {/* Distant Smooth Horizon Mountain Ridges */}
      {[[-46, -54, 34, 18], [0, -64, 42, 22], [48, -52, 36, 19], [-52, 46, 36, 17], [0, 62, 44, 21], [50, 48, 38, 18]].map(([hx, hz, rad, h], i) => (
        <mesh key={`ridge-${i}`} position={[hx, -1.2, hz]} scale={[rad, h, rad * 0.75]}>
          <sphereGeometry args={[1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial
            color={sky.id === "night" ? "#101B2E" : sky.id === "evening" ? "#4B4A58" : "#5B7664"}
            roughness={0.98}
          />
        </mesh>
      ))}
      <LobbyGrassField />

      {/* Left Brick Garage Row with Concrete Parapet & Blue Doors */}
      <group position={[-6.0, 0, -12]}>
        <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 3.8, 34]} />
          <meshStandardMaterial color="#FFFFFF" map={brickTex} roughness={0.86} />
        </mesh>
        <mesh position={[0, 3.9, 0]}>
          <boxGeometry args={[2.4, 0.22, 34.2]} />
          <meshStandardMaterial color="#6D7A8A" roughness={0.75} />
        </mesh>
        {[-10, -2, 6].map((dz, i) => (
          <mesh key={i} position={[1.14, 1.35, dz]} castShadow>
            <boxGeometry args={[0.1, 2.5, 3.8]} />
            <meshStandardMaterial color="#FFFFFF" map={blueDoorTex} metalness={0.4} roughness={0.5} />
          </mesh>
        ))}
      </group>

      {/* Right Brick Warehouse Row with Concrete Parapet & Blue Doors */}
      <group position={[6.0, 0, -12]}>
        <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 3.8, 34]} />
          <meshStandardMaterial color="#FFFFFF" map={brickTex} roughness={0.86} />
        </mesh>
        <mesh position={[0, 3.9, 0]}>
          <boxGeometry args={[2.4, 0.22, 34.2]} />
          <meshStandardMaterial color="#6D7A8A" roughness={0.75} />
        </mesh>
        {[-8, 1.5].map((dz, i) => (
          <mesh key={i} position={[-1.14, 1.35, dz]} castShadow>
            <boxGeometry args={[0.1, 2.5, 3.8]} />
            <meshStandardMaterial color="#FFFFFF" map={blueDoorTex} metalness={0.4} roughness={0.5} />
          </mesh>
        ))}
      </group>

      {/* Glowing Gold Circular Hero Launchpad beneath Operator */}
      <group position={[0, 0.02, -0.3]}>
        <mesh receiveShadow>
          <cylinderGeometry args={[2.1, 2.25, 0.04, 36]} />
          <meshStandardMaterial color="#1E2633" metalness={0.55} roughness={0.42} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.028, 0]}>
          <ringGeometry args={[1.65, 1.82, 36]} />
          <meshStandardMaterial color="#F2A900" emissive="#D97706" emissiveIntensity={1.25} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <ringGeometry args={[1.1, 1.18, 36]} />
          <meshStandardMaterial color="#F2A900" emissive="#D97706" emissiveIntensity={0.85} />
        </mesh>
      </group>

      {/* Right-Side AI ARENA Wall Sign + Left Watchtower Red 'A' Banner (on clean brick bays) */}
      <mesh position={[4.85, 2.35, -3.8]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[5.0, 2.3]} />
        <meshStandardMaterial map={billboardTex} emissive="#EF4444" emissiveMap={billboardTex} emissiveIntensity={0.42} roughness={0.28} />
      </mesh>
      <pointLight position={[3.9, 2.6, -3.8]} intensity={graphicsPreset === "low" ? 0 : 4.5} distance={7.5} decay={2} color="#F87171" />
      <mesh position={[-4.82, 2.55, -2.5]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.45, 2.7]} />
        <meshStandardMaterial map={bannerTex} side={2} roughness={0.6} />
      </mesh>

      {/* Distant Airship / Dropship Silhouette High in Golden-Hour Sky */}
      <group position={[6.5, 9.2, -32]} rotation={[0, -0.45, 0.05]} scale={0.7}>
        <mesh>
          <boxGeometry args={[2.6, 1.1, 6.2]} />
          <meshStandardMaterial color="#3B495C" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, -0.4]}>
          <boxGeometry args={[7.8, 0.25, 2.2]} />
          <meshStandardMaterial color="#4B5B70" metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[-2.8, -0.1, -1.8]}>
          <sphereGeometry args={[0.35, 8, 8]} />
          <meshStandardMaterial color="#7DD3FC" emissive="#0EA5E9" emissiveIntensity={1.8} />
        </mesh>
        <mesh position={[2.8, -0.1, -1.8]}>
          <sphereGeometry args={[0.35, 8, 8]} />
          <meshStandardMaterial color="#7DD3FC" emissive="#0EA5E9" emissiveIntensity={1.8} />
        </mesh>
      </group>

      {/* Parked Tactical SUV & Sector Patrol Vehicles */}
      <ShooterAssetProp name="q-cars-suv" position={[2.8, 0, -8.5]} rotation={[0, -0.45, 0]} fitSize={4.25} />
      <ShooterAssetProp name="q-cars-cop" position={[-3.2, 0, -14.8]} rotation={[0, 0.35, 0]} fitSize={3.9} />
      <ShooterAssetProp name="q-cars-taxi" position={[4.1, 0, -19.5]} rotation={[0, -0.7, 0]} fitSize={3.95} />

      {/* Courtyard Street Lamps, Containers & Interior Command Desk Corner */}
      <ShooterAssetProp name="q-street-streetlight-single" position={[-4.5, 0, -7.8]} fitSize={5.0} />
      <ShooterAssetProp name="q-street-streetlight-single" position={[4.5, 0, -7.8]} fitSize={5.0} />
      <ShooterAssetProp name="q-street-sign-stop" position={[4.4, 0, -12.0]} rotation={[0, -0.4, 0]} fitSize={2.3} />
      <ShooterAssetProp name="k-watercraft-cargo-container-a" position={[-3.4, 0, -21.5]} rotation={[0, 0.15, 0]} fitSize={5.4} tintHex="#2E5468" />
      <group position={[-4.2, 0, -0.8]}>
        <ShooterAssetProp name="k-furniture-desk" position={[0, 0, 0]} rotation={[0, Math.PI / 2, 0]} fitSize={1.6} />
        <ShooterAssetProp name="k-furniture-chairdesk" position={[0.85, 0, 0]} rotation={[0, -Math.PI / 2, 0]} fitSize={1.0} />
        <ShooterAssetProp name="k-furniture-computerscreen" position={[0, 0.84, -0.2]} rotation={[0, Math.PI / 2, 0]} fitSize={0.58} />
        <ShooterAssetProp name="k-furniture-radio" position={[0, 0.84, 0.42]} rotation={[0, Math.PI / 2, 0]} fitSize={0.38} />
      </group>

      {/* Distant Outpost Compound, City Buildings & Low-Poly Trees */}
      <group position={[-6.5, 0, -24]}>
        <ModKitProp name="SM_Wall_Window_4m" position={[0, 0, 0]} />
        <ModKitProp name="SM_Wall_Arch_4m" position={[4, 0, 0]} />
        <ModKitProp name="SM_Wall_Reinforced_4m" position={[8, 0, 0]} />
        <ModKitProp name="SM_Wall_Doorway_4m" position={[4, 3, 0]} />
        <ModKitProp name="SM_Wall_Window_4m" position={[0, 3, 0]} />
        <ModKitProp name="SM_Wall_Window_4m" position={[8, 3, 0]} />
        <ModKitProp name="SM_Roof_Pitched_4m" position={[0, 6, 0]} tintHex="#475569" />
        <ModKitProp name="SM_Roof_Pitched_4m" position={[4, 6, 0]} tintHex="#475569" />
        <ModKitProp name="SM_Roof_Pitched_4m" position={[8, 6, 0]} tintHex="#475569" />
        <ModKitProp name="SM_Roof_Ridge_4m" position={[0, 7.45, -2]} />
        <ModKitProp name="SM_Roof_Ridge_4m" position={[4, 7.45, -2]} />
        <ModKitProp name="SM_Roof_Ridge_4m" position={[8, 7.45, -2]} />
        <ModKitProp name="SM_Support_Column_3m" position={[0, 0, 0.2]} />
        <ModKitProp name="SM_Support_Column_3m" position={[12, 0, 0.2]} />
        <ModKitProp name="SM_Sign_Wall" position={[6, 2.2, 0.08]} tintHex="#D99B26" />
      </group>
      <ShooterAssetProp name="k-city-industrial-building-a" position={[-15.5, 0, -28]} rotation={[0, 0.25, 0]} fitSize={10.5} tintHex="#6E7B8B" />
      <ShooterAssetProp name="k-city-commercial-building-a" position={[14.5, 0, -30]} rotation={[0, -0.3, 0]} fitSize={11.5} tintHex="#7B6B5A" />
      <ShooterAssetProp name="k-city-commercial-building-e" position={[2.5, 0, -38]} fitSize={12.0} tintHex="#5B6777" />
      {[[-10, -24], [-8, -16], [9, -22], [11, -14], [4, -30], [-6, -34], [-9, 25], [10.5, 24]].map(([tx, tz], i) => (
        <ShooterAssetProp
          key={i}
          name={i % 3 === 0 ? "q-nature150-birchtree-1" : i % 2 === 0 ? "q-nature150-pinetree-2" : "q-nature150-pinetree-1"}
          position={[tx, 0, tz]}
          rotation={[0, i * 1.1, 0]}
          fitSize={8.4 + (i % 3) * 1.0}
        />
      ))}

      {/* Player's Own Custom-Built 3D House in the Rear Grass Meadow */}
      {houseState && (
        <HouseModel3D houseState={houseState} position={[0, -0.02, 26.8]} rotation={[0, Math.PI, 0]} scale={0.95} />
      )}

      {/* ModKit Industrial Outpost Props & Cover in Lobby Hangar Courtyard */}
      <ModKitProp name="SM_Crate_Stack" position={[-4.1, 0, -2.5]} rotation={[0, Math.PI / 2, 0]} />
      <ModKitProp name="SM_Barrel" position={[-4.35, 0, -4.1]} tintHex="#7C3F23" />
      <ModKitProp name="SM_Barrel_Dented" position={[-4.25, 0, -4.9]} tintHex="#3B4656" />
      <ModKitProp name="SM_Pallet" position={[-4.15, 0, 0.4]} rotation={[0, 0.25, 0]} />
      <ModKitProp name="SM_Crate_Small" position={[-4.15, 0.12, 0.4]} rotation={[0, -0.3, 0]} tintHex="#4A5842" />
      <ModKitProp name="SM_Crate_Large" position={[4.15, 0, 1.6]} rotation={[0, -0.2, 0]} tintHex="#4B5563" />
      <ModKitProp name="SM_Barrel_Open" position={[4.3, 0, 0.35]} tintHex="#7F1D1D" />
      <ModKitProp name="SM_Rubble_Pile" position={[4.2, 0, -5.8]} />
      <ModKitProp name="SM_Debris_Scatter" position={[-3.4, 0.01, -6.5]} />
      <ModKitProp name="SM_Floor_Hatch" position={[-2.2, 0.04, -4.5]} />
      <ModKitProp name="SM_Support_Column_3m" position={[-4.75, 0, -6.2]} />
      <ModKitProp name="SM_Support_Column_3m" position={[4.75, 0, -7.2]} />
      <ModKitProp name="SM_Vent_Wall" position={[-4.88, 2.35, -6.2]} rotation={[0, Math.PI / 2, 0]} />
      <ModKitProp name="SM_Sign_Wall" position={[-4.88, 2.25, 1.4]} rotation={[0, Math.PI / 2, 0]} tintHex="#D99B26" />
      <ModKitProp name="SM_Pipe_2m" position={[-4.82, 3.1, -6.2]} rotation={[0, Math.PI / 2, 0]} />
      <ModKitProp name="SM_Vent_Wall" position={[4.88, 2.35, -13.5]} rotation={[0, -Math.PI / 2, 0]} />
      <ModKitProp name="SM_Sign_Wall" position={[4.88, 2.25, -15.2]} rotation={[0, -Math.PI / 2, 0]} tintHex="#D99B26" />

      {/* Single Active Hero Operator — User-Controlled (WASD/Arrows) + Autonomous Patrol & Gun Check */}
      <LobbyPatrolOperator
        route={HERO_PATROL_ROUTE}
        initialPhaseTime={1.6}
        walkSpeed={1.05}
        interactive={true}
        activeMenu={activeMenu}
        keysRef={keysRef}
        triggerRef={triggerRef}
        sprintToggleRef={sprintToggleRef}
        lobbyTouchRef={lobbyTouchRef}
        orbitRef={orbitRef}
        archetype={loadout.characterArchetype}
        skinTone={loadout.skinTone}
        hairStyle={loadout.hairStyle}
        trouserColor={loadout.trouserColor}
        expression={loadout.lobbyExpression}
        avatarTop={loadout.avatarTop}
        outfitHex={outfit.primaryHex}
        accentHex={outfit.accentHex}
        weaponId={loadout.primaryWeaponId}
        scopeId={loadout.scopeId}
      />
    </>
  );
}

export const LobbyScene3D = memo(function LobbyScene3D({
  loadout,
  houseState = null,
  timeOfDay = "evening",
  activeMenu = null,
  graphicsPreset = "high",
  controlsEnabled = true,
  lobbyActionsRef = null,
}) {
  const dpr = graphicsPreset === "low" ? 0.85 : graphicsPreset === "ultra" ? [1, 1.5] : 1;
  const shadowMode = graphicsPreset === "low" ? false : graphicsPreset === "ultra" ? "soft" : "percentage";
  const keysRef = useRef({});
  const triggerRef = useRef(null);
  const sprintToggleRef = useRef(false);
  const lobbyTouchRef = useRef({ fwd: 0, strafe: 0, crouch: false });
  const orbitRef = useRef(null);

  useEffect(() => {
    if (!lobbyActionsRef) return;
    lobbyActionsRef.current = {
      setTouchMove: (strafe, fwd) => {
        lobbyTouchRef.current.strafe = THREE.MathUtils.clamp(strafe || 0, -1, 1);
        lobbyTouchRef.current.fwd = THREE.MathUtils.clamp(fwd || 0, -1, 1);
      },
      toggleRun: () => {
        sprintToggleRef.current = !sprintToggleRef.current;
        return sprintToggleRef.current;
      },
      jump: () => {
        triggerRef.current = "jump";
      },
      toggleCrouch: () => {
        lobbyTouchRef.current.crouch = !lobbyTouchRef.current.crouch;
        return lobbyTouchRef.current.crouch;
      },
      inspectGun: () => {
        triggerRef.current = "inspect";
      },
    };
  }, [lobbyActionsRef]);

  useEffect(() => {
    if (!controlsEnabled) {
      keysRef.current = {};
      triggerRef.current = null;
      return undefined;
    }

    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code.startsWith("Arrow")) e.preventDefault();
      if (e.code === "KeyG" || e.code === "KeyE") triggerRef.current = "inspect";
      if (e.code === "KeyR") triggerRef.current = "reload";
      if (e.code === "KeyP" && !e.repeat) triggerRef.current = "punch";
      if (e.code === "KeyK" && !e.repeat) triggerRef.current = "kick";
      if (e.code === "Space" && tag !== "BUTTON" && !e.repeat) {
        e.preventDefault();
        triggerRef.current = "jump";
      }
      if (e.code === "KeyZ" && !e.repeat) sprintToggleRef.current = !sprintToggleRef.current;
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e) => {
      keysRef.current[e.code] = false;
    };
    const onBlur = () => {
      keysRef.current = {};
      triggerRef.current = null;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [controlsEnabled]);

  return (
    <div className="fixed inset-0">
      <Canvas
        shadows={shadowMode}
        dpr={dpr}
        gl={{
          antialias: graphicsPreset !== "low",
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.16,
        }}
      >
        <PerspectiveCamera makeDefault position={[0.0, 1.38, 4.7]} fov={44} />
        <Suspense fallback={null}>
          <AlleyLandingStage
            loadout={loadout}
            houseState={houseState}
            timeOfDay={timeOfDay}
            graphicsPreset={graphicsPreset}
            activeMenu={activeMenu}
            keysRef={keysRef}
            triggerRef={triggerRef}
            sprintToggleRef={sprintToggleRef}
            lobbyTouchRef={lobbyTouchRef}
            orbitRef={orbitRef}
          />
        </Suspense>
        <OrbitControls
          ref={orbitRef}
          enablePan={false}
          enableZoom={true}
          enableDamping={true}
          dampingFactor={0.07}
          minDistance={2.5}
          maxDistance={12.5}
          minPolarAngle={Math.PI * 0.22}
          maxPolarAngle={Math.PI * 0.52}
          target={[0.0, 0.94, -0.3]}
        />
      </Canvas>
    </div>
  );
});
