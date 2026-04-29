// Electron main process for Breach Point
const { app, BrowserWindow, Menu, ipcMain, clipboard } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');
const os = require('os');

let mainWindow = null;
let serverProcess = null;
let serverPort = 3000;

function getLanUrls(port = serverPort) {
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

// Find an available port starting from preferred
function findAvailablePort(startPort) {
  return new Promise((resolve) => {
    function tryPort(port) {
      const server = require('net').createServer();
      server.listen(port, '127.0.0.1', () => {
        server.close(() => resolve(port));
      });
      server.on('error', () => {
        if (port - startPort < 100) tryPort(port + 1);
        else resolve(startPort); // fallback
      });
    }
    tryPort(startPort);
  });
}

// Wait for server to be ready
function waitForServer(port, maxRetries = 30) {
  return new Promise((resolve, reject) => {
    let retries = 0;
    function check() {
      http.get(`http://127.0.0.1:${port}/`, (res) => {
        resolve();
      }).on('error', () => {
        retries++;
        if (retries < maxRetries) setTimeout(check, 500);
        else reject(new Error(`Server did not start on port ${port}`));
      });
    }
    check();
  });
}

function startServer(port) {
  return new Promise((resolve, reject) => {
    const serverPath = path.join(__dirname, '..', 'server.js');
    serverProcess = spawn(process.execPath, [serverPath], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT: String(port), HOST: '0.0.0.0', ELECTRON_RUN_AS_NODE: '1' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    serverProcess.stdout.on('data', (data) => {
      const msg = data.toString();
      process.stdout.write('[server] ' + msg);
    });
    serverProcess.stderr.on('data', (data) => {
      process.stderr.write('[server-err] ' + data.toString());
    });
    serverProcess.on('error', reject);
    serverProcess.on('exit', (code) => {
      if (code !== 0 && code !== null) {
        console.error(`Server exited with code ${code}`);
      }
    });
    // Give it a moment to start
    setTimeout(resolve, 500);
  });
}

function buildMenu() {
  const copyLanUrl = () => {
    const urls = getLanUrls();
    const url = urls[0] || `http://127.0.0.1:${serverPort}`;
    clipboard.writeText(url);
    if (mainWindow) mainWindow.webContents.send('menu-action', 'lanCopied', url);
  };

  const template = [
    {
      label: '游戏 Game',
      submenu: [
        { label: '返回主菜单', click: () => { if (mainWindow) mainWindow.webContents.send('menu-action', 'mainMenu'); } },
        { label: '重新开始', click: () => { if (mainWindow) mainWindow.webContents.send('menu-action', 'restart'); } },
        { label: '复制局域网地址', click: copyLanUrl },
        { type: 'separator' },
        { label: '退出', click: () => { app.quit(); } },
      ],
    },
    {
      label: '视图 View',
      submenu: [
        { label: '全屏', accelerator: 'F11', click: () => { if (mainWindow) mainWindow.setFullScreen(!mainWindow.isFullScreen()); } },
        { label: '重载', accelerator: 'CmdOrCtrl+R', click: () => { if (mainWindow) mainWindow.reload(); } },
        { label: '开发者工具', accelerator: 'F12', click: () => { if (mainWindow) mainWindow.webContents.toggleDevTools(); } },
      ],
    },
    {
      label: '语言 Language',
      submenu: [
        { label: '简体中文', type: 'radio', checked: true, click: () => { if (mainWindow) mainWindow.webContents.send('lang-change', 'zh-CN'); } },
        { label: 'English', type: 'radio', checked: false, click: () => { if (mainWindow) mainWindow.webContents.send('lang-change', 'en-US'); } },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1024,
    minHeight: 640,
    title: '破点行动 Breach Point',
    backgroundColor: '#0d0d1a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false,
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    const levelName = ['verbose', 'info', 'warning', 'error'][level] || String(level);
    console.log(`[renderer:${levelName}] ${message} (${sourceId}:${line})`);
  });

  mainWindow.webContents.once('did-finish-load', () => {
    mainWindow.webContents.send('server-info', {
      port: serverPort,
      localUrl: `http://127.0.0.1:${serverPort}`,
      lanUrls: getLanUrls(),
    });
  });

  mainWindow.loadURL(`http://127.0.0.1:${serverPort}/`);
}

app.whenReady().then(async () => {
  buildMenu();
  ipcMain.handle('quit-app', () => app.quit());
  ipcMain.handle('get-server-info', () => ({
    port: serverPort,
    localUrl: `http://127.0.0.1:${serverPort}`,
    lanUrls: getLanUrls(),
  }));

  try {
    serverPort = await findAvailablePort(3000);
    console.log(`Starting server on port ${serverPort}...`);
    await startServer(serverPort);
    await waitForServer(serverPort);
    console.log(`Server ready on port ${serverPort}`);
    await createWindow();
  } catch (err) {
    console.error('Failed to start:', err.message);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
