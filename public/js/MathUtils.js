// Math utility functions used across client and server

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function vectorDistance(a, b) {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function vectorLength(v) {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
}

export function normalizeV3(v) {
  const len = vectorLength(v);
  if (len === 0) return [0, 0, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function subtractV3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function addV3(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function scaleV3(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s];
}

export function dotV3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function crossV3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

export function clampAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

// AABB intersection test
export function aabbIntersect(min1, max1, min2, max2) {
  return (
    min1[0] <= max2[0] && max1[0] >= min2[0] &&
    min1[1] <= max2[1] && max1[1] >= min2[1] &&
    min1[2] <= max2[2] && max1[2] >= min2[2]
  );
}

// Resolve a circle (in XY plane) against an AABB
// Returns corrected position [x, y, z]
export function resolveCircleAABB(circleCenter, radius, aabbMin, aabbMax) {
  let cx = circleCenter[0];
  let cy = circleCenter[1];
  let cz = circleCenter[2];

  // Find closest point on AABB to circle center
  const closestX = clamp(cx, aabbMin[0], aabbMax[0]);
  const closestY = clamp(cy, aabbMin[1], aabbMax[1]);
  const closestZ = clamp(cz, aabbMin[2], aabbMax[2]);

  const dx = cx - closestX;
  const dy = cy - closestY;
  const dz = cz - closestZ;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

  if (dist < radius && dist > 0) {
    const overlap = radius - dist;
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;
    return [cx + nx * overlap, cy + ny * overlap, cz + nz * overlap];
  }

  return [cx, cy, cz];
}

// Physics constants (unified with server/Constants.js)
export const GROUND_Y = 0;
export const PLAYER_HEIGHT = 1.72;
export const PLAYER_RADIUS_C = 0.32;
export const PLAYER_EYE_HEIGHT = 1.62;
export const PLAYER_CROUCH_EYE_HEIGHT = 1.05;
export const SERVER_TICK_MS = 50;
export const GRAVITY = 20;
export const JUMP_VELOCITY = 7;
export const MAX_WALK_SPEED = 5.5;
export const MAX_RUN_SPEED = 8.5;
export const ACCELERATION = 40;
export const FRICTION = 0.85;
export const PLANT_TIME = 4;
export const DEFUSE_TIME = 10;
export const DEFUSE_TIME_WITH_KIT = 5;

// Damage calculation
// Teams
export const TEAM_T = 0;
export const TEAM_CT = 1;

// Hit groups
export const HITGROUP_HEAD = 0;
export const HITGROUP_CHEST = 1;
export const HITGROUP_STOMACH = 2;
export const HITGROUP_LEGS = 3;

