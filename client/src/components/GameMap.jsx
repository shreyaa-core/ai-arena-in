import React, { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CITY, CITY_TASKS } from "../game3d/city.js";
import { getCityGeometry } from "../game3d/cityGeometry.js";
import {
  facadeTexture, glassTexture, grassTexture, pavementTexture, roadTexture, shopTexture, streetSignSheet, yardTexture,
} from "../game3d/cityTextures.js";
import { LushTrees, TREE_SPECIES } from "../game3d/LushTrees.jsx";
import { ModKitProp } from "../game3d/ModKitAssets.jsx";
import { ParkBench3D } from "../game3d/PickupsAndSeats3D.jsx";
import { ChunkStreamer } from "../game3d/streaming/chunkStreamer.js";

const NEAR_TREES = 90;
const TREE_STEP = 24;
const _camLookDir = new THREE.Vector3();

function painted(geometry, color, x = 0, y = 0, z = 0, rot = null) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute("uv");
  return g;
}
const box = (w, h, d, color, x, y, z, rot) => painted(new THREE.BoxGeometry(w, h, d), color, x, y, z, rot);
const tube = (r0, r1, h, seg, color, x, y, z, rot) => painted(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z, rot);

/** One draw call for many copies. `items`: [{ x, z, y?, rotY?, sx?, sy?, sz?, color? }] */
const Instances = memo(function Instances({ geometry, items, castShadow = true, material = null }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y || 0, it.z);
      dummy.rotation.set(0, it.rotY || 0, 0);
      dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
      if (it.color) ref.current.setColorAt(i, color.set(it.color));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, items.length]} castShadow={castShadow} receiveShadow>
      {material || <meshStandardMaterial vertexColors roughness={0.6} metalness={0.15} />}
    </instancedMesh>
  );
});

/* ---------- ground: painted in order without depth, so far streets never flicker ---------- */
const Ground = memo(function Ground({ ground }) {
  const layers = [
    ["grass", ground.grass, grassTexture(), "#B9C2A8"],
    ["pitch", ground.pitch, grassTexture(), "#C4CCB4"],
    ["pavement", ground.pavement, pavementTexture(), "#8F877B"],
    ["kerb", ground.kerb, null, "#8E8A80"],
    ["road", ground.road, roadTexture(), "#77797F"],
    ["lines", ground.lines, null, "#F5F1E4"],
  ].filter(([, geometry]) => geometry);
  const yard = useMemo(() => {
    const g = new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 750, uv.getY(i) * 750);
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={yard} receiveShadow renderOrder={-20}>
        <meshLambertMaterial map={yardTexture()} color="#857B6B" depthWrite={false} />
      </mesh>
      {layers.map(([key, geometry, map, color], i) => (
        <mesh key={key} geometry={geometry} receiveShadow renderOrder={-19 + i} dispose={null}>
          <meshLambertMaterial map={map} color={color} vertexColors depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
});

const Buildings = memo(function Buildings({ chunks, focusRef }) {
  const materials = useMemo(
    () => ({
      facade: new THREE.MeshLambertMaterial({ map: facadeTexture(), vertexColors: true }),
      glass: new THREE.MeshStandardMaterial({ map: glassTexture(), vertexColors: true, roughness: 0.25, metalness: 0.35 }),
      shop: new THREE.MeshLambertMaterial({ map: shopTexture(), vertexColors: true }),
      roof: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    }),
    [],
  );

  const streamer = useMemo(
    () =>
      new ChunkStreamer({
        chunks,
        chunkSize: 280,
        loadRadius: 720,
        unloadRadius: 920,
        maxLoadsPerFrame: 3,
      }),
    [chunks],
  );

  const [activeChunks, setActiveChunks] = useState(() => {
    const pos = focusRef?.current || { x: 0, z: 0 };
    return streamer.prime(pos.x, pos.z).activeChunks;
  });

  useLayoutEffect(() => {
    const pos = focusRef?.current || { x: 0, z: 0 };
    setActiveChunks(streamer.prime(pos.x, pos.z).activeChunks);
  }, [streamer, focusRef]);

  useFrame(({ camera }) => {
    const pos = focusRef?.current;
    if (!pos) return;
    const dir = camera.getWorldDirection(_camLookDir);
    const res = streamer.update(pos.x, pos.z, { forwardX: dir.x, forwardZ: dir.z });
    if (res.changed) {
      setActiveChunks(res.activeChunks);
    }
  });

  return (
    <group dispose={null}>
      {activeChunks.flatMap((c) =>
        Object.keys(materials)
          .filter((part) => c[part])
          .map((part) => (
            <mesh key={`${c.key}:${part}`} geometry={c[part]} material={materials[part]} castShadow receiveShadow />
          )),
      )}
    </group>
  );
});

/* ---------- trees: leafy ones around the player, simple crowns in the distance ---------- */
const CROWN_TONES = { 0: "#5F8F3A", 1: "#93A945", 2: "#8A7A33", 3: "#6E9A40" };
const farTreeGeometry = () => {
  const crown = new THREE.IcosahedronGeometry(0.34, 1).scale(1.1, 0.85, 1.1);
  return mergeGeometries([tube(0.025, 0.045, 0.5, 5, "#7A5F48", 0, 0.25, 0), painted(crown, "#FFFFFF", 0, 0.68, 0)]);
};

const Trees = memo(function Trees({ trees, focusRef, castShadow }) {
  const farRef = useRef(null);
  const centre = useRef(null);
  const [near, setNear] = useState([]);
  const geometry = useMemo(farTreeGeometry, []);

  const place = (x, z) => {
    centre.current = { x, z };
    const order = trees
      .map((t, i) => [Math.hypot(t.x - x, t.z - z), i])
      .sort((a, b) => a[0] - b[0])
      .slice(0, NEAR_TREES)
      .map(([, i]) => i);
    const close = new Set(order);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    trees.forEach((t, i) => {
      const s = close.has(i) ? 0 : t.height;
      farRef.current.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(s, s, s)));
    });
    farRef.current.instanceMatrix.needsUpdate = true;
    // Fixed order keeps each tree's own shape while the player walks past it
    setNear(order.sort((a, b) => a - b).map((i) => ({ ...trees[i], species: TREE_SPECIES[trees[i].s] })));
  };

  useLayoutEffect(() => {
    const c = new THREE.Color();
    trees.forEach((t, i) => farRef.current.setColorAt(i, c.set(CROWN_TONES[t.s])));
    place(focusRef.current.x, focusRef.current.z);
    farRef.current.computeBoundingSphere();
    farRef.current.frustumCulled = false;
  }, [trees]);

  useFrame(() => {
    const { x, z } = focusRef.current;
    if (Math.hypot(x - centre.current.x, z - centre.current.z) > TREE_STEP) place(x, z);
  });

  return (
    <>
      <instancedMesh ref={farRef} args={[geometry, undefined, trees.length]}>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <LushTrees items={near} castShadow={castShadow} variants={1} />
    </>
  );
});

/* ---------- street furniture ---------- */
const lampGeometry = () =>
  mergeGeometries([
    tube(0.13, 0.17, 0.5, 8, "#1F3A34", 0, 0.25, 0),
    tube(0.055, 0.08, 5.6, 8, "#27453E", 0, 3.1, 0),
    box(0.07, 0.07, 1.7, "#27453E", 0, 5.85, 0.8),
    box(0.26, 0.12, 0.6, "#2B4A43", 0, 5.86, 1.6),
    box(0.2, 0.04, 0.5, "#FFF3C4", 0, 5.78, 1.6),
  ]);

const TYRE = "#17181A";
const GLASS = "#33424E";
/** The city's round-shouldered yellow taxi; white parts take each car's own colour. */
const carGeometry = () => {
  const lower = new THREE.Shape();
  lower.moveTo(-2.12, 0.34);
  lower.lineTo(2.12, 0.34);
  lower.quadraticCurveTo(2.26, 0.62, 2.1, 0.86);
  lower.quadraticCurveTo(1.6, 1.0, 1.05, 0.98);
  lower.lineTo(-1.35, 0.98);
  lower.quadraticCurveTo(-2.0, 0.96, -2.14, 0.7);
  const cabin = new THREE.Shape();
  cabin.moveTo(-1.35, 0.95);
  cabin.quadraticCurveTo(-1.15, 1.48, -0.6, 1.52);
  cabin.lineTo(0.35, 1.52);
  cabin.quadraticCurveTo(0.75, 1.46, 1.05, 0.95);
  const slab = (shape, width, color) =>
    painted(
      new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.07, bevelSegments: 2, curveSegments: 6 })
        .translate(0, 0, -width / 2)
        .rotateY(-Math.PI / 2),
      color,
    );
  const wheels = [-1.35, 1.3].flatMap((z) =>
    [-0.72, 0.72].flatMap((x) => [
      tube(0.33, 0.33, 0.2, 14, TYRE, x, 0.33, z, [0, 0, Math.PI / 2]),
      tube(0.17, 0.17, 0.22, 10, "#C9CDD2", x, 0.33, z, [0, 0, Math.PI / 2]),
    ]),
  );
  return mergeGeometries([
    slab(lower, 1.5, "#FFFFFF"),
    slab(cabin, 1.2, "#FFFFFF"),
    box(1.36, 0.32, 1.0, GLASS, 0, 1.24, -0.14),
    box(1.12, 0.36, 0.05, GLASS, 0, 1.22, 0.86, [-0.56, 0, 0]),
    box(1.12, 0.34, 0.05, GLASS, 0, 1.23, -1.18, [0.5, 0, 0]),
    box(1.665, 0.08, 3.6, "#2C5C9E", 0, 0.72, 0),
    box(1.5, 0.12, 0.1, "#C9CDD2", 0, 0.42, 2.2),
    box(1.5, 0.12, 0.1, "#C9CDD2", 0, 0.42, -2.2),
    box(0.8, 0.2, 0.06, "#5A6068", 0, 0.66, 2.24),
    ...[-0.58, 0.58].flatMap((x) => [
      painted(new THREE.SphereGeometry(0.13, 10, 8), "#FFF6D8", x, 0.72, 2.16),
      box(0.16, 0.14, 0.05, "#C62828", x, 0.7, -2.2),
    ]),
    ...wheels,
  ]);
};

const chairParts = (x, face) => {
  const red = "#C2342B";
  const s = Math.sign(face);
  return [
    box(0.44, 0.05, 0.44, red, x, 0.475, 0),
    box(0.05, 0.46, 0.42, red, x - s * 0.21, 0.74, 0, [0, 0, s * 0.12]),
    ...[-0.18, 0.18].flatMap((dx) => [-0.18, 0.18].map((dz) => box(0.045, 0.46, 0.045, "#A82A22", x + dx, 0.23, dz))),
  ];
};
/** Roadside cha stall: table with kettle and clay cups, tarpaulin roof, two chairs. */
const stallGeometry = () =>
  mergeGeometries([
    box(0.96, 0.06, 0.74, "#8A5A34", 0, 0.8, 0),
    box(0.86, 0.7, 0.62, "#5E3C24", 0, 0.42, 0),
    painted(new THREE.SphereGeometry(0.15, 12, 9), "#AEB4BA", 0.2, 0.97, 0),
    tube(0.03, 0.045, 0.22, 6, "#AEB4BA", 0.38, 1.02, 0, [0, 0, -0.8]),
    ...[-0.32, -0.2, -0.08].map((x) => tube(0.045, 0.032, 0.09, 8, "#B5623A", x, 0.875, 0.2)),
    tube(0.09, 0.09, 0.24, 10, "#D9A441", -0.28, 0.95, -0.18),
    ...[-1.7, 1.7].flatMap((x) => [-0.85, 0.85].map((z) => tube(0.03, 0.035, 2.4, 6, "#B08D57", x, 1.2, z))),
    box(3.7, 0.04, 1.05, "#2563A8", 0, 2.42, 0.5, [0.16, 0, 0]),
    box(3.7, 0.04, 1.05, "#E8E2D0", 0, 2.42, -0.5, [-0.16, 0, 0]),
    ...chairParts(-1.15, 1),
    ...chairParts(1.15, -1),
  ]);

const minarGeometry = () => {
  const stone = "#EFE6D2";
  const shade = "#D8CBB0";
  return mergeGeometries([
    box(8.4, 1.2, 8.4, shade, 0, 0.6, 0),
    box(6.6, 5.2, 6.6, stone, 0, 3.8, 0),
    box(7.2, 0.5, 7.2, shade, 0, 6.6, 0),
    tube(1.75, 2.35, 30, 20, stone, 0, 21.8, 0),
    ...[12, 18, 24, 30].map((y) => tube(2.25 - (y - 7) * 0.02, 2.25 - (y - 7) * 0.02, 0.35, 20, shade, 0, y, 0)),
    tube(2.9, 1.9, 1.1, 20, shade, 0, 37.2, 0),
    tube(1.35, 1.6, 6, 16, stone, 0, 40.7, 0),
    tube(2.2, 1.4, 0.8, 16, shade, 0, 44, 0),
    tube(0.95, 1.1, 1.6, 14, stone, 0, 45.2, 0),
    painted(new THREE.SphereGeometry(1.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), "#C9BFA6", 0, 46, 0),
    tube(0.05, 0.1, 1.6, 6, "#8C7F62", 0, 47.8, 0),
  ]);
};

/** Blue enamel street-name plates, all on one mesh. */
const StreetSigns = memo(function StreetSigns({ signs }) {
  const { plates, sheet, posts } = useMemo(() => {
    const names = streetSignSheet(signs.map((s) => s[3]));
    const parts = [];
    for (const [x, z, rotY, name] of signs) {
      const cell = names.cell(name);
      if (!cell) continue;
      // Readable from the road and from the pavement behind it
      for (const turn of [0, Math.PI]) {
        const g = new THREE.PlaneGeometry(1.9, 0.24).translate(0, 2.55, 0.035).rotateY(rotY + turn).translate(x, 0, z);
        const uv = g.attributes.uv;
        for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) ? cell[2] : cell[0], uv.getY(i) ? cell[3] : cell[1]);
        parts.push(g);
      }
    }
    return {
      plates: mergeGeometries(parts),
      sheet: names.map,
      posts: mergeGeometries([tube(0.035, 0.045, 2.75, 6, "#D5D9DD", 0, 1.37, 0), box(1.96, 0.3, 0.05, "#D5D9DD", 0, 2.55, 0)]),
    };
  }, [signs]);
  const items = useMemo(() => signs.map(([x, z, rotY]) => ({ x, z, rotY })), [signs]);
  return (
    <>
      <Instances geometry={posts} items={items} />
      <mesh geometry={plates}>
        <meshLambertMaterial map={sheet} />
      </mesh>
    </>
  );
});

const Furniture = memo(function Furniture({ city }) {
  const geo = useMemo(
    () => ({
      lamp: lampGeometry(),
      car: carGeometry(),
      stall: stallGeometry(),
      minar: minarGeometry(),
      tank: mergeGeometries([tube(0.7, 0.75, 1.3, 12, "#1D2024", 0, 0.65, 0), tube(0.25, 0.68, 0.25, 12, "#25292E", 0, 1.42, 0)]),
    }),
    [],
  );
  const lamps = useMemo(() => city.lamps.map(([x, z, rotY]) => ({ x, z, rotY })), [city]);
  const cars = useMemo(
    () => CITY.parked.map((c, i) => ({ ...c, color: c.taxi ? "#F2B50F" : ["#E8EAED", "#7D2A2A", "#9FB4C4"][i % 3] })),
    [],
  );
  // Rooftop water tanks on the taller houses near the action
  const tanks = useMemo(
    () =>
      city.buildings
        .filter((b, i) => b.h > 8 && b.h < 26 && i % 2 && Math.hypot(b.p[0], b.p[1]) < 700)
        .map((b) => {
          const n = b.p.length / 2;
          const sum = b.p.reduce((acc, v, i) => ((acc[i % 2] += v / n), acc), [0, 0]);
          return { x: sum[0], y: b.h, z: sum[1] };
        }),
    [city],
  );
  return (
    <>
      <Instances geometry={geo.lamp} items={lamps} />
      <Instances geometry={geo.car} items={cars} />
      <Instances geometry={geo.stall} items={CITY.stalls} />
      <Instances geometry={geo.tank} items={tanks} castShadow={false} />
      <mesh geometry={geo.minar} position={[CITY.minar.x, 0, CITY.minar.z]} castShadow receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
      <StreetSigns signs={city.signs} />
      {CITY.benches.map((b) => (
        <ParkBench3D key={b.id} position={[b.x, 0, b.z]} rotation={[0, b.rotY, 0]} />
      ))}
    </>
  );
});

const Stations = memo(function Stations({ unlockedTaskIds }) {
  return CITY_TASKS.map((task) => {
    const unlocked = unlockedTaskIds.includes(task.id);
    return (
      <group key={task.id} position={task.pos}>
        <ModKitProp
          name={task.taskType === "enter_restricted_building" ? "SM_Floor_Hatch" : "SM_Crate_Large"}
          position={[0, -0.46, 0]}
          tintHex={unlocked ? "#3F4A3C" : task.color}
          emissiveHex={unlocked ? "#22C55E" : task.color}
          emissiveIntensity={unlocked ? 0.35 : 0.14}
        />
        <mesh position={[0, 0.68, 0]}>
          <boxGeometry args={[0.45, 0.22, 0.45]} />
          <meshStandardMaterial
            color={unlocked ? "#4ADE80" : task.color}
            emissive={unlocked ? "#22C55E" : task.color}
            emissiveIntensity={unlocked ? 0.35 : 0.6}
          />
        </mesh>
      </group>
    );
  });
});

/**
 * Esplanade to Park Street, Kolkata, in 3D: every mapped building, street and park.
 * `focusRef` holds the player's { x, z }, which decides where the detailed trees go.
 */
export const GameMap = memo(function GameMap({ city, focusRef, unlockedTaskIds, graphicsPreset }) {
  const { chunks, ground } = useMemo(() => getCityGeometry(city), [city]);
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[3000, 1, 3000]} position={[0, -1, 0]} friction={0} />
      </RigidBody>
      <Ground ground={ground} />
      <Buildings chunks={chunks} focusRef={focusRef} />
      <Furniture city={city} />
      <Trees trees={city.trees} focusRef={focusRef} castShadow={graphicsPreset !== "low"} />
      <Stations unlockedTaskIds={unlockedTaskIds} />
    </group>
  );
});
