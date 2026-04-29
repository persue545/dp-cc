import * as THREE from 'three';

const TEAM_COLORS = {
  0: 0xff9b63,
  1: 0x65b9ff,
};

const TEAM_ACCENTS = {
  0: 0xffd27a,
  1: 0xb8e8ff,
};

export class EntityRenderer {
  constructor(scene) {
    this.scene = scene;
    this.entities = new Map(); // playerId -> mesh group
    this.bombMesh = null;
    this.smoothing = 14;
  }

  updateEntities(players, bots) {
    const seenIds = new Set();

    // Update human players
    for (const player of players) {
      seenIds.add(player.id);
      this._updatePlayerMesh(player);
    }

    // Update bots
    for (const bot of bots) {
      seenIds.add(bot.id);
      this._updatePlayerMesh(bot);
    }

    // Remove dead entities
    for (const [id, group] of this.entities) {
      if (!seenIds.has(id)) {
        this.scene.remove(group);
        this.entities.delete(id);
      }
    }
  }

  _updatePlayerMesh(player) {
    let group = this.entities.get(player.id);

    if (!player.alive) {
      if (group) {
        this.scene.remove(group);
        this.entities.delete(player.id);
      }
      return;
    }

    if (!group) {
      group = this._createPlayerMesh(player);
      this.entities.set(player.id, group);
      group.position.set(player.position[0], player.position[1], player.position[2]);
    }

    group.userData.targetPosition = [...player.position];
    group.userData.targetYaw = player.yaw || 0;
    group.userData.crouching = !!player.crouching;
    group.userData.speed = player.velocity
      ? Math.sqrt(player.velocity[0] ** 2 + player.velocity[2] ** 2)
      : 0;

    // Make invisible if looking at own mesh (shouldn't happen normally)
    group.visible = true;

    // Update name tag
    if (group.userData.nameSprite) {
      group.userData.nameSprite.position.set(0, 2.2, 0);
    }
  }

  _createPlayerMesh(player) {
    const group = new THREE.Group();
    const color = TEAM_COLORS[player.team] || 0x888888;
    const accent = TEAM_ACCENTS[player.team] || 0xffffff;
    const bodyMat = new THREE.MeshToonMaterial({ color });
    const accentMat = new THREE.MeshToonMaterial({ color: accent });
    const skinMat = new THREE.MeshToonMaterial({ color: 0xffd5b8 });
    const darkMat = new THREE.MeshToonMaterial({ color: 0x27304d });
    const outlineMat = new THREE.MeshBasicMaterial({ color: 0x20263f, side: THREE.BackSide });

    // Body: stylized anime tactical silhouette
    const bodyGeo = new THREE.CylinderGeometry(0.24, 0.32, 1.1, 8);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.78;
    body.castShadow = true;
    group.add(body);
    this._addOutline(group, body, outlineMat, 1.08);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.1), accentMat);
    chest.position.set(0, 1.05, -0.24);
    chest.castShadow = true;
    group.add(chest);

    // Head and hair
    const headGeo = new THREE.SphereGeometry(0.19, 12, 10);
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.48;
    head.castShadow = true;
    group.add(head);
    this._addOutline(group, head, outlineMat, 1.1);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.205, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), darkMat);
    hair.position.set(0, 1.56, -0.02);
    hair.scale.set(1.05, 0.7, 1.0);
    group.add(hair);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.035), accentMat);
    visor.position.set(0, 1.5, -0.17);
    group.add(visor);

    // Limbs
    const parts = { leftArm: null, rightArm: null, leftLeg: null, rightLeg: null, coat: null };
    const limbGeo = new THREE.CapsuleGeometry(0.055, 0.52, 4, 8);
    const legGeo = new THREE.CapsuleGeometry(0.075, 0.58, 4, 8);

    parts.leftArm = new THREE.Mesh(limbGeo, darkMat);
    parts.leftArm.position.set(-0.34, 0.95, -0.02);
    parts.leftArm.rotation.z = 0.22;
    group.add(parts.leftArm);

    parts.rightArm = new THREE.Mesh(limbGeo, darkMat);
    parts.rightArm.position.set(0.34, 0.95, -0.02);
    parts.rightArm.rotation.z = -0.22;
    group.add(parts.rightArm);

    parts.leftLeg = new THREE.Mesh(legGeo, darkMat);
    parts.leftLeg.position.set(-0.12, 0.34, 0);
    group.add(parts.leftLeg);

    parts.rightLeg = new THREE.Mesh(legGeo, darkMat);
    parts.rightLeg.position.set(0.12, 0.34, 0);
    group.add(parts.rightLeg);

    parts.coat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.72, 5, 1, true), bodyMat);
    parts.coat.position.set(0, 0.57, 0.04);
    parts.coat.rotation.y = Math.PI / 5;
    group.add(parts.coat);

    const weapon = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.58), darkMat);
    weapon.position.set(0.28, 1.02, -0.32);
    weapon.rotation.x = -0.14;
    group.add(weapon);
    parts.weapon = weapon;

    // Name tag
    const nameSprite = this._createNameSprite(player.name);
    nameSprite.position.set(0, 2.2, 0);
    group.add(nameSprite);
    group.userData.nameSprite = nameSprite;

    // Team indicator ring
    const ringGeo = new THREE.TorusGeometry(0.3, 0.03, 8, 8);
    const ringMat = new THREE.MeshBasicMaterial({ color });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    group.add(ring);
    parts.ring = ring;
    group.userData.parts = parts;

    this.scene.add(group);
    return group;
  }

  _addOutline(group, mesh, mat, scale) {
    const outline = mesh.clone();
    outline.material = mat;
    outline.scale.multiplyScalar(scale);
    outline.renderOrder = -1;
    group.add(outline);
  }

  _createNameSprite(name) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(20, 30, 55, 0.72)';
    ctx.roundRect(10, 12, 236, 40, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 128, 32);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    const spriteMat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(2, 0.5, 1);
    return sprite;
  }

  updateBomb(bombData) {
    if (!bombData) {
      if (this.bombMesh) {
        this.scene.remove(this.bombMesh);
        this.bombMesh = null;
      }
      return;
    }

    if (!this.bombMesh) {
      this.bombMesh = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.34, 1),
        new THREE.MeshToonMaterial({ color: 0xff7aa8, emissive: 0xff3366, emissiveIntensity: 0.42 })
      );
      core.scale.set(1.0, 0.65, 1.25);
      core.castShadow = true;
      this.bombMesh.add(core);

      const frame = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.035, 8, 18),
        new THREE.MeshToonMaterial({ color: 0x24315f })
      );
      frame.rotation.x = Math.PI / 2;
      this.bombMesh.add(frame);
      this.scene.add(this.bombMesh);

      // Blinking red light
      const lightGeo = new THREE.SphereGeometry(0.05, 4, 4);
      const lightMat = new THREE.MeshBasicMaterial({ color: 0xffff88 });
      this.bombLight = new THREE.Mesh(lightGeo, lightMat);
      this.bombLight.position.set(0, 0.15, 0);
      this.bombMesh.add(this.bombLight);
      this.bombMesh.position.set(
        bombData.position[0],
        bombData.position[1],
        bombData.position[2]
      );
    }

    this.bombMesh.userData.targetPosition = [...bombData.position];

    // Blink light when planted
    if (bombData.state === 'planted' && this.bombLight) {
      this.bombLight.visible = Math.floor(Date.now() / 500) % 2 === 0;
      this.bombMesh.rotation.y += 0.04;
    }
  }

  update(dt) {
    const t = Math.min(dt * this.smoothing, 1);
    const time = performance.now() / 1000;

    for (const group of this.entities.values()) {
      const target = group.userData.targetPosition;
      if (!target) continue;
      group.position.x += (target[0] - group.position.x) * t;
      group.position.y += (target[1] - group.position.y) * t;
      group.position.z += (target[2] - group.position.z) * t;
      const yaw = group.userData.targetYaw || 0;
      let delta = yaw - group.rotation.y;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      group.rotation.y += delta * t;

      const parts = group.userData.parts;
      if (parts) {
        const speed = group.userData.speed || 0;
        const stride = Math.min(speed / 5, 1);
        const walk = Math.sin(time * 9 + group.id) * stride;
        parts.leftLeg.rotation.x = walk * 0.45;
        parts.rightLeg.rotation.x = -walk * 0.45;
        parts.leftArm.rotation.x = -walk * 0.28;
        parts.rightArm.rotation.x = walk * 0.28;
        parts.coat.rotation.x = -0.12 + Math.abs(walk) * 0.12;
        parts.weapon.position.y = 1.02 + Math.abs(walk) * 0.025;
        const targetScaleY = group.userData.crouching ? 0.78 : 1;
        group.scale.y += (targetScaleY - group.scale.y) * Math.min(dt * 12, 1);
        parts.ring.rotation.z += dt * 1.5;
      }
    }

    if (this.bombMesh && this.bombMesh.userData.targetPosition) {
      const target = this.bombMesh.userData.targetPosition;
      this.bombMesh.position.x += (target[0] - this.bombMesh.position.x) * t;
      this.bombMesh.position.y += (target[1] - this.bombMesh.position.y) * t;
      this.bombMesh.position.z += (target[2] - this.bombMesh.position.z) * t;
    }
  }

  clear() {
    for (const [id, group] of this.entities) {
      this.scene.remove(group);
    }
    this.entities.clear();

    if (this.bombMesh) {
      this.scene.remove(this.bombMesh);
      this.bombMesh = null;
    }
  }
}
