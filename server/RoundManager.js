const Constants = require('./Constants');

const PHASE = {
  WAITING: 'waiting',
  BUY: 'buy',
  ACTIVE: 'active',
  ROUND_END: 'round_end',
};

class RoundManager {
  constructor(gameState, io) {
    this.gameState = gameState;
    this.io = io;
    this.phase = PHASE.WAITING;
    this.phaseTimer = 0;
    this.roundNumber = 0;
    this.teamScores = { [Constants.TEAM_T]: 0, [Constants.TEAM_CT]: 0 };
    this.lossStreak = { [Constants.TEAM_T]: 0, [Constants.TEAM_CT]: 0 };
    this.bomb = null; // Will be set by BombManager
    this.economyManager = null; // Set externally
    this._botBuyingDone = false;
    this.gameState.teamScores = { ...this.teamScores };
  }

  setBombManager(bombManager) {
    this.bomb = bombManager;
  }

  setEconomyManager(economyManager) {
    this.economyManager = economyManager;
  }

  startMatch() {
    this.teamScores = { [Constants.TEAM_T]: 0, [Constants.TEAM_CT]: 0 };
    this.gameState.teamScores = { ...this.teamScores };
    this.lossStreak = { [Constants.TEAM_T]: 0, [Constants.TEAM_CT]: 0 };
    this.roundNumber = 0;
    this._startNewRound();
  }

  update(dt) {
    this.phaseTimer -= dt;

    switch (this.phase) {
      case PHASE.WAITING:
        // Auto-start after 5 seconds
        if (this.phaseTimer <= 0 && this.gameState.getAllPlayers().length > 0) {
          this.startMatch();
        }
        break;

      case PHASE.BUY:
        if (this.phaseTimer <= 0) {
          this._startActive();
        }
        break;

      case PHASE.ACTIVE:
        // Check win conditions
        this._checkWinConditions();
        if (this.phaseTimer <= 0) {
          // Time ran out, CT wins if bomb not planted
          if (!this._isBombPlanted()) {
            this._endRound(Constants.TEAM_CT, 'time');
          }
        }
        break;

      case PHASE.ROUND_END:
        if (this.phaseTimer <= 0) {
          this._startNewRound();
        }
        break;
    }
  }

  _startNewRound() {
    this.roundNumber++;
    this._botBuyingDone = false;

    // Reset game state
    this.gameState.resetRound();

    // Reset bomb
    if (this.bomb) {
      this.bomb.reset();
    }

    // Give round start money
    if (this.economyManager) {
      this.economyManager.giveRoundStartMoney(this.lossStreak);
    }

    // Start buy phase
    this.phase = PHASE.BUY;
    this.phaseTimer = Constants.BUY_PHASE_SECONDS;

    // Assign bomb to random T
    this._assignBomb();

    this._broadcastPhase(this.phaseTimer);
    this._broadcastEvent('roundStart', {
      roundNumber: this.roundNumber,
      teamScores: this.teamScores,
    });
  }

  _startActive() {
    this.phase = PHASE.ACTIVE;
    this.phaseTimer = Constants.ROUND_TIME_SECONDS;
    this._broadcastPhase(this.phaseTimer);
  }

  _checkWinConditions() {
    const tAlive = this.gameState.getAliveCount(Constants.TEAM_T);
    const ctAlive = this.gameState.getAliveCount(Constants.TEAM_CT);

    // All T dead, unless the planted bomb still needs to be resolved.
    if (tAlive === 0 && this._teamHasParticipants(Constants.TEAM_T) && !this._isBombPlanted()) {
      this._endRound(Constants.TEAM_CT, 'elimination');
      return;
    }

    // All CT dead
    if (ctAlive === 0 && this._teamHasParticipants(Constants.TEAM_CT)) {
      this._endRound(Constants.TEAM_T, 'elimination');
      return;
    }

    // Bomb exploded
    if (this.bomb && this.bomb.state === 'exploded') {
      this._endRound(Constants.TEAM_T, 'bomb');
      return;
    }

    // Bomb defused
    if (this.bomb && this.bomb.state === 'defused') {
      this._endRound(Constants.TEAM_CT, 'defuse');
      return;
    }
  }

  _endRound(winningTeam, reason) {
    const losingTeam = winningTeam === Constants.TEAM_T ? Constants.TEAM_CT : Constants.TEAM_T;

    this.teamScores[winningTeam]++;
    this.gameState.teamScores = { ...this.teamScores };
    this.lossStreak[winningTeam] = 0;
    this.lossStreak[losingTeam]++;

    // Calculate economy
    if (this.economyManager) {
      this.economyManager.calculateRoundEndMoney(winningTeam, losingTeam, reason);
    }

    this.phase = PHASE.ROUND_END;
    this.phaseTimer = Constants.ROUND_END_FREEZE;

    this._broadcastPhase(this.phaseTimer);
    this._broadcastEvent('roundEnd', {
      winningTeam,
      losingTeam,
      reason,
      teamScores: this.teamScores,
    });

    // Check match end (first to 16)
    if (this.teamScores[winningTeam] >= 16) {
      this._broadcastEvent('matchEnd', {
        winningTeam,
        teamScores: this.teamScores,
      });
    }
  }

  _assignBomb() {
    const tPlayers = this.gameState.getAlivePlayers(Constants.TEAM_T);
    if (tPlayers.length === 0) return;

    // Give bomb to random T player
    const carrier = tPlayers[Math.floor(Math.random() * tPlayers.length)];
    carrier.hasBomb = true;

    if (this.bomb) {
      this.bomb.assignToPlayer(carrier.id);
    }
  }

  _isBombPlanted() {
    return !!(this.bomb && this.bomb.state === 'planted');
  }

  _teamHasParticipants(team) {
    return this.gameState.getAllPlayers().some(p => p.team === team);
  }

  _broadcastPhase(timer) {
    this.io && this.io.emit('event', {
      type: 'phaseUpdate',
      phase: this.phase,
      timer: timer,
    });
  }

  _broadcastEvent(type, data) {
    this.io && this.io.emit('event', { type, ...data });
  }

  getPhase() {
    return {
      phase: this.phase,
      phaseTime: this.phaseTimer,
      roundNumber: this.roundNumber,
      teamScores: this.teamScores,
    };
  }

  isBuyPhase() {
    return this.phase === PHASE.BUY;
  }

  isActivePhase() {
    return this.phase === PHASE.ACTIVE;
  }
}

module.exports = { RoundManager, PHASE };
