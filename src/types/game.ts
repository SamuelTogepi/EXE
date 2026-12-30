export type CanonStatus = 'CONFIRMED_CANON' | 'OPTIONAL_PROPOSAL';

export type TruthStatus = 'IMPLEMENTED' | 'TESTED' | 'PLANNED' | 'PASSIVE_ACTIVE' | 'STORY_CONDITION';

export type PowerFamily =
  | 'Offense'
  | 'Physical'
  | 'Cape'
  | 'Stealth & Perception'
  | 'Movement & Space'
  | 'Matter & Environment'
  | 'Defense & Counters'
  | 'Mind & Spirit'
  | 'Time & Reality'
  | 'Support';

export type ActivePowerId =
  | 'energy_projection'
  | 'cape_manipulation'
  | 'shadow_teleport'
  | 'chain_manipulation'
  | 'flight'
  | 'pyrokinesis'
  | 'arctic_breath'
  | 'energy_absorption'
  | 'time_manipulation'
  | 'black_hole'
  | 'electricity'
  | 'telekinesis'
  | 'cloning';

export interface PowerDefinition {
  number: number; // 1–70
  id: string;
  activeId?: ActivePowerId;
  name: string;
  family: PowerFamily;
  canonStatus: CanonStatus;
  truthStatus: TruthStatus;
  description: string;
  gameplayRole: string;
  aetheriumCost: number;
  cooldown: number; // seconds
  color: string;
  shortLabel?: string;
  unlockStage: number; // 0 = start, 1 = sector 2, 2 = sector 3 / sandbox
}

export type Expression = 'neutral' | 'smirk' | 'fierce' | 'hurt';

export type SpeakerId = 'exe' | 'kira' | 'pike' | 'vex' | 'system' | 'corvus' | 'civilian' | 'gus' | 'null' | 'lan' | 'zx';

export interface DialogueLine {
  speaker: SpeakerId;
  name: string;
  expression?: Expression;
  text: string;
}

export interface DialogueSequence {
  id: string;
  lines: DialogueLine[];
}

export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'solid' | 'oneway' | 'cracked' | 'astral' | 'rift_flicker' | 'hazard_plasma' | 'ice_bridge';
  /** For cracked walls broken by heavy melee / charged blast / fire */
  hp?: number;
  /** For frozen plasma surfaces */
  frozenTimer?: number;
  /** For dimensional anchor stabilization */
  anchoredTimer?: number;
}

export interface InteractiveDef {
  id: string;
  kind: 'aether_crystal' | 'anchor_ring' | 'sigil_switch' | 'checkpoint' | 'exit_portal' | 'health_orb' | 'lore_fragment';
  x: number;
  y: number;
  targetId?: string;
  value?: number;
  activated?: boolean;
  label?: string;
  loreText?: string;
}

export type EnemyKind = 'skirmisher' | 'sentinel' | 'warden' | 'wisp' | 'vex_boss' | 'zx_boss';

export interface EnemySpawn {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  patrolMinX?: number;
  patrolMaxX?: number;
}

export interface LevelDef {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  theme: 'skyway' | 'relay' | 'spire' | 'simulator';
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  objective: string;
  introDialogueId?: string;
  victoryDialogueId?: string;
  isSandbox?: boolean;
  platforms: PlatformDef[];
  interactives: InteractiveDef[];
  enemies: EnemySpawn[];
}

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra' | 'custom';

export interface GameSettings {
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  ambienceVolume: number; // 0..1 — v0.0.4: independent ambience mix
  dialogueVolume: number; // 0..1 — v0.0.4: independent dialogue mix
  sfxVolume: number; // 0..1
  muted: boolean;
  touchControlsMode: 'auto' | 'always' | 'hidden';
  touchScale: number; // 0.8..1.25
  touchOpacity: number; // 0.4..1
  leftHanded: boolean;
  reducedShake: boolean;
  reducedFlash: boolean;
  textScale: number; // 0.8..1.5 — v0.0.4 accessibility
  difficulty: 'story' | 'standard' | 'antihero';
  quality: GraphicsQuality;
  renderScale: number; // 0.6..1.25 — v0.0.4 MacBook Neo Edition
  shadowQuality: 'off' | 'low' | 'high';
  effectsQuality: 'low' | 'high' | 'ultra';
  viewDistance: 'near' | 'far';
  cameraSensitivity: number; // 0.5..2
  /** Custom key per action, keyed by the default key code. See src/keys.ts */
  keys: Record<string, string>;
  cameraInvertY: boolean; // v0.0.4 accessibility
  cameraAssist: boolean; // keeps bosses and nearby threats in view
}

export interface SaveData {
  version: number;
  lastSavedAt: string;
  currentLevelIndex: number;
  unlockedLevelIndex: number;
  aetherium: number;
  unlockedPowers: ActivePowerId[];
  equippedSlots: [ActivePowerId, ActivePowerId, ActivePowerId, ActivePowerId];
  collectedLore: string[];
  bossDefeated: boolean;
  bestScore: number;
  campaign: CampaignState;
  shards: number;
  upgrades: Record<string, number>;
}

/** Season 1 — New Year, First Steps. Persisted per save slot. v0.0.4. */
export interface SeasonOneState {
  /** Index into SEASON1_MISSIONS (0 = M1). 9 = season complete. */
  mission: number;
  /** Interactable ids already resolved (visits, interviews, anomalies, echoes). */
  visited: string[];
  /** Collected Countdown Medallion ids. */
  medallions: string[];
  /** Midnight Meridian event finished. */
  countdownDone: boolean;
  /** Model ZX defeated in Mission 9. */
  zxDefeated: boolean;
}

export interface CampaignState {
  stage: number;
  kills: number;
  sigils: string[];
  crystals: string[];
  plasmaFrozen: string[];
  lore: string[];
  civilians: string[];
  pylons: string[];
  checkpoints: string[];
  rivalDefeated: boolean;
  bossDefeated: boolean;
  breachesCleared: number;
  ringBest: number | null;
  /** Best Noodle Run, average heat in percent. Missing in older saves. */
  noodleBest?: number | null;
  /** Season 1 progress (v0.0.4). Missing in pre-0.0.4 saves — migrated on load. */
  season1: SeasonOneState;
  pos: [number, number, number] | null;
}

export type MarkerKind =
  | 'objective'
  | 'crystal'
  | 'lore'
  | 'sigil'
  | 'npc'
  | 'breach'
  | 'civilian'
  | 'checkpoint'
  | 'ring'
  | 'boss'
  | 'enemy';

export interface MapMarker {
  x: number;
  z: number;
  kind: MarkerKind;
  id?: string;
  label?: string;
  active?: boolean;
}

export interface QuestEntry {
  title: string;
  detail: string;
  done: boolean;
  main?: boolean;
}

export interface WorldHud {
  px: number;
  py: number;
  pz: number;
  camYaw: number;
  facing: number;
  markers: MapMarker[];
  district: string;
  interact: string | null;
  chapter: string;
  objectiveDistance: number | null;
  shards: number;
  unlocked: ActivePowerId[];
  quests: QuestEntry[];
  ringRun: { time: number; ring: number; total: number } | null;
  delivery?: { stop: number; total: number; heat: number; climb: number } | null;
  timeOfDay: string;
  hint: 'move' | 'strike' | 'blast' | 'dodge' | 'guard' | 'wall' | null;
  companion: { name: string; line: string; following: boolean; alert?: boolean; syncReady?: number } | null;
  threat?: { angleRad: number; urgency: number; behind: boolean; kind: string } | null;
  speedRatio?: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  aetherium: number;
  maxAetherium: number;
  heavenMode: boolean;
  expression: Expression;
  isFlying: boolean;
  soulScanActive: boolean;
  timeSlowActive: boolean;
  absorbing: boolean;
  capeShieldActive: boolean;
  chargeRatio: number; // 0..1
  comboCount: number;
  synergyBanner: { title: string; color: string } | null;
  equippedSlots: [ActivePowerId, ActivePowerId, ActivePowerId, ActivePowerId];
  cooldowns: Record<ActivePowerId, number>;
  objective: string;
  levelTitle: string;
  levelSubtitle: string;
  enemiesRemaining: number;
  boss: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    phase: number;
    staggered: boolean;
    /** 1 = steady, 0 = about to stagger */
    poise: number;
  } | null;
  statusToast: string | null;
  fps: number;
  score: number;
  isSandbox: boolean;
  world?: WorldHud;
}

export interface InputState {
  moveX: number; // -1..1
  moveY: number; // -1..1
  jumpHeld: boolean;
  jumpPressed: boolean;
  meleePressed: boolean;
  blastHeld: boolean;
  blastReleased: boolean;
  capeHeld: boolean;
  capeLashPressed: boolean;
  scanPressed: boolean;
  anchorPressed: boolean;
  interactPressed: boolean;
  dodgePressed: boolean;
  slotPressed: [boolean, boolean, boolean, boolean];
}
