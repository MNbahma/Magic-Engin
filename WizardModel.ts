import * as THREE from 'three';

/** Temporary wizard built from primitives; faces +Z, origin at the feet. */
export function createWizard() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const add = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z = 0, glow = 0) => {
    const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    body.add(mesh);
  };
  add(new THREE.ConeGeometry(0.48, 1.3, 12), 0xb8455f, 0, 0.65);
  add(new THREE.SphereGeometry(0.24, 16, 12), 0xe8c39e, 0, 1.34);
  add(new THREE.ConeGeometry(0.34, 0.65, 12), 0x3d2a63, 0, 1.78);
  add(new THREE.CylinderGeometry(0.045, 0.045, 1.6), 0x8a6440, 0.5, 0.85, 0.15);
  add(new THREE.SphereGeometry(0.13, 16, 12), 0xffb547, 0.5, 1.72, 0.15, 2);

  const light = new THREE.PointLight(0xffb547, 8, 7);
  light.position.set(0.5, 1.75, 0.15);
  body.add(light);
  return root;
}
