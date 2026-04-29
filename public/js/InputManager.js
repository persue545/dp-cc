export class InputManager {
  constructor() {
    this.keys = {};
    this.mouseDelta = { x: 0, y: 0 };
    this.mouseDown = { left: false, right: false };
    this.isLocked = false;
    this.pointerLockEnabled = false;
    this.scrollDelta = 0;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onMouseDown = this._onMouseDown.bind(this);
    this._onMouseUp = this._onMouseUp.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onPointerLockChange = this._onPointerLockChange.bind(this);
    this._onClick = this._onClick.bind(this);

    document.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('mousedown', this._onMouseDown);
    document.addEventListener('mouseup', this._onMouseUp);
    document.addEventListener('wheel', this._onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.getElementById('gameCanvas').addEventListener('click', this._onClick);
    document.addEventListener('contextmenu', (e) => {
      if (this.pointerLockEnabled) e.preventDefault();
    });
  }

  _onClick() {
    if (this.pointerLockEnabled && !this.isLocked) {
      document.getElementById('gameCanvas').requestPointerLock();
    }
  }

  _onPointerLockChange() {
    this.isLocked = document.pointerLockElement === document.getElementById('gameCanvas');
    const prompt = document.getElementById('lockPrompt');
    if (prompt) {
      prompt.style.display = this.isLocked ? 'none' : (this.pointerLockEnabled ? 'block' : 'none');
    }
  }

  _onKeyDown(e) {
    this.keys[e.code] = true;
  }

  _onKeyUp(e) {
    this.keys[e.code] = false;
  }

  _onMouseMove(e) {
    if (this.isLocked) {
      this.mouseDelta.x += e.movementX;
      this.mouseDelta.y += e.movementY;
    }
  }

  _onMouseDown(e) {
    if (!this.isLocked) return;
    if (e.button === 0) this.mouseDown.left = true;
    if (e.button === 2) this.mouseDown.right = true;
  }

  _onMouseUp(e) {
    if (e.button === 0) this.mouseDown.left = false;
    if (e.button === 2) this.mouseDown.right = false;
  }

  _onWheel(e) {
    if (!this.isLocked) return;
    this.scrollDelta += e.deltaY;
  }

  // Returns the mouse delta and resets it
  consumeMouseDelta() {
    const delta = { x: this.mouseDelta.x, y: this.mouseDelta.y };
    this.mouseDelta.x = 0;
    this.mouseDelta.y = 0;
    return delta;
  }

  consumeScrollDelta() {
    const delta = this.scrollDelta;
    this.scrollDelta = 0;
    return delta;
  }

  isKeyDown(code) {
    return !!this.keys[code];
  }

  isMouseLeft() {
    return this.mouseDown.left;
  }

  isMouseRight() {
    return this.mouseDown.right;
  }

  setPointerLockEnabled(enabled) {
    this.pointerLockEnabled = !!enabled;
    if (!this.pointerLockEnabled) {
      this.releasePointerLock();
      this.mouseDown.left = false;
      this.mouseDown.right = false;
      this.mouseDelta.x = 0;
      this.mouseDelta.y = 0;
      this.scrollDelta = 0;
    }
  }

  releasePointerLock() {
    const canvas = document.getElementById('gameCanvas');
    if (canvas && document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
  }

  consumeMouseLeft() {
    const was = this.mouseDown.left;
    this.mouseDown.left = false;
    return was;
  }

  consumeMouseRight() {
    const was = this.mouseDown.right;
    this.mouseDown.right = false;
    return was;
  }

  consumeKeyDown(code) {
    const was = !!this.keys[code];
    this.keys[code] = false;
    return was;
  }
}
