const Player = require('./Player');
const Constants = require('./Constants');
const { collisionData } = require('./CollisionData');
const { spawnPoints } = require('./CollisionData');
const { findSafeSpawn } = require('./Physics');

class GameState {
  constructor() {
    this.players = new Map();  // socketId -> Player
    this.bots = [];
    this.collisionData = collisionData;
    this.spawnPoints = spawnPoints;
    this.bomb = null;
    this.roundState = null; // Set by RoundManager
    this.teamScores = { [Constants.TEAM_T]: 0, [Constants.TEAM_CT]: 0 };
  }

  addPlayer(socketId, name, team) {
    const player = new Player(socketId, name, team);
    this.players.set(socketId, player);

    // Assign spawn position
    const spawns = team === Constants.TEAM_T ? this.spawnPoints.t : this.spawnPoints.ct;
    const occupied = [...this.players.values(), ...this.bots]
      .filter(p => p.id !== socketId && p.team === team && p.alive)
      .map(p => p.position);
    player.position = findSafeSpawn(spawns, this.collisionData, occupied);
    player.velocity = [0, 0, 0];
    player.onGround = true;

    return player;
  }

  removePlayer(socketId) {
    this.players.delete(socketId);
  }

  spawnBots(count, difficulty = 'normal') {
    const { weapons } = require('./WeaponDefinitions');
    const botNames = [
      'Raven', 'Ghost', 'Phoenix', 'Viper', 'Hawk',
      'Shadow', 'Blade', 'Storm', 'Frost', 'Titan',
      'Wolf', 'Delta', 'Echo', 'Zero', 'Nova',
    ];

    const occupied = [...this.players.values(), ...this.bots]
      .filter(p => p.alive)
      .map(p => p.position);

    for (let i = 0; i < count; i++) {
      // Split bots evenly between teams
      const team = i % 2 === 0 ? Constants.TEAM_T : Constants.TEAM_CT;
      const name = botNames[i % botNames.length] + (i >= botNames.length ? ' ' + (Math.floor(i / botNames.length) + 1) : '');
      const bot = new Player('bot_' + i, name, team);
      bot.isBot = true;
      // Assign difficulty: 'mixed' gives variety, otherwise use the specified difficulty
      if (difficulty === 'mixed') {
        const diffs = ['easy', 'normal', 'normal', 'hard'];
        bot.difficulty = diffs[i % diffs.length];
      } else {
        bot.difficulty = difficulty;
      }

      // Give starter pistol based on team
      const starterPistol = team === Constants.TEAM_T ? 'glock18' : 'usp';
      bot.inventory[1] = starterPistol;
      bot.ammo[starterPistol] = {
        magazine: weapons[starterPistol].magazineSize,
        reserve: weapons[starterPistol].reserveAmmo,
      };
      // Knife in slot 2
      bot.inventory[2] = 'knife';
      bot.ammo['knife'] = { magazine: 999, reserve: 999 };

      const spawns = team === Constants.TEAM_T ? this.spawnPoints.t : this.spawnPoints.ct;
      const spawnIdx = Math.floor(i / 2) % spawns.length;
      bot.position = findSafeSpawn(spawns.slice(spawnIdx).concat(spawns.slice(0, spawnIdx)), this.collisionData, occupied);
      bot.velocity = [0, 0, 0];
      bot.onGround = true;

      this.bots.push(bot);
      occupied.push(bot.position);
    }
  }

  getAllPlayers() {
    return [...this.players.values(), ...this.bots];
  }

  getAlivePlayers(team = null) {
    const all = this.getAllPlayers();
    return all.filter(p => {
      if (!p.alive) return false;
      if (team !== null && p.team !== team) return false;
      return true;
    });
  }

  getPlayerByPosition(position, radius = 0.5, excludeId = null) {
    const all = this.getAllPlayers();
    let closest = null;
    let closestDist = radius;

    for (const player of all) {
      if (!player.alive) continue;
      if (excludeId && player.id === excludeId) continue;

      const dx = player.position[0] - position[0];
      const dy = (player.position[1] + 1.0) - position[1];
      const dz = player.position[2] - position[2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (dist < closestDist) {
        closestDist = dist;
        closest = player;
      }
    }

    return closest;
  }

  applyDamage(attackerId, target, damage, hitGroup, weaponName) {
    const result = target.takeDamage(damage, hitGroup);

    if (result.killed) {
      const attacker = this._findPlayer(attackerId);
      if (attacker) {
        attacker.kills++;
        attacker.money = Math.min(Constants.MAX_MONEY, attacker.money + Constants.KILL_REWARD_DEFAULT);
      }
    }

    return result;
  }

  _findPlayer(id) {
    if (this.players.has(id)) return this.players.get(id);
    return this.bots.find(b => b.id === id) || null;
  }

  getSnapshot(forPlayerId) {
    const players = [];
    const bots = [];

    for (const player of this.players.values()) {
      if (player.id !== forPlayerId) {
        players.push(player.getSnapshot());
      }
    }

    for (const bot of this.bots) {
      bots.push(bot.getSnapshot());
    }

    return {
      players,
      bots,
      bomb: this.bomb,
      teamScores: { ...this.teamScores },
    };
  }

  getSelfSnapshot(playerId) {
    const player = this._findPlayer(playerId);
    if (!player) return null;
    return player.getSnapshot();
  }

  resetRound() {
    for (const player of this.players.values()) {
      player.resetForNewRound();
    }
    for (const bot of this.bots) {
      bot.resetForNewRound();
    }

    // Reposition all players
    const occupied = [];
    for (const player of this.players.values()) {
      const spawns = player.team === Constants.TEAM_T ? this.spawnPoints.t : this.spawnPoints.ct;
      const offset = Math.floor(Math.random() * spawns.length);
      const ordered = spawns.slice(offset).concat(spawns.slice(0, offset));
      const chosen = findSafeSpawn(ordered, this.collisionData, occupied);
      player.position = chosen;
      player.velocity = [0, 0, 0];
      player.onGround = true;
      occupied.push(chosen);
    }

    for (const bot of this.bots) {
      const spawns = bot.team === Constants.TEAM_T ? this.spawnPoints.t : this.spawnPoints.ct;
      const offset = Math.floor(Math.random() * spawns.length);
      const ordered = spawns.slice(offset).concat(spawns.slice(0, offset));
      const chosen = findSafeSpawn(ordered, this.collisionData, occupied);
      bot.position = chosen;
      bot.velocity = [0, 0, 0];
      bot.onGround = true;
      occupied.push(chosen);
    }
  }

  getAliveCount(team) {
    return this.getAllPlayers().filter(p => p.alive && p.team === team).length;
  }
}

module.exports = GameState;
