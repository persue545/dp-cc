// Navigation waypoint graph for bot AI
// Each node: { id: string, position: [x, y, z], neighbors: [nodeId, ...] }
// Hand-placed navigation waypoints for the Breach Point map

const waypoints = [
  // ===== CT SPAWN AREA =====
  { id: 'ct_spawn_1', position: [-18, 0, -37], neighbors: ['ct_spawn_2', 'ct_exit'] },
  { id: 'ct_spawn_2', position: [-13, 0, -37], neighbors: ['ct_spawn_1', 'ct_exit'] },
  { id: 'ct_exit', position: [-16, 0, -28], neighbors: ['ct_spawn_1', 'ct_spawn_2', 'mid_ct', 'b_entrance_ct'] },

  // ===== T SPAWN AREA =====
  { id: 't_spawn_1', position: [16, 0, 37], neighbors: ['t_spawn_2', 't_exit'] },
  { id: 't_spawn_2', position: [12, 0, 37], neighbors: ['t_spawn_1', 't_exit'] },
  { id: 't_exit', position: [18, 0, 28], neighbors: ['t_spawn_1', 't_spawn_2', 'long_a_start', 'tunnel_entrance', 'mid_t'] },

  // ===== MID AREA =====
  { id: 'mid_ct', position: [-3, 0, -13], neighbors: ['ct_exit', 'mid_center', 'catwalk_start'] },
  { id: 'mid_center', position: [0, 0, 5], neighbors: ['mid_ct', 'mid_t', 'mid_door_t', 'mid_door_ct'] },
  { id: 'mid_t', position: [2, 0, 20], neighbors: ['t_exit', 'mid_center', 'tunnel_entrance'] },
  { id: 'mid_door_ct', position: [-1, 0, 3], neighbors: ['mid_center'] },
  { id: 'mid_door_t', position: [1, 0, 3], neighbors: ['mid_center'] },

  // ===== CATWALK (mid to A) =====
  { id: 'catwalk_start', position: [0, 0, -12], neighbors: ['mid_ct', 'catwalk_mid', 'a_site_lower'] },
  { id: 'catwalk_mid', position: [6, 0.4, -13], neighbors: ['catwalk_start', 'catwalk_end'] },
  { id: 'catwalk_end', position: [11, 0.4, -13], neighbors: ['catwalk_mid', 'a_site_lower'] },

  // ===== A SITE =====
  { id: 'a_site_lower', position: [14, 0, -16], neighbors: ['catwalk_end', 'a_site_ramp', 'long_a_end'] },
  { id: 'a_site_ramp', position: [16, 0.3, -22], neighbors: ['a_site_lower', 'a_site_center'] },
  { id: 'a_site_center', position: [20, 0.6, -26], neighbors: ['a_site_ramp', 'a_site_corner', 'a_site_right'] },
  { id: 'a_site_corner', position: [16, 0.6, -29], neighbors: ['a_site_center'] },
  { id: 'a_site_right', position: [25, 0.6, -26], neighbors: ['a_site_center'] },

  // ===== LONG A =====
  { id: 'long_a_start', position: [21, 0, 25], neighbors: ['t_exit', 'long_a_mid'] },
  { id: 'long_a_mid', position: [22, 0, 15], neighbors: ['long_a_start', 'long_a_corner', 'long_a_end'] },
  { id: 'long_a_corner', position: [25, 0, 10], neighbors: ['long_a_mid'] },
  { id: 'long_a_end', position: [22, 0, 0], neighbors: ['long_a_mid', 'a_site_lower'] },

  // ===== TUNNELS / UNDERGROUND =====
  { id: 'tunnel_entrance', position: [10, 0, 25], neighbors: ['t_exit', 'tunnel_mid', 'mid_t'] },
  { id: 'tunnel_mid', position: [8, 0, 18], neighbors: ['tunnel_entrance', 'tunnel_exit'] },
  { id: 'tunnel_exit', position: [6, 0, 8], neighbors: ['tunnel_mid', 'connector_to_b'] },

  // ===== CONNECTOR TO B =====
  { id: 'connector_to_b', position: [-2, 0, 7], neighbors: ['tunnel_exit', 'b_entrance', 'mid_center'] },

  // ===== B SITE =====
  { id: 'b_entrance_ct', position: [-16, 0, -15], neighbors: ['ct_exit', 'b_entrance'] },
  { id: 'b_entrance', position: [-16, 0, 2], neighbors: ['connector_to_b', 'b_entrance_ct', 'b_site_left', 'b_site_center'] },
  { id: 'b_site_left', position: [-24, 0, -2], neighbors: ['b_entrance', 'b_site_center'] },
  { id: 'b_site_center', position: [-22, 0, 4], neighbors: ['b_entrance', 'b_site_left', 'b_site_right', 'b_site_back'] },
  { id: 'b_site_right', position: [-18, 0, 6], neighbors: ['b_site_center'] },
  { id: 'b_site_back', position: [-24, 0, 8], neighbors: ['b_site_center'] },
];

// Precompute distances between connected waypoints
for (const wp of waypoints) {
  wp._neighborDist = {};
  for (const neighborId of wp.neighbors) {
    const neighbor = waypoints.find(w => w.id === neighborId);
    if (neighbor) {
      const dx = wp.position[0] - neighbor.position[0];
      const dy = wp.position[1] - neighbor.position[1];
      const dz = wp.position[2] - neighbor.position[2];
      wp._neighborDist[neighborId] = Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
  }
}

// A* pathfinding
function heuristic(a, b) {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function reconstructPath(cameFrom, current) {
  const path = [current];
  while (cameFrom.has(current.id)) {
    current = cameFrom.get(current.id);
    path.unshift(current);
  }
  return path;
}

function findPath(startPos, endPos) {
  // Find nearest waypoints to start and end
  let startWp = null;
  let endWp = null;
  let startDist = Infinity;
  let endDist = Infinity;

  for (const wp of waypoints) {
    const dStart = heuristic(startPos, wp.position);
    const dEnd = heuristic(endPos, wp.position);
    if (dStart < startDist) {
      startDist = dStart;
      startWp = wp;
    }
    if (dEnd < endDist) {
      endDist = dEnd;
      endWp = wp;
    }
  }

  if (!startWp || !endWp) return [];
  if (startWp.id === endWp.id) return [startWp, endWp];

  // A* search
  const openSet = new Set([startWp]);
  const cameFrom = new Map();
  const gScore = new Map();
  const fScore = new Map();

  for (const wp of waypoints) {
    gScore.set(wp.id, Infinity);
    fScore.set(wp.id, Infinity);
  }
  gScore.set(startWp.id, 0);
  fScore.set(startWp.id, heuristic(startWp.position, endWp.position));

  while (openSet.size > 0) {
    // Find node with lowest fScore
    let current = null;
    let lowestF = Infinity;
    for (const wp of openSet) {
      const f = fScore.get(wp.id);
      if (f < lowestF) {
        lowestF = f;
        current = wp;
      }
    }

    if (current.id === endWp.id) {
      return reconstructPath(cameFrom, current);
    }

    openSet.delete(current);

    for (const neighborId of current.neighbors) {
      const neighbor = waypoints.find(w => w.id === neighborId);
      if (!neighbor) continue;

      const dist = current._neighborDist[neighborId] || heuristic(current.position, neighbor.position);
      const tentativeG = gScore.get(current.id) + dist;

      if (tentativeG < gScore.get(neighborId)) {
        cameFrom.set(neighborId, current);
        gScore.set(neighborId, tentativeG);
        fScore.set(neighborId, tentativeG + heuristic(neighbor.position, endWp.position));
        openSet.add(neighbor);
      }
    }
  }

  return []; // No path found
}

function getNearestWaypoint(position) {
  let nearest = null;
  let nearestDist = Infinity;
  for (const wp of waypoints) {
    const d = heuristic(position, wp.position);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = wp;
    }
  }
  return nearest;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { waypoints, findPath, getNearestWaypoint };
}
