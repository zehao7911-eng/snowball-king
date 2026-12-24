import * as THREE from '../vendor/three.module.min.js';

export const ARENA_RADIUS = 14.2;

export const TIER_THRESHOLDS = [
  { tier: 1, minR: 0.36, title: 'COOKIE ROLLER',   hint: 'Roll over cookies, bells & candies!' },
  { tier: 2, minR: 0.62, title: 'GIFT MAGNET',     hint: 'NOW BIG ENOUGH FOR WRAPPED GIFTS & TOYS!' },
  { tier: 3, minR: 1.02, title: 'SNOWMAN CRUSHER', hint: 'PLOW THROUGH SNOWMEN, PINES & SLEIGHS!' },
  { tier: 4, minR: 1.56, title: 'TREE COLOSSUS',   hint: '★ ROLL UP THE GIANT CENTER TREE!! ★' },
];

function createFireShaderMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.x += sin(uTime * 7.2 + p.y * 6.5) * 0.06 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vec2 uv = vUv;
        float x = (uv.x - 0.5) * 2.0;
        float sw = sin(uv.y * 9.0 - uTime * 7.5) * 0.16 * uv.y;
        float w = mix(0.86, 0.10, pow(uv.y, 0.85));
        float shape = 1.0 - smoothstep(w * 0.35, w, abs(x + sw));
        float fade = smoothstep(1.0, 0.25, uv.y) * smoothstep(0.0, 0.14, uv.y);
        float a = clamp(shape * fade * 1.35, 0.0, 1.0);
        if (a < 0.04) discard;
        vec3 col = mix(vec3(0.98, 0.22, 0.04), vec3(1.55, 0.96, 0.36), smoothstep(0.24, 0.86, a));
        gl_FragColor = vec4(col, a * 0.92);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createBowMesh(mat, scale = 1) {
  const g = new THREE.Group();
  const earGeo = new THREE.TorusGeometry(0.11 * scale, 0.036 * scale, 8, 16);
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(earGeo, mat);
    ear.scale.set(1.22, 0.78, 0.55);
    ear.position.set(s * 0.11 * scale, 0.02 * scale, 0);
    ear.rotation.z = s * -0.18;
    g.add(ear);
  });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 8, 8), mat);
  g.add(knot);
  return g;
}

export class ChristmasVillage {
  constructor(scene, textures, callbacks = {}) {
    this.scene = scene;
    this.textures = textures;
    this.cb = callbacks;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.time = 0;

    // Player Snowball Physics State
    this.ballPos = new THREE.Vector3(0, 0.40, 5.8);
    this.ballVel = new THREE.Vector3(0, 0, 0);
    this.ballR = 0.40;
    this.targetBallR = 0.40;
    this.currentTier = 1;
    this.rolledCount = 0;
    this.giantTreeRolled = false;

    // 3D Player Snowball Hierarchy
    this.ballGroup = new THREE.Group();
    this.ballSpinGroup = new THREE.Group();
    this.snowMesh = null;
    this.attachedGroup = new THREE.Group();
    this.attachedItems = []; // { mesh, localDir, embedRatio }

    // World Objects
    this.props = [];
    this.hazards = [];
    this.fireMats = [];
    this.particles = [];
    this.poppedProps = [];
    this.trailPool = [];
    this.trailIdx = 0;
    this.trailDist = 0;
    this.snowfall = null;
    this.giantTreeBeacon = null;

    this._initMaterials();
    this._buildLighting();
    this._buildVillageSquareEnvironment();
    this._buildPlayerSnowball();
    this._buildTrailPool();
    this._buildHazards();
    this._buildFallingSnow();
    this.populateVillageProps();
  }

  _initMaterials() {
    const t = this.textures;
    this.mats = {
      plaza: new THREE.MeshStandardMaterial({
        map: t.plaza.map,
        bumpMap: t.plaza.bumpMap,
        bumpScale: 0.03,
        roughness: 0.88,
        metalness: 0.03,
      }),
      snowball: new THREE.MeshStandardMaterial({
        map: t.snowball.map,
        bumpMap: t.snowball.bumpMap,
        bumpScale: 0.045,
        color: '#edf5ff',
        roughness: 0.78,
        metalness: 0.02,
      }),
      snow: new THREE.MeshStandardMaterial({ color: '#e2edf8', roughness: 0.86 }),
      hillSnow: new THREE.MeshStandardMaterial({ color: '#4d6790', roughness: 0.94 }),
      oak: new THREE.MeshStandardMaterial({ map: t.oak, roughness: 0.56 }),
      darkWood: new THREE.MeshStandardMaterial({ color: '#26120a', roughness: 0.54 }),
      brass: new THREE.MeshStandardMaterial({ map: t.brass, color: '#f5d47a', roughness: 0.22, metalness: 0.88 }),
      candyCane: new THREE.MeshStandardMaterial({ map: t.candyCane, roughness: 0.22, metalness: 0.06 }),
      giftTartan: new THREE.MeshStandardMaterial({ map: t.giftTartan, roughness: 0.38, metalness: 0.14 }),
      giftPine: new THREE.MeshStandardMaterial({ map: t.giftPine, roughness: 0.38, metalness: 0.18 }),
      crimson: new THREE.MeshStandardMaterial({ color: '#c4182a', roughness: 0.28, metalness: 0.20 }),
      emerald: new THREE.MeshStandardMaterial({ color: '#155c3b', roughness: 0.42 }),
      pine: new THREE.MeshStandardMaterial({ color: '#103b24', roughness: 0.82 }),
      pineFrost: new THREE.MeshStandardMaterial({ color: '#205939', roughness: 0.78 }),
      cookie: new THREE.MeshStandardMaterial({ color: '#a85f2a', roughness: 0.68 }),
      icing: new THREE.MeshStandardMaterial({ color: '#f5efe6', roughness: 0.55 }),
      carrot: new THREE.MeshStandardMaterial({ color: '#f06e18', roughness: 0.48 }),
      coal: new THREE.MeshStandardMaterial({ color: '#1a1a1d', roughness: 0.62 }),
      iron: new THREE.MeshStandardMaterial({ color: '#221f20', roughness: 0.48, metalness: 0.78 }),
      trail: new THREE.MeshBasicMaterial({
        map: t.snowPuff,
        color: '#46628c',
        transparent: true,
        opacity: 0.30,
        depthWrite: false,
      }),
    };
  }

  _buildLighting() {
    this.hemi = new THREE.HemisphereLight('#b2d0f6', '#2a1a12', 0.85);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight('#ffe4b8', 1.72);
    this.sunLight.position.set(10, 18, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 48;
    const d = 16;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#7eaee8', 0.58);
    this.rimLight.position.set(-10, 8, -10);
    this.scene.add(this.rimLight);
  }

  _buildVillageSquareEnvironment() {
    // Circular Snow-Dusted Cobblestone Alpine Plaza
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_RADIUS + 0.6, ARENA_RADIUS + 1.2, 0.5, 48), this.mats.plaza);
    plaza.position.y = -0.25;
    plaza.receiveShadow = true;
    this.root.add(plaza);

    // Outer winter snow meadow flush at y = -0.04 so outer cottages & pines sit 100% grounded!
    const meadow = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), this.mats.hillSnow);
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.y = -0.04;
    this.root.add(meadow);

    // Subtle Starry Twilight Sky Ring framing the outer alpine horizon
    const skyGeo = new THREE.CylinderGeometry(42, 42, 26, 32, 1, true);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          vec3 bot = vec3(0.32, 0.25, 0.36);
          vec3 mid = vec3(0.14, 0.20, 0.36);
          vec3 top = vec3(0.06, 0.10, 0.22);
          vec3 col = mix(bot, mid, smoothstep(0.0, 0.35, vUv.y));
          col = mix(col, top, smoothstep(0.35, 0.92, vUv.y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyCyl = new THREE.Mesh(skyGeo, skyMat);
    skyCyl.position.y = 11.5;
    this.root.add(skyCyl);

    // Cozy Wooden Village Perimeter Fence Posts & Brass-Lit Garland Posts ringing the square!
    const fenceCount = 32;
    for (let i = 0; i < fenceCount; i++) {
      const a = (i / fenceCount) * Math.PI * 2;
      const fx = Math.cos(a) * (ARENA_RADIUS + 0.35);
      const fz = Math.sin(a) * (ARENA_RADIUS + 0.35);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.05, 8), this.mats.oak);
      post.position.set(fx, 0.50, fz);
      this.root.add(post);

      // Horizontal fence rail connecting to next post
      const aNext = ((i + 1) / fenceCount) * Math.PI * 2;
      const nx = Math.cos(aNext) * (ARENA_RADIUS + 0.35);
      const nz = Math.sin(aNext) * (ARENA_RADIUS + 0.35);
      const len = Math.hypot(nx - fx, nz - fz);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.10), this.mats.oak);
      rail.position.set((fx + nx) * 0.5, 0.72, (fz + nz) * 0.5);
      rail.rotation.y = -Math.atan2(nz - fz, nx - fx);
      this.root.add(rail);

      // Warm Glowing Holiday Lantern every 4th fence post!
      if (i % 4 === 0) {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 8),
          new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffda78').multiplyScalar(1.8) })
        );
        bulb.position.set(fx, 1.18, fz);
        this.root.add(bulb);
      }
    }

    // 8 Cozy Warm-Windowed Alpine Cottages & Perimeter Pine Trees ringing the outside of the square!
    const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd672').multiplyScalar(1.85) });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.22;
      const r = ARENA_RADIUS + 3.8;
      const cg = new THREE.Group();
      cg.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      cg.lookAt(0, 0, 0);

      const walls = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.3, 2.6), this.mats.oak);
      walls.position.y = 1.15;
      cg.add(walls);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.75, 2.0, 4), this.mats.snow);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 3.25;
      cg.add(roof);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.4, 0.55), this.mats.crimson);
      chimney.position.set(0.85, 3.3, -0.35);
      cg.add(chimney);

      [-0.72, 0.72].forEach((wx) => {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.72), winMat);
        w.position.set(wx, 1.25, 1.32);
        cg.add(w);
      });
      this.root.add(cg);

      // Tall background snowy pine beside each cottage
      const pa = a + 0.38;
      const pg = new THREE.Group();
      pg.position.set(Math.cos(pa) * (ARENA_RADIUS + 3.2), 0, Math.sin(pa) * (ARENA_RADIUS + 3.2));
      [
        { r: 1.25, h: 1.8, y: 1.2, m: this.mats.pine },
        { r: 0.95, h: 1.5, y: 2.3, m: this.mats.pineFrost },
        { r: 0.62, h: 1.3, y: 3.3, m: this.mats.pine },
      ].forEach((t) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 8), t.m);
        cone.position.y = t.y;
        pg.add(cone);
      });
      this.root.add(pg);
    }

    // Center Stone Plinth where the Giant Village Christmas Tree stands!
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.68, 0.22, 24), this.mats.oak);
    plinth.position.set(0, 0.11, 0);
    plinth.receiveShadow = true;
    this.root.add(plinth);
    const plinthTrim = new THREE.Mesh(new THREE.TorusGeometry(1.50, 0.05, 8, 32), this.mats.brass);
    plinthTrim.rotation.x = Math.PI / 2;
    plinthTrim.position.set(0, 0.22, 0);
    this.root.add(plinthTrim);

    // Radiant Golden Beacon Ring around Center Tree (ignites at Tier 4!)
    const bMat = new THREE.MeshBasicMaterial({ color: '#ffe478', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false });
    const beacon = new THREE.Mesh(new THREE.RingGeometry(1.68, 2.05, 36), bMat);
    beacon.rotation.x = -Math.PI / 2;
    beacon.position.set(0, 0.04, 0);
    this.root.add(beacon);
    this.giantTreeBeacon = beacon;
  }

  _buildPlayerSnowball() {
    // Subdivided Icosahedron eliminates SphereGeometry UV pole pinching completely!
    this.snowMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), this.mats.snowball);
    this.snowMesh.castShadow = true;
    this.snowMesh.receiveShadow = true;
    this.snowMesh.scale.setScalar(this.ballR);

    // Golden 3D Compass Arrow orbiting snowball toward Giant Center Tree once Tier 4 unlocks!
    const arrowG = new THREE.Group();
    const arrowCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.56, 4),
      new THREE.MeshBasicMaterial({ color: '#ffe478' })
    );
    arrowCone.rotation.x = Math.PI / 2;
    arrowG.add(arrowCone);
    arrowG.visible = false;
    this.treeArrow = arrowG;
    this.root.add(arrowG);

    this.ballSpinGroup.add(this.snowMesh);
    this.ballSpinGroup.add(this.attachedGroup);
    this.ballGroup.add(this.ballSpinGroup);
    this.ballGroup.position.copy(this.ballPos);
    this.root.add(this.ballGroup);
  }

  _buildTrailPool() {
    const geo = new THREE.CircleGeometry(1, 14);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 44; i++) {
      const m = new THREE.Mesh(geo, this.mats.trail.clone());
      m.visible = false;
      m.position.y = 0.015;
      this.root.add(m);
      this.trailPool.push({ mesh: m, life: 0 });
    }
  }

  _buildHazards() {
    // 3 Steaming Wrought-Iron Christmas Village Fire-Braziers (steerable warm hazards!)
    const angles = [Math.PI * 0.34, Math.PI * 1.0, Math.PI * 1.66];
    angles.forEach((a) => {
      const hx = Math.cos(a) * 7.8;
      const hz = Math.sin(a) * 7.8;
      const g = new THREE.Group();
      g.position.set(hx, 0, hz);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.36, 0.42, 16), this.mats.iron);
      bowl.position.y = 0.24;
      bowl.castShadow = true;
      g.add(bowl);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 20), this.mats.brass);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.44;
      g.add(rim);

      const embers = new THREE.Mesh(
        new THREE.CircleGeometry(0.54, 16),
        new THREE.MeshBasicMaterial({ color: '#ff6618' })
      );
      embers.rotation.x = -Math.PI / 2;
      embers.position.y = 0.472;
      g.add(embers);

      const fm = createFireShaderMat();
      this.fireMats.push(fm);
      const f1 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.15, 6, 8), fm);
      f1.position.y = 0.95;
      const f2 = f1.clone();
      f2.rotation.y = Math.PI / 2;
      g.add(f1, f2);

      // Warning orange ring on snow
      const warn = new THREE.Mesh(
        new THREE.RingGeometry(0.72, 0.88, 24),
        new THREE.MeshBasicMaterial({ color: '#ff6e30', transparent: true, opacity: 0.45, depthWrite: false })
      );
      warn.rotation.x = -Math.PI / 2;
      warn.position.y = 0.025;
      g.add(warn);

      this.root.add(g);
      this.hazards.push({ x: hx, z: hz, r: 0.82, cooldown: 0 });
    });
  }

  _buildFallingSnow() {
    const count = 75;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3 + 0] = (Math.random() - 0.5) * 32;
      pos[i * 3 + 1] = Math.random() * 12;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: this.textures.snowPuff,
      color: '#ffffff',
      size: 0.24,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.snowfall = new THREE.Points(geo, mat);
    this.root.add(this.snowfall);
  }

  // ---- HANDCRAFTED 3D ATTACHABLE CHRISTMAS PROPS (4 ESCALATING TIERS!) ----
  _createPropMesh(kind) {
    const g = new THREE.Group();

    if (kind === 'cookie') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.08), this.mats.cookie);
      body.position.y = 0.16; body.castShadow = true; g.add(body);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.084, 12), this.mats.cookie);
      head.rotation.x = Math.PI / 2; head.position.y = 0.35; g.add(head);
      const arms = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.075), this.mats.cookie);
      arms.position.y = 0.22; g.add(arms);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), this.mats.crimson);
      btn.position.set(0, 0.18, 0.05); g.add(btn);
    } else if (kind === 'bell') {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.20, 14, 12), this.mats.brass);
      s.position.y = 0.20; s.castShadow = true; g.add(s);
      const bow = createBowMesh(this.mats.crimson, 0.85);
      bow.position.y = 0.40; g.add(bow);
    } else if (kind === 'ornament') {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), this.mats.crimson);
      s.position.y = 0.21; s.castShadow = true; g.add(s);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 10), this.mats.brass);
      cap.position.y = 0.43; g.add(cap);
    } else if (kind === 'cane') {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.38, 0),
        new THREE.Vector3(0.08, 0.52, 0),
        new THREE.Vector3(0.20, 0.48, 0),
        new THREE.Vector3(0.22, 0.36, 0),
      ]);
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.052, 8, false), this.mats.candyCane);
      mesh.castShadow = true;
      g.add(mesh);
    } else if (kind === 'gift_tartan' || kind === 'gift_pine') {
      const mat = kind === 'gift_tartan' ? this.mats.giftTartan : this.mats.giftPine;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.68), mat);
      box.position.y = 0.28; box.castShadow = true; g.add(box);
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.59, 0.71), this.mats.brass);
      r1.position.y = 0.28;
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.59, 0.14), this.mats.brass);
      r2.position.y = 0.28;
      const bow = createBowMesh(this.mats.brass, 1.5);
      bow.position.y = 0.60;
      g.add(r1, r2, bow);
    } else if (kind === 'train') {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.58, 14), this.mats.crimson);
      b.rotation.z = Math.PI / 2; b.position.set(0.10, 0.28, 0); b.castShadow = true; g.add(b);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.38), this.mats.emerald);
      cab.position.set(-0.24, 0.34, 0); g.add(cab);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.055, 0.24, 10), this.mats.brass);
      stack.position.set(0.26, 0.50, 0); g.add(stack);
    } else if (kind === 'drum') {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.42, 18), this.mats.crimson);
      sh.position.y = 0.22; sh.castShadow = true; g.add(sh);
      const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 18), this.mats.icing);
      hd.position.y = 0.44; g.add(hd);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 20), this.mats.brass);
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.43; g.add(rim);
    } else if (kind === 'lamp') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.05, 10), this.mats.candyCane);
      pole.position.y = 0.52; pole.castShadow = true; g.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffdf82' }));
      bulb.position.y = 1.12; g.add(bulb);
    } else if (kind === 'snowman') {
      const bot = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), this.mats.snow);
      bot.position.y = 0.44; bot.castShadow = true; g.add(bot);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), this.mats.snow);
      head.position.y = 1.05; head.castShadow = true; g.add(head);
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.075, 8, 16), this.mats.crimson);
      scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.80; g.add(scarf);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 8), this.mats.carrot);
      nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.05, 0.38); g.add(nose);
      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 14), this.mats.coal);
      hatBrim.position.y = 1.34; g.add(hatBrim);
      const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.34, 14), this.mats.coal);
      hatTop.position.y = 1.52; g.add(hatTop);
      [-1, 1].forEach((s) => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.56, 6), this.mats.darkWood);
        arm.position.set(s * 0.50, 0.74, 0); arm.rotation.z = s * -0.85; g.add(arm);
      });
    } else if (kind === 'pine') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.45, 8), this.mats.darkWood);
      trunk.position.y = 0.22; g.add(trunk);
      [
        { r: 0.72, h: 0.88, y: 0.74, m: this.mats.pine },
        { r: 0.54, h: 0.76, y: 1.28, m: this.mats.pineFrost },
        { r: 0.36, h: 0.64, y: 1.74, m: this.mats.pine },
      ].forEach((t, ti) => {
        const c = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 8), t.m);
        c.position.y = t.y; c.castShadow = true; g.add(c);
        for (let b = 0; b < 3; b++) {
          const ang = (b / 3) * Math.PI * 2 + ti;
          const bau = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), (b + ti) % 2 === 0 ? this.mats.crimson : this.mats.brass);
          bau.position.set(Math.cos(ang) * t.r * 0.82, t.y - 0.16, Math.sin(ang) * t.r * 0.82);
          g.add(bau);
        }
      });
    } else if (kind === 'sleigh') {
      [-0.36, 0.36].forEach((rx) => {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 1.55), this.mats.brass);
        runner.position.set(rx, 0.08, 0); g.add(runner);
      });
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.50, 1.28), this.mats.crimson);
      cab.position.set(0, 0.42, -0.05); cab.castShadow = true; g.add(cab);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 1.34), this.mats.brass);
      trim.position.set(0, 0.68, -0.05); g.add(trim);
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), this.mats.emerald);
      sack.position.set(0, 0.80, -0.25); g.add(sack);
      const gift = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.38, 0.40), this.mats.giftTartan);
      gift.position.set(0.08, 0.82, 0.25); gift.rotation.y = 0.4; g.add(gift);
    } else if (kind === 'stall') {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 0.82), this.mats.oak);
      counter.position.y = 0.36; counter.castShadow = true; g.add(counter);
      [-0.62, 0.62].forEach((px) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.48, 8), this.mats.oak);
        post.position.set(px, 0.74, -0.28); g.add(post);
      });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.16, 1.08), this.mats.candyCane);
      awning.position.set(0, 1.50, 0.04); awning.rotation.x = 0.18; awning.castShadow = true; g.add(awning);
    } else if (kind === 'giant_tree') {
      // SHOWSTOPPER 4.6-METER TOWN SQUARE CHRISTMAS TREE MONUMENT!!
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.9, 10), this.mats.darkWood);
      trunk.position.y = 0.45; g.add(trunk);
      const tiers = [
        { r: 1.48, h: 1.45, y: 1.25, m: this.mats.pine },
        { r: 1.20, h: 1.32, y: 2.05, m: this.mats.pineFrost },
        { r: 0.90, h: 1.18, y: 2.82, m: this.mats.pine },
        { r: 0.62, h: 1.02, y: 3.48, m: this.mats.pineFrost },
        { r: 0.35, h: 0.82, y: 4.02, m: this.mats.pine },
      ];
      tiers.forEach((t, ti) => {
        const c = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 12), t.m);
        c.position.y = t.y; c.castShadow = true; g.add(c);
        for (let b = 0; b < 5; b++) {
          const ang = (b / 5) * Math.PI * 2 + ti * 0.7;
          const col = b % 3 === 0 ? '#ffe074' : (b % 3 === 1 ? '#ff4d5a' : '#58f0a0');
          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 8, 8),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.5) })
          );
          bulb.position.set(Math.cos(ang) * t.r * 0.84, t.y - 0.28, Math.sin(ang) * t.r * 0.84);
          g.add(bulb);
        }
      });
      // Radiant 6-Point Golden Star Topper!
      const starG = new THREE.Group();
      starG.position.y = 4.68;
      const spGeo = new THREE.ConeGeometry(0.16, 0.48, 4);
      const sMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffea88').multiplyScalar(1.9) });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const sp = new THREE.Mesh(spGeo, sMat);
        sp.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0);
        sp.rotation.z = a - Math.PI / 2;
        starG.add(sp);
      }
      g.add(starG);
    }

    return g;
  }

  _addProp(kind, tier, x, z, minR, hitR, growAmt, label, embedRatio = 0.86) {
    const mesh = this._createPropMesh(kind);
    mesh.position.set(x, kind === 'giant_tree' ? 0.22 : 0.0, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.root.add(mesh);

    let ringMat = null;
    let ringMesh = null;
    if (tier >= 2 && tier <= 3) {
      ringMat = new THREE.MeshBasicMaterial({ color: '#8ba4c8', transparent: true, opacity: 0.22, depthWrite: false });
      ringMesh = new THREE.Mesh(new THREE.RingGeometry(hitR * 0.92, hitR * 1.12, 20), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(x, 0.022, z);
      this.root.add(ringMesh);
    }

    this.props.push({
      kind,
      tier,
      x,
      z,
      minR,
      hitR,
      growAmt,
      label,
      embedRatio,
      collected: false,
      mesh,
      ringMesh,
      ringMat,
    });
  }

  populateVillageProps() {
    // Clear existing world props & stuck snowball items
    this.props.forEach((p) => {
      if (!p.collected) this.root.remove(p.mesh);
      if (p.ringMesh) this.root.remove(p.ringMesh);
    });
    this.props = [];
    this.attachedItems.forEach((ai) => this.attachedGroup.remove(ai.mesh));
    this.attachedItems = [];
    this.poppedProps.forEach((pp) => this.root.remove(pp.mesh));
    this.poppedProps = [];

    // 1. Starter Welcome Trail directly in front of player (0, 5.8) -> instant POP-POP-POP gratification!
    const t1Kinds = ['cookie', 'bell', 'ornament', 'cane'];
    const t1Labels = { cookie: 'Gingerbread!', bell: 'Jingle Bell!', ornament: 'Bauble!', cane: 'Candy Cane!' };
    const starterLine = [
      [0.0, 4.3], [-0.55, 3.4], [0.55, 3.2], [-1.25, 4.4], [1.25, 4.4],
      [-2.1, 3.6], [2.1, 3.6], [-2.8, 2.2], [2.8, 2.2],
    ];
    starterLine.forEach(([x, z], i) => {
      const k = t1Kinds[i % t1Kinds.length];
      this._addProp(k, 1, x, z, 0.34, 0.30, 0.038, t1Labels[k], 0.94);
    });

    // Scatter 19 more Tier-1 Holiday Treats around inner & mid snow rings
    for (let i = 0; i < 19; i++) {
      const a = (i / 19) * Math.PI * 2 + 0.18;
      const rad = 3.2 + (i % 3) * 2.4 + Math.random() * 0.8;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      if (this._nearHazard(x, z, 1.5) || Math.hypot(x, z - 5.8) < 1.35) continue;
      const k = t1Kinds[i % t1Kinds.length];
      this._addProp(k, 1, x, z, 0.34, 0.30, 0.036, t1Labels[k], 0.94);
    }

    // 2. Tier 2 Props (Wrapped Gifts, Toy Trains, Nutcracker Drums, Candy-Cane Lamps! minR = 0.62)
    const t2Kinds = ['gift_tartan', 'gift_pine', 'train', 'drum', 'lamp'];
    const t2Labels = { gift_tartan: 'Wrapped Gift!', gift_pine: 'Holiday Present!', train: 'Toy Train!', drum: 'Nutcracker Drum!', lamp: 'Candy Lamp!' };
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + 0.09;
      const rad = 4.6 + (i % 3) * 2.8;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      if (this._nearHazard(x, z, 1.7) || Math.hypot(x, z - 5.8) < 2.2) continue;
      const k = t2Kinds[i % t2Kinds.length];
      this._addProp(k, 2, x, z, 0.62, 0.48, 0.052, t2Labels[k], 0.92);
    }

    // 3. Tier 3 Props (Cheeky Top-Hat Snowmen, Frosted Pines, Santa's Sleighs, Cocoa Market Stalls! minR = 1.02)
    const t3Defs = [
      { k: 'snowman', l: 'Snowman Rolled!!', a: 0.25, r: 9.8 },
      { k: 'snowman', l: 'Snowman Rolled!!', a: 1.15, r: 10.6 },
      { k: 'snowman', l: 'Snowman Rolled!!', a: 2.05, r: 10.2 },
      { k: 'snowman', l: 'Snowman Rolled!!', a: 2.95, r: 11.0 },
      { k: 'snowman', l: 'Snowman Rolled!!', a: 4.10, r: 10.2 },
      { k: 'snowman', l: 'Snowman Rolled!!', a: 5.20, r: 10.5 },
      { k: 'pine',    l: 'Pine Tree!!',      a: 0.68, r: 11.6 },
      { k: 'pine',    l: 'Pine Tree!!',      a: 1.62, r: 11.4 },
      { k: 'pine',    l: 'Pine Tree!!',      a: 2.52, r: 11.8 },
      { k: 'pine',    l: 'Pine Tree!!',      a: 3.55, r: 11.2 },
      { k: 'pine',    l: 'Pine Tree!!',      a: 4.68, r: 11.6 },
      { k: 'pine',    l: 'Pine Tree!!',      a: 5.75, r: 11.2 },
      { k: 'sleigh',  l: "Santa's Sleigh!!", a: 0.90, r: 6.4 },
      { k: 'sleigh',  l: "Santa's Sleigh!!", a: 4.45, r: 6.6 },
      { k: 'stall',   l: 'Cocoa Stall!!',    a: 2.35, r: 6.8 },
      { k: 'stall',   l: 'Cocoa Stall!!',    a: 5.55, r: 6.8 },
    ];
    t3Defs.forEach((d) => {
      const x = Math.cos(d.a) * d.r;
      const z = Math.sin(d.a) * d.r;
      this._addProp(d.k, 3, x, z, 1.02, 0.78, 0.078, d.l, 0.91);
    });

    // 4. TIER 4 SHOWSTOPPER CENTERPIECE: GIANT TOWN SQUARE CHRISTMAS TREE (0, 0)!
    this._addProp('giant_tree', 4, 0, 0, 1.54, 1.48, 0.24, '★ GIANT VILLAGE TREE!! ★', 0.88);
  }

  _nearHazard(x, z, minDist) {
    return this.hazards.some((h) => Math.hypot(h.x - x, h.z - z) < minDist);
  }

  resetForNewRun() {
    this.ballPos.set(0, 0.40, 5.8);
    this.ballVel.set(0, 0, 0);
    this.ballR = 0.40;
    this.targetBallR = 0.40;
    this.currentTier = 1;
    this.rolledCount = 0;
    this.giantTreeRolled = false;

    this.ballSpinGroup.quaternion.identity();
    this.snowMesh.scale.setScalar(this.ballR);
    this.ballGroup.position.copy(this.ballPos);

    this.trailPool.forEach((tr) => {
      tr.life = 0;
      tr.mesh.visible = false;
    });
    this.populateVillageProps();
  }

  getTotalPropCount() {
    return this.props.length;
  }

  getCurrentTierInfo() {
    return TIER_THRESHOLDS[this.currentTier - 1] || TIER_THRESHOLDS[0];
  }

  getNextTierThreshold() {
    return TIER_THRESHOLDS[this.currentTier] || null;
  }

  _attachPropToSnowball(prop) {
    prop.collected = true;
    if (prop.ringMesh) {
      this.root.remove(prop.ringMesh);
      prop.ringMesh = null;
    }

    // Use Golden-Angle Fibonacci sphere distribution mixed with impact angle so stuck items bristle evenly across EVERY face!
    const propWorldPos = new THREE.Vector3(prop.x, Math.min(prop.hitR, this.ballR * 0.65), prop.z);
    const idx = this.attachedItems.length;
    const goldenAng = idx * 2.3999632;
    const fy = 1 - ((idx % 28) + 0.5) / 28 * 1.92;
    const fr = Math.sqrt(Math.max(0.04, 1 - fy * fy));
    const localDir = new THREE.Vector3(Math.cos(goldenAng) * fr, fy, Math.sin(goldenAng) * fr).normalize();

    this.root.remove(prop.mesh);
    if (prop.kind === 'giant_tree') {
      prop.mesh.scale.setScalar(0.68);
    }

    // Orient prop's +Y axis RADIALLY OUTWARD along localDir (+ playful tilt) so 90% of every item visibly bristles out!
    const up = new THREE.Vector3(0, 1, 0);
    const outQuat = new THREE.Quaternion().setFromUnitVectors(up, localDir);
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.35, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.35));
    prop.mesh.quaternion.copy(outQuat).multiply(tilt);
    prop.mesh.position.copy(localDir).multiplyScalar(this.ballR * prop.embedRatio);

    this.attachedGroup.add(prop.mesh);
    this.attachedItems.push({ mesh: prop.mesh, localDir, embedRatio: prop.embedRatio });

    // Grow snowball smoothly & check tier level-up!
    this.targetBallR = Math.min(2.35, this.targetBallR + prop.growAmt);
    this.rolledCount++;

    if (prop.kind === 'giant_tree') {
      this.giantTreeRolled = true;
    }

    // Check size tier promotion
    let newTier = 1;
    for (const t of TIER_THRESHOLDS) {
      if (this.targetBallR >= t.minR) newTier = t.tier;
    }
    const leveledUp = newTier > this.currentTier;
    this.currentTier = newTier;

    this._spawnSparkBurst(propWorldPos, prop.tier >= 3 ? 22 : 10, prop.tier >= 3 ? '#ffe682' : '#d8f4ff');
    if (this.cb.onRollUp) {
      this.cb.onRollUp(prop, leveledUp, newTier);
    }
  }

  _triggerHazardMelt(h) {
    h.cooldown = 1.1;
    this.targetBallR = Math.max(0.42, this.targetBallR - 0.08);
    this._spawnSnowPuff(new THREE.Vector3(this.ballPos.x, this.ballR, this.ballPos.z), 12, '#ffe8d4');

    // Pop 1 stuck item flying off comically if any!
    if (this.attachedItems.length > 0) {
      const popped = this.attachedItems.pop();
      const wp = new THREE.Vector3();
      popped.mesh.getWorldPosition(wp);
      this.attachedGroup.remove(popped.mesh);
      popped.mesh.position.copy(wp);
      this.root.add(popped.mesh);
      this.poppedProps.push({
        mesh: popped.mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, 5.5, (Math.random() - 0.5) * 6),
        t: 0,
      });
    }

    // Bounce snowball cleanly away from brazier
    const dx = this.ballPos.x - h.x;
    const dz = this.ballPos.z - h.z;
    const d = Math.hypot(dx, dz) || 1;
    this.ballVel.x = (dx / d) * 6.5;
    this.ballVel.z = (dz / d) * 6.5;

    if (this.cb.onHazardMelt) this.cb.onHazardMelt(this.ballPos.clone());
  }

  _spawnSparkBurst(origin, count, colorHex) {
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.starSpark,
          color: colorHex,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.position.copy(origin);
      const sz = 0.24 + Math.random() * 0.28;
      sp.scale.set(sz, sz, 1);
      this.root.add(sp);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 4.2;
      this.particles.push({
        sprite: sp,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.0 + Math.random() * 3.8, Math.sin(ang) * spd),
        t: 0,
        ttl: 0.48 + Math.random() * 0.30,
        isSmoke: false,
      });
    }
  }

  _spawnSnowPuff(origin, count, colorHex = '#f2f8ff') {
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.snowPuff,
          color: colorHex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      );
      sp.position.copy(origin);
      const sz = 0.36 + Math.random() * 0.36;
      sp.scale.set(sz, sz, 1);
      this.root.add(sp);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.0 + Math.random() * 2.5;
      this.particles.push({
        sprite: sp,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.2 + Math.random() * 2.2, Math.sin(ang) * spd),
        t: 0,
        ttl: 0.52 + Math.random() * 0.30,
        isSmoke: true,
      });
    }
  }

  update(dt, inputX = 0, inputZ = 0, playing = true) {
    this.time += dt;

    // 1. Smooth Ball Radius Growth & Keep Attached Props Perched Visibly on Outer Surface!
    const prevR = this.ballR;
    this.ballR = THREE.MathUtils.lerp(this.ballR, this.targetBallR, Math.min(1, dt * 6.5));
    this.snowMesh.scale.setScalar(this.ballR);
    if (Math.abs(this.ballR - prevR) > 0.0005) {
      for (const ai of this.attachedItems) {
        ai.mesh.position.copy(ai.localDir).multiplyScalar(this.ballR * ai.embedRatio);
      }
    }

    if (playing) {
      // 2. Responsive Katamari Rolling Steering Physics
      const maxSpeed = 6.2 + this.ballR * 2.1;
      const accel = 24.0;
      this.ballVel.x += inputX * accel * dt;
      this.ballVel.z += inputZ * accel * dt;

      const damp = Math.pow(0.06, dt);
      if (Math.hypot(inputX, inputZ) < 0.05) {
        this.ballVel.x *= damp;
        this.ballVel.z *= damp;
      } else {
        this.ballVel.x *= Math.pow(0.18, dt);
        this.ballVel.z *= Math.pow(0.18, dt);
      }

      const spd = Math.hypot(this.ballVel.x, this.ballVel.z);
      if (spd > maxSpeed) {
        this.ballVel.x = (this.ballVel.x / spd) * maxSpeed;
        this.ballVel.z = (this.ballVel.z / spd) * maxSpeed;
      }

      this.ballPos.x += this.ballVel.x * dt;
      this.ballPos.z += this.ballVel.z * dt;
      this.ballPos.y = this.ballR;

      // Soft Circular Fence Containment
      const rFromCenter = Math.hypot(this.ballPos.x, this.ballPos.z);
      const maxArenaR = ARENA_RADIUS - this.ballR - 0.15;
      if (rFromCenter > maxArenaR) {
        const nx = this.ballPos.x / rFromCenter;
        const nz = this.ballPos.z / rFromCenter;
        this.ballPos.x = nx * maxArenaR;
        this.ballPos.z = nz * maxArenaR;
        const vn = this.ballVel.x * nx + this.ballVel.z * nz;
        if (vn > 0) {
          this.ballVel.x -= vn * nx * 1.45;
          this.ballVel.z -= vn * nz * 1.45;
        }
      }

      // True Physical 3D Rolling Quaternion Spin!
      const moveDist = Math.hypot(this.ballVel.x * dt, this.ballVel.z * dt);
      if (moveDist > 0.0005) {
        const axis = new THREE.Vector3(this.ballVel.z, 0, -this.ballVel.x).normalize();
        this.ballSpinGroup.rotateOnWorldAxis(axis, moveDist / Math.max(0.32, this.ballR));

        // Drop carved snow track behind rolling snowball!
        this.trailDist += moveDist;
        if (this.trailDist > this.ballR * 0.55) {
          this.trailDist = 0;
          const tr = this.trailPool[this.trailIdx++ % this.trailPool.length];
          tr.mesh.position.set(this.ballPos.x, 0.015, this.ballPos.z);
          tr.mesh.scale.setScalar(this.ballR * 0.72);
          tr.mesh.visible = true;
          tr.life = 1.0;
        }
      }

      // 3. Roll-Up & Too-Big Bounce Collisions against all 65 Village Props!
      for (const p of this.props) {
        if (p.collected) continue;
        const dx = this.ballPos.x - p.x;
        const dz = this.ballPos.z - p.z;
        const dist = Math.hypot(dx, dz);
        const touchDist = this.ballR + p.hitR * 0.82;

        // Cheeky Snowmen panic-wiggle when a big snowball approaches!
        if (p.kind === 'snowman') {
          const panic = dist < 4.5 && this.ballR >= p.minR;
          p.mesh.rotation.z = Math.sin(this.time * (panic ? 22 : 3.2) + p.x) * (panic ? 0.16 : 0.05);
        }

        // Update crisp golden "ROLLABLE NOW!" ground ring color!
        if (p.ringMat) {
          const canEat = this.ballR >= p.minR;
          p.ringMat.color.set(canEat ? '#ffe072' : '#7d98be');
          p.ringMat.opacity = canEat ? (0.45 + 0.22 * Math.sin(this.time * 6 + p.x)) : 0.16;
        }

        if (dist < touchDist) {
          if (this.ballR >= p.minR) {
            this._attachPropToSnowball(p);
          } else {
            // Hilarious rubbery BOING bounce off object that's still too big!
            const nx = dist > 0.01 ? dx / dist : 0;
            const nz = dist > 0.01 ? dz / dist : 1;
            this.ballPos.x = p.x + nx * (touchDist + 0.04);
            this.ballPos.z = p.z + nz * (touchDist + 0.04);
            this.ballVel.x = nx * 5.2;
            this.ballVel.z = nz * 5.2;
            this._spawnSnowPuff(new THREE.Vector3(this.ballPos.x, this.ballR, this.ballPos.z), 4);
            if (this.cb.onTooBig) this.cb.onTooBig(p);
          }
        }
      }

      // 4. Steaming Village Fire-Brazier Hazard Collisions
      for (const h of this.hazards) {
        h.cooldown = Math.max(0, h.cooldown - dt);
        if (h.cooldown > 0) continue;
        const dist = Math.hypot(this.ballPos.x - h.x, this.ballPos.z - h.z);
        if (dist < this.ballR + h.r * 0.78) {
          this._triggerHazardMelt(h);
        }
      }
    } else {
      // Ending Showcase: Spin player's actual custom Katamari Snowball proudly on display!
      this.ballSpinGroup.rotation.y += dt * 0.65;
      this.ballSpinGroup.rotation.x += dt * 0.22;
      this.ballPos.y = this.ballR;
    }

    this.ballGroup.position.copy(this.ballPos);

    // 5. Center Giant Tree Beacon Pulse + Golden 3D Compass Arrow pointing to Giant Tree once Tier 4 unlocks!
    const treeReady = this.ballR >= 1.54 && !this.giantTreeRolled;
    if (this.giantTreeBeacon) {
      this.giantTreeBeacon.visible = !this.giantTreeRolled;
      this.giantTreeBeacon.material.opacity = treeReady ? (0.55 + 0.35 * Math.sin(this.time * 7)) : 0.14;
      this.giantTreeBeacon.scale.setScalar(treeReady ? 1 + Math.sin(this.time * 6) * 0.09 : 1);
    }
    if (this.treeArrow) {
      const distToCenter = Math.hypot(this.ballPos.x, this.ballPos.z);
      this.treeArrow.visible = playing && treeReady && distToCenter > 2.2;
      if (this.treeArrow.visible) {
        const ang = Math.atan2(-this.ballPos.x, -this.ballPos.z);
        const orbitR = this.ballR + 0.85;
        this.treeArrow.position.set(
          this.ballPos.x + Math.sin(ang) * orbitR,
          this.ballR + 0.45 + Math.sin(this.time * 7) * 0.12,
          this.ballPos.z + Math.cos(ang) * orbitR
        );
        this.treeArrow.rotation.y = ang;
      }
    }

    // 6. Animate Fire-Brazier Flames, Snow Trails, Popped Props, Particles & Falling Snow
    this.fireMats.forEach((fm) => { fm.uniforms.uTime.value = this.time; });

    for (const tr of this.trailPool) {
      if (tr.life > 0) {
        tr.life -= dt * 0.24;
        tr.mesh.material.opacity = Math.max(0, tr.life * 0.34);
        if (tr.life <= 0) tr.mesh.visible = false;
      }
    }

    for (let i = this.poppedProps.length - 1; i >= 0; i--) {
      const pp = this.poppedProps[i];
      pp.t += dt;
      pp.vel.y -= 13 * dt;
      pp.mesh.position.addScaledVector(pp.vel, dt);
      pp.mesh.rotation.x += 7 * dt;
      pp.mesh.rotation.z += 5 * dt;
      if (pp.t > 0.9) {
        this.root.remove(pp.mesh);
        this.poppedProps.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += dt;
      p.vel.y -= (p.isSmoke ? 1.2 : 8.0) * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      const life = 1 - p.t / p.ttl;
      p.sprite.material.opacity = Math.max(0, life * (p.isSmoke ? 0.72 : 1.0));
      if (p.t >= p.ttl) {
        this.root.remove(p.sprite);
        p.sprite.material.dispose();
        this.particles.splice(i, 1);
      }
    }

    if (this.snowfall) {
      const pos = this.snowfall.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * 1.1;
        if (y < 0.1) y = 12.0;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }
  }
}
