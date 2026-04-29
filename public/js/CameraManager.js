import * as THREE from 'three';
import { clamp, lerp, PLAYER_EYE_HEIGHT, PLAYER_CROUCH_EYE_HEIGHT } from './MathUtils.js';

export class CameraManager {
  constructor(camera) {
    this.camera = camera;
    this.yaw = 0;
    this.pitch = 0;
    this.sensitivity = 0.002;
    this.baseFov = 90;
    this.scopeFov = 20;
    this.fov = this.baseFov;
    this.targetFov = this.baseFov;
    this.isScoped = false;
    this._eyeHeight = PLAYER_EYE_HEIGHT;

    // Recoil state
    this.recoilOffset = { x: 0, y: 0 };
    this.recoilRecoverySpeed = 8;

    // Camera shake
    this.shakeAmount = 0;
    this.shakeDecay = 10;
    this._shakeTime = 0;

    // Scope sway
    this._scopeSwayTime = 0;

    // Landing impact
    this._landingImpact = 0;

    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  update(dt, mouseDelta, playerPosition, crouching = false, onGround = true) {
    // Apply mouse look
    const sensitivityMod = this.isScoped ? 0.4 : 1.0;
    if (document.pointerLockElement) {
      this.yaw -= mouseDelta.x * this.sensitivity * sensitivityMod;
      this.pitch -= mouseDelta.y * this.sensitivity * sensitivityMod;
      this.pitch = clamp(this.pitch, -Math.PI / 2 + 0.001, Math.PI / 2 - 0.001);
    }

    // Recover recoil
    const recoilT = 1 - Math.exp(-this.recoilRecoverySpeed * dt);
    this.recoilOffset.x = lerp(this.recoilOffset.x, 0, recoilT);
    this.recoilOffset.y = lerp(this.recoilOffset.y, 0, recoilT);

    if (Math.abs(this.camera.fov - this.targetFov) > 0.01) {
      this.camera.fov = lerp(this.camera.fov, this.targetFov, Math.min(dt * 12, 1));
      this.camera.updateProjectionMatrix();
    }

    // Decay shake
    this.shakeAmount = Math.max(0, this.shakeAmount - this.shakeDecay * dt);
    this._shakeTime += dt * 30;

    // Decay landing impact
    this._landingImpact = Math.max(0, this._landingImpact - 6 * dt);

    // Scope sway — breathing-like subtle movement when scoped
    this._scopeSwayTime += dt;
    let scopeSwayX = 0, scopeSwayY = 0;
    if (this.isScoped) {
      const holdBreath = document.pointerLockElement ? 0.8 : 1.0;
      scopeSwayX = Math.sin(this._scopeSwayTime * 0.7) * 0.0004 * holdBreath
                 + Math.sin(this._scopeSwayTime * 2.3) * 0.00015;
      scopeSwayY = Math.cos(this._scopeSwayTime * 0.6) * 0.0003 * holdBreath
                 + Math.cos(this._scopeSwayTime * 1.9) * 0.00012;
    }

    // Apply shake
    const shakeX = this.shakeAmount * Math.sin(this._shakeTime * 1.7);
    const shakeY = this.shakeAmount * Math.cos(this._shakeTime * 2.1);

    // Landing impact pitch
    const landingPitch = this._landingImpact * 0.045;

    // Create rotation from yaw and pitch
    const euler = new THREE.Euler(
      this.pitch + this.recoilOffset.x + shakeX + scopeSwayX - landingPitch,
      this.yaw + this.recoilOffset.y + shakeY + scopeSwayY,
      0,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(euler);

    // Set position to player eye height (feet + eye offset)
    const targetEyeHeight = crouching ? PLAYER_CROUCH_EYE_HEIGHT : PLAYER_EYE_HEIGHT;
    this._eyeHeight = lerp(this._eyeHeight, targetEyeHeight, Math.min(dt * 16, 1));
    this.camera.position.set(playerPosition[0], playerPosition[1] + this._eyeHeight, playerPosition[2]);
  }

  addRecoil(vertical, horizontal) {
    this.recoilOffset.x -= vertical * 0.001;
    this.recoilOffset.y += (Math.random() - 0.5) * horizontal * 0.001;
  }

  addShake(amount) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  addLandingImpact(intensity) {
    this._landingImpact = Math.max(this._landingImpact, Math.min(intensity, 1.5));
  }

  setScope(enabled) {
    this.isScoped = enabled;
    const targetFov = enabled ? this.scopeFov : this.baseFov;
    this.targetFov = targetFov;
    if (enabled) {
      this._scopeSwayTime = 0;
    }

    const overlay = document.getElementById('scopeOverlay');
    if (overlay) {
      overlay.classList.toggle('hidden', !enabled);
    }
  }

  getForwardDirection() {
    const forward = new THREE.Vector3(0, 0, -1);
    forward.applyQuaternion(this.camera.quaternion);
    return [forward.x, forward.y, forward.z];
  }

  getRightDirection() {
    const right = new THREE.Vector3(1, 0, 0);
    right.applyQuaternion(this.camera.quaternion);
    return [right.x, right.y, right.z];
  }

  getYawPitch() {
    return { yaw: this.yaw, pitch: this.pitch };
  }

  setYawPitch(yaw, pitch) {
    this.yaw = yaw;
    this.pitch = pitch;
  }
}
