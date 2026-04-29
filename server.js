const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const { Server } = require('socket.io');

const GameState = require('./server/GameState');
const Constants = require('./server/Constants');
const { weapons, equipment } = require('./server/WeaponDefinitions');
const { BotAI, DIFFICULTY } = require('./server/BotAI');
const { collisionData } = require('./server/CollisionData');
const { RoundManager } = require('./server/RoundManager');
const EconomyManager = require('./server/EconomyManager');
const { BombManager } = require('./server/BombManager');
const { resolveHorizontalPosition, getSupportTop } = require('./server/Physics');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingInterval: 1000,
  pingTimeout: 5000,
});

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.get('/modules/three.module.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules', 'three', 'build', 'three.module.js'));
});
app.use('/modules/addons', express.static(path.join(__dirname, 'node_modules', 'three', 'examples', 'jsm')));
app.use('/shared', express.static(path.join(__dirname, 'shared')));
app.get('/api/weapons', (req, res) => {
  res.json({ weapons, equipment });
});
app.get('/api/mapdata', (req, res) => {
  const { MAP_DATA } = require('./shared/MapData');
  res.json(MAP_DATA);
});

function getLanUrls(port) {
  const urls = [];
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries || []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      urls.push(`http://${entry.address}:${port}`);
    }
  }
  return urls;
}

app.get('/api/server-info', (req, res) => {
  const port = Number.parseInt(process.env.PORT || '3000', 10);
  res.json({
    name: '破点行动 Breach Point',
    port,
    localUrl: `http://127.0.0.1:${port}`,
    lanUrls: getLanUrls(port),
    lanEnabled: true,
  });
});

// Game state
const gameState = new GameState();
const botAIs = new Map(); // botId -> BotAI

// Round, economy, and bomb management
const economyManager = new EconomyManager(gameState);
const roundManager = new RoundManager(gameState, io);
roundManager.setEconomyManager(economyManager);

const bombManager = new BombManager(gameState, io);
roundManager.setBombManager(bombManager);
gameState.bomb = bombManager.getSnapshot();

// Input queue
const latestInputs = new Map(); // socketId -> latest input

// Track which sockets have completed the join handshake
const joinedSockets = new Set();

// Server tick
const TICK_RATE = 20; // Hz
const TICK_MS = 1000 / TICK_RATE;

// Ray-AABB intersection test (same as BotAI uses)
function _rayAABBIntersect(origin, dir, aabbMin, aabbMax, maxDist) {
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

function _hasLineOfSight(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len === 0) return true;
  const dir = [dx / len, dy / len, dz / len];
  for (const wall of collisionData) {
    // Skip ground plane only (very thin objects at or below Y=0)
    if (wall.max[1] <= 0.1) continue;
    if (_rayAABBIntersect(from, dir, wall.min, wall.max, len)) {
      return false;
    }
  }
  return true;
}

// Bot buying behavior — runs once per buy phase
function _handleBotBuying() {
  if (roundManager._botBuyingDone) return;
  roundManager._botBuyingDone = true;

  for (const bot of gameState.bots) {
    if (!bot.alive) continue;

    const availableWeapons = Object.values(weapons).filter(w =>
      w.team === 'both' ||
      (bot.team === Constants.TEAM_T && w.team === 't') ||
      (bot.team === Constants.TEAM_CT && w.team === 'ct')
    );

    // Difficulty influences buying choices
    const isHard = bot.difficulty === 'hard';
    const isEasy = bot.difficulty === 'easy';

    // Determine budget (spend most but not all money)
    const budget = Math.min(bot.money, isEasy ? bot.money * 0.5 : bot.money * 0.75);

    // Easy bots buy cheaper guns, hard bots buy rifles/snipers
    let preferredTypes;
    if (isEasy) {
      preferredTypes = ['smg', 'pistol'];
    } else if (isHard) {
      preferredTypes = ['rifle', 'sniper', 'smg'];
    } else {
      preferredTypes = ['rifle', 'smg', 'shotgun', 'sniper'];
    }

    // Try to buy a primary weapon
    let boughtPrimary = false;
    for (const type of preferredTypes) {
      const options = availableWeapons
        .filter(w => w.type === type && w.slot === 0 && w.price <= budget)
        .sort((a, b) => isHard ? b.price - a.price : a.price - b.price);

      if (options.length > 0) {
        const choice = options[0];
        bot.money -= choice.price;
        bot.inventory[choice.slot] = choice.id;
        bot.ammo[choice.id] = {
          magazine: choice.magazineSize,
          reserve: choice.reserveAmmo,
        };
        bot.currentSlot = choice.slot;
        boughtPrimary = true;
        break;
      }
    }

    // If couldn't afford primary, try a better pistol
    if (!boughtPrimary && !isEasy) {
      const pistolOptions = availableWeapons
        .filter(w => w.type === 'pistol' && w.slot === 1 && w.price > 0 && w.price <= budget)
        .sort((a, b) => b.damage - a.damage);
      if (pistolOptions.length > 0) {
        const choice = pistolOptions[0];
        bot.money -= choice.price;
        bot.inventory[1] = choice.id;
        bot.ammo[choice.id] = {
          magazine: choice.magazineSize,
          reserve: choice.reserveAmmo,
        };
      }
    }

    // Buy armor if affordable
    if (bot.money >= 1000 && bot.armor < 100) {
      bot.money -= 1000;
      bot.armor = 100;
      bot.hasHelmet = true;
    } else if (bot.money >= 650 && bot.armor < 100 && !isHard) {
      bot.money -= 650;
      bot.armor = 100;
    }

    // CT bots: buy defuse kit if affordable
    if (bot.team === Constants.TEAM_CT && !bot.defuseKit && bot.money >= 400 && !isEasy) {
      bot.money -= 400;
      bot.defuseKit = true;
    }
  }
}

function startTick() {
  setInterval(() => {
    const dt = TICK_MS / 1000;
    tick(dt);
  }, TICK_MS);
}

function tick(dt) {
  const movementEnabled = roundManager.isBuyPhase() || roundManager.isActivePhase();

  for (const [socketId, player] of gameState.players) {
    const input = latestInputs.get(socketId) || {};
    if (!player.alive) continue;

    if (typeof input.yaw === 'number') player.yaw = input.yaw;
    if (typeof input.pitch === 'number') player.pitch = input.pitch;
    player.crouching = !!input.crouching;

    const keys = input.keys || {};
    if (movementEnabled) {
      let moveX = 0;
      let moveZ = 0;
      if (keys.KeyW) moveZ -= 1;
      if (keys.KeyS) moveZ += 1;
      if (keys.KeyA) moveX -= 1;
      if (keys.KeyD) moveX += 1;

      const len = Math.sqrt(moveX * moveX + moveZ * moveZ);
      if (len > 0) {
        moveX /= len;
        moveZ /= len;

        const cos = Math.cos(player.yaw);
        const sin = Math.sin(player.yaw);
        const desiredX = moveX * cos + moveZ * sin;
        const desiredZ = -moveX * sin + moveZ * cos;
        const sprinting = keys.ShiftLeft || keys.ShiftRight;
        const speed = player.crouching ? Constants.MAX_WALK_SPEED * 0.5 : (sprinting ? Constants.MAX_RUN_SPEED : Constants.MAX_WALK_SPEED);

        player.velocity[0] += desiredX * Constants.ACCELERATION * dt;
        player.velocity[2] += desiredZ * Constants.ACCELERATION * dt;

        const hSpeed = Math.sqrt(player.velocity[0] * player.velocity[0] + player.velocity[2] * player.velocity[2]);
        if (hSpeed > speed) {
          const scale = speed / hSpeed;
          player.velocity[0] *= scale;
          player.velocity[2] *= scale;
        }
      } else {
        player.velocity[0] *= Constants.FRICTION;
        player.velocity[2] *= Constants.FRICTION;
      }

      if (keys.Space && player.onGround) {
        player.velocity[1] = Constants.JUMP_VELOCITY;
        player.onGround = false;
      }
    } else {
      player.velocity[0] = 0;
      player.velocity[2] = 0;
    }

    if (!player.onGround) {
      player.velocity[1] -= Constants.GRAVITY * dt;
    }

    const nextPos = [
      player.position[0] + player.velocity[0] * dt,
      player.position[1] + player.velocity[1] * dt,
      player.position[2] + player.velocity[2] * dt,
    ];

    const resolvedX = resolveHorizontalPosition([nextPos[0], player.position[1], player.position[2]], collisionData, Constants.PLAYER_RADIUS);
    player.position[0] = resolvedX[0];

    const resolvedZ = resolveHorizontalPosition([player.position[0], player.position[1], nextPos[2]], collisionData, Constants.PLAYER_RADIUS);
    player.position[2] = resolvedZ[2];

    const supportTop = player.velocity[1] <= 0
      ? getSupportTop([player.position[0], nextPos[1], player.position[2]], collisionData, Constants.PLAYER_RADIUS)
      : null;

    if (player.velocity[1] <= 0 && supportTop !== null) {
      player.position[1] = supportTop;
      player.velocity[1] = 0;
      player.onGround = true;
    } else {
      player.position[1] = nextPos[1];
      player.onGround = false;
    }

    if (player.position[1] < -5) {
      const spawns = player.team === Constants.TEAM_T ? gameState.spawnPoints.t : gameState.spawnPoints.ct;
      const idx = Math.floor(Math.random() * spawns.length);
      player.position = [...spawns[idx]];
      player.velocity = [0, 0, 0];
      player.onGround = true;
    } else if (player.position[1] < Constants.GROUND_Y) {
      player.position[1] = Constants.GROUND_Y;
      player.velocity[1] = 0;
      player.onGround = true;
    }
  }

  // 2. Update bot AI
  for (const bot of gameState.bots) {
    if (!bot.alive) continue;
    let ai = botAIs.get(bot.id);
    if (!ai) {
      const difficulty = bot.difficulty || DIFFICULTY.NORMAL;
      ai = new BotAI(bot, gameState, difficulty);
      botAIs.set(bot.id, ai);
    }
    ai.update(dt);
  }

  // 3. Bot buying during buy phase
  if (roundManager.isBuyPhase()) {
    _handleBotBuying();
  }

  // 4. Update round manager
  roundManager.update(dt);

  // 5. Update bomb manager
  bombManager.update(dt);
  gameState.bomb = bombManager.getSnapshot();

  // 6. Broadcast snapshots
  for (const [socketId, player] of gameState.players) {
    // Only send snapshots to sockets that have completed the join handshake
    if (!joinedSockets.has(socketId)) continue;

    const snapshot = gameState.getSnapshot(socketId);
    snapshot.tick = Date.now();
    snapshot.roundState = roundManager.getPhase();
    snapshot.teamScores = { ...roundManager.teamScores };
    snapshot.bomb = bombManager.getSnapshot();

    io.to(socketId).emit('snapshot', {
      self: player.getSnapshot(),
      ...snapshot,
    });
  }
}

// Socket.io handlers
io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  socket.on('join', (data) => {
    data = data || {};
    // Guard against duplicate joins
    if (joinedSockets.has(socket.id) || gameState.players.has(socket.id)) {
      console.log(`Duplicate join attempt from ${socket.id}, ignoring`);
      return;
    }

    const playerName = data.name || 'Player';

    // Assign team based on selection or auto-balance
    let team;
    if (data.team === '0' || data.team === 0) {
      team = Constants.TEAM_T;
    } else if (data.team === '1' || data.team === 1) {
      team = Constants.TEAM_CT;
    } else {
      const tCount = gameState.getAlivePlayers(Constants.TEAM_T).length;
      const ctCount = gameState.getAlivePlayers(Constants.TEAM_CT).length;
      team = tCount <= ctCount ? Constants.TEAM_T : Constants.TEAM_CT;
    }

    if (gameState.players.size >= Constants.MAX_PLAYERS) {
      socket.emit('joinRejected', { reason: 'serverFull' });
      return;
    }

    const player = gameState.addPlayer(socket.id, playerName, team);

    // Handle offline bot count
    if (gameState.players.size === 1 && gameState.bots.length > 0) {
      gameState.bots = [];
      botAIs.clear();
    }
    if (data.offline && data.botCount !== undefined && gameState.players.size === 1) {
      const botCount = Math.max(0, Math.min(8, Number.parseInt(data.botCount, 10) || 0));
      if (botCount > 0) {
        const botDifficulty = data.botDifficulty || 'mixed';
        gameState.spawnBots(botCount, botDifficulty);
      }
    }

    // Give starter weapons
    const starterPistol = team === Constants.TEAM_T ? 'glock18' : 'usp';
    player.inventory[1] = starterPistol;
    player.ammo[starterPistol] = {
      magazine: weapons[starterPistol].magazineSize,
      reserve: weapons[starterPistol].reserveAmmo,
    };
    // Knife in slot 2
    player.inventory[2] = 'knife';
    player.ammo['knife'] = { magazine: 999, reserve: 999 };

    // Mark socket as joined
    joinedSockets.add(socket.id);
    latestInputs.set(socket.id, {});

    if (gameState.players.size === 1) {
      roundManager.startMatch();
    }

    // Broadcast player joined notice
    io.emit('event', {
      type: 'playerJoined',
      playerName: playerName,
      team: team,
      playerCount: gameState.players.size,
    });

    // Send initial state
    socket.emit('init', {
      playerId: socket.id,
      team: team,
      inventory: player.inventory,
      ammo: player.ammo,
      currentSlot: player.currentSlot,
      position: player.position,
      money: player.money,
      roundState: roundManager.getPhase(),
    });
  });

  // Handle input
  socket.on('input', (data) => {
    if (!joinedSockets.has(socket.id)) return;
    latestInputs.set(socket.id, data);
  });

  // Handle shoot
  socket.on('shoot', (data) => {
    if (!joinedSockets.has(socket.id)) return;
    const player = gameState.players.get(socket.id);
    if (!player || !player.alive) return;

    const weaponId = player.inventory[player.currentSlot];
    if (!weaponId || !weapons[weaponId]) return;

    const weapon = weapons[weaponId];

    // Check ammo
    const ammoData = player.ammo[weaponId];
    if (!ammoData || ammoData.magazine <= 0) return;

    // Check fire rate
    const now = Date.now() / 1000;
    const fireInterval = 60 / weapon.fireRate;
    if (now - player.lastFireTime < fireInterval) return;

    player.lastFireTime = now;
    ammoData.magazine--;

    // Use client-reported direction for feel (prototype), but normalize it
    const eyePos = player.getEyePosition();
    const clientDir = data.direction || player.getForwardDirection();
    const dir = [clientDir[0], clientDir[1], clientDir[2]];
    const dirLen = Math.sqrt(dir[0] ** 2 + dir[1] ** 2 + dir[2] ** 2);
    if (dirLen > 0) { dir[0] /= dirLen; dir[1] /= dirLen; dir[2] /= dirLen; }

    // Check hit on all alive players
    let hitResult = null;
    const allPlayers = gameState.getAllPlayers();
    for (const target of allPlayers) {
      if (!target.alive) continue;
      if (target.id === socket.id) continue;
      if (target.team === player.team) continue;

      const targetPos = target.getEyePosition();
      const dx = targetPos[0] - eyePos[0];
      const dy = targetPos[1] - eyePos[1];
      const dz = targetPos[2] - eyePos[2];
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

      // Skip if wall blocks line of sight
      if (!_hasLineOfSight(eyePos, targetPos)) continue;

      const t = dx * dir[0] + dy * dir[1] + dz * dir[2];

      if (t <= 0) continue;

      const closestX = eyePos[0] + dir[0] * t;
      const closestY = eyePos[1] + dir[1] * t;
      const closestZ = eyePos[2] + dir[2] * t;

      const hitDist = Math.sqrt(
        (closestX - targetPos[0]) ** 2 +
        (closestY - targetPos[1]) ** 2 +
        (closestZ - targetPos[2]) ** 2
      );

      const hitRadius = 0.4; // Player hit radius

      if (hitDist < hitRadius) {
        // Calculate damage (distance computed above)
        const distFactor = Math.pow(weapon.rangeModifier, distance / 500);
        let damage = weapon.damage * distFactor;

        // Determine hitgroup based on vertical offset
        const vertOffset = closestY - target.position[1];
        let hitGroup = Constants.HITGROUP_CHEST;
        if (vertOffset > 1.5) hitGroup = Constants.HITGROUP_HEAD;
        else if (vertOffset < 0.6) hitGroup = Constants.HITGROUP_LEGS;
        else if (vertOffset < 1.0) hitGroup = Constants.HITGROUP_STOMACH;

        if (hitGroup === Constants.HITGROUP_HEAD) damage *= 4;

        // Armor
        if (target.armor > 0 && hitGroup !== Constants.HITGROUP_LEGS) {
          const armorDamage = damage * weapon.armorPenetration * 0.5;
          target.armor = Math.max(0, target.armor - armorDamage);
          damage *= weapon.armorPenetration;
        }

        damage = Math.round(damage);

        target.health -= damage;
        let killed = false;
        if (target.health <= 0) {
          target.health = 0;
          target.alive = false;
          target.deaths++;
          killed = true;

          // Kill reward
          const reward = weapon.killReward || Constants.KILL_REWARD_DEFAULT;
          player.money = Math.min(Constants.MAX_MONEY, player.money + reward);
          player.kills++;

          // Broadcast kill
          io.emit('event', {
            type: 'kill',
            killerId: socket.id,
            killerName: player.name,
            victimId: target.id,
            victimName: target.name,
            weaponName: weapon.name,
            isHeadshot: hitGroup === Constants.HITGROUP_HEAD,
          });
        }

        hitResult = {
          hit: true,
          targetId: target.id,
          damage: damage,
          targetHp: target.health,
          hitPosition: [closestX, closestY, closestZ],
          killed: killed,
          isHeadshot: hitGroup === Constants.HITGROUP_HEAD,
          weaponName: weapon.name,
        };

        // Send hit event to target
        if (target.id && !target.isBot) {
          const targetSocketId = target.id;
          io.to(targetSocketId).emit('event', {
            type: 'damage',
            damage: damage,
            attackerName: player.name,
            direction: [dx / distance, dy / distance, dz / distance],
          });
        }
        break;
      }
    }

    // Send shoot result
    const ammoDataAfter = player.ammo[weaponId];
    socket.emit('shootResult', hitResult || { hit: false }, {
      magazine: ammoDataAfter ? ammoDataAfter.magazine : 0,
      reserve: ammoDataAfter ? ammoDataAfter.reserve : 0,
    });

    // Auto-reload if empty
    if (ammoDataAfter && ammoDataAfter.magazine <= 0 && ammoDataAfter.reserve > 0) {
      const needed = weapon.magazineSize;
      const available = Math.min(needed, ammoDataAfter.reserve);
      ammoDataAfter.magazine = available;
      ammoDataAfter.reserve -= available;
      socket.emit('reloaded', ammoDataAfter);
    }
  });

  // Handle reload
  socket.on('reload', () => {
    if (!joinedSockets.has(socket.id)) return;
    const player = gameState.players.get(socket.id);
    if (!player || !player.alive) return;

    const weaponId = player.inventory[player.currentSlot];
    if (!weaponId || !weapons[weaponId]) return;

    const weapon = weapons[weaponId];
    const ammoData = player.ammo[weaponId];
    if (!ammoData) return;

    if (ammoData.magazine >= weapon.magazineSize) return;
    if (ammoData.reserve <= 0) return;

    const needed = weapon.magazineSize - ammoData.magazine;
    const available = Math.min(needed, ammoData.reserve);
    ammoData.magazine += available;
    ammoData.reserve -= available;

    socket.emit('reloaded', ammoData);
  });

  // Handle weapon switch
  socket.on('switchWeapon', (slot) => {
    if (!joinedSockets.has(socket.id)) return;
    const player = gameState.players.get(socket.id);
    if (!player || !player.alive) return;

    if (player.inventory[slot]) {
      player.currentSlot = slot;
      socket.emit('weaponSwitched', {
        slot,
        weaponId: player.inventory[slot],
        ammo: player.ammo[player.inventory[slot]],
      });
    }
  });

  // Handle buy
  socket.on('buy', (itemId, itemType) => {
    if (!joinedSockets.has(socket.id)) return;
    const player = gameState.players.get(socket.id);
    if (!player) return;
    if (!roundManager.isBuyPhase()) return;
    if (!player.alive) return;

    if (itemType === 'weapon') {
      const weapon = weapons[itemId];
      if (!weapon) return;
      if (player.money < weapon.price) return;
      if (weapon.team !== 'both' && weapon.team !== (player.team === Constants.TEAM_T ? 't' : 'ct')) return;

      player.money -= weapon.price;
      player.inventory[weapon.slot] = itemId;
      player.ammo[itemId] = {
        magazine: weapon.magazineSize,
        reserve: weapon.reserveAmmo,
      };
      if (weapon.slot === player.currentSlot) {
        socket.emit('weaponSwitched', {
          slot: weapon.slot,
          weaponId: itemId,
          ammo: player.ammo[itemId],
        });
      }
      socket.emit('moneyUpdate', player.money);
      socket.emit('itemPurchased', {
        itemType: 'weapon',
        itemId,
        slot: weapon.slot,
        ammo: player.ammo[itemId],
        money: player.money,
      });
    } else if (itemType === 'equipment') {
      if (itemId === 'kevlar' || itemId === 'kevlarHelmet') {
        const price = itemId === 'kevlarHelmet' ? 1000 : 650;
        if (player.money < price) return;
        player.money -= price;
        player.armor = 100;
        player.hasHelmet = itemId === 'kevlarHelmet';
        socket.emit('moneyUpdate', player.money);
        socket.emit('itemPurchased', {
          itemType: 'equipment',
          itemId,
          money: player.money,
          armor: player.armor,
          hasHelmet: player.hasHelmet,
        });
      } else if (itemId === 'defuseKit') {
        if (player.money < 400) return;
        if (player.team !== Constants.TEAM_CT) return;
        player.money -= 400;
        player.defuseKit = true;
        socket.emit('moneyUpdate', player.money);
        socket.emit('itemPurchased', {
          itemType: 'equipment',
          itemId,
          money: player.money,
          defuseKit: player.defuseKit,
        });
      }
    }
  });

  // Handle action (plant/defuse)
  socket.on('action', () => {
    if (!joinedSockets.has(socket.id)) return;
    const player = gameState.players.get(socket.id);
    if (!player || !player.alive) return;
    if (!roundManager.isActivePhase()) return;

    // Try to plant bomb
    if (player.team === Constants.TEAM_T && player.hasBomb) {
      player.isPlanting = true;
      player.plantTimer = 0;
      player.actionStartPosition = [...player.position];
    }

    // Try to defuse bomb
    if (player.team === Constants.TEAM_CT && bombManager.state === 'planted') {
      player.isDefusing = true;
      player.defuseTimer = 0;
      player.actionStartPosition = [...player.position];
    }
  });

  socket.on('cancelAction', () => {
    if (!joinedSockets.has(socket.id)) return;
    const player = gameState.players.get(socket.id);
    if (!player) return;
    player.isPlanting = false;
    player.isDefusing = false;
    player.plantTimer = 0;
    player.defuseTimer = 0;
    player.actionStartPosition = null;
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
    joinedSockets.delete(socket.id);
    gameState.removePlayer(socket.id);
    latestInputs.delete(socket.id);
  });
});

// Start server
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用，请先关闭占用该端口的进程，或改用其他端口启动。`);
    console.error(`可执行: npm.cmd run kill-port`);
    process.exit(1);
  }
  console.error(`服务器启动失败: ${err.message}`);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  console.log(`Web 服务已启动: http://127.0.0.1:${PORT}`);
  const lanUrls = getLanUrls(PORT);
  if (lanUrls.length > 0) {
    console.log(`局域网联机地址: ${lanUrls.join(' , ')}`);
  }

  // Start game tick
  startTick();
});
