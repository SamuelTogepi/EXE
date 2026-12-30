import * as THREE from 'three';
import { BOSS_TAUNTS, BREACH_NAMES, CHAPTERS, CITIZENS, EXE_BARKS, LAST_STAGE, RING_RUN_QUIPS, S, SHARD_REWARDS, unlockedForStage } from '../data/campaign';
import { ACTIVE_POWER_MAP, ALL_ACTIVE_POWER_IDS, MAX_AETHERIUM } from '../data/powers';
import { sound as audioManager } from '../engine/Sound';
import {
  ActivePowerId,
  CampaignState,
  Expression,
  GameSettings,
  HudSnapshot,
  InputState,
  MapMarker,
  QuestEntry,
} from '../types/game';
import { AtmosphereFX } from './AtmosphereFX';
import { Character, ExeDouble, makeCharacter } from './Characters';
import { CityLife } from './CityVisuals';
import { CombatDirector } from './CombatDirector';
import { BLAST_RADIUS, COMMAND_RANGE, CommandLinks, Detonations, ELITE_ORDER, EliteKind, ELITES, makeEliteMark } from './Elites';
import { energyTime, makeIceMaterial } from './EnergyMaterials';
import { ExeRig } from './ExeModel';
import { DamageTextPool, HpBar, makeReticle, makeSlash, makeWaypointBeacon, PillarFlashPool, ProjectileAssets, ShockwavePool, softDot, Trail } from './FX3D';
import { Hazards } from './Hazards';
import { LanAI } from './LanAI';
import { leadOffset, NavGrid } from './NavGrid';
import { cullSectors } from './Sectors';
import { SkySystem } from './Sky';
import { tuneRenderer } from './ToonKit';
import { buildVeil, VeilIsland, VeilWorld } from './Veil';
import { Weather } from './Weather';
import { buildWorld, Collider, districtAt, ROADS, WORLD_HALF, WorldData, WorldObject } from './WorldBuilder';
import { buildNewYearSet, NewYearSet } from './NewYearSet';
import { SeasonHooks, SeasonOne } from './SeasonOne';
import { SkeletalArmFX } from './SkeletalArm';
import { ZXPowersFX } from './ZXPowersFX';
import { SEASON1_MISSIONS } from '../data/season1';
import { MODEL_ZX_TAUNTS } from '../data/modelzx';

type Slots = [ActivePowerId, ActivePowerId, ActivePowerId, ActivePowerId];
type EnemyKind = 'skirmisher' | 'sentinel' | 'warden' | 'wisp' | 'brute' | 'vex_boss' | 'corvus_boss' | 'null_boss' | 'drum_boss' | 'echo' | 'zx_boss';
type ProjKind = 'slab' | 'bolt' | 'beam' | 'pyro' | 'arctic' | 'orb' | 'pillar' | 'feather';

export interface Game3DOptions {
  mode: 'campaign' | 'sandbox';
  aetherium: number;
  equipped: Slots;
  campaign: CampaignState;
  shards: number;
  upgrades: Record<string, number>;
  settings: GameSettings;
}

export interface EngineCallbacks3D {
  onHudUpdate: (hud: HudSnapshot) => void;
  onTriggerDialogue: (dialogueId: string) => void;
  onProgress: (campaign: CampaignState, shards: number, aetherium: number) => void;
  onVictory: (score: number) => void;
  onPlayerDefeated: () => void;
  onLoreCollected: (title: string, text: string) => void;
  onOpenUpgrades: () => void;
}

interface Enemy {
  id: string;
  kind: EnemyKind;
  group: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  facing: number;
  hitFlash: number;
  frozen: number;
  bound: number;
  burn: number;
  burnTick: number;
  telegraph: number;
  telegraphKind: string;
  attackCd: number;
  dashT: number;
  phase: number;
  stagger: number;
  shielded: boolean;
  dead: boolean;
  respawn: number;
  home: THREE.Vector3;
  temporary: boolean;
  remove: boolean;
  char: Character;
  strike: number;
  windup: number;
  lastPos: THREE.Vector3;
  hpBar: HpBar | null;
  height: number;
  diveTarget: THREE.Vector3 | null;
  warn: THREE.Mesh | null;
  addsSpawned: boolean;
  poise: number;
  maxPoise: number;
  resistUntil: number;
  lastMove: string;
  chain: number;
  lostT: number;
  lastHurt: number;
  elite: EliteKind | null;
  size: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  owner: 'player' | 'enemy';
  kind: ProjKind;
  damage: number;
  life: number;
  radius: number;
  piercing: boolean;
  hitIds: Set<string>;
  color: number;
}

interface Particle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

const GRAVITY = -24;
const RUN_SPEED = 8.5;
const SPRINT_SPEED = 14.5;
const FLY_SPEED = 15;
const STEP = 0.7;
const MAXP = 700;
const RING_TIME_LIMIT = 60;
const DODGE_TIME = 0.34;
const PYLON_TIME = 14;
const BOSS_POISE: Partial<Record<EnemyKind, number>> = { corvus_boss: 480, drum_boss: 480, null_boss: 620, vex_boss: 760, zx_boss: 950 };
const SIEGE_POS = new THREE.Vector3(23, 0, 125);
const ECHO_PATH: Array<[number, number]> = [[-79, 23], [-45, 23], [-45, -45], [23, -45], [57, -45], [57, 23], [57, 57], [23, 57], [23, 91], [-45, 91], [-45, 57], [-79, 57]];

const BOSS_INFO: Record<string, { name: string; title: string }> = {
  vex_boss: { name: 'VEX', title: 'THE PALE CONDUCTOR' },
  corvus_boss: { name: 'CORVUS VALE', title: 'THE IRON WING' },
  null_boss: { name: 'NULL', title: 'WHAT YOU LEFT BEHIND' },
  drum_boss: { name: 'THE PERCUSSIONIST', title: 'VEX’S RHYTHM SECTION' },
  zx_boss: { name: 'MEGA MAN MODEL ZX', title: 'THE PERFECT PROTECTOR' },
};
const isBoss = (k: EnemyKind) => k.endsWith('_boss');

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Game3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private container: HTMLElement;
  private world: WorldData;
  private rig: ExeRig;
  private life: CityLife;
  private castT = 0;
  /** Consecutive losses to a boss; softens the next attempt (not on Anti-Hero). */
  private losses = 0;
  private hint: 'move' | 'strike' | 'blast' | 'dodge' | 'guard' | 'wall' | null = null;
  private taught = new Set<string>();
  private resScale = 1;
  private slowT = 0;
  private fastT = 0;
  private cityRoot = new THREE.Group();
  private veil: VeilWorld;
  private inVeil = false;
  private veilLast: VeilIsland;
  private memories = 0;
  private nullSpawned = false;
  private zxSpawned = false;
  private skeletalArm: SkeletalArmFX;
  private newYearSet: NewYearSet;
  private seasonOne: SeasonOne;
  private zxFx: ZXPowersFX;
  private zxDuel = false;
  private zxArena = { x: 0, z: 0, r: 33 };
  private zxHasteT = 0;
  private zxVortexT = 0;
  private zxChillT = 0;
  private zxCd: Record<string, number> = {};
  private zxMedalShown = false;
  private pylonRun: { o: WorldObject; t: number; wave: number } | null = null;
  private siege: { wave: number; ids: string[]; rest: number } | null = null;
  private sigilGuards = new Map<string, string[]>();
  private echoLeg = 0;
  private bolts: Array<{ line: THREE.Line; t: number }> = [];
  private lifted: { e: Enemy | null; slab: THREE.Mesh | null; t: number; target: Enemy | null } | null = null;
  private clones: Array<{ body: ExeDouble; pos: THREE.Vector3; facing: number; t: number; cd: number; swing: number; step: number }> = [];
  private hazards: Hazards;
  private drops: Array<{ mesh: THREE.Mesh; pos: THREE.Vector3; vy: number; t: number; heal: number }> = [];
  private danger = 0;
  private input: InputState;
  private cb: EngineCallbacks3D;
  private settings: GameSettings;
  private sandbox: boolean;
  private sky: SkySystem;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private fog: THREE.Fog;
  private dmgText: DamageTextPool;
  private shockwaves!: ShockwavePool;
  private pillarFlashes!: PillarFlashPool;
  private trail = new Trail(0x59d8ff);
  private projAssets = new ProjectileAssets();
  private waypoint: THREE.Group;
  private reticle: THREE.Mesh;
  private slash: THREE.Mesh;
  private iceMat = makeIceMaterial();

  // Campaign
  private campaign: CampaignState;
  private shards: number;
  private upgrades: Record<string, number>;
  private unlocked: Set<ActivePowerId>;
  private rivalSpawned = false;
  private vexSpawned = false;
  private rivalIntroShown = false;
  private vexIntroShown = false;
  private autosaveT = 0;

  // Player
  private pos = V(0, 0, 30);
  private vel = V();
  private facing = Math.PI;
  private grounded = true;
  private coyote = 0;
  private jumpsLeft = 2;
  private hp = 100;
  private aetherium: number;
  private heavenMode = false;
  private regenT = 0;
  private invuln = 0;
  private flying = false;
  private runT = 0;
  private chargeTime = 0;
  private supercharged = false;
  private meleeT = 0;
  private meleeCd = 0;
  private meleeStep = 0;
  private meleeReset = 0;
  private blastT = 0;
  private lashT = -1;
  private dodgeT = 0;
  private dodgeCd = 0;
  private dodgeDir = V();
  private phaseT = 0;
  private diving = false;
  private wall: THREE.Vector3 | null = null;
  private wallT = 0;
  private wallRunning = false;
  private stepT = 0;
  private shieldActive = false;
  private parryWindow = 0;
  private stealthT = 0;
  private absorbT = 0;
  private scanT = 0;
  private scanCd = 0;
  private expression: Expression = 'neutral';
  private exprT = 0;
  private grapple: { target: THREE.Vector3; t: number } | null = null;
  private checkpoint = V(0, 0, 30);
  private dead = false;
  private god = false; // QA-only (debug hook)
  private equipped: Slots;
  private cooldowns: Record<ActivePowerId, number>;
  private combo = 0;
  private comboDecay = 0;
  private synergy: { title: string; color: string; t: number } | null = null;
  private toast: { text: string; t: number } | null = null;
  private score = 0;
  private aimTarget: Enemy | null = null;

  // Camera
  private camYaw = 0;
  private camPitch = 0.24;
  private camDist = 7.8;
  private camPos = V();
  private lastDrag = -10;
  private dragId: number | null = null;
  private lastPX = 0;
  private lastPY = 0;
  private shakeT = 0;
  private shakeI = 0;
  private hitstop = 0;

  // Entities & FX
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private particleData: Particle[] = [];
  private particleGeo: THREE.BufferGeometry;
  private particlePos: Float32Array;
  private particleCol: Float32Array;
  private chrono: { pos: THREE.Vector3; r: number; t: number; mesh: THREE.Mesh } | null = null;
  private blackHole: { pos: THREE.Vector3; r: number; t: number; mesh: THREE.Mesh } | null = null;
  private scanRing: THREE.Mesh | null = null;
  private chainLine: THREE.Line | null = null;
  private chainT = 0;

  // Open-world systems
  private breach: { pos: THREE.Vector3; mesh: THREE.Group; spawned: boolean; ids: string[] } | null = null;
  private breachTimer = 35;
  private ringRun: { idx: number; time: number } | null = null;
  private interactTarget: WorldObject | null = null;
  private enemySeq = 0;
  private atmosphere: AtmosphereFX;
  private weather: Weather;
  private rainTold = false;
  private director = new CombatDirector();
  private nav: NavGrid;
  private dodgeReadyAt = new Map<string, number>();
  private fogNear = 0;
  private cullT = 0;
  private fogFar = 0;
  private lanAI = new LanAI();
  private lanFollow = true;
  private lanLine = 'On your six, EXE.';
  private lanAlert = false;
  private lanSyncLine: THREE.Line | null = null;
  private lanSyncT = 0;
  private twinIntro = false;
  private lanStoryTold = false;

  private time = 0;
  private raf = 0;
  private lastNow = performance.now();
  private paused = false;
  private slowMo = false;
  private hudT = 0;
  private fps = 60;
  private disposed = false;

  constructor(container: HTMLElement, input: InputState, opts: Game3DOptions, callbacks: EngineCallbacks3D) {
    this.container = container;
    this.input = input;
    this.cb = callbacks;
    this.settings = opts.settings;
    this.sandbox = opts.mode === 'sandbox';
    this.aetherium = Math.max(0, Math.min(MAX_AETHERIUM, opts.aetherium));
    this.equipped = [...opts.equipped];
    this.campaign = JSON.parse(JSON.stringify(opts.campaign)) as CampaignState;
    this.shards = opts.shards;
    this.upgrades = { ...opts.upgrades };
    this.unlocked = new Set(unlockedForStage(this.campaign.stage, this.sandbox));
    this.cooldowns = ALL_ACTIVE_POWER_IDS.reduce((a, id) => { a[id] = 0; return a; }, {} as Record<ActivePowerId, number>);
    const quality = this.settings.quality;
    const gq: 'low' | 'medium' | 'high' = quality === 'low' ? 'low' : quality === 'medium' ? 'medium' : 'high';

    this.renderer = tuneRenderer(new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance' }));
    this.applyPixelRatio();
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = quality !== 'low' && this.settings.shadowQuality !== 'off';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    el.style.display = 'block';
    container.appendChild(el);

    this.scene = new THREE.Scene();
    this.fog = new THREE.Fog(0xffd9a8, quality === 'low' ? 62 : 105, quality === 'low' ? 245 : 420);
    this.scene.fog = this.fog;
    this.camera = new THREE.PerspectiveCamera(60, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 1200);

    this.hemi = new THREE.HemisphereLight(0xe4f0ff, 0x6b70a8, 1.48);
    this.scene.add(this.hemi);
    this.scene.add(new THREE.AmbientLight(0x9cb0ff, 0.45));
    // Cool opposite rim fill light for cinematic Rockstar character separation
    const rimFill = new THREE.DirectionalLight(0x70beff, 0.58);
    rimFill.position.set(-40, 28, -50);
    this.scene.add(rimFill);
    this.sun = new THREE.DirectionalLight(0xffe0b3, 1.6);
    this.sun.castShadow = quality !== 'low';
    const sm = this.settings.shadowQuality === 'high' ? 4096 : gq === 'high' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sm, sm);
    const sc = this.sun.shadow.camera;
    sc.left = -58; sc.right = 58; sc.top = 58; sc.bottom = -58; sc.near = 1; sc.far = 250;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);

    this.sky = new SkySystem(this.scene, gq);
    this.world = buildWorld(this.cityRoot, gq);
    this.scene.add(this.cityRoot);
    this.veil = buildVeil(this.scene, this.world.colliders, gq);
    this.veilLast = this.veil.islands[0];
    this.rig = new ExeRig();
    this.scene.add(this.rig.group, this.rig.cape.object);
    this.hazards = new Hazards(this.scene);
    this.life = new CityLife(this.cityRoot, ROADS, WORLD_HALF, this.world.colliders, gq);
    this.atmosphere = new AtmosphereFX(this.scene, gq);
    this.newYearSet = buildNewYearSet(gq);
    this.world.colliders.push(...this.newYearSet.colliders);
    this.scene.add(this.newYearSet.group);
    this.zxFx = new ZXPowersFX(this.scene);
    this.skeletalArm = new SkeletalArmFX(this.scene);
    this.skeletalArm.onErupt = (at) => {
      this.shake(0.5, 0.55);
      this.burst(at.clone().setY(0.5), 0x9b8a72, 46, 10);
      audioManager.playSfx('land_heavy');
    };
    this.skeletalArm.onExtended = (at, mode) => {
      audioManager.playSfx('melee_heavy');
      if (mode === 'shield' || Math.hypot(this.pos.x - at.x, this.pos.z - at.z) > 3.6 || this.pos.y > 7) return;
      const hurt = this.hp;
      this.damagePlayer(mode === 'grab' ? 14 : 20, at);
      if (mode === 'grab' && this.hp < hurt) { this.vel.set(0, 15, 0); this.grounded = false; this.showToast('THE ARM THROWS YOU. RECOVER IN THE AIR'); }
    };
    this.nav = new NavGrid(this.world.colliders, WORLD_HALF);
    this.seasonOne = new SeasonOne(this.scene, this.seasonHooks(), this.campaign.season1, this.campaign.stage >= LAST_STAGE);
    this.weather = new Weather(this.scene, gq);
    if (this.settings.viewDistance === 'near') { this.fog.near *= 0.7; this.fog.far *= 0.65; }
    this.fogNear = this.fog.near;
    this.fogFar = this.fog.far;

    this.particlePos = new Float32Array(MAXP * 3);
    this.particleCol = new Float32Array(MAXP * 3);
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePos, 3));
    this.particleGeo.setAttribute('color', new THREE.BufferAttribute(this.particleCol, 3));
    const pts = new THREE.Points(this.particleGeo, new THREE.PointsMaterial({ size: 0.42, map: softDot(), vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false;
    this.scene.add(pts);

    this.dmgText = new DamageTextPool(this.scene);
    this.shockwaves = new ShockwavePool(this.scene);
    this.pillarFlashes = new PillarFlashPool(this.scene);
    this.scene.add(this.trail.mesh);
    this.links = new CommandLinks(this.scene);
    this.blasts = new Detonations(this.scene);
    this.waypoint = makeWaypointBeacon();
    this.scene.add(this.waypoint);
    this.reticle = makeReticle();
    this.scene.add(this.reticle);
    this.slash = makeSlash();
    this.scene.add(this.slash);

    this.pos.copy(this.world.playerSpawn);
    this.checkpoint.copy(this.world.playerSpawn);
    this.restoreCampaign();
    this.hp = this.maxHp();
    const elites = this.elitesAllowed();
    // Season 1 opens on a street party: roaming Riftborn stay out of the Plaza until the season is over
    const party = !this.sandbox && this.campaign.stage >= LAST_STAGE && this.campaign.season1.mission < SEASON1_MISSIONS.length;
    this.world.enemySpawns.forEach((s, i) => (party && Math.hypot(s.x, s.z) < 58) || this.spawnEnemy(s.kind, s.x, s.z, false, undefined, elites && i % 8 === 5 ? ELITE_ORDER[(i >> 3) % 3] : null));

    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerUp);
    el.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('resize', this.onResize);

    audioManager.setMusic('explore');
    this.showToast(this.sandbox ? 'VEIL SIMULATOR — ALL POWERS UNLOCKED' : CHAPTERS[Math.min(this.campaign.stage, LAST_STAGE)].title.toUpperCase());
    this.emitHud();
    this.renderer.compile(this.scene, this.camera);
    this.loop();
  }

  // ================= Public API =================
  public dispose() {
    this.disposed = true;
    audioManager.setRain(0);
    cancelAnimationFrame(this.raf);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerUp);
    el.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.onResize);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.renderer.dispose();
    if (el.parentElement === this.container) this.container.removeChild(el);
  }
  public updateSettings(s: GameSettings) { this.settings = s; this.applyPixelRatio(); }
  public setPaused(p: boolean) { this.paused = p; if (p) this.lastNow = performance.now(); }
  public setSlowMoWheel(a: boolean) { this.slowMo = a; }
  public setHeavenMode(on: boolean) {
    this.heavenMode = on;
    this.showToast(on ? 'HEAVEN CONDITION: UNLIMITED AETHERIUM (∞)' : 'NORMAL REALITY: FINITE AETHERIUM');
    this.emitHud();
  }
  public setEquippedSlots(s: Slots) { this.equipped = [...s]; this.emitHud(); }
  public triggerPowerById(id: ActivePowerId) { this.activatePower(id); }
  /** Right-stick / external camera input (radians-ish per call). */
  public addCameraDelta(dx: number, dy: number) {
    const s = this.settings.cameraSensitivity || 1;
    this.camYaw -= dx * s;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * s * (this.settings.cameraInvertY ? -1 : 1), -0.1, 1.2);
    if (Math.abs(dx) + Math.abs(dy) > 0.001) this.lastDrag = this.time;
  }
  public setUpgrades(u: Record<string, number>, shards: number) {
    this.upgrades = { ...u };
    this.shards = shards;
    this.hp = Math.min(this.maxHp(), this.hp + 20);
    this.emitHud();
  }
  public getMapRects(): Array<[number, number, number, number]> {
    return this.world.colliders.filter((c) => c.topY >= 4 && (c.bottomY ?? 0) < 12 && (c.maxX - c.minX) > 3).map((c) => [c.minX, c.minZ, c.maxX, c.maxZ]);
  }
  private mercy() { return this.settings.difficulty === 'antihero' ? 1 : Math.max(0.45, 1 - 0.14 * Math.max(0, this.losses - 1)); }
  public respawn() {
    if (this.enemies.some((e) => isBoss(e.kind) && !e.dead)) this.losses++;
    this.dead = false;
    this.hp = this.maxHp();
    this.pos.copy(this.checkpoint).add(V(1.5, 0, 1.5));
    this.vel.set(0, 0, 0);
    this.flying = false;
    this.diving = false;
    this.grapple = null;
    this.invuln = 2;
    for (const e of this.enemies) {
      if (isBoss(e.kind) && !e.dead) {
        e.remove = true;
        this.scene.remove(e.group);
        if (e.warn) this.scene.remove(e.warn);
        if (e.kind === 'vex_boss') this.vexSpawned = false;
        else if (e.kind === 'corvus_boss') this.rivalSpawned = false;
        else if (e.kind === 'null_boss') this.nullSpawned = false;
        else if (e.kind === 'zx_boss') this.zxSpawned = false;
      }
      if (e.temporary && !e.dead && !e.remove) { e.remove = true; this.scene.remove(e.group); }
    }
    this.enemies = this.enemies.filter((e) => !e.remove);
    this.zxVortexT = this.zxChillT = 0;
    this.zxFx.clear();
    this.skeletalArm.clear();
    this.seasonOne.onRespawn();
    this.siege = null;
    this.pylonRun = null;
    this.lifted = null;
    this.endDelivery();
    this.blasts.clear();
    this.sigilGuards.clear();
    this.dropClones();
    if (this.inVeil) this.pos.set(this.veilLast.x, this.veilLast.y + 0.1, this.veilLast.z);
    this.hazards.clear();
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles = [];
    if (this.breach) this.breach.spawned = false;
    audioManager.setMusic('explore');
    this.showToast(this.mercy() < 1 ? `PIKE: “Patched your suit! You’ll take ${Math.round((1 - this.mercy()) * 100)}% less damage.”` : 'BACK ON YOUR FEET');
  }
  public saveNow() { this.saveProgress(); }
  public fastTravel(checkpointId: string) {
    if (this.delivery) this.endDelivery('DELIVERY CANCELLED');
    const o = this.world.objects.find((w) => w.id === checkpointId && w.kind === 'checkpoint');
    if (!o || !o.activated) return;
    if (this.vexSpawned || this.rivalSpawned || this.zxSpawned || this.seasonOne.inFight || this.inVeil || this.siege || this.pylonRun) { this.showToast('CAN’T FAST TRAVEL RIGHT NOW'); return; }
    this.pos.copy(o.pos).add(V(2, 0, 2));
    this.vel.set(0, 0, 0);
    this.flying = false;
    this.checkpoint.copy(o.pos);
    this.camPos.copy(this.pos).add(V(0, 6, 10));
    audioManager.playSfx('teleport');
    this.burst(this.pos.clone().add(V(0, 1.2, 0)), 0x38bdf8, 20, 6);
    this.showToast(`FAST TRAVEL: ${o.label}`);
    this.saveProgress();
  }

  /** QA hook (only exposed to window when the URL has ?debug). */
  public debug(cmd: string, ...args: number[]): unknown {
    if (cmd === 'stage') {
      this.campaign.stage = args[0];
      this.unlocked = new Set(unlockedForStage(args[0], this.sandbox));
    } else if (cmd === 'tp') {
      this.pos.set(args[0], args[1], args[2]);
      this.vel.set(0, 0, 0);
      this.camPos.set(0, 0, 0);
    } else if (cmd === 'heaven') this.heavenMode = true;
    else if (cmd === 'breach') this.breachTimer = 0;
    else if (cmd === 'god') this.god = true;
    else if (cmd === 'damageBoss') {
      const b = this.enemies.find((e) => isBoss(e.kind) && !e.dead);
      if (b) this.damageEnemy(b, args[0] ?? 100, V(), true);
    } else if (cmd === 'killNear') {
      for (const e of this.enemies) if (!e.dead && e.pos.distanceTo(this.pos) < (args[0] ?? 40)) this.damageEnemy(e, 99999, V(), true);
    }
    return {
      pos: [+this.pos.x.toFixed(2), +this.pos.y.toFixed(2), +this.pos.z.toFixed(2)],
      grounded: this.grounded,
      flying: this.flying,
      hp: Math.round(this.hp),
      aetherium: Math.floor(this.aetherium),
      stage: this.campaign.stage,
      inVeil: this.inVeil,
      kills: this.campaign.kills,
      shards: this.shards,
      enemiesAlive: this.enemies.filter((e) => !e.dead).length,
      bosses: this.enemies.filter((e) => isBoss(e.kind) && !e.dead).map((e) => `${e.kind}:${Math.round(e.hp)}`),
      projectiles: this.projectiles.length,
      particles: this.particleData.length,
      fps: this.fps,
      unlocked: Array.from(this.unlocked),
      breach: !!this.breach,
      breachPos: this.breach ? [Math.round(this.breach.pos.x), 0, Math.round(this.breach.pos.z)] : null,
      breachSpawned: !!this.breach?.spawned,
      ringRun: this.ringRun ? this.ringRun.idx : null,
      civilians: this.campaign.civilians.length,
      brutes: this.enemies.filter((e) => e.kind === 'brute' && !e.dead).length,
      cam: [+this.camera.position.x.toFixed(1), +this.camera.position.y.toFixed(1), +this.camera.position.z.toFixed(1)],
      camYaw: +this.camYaw.toFixed(2),
      nearColliders: this.world.colliders.filter((c) => Math.abs((c.minX + c.maxX) / 2 - this.pos.x) < 14 && Math.abs((c.minZ + c.maxZ) / 2 - this.pos.z) < 14).map((c) => [c.minX, c.maxX, c.minZ, c.maxZ, c.topY].map((v) => Math.round(v * 10) / 10)),
      frozen: this.campaign.plasmaFrozen.length,
      sigils: this.campaign.sigils.length,
      crystals: this.campaign.crystals.length,
      paused: this.paused,
      arcticCd: +this.cooldowns.arctic_breath.toFixed(2),
      time: +this.time.toFixed(2),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  // ================= Derived stats (upgrades) =================
  private up(id: string) { return this.upgrades[id] || 0; }
  private maxHp() { return 100 + 20 * this.up('frame'); }
  private costMult() { return 1 - 0.1 * this.up('efficiency'); }
  private dmgMult() { return 1 + 0.12 * this.up('force'); }
  private parryWin() { return 0.32 + 0.1 * this.up('cape'); }
  private guardMult() { return 0.35 - 0.07 * this.up('cape'); }

  // ================= Input =================
  private onPointerDown = (e: PointerEvent) => {
    if (this.dragId !== null) return;
    this.dragId = e.pointerId;
    this.lastPX = e.clientX;
    this.lastPY = e.clientY;
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerId !== this.dragId) return;
    const s = this.settings.cameraSensitivity || 1;
    this.camYaw -= (e.clientX - this.lastPX) * 0.0055 * s;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + (e.clientY - this.lastPY) * 0.0042 * s, -0.1, 1.2);
    this.lastPX = e.clientX;
    this.lastPY = e.clientY;
    this.lastDrag = this.time;
  };
  private onPointerUp = (e: PointerEvent) => { if (e.pointerId === this.dragId) this.dragId = null; };
  private onWheel = (e: WheelEvent) => { this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.02, 5, 22); };
  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  };
  private applyPixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    const q = this.settings.quality;
    const userScale = this.settings.renderScale ?? 1;
    this.renderer.setPixelRatio((q === 'low' ? 1 : q === 'medium' ? Math.min(dpr, 1.5) : Math.min(dpr, 2)) * this.resScale * userScale);
  }

  // ================= Campaign =================
  private restoreCampaign() {
    const c = this.campaign;
    for (const o of this.world.objects) {
      if ((o.kind === 'crystal' && c.crystals.includes(o.id)) || (o.kind === 'lore' && c.lore.includes(o.id)) || (o.kind === 'civilian' && c.civilians.includes(o.id))) {
        o.activated = true;
        o.mesh.visible = false;
      } else if ((o.kind === 'sigil' && (c.sigils.includes(o.id) || c.stage > S.SIGILS))) {
        o.activated = true;
        this.paintSigil(o);
      } else if (o.kind === 'pylon' && (c.pylons.includes(o.id) || c.stage > S.BLACKOUT)) {
        o.activated = true;
        this.lightPylon(o);
      } else if (o.kind === 'plasma' && (c.plasmaFrozen.includes(o.id) || c.stage > S.POOLS)) {
        o.activated = true;
        (o.mesh as THREE.Mesh).material = this.iceMat;
      } else if (o.kind === 'checkpoint' && c.checkpoints.includes(o.id)) {
        o.activated = true;
        this.paintCheckpoint(o);
      }
    }
    if (c.pos && !this.sandbox) {
      this.pos.set(c.pos[0], c.pos[1], c.pos[2]);
      this.checkpoint.copy(this.pos);
    }
    if (c.rivalDefeated) this.rivalIntroShown = true;
  }

  private saveProgress() {
    if (this.sandbox) return;
    if (!this.inVeil) this.campaign.pos = [Math.round(this.checkpoint.x * 10) / 10, Math.round(this.checkpoint.y * 10) / 10, Math.round(this.checkpoint.z * 10) / 10];
    this.cb.onProgress(JSON.parse(JSON.stringify(this.campaign)) as CampaignState, this.shards, Math.floor(this.aetherium));
  }

  private completeStage(stage: number) {
    if (this.sandbox || this.campaign.stage !== stage) return;
    const ch = CHAPTERS[stage];
    this.campaign.stage = stage + 1;
    this.unlocked = new Set(unlockedForStage(this.campaign.stage, false));
    audioManager.playSfx('victory');
    if (ch.unlocksOnComplete.length) {
      const names = ch.unlocksOnComplete.map((p) => ACTIVE_POWER_MAP[p]?.shortLabel || p).join(' + ');
      this.triggerSynergy(`POWER UNLOCKED: ${names}`, '#fbbf24');
    }
    window.setTimeout(() => this.showToast(CHAPTERS[Math.min(this.campaign.stage, LAST_STAGE)].title.toUpperCase()), 2200);
    this.saveProgress();
    this.checkAutoAdvance();
  }

  private checkAutoAdvance() {
    const c = this.campaign;
    if (c.stage === S.POOLS && c.plasmaFrozen.length >= 3) { this.cb.onTriggerDialogue('relay_frozen'); this.completeStage(S.POOLS); }
    else if (c.stage === S.BLACKOUT && c.pylons.length >= 3) { this.cb.onTriggerDialogue('blackout_done'); this.completeStage(S.BLACKOUT); }
    else if (c.stage === S.SIGILS && c.sigils.length >= 3) { this.cb.onTriggerDialogue('sigils_done'); this.completeStage(S.SIGILS); }
  }

  private chapterTitle(): string { return this.seasonOne.mission?.title ?? CHAPTERS[Math.min(this.campaign.stage, LAST_STAGE)].title; }
  private objectiveText(): string {
    if (this.delivery) return `Deliver bowl ${this.delivery.i + 1} of ${this.delivery.stops.length} to the marked rooftop while it’s hot`;
    if (this.sandbox) return 'Free play. Corvus waits on the Skyway, Vex at the Spire, and NULL through the gate in the Plaza.';
    const c = this.campaign;
    switch (c.stage) {
      case S.PLAZA: return `Clear the Riftborn out of Aether Plaza (${Math.min(c.kills, 6)}/6)`;
      case S.KIRA: return 'Meet Kira Vance at the Sunken Relay (east)';
      case S.POOLS: return `Freeze the plasma pools with Arctic Breath (${c.plasmaFrozen.length}/3)`;
      case S.BLACKOUT: return this.pylonRun ? `Hold the pylon! Stay close (${Math.round((this.pylonRun.t / PYLON_TIME) * 100)}%)` : `Zap the dead pylons with Volt (${c.pylons.length}/3)`;
      case S.ECHO: return 'Catch the courier! Shoot it, chain it, or cut it off';
      case S.SIGILS: return `Break the guarded Sigil Pillars (${c.sigils.length}/3)`;
      case S.CORVUS: return 'Face Corvus Vale on the Skyway (run up the wall, or take the stairs)';
      case S.SIEGE: return this.siege ? `Hold Harborlight Market (wave ${Math.min(this.siege.wave, 3)}/3)` : 'Get to Harborlight Market (south)';
      case S.CRYSTALS: return c.crystals.length >= 5 ? 'Bring the crystals to Dr. Pike at the Plaza' : `Collect Aetherium crystals for Pike (${c.crystals.length}/5)`;
      case S.VEIL: return !this.inVeil ? 'Step through the Rift Gate in the Plaza' : this.memories < 4 ? `Gather the memory shards (${this.memories}/4)` : 'Face what is waiting for you';
      case S.VEX: return 'Stop Vex, the Pale Conductor, at Fracture Spire';
      default: if (this.seasonOne.objective()) return this.seasonOne.objective()!; return 'Free roam: rescue citizens, seal breaches, beat the Skyring Run';
    }
  }

  private objectivePos(): THREE.Vector3 | null {
    if (this.delivery) return this.delivery.stops[this.delivery.i];
    if (this.sandbox) return null;
    const c = this.campaign;
    const nearest = (kind: WorldObject['kind'], filter: (o: WorldObject) => boolean) => {
      let best: WorldObject | null = null;
      let bd = Infinity;
      for (const o of this.world.objects) {
        if (o.kind !== kind || !filter(o)) continue;
        const d = o.pos.distanceTo(this.pos);
        if (d < bd) { bd = d; best = o; }
      }
      return best ? best.pos : null;
    };
    if (this.inVeil) {
      const next = this.veil.shards.find((k) => !k.taken);
      return next ? next.pos : V(this.veil.arena.x, this.veil.arena.y, this.veil.arena.z);
    }
    if (c.stage >= LAST_STAGE) return this.seasonOne.objectivePos();
    switch (c.stage) {
      case S.PLAZA: return V(0, 0, 9);
      case S.KIRA: return this.world.objects.find((o) => o.npc === 'kira')?.pos ?? null;
      case S.POOLS: return nearest('plasma', (o) => !o.activated);
      case S.BLACKOUT: return this.pylonRun ? this.pylonRun.o.pos : nearest('pylon', (o) => !o.activated);
      case S.ECHO: return this.enemies.find((e) => e.kind === 'echo' && !e.dead)?.pos ?? null;
      case S.SIGILS: return nearest('sigil', (o) => !o.activated);
      case S.CORVUS: return this.world.corvusSpawn;
      case S.SIEGE: return SIEGE_POS;
      case S.CRYSTALS: return c.crystals.length >= 5 ? this.world.objects.find((o) => o.npc === 'pike')?.pos ?? null : nearest('crystal', (o) => !o.activated);
      case S.VEIL: return this.world.objects.find((o) => o.kind === 'gate')?.pos ?? null;
      case S.VEX: return V(0, 0, -105);
      default: return null;
    }
  }

  // ================= World helpers =================
  private groundAt(x: number, z: number, y: number): number {
    let g = 0;
    for (const c of this.world.colliders) {
      if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ && c.topY <= y + STEP && c.topY > g) g = c.topY;
    }
    return g;
  }

  private resolveCollisions() {
    const r = 0.5;
    this.wall = null;
    for (const c of this.world.colliders) {
      if (c.topY <= this.pos.y + STEP) continue;
      if (c.bottomY !== undefined && this.pos.y + 1.9 <= c.bottomY) continue;
      const ox = Math.min(this.pos.x + r - c.minX, c.maxX - (this.pos.x - r));
      const oz = Math.min(this.pos.z + r - c.minZ, c.maxZ - (this.pos.z - r));
      if (ox <= 0 || oz <= 0) continue;
      if (c.bottomY !== undefined && this.pos.y < c.bottomY && this.vel.y > 0 && this.pos.y + 1.9 > c.bottomY) {
        this.pos.y = c.bottomY - 1.9;
        this.vel.y = 0;
        continue;
      }
      if (ox < oz) {
        const s = this.pos.x < (c.minX + c.maxX) / 2 ? -1 : 1;
        this.pos.x += s * ox;
        if (c.topY > 5) this.wall = V(s, 0, 0);
      } else {
        const s = this.pos.z < (c.minZ + c.maxZ) / 2 ? -1 : 1;
        this.pos.z += s * oz;
        if (c.topY > 5) this.wall = V(0, 0, s);
      }
    }
    if (this.rivalSpawned && this.pos.y > 9.8 && !this.sandbox) {
      this.pos.x = THREE.MathUtils.clamp(this.pos.x, -74, 74);
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, -166.4, -153.6);
      this.pos.y = Math.min(this.pos.y, 24);
    } else if (this.vexSpawned && !this.sandbox) {
      const dx = this.pos.x;
      const dz = this.pos.z + 105;
      const d = Math.hypot(dx, dz);
      if (d > 27.4 && d < 34) { this.pos.x = (dx / d) * 27.4; this.pos.z = -105 + (dz / d) * 27.4; }
      this.pos.y = Math.min(this.pos.y, 22);
    } else if (this.zxSpawned) {
      const { x, z, r } = this.zxArena;
      const d = Math.hypot(this.pos.x - x, this.pos.z - z);
      if (d > r) { this.pos.x = x + ((this.pos.x - x) / d) * r; this.pos.z = z + ((this.pos.z - z) / d) * r; }
      this.pos.y = Math.min(this.pos.y, 22);
    }
    const b = this.world.bounds;
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -b, b);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -b, b);
    if (!this.inVeil) this.pos.y = Math.min(this.pos.y, 95);
  }

  private pointInSolid(p: THREE.Vector3): boolean {
    for (const c of this.world.colliders) {
      if (p.x > c.minX && p.x < c.maxX && p.z > c.minZ && p.z < c.maxZ && p.y < c.topY && p.y > (c.bottomY ?? -1)) return true;
    }
    return false;
  }

  /** Ray vs building boxes for camera collision. Returns fraction along the ray. */
  private rayClip(from: THREE.Vector3, to: THREE.Vector3): number {
    const d = to.clone().sub(from);
    let best = 1;
    const len = d.length() + 2;
    for (const c of this.world.colliders) {
      if (c.topY < 2.5) continue;
      const cx = (c.minX + c.maxX) / 2;
      const cz = (c.minZ + c.maxZ) / 2;
      if (Math.abs(cx - from.x) > len + (c.maxX - c.minX) || Math.abs(cz - from.z) > len + (c.maxZ - c.minZ)) continue;
      const mn = [c.minX - 0.25, (c.bottomY ?? -5), c.minZ - 0.25];
      const mx = [c.maxX + 0.25, c.topY + 0.25, c.maxZ + 0.25];
      const o = [from.x, from.y, from.z];
      const dd = [d.x, d.y, d.z];
      let t0 = 0;
      let t1 = 1;
      let hit = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(dd[a]) < 1e-6) {
          if (o[a] < mn[a] || o[a] > mx[a]) { hit = false; break; }
        } else {
          let ta = (mn[a] - o[a]) / dd[a];
          let tb = (mx[a] - o[a]) / dd[a];
          if (ta > tb) { const t = ta; ta = tb; tb = t; }
          t0 = Math.max(t0, ta);
          t1 = Math.min(t1, tb);
          if (t0 > t1) { hit = false; break; }
        }
      }
      if (hit && t0 > 0.02 && t0 < best) best = t0;
    }
    return best;
  }

  private forwardDir(): THREE.Vector3 { return V(Math.sin(this.facing), 0, Math.cos(this.facing)); }
  private camForward(): THREE.Vector3 { return V(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)); }
  private chest(): THREE.Vector3 { return this.pos.clone().add(V(0, 1.3, 0)); }
  private enemyCenter(e: Enemy): THREE.Vector3 { return e.pos.clone().add(V(0, e.height * 0.55, 0)); }

  private findTarget(dir: THREE.Vector3, range = 40, minDot = 0.5): Enemy | null {
    const c = this.chest();
    const cands: Array<{ e: Enemy; score: number }> = [];
    for (const e of this.enemies) {
      if (e.dead || e.remove) continue;
      const to = this.enemyCenter(e).sub(c);
      const d = to.length();
      if (d > range) continue;
      const flat = V(to.x, 0, to.z).normalize();
      const dot = flat.dot(dir);
      if (dot < minDot && d > 3) continue;
      cands.push({ e, score: d * (1.6 - dot) });
    }
    cands.sort((a, b) => a.score - b.score);
    // Line-of-sight: never soft-lock onto Riftborn hidden behind buildings
    for (let i = 0; i < Math.min(cands.length, 4); i++) {
      if (this.rayClip(c, this.enemyCenter(cands[i].e)) > 0.97) return cands[i].e;
    }
    return null;
  }

  /** Aim direction: soft-lock to the best target, else camera forward. Rotates EXE to face. */
  private aim(): THREE.Vector3 {
    const moving = Math.abs(this.input.moveX) + Math.abs(this.input.moveY) > 0.2;
    const base = moving ? this.forwardDir() : this.camForward();
    const t = this.aimTarget && !this.aimTarget.dead ? this.aimTarget : this.findTarget(base);
    let dir: THREE.Vector3;
    if (t) dir = this.enemyCenter(t).sub(this.chest()).normalize();
    else dir = base.clone();
    this.facing = Math.atan2(dir.x, dir.z);
    return dir;
  }

  // ================= Spawning =================
  private spawnEnemy(kind: EnemyKind, x: number, z: number, temporary: boolean, y?: number, elite: EliteKind | null = null): Enemy {
    const diff = this.settings.difficulty === 'story' ? 0.72 : this.settings.difficulty === 'antihero' ? 1.3 : 1;
    const baseHp: Record<EnemyKind, number> = { skirmisher: 70, sentinel: 65, warden: 130, wisp: 55, brute: 240, vex_boss: 2600, corvus_boss: 2300, null_boss: 2500, drum_boss: 1700, echo: 300, zx_boss: 3200 };
    const heights: Record<EnemyKind, number> = { skirmisher: 1.8, sentinel: 2.4, warden: 2.3, wisp: 2.4, brute: 3.1, vex_boss: 4, corvus_boss: 2.7, null_boss: 2, drum_boss: 4.6, echo: 2.4, zx_boss: 3.3 };
    const hp = Math.round(baseHp[kind] * diff * (elite ? ELITES[elite].hp : 1));
    // Street-level spawns are nudged out of buildings so nothing starts stuck inside a wall
    if (y === undefined) [x, z] = this.nav.nearestFree(x, z);
    const char = makeCharacter(kind);
    const group = char.group;
    const gy = y ?? this.groundAt(x, z, 100);
    group.position.set(x, gy, z);
    this.scene.add(group);
    const boss = isBoss(kind);
    let hpBar: HpBar | null = null;
    if (!boss) {
      hpBar = new HpBar();
      hpBar.sprite.position.y = heights[kind] + 0.5;
      group.add(hpBar.sprite);
    }
    const e: Enemy = {
      id: `${kind}_${this.enemySeq++}`,
      kind, group, pos: V(x, gy, z), vel: V(), hp, maxHp: hp, facing: 0, hitFlash: 0, frozen: 0, bound: 0,
      burn: 0, burnTick: 0, telegraph: 0, telegraphKind: '', attackCd: 1 + Math.random() * 1.2, dashT: 0,
      phase: 1, stagger: 0, shielded: kind === 'warden', dead: false, respawn: 0, home: V(x, gy, z),
      temporary, remove: false, char, strike: 0, windup: 1, lastPos: V(x, gy, z), hpBar,
      height: heights[kind], diveTarget: null, warn: null, addsSpawned: false, poise: BOSS_POISE[kind] ?? 0, maxPoise: BOSS_POISE[kind] ?? 0, resistUntil: 0, lastMove: '', chain: 0, lostT: 0, lastHurt: this.time,
      elite, size: elite ? 1.16 : 1,
    };
    if (elite) group.add(makeEliteMark(elite, heights[kind]));
    this.enemies.push(e);
    return e;
  }

  // ================= FX helpers =================
  private burst(pos: THREE.Vector3, color: number, count: number, speed = 5, life = 0.6) {
    const n = this.settings.reducedFlash || this.settings.effectsQuality === 'low' ? Math.ceil(count * 0.5) : count;
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      if (this.particleData.length >= MAXP) this.particleData.shift();
      const v = V(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      const l = life * (0.6 + Math.random() * 0.7);
      this.particleData.push({ pos: pos.clone(), vel: v, life: l, maxLife: l, r: c.r, g: c.g, b: c.b });
    }
  }
  private shake(i: number, t: number) {
    if (this.settings.reducedShake) return;
    this.shakeI = Math.max(this.shakeI, i);
    this.shakeT = Math.max(this.shakeT, t);
  }
  private showToast(text: string) { this.toast = { text, t: 2.8 }; }
  // ================= Noodle Run =================
  private delivery: { stops: THREE.Vector3[]; i: number; heat: number; limit: number; sum: number } | null = null;
  private legTime(from: THREE.Vector3, to: THREE.Vector3) { return 15 + from.distanceTo(to) / 6.5 + to.y * 0.12; }
  private startDelivery(o: WorldObject) {
    if (!this.sandbox && this.campaign.stage < S.KIRA) { this.showToast('MARISOL: “Clear the Plaza first, hero. Then we talk delivery.”'); return; }
    if (this.siege || this.pylonRun || this.ringRun) { this.showToast('FINISH WHAT YOU STARTED FIRST'); return; }
    const stops: THREE.Vector3[] = [];
    let from = o.pos;
    for (let k = 0; k < 3; k++) {
      const near = this.world.rooftops.filter((p) => { const d = Math.hypot(p.x - from.x, p.z - from.z); return !stops.includes(p) && d > 26 + k * 8 && d < 74 + k * 16; });
      const pool = near.length ? near : this.world.rooftops.filter((p) => !stops.includes(p));
      const next = pool[Math.floor(Math.random() * pool.length)];
      stops.push(next);
      from = next;
    }
    this.delivery = { stops, i: 0, heat: 1, limit: this.legTime(o.pos, stops[0]), sum: 0 };
    this.cb.onTriggerDialogue('noodle_start');
    audioManager.playSfx('ring_pass');
  }
  private endDelivery(toast?: string) {
    this.delivery = null;
    this.world.dropPad.visible = false;
    if (toast) this.showToast(toast);
  }
  private updateDelivery(dt: number) {
    const d = this.delivery;
    if (!d) return;
    const pad = this.world.dropPad;
    const to = d.stops[d.i];
    pad.visible = true;
    pad.position.copy(to);
    pad.rotation.y += dt * 1.2;
    d.heat -= dt / d.limit;
    if (d.heat <= 0) { this.endDelivery('THE BOWL WENT COLD. MARISOL WILL PRETEND NOT TO NOTICE'); audioManager.playSfx('hurt'); return; }
    if (Math.hypot(to.x - this.pos.x, to.z - this.pos.z) > 2.8 || Math.abs(to.y - this.pos.y) > 2.4) return;
    const pct = Math.round(d.heat * 100);
    d.sum += d.heat;
    this.addShards(20 + Math.round(d.heat * 30), to.clone().add(V(0, 2.4, 0)));
    this.burst(to.clone().add(V(0, 1.2, 0)), 0xffb45c, 24, 6);
    this.pillarFlashes.spawn(to, 0xffc98a, 0.8);
    audioManager.playSfx('rescue');
    if (++d.i < d.stops.length) {
      d.limit = this.legTime(to, d.stops[d.i]);
      d.heat = 1;
      this.showToast(`DELIVERED ${pct}% HOT. ${d.stops.length - d.i} TO GO`);
      return;
    }
    const score = Math.round((d.sum / d.stops.length) * 100);
    const best = this.campaign.noodleBest ?? null;
    const record = best === null || score > best;
    if (record) this.campaign.noodleBest = score;
    this.score += 800 + score * 10;
    this.addShards(best === null ? 120 : 60, this.pos.clone().add(V(0, 3, 0)));
    this.endDelivery();
    this.triggerSynergy(`NOODLE RUN: ${score}% HOT${record ? ', NEW BEST!' : ''}`, '#ffb45c');
    audioManager.playSfx('ring_finish');
    this.saveProgress();
  }

  // ================= Elites =================
  private links!: CommandLinks;
  private blasts!: Detonations;
  private eliteTurn = 0;
  private eliteTold = new Set<EliteKind>();
  private elitesAllowed() { return this.sandbox || this.campaign.stage >= S.POOLS; }
  /** The living Commander protecting this enemy, if any. */
  private commanderOf(e: Enemy): Enemy | null {
    if (e.elite === 'commander' || isBoss(e.kind) || e.kind === 'echo') return null;
    return this.enemies.find((c) => c.elite === 'commander' && !c.dead && !c.remove && c.pos.distanceTo(e.pos) < COMMAND_RANGE) ?? null;
  }
  private eliteDown(e: Enemy) {
    this.score += 600;
    this.addShards(45, this.enemyCenter(e).add(V(0, 1, 0)));
    this.shockwaves.spawn(e.pos, ELITES[e.elite!].color, 6, 0.5);
    this.pillarFlashes.spawn(e.pos, ELITES[e.elite!].color, 0.7);
    if (e.elite === 'volatile') {
      this.blasts.add(V(e.pos.x, this.groundAt(e.pos.x, e.pos.z, e.pos.y + 0.5), e.pos.z), 1.2);
      this.showToast('IT’S ABOUT TO BLOW. GET CLEAR!');
      audioManager.playSfx('charge_beam');
    } else if (e.elite === 'commander') {
      let n = 0;
      for (const o of this.enemies) {
        if (o === e || o.dead || o.remove || isBoss(o.kind) || o.pos.distanceTo(e.pos) > COMMAND_RANGE + 3) continue;
        o.bound = Math.max(o.bound, 2.6);
        o.telegraph = 0;
        n++;
      }
      if (n) this.showToast('COMMANDER DOWN. THE PACK FALTERS!');
      audioManager.playSfx('stagger');
    }
  }
  private updateElites(dt: number) {
    this.links.begin();
    for (const e of this.enemies) {
      if (e.dead || e.remove) continue;
      if (e.elite) {
        const ring = e.group.getObjectByName('eliteRing');
        if (ring) ring.rotation.z += dt * 1.4;
        if (!this.eliteTold.has(e.elite) && !this.toast && e.pos.distanceTo(this.pos) < 22) { this.eliteTold.add(e.elite); this.showToast(ELITES[e.elite].tip); }
      }
      if (e.pos.distanceTo(this.pos) < 45) { const c = this.commanderOf(e); if (c) this.links.link(this.enemyCenter(c), this.enemyCenter(e)); }
    }
    this.links.end(this.time);
    this.blasts.update(dt, (at) => {
      this.shockwaves.spawn(at, 0xff7a3c, 8, 0.5);
      this.burst(at.clone().add(V(0, 1, 0)), 0xff7a3c, 40, 12);
      this.shake(0.4, 0.35);
      audioManager.playSfx('land_heavy');
      for (const o of [...this.enemies]) {
        if (o.dead || o.remove || o.pos.distanceTo(at) > BLAST_RADIUS + 0.5) continue;
        this.damageEnemy(o, 75, o.pos.clone().sub(at).setY(0).normalize().multiplyScalar(12), true);
      }
      if (Math.hypot(this.pos.x - at.x, this.pos.z - at.z) < BLAST_RADIUS && Math.abs(this.pos.y - at.y) < 3) this.damagePlayer(24, at);
    });
  }

  private barkCd = 0;
  private tauntT = 9;
  private tauntI = 0;
  /** Bosses talk between attacks. Never covers a warning: it waits for the toast line to be free. */
  private updateTaunts(dt: number) {
    const boss = this.enemies.find((e) => isBoss(e.kind) && !e.dead && !e.remove);
    if (!boss) { this.tauntT = 9; return; }
    this.tauntT -= dt;
    if (this.tauntT > 0 || this.toast || boss.stagger > 0 || boss.telegraph > 0) return;
    const lines = BOSS_TAUNTS[boss.kind];
    if (!lines) return;
    this.tauntT = 13 + Math.random() * 6;
    this.showToast(lines[this.tauntI++ % lines.length]);
  }
  private bark(kind: keyof typeof EXE_BARKS, chance = 1) {
    if (this.barkCd > 0 || Math.random() > chance) return;
    const lines = EXE_BARKS[kind];
    this.barkCd = 7;
    this.toast = { text: `EXE: “${lines[Math.floor(Math.random() * lines.length)]}”`, t: 2.4 };
  }
  private triggerSynergy(title: string, color: string) {
    this.synergy = { title, color, t: 2.2 };
    this.score += 250;
    this.bark('synergy', 0.15);
    audioManager.playSfx('synergy');
  }
  private spend(cost: number): boolean {
    const c = Math.round(cost * this.costMult());
    if (this.heavenMode || c <= 0) return true;
    if (this.aetherium < c) {
      this.showToast(`LOW AETHERIUM (need ${c.toLocaleString()}) — absorb shots or grab crystals!`);
      audioManager.playSfx('ui_click');
      return false;
    }
    this.aetherium -= c;
    return true;
  }
  private gain(amount: number) {
    if (this.heavenMode) return;
    this.aetherium = Math.min(MAX_AETHERIUM, this.aetherium + amount);
  }
  private addShards(n: number, at?: THREE.Vector3) {
    this.shards += n;
    if (at) this.dmgText.spawn(at.clone().add(V(0, 0.8, 0)), `+${n} ◆`, '#c4b5fd');
  }

  private fire(kind: ProjKind, owner: 'player' | 'enemy', origin: THREE.Vector3, dir: THREE.Vector3, speed: number, damage: number, color: number, radius: number, piercing = false, life = 1.6) {
    const mesh = new THREE.Mesh(this.projAssets.geo(kind, radius), this.projAssets.mat(color));
    mesh.position.copy(origin);
    if (kind === 'pillar') mesh.position.y = origin.y + 3.5;
    if ((kind === 'beam' || kind === 'bolt' || kind === 'feather') && speed > 0) {
      // Stretch energy shots along their travel direction so they read as streaks
      mesh.scale.set(1, 1, kind === 'beam' ? 4 : 2.6);
      mesh.lookAt(origin.clone().add(dir));
    }
    this.scene.add(mesh);
    this.projectiles.push({ mesh, vel: dir.clone().multiplyScalar(speed), owner, kind, damage, life, radius, piercing, hitIds: new Set(), color });
  }

  private showChain(a: THREE.Vector3, b: THREE.Vector3) {
    if (this.chainLine) { this.scene.remove(this.chainLine); this.chainLine.geometry.dispose(); }
    this.chainLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xfbbf24 }));
    this.scene.add(this.chainLine);
    this.chainT = 0.45;
  }

  // ================= Powers =================
  private activatePower(id: ActivePowerId) {
    if (this.dead) return;
    if (!this.unlocked.has(id)) {
      this.showToast(`${ACTIVE_POWER_MAP[id]?.name || id} is LOCKED — progress the story to unlock`);
      audioManager.playSfx('ui_click');
      return;
    }
    if (id === 'energy_projection') { this.fireBeam(); return; }
    if (id === 'flight') {
      if (this.flying) { this.flying = false; this.showToast('FLIGHT DISENGAGED'); return; }
      if (!this.spend(ACTIVE_POWER_MAP.flight.aetheriumCost)) return;
      this.flying = true;
      this.grapple = null;
      this.vel.y = 3;
      this.showToast('FLIGHT — hold JUMP to rise, CAPE to descend');
      audioManager.playSfx('jump');
      this.burst(this.chest(), 0x38bdf8, 16, 5);
      return;
    }
    if (this.cooldowns[id] > 0) return;
    const def = ACTIVE_POWER_MAP[id];
    if (!def || !this.spend(def.aetheriumCost)) return;
    this.cooldowns[id] = def.cooldown;
    if (id === 'pyrokinesis' || id === 'arctic_breath' || id === 'black_hole' || id === 'time_manipulation') this.castT = 0.38;

    if (id === 'cape_manipulation') {
      this.lashT = 0;
      audioManager.playSfx('cape_lash');
      const fwd = this.forwardDir();
      this.burst(this.chest().addScaledVector(fwd, 2), 0x1b85da, 14, 6);
      for (const e of this.enemies) {
        if (e.dead) continue;
        const to = e.pos.clone().sub(this.pos);
        if (to.length() < 5.2 && V(to.x, 0, to.z).normalize().dot(fwd) > 0.1) {
          this.lock(e, 'bound', 1.8);
          this.damageEnemy(e, 26, fwd.clone().multiplyScalar(5), true);
        }
      }
      this.tryRescueNear(5);
      for (const o of this.world.objects) if (o.kind === 'sigil' && !o.activated && o.pos.distanceTo(this.pos) < 5.5) this.activateSigil(o);
    } else if (id === 'shadow_teleport') {
      audioManager.playSfx('teleport');
      this.burst(this.chest(), 0x818cf8, 18, 6);
      const moving = Math.abs(this.input.moveX) + Math.abs(this.input.moveY) > 0.2;
      const dir = moving ? this.forwardDir() : this.camForward();
      this.facing = Math.atan2(dir.x, dir.z);
      for (let s = 0; s < 10; s++) {
        const next = this.pos.clone().addScaledVector(dir, 1);
        if (this.pointInSolid(next.clone().add(V(0, 1, 0)))) break;
        this.pos.copy(next);
      }
      this.invuln = Math.max(this.invuln, 0.45);
      this.stealthT = 1.9;
      this.burst(this.chest(), 0x38bdf8, 18, 6);
    } else if (id === 'chain_manipulation') {
      audioManager.playSfx('chain');
      const fwd = this.camForward();
      let best: WorldObject | null = null;
      let bestD = 34;
      for (const o of this.world.objects) {
        if (o.kind !== 'anchor') continue;
        const d = o.pos.distanceTo(this.pos);
        const to = o.pos.clone().sub(this.pos);
        if (d < bestD && V(to.x, 0, to.z).normalize().dot(fwd) > 0.2) { bestD = d; best = o; }
      }
      const target = this.findTarget(fwd, 22, 0.3);
      if (best && (!target || bestD < target.pos.distanceTo(this.pos) || target.pos.distanceTo(this.pos) > 14)) {
        this.grapple = { target: best.pos.clone(), t: 0.9 };
        this.flying = false;
        this.showChain(this.chest(), best.pos.clone());
        this.burst(best.pos, 0xfbbf24, 12, 4);
        return;
      }
      if (target) {
        this.lock(target, 'bound', 3);
        if (target.shielded) { target.shielded = false; this.showToast('CHAIN RIPPED AWAY THE SHIELD!'); }
        if (!isBoss(target.kind)) {
          const pull = this.pos.clone().sub(target.pos).normalize();
          target.pos.addScaledVector(pull, Math.max(0, target.pos.distanceTo(this.pos) - 2.5) * 0.6);
        }
        this.damageEnemy(target, 24, V(), true);
        this.showChain(this.chest(), this.enemyCenter(target));
      } else {
        this.showChain(this.chest(), this.chest().addScaledVector(fwd, 12));
      }
    } else if (id === 'pyrokinesis') {
      audioManager.playSfx('pyro');
      this.expression = 'fierce'; this.exprT = 0.5;
      const dir = this.aim();
      const side = V(-dir.z, 0, dir.x).normalize();
      for (let i = -2; i <= 2; i++) {
        this.fire('pyro', 'player', this.chest().addScaledVector(dir, 0.8), dir.clone().addScaledVector(side, i * 0.15).normalize(), 18, 28, 0xfb923c, 0.42, false, 0.85);
      }
      this.burst(this.chest().addScaledVector(dir, 1), 0xfb923c, 18, 6);
    } else if (id === 'arctic_breath') {
      audioManager.playSfx('arctic');
      const dir = this.aim();
      const side = V(-dir.z, 0, dir.x).normalize();
      for (let i = -2; i <= 2; i++) {
        this.fire('arctic', 'player', this.chest().addScaledVector(dir, 0.8), dir.clone().addScaledVector(side, i * 0.14).normalize(), 16, 16, 0x67e8f9, 0.38, false, 0.75);
      }
      for (const o of this.world.objects) {
        if (o.kind === 'plasma' && !o.activated && o.pos.distanceTo(this.pos) < 20) this.freezePool(o);
      }
    } else if (id === 'energy_absorption') {
      audioManager.playSfx('absorb');
      this.absorbT = 1.8;
      this.burst(this.chest(), 0x34d399, 18, 5);
      this.showToast('ENERGY ABSORPTION VORTEX ACTIVE');
    } else if (id === 'electricity') {
      this.castT = 0.32;
      this.castVolt();
    } else if (id === 'telekinesis') {
      this.castT = 0.6;
      this.castTelekinesis();
    } else if (id === 'cloning') {
      audioManager.playSfx('teleport');
      audioManager.playSfx('synergy');
      for (const side of [1, -1]) {
        const body = new ExeDouble();
        const right = V(Math.cos(this.facing), 0, -Math.sin(this.facing));
        const pos = this.pos.clone().addScaledVector(right, 1.8 * side);
        body.group.position.copy(pos);
        this.scene.add(body.group);
        this.burst(pos.clone().add(V(0, 1, 0)), 0x59d8ff, 14, 5);
        this.clones.push({ body, pos, facing: this.facing, t: 9, cd: 0.2, swing: -1, step: 1 });
      }
    } else if (id === 'time_manipulation') {
      audioManager.playSfx('chrono');
      if (this.chrono) this.scene.remove(this.chrono.mesh);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
      mesh.position.copy(this.chest());
      this.scene.add(mesh);
      this.chrono = { pos: this.chest(), r: 20, t: 4.5, mesh };
      this.showToast('CHRONO DILATION — ENEMIES SLOWED');
    } else if (id === 'black_hole') {
      audioManager.playSfx('blackhole');
      this.expression = 'fierce'; this.exprT = 1;
      this.shake(0.4, 0.4);
      const dir = this.aim();
      const bhPos = this.chest().addScaledVector(V(dir.x, 0, dir.z).normalize(), 9);
      bhPos.y = Math.max(1.8, bhPos.y);
      const inChrono = !!this.chrono && this.chrono.pos.distanceTo(bhPos) < this.chrono.r;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 14), new THREE.MeshBasicMaterial({ color: 0x0a0014 }));
      const disk = new THREE.Mesh(new THREE.RingGeometry(1.8, 3.6, 40), new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
      disk.rotation.x = Math.PI / 2.3;
      mesh.add(disk);
      mesh.position.copy(bhPos);
      this.scene.add(mesh);
      if (this.blackHole) this.scene.remove(this.blackHole.mesh);
      this.blackHole = { pos: bhPos, r: inChrono ? 12 : 9, t: inChrono ? 4.2 : 3.1, mesh };
      if (inChrono) this.triggerSynergy('EVENT HORIZON!', '#c084fc');
    }
  }

  private fireBeam() {
    const cost = this.supercharged ? 0 : 450;
    if (!this.spend(cost)) return;
    const sup = this.supercharged;
    this.supercharged = false;
    this.blastT = 0.3;
    this.expression = 'fierce'; this.exprT = 0.6;
    audioManager.playSfx('beam_fire');
    this.shake(0.15, 0.15);
    const dir = this.aim();
    const origin = this.chest().addScaledVector(dir, 0.8);
    this.fire('beam', 'player', origin, dir, 34, sup ? 72 : 52, sup ? 0xfde047 : 0x38bdf8, sup ? 0.6 : 0.45, true, 1.4);
    this.burst(origin, 0x38bdf8, 14, 6);
    if (sup) this.showToast('SUPERCHARGED BEAM!');
  }

  private fireBolt() {
    if (!this.spend(120)) return;
    this.blastT = 0.16;
    audioManager.playSfx('blast');
    const dir = this.aim();
    const origin = this.chest().addScaledVector(dir, 0.8);
    this.fire('bolt', 'player', origin, dir, 30, 20, 0x38bdf8, 0.26, false, 1.3);
    this.burst(origin, 0x94eed8, 5, 3);
  }

  private triggerScan() {
    if (this.scanCd > 0) return;
    if (!this.spend(200)) return;
    this.scanCd = 2.6;
    this.scanT = 10;
    audioManager.playSfx('scan');
    if (this.scanRing) this.scene.remove(this.scanRing);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.15, 8, 48), new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.9 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(this.pos).add(V(0, 0.4, 0));
    this.scene.add(ring);
    this.scanRing = ring;
    let found = 0;
    for (const o of this.world.objects) {
      if (o.kind === 'civilian' && !o.activated && o.pos.distanceTo(this.pos) < 80) {
        if (!o.discovered) found++;
        o.discovered = true;
      }
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      const interruptible = (e.kind === 'vex_boss' && e.telegraphKind === 'rift_blink') || (e.kind === 'corvus_boss' && e.telegraphKind === 'blink_strike');
      if (interruptible && e.telegraph > 0 && e.pos.distanceTo(this.pos) < 32) {
        e.stagger = 2.6;
        e.telegraph = 0;
        this.triggerSynergy('DIMENSIONAL ANCHOR BREAK!', '#f59e0b');
        this.damageEnemy(e, 40, V(), true);
      }
    }
    this.showToast(found > 0 ? `SOUL PERCEPTION: ${found} TRAPPED CITIZEN(S) DETECTED!` : 'SOUL PERCEPTION — hidden souls & secrets revealed');
  }

  private performMelee() {
    this.meleeStep = (this.meleeStep % 3) + 1;
    this.meleeT = 0.26;
    this.meleeCd = this.meleeStep === 3 ? 0.34 : 0.2;
    this.meleeReset = 0.75;
    audioManager.playSfx(this.meleeStep === 3 ? 'melee_heavy' : 'melee');
    if (this.meleeStep === 3) this.shockwaves.spawn(this.pos.clone().addScaledVector(this.forwardDir(), 1.6), 0x7fe9ff, 4.5, 0.4);
    // Magnetism: snap toward a close target
    const t = this.findTarget(this.forwardDir(), 7, -0.2);
    if (t) {
      const to = t.pos.clone().sub(this.pos);
      this.facing = Math.atan2(to.x, to.z);
      const d = Math.hypot(to.x, to.z);
      if (d > 2.2) this.vel.addScaledVector(V(to.x, 0, to.z).normalize(), Math.min(12, d * 2.6));
    } else {
      this.vel.addScaledVector(this.forwardDir(), this.meleeStep === 3 ? 3.2 : 1.6);
    }
    const fwd = this.forwardDir();
    const baseDmg = this.meleeStep === 3 ? 34 : 18;
    for (const o of this.world.objects) {
      if (o.kind === 'sigil' && !o.activated && o.pos.distanceTo(this.pos) < 4.5) this.activateSigil(o);
    }
    this.tryRescueNear(3.5);
    for (const e of this.enemies) {
      if (e.dead) continue;
      const to = this.enemyCenter(e).sub(this.chest());
      if (to.length() < 3.6 && V(to.x, 0, to.z).normalize().dot(fwd) > 0) {
        let dmg = baseDmg;
        if (this.stealthT > 0) { dmg = Math.round(dmg * 1.8); this.stealthT = 0; this.triggerSynergy('UMBRAL AMBUSH!', '#818cf8'); }
        if (e.frozen > 0) {
          dmg = Math.round(dmg * 2.1);
          e.frozen = 0;
          this.triggerSynergy('CRYO SHATTER!', '#67e8f9');
          this.burst(this.enemyCenter(e), 0xcffafe, 16, 7);
        }
        this.damageEnemy(e, dmg, fwd.clone().multiplyScalar(this.meleeStep === 3 ? 8 : 3), this.meleeStep === 3);
      }
    }
  }

  // ================= Objects & quests =================
  private paintSigil(o: WorldObject) {
    const top = o.mesh.children[1] as THREE.Mesh | undefined;
    if (top) top.material = new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 1.3 });
  }
  private paintCheckpoint(o: WorldObject) {
    const beacon = o.mesh.getObjectByName('beacon') as THREE.Mesh | undefined;
    if (beacon) beacon.material = new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 1.6 });
  }

  private dodge() {
    if (this.dodgeCd > 0 || this.grapple) return;
    const moving = Math.abs(this.input.moveX) + Math.abs(this.input.moveY) > 0.2;
    const f = this.camForward();
    const r = V(-f.z, 0, f.x);
    this.dodgeDir = moving ? r.multiplyScalar(this.input.moveX).addScaledVector(f, -this.input.moveY).normalize() : this.forwardDir().multiplyScalar(-1);
    this.dodgeT = DODGE_TIME;
    this.dodgeCd = 0.62;
    this.meleeT = 0;
    this.chargeTime = 0;
    this.diving = false;
    if (moving) this.facing = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    audioManager.playSfx('dodge');
    this.burst(this.pos.clone().add(V(0, 0.5, 0)), 0x7fe9ff, 8, 3, 0.35);
  }

  /** Mid-air strike: slam straight down for area damage that scales with the drop. */
  private startDive() {
    this.diving = true;
    this.vel.set(this.forwardDir().x * 5, -34, this.forwardDir().z * 5);
    this.meleeCd = 0.4;
    this.expression = 'fierce'; this.exprT = 0.8;
    audioManager.playSfx('cape_lash');
  }
  private landDive(speed: number) {
    this.diving = false;
    const power = Math.min(1.8, 0.8 + speed / 40);
    audioManager.playSfx('land_heavy');
    audioManager.playSfx('melee_heavy');
    this.shake(0.45, 0.35);
    this.hitstop = 0.06;
    this.shockwaves.spawn(this.pos, 0x59d8ff, 5.5 + power * 2, 0.5);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; this.burst(this.pos.clone().add(V(Math.cos(a) * 1.6, 0.25, Math.sin(a) * 1.6)), 0x59d8ff, 1, 9, 0.5); }
    for (const e of this.enemies) {
      if (e.dead) continue;
      const to = e.pos.clone().sub(this.pos);
      if (Math.hypot(to.x, to.z) < 5.2 && Math.abs(to.y) < 3.5) this.damageEnemy(e, Math.round(38 * power), to.setY(0).normalize().multiplyScalar(11), true);
    }
    this.tryRescueNear(4.5);
    for (const o of this.world.objects) if (o.kind === 'sigil' && !o.activated && o.pos.distanceTo(this.pos) < 5.5) this.activateSigil(o);
  }

  private activateSigil(o: WorldObject) {
    const guards = this.sigilGuards.get(o.id) ?? [];
    if (guards.length && this.enemies.some((e) => guards.includes(e.id) && !e.dead && !e.remove)) {
      this.showToast('THE WARD HOLDS — DEFEAT ITS GUARDS FIRST');
      return;
    }
    o.activated = true;
    audioManager.playSfx('sigil_break');
    this.paintSigil(o);
    this.burst(o.pos.clone().add(V(0, 5.5, 0)), 0x34d399, 22, 7);
    this.shockwaves.spawn(o.pos, 0x34d399, 8, 0.6);
    this.pillarFlashes.spawn(o.pos, 0x6ee7b7, 0.8);
    this.score += 400;
    this.addShards(SHARD_REWARDS.sigil, o.pos.clone().add(V(0, 6, 0)));
    if (!this.campaign.sigils.includes(o.id)) this.campaign.sigils.push(o.id);
    this.showToast(`SIGIL WARD BROKEN (${this.campaign.sigils.length}/3)`);
    this.saveProgress();
    this.checkAutoAdvance();
  }

  private freezePool(o: WorldObject) {
    o.activated = true;
    (o.mesh as THREE.Mesh).material = this.iceMat;
    audioManager.playSfx('pool_freeze');
    this.burst(o.pos.clone().add(V(0, 1, 0)), 0xcffafe, 20, 6);
    this.shockwaves.spawn(o.pos, 0xcffafe, 9, 0.6);
    if (!this.campaign.plasmaFrozen.includes(o.id)) this.campaign.plasmaFrozen.push(o.id);
    this.showToast(`PLASMA POOL FROZEN (${this.campaign.plasmaFrozen.length}/3)`);
    this.saveProgress();
    this.checkAutoAdvance();
  }

  private tryRescueNear(radius: number) {
    for (const o of this.world.objects) {
      if (o.kind === 'civilian' && !o.activated && o.mesh.visible && o.pos.distanceTo(this.pos) < radius) this.rescue(o);
    }
  }

  private rescue(o: WorldObject) {
    o.activated = true;
    o.mesh.visible = false;
    audioManager.playSfx('rescue');
    this.burst(o.pos.clone().add(V(0, 1.4, 0)), 0xa855f7, 26, 7);
    this.pillarFlashes.spawn(o.pos, 0xc084fc, 0.8);
    this.addShards(SHARD_REWARDS.civilian, o.pos.clone().add(V(0, 2, 0)));
    this.score += 600;
    if (!this.campaign.civilians.includes(o.id)) this.campaign.civilians.push(o.id);
    const idx = parseInt(o.id.split('_')[1] || '0', 10) % CITIZENS.length;
    this.cb.onTriggerDialogue(`civ_${idx}`);
    this.saveProgress();
  }

  private interact() {
    const o = this.interactTarget;
    if (!o) return;
    const c = this.campaign;
    if (o.kind === 'npc') {
      if (o.npc === 'kira') {
        if (this.sandbox) { this.cb.onTriggerDialogue('kira_idle'); return; }
        if (c.stage < S.KIRA) this.cb.onTriggerDialogue('kira_early');
        else if (c.stage === S.KIRA) { this.cb.onTriggerDialogue('kira_meet'); this.completeStage(S.KIRA); }
        else this.cb.onTriggerDialogue('kira_idle');
      } else if (o.npc === 'pike') {
        if (!this.sandbox && c.stage === S.CRYSTALS) {
          if (c.crystals.length >= 5) { this.cb.onTriggerDialogue('pike_anchor_done'); this.completeStage(S.CRYSTALS); }
          else this.cb.onTriggerDialogue('pike_anchor');
        } else {
          this.cb.onTriggerDialogue('pike_idle');
          this.cb.onOpenUpgrades();
        }
      } else if (o.npc === 'gus') {
        this.cb.onTriggerDialogue('gus_talk');
        let n = 0;
        for (const w of this.world.objects) if (w.kind === 'civilian' && !w.activated && !w.discovered) { w.discovered = true; n++; }
        if (n > 0) window.setTimeout(() => this.showToast(`GUS MARKED ${n} TRAPPED CITIZEN(S) ON YOUR MAP`), 400);
      } else if (o.npc === 'lan') {
        this.toggleCompanion();
      }
    } else if (o.kind === 'civilian') {
      this.rescue(o);
    } else if (o.kind === 'gate') {
      this.enterVeil();
    } else if (o.kind === 'stand') {
      this.startDelivery(o);
    } else if (o.kind === 'ring_start') {
      if (this.delivery) { this.showToast('NOODLES FIRST. THEY’RE GETTING COLD'); return; }
      if (!this.unlocked.has('flight')) { this.cb.onTriggerDialogue('ring_locked'); return; }
      this.ringRun = { idx: 0, time: 0 };
      this.world.rings.forEach((r) => { r.mesh.visible = true; });
      audioManager.playSfx('synergy');
      this.showToast(`SKYRING RUN! Fly through 8 rings in ${RING_TIME_LIMIT}s`);
      const quip = RING_RUN_QUIPS[Math.floor(Math.random() * RING_RUN_QUIPS.length)];
      window.setTimeout(() => { if (this.ringRun) this.showToast(quip); }, 3200);
    }
  }

  private updateRingRun(dt: number) {
    const rr = this.ringRun;
    if (!rr) return;
    rr.time += dt;
    const rings = this.world.rings;
    rings.forEach((r, i) => {
      const m = r.mesh.material as THREE.MeshStandardMaterial;
      m.opacity = i === rr.idx ? 1 : i < rr.idx ? 0.12 : 0.35;
      r.mesh.scale.setScalar(i === rr.idx ? 1 + Math.sin(this.time * 6) * 0.06 : 1);
    });
    const target = rings[rr.idx];
    if (target && target.pos.distanceTo(this.pos.clone().add(V(0, 1, 0))) < 3.4) {
      audioManager.playSfx('ring_pass');
      this.burst(target.pos, 0x22d3ee, 16, 6);
      this.shockwaves.spawn(target.pos, 0x22d3ee, 4, 0.4);
      rr.idx++;
      if (rr.idx >= rings.length) {
        const t = Math.round(rr.time * 10) / 10;
        const best = this.campaign.ringBest;
        const first = best === null;
        if (best === null || t < best) this.campaign.ringBest = t;
        this.addShards(first ? SHARD_REWARDS.ring : 50, this.pos.clone().add(V(0, 2.5, 0)));
        this.triggerSynergy(`SKYRING CLEARED: ${t}s${best === null || t < best ? ' — NEW BEST!' : ''}`, '#22d3ee');
        audioManager.playSfx('ring_finish');
        this.pillarFlashes.spawn(this.pos, 0x22d3ee, 0.9);
        this.endRingRun();
        this.saveProgress();
      }
    } else if (rr.time > RING_TIME_LIMIT) {
      this.showToast('SKYRING RUN FAILED — talk to the beacon to retry');
      this.endRingRun();
    }
  }

  private endRingRun() {
    this.ringRun = null;
    this.world.rings.forEach((r) => { r.mesh.visible = false; });
  }

  private updateBreach(dt: number) {
    const enabled = this.sandbox || (this.campaign.stage >= S.KIRA && !this.siege && !this.pylonRun && !this.vexSpawned && !this.rivalSpawned && !this.zxSpawned && !this.seasonOne.inFight);
    if (!enabled) return;
    if (!this.breach) {
      this.breachTimer -= dt;
      if (this.breachTimer > 0) return;
      const spots = this.world.breachSpots.filter((s) => { const d = s.distanceTo(this.pos); return d > 40 && d < 180; });
      const spot = (spots.length ? spots : this.world.breachSpots)[Math.floor(Math.random() * (spots.length || this.world.breachSpots.length))];
      const mesh = new THREE.Group();
      const core = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      core.position.y = 7;
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.25, 8, 32), new THREE.MeshBasicMaterial({ color: 0xa855f7 }));
      ring1.rotation.x = Math.PI / 2;
      ring1.position.y = 0.6;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.2, 8, 32), new THREE.MeshBasicMaterial({ color: 0xf0abfc }));
      ring2.position.y = 4;
      ring2.name = 'spin';
      mesh.add(core, ring1, ring2);
      mesh.position.copy(spot);
      this.scene.add(mesh);
      this.breach = { pos: spot.clone(), mesh, spawned: false, ids: [] };
      audioManager.playSfx('breach_open');
      this.pillarFlashes.spawn(spot, 0xe879f9, 1.1, 18);
      this.shockwaves.spawn(spot, 0xa855f7, 9, 0.7);
      const name = BREACH_NAMES[Math.floor(Math.random() * BREACH_NAMES.length)].toUpperCase();
      this.showToast(`RIFT BREACH “${name}” — ${districtAt(spot.x, spot.z).toUpperCase()}`);
      return;
    }
    const b = this.breach;
    const spin = b.mesh.getObjectByName('spin');
    if (spin) { spin.rotation.x += dt * 2; spin.rotation.y += dt * 3; }
    if (!b.spawned && b.pos.distanceTo(this.pos) < 34) {
      b.spawned = true;
      const late = this.campaign.stage >= S.CORVUS || this.sandbox;
      const kinds: EnemyKind[] = late ? ['skirmisher', 'brute', 'warden', 'sentinel', 'wisp'] : ['skirmisher', 'skirmisher', 'sentinel', 'wisp'];
      b.ids = kinds.map((k, i) => {
        const a = (i / kinds.length) * Math.PI * 2;
        const e = this.spawnEnemy(k, b.pos.x + Math.cos(a) * 5, b.pos.z + Math.sin(a) * 5, true, undefined, i === 0 && this.elitesAllowed() ? ELITE_ORDER[this.eliteTurn++ % 3] : null);
        this.burst(e.pos.clone().add(V(0, 1, 0)), 0xe879f9, 10, 5);
        return e.id;
      });
      this.showToast('BREACH WAVE — CLEAR THE RIFTBORN!');
      this.barkCd = 0;
      window.setTimeout(() => this.bark('breach'), 2600);
    }
    if (b.spawned) {
      this.keepReachable(b.ids, b.pos.x, b.pos.z, 40, dt);
      const alive = this.enemies.some((e) => b.ids.includes(e.id) && !e.dead && !e.remove);
      if (!alive) {
        this.scene.remove(b.mesh);
        this.burst(b.pos.clone().add(V(0, 3, 0)), 0xe879f9, 30, 9);
        this.shockwaves.spawn(b.pos, 0xe879f9, 10, 0.7);
        this.pillarFlashes.spawn(b.pos, 0xf0abfc, 0.9);
        audioManager.playSfx('breach_seal');
        this.addShards(SHARD_REWARDS.breach, b.pos.clone().add(V(0, 3, 0)));
        this.gain(2500);
        this.campaign.breachesCleared++;
        this.triggerSynergy('RIFT BREACH SEALED!', '#e879f9');
        this.breach = null;
        this.breachTimer = 55 + Math.random() * 35;
        this.saveProgress();
      }
    }
  }

  /** Bosses shrug off most of a bind or freeze, then resist the next one for a while. */
  private lock(e: Enemy, how: 'bound' | 'frozen', seconds: number) {
    if (e.maxPoise > 0 && e.poise > 0) {
      if (this.time < e.resistUntil) { this.dmgText.spawn(this.enemyCenter(e).add(V(0, 1.6, 0)), 'RESIST', '#c4b5fd'); return; }
      e.resistUntil = this.time + 7;
      seconds *= 0.3;
    }
    e[how] = Math.max(e[how], seconds);
  }

  private dropOrbs(at: THREE.Vector3, count: number, heal: number) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.6;
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: 0x4dffb0 }));
      const pos = at.clone().add(V(Math.cos(a) * 2.4, 1.2, Math.sin(a) * 2.4));
      this.scene.add(mesh);
      this.drops.push({ mesh, pos, vy: 5, t: 22, heal });
    }
  }
  private updateDrops(dt: number) {
    this.drops = this.drops.filter((d) => {
      d.t -= dt;
      const g = this.groundAt(d.pos.x, d.pos.z, d.pos.y) + 0.7;
      d.vy -= 16 * dt;
      d.pos.y = Math.max(g, d.pos.y + d.vy * dt);
      const to = this.pos.clone().add(V(0, 1, 0)).sub(d.pos);
      const near = to.length();
      if (near < 6 && this.hp < this.maxHp()) d.pos.addScaledVector(to.normalize(), Math.min(near, 15 * dt));
      d.mesh.position.copy(d.pos).y += Math.sin(this.time * 4 + d.pos.x) * 0.12;
      d.mesh.rotation.y += dt * 3;
      d.mesh.visible = d.t > 4 || Math.floor(d.t * 8) % 2 === 0;
      const taken = near < 1.3 && this.hp < this.maxHp() && !this.dead;
      if (taken) {
        this.hp = Math.min(this.maxHp(), this.hp + d.heal);
        this.dmgText.spawn(d.pos.clone().add(V(0, 1, 0)), `+${d.heal} HP`, '#34d399');
        this.burst(d.pos, 0x4dffb0, 10, 4);
        audioManager.playSfx('pickup');
      }
      if (!taken && d.t > 0) return true;
      this.scene.remove(d.mesh);
      return false;
    });
  }

  /** Shared boss phase change: shockwave of light, healing drops, brief breather. */
  private bossPhase(e: Enemy, phase: number, toast: string, color: number) {
    e.phase = phase;
    e.telegraph = 0;
    e.chain = 0;
    e.poise = e.maxPoise;
    e.stagger = 0;
    e.attackCd = 1.6;
    if (e.warn) { this.scene.remove(e.warn); e.warn = null; }
    this.dropOrbs(e.pos, 3, 28);
    this.gain(3500);
    this.burst(this.enemyCenter(e), color, 46, 12);
    this.shake(0.5, 0.45);
    this.hitstop = 0.12;
    const away = V(this.pos.x - e.pos.x, 0, this.pos.z - e.pos.z);
    if (away.length() < 9) this.vel.addScaledVector(away.normalize(), 16);
    audioManager.playSfx('phase');
    audioManager.stinger('phase');
    this.shockwaves.spawn(e.pos, color, 12, 0.8);
    this.pillarFlashes.spawn(e.pos, color, 1);
    this.showToast(toast);
  }

  private pickMove(e: Enemy, table: Array<[string, number]>): string {
    const options = table.filter(([k, w]) => w > 0 && k !== e.lastMove);
    let r = Math.random() * options.reduce((a, [, w]) => a + w, 0);
    for (const [k, w] of options) if ((r -= w) <= 0) { e.lastMove = k; return k; }
    return options[0][0];
  }

  // ================= Volt / Telekinesis / Clones =================
  private bolt(a: THREE.Vector3, b: THREE.Vector3) {
    for (let k = 0; k < 2; k++) {
      const pts: THREE.Vector3[] = [];
      const n = Math.max(4, Math.round(a.distanceTo(b) / 1.1));
      for (let i = 0; i <= n; i++) {
        const j = i === 0 || i === n ? 0 : 0.55;
        pts.push(a.clone().lerp(b, i / n).add(V((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j)));
      }
      // A tube reads much better than a 1-pixel GL line
      const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), n * 2, k ? 0.045 : 0.11, 4), new THREE.MeshBasicMaterial({ color: k ? 0xffffff : 0xffe14d, transparent: true, opacity: 0.95, depthWrite: false }));
      this.scene.add(line);
      this.bolts.push({ line: line as unknown as THREE.Line, t: 0.24 });
    }
  }
  private castVolt() {
    audioManager.playSfx('charge_beam');
    audioManager.playSfx('chain');
    const from = this.chest().addScaledVector(this.forwardDir(), 0.6);
    const pylon = this.world.objects.find((o) => o.kind === 'pylon' && !o.activated && o.pos.distanceTo(this.pos) < 16);
    if (pylon && !this.pylonRun && (this.sandbox || this.campaign.stage === S.BLACKOUT)) {
      this.bolt(from, pylon.pos.clone().add(V(0, 6.7, 0)));
      this.facing = Math.atan2(pylon.pos.x - this.pos.x, pylon.pos.z - this.pos.z);
      this.pylonRun = { o: pylon, t: 0, wave: 0 };
      this.showToast('PYLON SPINNING UP — DEFEND IT');
      return;
    }
    let at = from;
    let target = this.aimTarget ?? this.findTarget(this.camForward(), 28, 0.1);
    const hit = new Set<string>();
    let dmg = 40;
    if (!target) { this.bolt(from, from.clone().addScaledVector(this.camForward(), 9)); return; }
    this.facing = Math.atan2(target.pos.x - this.pos.x, target.pos.z - this.pos.z);
    const soaked = !this.inVeil && this.weather.rain > 0.35;
    if (soaked) dmg = 46;
    for (let i = 0; i < (soaked ? 8 : 5) && target; i++) {
      const c = this.enemyCenter(target);
      this.bolt(at, c);
      this.burst(c, 0xffe14d, 8, 5);
      hit.add(target.id);
      this.lock(target, 'bound', 0.9);
      this.damageEnemy(target, dmg, V(), true);
      dmg = Math.round(dmg * 0.88);
      at = c;
      let best: Enemy | null = null;
      let bd = soaked ? 15 : 10;
      for (const e of this.enemies) { if (e.dead || e.remove || hit.has(e.id)) continue; const d = this.enemyCenter(e).distanceTo(c); if (d < bd) { bd = d; best = e; } }
      target = best;
    }
    if (hit.size >= 3) this.triggerSynergy(`CHAIN LIGHTNING ×${hit.size}`, '#ffe14d');
  }
  private castTelekinesis() {
    audioManager.playSfx('absorb');
    const dir = this.camForward();
    const small = this.enemies.filter((e) => !e.dead && !e.remove && !isBoss(e.kind) && e.kind !== 'echo' && e.pos.distanceTo(this.pos) < 17).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos));
    const grab = small[0] ?? null;
    let target: Enemy | null = null;
    let bd = 40;
    for (const e of this.enemies) { if (e === grab || e.dead || e.remove) continue; const d = e.pos.distanceTo(this.pos) - (isBoss(e.kind) ? 12 : 0); if (d < bd) { bd = d; target = e; } }
    let slab: THREE.Mesh | null = null;
    if (!grab) {
      slab = new THREE.Mesh(this.projAssets.geo('slab', 0.95), new THREE.MeshToonMaterial({ color: 0x8d9abb }));
      slab.position.copy(this.pos).addScaledVector(dir, 2.5);
      this.scene.add(slab);
      this.burst(slab.position, 0xb9c4dc, 12, 4);
    }
    this.lifted = { e: grab, slab, t: 0.5, target };
  }
  private updatePowersFx(dt: number) {
    this.bolts = this.bolts.filter((b) => {
      b.t -= dt;
      (b.line.material as unknown as THREE.MeshBasicMaterial).opacity = Math.max(0, b.t / 0.24);
      if (b.t > 0) return true;
      this.scene.remove(b.line);
      b.line.geometry.dispose();
      return false;
    });
    const l = this.lifted;
    if (l) {
      l.t -= dt;
      const hold = this.pos.clone().add(V(0, 3.3, 0));
      if (l.e && !l.e.dead) { l.e.bound = 0.2; l.e.pos.lerp(hold.clone().add(V(0, -0.8, 0)), Math.min(1, dt * 11)); if (Math.random() < 0.5) this.burst(this.enemyCenter(l.e), 0xb68cff, 1, 2); }
      if (l.slab) { l.slab.position.lerp(hold, Math.min(1, dt * 11)); l.slab.rotation.y += dt * 5; }
      if (l.t <= 0) {
        const from = l.slab ? l.slab.position.clone() : hold;
        const goal = l.target && !l.target.dead ? this.enemyCenter(l.target) : this.chest().addScaledVector(this.camForward(), 14);
        const dir = goal.sub(from).normalize();
        audioManager.playSfx('cape_lash');
        if (l.slab) { this.scene.remove(l.slab); this.fire('slab', 'player', from, dir, 34, 78, 0x8d9abb, 0.95, false, 1.4); }
        else if (l.e && !l.e.dead) {
          const e = l.e;
          e.pos.copy(from);
          this.fire('slab', 'player', from, dir, 34, 62, 0xb68cff, 0.9, false, 1.0);
          this.projectiles[this.projectiles.length - 1].hitIds.add(e.id);
          this.damageEnemy(e, 46, dir.multiplyScalar(22), true);
        }
        this.lifted = null;
      }
    }
    this.clones = this.clones.filter((c) => {
      c.t -= dt;
      c.cd -= dt;
      let best: Enemy | null = null;
      let bd = 24;
      for (const e of this.enemies) { if (e.dead || e.remove || Math.abs(e.pos.y - c.pos.y) > 5) continue; const d = e.pos.distanceTo(c.pos); if (d < bd) { bd = d; best = e; } }
      const goal = best ? best.pos : this.pos;
      const to = V(goal.x - c.pos.x, 0, goal.z - c.pos.z);
      const d = to.length();
      if (d > 0.1) c.facing = Math.atan2(to.x, to.z);
      if (d > (best ? 1.9 : 3)) {
        const next = c.pos.clone().addScaledVector(to.normalize(), Math.min(d, 13 * dt));
        if (!this.pointInSolid(next.clone().add(V(0, 0.9, 0)))) c.pos.copy(next);
      } else if (best && c.cd <= 0) {
        c.cd = 0.42;
        c.swing = 0;
        c.step = (c.step % 3) + 1;
        this.damageEnemy(best, 17, to.normalize().multiplyScalar(2), c.step === 3);
      }
      if (c.swing >= 0) { c.swing += dt / 0.26; if (c.swing > 1) c.swing = -1; }
      c.pos.y = this.groundAt(c.pos.x, c.pos.z, Math.max(c.pos.y, this.pos.y));
      c.body.group.position.copy(c.pos);
      c.body.group.rotation.y = c.facing;
      c.body.pose = { melee: c.swing, meleeStep: c.step };
      c.body.mat.emissive.setHex(0x0a4a86);
      c.body.animate({ time: this.time, dt, move: 1, tell: 0, strike: 0 });
      if (c.t > 0) return true;
      this.burst(c.pos.clone().add(V(0, 1, 0)), 0x59d8ff, 16, 5);
      this.scene.remove(c.body.group);
      return false;
    });
  }
  private dropClones() { this.clones.forEach((c) => this.scene.remove(c.body.group)); this.clones = []; }

  // ================= Story missions =================
  private lightPylon(o: WorldObject) {
    const orb = o.mesh.getObjectByName('orb') as THREE.Mesh | undefined;
    if (orb) orb.material = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  }
  /** Random street-level point near a centre (never inside or on top of a building). */
  private openSpot(cx: number, cz: number, r: number): THREE.Vector3 {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const p = V(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
      if (this.groundAt(p.x, p.z, 100) < 0.5 && !this.pointInSolid(p.clone().setY(1))) return p;
    }
    return V(cx, 0, cz);
  }
  /** The first enemy of a wave can be an elite. */
  private wave(kinds: EnemyKind[], cx: number, cz: number, r: number, elite: EliteKind | null = null): string[] {
    return kinds.map((k, i) => {
      const p = this.openSpot(cx, cz, r);
      this.burst(p.clone().add(V(0, 1, 0)), 0xe879f9, 12, 5);
      return this.spawnEnemy(k, p.x, p.z, true, undefined, i === 0 ? elite : null).id;
    });
  }
  /** Story enemies must stay reachable: anything stuck in a wall or lured far away is brought back. */
  private keepReachable(ids: string[], cx: number, cz: number, range: number, dt: number) {
    for (const e of this.enemies) {
      if (e.dead || e.remove || !ids.includes(e.id)) continue;
      const lost = Math.hypot(e.pos.x - cx, e.pos.z - cz) > range || this.pointInSolid(e.pos.clone().add(V(0, 0.9, 0))) || (e.pos.y > 5 && this.pos.y < 3);
      const unseen = this.time - e.lastHurt > 14 && e.pos.distanceTo(this.pos) > 7 && this.rayClip(this.chest(), this.enemyCenter(e)) < 0.95;
      e.lostT = lost ? e.lostT + dt : unseen ? e.lostT + dt * 0.4 : 0;
      if (e.lostT < 4) continue;
      e.lostT = 0;
      const p = this.openSpot(cx, cz, 8);
      this.burst(this.enemyCenter(e), 0xe879f9, 10, 4);
      e.pos.copy(p);
      e.home.copy(p);
      e.vel.set(0, 0, 0);
      this.burst(p.clone().add(V(0, 1, 0)), 0xe879f9, 14, 5);
    }
  }
  private alive(ids: string[]) { return this.enemies.some((e) => ids.includes(e.id) && !e.dead && !e.remove); }

  /** Teaches one control at a time, and only until the player has actually used it. */
  private updateHints() {
    const i = this.input;
    if (Math.abs(i.moveX) + Math.abs(i.moveY) > 0.3) this.taught.add('move');
    if (this.meleeT > 0) this.taught.add('strike');
    if (this.blastT > 0) this.taught.add('blast');
    if (this.dodgeT > 0) this.taught.add('dodge');
    if (this.shieldActive) this.taught.add('guard');
    if (this.wallRunning) this.taught.add('wall');
    const s = this.campaign.stage;
    const near = this.enemies.some((e) => !e.dead && e.pos.distanceTo(this.pos) < 16);
    const order: Array<[NonNullable<Game3D['hint']>, boolean]> = [['move', s === S.PLAZA], ['strike', s === S.PLAZA && near], ['blast', s === S.PLAZA && near], ['dodge', s === S.PLAZA && near], ['guard', s === S.PLAZA && near && this.campaign.kills >= 2], ['wall', s === S.KIRA && !near]];
    this.hint = this.sandbox ? null : order.find(([k, on]) => on && !this.taught.has(k))?.[0] ?? null;
  }

  private updateMissions(dt: number) {
    const c = this.campaign;
    this.updateHints();
    // Pylon defence
    if (this.pylonRun) {
      const r = this.pylonRun;
      const near = r.o.pos.distanceTo(this.pos) < 17;
      if (near) r.t += dt;
      else if (Math.random() < dt) this.showToast('GET BACK TO THE PYLON — IT’S STALLING');
      const orb = r.o.mesh.getObjectByName('orb');
      if (orb) { orb.rotation.y += dt * (2 + r.t); orb.scale.setScalar(1 + (r.t / PYLON_TIME) * 0.5 + Math.sin(this.time * 14) * 0.06); }
      if (Math.random() < 0.3) this.burst(r.o.pos.clone().add(V(0, 6.7, 0)), 0xffe14d, 1, 3, 0.4);
      const n = c.pylons.length;
      if (r.wave === 0 && r.t > 0.6) { r.wave = 1; this.wave(['skirmisher', 'skirmisher', n > 0 ? 'sentinel' : 'wisp'], r.o.pos.x, r.o.pos.z, 11); }
      else if (r.wave === 1 && r.t > 6.5) { r.wave = 2; this.wave(n > 1 ? ['brute', 'skirmisher'] : n > 0 ? ['warden', 'skirmisher', 'wisp'] : ['skirmisher', 'warden'], r.o.pos.x, r.o.pos.z, 11); }
      if (r.t >= PYLON_TIME) {
        r.o.activated = true;
        this.lightPylon(r.o);
        if (!c.pylons.includes(r.o.id)) c.pylons.push(r.o.id);
        this.pylonRun = null;
        this.burst(r.o.pos.clone().add(V(0, 6.7, 0)), 0xffe14d, 40, 11);
        this.shockwaves.spawn(r.o.pos, 0xffe14d, 9, 0.6);
        this.pillarFlashes.spawn(r.o.pos, 0xfde68a, 1);
        audioManager.playSfx('pylon_online');
        this.gain(3000);
        this.addShards(40, r.o.pos.clone().add(V(0, 5, 0)));
        this.triggerSynergy(`PYLON ONLINE (${c.pylons.length}/3)`, '#ffe14d');
        if (!this.sandbox) {
          if (c.pylons.length === 1) this.cb.onTriggerDialogue('pylon_first');
          this.saveProgress();
          this.checkAutoAdvance();
        }
      }
    }
    if (this.sandbox && !this.inVeil) return;
    if (c.stage === S.ECHO && !this.inVeil && !this.enemies.some((e) => e.kind === 'echo' && !e.dead)) {
      const [x, z] = ECHO_PATH[0];
      this.echoLeg = 1;
      this.spawnEnemy('echo', x, z, false);
    }
    if (c.stage === S.SIGILS) for (const o of this.world.objects) {
      if (o.kind !== 'sigil' || o.activated || this.sigilGuards.has(o.id) || o.pos.distanceTo(this.pos) > 24) continue;
      const n = c.sigils.length;
      this.sigilGuards.set(o.id, this.wave(n === 0 ? ['skirmisher', 'warden'] : n === 1 ? ['warden', 'sentinel', 'skirmisher'] : ['brute', 'sentinel', 'wisp'], o.pos.x, o.pos.z, 7));
      this.showToast('THE WARD WAKES ITS GUARDS');
    }
    if (c.stage === S.SIEGE) {
      if (!this.siege) {
        if (this.pos.distanceTo(SIEGE_POS) < 26) {
          this.checkpoint.copy(SIEGE_POS).add(V(0, 0, 14)); this.siege = { wave: 0, ids: [], rest: 1 }; this.cb.onTriggerDialogue('siege_start'); }
      } else if (!this.alive(this.siege.ids)) {
        this.siege.rest -= dt;
        if (this.siege.rest <= 0) {
          this.siege.wave++;
          const w = this.siege.wave;
          this.siege.rest = 2.4;
          if (w === 4) {
            this.siege = null;
            this.addShards(250, this.pos.clone().add(V(0, 2.5, 0)));
            this.cb.onTriggerDialogue('siege_done');
            this.completeStage(S.SIEGE);
          } else {
            const sets: EnemyKind[][] = [['skirmisher', 'skirmisher', 'skirmisher', 'sentinel', 'skirmisher'], ['warden', 'warden', 'wisp', 'sentinel', 'wisp', 'skirmisher'], ['drum_boss', 'skirmisher', 'skirmisher']];
            this.siege.ids = this.wave(sets[w - 1], SIEGE_POS.x, SIEGE_POS.z, 13, w === 2 ? 'commander' : null);
            if (w > 1) this.dropOrbs(this.pos, 2, 25);
            if (w === 1) audioManager.setMusic('siege');
            if (w === 3) { this.cb.onTriggerDialogue('siege_boss'); audioManager.setMusic('corvus'); }
            else this.showToast(`WAVE ${w} OF 3`);
          }
        }
      }
    }
    this.sigilGuards.forEach((ids, id) => { const o = this.world.objects.find((w) => w.id === id); if (o) this.keepReachable(ids, o.pos.x, o.pos.z, 30, dt); });
    if (this.siege) this.keepReachable(this.siege.ids, SIEGE_POS.x, SIEGE_POS.z, 34, dt);
    if (this.inVeil) this.updateVeil();
  }

  // ================= Season 1 =================
  private seasonHooks(): SeasonHooks {
    const riftborn: EnemyKind[] = ['skirmisher', 'sentinel', 'warden', 'skirmisher', 'wisp'];
    return {
      pos: () => this.pos,
      free: (x, z) => this.nav.nearestFree(x, z),
      spawnRiftborn: (x, z, count) => this.wave(riftborn.slice(0, count), x, z, 7),
      isAlive: (id) => this.enemies.some((e) => e.id === id && !e.dead && !e.remove),
      spawnZX: (kind) => this.spawnZX(kind),
      playPower: (id, at, target) => this.zxFx.play(id, at, target),
      dialogue: (id) => this.cb.onTriggerDialogue(id),
      toast: (msg) => this.showToast(msg),
      shards: (n, at) => this.addShards(n, at),
      music: (id) => audioManager.setMusic(id),
      sfx: (id) => audioManager.playSfx(id),
      fireworks: (n) => { if (this.newYearSet.launch(this.pos, this.camYaw, this.settings.reducedFlash ? 1 : n)) audioManager.playSfx('firework'); },
      save: () => this.saveProgress(),
    };
  }

  /** Reward for all twelve medallions: Lan wears one for the rest of the game. */
  private wearMedallion() {
    this.zxMedalShown = true;
    const lan = this.world.npcs.get('npc_lan');
    if (!lan) return;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 18).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xa86e00, emissiveIntensity: 0.7 }));
    m.position.set(0, 1.24, 0.24);
    lan.group.add(m);
  }

  private spawnZX(kind: 'duel' | 'boss') {
    if (this.zxSpawned) return;
    this.zxSpawned = true;
    this.zxDuel = kind === 'duel';
    this.zxArena = this.zxDuel ? { x: 0, z: -105, r: 27 } : { x: 0, z: 0, r: 33 };
    this.zxHasteT = this.zxVortexT = this.zxChillT = 0;
    this.zxCd = {};
    const { x, z, r } = this.zxArena;
    // Nobody else interrupts this fight
    for (const e of this.enemies) if (!isBoss(e.kind) && !e.dead && Math.hypot(e.pos.x - x, e.pos.z - z) < r + 10) { e.dead = true; e.respawn = 240; e.group.visible = false; if (e.temporary) { e.remove = true; this.scene.remove(e.group); } }
    this.endRingRun();
    this.endDelivery();
    const a = Math.atan2(this.pos.x - x, this.pos.z - z) + 0.55;
    const e = this.spawnEnemy('zx_boss', x + Math.sin(a) * 17, z + Math.cos(a) * 17, false, 0.4);
    e.attackCd = 1.6;
    e.lastHurt = this.time;
    this.zxFx.play('zx_teleportation', e.pos, this.pos);
    this.checkpoint.set(0, 0, this.zxDuel ? -84 : 16);
    this.hazards.setArena(this.zxDuel ? 'spire' : 'plaza');
    this.camYaw = Math.atan2(-(e.pos.x - this.pos.x), -(e.pos.z - this.pos.z));
    audioManager.setMusic('zx');
    audioManager.playSfx('teleport');
  }

  private endZX(e: Enemy) {
    this.zxSpawned = false;
    this.zxVortexT = this.zxChillT = 0;
    e.dead = true;
    e.remove = true;
    if (e.warn) { this.scene.remove(e.warn); e.warn = null; }
    this.scene.remove(e.group);
    this.zxFx.play(this.zxDuel ? 'zx_teleportation' : 'zx_portal_creation', e.pos, this.pos);
    this.burst(this.enemyCenter(e), 0xd92f50, 50, 11);
    this.hazards.clear();
    this.skeletalArm.clear();
    this.projectiles = this.projectiles.filter((p) => { if (p.owner === 'enemy') this.scene.remove(p.mesh); return p.owner !== 'enemy'; });
    this.losses = 0;
    this.shake(0.5, 0.5);
    audioManager.setMusic('explore');
    this.seasonOne.onZXBeaten();
  }

  // ================= The Veil =================
  private enterVeil() {
    this.inVeil = true;
    this.cityRoot.visible = false;
    this.veil.group.visible = true;
    this.sky.veil = true;
    this.memories = 0;
    this.nullSpawned = false;
    this.veil.shards.forEach((k) => { k.taken = false; k.mesh.visible = true; });
    this.veilLast = this.veil.islands[0];
    this.flying = false;
    this.endRingRun();
    this.endDelivery();
    this.pos.copy(this.veil.start);
    this.vel.set(0, 0, 0);
    this.camPos.set(0, 0, 0);
    this.camYaw = 0;
    this.facing = Math.PI;
    audioManager.playSfx('blackhole');
    audioManager.setMusic('veil');
    audioManager.setRain(0);
    this.pillarFlashes.spawn(this.pos, 0xd9a8ff, 1.2, 22);
    if (!this.sandbox) this.cb.onTriggerDialogue('veil_enter');
  }
  private leaveVeil() {
    this.inVeil = false;
    this.cityRoot.visible = true;
    this.veil.group.visible = false;
    this.sky.veil = false;
    this.nullSpawned = false;
    this.dropClones();
    this.pos.set(-8, 0, -7);
    this.vel.set(0, 0, 0);
    this.camPos.set(0, 0, 0);
    this.diving = false;
    this.flying = false;
    audioManager.setMusic('explore');
  }
  private updateVeil() {
    const v = this.veil;
    if (this.grounded) for (const i of [...v.islands, v.arena]) if (Math.abs(this.pos.x - i.x) < i.w / 2 && Math.abs(this.pos.z - i.z) < i.d / 2 && Math.abs(this.pos.y - i.y) < 1) this.veilLast = i;
    if (this.pos.y < this.veilLast.y - 24) {
      this.pos.set(this.veilLast.x, this.veilLast.y + 0.2, this.veilLast.z);
      this.vel.set(0, 0, 0);
      this.flying = false;
      this.diving = false;
      this.camPos.set(0, 0, 0);
      this.hp = Math.max(1, this.hp - 8);
      this.showToast('THE VEIL PUTS YOU BACK');
      audioManager.playSfx('teleport');
    }
    v.shards.forEach((k, i) => {
      if (k.taken) return;
      k.mesh.rotation.y += 0.03;
      k.mesh.position.y = k.pos.y + Math.sin(this.time * 2 + i) * 0.25;
      if (k.pos.distanceTo(this.chest()) < 2.2) {
        k.taken = true;
        k.mesh.visible = false;
        this.memories++;
        this.burst(k.pos, 0xffd6f6, 30, 8);
        audioManager.playSfx('pickup');
        this.gain(4000);
        if (!this.sandbox) this.cb.onTriggerDialogue(`mem_${this.memories}`);
      }
    });
    const a = v.arena;
    if (!this.nullSpawned && this.memories >= 4 && Math.abs(this.pos.x - a.x) < 22 && Math.abs(this.pos.z - a.z) < 22 && Math.abs(this.pos.y - a.y) < 1.5) {
      this.nullSpawned = true;
      this.spawnEnemy('null_boss', a.x, a.z - 14, false, a.y);
      audioManager.setMusic('vex');
      if (!this.sandbox) this.cb.onTriggerDialogue('null_intro');
    }
  }

  private updateEcho(e: Enemy, edt: number, dist: number) {
    const [tx, tz] = ECHO_PATH[this.echoLeg % ECHO_PATH.length];
    const to = V(tx - e.pos.x, 0, tz - e.pos.z);
    if (to.length() < 2) { this.echoLeg++; return; }
    // It keeps just ahead of a chaser and gets cocky when you fall behind
    const speed = (dist < 9 ? 12.4 : dist < 26 ? 10.5 : 4.5) * (e.hitFlash > 0 ? 0.35 : 1) * (0.7 + 0.3 * (e.hp / e.maxHp));
    e.pos.addScaledVector(to.normalize(), speed * edt);
    e.pos.y = 0.4 + Math.sin(this.time * 3) * 0.5;
    e.facing = Math.atan2(to.x, to.z);
    if (Math.random() < 0.5) this.burst(this.enemyCenter(e), 0xffc84a, 1, 1.5, 0.6);
  }

  private updateDrummer(e: Enemy, edt: number, dist: number) {
    if (e.hp / e.maxHp < 0.5 && e.phase === 1) { this.bossPhase(e, 2, 'THE PERCUSSIONIST DOUBLES THE TEMPO', 0xff8a2b); this.wave(['skirmisher', 'skirmisher'], e.pos.x, e.pos.z, 8); }
    const floor = V(e.pos.x, 0.1, e.pos.z);
    if (e.telegraph > 0) {
      e.telegraph -= edt;
      if (e.telegraph <= 0) {
        const k = e.telegraphKind;
        if (k === 'drumroll') {
          this.hazards.wave(floor, 0xff8a2b, 13, e.phase === 2 ? 15 : 12, 24);
          this.shake(0.35, 0.3);
          audioManager.playSfx('land');
          audioManager.playSfx('blackhole');
          if (dist < 4.5 && this.pos.y < 2) this.damagePlayer(16, e.pos);
          if (e.chain < (e.phase === 2 ? 3 : 2)) { e.chain++; e.telegraph = e.phase === 2 ? 0.6 : 0.8; }
        } else if (k === 'charge') {
          e.vel.copy(V(Math.sin(e.facing), 0, Math.cos(e.facing))).multiplyScalar(46);
          e.dashT = 0.55;
          audioManager.playSfx('dodge');
        } else for (let i = -1; i <= 1; i++) this.fire('pillar', 'enemy', this.pos.clone().add(V(i * 4.4, 0, i * 2)).setY(0), V(), 0, 14, 0xff8a2b, 1.5, false, 0.95);
      }
    } else if (e.attackCd <= 0) {
      const k = this.pickMove(e, [['drumroll', 3], ['charge', dist > 6 ? 3 : 1], ['cymbals', 2]]);
      e.telegraphKind = k;
      e.chain = 0;
      e.telegraph = k === 'drumroll' ? 1.0 : 0.8;
      if (k === 'charge') this.hazards.lane(floor, V(Math.sin(e.facing), 0, Math.cos(e.facing)), 16, 3.4, 0.8);
      e.attackCd = e.phase === 2 ? 1.9 : 2.5;
    } else if (dist > 4) e.vel.addScaledVector(V(this.pos.x - e.pos.x, 0, this.pos.z - e.pos.z).normalize(), 12 * edt);
    if (e.dashT > 0 && dist < 3.2 && this.pos.y < 3) { this.damagePlayer(18, e.pos); e.dashT = 0; }
    e.vel.multiplyScalar(Math.max(0, 1 - edt * 3));
    const prev = e.pos.clone();
    e.pos.addScaledVector(e.vel, edt);
    if (this.pointInSolid(e.pos.clone().add(V(0, 1.2, 0)))) { e.pos.copy(prev); e.vel.multiplyScalar(-0.25); }
    e.pos.y = 0;
  }

  /** NULL fights with EXE's own moves. */
  private updateNull(e: Enemy, edt: number, dist: number) {
    const a = this.veil.arena;
    const r = e.hp / e.maxHp;
    const phase = r < 0.33 ? 3 : r < 0.67 ? 2 : 1;
    if (phase > e.phase) this.bossPhase(e, phase, phase === 2 ? 'NULL: “You hit like someone with something to lose.”' : 'NULL: “Stop. Running.”', 0xff2f9e);
    const body = e.char as ExeDouble;
    const floor = V(e.pos.x, a.y + 0.05, e.pos.z);
    const fwd = V(Math.sin(e.facing), 0, Math.cos(e.facing));
    if (e.telegraph > 0) {
      e.telegraph -= edt;
      const k = e.telegraphKind;
      if (k === 'leap') {
        const t = 1 - Math.max(0, e.telegraph) / 0.95;
        e.pos.y = a.y + Math.sin(t * Math.PI) * 9;
        if (e.diveTarget) { e.pos.x += (e.diveTarget.x - e.pos.x) * Math.min(1, edt * 4); e.pos.z += (e.diveTarget.z - e.pos.z) * Math.min(1, edt * 4); }
        body.pose = { grounded: false, diving: t > 0.5, vy: 1 };
      } else body.pose = {};
      if (e.telegraph <= 0) {
        if (k === 'rush') {
          e.vel.copy(fwd).multiplyScalar(48);
          e.dashT = 0.4;
          audioManager.playSfx('dodge');
        } else if (k === 'shot') {
          const n = e.phase === 3 ? 5 : e.phase === 2 ? 3 : 1;
          const base = this.chest().sub(this.enemyCenter(e)).normalize();
          const side = V(-base.z, 0, base.x);
          for (let i = 0; i < n; i++) this.fire('feather', 'enemy', this.enemyCenter(e).add(V(0, 0.2, 0)), base.clone().addScaledVector(side, (i - (n - 1) / 2) * 0.16).normalize(), 27, 12, 0xff2f9e, 0.42, false, 2.2);
          audioManager.playSfx('charge_beam');
          e.strike = 1;
        } else if (k === 'leap') {
          e.pos.y = a.y;
          this.burst(e.pos.clone().add(V(0, 0.4, 0)), 0xff2f9e, 34, 10);
          this.shake(0.4, 0.3);
          audioManager.playSfx('land');
          if (dist < 4 && this.pos.y - a.y < 2) this.damagePlayer(16, e.pos);
          this.hazards.wave(V(e.pos.x, a.y + 0.05, e.pos.z), 0xff2f9e, 11, 14, 22);
          if (e.warn) { this.scene.remove(e.warn); e.warn = null; }
        } else if (k === 'blink_strike') {
          if (dist < 3) this.damagePlayer(13, e.pos);
          audioManager.playSfx('melee');
        } else if (k === 'beams') {
          const at = Math.atan2(this.pos.x - e.pos.x, this.pos.z - e.pos.z);
          const spin = (Math.random() < 0.5 ? 1 : -1) * 0.85;
          this.hazards.beam(() => V(e.pos.x, a.y, e.pos.z), 2, 0xff2f9e, 13, spin, 3.2, at - Math.sign(spin) * 0.7);
          e.attackCd = 4.6;
        }
      }
    } else if (e.attackCd <= 0) {
      const p2 = e.phase >= 2 ? 1 : 0;
      const k = this.pickMove(e, [['rush', 3], ['shot', 2.4], ['leap', 2.4], ['blink_strike', 2 + p2], ['beams', 1.6 * p2]]);
      e.telegraphKind = k;
      e.telegraph = { rush: 0.55, shot: 0.7, leap: 0.95, blink_strike: 0.6, beams: 0.7 }[k] ?? 0.6;
      e.facing = Math.atan2(this.pos.x - e.pos.x, this.pos.z - e.pos.z);
      if (k === 'rush') this.hazards.lane(floor, V(Math.sin(e.facing), 0, Math.cos(e.facing)), 16, 2.2, 0.55);
      else if (k === 'leap') {
        e.diveTarget = V(THREE.MathUtils.clamp(this.pos.x, a.x - 23, a.x + 23), a.y, THREE.MathUtils.clamp(this.pos.z, a.z - 23, a.z + 23));
        const warn = new THREE.Mesh(new THREE.RingGeometry(0.5, 4, 32), new THREE.MeshBasicMaterial({ color: 0xff2f9e, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
        warn.rotation.x = -Math.PI / 2;
        warn.position.copy(e.diveTarget).setY(a.y + 0.12);
        this.scene.add(warn);
        e.warn = warn;
      } else if (k === 'blink_strike') {
        this.burst(this.enemyCenter(e), 0xff2f9e, 14, 5);
        const b = this.pos.clone().addScaledVector(this.forwardDir(), -2.2);
        e.pos.set(b.x, a.y, b.z);
        audioManager.playSfx('teleport');
      }
      e.attackCd = e.phase === 3 ? 1.2 : e.phase === 2 ? 1.6 : 2.0;
    } else if (e.dashT <= 0) {
      e.vel.addScaledVector(dist > 6 ? fwd : V(-fwd.z, 0, fwd.x), (dist > 6 ? 26 : 16) * edt);
    }
    if (e.telegraph <= 0) body.pose = e.dashT > 0 ? { melee: 1 - e.dashT / 0.4, meleeStep: 1 } : e.strike > 0.5 && (e.telegraphKind === 'shot') ? { blast: true } : e.strike > 0.3 && e.telegraphKind === 'blink_strike' ? { melee: 1 - e.strike, meleeStep: 2 } : {};
    if (e.dashT > 0 && dist < 2.1 && this.pos.y - a.y < 2) { this.damagePlayer(15, e.pos); e.dashT = 0; }
    e.vel.multiplyScalar(Math.max(0, 1 - edt * 3));
    e.pos.addScaledVector(e.vel, edt);
    e.pos.x = THREE.MathUtils.clamp(e.pos.x, a.x - 24, a.x + 24);
    e.pos.z = THREE.MathUtils.clamp(e.pos.z, a.z - 24, a.z + 24);
    if (e.telegraph <= 0 || e.telegraphKind !== 'leap') e.pos.y = a.y;
  }

  // ================= Combat resolution =================
  private damageEnemy(e: Enemy, dmg: number, knock: THREE.Vector3, guardBreak: boolean) {
    if (e.dead) return;
    const toPlayer = V(this.pos.x - e.pos.x, 0, this.pos.z - e.pos.z).normalize();
    const eFwd = V(Math.sin(e.facing), 0, Math.cos(e.facing));
    if (e.shielded && !guardBreak && toPlayer.dot(eFwd) > 0.3) {
      this.dmgText.spawn(this.enemyCenter(e).add(V(0, 1, 0)), 'BLOCKED', '#fb923c');
      audioManager.playSfx('cape_parry');
      return;
    }
    if (e.shielded && guardBreak) {
      e.shielded = false;
      const sh = e.group.getObjectByName('shield');
      if (sh) sh.visible = false;
      this.dmgText.spawn(this.enemyCenter(e).add(V(0, 1.4, 0)), 'GUARD BREAK!', '#fbbf24', true);
    }
    const aura = this.combo >= 5 ? 1.18 : 1;
    const open = e.maxPoise > 0 && e.stagger > 0 ? 1.5 : 1;
    const guarded = this.commanderOf(e) !== null;
    const final = Math.max(1, Math.round(dmg * aura * this.dmgMult() * open * (guarded ? 0.6 : 1)));
    e.hp -= final;
    e.lastHurt = this.time;
    if (e.poise > 0 && e.stagger <= 0) {
      e.poise -= final * (guardBreak ? 1.15 : 0.55);
      if (e.poise <= 0) {
        e.maxPoise = Math.round(e.maxPoise * 1.15);
        e.poise = e.maxPoise;
        e.stagger = 3.2;
        e.telegraph = 0;
        e.chain = 0;
        e.vel.set(0, 0, 0);
        if (e.warn) { this.scene.remove(e.warn); e.warn = null; }
        this.triggerSynergy('STAGGERED — HIT HIM NOW', '#ffc94d');
        this.shake(0.4, 0.3);
        this.hitstop = 0.1;
        this.shockwaves.spawn(e.pos, 0xffc94d, 7, 0.6);
        this.pillarFlashes.spawn(e.pos, 0xffe9a8, 0.8);
        audioManager.playSfx('stagger');
      }
    }
    e.hitFlash = 0.12;
    const bossHit = isBoss(e.kind);
    if (e.kind === 'zx_boss' && this.zxDuel && e.hp <= e.maxHp * 0.55) {
      this.showToast(MODEL_ZX_TAUNTS.duelEnd);
      this.endZX(e);
      return;
    }
    if (!bossHit) e.vel.addScaledVector(knock, e.kind === 'brute' ? 0.2 : 1);
    this.combo++;
    this.comboDecay = 3.6;
    this.score += final * 4;
    if (final >= 30) this.hitstop = Math.max(this.hitstop, 0.045);
    if (this.combo === 4 || this.combo === 7 || this.combo === 11 || this.combo === 16 || this.combo === 22 || this.combo === 30) audioManager.playSfx('combo_up');
    else audioManager.playSfx('hit');
    this.burst(this.enemyCenter(e), 0x38bdf8, 8, 5);
    this.dmgText.spawn(this.enemyCenter(e).add(V(0, e.height * 0.6, 0)), `${final}`, guarded ? '#d8b56a' : final >= 45 ? '#fde047' : '#ffffff', final >= 45 && !guarded);
    e.hpBar?.set(Math.max(0, e.hp / e.maxHp), e.shielded);
    if (e.hp > 0) return;

    e.dead = true;
    e.respawn = this.sandbox ? 6 : 75;
    e.group.visible = false;
    if (e.warn) { this.scene.remove(e.warn); e.warn = null; }
    this.burst(this.enemyCenter(e), bossHit ? 0xe879f9 : 0x94eed8, bossHit ? 60 : 26, bossHit ? 12 : 8);
    this.shake(bossHit ? 0.6 : 0.15, bossHit ? 0.6 : 0.15);
    if (e.temporary) { e.remove = true; this.scene.remove(e.group); }
    if (bossHit) { this.losses = 0; window.setTimeout(() => { if (!this.disposed) { this.barkCd = 0; this.bark('victory'); } }, 3200); }

    if (e.kind === 'zx_boss') { this.score += 9000; this.gain(9000); this.endZX(e); return; }
    if (e.kind === 'vex_boss') {
      this.score += 5000;
      this.gain(8000);
      this.addShards(SHARD_REWARDS.boss, this.enemyCenter(e));
      this.vexSpawned = false;
      this.hazards.clear();
      e.remove = true;
      this.scene.remove(e.group);
      audioManager.setMusic('explore');
      if (!this.sandbox) {
        this.campaign.bossDefeated = true;
        this.cb.onTriggerDialogue('vex_victory');
        this.completeStage(S.VEX);
        this.cb.onVictory(this.score);
      } else this.showToast('VEX DEFEATED (SIMULATION)');
      return;
    }
    if (e.kind === 'null_boss') {
      this.score += 4000;
      this.addShards(300, this.enemyCenter(e));
      this.hazards.clear();
      e.remove = true;
      this.scene.remove(e.group);
      this.leaveVeil();
      if (!this.sandbox) { this.cb.onTriggerDialogue('null_defeat'); this.completeStage(S.VEIL); }
      return;
    }
    if (e.kind === 'drum_boss') { this.score += 2000; this.addShards(120, this.enemyCenter(e)); this.hazards.clear(); e.remove = true; this.scene.remove(e.group); audioManager.setMusic('explore'); return; }
    if (e.kind === 'echo') {
      this.addShards(80, this.enemyCenter(e));
      e.remove = true;
      this.scene.remove(e.group);
      this.cb.onTriggerDialogue('echo_caught');
      this.completeStage(S.ECHO);
      return;
    }
    if (e.kind === 'corvus_boss') {
      this.score += 3000;
      this.addShards(SHARD_REWARDS.rival, this.enemyCenter(e));
      this.rivalSpawned = false;
      this.hazards.clear();
      e.remove = true;
      this.scene.remove(e.group);
      audioManager.setMusic('explore');
      if (!this.sandbox) {
        this.campaign.rivalDefeated = true;
        this.cb.onTriggerDialogue('rival_defeat');
        this.completeStage(S.CORVUS);
      } else this.showToast('CORVUS DEFEATED (SIMULATION)');
      return;
    }
    if (e.elite) this.eliteDown(e);
    this.score += 350;
    this.gain(550);
    if (Math.random() < (this.hp < this.maxHp() * 0.5 ? 0.45 : 0.18)) this.dropOrbs(e.pos, 1, 15);
    this.bark(this.combo >= 6 ? 'combo' : 'kill', 0.22);
    this.addShards(e.kind === 'brute' ? 40 : e.kind === 'warden' ? SHARD_REWARDS.warden : SHARD_REWARDS.kill, this.enemyCenter(e));
    if (!this.sandbox) {
      this.campaign.kills++;
      if (this.campaign.stage === 0) {
        this.showToast(`RIFTBORN DEFEATED (${Math.min(this.campaign.kills, 6)}/6)`);
        if (this.campaign.kills >= 6) { this.cb.onTriggerDialogue('ch1_clear'); this.completeStage(0); }
      }
    }
  }

  private damagePlayer(raw: number, from: THREE.Vector3) {
    if (this.dodgeT > 0) {
      // Last-moment dodge: time bends around EXE and his next beam is free
      if (this.dodgeT > DODGE_TIME - 0.2 && this.phaseT <= 0) {
        this.phaseT = 1.6;
        this.supercharged = true;
        this.triggerSynergy('PERFECT DODGE — FREE BEAM', '#7fe9ff');
        audioManager.playSfx('chrono');
      }
      return;
    }
    if (this.invuln > 0 || this.dead || this.god) return;
    const facingSource = V(from.x - this.pos.x, 0, from.z - this.pos.z).normalize().dot(this.forwardDir()) > 0.1;
    if (this.shieldActive && facingSource) {
      raw = Math.round(raw * this.guardMult());
      audioManager.playSfx('cape_parry');
      this.burst(this.chest(), 0x94eed8, 8, 5);
    } else audioManager.playSfx('hurt');
    const diff = this.settings.difficulty === 'story' ? 0.55 : this.settings.difficulty === 'antihero' ? 1.35 : 1;
    const dmg = Math.max(1, Math.round(raw * diff * this.mercy()));
    this.hp = Math.max(0, this.hp - dmg);
    this.invuln = 0.85;
    this.regenT = 0;
    this.combo = 0;
    this.expression = 'hurt'; this.exprT = 0.6;
    const away = V(this.pos.x - from.x, 0, this.pos.z - from.z).normalize();
    this.vel.addScaledVector(away, 6);
    if (!this.flying) this.vel.y = Math.max(this.vel.y, 4);
    this.shake(0.25, 0.2);
    this.dmgText.spawn(this.chest().add(V(0, 1.2, 0)), `-${dmg}`, '#f43f5e', true);
    if (this.hp > 0 && this.hp < this.maxHp() * 0.3) { this.bark('lowHp', 0.6); audioManager.playSfx('low_hp'); }
    if (this.hp <= 0) {
      this.dead = true;
      this.endRingRun();
      this.cb.onPlayerDefeated();
    }
  }

  // ================= Main loop =================
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const rawDt = Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    if (rawDt > 0) this.fps = Math.round(this.fps * 0.92 + Math.min(120, 1 / rawDt) * 0.08);
    if (!this.paused && rawDt > 0 && rawDt < 0.1) this.adaptResolution(rawDt);
    if (this.paused) { this.clearOneShots(); this.renderer.render(this.scene, this.camera); return; }
    if (this.hitstop > 0) { this.hitstop -= rawDt; this.renderer.render(this.scene, this.camera); return; }
    // Fixed-timestep substepping keeps gameplay real-time even on slow frames (down to ~10 FPS)
    let remaining = rawDt * (this.slowMo ? 0.18 : 1);
    let first = true;
    while (remaining > 1e-4) {
      const dt = Math.min(remaining, 0.034);
      remaining -= dt;
      this.time += dt;
      this.step(dt);
      if (first) { this.clearOneShots(); first = false; }
    }
    this.renderer.render(this.scene, this.camera);
  };

  /** Trades sharpness for smoothness when a device can't hold its frame rate, and gives it back when it can. */
  private adaptResolution(dt: number) {
    if (dt > 1 / 45) { this.slowT += dt; this.fastT = 0; } else { this.fastT += dt; this.slowT = Math.max(0, this.slowT - dt * 0.5); }
    if (this.slowT > 2.5 && this.resScale > 0.55) this.resScale = Math.max(0.55, this.resScale - 0.12);
    else if (this.fastT > 12 && this.resScale < 1) this.resScale = Math.min(1, this.resScale + 0.08);
    else return;
    this.slowT = this.fastT = 0;
    this.applyPixelRatio();
  }

  /** One-shot inputs are consumed exactly once (never dropped, never doubled across substeps). */
  private clearOneShots() {
    const i = this.input;
    i.jumpPressed = false;
    i.meleePressed = false;
    i.blastReleased = false;
    i.capeLashPressed = false;
    i.scanPressed = false;
    i.anchorPressed = false;
    i.interactPressed = false;
    i.dodgePressed = false;
    i.slotPressed = [false, false, false, false];
  }

  private tick(dt: number) {
    for (const id of ALL_ACTIVE_POWER_IDS) if (this.cooldowns[id] > 0) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    const dec = (v: number) => Math.max(0, v - dt);
    this.invuln = dec(this.invuln);
    this.meleeT = dec(this.meleeT);
    this.meleeCd = dec(this.meleeCd);
    this.blastT = dec(this.blastT);
    this.parryWindow = dec(this.parryWindow);
    this.stealthT = dec(this.stealthT);
    this.absorbT = dec(this.absorbT);
    this.scanT = dec(this.scanT);
    this.scanCd = dec(this.scanCd);
    this.shakeT = dec(this.shakeT);
    this.dodgeT = dec(this.dodgeT);
    this.dodgeCd = dec(this.dodgeCd);
    this.phaseT = dec(this.phaseT);
    this.barkCd = dec(this.barkCd);
    if (this.meleeReset > 0) { this.meleeReset -= dt; if (this.meleeReset <= 0) this.meleeStep = 0; }
    if (this.lashT >= 0) { this.lashT += dt / 0.3; if (this.lashT > 1) this.lashT = -1; }
    if (this.comboDecay > 0) { this.comboDecay -= dt; if (this.comboDecay <= 0) this.combo = 0; }
    if (this.synergy) { this.synergy.t -= dt; if (this.synergy.t <= 0) this.synergy = null; }
    if (this.toast) { this.toast.t -= dt; if (this.toast.t <= 0) this.toast = null; }
    if (this.exprT > 0) { this.exprT -= dt; if (this.exprT <= 0) this.expression = this.combo >= 4 ? 'smirk' : 'neutral'; }
    if (this.chainT > 0) {
      this.chainT -= dt;
      if (this.chainT <= 0 && this.chainLine && !this.grapple) { this.scene.remove(this.chainLine); this.chainLine.geometry.dispose(); this.chainLine = null; }
    }
    this.regenT += dt;
    const regenDelay = 4.5 - this.up('regen');
    if (this.regenT > regenDelay && !this.dead && this.hp < this.maxHp()) this.hp = Math.min(this.maxHp(), this.hp + dt * 5.5 * (1 + 0.5 * this.up('regen')));
  }

  private step(dt: number) {
    const inp = this.input;
    this.tick(dt);

    if (!this.dead) {
      const wasShield = this.shieldActive;
      this.shieldActive = inp.capeHeld && !this.flying && this.lashT < 0;
      if (this.shieldActive && !wasShield) this.parryWindow = this.parryWin();
      if (inp.capeLashPressed) this.activatePower('cape_manipulation');
      if (inp.scanPressed || inp.anchorPressed) this.triggerScan();
      if (inp.interactPressed && (this.sandbox || this.inVeil || !this.seasonOne.interact())) this.interact();
      for (let i = 0; i < 4; i++) if (inp.slotPressed[i]) this.activatePower(this.equipped[i]);
      if (inp.dodgePressed) this.dodge();
      if (inp.meleePressed && this.meleeCd <= 0) {
        if (inp.capeHeld && !this.flying) this.activatePower('cape_manipulation');
        else if (!this.grounded && !this.flying && this.pos.y - this.groundAt(this.pos.x, this.pos.z, this.pos.y) > 2.4) this.startDive();
        else this.performMelee();
      }
      if (inp.blastHeld) this.chargeTime = Math.min(1.1, this.chargeTime + dt);
      if (inp.blastReleased) {
        if (this.chargeTime >= 0.55 || this.supercharged) this.fireBeam();
        else this.fireBolt();
        this.chargeTime = 0;
      }
    }

    this.updateMovement(dt);
    this.updateEffects(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.hazards.update(dt * (this.phaseT > 0 ? 0.25 : 1), this.time, this.pos, (d, from) => this.damagePlayer(d, from));
    this.updateDrops(dt);
    this.updateObjects(dt);
    if (!this.inVeil) this.updateBreach(dt);
    if (!this.sandbox && !this.inVeil && !this.dead) this.seasonOne.update(dt, this.time, this.campaign.stage >= LAST_STAGE, this.sky.night);
    this.seasonOne.visible = !this.sandbox && !this.inVeil;
    this.updateMissions(dt);
    this.updatePowersFx(dt);
    this.updateRingRun(dt);
    this.updateBossTriggers();
    this.updateTaunts(dt);
    this.updateElites(dt);
    this.updateDelivery(dt);
    this.skeletalArm.update(dt);
    this.zxFx.update(dt);
    this.newYearSet.group.visible = !this.inVeil;
    this.newYearSet.update(this.time, dt);
    if (this.zxChillT > 0) { this.zxChillT -= dt; const slow = Math.max(0, 1 - dt * 5); this.vel.x *= slow; this.vel.z *= slow; }
    if (!this.zxMedalShown && this.seasonOne.allMedallions) this.wearMedallion();
    this.updateParticles(dt);
    this.dmgText.update(dt);
    this.shockwaves.update(dt);
    this.pillarFlashes.update(dt);
    if (this.dodgeT > 0 || this.diving || (this.flying && this.vel.length() > 13)) this.trail.push(this.pos.clone().add(V(0, 1, 0)), this.diving ? 0.6 : 0.42);
    this.trail.update(dt);
    this.updateRig(dt);
    this.updateCamera(dt);

    // Sun & shadows follow EXE through the open world
    this.sun.position.copy(this.pos).add(V(45, 80, 30));
    this.sun.target.position.copy(this.pos);
    const turned = this.weather.update(dt, this.time, this.camera.position, this.inVeil);
    if (turned === 'start' && !this.rainTold) { this.rainTold = true; this.showToast('RAIN: VOLT ARCS FURTHER, FIRE BURNS OUT FASTER'); }
    const rain = this.inVeil ? 0 : this.weather.rain;
    this.sky.overcast = rain;
    this.fog.near = this.fogNear * (1 - 0.35 * rain);
    this.fog.far = this.fogFar * (1 - 0.3 * rain);
    audioManager.setRain(rain);
    this.sky.holdNight = !this.sandbox && this.seasonOne.wantsNight;
    this.sky.update(this.time + 8, this.camera.position, this.sun, this.hemi, this.fog, this.world.lampMat);
    this.world.city.uNight.value = this.sky.night;
    const gu = this.world.ground;
    gu.uNight.value = this.sky.night;
    gu.uTime.value = energyTime.value = this.time;
    gu.uWet.value = this.weather.wet;
    gu.uRain.value = rain;
    this.world.streetLights.setNight(Math.max(this.sky.night, rain * 0.55), this.weather.wet);
    gu.uSky.value.copy(this.fog.color);
    this.world.city.uSky.value.copy(this.fog.color);
    this.danger = this.comboDecay > 0 || this.regenT < 2 ? 1.5 : Math.max(0, this.danger - dt);
    this.atmosphere.update(dt, this.time, this.pos, this.sky.night, this.inVeil);
    if (!this.inVeil) this.life.update(dt, this.danger > 0 ? this.pos : null);
    else this.veil.hanging.position.y = 408 + Math.sin(this.time * 0.25) * 1.5;
    audioManager.setIntensity(this.danger > 0 ? 1 : this.runT > 1.2 || this.flying ? 0.55 : 0.3);
    const orbit = this.scene.getObjectByName('spireOrbit');
    if (orbit) orbit.rotation.y += dt * 0.25;
    if (!this.twinIntro && !this.inVeil && Math.hypot(this.pos.x + 96, this.pos.z - 108) < 16) {
      this.twinIntro = true;
      this.cb.onTriggerDialogue('lan_twin');
    }
    this.updateCompanion(dt);
    this.world.npcs.forEach((c, id) => {
      if (id === 'npc_lan') return;
      if (c.group.position.distanceTo(this.pos) < 70) c.animate({ time: this.time + id.length, dt, move: 0, tell: 0, strike: 0, talking: this.interactTarget?.id === id });
    });
    const fountainTop = this.scene.getObjectByName('fountainTop');
    if (fountainTop) fountainTop.position.y = 5.6 + Math.sin(this.time * 2) * 0.3;

    // Skip distant city detail
    this.cullT -= dt;
    if (this.cullT <= 0) { this.cullT = 0.2; cullSectors(this.world.sectors, this.pos.x, this.pos.z); }

    // Autosave
    this.autosaveT += dt;
    if (this.autosaveT > 25) { this.autosaveT = 0; this.saveProgress(); }

    this.hudT += dt;
    if (this.hudT >= 0.06) { this.hudT = 0; this.emitHud(); }
  }

  private updateMovement(dt: number) {
    const inp = this.input;
    const camFwd = this.camForward();
    const camRight = V(-camFwd.z, 0, camFwd.x);
    const move = V();
    if (!this.dead) {
      move.addScaledVector(camRight, inp.moveX);
      move.addScaledVector(camFwd, -inp.moveY);
    }
    const mag = Math.min(1, move.length());
    const moving = mag > 0.08;
    if (moving) {
      move.normalize();
      if (this.meleeT <= 0 && this.blastT <= 0) {
        const target = Math.atan2(move.x, move.z);
        let d = target - this.facing;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        this.facing += d * Math.min(1, dt * 14);
      }
    }

    this.wallRunning = false;
    if (this.dodgeT > 0 && !this.flying) {
      const k = this.dodgeT / DODGE_TIME;
      this.vel.x = this.dodgeDir.x * (9 + 17 * k);
      this.vel.z = this.dodgeDir.z * (9 + 17 * k);
      this.vel.y = this.grounded ? 0 : Math.max(-3, this.vel.y + GRAVITY * 0.3 * dt);
    } else if (this.diving) {
      this.vel.y = Math.max(-46, this.vel.y - 60 * dt);
    } else if (this.wall && !this.grounded && !this.flying && !this.grapple && inp.jumpHeld && moving && move.dot(this.wall) < -0.35 && this.wallT < 3.2) {
      // Wall-run (Superhuman Agility #3): sprint straight up a building, then vault the ledge
      this.wallRunning = true;
      this.wallT += dt;
      this.vel.set(this.wall.x * -2.5, THREE.MathUtils.lerp(13.5, 9, this.wallT / 3.2), this.wall.z * -2.5);
      this.facing = Math.atan2(-this.wall.x, -this.wall.z);
      this.jumpsLeft = 1;
      if (Math.random() < 0.4) this.burst(this.pos.clone().add(V(this.wall.x * -0.3, 0.2, this.wall.z * -0.3)), 0x8fe8cb, 1, 2, 0.4);
    } else if (this.grapple) {
      this.grapple.t -= dt;
      const to = this.grapple.target.clone().sub(this.pos.clone().add(V(0, 1, 0)));
      const dist = to.length();
      if (this.chainLine) {
        const p = this.chainLine.geometry.attributes.position as THREE.BufferAttribute;
        const c = this.chest();
        p.setXYZ(0, c.x, c.y, c.z);
        p.needsUpdate = true;
      }
      if (dist < 1.8 || this.grapple.t <= 0) {
        this.grapple = null;
        this.vel.y = 7;
        this.vel.x *= 0.4;
        this.vel.z *= 0.4;
        this.jumpsLeft = 1;
        this.chainT = 0.05;
      } else {
        this.vel.copy(to.normalize().multiplyScalar(24));
      }
    } else if (this.flying) {
      const target = move.clone().multiplyScalar(FLY_SPEED * mag);
      this.vel.x += (target.x - this.vel.x) * Math.min(1, dt * 6);
      this.vel.z += (target.z - this.vel.z) * Math.min(1, dt * 6);
      let vy = 0;
      if (inp.jumpHeld) vy += 8;
      if (inp.capeHeld) vy -= 8;
      this.vel.y += (vy - this.vel.y) * Math.min(1, dt * 6);
      if (!this.heavenMode) {
        this.aetherium = Math.max(0, this.aetherium - dt * 120 * this.costMult());
        if (this.aetherium <= 0) { this.flying = false; this.showToast('AETHERIUM DEPLETED — FLIGHT DISENGAGED'); }
      }
      if (Math.random() < 0.5) this.burst(this.pos.clone().add(V(0, 0.4, 0)), 0x38bdf8, 1, 1.5, 0.4);
    } else {
      // Superhuman Agility (#3): sprint ramps up after ~1s of continuous running
      if (moving && this.grounded && !this.shieldActive) this.runT += dt;
      else if (!moving) this.runT = 0;
      const sprint = THREE.MathUtils.clamp((this.runT - 0.9) / 0.5, 0, 1);
      const maxSpd = this.shieldActive ? 3.6 : THREE.MathUtils.lerp(RUN_SPEED, SPRINT_SPEED, sprint);
      const target = move.clone().multiplyScalar(maxSpd * mag);
      const accel = this.grounded ? 12 : 5;
      this.vel.x += (target.x - this.vel.x) * Math.min(1, dt * accel);
      this.vel.z += (target.z - this.vel.z) * Math.min(1, dt * accel);
      if (sprint > 0.5 && this.grounded && Math.random() < 0.35) this.burst(this.pos.clone().add(V(0, 0.15, 0)), 0x94eed8, 1, 2, 0.35);

      if (this.grounded) { this.coyote = 0.12; this.jumpsLeft = 2; this.wallT = 0; }
      else this.coyote = Math.max(0, this.coyote - dt);
      if (inp.jumpPressed && !this.dead) {
        if (this.coyote > 0) {
          this.vel.y = 9.6; this.grounded = false; this.coyote = 0; this.jumpsLeft = 1;
          audioManager.playSfx('jump');
          this.burst(this.pos.clone(), 0x94eed8, 6, 3, 0.4);
        } else if (this.jumpsLeft > 0) {
          this.vel.y = 8.8; this.jumpsLeft--;
          audioManager.playSfx('jump');
          this.burst(this.pos.clone().add(V(0, 0.2, 0)), 0x38bdf8, 10, 4, 0.4);
        }
      }
      const gliding = !this.grounded && this.vel.y < -1 && inp.jumpHeld;
      this.vel.y = Math.max(gliding ? -3 : -32, this.vel.y + (gliding ? -6 : GRAVITY) * dt);
      if (gliding) {
        // Cape glide carries momentum forward
        const f = this.forwardDir();
        this.vel.x += f.x * dt * 6;
        this.vel.z += f.z * dt * 6;
      }
    }

    this.pos.addScaledVector(this.vel, dt);
    this.resolveCollisions();
    const gy = this.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= gy) {
      if (this.diving) this.landDive(-this.vel.y);
      if (!this.grounded && this.vel.y < -14) { this.burst(this.pos.clone().add(V(0, 0.2, 0)), 0x94eed8, 14, 5, 0.5); this.shake(0.12, 0.12); audioManager.playSfx('land'); if (this.vel.y < -20) { audioManager.playSfx('land_heavy'); this.shockwaves.spawn(this.pos, 0x94eed8, 3.5, 0.35); } }
      this.pos.y = gy;
      if (this.vel.y < 0) this.vel.y = 0;
      this.grounded = true;
    } else if (this.grounded && !this.flying && this.pos.y - gy < 0.75 && this.vel.y <= 0) {
      this.pos.y = gy;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && sp > 3) { this.stepT += dt * sp; if (this.stepT > 2.6) { this.stepT = 0; audioManager.playSfx('step'); } }

    // Plasma pools burn unless frozen
    if (!this.flying && this.pos.y < 0.9) {
      for (const o of this.world.objects) {
        if (o.kind === 'plasma' && !o.activated && Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) < 8) { this.damagePlayer(9, o.pos); break; }
      }
    }
  }

  private updateEffects(dt: number) {
    if (this.scanRing) {
      this.scanRing.scale.addScalar(dt * 30);
      const m = this.scanRing.material as THREE.MeshBasicMaterial;
      m.opacity -= dt * 1.1;
      if (m.opacity <= 0) { this.scene.remove(this.scanRing); this.scanRing = null; }
    }
    if (this.chrono) {
      this.chrono.t -= dt;
      this.chrono.mesh.rotation.y += dt * 0.6;
      if (this.chrono.t <= 0) { this.scene.remove(this.chrono.mesh); this.chrono = null; }
    }
    if (this.blackHole) {
      const bh = this.blackHole;
      bh.t -= dt;
      bh.mesh.rotation.y += dt * 5;
      bh.mesh.scale.setScalar(1 + Math.sin(this.time * 14) * 0.12);
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = e.pos.distanceTo(bh.pos);
        if (d < bh.r * 1.3 && d > 0.8) {
          const boss = isBoss(e.kind);
          e.pos.addScaledVector(bh.pos.clone().sub(e.pos).setY(0).normalize(), (boss ? 3 : 10) * dt);
          if (Math.random() < 0.18) this.damageEnemy(e, 6, V(), false);
        }
      }
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        if (p.owner === 'enemy' && p.mesh.position.distanceTo(bh.pos) < bh.r) { this.scene.remove(p.mesh); this.projectiles.splice(i, 1); }
      }
      if (Math.random() < 0.6) {
        const a = Math.random() * Math.PI * 2;
        this.burst(bh.pos.clone().add(V(Math.cos(a) * bh.r * 0.8, (Math.random() - 0.5) * 3, Math.sin(a) * bh.r * 0.8)), 0xc084fc, 1, 2, 0.5);
      }
      if (bh.t <= 0) {
        audioManager.playSfx('charge_beam');
        this.shake(0.5, 0.4);
        this.burst(bh.pos, 0xe879f9, 40, 12, 0.8);
        for (const e of this.enemies) {
          if (!e.dead && e.pos.distanceTo(bh.pos) < bh.r * 1.2) this.damageEnemy(e, 95, e.pos.clone().sub(bh.pos).setY(0).normalize().multiplyScalar(8), true);
        }
        this.scene.remove(bh.mesh);
        this.blackHole = null;
      }
    }
  }

  private timeScaleAt(p: THREE.Vector3): number {
    if (this.phaseT > 0) return 0.25;
    return this.chrono && p.distanceTo(this.chrono.pos) < this.chrono.r ? 0.22 : 1;
  }

  private updateEnemies(dt: number) {
    // Beyond this a Riftborn is a few pixels tall but still costs a full set of draw calls
    const enemyRange = this.settings.quality === 'low' ? 70 : this.settings.quality === 'medium' ? 95 : 120;
    this.director.update(dt, this.enemies, this.pos, this.camForward(), this.settings.difficulty);
    if (this.pos.y < 1.5) this.nav.setGoal(this.pos.x, this.pos.z);
    for (const e of this.enemies) {
      if (e.remove) continue;
      if (e.dead) {
        if (e.temporary || isBoss(e.kind) || e.kind === 'echo') continue;
        e.respawn -= dt;
        if (e.respawn <= 0 && (this.sandbox || e.home.distanceTo(this.pos) > 55)) {
          e.dead = false; e.hp = e.maxHp; e.pos.copy(e.home); e.group.visible = true;
          e.frozen = 0; e.bound = 0; e.burn = 0; e.shielded = e.kind === 'warden';
          const sh = e.group.getObjectByName('shield');
          if (sh) sh.visible = true;
          e.hpBar?.set(1, e.shielded);
        }
        continue;
      }
      const edt = dt * this.timeScaleAt(e.pos) * (e.elite === 'swift' ? 1.32 : 1);
      e.group.position.copy(e.pos);
      e.group.rotation.y = e.facing;
      // Hit flash / frozen tint
      const flashHex = e.hitFlash > 0 ? 0xffffff : e.frozen > 0 ? 0x155e75 : e.burn > 0 ? 0x7c2d12 : -1;
      e.char.mat.emissive.setHex(flashHex >= 0 ? flashHex : 0x000000);
      e.group.visible = isBoss(e.kind) || e.kind === 'echo' || e.pos.distanceTo(this.pos) < enemyRange;
      const held = e.frozen > 0 || e.bound > 0 || e.stagger > 0;
      if (e.telegraph > 0) e.windup = Math.max(e.windup, e.telegraph);
      else { if (e.windup > 0.01) e.strike = 1; e.windup = 0; }
      e.strike = Math.max(0, e.strike - edt * 2.6);
      if (!held) {
        const moved = Math.hypot(e.pos.x - e.lastPos.x, e.pos.z - e.lastPos.z) / Math.max(edt, 1e-3);
        e.char.animate({ time: this.time + e.home.x, dt: edt, move: Math.min(1.4, moved / 5), tell: e.telegraph > 0 ? 1 - e.telegraph / Math.max(0.01, e.windup) : 0, strike: e.strike });
      }
      e.lastPos.copy(e.pos);
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.frozen = Math.max(0, e.frozen - dt);
      e.bound = Math.max(0, e.bound - dt);
      e.stagger = Math.max(0, e.stagger - dt);
      e.dashT = Math.max(0, e.dashT - edt);
      if (e.burn > 0) {
        e.burn -= dt;
        e.burnTick += dt;
        if (e.burnTick >= 0.45) { e.burnTick = 0; this.damageEnemy(e, 7, V(), false); if (e.dead) continue; }
      }
      // Telegraph pulse (readable attack tells)
      const tel = e.telegraph > 0 ? 1 + Math.sin(this.time * 40) * 0.035 : 1;
      e.group.scale.setScalar(tel * e.size);
      if (e.telegraph > 0 && flashHex < 0) e.char.mat.emissive.setHex(Math.sin(this.time * 40) > 0 ? 0x5a1400 : 0x1c0600);
      if (e.kind === 'zx_boss') e.group.visible = !(e.telegraphKind === 'ambush' && e.telegraph > 0);
      if (e.frozen > 0 || e.bound > 0 || e.stagger > 0 || this.dead) { this.director.release(e.id); e.vel.multiplyScalar(0.8); continue; }

      const toP = this.pos.clone().sub(e.pos);
      const flat = Math.hypot(toP.x, toP.z);
      const dir = V(toP.x, 0, toP.z).normalize();
      // Idle when far
      if (flat > 60 && !isBoss(e.kind) && e.kind !== 'echo') {
        e.pos.addScaledVector(e.home.clone().sub(e.pos).setY(0), Math.min(1, edt * 0.3));
        continue;
      }
      if (e.telegraph <= 0) e.facing = Math.atan2(toP.x, toP.z);
      e.attackCd -= edt;

      if (e.kind === 'vex_boss') { this.updateVex(e, edt, flat); continue; }
      if (e.kind === 'corvus_boss') { this.updateCorvus(e, edt, flat); continue; }
      if (e.kind === 'null_boss') { this.updateNull(e, edt, flat); continue; }
      if (e.kind === 'drum_boss') { this.updateDrummer(e, edt, flat); continue; }
      if (e.kind === 'echo') { this.updateEcho(e, edt, flat); continue; }
      if (e.kind === 'zx_boss') { this.updateZX(e, edt, flat); continue; }

      const flyer = e.kind === 'wisp' || e.kind === 'sentinel';
      const sep = this.director.separation(e, this.enemies, e.kind === 'brute' ? 3.5 : 2.5);
      const orbitSign = this.director.getOrbitSign(e.id);
      const tangent = V(-dir.z * orbitSign, 0, dir.x * orbitSign);
      const holdR = this.director.perimeterRadius(e.kind);

      // Street-level awareness: lose sight behind a building and they path round it instead of grinding into it
      const grounded2D = this.pos.y < 1.5 && e.pos.y < 4;
      const sees = !grounded2D || this.nav.lineClear(e.pos.x, e.pos.z, this.pos.x, this.pos.z);

      if (!sees && e.telegraph <= 0 && flat < 56) {
        const path = this.nav.direction(e.pos.x, e.pos.z);
        if (path) {
          this.director.release(e.id);
          const accel = e.kind === 'brute' ? 11 : e.kind === 'warden' ? 13 : 20;
          e.vel.x += path.x * accel * edt;
          e.vel.z += path.z * accel * edt;
          e.vel.addScaledVector(sep, 8 * edt);
          e.vel.multiplyScalar(Math.max(0, 1 - edt * 3.5));
          e.facing = Math.atan2(path.x, path.z);
          const before = e.pos.clone();
          e.pos.addScaledVector(e.vel, edt);
          if (this.pointInSolid(e.pos.clone().add(V(0, 0.8, 0)))) { e.pos.copy(before); e.vel.multiplyScalar(0.4); }
          const floor = this.groundAt(e.pos.x, e.pos.z, e.pos.y + 0.5);
          e.pos.y = flyer ? e.pos.y + (floor + 1.2 - e.pos.y) * Math.min(1, edt * 2.5) : floor;
          continue;
        }
      }

      // Nimble Skirmishers read incoming fire and sidestep it (never on Story)
      if (e.kind === 'skirmisher' && e.telegraph <= 0 && this.settings.difficulty !== 'story' && this.time >= (this.dodgeReadyAt.get(e.id) ?? 0)) {
        const incoming = this.projectiles.find((p) => p.owner === 'player' && p.mesh.position.distanceTo(e.pos) < 9
          && p.vel.x * (e.pos.x - p.mesh.position.x) + p.vel.z * (e.pos.z - p.mesh.position.z) > 0);
        if (incoming) {
          this.dodgeReadyAt.set(e.id, this.time + 1.8);
          if (Math.random() < (this.settings.difficulty === 'antihero' ? 0.65 : 0.35)) {
            e.vel.addScaledVector(tangent, 15);
            this.burst(this.enemyCenter(e), 0xc77dff, 6, 3);
          }
        }
      }

      if (e.kind === 'brute') {
        if (e.telegraph > 0) {
          e.telegraph -= edt;
          if (e.warn) (e.warn.material as THREE.MeshBasicMaterial).opacity = 0.3 + (1 - e.telegraph / 0.95) * 0.55;
          if (e.telegraph <= 0) {
            this.director.release(e.id);
            this.burst(e.pos.clone().add(V(0, 0.4, 0)), 0xf97316, 32, 9.5);
            this.shake(0.32, 0.28);
            audioManager.playSfx('blackhole');
            if (Math.hypot(this.pos.x - e.pos.x, this.pos.z - e.pos.z) < 5.0 && this.pos.y - e.pos.y < 2.2) this.damagePlayer(22, e.pos);
            if (e.warn) { this.scene.remove(e.warn); e.warn = null; }
          }
        } else if (flat < 5.8 && e.attackCd <= 0 && this.director.requestHeavy(e.id)) {
          e.telegraph = 0.95;
          e.attackCd = 3.2;
          const warn = new THREE.Mesh(new THREE.RingGeometry(0.6, 5.0, 36), new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
          warn.rotation.x = -Math.PI / 2;
          warn.position.copy(e.pos).add(V(0, 0.08, 0));
          this.scene.add(warn);
          if (e.warn) this.scene.remove(e.warn);
          e.warn = warn;
        } else if (flat < 42) {
          // Relentless heavy stalk, leaving slight space when another Brute holds heavy token
          const pull = flat > holdR ? 9.5 : 4.5;
          e.vel.addScaledVector(dir, pull * edt);
          e.vel.addScaledVector(sep, 10 * edt);
        }
        e.vel.multiplyScalar(Math.max(0, 1 - edt * 3.5));
        const prevB = e.pos.clone();
        e.pos.addScaledVector(e.vel, edt);
        if (this.pointInSolid(e.pos.clone().add(V(0, 0.8, 0)))) { e.pos.copy(prevB); e.vel.multiplyScalar(-0.3); }
        e.pos.y = this.groundAt(e.pos.x, e.pos.z, e.pos.y + 0.5);
        if (e.warn) e.warn.position.set(e.pos.x, e.pos.y + 0.08, e.pos.z);
        continue;
      }

      if (e.telegraph > 0) {
        e.telegraph -= edt;
        if (e.telegraph <= 0) {
          this.director.release(e.id);
          if (flyer) {
            const skill = this.settings.difficulty === 'story' ? 0 : this.settings.difficulty === 'antihero' ? 0.9 : 0.55;
            const [ax, az] = leadOffset(flat, 14, this.vel.x, this.vel.z, skill);
            this.fire('orb', 'enemy', this.enemyCenter(e), this.chest().add(V(ax, 0, az)).sub(this.enemyCenter(e)).normalize(), 14, 13.5, e.kind === 'wisp' ? 0xe879f9 : 0xf43f5e, 0.3, false, 3.2);
          } else {
            e.vel.addScaledVector(V(Math.sin(e.facing), 0, Math.cos(e.facing)), e.kind === 'warden' ? 12.5 : 17.5);
            e.dashT = 0.45;
          }
        }
      } else if (e.kind === 'skirmisher') {
        // Low-HP skirmishers briefly flank wider instead of blindly suiciding
        const wounded = e.hp / e.maxHp < 0.35;
        if (flat < 13 && e.attackCd <= 0 && this.director.requestMelee(e.id)) {
          e.telegraph = 0.48;
          e.attackCd = 1.9;
        } else if (flat < 42) {
          const desiredR = wounded ? 8.2 : holdR;
          const radial = flat > desiredR + 1.2 ? 17 : flat < desiredR - 1.2 ? -9 : 0;
          e.vel.addScaledVector(dir, radial * edt);
          // Tactical flank weave while awaiting token
          e.vel.addScaledVector(tangent, (e.attackCd > 0.2 ? 12 : 8) * edt);
          e.vel.addScaledVector(sep, 14 * edt);
        }
      } else if (e.kind === 'warden') {
        if (flat < 9 && e.attackCd <= 0 && this.director.requestMelee(e.id)) {
          e.telegraph = 0.62;
          e.attackCd = 2.4;
        } else if (flat < 42) {
          // Phalanx stance: hold steady shield wall facing EXE while teammates flank
          const push = flat > holdR ? 10 : flat < 4.2 ? -4 : 0;
          e.vel.addScaledVector(dir, push * edt);
          e.vel.addScaledVector(tangent, 3.5 * edt);
          e.vel.addScaledVector(sep, 12 * edt);
        }
      } else {
        if (flat < 28 && e.attackCd <= 0 && this.director.requestRanged(e.id)) {
          e.telegraph = 0.56;
          e.attackCd = e.kind === 'wisp' ? 2.1 : 2.5;
        } else if (flat < 9.5) {
          e.vel.addScaledVector(dir, -14 * edt);
        } else if (flat < 42) {
          e.vel.addScaledVector(dir, (flat > 18 ? 8 : 2) * edt);
        }
        // Clean aerial orbit flank
        e.vel.addScaledVector(tangent, 6.5 * Math.sin(this.time * 0.8 + e.home.x) * edt);
        e.vel.addScaledVector(sep, 11 * edt);
      }

      if (e.dashT > 0 && flat < 1.9 && Math.abs(toP.y) < 2.2) { this.damagePlayer(e.kind === 'warden' ? 17 : 11, e.pos); e.dashT = 0; }
      e.vel.multiplyScalar(Math.max(0, 1 - edt * 3.5));
      const prev = e.pos.clone();
      e.pos.addScaledVector(e.vel, edt);
      if (this.pointInSolid(e.pos.clone().add(V(0, 0.8, 0)))) { e.pos.copy(prev); e.vel.multiplyScalar(-0.3); }
      const g = this.groundAt(e.pos.x, e.pos.z, e.pos.y + 0.5);
      if (flyer) {
        const desired = g + 1.0 + Math.sin(this.time * 2.6 + e.home.z) * 0.5 + Math.max(0, Math.min(14, this.pos.y - g)) * 0.7;
        e.pos.y += (desired - e.pos.y) * Math.min(1, edt * 2.5);
      } else e.pos.y = g;
      if (e.pos.distanceTo(e.home) > 70) e.pos.lerp(e.home, edt * 0.5);
    }
    if (this.enemies.some((e) => e.remove)) this.enemies = this.enemies.filter((e) => !e.remove);
  }

  private updateVex(e: Enemy, edt: number, dist: number) {
    const ratio = e.hp / e.maxHp;
    const phase = ratio < 0.34 ? 3 : ratio < 0.68 ? 2 : 1;
    if (phase > e.phase) {
      this.bossPhase(e, phase, phase === 2 ? 'VEX: “Second movement. Con fuoco.”' : 'VEX: “Then let the whole city hear it!”', 0xff66e0);
      if (phase === 3 && !e.addsSpawned) {
        e.addsSpawned = true;
        this.spawnEnemy('wisp', e.pos.x + 6, e.pos.z, true);
        this.spawnEnemy('wisp', e.pos.x - 6, e.pos.z, true);
      }
    }
    e.pos.y = 0.4 + Math.sin(this.time * 2.4) * 0.3;
    const floor = V(e.pos.x, 0.25, e.pos.z);
    if (e.telegraph > 0) {
      e.telegraph -= edt;
      if (e.telegraph <= 0) {
        const k = e.telegraphKind;
        if (k === 'volley') {
          const n = e.phase === 3 ? 7 : e.phase === 2 ? 5 : 3;
          const base = this.chest().sub(this.enemyCenter(e)).normalize();
          const side = V(-base.z, 0, base.x);
          for (let i = 0; i < n; i++) this.fire('orb', 'enemy', this.enemyCenter(e).add(V(0, 0.8, 0)), base.clone().addScaledVector(side, (i - (n - 1) / 2) * 0.17).normalize(), 16, 11, 0xe879f9, 0.32, false, 3.2);
          audioManager.playSfx('blast');
          if (e.phase >= 2 && e.chain < 1) { e.chain++; e.telegraph = 0.5; }
        } else if (k === 'dash') {
          e.vel.addScaledVector(V(Math.sin(e.facing), 0, Math.cos(e.facing)), 34);
          e.dashT = 0.5;
          audioManager.playSfx('cape_lash');
        } else if (k === 'pillars') {
          const side = V(-Math.cos(e.facing), 0, Math.sin(e.facing));
          const n = e.phase === 3 ? 2 : 1;
          for (let i = -n; i <= n; i++) this.fire('pillar', 'enemy', this.pos.clone().addScaledVector(side, i * 5).setY(0), V(), 0, 14, 0xe879f9, 1.5, false, 0.95);
          this.shake(0.2, 0.25);
          audioManager.playSfx('pyro');
        } else if (k === 'shock') {
          const n = e.phase;
          for (let i = 0; i < n; i++) this.hazards.wave(floor, 0xff8be8, 13, 12 + e.phase, 28, i * 0.95);
          this.shake(0.3, 0.25);
          audioManager.playSfx('charge_beam');
        } else if (k === 'beams') {
          const a = Math.atan2(this.pos.x - e.pos.x, this.pos.z - e.pos.z);
          const spin = (Math.random() < 0.5 ? 1 : -1) * (e.phase === 3 ? 0.95 : 0.75);
          this.hazards.beam(() => V(e.pos.x, 0.2, e.pos.z), e.phase === 3 ? 3 : 2, 0xff66e0, 15, spin, 3.6, a - Math.sign(spin) * 0.7);
          e.attackCd = 5.2;
          audioManager.playSfx('charge_beam');
        } else if (k === 'rift_blink') {
          this.burst(this.enemyCenter(e), 0xe879f9, 18, 6);
          const a = Math.random() * Math.PI * 2;
          e.pos.set(Math.cos(a) * 17, 0.4, -105 + Math.sin(a) * 17);
          this.burst(this.enemyCenter(e), 0xfbbf24, 18, 6);
          audioManager.playSfx('teleport');
        }
      }
    } else if (e.attackCd <= 0) {
      const p2 = e.phase >= 2 ? 1 : 0;
      const k = this.pickMove(e, [['volley', 3], ['dash', dist < 16 ? 3 : 1], ['shock', 2], ['pillars', 2.4 * p2], ['beams', 2 * p2], ['rift_blink', 1.6]]);
      e.telegraphKind = k;
      e.chain = 0;
      e.telegraph = { volley: 0.6, dash: 0.6, shock: 0.75, pillars: 0.75, beams: 0.7, rift_blink: 0.75 }[k] ?? 0.6;
      if (k === 'dash') this.hazards.lane(floor, V(Math.sin(e.facing), 0, Math.cos(e.facing)), 13, 2.6, e.telegraph);
      if (k === 'rift_blink') this.showToast('VEX IS RIFT-BLINKING — SCAN TO ANCHOR HIM');
      else if (k === 'shock' && e.phase === 1) this.showToast('SHOCKWAVE — JUMP IT');
      else if (k === 'beams') this.showToast('RESONANCE BEAMS — KEEP MOVING');
      e.attackCd = e.phase === 3 ? 1.5 : e.phase === 2 ? 1.9 : 2.3;
    } else {
      const desired = this.pos.clone().add(V(e.pos.x > this.pos.x ? 9 : -9, 0, 0));
      e.vel.addScaledVector(desired.sub(e.pos).setY(0).normalize(), 9 * edt);
    }
    if (e.dashT > 0 && dist < 2.6) { this.damagePlayer(16, e.pos); e.dashT = 0; }
    e.vel.multiplyScalar(Math.max(0, 1 - edt * 3));
    e.pos.addScaledVector(e.vel, edt);
    const off = V(e.pos.x, 0, e.pos.z + 105);
    if (off.length() > 25) off.setLength(25);
    if (off.length() < 11) off.setLength(11); // never inside the Spire base
    e.pos.x = off.x;
    e.pos.z = off.z - 105;
  }

  private updateCorvus(e: Enemy, edt: number, dist: number) {
    const phase = e.hp / e.maxHp < 0.5 ? 2 : 1;
    if (phase > e.phase) this.bossPhase(e, 2, 'CORVUS: “Fine. No more holding back!”', 0xff3b4e);
    e.pos.y = 11;
    const ground = V(e.pos.x, 11.02, e.pos.z);
    if (e.telegraph > 0) {
      e.telegraph -= edt;
      if (e.warn) (e.warn.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(this.time * 30) * 0.25;
      if (e.telegraph <= 0) {
        const k = e.telegraphKind;
        if (k === 'feathers') {
          const n = e.phase === 2 ? 7 : 5;
          const base = this.chest().sub(this.enemyCenter(e)).normalize();
          const side = V(-base.z, 0, base.x);
          for (let i = 0; i < n; i++) this.fire('feather', 'enemy', this.enemyCenter(e), base.clone().addScaledVector(side, (i - (n - 1) / 2) * 0.14).normalize(), 20, 9, 0xef4444, 0.22, false, 2.4);
          audioManager.playSfx('blast');
        } else if (k === 'tempest') {
          // Feather ring in every direction, gaps wide enough to step through
          const off = Math.random();
          for (let i = 0; i < 14; i++) { const a = ((i + off) / 14) * Math.PI * 2; this.fire('feather', 'enemy', this.enemyCenter(e), V(Math.sin(a), 0, Math.cos(a)), 13, 9, 0xff7a5c, 0.24, false, 3); }
          audioManager.playSfx('cape_lash');
          if (e.chain < 2) { e.chain++; e.telegraph = 0.55; }
        } else if (k === 'dive' && e.diveTarget) {
          this.burst(this.enemyCenter(e), 0x94a3b8, 14, 6);
          e.pos.copy(e.diveTarget).setY(11);
          this.burst(e.pos.clone().add(V(0, 0.5, 0)), 0xef4444, 30, 9);
          this.shake(0.35, 0.3);
          audioManager.playSfx('charge_beam');
          if (Math.hypot(this.pos.x - e.pos.x, this.pos.z - e.pos.z) < 4 && Math.abs(this.pos.y - 11) < 3) this.damagePlayer(15, e.pos);
          else if (e.phase === 2) this.hazards.wave(V(e.pos.x, 11.02, e.pos.z), 0xff7a5c, 10, 13, 18);
          if (e.warn) { this.scene.remove(e.warn); e.warn = null; }
        } else if (k === 'gale') {
          // Marked straight-line rush; repeats in phase 2
          e.vel.copy(V(Math.sin(e.facing), 0, Math.cos(e.facing))).multiplyScalar(52);
          e.dashT = 0.42;
          audioManager.playSfx('dodge');
          if (e.phase === 2 && e.chain < 2) { e.chain++; e.telegraph = -1; e.attackCd = 0.5; e.lastMove = ''; }
        } else if (k === 'blink_strike') {
          if (Math.hypot(this.pos.x - e.pos.x, this.pos.z - e.pos.z) < 3.2) this.damagePlayer(13, e.pos);
          this.burst(this.enemyCenter(e), 0xef4444, 12, 6);
          audioManager.playSfx('melee');
        }
      }
    } else if (e.attackCd <= 0) {
      const p2 = e.phase === 2 ? 1 : 0;
      const again = e.telegraphKind === 'gale' && e.chain > 0 && e.chain < 3 && e.lastMove === '';
      const k = again ? 'gale' : this.pickMove(e, [['feathers', 3], ['dive', 2.6], ['gale', 2.6], ['blink_strike', 2], ['tempest', 2.2 * p2]]);
      e.telegraphKind = k;
      e.lastMove = k;
      if (!again) e.chain = 0;
      e.telegraph = { feathers: 0.55, dive: 0.9, gale: again ? 0.42 : 0.65, blink_strike: 0.62, tempest: 0.7 }[k] ?? 0.6;
      if (k === 'dive') {
        e.diveTarget = V(THREE.MathUtils.clamp(this.pos.x + this.vel.x * 0.25, -72, 72), 11, THREE.MathUtils.clamp(this.pos.z + this.vel.z * 0.25, -166, -154));
        const warn = new THREE.Mesh(new THREE.RingGeometry(0.5, 4, 32), new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
        warn.rotation.x = -Math.PI / 2;
        warn.position.copy(e.diveTarget).setY(11.12);
        this.scene.add(warn);
        if (e.warn) this.scene.remove(e.warn);
        e.warn = warn;
      } else if (k === 'gale') {
        e.facing = Math.atan2(this.pos.x - e.pos.x, this.pos.z - e.pos.z);
        this.hazards.lane(ground, V(Math.sin(e.facing), 0, Math.cos(e.facing)), 17, 2.4, e.telegraph);
      } else if (k === 'blink_strike') {
        const behind = this.pos.clone().addScaledVector(this.forwardDir(), -2.4);
        this.burst(this.enemyCenter(e), 0x94a3b8, 12, 5);
        e.pos.set(THREE.MathUtils.clamp(behind.x, -72, 72), 11, THREE.MathUtils.clamp(behind.z, -166, -154));
        audioManager.playSfx('teleport');
        this.showToast('BEHIND YOU — SCAN TO ANCHOR HIM, OR DODGE');
      }
      e.attackCd = e.phase === 2 ? 1.6 : 2.0;
    } else if (e.dashT <= 0) {
      if (dist > 9) e.vel.addScaledVector(this.pos.clone().sub(e.pos).setY(0).normalize(), 14 * edt);
      else e.vel.addScaledVector(V(-Math.cos(e.facing), 0, Math.sin(e.facing)), 10 * edt);
    }
    if (e.dashT > 0 && dist < 2.1 && this.pos.y < 13.2) { this.damagePlayer(14, e.pos); e.dashT = 0; }
    e.vel.multiplyScalar(Math.max(0, 1 - edt * 3));
    e.pos.addScaledVector(e.vel, edt);
    e.pos.x = THREE.MathUtils.clamp(e.pos.x, -72, 72);
    e.pos.z = THREE.MathUtils.clamp(e.pos.z, -166, -154);
  }

  // ================= Model ZX =================
  /** Seconds of warning for each attack. Everything he does is announced before it can hurt. */
  private static readonly ZX_TELL: Record<string, number> = {
    hand_blasts: 0.5, strength: 0.65, shockwave: 0.7, telekinesis: 1.0, psychic: 0.75, earth: 0.7, speed: 0.65, electro: 0.65,
    arm: 0.95, lightning: 0.6, ice: 0.8, vortex: 0.8, ambush: 1.0, scream: 0.9, pyro: 0.85, portal: 0.95,
  };

  private zxWarn(e: Enemy, at: THREE.Vector3, radius: number, color: number) {
    if (e.warn) this.scene.remove(e.warn);
    const m = new THREE.Mesh(new THREE.RingGeometry(radius * 0.88, radius, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(at).setY(0.14);
    this.scene.add(m);
    e.warn = m;
  }

  /**
   * Phase 1: hand blasts, strength, shockwave, telekinesis, psychic aim, earth, speed, electricity.
   * Phase 2 adds the skeletal arm, force field, lightning, ice, vortex and invisibility.
   * Phase 3 adds the sonic scream, fire, portals and time slowing.
   * He never heals past the start of his current phase, so progress is never lost.
   */
  private updateZX(e: Enemy, edt: number, dist: number) {
    const ratio = e.hp / e.maxHp;
    const phase = ratio <= 0.34 ? 3 : ratio <= 0.67 ? 2 : 1;
    if (phase > e.phase) {
      this.bossPhase(e, phase, phase === 2 ? MODEL_ZX_TAUNTS.phase2 : MODEL_ZX_TAUNTS.phase3, 0xd92f50);
      this.zxFx.play('zx_invulnerability', e.pos, this.pos);
    }
    if (this.time - e.lastHurt > 5) {
      const cap = e.maxHp * (e.phase === 3 ? 0.34 : e.phase === 2 ? 0.67 : 1);
      if (e.hp < cap) {
        e.hp = Math.min(cap, e.hp + e.maxHp * 0.01 * edt);
        if (!(this.zxCd.heal > 0)) { this.zxCd.heal = 2.2; this.zxFx.play('zx_healing_factor', e.pos, this.pos); if (!this.toast) this.showToast(MODEL_ZX_TAUNTS.heal); }
      }
    }
    for (const k of Object.keys(this.zxCd)) this.zxCd[k] = Math.max(0, this.zxCd[k] - edt);
    this.zxHasteT = Math.max(0, this.zxHasteT - edt);
    const tempo = this.zxHasteT > 0 ? 1.5 : 1;
    if (this.zxVortexT > 0) {
      this.zxVortexT -= edt;
      const pull = V(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z);
      if (this.dodgeT <= 0 && pull.length() > 1) this.vel.addScaledVector(pull.normalize(), 34 * edt);
      if (this.zxVortexT <= 0 && dist < 4.5) this.damagePlayer(12, e.pos);
    }

    if (e.telegraph > 0) {
      e.telegraph -= edt * tempo;
      if (e.warn) (e.warn.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(this.time * 22) * 0.25;
      if (e.telegraph <= 0) this.zxStrike(e, dist);
    } else if (e.attackCd <= 0) {
      const p2 = e.phase >= 2 ? 1 : 0;
      const p3 = e.phase >= 3 ? 1 : 0;
      const ready = (k: string) => (this.zxCd[k] > 0 ? 0 : 1);
      this.zxBegin(e, this.pickMove(e, [
        ['hand_blasts', 2.6], ['strength', dist < 6 ? 2.4 : 0], ['shockwave', dist < 12 ? 1.8 : 0.4], ['telekinesis', 1.5], ['psychic', 1.3],
        ['earth', 1.4], ['speed', dist > 7 ? 1.8 : 0.4], ['electro', dist < 6 ? 1.8 : 0],
        ['arm', 3 * p2 * ready('arm')], ['guard', 1.6 * p2 * ready('guard')], ['lightning', 1.6 * p2], ['ice', dist < 10 ? 1.7 * p2 : 0],
        ['vortex', 1.2 * p2 * ready('vortex')], ['ambush', 1.4 * p2],
        ['scream', 1.7 * p3], ['pyro', 1.7 * p3], ['portal', 1.6 * p3], ['time', 1.5 * p3 * ready('time')],
      ]));
      e.attackCd = Math.max(0, e.telegraph) + (e.phase === 3 ? 1.05 : e.phase === 2 ? 1.35 : 1.7) / tempo;
    } else if (e.dashT <= 0) {
      const to = V(this.pos.x - e.pos.x, 0, this.pos.z - e.pos.z).normalize();
      if (dist > 11) e.vel.addScaledVector(to, 24 * edt);
      else if (dist < 3.5) e.vel.addScaledVector(to, -12 * edt);
      else e.vel.addScaledVector(V(-to.z, 0, to.x), 8 * edt * (e.phase === 2 ? -1 : 1));
      if (dist > 19 && !(this.zxCd.teleport > 0)) {
        this.zxCd.teleport = 7;
        this.zxFx.play('zx_teleportation', e.pos, this.pos);
        e.pos.copy(this.pos).addScaledVector(to, -7);
        this.zxKeepInside(e.pos);
        this.zxFx.play('zx_teleportation', e.pos, this.pos);
        audioManager.playSfx('teleport');
      }
    }
    if (e.dashT > 0 && dist < 2.2 && this.pos.y < 3) { this.damagePlayer(14, e.pos); e.dashT = 0; }
    e.vel.multiplyScalar(Math.max(0, 1 - edt * 3));
    e.pos.addScaledVector(e.vel, edt);
    this.zxKeepInside(e.pos);
    // Flight: he hovers out of reach of nothing, and drops low when he attacks up close
    const hover = e.telegraph > 0 ? 0.15 : 0.5 + Math.sin(this.time * 2) * 0.12;
    e.pos.y += (hover - e.pos.y) * Math.min(1, edt * 6);
  }

  /** Inside the ring, and clear of the fountain or spire in the middle. */
  private zxKeepInside(p: THREE.Vector3) {
    const { x, z, r } = this.zxArena;
    const d = Math.max(0.01, Math.hypot(p.x - x, p.z - z));
    const c = THREE.MathUtils.clamp(d, 9.5, r - 2);
    p.x = x + ((p.x - x) / d) * c;
    p.z = z + ((p.z - z) / d) * c;
  }

  private zxBegin(e: Enemy, k: string) {
    e.telegraphKind = k;
    e.telegraph = Game3D.ZX_TELL[k] ?? 0;
    e.chain = 0;
    e.facing = Math.atan2(this.pos.x - e.pos.x, this.pos.z - e.pos.z);
    const dir = V(Math.sin(e.facing), 0, Math.cos(e.facing));
    const feet = V(e.pos.x, 0.02, e.pos.z);
    const here = V(this.pos.x, 0, this.pos.z);
    const lane = (length: number, width: number) => this.hazards.lane(feet, dir, length, width, e.telegraph);
    switch (k) {
      case 'strength': this.zxWarn(e, feet, 4.4, 0xff9a4d); break;
      case 'electro': this.zxWarn(e, feet, 5.4, 0xfff06b); this.zxFx.play('zx_electrokinesis', e.pos, this.pos); break;
      case 'telekinesis': this.zxFx.play('zx_telekinesis', e.pos, this.pos); audioManager.playSfx('chrono'); break;
      case 'psychic': this.zxFx.play('zx_psychic', e.pos, this.pos); audioManager.playSfx('scan'); break;
      case 'earth': lane(20, 2.6); break;
      case 'speed': lane(17, 2.4); break;
      case 'ice': lane(9, 5); break;
      case 'scream': lane(15, 5); break;
      case 'arm': e.diveTarget = here.clone().addScaledVector(this.vel.clone().setY(0), 0.3); this.zxWarn(e, e.diveTarget, 3.6, 0xe9e6da); this.zxCd.arm = 8; break;
      case 'lightning': e.diveTarget = here; this.zxWarn(e, here, 2.6, 0xfff7b0); break;
      case 'ambush': e.diveTarget = here; this.zxWarn(e, here, 3.6, 0xa5f3fc); this.zxFx.play('zx_invisibility', e.pos, this.pos); audioManager.playSfx('dodge'); break;
      case 'vortex': this.zxCd.vortex = 10; this.zxWarn(e, feet, 4.5, 0x9be8f7); break;
      case 'portal': this.zxFx.play('zx_portal_creation', e.pos, this.pos); audioManager.playSfx('breach_open'); e.diveTarget = here.clone().add(V(0, 3.4, 0)).addScaledVector(dir, 7); break;
      case 'guard': {
        this.zxCd.guard = 13;
        e.shielded = true;
        if (e.char.shield) e.char.shield.visible = true;
        // Half the time the skeletal arm rises beside him as part of the guard
        if (Math.random() < 0.5) this.skeletalArm.summon(feet.clone().addScaledVector(dir, 2.4), 'shield');
        else this.zxFx.play('zx_force_fields', e.pos, this.pos);
        this.showToast('HE’S GUARDING. BREAK IT WITH A BEAM OR HEAVY HIT');
        break;
      }
      case 'time': this.zxCd.time = 18; this.zxHasteT = 5; this.zxFx.play('zx_time_slowing', e.pos, this.pos); audioManager.playSfx('chrono'); this.showToast('TIME SLOWS. ONLY HE IS MOVING FASTER'); break;
      default: break;
    }
  }

  private zxStrike(e: Enemy, dist: number) {
    const k = e.telegraphKind;
    const from = this.enemyCenter(e);
    const feet = V(e.pos.x, 0.1, e.pos.z);
    const dir = V(Math.sin(e.facing), 0, Math.cos(e.facing));
    const low = this.pos.y < 3;
    const fx = (id: string, at = e.pos, target = this.pos) => this.zxFx.play(`zx_${id}`, at, target);
    const inLane = (length: number, width: number) => {
      const r = V(this.pos.x - e.pos.x, 0, this.pos.z - e.pos.z);
      const along = r.dot(dir);
      return along > -0.5 && along < length && Math.abs(r.x * dir.z - r.z * dir.x) < width / 2;
    };
    const bolts = (origin: THREE.Vector3, target: THREE.Vector3, n: number, spread: number, speed: number, color: number, dmg: number) => {
      const base = target.clone().sub(origin).normalize();
      const side = V(-base.z, 0, base.x);
      for (let i = 0; i < n; i++) this.fire('bolt', 'enemy', origin, base.clone().addScaledVector(side, (i - (n - 1) / 2) * spread).normalize(), speed, dmg, color, 0.28, false, 2.4);
    };
    if (e.warn && k !== 'lightning') { this.scene.remove(e.warn); e.warn = null; }
    e.strike = 1;
    if (k === 'hand_blasts') { fx('hand_blasts'); bolts(from, this.chest(), e.phase + 2, 0.16, 22, 0xff6b8d, 9); audioManager.playSfx('blast'); }
    else if (k === 'strength') { fx('strength'); if (dist < 4.4 && low) this.damagePlayer(16, e.pos); this.shake(0.4, 0.3); audioManager.playSfx('melee_heavy'); }
    else if (k === 'shockwave') { fx('shockwave'); this.hazards.wave(feet, 0xffe0bd, 12, 14, 24); this.shake(0.3, 0.3); audioManager.playSfx('land_heavy'); }
    else if (k === 'telekinesis') {
      for (let i = 0; i < 5; i++) {
        const o = from.clone().add(V(Math.cos(i * 1.26) * 2.2, 0.8, Math.sin(i * 1.26) * 2.2));
        this.fire('slab', 'enemy', o, this.chest().sub(o).normalize(), 15 + i * 2.4, 10, 0xb59ad6, 0.45, false, 2.6);
      }
      audioManager.playSfx('cape_lash');
    } else if (k === 'psychic') { bolts(from, this.chest().addScaledVector(this.vel.clone().setY(0), dist / 26), 3, 0.05, 26, 0xf0abfc, 10); audioManager.playSfx('blast'); }
    else if (k === 'earth') { fx('earth_manipulation'); for (let i = 1; i <= 6; i++) this.fire('pillar', 'enemy', feet.clone().setY(0).addScaledVector(dir, i * 3.2), V(), 0, 13, 0xb08a5e, 1.4, false, 0.55 + i * 0.09); this.shake(0.3, 0.4); audioManager.playSfx('land_heavy'); }
    else if (k === 'speed') { fx('super_speed'); e.vel.copy(dir).multiplyScalar(50); e.dashT = 0.42; audioManager.playSfx('dodge'); }
    else if (k === 'electro') { fx('electrokinesis'); if (dist < 5.4 && low) this.damagePlayer(14, e.pos); audioManager.playSfx('pylon_zap'); }
    else if (k === 'arm' && e.diveTarget) this.skeletalArm.summon(e.diveTarget, Math.random() < 0.5 ? 'grab' : 'strike');
    else if (k === 'lightning' && e.diveTarget) {
      fx('lightning', e.pos, e.diveTarget);
      if (Math.hypot(this.pos.x - e.diveTarget.x, this.pos.z - e.diveTarget.z) < 2.6 && this.pos.y < 8) this.damagePlayer(13, e.diveTarget);
      this.pillarFlashes.spawn(e.diveTarget, 0xfff7b0, 1);
      audioManager.playSfx('pylon_zap');
      if (e.warn) { this.scene.remove(e.warn); e.warn = null; }
      if (e.chain < 2) { e.chain++; e.telegraph = 0.55; e.attackCd = 1.6; e.diveTarget = V(this.pos.x, 0, this.pos.z); this.zxWarn(e, e.diveTarget, 2.6, 0xfff7b0); }
    } else if (k === 'ice') { fx('ice_breath'); if (inLane(9, 5) && low) { this.damagePlayer(10, e.pos); if (this.dodgeT <= 0) this.zxChillT = 1.8; } audioManager.playSfx('arctic'); }
    else if (k === 'vortex') { fx('vortex'); this.zxVortexT = 1.7; audioManager.playSfx('blackhole'); }
    else if (k === 'ambush' && e.diveTarget) {
      e.pos.set(e.diveTarget.x, 0.15, e.diveTarget.z).addScaledVector(dir, -1.8);
      this.zxKeepInside(e.pos);
      fx('invisibility'); fx('strength', e.diveTarget);
      if (Math.hypot(this.pos.x - e.diveTarget.x, this.pos.z - e.diveTarget.z) < 3.6 && low) this.damagePlayer(15, e.diveTarget);
      audioManager.playSfx('melee_heavy');
    } else if (k === 'scream') { fx('sonic_scream'); if (inLane(15, 5) && this.pos.y < 5) this.damagePlayer(15, e.pos); this.shake(0.5, 0.5); audioManager.playSfx('boss_roar'); }
    else if (k === 'pyro') { fx('pyrokinesis'); this.hazards.wave(feet, 0xff7a2b, 12, 12, 28); this.hazards.wave(feet, 0xffc04a, 12, 12, 28, 0.75); audioManager.playSfx('pyro'); }
    else if (k === 'portal' && e.diveTarget) { bolts(e.diveTarget, this.chest(), 5, 0.13, 17, 0xc4b5fd, 10); audioManager.playSfx('blast'); }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const pdt = p.owner === 'enemy' ? dt * this.timeScaleAt(p.mesh.position) : dt;
      p.mesh.position.addScaledVector(p.vel, pdt);
      p.life -= pdt;
      const mp = p.mesh.position;
      const kill = () => { this.scene.remove(p.mesh); this.projectiles.splice(i, 1); };
      if (p.life <= 0) { kill(); continue; }
      if (p.kind !== 'pillar' && (this.pointInSolid(mp) || mp.y < 0)) { this.burst(mp, p.color, 5, 3, 0.35); kill(); continue; }

      if (p.owner === 'player') {
        let consumed = false;
        for (const o of this.world.objects) {
          if (o.kind === 'sigil' && !o.activated && o.pos.clone().add(V(0, 4, 0)).distanceTo(mp) < 2.6) { this.activateSigil(o); consumed = !p.piercing; break; }
          if (o.kind === 'civilian' && !o.activated && o.mesh.visible && o.pos.clone().add(V(0, 1.4, 0)).distanceTo(mp) < 1.8) { this.rescue(o); consumed = !p.piercing; break; }
        }
        if (consumed) { kill(); continue; }
        for (const e of this.enemies) {
          if (e.dead || p.hitIds.has(e.id)) continue;
          const rad = e.kind === 'drum_boss' ? 2.4 : e.kind === 'vex_boss' ? 1.9 : e.kind === 'corvus_boss' ? 1.4 : 1.1;
          if (this.enemyCenter(e).distanceTo(mp) < rad + p.radius) {
            p.hitIds.add(e.id);
            let dmg = p.damage;
            if (this.stealthT > 0) { dmg = Math.round(dmg * 1.65); this.stealthT = 0; this.triggerSynergy('UMBRAL AMBUSH!', '#818cf8'); }
            if (p.kind === 'pyro') {
              e.burn = !this.inVeil && this.weather.rain > 0.35 ? 1.6 : 3.2;
              if (e.bound > 0) { dmg = Math.round(dmg * 1.85); this.triggerSynergy('SEARING SHACKLE!', '#fb923c'); }
            } else if (p.kind === 'arctic') {
              this.lock(e, 'frozen', 3.4);
            }
            this.damageEnemy(e, dmg, p.vel.clone().setY(0).normalize().multiplyScalar(2.5), p.kind === 'beam' || p.kind === 'pyro' || p.kind === 'slab');
            if (!p.piercing) { consumed = true; break; }
          }
        }
        if (consumed) kill();
        continue;
      }

      // Enemy projectile
      if (this.dead) continue;
      if (this.absorbT > 0 && p.kind !== 'pillar' && mp.distanceTo(this.chest()) < 5.5) {
        this.gain(850);
        this.supercharged = true;
        audioManager.playSfx('absorb');
        this.burst(this.chest(), 0x34d399, 12, 5);
        this.triggerSynergy('AETHER ABSORBED — BLAST SUPERCHARGED!', '#34d399');
        kill();
        continue;
      }
      const hit = p.kind === 'pillar'
        ? p.life < 0.45 && Math.hypot(mp.x - this.pos.x, mp.z - this.pos.z) < p.radius + 0.5 && this.pos.y < 7
        : mp.distanceTo(this.pos.clone().add(V(0, 1.1, 0))) < 0.95 + p.radius;
      if (!hit) continue;
      if (this.shieldActive && p.kind !== 'pillar') {
        p.owner = 'player';
        p.kind = 'bolt';
        p.vel.multiplyScalar(-1.5);
        p.damage = 42;
        p.life = 1.6;
        p.hitIds = new Set();
        p.mesh.material = this.projAssets.mat(0x94eed8);
        p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
        audioManager.playSfx('cape_parry');
        this.burst(this.chest(), 0x94eed8, 10, 5);
        if (this.parryWindow > 0) { this.supercharged = true; this.triggerSynergy('AETHER COUNTER! (FREE CHARGE BEAM)', '#38bdf8'); }
      } else {
        this.damagePlayer(p.damage, mp);
        if (p.kind !== 'pillar') kill();
      }
    }
  }

  private updateObjects(dt: number) {
    let nearest: WorldObject | null = null;
    let nd = 4.2;
    for (const o of this.world.objects) {
      const d = o.pos.distanceTo(this.pos);
      if (o.kind === 'civilian' && !o.activated) {
        o.mesh.visible = !!o.discovered || this.scanT > 0 || d < 12;
        if (this.scanT > 0 && d < 80) o.discovered = true;
        o.mesh.rotation.y += dt * 0.6;
      }
      if (o.kind === 'npc') {
        const mk = o.mesh.getObjectByName('npcMarker');
        if (mk) {
          mk.rotation.y += dt * 2;
          const relevant = !this.sandbox && ((o.npc === 'kira' && this.campaign.stage === S.KIRA) || (o.npc === 'pike' && this.campaign.stage === S.CRYSTALS));
          mk.visible = o.npc === 'lan' ? !this.lanFollow : relevant || o.npc !== 'kira';
          mk.scale.setScalar(relevant ? 1.6 + Math.sin(this.time * 5) * 0.2 : 1);
        }
        // NPCs turn to face EXE when near
        if (d < 10) o.mesh.rotation.y = Math.atan2(this.pos.x - o.pos.x, this.pos.z - o.pos.z);
      }
      // A following Lan must not steal the prompt from citizens, gates or other people (his HUD card toggles him)
      const outOfReach = o.npc === 'lan' && this.lanFollow;
      if (!outOfReach && (o.kind === 'npc' || (o.kind === 'civilian' && !o.activated && o.mesh.visible) || (o.kind === 'gate' && o.mesh.visible) || (o.kind === 'ring_start' && !this.ringRun) || (o.kind === 'stand' && !this.delivery)) && d < nd) { nd = d; nearest = o; }
      if (o.kind === 'gate') {
        o.mesh.visible = this.sandbox || this.campaign.stage === S.VEIL;
        const gr = o.mesh.getObjectByName('gateRing');
        if (gr) gr.rotation.z += dt * 1.5;
      }
      if (o.kind === 'ring_start') {
        const r = o.mesh.getObjectByName('rsRing');
        if (r) r.rotation.y += dt * 2;
      }
      if (o.kind === 'checkpoint') {
        const cam = this.camera.position;
        const vx = this.pos.x - cam.x;
        const vz = this.pos.z - cam.z;
        const along = Math.max(0, Math.min(0.85, ((o.pos.x - cam.x) * vx + (o.pos.z - cam.z) * vz) / (vx * vx + vz * vz || 1)));
        o.mesh.visible = this.pos.y > 3 || Math.hypot(o.pos.x - cam.x - vx * along, o.pos.z - cam.z - vz * along) > 1.1;
        if (!o.activated && d < 4.5) {
          o.activated = true;
          this.paintCheckpoint(o);
          this.checkpoint.copy(o.pos);
          this.hp = Math.min(this.maxHp(), this.hp + 30);
          audioManager.playSfx('synergy');
          this.showToast(`CHECKPOINT: ${o.label} — fast travel unlocked`);
          if (!this.campaign.checkpoints.includes(o.id)) this.campaign.checkpoints.push(o.id);
          this.saveProgress();
        } else if (o.activated && d < 4.5) this.checkpoint.copy(o.pos);
        continue;
      }
      if (o.kind === 'orb' && o.activated) {
        o.respawnT = (o.respawnT ?? 45) - dt;
        if (o.respawnT <= 0) { o.activated = false; o.mesh.visible = true; o.respawnT = 45; }
        continue;
      }
      if (o.activated) continue;
      if (o.kind === 'anchor') {
        // Fade anchors that would block the camera's view of EXE
        const nearCam = o.pos.distanceTo(this.camera.position) < 7 || o.pos.distanceTo(this.pos) < 3;
        o.mesh.visible = !nearCam;
      }
      if ((o.kind === 'crystal' || o.kind === 'lore' || o.kind === 'anchor' || o.kind === 'orb')) {
        o.mesh.rotation.y += dt * 1.5;
        o.mesh.position.y = o.pos.y + Math.sin(this.time * 2.5 + o.pos.x) * 0.25;
      }
      const pickD = o.pos.distanceTo(this.pos.clone().add(V(0, 1, 0)));
      if (o.kind === 'crystal' && pickD < 2.6) {
        o.activated = true;
        o.mesh.visible = false;
        this.gain(o.value ?? 2200);
        this.score += 300;
        audioManager.playSfx('pickup');
        this.burst(o.pos, 0x38bdf8, 16, 5);
        this.dmgText.spawn(o.pos.clone().add(V(0, 1, 0)), `+${o.value ?? 2200} Æ`, '#38bdf8');
        if (!this.campaign.crystals.includes(o.id)) this.campaign.crystals.push(o.id);
        if (!this.sandbox && this.campaign.stage === S.CRYSTALS) this.showToast(`CRYSTALS FOR PIKE: ${Math.min(5, this.campaign.crystals.length)}/5`);
        this.saveProgress();
      } else if (o.kind === 'orb' && pickD < 2.6 && this.hp < this.maxHp()) {
        o.activated = true;
        o.mesh.visible = false;
        o.respawnT = 45;
        this.hp = Math.min(this.maxHp(), this.hp + (o.value ?? 40));
        audioManager.playSfx('pickup');
        this.dmgText.spawn(o.pos.clone().add(V(0, 1, 0)), `+${o.value ?? 40} HP`, '#34d399');
      } else if (o.kind === 'lore' && pickD < 2.8) {
        o.activated = true;
        o.mesh.visible = false;
        audioManager.playSfx('pickup');
        this.score += 500;
        this.addShards(SHARD_REWARDS.lore, o.pos);
        if (!this.campaign.lore.includes(o.id)) this.campaign.lore.push(o.id);
        this.showToast(`LORE RECOVERED: ${o.label}`);
        this.cb.onLoreCollected(o.label || 'Lore', o.loreText || '');
        this.saveProgress();
      }
    }
    this.interactTarget = nearest;
  }

  private updateBossTriggers() {
    const onDeck = this.pos.y > 8 && this.pos.z < -150 && this.pos.z > -170 && Math.abs(this.pos.x) < 76;
    const wantRival = this.sandbox ? !this.rivalSpawned && onDeck : this.campaign.stage === S.CORVUS && !this.rivalSpawned && onDeck;
    if (wantRival) {
      this.rivalSpawned = true;
      const s = this.world.corvusSpawn;
      this.spawnEnemy('corvus_boss', s.x, s.z, false, 11);
      audioManager.setMusic('corvus');
      this.hazards.setArena('skyway');
      this.checkpoint.set(-24, 11, -160);
      if (!this.rivalIntroShown && !this.sandbox) { this.rivalIntroShown = true; this.cb.onTriggerDialogue('rival_intro'); }
    }
    const nearSpire = Math.hypot(this.pos.x, this.pos.z + 105) < 27;
    const wantVex = this.sandbox ? !this.vexSpawned && nearSpire : this.campaign.stage === S.VEX && !this.vexSpawned && nearSpire;
    if (wantVex) {
      this.vexSpawned = true;
      // Enter on the player's side of the Spire so the introduction is on camera
      const a = Math.atan2(this.pos.x, this.pos.z + 105) + 0.45;
      const v = this.spawnEnemy('vex_boss', Math.sin(a) * 14, -105 + Math.cos(a) * 14, false, 0.4);
      this.burst(this.enemyCenter(v), 0xff66e0, 40, 10);
      this.camYaw = Math.atan2(-(v.pos.x - this.pos.x), -(v.pos.z - this.pos.z));
      audioManager.setMusic('vex');
      this.hazards.setArena('spire');
      this.checkpoint.set(12, 0, -82);
      if (!this.vexIntroShown && !this.sandbox) { this.vexIntroShown = true; this.cb.onTriggerDialogue('vex_intro'); }
    }
    // Spire barrier visual: crystal pulses red until the Anchor is built
    const crystal = this.scene.getObjectByName('spireCrystal');
    if (crystal) { crystal.rotation.y += 0.01; crystal.position.y = 57 + Math.sin(this.time) * 1.2; }
  }

  private updateParticles(dt: number) {
    for (let i = this.particleData.length - 1; i >= 0; i--) {
      const p = this.particleData[i];
      p.life -= dt;
      if (p.life <= 0) { this.particleData.splice(i, 1); continue; }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.y -= 6 * dt;
    }
    const n = Math.min(this.particleData.length, MAXP);
    for (let i = 0; i < n; i++) {
      const p = this.particleData[i];
      const f = p.life / p.maxLife;
      this.particlePos[i * 3] = p.pos.x;
      this.particlePos[i * 3 + 1] = p.pos.y;
      this.particlePos[i * 3 + 2] = p.pos.z;
      this.particleCol[i * 3] = p.r * f;
      this.particleCol[i * 3 + 1] = p.g * f;
      this.particleCol[i * 3 + 2] = p.b * f;
    }
    this.particleGeo.setDrawRange(0, n);
    (this.particleGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.particleGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateRig(dt: number) {
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const floorY = this.groundAt(this.pos.x, this.pos.z, this.pos.y);
    this.castT = Math.max(0, this.castT - dt);
    const strikeLen = 0.26;
    const strike = this.meleeT > 0 ? 1 - this.meleeT / strikeLen : -1;
    this.rig.update({
      dt, time: this.time, pos: this.pos, yaw: this.facing, floorY, speed, vy: this.vel.y,
      grounded: this.grounded, flying: this.flying, gliding: !this.grounded && !this.flying && this.vel.y < -1 && this.input.jumpHeld && !this.grapple,
      melee: strike, meleeStep: this.meleeStep, blast: this.blastT > 0, charge: this.input.blastHeld ? Math.min(1, this.chargeTime / 0.55) : 0,
      guard: this.shieldActive, lash: this.lashT, casting: this.castT > 0, stealth: this.stealthT > 0, absorbing: this.absorbT > 0,
      wallRun: this.wallRunning, dodge: this.dodgeT > 0 ? 1 - this.dodgeT / DODGE_TIME : -1, diving: this.diving,
      heaven: this.heavenMode, empowered: this.combo >= 5 || this.supercharged, expression: this.expression,
      visible: (this.invuln <= 0 || this.stealthT > 0 || Math.floor(this.invuln * 14) % 2 === 0) && this.camera.position.distanceTo(this.pos.clone().add(V(0, 1.2, 0))) > 1.1,
    });

    // Melee slash: a crescent that sweeps with the punch (gold vertical arc on the third hit)
    this.slash.visible = this.meleeT > 0;
    if (this.meleeT > 0) {
      const heavy = this.meleeStep === 3;
      const u = (this.slash.material as THREE.ShaderMaterial).uniforms;
      u.uK.value = strike;
      (u.uColor.value as THREE.Color).setHex(heavy ? 0xffc94d : 0x7fe9ff);
      this.slash.position.copy(this.pos).add(V(0, heavy ? 1.25 : 1.2, 0)).addScaledVector(this.forwardDir(), 0.25);
      this.slash.rotation.set(0, this.facing, 0, 'YXZ');
      if (heavy) this.slash.rotation.z = Math.PI / 2;
      else { this.slash.rotation.z = this.meleeStep === 2 ? Math.PI + 0.25 : 0.25; }
      this.slash.scale.setScalar(heavy ? 1.5 : 1.15);
    }

    // Aim reticle over the current soft-lock target
    const moving = Math.abs(this.input.moveX) + Math.abs(this.input.moveY) > 0.2;
    this.aimTarget = this.findTarget(moving ? this.forwardDir() : this.camForward(), 36, 0.55);
    if (this.aimTarget) {
      this.reticle.visible = true;
      this.reticle.position.copy(this.enemyCenter(this.aimTarget));
      this.reticle.quaternion.copy(this.camera.quaternion);
      this.reticle.rotateZ(this.time * 2);
      this.reticle.scale.setScalar(isBoss(this.aimTarget.kind) ? 1.45 : 1);
    } else this.reticle.visible = false;

    // Waypoint beacon
    const wp = this.objectivePos();
    this.waypoint.visible = !!wp && wp.distanceTo(this.pos) > 6;
    if (wp) {
      this.waypoint.position.copy(wp).setY(wp.y > 5 ? wp.y - 1 : 0);
      const ring = this.waypoint.getObjectByName('wpRing');
      if (ring) ring.scale.setScalar(1 + Math.sin(this.time * 3) * 0.15);
    }
  }

  private updateCamera(dt: number) {
    const inp = this.input;
    const fwdIntent = -inp.moveY > 0.35 && Math.abs(inp.moveX) < 0.6;
    if (fwdIntent && this.time - this.lastDrag > 2.5 && this.dragId === null) {
      const desired = Math.atan2(-Math.sin(this.facing), -Math.cos(this.facing));
      let d = desired - this.camYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.camYaw += d * Math.min(1, dt * 1.2);
    }
    // Camera assist: once the player stops dragging, ease round so the threat stays on screen
    if (this.settings.cameraAssist !== false && this.dragId === null && this.time - this.lastDrag > 0.7 && !this.dead) {
      const boss = this.enemies.find((e) => isBoss(e.kind) && !e.dead && !e.remove && e.pos.distanceTo(this.pos) < 48);
      const threat = boss ?? (this.danger > 0 ? this.findTarget(this.camForward(), 15, -1) : null);
      if (threat) {
        const dx = threat.pos.x - this.pos.x;
        const dz = threat.pos.z - this.pos.z;
        if (Math.hypot(dx, dz) > 1.6) {
          let d = Math.atan2(-dx, -dz) - this.camYaw;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          const slack = boss ? 0.16 : 0.6; // small dead zone so the view never twitches
          if (Math.abs(d) > slack) this.camYaw += (d - Math.sign(d) * slack) * Math.min(1, dt * (boss ? 4.2 : 1.8));
        }
      }
    }
    const target = this.pos.clone().add(V(0, 1.95, 0));
    const dist = this.camDist + (this.flying ? 3 : 0) + (this.vexSpawned || this.rivalSpawned || this.nullSpawned || this.zxSpawned ? 2.5 : 0);
    const offsetFor = (pitch: number) => V(Math.sin(this.camYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.camYaw) * Math.cos(pitch)).multiplyScalar(dist);
    let offset = offsetFor(this.camPitch);
    let clip = this.rayClip(target, target.clone().add(offset));
    // If a building crowds the camera, swing up and over it instead of collapsing into EXE's head
    if (clip < 0.45) {
      for (const extra of [0.35, 0.7, 1.0]) {
        const p = Math.min(1.35, this.camPitch + extra);
        const o = offsetFor(p);
        const c = this.rayClip(target, target.clone().add(o));
        if (c > clip + 0.15) { clip = c; offset = o; }
        if (c > 0.8) break;
      }
    }
    const desired = target.clone().add(offset);
    if (clip < 1) desired.copy(target).addScaledVector(offset, Math.max(0.22, clip - 0.06));
    if (this.camPos.lengthSq() === 0) this.camPos.copy(desired);
    this.camPos.lerp(desired, Math.min(1, dt * (clip < 1 ? 18 : 9)));
    const floor = this.groundAt(this.camPos.x, this.camPos.z, this.camPos.y) + 0.5;
    if (this.camPos.y < floor) this.camPos.y = floor;
    this.camera.position.copy(this.camPos);
    if (this.shakeT > 0) this.camera.position.add(V((Math.random() - 0.5) * this.shakeI, (Math.random() - 0.5) * this.shakeI, (Math.random() - 0.5) * this.shakeI));
    this.camera.lookAt(target);
    const flatSpd = Math.hypot(this.vel.x, this.vel.z);
    const targetFov = this.diving ? 76 : this.flying ? 72 : flatSpd > 11.5 ? 68 : this.chargeTime > 0.25 ? 56 : 60;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4.6);
      this.camera.updateProjectionMatrix();
    }
  }

  // ================= HUD =================
  private buildMarkers(): MapMarker[] {
    const m: MapMarker[] = [];
    const wp = this.objectivePos();
    if (wp) m.push({ x: wp.x, z: wp.z, kind: 'objective' });
    for (const o of this.world.objects) {
      if (o.kind === 'npc') { if (!(o.npc === 'lan' && this.lanFollow)) m.push({ x: o.pos.x, z: o.pos.z, kind: 'npc', label: o.label }); }
      else if (o.kind === 'checkpoint') m.push({ x: o.pos.x, z: o.pos.z, kind: 'checkpoint', id: o.id, label: o.label, active: o.activated });
      else if (o.kind === 'crystal' && !o.activated) m.push({ x: o.pos.x, z: o.pos.z, kind: 'crystal' });
      else if (o.kind === 'lore' && !o.activated && (this.scanT > 0 || o.pos.distanceTo(this.pos) < 45)) m.push({ x: o.pos.x, z: o.pos.z, kind: 'lore' });
      else if ((o.kind === 'sigil' || (o.kind === 'pylon' && this.campaign.stage === S.BLACKOUT)) && !o.activated) m.push({ x: o.pos.x, z: o.pos.z, kind: 'sigil' });
      else if (o.kind === 'civilian' && !o.activated && o.discovered) m.push({ x: o.pos.x, z: o.pos.z, kind: 'civilian' });
      else if (o.kind === 'ring_start') m.push({ x: o.pos.x, z: o.pos.z, kind: 'ring', label: 'Skyring Run' });
      else if (o.kind === 'stand') m.push({ x: o.pos.x, z: o.pos.z, kind: 'ring', label: o.label });
    }
    if (this.breach) m.push({ x: this.breach.pos.x, z: this.breach.pos.z, kind: 'breach' });
    if (this.ringRun) { const r = this.world.rings[this.ringRun.idx]; if (r) m.push({ x: r.pos.x, z: r.pos.z, kind: 'objective' }); }
    if (!this.sandbox && !this.inVeil) m.push(...this.seasonOne.markers());
    for (const e of this.enemies) {
      if (e.dead || e.remove) continue;
      const boss = isBoss(e.kind);
      if (boss || e.pos.distanceTo(this.pos) < 70) m.push({ x: e.pos.x, z: e.pos.z, kind: boss ? 'boss' : 'enemy' });
    }
    return m;
  }

  private buildQuests(): QuestEntry[] {
    const c = this.campaign;
    const q: QuestEntry[] = [];
    if (!this.sandbox) {
      const ch = CHAPTERS[Math.min(c.stage, LAST_STAGE)];
      q.push({ title: this.seasonOne.mission?.title ?? ch.title, detail: this.objectiveText(), done: false, main: true });
    }
    const civTotal = this.world.objects.filter((o) => o.kind === 'civilian').length;
    const loreTotal = this.world.objects.filter((o) => o.kind === 'lore').length;
    const crysTotal = this.world.objects.filter((o) => o.kind === 'crystal').length;
    q.push({ title: 'Trapped Citizens', detail: `Pulse Soul Perception to find rift cocoons, then free them (${c.civilians.length}/${civTotal})`, done: c.civilians.length >= civTotal });
    q.push({ title: 'Rift Breaches', detail: `Seal breaches as they open across Halcyon (${c.breachesCleared} sealed)`, done: false });
    q.push({ title: 'Skyring Run', detail: c.ringBest !== null ? `Best time: ${c.ringBest}s — can you beat it?` : 'Start at the beacon by the Plaza fountain (requires Flight)', done: c.ringBest !== null });
    q.push({ title: 'Noodle Run', detail: c.noodleBest != null ? `Best delivery: ${c.noodleBest}% hot. Marisol’s stand, Harborlight Market` : 'Carry hot bowls to rooftops for Marisol at Harborlight Market', done: c.noodleBest != null });
    q.push({ title: 'Halcyon Lore', detail: `Recover lore tablets — some are on rooftops (${c.lore.length}/${loreTotal})`, done: c.lore.length >= loreTotal });
    q.push({ title: 'Aetherium Crystals', detail: `Collected ${c.crystals.length}/${crysTotal}`, done: c.crystals.length >= crysTotal });
    q.push({ title: 'Twin Circuit', detail: this.twinIntro ? 'Lan’s lab is online. Talk to him to follow or wait.' : 'Visit Twin Circuit (southwest) — Lan’s operator lab', done: this.twinIntro });
    q.push({ title: 'Harborlight Market', detail: 'South of the Plaza: stalls, lanterns, noodle stand, siege waves later', done: c.stage > S.SIEGE });
    q.push({ title: 'Old Halcyon Rows', detail: 'West of Plaza: neon alleys. Restart pylons in Chapter 4', done: c.pylons.length >= 3 });
    if (!this.sandbox) q.push(...this.seasonOne.quests());
    return q;
  }

  private emitHud() {
    const boss = this.enemies.find((e) => isBoss(e.kind) && !e.dead && !e.remove);
    const wp = this.objectivePos();
    const it = this.interactTarget;
    let interact: string | null = this.sandbox || this.inVeil ? null : this.seasonOne.prompt();
    if (it && !interact) {
      if (it.kind === 'npc') interact = it.npc === 'pike' ? 'Talk to Dr. Pike / Upgrades' : it.npc === 'lan' ? (this.lanFollow ? 'Ask Lan to wait' : 'Ask Lan to follow') : `Talk to ${it.label}`;
      else if (it.kind === 'civilian') interact = 'Free Trapped Citizen';
      else if (it.kind === 'ring_start') interact = 'Start Skyring Run';
      else if (it.kind === 'stand') interact = 'Start Noodle Run';
      else if (it.kind === 'gate') interact = 'Enter the Seam';
    }
    this.cb.onHudUpdate({
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp(),
      aetherium: Math.floor(this.aetherium),
      maxAetherium: MAX_AETHERIUM,
      heavenMode: this.heavenMode,
      expression: this.expression,
      isFlying: this.flying,
      soulScanActive: this.scanT > 0,
      timeSlowActive: !!this.chrono,
      absorbing: this.absorbT > 0,
      capeShieldActive: this.shieldActive,
      chargeRatio: Math.min(1, this.chargeTime / 0.55),
      comboCount: this.combo,
      synergyBanner: this.synergy ? { title: this.synergy.title, color: this.synergy.color } : null,
      equippedSlots: [...this.equipped],
      cooldowns: { ...this.cooldowns },
      objective: this.objectiveText(),
      levelTitle: this.delivery ? 'NOODLE RUN' : this.sandbox ? 'VEIL SIMULATOR' : this.chapterTitle(),
      levelSubtitle: districtAt(this.pos.x, this.pos.z),
      enemiesRemaining: this.enemies.filter((e) => !e.dead).length,
      boss: boss ? { ...BOSS_INFO[boss.kind], hp: Math.max(0, Math.ceil(boss.hp)), maxHp: boss.maxHp, phase: boss.phase, staggered: boss.stagger > 0, poise: boss.maxPoise ? boss.poise / boss.maxPoise : 1 } : null,
      statusToast: this.toast ? this.toast.text : null,
      fps: this.fps,
      score: this.score,
      isSandbox: this.sandbox,
      world: {
        px: this.pos.x,
        py: this.pos.y,
        pz: this.pos.z,
        camYaw: this.camYaw,
        facing: this.facing,
        markers: this.buildMarkers(),
        district: this.inVeil ? 'The Veil' : districtAt(this.pos.x, this.pos.z),
        interact,
        chapter: this.sandbox ? 'Veil Simulator' : this.chapterTitle(),
        objectiveDistance: wp ? Math.round(wp.distanceTo(this.pos)) : null,
        shards: this.shards,
        unlocked: Array.from(this.unlocked),
        quests: this.buildQuests(),
        delivery: this.delivery ? { stop: this.delivery.i + 1, total: this.delivery.stops.length, heat: this.delivery.heat, climb: Math.round(this.delivery.stops[this.delivery.i].y - this.pos.y) } : null,
        ringRun: this.ringRun ? { time: this.ringRun.time, ring: this.ringRun.idx, total: this.world.rings.length } : null,
        timeOfDay: this.inVeil ? '???' : this.sky.label,
        hint: this.hint,
        companion: this.inVeil
          ? null
          : {
              name: 'LAN HIKARI',
              line: this.lanLine,
              following: this.lanFollow,
              alert: this.lanAlert,
              syncReady: Math.max(0, Math.min(1, 1 - this.lanAI.syncCooldown / 22)),
            },
        threat: this.director.activeThreat
          ? {
              angleRad: this.director.activeThreat.angleRad,
              urgency: this.director.activeThreat.urgency,
              behind: this.director.activeThreat.behind,
              kind: this.director.activeThreat.kind,
            }
          : null,
        speedRatio: Math.min(1, Math.max(0, (Math.hypot(this.vel.x, this.vel.z) - 10) / 7 + (this.diving ? 0.6 : 0))),
      },
    });
  }

  /** Follow / wait. Bound to Lan's HUD card, the T key and, while he waits, the interact button. */
  toggleCompanion() {
    if (this.inVeil || this.dead) return;
    this.lanFollow = !this.lanFollow;
    this.lanAI.line = this.lanFollow ? 'Right behind you.' : 'I’ll hold this spot. Don’t be a hero without backup.';
    this.lanLine = this.lanAI.line;
    this.showToast(this.lanFollow ? 'LAN IS FOLLOWING' : 'LAN WILL WAIT HERE');
    audioManager.playSfx('ui_click');
    // The first time he rejoins, play the short scene about their past life
    if (this.lanFollow && !this.lanStoryTold) {
      this.lanStoryTold = true;
      this.cb.onTriggerDialogue('lan_follow');
    }
  }

  private updateCompanion(dt: number) {
    const o = this.world.objects.find((w) => w.npc === 'lan');
    const char = this.world.npcs.get('npc_lan');
    if (!o || !char) return;
    o.mesh.visible = !this.inVeil;
    if (this.inVeil) {
      if (this.lanSyncLine) this.lanSyncLine.visible = false;
      return;
    }

    const res = this.lanAI.step({
      dt,
      time: this.time,
      pos: o.pos,
      playerPos: this.pos,
      playerFacing: this.facing,
      playerFloorY: this.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5),
      playerGrounded: this.grounded,
      inDanger: this.danger > 0.35,
      threat: this.director.activeThreat,
      shieldedNearby: this.director.shieldedNearby,
      staggeredBoss: this.director.staggeredBoss,
      following: this.lanFollow,
      camForwardX: this.camForward().x,
      camForwardZ: this.camForward().z,
      isSolid: (p) => this.pointInSolid(p),
      groundAt: (x, z, ry) => this.groundAt(x, z, ry),
    });

    o.pos.copy(res.nextPos);
    if (this.lanFollow) {
      const gap = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z);
      if (gap < 1.8 && Math.abs(o.pos.y - this.pos.y) < 2) {
        const fwd = this.camForward();
        const ux = gap > 0.05 ? (o.pos.x - this.pos.x) / gap : -fwd.z;
        const uz = gap > 0.05 ? (o.pos.z - this.pos.z) / gap : fwd.x;
        const nx = this.pos.x + ux * 1.8;
        const nz = this.pos.z + uz * 1.8;
        if (!this.pointInSolid(V(nx, o.pos.y + 0.85, nz))) o.pos.set(nx, o.pos.y, nz);
      }
    }
    o.mesh.position.copy(o.pos);
    o.mesh.rotation.y = res.nextYaw;
    // If the camera swings so that he'd fill the frame, drop him out of view rather than block EXE
    o.mesh.visible = !this.lanFollow || this.camera.position.distanceTo(o.pos.clone().add(V(0, 1.2, 0))) > 5.5;
    this.lanLine = this.lanAI.line;
    this.lanAlert = res.alert;
    char.animate({ time: this.time, dt, move: res.moveNorm, tell: 0, strike: 0, talking: this.interactTarget?.npc === 'lan' || res.alert });

    if (res.callout) this.showToast(`LAN: ${res.callout}`);
    if (res.syncPing) {
      this.supercharged = true;
      this.lanSyncT = 0.85;
      audioManager.playSfx('scan');
      this.burst(this.chest(), 0x38bdf8, 12, 4.5);
    }

    // Crisp cyan PET telemetry link flash from Lan to EXE during Sync Ping
    if (this.lanSyncT > 0) {
      this.lanSyncT -= dt;
      const pts = [o.pos.clone().add(V(0, 1.35, 0)), this.chest()];
      if (!this.lanSyncLine) {
        this.lanSyncLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
        );
        this.scene.add(this.lanSyncLine);
      } else {
        this.lanSyncLine.geometry.setFromPoints(pts);
        (this.lanSyncLine.material as THREE.LineBasicMaterial).opacity = Math.min(1, this.lanSyncT / 0.45);
        this.lanSyncLine.visible = true;
      }
    } else if (this.lanSyncLine) {
      this.lanSyncLine.visible = false;
    }
  }
}

export type { Collider };
