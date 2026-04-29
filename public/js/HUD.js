export class HUD {
  constructor() {
    this.killFeedEntries = [];
    this.killFeedTimer = 0;
    this.buyCategory = 'pistols';
  }

  updateHealth(health, armor) {
    const healthText = document.getElementById('healthText');
    const healthFill = document.getElementById('healthFill');
    const armorText = document.getElementById('armorText');
    const armorFill = document.getElementById('armorFill');

    if (healthText) healthText.textContent = Math.max(0, Math.round(health));
    if (healthFill) {
      healthFill.style.width = Math.max(0, health) + '%';
      // Color based on health
      if (health > 60) healthFill.style.background = '#4caf50';
      else if (health > 30) healthFill.style.background = '#ff9800';
      else healthFill.style.background = '#f44336';
    }

    if (armorText) armorText.textContent = Math.max(0, Math.round(armor));
    if (armorFill) {
      armorFill.style.width = Math.max(0, armor) + '%';
    }
  }

  updateAmmo(magazine, reserve) {
    const ammoCurrent = document.getElementById('ammoCurrent');
    const ammoReserve = document.getElementById('ammoReserve');

    if (ammoCurrent) {
      ammoCurrent.textContent = magazine;
      // Flash red when low
      if (magazine <= 5 && magazine > 0) {
        ammoCurrent.style.color = '#ff9800';
      } else if (magazine === 0) {
        ammoCurrent.style.color = '#f44336';
      } else {
        ammoCurrent.style.color = '#fff';
      }
    }
    if (ammoReserve) {
      ammoReserve.textContent = '/ ' + reserve;
    }
  }

  updateWeaponName(name) {
    const weaponName = document.getElementById('weaponName');
    if (weaponName) {
      weaponName.textContent = name;
    }
  }

  updateRoundInfo(phase, timer) {
    const phaseEl = document.getElementById('roundPhase');
    const timerEl = document.getElementById('roundTimer');

    if (phaseEl) {
      if (this._i18n) {
        const phaseMap = {
          buy: this._i18n.t('game.buyPhase'),
          active: this._i18n.t('game.active'),
          round_end: this._i18n.t('game.roundEnd'),
          waiting: this._i18n.t('game.waiting'),
          'Buy Phase': this._i18n.t('game.buyPhase'),
          'Active': this._i18n.t('game.active'),
          'Round End': this._i18n.t('game.roundEnd'),
          'Waiting': this._i18n.t('game.waiting'),
        };
        phaseEl.textContent = phaseMap[phase] || phase;
      } else {
        phaseEl.textContent = phase;
      }
    }
    if (timerEl) {
      const mins = Math.floor(timer / 60);
      const secs = Math.floor(timer % 60);
      timerEl.textContent = mins + ':' + secs.toString().padStart(2, '0');
      if (timer <= 10 && timer > 0) {
        timerEl.style.color = '#f44336';
      } else {
        timerEl.style.color = '#fff';
      }
    }
  }

  updateMoney(money) {
    const moneyEl = document.getElementById('moneyPanel');
    if (moneyEl) {
      moneyEl.textContent = '$' + money;
    }
  }

  showBuyMenu(weapons, equipment, currentMoney, playerTeam) {
    const buyMenu = document.getElementById('buyMenu');
    const grid = document.getElementById('buyMenuGrid');
    if (!buyMenu || !grid) return;

    buyMenu.classList.remove('hidden');
    this._playerTeam = playerTeam;
    this._renderBuyGrid(weapons, equipment, currentMoney);

    // Tab switching
    const tabs = document.querySelectorAll('.buyTab');
    tabs.forEach(tab => {
      tab.onclick = () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.buyCategory = tab.dataset.cat;
        this._renderBuyGrid(weapons, equipment, currentMoney);
      };
    });
  }

  _renderBuyGrid(weapons, equipment, money) {
    const grid = document.getElementById('buyMenuGrid');
    if (!grid) return;
    grid.innerHTML = '';

    let items = [];
    if (this.buyCategory === 'equipment') {
      const allEq = Array.isArray(equipment) ? equipment : Object.values(equipment || {});
      items = allEq.filter(e => !e.team || e.team === 'both' || (this._playerTeam === 0 ? e.team === 't' : e.team === 'ct'));
    } else {
      const catMap = { pistols: 'pistol', rifles: 'rifle', smgs: 'smg', heavy: 'shotgun' };
      const cat = catMap[this.buyCategory] || this.buyCategory;
      const allWeapons = Array.isArray(weapons) ? weapons : Object.values(weapons || {});
      items = allWeapons.filter(w => {
        if (w.team !== 'both' && (this._playerTeam === 0 ? w.team !== 't' : w.team !== 'ct')) return false;
        if (cat === 'heavy') return w.type === 'shotgun' || w.type === 'sniper';
        return w.type === cat;
      });
    }

    for (const item of items) {
      const isEq = this.buyCategory === 'equipment';
      const type = isEq ? 'equipment' : 'weapon';
      const div = this._createBuyItem(item, money, type);
      grid.appendChild(div);
    }
  }

  _createBuyItem(item, money, type) {
    const div = document.createElement('div');
    div.className = 'buyItem';
    if (money < item.price) div.classList.add('cannotAfford');

    const stats = [];
    if (item.damage) stats.push(`DMG:${item.damage}`);
    if (item.fireRate) stats.push(`RPM:${item.fireRate}`);
    if (item.armorPenetration) stats.push(`AP:${Math.round(item.armorPenetration*100)}%`);

    div.innerHTML = `
      <div class="itemName">${item.name}</div>
      <div class="itemPrice">$${item.price}</div>
      <div class="itemStat">${stats.join(' ')}</div>
    `;

    div.addEventListener('click', () => {
      if (money >= item.price) {
        const event = new CustomEvent('buyItem', { detail: { itemId: item.id, type } });
        document.dispatchEvent(event);
      }
    });

    return div;
  }

  hideBuyMenu() {
    const buyMenu = document.getElementById('buyMenu');
    if (buyMenu) buyMenu.classList.add('hidden');
  }

  addKillFeed(killer, victim, weaponName, isHeadshot) {
    const feed = document.getElementById('killFeed');
    if (!feed) return;

    const entry = document.createElement('div');
    entry.className = 'killFeedEntry';
    entry.innerHTML = `
      <span class="killer">${killer}</span>
      <span style="color:#fff;"> ${this._i18n ? this._i18n.t('game.killed') : 'killed'} </span>
      <span class="victim">${victim}</span>
      <span class="weapon"> [${weaponName}]${isHeadshot ? ' HS' : ''}</span>
    `;

    feed.appendChild(entry);

    // Remove after animation
    setTimeout(() => {
      if (entry.parentNode) {
        entry.remove();
      }
    }, 5000);

    // Keep max 5 entries visible
    while (feed.children.length > 5) {
      feed.firstChild.remove();
    }
  }

  showDeathScreen(killerName, killerWeapon, aliveTeammates) {
    const deathScreen = document.getElementById('deathScreen');
    const deathInfo = document.getElementById('deathInfo');

    if (deathScreen) deathScreen.classList.remove('hidden');
    if (deathInfo) {
      if (this._i18n) {
        deathInfo.textContent = this._i18n.t('game.killedBy', { killer: killerName, weapon: killerWeapon });
      } else {
        deathInfo.textContent = `Killed by ${killerName} with ${killerWeapon}`;
      }
    }
  }

  hideDeathScreen() {
    const deathScreen = document.getElementById('deathScreen');
    if (deathScreen) deathScreen.classList.add('hidden');
  }

  showDamageIndicator() {
    const vignette = document.getElementById('damageVignette');
    if (vignette) {
      vignette.classList.remove('hidden');
      setTimeout(() => vignette.classList.add('hidden'), 150);
    }
  }

  showHitmarker(isHeadshot) {
    const hitmarker = document.getElementById('hitmarker');
    if (!hitmarker) return;

    hitmarker.classList.remove('hidden');
    if (isHeadshot) {
      hitmarker.style.border = '2px solid #ff0000';
    }

    setTimeout(() => {
      hitmarker.classList.add('hidden');
      hitmarker.style.border = '';
    }, 150);
  }

  showRoundResult(text, color) {
    const result = document.getElementById('roundResult');
    const resultText = document.getElementById('roundResultText');

    if (result) result.classList.remove('hidden');
    if (resultText) {
      resultText.textContent = text;
      resultText.style.color = color;
    }

    setTimeout(() => {
      if (result) result.classList.add('hidden');
    }, 3000);
  }

  updateMinimap(localPlayer, teammates, enemies, bombPos, bombsites) {
    const canvas = document.getElementById('minimap');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const mapScale = 2.2; // world units to pixels

    // Map offset (center of map)
    const mapCX = 0;
    const mapCZ = 0;

    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.fill();

    // Clip to circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.clip();

    // Draw bombsite areas
    if (bombsites) {
      for (const [name, site] of Object.entries(bombsites)) {
        const sx = w / 2 + (site.min[0] - mapCX) * mapScale;
        const sy = h / 2 + (site.min[2] - mapCZ) * mapScale;
        const sw = (site.max[0] - site.min[0]) * mapScale;
        const sh = (site.max[2] - site.min[2]) * mapScale;

        ctx.fillStyle = name === 'A' ? 'rgba(255, 87, 34, 0.3)' : 'rgba(33, 150, 243, 0.3)';
        ctx.fillRect(sx, sy, sw, sh);
      }
    }

    // Draw teammates
    if (teammates) {
      for (const tm of teammates) {
        const tx = w / 2 + (tm.position[0] - mapCX) * mapScale;
        const ty = h / 2 + (tm.position[2] - mapCZ) * mapScale;
        ctx.fillStyle = '#4caf50';
        ctx.beginPath();
        ctx.arc(tx, ty, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw enemies
    if (enemies) {
      for (const enemy of enemies) {
        const ex = w / 2 + (enemy.position[0] - mapCX) * mapScale;
        const ey = h / 2 + (enemy.position[2] - mapCZ) * mapScale;
        ctx.fillStyle = '#f44336';
        ctx.beginPath();
        ctx.arc(ex, ey, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw bomb
    if (bombPos) {
      const bx = w / 2 + (bombPos[0] - mapCX) * mapScale;
      const by = h / 2 + (bombPos[2] - mapCZ) * mapScale;
      ctx.fillStyle = '#ff9800';
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing effect
      ctx.strokeStyle = '#ff9800';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bx, by, 6 + Math.sin(Date.now() / 200) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw local player
    const px = w / 2 + (localPlayer.position[0] - mapCX) * mapScale;
    const py = h / 2 + (localPlayer.position[2] - mapCZ) * mapScale;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(px, py, 3, 0, Math.PI * 2);
    ctx.fill();

    // Local player direction indicator
    const angle = localPlayer.yaw || 0;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(
      px + Math.cos(-angle - Math.PI / 2) * 8,
      py + Math.sin(-angle - Math.PI / 2) * 8
    );
    ctx.stroke();

    ctx.restore();
  }

  hideScoreboard() {
    const sb = document.getElementById('scoreboard');
    if (sb) sb.classList.add('hidden');
  }

  showBombTimer(seconds) {
    const info = document.getElementById('bombInfo');
    const timer = document.getElementById('bombTimer');
    const status = document.getElementById('bombStatus');

    if (info) info.classList.remove('hidden');
    if (timer) {
      timer.textContent = seconds.toFixed(1) + 's';
      if (seconds <= 10) {
        timer.style.color = '#f44336';
      } else {
        timer.style.color = '#fff';
      }
    }
    if (status) status.textContent = this._i18n ? this._i18n.t('game.bombPlanted') : 'Bomb Planted';
  }

  hideBombTimer() {
    const info = document.getElementById('bombInfo');
    if (info) info.classList.add('hidden');
  }

  showActionProgress(progress, text) {
    const container = document.getElementById('actionProgress');
    const fill = document.getElementById('actionProgressFill');
    const label = document.getElementById('actionProgressText');

    if (container) container.classList.remove('hidden');
    if (fill) fill.style.width = (progress * 100) + '%';
    if (label) label.textContent = text;
  }

  hideActionProgress() {
    const container = document.getElementById('actionProgress');
    if (container) container.classList.add('hidden');
  }

  // Team alive counts and scores
  updateTeamStatus(tAlive, ctAlive, scoreT, scoreCT) {
    const aliveT = document.getElementById('aliveT');
    const aliveCT = document.getElementById('aliveCT');
    const scoreTEl = document.getElementById('scoreT');
    const scoreCTEl = document.getElementById('scoreCT');

    if (aliveT) {
      const span = aliveT.querySelector('span');
      aliveT.childNodes[0].textContent = tAlive + ' ';
      if (span && this._i18n) span.textContent = this._i18n.t('game.alive');
    }
    if (aliveCT) {
      const span = aliveCT.querySelector('span');
      aliveCT.childNodes[0].textContent = ctAlive + ' ';
      if (span && this._i18n) span.textContent = this._i18n.t('game.alive');
    }
    if (scoreTEl) scoreTEl.textContent = scoreT;
    if (scoreCTEl) scoreCTEl.textContent = scoreCT;
  }

  setI18n(i18n) {
    this._i18n = i18n;
  }

  // Show bomb carry indicator
  showBombIndicator(show) {
    const indicator = document.getElementById('bombIndicator');
    if (indicator) {
      indicator.classList.toggle('hidden', !show);
    }
  }

  // Show directional damage indicator
  showDamageDirection(angle) {
    const el = document.getElementById('damageDir');
    if (!el) return;
    el.classList.remove('hidden');
    el.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
    el.innerHTML = '<div style="position:absolute;top:0;left:50%;width:0;height:0;border-left:10px solid transparent;border-right:10px solid transparent;border-bottom:20px solid rgba(255,0,0,0.7);transform:translateX(-50%)"></div>';
    setTimeout(() => el.classList.add('hidden'), 800);
  }

  // Enhanced crosshair with movement/fire state
  updateCrosshair(moving = false, firing = false, spread = 0) {
    const crosshair = document.getElementById('crosshair');
    if (!crosshair) return;

    const baseSize = 18;
    const moveExtra = moving ? 8 : 0;
    const fireExtra = firing ? 12 : 0;
    const spreadExtra = spread * 400;
    const size = baseSize + moveExtra + fireExtra + spreadExtra;

    crosshair.style.width = size + 'px';
    crosshair.style.height = size + 'px';

    const gap = size / 2 - 1;
    const lines = crosshair.querySelectorAll('.ch-line');
    if (lines.length >= 4) {
      lines[0].style.top = '0px'; lines[0].style.height = (gap - 3) + 'px';
      lines[1].style.bottom = '0px'; lines[1].style.height = (gap - 3) + 'px';
      lines[2].style.left = '0px'; lines[2].style.width = (gap - 3) + 'px';
      lines[3].style.right = '0px'; lines[3].style.width = (gap - 3) + 'px';
    }
  }

  // Enhanced scoreboard with team sections
  showScoreboard(players, teamScores = null) {
    const sb = document.getElementById('scoreboard');
    const content = document.getElementById('scoreboardContent');
    if (!sb || !content) return;

    sb.classList.remove('hidden');

    const attackers = players.filter(p => p.team === 0);
    const defenders = players.filter(p => p.team === 1);

    let html = '';

    if (teamScores) {
      html += `<div style="text-align:center;margin-bottom:16px;font-size:24px;font-weight:900;letter-spacing:4px">
        <span style="color:#f59e0b">${teamScores[0] || 0}</span>
        <span style="color:#64748b;margin:0 8px">-</span>
        <span style="color:#3b82f6">${teamScores[1] || 0}</span>
      </div>`;
    }

    const attackersLabel = this._i18n ? this._i18n.t('scoreboard.attackers') : 'ATTACKERS';
    const defendersLabel = this._i18n ? this._i18n.t('scoreboard.defenders') : 'DEFENDERS';

    html += `<div class="scoreboardTeam">
      <h3 style="color:#f59e0b">${attackersLabel}</h3>
      ${this._renderScoreboardRows(attackers)}
    </div>`;
    html += `<div class="scoreboardTeam">
      <h3 style="color:#3b82f6">${defendersLabel}</h3>
      ${this._renderScoreboardRows(defenders)}
    </div>`;

    content.innerHTML = html;
  }

  _renderScoreboardRows(teamPlayers) {
    const nameLabel = this._i18n ? this._i18n.t('scoreboard.name') : 'Name';
    const killsLabel = this._i18n ? this._i18n.t('scoreboard.kills') : 'K';
    const deathsLabel = this._i18n ? this._i18n.t('scoreboard.deaths') : 'D';
    const moneyLabel = this._i18n ? this._i18n.t('scoreboard.money') : '$';
    let html = `<div class="scoreboardRow header">
      <div></div><div>${nameLabel}</div><div>${killsLabel}</div><div>${deathsLabel}</div><div>${moneyLabel}</div><div></div>
    </div>`;
    for (const p of teamPlayers) {
      const safeName = this._escapeHtml(p.name || '');
      html += `<div class="scoreboardRow">
        <div class="${p.alive ? 'alive' : 'dead'}">${p.alive ? '\u25CF' : '\u25CB'}</div>
        <div>${safeName}${p.isBot ? ' <span class="bot-tag">BOT</span>' : ''}</div>
        <div>${p.kills || 0}</div>
        <div>${p.deaths || 0}</div>
        <div>$${p.money || 0}</div>
        <div>${p.ping ? p.ping + 'ms' : ''}</div>
      </div>`;
    }
    return html;
  }

  _escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[ch]);
  }
}
