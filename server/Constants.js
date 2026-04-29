// Shared constants between client and server

const Constants = {
  // Teams
  TEAM_T: 0,
  TEAM_CT: 1,

  // Hit groups
  HITGROUP_HEAD: 0,
  HITGROUP_CHEST: 1,
  HITGROUP_STOMACH: 2,
  HITGROUP_LEGS: 3,

  // Network
  SERVER_TICK_MS: 50,

  // Round timing (seconds)
  BUY_PHASE_SECONDS: 15,
  ROUND_TIME_SECONDS: 120,
  ROUND_END_FREEZE: 5,
  BOMB_TIMER_SECONDS: 40,

  // Plant/Defuse times (seconds)
  PLANT_TIME: 4,
  DEFUSE_TIME: 10,
  DEFUSE_TIME_WITH_KIT: 5,

  // Player physics
  GROUND_Y: 0,
  PLAYER_HEIGHT: 1.72,
  PLAYER_RADIUS: 0.32,
  PLAYER_EYE_HEIGHT: 1.62,
  PLAYER_CROUCH_EYE_HEIGHT: 1.05,
  GRAVITY: 20,
  JUMP_VELOCITY: 7,
  MAX_WALK_SPEED: 5.5,
  MAX_RUN_SPEED: 8.5,
  ACCELERATION: 40,
  FRICTION: 0.85,

  // Economy
  MAX_MONEY: 16000,
  START_MONEY: 800,
  MAX_PLAYERS: 20,
  KILL_REWARD_DEFAULT: 300,
  KILL_REWARD_SMG: 600,
  KILL_REWARD_SHOTGUN: 900,
  KILL_REWARD_KNIFE: 1500,
  LOSS_BONUS: [1400, 1900, 2400, 2900, 3400],

  // Weapon slots
  SLOT_PRIMARY: 0,
  SLOT_SECONDARY: 1,
  SLOT_MELEE: 2,
  SLOT_EQUIPMENT: 3,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Constants;
}
