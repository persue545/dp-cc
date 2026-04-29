const Constants = require('./Constants');

const BOMB_STATE = {
  CARRIED: 'carried',
  DROPPED: 'dropped',
  PLANTED: 'planted',
  EXPLODED: 'exploded',
  DEFUSED: 'defused',
};

class BombManager {
  constructor(gameState, io) {
    this.gameState = gameState;
    this.io = io;
    this.state = BOMB_STATE.CARRIED;
    this.position = [20, 0, -26]; // A site default
    this.carriedBy = null;
    this.timer = Constants.BOMB_TIMER_SECONDS;
    this.plantedAt = 0;
    this.planterPlayerId = null;
    this.defuserPlayerId = null;
    this.defuseProgress = 0;
    this.beepTimer = 0;
  }

  reset() {
    this.state = BOMB_STATE.CARRIED;
    this.position = [0, 0, 0];
    this.carriedBy = null;
    this.timer = Constants.BOMB_TIMER_SECONDS;
    this.plantedAt = 0;
    this.planterPlayerId = null;
    this.defuserPlayerId = null;
    this.defuseProgress = 0;
  }

  assignToPlayer(playerId) {
    this.state = BOMB_STATE.CARRIED;
    this.carriedBy = playerId;

    const player = this._findPlayer(playerId);
    if (player) {
      player.hasBomb = true;
      this.position = player.position;
    }
  }

  update(dt) {
    switch (this.state) {
      case BOMB_STATE.CARRIED:
        this._updateCarried();
        break;
      case BOMB_STATE.PLANTED:
        this._updatePlanted(dt);
        break;
      case BOMB_STATE.DROPPED:
        // Bomb sits on ground, can be picked up
        break;
    }

    // Update planting/defusing progress
    this._updateActions(dt);
  }

  _updateCarried() {
    if (this.carriedBy) {
      const player = this._findPlayer(this.carriedBy);
      if (player && player.alive) {
        this.position = [...player.position];
      } else {
        // Player died, drop bomb
        this.state = BOMB_STATE.DROPPED;
        this.carriedBy = null;
      }
    }
  }

  _updatePlanted(dt) {
    this.timer -= dt;

    // Beep sound timing (accelerates as timer gets low)
    this.beepTimer -= dt;
    let beepInterval = 1.0;
    if (this.timer < 5) beepInterval = 0.25;
    else if (this.timer < 10) beepInterval = 0.5;

    if (this.beepTimer <= 0) {
      this.beepTimer = beepInterval;
      // Broadcast beep
      this.io && this.io.emit('event', {
        type: 'bombBeep',
        timer: this.timer,
      });
    }

    // Check if bomb explodes
    if (this.timer <= 0) {
      this.timer = 0;
      this.state = BOMB_STATE.EXPLODED;
      this._explode();
    }
  }

  _updateActions(dt) {
    // Check players planting
    for (const player of this.gameState.getAlivePlayers()) {
      if (player.isPlanting && player.team === Constants.TEAM_T) {
        // Check if on bombsite
        if (!this._actionStillValid(player)) {
          player.isPlanting = false;
          player.plantTimer = 0;
        } else if (this._isOnBombsite(player.position)) {
          if (this.state === BOMB_STATE.CARRIED && this.carriedBy === player.id) {
            player.plantTimer += dt;
            if (player.plantTimer >= Constants.PLANT_TIME) {
              this._plant(player);
            }
          }
        } else {
          player.isPlanting = false;
          player.plantTimer = 0;
        }
      } else {
        player.plantTimer = 0;
      }

      if (player.isDefusing && player.team === Constants.TEAM_CT) {
        if (!this._actionStillValid(player)) {
          player.isDefusing = false;
          player.defuseTimer = 0;
        } else if (this.state === BOMB_STATE.PLANTED && this._isNearBomb(player.position)) {
          const defuseTime = player.defuseKit ? Constants.DEFUSE_TIME_WITH_KIT : Constants.DEFUSE_TIME;
          player.defuseTimer += dt;
          if (player.defuseTimer >= defuseTime) {
            this._defuse(player);
          }
        } else {
          player.isDefusing = false;
          player.defuseTimer = 0;
        }
      } else {
        player.defuseTimer = 0;
      }
    }
  }

  _actionStillValid(player) {
    if (!player.actionStartPosition) return true;
    const dx = player.position[0] - player.actionStartPosition[0];
    const dz = player.position[2] - player.actionStartPosition[2];
    return dx * dx + dz * dz <= 0.35 * 0.35;
  }

  _plant(player) {
    this.state = BOMB_STATE.PLANTED;
    this.position = [...player.position];
    this.carriedBy = null;
    this.timer = Constants.BOMB_TIMER_SECONDS;
    this.plantedAt = Date.now();
    this.planterPlayerId = player.id;
    player.hasBomb = false;
    player.isPlanting = false;
    player.plantTimer = 0;
    player.actionStartPosition = null;
    player.money = Math.min(Constants.MAX_MONEY, player.money + 300);

    this.io && this.io.emit('event', {
      type: 'bombPlanted',
      position: this.position,
      timer: this.timer,
    });
  }

  _defuse(player) {
    this.state = BOMB_STATE.DEFUSED;
    this.timer = 0;
    player.isDefusing = false;
    player.defuseTimer = 0;
    player.actionStartPosition = null;
    player.money = Math.min(Constants.MAX_MONEY, player.money + 300);

    this.io && this.io.emit('event', {
      type: 'bombDefused',
      defuserId: player.id,
      defuserName: player.name,
    });
  }

  _explode() {
    // Kill all players within blast radius
    const blastRadius = 20;
    const allPlayers = this.gameState.getAllPlayers();

    for (const player of allPlayers) {
      if (!player.alive) continue;
      const dx = player.position[0] - this.position[0];
      const dy = player.position[1] - this.position[1];
      const dz = player.position[2] - this.position[2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (dist < blastRadius) {
        player.health = 0;
        player.alive = false;
        player.deaths++;
        player.hasBomb = false;
        player.isPlanting = false;
        player.isDefusing = false;
        player.plantTimer = 0;
        player.defuseTimer = 0;
      }
    }

    this.io && this.io.emit('event', {
      type: 'bombExploded',
      position: this.position,
    });
  }

  _isOnBombsite(position) {
    // Check A site
    if (position[0] >= 13 && position[0] <= 27 &&
        position[2] >= -31 && position[2] <= -19) {
      return true;
    }
    // Check B site
    if (position[0] >= -27 && position[0] <= -16 &&
        position[2] >= -4 && position[2] <= 9) {
      return true;
    }
    return false;
  }

  _isNearBomb(position) {
    const dx = position[0] - this.position[0];
    const dy = position[1] - this.position[1];
    const dz = position[2] - this.position[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz) < 3;
  }

  _findPlayer(id) {
    if (this.gameState.players.has(id)) return this.gameState.players.get(id);
    return this.gameState.bots.find(b => b.id === id) || null;
  }

  getSnapshot() {
    return {
      state: this.state,
      position: [...this.position],
      timer: this.timer,
      carriedBy: this.carriedBy,
    };
  }
}

module.exports = { BombManager, BOMB_STATE };
