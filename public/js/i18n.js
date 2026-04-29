// i18n - Internationalization module for Breach Point
// Supports zh-CN (default) and en-US
// Usage: i18n.t('key', { param1: 'value' })
// HTML: use data-i18n="key" attribute for auto-update

const I18N = (() => {
  const supportedLangs = ['zh-CN', 'en-US'];
  let currentLang = localStorage.getItem('bp_lang') || 'zh-CN';
  if (!supportedLangs.includes(currentLang)) currentLang = 'zh-CN';
  let locales = {};
  let loaded = false;

  async function init() {
    try {
      const resp = await fetch(`/locales/${currentLang}.json`);
      if (!resp.ok) throw new Error('Failed to load locale');
      locales[currentLang] = await resp.json();
      loaded = true;
      updatePage();
    } catch (e) {
      console.warn('i18n: Could not load locale, using fallback', e);
      locales[currentLang] = FALLBACK_ZH;
      loaded = true;
      updatePage();
    }
  }

  function t(key, params) {
    const locale = locales[currentLang];
    if (!locale) return key;
    const keys = key.split('.');
    let val = locale;
    for (const k of keys) {
      if (val === undefined || val === null) return key;
      val = val[k];
    }
    if (val === undefined || val === null) return key;
    let str = String(val);
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        str = str.split(`{${k}}`).join(v);
      }
    }
    return str;
  }

  async function setLang(lang) {
    if (!supportedLangs.includes(lang)) return;
    currentLang = lang;
    localStorage.setItem('bp_lang', lang);
    if (!locales[lang]) {
      try {
        const resp = await fetch(`/locales/${lang}.json`);
        if (resp.ok) {
          locales[lang] = await resp.json();
        } else {
          locales[lang] = lang === 'zh-CN' ? FALLBACK_ZH : FALLBACK_EN;
        }
      } catch (e) {
        locales[lang] = lang === 'zh-CN' ? FALLBACK_ZH : FALLBACK_EN;
      }
    }
    updatePage();
  }

  function getLang() { return currentLang; }

  function updatePage() {
    document.documentElement.lang = currentLang;
    document.title = t('app.title') !== 'app.title' ? t('app.title') : '破点行动 Breach Point';
    // Update all data-i18n elements
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      const text = t(key);
      if (text !== key) el.textContent = text;
    });
    // Update all data-i18n-placeholder elements
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.dataset.i18nPlaceholder;
      const text = t(key);
      if (text !== key) el.placeholder = text;
    });
    // Update all data-i18n-title elements
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.dataset.i18nTitle;
      const text = t(key);
      if (text !== key) el.title = text;
    });
    document.querySelectorAll('.langCard').forEach(card => {
      card.classList.toggle('active', card.dataset.lang === currentLang);
    });
  }

  // Fallback locales in case files don't load
  const FALLBACK_ZH = {
    app: {
      title: '破点行动 Breach Point',
    },
    menu: {
      title: '破点行动', subtitle: 'Breach Point', badge: '// 原型',
      description: '原创战术 FPS 原型',
      settings: '设置',
      operatorName: '代号',
      operatorDefault: '操作员',
      faction: '阵营',
      attackers: '进攻方', defenders: '防守方', auto: '自动',
      botCount: '机器人数量',
      botDifficulty: '机器人难度',
      none: '无', skirmish: '小队', full: '满编',
      start: '开始离线练习', join: '加入本地服务器',
      connecting: '正在建立安全链接...',
      connected: '链接安全 — 请选择装备',
      deploying: '正在部署...',
      linkFailed: '链接失败 — 刷新重试',
      controls: '操作说明',
      move: '移动', look: '观察', fire: '射击', scope: '瞄准',
      reload: '换弹', switchWeapon: '切换武器', sprint: '冲刺',
      crouch: '蹲下', jump: '跳跃', plant: '下包 / 拆包',
      buyMenu: '购买菜单', scoreboard: '计分板',
      clickLock: '点击游戏窗口锁定鼠标',
      pressEsc: '按 Esc 释放',
      easy: '简单', normal: '普通', hard: '困难',
    },
    game: {
      attackers: '进攻方', defenders: '防守方',
      alive: '存活',
      buyPhase: '购买阶段', active: '交战阶段', roundEnd: '回合结束',
      waiting: '等待中',
      win: '胜利！', lose: '失败',
      killed: '击杀了',
      killedBy: '被 {killer} 用 {weapon} 击杀',
      eliminated: '已阵亡', spectating: '观战中',
      bombCarried: '携带炸弹', bombPlanted: '炸弹已安放',
      planting: '安装中...', defusing: '拆除中...',
      health: '生命值', armor: '护甲', money: '金钱', ammo: '弹药',
      attackersWin: '进攻方胜利！', defendersWin: '防守方胜利！',
      pressB: '按 B 关闭',
    },
    buy: {
      pistols: '手枪', rifles: '步枪', smgs: '冲锋枪',
      heavy: '重型', equipment: '装备',
    },
    settings: {
      title: '设置',
      language: '语言',
      sensitivity: '鼠标灵敏度',
      masterVolume: '主音量',
      sfxVolume: '音效音量',
      mute: '静音',
      quality: '画质',
      fullscreen: '全屏',
      fullscreenToggle: '切换全屏',
      low: '低', medium: '中', high: '高',
      nickname: '昵称',
      team: '队伍',
      botCount: '机器人数量',
      botDifficulty: '机器人难度',
      easy: '简单', normal: '普通', hard: '困难',
      back: '返回',
    },
    scoreboard: {
      attackers: '进攻方', defenders: '防守方',
      name: '名称', kills: '击杀', deaths: '死亡', money: '金钱', you: '你',
    },
    network: {
      lanTitle: '局域网联机',
      copyLan: '复制地址',
      copied: '局域网地址已复制',
      noLan: '未检测到局域网地址',
    },
    error: {
      portInUse: '端口已占用',
      serverFull: '服务器已满',
      joinFailed: '加入失败',
    },
  };

  const FALLBACK_EN = {
    app: {
      title: 'Breach Point',
    },
    menu: {
      title: 'Breach Point', subtitle: 'Breach Point', badge: '// PROTOTYPE',
      description: 'Original Tactical FPS Prototype',
      settings: 'Settings',
      operatorName: 'OPERATOR NAME',
      operatorDefault: 'Operator',
      faction: 'FACTION',
      attackers: 'Attackers', defenders: 'Defenders', auto: 'Auto',
      botCount: 'BOT COUNT',
      botDifficulty: 'BOT DIFFICULTY',
      none: 'None', skirmish: 'Skirmish', full: 'Full Squad',
      start: 'START OFFLINE PRACTICE', join: 'JOIN SERVER',
      connecting: 'ESTABLISHING SECURE LINK...',
      connected: 'CONNECTION SECURE — SELECT LOADOUT',
      deploying: 'DEPLOYING...',
      linkFailed: 'LINK FAILED — REFRESH TO RETRY',
      controls: 'CONTROLS',
      move: 'Move', look: 'Look / Aim', fire: 'Fire', scope: 'Scope',
      reload: 'Reload', switchWeapon: 'Switch Weapon', sprint: 'Sprint',
      crouch: 'Crouch', jump: 'Jump', plant: 'Plant / Defuse',
      buyMenu: 'Buy Menu', scoreboard: 'Scoreboard',
      clickLock: 'Click the game window to lock the pointer.',
      pressEsc: 'Press Esc to release.',
      easy: 'Easy', normal: 'Normal', hard: 'Hard',
    },
    game: {
      attackers: 'Attackers', defenders: 'Defenders',
      alive: 'ALIVE',
      buyPhase: 'BUY PHASE', active: 'ACTIVE', roundEnd: 'ROUND END',
      waiting: 'WAITING',
      win: 'Victory!', lose: 'Defeated',
      killed: 'killed',
      killedBy: 'Killed by {killer} with {weapon}',
      eliminated: 'ELIMINATED', spectating: 'Spectating team',
      bombCarried: 'BOMB CARRIED', bombPlanted: 'BOMB PLANTED',
      planting: 'PLANTING...', defusing: 'DEFUSING...',
      health: 'Health', armor: 'Armor', money: 'Money', ammo: 'Ammo',
      attackersWin: 'Attackers Win!', defendersWin: 'Defenders Win!',
      pressB: 'Press B to close',
    },
    buy: {
      pistols: 'PISTOLS', rifles: 'RIFLES', smgs: 'SMGS',
      heavy: 'HEAVY', equipment: 'EQUIPMENT',
    },
    settings: {
      title: 'Settings',
      language: 'Language',
      sensitivity: 'Sensitivity',
      masterVolume: 'Master Volume',
      sfxVolume: 'SFX Volume',
      mute: 'Mute',
      quality: 'Quality',
      fullscreen: 'Fullscreen',
      fullscreenToggle: 'Toggle Fullscreen',
      low: 'Low', medium: 'Medium', high: 'High',
      nickname: 'Nickname',
      team: 'Team',
      botCount: 'Bot Count',
      botDifficulty: 'Bot Difficulty',
      easy: 'Easy', normal: 'Normal', hard: 'Hard',
      back: 'Back',
    },
    scoreboard: {
      attackers: 'Attackers', defenders: 'Defenders',
      name: 'Name', kills: 'K', deaths: 'D', money: '$', you: 'You',
    },
    network: {
      lanTitle: 'LAN Multiplayer',
      copyLan: 'Copy Address',
      copied: 'LAN address copied',
      noLan: 'No LAN address detected',
    },
    error: {
      portInUse: 'Port already in use',
      serverFull: 'Server full',
      joinFailed: 'Join failed',
    },
  };

  return { init, t, setLang, getLang, updatePage };
})();

// Export for ES modules
export { I18N };
