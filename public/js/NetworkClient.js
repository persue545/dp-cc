export class NetworkClient {
  constructor() {
    this.socket = null;
    this.playerId = null;
    this.connected = false;
    this.eventHandlers = {};
    this.lastSnapshot = null;
    this.snapshotBuffer = [];
    this.latency = 0;
    this.lastPingTime = 0;
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = io();

      this.socket.on('connect', () => {
        this.connected = true;
        console.log('Connected to server');
        resolve();
      });

      this.socket.on('connect_error', (err) => {
        console.error('Connection error:', err);
        reject(err);
      });

      this.socket.on('init', (data) => {
        this.playerId = data.playerId;
        console.log('Initialized:', data);

        // Notify listeners
        this._emit('init', data);
      });

      this.socket.on('snapshot', (data) => {
        this.lastSnapshot = data;

        // Store in buffer for interpolation
        this.snapshotBuffer.push({
          ...data,
          receivedAt: Date.now(),
        });

        // Keep a short history for smoothing
        if (this.snapshotBuffer.length > 6) {
          this.snapshotBuffer.shift();
        }

        this._emit('snapshot', data);
      });

      this.socket.on('shootResult', (result, ammo) => {
        this._emit('shootResult', result, ammo);
      });

      this.socket.on('reloaded', (ammo) => {
        this._emit('reloaded', ammo);
      });

      this.socket.on('weaponSwitched', (data) => {
        this._emit('weaponSwitched', data);
      });

      this.socket.on('moneyUpdate', (money) => {
        this._emit('moneyUpdate', money);
      });

      this.socket.on('joinRejected', (data) => {
        this._emit('joinRejected', data);
      });

      this.socket.on('itemPurchased', (data) => {
        this._emit('itemPurchased', data);
      });

      this.socket.on('event', (eventData) => {
        this._emit(eventData.type, eventData);
      });

      this.socket.on('disconnect', () => {
        this.connected = false;
        console.log('Disconnected from server');
      });

      // Fallback: if server doesn't respond within 5s, reject
      setTimeout(() => {
        if (!this.connected) {
          console.warn('Server connection timeout');
          reject(new Error('Connection timeout'));
        }
      }, 5000);
    });
  }

  sendInput(data) {
    if (!this.connected) return;
    this.socket.emit('input', data);
  }

  sendShoot(origin, direction, weaponId) {
    if (!this.connected) return;
    this.socket.emit('shoot', { origin, direction, weaponId });
  }

  sendReload() {
    if (!this.connected) return;
    this.socket.emit('reload');
  }

  sendSwitchWeapon(slot) {
    if (!this.connected) return;
    this.socket.emit('switchWeapon', slot);
  }

  sendBuy(itemId, itemType) {
    if (!this.connected) return;
    this.socket.emit('buy', itemId, itemType);
  }

  on(event, handler) {
    if (!this.eventHandlers[event]) {
      this.eventHandlers[event] = [];
    }
    this.eventHandlers[event].push(handler);
  }

  _emit(event, ...args) {
    const handlers = this.eventHandlers[event] || [];
    for (const handler of handlers) {
      handler(...args);
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
    }
  }
}
