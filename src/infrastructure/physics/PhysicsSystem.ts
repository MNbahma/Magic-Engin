import RAPIER from '@dimforge/rapier3d-compat';

type Vec = { x: number; y: number; z: number };

export class PhysicsSystem {
  private world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  private disposed = false;

  static async create() {
    await RAPIER.init();
    return new PhysicsSystem();
  }

  addBox(at: Vec, half: Vec) {
    return this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z)
      .setTranslation(at.x, at.y, at.z));
  }

  addCylinder(at: Vec, halfHeight: number, radius: number) {
    return this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setTranslation(at.x, at.y, at.z));
  }

  createCharacter(spawn: Vec) {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z));
    const collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.4), body);
    const controller = this.world.createCharacterController(0.02);
    controller.enableSnapToGround(0.3);
    let removed = false;
    return {
      move: (delta: Vec) => {
        if (removed) return false;
        controller.computeColliderMovement(collider, delta);
        const movement = controller.computedMovement();
        const position = body.translation();
        body.setNextKinematicTranslation({
          x: position.x + movement.x, y: position.y + movement.y, z: position.z + movement.z,
        });
        return controller.computedGrounded();
      },
      position: (): Vec => body.translation(),
      collider,
      teleport: (at: Vec) => {
        if (removed) return;
        body.setTranslation(at, true);
        body.setNextKinematicTranslation(at);
      },
      remove: () => {
        if (removed) return;
        removed = true;
        this.world.removeCharacterController(controller);
        this.world.removeRigidBody(body);
      },
    };
  }

  /** Distance to the first collider along a unit direction, or null. */
  raycast(from: Vec, dir: Vec, max: number, exclude: unknown): number | null {
    if (!Number.isFinite(max) || max <= 0 ||
        ![from.x, from.y, from.z, dir.x, dir.y, dir.z].every(Number.isFinite)) return null;
    const length = Math.hypot(dir.x, dir.y, dir.z);
    if (length <= 1e-8) return null;
    const unit = { x: dir.x / length, y: dir.y / length, z: dir.z / length };
    const hit = this.world.castRay(new RAPIER.Ray(from, unit), max, true, undefined, undefined, exclude as never) as unknown as
      { timeOfImpact?: number; toi?: number } | null;
    const distance = hit ? hit.timeOfImpact ?? hit.toi ?? null : null;
    return distance !== null && Number.isFinite(distance) ? distance : null;
  }

  addWall(at: Vec, half: Vec, yaw: number) {
    const collider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z)
      .setTranslation(at.x, at.y, at.z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }));
    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      this.world.removeCollider(collider, false);
    };
  }

  /** Conservative radial clearance check used before spawning characters. */
  isPositionClear(at: Vec, radius = 0.75) {
    if (this.disposed || ![at.x, at.y, at.z, radius].every(Number.isFinite) || radius <= 0) return false;
    const samples = 8;
    for (let i = 0; i < samples; i++) {
      const angle = (i / samples) * Math.PI * 2;
      const direction = { x: -Math.cos(angle), y: 0, z: -Math.sin(angle) };
      const start = { x: at.x + Math.cos(angle) * radius, y: at.y, z: at.z + Math.sin(angle) * radius };
      if (this.raycast(start, direction, radius * 2, null) !== null) return false;
    }
    return true;
  }

  step() {
    if (!this.disposed) this.world.step();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.world.free();
  }
}
