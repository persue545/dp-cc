import * as THREE from 'three';

// Collision helpers — derive from canonical MAP_DATA (fetched from server)
const WALL_HEIGHT = 4;

function box(x1, y1, z1, x2, y2, z2, kind = 'solid') {
  return {
    kind,
    min: [Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2)],
    max: [Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2)]
  };
}

function wall(x1, z1, x2, z2, h = WALL_HEIGHT, y1 = 0) {
  return box(x1, y1, z1, x2, y1 + h, z2, 'wall');
}

function crate(x, z, w = 1, d = 1, h = 1.2) {
  return box(x - w/2, 0, z - d/2, x + w/2, h, z + d/2, 'crate');
}

function platform(x1, z1, x2, z2, h = 0.5) {
  return box(x1, 0, z1, x2, h, z2, 'platform');
}

function deriveCollisionData(mapData) {
  const data = [
    // Ground
    box(mapData.bounds.minX - 15, -0.3, mapData.bounds.minZ - 5, mapData.bounds.maxX + 15, 0, mapData.bounds.maxZ + 5, 'ground'),
  ];

  // Walls from map data
  for (const w of mapData.walls) {
    data.push(wall(w.x1, w.z1, w.x2, w.z2, w.h));
  }

  // Crates from map data
  for (const c of mapData.crates) {
    data.push(crate(c.x, c.z, c.w, c.d, c.h));
  }

  // Platforms from map data
  for (const p of mapData.platforms) {
    data.push(platform(p.x1, p.z1, p.x2, p.z2, p.h));
  }

  return data;
}

// ===== PROCEDURAL TEXTURES =====
function _createConcreteTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d7e8f6';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = (x + y) % 64 === 0 ? '#cce3f3' : '#e5f4ff';
      ctx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  ctx.strokeStyle = 'rgba(78, 148, 196, 0.28)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
  for (let y = 0; y <= 256; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

function _createMetalTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7994c9';
  ctx.fillRect(0, 0, 256, 256);
  // Brushed lines
  for (let y = 0; y < 256; y += 3) {
    const v = 120 + Math.random() * 30;
    ctx.fillStyle = `rgb(${v},${v + 20},${Math.min(255, v + 55)})`;
    ctx.fillRect(0, y, 256, 2);
  }
  // Rivets
  for (let x = 30; x < 256; x += 50) {
    for (let y = 30; y < 256; y += 50) {
      ctx.fillStyle = '#b9d5ff';
      ctx.beginPath();
      ctx.arc(x + Math.random()*5, y + Math.random()*5, 3, 0, Math.PI*2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

function _createWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d58a75';
  ctx.fillRect(0, 0, 256, 256);
  // Wood grain
  for (let y = 0; y < 256; y++) {
    const v = 190 + Math.sin(y * 0.12) * 20 + Math.sin(y * 0.3) * 8;
    ctx.fillStyle = `rgb(${v},${Math.max(110, v * 0.68)},${Math.max(105, v * 0.62)})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

function _createTileTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8eef9';
  ctx.fillRect(0, 0, 256, 256);
  // Tiles
  ctx.strokeStyle = '#aac8ee';
  ctx.lineWidth = 2;
  for (let x = 0; x < 256; x += 64) {
    for (let y = 0; y < 256; y += 64) {
      const tint = 228 + Math.random() * 18;
      ctx.fillStyle = `rgb(${tint},${Math.min(255, tint + 8)},255)`;
      ctx.fillRect(x+1, y+1, 62, 62);
      ctx.strokeRect(x, y, 64, 64);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

function _createHazardTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8fd7ff';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#ffb4d2';
  const stripeW = 22;
  for (let d = -256; d < 512; d += stripeW * 2) {
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(d, -300, stripeW, 600);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

// ===== MATERIALS =====
let MATS = null;
function getMaterials() {
  if (MATS) return MATS;
  MATS = {
    floor: new THREE.MeshToonMaterial({ map: _createTileTexture(), color: 0xffffff, name: 'floor' }),
    wall: new THREE.MeshToonMaterial({ map: _createConcreteTexture(), color: 0xffffff, name: 'wall' }),
    wallDark: new THREE.MeshToonMaterial({ color: 0x9ab6ea, name: 'wallDark' }),
    crate: new THREE.MeshToonMaterial({ map: _createWoodTexture(), color: 0xffffff, name: 'crate' }),
    platform: new THREE.MeshToonMaterial({ map: _createTileTexture(), color: 0xf4fbff, name: 'platform' }),
    metal: new THREE.MeshToonMaterial({ map: _createMetalTexture(), color: 0xffffff, name: 'metal' }),
    hazard: new THREE.MeshToonMaterial({ map: _createHazardTexture(), color: 0xffffff, name: 'hazard' }),
    sandbag: new THREE.MeshToonMaterial({ color: 0xf0c6a7, name: 'sandbag' }),
    barrel: new THREE.MeshToonMaterial({ color: 0x83d7c8, name: 'barrel' }),
    bombsite: new THREE.MeshToonMaterial({ color: 0xff9f7a, emissive: 0xff5d8f, emissiveIntensity: 0.28 }),
    marker: new THREE.MeshToonMaterial({ color: 0x77d9ff, emissive: 0x45aaff, emissiveIntensity: 0.25 }),
    pipe: new THREE.MeshToonMaterial({ color: 0x667db8, name: 'pipe' }),
    light: new THREE.MeshBasicMaterial({ color: 0xfff8e8 }),
    bannerPink: new THREE.MeshToonMaterial({ color: 0xff8fbe, side: THREE.DoubleSide }),
    bannerBlue: new THREE.MeshToonMaterial({ color: 0x78caff, side: THREE.DoubleSide }),
    crystal: new THREE.MeshToonMaterial({ color: 0x8de8ff, emissive: 0x40baff, emissiveIntensity: 0.55 }),
    leaf: new THREE.MeshToonMaterial({ color: 0xffa6c8 }),
    trunk: new THREE.MeshToonMaterial({ color: 0xc58b70 }),
    outline: new THREE.MeshBasicMaterial({ color: 0x283052, side: THREE.BackSide }),
  };
  return MATS;
}

// ===== DECORATION HELPERS =====
function _addEdgeStrips(scene, boxData, mat) {
  const w = boxData.max[0] - boxData.min[0];
  const h = boxData.max[1] - boxData.min[1];
  const d = boxData.max[2] - boxData.min[2];
  const cx = boxData.min[0] + w/2;
  const cy = boxData.min[1] + h/2;
  const cz = boxData.min[2] + d/2;
  const stripH = 0.08;
  const stripW = 0.06;

  // Top edge strips along X edges
  const topY = boxData.max[1];
  const edges = [
    { px: cx, py: topY, pz: boxData.min[2], sx: w + stripW*2, sz: stripW },
    { px: cx, py: topY, pz: boxData.max[2], sx: w + stripW*2, sz: stripW },
    { px: boxData.min[0], py: topY, pz: cz, sx: stripW, sz: d },
    { px: boxData.max[0], py: topY, pz: cz, sx: stripW, sz: d },
  ];

  for (const e of edges) {
    const geo = new THREE.BoxGeometry(e.sx, stripH, e.sz);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(e.px, e.py + stripH/2, e.pz);
    mesh.castShadow = true;
    scene.add(mesh);
  }
}

function _addPipes(scene, wallBox, mat) {
  const h = wallBox.max[1] - wallBox.min[1];
  if (h < 2) return;
  // Add vertical pipe at wall corners
  const corners = [
    [wallBox.min[0] + 0.1, wallBox.min[2] + 0.1],
    [wallBox.max[0] - 0.1, wallBox.min[2] + 0.1],
    [wallBox.min[0] + 0.1, wallBox.max[2] - 0.1],
    [wallBox.max[0] - 0.1, wallBox.max[2] - 0.1],
  ];
  for (const [cx, cz] of corners) {
    const geo = new THREE.CylinderGeometry(0.06, 0.06, h, 6);
    const pipe = new THREE.Mesh(geo, mat);
    pipe.position.set(cx, h/2, cz);
    pipe.castShadow = true;
    scene.add(pipe);
    // Joint ring
    if (h > 3) {
      const ringGeo = new THREE.TorusGeometry(0.08, 0.02, 4, 6);
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.set(cx, h * 0.7, cz);
      scene.add(ring);
    }
  }
}

function _addOverheadLight(scene, x, y, z, color = 0xffeedd) {
  const matLight = new THREE.MeshStandardMaterial({
    color, roughness: 0.2, emissive: color, emissiveIntensity: 0.6
  });
  const fixtureGeo = new THREE.BoxGeometry(1.2, 0.1, 0.5);
  const fixture = new THREE.Mesh(fixtureGeo, matLight);
  fixture.position.set(x, y, z);
  fixture.castShadow = true;
  scene.add(fixture);

  const bulbGeo = new THREE.SphereGeometry(0.08, 6, 6);
  const bulb = new THREE.Mesh(bulbGeo, matLight);
  bulb.position.set(x, y, z);
  scene.add(bulb);

  // Small point light
  const ptLight = new THREE.PointLight(color, 0.4, 12);
  ptLight.position.set(x, y, z);
  scene.add(ptLight);
}

function _addBarrel(scene, x, z, mat) {
  const group = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12);
  const body = new THREE.Mesh(bodyGeo, mat);
  body.position.y = 0.45;
  group.add(body);
  // Rings
  for (const ry of [0.2, 0.5, 0.8]) {
    const ringGeo = new THREE.TorusGeometry(0.32, 0.04, 6, 12);
    const ring = new THREE.Mesh(ringGeo, getMaterials().metal);
    ring.position.y = ry;
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
  }
  group.position.set(x, 0, z);
  scene.add(group);
}

function _addSandbags(scene, x, z, count = 3) {
  const mat = getMaterials().sandbag;
  for (let i = 0; i < count; i++) {
    const geo = new THREE.SphereGeometry(0.25, 6, 4, 0, Math.PI*2, 0, Math.PI/2);
    geo.scale(1, 0.5, 1.2);
    const bag = new THREE.Mesh(geo, mat);
    bag.position.set(x + i * 0.3 - (count-1)*0.15, 0.12, z);
    bag.castShadow = true;
    bag.receiveShadow = true;
    scene.add(bag);
  }
}

function _addZoneLabel(scene, text, position, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
  ctx.font = 'bold 36px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.position.set(position[0], position[1], position[2]);
  sprite.scale.set(8, 2, 1);
  scene.add(sprite);
}

// ===== MAIN CLASS =====
export class MapBuilder {
  constructor(scene) {
    this.scene = scene;
    this.collisionData = [];
    this.bombsites = null;
    this.spawnPoints = null;
  }

  // Accept MAP_DATA from shared/MapData.js (fetched via /api/mapdata)
  build(mapData) {
    if (!mapData) {
      console.warn('MapBuilder.build() called without mapData, using empty map');
      mapData = {
        walls: [], crates: [], platforms: [],
        bombsites: {}, spawnPoints: { t: [], ct: [] },
        decorations: {}
      };
    }

    this.bombsites = mapData.bombsites;
    this.spawnPoints = mapData.spawnPoints;
    this._decorations = mapData.decorations || {};
    this.collisionData = deriveCollisionData(mapData);

    this._buildFromCollisionData();
    this._addFloor();
    this._addDecorations();
    this._addAnimeSetDressing();
    this._addLights();
    this._addZoneLabels();
    this._addSkybox();
    return this.collisionData;
  }

  _buildFromCollisionData() {
    const mats = getMaterials();
    for (const boxData of this.collisionData) {
      const w = boxData.max[0] - boxData.min[0];
      const h = boxData.max[1] - boxData.min[1];
      const d = boxData.max[2] - boxData.min[2];

      const geo = new THREE.BoxGeometry(Math.max(w, 0.05), Math.max(h, 0.05), Math.max(d, 0.05));
      let mat, isWall = false;

      if (h <= 0.1) {
        mat = mats.bombsite;
      } else if (h <= 0.7) {
        mat = mats.platform;
      } else if (h < 2) {
        mat = mats.crate;
      } else if (w <= 0.5 || d <= 0.5) {
        mat = mats.wall;
        isWall = true;
      } else {
        mat = mats.wall;
        isWall = true;
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.set(
        boxData.min[0] + w / 2,
        boxData.min[1] + h / 2,
        boxData.min[2] + d / 2
      );
      this.scene.add(mesh);
      this._addOutline(mesh, boxData);

      // Edge strips and pipes on tall walls
      if (isWall && h >= 3) {
        _addEdgeStrips(this.scene, boxData, mats.metal);
        _addPipes(this.scene, boxData, mats.pipe);
      }
    }
  }

  _addFloor() {
    const mats = getMaterials();
    const floorGeo = new THREE.PlaneGeometry(80, 100, 10, 10);
    const floor = new THREE.Mesh(floorGeo, mats.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.02, 0);
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  _addOutline(mesh, boxData) {
    const mats = getMaterials();
    const w = boxData.max[0] - boxData.min[0];
    const h = boxData.max[1] - boxData.min[1];
    const d = boxData.max[2] - boxData.min[2];
    if (h <= 0.1 || Math.max(w, d) > 70) return;
    const outline = mesh.clone();
    outline.material = mats.outline;
    outline.scale.set(1.018, 1.018, 1.018);
    outline.renderOrder = -1;
    this.scene.add(outline);
  }

  _addDecorations() {
    const mats = getMaterials();
    const deco = this._decorations || {};

    // Barrels
    for (const [bx, bz] of (deco.barrels || [])) {
      _addBarrel(this.scene, bx, bz, mats.barrel);
    }

    // Sandbag groups
    for (const [sx, sz, count] of (deco.sandbags || [])) {
      _addSandbags(this.scene, sx, sz, count);
    }

    // Barricades
    for (const [bx, bz, rot] of (deco.barricades || [])) {
      this._addBarricade(bx, bz, rot);
    }

    // Door frames
    for (const [dx, dz, rot] of (deco.doorFrames || [])) {
      this._addDoorFrame(dx, dz, rot);
    }

    // Caution tape
    for (const [x1, z1, x2, z2, y] of (deco.cautionTape || [])) {
      this._addCautionTape(x1, z1, x2, z2, y);
    }

    // Overhead lights
    for (const [lx, ly, lz, color] of (deco.overheadLights || [])) {
      _addOverheadLight(this.scene, lx, ly, lz, color);
    }

    // Target dummies
    for (const [tx, tz] of (deco.targetDummies || [])) {
      this._addTargetDummy(tx, tz);
    }
  }

  _addTargetDummy(x, z) {
    const mats = getMaterials();
    const group = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.25, 0.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x334, roughness: 0.8 })
    );
    torso.position.y = 0.6;
    group.add(torso);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xcc8844, roughness: 0.6 })
    );
    head.position.y = 1.3;
    group.add(head);
    group.position.set(x, 0, z);
    group.castShadow = true;
    this.scene.add(group);
  }

  _addBarricade(x, z, rotY = 0) {
    const mats = getMaterials();
    const group = new THREE.Group();
    // Jersey barrier shape: wider base, tapered top
    const baseGeo = new THREE.BoxGeometry(1.8, 0.5, 0.8);
    const base = new THREE.Mesh(baseGeo, mats.wallDark);
    base.position.y = 0.25;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    // Top taper
    const topGeo = new THREE.BoxGeometry(0.6, 0.4, 0.8);
    const top = new THREE.Mesh(topGeo, mats.wallDark);
    top.position.y = 0.7;
    top.castShadow = true;
    group.add(top);
    // Hazard stripe
    const stripeGeo = new THREE.BoxGeometry(1.6, 0.05, 0.82);
    const stripe = new THREE.Mesh(stripeGeo, mats.hazard);
    stripe.position.y = 0.5;
    group.add(stripe);

    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    this.scene.add(group);
  }

  _addDoorFrame(x, z, rotY = 0) {
    const mats = getMaterials();
    const group = new THREE.Group();
    const frameH = 2.8;
    const frameW = 2.0;
    // Vertical posts
    for (const side of [-1, 1]) {
      const postGeo = new THREE.BoxGeometry(0.08, frameH, 0.08);
      const post = new THREE.Mesh(postGeo, mats.metal);
      post.position.set(side * frameW / 2, frameH / 2, 0);
      group.add(post);
    }
    // Top beam
    const beamGeo = new THREE.BoxGeometry(frameW, 0.08, 0.08);
    const beam = new THREE.Mesh(beamGeo, mats.metal);
    beam.position.set(0, frameH, 0);
    group.add(beam);

    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    this.scene.add(group);
  }

  _addCautionTape(x1, z1, x2, z2, y) {
    const mats = getMaterials();
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.sqrt(dx * dx + dz * dz);
    if (length < 0.1) return;
    const angle = Math.atan2(dx, dz);

    const group = new THREE.Group();
    // Tape strip — segmented for sag effect
    const segments = 4;
    const segLen = length / segments;
    for (let i = 0; i < segments; i++) {
      const segGeo = new THREE.BoxGeometry(segLen, 0.01, 0.06);
      const seg = new THREE.Mesh(segGeo, mats.hazard);
      seg.position.set(0, -Math.sin(i * 0.5) * 0.12, i * segLen - length / 2 + segLen / 2);
      group.add(seg);
    }

    const midX = (x1 + x2) / 2;
    const midZ = (z1 + z2) / 2;
    group.position.set(midX, y, midZ);
    group.rotation.y = angle;
    this.scene.add(group);
  }

  _addLights() {
    const pointLights = this._decorations.pointLights || [];
    for (const [px, py, pz, color, intensity, distance] of pointLights) {
      const pt = new THREE.PointLight(color, intensity, distance);
      pt.position.set(px, py, pz);
      this.scene.add(pt);
    }
  }

  _addAnimeSetDressing() {
    const mats = getMaterials();
    const bannerData = [
      [-30, -18, 0, mats.bannerBlue], [-30, 18, 0, mats.bannerPink],
      [30, -18, 0, mats.bannerPink], [30, 18, 0, mats.bannerBlue],
      [0, -40, Math.PI / 2, mats.bannerBlue], [0, 40, Math.PI / 2, mats.bannerPink],
    ];

    for (const [x, z, rot, mat] of bannerData) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 8), mats.metal);
      pole.position.set(x, 1.6, z);
      pole.castShadow = true;
      this.scene.add(pole);

      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.2, 3, 6), mat);
      cloth.position.set(x, 2.1, z);
      cloth.rotation.y = rot;
      cloth.userData.wave = Math.random() * Math.PI * 2;
      cloth.castShadow = true;
      this.scene.add(cloth);
    }

    for (const [x, z] of [[-31, -36], [31, 36], [-31, 32], [31, -34], [-12, 34], [13, -37]]) {
      this._addStylizedTree(x, z);
    }

    for (const [x, z] of [[2, 14], [18, -17], [-18, -12], [-29, 12], [29, -8]]) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), mats.crystal);
      crystal.position.set(x, 0.55, z);
      crystal.rotation.y = Math.random() * Math.PI;
      crystal.castShadow = true;
      this.scene.add(crystal);
      const light = new THREE.PointLight(0x73ddff, 0.28, 8);
      light.position.set(x, 1.4, z);
      this.scene.add(light);
    }
  }

  _addStylizedTree(x, z) {
    const mats = getMaterials();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.1, 7), mats.trunk);
    trunk.position.set(x, 1.05, z);
    trunk.castShadow = true;
    this.scene.add(trunk);

    const crown = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.9 - i * 0.06, 10, 8), mats.leaf);
      const angle = i * Math.PI * 0.42;
      leaf.position.set(Math.cos(angle) * 0.45, 2.1 + i * 0.13, Math.sin(angle) * 0.35);
      leaf.scale.set(1.1, 0.75, 1.0);
      leaf.castShadow = true;
      crown.add(leaf);
    }
    crown.position.set(x, 0.35, z);
    this.scene.add(crown);
  }

  _addZoneLabels() {
    _addZoneLabel(this.scene, 'A', [20, 0.8, -26], 0xff5722);
    _addZoneLabel(this.scene, 'B', [-22, 0.8, 2], 0x2196f3);
  }

  _addSkybox() {
    const buildingMat = new THREE.MeshToonMaterial({ color: 0x9ec8ff });
    const roofMat = new THREE.MeshToonMaterial({ color: 0xff9ac0 });
    const geo = new THREE.BoxGeometry(5, 8, 5);

    for (let i = 0; i < 24; i++) {
      const building = new THREE.Mesh(geo, buildingMat);
      const angle = (i / 24) * Math.PI * 2;
      const dist = 78 + Math.random() * 18;
      const h = 5 + Math.random() * 16;
      building.scale.set(1 + Math.random() * 2.8, h / 8, 1 + Math.random() * 2.8);
      building.position.set(Math.cos(angle) * dist, h / 2, Math.sin(angle) * dist);
      this.scene.add(building);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4, 2.2, 4), roofMat);
      roof.position.set(building.position.x, h + 1.1, building.position.z);
      roof.rotation.y = Math.PI / 4;
      this.scene.add(roof);
    }

    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, fog: false });
    for (let i = 0; i < 18; i++) {
      const cloud = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.6 + Math.random(), 8, 6), cloudMat);
        puff.position.set(j * 1.6, Math.sin(j) * 0.4, Math.random() * 0.8);
        puff.scale.y = 0.45;
        cloud.add(puff);
      }
      const angle = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 75;
      cloud.position.set(Math.cos(angle) * dist, 24 + Math.random() * 20, Math.sin(angle) * dist);
      cloud.rotation.y = -angle;
      this.scene.add(cloud);
    }
  }

  getCollisionData() { return this.collisionData; }
  getBombsites() { return this.bombsites; }
  getSpawnPoints() { return this.spawnPoints; }
}
