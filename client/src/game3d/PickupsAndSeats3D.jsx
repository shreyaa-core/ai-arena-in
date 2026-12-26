import { memo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BENCH_SEAT_Y } from "./seats.js";
import { getWoodPlankTexture } from "./textures3d.js";

// Each prop is merged into one or two meshes and shared, so many copies stay cheap to draw

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

function part(geometry, position, { rotX = 0, color = null } = {}) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  geo.applyMatrix4(
    _m.compose(new THREE.Vector3(...position), _q.setFromEuler(_e.set(rotX, 0, 0)), new THREE.Vector3(1, 1, 1)),
  );
  if (color) {
    const c = new THREE.Color(color);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  return geo;
}

const box = (size, position, options) => part(new THREE.BoxGeometry(...size), position, options);

const cache = {};
const once = (key, build) => (cache[key] ||= build());

const kitGeometry = () =>
  once("kit", () => {
    const red = { color: "#DC2626" };
    return mergeGeometries([
      part(new RoundedBoxGeometry(0.66, 0.46, 0.27, 2, 0.05), [0, 0, 0], { color: "#F8FAFC" }),
      box([0.672, 0.022, 0.282], [0, 0, 0], { color: "#94A3B8" }),
      ...[0.14, -0.14].flatMap((z) => [box([0.26, 0.085, 0.03], [0, 0, z], red), box([0.085, 0.26, 0.03], [0, 0, z], red)]),
      part(new THREE.TorusGeometry(0.1, 0.022, 6, 14, Math.PI), [0, 0.23, 0], { color: "#B91C1C" }),
    ]);
  });
const kitMaterial = () =>
  once("kitMat", () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: "#FFFFFF", emissiveIntensity: 0.06 }));
const ringGeometry = () => once("ring", () => new THREE.TorusGeometry(0.55, 0.035, 6, 32).rotateX(-Math.PI / 2));
const ringMaterial = () =>
  once("ringMat", () => new THREE.MeshStandardMaterial({ color: "#4ADE80", emissive: "#22C55E", emissiveIntensity: 1.4 }));

/** White first-aid case with a red cross, floating over a green ring so it reads from afar. */
export const HealthKit3D = memo(function HealthKit3D() {
  const caseRef = useRef(null);
  useFrame(({ clock }) => {
    if (!caseRef.current) return;
    caseRef.current.rotation.y = clock.elapsedTime * 1.2;
    caseRef.current.position.y = 0.62 + Math.sin(clock.elapsedTime * 2.2) * 0.06;
  });
  return (
    <group dispose={null}>
      <mesh ref={caseRef} position={[0, 0.62, 0]} geometry={kitGeometry()} material={kitMaterial()} castShadow />
      <mesh position={[0, 0.04, 0]} geometry={ringGeometry()} material={ringMaterial()} />
    </group>
  );
});

const benchWoodGeometry = () =>
  once("benchWood", () =>
    mergeGeometries([
      ...[-0.15, 0, 0.15].map((z) => box([1.9, 0.05, 0.13], [0, BENCH_SEAT_Y - 0.025, z])),
      ...[0.66, 0.84].map((y) => box([1.9, 0.13, 0.045], [0, y, -0.28 - (y - 0.66) * 0.25], { rotX: -0.22 })),
    ]),
  );
const benchIronGeometry = () =>
  once("benchIron", () =>
    mergeGeometries(
      [-0.82, 0.82].flatMap((x) => [
        box([0.06, 0.42, 0.06], [x, 0.21, 0.17]),
        box([0.06, 0.42, 0.06], [x, 0.21, -0.22]),
        box([0.055, 0.05, 0.46], [x, 0.4, -0.02]),
        box([0.05, 0.56, 0.04], [x, 0.67, -0.32], { rotX: -0.22 }),
        box([0.055, 0.045, 0.48], [x, 0.66, -0.05]),
        box([0.045, 0.24, 0.045], [x, 0.54, 0.17]),
      ]),
    ),
  );
const benchWoodMaterial = () =>
  once("benchWoodMat", () => {
    const map = getWoodPlankTexture(1, 1);
    return new THREE.MeshStandardMaterial({ color: map ? "#E0A867" : "#9A6234", map, roughness: 0.72 });
  });
const benchIronMaterial = () =>
  once("benchIronMat", () => new THREE.MeshStandardMaterial({ color: "#2B333D", metalness: 0.6, roughness: 0.42 }));

/** Two-person park bench: timber slats on iron legs. Front faces +z. */
export const ParkBench3D = memo(function ParkBench3D({ position = [0, 0, 0], rotation = [0, 0, 0] }) {
  return (
    <group position={position} rotation={rotation} dispose={null}>
      <mesh geometry={benchWoodGeometry()} material={benchWoodMaterial()} castShadow receiveShadow />
      <mesh geometry={benchIronGeometry()} material={benchIronMaterial()} castShadow />
    </group>
  );
});
