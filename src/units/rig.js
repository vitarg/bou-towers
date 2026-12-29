import * as THREE from 'three';
import {model} from '../models.js';

export const tau = Math.PI * 2;
export const up = new THREE.Vector3(0, 1, 0);
export const unitMaterials = Array.from({length: 7}, (_, i) =>
  new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.88,
    // Keep the red and turquoise wool legible during a hit, even at night.
    emissive: 0xff8545, emissiveIntensity: i * .046}));

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
}

export function part(parent, key, position, asset = key) {
  const mesh = new THREE.Mesh(model(asset), unitMaterials[0]);
  mesh.name = key;
  mesh.position.set(...position);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Two-link inverse kinematics lets feet stay on the ground through the stance.
export function stride(upper, lower, a, b, down, forward, sign) {
  const cos = THREE.MathUtils.clamp((down*down + forward*forward - a*a - b*b)/(2*a*b), -1, 1);
  const angle = sign * Math.acos(cos);
  upper.rotation.x = -Math.atan2(forward, down) - Math.atan2(b*Math.sin(angle), a + b*cos);
  lower.rotation.x = angle;
}
