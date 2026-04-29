import * as THREE from 'three';

const STATE_READY = 'ready';
const STATE_FIRING = 'firing';
const STATE_RELOADING = 'reloading';
const STATE_BOLT_CYCLING = 'bolt_cycling';

export class WeaponController {
  constructor(camera, cameraManager, scene = null) {
    this.camera = camera;
    this.cameraManager = cameraManager;
    this.scene = scene;
    this.weapons = {};
    this.currentSlot = 0;
    this.state = STATE_READY;
    this.magazineAmmo = {};
    this.reserveAmmo = {};
    this.lastFireTime = 0;
    this.recoilIndex = 0;
    this.isFiring = false;
    this.reloadTimer = 0;
    this.boltTimer = 0;
    this.currentSpread = 0;
    this.isScoped = false;
    this.weaponDefs = {};
    this.viewmodelGroup = new THREE.Group();
    this.camera.add(this.viewmodelGroup);
    this.weaponMeshes = {};
    this._bobTime = 0;
    this._swayTime = 0;
    this._fireKickTime = 0;
    this._switchTime = 0;
    this._prevVelocity = [0, 0, 0];
  }

  loadWeaponDefs(defs) { this.weaponDefs = defs; }

  giveWeapon(weaponId) {
    const def = this.weaponDefs[weaponId];
    if (!def) return;
    this.weapons[def.slot] = weaponId;
    this.magazineAmmo[weaponId] = def.magazineSize;
    this.reserveAmmo[weaponId] = def.reserveAmmo;
    if (def.slot === this.currentSlot) this._switchTo(weaponId);
  }

  switchToSlot(slot) {
    const weaponId = this.weapons[slot];
    if (weaponId) {
      this.currentSlot = slot;
      this._switchTo(weaponId);
      return true;
    }
    return false;
  }

  _switchTo(weaponId) {
    const def = this.weaponDefs[weaponId];
    if (!def) return;
    this.state = STATE_READY;
    this.recoilIndex = 0;
    this.reloadTimer = 0;
    this.boltTimer = 0;
    this.isFiring = false;
    this.currentSpread = def.spreadBase || 0;
    this._switchTime = 1.0;
    if (this.isScoped) { this.cameraManager.setScope(false); this.isScoped = false; }
    for (const [id, mesh] of Object.entries(this.weaponMeshes)) mesh.visible = (id === weaponId);
    if (!this.weaponMeshes[weaponId]) {
      this._createWeaponMesh(weaponId, def);
      this.weaponMeshes[weaponId].visible = true;
    }
  }

  getCurrentWeapon() { return this.weapons[this.currentSlot] || null; }

  getCurrentAmmo() {
    const id = this.getCurrentWeapon();
    if (!id) return { magazine: 0, reserve: 0 };
    return { magazine: this.magazineAmmo[id] || 0, reserve: this.reserveAmmo[id] || 0 };
  }

  getCurrentWeaponName() {
    const def = this.weaponDefs[this.getCurrentWeapon()];
    return def ? def.name : '';
  }

  // Called by main.js when player clicks fire
  fire(playerPos) {
    const def = this.weaponDefs[this.getCurrentWeapon()];
    const weaponId = this.getCurrentWeapon();
    if (!def || !weaponId) return null;

    const now = Date.now() / 1000;
    const fireInterval = 60 / def.fireRate;
    if (now - this.lastFireTime < fireInterval) return null;

    if (def.type === 'melee') {
      this.lastFireTime = now;
      this.isFiring = true;
      this._fireKickTime = 1.2;
      this.cameraManager.addShake(0.001);
      this._performShoot(playerPos, weaponId);
      setTimeout(() => { this.isFiring = false; this.state = STATE_READY; }, 200);
      return { weaponId, time: this.lastFireTime };
    }

    if (this.magazineAmmo[weaponId] <= 0) {
      this.startReload();
      return null;
    }

    this.lastFireTime = now;
    this.isFiring = true;
    this.state = STATE_FIRING;
    this._fireKickTime = 1.0;
    this.magazineAmmo[weaponId]--;

    if (def.recoilPattern && def.recoilPattern.length > 0) {
      const idx = Math.min(this.recoilIndex, def.recoilPattern.length - 1);
      const recoil = def.recoilPattern[idx];
      this.cameraManager.addRecoil(recoil.p, recoil.y);
      this.recoilIndex++;
    }
    this.currentSpread += def.spreadPerShot || 0.005;
    this.currentSpread = Math.min(this.currentSpread, def.runningSpread || 0.05);

    const shakeAmount = def.type === 'sniper' ? 0.004 : (def.type === 'rifle' ? 0.002 : 0.001);
    this.cameraManager.addShake(shakeAmount);

    this._performShoot(playerPos, weaponId);
    if (def.pelletsPerShot && def.pelletsPerShot > 1) {
      for (let i = 1; i < def.pelletsPerShot; i++) this._performShoot(playerPos, weaponId);
    }

    if (this.magazineAmmo[weaponId] <= 0 && this.reserveAmmo[weaponId] > 0) {
      this.startReload();
    }

    if (def.isBoltAction && this.magazineAmmo[weaponId] > 0) {
      this.state = STATE_BOLT_CYCLING;
      this.boltTimer = 1.5;
    }

    return { weaponId, time: this.lastFireTime };
  }

  releaseFire() {
    if (this.state === STATE_FIRING) this.state = STATE_READY;
    this.isFiring = false;
  }

  startReload() {
    const def = this.weaponDefs[this.getCurrentWeapon()];
    const weaponId = this.getCurrentWeapon();
    if (!def || !weaponId) return;
    if ((this.magazineAmmo[weaponId] || 0) >= def.magazineSize) return;
    if ((this.reserveAmmo[weaponId] || 0) <= 0) return;
    this.state = STATE_RELOADING;
    this.reloadTimer = def.reloadTime;
    this.recoilIndex = 0;
    if (this.isScoped) { this.cameraManager.setScope(false); this.isScoped = false; }
  }

  toggleScope() {
    const def = this.weaponDefs[this.getCurrentWeapon()];
    if (!def || !def.hasScope) return;
    this.isScoped = !this.isScoped;
    this.cameraManager.setScope(this.isScoped);
  }

  updateAnimation(dt, velocity) {
    // Update reload timer
    if (this.state === STATE_RELOADING) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const def = this.weaponDefs[this.getCurrentWeapon()];
        const weaponId = this.getCurrentWeapon();
        if (def && weaponId) {
          const needed = def.magazineSize - (this.magazineAmmo[weaponId] || 0);
          const available = Math.min(needed, this.reserveAmmo[weaponId] || 0);
          this.magazineAmmo[weaponId] += available;
          this.reserveAmmo[weaponId] -= available;
        }
        this.state = STATE_READY;
      }
    }

    // Update bolt timer
    if (this.state === STATE_BOLT_CYCLING) {
      this.boltTimer -= dt;
      if (this.boltTimer <= 0) this.state = STATE_READY;
    }

    // Spread recovery
    if (this.state !== STATE_FIRING) {
      const def = this.weaponDefs[this.getCurrentWeapon()];
      if (def) {
        const rate = def.spreadRecoveryRate || 0.15;
        this.currentSpread = THREE.MathUtils.lerp(this.currentSpread, def.spreadBase, Math.min(rate * 60 * dt, 1));
      }
    }

    this._updateViewmodelAnim(dt, velocity);
  }

  _updateViewmodelAnim(dt, velocity) {
    const weaponId = this.getCurrentWeapon();
    if (!weaponId) return;
    const mesh = this.weaponMeshes[weaponId];
    if (!mesh) return;
    const bp = mesh.userData.basePosition || { x: 0.2, y: -0.18, z: -0.4 };
    const hSpeed = Math.sqrt(velocity[0] ** 2 + velocity[2] ** 2);
    const isMoving = hSpeed > 0.5;
    const vel = velocity || [0, 0, 0];

    this._swayTime += dt;
    const swayAmp = this.isScoped ? 0.0008 : 0.003;
    const swayX = Math.sin(this._swayTime * 1.3) * swayAmp;
    const swayY = Math.cos(this._swayTime * 1.7) * swayAmp * 0.7;
    const swayZ = Math.cos(this._swayTime * 0.9) * swayAmp * 0.5;

    const speedFactor = Math.min(hSpeed / 5, 1);
    this._bobTime += dt * hSpeed * 1.2;
    const bobFreq = isMoving ? 8 : 0;
    const bobY = Math.sin(this._bobTime * bobFreq) * 0.018 * speedFactor;
    const bobX = Math.cos(this._bobTime * bobFreq * 0.5) * 0.01 * speedFactor;

    this._fireKickTime = Math.max(0, this._fireKickTime - dt * 7);
    const kickZ = this._fireKickTime * 0.04;
    const kickY = this._fireKickTime * 0.012;
    const kickRotX = this._fireKickTime * 0.08;

    let boltZ = 0, boltRotX = 0, boltRotZ = 0;
    if (this.state === STATE_BOLT_CYCLING) {
      const total = 1.5, elapsed = total - this.boltTimer, t = elapsed / total;
      if (t < 0.4) {
        const phase = t / 0.4;
        boltZ = Math.sin(phase * Math.PI * 0.5) * 0.07;
        boltRotX = Math.sin(phase * Math.PI * 0.5) * 0.25;
        boltRotZ = Math.sin(phase * Math.PI * 0.5) * 0.12;
      } else {
        const phase = (t - 0.4) / 0.6;
        boltZ = Math.cos(phase * Math.PI * 0.5) * 0.07;
        boltRotX = Math.cos(phase * Math.PI * 0.5) * 0.25;
        boltRotZ = -Math.sin(phase * Math.PI) * 0.06;
      }
    }

    let reloadRotX = 0, reloadY = 0;
    if (this.state === STATE_RELOADING) {
      const def = this.weaponDefs[this.getCurrentWeapon()];
      if (def && def.reloadTime > 0) {
        const t = 1 - (this.reloadTimer / def.reloadTime);
        reloadRotX = Math.sin(t * Math.PI) * 0.45;
        reloadY = Math.sin(t * Math.PI * 3) * 0.015 * (1 - t);
      }
    }

    let switchY = 0, switchRotX = 0;
    this._switchTime = Math.max(0, this._switchTime - dt * 5);
    if (this._switchTime > 0.01) {
      const t = 1 - this._switchTime;
      switchY = Math.sin(t * Math.PI) * -0.06;
      switchRotX = Math.sin(t * Math.PI) * 0.2;
    }

    mesh.position.set(
      bp.x + swayX + bobX,
      bp.y + swayY + bobY + kickY + reloadY + switchY,
      bp.z - kickZ - boltZ + swayZ
    );
    mesh.rotation.set(
      kickRotX + boltRotX + reloadRotX + switchRotX + swayX * 3,
      swayY * 3 + boltRotZ,
      swayX * 2
    );
  }

  _performShoot(playerPos, weaponId) {
    const def = this.weaponDefs[weaponId];
    if (!def) return;
    const forward = this.cameraManager.getForwardDirection();
    const right = this.cameraManager.getRightDirection();
    const up = [0, 1, 0];
    const spreadAngle = this.currentSpread * (Math.random() - 0.5) * 2;
    const spreadVert = this.currentSpread * (Math.random() - 0.5) * 2;
    const spreadDir = [
      forward[0] + right[0] * spreadAngle + up[0] * spreadVert,
      forward[1] + right[1] * spreadAngle + up[1] * spreadVert,
      forward[2] + right[2] * spreadAngle + up[2] * spreadVert,
    ];
    const lens = Math.sqrt(spreadDir[0] ** 2 + spreadDir[1] ** 2 + spreadDir[2] ** 2);
    const dir = [spreadDir[0] / lens, spreadDir[1] / lens, spreadDir[2] / lens];
    const originVec = new THREE.Vector3(playerPos[0], playerPos[1] + 1.62, playerPos[2]);

    if (this.scene) {
      const raycaster = new THREE.Raycaster(originVec, new THREE.Vector3(dir[0], dir[1], dir[2]), 0.05, 80);
      const hits = raycaster.intersectObjects(this.scene.children, true);
      const wallHit = hits.find(h => h.object.isMesh && h.object !== this.weaponMeshes[weaponId]);
      const hitPoint = wallHit ? [wallHit.point.x, wallHit.point.y, wallHit.point.z] : null;
      this._showTracer(originVec, dir, hitPoint);
      if (hitPoint) this._showImpact(hitPoint, dir);
    }

    this._showMuzzleFlash(playerPos, forward);
    return { origin: [originVec.x, originVec.y, originVec.z], direction: dir };
  }

  _showMuzzleFlash(playerPos, forward) {
    const flashGeo = new THREE.RingGeometry(0.04, 0.28, 5);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff1a8, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthTest: false });
    const flash = new THREE.Mesh(flashGeo, flashMat);
    flash.position.set(playerPos[0] + forward[0] * 0.5, playerPos[1] + 1.6, playerPos[2] + forward[2] * 0.5);
    flash.lookAt(this.camera.position);
    if (this.scene) this.scene.add(flash);
    setTimeout(() => { flash.parent && flash.parent.remove(flash); flashGeo.dispose(); flashMat.dispose(); }, 50);
  }

  _showTracer(origin, dir, hitPoint) {
    const end = hitPoint ? new THREE.Vector3(hitPoint[0], hitPoint[1], hitPoint[2])
      : new THREE.Vector3(origin.x + dir[0] * 50, origin.y + dir[1] * 50, origin.z + dir[2] * 50);
    const tracerLen = origin.distanceTo(end);
    const mid = new THREE.Vector3().lerpVectors(origin, end, 0.5);
    const tracerGeo = new THREE.CylinderGeometry(0.012, 0.004, tracerLen, 5);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0x8fe7ff, transparent: true, opacity: 0.62, depthTest: true });
    const tracer = new THREE.Mesh(tracerGeo, tracerMat);
    tracer.position.copy(mid);
    tracer.lookAt(end);
    tracer.rotateX(Math.PI / 2);
    if (this.scene) {
      this.scene.add(tracer);
      setTimeout(() => { this.scene.remove(tracer); tracerGeo.dispose(); tracerMat.dispose(); }, 80);
    }
  }

  _showImpact(position, normal) {
    if (!this.scene) return;
    const count = 5 + Math.floor(Math.random() * 4);
    for (let i = 0; i < count; i++) {
      const sparkGeo = new THREE.SphereGeometry(0.015, 4, 4);
      const sparkMat = new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0xffe88f : 0x8fd7ff, transparent: true, opacity: 0.9, depthTest: true });
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      spark.position.set(position[0], position[1], position[2]);
      const spreadAngle = Math.random() * Math.PI * 2;
      const spreadUp = (Math.random() - 0.3) * 0.5;
      const speed = 2 + Math.random() * 4;
      spark.userData.velocity = [Math.cos(spreadAngle) * speed * 0.3, spreadUp * speed, Math.sin(spreadAngle) * speed * 0.3];
      spark.userData.life = 0.15 + Math.random() * 0.25;
      spark.userData.age = 0;
      spark.userData.isSpark = true;
      this.scene.add(spark);
      const animate = () => {
        spark.userData.age += 0.016;
        if (spark.userData.age >= spark.userData.life) {
          this.scene.remove(spark); sparkGeo.dispose(); sparkMat.dispose(); return;
        }
        spark.position.x += spark.userData.velocity[0] * 0.016;
        spark.position.y += spark.userData.velocity[1] * 0.016;
        spark.position.z += spark.userData.velocity[2] * 0.016;
        spark.userData.velocity[1] -= 9.8 * 0.016;
        spark.material.opacity = 1 - spark.userData.age / spark.userData.life;
        spark.scale.setScalar(1 - spark.userData.age / spark.userData.life * 0.5);
        requestAnimationFrame(animate);
      };
      requestAnimationFrame(animate);
    }
  }

  _createWeaponMesh(weaponId, def) {
    const group = new THREE.Group();
    if (def.type === 'melee') {
      const handleGeo = new THREE.BoxGeometry(0.03, 0.04, 0.12);
      const handleMat = new THREE.MeshToonMaterial({ color: 0x2d315c });
      group.add(new THREE.Mesh(handleGeo, handleMat));
      const bladeGeo = new THREE.BoxGeometry(0.04, 0.01, 0.14);
      const bladeMat = new THREE.MeshToonMaterial({ color: 0xc9f0ff, emissive: 0x58b8ff, emissiveIntensity: 0.18 });
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.set(0, 0.01, -0.1);
      group.add(blade);
      const tipGeo = new THREE.ConeGeometry(0.02, 0.06, 4);
      const tip = new THREE.Mesh(tipGeo, bladeMat);
      tip.position.set(0, 0.01, -0.2);
      tip.rotation.x = Math.PI / 2;
      group.add(tip);
      group.position.set(0.15, -0.2, -0.3);
      group.rotation.set(0.3, 0, -0.2);
      group.userData.basePosition = { x: 0.15, y: -0.2, z: -0.3 };
      group.userData.baseRotation = { x: 0.3, y: 0, z: -0.2 };
      group.visible = false;
      this.viewmodelGroup.add(group);
      this.weaponMeshes[weaponId] = group;
      return group;
    }

    let bodyColor = 0x34406b;
    let accentColor = 0x8fd7ff;
    if (def.type === 'pistol') { bodyColor = 0x3e4a7e; accentColor = 0xffb7d5; }
    else if (def.type === 'rifle') { bodyColor = 0x2d375f; accentColor = 0x9ee9ff; }
    else if (def.type === 'smg') { bodyColor = 0x3d3f75; accentColor = 0xffd27a; }
    else if (def.type === 'shotgun') { bodyColor = 0x61466d; accentColor = 0xffa878; }
    else if (def.type === 'sniper') { bodyColor = 0x2e365d; accentColor = 0xbba7ff; }

    const bodyMat = new THREE.MeshToonMaterial({ color: bodyColor });
    const accentMat = new THREE.MeshToonMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.08 });
    const darkMat = new THREE.MeshToonMaterial({ color: 0x18203f });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.42), bodyMat);
    group.add(body);

    const barrelLen = def.type === 'sniper' ? 0.7 : (def.type === 'shotgun' ? 0.35 : 0.25);
    const barrelGeo = new THREE.CylinderGeometry(0.015, 0.018, barrelLen, 8);
    const barrelMat = darkMat;
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, -0.2 - barrelLen / 2);
    group.add(barrel);

    if (def.type !== 'shotgun' && def.type !== 'sniper') {
      const magGeo = new THREE.BoxGeometry(0.04, 0.12, 0.05);
      const mag = new THREE.Mesh(magGeo, bodyMat);
      mag.position.set(0, -0.08, 0.05);
      group.add(mag);
    }

    if (def.hasScope) {
      const scopeGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.15, 8);
      const scopeMat = darkMat;
      const scope = new THREE.Mesh(scopeGeo, scopeMat);
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.06, -0.05);
      group.add(scope);
    }

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.018, 0.28), accentMat);
    stripe.position.set(0, 0.052, -0.03);
    group.add(stripe);

    const charm = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), accentMat);
    charm.position.set(0.055, -0.08, -0.08);
    group.add(charm);

    const handMat = new THREE.MeshToonMaterial({ color: 0xffd4bf });
    const gloveMat = new THREE.MeshToonMaterial({ color: 0x26315c });
    const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), handMat);
    leftHand.position.set(-0.12, -0.1, -0.22);
    leftHand.scale.set(1.25, 0.75, 1.0);
    group.add(leftHand);
    const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.047, 8, 6), handMat);
    rightHand.position.set(0.1, -0.09, 0.12);
    rightHand.scale.set(1.2, 0.8, 1.0);
    group.add(rightHand);
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.09), gloveMat);
    glove.position.set(0.1, -0.1, 0.16);
    group.add(glove);

    group.position.set(0.2, -0.18, -0.4);
    group.userData.basePosition = { x: 0.2, y: -0.18, z: -0.4 };
    group.userData.baseRotation = { x: 0, y: 0, z: 0 };
    group.visible = false;
    this.viewmodelGroup.add(group);
    this.weaponMeshes[weaponId] = group;
    return group;
  }
}
