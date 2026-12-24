import * as THREE from '../vendor/three.module.min.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function createRng(seed = 1225) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 1. Snow-Dusted Alpine Village Cobblestone Plaza (Rich Twilight Blue-Shadow Contrast + Clear Motion Reference!)
function createPlazaSnowTextures() {
  const size = 1024;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  const bump = makeCanvas(size, size);
  const bctx = bump.getContext('2d');
  const rng = createRng(1225);

  // Cozy twilight winter snow base (contrasts sharply with white snowball & bright gifts!)
  ctx.fillStyle = '#6f8bb2';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Soft snowdrift swells
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 45 + rng() * 120;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    const bright = rng() > 0.45;
    g.addColorStop(0, bright ? 'rgba(158, 184, 218, 0.34)' : 'rgba(62, 84, 120, 0.32)');
    g.addColorStop(1, 'rgba(111, 139, 178, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Concentric Alpine Village Cobblestone Plaza Rings peeking cleanly through snow!
  const cx = size * 0.5;
  const cy = size * 0.5;
  const ringRadii = [110, 195, 290, 385, 465];
  ringRadii.forEach((rad, rIdx) => {
    const stones = Math.floor(rad * 0.24);
    for (let i = 0; i < stones; i++) {
      const a = (i / stones) * Math.PI * 2 + rIdx * 0.2;
      const sx = cx + Math.cos(a) * rad;
      const sy = cy + Math.sin(a) * rad;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a);
      ctx.fillStyle = rng() > 0.5 ? 'rgba(104, 120, 146, 0.52)' : 'rgba(84, 98, 124, 0.50)';
      ctx.strokeStyle = 'rgba(196, 218, 242, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-10, -13, 20, 26, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      bctx.save();
      bctx.translate(sx, sy);
      bctx.rotate(a);
      bctx.fillStyle = '#9c9c9c';
      bctx.fillRect(-9, -12, 18, 24);
      bctx.restore();
    }
  });

  // 4 Radial Cobblestone Village Walkways radiating North/South/East/West
  for (let d = 0; d < 4; d++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((d * Math.PI) / 2);
    for (let r = 80; r < 490; r += 26) {
      for (let ox = -26; ox <= 26; ox += 26) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(98, 114, 142, 0.45)' : 'rgba(80, 94, 120, 0.42)';
        ctx.beginPath();
        ctx.roundRect(r - 10, ox - 9, 20, 18, 5);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Subtle crystalline frost sparkle dust
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = 'rgba(240, 248, 255, 0.30)';
    ctx.fillRect(rng() * size, rng() * size, 2, 2);
  }

  const map = new THREE.CanvasTexture(diff);
  const bumpMap = new THREE.CanvasTexture(bump);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, bumpMap };
}

// 2. Dimpled Packed Snowball Texture (Diffuse + Bump so rolling spin is unmistakably visible!)
function createSnowballTextures() {
  const size = 256;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  const bump = makeCanvas(size, size);
  const bctx = bump.getContext('2d');
  const rng = createRng(9125);

  ctx.fillStyle = '#e8f1fb';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 140; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 6 + rng() * 20;
    const light = rng() > 0.48;
    ctx.fillStyle = light ? 'rgba(255, 255, 255, 0.45)' : 'rgba(170, 198, 228, 0.34)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = light ? 'rgba(195,195,195,0.45)' : 'rgba(80,80,80,0.45)';
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = new THREE.CanvasTexture(diff);
  const bumpMap = new THREE.CanvasTexture(bump);
  [map, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}

function createOakTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const rng = createRng(4112);
  ctx.fillStyle = '#522815';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(136, 78, 42, 0.25)' : 'rgba(22, 9, 4, 0.30)';
    ctx.fillRect(0, rng() * 256, 256, 2 + rng() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedBrassTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const rng = createRng(6112);
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#f5d682');
  g.addColorStop(0.5, '#c69338');
  g.addColorStop(1, '#f8de96');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,224,0.12)' : 'rgba(68,42,10,0.12)';
    ctx.fillRect(0, y, 256, 1.4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCandyCaneTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f5ece0';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ca1a2c';
  ctx.lineWidth = 22;
  for (let i = -128; i < 256; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGiftWrapTexture(style = 'tartan') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  if (style === 'tartan') {
    ctx.fillStyle = '#a81828';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(18, 84, 54, 0.72)';
    for (let i = 0; i < 256; i += 64) {
      ctx.fillRect(i, 0, 24, 256);
      ctx.fillRect(0, i, 256, 24);
    }
    ctx.fillStyle = '#f2cc70';
    for (let i = 10; i < 256; i += 64) {
      ctx.fillRect(i, 0, 4, 256);
      ctx.fillRect(0, i, 256, 4);
    }
  } else {
    ctx.fillStyle = '#145438';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#f2ce74';
    ctx.lineWidth = 3;
    for (let y = 32; y < 256; y += 64) {
      for (let x = 32; x < 256; x += 64) {
        ctx.save();
        ctx.translate(x, y);
        for (let a = 0; a < 6; a++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(0, -14); ctx.lineTo(0, 14);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarSparkTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 1, 64, 64, 54);
  g.addColorStop(0, 'rgba(255,253,242,1)');
  g.addColorStop(0.28, 'rgba(255,222,138,0.85)');
  g.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.save();
  ctx.translate(64, 64);
  for (let i = 0; i < 2; i++) {
    ctx.rotate(Math.PI / 2);
    const rg = ctx.createLinearGradient(-56, 0, 56, 0);
    rg.addColorStop(0, 'rgba(255,238,180,0)');
    rg.addColorStop(0.5, 'rgba(255,252,235,0.95)');
    rg.addColorStop(1, 'rgba(255,238,180,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(-56, -2.8, 112, 5.6);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowPuffTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  g.addColorStop(0, 'rgba(244,250,255,0.94)');
  g.addColorStop(0.52, 'rgba(210,228,248,0.52)');
  g.addColorStop(1, 'rgba(180,206,232,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVillageEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.background = new THREE.Color('#202e4e');

  const warmHorizon = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffbe6a').multiplyScalar(2.0), side: THREE.DoubleSide })
  );
  warmHorizon.position.set(4, 3.5, -10);
  warmHorizon.lookAt(0, 1, 0);
  s.add(warmHorizon);

  const skyTop = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#7aa4d6').multiplyScalar(1.4), side: THREE.DoubleSide })
  );
  skyTop.rotation.x = Math.PI / 2;
  skyTop.position.set(0, 9, 0);
  s.add(skyTop);

  const rt = pmrem.fromScene(s, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export function createVillageTextures(renderer) {
  return {
    plaza: createPlazaSnowTextures(),
    snowball: createSnowballTextures(),
    oak: createOakTexture(),
    brass: createBrushedBrassTexture(),
    candyCane: createCandyCaneTexture(),
    giftTartan: createGiftWrapTexture('tartan'),
    giftPine: createGiftWrapTexture('pine'),
    starSpark: createStarSparkTexture(),
    snowPuff: createSnowPuffTexture(),
    envMap: createVillageEnvMap(renderer),
  };
}
