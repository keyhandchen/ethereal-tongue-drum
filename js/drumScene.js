import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getTongueSlots, KEY_BINDINGS } from './scales.js';

export const DRUM_FINISHES = {
  indigo: {
    id: 'indigo',
    name: '深靛藍',
    bodyColor: '#1b2638',
    tongueColor: '#22314a',
    metalness: 0.82,
    roughness: 0.30,
    clearcoat: 0.48,
    collarColor: '#d8b268',
    darkLabels: false,
  },
  green: {
    id: 'green',
    name: '金屬綠',
    bodyColor: '#12463a',
    tongueColor: '#195e4e',
    metalness: 0.86,
    roughness: 0.24,
    clearcoat: 0.60,
    collarColor: '#e2c27a',
    darkLabels: false,
  },
  silver: {
    id: 'silver',
    name: '金屬銀',
    bodyColor: '#9aa6b5',
    tongueColor: '#b5c1cf',
    metalness: 0.90,
    roughness: 0.22,
    clearcoat: 0.52,
    collarColor: '#d8e1ec',
    darkLabels: true,
  },
  red: {
    id: 'red',
    name: '金屬紅',
    bodyColor: '#631420',
    tongueColor: '#821c2c',
    metalness: 0.85,
    roughness: 0.23,
    clearcoat: 0.65,
    collarColor: '#e6c27a',
    darkLabels: false,
  },
};

export const FINISH_ORDER = ['indigo', 'green', 'silver', 'red'];

/**
 * 3D Steel Tongue Drum Scene (Three.js 空靈鼓 3D 場景 · 支援 10 音 / 15 音與金屬烤漆換色)
 */
export class TongueDrumScene {
  constructor(container, { onStrike, onHover, onLotusClick, noteCount = 15 }) {
    this.container = container;
    this.onStrike = onStrike;
    this.onHover = onHover;
    this.onLotusClick = onLotusClick;
    this.noteCount = noteCount === 10 ? 10 : 15;
    this.finish = DRUM_FINISHES.indigo;
    this.lotusHovered = false;

    this.tongues = [];       // Array of tongue state objects
    this.tongueMeshes = [];  // Raycast targets
    this.ripples = [];       // Active expanding 3D strike ripples
    this.particles = [];     // Rising luminous particles
    this.showLabels = true;
    this.showMallet = true;
    this.currentScale = null;
    this.hoveredIndex = -1;
    this.clock = new THREE.Clock();
    this.activeTonguePointers = new Set();

    // Mallet animation state
    this.malletAnim = {
      active: false,
      t: 0,
      duration: 0.28,
      startPos: new THREE.Vector3(2.4, 2.2, 2.0),
      targetPos: new THREE.Vector3(0, 0.75, 0),
      restPos: new THREE.Vector3(2.8, 1.9, 2.2),
    };

    this._initRenderer();
    this._initSceneAndLights();
    this._buildEnvironment();
    this._buildDrum();
    this._buildMallet();
    this._buildAmbientDust();
    this._initInteraction();

    this._boundResize = this._onResize.bind(this);
    window.addEventListener('resize', this._boundResize);
    this._animate();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);
  }

  _initSceneAndLights() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090d16');
    this.scene.fog = new THREE.FogExp2('#090d16', 0.045);

    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 100);
    this._applyDefaultCameraPosition(aspect);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 10.5;
    this.controls.minPolarAngle = 0.05;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.target.set(0, 0.32, 0);

    // Warm key light (amber-gold)
    const keyLight = new THREE.DirectionalLight('#ffecd2', 2.4);
    keyLight.position.set(4.5, 8.5, 4.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 20;
    const d = 4.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    // Cool ethereal cyan rim light
    const rimLight = new THREE.DirectionalLight('#6ee7d8', 1.45);
    rimLight.position.set(-5.5, 4.0, -4.5);
    this.scene.add(rimLight);

    // Soft indigo fill from below/front
    const fillLight = new THREE.PointLight('#6b82d6', 1.2, 16);
    fillLight.position.set(0, 3.2, -3.5);
    this.scene.add(fillLight);

    const hemiLight = new THREE.HemisphereLight('#c8dafc', '#18141c', 0.65);
    this.scene.add(hemiLight);
  }

  _buildEnvironment() {
    // Procedural studio lightbox environment map for rich metallic steel reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#0c1220');

    const panelMatWarm = new THREE.MeshBasicMaterial({ color: '#ffe5bd' });
    const panelWarm = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), panelMatWarm);
    panelWarm.position.set(5, 7, 5);
    panelWarm.lookAt(0, 0, 0);
    envScene.add(panelWarm);

    const panelMatCool = new THREE.MeshBasicMaterial({ color: '#78e6d8' });
    const panelCool = new THREE.Mesh(new THREE.PlaneGeometry(7, 4), panelMatCool);
    panelCool.position.set(-6, 5, -4);
    panelCool.lookAt(0, 0, 0);
    envScene.add(panelCool);

    const panelMatSoft = new THREE.MeshBasicMaterial({ color: '#394c7a' });
    const panelSoft = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), panelMatSoft);
    panelSoft.position.set(0, 9, 0);
    panelSoft.rotation.x = Math.PI / 2;
    envScene.add(panelSoft);

    const envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = envRT.texture;
    pmrem.dispose();

    // Zen meditation plinth / slate platform underneath the drum
    const plinthGeo = new THREE.CylinderGeometry(3.45, 3.65, 0.24, 64);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#111622',
      roughness: 0.78,
      metalness: 0.15,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.52;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    // Subtle inlaid gold ring on the plinth
    const ringGeo = new THREE.RingGeometry(2.92, 2.95, 80);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#d4af63',
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.395;
    this.scene.add(ring);

    // Soft shadow-catching ground plane
    const groundGeo = new THREE.CircleGeometry(18, 64);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#080c14',
      roughness: 0.92,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.64;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  _createSteelTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    // Subtle hammered + circular brushed steel grain
    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 1 + Math.random() * 5;
      const shade = 115 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.14)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
  }

  _createLotusCenterTexture(darkInk = false) {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const lotusCy = 415; // Shifted slightly upward so "keyhand協作" sits gracefully right below

    const primaryStroke = darkInk ? 'rgba(24, 34, 52, 0.82)' : 'rgba(230, 194, 122, 0.88)';
    const softStroke = darkInk ? 'rgba(24, 34, 52, 0.42)' : 'rgba(230, 194, 122, 0.42)';
    const faintStroke = darkInk ? 'rgba(24, 34, 52, 0.22)' : 'rgba(230, 194, 122, 0.22)';
    const petalFill = darkInk ? 'rgba(24, 34, 52, 0.12)' : 'rgba(230, 194, 122, 0.13)';
    const innerAccent = darkInk ? 'rgba(18, 92, 86, 0.72)' : 'rgba(120, 216, 200, 0.68)';

    // Subtle outer enclosing engraving ring
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, size / 2, 476, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = faintStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, size / 2, 456, 0, Math.PI * 2);
    ctx.stroke();

    // Lotus mandala inner halo ring
    ctx.strokeStyle = primaryStroke;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, lotusCy, 275, 0, Math.PI * 2);
    ctx.stroke();

    // 8-petal outer lotus
    const petals = 8;
    for (let i = 0; i < petals; i++) {
      const angle = (i / petals) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, lotusCy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.quadraticCurveTo(64, -152, 0, -252);
      ctx.quadraticCurveTo(-64, -152, 0, -44);
      ctx.fillStyle = petalFill;
      ctx.fill();
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = primaryStroke;
      ctx.stroke();
      ctx.restore();
    }

    // 8-petal inner accent lotus
    for (let i = 0; i < petals; i++) {
      const angle = ((i + 0.5) / petals) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, lotusCy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, -32);
      ctx.quadraticCurveTo(36, -98, 0, -162);
      ctx.quadraticCurveTo(-36, -98, 0, -32);
      ctx.lineWidth = 3;
      ctx.strokeStyle = innerAccent;
      ctx.stroke();
      ctx.restore();
    }

    // Center seed dot
    ctx.beginPath();
    ctx.arc(cx, lotusCy, 24, 0, Math.PI * 2);
    ctx.fillStyle = primaryStroke;
    ctx.fill();

    // Fine ornamental divider directly below the lotus petals
    const textY = 775;
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 170, textY - 56);
    ctx.lineTo(cx - 24, textY - 56);
    ctx.moveTo(cx + 24, textY - 56);
    ctx.lineTo(cx + 170, textY - 56);
    ctx.stroke();

    // Tiny diamond ornament between divider lines
    ctx.fillStyle = innerAccent;
    ctx.beginPath();
    ctx.moveTo(cx, textY - 64);
    ctx.lineTo(cx + 8, textY - 56);
    ctx.lineTo(cx, textY - 48);
    ctx.lineTo(cx - 8, textY - 56);
    ctx.closePath();
    ctx.fill();

    // Engraved "keyhand協作" typography matching the drum's finish
    const textGrad = ctx.createLinearGradient(cx - 200, textY - 30, cx + 200, textY + 30);
    if (darkInk) {
      textGrad.addColorStop(0, '#162030');
      textGrad.addColorStop(0.5, '#2b3b52');
      textGrad.addColorStop(1, '#121a28');
    } else {
      textGrad.addColorStop(0, '#c89f54');
      textGrad.addColorStop(0.35, '#f4dca2');
      textGrad.addColorStop(0.65, '#e6c27a');
      textGrad.addColorStop(1, '#b88f46');
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 66px "Noto Serif TC", "Songti TC", "PMingLiU", Georgia, serif';

    ctx.shadowColor = darkInk ? 'rgba(255, 255, 255, 0.55)' : 'rgba(4, 8, 16, 0.9)';
    ctx.shadowBlur = darkInk ? 4 : 10;
    ctx.shadowOffsetY = darkInk ? 1.5 : 3;
    ctx.fillStyle = textGrad;
    ctx.fillText('keyhand協作', cx, textY);

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = darkInk ? 'rgba(15, 23, 38, 0.25)' : 'rgba(255, 244, 214, 0.35)';
    ctx.strokeText('keyhand協作', cx, textY);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  _buildDrum() {
    this.drumGroup = new THREE.Group();
    this.scene.add(this.drumGroup);

    this.steelBump = this._createSteelTexture();
    const steelBump = this.steelBump;

    // Lenticular steel shell profile using LatheGeometry (14-inch 15-note concert size)
    const points = [];
    const radius = 2.62;
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps; // 0 = bottom center, 1 = top center
      const theta = -Math.PI / 2 + t * Math.PI;
      const r = Math.cos(theta) * radius;
      // Slightly flattened top and bottom for an authentic tongue drum silhouette
      let y = Math.sin(theta) * 0.80;
      if (y > 0) {
        y = Math.pow(y / 0.80, 0.86) * 0.76;
      } else {
        y = -Math.pow(-y / 0.80, 0.84) * 0.66;
      }
      points.push(new THREE.Vector2(Math.max(0.001, r), y + 0.34));
    }

    const bodyGeo = new THREE.LatheGeometry(points, 80);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#1b2638',
      metalness: 0.82,
      roughness: 0.32,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
      bumpMap: steelBump,
      bumpScale: 0.012,
    });

    this.drumBody = new THREE.Mesh(bodyGeo, bodyMat);
    this.drumBody.castShadow = true;
    this.drumBody.receiveShadow = true;
    this.drumGroup.add(this.drumBody);

    // Equator braided protective rim ring
    const rimGeo = new THREE.TorusGeometry(radius + 0.01, 0.055, 16, 96);
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#3c3024',
      roughness: 0.85,
      metalness: 0.1,
      bumpMap: steelBump,
      bumpScale: 0.03,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.34;
    this.drumGroup.add(rim);

    // Subtle gold decorative collar ring around the rim
    const goldCollarGeo = new THREE.TorusGeometry(radius - 0.03, 0.014, 12, 96);
    const goldCollarMat = new THREE.MeshStandardMaterial({
      color: this.finish.collarColor,
      metalness: 0.9,
      roughness: 0.25,
    });
    this.goldCollar = new THREE.Mesh(goldCollarGeo, goldCollarMat);
    this.goldCollar.rotation.x = Math.PI / 2;
    this.goldCollar.position.y = 0.41;
    this.drumGroup.add(this.goldCollar);

    // 3 rubber feet underneath
    const footGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.14, 24);
    const footMat = new THREE.MeshStandardMaterial({ color: '#141418', roughness: 0.9 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(Math.cos(a) * 1.15, -0.32, Math.sin(a) * 1.15);
      foot.castShadow = true;
      this.drumGroup.add(foot);
    }

    // Center lotus medallion + engraved "keyhand協作" signature on top dome
    const lotusTex = this._createLotusCenterTexture(this.finish.darkLabels);
    const lotusGeo = new THREE.CircleGeometry(0.78, 64);
    const lotusMat = new THREE.MeshBasicMaterial({
      map: lotusTex,
      transparent: true,
      depthWrite: false,
    });
    this.lotusMesh = new THREE.Mesh(lotusGeo, lotusMat);
    this.lotusMesh.rotation.x = -Math.PI / 2;
    this.lotusMesh.position.y = 1.115;
    this.drumGroup.add(this.lotusMesh);

    // Container for dynamic 10-note / 15-note tongues
    this.tonguesGroup = new THREE.Group();
    this.drumGroup.add(this.tonguesGroup);

    this._buildTongues(this.noteCount);
  }

  _disposeTongues() {
    for (const t of this.tongues) {
      if (!t) continue;
      if (t.labelMat?.map) t.labelMat.map.dispose();
      t.labelMat?.dispose();
      t.labelMesh?.geometry?.dispose();
      t.material?.dispose();
      t.mesh?.geometry?.dispose();
    }
    while (this.tonguesGroup.children.length > 0) {
      this.tonguesGroup.remove(this.tonguesGroup.children[0]);
    }
    this.tongues = [];
    this.tongueMeshes = [];
    this.hoveredIndex = -1;
  }

  /**
   * Dynamically rebuilds the 3D drum for 10-note or 15-note layout.
   */
  setNoteCount(noteCount, scale) {
    const nextCount = noteCount === 10 ? 10 : 15;
    if (nextCount !== this.noteCount) {
      this.noteCount = nextCount;
      this._disposeTongues();
      this._buildTongues(nextCount);
    }
    if (scale) {
      this.setScale(scale);
    }
  }

  /**
   * Computes the dome surface Y height & slope angle at radial distance `r`.
   */
  _domeHeightAt(r) {
    const radius = 2.62;
    const cosT = Math.min(0.999, r / radius);
    const sinT = Math.sqrt(1 - cosT * cosT);
    return Math.pow(sinT, 0.86) * 0.76 + 0.34;
  }

  _createPetalShape(width, length) {
    const hw = width * 0.5;
    const hl = length * 0.5;
    const shape = new THREE.Shape();
    // Rounded lotus-petal tongue (hinged at outer edge -hl, free tip at inner edge +hl)
    shape.moveTo(-hw * 0.82, -hl);
    shape.lineTo(hw * 0.82, -hl);
    shape.quadraticCurveTo(hw * 1.05, -hl * 0.1, hw * 0.85, hl * 0.58);
    shape.quadraticCurveTo(hw * 0.45, hl * 1.05, 0, hl * 1.04);
    shape.quadraticCurveTo(-hw * 0.45, hl * 1.05, -hw * 0.85, hl * 0.58);
    shape.quadraticCurveTo(-hw * 1.05, -hl * 0.1, -hw * 0.82, -hl);
    return shape;
  }

  _buildTongues(noteCount) {
    const slots = getTongueSlots(noteCount);
    const isTen = noteCount === 10;
    const steelBump = this.steelBump;

    this.tongues = new Array(slots.length);
    this.tongueMeshes = [];

    for (const slot of slots) {
      const idx = slot.pitchIndex;
      const angle = slot.angle;
      const radialDist = isTen ? 1.50 : 1.62;
      const w = (isTen ? 0.56 : 0.42) * slot.widthScale;
      const l = (isTen ? 0.90 : 0.84) * slot.lengthScale;

      const x = Math.cos(angle) * radialDist;
      const z = Math.sin(angle) * radialDist;
      const y = this._domeHeightAt(radialDist);

      // Estimate local dome slope for natural curvature alignment
      const yInner = this._domeHeightAt(radialDist - 0.35);
      const yOuter = this._domeHeightAt(radialDist + 0.35);
      const slopeAngle = Math.atan2(yInner - yOuter, 0.7);

      // Anchor group positioned on the dome surface, oriented radially inward
      const anchor = new THREE.Group();
      anchor.position.set(x, y + 0.015, z);
      // Local +Z points radially inward toward drum center (0, y, 0)
      anchor.rotation.y = -angle - Math.PI / 2;
      this.tonguesGroup.add(anchor);

      // Tilt group to match dome curvature
      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.x = -slopeAngle;
      anchor.add(tiltGroup);

      // Dark U-shaped laser-cut recess slot beneath the tongue
      const slotShape = this._createPetalShape(w + 0.068, l + 0.072);
      const slotGeo = new THREE.ShapeGeometry(slotShape, 20);
      slotGeo.rotateX(-Math.PI / 2);
      const slotMat = new THREE.MeshBasicMaterial({
        color: '#04060b',
      });
      const slotMesh = new THREE.Mesh(slotGeo, slotMat);
      slotMesh.position.y = -0.008;
      tiltGroup.add(slotMesh);

      // Vibrant pivot group hinged near the outer base so the tongue flexes realistically
      const pivot = new THREE.Group();
      pivot.position.set(0, 0, -l * 0.45);
      tiltGroup.add(pivot);

      const tongueShape = this._createPetalShape(w, l);
      const extrudeSettings = {
        depth: 0.032,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: 0.012,
        bevelThickness: 0.012,
      };
      const tongueGeo = new THREE.ExtrudeGeometry(tongueShape, extrudeSettings);
      tongueGeo.rotateX(-Math.PI / 2);
      // Shift geometry so pivot is at the outer base (-hl)
      tongueGeo.translate(0, -0.005, l * 0.45);

      const tongueMat = new THREE.MeshPhysicalMaterial({
        color: this.finish.tongueColor,
        emissive: new THREE.Color('#000000'),
        emissiveIntensity: 0,
        metalness: this.finish.metalness,
        roughness: Math.max(0.18, this.finish.roughness - 0.04),
        clearcoat: this.finish.clearcoat,
        clearcoatRoughness: 0.2,
        bumpMap: steelBump,
        bumpScale: 0.008,
      });

      const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
      tongueMesh.castShadow = true;
      tongueMesh.receiveShadow = true;
      tongueMesh.userData = { pitchIndex: idx };
      pivot.add(tongueMesh);

      // Engraved gold note & jianpu label overlay on top of the tongue
      const labelGeo = new THREE.PlaneGeometry(w * 0.86, l * 0.84);
      labelGeo.rotateX(-Math.PI / 2);
      const labelMat = new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        opacity: 0.95,
      });
      const labelMesh = new THREE.Mesh(labelGeo, labelMat);
      labelMesh.position.set(0, 0.044, l * 0.46);
      pivot.add(labelMesh);

      // World center of the tongue tip for ripples & mallet targeting
      const worldCenter = new THREE.Vector3();
      labelMesh.getWorldPosition(worldCenter);

      this.tongues[idx] = {
        index: idx,
        angle,
        anchor,
        pivot,
        mesh: tongueMesh,
        material: tongueMat,
        labelMesh,
        labelMat,
        worldPos: new THREE.Vector3(x * 0.94, y + 0.06, z * 0.94),
        pan: Math.cos(angle), // Left-right stereo position
        vibAmp: 0,
        vibPhase: 0,
        glow: 0,
        hoverGlow: 0,
      };

      this.tongueMeshes.push(tongueMesh);
    }
  }

  _buildMallet() {
    this.malletGroup = new THREE.Group();

    // Wooden handle
    const handleGeo = new THREE.CylinderGeometry(0.032, 0.042, 2.3, 16);
    const handleMat = new THREE.MeshStandardMaterial({
      color: '#8f6239',
      roughness: 0.55,
      metalness: 0.05,
    });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 1.15;
    handle.castShadow = true;
    this.malletGroup.add(handle);

    // Soft rubber/felt mallet head at local origin
    const headGeo = new THREE.SphereGeometry(0.155, 24, 24);
    const headMat = new THREE.MeshStandardMaterial({
      color: '#e8dcc8',
      roughness: 0.72,
      metalness: 0.05,
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.castShadow = true;
    this.malletGroup.add(head);

    this.malletGroup.position.copy(this.malletAnim.restPos);
    this.malletGroup.lookAt(0, 0.6, 0);
    this.scene.add(this.malletGroup);
  }

  _buildAmbientDust() {
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 2.8 + Math.random() * 6.5;
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = -0.3 + Math.random() * 4.5;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#a8d5e5',
      size: 0.045,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ambientDust = new THREE.Points(geo, mat);
    this.scene.add(this.ambientDust);
  }

  /**
   * Update the 15 tongues' engraved textures when the scale changes.
   */
  setScale(scale) {
    this.currentScale = scale;
    const accent = scale.accentColor || '#e6c27a';

    for (let i = 0; i < this.tongues.length; i++) {
      const noteInfo = scale.notes[i];
      const tongue = this.tongues[i];
      if (!tongue || !noteInfo) continue;

      if (tongue.labelMat.map) {
        tongue.labelMat.map.dispose();
      }
      tongue.labelMat.map = this._createLabelTexture(
        noteInfo.jianpu,
        noteInfo.note,
        KEY_BINDINGS[i],
        accent
      );
      tongue.labelMat.needsUpdate = true;
      tongue.labelMesh.visible = this.showLabels;
    }
  }

  /**
   * Changes the metallic finish of the 3D drum without altering the background.
   * @param {'indigo' | 'green' | 'silver' | 'red'} finishId
   */
  setDrumColor(finishId) {
    const next = DRUM_FINISHES[finishId] || DRUM_FINISHES.indigo;
    const inkChanged = next.darkLabels !== this.finish.darkLabels;
    this.finish = next;

    if (this.drumBody?.material) {
      this.drumBody.material.color.set(next.bodyColor);
      this.drumBody.material.metalness = next.metalness;
      this.drumBody.material.roughness = next.roughness;
      this.drumBody.material.clearcoat = next.clearcoat;
    }

    if (this.goldCollar?.material) {
      this.goldCollar.material.color.set(next.collarColor);
    }

    for (const t of this.tongues) {
      if (!t?.material) continue;
      t.material.color.set(next.tongueColor);
      t.material.metalness = next.metalness;
      t.material.roughness = Math.max(0.18, next.roughness - 0.04);
      t.material.clearcoat = next.clearcoat;
    }

    if (inkChanged) {
      if (this.lotusMesh?.material) {
        if (this.lotusMesh.material.map) this.lotusMesh.material.map.dispose();
        this.lotusMesh.material.map = this._createLotusCenterTexture(next.darkLabels);
        this.lotusMesh.material.needsUpdate = true;
      }
      if (this.currentScale) {
        this.setScale(this.currentScale);
      }
    }
  }

  _createLabelTexture(jianpu, noteName, keyChar, accentColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 320);

    const darkInk = Boolean(this.finish?.darkLabels);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Jianpu numeral
    ctx.font = '600 92px "Noto Sans TC", "PingFang TC", system-ui, sans-serif';
    ctx.fillStyle = darkInk ? '#162030' : accentColor;
    ctx.shadowColor = darkInk ? 'rgba(255, 255, 255, 0.55)' : 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = darkInk ? 4 : 8;
    ctx.fillText(jianpu, 128, 125);

    // Musical note name (e.g. C4)
    ctx.font = '500 38px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = darkInk ? 'rgba(20, 30, 46, 0.86)' : 'rgba(235, 242, 252, 0.85)';
    ctx.fillText(noteName, 128, 206);

    // Small keyboard shortcut badge
    ctx.shadowBlur = 0;
    ctx.fillStyle = darkInk ? 'rgba(18, 28, 44, 0.14)' : 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(102, 246, 52, 36, 10);
    ctx.fill();

    ctx.font = '600 22px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = darkInk ? 'rgba(20, 30, 46, 0.85)' : 'rgba(230, 238, 248, 0.75)';
    ctx.fillText(keyChar, 128, 265);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  setShowLabels(visible) {
    this.showLabels = visible;
    for (const t of this.tongues) {
      t.labelMesh.visible = visible;
    }
  }

  setShowMallet(visible) {
    this.showMallet = visible;
    if (this.malletGroup) {
      this.malletGroup.visible = visible;
    }
  }

  /**
   * Visual strike animation for tongue index 0..9.
   */
  triggerVisualStrike(pitchIndex, velocity = 0.85) {
    const tongue = this.tongues[pitchIndex];
    if (!tongue) return;

    tongue.vibAmp = 0.14 * velocity;
    tongue.vibPhase = 0;
    tongue.glow = 1.0;

    // Spawn luminous expanding ripple ring
    const accentHex = this.currentScale?.accentColor || '#e6c27a';
    const rippleGeo = new THREE.RingGeometry(0.14, 0.20, 36);
    rippleGeo.rotateX(-Math.PI / 2);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ripple = new THREE.Mesh(rippleGeo, rippleMat);
    ripple.position.copy(tongue.worldPos);
    ripple.position.y += 0.04;
    this.scene.add(ripple);

    this.ripples.push({
      mesh: ripple,
      age: 0,
      maxAge: 1.15,
    });

    // Spawn 6 gentle rising glow particles
    for (let i = 0; i < 6; i++) {
      const pGeo = new THREE.SphereGeometry(0.025 + Math.random() * 0.02, 8, 8);
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? accentHex : '#7ef2e4',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const p = new THREE.Mesh(pGeo, pMat);
      p.position.copy(tongue.worldPos);
      p.position.x += (Math.random() - 0.5) * 0.3;
      p.position.z += (Math.random() - 0.5) * 0.3;
      this.scene.add(p);

      this.particles.push({
        mesh: p,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.32,
          0.75 + Math.random() * 0.65,
          (Math.random() - 0.5) * 0.32
        ),
        age: 0,
        maxAge: 0.9 + Math.random() * 0.55,
      });
    }

    // Trigger mallet strike arc
    if (this.showMallet && this.malletGroup) {
      this.malletAnim.active = true;
      this.malletAnim.t = 0;
      this.malletAnim.startPos.copy(this.malletGroup.position);
      this.malletAnim.targetPos.copy(tongue.worldPos).add(new THREE.Vector3(0, 0.14, 0));
    }
  }

  getTonguePan(pitchIndex) {
    return this.tongues[pitchIndex]?.pan ?? 0;
  }

  /**
   * Cycles to the next metallic drum finish and returns the new finish config.
   */
  cycleDrumColor() {
    const idx = FINISH_ORDER.indexOf(this.finish.id);
    const nextId = FINISH_ORDER[(idx + 1) % FINISH_ORDER.length];
    this.setDrumColor(nextId);

    // Spawn a soft golden-aqua ripple from the central lotus
    const rippleGeo = new THREE.RingGeometry(0.68, 0.76, 48);
    rippleGeo.rotateX(-Math.PI / 2);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: this.finish.collarColor || '#e6c27a',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ripple = new THREE.Mesh(rippleGeo, rippleMat);
    ripple.position.set(0, 1.14, 0);
    this.scene.add(ripple);
    this.ripples.push({ mesh: ripple, age: 0, maxAge: 0.9 });

    return this.finish;
  }

  _initInteraction() {
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';

    const raycastAt = (event) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
    };

    const getHitIndex = (event) => {
      raycastAt(event);
      const hits = this.raycaster.intersectObjects(this.tongueMeshes, false);
      if (hits.length > 0) {
        return hits[0].object.userData.pitchIndex;
      }
      return -1;
    };

    const isHitLotus = () => {
      if (!this.lotusMesh) return false;
      return this.raycaster.intersectObject(this.lotusMesh, false).length > 0;
    };

    dom.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const idx = getHitIndex(e);
      const hitLotus = idx < 0 && isHitLotus();
      if (idx !== this.hoveredIndex || hitLotus !== this.lotusHovered) {
        this.hoveredIndex = idx;
        this.lotusHovered = hitLotus;
        dom.style.cursor = idx >= 0 || hitLotus ? 'pointer' : 'grab';
        if (this.onHover) this.onHover(idx);
      }
    });

    dom.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const idx = getHitIndex(e);
      if (idx >= 0) {
        // Track multi-touch pointers hitting tongues so OrbitControls stays locked during strikes
        this.activeTonguePointers.add(e.pointerId);
        this.controls.enabled = false;
        if (this.onStrike) this.onStrike(idx, 0.92);
      } else if (isHitLotus()) {
        // Clicking/tapping the center lotus cycles the metallic drum finish
        this.activeTonguePointers.add(e.pointerId);
        this.controls.enabled = false;
        const nextFinish = this.cycleDrumColor();
        if (this.onLotusClick) this.onLotusClick(nextFinish);
      } else if (this.activeTonguePointers.size === 0) {
        dom.style.cursor = 'grabbing';
      }
    });

    const releasePointer = (e) => {
      this.activeTonguePointers.delete(e.pointerId);
      if (this.activeTonguePointers.size === 0) {
        this.controls.enabled = true;
        dom.style.cursor = this.hoveredIndex >= 0 || this.lotusHovered ? 'pointer' : 'grab';
      }
    };

    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
  }

  _applyDefaultCameraPosition(aspect) {
    const isTouchLayout = window.innerWidth <= 1024;
    if (isTouchLayout) {
      // Full-screen mobile/tablet framing: fill ~95% of the narrower edge so the drum is huge!
      const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
      const tanHalfV = Math.tan(vFovRad / 2);
      const tanHalfH = tanHalfV * Math.max(0.45, aspect);
      const drumRadius = 2.66;

      const distForWidth = drumRadius / (tanHalfH * 0.96);
      const distForHeight = (drumRadius * 0.94) / (tanHalfV * 0.86);
      const dist = Math.max(4.9, Math.min(8.4, Math.max(distForWidth, distForHeight)));

      // Steeper top-down angle (~68 deg) makes lotus tongues + center engraving crisp & easy to tap
      const elev = THREE.MathUtils.degToRad(68);
      this.camera.position.set(
        0,
        0.32 + Math.sin(elev) * dist,
        Math.cos(elev) * dist
      );
    } else {
      this.camera.position.set(0, 5.7, 5.4);
    }
  }

  resetCamera() {
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    this._applyDefaultCameraPosition(aspect);
    this.controls.target.set(0, 0.32, 0);
    this.controls.update();
  }

  _onResize() {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (window.innerWidth <= 1024) {
      this._applyDefaultCameraPosition(aspect);
      this.controls.update();
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.controls.update();

    const accentColor = new THREE.Color(this.currentScale?.accentColor || '#e6c27a');

    // Update tongues vibration & glow
    for (let i = 0; i < this.tongues.length; i++) {
      const t = this.tongues[i];
      if (!t) continue;

      // Damped harmonic oscillation on strike
      if (t.vibAmp > 0.0005) {
        t.vibPhase += dt * 42;
        t.vibAmp *= Math.exp(-dt * 5.2);
        t.pivot.rotation.x = Math.sin(t.vibPhase) * t.vibAmp;
      } else {
        t.pivot.rotation.x = 0;
      }

      // Emissive strike glow + hover highlight
      const targetHover = i === this.hoveredIndex ? 0.28 : 0;
      t.hoverGlow += (targetHover - t.hoverGlow) * Math.min(1, dt * 12);
      t.glow = Math.max(0, t.glow - dt * 1.15);

      const intensity = Math.min(1.25, t.glow * 1.1 + t.hoverGlow);
      t.material.emissive.copy(accentColor);
      t.material.emissiveIntensity = intensity;
    }

    // Update expanding ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const p = r.age / r.maxAge;
      if (p >= 1) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.ripples.splice(i, 1);
      } else {
        const s = 1 + p * 4.2;
        r.mesh.scale.set(s, 1, s);
        r.mesh.position.y += dt * 0.42;
        r.mesh.material.opacity = (1 - p) * (1 - p) * 0.82;
      }
    }

    // Update rising particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      const p = pt.age / pt.maxAge;
      if (p >= 1) {
        this.scene.remove(pt.mesh);
        pt.mesh.geometry.dispose();
        pt.mesh.material.dispose();
        this.particles.splice(i, 1);
      } else {
        pt.mesh.position.addScaledVector(pt.vel, dt);
        pt.vel.multiplyScalar(0.985);
        pt.mesh.material.opacity = (1 - p) * 0.85;
        const s = 1 - p * 0.6;
        pt.mesh.scale.setScalar(s);
      }
    }

    // Update animated 3D mallet
    if (this.malletGroup && this.showMallet) {
      if (this.malletAnim.active) {
        this.malletAnim.t += dt;
        const p = Math.min(1, this.malletAnim.t / this.malletAnim.duration);
        if (p < 0.35) {
          // Fast downward tap
          const k = p / 0.35;
          const ease = 1 - Math.pow(1 - k, 3);
          this.malletGroup.position.lerpVectors(this.malletAnim.startPos, this.malletAnim.targetPos, ease);
          this.malletGroup.position.y += Math.sin(k * Math.PI) * 0.35;
        } else {
          // Gentle rebound up
          const k = (p - 0.35) / 0.65;
          const ease = 1 - Math.pow(1 - k, 2);
          const hoverPos = this.malletAnim.targetPos.clone().add(new THREE.Vector3(0.18, 0.68, 0.25));
          this.malletGroup.position.lerpVectors(this.malletAnim.targetPos, hoverPos, ease);
        }
        if (p >= 1) {
          this.malletAnim.active = false;
        }
      } else {
        // Gentle idle float back toward rest pose
        const idleTarget = this.malletAnim.restPos.clone();
        idleTarget.y += Math.sin(elapsed * 1.4) * 0.08;
        this.malletGroup.position.lerp(idleTarget, Math.min(1, dt * 2.2));
      }

      // Orient handle gracefully outward from drum center
      const outward = new THREE.Vector3(
        this.malletGroup.position.x * 1.4 + 1.2,
        this.malletGroup.position.y + 0.9,
        this.malletGroup.position.z * 1.4 + 2.4
      );
      this.malletGroup.lookAt(outward);
    }

    // Gentle rotation of ambient dust
    if (this.ambientDust) {
      this.ambientDust.rotation.y = elapsed * 0.025;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
