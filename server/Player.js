const Constants = require('./Constants');

class Player {
  constructor(id, name, team) {
    this.id = id;
    this.name = name || 'Player';
    this.team = team; // TEAM_T or TEAM_CT
    this.position = [0, 0, 0];
    this.velocity = [0, 0, 0];
    this.yaw = 0;
    this.pitch = 0;
    this.health = 100;
    this.armor = 0;
    this.hasHelmet = false;
    this.alive = true;
    this.money = Constants.START_MONEY;
    this.kills = 0;
    this.deaths = 0;
    this.assists = 0;
    this.mvp = 0;

    // Weapon inventory
    this.inventory = {};  // slot -> weaponId
    this.currentSlot = 1; // start with pistol
    this.ammo = {};       // weaponId -> { magazine, reserve }
    this.fragGrenades = 0;
    this.smokeGrenades = 0;
    this.flashGrenades = 0;
    this.defuseKit = false;

    // Bomb
    this.hasBomb = false;

    // Action state
    this.isPlanting = false;
    this.isDefusing = false;
    this.plantTimer = 0;
    this.defuseTimer = 0;
    this.actionStartPosition = null;

    // Shooting
    this.lastFireTime = 0;
    this.recoilIndex = 0;
    this.isBot = false;

    // Movement
    this.onGround = true;
    this.crouching = false;
  }

  getEyePosition() {
    const eyeHeight = this.crouching ? Constants.PLAYER_CROUCH_EYE_HEIGHT : Constants.PLAYER_EYE_HEIGHT;
    return [this.position[0], this.position[1] + eyeHeight, this.position[2]];
  }

  getForwardDirection() {
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    return [-sinY * cosP, sinP, -cosY * cosP];
  }

  takeDamage(amount, hitGroup) {
    if (!this.alive) return { damage: 0, killed: false };

    let damage = amount;

    // Headshot multiplier
    if (hitGroup === Constants.HITGROUP_HEAD) {
      damage *= 4;
    }

    // Armor reduction
    if (this.armor > 0) {
      const armorDamage = damage * 0.5;
      const healthDamage = damage * 0.5;
      const actualArmorDamage = Math.min(this.armor, armorDamage);
      this.armor -= actualArmorDamage;
      damage = healthDamage + (armorDamage - actualArmorDamage);
    }

    damage = Math.round(damage);
    this.health -= damage;

    let killed = false;
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      this.deaths++;
      this.hasBomb = false;
      this.isPlanting = false;
      this.isDefusing = false;
      this.plantTimer = 0;
      this.defuseTimer = 0;
      this.actionStartPosition = null;
      killed = true;
    }

    return { damage, killed };
  }

  resetForNewRound() {
    this.health = 100;
    this.armor = 0;
    this.hasHelmet = false;
    this.alive = true;
    this.velocity = [0, 0, 0];
    this.onGround = true;
    this.hasBomb = false;
    this.isPlanting = false;
    this.isDefusing = false;
    this.plantTimer = 0;
    this.defuseTimer = 0;
    this.actionStartPosition = null;
    this.recoilIndex = 0;
    this.crouching = false;
    // Keep inventory and money (economy carries over)
  }

  resetAll() {
    this.health = 100;
    this.armor = 0;
    this.hasHelmet = false;
    this.alive = true;
    this.velocity = [0, 0, 0];
    this.onGround = true;
    this.money = Constants.START_MONEY;
    this.kills = 0;
    this.deaths = 0;
    this.assists = 0;
    this.inventory = {};
    this.currentSlot = 1;
    this.ammo = {};
    this.recoilIndex = 0;
    this.hasBomb = false;
    this.isPlanting = false;
    this.isDefusing = false;
    this.plantTimer = 0;
    this.defuseTimer = 0;
    this.actionStartPosition = null;
    this.defuseKit = false;
  }

  getSnapshot() {
    return {
      id: this.id,
      name: this.name,
      team: this.team,
      position: [...this.position],
      velocity: [...this.velocity],
      yaw: this.yaw,
      pitch: this.pitch,
      health: this.health,
      armor: this.armor,
      alive: this.alive,
      currentWeapon: this.inventory[this.currentSlot] || null,
      hasBomb: this.hasBomb,
      kills: this.kills,
      deaths: this.deaths,
      money: this.money,
      crouching: this.crouching,
      isPlanting: this.isPlanting,
      isDefusing: this.isDefusing,
      plantTimer: this.plantTimer,
      defuseTimer: this.defuseTimer,
      defuseKit: this.defuseKit,
      isBot: this.isBot,
    };
  }
}

module.exports = Player;
