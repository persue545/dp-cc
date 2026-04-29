const Constants = require('./Constants');

class EconomyManager {
  constructor(gameState) {
    this.gameState = gameState;
  }

  // Give money at the start of each round
  giveRoundStartMoney(lossStreak) {
    const allPlayers = this.gameState.getAllPlayers();

    for (const player of allPlayers) {
      const streak = lossStreak[player.team] || 0;
      let bonus = 0;

      if (streak > 0 && streak <= Constants.LOSS_BONUS.length) {
        bonus = Constants.LOSS_BONUS[streak - 1];
      }

      // Base income depends on team outcome from previous round
      // For round 1, everyone gets $800
      const baseIncome = this.gameState.roundNumber <= 1 ? 0 : (streak > 0 ? bonus : 3250);

      player.money = Math.min(
        Constants.MAX_MONEY,
        player.money + 1400 + baseIncome
      );
    }
  }

  // Calculate money changes after a round ends
  calculateRoundEndMoney(winningTeam, losingTeam, reason) {
    const allPlayers = this.gameState.getAllPlayers();

    for (const player of allPlayers) {
      if (!player.alive) {
        // Dead players get no objective bonus
        if (player.team === winningTeam) {
          player.money += 3250; // Win bonus
        }
      } else {
        // Alive players get bonus
        if (player.team === winningTeam) {
          player.money += 3500; // Win + survival bonus
        } else {
          // Surviving loser gets nothing extra
        }
      }

      // Defuse bonus
      if (reason === 'defuse' && player.team === Constants.TEAM_CT && player.defuseKit) {
        player.money = Math.min(Constants.MAX_MONEY, player.money + 300);
      }

      // Bomb plant bonus
      if (reason === 'bomb' && player.team === Constants.TEAM_T) {
        player.money = Math.min(Constants.MAX_MONEY, player.money + 300);
      }

      player.money = Math.min(Constants.MAX_MONEY, player.money);
    }
  }

  // Award kill money
  awardKillMoney(killerId, weaponType) {
    const allPlayers = this.gameState.getAllPlayers();
    const killer = allPlayers.find(p => p.id === killerId);
    if (!killer) return;

    let reward = Constants.KILL_REWARD_DEFAULT;
    switch (weaponType) {
      case 'smg': reward = Constants.KILL_REWARD_SMG; break;
      case 'shotgun': reward = Constants.KILL_REWARD_SHOTGUN; break;
    }

    killer.money = Math.min(Constants.MAX_MONEY, killer.money + reward);
  }

  // Reset everyone's money (match restart)
  resetAllMoney() {
    const allPlayers = this.gameState.getAllPlayers();
    for (const player of allPlayers) {
      player.money = Constants.START_MONEY;
    }
  }
}

module.exports = EconomyManager;
