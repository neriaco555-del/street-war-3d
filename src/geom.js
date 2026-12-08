import * as THREE from 'three';

// Merge a list of geometries (with optional transforms) into one non-indexed
// BufferGeometry, so a whole car body costs a single draw call.
export function merge(parts) {
  const prepared = [];
  let total = 0;
  for (const part of parts) {
    if (!part) continue;
    const geo = part.geo || part;
    const matrix = part.matrix;
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    prepared.push(g);
    total += g.attributes.position.count;
  }
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let o = 0;
  for (const g of prepared) {
    const p = g.attributes.position;
    pos.set(p.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Matrix4();
  const e = new THREE.Euler(rx, ry, rz);
  m.makeRotationFromEuler(e);
  m.setPosition(x, y, z);
  return m;
};

// A box whose top face is smaller (and optionally offset), which is how most
// car body volumes are shaped.
export function tapered(wb, h, db, wt, dt, shiftZ = 0, shiftX = 0, shiftY = 0) {
  const g = new THREE.BoxGeometry(wb, h, db).toNonIndexed();
  const p = g.attributes.position;
  const sx = wt / wb, sz = dt / db;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) * sx + shiftX);
      p.setZ(i, p.getZ(i) * sz + shiftZ);
      p.setY(i, p.getY(i) + shiftY);
    }
  }
  g.computeVertexNormals();
  return g;
}

export function cylY(r, h, seg = 14) {
  return new THREE.CylinderGeometry(r, r, h, seg);
}

export function cylZ(r, h, seg = 14) {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  g.rotateX(Math.PI / 2);
  return g;
}

export function cylX(r, h, seg = 14) {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  g.rotateZ(Math.PI / 2);
  return g;
}

export function plane(w, h) {
  return new THREE.PlaneGeometry(w, h);
}
