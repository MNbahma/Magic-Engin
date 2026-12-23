import * as THREE from 'three';
import type { ElementDef } from '../../domain/magic/elements';
import { MAX_ELEMENTS } from '../../domain/magic/SpellQueue';

/** Coloured orbs circling the wizard, one per chosen element. */
export class ElementOrbs {
  readonly group = new THREE.Group();
  private orbs: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[] = [];
  private count = 0;

  constructor() {
    const geometry = new THREE.SphereGeometry(0.14, 12, 8);
    for (let i = 0; i < MAX_ELEMENTS; i++) {
      const orb = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
      orb.visible = false;
      this.orbs.push(orb);
      this.group.add(orb);
    }
  }

  show(elements: readonly ElementDef[]) {
    this.count = elements.length;
    this.orbs.forEach((orb, i) => {
      orb.visible = i < this.count;
      if (orb.visible) orb.material.color.set(elements[i].color);
    });
  }

  update(time: number, at: THREE.Vector3) {
    this.group.position.copy(at);
    this.orbs.forEach((orb, i) => {
      const angle = time * 2.5 + (i / Math.max(this.count, 1)) * Math.PI * 2;
      orb.position.set(Math.cos(angle) * 0.9, 1.1, Math.sin(angle) * 0.9);
    });
  }
}
