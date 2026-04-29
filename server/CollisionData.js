// Breach Point map layout — procedural tactical map
// Collision data derived from shared/MapData.js (canonical source)

const { MAP_DATA } = require('../shared/MapData');

const WALL_HEIGHT = 4;

// Helper to create an AABB box
function box(x1, y1, z1, x2, y2, z2, kind = 'solid') {
  return {
    kind,
    min: [Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2)],
    max: [Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2)]
  };
}

// Wall from 2D segment with height
function wall(x1, z1, x2, z2, h, y1) {
  y1 = y1 || 0;
  return box(x1, y1, z1, x2, y1 + (h !== undefined ? h : WALL_HEIGHT), z2, 'wall');
}

// Crate (small cover box)
function crate(x, z, w, d, h) {
  w = w || 1; d = d || 1; h = h || 1.2;
  return box(x - w/2, 0, z - d/2, x + w/2, h, z + d/2, 'crate');
}

// Platform (flat raised area)
function platform(x1, z1, x2, z2, h) {
  h = h || 0.5;
  return box(x1, 0, z1, x2, h, z2, 'platform');
}

// Build collision data from shared map layout
const collisionData = [
  // Ground
  box(-50, -0.3, -50, 50, 0, 50, 'ground'),
];

// Add walls
for (const w of MAP_DATA.walls) {
  collisionData.push(wall(w.x1, w.z1, w.x2, w.z2, w.h));
}

// Add crates
for (const c of MAP_DATA.crates) {
  collisionData.push(crate(c.x, c.z, c.w, c.d, c.h));
}

// Add platforms
for (const p of MAP_DATA.platforms) {
  collisionData.push(platform(p.x1, p.z1, p.x2, p.z2, p.h));
}

// Bombsites and spawns come directly from shared data
const bombsites = MAP_DATA.bombsites;
const spawnPoints = MAP_DATA.spawnPoints;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { collisionData, bombsites, spawnPoints };
}
