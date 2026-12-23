/** Camera-relative, normalised ground direction from the held keys. */
export function moveDirection(keys: ReadonlySet<string>, yaw: number) {
  const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
  const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
  const x = -Math.sin(yaw) * forward + Math.cos(yaw) * right;
  const z = -Math.cos(yaw) * forward - Math.sin(yaw) * right;
  const length = Math.hypot(x, z) || 1;
  return { x: x / length, z: z / length };
}

/** Steps a ground velocity toward a target by at most maxStep. */
export function approach(v: { x: number; z: number }, target: { x: number; z: number }, maxStep: number) {
  const dx = target.x - v.x, dz = target.z - v.z, distance = Math.hypot(dx, dz);
  if (distance <= maxStep) return { x: target.x, z: target.z };
  return { x: v.x + (dx / distance) * maxStep, z: v.z + (dz / distance) * maxStep };
}
