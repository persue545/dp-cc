import * as THREE from 'three';

export class Renderer {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: document.getElementById('gameCanvas'),
      antialias: true
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xb8ddff);
    this.scene.fog = new THREE.FogExp2(0xb8ddff, 0.0045);
    this._addStylizedSky();

    // Lighting
    const ambient = new THREE.AmbientLight(0xfff0ff, 0.65);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xfff1c9, 1.45);
    sun.position.set(45, 70, 35);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 250;
    sun.shadow.camera.left = -90;
    sun.shadow.camera.right = 90;
    sun.shadow.camera.top = 90;
    sun.shadow.camera.bottom = -90;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const hemi = new THREE.HemisphereLight(0xc7e7ff, 0xffc3a2, 0.55);
    this.scene.add(hemi);

    const rim = new THREE.DirectionalLight(0x8fd7ff, 0.55);
    rim.position.set(-35, 24, -25);
    this.scene.add(rim);

    // Camera
    this.camera = new THREE.PerspectiveCamera(90, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(0, 1.7, 0);

    // Handle resize
    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    });
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  _addStylizedSky() {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#8fcfff');
    g.addColorStop(0.45, '#d9f3ff');
    g.addColorStop(0.72, '#ffe1d7');
    g.addColorStop(1, '#ffd6a8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(260, 32, 16),
      new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false })
    );
    sky.name = 'stylized-sky';
    this.scene.add(sky);

    const sunDisk = new THREE.Mesh(
      new THREE.CircleGeometry(11, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff5bd, transparent: true, opacity: 0.75, fog: false })
    );
    sunDisk.position.set(58, 80, -90);
    sunDisk.lookAt(0, 8, 0);
    this.scene.add(sunDisk);
  }
}
