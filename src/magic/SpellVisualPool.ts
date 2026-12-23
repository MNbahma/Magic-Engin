import * as THREE from 'three';

export type SpellOrb = THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;

function makeMaterial(color: number, opacity: number) {
  return new THREE.MeshBasicMaterial({
    color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

/** Owns pooled transient orb meshes and their shared geometry/material lifecycle. */
export class SpellVisualPool {
  private readonly sphere = new THREE.SphereGeometry(1, 16, 12);
  private readonly free: SpellOrb[] = [];
  private disposed = false;

  constructor(private readonly parent: THREE.Group) {}

  take(color: number, opacity: number): SpellOrb {
    if (this.disposed) throw new Error('SpellVisualPool has been disposed');
    const mesh = this.free.pop() ?? new THREE.Mesh(this.sphere, makeMaterial(color, opacity));
    mesh.material.color.set(color);
    mesh.material.opacity = opacity;
    mesh.visible = true;
    this.parent.add(mesh);
    return mesh;
  }

  drop(mesh: SpellOrb) {
    this.parent.remove(mesh);
    if (this.disposed) {
      mesh.material.dispose();
      return;
    }
    if (this.free.length < 64) this.free.push(mesh);
    else mesh.material.dispose();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const mesh of this.free.splice(0)) mesh.material.dispose();
    this.sphere.dispose();
  }
}
