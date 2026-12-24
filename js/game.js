import * as THREE from '../vendor/three.module.min.js';
import { createVillageTextures } from './textures.js';
import { RollAudio } from './audio.js';
import { RollPostFX } from './postfx.js';
import { ChristmasVillage } from './village.js';

const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 520;
const MAX_DPR = IS_MOBILE ? 1.35 : 1.75;
const RUN_DURATION = 50;

// DOM Elements
const stageEl = document.getElementById('portrait-stage');
const canvas = document.getElementById('game-canvas');
const fxCanvas = document.getElementById('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');

const hudSize = document.getElementById('hud-size');
const hudTierName = document.getElementById('hud-tier-name');
const growBar = document.getElementById('grow-bar');
const hudRolled = document.getElementById('hud-rolled');
const hudNext = document.getElementById('hud-next');
const hudTimer = document.getElementById('hud-timer');
const timerVal = document.getElementById('timer-val');
const timerBar = document.getElementById('timer-bar');
const btnSound = document.getElementById('btn-sound');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');

const bannerLayer = document.getElementById('banner-layer');
const dragHint = document.getElementById('drag-hint');

const revealPanel = document.getElementById('reveal-panel');
const revealKicker = document.getElementById('reveal-kicker');
const revealHeadline = document.getElementById('reveal-headline');
const revealBadge = document.getElementById('reveal-badge');
const revealQuip = document.getElementById('reveal-quip');
const statSize = document.getElementById('stat-size');
const statRolled = document.getElementById('stat-rolled');
const statTree = document.getElementById('stat-tree');
const btnReplay = document.getElementById('btn-replay');

// ---- THREE.JS RENDERER & SCENE ----
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !IS_MOBILE,
  powerPreference: 'high-performance',
  alpha: false,
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#192744');
scene.fog = new THREE.FogExp2('#1c2c4c', 0.017);

const camera = new THREE.PerspectiveCamera(50, 9 / 16, 0.2, 85);
camera.position.set(0, 6.2, 11.8);
camera.lookAt(0, 0.6, 5.2);

const textures = createVillageTextures(renderer);
scene.environment = textures.envMap;

const audio = new RollAudio();

// ---- 2D PROJECTED PICKUP CALLOUTS & FLOATING TOUCH JOYSTICK ON #fx-canvas ----
const popups = [];
const rings = [];
const projVec = new THREE.Vector3();

function project3D(vec3) {
  projVec.copy(vec3).project(camera);
  return {
    x: (projVec.x * 0.5 + 0.5) * stageW,
    y: (-projVec.y * 0.5 + 0.5) * stageH,
  };
}

function spawnPopup(worldPos, text, color = '#ffe994', big = false) {
  const pt = project3D(worldPos);
  rings.push({ x: pt.x, y: pt.y, r: big ? 12 : 6, maxR: big ? 76 : 38, life: 1, color });
  if (text) {
    // Clamp cleanly inside narrow 360px edges & vertically stagger to avoid stacked text overlap!
    const padX = Math.min(108, stageW * 0.29);
    const px = Math.max(padX, Math.min(stageW - padX, pt.x));
    let py = Math.max(96, Math.min(stageH - 96, pt.y - 10));
    for (const prev of popups) {
      if (Math.abs(prev.y - py) < 22 && Math.abs(prev.x - px) < 110) {
        py = Math.max(88, py - 24);
      }
    }
    if (popups.length >= 4) popups.shift();
    popups.push({ x: px, y: py, text, color, life: 1, big });
  }
}

function showBanner(text, isWarn = false) {
  bannerLayer.innerHTML = '';
  const el = document.createElement('div');
  el.className = isWarn ? 'tier-banner warn' : 'tier-banner';
  el.textContent = text;
  bannerLayer.appendChild(el);
  setTimeout(() => { if (el.parentNode) el.remove(); }, 1700);
}

// ---- GAME STATE (Instant Open-and-Play: Zero Blocking Start Page!) ----
const state = {
  phase: 'playing', // 'playing' | 'reveal'
  hasStarted: false, // Countdown starts on first drag or key press!
  timeLeft: RUN_DURATION,
  growFlash: 0,
  sizzleFlash: 0,
  camKick: 0,
  revealAngle: 0,
  treeEndingPending: false,
  lastTooBigTs: 0,
};

const village = new ChristmasVillage(scene, textures, {
  onRollUp(prop, leveledUp, newTier) {
    audio.playRollUp(prop.tier, village.rolledCount);
    state.camKick = prop.tier >= 3 ? 0.24 : 0.08;
    const col = prop.tier === 4 ? '#fff29c' : (prop.tier === 3 ? '#ffe074' : (prop.tier === 2 ? '#8effc2' : '#dff5ff'));
    spawnPopup(new THREE.Vector3(prop.x, village.ballR + 0.4, prop.z), prop.label, col, prop.tier >= 3);

    if (leveledUp) {
      audio.playTierUp(newTier);
      state.growFlash = 1.0;
      const info = village.getCurrentTierInfo();
      showBanner(`★ ${info.title}! ${info.hint}`);
    }

    if (prop.kind === 'giant_tree' && !state.treeEndingPending) {
      state.treeEndingPending = true;
      state.growFlash = 1.0;
      showBanner('★ YOU ROLLED UP THE GIANT VILLAGE TREE!! ★');
      setTimeout(() => finishRun(true), 1250);
    }
    updateHud();
  },
  onTooBig(prop) {
    audio.playTooBigBounce();
    state.camKick = 0.14;
    const now = performance.now();
    if (now - state.lastTooBigTs > 1300) {
      state.lastTooBigTs = now;
      const needM = (prop.minR * 2).toFixed(1);
      spawnPopup(new THREE.Vector3(prop.x, 1.0, prop.z), `GROW TO ${needM}m!`, '#ffd4a0', false);
    }
  },
  onHazardMelt(pos) {
    audio.playMeltSizzle();
    state.sizzleFlash = 1.0;
    state.camKick = 0.22;
    spawnPopup(pos, 'HOT FIREPIT! -SIZE', '#ff9860', true);
    showBanner('🔥 WATCH OUT! FIREPITS MELT YOUR SNOWBALL!', true);
    updateHud();
  },
});

// IMPORTANT: Declare adaptiveReduced BEFORE handleResize()!
let adaptiveReduced = false;
let postFX = null;
let stageW = 390;
let stageH = 844;

function handleResize() {
  const rect = stageEl.getBoundingClientRect();
  stageW = Math.max(240, Math.round(rect.width));
  stageH = Math.max(320, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, adaptiveReduced ? 1.1 : MAX_DPR);

  renderer.setPixelRatio(dpr);
  renderer.setSize(stageW, stageH, false);

  fxCanvas.width = Math.round(stageW * dpr);
  fxCanvas.height = Math.round(stageH * dpr);
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const aspect = stageW / stageH;
  camera.aspect = aspect;
  camera.fov = aspect < 0.50 ? 54 : (aspect < 0.58 ? 48 : 45);
  camera.updateProjectionMatrix();

  const rtW = Math.max(2, Math.floor(stageW * dpr));
  const rtH = Math.max(2, Math.floor(stageH * dpr));
  if (!postFX) {
    postFX = new RollPostFX(renderer, rtW, rtH);
  } else {
    postFX.resize(rtW, rtH);
  }
}

handleResize();
window.addEventListener('resize', handleResize);

function updateHud() {
  const diam = (village.ballR * 2).toFixed(1);
  hudSize.textContent = `${diam}m`;
  const info = village.getCurrentTierInfo();
  hudTierName.textContent = info.title;
  hudRolled.textContent = `🎁 ${village.rolledCount} ROLLED`;

  const next = village.getNextTierThreshold();
  if (next) {
    const pct = Math.max(4, Math.min(100, ((village.ballR - info.minR) / (next.minR - info.minR)) * 100));
    growBar.style.width = `${pct}%`;
    const nextNames = { 2: 'NEXT: GIFTS', 3: 'NEXT: SNOWMEN', 4: 'NEXT: GIANT TREE!' };
    hudNext.textContent = nextNames[next.tier] || 'NEXT TIER';
  } else {
    growBar.style.width = '100%';
    hudNext.textContent = village.giantTreeRolled ? '★ TREE ROLLED! ★' : '★ ROLL CENTER TREE! ★';
  }

  const secs = Math.max(0, Math.ceil(state.timeLeft));
  timerVal.textContent = `${secs}s`;
  timerBar.style.width = `${Math.max(0, Math.min(100, (state.timeLeft / RUN_DURATION) * 100))}%`;
  hudTimer.classList.toggle('urgent', secs <= 8 && state.phase === 'playing');
}

function beginActiveControl() {
  audio.ensureContext();
  if (!state.hasStarted) {
    state.hasStarted = true;
    dragHint.classList.add('faded');
  }
}

function resetRun() {
  audio.ensureContext();
  state.phase = 'playing';
  state.hasStarted = false;
  state.timeLeft = RUN_DURATION;
  state.growFlash = 0;
  state.sizzleFlash = 0;
  state.camKick = 0;
  state.treeEndingPending = false;

  popups.length = 0;
  rings.length = 0;
  bannerLayer.innerHTML = '';
  village.resetForNewRun();
  camera.position.set(0, 5.64, 12.0);
  camera.lookAt(0, 0.22, 4.95);

  document.body.classList.remove('state-reveal');
  document.body.classList.add('state-playing');
  revealPanel.classList.add('hidden');
  dragHint.classList.remove('hidden', 'faded');

  updateHud();
}

function finishRun(rolledGiantTree = false) {
  if (state.phase === 'reveal') return;
  state.phase = 'reveal';
  joy.active = false;
  joy.dx = 0;
  joy.dy = 0;

  document.body.classList.remove('state-ready', 'state-playing');
  document.body.classList.add('state-reveal');
  dragHint.classList.add('hidden');
  revealPanel.classList.remove('hidden');

  const diam = (village.ballR * 2).toFixed(1);
  let badge = 'GIANT';
  let headline = 'FESTIVE SNOWBALL!';
  let quip = 'Your custom snowball is packed with Christmas treasures!';
  if (rolledGiantTree) {
    badge = 'KING';
    headline = 'CHRISTMAS COLOSSUS!';
    quip = 'UNREAL! You even rolled up the Giant Village Christmas Tree!!';
  } else if (village.ballR >= 1.45) {
    badge = 'MEGA';
    headline = 'VILLAGE ROLLER!';
    quip = 'Snowmen, sleighs & pines stuck all over your mighty snowball!';
  } else if (village.ballR < 0.72) {
    badge = 'TINY';
    headline = 'SNOWBALL ROOKIE!';
    quip = 'Start by rolling up cookies & bells to unlock gifts and snowmen!';
  }

  audio.playVictory(rolledGiantTree || village.ballR >= 1.2);
  revealKicker.textContent = rolledGiantTree ? 'VILLAGE TREE SWALLOWED!' : 'YOUR CHRISTMAS KATAMARI';
  revealHeadline.textContent = headline;
  revealBadge.textContent = badge;
  revealQuip.textContent = quip;

  statSize.textContent = `${diam}m`;
  statRolled.textContent = `${village.rolledCount}/${village.getTotalPropCount()}`;
  statTree.textContent = rolledGiantTree ? 'YES! ★' : 'NO';
  state.revealAngle = 0;
}

// ---- ULTRA-SMOOTH FLOATING TOUCH JOYSTICK + KEYBOARD STEERING ----
const joy = {
  active: false,
  pointerId: null,
  originX: 0,
  originY: 0,
  curX: 0,
  curY: 0,
  dx: 0,
  dy: 0,
};
const keys = { up: false, down: false, left: false, right: false };

function getStagePt(e) {
  const rect = stageEl.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

canvas.addEventListener('pointerdown', (e) => {
  if (state.phase === 'reveal') return;
  beginActiveControl();
  const pt = getStagePt(e);
  joy.active = true;
  joy.pointerId = e.pointerId;
  joy.originX = joy.curX = pt.x;
  joy.originY = joy.curY = pt.y;
  joy.dx = 0;
  joy.dy = 0;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!joy.active || e.pointerId !== joy.pointerId) return;
  const pt = getStagePt(e);
  const rawX = pt.x - joy.originX;
  const rawY = pt.y - joy.originY;
  const maxR = 54;
  const dist = Math.hypot(rawX, rawY);
  const clamped = Math.min(maxR, dist);
  if (dist > 6) {
    joy.dx = (rawX / dist) * (clamped / maxR);
    joy.dy = (rawY / dist) * (clamped / maxR);
    joy.curX = joy.originX + (rawX / dist) * clamped;
    joy.curY = joy.originY + (rawY / dist) * clamped;
  } else {
    joy.dx = 0;
    joy.dy = 0;
    joy.curX = pt.x;
    joy.curY = pt.y;
  }
});

function releaseJoy(e) {
  if (!joy.active || (e && e.pointerId !== joy.pointerId)) return;
  joy.active = false;
  joy.pointerId = null;
  joy.dx = 0;
  joy.dy = 0;
}
canvas.addEventListener('pointerup', releaseJoy);
canvas.addEventListener('pointercancel', releaseJoy);

btnReplay.addEventListener('click', resetRun);

btnSound.addEventListener('click', () => {
  audio.ensureContext();
  const muted = audio.toggleMute();
  iconSoundOn.classList.toggle('hidden', muted);
  iconSoundOff.classList.toggle('hidden', !muted);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = true;
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = true;
  else if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  else if (e.code === 'Space' || e.code === 'Enter') {
    if (state.phase === 'reveal') {
      e.preventDefault();
      resetRun();
    }
  }
  if (state.phase === 'playing' && (keys.up || keys.down || keys.left || keys.right)) {
    beginActiveControl();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
  else if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
});

function renderFxCanvas(dt) {
  fxCtx.clearRect(0, 0, stageW, stageH);

  // Subtle floating touch joystick ring
  if (joy.active && state.phase === 'playing') {
    fxCtx.save();
    fxCtx.strokeStyle = 'rgba(244, 207, 114, 0.55)';
    fxCtx.fillStyle = 'rgba(18, 25, 42, 0.28)';
    fxCtx.lineWidth = 2.2;
    fxCtx.beginPath();
    fxCtx.arc(joy.originX, joy.originY, 46, 0, Math.PI * 2);
    fxCtx.fill();
    fxCtx.stroke();

    fxCtx.fillStyle = 'rgba(255, 232, 152, 0.85)';
    fxCtx.beginPath();
    fxCtx.arc(joy.curX, joy.curY, 17, 0, Math.PI * 2);
    fxCtx.fill();
    fxCtx.restore();
  }

  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.life -= dt * 3.0;
    if (r.life <= 0) { rings.splice(i, 1); continue; }
    const rad = r.r + (1 - r.life) * r.maxR;
    fxCtx.save();
    fxCtx.globalAlpha = r.life * 0.82;
    fxCtx.strokeStyle = r.color;
    fxCtx.lineWidth = 1.6 + r.life * 3.0;
    fxCtx.beginPath();
    fxCtx.arc(r.x, r.y, rad, 0, Math.PI * 2);
    fxCtx.stroke();
    fxCtx.restore();
  }

  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.life -= dt * 1.3;
    p.y -= dt * 34;
    if (p.life <= 0) { popups.splice(i, 1); continue; }
    fxCtx.save();
    fxCtx.globalAlpha = Math.min(1, p.life * 1.8);
    fxCtx.font = p.big ? '900 16px Georgia, serif' : '900 12.5px -apple-system, sans-serif';
    fxCtx.textAlign = 'center';
    fxCtx.lineWidth = 3.5;
    fxCtx.strokeStyle = 'rgba(16, 12, 10, 0.92)';
    fxCtx.strokeText(p.text, p.x, p.y);
    fxCtx.fillStyle = p.color;
    fxCtx.fillText(p.text, p.x, p.y);
    fxCtx.restore();
  }
}

// ---- MAIN LOOP ----
let lastTs = performance.now();
let frameCount = 0;
let slowFrames = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;
  frameCount++;

  if (dt > 0.036) {
    slowFrames++;
    if (slowFrames > 45 && !adaptiveReduced) {
      adaptiveReduced = true;
      handleResize();
    }
  } else {
    slowFrames = Math.max(0, slowFrames - 1);
  }

  // Combine floating joystick + keyboard steering
  let ix = joy.dx;
  let iz = joy.dy;
  if (keys.left) ix -= 1;
  if (keys.right) ix += 1;
  if (keys.up) iz -= 1;
  if (keys.down) iz += 1;
  const mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; }

  if (state.phase === 'playing' && state.hasStarted) {
    if (!state.treeEndingPending) {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        updateHud();
        finishRun(false);
      } else {
        updateHud();
      }
    }
  }

  state.growFlash = Math.max(0, state.growFlash - dt * 2.2);
  state.sizzleFlash = Math.max(0, state.sizzleFlash - dt * 2.5);
  state.camKick = Math.max(0, state.camKick - dt * 2.0);

  village.update(dt, ix, iz, state.phase === 'playing');
  renderFxCanvas(dt);

  // Dynamic Scale-Aware Camera: pulls smoothly back as your Snowball grows into a Colossus!
  const bp = village.ballPos;
  const r = village.ballR;
  if (state.phase === 'reveal') {
    state.revealAngle += dt * 0.44;
    const dist = 2.8 + r * 3.1;
    const camX = bp.x + Math.sin(state.revealAngle) * dist;
    const camZ = bp.z + Math.cos(state.revealAngle) * dist;
    const camY = 1.4 + r * 1.45;
    camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 3.2));
    camera.lookAt(bp.x, Math.max(0.45, r * 0.85), bp.z);
  } else {
    const camHeight = 4.2 + r * 3.6;
    const camBack = 4.6 + r * 4.0;
    const shake = (Math.random() - 0.5) * state.camKick * 0.35;
    const targetCam = new THREE.Vector3(bp.x + shake, camHeight, bp.z + camBack);
    camera.position.lerp(targetCam, Math.min(1, dt * 5.2));
    camera.lookAt(bp.x, r * 0.55, bp.z - 0.85);
  }

  if (frameCount % 2 === 0) {
    renderer.shadowMap.needsUpdate = true;
  }

  postFX.render(scene, camera, state.growFlash, state.sizzleFlash, adaptiveReduced);
}

updateHud();
requestAnimationFrame(animate);
