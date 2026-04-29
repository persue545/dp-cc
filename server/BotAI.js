const { waypoints } = require('./WaypointGraph');
const Constants = require('./Constants');
const { collisionData, bombsites } = require('./CollisionData');
const { resolveHorizontalPosition, getSupportTop } = require('./Physics');

const BOT_STATE = {
  IDLE: 'idle',
  PATROL: 'patrol',
  COMBAT: 'combat',
  RETREAT: 'retreat',
  SEEK_COVER: 'seek_cover',
  PLANT_BOMB: 'plant_bomb',
  DEFUSE_BOMB: 'defuse_bomb',
};

const DIFFICULTY = {
  EASY: 'easy',
  NORMAL: 'normal',
  HARD: 'hard',
};

// Difficulty presets
const DIFFICULTY_PRESETS = {
  easy: {
    aimError: 0.08,
    reactionTime: 0.6,
    aimSmoothing: 0.92,
    fireIntervalMin: 0.4,
    fireIntervalMax: 0.7,
    headshotChance: 0.1,
    retreatHealth: 50,
    fovDegrees: 90,
    maxEngageDistance: 30,
  },
  normal: {
    aimError: 0.04,
    reactionTime: 0.3,
    aimSmoothing: 0.94,
    fireIntervalMin: 0.25,
    fireIntervalMax: 0.45,
    headshotChance: 0.25,
    retreatHealth: 30,
    fovDegrees: 108,
    maxEngageDistance: 45,
  },
  hard: {
    aimError: 0.015,
    reactionTime: 0.15,
    aimSmoothing: 0.97,
    fireIntervalMin: 0.12,
    fireIntervalMax: 0.25,
    headshotChance: 0.4,
    retreatHealth: 20,
    fovDegrees: 120,
    maxEngageDistance: 55,
  },
};

class BotAI {
  constructor(bot, gameState, difficulty = DIFFICULTY.NORMAL) {
    this.bot = bot;
    this.gameState = gameState;
    this.difficulty = difficulty;
    this.preset = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.normal;

    this.state = BOT_STATE.IDLE;
    this.stateTimer = 0;
    this.moveTarget = null;
    this.target = null;
    this.aimTarget = [0, 0, 0];
    this.lastFireTime = 0;
    this.sinceSeenEnemy = 999;
    this.coverPosition = null;
    this.coverTimer = 0;
    this.peekTimer = 0;
    this.isPeeking = false;
    this.preferredBombsite = null;
  }

  update(dt) {
    if (!this.bot.alive) return;

    this.stateTimer += dt;
    this.sinceSeenEnemy += dt;

    // Planting/defusing timer is handled by BombManager._updateActions
    // BotAI only sets isPlanting/isDefusing flags; BombManager advances the timer

    // Scan for enemies
    const enemy = this._findNearestEnemy();

    // State transitions
    switch (this.state) {
      case BOT_STATE.IDLE:
        this._updateIdle(dt, enemy);
        break;
      case BOT_STATE.PATROL:
        this._updatePatrol(dt, enemy);
        break;
      case BOT_STATE.COMBAT:
        this._updateCombat(dt, enemy);
        break;
      case BOT_STATE.RETREAT:
        this._updateRetreat(dt, enemy);
        break;
      case BOT_STATE.SEEK_COVER:
        this._updateSeekCover(dt, enemy);
        break;
      case BOT_STATE.PLANT_BOMB:
        this._updatePlantBomb(dt, enemy);
        break;
      case BOT_STATE.DEFUSE_BOMB:
        this._updateDefuseBomb(dt, enemy);
        break;
    }

    // Apply movement
    this._applyMovement(dt);

    // Apply aiming
    this._updateAim(dt);
  }

  _findNearestEnemy() {
    const allPlayers = this.gameState.getAllPlayers();
    let nearest = null;
    let nearestDist = Infinity;

    const botEye = this.bot.getEyePosition();

    for (const player of allPlayers) {
      if (!player.alive) continue;
      if (player.team === this.bot.team) continue;

      const dx = player.position[0] - botEye[0];
      const dy = (player.position[1] + 1.0) - botEye[1];
      const dz = player.position[2] - botEye[2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (dist < this.preset.maxEngageDistance && dist < nearestDist) {
        const forward = this.bot.getForwardDirection();
        const dotProduct = (dx / dist) * forward[0] + (dy / dist) * forward[1] + (dz / dist) * forward[2];
        const fovRad = this.preset.fovDegrees * Math.PI / 180;
        const fovCheck = Math.acos(Math.max(-1, Math.min(1, dotProduct)));

        if (fovCheck < fovRad || dist < 5) {
          if (this._hasLineOfSight(botEye, [player.position[0], player.position[1] + 1.0, player.position[2]])) {
            nearest = player;
            nearestDist = dist;
          }
        }
      }
    }

    return { player: nearest, distance: nearestDist };
  }

  _hasLineOfSight(from, to) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const dz = to[2] - from[2];
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len === 0) return true;

    const dirX = dx / len;
    const dirY = dy / len;
    const dirZ = dz / len;

    for (const wall of collisionData) {
      if (this._rayAABBIntersect(from, [dirX, dirY, dirZ], wall.min, wall.max, len)) {
        return false;
      }
    }
    return true;
  }

  _rayAABBIntersect(origin, dir, aabbMin, aabbMax, maxDist) {
    let tmin = -Infinity;
    let tmax = Infinity;

    for (let i = 0; i < 3; i++) {
      if (Math.abs(dir[i]) < 0.0001) {
        if (origin[i] < aabbMin[i] || origin[i] > aabbMax[i]) return false;
      } else {
        let t1 = (aabbMin[i] - origin[i]) / dir[i];
        let t2 = (aabbMax[i] - origin[i]) / dir[i];
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return false;
      }
    }

    return tmin < maxDist && tmax > 0;
  }

  _updateIdle(dt, enemy) {
    if (this.stateTimer > 0.8 + Math.random() * 0.4) {
      this._transitionToObjectiveOrPatrol();
    }

    if (enemy.player) {
      this._engageEnemy(enemy);
    }
  }

  _updatePatrol(dt, enemy) {
    if (enemy.player) {
      this._engageEnemy(enemy);
      return;
    }

    if (this.moveTarget) {
      const dx = this.moveTarget[0] - this.bot.position[0];
      const dz = this.moveTarget[2] - this.bot.position[2];
      const dist = Math.sqrt(dx * dx + dz * dz);

      if (dist < 2) {
        this._pickPatrolTarget();
        this.stateTimer = 0;
      }
    } else {
      this._pickPatrolTarget();
    }

    // Occasionally look around
    if (Math.random() < 0.008) {
      this.aimTarget = [
        this.bot.position[0] + (Math.random() - 0.5) * 25,
        this.bot.position[1] + 1.0 + (Math.random() - 0.5) * 2,
        this.bot.position[2] + (Math.random() - 0.5) * 25,
      ];
    }

    // Periodically reassess objective
    if (this.stateTimer > 8) {
      this._transitionToObjectiveOrPatrol();
    }
  }

  _updateCombat(dt, enemy) {
    if (enemy.player && enemy.distance < this.preset.maxEngageDistance) {
      this.target = enemy.player;
      this.sinceSeenEnemy = 0;

      // Aim for upper body / head
      const headChance = this.preset.headshotChance;
      const aimY = enemy.player.position[1] + (Math.random() < headChance ? 1.65 : 1.0);

      this.aimTarget = [
        enemy.player.position[0] + (Math.random() - 0.5) * 0.25,
        aimY + (Math.random() - 0.5) * 0.2,
        enemy.player.position[2] + (Math.random() - 0.5) * 0.25,
      ];

      // Try to shoot
      this._tryShoot(enemy.player, enemy.distance);

      // Combat movement
      this._combatStrafe(dt, enemy);

      // Retreat if low health
      if (this.bot.health < this.preset.retreatHealth && enemy.distance < 25) {
        this.state = BOT_STATE.RETREAT;
        this.stateTimer = 0;
        this._findCover(enemy.player);
        return;
      }

      // Hard bots: push when enemy is weak
      if (this.difficulty === DIFFICULTY.HARD && enemy.player.health < 25 && enemy.distance > 5) {
        this.moveTarget = [
          enemy.player.position[0],
          0,
          enemy.player.position[2],
        ];
      }
    } else {
      // Lost sight of enemy
      this.sinceSeenEnemy += dt;
      if (this.sinceSeenEnemy > 3.0) {
        this._transitionToObjectiveOrPatrol();
        this.target = null;
      } else if (this.target) {
        // Move toward last known position
        this.moveTarget = [this.target.position[0], 0, this.target.position[2]];
      }
    }
  }

  _updateRetreat(dt, enemy) {
    // Move away from threat toward cover
    if (this.coverPosition) {
      const dx = this.coverPosition[0] - this.bot.position[0];
      const dz = this.coverPosition[2] - this.bot.position[2];
      const dist = Math.sqrt(dx * dx + dz * dz);

      if (dist < 1.5) {
        // Reached cover, hold position and peek
        this.state = BOT_STATE.SEEK_COVER;
        this.stateTimer = 0;
        this.coverTimer = 1.0 + Math.random() * 2.0;
        this.isPeeking = false;
      }
    } else if (this.target) {
      // No cover found, just run away
      const dx = this.bot.position[0] - this.target.position[0];
      const dz = this.bot.position[2] - this.target.position[2];
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > 0) {
        this.moveTarget = [
          this.bot.position[0] + (dx / dist) * 15,
          0,
          this.bot.position[2] + (dz / dist) * 15,
        ];
      }
    }

    // Stop retreating after a few seconds
    if (this.stateTimer > 4.0) {
      this._transitionToObjectiveOrPatrol();
    }

    // Shoot while retreating if enemy visible
    if (enemy.player) {
      this._tryShoot(enemy.player, enemy.distance);
    }
  }

  _updateSeekCover(dt, enemy) {
    this.coverTimer -= dt;

    // Peek out periodically to shoot
    if (this.coverTimer <= 1.2 && !this.isPeeking) {
      this.isPeeking = true;
      this.peekTimer = 0.6 + Math.random() * 0.4;
    }

    if (this.isPeeking) {
      this.peekTimer -= dt;
      // While peeking, try to shoot
      if (enemy.player && enemy.distance < this.preset.maxEngageDistance) {
        this.aimTarget = [
          enemy.player.position[0],
          enemy.player.position[1] + 1.0,
          enemy.player.position[2],
        ];
        this._tryShoot(enemy.player, enemy.distance);
      }

      if (this.peekTimer <= 0) {
        this.isPeeking = false;
        this.coverTimer = 1.5 + Math.random() * 2.0;
      }
    }

    // After cover period, return to patrol or objective
    if (this.coverTimer <= -1.0) {
      if (this.bot.health > 50) {
        this._transitionToObjectiveOrPatrol();
      } else if (enemy.player) {
        // Still low, stay in cover
        this.coverTimer = 1.0 + Math.random();
      } else {
        this._transitionToObjectiveOrPatrol();
      }
    }

    // If enemy pushes close, fight
    if (enemy.player && enemy.distance < 8) {
      this.state = BOT_STATE.COMBAT;
      this.stateTimer = 0;
      this.target = enemy.player;
    }
  }

  _updatePlantBomb(dt, enemy) {
    // If enemy nearby, fight first
    if (enemy.player && enemy.distance < 20) {
      this.state = BOT_STATE.COMBAT;
      this.stateTimer = 0;
      this.target = enemy.player;
      return;
    }

    const bombsite = this._getTargetBombsite();
    if (!bombsite) {
      this._transitionToObjectiveOrPatrol();
      return;
    }

    const center = [
      (bombsite.min[0] + bombsite.max[0]) / 2,
      0,
      (bombsite.min[2] + bombsite.max[2]) / 2,
    ];
    this.moveTarget = center;

    const dx = center[0] - this.bot.position[0];
    const dz = center[2] - this.bot.position[2];
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist < 3.5) {
      this.bot.isPlanting = true;
    }

    // Shoot at any visible enemy
    if (enemy.player) {
      this.aimTarget = [
        enemy.player.position[0],
        enemy.player.position[1] + 1.0,
        enemy.player.position[2],
      ];
      this._tryShoot(enemy.player, enemy.distance);
    }
  }

  _updateDefuseBomb(dt, enemy) {
    // Fight enemies near the bomb
    if (enemy.player && enemy.distance < 18) {
      this.state = BOT_STATE.COMBAT;
      this.stateTimer = 0;
      this.target = enemy.player;
      return;
    }

    const bomb = this.gameState.bomb;
    if (!bomb || (bomb.state !== 'planted' && bomb.state !== 'planting')) {
      this._transitionToObjectiveOrPatrol();
      return;
    }

    const bombPos = bomb.position || this._getBombPosition();
    if (!bombPos) {
      this._transitionToObjectiveOrPatrol();
      return;
    }

    this.moveTarget = bombPos;

    const dx = bombPos[0] - this.bot.position[0];
    const dz = bombPos[2] - this.bot.position[2];
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist < 3.5) {
      this.bot.isDefusing = true;
    } else {
      this.bot.isDefusing = false;
    }

    // Shoot at visible enemies while approaching
    if (enemy.player) {
      this.aimTarget = [
        enemy.player.position[0],
        enemy.player.position[1] + 1.0,
        enemy.player.position[2],
      ];
      this._tryShoot(enemy.player, enemy.distance);
    }
  }

  _getBombPosition() {
    // Try to get bomb position from game state
    if (this.gameState.bomb && this.gameState.bomb.position) {
      return this.gameState.bomb.position;
    }
    // Fallback: check A site first, then B
    if (bombsites && bombsites.A) {
      return [
        (bombsites.A.min[0] + bombsites.A.max[0]) / 2,
        0,
        (bombsites.A.min[2] + bombsites.A.max[2]) / 2,
      ];
    }
    return null;
  }

  _transitionToObjectiveOrPatrol() {
    this.stateTimer = 0;

    // T bots: plant bomb if they have it
    if (this.bot.team === Constants.TEAM_T && this.bot.hasBomb) {
      this.state = BOT_STATE.PLANT_BOMB;
      return;
    }

    // T bots: move toward bombsite even without bomb
    if (this.bot.team === Constants.TEAM_T && this.gameState.bomb) {
      const bomb = this.gameState.bomb;
      if (bomb.state === 'planted') {
        // Defend the bomb
        this.state = BOT_STATE.COMBAT;
        return;
      }
    }

    // CT bots: defuse if bomb is planted
    if (this.bot.team === Constants.TEAM_CT && this.gameState.bomb) {
      const bomb = this.gameState.bomb;
      if (bomb.state === 'planted') {
        this.state = BOT_STATE.DEFUSE_BOMB;
        return;
      }
    }

    this.state = BOT_STATE.PATROL;
    this._pickPatrolTarget();
  }

  _engageEnemy(enemy) {
    // Apply reaction time delay
    if (this.sinceSeenEnemy < this.preset.reactionTime) {
      return;
    }
    this.state = BOT_STATE.COMBAT;
    this.stateTimer = 0;
    this.target = enemy.player;
  }

  _tryShoot(enemy, distance) {
    const now = Date.now() / 1000;

    // Difficulty-based fire rate
    const fireInterval = this.preset.fireIntervalMin + Math.random() * (this.preset.fireIntervalMax - this.preset.fireIntervalMin);
    if (now - this.lastFireTime < fireInterval) return;

    // Check if aimed close enough
    const botEye = this.bot.getEyePosition();
    const aimDx = this.aimTarget[0] - botEye[0];
    const aimDy = this.aimTarget[1] - botEye[1];
    const aimDz = this.aimTarget[2] - botEye[2];
    const aimDist = Math.sqrt(aimDx * aimDx + aimDy * aimDy + aimDz * aimDz);

    if (aimDist < 0.01) return;

    const forward = this.bot.getForwardDirection();
    const dotProduct = (aimDx / aimDist) * forward[0] + (aimDy / aimDist) * forward[1] + (aimDz / aimDist) * forward[2];
    const angleError = Math.acos(Math.max(-1, Math.min(1, dotProduct)));

    // Shoot if angle error is small enough
    const threshold = this.preset.aimError + 0.03;
    if (angleError < threshold) {
      this.lastFireTime = now;

      // Use weapon damage if available
      const weaponId = this.bot.inventory ? this.bot.inventory[this.bot.currentSlot] : null;
      let baseDamage = 25;
      let weaponName = 'bot_weapon';

      if (weaponId) {
        try {
          const { weapons } = require('./WeaponDefinitions');
          if (weapons[weaponId]) {
            baseDamage = weapons[weaponId].damage;
            weaponName = weapons[weaponId].name;
          }
        } catch (e) {
          // Use default
        }
      }

      // Hit probability based on angle error and distance
      const hitChance = Math.max(0.15, 1 - (angleError / threshold) * 0.7 - (distance / 120));
      if (Math.random() < hitChance) {
        const hitGroup = Math.random() < this.preset.headshotChance ? Constants.HITGROUP_HEAD :
          (Math.random() < 0.7 ? Constants.HITGROUP_CHEST : Constants.HITGROUP_STOMACH);
        this.gameState.applyDamage(this.bot.id, enemy, baseDamage, hitGroup, weaponName);
      }
    }
  }

  _combatStrafe(dt, enemy) {
    if (!enemy.player) return;

    const dx = this.bot.position[0] - enemy.player.position[0];
    const dz = this.bot.position[2] - enemy.player.position[2];
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist < 4) {
      // Too close, back up
      this.moveTarget = [
        this.bot.position[0] + (dx / dist) * 4,
        0,
        this.bot.position[2] + (dz / dist) * 4,
      ];
    } else if (dist > 35) {
      // Too far, push forward
      this.moveTarget = [
        this.bot.position[0] - (dx / dist) * 4,
        0,
        this.bot.position[2] - (dz / dist) * 4,
      ];
    } else {
      // Strafe perpendicular
      const perpX = -dz / dist;
      const perpZ = dx / dist;
      const strafeDir = Math.sin(this.stateTimer * 2.5) > 0 ? 1 : -1;

      // Hard bots strafe more unpredictably
      const strafeDist = this.difficulty === DIFFICULTY.HARD ? 5 : 4;
      this.moveTarget = [
        this.bot.position[0] + perpX * strafeDir * strafeDist,
        0,
        this.bot.position[2] + perpZ * strafeDir * strafeDist,
      ];
    }

    // Hard bots: occasionally crouch during firefights
    if (this.difficulty === DIFFICULTY.HARD) {
      this.bot.crouching = Math.sin(this.stateTimer * 3) > 0.5;
    }
  }

  _findCover(enemy) {
    // Search for nearby cover objects (crates/walls)
    let bestCover = null;
    let bestScore = -Infinity;

    const botPos = this.bot.position;
    const enemyPos = enemy.position;

    // Direction from enemy to bot
    const edx = botPos[0] - enemyPos[0];
    const edz = botPos[2] - enemyPos[2];
    const edist = Math.sqrt(edx * edx + edz * edz);

    for (const wall of collisionData) {
      if (wall.kind !== 'wall' && wall.kind !== 'crate') continue;

      const cx = (wall.min[0] + wall.max[0]) / 2;
      const cz = (wall.min[2] + wall.max[2]) / 2;

      const dx = cx - botPos[0];
      const dz = cz - botPos[2];
      const dist = Math.sqrt(dx * dx + dz * dz);

      // Only consider nearby cover (within 15 units)
      if (dist > 15) continue;
      if (dist < 1) continue;

      // Cover should be between bot and enemy
      const coverDx = cx - enemyPos[0];
      const coverDz = cz - enemyPos[2];
      const coverDist = Math.sqrt(coverDx * coverDx + coverDz * coverDz);

      // Score closer covers higher, prefer those between bot and enemy
      const betweenScore = edist > 0 ? ((edx / edist) * (dx / dist) + (edz / edist) * (dz / dist)) : 0;
      const score = betweenScore * 3 - dist * 0.3;

      if (score > bestScore) {
        bestScore = score;
        // Position on the far side of cover (away from enemy)
        bestCover = [
          cx + (coverDx / Math.max(coverDist, 0.01)) * 2,
          0,
          cz + (coverDz / Math.max(coverDist, 0.01)) * 2,
        ];
      }
    }

    this.coverPosition = bestCover;
    if (bestCover) {
      this.moveTarget = bestCover;
    }
  }

  _applyMovement(dt) {
    if (!this.moveTarget) return;

    const dx = this.moveTarget[0] - this.bot.position[0];
    const dz = this.moveTarget[2] - this.bot.position[2];
    const dist = Math.sqrt(dx * dx + dz * dz);
    const closeEnough = dist < 0.8;

    if (closeEnough) {
      this.bot.velocity[0] *= 0.7;
      this.bot.velocity[2] *= 0.7;
    }

    // Speed varies by state
    let speed = 4.5;
    if (this.state === BOT_STATE.COMBAT) speed = 3.5;
    if (this.state === BOT_STATE.RETREAT) speed = 5.5;
    if (this.state === BOT_STATE.PLANT_BOMB || this.state === BOT_STATE.DEFUSE_BOMB) speed = 5.5;
    if (this.state === BOT_STATE.SEEK_COVER && this.isPeeking) speed = 0.5;
    if (this.bot.crouching) speed *= 0.6;

    // Hard bots move slightly faster
    if (this.difficulty === DIFFICULTY.HARD) speed *= 1.1;

    const nx = closeEnough || dist === 0 ? 0 : dx / dist;
    const nz = closeEnough || dist === 0 ? 0 : dz / dist;

    if (!closeEnough) {
      this.bot.velocity[0] = nx * speed;
      this.bot.velocity[2] = nz * speed;
    }

    if (!this.bot.onGround) {
      this.bot.velocity[1] -= Constants.GRAVITY * dt;
    }

    const nextX = this.bot.position[0] + this.bot.velocity[0] * dt;
    const nextZ = this.bot.position[2] + this.bot.velocity[2] * dt;
    const nextY = this.bot.position[1] + this.bot.velocity[1] * dt;

    const resolvedX = resolveHorizontalPosition([nextX, this.bot.position[1], this.bot.position[2]], collisionData);
    this.bot.position[0] = resolvedX[0];

    const resolvedZ = resolveHorizontalPosition([this.bot.position[0], this.bot.position[1], nextZ], collisionData);
    this.bot.position[2] = resolvedZ[2];

    const supportTop = this.bot.velocity[1] <= 0
      ? getSupportTop([this.bot.position[0], nextY, this.bot.position[2]], collisionData)
      : null;

    if (this.bot.velocity[1] <= 0 && supportTop !== null) {
      this.bot.position[1] = supportTop;
      this.bot.onGround = true;
      this.bot.velocity[1] = 0;
    } else {
      this.bot.position[1] = nextY;
      this.bot.onGround = false;
    }

    if (this.bot.position[1] < Constants.GROUND_Y) {
      this.bot.position[1] = Constants.GROUND_Y;
      this.bot.velocity[1] = 0;
      this.bot.onGround = true;
    }

    // Look toward move direction when patrolling or moving to objective
    if (!closeEnough && (this.state === BOT_STATE.PATROL || this.state === BOT_STATE.PLANT_BOMB || this.state === BOT_STATE.DEFUSE_BOMB)) {
      this.bot.yaw = Math.atan2(-nx, -nz);
    }
  }

  _updateAim(dt) {
    if (!this.aimTarget) return;

    const botEye = this.bot.getEyePosition();
    const dx = this.aimTarget[0] - botEye[0];
    const dy = this.aimTarget[1] - botEye[1];
    const dz = this.aimTarget[2] - botEye[2];

    const targetYaw = Math.atan2(-dx, -dz);
    const targetPitch = Math.asin(Math.max(-1, Math.min(1, dy / Math.sqrt(dx * dx + dy * dy + dz * dz))));

    // Smooth aim using difficulty-based smoothing
    const smoothFactor = Math.pow(1 - this.preset.aimSmoothing, dt * 60);
    this.bot.yaw += (targetYaw - this.bot.yaw) * (1 - smoothFactor);
    this.bot.pitch += (targetPitch - this.bot.pitch) * (1 - smoothFactor);

    // Clamp pitch
    this.bot.pitch = Math.max(-1.4, Math.min(1.4, this.bot.pitch));
  }

  _pickPatrolTarget() {
    // Pick between random waypoint and objective-relevant positions
    if (Math.random() < 0.4) {
      // Move toward a bombsite
      const site = this._getTargetBombsite();
      if (site) {
        this.moveTarget = [
          (site.min[0] + site.max[0]) / 2 + (Math.random() - 0.5) * 6,
          0,
          (site.min[2] + site.max[2]) / 2 + (Math.random() - 0.5) * 6,
        ];
        return;
      }
    }

    const wp = waypoints[Math.floor(Math.random() * waypoints.length)];
    if (wp) {
      this.moveTarget = [
        wp.position[0] + (Math.random() - 0.5) * 4,
        wp.position[1],
        wp.position[2] + (Math.random() - 0.5) * 4,
      ];
    }
  }

  _getTargetBombsite() {
    if (!bombsites) return null;

    // Prefer A site for T on attack, vary between sites
    if (!this.preferredBombsite) {
      this.preferredBombsite = Math.random() < 0.5 ? 'A' : 'B';
    }

    const site = bombsites[this.preferredBombsite];
    if (!site) return bombsites.A || Object.values(bombsites)[0] || null;
    return site;
  }
}

module.exports = { BotAI, BOT_STATE, DIFFICULTY };
