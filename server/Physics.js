const Constants = require('./Constants');

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function overlapsXZ(position, radius, obj) {
  const closestX = clamp(position[0], obj.min[0], obj.max[0]);
  const closestZ = clamp(position[2], obj.min[2], obj.max[2]);
  const dx = position[0] - closestX;
  const dz = position[2] - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

function isBlockingObject(obj) {
  return obj.kind === 'wall' || obj.kind === 'crate';
}

function isSupportObject(obj) {
  return obj.kind === 'ground' || obj.kind === 'platform' || obj.kind === 'wall' || obj.kind === 'crate';
}

function resolveXZCircleAABB(position, radius, obj) {
  let x = position[0];
  let z = position[2];
  const closestX = clamp(x, obj.min[0], obj.max[0]);
  const closestZ = clamp(z, obj.min[2], obj.max[2]);
  let dx = x - closestX;
  let dz = z - closestZ;
  let dist = Math.sqrt(dx * dx + dz * dz);

  if (dist === 0) {
    const distances = [
      { axis: 'x', value: Math.abs(x - obj.min[0]), sign: -1 },
      { axis: 'x', value: Math.abs(obj.max[0] - x), sign: 1 },
      { axis: 'z', value: Math.abs(z - obj.min[2]), sign: -1 },
      { axis: 'z', value: Math.abs(obj.max[2] - z), sign: 1 },
    ].sort((a, b) => a.value - b.value);
    const side = distances[0];
    if (side.axis === 'x') {
      x = side.sign < 0 ? obj.min[0] - radius : obj.max[0] + radius;
    } else {
      z = side.sign < 0 ? obj.min[2] - radius : obj.max[2] + radius;
    }
    return [x, position[1], z];
  }

  if (dist < radius) {
    const overlap = radius - dist;
    dx /= dist;
    dz /= dist;
    x += dx * overlap;
    z += dz * overlap;
  }

  return [x, position[1], z];
}

function resolveHorizontalPosition(position, collisionData, radius = Constants.PLAYER_RADIUS) {
  const resolved = [...position];
  for (let pass = 0; pass < 2; pass++) {
    let changed = false;
    for (const obj of collisionData) {
      if (!isBlockingObject(obj)) continue;
      if (resolved[1] >= obj.max[1] - 0.05) continue;
      if (resolved[1] + Constants.PLAYER_HEIGHT <= obj.min[1] + 0.05) continue;
      if (!overlapsXZ(resolved, radius, obj)) continue;
      const next = resolveXZCircleAABB(resolved, radius, obj);
      if (next[0] !== resolved[0] || next[2] !== resolved[2]) changed = true;
      resolved[0] = next[0];
      resolved[2] = next[2];
    }
    if (!changed) break;
  }
  return resolved;
}

function getSupportTop(position, collisionData, radius = Constants.PLAYER_RADIUS) {
  const feetY = position[1];
  let bestTop = null;

  for (const obj of collisionData) {
    if (!isSupportObject(obj)) continue;
    if (!overlapsXZ(position, radius, obj)) continue;

    const top = obj.max[1];
    if (top < Constants.GROUND_Y) continue;
    if (feetY >= top - 0.12 && feetY <= top + 0.05 && (bestTop === null || top > bestTop)) {
      bestTop = top;
    }
  }

  return bestTop;
}

function isSpawnBlocked(position, collisionData, radius = Constants.PLAYER_RADIUS) {
  for (const obj of collisionData) {
    if (!isBlockingObject(obj)) continue;
    if (!overlapsXZ(position, radius, obj)) continue;
    if (position[1] + Constants.PLAYER_HEIGHT <= obj.min[1] || position[1] >= obj.max[1]) continue;
    return true;
  }
  return false;
}

function findSafeSpawn(candidates, collisionData, occupiedPositions = [], radius = Constants.PLAYER_RADIUS) {
  for (const spawn of candidates) {
    const blocked = isSpawnBlocked(spawn, collisionData, radius);
    const occupied = occupiedPositions.some(pos => {
      const dx = pos[0] - spawn[0];
      const dz = pos[2] - spawn[2];
      return dx * dx + dz * dz < 1.0;
    });
    if (!blocked && !occupied) {
      return [...spawn];
    }
  }
  return [...candidates[0]];
}

module.exports = {
  resolveXZCircleAABB,
  resolveHorizontalPosition,
  getSupportTop,
  isSpawnBlocked,
  findSafeSpawn,
  isBlockingObject,
  isSupportObject,
};
