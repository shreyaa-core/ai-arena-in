import * as THREE from "three";

export function buildGrassClumpGeometry() {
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
