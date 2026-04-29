// Menu particle background
function _initMenuParticles() {
  const canvas = document.getElementById('bgParticles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const particles = [];
  for (let i = 0; i < 60; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -0.1 - Math.random() * 0.4,
      size: 0.5 + Math.random() * 1.5,
      opacity: 0.1 + Math.random() * 0.3,
      life: Math.random() * 600
    });
  }

  function animate() {
    if (!document.getElementById('joinScreen') || document.getElementById('joinScreen').style.display === 'none') return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.x += p.vx; p.y += p.vy; p.life--;
      if (p.y < -10 || p.life <= 0) {
        p.x = Math.random() * canvas.width;
        p.y = canvas.height + 10;
        p.life = 300 + Math.random() * 400;
        p.vy = -0.1 - Math.random() * 0.4;
      }
      if (p.x < -10) p.x = canvas.width + 10;
      if (p.x > canvas.width + 10) p.x = -10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200, 210, 230, ${p.opacity})`;
      ctx.fill();
    }
    requestAnimationFrame(animate);
  }
  animate();
  window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  });
}

import { Renderer } from './Renderer.js';
import { InputManager } from './InputManager.js';
import { CameraManager } from './CameraManager.js';
import { PlayerController } from './PlayerController.js';
import { MapBuilder } from './MapBuilder.js';
import { WeaponController } from './WeaponController.js';
import { HUD } from './HUD.js';
import { NetworkClient } from './NetworkClient.js';
import { EntityRenderer } from './EntityRenderer.js';
import { AudioManager } from './AudioManager.js';
import { I18N } from './i18n.js';
import { PLANT_TIME, DEFUSE_TIME, DEFUSE_TIME_WITH_KIT, SERVER_TICK_MS } from './MathUtils.js';

class Game {
  constructor() {
    this.renderer = new Renderer();
    this.input = new InputManager();
    this.cameraManager = new CameraManager(this.renderer.camera);
    this.playerController = new PlayerController();
    this.weaponController = new WeaponController(this.renderer.camera, this.cameraManager, this.renderer.scene);
    this.hud = new HUD();
    this.network = new NetworkClient();
    this.entityRenderer = new EntityRenderer(this.renderer.scene);
    this.audio = new AudioManager();

    this.mapBuilder = new MapBuilder(this.renderer.scene);
    this.playerId = null;
    this.playerTeam = 0;
    this.playerHealth = 100;
    this.playerArmor = 0;
    this.playerMoney = 800;
    this.isAlive = true;
    this.weaponDefs = {};
    this.roundPhase = 'waiting';
    this.roundTimer = 0;
    this.lastTime = performance.now();
    this.clock = 0;
    this.inputSeq = 0;
    this._prevOnGround = true;
    this.remotePlayers = [];
    this.remoteBots = [];
    this.bombData = null;
    this.buyMenuOpen = false;
    this.scoreboardOpen = false;
    this._lastInputSend = 0;
    this.teamScores = { 0: 0, 1: 0 };
    this.playerKills = 0;
    this.playerDeaths = 0;
    this._lastKillerName = '';
    this._lastKillerWeapon = '';
    this.selectedTeam = 'auto';
    this.selectedBots = 4;
    this.selectedDifficulty = 'normal';
    this.lastSelfSnapshot = null;
    this.inGame = false;
    this.serverInfo = null;
  }

  async start() {
    // Init i18n first
    await I18N.init();
    this.hud.setI18n(I18N);

    try {
      const resp = await fetch('/api/weapons');
      const data = await resp.json();
      this.weaponDefs = data.weapons;
      this.equipmentDefs = data.equipment;
      this.weaponController.loadWeaponDefs(data.weapons);
    } catch (e) { console.warn('Could not load weapons', e); }

    try {
      const mapResp = await fetch('/api/mapdata');
      const mapData = await mapResp.json();
      const collisionData = this.mapBuilder.build(mapData);
      this.playerController.setCollisionData(collisionData);
    } catch (e) {
      console.warn('Could not load map data', e);
      const collisionData = this.mapBuilder.build(null);
      this.playerController.setCollisionData(collisionData);
    }

    this._setupNetworkHandlers();
    await this._setupMenuUI();
    this._setupInputHandlers();
    this.lastTime = performance.now();
    requestAnimationFrame(this._loop.bind(this));
  }

  async _setupMenuUI() {
    const joinStatus = document.getElementById('joinStatus');
    const btnOffline = document.getElementById('btnOffline');
    const btnJoin = document.getElementById('btnJoin');
    const btnSettings = document.getElementById('btnSettings');
    const btnControls = document.getElementById('btnControls');
    const btnExit = document.getElementById('btnExit');
    const gameConfig = document.getElementById('gameConfig');
    const settingsPanel = document.getElementById('settingsPanel');
    const controlsPanel = document.getElementById('controlsPanel');
    const btnLaunch = document.getElementById('btnLaunch');
    const btnBack = document.getElementById('btnBack');
    const btnSettingsBack = document.getElementById('btnSettingsBack');
    const btnControlsBack = document.getElementById('btnControlsBack');
    const sensitivitySlider = document.getElementById('sensitivitySlider');
    const sensitivityValue = document.getElementById('sensitivityValue');
    const masterVolumeSlider = document.getElementById('masterVolumeSlider');
    const sfxVolumeSlider = document.getElementById('sfxVolumeSlider');
    const muteToggle = document.getElementById('muteToggle');
    const btnFullscreen = document.getElementById('btnFullscreen');
    const lanPanel = document.getElementById('lanPanel');
    const lanAddress = document.getElementById('lanAddress');
    const btnCopyLan = document.getElementById('btnCopyLan');

    const updateLanPanel = (info) => {
      this.serverInfo = info || this.serverInfo;
      const urls = (this.serverInfo && this.serverInfo.lanUrls) || [];
      if (!lanPanel || !lanAddress) return;
      if (urls.length > 0) {
        lanPanel.classList.remove('hidden');
        lanAddress.textContent = urls[0];
      } else {
        lanPanel.classList.remove('hidden');
        lanAddress.textContent = I18N.t('network.noLan');
      }
    };

    const copyLanAddress = async () => {
      const urls = (this.serverInfo && this.serverInfo.lanUrls) || [];
      if (urls.length === 0) return;
      try {
        await navigator.clipboard.writeText(urls[0]);
        joinStatus.textContent = I18N.t('network.copied');
        joinStatus.style.color = 'var(--green)';
      } catch (e) {
        joinStatus.textContent = urls[0];
        joinStatus.style.color = 'var(--orange)';
      }
    };

    if (btnCopyLan) {
      btnCopyLan.addEventListener('click', copyLanAddress);
    }

    // Team selection
    document.querySelectorAll('.teamCard').forEach(card => {
      card.addEventListener('click', () => {
        document.querySelectorAll('.teamCard').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        this.selectedTeam = card.dataset.team;
      });
    });

    // Bot count
    document.querySelectorAll('#botSelector .botCard').forEach(card => {
      card.addEventListener('click', () => {
        document.querySelectorAll('#botSelector .botCard').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        this.selectedBots = parseInt(card.dataset.bots);
      });
    });

    // Difficulty
    document.querySelectorAll('#diffSelector .botCard').forEach(card => {
      card.addEventListener('click', () => {
        document.querySelectorAll('#diffSelector .botCard').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        this.selectedDifficulty = card.dataset.diff;
      });
    });

    // Language cards
    document.querySelectorAll('.langCard').forEach(card => {
      card.addEventListener('click', () => {
        document.querySelectorAll('.langCard').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        I18N.setLang(card.dataset.lang).then(() => this._refreshLocalizedHud());
      });
    });
    // Set active lang card
    const curLang = I18N.getLang();
    document.querySelectorAll('.langCard').forEach(c => {
      c.classList.toggle('active', c.dataset.lang === curLang);
    });

    // Quality cards
    document.querySelectorAll('.qualityCard').forEach(card => {
      card.addEventListener('click', () => {
        document.querySelectorAll('.qualityCard').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
      });
    });

    // Sensitivity
    const savedSens = localStorage.getItem('bp_sensitivity') || '2.0';
    sensitivitySlider.value = parseFloat(savedSens);
    sensitivityValue.textContent = parseFloat(savedSens).toFixed(1);
    this.cameraManager.sensitivity = parseFloat(savedSens) * 0.001;
    sensitivitySlider.addEventListener('input', () => {
      const val = parseFloat(sensitivitySlider.value);
      sensitivityValue.textContent = val.toFixed(1);
      this.cameraManager.sensitivity = val * 0.001;
      localStorage.setItem('bp_sensitivity', String(val));
    });

    // Volume
    const savedMaster = localStorage.getItem('bp_masterVolume') || '50';
    const savedSfx = localStorage.getItem('bp_sfxVolume') || '70';
    const savedMuted = localStorage.getItem('bp_muted') === 'true';
    masterVolumeSlider.value = parseInt(savedMaster);
    sfxVolumeSlider.value = parseInt(savedSfx);
    if (muteToggle) muteToggle.checked = savedMuted;
    this.audio.setMasterVolume(parseInt(savedMaster) / 100);
    this.audio.setSfxVolume(parseInt(savedSfx) / 100);
    this.audio.setMuted(savedMuted);
    masterVolumeSlider.addEventListener('input', () => {
      const val = parseInt(masterVolumeSlider.value) / 100;
      this.audio.setMasterVolume(val);
      localStorage.setItem('bp_masterVolume', String(masterVolumeSlider.value));
    });
    sfxVolumeSlider.addEventListener('input', () => {
      const val = parseInt(sfxVolumeSlider.value) / 100;
      this.audio.setSfxVolume(val);
      localStorage.setItem('bp_sfxVolume', String(sfxVolumeSlider.value));
    });
    if (muteToggle) {
      muteToggle.addEventListener('change', () => {
        this.audio.setMuted(muteToggle.checked);
        localStorage.setItem('bp_muted', String(muteToggle.checked));
      });
    }
    if (btnFullscreen) {
      btnFullscreen.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      });
    }

    document.querySelectorAll('button, input').forEach(el => {
      el.addEventListener('click', () => this.audio.playUIClick());
      el.addEventListener('mouseenter', () => this.audio.playUIHover());
    });

    // Settings name input
    const savedName = localStorage.getItem('bp_nickname') || '';
    document.getElementById('settingsNameInput').value = savedName;
    document.getElementById('nameInput').value = savedName;
    document.getElementById('settingsNameInput').addEventListener('input', (e) => {
      document.getElementById('nameInput').value = e.target.value;
      localStorage.setItem('bp_nickname', e.target.value);
    });

    // Menu navigation
    btnOffline.addEventListener('click', () => {
      gameConfig.classList.remove('hidden');
      document.getElementById('menuButtons').classList.add('hidden');
      btnLaunch.setAttribute('data-i18n', 'menu.start');
      I18N.updatePage();
    });
    btnJoin.addEventListener('click', () => {
      gameConfig.classList.remove('hidden');
      document.getElementById('menuButtons').classList.add('hidden');
      btnLaunch.setAttribute('data-i18n', 'menu.join');
      I18N.updatePage();
    });
    btnSettings.addEventListener('click', () => {
      settingsPanel.classList.remove('hidden');
      document.getElementById('menuButtons').classList.add('hidden');
    });
    btnControls.addEventListener('click', () => {
      controlsPanel.classList.remove('hidden');
      document.getElementById('menuButtons').classList.add('hidden');
    });
    if (btnExit) {
      btnExit.addEventListener('click', () => {
        if (window.electronAPI && window.electronAPI.quit) {
          window.electronAPI.quit();
        } else {
          joinStatus.textContent = I18N.t('menu.pressEsc');
          joinStatus.style.color = 'var(--text-muted)';
        }
      });
    }
    btnBack.addEventListener('click', () => {
      gameConfig.classList.add('hidden');
      document.getElementById('menuButtons').classList.remove('hidden');
    });
    btnSettingsBack.addEventListener('click', () => {
      settingsPanel.classList.add('hidden');
      document.getElementById('menuButtons').classList.remove('hidden');
    });
    btnControlsBack.addEventListener('click', () => {
      controlsPanel.classList.add('hidden');
      document.getElementById('menuButtons').classList.remove('hidden');
    });

    // Name input Enter
    document.getElementById('nameInput').addEventListener('keydown', (e) => {
      if (e.code === 'Enter') btnLaunch.click();
    });

    // Connect to server
    btnLaunch.disabled = true;
    joinStatus.textContent = I18N.t('menu.connecting');
    joinStatus.style.color = 'var(--orange)';

    try {
      await this.network.connect();
      try {
        const infoResp = await fetch('/api/server-info');
        if (infoResp.ok) updateLanPanel(await infoResp.json());
      } catch (e) {
        // LAN info is optional for browser-only use.
      }
      btnLaunch.disabled = false;
      joinStatus.textContent = I18N.t('menu.connected');
      joinStatus.style.color = 'var(--green)';
    } catch (err) {
      btnLaunch.disabled = false;
      joinStatus.textContent = I18N.t('menu.linkFailed');
      joinStatus.style.color = 'var(--red)';
      return;
    }

    this.network.on('joinRejected', (data) => {
      btnLaunch.disabled = false;
      joinStatus.textContent = data && data.reason === 'serverFull'
        ? I18N.t('error.serverFull')
        : I18N.t('error.joinFailed');
      joinStatus.style.color = 'var(--red)';
      this.input.setPointerLockEnabled(false);
    });

    // Launch game
    btnLaunch.addEventListener('click', () => {
      if (!this.network.socket || !this.network.connected) return;
      const name = document.getElementById('nameInput').value.trim() || I18N.t('menu.operatorDefault');
      localStorage.setItem('bp_nickname', name);
      btnLaunch.disabled = true;
      joinStatus.textContent = I18N.t('menu.deploying');
      joinStatus.style.color = 'var(--orange)';
      // Determine if offline (from which button was originally clicked)
      const isOffline = btnLaunch.getAttribute('data-i18n') === 'menu.start';
      this.network.socket.emit('join', {
        name, team: this.selectedTeam,
        botCount: this.selectedBots,
        botDifficulty: this.selectedDifficulty,
        offline: isOffline,
      });
    });

    // Electron menu actions
    if (window.electronAPI) {
      window.electronAPI.onMenuAction((action, value) => {
        if (action === 'mainMenu') location.reload();
        if (action === 'restart') location.reload();
        if (action === 'lanCopied') {
          joinStatus.textContent = `${I18N.t('network.copied')}: ${value || ''}`;
          joinStatus.style.color = 'var(--green)';
        }
      });
      window.electronAPI.onLangChange((lang) => {
        I18N.setLang(lang).then(() => this._refreshLocalizedHud());
      });
      if (window.electronAPI.onServerInfo) {
        window.electronAPI.onServerInfo(updateLanPanel);
      }
      if (window.electronAPI.getServerInfo) {
        window.electronAPI.getServerInfo().then(updateLanPanel).catch(() => {});
      }
    }
  }

  _refreshLocalizedHud() {
    if (this.roundPhase) {
      this.hud.updateRoundInfo(this.roundPhase, this.roundTimer || 0);
    }

    if (this.bombData && this.bombData.state === 'planted') {
      this.hud.showBombTimer(this.bombData.timer || 0);
    }

    if (this.scoreboardOpen) {
      const allPlayers = [...this.remotePlayers, ...this.remoteBots];
      const self = this.lastSelfSnapshot ? {
        ...this.lastSelfSnapshot,
        id: this.playerId,
        name: this.lastSelfSnapshot.name || localStorage.getItem('bp_nickname') || I18N.t('scoreboard.you'),
      } : {
        id: this.playerId,
        name: localStorage.getItem('bp_nickname') || I18N.t('scoreboard.you'),
        team: this.playerTeam,
        kills: this.playerKills,
        deaths: this.playerDeaths,
        money: this.playerMoney,
        alive: this.isAlive,
        isBot: false,
      };
      allPlayers.push(self);
      this.hud.showScoreboard(allPlayers, this.teamScores);
    }

    if (this.buyMenuOpen) {
      this.hud.showBuyMenu(Object.values(this.weaponDefs), this.equipmentDefs || {}, this.playerMoney, this.playerTeam);
    }
  }

  _setupNetworkHandlers() {
    this.network.on('init', (data) => {
      if (!data) return;
      this.playerId = data.playerId;
      this.playerTeam = data.team;
      this.playerMoney = data.money;
      this.playerController.resetPosition(data.position);

      for (const [slot, weaponId] of Object.entries(data.inventory)) {
        this.weaponController.giveWeapon(weaponId);
      }
      for (const [weaponId, ammo] of Object.entries(data.ammo)) {
        this.weaponController.magazineAmmo[weaponId] = ammo.magazine;
        this.weaponController.reserveAmmo[weaponId] = ammo.reserve;
      }
      if (typeof data.currentSlot !== 'undefined') {
        this.weaponController.switchToSlot(data.currentSlot);
      }
      this.inGame = true;

      this.hud.updateHealth(100, 0);
      this.hud.updateMoney(data.money);
      if (data.roundState) {
        this.roundPhase = data.roundState.phase || this.roundPhase;
        this.roundTimer = data.roundState.phaseTime || 0;
        this.hud.updateRoundInfo(this.roundPhase, this.roundTimer);
      }

      const joinScreen = document.getElementById('joinScreen');
      joinScreen.classList.add('fading');
      setTimeout(() => { joinScreen.style.display = 'none'; }, 500);
      document.getElementById('lockPrompt').style.display = 'block';
      this.input.setPointerLockEnabled(true);
    });

    this.network.on('snapshot', (data) => {
      if (!data) return;
      this.remotePlayers = data.players || [];
      this.remoteBots = data.bots || [];
      this.bombData = data.bomb;
      this.lastSelfSnapshot = data.self || null;

      if (data.self) {
        this.playerHealth = data.self.health;
        this.playerArmor = data.self.armor;
        this.isAlive = data.self.alive;
        this.playerMoney = data.self.money;
        this.playerKills = data.self.kills || 0;
        this.playerDeaths = data.self.deaths || 0;

        if (data.self.alive && data.self.position) {
          this.playerController.reconcile(data.self.position, data.self.velocity);
        }

        if (data.self.isPlanting || data.self.isDefusing) {
          const progress = data.self.isPlanting
            ? Math.min(1, (data.self.plantTimer || 0) / PLANT_TIME)
            : Math.min(1, (data.self.defuseTimer || 0) / (data.self.defuseKit ? DEFUSE_TIME_WITH_KIT : DEFUSE_TIME));
          const label = data.self.isPlanting ? I18N.t('game.planting') : I18N.t('game.defusing');
          this.hud.showActionProgress(progress, label);
        } else {
          this.hud.hideActionProgress();
        }

        if (!data.self.alive) {
          this.hud.showDeathScreen(this._lastKillerName, this._lastKillerWeapon, 0);
        } else {
          this.hud.hideDeathScreen();
        }

        this.hud.updateHealth(this.playerHealth, this.playerArmor);
        this.hud.updateMoney(this.playerMoney);

        if (data.roundState) {
          this.roundPhase = data.roundState.phase || data.roundState.phaseName || this.roundPhase;
          this.roundTimer = data.roundState.phaseTime || 0;
          this.hud.updateRoundInfo(data.roundState.phase || data.roundState.phaseName || '', data.roundState.phaseTime || 0);
        }

        if (data.teamScores) {
          this.teamScores = data.teamScores;
          const tAlive = (data.players || []).filter(p => p.team === 0 && p.alive).length
                       + (data.bots || []).filter(b => b.team === 0 && b.alive).length;
          const ctAlive = (data.players || []).filter(p => p.team === 1 && p.alive).length
                        + (data.bots || []).filter(b => b.team === 1 && b.alive).length;
          this.hud.updateTeamStatus(tAlive, ctAlive, data.teamScores[0] || 0, data.teamScores[1] || 0);
        }

        this.hud.showBombIndicator(!!(data.self && data.self.hasBomb));
      }

      this.entityRenderer.updateEntities(this.remotePlayers, this.remoteBots);
      this.entityRenderer.updateBomb(this.bombData);

      const localPlayer = { position: this.playerController.position, yaw: this.cameraManager.yaw };
      const teammates = [];
      const enemies = [];
      for (const p of this.remotePlayers) {
        (p.team === this.playerTeam ? teammates : enemies).push(p);
      }
      for (const bot of this.remoteBots) {
        (bot.team === this.playerTeam ? teammates : enemies).push(bot);
      }
      this.hud.updateMinimap(localPlayer, teammates, enemies, this.bombData ? this.bombData.position : null);
    });

    this.network.on('shootResult', (result, ammo) => {
      if (result && result.hit) {
        this.hud.showHitmarker(result.isHeadshot);
        this.audio.playHit(result.isHeadshot);
      }
      if (ammo) {
        const cw = this.weaponController.getCurrentWeapon();
        if (cw) {
          this.weaponController.magazineAmmo[cw] = ammo.magazine;
          this.weaponController.reserveAmmo[cw] = ammo.reserve;
        }
      }
    });

    this.network.on('reloaded', (ammo) => {
      if (ammo) {
        const cw = this.weaponController.getCurrentWeapon();
        if (cw) {
          this.weaponController.magazineAmmo[cw] = ammo.magazine;
          this.weaponController.reserveAmmo[cw] = ammo.reserve;
        }
      }
    });

    this.network.on('weaponSwitched', () => {});

    this.network.on('moneyUpdate', (money) => {
      this.playerMoney = money;
      this.hud.updateMoney(money);
      if (this.buyMenuOpen) {
        this.hud.showBuyMenu(Object.values(this.weaponDefs), this.equipmentDefs || {}, this.playerMoney, this.playerTeam);
      }
    });

    this.network.on('itemPurchased', (data) => {
      if (!data) return;
      if (data.itemType === 'weapon' && data.itemId) {
        this.weaponController.giveWeapon(data.itemId);
        if (data.ammo) {
          this.weaponController.magazineAmmo[data.itemId] = data.ammo.magazine;
          this.weaponController.reserveAmmo[data.itemId] = data.ammo.reserve;
        }
      }
      if (typeof data.money === 'number') {
        this.playerMoney = data.money;
        this.hud.updateMoney(data.money);
      }
      if (typeof data.armor === 'number') {
        this.playerArmor = data.armor;
        this.hud.updateHealth(this.playerHealth, this.playerArmor);
      }
      if (this.buyMenuOpen) {
        this.hud.showBuyMenu(Object.values(this.weaponDefs), this.equipmentDefs || {}, this.playerMoney, this.playerTeam);
      }
    });

    this.network.on('kill', (eventData) => {
      this.hud.addKillFeed(eventData.killerName, eventData.victimName, eventData.weaponName, eventData.isHeadshot);
      if (eventData.victimId === this.playerId) {
        this._lastKillerName = eventData.killerName;
        this._lastKillerWeapon = eventData.weaponName;
      }
    });
    this.network.on('damage', (eventData) => {
      this.hud.showDamageIndicator();
      if (eventData && Array.isArray(eventData.direction)) {
        const [dx, , dz] = eventData.direction;
        this.hud.showDamageDirection(Math.atan2(-dx, -dz));
      }
    });
    this.network.on('roundStart', () => {
      this.isAlive = true;
      this._lastKillerName = '';
      this._lastKillerWeapon = '';
      this.hud.hideDeathScreen();
      this.hud.updateHealth(100, 0);
      this.audio.playRoundStart();
    });
    this.network.on('roundEnd', (eventData) => {
      const winTeam = eventData.winningTeam;
      const color = winTeam === this.playerTeam ? '#4caf50' : '#f44336';
      const resultText = winTeam === 0 ? I18N.t('game.attackersWin') : I18N.t('game.defendersWin');
      this.hud.showRoundResult(resultText, color);
      if (winTeam === this.playerTeam) this.audio.playRoundWin();
      else this.audio.playRoundLose();
    });
    this.network.on('bombPlanted', (eventData) => {
      this.bombData = { ...(this.bombData || {}), state: 'planted', timer: eventData.timer, position: eventData.position || (this.bombData && this.bombData.position) };
      this.hud.showBombTimer(eventData.timer);
      this.audio.playBombBeep();
    });
    this.network.on('bombDefused', () => {
      if (this.bombData) this.bombData = { ...this.bombData, state: 'defused', timer: 0 };
      this.hud.hideBombTimer();
    });
    this.network.on('bombExploded', () => {
      if (this.bombData) this.bombData = { ...this.bombData, state: 'exploded', timer: 0 };
      this.hud.hideBombTimer();
    });
    this.network.on('bombBeep', (eventData) => {
      if (this.bombData) this.bombData = { ...this.bombData, timer: eventData.timer };
      this.hud.showBombTimer(eventData.timer);
    });
    this.network.on('phaseUpdate', (eventData) => {
      this.roundPhase = eventData.phase || eventData.phaseLabel || 'waiting';
      this.roundTimer = eventData.timer || 0;
      this.hud.updateRoundInfo(eventData.phase || eventData.phaseLabel || '', eventData.timer);
    });
  }

  _setupInputHandlers() {
    document.addEventListener('keydown', (e) => {
      if (e.code === 'KeyB' && this.inGame && this.isAlive) {
        if (this.roundPhase !== 'buy') return;
        this.buyMenuOpen = !this.buyMenuOpen;
        if (this.buyMenuOpen) {
          this.input.setPointerLockEnabled(false);
          this.hud.showBuyMenu(Object.values(this.weaponDefs), this.equipmentDefs || {}, this.playerMoney, this.playerTeam);
        } else {
          this.input.setPointerLockEnabled(true);
          this.hud.hideBuyMenu();
        }
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        this.scoreboardOpen = true;
        const allPlayers = [...this.remotePlayers, ...this.remoteBots];
        const self = this.lastSelfSnapshot ? {
          ...this.lastSelfSnapshot,
          id: this.playerId,
          name: this.lastSelfSnapshot.name || localStorage.getItem('bp_nickname') || I18N.t('scoreboard.you'),
        } : {
          id: this.playerId,
          name: localStorage.getItem('bp_nickname') || I18N.t('scoreboard.you'),
          team: this.playerTeam,
          kills: this.playerKills,
          deaths: this.playerDeaths,
          money: this.playerMoney,
          alive: this.isAlive,
          isBot: false,
        };
        allPlayers.push(self);
        this.hud.showScoreboard(allPlayers, this.teamScores);
      }
      if (e.code === 'KeyE' && this.isAlive) {
        this.network.socket && this.network.socket.emit('action');
      }
      if (e.code === 'Escape') {
        this.buyMenuOpen = false;
        this.hud.hideBuyMenu();
        this.scoreboardOpen = false;
        this.hud.hideScoreboard();
        this.input.setPointerLockEnabled(true);
        this.input.releasePointerLock();
      }
    });

    document.addEventListener('keyup', (e) => {
      if (e.code === 'Tab') {
        this.scoreboardOpen = false;
        this.hud.hideScoreboard();
      }
      if (e.code === 'KeyE') {
        this.network.socket && this.network.socket.emit('cancelAction');
      }
    });

    document.addEventListener('buyItem', (e) => {
      const { itemId, type } = e.detail;
      this.network.sendBuy(itemId, type);
    });
  }

  _loop(now) {
    requestAnimationFrame(this._loop.bind(this));
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (dt > 0.1) dt = 0.1;
    this.clock += dt;

    const mouseDelta = this.input.consumeMouseDelta();
    const playerPos = this.playerController.position;
    const isCrouching = this.playerController.crouching;
    const onGround = this.playerController.onGround;

    // Camera
    this.cameraManager.update(dt, mouseDelta, playerPos, isCrouching, onGround);

    // Landing
    if (this._prevOnGround === false && onGround === true) {
      const fallSpeed = Math.abs(this.playerController.velocity[1]);
      if (fallSpeed > 2) {
        this.cameraManager.addLandingImpact(Math.min(fallSpeed / 8, 1.2));
      }
    }
    this._prevOnGround = onGround;

    // Player movement
    const camYawPitch = this.cameraManager.getYawPitch();
    const controlsActive = this.inGame && this.isAlive && !this.buyMenuOpen && !this.scoreboardOpen && this.input.isLocked;
    if (controlsActive) {
      this.playerController.update(dt, this.input, camYawPitch.yaw);
    }

    // Weapon input (all handled here, not duplicated in WeaponController)
    if (controlsActive) {
      const def = this.weaponDefs[this.weaponController.getCurrentWeapon()];

      // Fire
      const wantFire = this.input.consumeMouseLeft();
      if (wantFire && def) {
        const result = this.weaponController.fire(playerPos);
        if (result) {
          const dir = this.cameraManager.getForwardDirection();
          const origin = this.cameraManager.camera.position.toArray();
          this.network.sendShoot(origin, dir, this.weaponController.getCurrentWeapon());
          this.audio.playGunshot(def.type);
        }
      } else {
        this.weaponController.releaseFire();
      }

      // Scope toggle
      if (this.input.consumeMouseRight()) {
        if (def && def.hasScope) {
          this.weaponController.toggleScope();
        }
      }

      // Reload
      if (this.input.consumeKeyDown('KeyR')) {
        const cw = this.weaponController.getCurrentWeapon();
        if (cw) {
          const wDef = this.weaponDefs[cw];
          if (wDef && this.weaponController.magazineAmmo[cw] < wDef.magazineSize
              && this.weaponController.reserveAmmo[cw] > 0) {
            this.weaponController.startReload();
            this.network.sendReload();
            this.audio.playReload();
          }
        }
      }

      // Weapon switch
      if (this.input.consumeKeyDown('Digit1')) {
        if (this.weaponController.switchToSlot(0)) this.network.sendSwitchWeapon(0);
      }
      if (this.input.consumeKeyDown('Digit2')) {
        if (this.weaponController.switchToSlot(1)) this.network.sendSwitchWeapon(1);
      }
      if (this.input.consumeKeyDown('Digit3')) {
        if (this.weaponController.switchToSlot(2)) this.network.sendSwitchWeapon(2);
      }

      // Scroll wheel weapon switch
      const scroll = this.input.consumeScrollDelta();
      if (scroll !== 0) {
        const slots = [0, 1, 2];
        const curIdx = slots.indexOf(this.weaponController.currentSlot);
        if (scroll < 0) {
          for (let i = 1; i <= 3; i++) {
            const s = (curIdx + i) % 3;
            if (this.weaponController.switchToSlot(s)) { this.network.sendSwitchWeapon(s); break; }
          }
        } else {
          for (let i = 1; i <= 3; i++) {
            const s = (curIdx - i + 3) % 3;
            if (this.weaponController.switchToSlot(s)) { this.network.sendSwitchWeapon(s); break; }
          }
        }
      }

      // Update weapon animation
      this.weaponController.updateAnimation(dt, this.playerController.velocity);
    }

    // Send input to server
    if (this.clock - (this._lastInputSend || 0) > SERVER_TICK_MS / 1000) {
      this._lastInputSend = this.clock;
      this.network.sendInput({
        yaw: camYawPitch.yaw,
        pitch: camYawPitch.pitch,
        keys: controlsActive ? { ...this.input.keys } : {},
        position: this.playerController.position,
        velocity: this.playerController.velocity,
        seq: this.inputSeq++,
        crouching: controlsActive ? this.playerController.crouching : false,
      });
    }

    // HUD updates
    const ammo = this.weaponController.getCurrentAmmo();
    this.hud.updateAmmo(ammo.magazine, ammo.reserve);
    this.hud.updateWeaponName(this.weaponController.getCurrentWeaponName());

    const hSpeed = Math.sqrt(
      this.playerController.velocity[0] ** 2 + this.playerController.velocity[2] ** 2
    );
    const isMoving = hSpeed > 0.5;
    this.hud.updateCrosshair(isMoving, this.weaponController.isFiring, this.weaponController.currentSpread);

    // Footstep
    if (hSpeed > 0.5 && this.playerController.onGround && this.isAlive) {
      this.audio.playFootstep(hSpeed);
    }

    // Render
    this.entityRenderer.update(dt);
    this.renderer.render();
  }
}

_initMenuParticles();
const game = new Game();
game.start();
