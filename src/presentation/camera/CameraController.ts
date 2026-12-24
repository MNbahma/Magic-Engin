import * as THREE from 'three';

export class CameraController {
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  readonly yaw = Math.PI / 4;
  private zoom = 1;
  private target = new THREE.Vector3();
  private wanted = new THREE.Vector3();
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  zoomBy(wheel: number) {
    this.zoom = THREE.MathUtils.clamp(this.zoom * Math.exp(wheel * 0.001), 0.6, 1.6);
  }

  /** Writes the ground point under the cursor into out. */
  aim(pointer: { x: number; y: number }, out: THREE.Vector3): boolean {
    if (!Number.isFinite(pointer.x) || !Number.isFinite(pointer.y)) return false;
    this.ray.setFromCamera(this.ndc.set(pointer.x, pointer.y), this.camera);
    return this.ray.ray.intersectPlane(this.ground, out) !== null;
  }

  /** Follows the player and leads up to 3 units toward the cursor. */
  follow(player: THREE.Vector3, aim: THREE.Vector3, dt: number) {
    this.wanted.subVectors(aim, player).multiplyScalar(0.25).clampLength(0, 3).add(player);
    this.target.lerp(this.wanted, 1 - Math.exp(-8 * dt));
    this.camera.position
      .set(Math.sin(this.yaw) * 14, 15, Math.cos(this.yaw) * 14)
      .multiplyScalar(this.zoom)
      .add(this.target);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }
}
