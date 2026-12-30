import { createDefaultCampaign } from '../data/campaign';
import { DEFAULT_EQUIPPED_SLOTS, STARTING_AETHERIUM } from '../data/powers';
import { GameSettings, SaveData } from '../types/game';

const SAVE_KEY = 'exe-veilbreaker-save-v3';
const SETTINGS_KEY = 'exe-veilbreaker-settings-v2';

export const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.58,
  sfxVolume: 0.72,
  muted: false,
  touchControlsMode: 'auto',
  touchScale: 1,
  touchOpacity: 0.88,
  leftHanded: false,
  reducedShake: false,
  reducedFlash: false,
  difficulty: 'standard',
  quality: 'high',
  cameraSensitivity: 1,
  cameraAssist: true,
};

export function createDefaultSave(): SaveData {
  return {
    version: 3,
    lastSavedAt: new Date().toISOString(),
    currentLevelIndex: 0,
    unlockedLevelIndex: 0,
    aetherium: STARTING_AETHERIUM,
    unlockedPowers: ['energy_projection', 'cape_manipulation', 'shadow_teleport', 'chain_manipulation'],
    equippedSlots: [...DEFAULT_EQUIPPED_SLOTS],
    collectedLore: [],
    bossDefeated: false,
    bestScore: 0,
    campaign: createDefaultCampaign(),
    shards: 0,
    upgrades: {},
  };
}

function migrate(raw: SaveData): SaveData {
  const base = createDefaultSave();
  const campaign = { ...base.campaign, ...(raw.campaign || {}) };
  if (!campaign.civilians) campaign.civilians = [];
  if (!campaign.pylons) campaign.pylons = [];
  if (!campaign.checkpoints) campaign.checkpoints = [];
  return {
    ...base,
    ...raw,
    version: 3,
    campaign,
    equippedSlots: (raw.equippedSlots && raw.equippedSlots.length === 4 ? raw.equippedSlots : base.equippedSlots) as SaveData['equippedSlots'],
    upgrades: raw.upgrades || {},
    shards: raw.shards ?? 0,
    aetherium: raw.aetherium ?? STARTING_AETHERIUM,
  };
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem('exe-veilbreaker-save-v2');
    if (!raw) return null;
    return migrate(JSON.parse(raw) as SaveData);
  } catch {
    return null;
  }
}

export function writeSave(save: SaveData) {
  try {
    const next = { ...save, lastSavedAt: new Date().toISOString(), version: 3 };
    localStorage.setItem(SAVE_KEY, JSON.stringify(next));
  } catch {
    /* private mode / quota */
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem('exe-veilbreaker-save-v2');
  } catch {
    /* ignore */
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeSettings(settings: GameSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}
