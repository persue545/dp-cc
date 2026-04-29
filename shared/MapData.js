// Breach Point — canonical map layout data
// Single source of truth for wall positions, cover, bombsites, and spawns.
// Used by both server (CollisionData.js) and client (MapBuilder.js).

const MAP_DATA = {
  // Map boundaries
  bounds: {
    minX: -35, maxX: 35,
    minZ: -45, maxZ: 45,
  },

  // Wall segments: { x1, z1, x2, z2, h }
  walls: [
    // Outer walls
    { x1: -35, z1: -45, x2: 35, z2: -44, h: 4 },
    { x1: -35, z1: 44,  x2: 35, z2: 45,  h: 4 },
    { x1: -35, z1: -45, x2: -34, z2: 45, h: 4 },
    { x1: 34,  z1: -45, x2: 35, z2: 45,  h: 4 },

    // CT Spawn
    { x1: -20, z1: -30, x2: -19, z2: -15, h: 4 },
    { x1: -20, z1: -15, x2: -10, z2: -14, h: 4 },
    { x1: -10, z1: -30, x2: -9,  z2: -15, h: 4 },

    // T Spawn
    { x1: 10, z1: 30, x2: 11, z2: 15, h: 4 },
    { x1: 10, z1: 15, x2: 20, z2: 16, h: 4 },
    { x1: 19, z1: 30, x2: 20, z2: 15, h: 4 },

    // A Site
    { x1: 12, z1: -32, x2: 13, z2: -18, h: 4 },
    { x1: 12, z1: -32, x2: 28, z2: -31, h: 4 },
    { x1: 27, z1: -32, x2: 28, z2: -18, h: 4 },

    // B Site
    { x1: -28, z1: -5, x2: -27, z2: 10, h: 4 },
    { x1: -28, z1: -5, x2: -15, z2: -4, h: 4 },
    { x1: -28, z1: 9,  x2: -15, z2: 10, h: 4 },
    { x1: -16, z1: -5, x2: -15, z2: 10, h: 4 },

    // Mid
    { x1: -5, z1: -15, x2: -4, z2: 25, h: 4 },
    { x1: 4,  z1: -15, x2: 5,  z2: 25, h: 4 },
    { x1: -2, z1: -8,  x2: 2,  z2: -7, h: 1.5 },
    { x1: -1, z1: -3,  x2: 0,  z2: -4, h: 1.5 },

    // Catwalk
    { x1: 0,  z1: -15, x2: -1, z2: -3, h: 4 },
    { x1: 11, z1: -15, x2: 12, z2: -3, h: 4 },

    // Long A
    { x1: 20, z1: 0,  x2: 21, z2: 30, h: 4 },
    { x1: 28, z1: -5, x2: 29, z2: 15, h: 4 },
    { x1: 28, z1: 14, x2: 29, z2: 30, h: 4 },

    // Tunnels
    { x1: 5,  z1: 15, x2: 10, z2: 25, h: 4 },
    { x1: 8,  z1: 15, x2: 12, z2: 25, h: 4 },
    { x1: 5,  z1: 5,  x2: 10, z2: 6,  h: 4 },
    { x1: -5, z1: 5,  x2: 0,  z2: 6,  h: 4 },
    { x1: -5, z1: 5,  x2: -4, z2: 10, h: 4 },

    // Connector
    { x1: 0, z1: 10, x2: 5, z2: 11, h: 4 },
  ],

  // Cover crates: { x, z, w, d, h }
  crates: [
    { x: 16, z: -24, w: 1.5, d: 1.5, h: 1.2 },
    { x: 22, z: -22, w: 1.5, d: 1.5, h: 0.8 },
    { x: 20, z: -28, w: 2,   d: 1,   h: 1.2 },
    { x: 24, z: -26, w: 1,   d: 1,   h: 0.8 },
    { x: -24, z: 0,  w: 1.5, d: 1.5, h: 1.2 },
    { x: -20, z: 5,  w: 1.5, d: 1.5, h: 0.8 },
    { x: -22, z: -2, w: 2,   d: 1,   h: 1.2 },
    { x: 25, z: 25,  w: 1.5, d: 1.5, h: 1.0 },
    { x: -10, z: 20, w: 1.2, d: 1.2, h: 1.0 },
    { x: 15, z: 10,  w: 1.2, d: 1.2, h: 1.0 },
    { x: -8, z: -10, w: 1.5, d: 1.5, h: 1.0 },
    { x: -5, z: 28,  w: 1.5, d: 1.5, h: 1.0 },
    { x: 25, z: 5,   w: 1.2, d: 1.2, h: 1.0 },
    { x: -12, z: -20,w: 1.5, d: 1.5, h: 1.0 },
    { x: 5,  z: -5,  w: 1.2, d: 1.2, h: 1.0 },
    { x: -25, z: 18, w: 1.5, d: 1.5, h: 1.0 },
    { x: 18, z: -35, w: 1.5, d: 1.5, h: 1.0 },
    { x: -15, z: -35,w: 1.5, d: 1.5, h: 1.0 },
  ],

  // Raised platforms: { x1, z1, x2, z2, h }
  platforms: [
    { x1: 12, z1: -32, x2: 28, z2: -18, h: 0.6 },
    { x1: 0,  z1: -15, x2: 12, z2: -12, h: 0.4 },
    { x1: 16, z1: -30, x2: 24, z2: -22, h: 0.05 },
    { x1: -24,z1: -2,  x2: -20,z2: 2,    h: 0.05 },
  ],

  // Bombsites: A and B
  bombsites: {
    A: { min: [13, 0, -31], max: [27, 0.7, -19] },
    B: { min: [-27, 0, -4], max: [-16, 0.7, 9] },
  },

  // Spawn positions
  spawnPoints: {
    t: [
      [15, 0, 38], [18, 0, 38], [12, 0, 38],
      [20, 0, 35], [10, 0, 35],
    ],
    ct: [
      [-18, 0, -38], [-15, 0, -38], [-12, 0, -38],
      [-20, 0, -35], [-10, 0, -35],
    ],
  },

  // Decorative elements (visual only, no collision)
  decorations: {
    // Barrels: [x, z]
    barrels: [
      [8, 0], [-6, 12], [22, 30], [-20, -20],
      [3, -8], [-10, 26], [14, 15], [-26, -6],
      [18, -10], [-18, 8], [10, -2], [-12, -12],
      [2, 25], [-16, -30],
    ],
    // Sandbag groups: [x, z, count]
    sandbags: [
      [14, -28, 4], [25, -20, 3], [-22, 6, 4], [-26, -3, 3],
      [5, 22, 3], [0, -6, 3], [17, 33, 3],
      [10, -16, 3], [-8, -8, 3], [20, 0, 3],
    ],
    // Barricades (low concrete barriers): [x, z, rotY]  rotY in radians
    barricades: [
      [13, -20, 0], [26, -20, 0], [-24, -1, 0], [-20, 8, 0],
      [3, 22, Math.PI/2], [20, 28, 0], [-12, -18, Math.PI/2],
    ],
    // Door frames (metal frame between two wall segments): [x, z, rotY]
    doorFrames: [
      [-15, -14, 0], [15, 16, 0], [0, -7, Math.PI/2],
      [-3, 6, 0], [8, 25, 0], [28, 15, Math.PI/2],
    ],
    // Caution tape (hanging between two points): [x1, z1, x2, z2, y]
    cautionTape: [
      [13, -20, 14, -20, 2.0], [26, -20, 27, -20, 2.0],
      [-24, -1, -23, -1, 2.0], [-20, 8, -19, 8, 2.0],
    ],
    // Overhead lights: [x, y, z, colorHex]
    overheadLights: [
      [0, 3.8, -5, 0xffeecc], [20, 3.8, -26, 0xffccaa],
      [-22, 3.8, 3, 0xccddff], [6, 3.8, 20, 0xffeecc],
      [25, 3.8, 22, 0xffeecc], [-15, 3.8, -35, 0xccddff],
      [15, 3.8, 35, 0xffeecc], [-8, 3.8, -20, 0xccddff],
      [2, 3.8, 10, 0xffeecc], [-5, 3.8, -12, 0xccddff],
    ],
    // Point lights (atmospheric): [x, y, z, colorHex, intensity, distance]
    pointLights: [
      [14, 1.5, -26, 0xff9966, 0.3, 15],
      [-22, 1.5, 4, 0x6699ff, 0.3, 15],
      [2, 1.5, 18, 0xffeecc, 0.2, 12],
      [-12, 1.5, -35, 0xccddff, 0.2, 12],
    ],
    // Target dummies at spawns (training facility): [x, z]
    targetDummies: [
      [16, 36], [20, 36], [-16, -36], [-20, -36],
    ],
  },
};

// Universal module export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MAP_DATA };
}
