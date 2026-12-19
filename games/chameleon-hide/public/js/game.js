// Core 3D game engine for Chameleon Hide — authentic MECCHA CHAMELEON rules:
// 3 body types, 4 modes (Classic, Infection, Double, Reverse Chicken), 12 poses,
// in-place 3D Paint Studio (Glow Paint, Eraser, Space 3D Eyedropper, R-Click drag resize,
// 3 See-Through Tracing, V Shadow Toggle), Free Cam (4/5), Right-Click Screen Lock,
// Wall & Ceiling Clinging, Clones/Decoys (Q/X with 0.5× Overlook & shared-death),
// Paint Shotgun (FPS/TPS, pellet spread, ammo limit w/ 0-cost vs fleeing),
// Live Overlook Points (見逃しポイント), Whistle (1/T), and Red/Blue Answer Time (答え合わせ).
import {
  clamp,
  lerp,
  damp,
  dampAngle,
  mulberry,
  POSES,
  MAPS_META,
  DIFFS,
  blendScore,
  aiDetectChance,
  resolveCircleAABB,
  scoreRound,
  rgbToHex,
  canChameleonEdit,
  evaluateRoundOutcome,
  resolveShotAmmo,
  overlookTick,
} from './logic.js';
import { buildMap, sampleSurfaceAtHit } from './maps.js';
import { createChameleonAvatar, createHunterAvatar, createFirstPersonShotgun } from './avatar.js';
import { sfx } from './audio.js';
import { recordRound } from './store.js';

const V3 = THREE.Vector3;

function makeStudioEnv(renderer) {
  try {
    const pm = new THREE.PMREMGenerator(renderer);
    const room = new THREE.Scene();
    room.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(26, 12, 26),
        new THREE.MeshBasicMaterial({ color: '#1b2236', side: THREE.BackSide }),
      ),
    );
    const panels = [
      [16, 6, 0, 5.9, 0, Math.PI / 2, 0, '#fff7ed'],
      [8, 4, -12.9, 2.8, 0, 0, Math.PI / 2, '#93c5fd'],
      [8, 4, 12.9, 2.8, 2, 0, -Math.PI / 2, '#f9a8d4'],
      [10, 3, 0, 2.5, -12.9, 0, 0, '#fef08a'],
      [10, 3, 0, 2.5, 12.9, 0, Math.PI, '#67e8f9'],
    ];
    for (const [w, h, x, y, z, rx, ry, col] of panels) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }),
      );
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      room.add(m);
    }
    const rt = pm.fromScene(room, 0.04);
    pm.dispose();
    room.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    return { tex: rt.texture, rt };
  } catch {
    return null;
  }
}

export class Game {
  constructor(container, callbacks = {}) {
    if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
    this.container = container;
    this.cb = callbacks;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.env = makeStudioEnv(this.renderer);
    this.scene = new THREE.Scene();
    if (this.env) this.scene.environment = this.env.tex;

    this.camera = new THREE.PerspectiveCamera(68, 1, 0.1, 140);
    this.scene.add(this.camera);

    // Separate depth-cleared viewmodel pass so the FPS shotgun NEVER clips into walls!
    this.vmScene = new THREE.Scene();
    this.vmScene.add(new THREE.HemisphereLight('#ffffff', '#334155', 1.15));
    const vmKey = new THREE.DirectionalLight('#fff5e6', 0.85);
    vmKey.position.set(2, 3, 2);
    this.vmScene.add(vmKey);
    this.vmCam = new THREE.PerspectiveCamera(68, 1, 0.05, 10);
    this.vmScene.add(this.vmCam);
    this.fpShotgun = createFirstPersonShotgun();
    this.fpShotgun.group.visible = false;
    this.vmCam.add(this.fpShotgun.group);
    this.recoilT = 0;

    this.raycaster = new THREE.Raycaster();
    this.tmpV = new V3();
    this.tmpV2 = new V3();

    this.mode = 'showroom';
    this.matchMode = 'classic'; // 'classic' | 'infection' | 'double' | 'chicken'
    this.paused = false;
    this.map = null;
    this.mapMeta = MAPS_META[0];
    this.actors = new Map();
    this.clones = []; // { id, ownerId, avatar, x, y, z, rotY, pose, isDoubleBody }
    this.cloneSeq = 0;
    this.localId = 'me';
    this.isHost = true;
    this.isOnline = false;
    this.diff = DIFFS.normal;

    this.phase = 'hide'; // 'hide' | 'showcase' | 'hunt' | 'over' | 'explore'
    this.phaseTimer = 90;
    this.hideTime = 90;
    this.huntTime = 180;
    this.ammoLimit = 8; // 0 = unlimited
    this.ammoUnlimited = false;
    this.freezeOnHunt = false;
    this.allowScan = false;
    this.elapsed = 0;
    this.frame = 0;
    this.explore = false;
    this.seed = null;
    this.rng = Math.random;
    this.blindfoldOn = false;
    this.paintZoom = 3.1;
    this.lastCamDist = 5.4;
    this.lastCamClipped = false;
    this.revealList = [];
    this.revealIdx = 0;
    this.revealOrbit = 0;
    this.revealFreeCam = false;
    this.showcaseTimer = 0;

    // Camera & controls
    this.yaw = 0;
    this.pitch = 0.25;
    this.paintMode = false;
    this.screenLock = false;
    this.seeThrough = false;
    this.xray = false;
    this.nameplatesOn = true;
    this.freeCam = false;
    this.freePos = new V3(0, 2.2, 6);
    this.shadowsPreview = true;
    this.camoCheck = false;
    this.hunterThirdPerson = false;
    this.spectating = false;
    this.specPos = new V3(0, 4.0, 10);
    this.poseWheelOpen = false;
    this.holdingSpaceDropper = false;
    this.resizingBrush = false;

    // Paint tool state
    this.tool = 'brush'; // 'brush' | 'spray' | 'eraser' | 'dropper' | 'fillPart'
    this.prevPaintTool = 'brush';
    this.brushColor = '#a16207';
    this.brushSize = 24;
    this.brushOpacity = 0.95;
    this.brushPattern = 'solid';
    this.glowPaint = false;
    this.rough = 1.0;
    this.metal = 0.0;
    this.committedFinish = { rough: 1.0, metal: 0.0 };
    this.skinDirty = false;
    this.lastSkinSend = 0;
    this.lastStateSend = 0;
    this.lastBotsSend = 0;
    this.lastPaintUV = null;
    this.lastPaintPart = null;

    // Input state
    this.keys = new Set();
    this.joy = { x: 0, y: 0 };
    this.draggingOrbit = false;
    this.hunterDragCandidate = false;
    this.hunterMovedDist = 0;
    this.paintingStroke = false;
    this.lastPtr = { x: 0, y: 0 };
    this.lastPtrDown = { x: 0, y: 0 };
    this.sens = 1.0;

    // Gameplay feedback
    this.ammo = 8;
    this.hunterFailed = false;
    this.shootCool = 0;
    this.pingCool = 0;
    this.whistleCool = 0;
    this.overlookAccT = 0;
    this.overlookPts = 0;
    this.lastBlend = 0;
    this.maxBlend = 0;
    this.catches = 0;
    this.heartbeatT = 0;
    this.lastCountSec = -1;
    this.particles = [];
    this.beams = [];
    this.splats = [];
    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    // 3D surface-projected brush ring cursor (visible only in Paint Mode)
    this.brushCursor = new THREE.Group();
    this.brushOuterMat = new THREE.MeshBasicMaterial({
      color: '#0f172a',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    this.brushInnerMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
    });
    this.brushNibMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.07, 36), this.brushOuterMat);
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.83, 0.93, 36), this.brushInnerMat);
    const nibDot = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), this.brushNibMat);
    outerRing.renderOrder = 30;
    innerRing.renderOrder = 31;
    nibDot.renderOrder = 32;
    this.brushCursor.add(outerRing, innerRing, nibDot);
    this.brushCursor.visible = false;
    this.scene.add(this.brushCursor);

    this.initShowroom();
    this.bindInput();
    this.resize();
    this._onResize = () => this.resize();
    addEventListener('resize', this._onResize);

    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  /* ---------- showroom ---------- */
  initShowroom() {
    this.showScene = new THREE.Scene();
    this.showScene.background = new THREE.Color('#0f1526');
    this.showScene.fog = new THREE.Fog('#0f1526', 8, 22);
    if (this.env) this.showScene.environment = this.env.tex;
    this.showCam = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    this.showCam.position.set(2.4, 2.0, 5.2);
    this.showCam.lookAt(0, 1.0, 0);

    this.showScene.add(new THREE.HemisphereLight('#c4d8ff', '#1e1b33', 1.0));
    const key = new THREE.DirectionalLight('#fff5e6', 1.1);
    key.position.set(4, 7, 5);
    this.showScene.add(key);
    const rim = new THREE.DirectionalLight('#22d3ee', 0.9);
    rim.position.set(-5, 3, -4);
    this.showScene.add(rim);

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const g = c.getContext('2d');
    const cols = ['#f59e0b', '#e63946', '#1d4ed8', '#10b981', '#a855f7', '#22d3ee'];
    for (let i = 0; i < 6; i++) {
      g.fillStyle = cols[i];
      g.fillRect((i * 512) / 6, 0, 512 / 6 + 2, 256);
    }
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 7),
      new THREE.MeshStandardMaterial({
        map: (() => {
          const t = new THREE.CanvasTexture(c);
          t.encoding = THREE.sRGBEncoding;
          return t;
        })(),
        roughness: 0.72,
      }),
    );
    wall.position.set(-0.6, 2.5, -2.5);
    this.showScene.add(wall);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(9, 48).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#171f33', roughness: 0.35, metalness: 0.4 }),
    );
    this.showScene.add(floor);

    this.showAvatar = createChameleonAvatar({ name: 'Showcase', isLocal: true, bodyType: 'standard' });
    this.showAvatar.group.position.set(-0.4, 0, 0);
    this.showScene.add(this.showAvatar.group);
    this.showPaintIdx = 0;
    this.showPaintT = 1.6;
  }

  setShowroomBody(bodyType) {
    if (!this.showAvatar) return;
    if (this.showAvatar.bodyType === bodyType) return;
    this.showScene.remove(this.showAvatar.group);
    this.showAvatar.dispose();
    this.showAvatar = createChameleonAvatar({ name: 'Showcase', isLocal: true, bodyType });
    this.showAvatar.group.position.set(-0.4, 0, 0);
    this.showScene.add(this.showAvatar.group);
  }

  /* ---------- match setup ---------- */
  startMatch(cfg) {
    this.cleanupMatch();
    this.mode = 'match';
    this.matchMode = cfg.mode || 'classic';
    this.paused = false;
    this.isOnline = !!cfg.online;
    this.isHost = cfg.isHost !== undefined ? cfg.isHost : true;
    this.localId = cfg.localId || 'me';
    this.diff = DIFFS[cfg.diff] || DIFFS.normal;
    this.mapMeta = MAPS_META.find((m) => m.id === cfg.mapId) || MAPS_META[0];
    this.hideTime = cfg.hideTime || this.mapMeta.hideTime;
    this.huntTime = cfg.huntTime || this.mapMeta.huntTime;
    this.ammoLimit = typeof cfg.ammoLimit === 'number' ? cfg.ammoLimit : 8;
    this.ammoUnlimited = this.ammoLimit <= 0;
    this.ammo = this.ammoUnlimited ? 99 : this.ammoLimit;
    this.freezeOnHunt = !!cfg.freezeOnHunt;
    this.allowScan = !!cfg.allowScan;
    this.explore = !!cfg.explore;
    this.seed = Number.isFinite(cfg.seed) ? cfg.seed : null;
    this.rng = this.seed !== null ? mulberry(this.seed) : Math.random;
    this.phase = this.explore ? 'explore' : 'hide';
    this.phaseTimer = this.explore ? 0 : this.hideTime;
    this.revealList = [];
    this.revealIdx = 0;
    this.revealOrbit = 0;
    this.revealFreeCam = false;
    this.paintZoom = 3.1;
    this.elapsed = 0;
    this.lastCountSec = -1;
    this.paintMode = false;
    this.screenLock = false;
    this.seeThrough = false;
    this.xray = false;
    this.nameplatesOn = true;
    this.freeCam = false;
    this.camoCheck = false;
    this.poseWheelOpen = false;
    this.shadowsPreview = true;
    this.renderer.shadowMap.enabled = true;
    this.tool = 'brush';
    this.prevPaintTool = 'brush';
    this.brushPattern = 'solid';
    this.glowPaint = false;
    this.brushOpacity = 0.95;
    this.rough = 1.0;
    this.metal = 0.0;
    this.committedFinish = { rough: 1.0, metal: 0.0 };
    this.spectating = false;
    this.hunterThirdPerson = false;
    this.hunterFailed = false;
    this.shootCool = 0;
    this.pingCool = 0;
    this.whistleCool = 0;
    this.overlookAccT = 0;
    this.overlookPts = 0;
    this.lastBlend = 0;
    this.maxBlend = 0;
    this.catches = 0;
    this.skinDirty = false;
    this.lastSkinSend = -10;
    this.lastStateSend = -10;
    this.lastBotsSend = -10;
    this.lastPaintUV = null;
    this.lastPaintPart = null;
    this.keys.clear();

    this.cb.onPaintMode?.(false);
    this.cb.onScreenLock?.(false);
    this.cb.onTool?.('brush');
    this.cb.onPose?.('stand');
    this.cb.onPoseWheel?.(false);
    this.cb.onGlow?.(false);
    this.cb.onShadows?.(true);
    this.cb.onSpaceDropper?.(false);
    this.cb.onFinishReset?.(1.0, 0);
    if (this.brushCursor) this.brushCursor.visible = false;

    this.map = buildMap(this.scene, this.mapMeta.id);
    this.map.setBoothOpen(false);
    this.scene.add(this.fxGroup);

    const spots = this.map.hideSpots.slice().sort(() => this.rng() - 0.5);
    let spotIdx = 0;
    let hiderSpawnIdx = 0;

    const localPlayerEntry = cfg.players.find((p) => p.id === this.localId);
    const localIsHunter = this.matchMode !== 'double' && localPlayerEntry?.role === 'hunter';

    for (const entry of cfg.players) {
      const isLocal = entry.id === this.localId;
      const isHunter = this.matchMode !== 'double' && entry.role === 'hunter';
      const bodyType = entry.bodyType || 'standard';
      const avatar = isHunter
        ? createHunterAvatar({ name: entry.name })
        : createChameleonAvatar({ name: entry.name, isLocal, bodyType });
      const sp = isHunter ? this.map.hunterSpawn : this.map.spawns[hiderSpawnIdx++ % this.map.spawns.length];
      avatar.group.position.set(sp.x, 0, sp.z);
      avatar.group.rotation.y = sp.rotY || 0;
      this.scene.add(avatar.group);

      if (!isHunter && avatar.tag && localIsHunter) {
        avatar.tag.visible = false;
      }

      const actor = {
        id: entry.id,
        name: entry.name,
        role: isHunter ? 'hunter' : 'chameleon',
        kind: entry.kind,
        bodyType,
        avatar,
        x: sp.x,
        y: 0,
        vy: 0,
        grounded: true,
        z: sp.z,
        rotY: sp.rotY || 0,
        pose: 'stand',
        caught: false,
        stuck: null, // null | 'wall' | 'ceiling'
        tiltRoll: 0, // -180..180 deg
        tiltPitch: 0, // -90..90 deg
        taunts: 0,
        whistleBonus: 0,
        whistleBoostT: 0,
        overlookPts: 0,
        survivedSec: 0,
        moving: false,
        walkPhase: Math.random() * 6,
        suspicion: new Map(),
        aiSpot: !isHunter && entry.kind === 'bot' ? spots[spotIdx++ % spots.length] : null,
        aiPainted: false,
        aiTarget: null,
        aiWait: 0,
        aiSweepPhase: 0,
        aiLastX: sp.x,
        aiLastZ: sp.z,
        aiStuckT: 0,
        aiAvoidT: 0,
        aiAvoidDir: 1,
        targetX: sp.x,
        targetY: 0,
        targetZ: sp.z,
        targetRotY: sp.rotY || 0,
        blend: 0,
        maxBlend: 0,
        catches: 0,
      };
      this.actors.set(actor.id, actor);
      if (isLocal) {
        this.yaw = isHunter ? sp.rotY || Math.PI * 0.75 : 0;
        this.pitch = isHunter ? 0.05 : 0.25;
        if (isHunter && avatar.body) avatar.body.visible = false;
        if (avatar.tag) avatar.tag.visible = false;
      }
    }

    this.fpShotgun.group.visible = localIsHunter && !this.hunterThirdPerson;
    this.blindfoldOn = localIsHunter && !this.explore;
    this.cb.onBlindfold?.(this.blindfoldOn);
    this.cb.onPhase?.(this.phase, this.getLocal()?.role || 'chameleon', this.isHost, this.isOnline);
    this.emitHud();
    if (this.explore) {
      this.cb.onToast?.('Free Paint mode! F Paint · R Poses · Space (hold) Eyedropper · 3 Trace.');
    } else if (this.matchMode === 'double') {
      this.cb.onToast?.('DOUBLE MODE: Everyone hides first — then EVERYONE hunts!');
    } else if (this.getLocal()?.role === 'chameleon') {
      this.cb.onToast?.('Hide & Paint! F Paint · R Poses · Space into wall/ceiling to cling · Q Clone.');
    } else {
      this.cb.onToast?.('Chameleons are hiding! Blindfold lifts when the timer hits 0.');
    }
  }

  cleanupMatch() {
    this.exitPointerLock();
    for (const a of this.actors.values()) {
      this.scene.remove(a.avatar.group);
      a.avatar.dispose();
    }
    this.actors.clear();
    this.clearAllClones(null, true);
    if (this.map) {
      this.map.dispose();
      this.map = null;
    }
    for (const p of this.particles) this.fxGroup.remove(p.mesh);
    this.particles = [];
    for (const b of this.beams) this.fxGroup.remove(b.mesh);
    this.beams = [];
    for (const s of this.splats) this.fxGroup.remove(s.mesh);
    this.splats = [];
    this.fpShotgun.group.visible = false;
    if (this.brushCursor) this.brushCursor.visible = false;
  }

  leaveMatch() {
    this.paintMode = false;
    this.screenLock = false;
    this.seeThrough = false;
    this.xray = false;
    this.freeCam = false;
    this.poseWheelOpen = false;
    this.camoCheck = false;
    if (this.brushCursor) this.brushCursor.visible = false;
    this.renderer.domElement.style.cursor = '';
    this.blindfoldOn = false;
    this.cb.onCamoCheck?.(false);
    this.cb.onPaintMode?.(false);
    this.cb.onScreenLock?.(false);
    this.cb.onPoseWheel?.(false);
    this.cb.onBlindfold?.(false);
    this.cb.onDanger?.(0);
    this.cleanupMatch();
    this.mode = 'showroom';
    this.paused = false;
  }

  removePlayer(id) {
    const a = this.actors.get(id);
    if (!a) return;
    this.scene.remove(a.avatar.group);
    a.avatar.dispose();
    this.actors.delete(id);
    this.clearAllClones(id, true);
    this.cb.onToast?.(`${a.name} left the match.`);
    this.checkRoundEnd();
  }

  snapUnpaintedBots() {
    for (const a of this.actors.values()) {
      if (a.kind !== 'bot' || a.role !== 'chameleon' || a.caught) continue;
      if (a.aiSpot) {
        a.x = a.aiSpot.x;
        a.z = a.aiSpot.z;
        const ground = this.map
          ? resolveCircleAABB(a.x, a.z, 0.26, this.map.colliders, this.mapMeta.bounds, 2.5)
          : { floorY: 0 };
        a.y = ground.floorY || 0;
        a.rotY = a.aiSpot.rotY || 0;
        a.pose = a.aiSpot.pose || 'stand';
        a.avatar.group.position.set(a.x, a.y, a.z);
        a.avatar.group.rotation.y = a.rotY;
      }
      if (!a.aiPainted) {
        a.aiPainted = true;
        const bg = this.sampleBgBehind(a);
        const q = clamp(this.diff.aiCamo + (this.rng() - 0.5) * 0.14, 0.55, 0.92);
        a.avatar.autoCamoPaint(bg, q);
        const poseObj = POSES.find((p) => p.id === a.pose) || POSES[0];
        a.blend = blendScore({
          bodyRgb: a.avatar.averageRgb(),
          bgRgb: bg.rgb,
          bodyRough: a.avatar.finish.rough,
          bgRough: bg.rough,
          bodyMetal: a.avatar.finish.metal,
          bgMetal: bg.metal,
          speed: 0,
          compactness: poseObj.compactness,
        });
        if (a.blend > (a.maxBlend || 0)) a.maxBlend = a.blend;
        if (this.isOnline && this.isHost) {
          this.cb.onSend?.({
            t: 'bskin',
            id: a.id,
            d: a.avatar.exportSkin(),
            rg: +a.avatar.finish.rough.toFixed(2),
            mt: +a.avatar.finish.metal.toFixed(2),
          });
        }
      }
    }
  }

  skipHidePhase() {
    if (this.mode !== 'match' || this.phase !== 'hide') return;
    if (!this.isHost && this.isOnline) return;
    this.flushLocalSkin();
    this.snapUnpaintedBots();
    if (this.matchMode === 'chicken') {
      this.setPhase('showcase', 5.5);
      if (this.isOnline) this.cb.onSend?.({ t: 'phase', p: 'showcase', tm: 5.5 });
    } else {
      this.setPhase('hunt', this.huntTime);
      if (this.isOnline) this.cb.onSend?.({ t: 'phase', p: 'hunt', tm: this.huntTime });
    }
  }

  getLocal() {
    return this.actors.get(this.localId) || null;
  }

  isHiderFrozen(actor) {
    return (
      !!actor && actor.role === 'chameleon' && !canChameleonEdit(this.phase, this.explore, this.freezeOnHunt)
    );
  }

  setPaused(on) {
    this.paused = !!on;
    if (on) this.exitPointerLock();
  }

  /* ---------- Clones / Decoys (Q place up to 2, X clear all) ---------- */
  placeClone() {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.phase === 'over') return false;
    const mine = this.clones.filter((c) => c.ownerId === me.id && !c.isDoubleBody);
    if (mine.length >= 2) {
      this.cb.onToast?.('Max 2 clones! Press X to clear them.');
      return false;
    }
    const snap = {
      ...me.avatar.cloneSnapshot(),
      tiltRoll: Math.round(me.tiltRoll || 0),
      tiltPitch: Math.round(me.tiltPitch || 0),
      stuck: me.stuck || null,
    };
    const id = `${me.id}_c${++this.cloneSeq}`;
    this.spawnClone({ id, ownerId: me.id, x: me.x, y: me.y || 0, z: me.z, rotY: me.rotY, snap });
    sfx.clone();
    this.cb.onToast?.(`Clone placed (${mine.length + 1}/2)! Earns 0.5× Overlook — if shot, YOU die too!`);
    if (this.isOnline) {
      this.cb.onSend?.({
        t: 'clone',
        id,
        x: +me.x.toFixed(2),
        y: +(me.y || 0).toFixed(2),
        z: +me.z.toFixed(2),
        r: +me.rotY.toFixed(2),
        snap,
      });
    }
    return true;
  }

  spawnClone({ id, ownerId, ownerName = '', x, y, z, rotY, snap, isDoubleBody = false, maxBlend = 0 }) {
    const av = createChameleonAvatar({
      name: ownerName || 'Clone',
      isLocal: false,
      bodyType: snap.bodyType || 'standard',
      isClone: true,
    });
    av.importSkin(snap.skin, snap.rough, snap.metal, snap.glow || null);
    av.group.position.set(x, y, z);
    av.group.rotation.y = rotY;
    av.setPose(snap.pose || 'stand', 2, 0, false);
    if (av.setBodyTilt) {
      const rx = snap.stuck === 'ceiling' ? Math.PI / 2 : ((snap.tiltPitch || 0) * Math.PI) / 180;
      const rz = ((snap.tiltRoll || 0) * Math.PI) / 180;
      av.setBodyTilt(rx, rz, !!snap.stuck, 2);
    }
    this.scene.add(av.group);
    this.clones.push({
      id,
      ownerId,
      ownerName: ownerName || 'Player',
      avatar: av,
      x,
      y,
      z,
      rotY,
      pose: snap.pose || 'stand',
      tiltRoll: snap.tiltRoll || 0,
      tiltPitch: snap.tiltPitch || 0,
      stuck: snap.stuck || null,
      isDoubleBody,
      caught: false,
      caughtBy: null,
      maxBlend: Math.round(maxBlend || 0),
      overlookPts: 0,
    });
  }

  clearAllClones(ownerId = null, silent = false) {
    const me = this.getLocal();
    const targetOwner = ownerId !== null ? ownerId : me?.id;
    let removed = 0;
    for (let i = this.clones.length - 1; i >= 0; i--) {
      const c = this.clones[i];
      const match =
        ownerId === null && silent
          ? true
          : ownerId === null && me
            ? c.ownerId === me.id && !c.isDoubleBody
            : c.ownerId === targetOwner;
      if (match) {
        this.scene.remove(c.avatar.group);
        c.avatar.dispose();
        this.clones.splice(i, 1);
        removed++;
      }
    }
    if (removed && !silent) {
      sfx.click();
      this.cb.onToast?.(`Cleared ${removed} clone${removed > 1 ? 's' : ''}.`);
      if (this.isOnline) this.cb.onSend?.({ t: 'cclr' });
    }
  }

  /* ---------- input & controls ---------- */
  bindInput() {
    const dom = this.renderer.domElement;

    this._onKeyDown = (e) => {
      if (this.mode !== 'match' || this.paused) return;
      const tag = (e.target && e.target.tagName) || '';
      if (
        tag === 'SELECT' ||
        tag === 'TEXTAREA' ||
        (tag === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'color')
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      this.keys.add(k);

      const me = this.getLocal();
      if (!me) return;

      // Universal spectator & Answer Check toggles ([2] Nameplates, [3] X-Ray, [5] Free Camera)
      if (this.phase === 'over' || this.spectating || me.caught) {
        if (k === '2') {
          this.toggleTeammateTags();
          return;
        } else if (k === '3') {
          this.toggleXRayOrTrace();
          return;
        } else if (k === '5' || k === '4') {
          this.toggleFreeCam();
          return;
        }
      }

      if (me.role === 'chameleon' && !me.caught) {
        if (k === '1' && this.phase === 'hunt' && !this.explore) {
          this.triggerWhistle();
        } else if (k === 't' && this.phase === 'hunt' && !this.explore) {
          this.triggerWhistle();
        } else if (k === '3') {
          this.toggleSeeThrough();
        } else if (k === '4' || k === '5') {
          this.toggleFreeCam();
        } else if (k === '2') {
          this.toggleTeammateTags();
        } else if (k === ' ' && this.paintMode) {
          e.preventDefault();
          if (!this.holdingSpaceDropper) {
            this.holdingSpaceDropper = true;
            this.cb.onSpaceDropper?.(true);
            this.updateBrushCursor(this.lastPtr.x, this.lastPtr.y);
          }
        } else if (this.isHiderFrozen(me)) {
          if (['tab', 'e', 'f', 'g', 'r', ' ', 'w', 'a', 's', 'd'].includes(k)) {
            if (k === 'tab' || k === ' ') e.preventDefault();
            this.cb.onToast?.('Frozen! Drag camera to watch or press 1/T to whistle.');
          }
        } else if (k === 'tab' || k === 'e' || k === 'f') {
          e.preventDefault();
          this.togglePaintMode();
        } else if (k === 'r') {
          this.togglePoseWheel();
        } else if (k === 'q') {
          if (this.paintMode) this.setTool(this.tool === 'dropper' ? this.prevPaintTool : 'dropper');
          else this.placeClone();
        } else if (k === 'x' && !this.paintMode) {
          this.clearAllClones();
        } else if (k === 'g') {
          this.toggleWallStick();
        } else if (k === 'v' && this.paintMode) {
          this.toggleShadowsPreview();
        } else if (k === 'c') {
          if (this.paintMode) this.toggleCamoCheck();
          else {
            this.camoCheck = !this.camoCheck;
            this.cb.onToast?.(this.camoCheck ? 'Seeker POV Preview ON (C)' : 'Seeker POV Preview OFF');
          }
        } else if (k === '[') {
          if (this.paintMode) {
            this.setBrushSize(this.brushSize - 4);
            this.cb.onBrushSize?.(this.brushSize);
          } else {
            this.setTilt(clamp((me.tiltRoll || 0) - 15, -180, 180), me.tiltPitch || 0);
          }
        } else if (k === ']') {
          if (this.paintMode) {
            this.setBrushSize(this.brushSize + 4);
            this.cb.onBrushSize?.(this.brushSize);
          } else {
            this.setTilt(clamp((me.tiltRoll || 0) + 15, -180, 180), me.tiltPitch || 0);
          }
        } else if (k === 'shift' && me.stuck) {
          me.stuck = null;
          me.tiltRoll = 0;
          me.tiltPitch = 0;
          this.cb.onTilt?.(me.rotY, 0, 0);
          this.cb.onToast?.('Released from surface.');
        } else if (k === 'control' && !me.stuck) {
          this.setPose(me.pose === 'crouch' ? 'stand' : 'crouch');
        } else if (k === ' ') {
          e.preventDefault();
          if (!me.stuck) this.jumpLocal();
        } else if (
          ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='].includes(k) &&
          this.phase !== 'hunt'
        ) {
          const pose = POSES.find((p) => p.key === k);
          if (pose) this.setPose(pose.id);
        }
      } else if (me.role === 'hunter') {
        if (k === 'c') {
          this.hunterThirdPerson = !this.hunterThirdPerson;
          if (me.avatar.body) me.avatar.body.visible = this.hunterThirdPerson;
          this.fpShotgun.group.visible = !this.hunterThirdPerson;
        } else if (k === 'f' && this.allowScan) {
          this.triggerPing();
        } else if (k === ' ') {
          e.preventDefault();
          this.jumpLocal();
        }
      }
    };

    this._onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      if (k === ' ' && this.holdingSpaceDropper) {
        this.holdingSpaceDropper = false;
        this.cb.onSpaceDropper?.(false);
        if (this.paintMode) {
          this.pickColorAtClient(this.lastPtr.x, this.lastPtr.y);
          this.updateBrushCursor(this.lastPtr.x, this.lastPtr.y);
        }
      }
    };

    this._onPointerDown = (e) => {
      if (this.mode !== 'match' || this.paused) return;
      const me = this.getLocal();
      if (!me) return;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.lastPtrDown = { x: e.clientX, y: e.clientY };

      if (this.paintMode && me.role === 'chameleon' && !me.caught) {
        if (e.button === 1 || (e.button === 0 && e.altKey)) {
          e.preventDefault();
          this.draggingOrbit = true;
        } else if (e.button === 2) {
          e.preventDefault();
          this.resizingBrush = true;
        } else if (e.button === 0) {
          if (this.holdingSpaceDropper || this.tool === 'dropper') {
            this.pickColorAtClient(e.clientX, e.clientY);
          } else if (this.tool === 'fillPart') {
            this.fillPartAtClient(e.clientX, e.clientY);
          } else {
            me.avatar.saveUndo(this.committedFinish.rough, this.committedFinish.metal);
            this.committedFinish = { rough: this.rough, metal: this.metal };
            this.paintingStroke = true;
            this.lastPaintUV = null;
            this.lastPaintPart = null;
            this.paintAtClient(e.clientX, e.clientY);
          }
        }
        return;
      }

      if (me.role === 'chameleon' && !me.caught && e.button === 2) {
        e.preventDefault();
        this.screenLock = !this.screenLock;
        this.cb.onScreenLock?.(this.screenLock);
        this.cb.onToast?.(
          this.screenLock ? 'Screen Lock ON — body frozen, orbit freely!' : 'Screen Lock OFF — free to move.',
        );
        return;
      }

      if (me.role === 'hunter' && this.phase === 'hunt') {
        if (document.pointerLockElement === dom) {
          if (e.button === 0) this.shootShotgun();
          return;
        }
        this.draggingOrbit = true;
        if (e.button === 0) {
          this.hunterDragCandidate = true;
          this.hunterMovedDist = 0;
        }
        return;
      }

      this.draggingOrbit = true;
    };

    this._onPointerMove = (e) => {
      if (this.mode !== 'match' || this.paused) return;
      const domLocked = document.pointerLockElement === dom;
      if (domLocked) {
        const dx = e.movementX || 0;
        const dy = e.movementY || 0;
        this.yaw -= dx * 0.0028 * this.sens;
        this.pitch = clamp(this.pitch - dy * 0.0025 * this.sens, -1.25, 1.25);
        return;
      }
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this.lastPtr = { x: e.clientX, y: e.clientY };

      if (this.resizingBrush && this.paintMode) {
        this.setBrushSize(this.brushSize + dx * 0.25);
        this.cb.onBrushSize?.(Math.round(this.brushSize));
        this.updateBrushCursor(e.clientX, e.clientY);
        return;
      }
      if (this.paintingStroke && this.paintMode) {
        this.paintAtClient(e.clientX, e.clientY);
        this.updateBrushCursor(e.clientX, e.clientY);
        return;
      }
      if (this.paintMode && !this.draggingOrbit) {
        this.updateBrushCursor(e.clientX, e.clientY);
      }
      if (this.draggingOrbit) {
        if (this.hunterDragCandidate) this.hunterMovedDist += Math.hypot(dx, dy);
        this.yaw -= dx * 0.006 * this.sens;
        const me = this.getLocal();
        const minP = me?.role === 'hunter' ? -1.15 : -0.55;
        this.pitch = clamp(
          this.pitch + dy * (me?.role === 'hunter' ? -0.005 : 0.005) * this.sens,
          minP,
          1.25,
        );
      }
    };

    this._onPointerUp = (e) => {
      if (this.hunterDragCandidate && this.hunterMovedDist < 6 && e.button === 0) {
        this.shootShotgun();
      }
      this.hunterDragCandidate = false;
      this.draggingOrbit = false;
      this.resizingBrush = false;
      if (this.paintingStroke) {
        this.paintingStroke = false;
        this.lastPaintUV = null;
        this.lastPaintPart = null;
        this.skinDirty = true;
        this.flushLocalSkin();
      }
    };

    this._onWheel = (e) => {
      if (this.mode !== 'match' || this.paused) return;
      if (this.paintMode) {
        e.preventDefault();
        this.paintZoom = clamp(this.paintZoom + Math.sign(e.deltaY) * 0.45, 1.8, 6.2);
      }
    };

    this._onContext = (e) => {
      if (this.mode === 'match') e.preventDefault();
    };

    addEventListener('keydown', this._onKeyDown);
    addEventListener('keyup', this._onKeyUp);
    dom.addEventListener('pointerdown', this._onPointerDown);
    addEventListener('pointermove', this._onPointerMove);
    addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('wheel', this._onWheel, { passive: false });
    dom.addEventListener('contextmenu', this._onContext);
  }

  updateBrushCursor(cx, cy) {
    if (!this.brushCursor) return;
    const me = this.getLocal();
    if (!this.paintMode || this.camoCheck || !me || me.role !== 'chameleon' || me.caught) {
      this.brushCursor.visible = false;
      return;
    }
    this.raycaster.setFromCamera(this.ndcFromClient(cx, cy), this.camera);
    const isDropper = this.holdingSpaceDropper || this.tool === 'dropper';
    if (isDropper && this.map) {
      const hits = this.raycaster.intersectObjects(this.map.paintables, false);
      if (!hits.length) {
        this.brushCursor.visible = false;
        return;
      }
      const h = hits[0];
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize() : null;
      this.brushCursor.position.copy(h.point);
      if (n) {
        this.brushCursor.position.addScaledVector(n, 0.02);
        this.brushCursor.lookAt(h.point.clone().add(n));
      } else {
        this.brushCursor.lookAt(this.camera.position);
      }
      const sSample = sampleSurfaceAtHit(h);
      this.brushInnerMat.color.set('#22d3ee');
      if (this.brushNibMat) this.brushNibMat.color.set(sSample.hex || '#facc15');
      this.brushCursor.scale.setScalar(0.11);
      this.brushCursor.visible = true;
      return;
    }
    const hits = this.raycaster.intersectObjects(me.avatar.meshes, false);
    if (!hits.length) {
      this.brushCursor.visible = false;
      return;
    }
    const h = hits[0];
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize() : null;
    this.brushCursor.position.copy(h.point);
    if (n) {
      this.brushCursor.position.addScaledVector(n, 0.018);
      this.brushCursor.lookAt(h.point.clone().add(n));
    } else {
      this.brushCursor.lookAt(this.camera.position);
    }
    this.brushInnerMat.color.set(this.tool === 'eraser' ? '#fb7185' : '#ffffff');
    if (this.brushNibMat) this.brushNibMat.color.set(this.brushColor || '#facc15');
    this.brushCursor.scale.setScalar(0.035 + this.brushSize * 0.0042);
    this.brushCursor.visible = true;
  }

  toggleSeeThrough() {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon') return;
    this.seeThrough = !this.seeThrough;
    me.avatar.setSeeThrough(this.seeThrough);
    this.cb.onToast?.(this.seeThrough ? 'See-Through Trace ON (3)' : 'See-Through Trace OFF');
  }

  toggleXRayOrTrace() {
    const me = this.getLocal();
    if (
      this.phase === 'over' ||
      this.spectating ||
      !me ||
      me.caught ||
      (me.role === 'hunter' && this.matchMode !== 'double')
    ) {
      this.xray = !this.xray;
      for (const a of this.actors.values()) {
        if (a.role === 'chameleon' && a.avatar.setXRay) {
          a.avatar.setXRay(this.xray);
        }
      }
      for (const c of this.clones) {
        if (c.avatar.setXRay) c.avatar.setXRay(this.xray);
      }
      this.cb.onToast?.(this.xray ? 'X-Ray Rendering ON (3)' : 'X-Ray Rendering OFF');
      return;
    }
    this.toggleSeeThrough();
  }

  toggleShadowsPreview() {
    this.shadowsPreview = !this.shadowsPreview;
    this.renderer.shadowMap.enabled = this.shadowsPreview;
    const me = this.getLocal();
    if (me && me.avatar.setCastShadow) me.avatar.setCastShadow(this.shadowsPreview);
    this.scene.traverse((o) => {
      if (o.material) o.material.needsUpdate = true;
    });
    this.cb.onShadows?.(this.shadowsPreview);
    this.cb.onToast?.(this.shadowsPreview ? 'Shadows ON (V)' : 'Shadows OFF (V)');
  }

  toggleFreeCam() {
    const me = this.getLocal();
    if (!me) return;
    this.freeCam = !this.freeCam;
    if (this.freeCam) {
      this.freePos.copy(this.camera.position);
      this.cb.onToast?.('Free Camera ON (5) — WASD + Space/Ctrl to fly!');
    } else {
      this.cb.onToast?.('Free Camera OFF');
    }
  }

  toggleTeammateTags() {
    this.nameplatesOn = !this.nameplatesOn;
    const me = this.getLocal();
    for (const a of this.actors.values()) {
      if (a.id !== this.localId && a.avatar.tag) {
        if (me?.role === 'hunter' && this.phase === 'hunt' && a.role === 'chameleon') {
          a.avatar.tag.visible = false;
        } else {
          a.avatar.tag.visible = this.nameplatesOn;
        }
      }
    }
  }

  togglePoseWheel(force) {
    this.poseWheelOpen = force !== undefined ? !!force : !this.poseWheelOpen;
    this.cb.onPoseWheel?.(this.poseWheelOpen);
  }

  jumpLocal() {
    const me = this.getLocal();
    if (!me || me.caught || this.paintMode || this.screenLock || this.freeCam) return;
    if (this.isHiderFrozen(me) || me.stuck) return;
    if (me.role === 'hunter' && this.phase === 'hide') return;
    if (!me.grounded) return;
    me.vy = 8.4;
    me.grounded = false;
    sfx.pose();
  }

  toggleWallStick(autoFromJump = false) {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.isHiderFrozen(me)) return false;
    if (me.stuck && !autoFromJump) {
      me.stuck = null;
      this.cb.onToast?.('Released from surface.');
      sfx.click();
      return false;
    }
    if (!this.map) return false;
    const origin = new V3(me.x, (me.y || 0) + 1.0, me.z);
    const dirs = [
      new V3(-Math.sin(me.rotY), 0, -Math.cos(me.rotY)),
      new V3(Math.sin(me.rotY), 0, Math.cos(me.rotY)),
      new V3(Math.cos(me.rotY), 0, -Math.sin(me.rotY)),
      new V3(-Math.cos(me.rotY), 0, Math.sin(me.rotY)),
    ];
    let best = null;
    for (const d of dirs) {
      this.raycaster.set(origin, d);
      const hits = this.raycaster.intersectObjects(this.map.paintables, false);
      if (hits.length && hits[0].distance < (autoFromJump ? 0.65 : 0.95)) {
        const ny = Math.abs(hits[0].face?.normal?.y || 0);
        if (ny < 0.4 && (!best || hits[0].distance < best.distance)) best = hits[0];
      }
    }
    if (!best) {
      if (!autoFromJump) this.cb.onToast?.('Move right next to a wall/pillar to cling (G).');
      return false;
    }
    const worldNormal = best.face
      ? best.face.normal.clone().transformDirection(best.object.matrixWorld).setY(0).normalize()
      : null;
    if (worldNormal) {
      me.x = best.point.x + worldNormal.x * 0.14;
      me.z = best.point.z + worldNormal.z * 0.14;
      me.rotY = Math.atan2(worldNormal.x, worldNormal.z);
    }
    me.stuck = 'wall';
    me.vy = 0;
    me.grounded = true;
    sfx.pose();
    if (!autoFromJump) {
      this.cb.onToast?.('Clinging flush! Space climbs to ceiling · [ ] tilts angle · Shift releases.');
    }
    return true;
  }

  triggerWhistle() {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.phase !== 'hunt' || this.explore) return false;
    if (this.whistleCool > 0) return false;
    this.whistleCool = 10;
    me.taunts = (me.taunts || 0) + 1;
    me.whistleBoostT = 6;
    let nearHunter = false;
    for (const a of this.actors.values()) {
      if (a.role === 'hunter' && Math.hypot(a.x - me.x, a.z - me.z) <= 14) nearHunter = true;
    }
    const bonus = nearHunter ? 250 : 50;
    me.whistleBonus = (me.whistleBonus || 0) + bonus;
    me.overlookPts = (me.overlookPts || 0) + bonus;
    this.overlookPts = me.overlookPts;
    sfx.whistle();
    this.cb.onOverlook?.(bonus, this.overlookPts, nearHunter ? 'DARE WHISTLE' : 'WHISTLE');
    this.cb.onToast?.(`Chameleon Whistle! +${bonus} pts (6s ×1.5 Overlook boost!)`);
    if (this.isOnline) {
      this.cb.onSend?.({ t: 'whistle', x: +me.x.toFixed(1), z: +me.z.toFixed(1) });
    }
    return true;
  }

  tryPointerLock() {
    const dom = this.renderer.domElement;
    if (!dom.requestPointerLock) return;
    try {
      const p = dom.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch {}
  }

  exitPointerLock() {
    try {
      if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    } catch {}
  }

  togglePaintMode(force) {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught) return false;
    const next = force !== undefined ? !!force : !this.paintMode;
    if (next && this.isHiderFrozen(me)) return false;
    this.paintMode = next;
    this.camoCheck = false;
    this.freeCam = false;
    this.renderer.domElement.style.cursor = this.paintMode ? 'crosshair' : '';
    this.exitPointerLock();
    this.cb.onCamoCheck?.(false);
    this.cb.onPaintMode?.(this.paintMode);
    if (this.paintMode) {
      // Auto-flip camera outward if player is facing straight into a wall!
      let targetYaw = me.rotY + 0.35;
      if (this.map) {
        const fx = Math.sin(targetYaw);
        const fz = Math.cos(targetYaw);
        this.tmpV.set(me.x, (me.y || 0) + 1.15, me.z);
        this.tmpV2.set(fx, 0, fz).normalize();
        this.raycaster.set(this.tmpV, this.tmpV2);
        const hits = this.raycaster.intersectObjects(this.map.paintables, false);
        if (hits.length && hits[0].distance < 1.5) targetYaw += Math.PI;
      }
      this.yaw = targetYaw;
      this.pitch = 0.04;
      this.updateBrushCursor(this.lastPtr.x, this.lastPtr.y);
    } else {
      if (this.brushCursor) this.brushCursor.visible = false;
      this.holdingSpaceDropper = false;
      this.cb.onSpaceDropper?.(false);
      if (this.skinDirty) this.flushLocalSkin();
    }
    return this.paintMode;
  }

  toggleCamoCheck(force) {
    if (!this.paintMode) return false;
    this.camoCheck = force !== undefined ? !!force : !this.camoCheck;
    this.cb.onCamoCheck?.(this.camoCheck);
    return this.camoCheck;
  }

  setTool(tool) {
    if (tool === 'brush' || tool === 'spray' || tool === 'eraser') this.prevPaintTool = tool;
    this.tool = tool;
    this.cb.onTool?.(tool);
  }

  setGlowPaint(on) {
    this.glowPaint = !!on;
    this.cb.onGlow?.(this.glowPaint);
  }

  setBrushColor(hex) {
    this.brushColor = hex;
  }

  setBrushSize(size) {
    this.brushSize = clamp(size, 4, 48);
    if (this.paintMode) this.updateBrushCursor(this.lastPtr.x, this.lastPtr.y);
  }

  setBrushOpacity(op) {
    this.brushOpacity = clamp(op, 0.15, 1);
  }

  setBrushPattern(pat) {
    this.brushPattern = pat;
  }

  setFinish(rough, metal) {
    this.rough = clamp(rough, 0.05, 1);
    this.metal = clamp(metal, 0, 1);
    const me = this.getLocal();
    if (me && me.role === 'chameleon') {
      me.avatar.setFinish(this.rough, this.metal);
      this.skinDirty = true;
    }
  }

  fillAll() {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.isHiderFrozen(me)) return;
    me.avatar.fillAll({
      color: this.brushColor,
      pattern: this.brushPattern,
      opacity: this.brushOpacity,
      glow: this.glowPaint,
      undoFinish: this.committedFinish,
    });
    this.committedFinish = { rough: this.rough, metal: this.metal };
    this.skinDirty = true;
    this.flushLocalSkin();
    sfx.brush();
  }

  undoPaint() {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.isHiderFrozen(me)) return;
    const restored = me.avatar.undo();
    if (restored) {
      this.rough = restored.rough;
      this.metal = restored.metal;
      this.committedFinish = { rough: restored.rough, metal: restored.metal };
      this.skinDirty = true;
      this.flushLocalSkin();
      this.cb.onFinishReset?.(this.rough, this.metal, false);
      sfx.click();
    }
  }

  resetWhite() {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.isHiderFrozen(me)) return;
    me.avatar.resetWhite(this.committedFinish);
    this.rough = 1.0;
    this.metal = 0;
    this.committedFinish = { rough: 1.0, metal: 0.0 };
    this.skinDirty = true;
    this.flushLocalSkin();
    sfx.click();
    this.cb.onFinishReset?.(1.0, 0, true);
  }

  setPose(poseId) {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.isHiderFrozen(me)) return;
    me.pose = poseId;
    sfx.pose();
    this.cb.onPose?.(poseId);
  }

  setTilt(rollDeg = 0, pitchDeg = 0) {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.isHiderFrozen(me)) return;
    me.tiltRoll = clamp(rollDeg, -180, 180);
    me.tiltPitch = clamp(pitchDeg, -90, 90);
    this.cb.onTilt?.(me.rotY, me.tiltRoll, me.tiltPitch);
  }

  setYawDeg(deg) {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.isHiderFrozen(me)) return;
    me.rotY = ((Number(deg) || 0) * Math.PI) / 180;
    this.cb.onTilt?.(me.rotY, me.tiltRoll || 0, me.tiltPitch || 0);
  }

  rotateLocal(rad) {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught || this.isHiderFrozen(me)) return;
    me.rotY += rad;
    this.cb.onTilt?.(me.rotY, me.tiltRoll || 0, me.tiltPitch || 0);
  }

  ndcFromClient(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return {
      x: ((cx - r.left) / r.width) * 2 - 1,
      y: -((cy - r.top) / r.height) * 2 + 1,
    };
  }

  paintAtClient(cx, cy) {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon') return;
    this.raycaster.setFromCamera(this.ndcFromClient(cx, cy), this.camera);
    const hits = this.raycaster.intersectObjects(me.avatar.meshes, false);
    if (!hits.length) {
      this.lastPaintUV = null;
      this.lastPaintPart = null;
      return;
    }
    const hit = hits[0];
    const partId = hit.object.userData.partId;
    const baseOpts = {
      color: this.brushColor,
      size: clamp(this.brushSize * 1.15, 6, 42),
      pattern: this.brushPattern,
      opacity: this.brushOpacity,
      spray: this.tool === 'spray',
      erase: this.tool === 'eraser',
      glow: this.glowPaint,
      partId,
    };
    if (this.lastPaintUV && this.lastPaintPart === partId) {
      me.avatar.paintStrokeUV(this.lastPaintUV, hit.uv, baseOpts);
    } else {
      me.avatar.paintAtUV(hit.uv, baseOpts);
    }
    // True screen-space 9-point disk stencil so vertical wall stripes project smoothly across head/torso/limbs!
    if (this.brushSize >= 8) {
      const rPx = clamp(this.brushSize * 0.72, 4, 34);
      const diag = rPx * 0.65;
      const stencil = [
        [rPx * 0.55, 0],
        [-rPx * 0.55, 0],
        [0, rPx * 0.55],
        [0, -rPx * 0.55],
        [diag, diag],
        [-diag, diag],
        [diag, -diag],
        [-diag, -diag],
      ];
      const dabSize = clamp(this.brushSize * 0.85, 5, 36);
      for (const [ox, oy] of stencil) {
        this.raycaster.setFromCamera(this.ndcFromClient(cx + ox, cy + oy), this.camera);
        const sHits = this.raycaster.intersectObjects(me.avatar.meshes, false);
        if (!sHits.length) continue;
        const sp = sHits[0].object.userData.partId;
        me.avatar.paintAtUV(sHits[0].uv, {
          ...baseOpts,
          size: dabSize,
          partId: sp,
        });
      }
    }
    this.lastPaintUV = hit.uv ? hit.uv.clone() : null;
    this.lastPaintPart = partId;
    this.skinDirty = true;
    sfx.brush();
  }

  fillPartAtClient(cx, cy) {
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon') return;
    this.raycaster.setFromCamera(this.ndcFromClient(cx, cy), this.camera);
    const hits = this.raycaster.intersectObjects(me.avatar.meshes, false);
    if (!hits.length) return;
    const partId = hits[0].object.userData.partId;
    if (partId) {
      me.avatar.fillPart(partId, {
        color: this.brushColor,
        pattern: this.brushPattern,
        opacity: this.brushOpacity,
        glow: this.glowPaint,
        undoFinish: this.committedFinish,
      });
      this.committedFinish = { rough: this.rough, metal: this.metal };
      this.skinDirty = true;
      this.flushLocalSkin();
      sfx.brush();
    }
  }

  pickColorAtClient(cx, cy) {
    if (!this.map) return;
    this.raycaster.setFromCamera(this.ndcFromClient(cx, cy), this.camera);
    const hits = this.raycaster.intersectObjects(this.map.paintables, false);
    if (!hits.length) return;
    const sample = sampleSurfaceAtHit(hits[0]);
    this.brushColor = sample.hex;
    this.rough = sample.rough;
    this.metal = sample.metal;
    const me = this.getLocal();
    if (me && me.role === 'chameleon') {
      me.avatar.setFinish(this.rough, this.metal);
      this.skinDirty = true;
    }
    sfx.pick();
    this.cb.onPickColor?.(sample);
    const nextTool = this.prevPaintTool || 'brush';
    this.tool = nextTool;
    this.cb.onTool?.(nextTool);
    this.cb.onToast?.(
      `Picked ${sample.hex.toUpperCase()} (${sample.metal > 0.4 ? 'Metal' : sample.rough < 0.35 ? 'Glossy' : 'Matte'})`,
    );
  }

  flushLocalSkin() {
    if (!this.isOnline) return;
    const me = this.getLocal();
    if (!me || me.role !== 'chameleon' || me.caught) return;
    this.skinDirty = false;
    this.lastSkinSend = this.elapsed;
    this.cb.onSend?.({
      t: 'skin',
      d: me.avatar.exportSkin(),
      g: me.avatar.exportGlow(),
      rg: +this.rough.toFixed(2),
      mt: +this.metal.toFixed(2),
    });
  }

  /* ---------- Hunter Paint Shotgun ---------- */
  shootShotgun() {
    const me = this.getLocal();
    if (!me || me.role !== 'hunter' || this.phase !== 'hunt' || this.shootCool > 0) return;
    if (!this.ammoUnlimited && this.ammo <= 0) return;
    this.shootCool = 0.72;
    this.recoilT = 0.22;
    sfx.shotgun();

    const origin = this.camera.position.clone();
    const fwd = new V3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const muzzle = origin
      .clone()
      .addScaledVector(fwd, 0.55)
      .add(new V3(0, -0.18, 0));

    // Build target mesh list: alive Chameleons + all Clones (except own Double body)
    const targets = [];
    for (const a of this.actors.values()) {
      if (a.role === 'chameleon' && !a.caught) targets.push(...a.avatar.meshes);
    }
    for (const c of this.clones) {
      if (c.caught) continue;
      if (c.isDoubleBody && c.ownerId === me.id) continue;
      targets.push(...c.avatar.meshes);
    }

    // 7-pellet spread cone (authentic close-mid range Paint Shotgun!)
    const offsets = [
      [0, 0],
      [0.025, 0],
      [-0.025, 0],
      [0, 0.025],
      [0, -0.025],
      [0.018, 0.018],
      [-0.018, -0.018],
    ];
    let hitVictim = null;
    let hitClone = null;
    let hitPoint = null;
    const pelletMaxDist = 18;

    for (const [ox, oy] of offsets) {
      this.raycaster.setFromCamera({ x: ox, y: oy }, this.camera);
      const mapHits = this.map ? this.raycaster.intersectObjects(this.map.paintables, false) : [];
      const mapDist = mapHits.length ? Math.min(pelletMaxDist, mapHits[0].distance) : pelletMaxDist;
      const charHits = this.raycaster.intersectObjects(targets, false);

      if (charHits.length && charHits[0].distance < mapDist + 0.25) {
        const ownerGroup = charHits[0].object.userData.owner;
        if (charHits[0].object.userData.isClone) {
          const cloneObj = this.clones.find((c) => c.avatar.group === ownerGroup);
          if (cloneObj) {
            hitClone = cloneObj;
            hitPoint = charHits[0].point;
            break;
          }
        } else {
          const victim = [...this.actors.values()].find((a) => a.avatar.group === ownerGroup);
          if (victim && !victim.caught) {
            hitVictim = victim;
            hitPoint = charHits[0].point;
            break;
          }
        }
      } else if (mapHits.length && mapHits[0].distance <= pelletMaxDist) {
        if (ox === 0 || oy === 0) {
          this.spawnSplat(mapHits[0].point, mapHits[0].face?.normal, '#ff4f79');
        }
      }
    }

    const endBeam = hitPoint || origin.clone().addScaledVector(fwd, pelletMaxDist);
    const beamCol = hitVictim || hitClone ? '#22d3ee' : '#ff4f79';
    this.spawnBeam(muzzle, endBeam, beamCol);
    if (this.isOnline) {
      this.cb.onSend?.({
        t: 'beam',
        sx: +muzzle.x.toFixed(2),
        sy: +muzzle.y.toFixed(2),
        sz: +muzzle.z.toFixed(2),
        ex: +endBeam.x.toFixed(2),
        ey: +endBeam.y.toFixed(2),
        ez: +endBeam.z.toFixed(2),
        col: beamCol,
      });
    }

    if (hitClone) {
      // Official twist: shooting ANY clone eliminates the owner too (+1 shell)!
      const next = resolveShotAmmo({
        ammo: this.ammo,
        maxAmmo: this.ammoLimit,
        unlimited: this.ammoUnlimited,
        hit: true,
      });
      this.ammo = next.ammo;
      this.spawnBurst(hitPoint, 26);
      sfx.ko();
      if (hitClone.isDoubleBody) {
        me.catches++;
        this.catches++;
        hitClone.caught = true;
        hitClone.caughtBy = me.name;
        hitClone.avatar.group.visible = false;
        this.cb.onKillFeed?.(`${me.name} found ${hitClone.ownerName}'s disguise!`);
        this.cb.onToast?.(`Found ${hitClone.ownerName}'s disguise! (+1 shell)`);
        if (this.clones.filter((c) => c.isDoubleBody && !c.caught).length <= 1) this.checkRoundEnd();
      } else {
        const owner = this.actors.get(hitClone.ownerId);
        this.clearAllClones(hitClone.ownerId, true);
        if (owner && !owner.caught) {
          this.cb.onToast?.(`BOOM! Clone shot — ${owner.name} eliminated too!`);
          this.catchActor(owner, me, false);
        }
      }
      return;
    }

    if (hitVictim) {
      const next = resolveShotAmmo({
        ammo: this.ammo,
        maxAmmo: this.ammoLimit,
        unlimited: this.ammoUnlimited,
        hit: true,
      });
      this.ammo = next.ammo;
      this.catchActor(hitVictim, me, false);
      return;
    }

    // Check if shot was fired near a moving/fleeing Hider -> official 0 ammo cost rule!
    let targetMoving = false;
    for (const a of this.actors.values()) {
      if (a.role !== 'chameleon' || a.caught || !a.moving) continue;
      const toH = new V3(a.x - origin.x, (a.y || 0) + 1.0 - origin.y, a.z - origin.z);
      const dist = toH.length();
      if (dist <= 18 && toH.normalize().dot(fwd) > 0.9) {
        targetMoving = true;
        break;
      }
    }

    const res = resolveShotAmmo({
      ammo: this.ammo,
      maxAmmo: this.ammoLimit,
      unlimited: this.ammoUnlimited,
      hit: false,
      targetMoving,
    });
    this.ammo = res.ammo;
    sfx.miss();
    if (targetMoving) {
      this.cb.onToast?.('Missed a fleeing Chameleon — 0 ammo spent!');
    } else if (!this.ammoUnlimited && this.ammo === 0) {
      this.hunterFailed = true;
      this.cb.onBanner?.('Hunter Out of Ammo!', 'Chameleons win the round!');
      this.cb.onToast?.('Out of shotgun ammo! Chameleons win!');
      if (this.isOnline) this.cb.onSend?.({ t: 'hfail' });
      this.checkRoundEnd();
    } else if (!this.ammoUnlimited) {
      this.cb.onToast?.(`Missed! ${this.ammo}/${this.ammoLimit} shells left.`);
    }
  }

  triggerPing() {
    if (!this.allowScan) return;
    const me = this.getLocal();
    if (!me || me.role !== 'hunter' || this.phase !== 'hunt' || this.pingCool > 0) return;
    this.pingCool = 30;
    let nearest = Infinity;
    for (const a of this.actors.values()) {
      if (a.role === 'chameleon' && !a.caught) {
        const d = Math.hypot(a.x - me.x, a.z - me.z);
        if (d < nearest) nearest = d;
      }
    }
    if (!isFinite(nearest)) return;
    sfx.ping(clamp(1 - nearest / 28, 0, 1));
    this.cb.onToast?.(
      `Pulse Scan: ${nearest < 6 ? 'Very Close!' : nearest < 12 ? 'Nearby' : nearest < 20 ? 'Cool' : 'Far away'}`,
    );
  }

  catchActor(victim, hunter, fromNet = false) {
    if (!victim || victim.caught) return;
    victim.caught = true;
    this.clearAllClones(victim.id, true);
    if (hunter) {
      hunter.catches++;
      if (hunter.id === this.localId) this.catches++;
    }
    this.spawnBurst(new V3(victim.x, (victim.y || 0) + 1.1, victim.z), 30);
    sfx.ko();

    if (this.matchMode === 'infection') {
      // Official Infection Mode (`増え鬼`): caught Hider immediately becomes a Hunter!
      const newAvatar = createHunterAvatar({ name: victim.name });
      this.scene.remove(victim.avatar.group);
      victim.avatar.dispose();
      victim.avatar = newAvatar;
      victim.role = 'hunter';
      victim.caught = false;
      victim.avatar.group.position.set(victim.x, 0, victim.z);
      this.scene.add(newAvatar.group);
      this.cb.onToast?.(`${victim.name} was INFECTED — now a Hunter!`);
      if (victim.id === this.localId) {
        this.paintMode = false;
        this.ammo = this.ammoUnlimited ? 99 : this.ammoLimit;
        this.fpShotgun.group.visible = !this.hunterThirdPerson;
        if (victim.avatar.body) victim.avatar.body.visible = this.hunterThirdPerson;
        this.cb.onPaintMode?.(false);
        this.cb.onPhase?.(this.phase, 'hunter', this.isHost, this.isOnline);
      }
    } else {
      victim.avatar.group.visible = false;
      const byName = hunter ? hunter.name : 'Hunter';
      this.cb.onKillFeed?.(`${byName} found ${victim.name}`);
      this.cb.onToast?.(`${victim.name} was caught by ${byName}!`);
      if (victim.id === this.localId) {
        this.cb.onBanner?.("You've Been Found!", `Caught by ${byName}`);
        this.paintMode = false;
        this.spectating = true;
        this.specPos.set(victim.x, 3.8, victim.z + 3.5);
        this.cb.onPaintMode?.(false);
      }
    }

    if (this.isOnline && !fromNet && (hunter?.kind === 'local' || (hunter?.kind === 'bot' && this.isHost))) {
      this.cb.onSend?.({ t: 'catch', target: victim.id, by: hunter?.id || null });
    }
    this.checkRoundEnd();
  }

  /* ---------- FX ---------- */
  spawnBeam(start, end, color) {
    const dist = Math.max(0.1, start.distanceTo(end));
    const geo = new THREE.CylinderGeometry(0.04, 0.04, dist, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.fxGroup.add(mesh);
    this.beams.push({ mesh, life: 0.22 });
  }

  spawnSplat(point, normal, color) {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.82, side: THREE.DoubleSide }),
    );
    mesh.position.copy(point);
    if (normal) {
      mesh.position.addScaledVector(normal, 0.03);
      mesh.lookAt(point.clone().add(normal));
    }
    this.fxGroup.add(mesh);
    this.splats.push({ mesh, life: 8 });
  }

  spawnBurst(pos, count = 24) {
    const cols = ['#ff4f79', '#facc15', '#22d3ee', '#a855f7', '#22c55e'];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.16, 0.16),
        new THREE.MeshBasicMaterial({ color: cols[i % cols.length] }),
      );
      m.position.copy(pos);
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 9,
        vy: 3 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 9,
        life: 0.9 + Math.random() * 0.6,
      });
    }
  }

  /* ---------- networking ---------- */
  applyNetMsg(from, m) {
    if (this.mode !== 'match') return;
    const a = this.actors.get(from);
    if (m.t === 'st' && a && a.kind === 'remote') {
      a.targetX = m.x;
      a.targetY = typeof m.y === 'number' ? m.y : 0;
      a.targetZ = m.z;
      a.targetRotY = m.r;
      a.pose = m.p || 'stand';
      a.moving = !!m.mv;
      if (typeof m.tr === 'number') a.tiltRoll = m.tr;
      if (typeof m.tp === 'number') a.tiltPitch = m.tp;
      if (m.st !== undefined) a.stuck = m.st || null;
      if (typeof m.mb === 'number' && m.mb > (a.maxBlend || 0)) a.maxBlend = m.mb;
      if (typeof m.ov === 'number' && m.ov > (a.overlookPts || 0)) a.overlookPts = m.ov;
    } else if (m.t === 'skin' && a && a.role === 'chameleon' && a.avatar.importSkin) {
      a.avatar.importSkin(m.d, m.rg, m.mt, m.g || null);
    } else if (m.t === 'bskin' && !this.isHost) {
      const bot = this.actors.get(m.id);
      if (bot && bot.role === 'chameleon' && bot.avatar.importSkin) {
        bot.avatar.importSkin(m.d, m.rg, m.mt, m.g || null);
      }
    } else if (m.t === 'clone' && a) {
      this.spawnClone({ id: m.id, ownerId: from, x: m.x, y: m.y, z: m.z, rotY: m.r, snap: m.snap });
    } else if (m.t === 'cclr' && a) {
      this.clearAllClones(from, true);
    } else if (m.t === 'bots' && !this.isHost && Array.isArray(m.l)) {
      for (const [id, x, y, z, r, pose, mv, caught, mb] of m.l) {
        const bot = this.actors.get(id);
        if (!bot || bot.kind !== 'bot') continue;
        bot.targetX = x;
        bot.targetY = y;
        bot.targetZ = z;
        bot.targetRotY = r;
        bot.pose = pose || 'stand';
        bot.moving = !!mv;
        if (typeof mb === 'number' && mb > (bot.maxBlend || 0)) bot.maxBlend = mb;
        if (caught && !bot.caught) this.catchActor(bot, null, true);
      }
    } else if (m.t === 'beam') {
      this.spawnBeam(new V3(m.sx, m.sy, m.sz), new V3(m.ex, m.ey, m.ez), m.col || '#ff4f79');
      sfx.shotgun();
    } else if (m.t === 'catch') {
      const victim = this.actors.get(m.target);
      const hunter = m.by ? this.actors.get(m.by) : null;
      if (victim && !victim.caught) this.catchActor(victim, hunter, true);
    } else if (m.t === 'phase' && !this.isHost) {
      this.setPhase(m.p, m.tm);
    } else if (m.t === 'whistle') {
      sfx.whistle();
      const me = this.getLocal();
      if (me && me.role === 'hunter') this.cb.onToast?.('You heard a Chameleon whistle nearby!');
    } else if (m.t === 'hfail') {
      this.hunterFailed = true;
      this.checkRoundEnd();
    }
  }

  setPhase(next, timerVal) {
    this.phase = next;
    this.phaseTimer = timerVal;
    this.lastCountSec = -1;

    if (next === 'showcase') {
      // Reverse Chicken Race: show Hunters the finished painted avatars before the hunt!
      this.cb.onToast?.('REVERSE CHICKEN: Memorize their painted disguises!');
      if (this.paintMode) this.togglePaintMode(false);
      this.revealList = [...this.actors.values()].filter((a) => a.role === 'chameleon');
      this.revealIdx = 0;
      this.revealOrbit = 0;
    }

    if (next === 'hunt') {
      if (this.map) this.map.setBoothOpen(true);
      this.blindfoldOn = false;
      this.cb.onBlindfold?.(false);
      this.poseWheelOpen = false;
      this.cb.onPoseWheel?.(false);
      if (this.paintMode) this.togglePaintMode(false);
      sfx.horn();
      const meStart = this.getLocal();
      this.cb.onBanner?.(
        this.matchMode === 'double' ? 'Double Hunt!' : 'Search Start!',
        this.matchMode === 'double'
          ? 'Find everyone else’s hidden disguises!'
          : meStart?.role === 'hunter'
            ? 'Scan every prop, wall & ceiling — watch your ammo!'
            : 'Stay unseen & earn Overlook points!',
      );

      if (this.matchMode === 'double') {
        // Ensure every bot finished painting before freezing decoys!
        this.snapUnpaintedBots();
        const all = [...this.actors.values()];
        const ringR = 2.4;
        all.forEach((a, idx) => {
          const snap = a.avatar.cloneSnapshot();
          this.spawnClone({
            id: `${a.id}_dbl`,
            ownerId: a.id,
            ownerName: a.name,
            x: a.x,
            y: a.y || 0,
            z: a.z,
            rotY: a.rotY,
            snap,
            isDoubleBody: true,
            maxBlend: Math.round(a.maxBlend || a.blend || 80),
          });
          a.doubleBlend = Math.round(a.maxBlend || a.blend || 80);
          a.pose = 'stand';
          const hunterAv = createHunterAvatar({ name: a.name });
          this.scene.remove(a.avatar.group);
          a.avatar.dispose();
          a.avatar = hunterAv;
          a.role = 'hunter';
          const ang = (idx / Math.max(1, all.length)) * Math.PI * 2;
          const sx = this.map.hunterSpawn.x + Math.cos(ang) * ringR;
          const sz = this.map.hunterSpawn.z + Math.sin(ang) * ringR;
          const res = resolveCircleAABB(sx, sz, 0.3, this.map.colliders, this.mapMeta.bounds, 0);
          a.x = res.x;
          a.z = res.z;
          a.y = 0;
          a.avatar.group.position.set(a.x, 0, a.z);
          this.scene.add(hunterAv.group);
        });
        const me = this.getLocal();
        if (me) {
          this.ammo = this.ammoUnlimited ? 99 : this.ammoLimit;
          if (me.avatar.body) me.avatar.body.visible = this.hunterThirdPerson;
          this.fpShotgun.group.visible = !this.hunterThirdPerson;
        }
        this.cb.onToast?.('DOUBLE HUNT! Everyone is a Hunter — find the hidden disguises!');
      } else {
        const me = this.getLocal();
        if (me && me.role === 'hunter') {
          this.fpShotgun.group.visible = !this.hunterThirdPerson;
          this.cb.onToast?.('GO HUNT! Shotguns hot — 0 ammo = Hiders win!');
        } else {
          this.cb.onToast?.('HUNT STARTED! Right-Click locks your body, 1 whistles, or run!');
          this.flushLocalSkin();
        }
      }

      const meNow = this.getLocal();
      for (const a of this.actors.values()) {
        if (a.role === 'chameleon' && a.avatar.tag) {
          a.avatar.tag.visible = meNow?.role !== 'hunter' && a.id !== this.localId;
        }
      }
    }
    this.cb.onPhase?.(this.phase, this.getLocal()?.role || 'chameleon', this.isHost, this.isOnline);
  }

  nextReveal() {
    if (!this.revealList.length) return;
    this.revealIdx = (this.revealIdx + 1) % this.revealList.length;
    this.revealOrbit = 0;
    const cur = this.revealList[this.revealIdx];
    this.cb.onRevealFocus?.({
      index: this.revealIdx,
      count: this.revealList.length,
      name: cur.name,
      blend: Math.round(cur.maxBlend || 0),
      overlook: Math.round(cur.overlookPts || 0),
      caught: cur.caught,
    });
  }

  prevReveal() {
    if (!this.revealList.length) return;
    this.revealIdx = (this.revealIdx - 1 + this.revealList.length) % this.revealList.length;
    this.revealOrbit = 0;
    const cur = this.revealList[this.revealIdx];
    this.cb.onRevealFocus?.({
      index: this.revealIdx,
      count: this.revealList.length,
      name: cur.name,
      blend: Math.round(cur.maxBlend || 0),
      overlook: Math.round(cur.overlookPts || 0),
      caught: cur.caught,
    });
  }

  checkRoundEnd() {
    if (this.phase === 'over' || this.explore) return;
    const hiders = [...this.actors.values()].filter((a) => a.role === 'chameleon');
    const dblDecoys = this.clones.filter((c) => c.isDoubleBody);
    const aliveCount =
      this.matchMode === 'double'
        ? dblDecoys.filter((c) => !c.caught).length
        : hiders.filter((a) => !a.caught).length;

    const outcome =
      this.phase === 'hunt'
        ? evaluateRoundOutcome({
            mode: this.matchMode,
            aliveCount,
            timeLeft: this.phaseTimer,
            hunterAmmo: this.hunterFailed ? 0 : this.ammo,
            ammoLimited: !this.ammoUnlimited,
          })
        : { over: false, winner: null, reason: '' };

    if (outcome.over) {
      this.phase = 'over';
      this.exitPointerLock();
      this.paintMode = false;
      this.screenLock = false;
      this.seeThrough = false;
      this.freeCam = false;
      this.blindfoldOn = false;
      this.poseWheelOpen = false;
      this.fpShotgun.group.visible = false;
      this.cb.onPaintMode?.(false);
      this.cb.onScreenLock?.(false);
      this.cb.onPoseWheel?.(false);
      this.cb.onBlindfold?.(false);

      if (this.matchMode === 'double') {
        for (const c of dblDecoys) {
          c.avatar.setSeeThrough?.(false);
          c.avatar.group.visible = true;
          c.avatar.setRevealGlow?.(c.caught ? 'caught' : 'survived');
        }
        this.revealList = dblDecoys
          .slice()
          .sort((a, b) => (a.caught === b.caught ? (b.maxBlend || 0) - (a.maxBlend || 0) : a.caught ? 1 : -1))
          .map((c) => ({
            name: `${c.ownerName} (Decoy)`,
            x: c.x,
            y: c.y || 0,
            z: c.z,
            maxBlend: c.maxBlend || 0,
            overlookPts: c.overlookPts || 0,
            caught: !!c.caught,
          }));
        this.revealIdx = 0;
        this.revealOrbit = 0;
        const ranked = [...this.actors.values()].sort(
          (a, b) => (b.catches || 0) - (a.catches || 0) || (b.doubleBlend || 0) - (a.doubleBlend || 0),
        );
        const top = ranked[0];
        const me = this.getLocal();
        const topBlend = dblDecoys.reduce((m, c) => Math.max(m, Math.round(c.maxBlend || 0)), 0);
        const stats = scoreRound({
          role: 'hunter',
          catches: this.catches,
          timeLeft: Math.max(0, this.phaseTimer),
          totalHiders: Math.max(1, dblDecoys.length),
          hunterFailed: this.hunterFailed,
        });
        recordRound({
          won: !!(me && top && me.id === top.id),
          catches: this.catches,
          escaped: false,
          maxBlend: me?.doubleBlend || this.maxBlend,
        });
        sfx.win();
        this.cb.onRoundOver?.({
          winner: 'double',
          topName: top ? top.name : 'Draw',
          reason: 'Double Hunt Complete!',
          won: !!(me && top && me.id === top.id),
          role: 'hunter',
          aliveCount,
          totalHiders: dblDecoys.length,
          timeLeft: Math.max(0, this.phaseTimer),
          maxBlend: topBlend,
          overlookPts: Math.round(me?.overlookPts || 0),
          catches: this.catches,
          points: stats.points,
          rank: stats.rank,
          reveal: this.revealList.length
            ? {
                index: 0,
                count: this.revealList.length,
                name: this.revealList[0].name,
                blend: this.revealList[0].maxBlend,
                overlook: this.revealList[0].overlookPts,
                caught: this.revealList[0].caught,
              }
            : null,
          rows: ranked.map((a) => {
            const d = dblDecoys.find((c) => c.ownerId === a.id);
            return {
              name: a.name,
              role: 'double',
              caught: !!d?.caught,
              overlook: Math.round(d?.overlookPts || 0),
              blend: Math.round(d?.maxBlend || a.doubleBlend || 0),
              catches: a.catches || 0,
            };
          }),
        });
        return;
      }

      // Official Answer Time (`答え合わせ`): Survivors glow RED, Caught glow BLUE!
      for (const h of hiders) {
        h.avatar.setSeeThrough?.(false);
        h.avatar.group.visible = true;
        if (h.avatar.tag) h.avatar.tag.visible = true;
        h.avatar.setRevealGlow?.(h.caught ? 'caught' : 'survived');
      }
      this.revealList = hiders
        .slice()
        .sort((a, b) =>
          a.caught === b.caught ? (b.overlookPts || 0) - (a.overlookPts || 0) : a.caught ? 1 : -1,
        );
      this.revealIdx = 0;
      this.revealOrbit = 0;
      const hunterWon = outcome.winner === 'hunter';
      const me = this.getLocal();
      const won = me ? (me.role === 'hunter' ? hunterWon : !me.caught) : false;
      const stats = scoreRound({
        role: me?.role || 'chameleon',
        caught: !!me?.caught,
        survivedSec: me?.survivedSec || 0,
        maxBlend: this.maxBlend,
        overlookPts: me?.overlookPts || 0,
        whistleBonus: me?.whistleBonus || 0,
        catches: this.catches,
        timeLeft: Math.max(0, this.phaseTimer),
        totalHiders: Math.max(1, hiders.length),
        taunts: me?.taunts || 0,
        hunterFailed: this.hunterFailed,
      });
      recordRound({
        won,
        catches: this.catches,
        escaped: me?.role === 'chameleon' && !me.caught,
        maxBlend: this.maxBlend,
      });
      sfx.win();
      const topHiderBlend = hiders.reduce((m, h) => Math.max(m, Math.round(h.maxBlend || 0)), 0);
      this.cb.onRoundOver?.({
        winner: outcome.winner,
        reason: outcome.reason,
        won,
        role: me?.role || 'chameleon',
        aliveCount,
        totalHiders: hiders.length,
        timeLeft: Math.max(0, this.phaseTimer),
        maxBlend: me?.role === 'hunter' ? topHiderBlend : Math.round(this.maxBlend),
        overlookPts: Math.round(me?.overlookPts || 0),
        catches: this.catches,
        points: stats.points,
        rank: stats.rank,
        reveal: this.revealList.length
          ? {
              index: 0,
              count: this.revealList.length,
              name: this.revealList[0].name,
              blend: Math.round(this.revealList[0].maxBlend || 0),
              overlook: Math.round(this.revealList[0].overlookPts || 0),
              caught: this.revealList[0].caught,
            }
          : null,
        rows: [...this.actors.values()].map((a) => ({
          name: a.name,
          role: a.role,
          caught: a.caught,
          overlook: Math.round(a.overlookPts || 0),
          blend: Math.round(a.maxBlend || 0),
          catches: a.catches || 0,
        })),
      });
    }
  }

  /* ---------- main loop ---------- */
  loop(now) {
    this.raf = requestAnimationFrame((t) => this.loop(t));
    this.frame++;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;

    if (this.mode === 'showroom') {
      this.updateShowroom(dt);
      this.renderer.autoClear = true;
      this.renderer.render(this.showScene, this.showCam);
      return;
    }

    if (!this.paused) this.updateMatch(dt);
    this.updateCamera(dt);
    this.renderer.autoClear = false;
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.fpShotgun.group.visible) {
      this.renderer.clearDepth();
      this.renderer.render(this.vmScene, this.vmCam);
    }
  }

  updateShowroom(dt) {
    this.elapsed += dt;
    this.showAvatar.group.rotation.y += dt * 0.6;
    this.showAvatar.setPose(Math.floor(this.elapsed / 3) % 2 ? 'lean' : 'stand', dt, this.elapsed * 2, false);
    this.showPaintT -= dt;
    if (this.showPaintT <= 0) {
      this.showPaintT = 2.0;
      const themes = [
        ['#a16207', 'stripes', 0.78, 0, false],
        ['#facc15', 'check', 0.85, 0, false],
        ['#06b6d4', 'dots', 0.16, 0.8, false],
        ['#22d3ee', 'speckle', 0.25, 0.2, true],
        ['#f5f5f5', 'solid', 0.78, 0, false],
      ];
      const [col, pat, r, m, gl] = themes[this.showPaintIdx++ % themes.length];
      this.showAvatar.fillAll({ color: col, pattern: pat, glow: gl });
      this.showAvatar.setFinish(r, m);
    }
  }

  updateMatch(dt) {
    this.elapsed += dt;
    if (this.shootCool > 0) this.shootCool = Math.max(0, this.shootCool - dt);
    if (this.pingCool > 0) this.pingCool = Math.max(0, this.pingCool - dt);
    if (this.whistleCool > 0) this.whistleCool = Math.max(0, this.whistleCool - dt);
    if (this.recoilT > 0) {
      this.recoilT = Math.max(0, this.recoilT - dt);
      const r = this.recoilT / 0.22;
      this.fpShotgun.group.position.z = -0.48 + Math.sin(r * Math.PI) * 0.12;
      this.fpShotgun.group.rotation.x = Math.sin(r * Math.PI) * 0.18;
    }

    if (this.phase === 'hide' || this.phase === 'showcase' || this.phase === 'hunt') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 5 && this.phaseTimer > 0 && this.phase !== 'showcase') {
        const sec = Math.ceil(this.phaseTimer);
        if (sec !== this.lastCountSec) {
          this.lastCountSec = sec;
          sfx.countdown(sec);
        }
      }
      if (this.phaseTimer <= 0) {
        if (this.phase === 'hide' && this.isHost) {
          this.flushLocalSkin();
          this.snapUnpaintedBots();
          if (this.matchMode === 'chicken') {
            this.setPhase('showcase', 5.5);
            if (this.isOnline) this.cb.onSend?.({ t: 'phase', p: 'showcase', tm: 5.5 });
          } else {
            this.setPhase('hunt', this.huntTime);
            if (this.isOnline) this.cb.onSend?.({ t: 'phase', p: 'hunt', tm: this.huntTime });
          }
        } else if (this.phase === 'showcase' && this.isHost) {
          this.setPhase('hunt', this.huntTime);
          if (this.isOnline) this.cb.onSend?.({ t: 'phase', p: 'hunt', tm: this.huntTime });
        } else if (this.phase === 'hunt') {
          this.phaseTimer = 0;
          this.checkRoundEnd();
        }
      }
    }

    const me = this.getLocal();
    if (me && !me.caught) {
      this.updateLocalPlayer(me, dt);
    } else if (this.freeCam) {
      this.updateFreeCam(dt);
    } else if (this.spectating) {
      this.updateSpectator(dt);
    }

    // Live Overlook Points (`見逃しポイント`) tick every 0.25s during Hunt!
    if (this.phase === 'hunt') {
      this.overlookAccT += dt;
      if (this.overlookAccT >= 0.25) {
        const stepDt = this.overlookAccT;
        this.overlookAccT = 0;
        const hunters = [...this.actors.values()].filter((a) => a.role === 'hunter');
        for (const a of this.actors.values()) {
          if (a.whistleBoostT > 0) a.whistleBoostT = Math.max(0, a.whistleBoostT - stepDt);
          if (a.role !== 'chameleon' || a.caught || a.moving) continue;
          let earned = 0;
          let bestHunterName = '';
          let bestHunterGain = 0;
          let bestFromClone = false;
          for (const h of hunters) {
            const dx = a.x - h.x;
            const dz = a.z - h.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 16) continue;
            const fx = Math.sin(h.rotY);
            const fz = Math.cos(h.rotY);
            const dot = (dx * fx + dz * fz) / Math.max(0.01, dist);
            if (dot < 0.48) continue;
            this.raycaster.set(
              new V3(h.x, 1.5, h.z),
              new V3(dx / dist, ((a.y || 0) + 0.9 - 1.5) / dist, dz / dist).normalize(),
            );
            const wallHits = this.map ? this.raycaster.intersectObjects(this.map.paintables, false) : [];
            if (wallHits.length && wallHits[0].distance < dist - 0.6) continue;
            const gain = overlookTick({ dist, dot, dt: stepDt, whistleBoost: a.whistleBoostT > 0 });
            if (gain > bestHunterGain) {
              bestHunterGain = gain;
              bestHunterName = h.name;
              bestFromClone = false;
            }
            earned += gain;
          }
          // Clones earn 0.5× Overlook Points for their owner!
          for (const c of this.clones) {
            if (c.ownerId !== a.id || c.isDoubleBody) continue;
            for (const h of hunters) {
              const dx = c.x - h.x;
              const dz = c.z - h.z;
              const dist = Math.hypot(dx, dz);
              if (dist > 14) continue;
              const dot = (dx * Math.sin(h.rotY) + dz * Math.cos(h.rotY)) / Math.max(0.01, dist);
              if (dot < 0.65) continue;
              const cGain = overlookTick({
                dist,
                dot,
                dt: stepDt,
                isClone: true,
                whistleBoost: a.whistleBoostT > 0,
              });
              if (cGain > bestHunterGain) {
                bestHunterGain = cGain;
                bestHunterName = h.name;
                bestFromClone = true;
              }
              earned += cGain;
            }
          }
          if (earned > 0) {
            a.overlookPts = (a.overlookPts || 0) + earned;
            if (a.id === this.localId) {
              this.overlookPts = a.overlookPts;
              this.cb.onOverlook?.(earned, this.overlookPts, 'OVERLOOK', bestHunterName, bestFromClone);
              sfx.overlook();
            }
          }
        }
      }
    }

    for (const a of this.actors.values()) {
      if (a.caught) continue;
      if (this.phase === 'hunt' && a.role === 'chameleon') a.survivedSec += dt;
      if (a.kind === 'bot' && this.isHost) {
        if (a.role === 'chameleon') this.updateAiChameleon(a, dt);
        else this.updateAiHunter(a, dt);
      } else if (a.kind === 'remote' || (a.kind === 'bot' && !this.isHost)) {
        a.x = damp(a.x, a.targetX, 12, dt);
        a.y = damp(a.y, a.targetY, 14, dt);
        a.z = damp(a.z, a.targetZ, 12, dt);
        a.rotY = dampAngle(a.rotY, a.targetRotY, 12, dt);
      }
      a.avatar.group.position.set(a.x, a.y || 0, a.z);
      a.avatar.group.rotation.y = a.rotY;
      if (a.moving) a.walkPhase += dt * 10;
      if (a.role === 'chameleon') {
        a.avatar.setPose(a.pose, dt, a.walkPhase, a.moving);
        const isCeil = a.stuck === 'ceiling';
        const rx = isCeil ? Math.PI / 2 : ((a.tiltPitch || 0) * Math.PI) / 180;
        const rz = ((a.tiltRoll || 0) * Math.PI) / 180;
        a.avatar.setBodyTilt?.(rx, rz, !!a.stuck, dt);
        if (isCeil && this.map) {
          // Stay cleanly BELOW ceiling plane & overhead beams (avoiding clipping inside beams!)
          a.avatar.group.position.y = this.map.ceilingY - 0.38 - a.avatar.body.position.y;
          // Ensure body is flat horizontally immediately (no half-clipped transition!)
          if (Math.abs(a.avatar.body.rotation.x - Math.PI / 2) > 0.02) {
            a.avatar.body.rotation.x = Math.PI / 2;
          }
        }
      } else {
        a.avatar.setWalk(a.walkPhase, a.moving);
      }
      if (a.avatar.tag && a.avatar.tag.visible) {
        const cd = this.camera.position.distanceTo(a.avatar.group.position);
        a.avatar.tag.material.opacity = clamp((cd - 2.6) / 2.2, 0, 1) * clamp((22 - cd) / 6, 0, 1);
      }
    }

    // Heartbeat tension when playing Chameleon near Hunter
    if (me && me.role === 'chameleon' && !me.caught && this.phase === 'hunt') {
      const hunter = [...this.actors.values()].find((a) => a.role === 'hunter');
      if (hunter) {
        const d = Math.hypot(hunter.x - me.x, hunter.z - me.z);
        if (d < 12) {
          const intensity = clamp(1 - d / 12, 0.1, 1);
          this.heartbeatT -= dt;
          if (this.heartbeatT <= 0) {
            sfx.heartbeat(intensity);
            this.heartbeatT = lerp(1.15, 0.42, intensity);
          }
          this.cb.onDanger?.(intensity);
        } else {
          this.cb.onDanger?.(0);
        }
      }
    } else {
      this.cb.onDanger?.(0);
    }

    // Update FX
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      } else {
        p.vy -= 16 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.1, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += dt * 4;
        p.mesh.rotation.y += dt * 3;
      }
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.fxGroup.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.beams.splice(i, 1);
      } else {
        b.mesh.material.opacity = b.life / 0.22;
      }
    }
    for (let i = this.splats.length - 1; i >= 0; i--) {
      const s = this.splats[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.fxGroup.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        this.splats.splice(i, 1);
      }
    }

    if (this.isOnline) {
      if (me && this.elapsed - this.lastStateSend > 1 / 15) {
        this.lastStateSend = this.elapsed;
        this.cb.onSend?.({
          t: 'st',
          x: +me.x.toFixed(2),
          y: +(me.y || 0).toFixed(2),
          z: +me.z.toFixed(2),
          r: +me.rotY.toFixed(2),
          p: me.pose,
          mv: me.moving ? 1 : 0,
          tr: Math.round(me.tiltRoll || 0),
          tp: Math.round(me.tiltPitch || 0),
          st: me.stuck || '',
          mb: Math.round(me.maxBlend || 0),
          ov: Math.round(me.overlookPts || 0),
        });
      }
      if (this.isHost && this.elapsed - this.lastBotsSend > 0.1) {
        this.lastBotsSend = this.elapsed;
        const botList = [];
        for (const a of this.actors.values()) {
          if (a.kind !== 'bot') continue;
          botList.push([
            a.id,
            +a.x.toFixed(2),
            +(a.y || 0).toFixed(2),
            +a.z.toFixed(2),
            +a.rotY.toFixed(2),
            a.pose,
            a.moving ? 1 : 0,
            a.caught ? 1 : 0,
            Math.round(a.maxBlend || 0),
          ]);
        }
        if (botList.length) this.cb.onSend?.({ t: 'bots', l: botList });
      }
      if (me && me.role === 'chameleon' && this.skinDirty && this.elapsed - this.lastSkinSend > 0.75) {
        this.flushLocalSkin();
      }
    }

    this.emitHud();
  }

  sampleBgBehind(actor) {
    if (!this.map) return { rgb: [128, 128, 128], rough: 0.75, metal: 0 };
    const origin = new V3(actor.x, (actor.y || 0) + 1.15, actor.z);
    const dirs = [
      new V3(-Math.sin(actor.rotY), 0, -Math.cos(actor.rotY)),
      new V3(Math.cos(actor.rotY), 0, -Math.sin(actor.rotY)),
      new V3(-Math.cos(actor.rotY), 0, Math.sin(actor.rotY)),
      new V3(0, -1, 0),
    ];
    let best = null;
    for (const d of dirs) {
      this.raycaster.set(origin, d);
      const hits = this.raycaster.intersectObjects(this.map.paintables, false);
      if (hits.length && hits[0].distance < (d.y < 0 ? 2.5 : 3.4)) {
        best = hits[0];
        break;
      }
    }
    if (!best) return { rgb: [90, 95, 110], rough: 0.7, metal: 0.05 };
    return sampleSurfaceAtHit(best);
  }

  updateFreeCam(dt) {
    const f =
      (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) -
      (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
    const s =
      (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) -
      (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
    const u = (this.keys.has(' ') ? 1 : 0) - (this.keys.has('control') ? 1 : 0);
    const spd = 8 * dt;
    this.freePos.x = clamp(
      this.freePos.x + (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * spd,
      -17,
      17,
    );
    this.freePos.z = clamp(
      this.freePos.z + (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * spd,
      -17,
      17,
    );
    this.freePos.y = clamp(this.freePos.y + u * spd, 0.5, (this.map?.ceilingY || 4.8) - 0.4);
  }

  updateLocalPlayer(me, dt) {
    if (this.freeCam) {
      this.updateFreeCam(dt);
      me.moving = false;
      return;
    }

    if (me.role === 'hunter') {
      const turn = (this.keys.has('q') ? 1 : 0) - (this.keys.has('e') ? 1 : 0);
      if (turn) this.yaw += turn * 2.1 * dt;
    }

    const fIn =
      (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) -
      (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0) -
      this.joy.y;
    const sIn =
      (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) -
      (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0) +
      this.joy.x;

    const movingIntent = Math.abs(fIn) > 0.05 || Math.abs(sIn) > 0.05;
    if (this.screenLock && me.role === 'chameleon' && this.keys.has('shift') && movingIntent) {
      this.screenLock = false;
      this.cb.onScreenLock?.(false);
      this.cb.onToast?.('Broke Lock — Fleeing!');
    }
    const frozen = this.isHiderFrozen(me) || this.screenLock;
    const canMove = !this.paintMode && !frozen && !(me.role === 'hunter' && this.phase === 'hide');
    let speed = 0;
    const ceilMax = (this.map?.ceilingY || 4.8) - 1.35;

    if (frozen) {
      me.moving = false;
      me.vy = 0;
    } else if (me.stuck && me.role === 'chameleon') {
      me.moving = false;
      me.vy = 0;
      me.grounded = true;
      if (!this.paintMode && !this.holdingSpaceDropper) {
        const up = (this.keys.has(' ') ? 1 : 0) - (this.keys.has('control') ? 1 : 0);
        if (me.stuck === 'ceiling') {
          // Crawl horizontally flush across the ceiling with WASD!
          if (Math.abs(fIn) > 0.05 || Math.abs(sIn) > 0.05) {
            const fwdX = -Math.sin(this.yaw);
            const fwdZ = -Math.cos(this.yaw);
            const rgtX = Math.cos(this.yaw);
            const rgtZ = -Math.sin(this.yaw);
            let vx = fwdX * fIn + rgtX * sIn;
            let vz = fwdZ * fIn + rgtZ * sIn;
            const len = Math.hypot(vx, vz) || 1;
            me.x = clamp(
              me.x + (vx / len) * 3.8 * dt,
              -this.mapMeta.bounds.x + 0.6,
              this.mapMeta.bounds.x - 0.6,
            );
            me.z = clamp(
              me.z + (vz / len) * 3.8 * dt,
              -this.mapMeta.bounds.z + 0.6,
              this.mapMeta.bounds.z - 0.6,
            );
            me.rotY = dampAngle(me.rotY, Math.atan2(vx, vz), 10, dt);
          }
          if (up < 0) {
            me.y = clamp((me.y || 0) - 2.6 * dt, 0.0, ceilMax);
            me.stuck = 'wall';
          }
        } else if (up) {
          me.y = clamp((me.y || 0) + up * 2.6 * dt, 0.0, ceilMax);
          if (me.y >= ceilMax - 0.08) {
            me.stuck = 'ceiling';
            this.cb.onToast?.('Ceiling Cling! Flat on ceiling — WASD crawls · Ctrl drops · Shift releases.');
          }
        }
      }
    } else {
      if (canMove && (Math.abs(fIn) > 0.05 || Math.abs(sIn) > 0.05)) {
        const fwdX = -Math.sin(this.yaw);
        const fwdZ = -Math.cos(this.yaw);
        const rgtX = Math.cos(this.yaw);
        const rgtZ = -Math.sin(this.yaw);
        let vx = fwdX * fIn + rgtX * sIn;
        let vz = fwdZ * fIn + rgtZ * sIn;
        const len = Math.hypot(vx, vz) || 1;
        vx /= len;
        vz /= len;
        const maxSpd = me.role === 'hunter' ? 6.5 : this.keys.has('shift') ? 7.4 : 5.6;
        speed = maxSpd;
        me.x += vx * maxSpd * dt;
        me.z += vz * maxSpd * dt;
        if (me.role === 'chameleon') {
          me.rotY = dampAngle(me.rotY, Math.atan2(vx, vz), 12, dt);
        } else {
          me.rotY = this.yaw + Math.PI;
        }
        me.moving = true;
      } else {
        me.moving = false;
        if (me.role === 'hunter') me.rotY = this.yaw + Math.PI;
      }

      const radius =
        me.role === 'chameleon' && (me.pose === 'lean' || me.pose === 'tuck' || me.pose === 'crouch')
          ? 0.22
          : 0.26;
      me.vy = (me.vy || 0) - 22 * dt;
      me.y = (me.y || 0) + me.vy * dt;
      const resolved = resolveCircleAABB(me.x, me.z, radius, this.map.colliders, this.mapMeta.bounds, me.y);
      me.x = resolved.x;
      me.z = resolved.z;
      const floorY = resolved.floorY || 0;
      if (me.y <= floorY) {
        me.y = floorY;
        me.vy = 0;
        me.grounded = true;
      } else {
        me.grounded = false;
        // Authentic Space wall-cling: jumping into a wall while holding Space clings to it!
        if (
          me.role === 'chameleon' &&
          !this.paintMode &&
          !this.holdingSpaceDropper &&
          this.keys.has(' ') &&
          me.y > floorY + 0.45 &&
          me.vy > -4
        ) {
          this.toggleWallStick(true);
        }
      }
    }

    if (me.role === 'chameleon') {
      const bg = this.sampleBgBehind(me);
      const poseObj = POSES.find((p) => p.id === me.pose) || POSES[0];
      const bs = blendScore({
        bodyRgb: me.avatar.averageRgb(),
        bgRgb: bg.rgb,
        bodyRough: me.avatar.finish.rough,
        bgRough: bg.rough,
        bodyMetal: me.avatar.finish.metal,
        bgMetal: bg.metal,
        speed: speed + (me.grounded ? 0 : 3),
        compactness: poseObj.compactness,
      });
      this.lastBlend = bs;
      me.blend = bs;
      if (bs > this.maxBlend) this.maxBlend = bs;
      if (bs > me.maxBlend) me.maxBlend = bs;
    }
  }

  updateSpectator(dt) {
    const f =
      (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) -
      (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
    const s =
      (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) -
      (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
    const u = (this.keys.has(' ') ? 1 : 0) - (this.keys.has('shift') ? 1 : 0);
    const spd = 8.5 * dt;
    this.specPos.x = clamp(
      this.specPos.x + (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * spd,
      -16.5,
      16.5,
    );
    this.specPos.z = clamp(
      this.specPos.z + (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * spd,
      -16.5,
      16.5,
    );
    this.specPos.y = clamp(this.specPos.y + u * spd, 1.0, (this.map?.ceilingY || 4.8) - 0.4);
  }

  moveAiToward(a, tx, tz, spd, dt) {
    let dx = tx - a.x;
    let dz = tz - a.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    if (a.aiAvoidT > 0) {
      a.aiAvoidT -= dt;
      const sx = -dz * a.aiAvoidDir;
      const sz = dx * a.aiAvoidDir;
      dx = dx * 0.35 + sx * 0.9;
      dz = dz * 0.35 + sz * 0.9;
      const dl = Math.hypot(dx, dz) || 1;
      dx /= dl;
      dz /= dl;
    }
    a.x += dx * spd * dt;
    a.z += dz * spd * dt;
    a.rotY = dampAngle(a.rotY, Math.atan2(dx, dz), 10, dt);
    a.moving = true;
    const res = resolveCircleAABB(a.x, a.z, 0.26, this.map.colliders, this.mapMeta.bounds, a.y || 0);
    a.x = res.x;
    a.z = res.z;
    a.aiStuckT += dt;
    if (a.aiStuckT >= 0.55) {
      const moved = Math.hypot(a.x - a.aiLastX, a.z - a.aiLastZ);
      a.aiLastX = a.x;
      a.aiLastZ = a.z;
      a.aiStuckT = 0;
      if (moved < 0.35) {
        a.aiAvoidT = 0.95;
        a.aiAvoidDir = Math.random() < 0.5 ? 1 : -1;
        return true;
      }
    }
    return false;
  }

  updateAiChameleon(a, dt) {
    const spot = a.aiSpot;
    if (!spot) return;
    const d = Math.hypot(spot.x - a.x, spot.z - a.z);
    if (d > 0.65 && this.phase === 'hide') {
      this.moveAiToward(a, spot.x, spot.z, 5.8, dt);
    } else {
      a.moving = false;
      a.rotY = dampAngle(a.rotY, spot.rotY, 8, dt);
      a.pose = spot.pose || 'stand';
      if (!a.aiPainted) {
        a.aiPainted = true;
        const bg = this.sampleBgBehind(a);
        const q = clamp(this.diff.aiCamo + (Math.random() - 0.5) * 0.14, 0.55, 0.92);
        a.avatar.autoCamoPaint(bg, q);
        if (this.isOnline && this.isHost) {
          this.cb.onSend?.({
            t: 'bskin',
            id: a.id,
            d: a.avatar.exportSkin(),
            rg: +a.avatar.finish.rough.toFixed(2),
            mt: +a.avatar.finish.metal.toFixed(2),
          });
        }
      }
      const bg = this.sampleBgBehind(a);
      const poseObj = POSES.find((p) => p.id === a.pose) || POSES[0];
      a.blend = blendScore({
        bodyRgb: a.avatar.averageRgb(),
        bgRgb: bg.rgb,
        bodyRough: a.avatar.finish.rough,
        bgRough: bg.rough,
        bodyMetal: a.avatar.finish.metal,
        bgMetal: bg.metal,
        speed: 0,
        compactness: poseObj.compactness,
      });
      if (a.blend > a.maxBlend) a.maxBlend = a.blend;
    }
  }

  updateAiHunter(a, dt) {
    if (this.phase !== 'hunt') {
      a.moving = false;
      a.avatar.setAlert('');
      return;
    }
    if (!a.aiTarget || Math.hypot(a.aiTarget.x - a.x, a.aiTarget.z - a.z) < 2.3) {
      a.aiWait -= dt;
      a.aiSweepPhase += dt * 1.9;
      a.rotY += Math.sin(a.aiSweepPhase) * dt * 1.1;
      if (a.aiWait <= 0) {
        const pool = this.map.hideSpots;
        a.aiTarget = pool[Math.floor(Math.random() * pool.length)];
        a.aiWait = 0.9 + Math.random() * 1.5;
      }
      a.moving = false;
    } else {
      const stuck = this.moveAiToward(a, a.aiTarget.x, a.aiTarget.z, 4.6 * this.diff.aiSpeed, dt);
      if (stuck) {
        const pool = this.map.hideSpots;
        a.aiTarget = pool[Math.floor(Math.random() * pool.length)];
      }
    }

    // Soft separation from other Hunters so AI Hunters never clip inside the player's FPS camera!
    for (const other of this.actors.values()) {
      if (other.id === a.id || other.role !== 'hunter') continue;
      const sx = a.x - other.x;
      const sz = a.z - other.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < 1.05) {
        const push = (1.05 - sd) * 3.2 * dt;
        a.x += (sx / sd) * push;
        a.z += (sz / sd) * push;
      }
    }

    const hOrigin = new V3(a.x, 1.4, a.z);
    const hFwd = new V3(Math.sin(a.rotY), 0, Math.cos(a.rotY));
    let maxSusp = 0;

    // In Double mode, AI Hunters scan and shoot other players' Double decoys too!
    if (this.matchMode === 'double') {
      for (const c of this.clones) {
        if (!c.isDoubleBody || c.caught || c.ownerId === a.id) continue;
        const dx = c.x - a.x;
        const dz = c.z - a.z;
        const dist = Math.hypot(dx, dz);
        let s = a.suspicion.get(c.id) || 0;
        const dot = (dx * hFwd.x + dz * hFwd.z) / Math.max(0.01, dist);
        if (dist < 14 && dot > 0.45) {
          this.raycaster.set(hOrigin, new V3(dx / dist, 0, dz / dist));
          const wallHits = this.raycaster.intersectObjects(this.map.paintables, false);
          const blocked = wallHits.length && wallHits[0].distance < dist - 0.5;
          if (!blocked) {
            s +=
              aiDetectChance({ blend: c.maxBlend || 80, dist, maxDist: 14, moving: false, dt }) *
              this.diff.aiDetect;
          } else {
            s -= dt * 0.25;
          }
        } else {
          s -= dt * 0.18;
        }
        s = clamp(s, 0, 1.2);
        a.suspicion.set(c.id, s);
        if (s > maxSusp) maxSusp = s;
        if (s >= 1.0) {
          a.suspicion.set(c.id, 0);
          c.caught = true;
          c.caughtBy = a.name;
          c.avatar.group.visible = false;
          a.catches++;
          this.spawnBeam(hOrigin.clone(), new V3(c.x, (c.y || 0) + 1.0, c.z), '#ff4f79');
          this.spawnBurst(new V3(c.x, (c.y || 0) + 1.0, c.z), 22);
          this.cb.onKillFeed?.(`${a.name} found ${c.ownerName}'s disguise!`);
          this.checkRoundEnd();
          break;
        }
      }
      a.avatar.setAlert(maxSusp > 0.72 ? '!' : maxSusp > 0.3 ? '?' : '');
      return;
    }
    for (const h of this.actors.values()) {
      if (h.role !== 'chameleon' || h.caught) continue;
      const dx = h.x - a.x;
      const dz = h.z - a.z;
      const dist = Math.hypot(dx, dz);
      let s = a.suspicion.get(h.id) || 0;
      const dot = (dx * hFwd.x + dz * hFwd.z) / Math.max(0.01, dist);
      if (dist < 16 && dot > 0.3) {
        this.raycaster.set(hOrigin, new V3(dx / dist, 0, dz / dist));
        const wallHits = this.raycaster.intersectObjects(this.map.paintables, false);
        const blocked = wallHits.length && wallHits[0].distance < dist - 0.5;
        if (!blocked) {
          s +=
            aiDetectChance({ blend: h.blend, dist, maxDist: 16, moving: h.moving, dt }) * this.diff.aiDetect;
        } else {
          s -= dt * 0.25;
        }
      } else {
        s -= dt * 0.18;
      }
      s = clamp(s, 0, 1.2);
      a.suspicion.set(h.id, s);
      if (s > maxSusp) maxSusp = s;
      if (s >= 1.0) {
        a.suspicion.set(h.id, 0);
        this.spawnBeam(hOrigin.clone(), new V3(h.x, (h.y || 0) + 1.0, h.z), '#ff4f79');
        this.catchActor(h, a, false);
        break;
      }
    }
    a.avatar.setAlert(maxSusp > 0.72 ? '!' : maxSusp > 0.3 ? '?' : '');
  }

  updateCamera(dt) {
    if (this.mode !== 'match') return;
    const me = this.getLocal();
    if (!me) return;
    const ceilMax = (this.map?.ceilingY || 4.8) - 0.35;

    if ((this.phase === 'over' || this.phase === 'showcase') && this.revealList.length && !this.freeCam) {
      const target = this.revealList[this.revealIdx % this.revealList.length];
      this.revealOrbit += dt * 0.65;
      const dist = 4.4;
      const tx = target.x;
      const ty = (target.y || 0) + 1.05;
      const tz = target.z;
      const cx = clamp(tx + Math.sin(this.revealOrbit) * dist, -17.0, 17.0);
      const cz = clamp(tz + Math.cos(this.revealOrbit) * dist, -17.0, 17.0);
      const cy = clamp(ty + 1.15, 0.7, ceilMax);
      const k = 1 - Math.exp(-dt * 4);
      this.camera.position.set(
        lerp(this.camera.position.x, cx, k),
        lerp(this.camera.position.y, cy, k),
        lerp(this.camera.position.z, cz, k),
      );
      this.camera.lookAt(tx, ty, tz);
      return;
    }

    if (this.freeCam) {
      this.camera.position.copy(this.freePos);
      this.camera.lookAt(
        this.freePos.x - Math.sin(this.yaw) * Math.cos(this.pitch),
        this.freePos.y + Math.sin(this.pitch),
        this.freePos.z - Math.cos(this.yaw) * Math.cos(this.pitch),
      );
      return;
    }

    if (this.spectating) {
      this.camera.position.copy(this.specPos);
      this.camera.lookAt(
        this.specPos.x - Math.sin(this.yaw) * Math.cos(this.pitch),
        this.specPos.y + Math.sin(this.pitch),
        this.specPos.z - Math.cos(this.yaw) * Math.cos(this.pitch),
      );
      return;
    }

    if (me.role === 'hunter' && !this.hunterThirdPerson) {
      const eyeY = clamp((me.y || 0) + 1.62, 0.5, ceilMax);
      this.camera.position.set(me.x, eyeY, me.z);
      this.camera.lookAt(
        me.x - Math.sin(this.yaw) * Math.cos(this.pitch),
        eyeY + Math.sin(this.pitch),
        me.z - Math.cos(this.yaw) * Math.cos(this.pitch),
      );
      return;
    }

    if (this.camoCheck && (this.paintMode || me.role === 'chameleon')) {
      // Seeker POV Check anchored at ACTUAL player height (fixes elevated/wall-stuck bug!)
      let fx = Math.sin(me.rotY);
      let fz = Math.cos(me.rotY);
      let d = 5.0;
      const eyeY = clamp((me.y || 0) + 1.55, 0.7, ceilMax);
      const targetY = (me.y || 0) + 1.05;
      if (this.map) {
        this.tmpV.set(me.x, eyeY, me.z);
        this.tmpV2.set(fx, 0, fz).normalize();
        this.raycaster.set(this.tmpV, this.tmpV2);
        const hitsF = this.raycaster.intersectObjects(this.map.paintables, false);
        if (hitsF.length && hitsF[0].distance < 1.8) {
          fx = -fx;
          fz = -fz;
          this.tmpV2.set(fx, 0, fz).normalize();
          this.raycaster.set(this.tmpV, this.tmpV2);
          const hitsB = this.raycaster.intersectObjects(this.map.paintables, false);
          if (hitsB.length && hitsB[0].distance < d) d = Math.max(1.8, hitsB[0].distance - 0.35);
        } else if (hitsF.length && hitsF[0].distance < d) {
          d = Math.max(1.8, hitsF[0].distance - 0.35);
        }
      }
      const cx = clamp(me.x + fx * d, -17.2, 17.2);
      const cz = clamp(me.z + fz * d, -17.2, 17.2);
      const k = 1 - Math.exp(-dt * 12);
      this.camera.position.set(
        lerp(this.camera.position.x, cx, k),
        lerp(this.camera.position.y, eyeY, k),
        lerp(this.camera.position.z, cz, k),
      );
      this.camera.lookAt(me.x, targetY, me.z);
      this.lastCamDist = d;
      this.lastCamClipped = d < 4.9;
      return;
    }

    const desiredDist = this.paintMode ? this.paintZoom : 5.2;
    const targetY = (me.y || 0) + (this.paintMode ? 1.05 : 1.25);
    const tx = me.x;
    const tz = me.z;
    const offX = Math.sin(this.yaw) * Math.cos(this.pitch);
    const offY = Math.sin(this.pitch);
    const offZ = Math.cos(this.yaw) * Math.cos(this.pitch);

    let dist = desiredDist;
    let clipped = false;
    if (this.map) {
      this.tmpV.set(tx, targetY, tz);
      this.tmpV2.set(offX, offY, offZ).normalize();
      this.raycaster.set(this.tmpV, this.tmpV2);
      const hits = this.raycaster.intersectObjects(this.map.paintables, false);
      if (hits.length && hits[0].distance < desiredDist) {
        dist = Math.max(0.9, hits[0].distance - 0.35);
        clipped = true;
      }
    }
    this.lastCamDist = dist;
    this.lastCamClipped = clipped;

    const cx = clamp(tx + offX * dist, -17.1, 17.1);
    const cy = clamp(targetY + offY * dist, 0.55, ceilMax);
    const cz = clamp(tz + offZ * dist, -17.1, 17.1);
    const k = 1 - Math.exp(-dt * 14);
    this.camera.position.set(
      lerp(this.camera.position.x, cx, k),
      lerp(this.camera.position.y, cy, k),
      lerp(this.camera.position.z, cz, k),
    );
    this.camera.lookAt(tx, targetY, tz);
  }

  emitHud() {
    const me = this.getLocal();
    const dblDecoys = this.clones.filter((c) => c.isDoubleBody);
    const alive =
      this.matchMode === 'double' && this.phase !== 'hide'
        ? dblDecoys.filter((c) => !c.caught).length
        : [...this.actors.values()].filter((a) => a.role === 'chameleon' && !a.caught).length;
    const total =
      this.matchMode === 'double' && this.phase !== 'hide'
        ? dblDecoys.length
        : [...this.actors.values()].filter((a) => a.role === 'chameleon').length;
    const myClones = me ? this.clones.filter((c) => c.ownerId === me.id && !c.isDoubleBody).length : 0;
    const hiderActors = [...this.actors.values()].filter((a) => a.role === 'chameleon');
    const hiderIcons =
      this.matchMode === 'double' && this.phase !== 'hide'
        ? dblDecoys.map((c) => ({ name: c.ownerName, caught: !!c.caught }))
        : hiderActors.map((a) => ({ name: a.name, caught: !!a.caught }));
    const hunterCount = [...this.actors.values()].filter((a) => a.role === 'hunter').length;
    const missedRank = hiderActors
      .slice()
      .sort((a, b) => (b.overlookPts || 0) - (a.overlookPts || 0))
      .slice(0, 5)
      .map((a) => ({ name: a.name, pts: Math.round(a.overlookPts || 0), caught: !!a.caught }));
    this.cb.onHud?.({
      phase: this.phase,
      matchMode: this.matchMode,
      timer: this.phaseTimer,
      alive,
      total,
      hiderIcons,
      hunterCount,
      missedRank,
      nameplatesOn: this.nameplatesOn,
      xrayOn: this.xray,
      shadowsOn: this.shadowsPreview,
      role: me?.role || 'chameleon',
      caught: !!me?.caught,
      frozen: this.isHiderFrozen(me),
      screenLock: this.screenLock,
      stuck: me?.stuck || null,
      seeThrough: this.seeThrough,
      freeCam: this.freeCam,
      clones: myClones,
      overlookPts: Math.round(this.overlookPts),
      whistleCool: Math.ceil(this.whistleCool),
      blend: this.lastBlend,
      ammo: this.ammo,
      ammoLimit: this.ammoLimit,
      ammoUnlimited: this.ammoUnlimited,
      allowScan: this.allowScan,
      pingCool: Math.ceil(this.pingCool),
      paintMode: this.paintMode,
      canSkipHide: this.phase === 'hide' && (!this.isOnline || this.isHost),
    });
  }

  resize() {
    const w = this.container.clientWidth || innerWidth;
    const h = this.container.clientHeight || innerHeight;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.vmCam) {
      this.vmCam.aspect = w / h;
      this.vmCam.updateProjectionMatrix();
    }
    this.showCam.aspect = w / h;
    this.showCam.updateProjectionMatrix();
  }

  /* ---------- dev-only debug bridge ---------- */
  getDebugState() {
    const me = this.getLocal();
    const entities = [];
    for (const a of this.actors.values()) {
      const avg = a.role === 'chameleon' && a.avatar.averageRgb ? a.avatar.averageRgb() : null;
      const fin = a.role === 'chameleon' && a.avatar.finish ? a.avatar.finish : null;
      entities.push({
        id: a.id,
        name: a.name,
        role: a.role,
        kind: a.kind,
        bodyType: a.bodyType,
        x: +a.x.toFixed(2),
        y: +(a.y || 0).toFixed(2),
        z: +a.z.toFixed(2),
        rotY: +a.rotY.toFixed(2),
        pose: a.pose,
        moving: !!a.moving,
        caught: !!a.caught,
        visible: !!a.avatar.group.visible,
        tagVisible: !!(a.avatar.tag && a.avatar.tag.visible),
        hasCustomSkin: !!a.avatar.hasCustomSkin,
        hasGlowPaint: !!a.avatar.hasGlowPaint,
        avgRgb: avg,
        finish: fin ? { rough: +fin.rough.toFixed(2), metal: +fin.metal.toFixed(2) } : null,
        blend: Math.round(a.blend || 0),
        maxBlend: Math.round(a.maxBlend || 0),
        overlookPts: Math.round(a.overlookPts || 0),
        catches: a.catches || 0,
      });
    }
    const rev = this.revealList[this.revealIdx];
    return {
      scene: this.mode === 'showroom' ? 'showroom' : `${this.mapMeta?.id || 'match'}:${this.phase}`,
      mode: this.mode,
      matchMode: this.matchMode,
      mapId: this.mapMeta?.id || null,
      phase: this.phase,
      phaseTimer: +this.phaseTimer.toFixed(2),
      frame: this.frame,
      explore: this.explore,
      seed: this.seed,
      isOnline: this.isOnline,
      isHost: this.isHost,
      paintMode: this.paintMode,
      brushCursorVisible: !!(this.brushCursor && this.brushCursor.visible),
      xray: this.xray,
      shadowsPreview: this.shadowsPreview,
      paintZoom: +this.paintZoom.toFixed(2),
      cloneCount: this.clones.length,
      entityCount: entities.length,
      player: me
        ? {
            id: me.id,
            role: me.role,
            bodyType: me.bodyType,
            x: +me.x.toFixed(2),
            y: +(me.y || 0).toFixed(2),
            z: +me.z.toFixed(2),
            hp: this.ammo,
            ammo: this.ammo,
            blend: Math.round(this.lastBlend || 0),
            overlookPts: Math.round(this.overlookPts || 0),
            pose: me.pose,
            caught: !!me.caught,
          }
        : null,
      camera: {
        x: +this.camera.position.x.toFixed(2),
        y: +this.camera.position.y.toFixed(2),
        z: +this.camera.position.z.toFixed(2),
        yaw: +this.yaw.toFixed(2),
        pitch: +this.pitch.toFixed(2),
        dist: +this.lastCamDist.toFixed(2),
        clipped: this.lastCamClipped,
      },
      local: me
        ? {
            id: me.id,
            role: me.role,
            bodyType: me.bodyType,
            x: +me.x.toFixed(2),
            y: +(me.y || 0).toFixed(2),
            z: +me.z.toFixed(2),
            vy: +(me.vy || 0).toFixed(2),
            grounded: !!me.grounded,
            rotY: +me.rotY.toFixed(2),
            pose: me.pose,
            blend: Math.round(this.lastBlend || 0),
            maxBlend: Math.round(this.maxBlend || 0),
            overlookPts: Math.round(this.overlookPts || 0),
            tool: this.tool,
            glow: this.glowPaint,
            color: this.brushColor,
            pattern: this.brushPattern,
            size: Math.round(this.brushSize),
            opacity: +this.brushOpacity.toFixed(2),
            rough: +this.rough.toFixed(2),
            metal: +this.metal.toFixed(2),
            hearts: this.ammo,
            ammo: this.ammo,
            ammoLimit: this.ammoLimit,
            shootCool: +this.shootCool.toFixed(2),
            pingCool: +this.pingCool.toFixed(2),
            blindfold: this.blindfoldOn,
            spectating: this.spectating,
            caught: !!me.caught,
            frozen: this.isHiderFrozen(me),
            screenLock: this.screenLock,
            seeThrough: this.seeThrough,
            freeCam: this.freeCam,
            stuck: me.stuck || null,
            clones: this.clones.filter((c) => c.ownerId === me.id && !c.isDoubleBody).length,
            whistleCool: Math.ceil(this.whistleCool),
            hunterFailed: this.hunterFailed,
          }
        : null,
      entities,
      reveal: {
        active: this.phase === 'over' && this.revealList.length > 0,
        index: this.revealIdx,
        count: this.revealList.length,
        currentName: rev ? rev.name : null,
      },
      fxCounts: {
        particles: this.particles.length,
        beams: this.beams.length,
        splats: this.splats.length,
      },
    };
  }

  projectEntityToScreen(id) {
    const a = this.actors.get(id);
    if (!a) return null;
    const target = new V3(a.x, (a.y || 0) + 0.95, a.z);
    const dist = this.camera.position.distanceTo(target);
    const dir = target.clone().sub(this.camera.position).normalize();
    let occludedByWall = false;
    if (this.map) {
      this.raycaster.set(this.camera.position, dir);
      const hits = this.raycaster.intersectObjects(this.map.paintables, false);
      if (hits.length && hits[0].distance < dist - 0.65) occludedByWall = true;
    }
    const ndc = target.clone().project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    const inFront = ndc.z >= -1 && ndc.z <= 1;
    const clientX = r.left + (ndc.x * 0.5 + 0.5) * r.width;
    const clientY = r.top + (-ndc.y * 0.5 + 0.5) * r.height;
    const onScreen =
      inFront && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    return {
      clientX: Math.round(clientX),
      clientY: Math.round(clientY),
      inFront,
      onScreen,
      dist: +dist.toFixed(2),
      occludedByWall,
    };
  }

  raycastCenter() {
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    const targets = [];
    for (const a of this.actors.values()) {
      if (a.role === 'chameleon' && !a.caught && a.id !== this.localId) targets.push(...a.avatar.meshes);
    }
    for (const c of this.clones) {
      if (c.caught) continue;
      if (c.isDoubleBody && c.ownerId === this.localId) continue;
      targets.push(...c.avatar.meshes);
    }
    const mapHits = this.map ? this.raycaster.intersectObjects(this.map.paintables, false) : [];
    const charHits = this.raycaster.intersectObjects(targets, false);
    const mapDist = mapHits.length ? mapHits[0].distance : Infinity;
    if (charHits.length && charHits[0].distance < mapDist + 0.25) {
      const owner = charHits[0].object.userData.owner;
      const isClone = !!charHits[0].object.userData.isClone;
      if (isClone) {
        const cl = this.clones.find((c) => c.avatar.group === owner);
        return { kind: 'clone', targetId: cl ? cl.id : null, dist: +charHits[0].distance.toFixed(2) };
      }
      const hitActor = [...this.actors.values()].find((a) => a.avatar.group === owner);
      return {
        kind: 'chameleon',
        targetId: hitActor ? hitActor.id : null,
        dist: +charHits[0].distance.toFixed(2),
      };
    }
    if (mapHits.length) {
      const s = sampleSurfaceAtHit(mapHits[0]);
      return { kind: 'map', targetId: null, dist: +mapHits[0].distance.toFixed(2), hex: s.hex };
    }
    return { kind: 'none', targetId: null, dist: null, hex: null };
  }

  sampleBehindEntity(id) {
    const a = this.actors.get(id || this.localId);
    if (!a) return null;
    const bg = this.sampleBgBehind(a);
    const bodyRgb = a.role === 'chameleon' ? a.avatar.averageRgb() : null;
    const fin = a.role === 'chameleon' ? a.avatar.finish : null;
    return {
      bgRgb: bg.rgb,
      bgHex: bg.hex || rgbToHex(bg.rgb[0], bg.rgb[1], bg.rgb[2]),
      bgRough: +bg.rough.toFixed(2),
      bgMetal: +bg.metal.toFixed(2),
      bodyRgb,
      bodyRough: fin ? +fin.rough.toFixed(2) : null,
      bodyMetal: fin ? +fin.metal.toFixed(2) : null,
      blend: Math.round(a.blend || 0),
    };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this._onResize);
    removeEventListener('keydown', this._onKeyDown);
    removeEventListener('keyup', this._onKeyUp);
    removeEventListener('pointermove', this._onPointerMove);
    removeEventListener('pointerup', this._onPointerUp);
    this.renderer.domElement.removeEventListener('wheel', this._onWheel);
    this.cleanupMatch();
    this.fpShotgun.dispose();
    this.showAvatar.dispose();
    if (this.env?.rt) this.env.rt.dispose();
    if (this.brushOuterMat) this.brushOuterMat.dispose();
    if (this.brushInnerMat) this.brushInnerMat.dispose();
    if (this.brushNibMat) this.brushNibMat.dispose();
    this.renderer.dispose();
  }
}
