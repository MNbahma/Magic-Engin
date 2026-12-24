import * as THREE from 'three';
import type { PhysicsSystem } from '../../infrastructure/physics/PhysicsSystem';

/** Renderer, lights and the ruined rune clearing. */
export class SceneManager {
  readonly scene = new THREE.Scene();
  readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private seed = 7;
  private props: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  private ray = new THREE.Raycaster();
  private toPlayer = new THREE.Vector3();
  private marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.35, 32), new THREE.MeshBasicMaterial({ color: 0xffb547 }));
  private disposed = false;

  constructor(
    private root: HTMLElement,
    private physics: PhysicsSystem,
    maxPixelRatio = 1.75,
    quality: 'low' | 'medium' | 'high' = 'high',
  ) {
    const qualityPixelRatio = quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, maxPixelRatio, qualityPixelRatio));
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    root.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(0x1b1836);
    this.scene.fog = new THREE.Fog(0x1b1836, 25, 60);
    this.addLights(quality);
    this.addGround();
    const first = this.scene.children.length;
    this.addProps();
    this.props = this.scene.children.slice(first) as typeof this.props;
    for (const prop of this.props) prop.material.transparent = true;
    this.marker.rotation.x = -Math.PI / 2;
    this.scene.add(this.marker);
  }

  update(camera: THREE.Camera, player: THREE.Vector3, aim: THREE.Vector3) {
    if (this.disposed) return;
    this.marker.position.set(aim.x, 0.02, aim.z);
    for (const prop of this.props) prop.material.opacity = 1;
    this.toPlayer.copy(player).y += 1;
    this.toPlayer.sub(camera.position);
    this.ray.far = this.toPlayer.length();
    this.ray.set(camera.position, this.toPlayer.normalize());
    for (const hit of this.ray.intersectObjects(this.props, false)) {
      (hit.object as (typeof this.props)[number]).material.opacity = 0.25;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => material.dispose());
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.root) this.root.removeChild(this.renderer.domElement);
  }

  private random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private addLights(quality: 'low' | 'medium' | 'high') {
    this.scene.add(new THREE.HemisphereLight(0x9d93ff, 0x2a2030, 1.3));
    const moon = new THREE.DirectionalLight(0xcfd8ff, 2.2);
    moon.position.set(-12, 22, 8);
    moon.castShadow = true;
    const shadowSize = quality === 'low' ? 512 : quality === 'medium' ? 1024 : 2048;
    moon.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(moon.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32 });
    moon.shadow.camera.updateProjectionMatrix();
    this.scene.add(moon);
  }

  private mesh(geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9 }));
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  private addGround() {
    this.mesh(new THREE.BoxGeometry(60, 1, 60), 0x3b3a55, 0, -0.5, 0);
    this.physics.addBox({ x: 0, y: -0.5, z: 0 }, { x: 30, y: 0.5, z: 30 });
    for (const [x, z, hx, hz] of [[30.5, 0, 0.5, 30], [-30.5, 0, 0.5, 30], [0, 30.5, 30, 0.5], [0, -30.5, 30, 0.5]]) {
      this.physics.addBox({ x, y: 2, z }, { x: hx, y: 2, z: hz });
    }
    const rune = new THREE.Mesh(new THREE.RingGeometry(3.8, 4, 64), new THREE.MeshBasicMaterial({ color: 0x5fe0c8 }));
    rune.rotation.x = -Math.PI / 2;
    rune.position.y = 0.01;
    this.scene.add(rune);
  }

  private addProps() {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = Math.cos(a) * 9, z = Math.sin(a) * 9, h = 1.5 + this.random() * 2.5;
      this.mesh(new THREE.BoxGeometry(1, h, 1), 0xb9b2a3, x, h / 2, z);
      this.physics.addBox({ x, y: h / 2, z }, { x: 0.5, y: h / 2, z: 0.5 });
    }
    for (let i = 0; i < 70; i++) {
      const a = this.random() * Math.PI * 2, d = 13 + this.random() * 15;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (i % 3 === 0) {
        const r = 0.5 + this.random() * 0.8;
        this.mesh(new THREE.DodecahedronGeometry(r), 0x77748f, x, r * 0.6, z);
        this.physics.addCylinder({ x, y: r * 0.6, z }, r * 0.6, r * 0.85);
      } else {
        this.mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.4, 6), 0x5a4037, x, 0.7, z);
        this.mesh(new THREE.ConeGeometry(1.1, 2.8, 7), 0x2f6f68, x, 2.6, z);
        this.physics.addCylinder({ x, y: 0.7, z }, 0.7, 0.3);
      }
    }
  }
}
