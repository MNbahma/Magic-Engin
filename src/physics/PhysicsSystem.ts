import RAPIER from '@dimforge/rapier3d-compat';

type Vec = { x: number; y: number; z: number };

export class PhysicsSystem {
  private world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

  static async create() {
    await RAPIER.init();
    return new PhysicsSystem();
  }

  addBox(at: Vec, half: Vec) {
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(at.x, at.y, at.z));
  }

  addCylinder(at: Vec, halfHeight: number, radius: number) {
    this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(at.x, at.y, at.z));
  }

  createCharacter(spawn: Vec) {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z));
    const collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.4), body);
    const controller = this.world.createCharacterController(0.02);
    controller.enableSnapToGround(0.3);
    return {
      /** Moves with collision; returns true when standing on something. */
      move: (delta: Vec) => {
        controller.computeColliderMovement(collider, delta);
        const m = controller.computedMovement();
        const p = body.translation();
        body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });
        return controller.computedGrounded();
      },
      position: (): Vec => body.translation(),
      collider,
      teleport: (at: Vec) => { body.setTranslation(at, true); body.setNextKinematicTranslation(at); },
      remove: () => { this.world.removeCharacterController(controller); this.world.removeRigidBody(body); },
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

  /** Adds a turned box and returns a function that removes it. */
  addWall(at: Vec, half: Vec, yaw: number) {
    const collider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z)
      .setTranslation(at.x, at.y, at.z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }));
    return () => this.world.removeCollider(collider, false);
  }

  step() {
    this.world.step();
  }
}
