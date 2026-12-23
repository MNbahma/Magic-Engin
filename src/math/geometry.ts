export interface Point2D {
  x: number;
  z: number;
}

/** Squared distance from a point to the closest point on a 2D segment. */
export function distanceSquaredPointToSegment2D(point: Point2D, start: Point2D, end: Point2D): number {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared <= 1e-12) {
    const px = point.x - start.x;
    const pz = point.z - start.z;
    return px * px + pz * pz;
  }
  const projection = Math.max(0, Math.min(1,
    ((point.x - start.x) * dx + (point.z - start.z) * dz) / lengthSquared));
  const closestX = start.x + projection * dx;
  const closestZ = start.z + projection * dz;
  const px = point.x - closestX;
  const pz = point.z - closestZ;
  return px * px + pz * pz;
}
