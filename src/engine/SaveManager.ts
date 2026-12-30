import { createDefaultCampaign, LAST_STAGE } from '../data/campaign';
import { DEFAULT_EQUIPPED_SLOTS, STARTING_AETHERIUM } from '../data/powers';
import { EDITION, GRAPHICS_PRESETS } from '../edition';
import { GameSettings, SaveData } from '../types/game';
import { exportSaveString, migrateSave, parseExportedSave, SAVE_VERSION } from './SaveSchema';

export { exportSaveString, parseExportedSave };

/**
 * Two independent slots. `main` is the full campaign (Season 1 follows it naturally).
 * `season1` is only used by "Skip to Season 1", so skipping never touches the main story.
 */
export type SaveSlot = 'main' | 'season1';
const KEYS: Record<SaveSlot, string> = { main: 'exe-veilbreaker-save-v4', season1: 'exe-veilbreaker-save-v4-season1' };
const OLD_KEYS = ['exe-veilbreaker-save-v3', 'exe-veilbreaker-save-v2'];
const SETTINGS_KEY = 'exe-veilbreaker-settings-v3';
const OLD_SETTINGS_KEY = 'exe-veilbreaker-settings-v2';
const backupKey = (slot: SaveSlot) => `${KEYS[slot]}-backup`;

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 1,
  musicVolume: 0.58,
  ambienceVolume: 0.6,
  dialogueVolume: 0.6,
  sfxVolume: 0.72,
  muted: false,
  touchControlsMode: 'auto',
  touchScale: 1,
  touchOpacity: 0.88,
  leftHanded: false,
  reducedShake: false,
  reducedFlash: false,
  textScale: 1,
  difficulty: 'standard',
  quality: 'high',
  ...GRAPHICS_PRESETS.high,
  cameraSensitivity: 1,
  keys: {},
  cameraInvertY: false,
  cameraAssist: true,
};

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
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

/** A save placed just after the main story: every story power unlocked, and shards to spend on upgrades. */
export function createSeasonOneSave(): SaveData {
  const s = createDefaultSave();
  s.campaign.stage = LAST_STAGE;
  s.campaign.rivalDefeated = true;
  s.campaign.bossDefeated = true;
  s.bossDefeated = true;
  s.equippedSlots = ['pyrokinesis', 'shadow_teleport', 'electricity', 'time_manipulation'];
  s.shards = 1200;
  return s;
}

function read(key: string): SaveData | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') throw new Error('not a save');
    return migrateSave(data);
  } catch {
    // Keep the damaged file for recovery, and get it out of the way so it can't replace the good backup
    localStorage.setItem(`${key}-damaged`, raw);
    localStorage.removeItem(key);
    return null;
  }
}

/** Current file, then its backup, then (main only) saves from older versions, which are left in place. */
export function loadSave(slot: SaveSlot = 'main'): SaveData | null {
  try {
    for (const key of [KEYS[slot], backupKey(slot), ...(slot === 'main' ? OLD_KEYS : [])]) {
      const s = read(key);
      if (s) return s;
    }
  } catch { /* storage blocked */ }
  return null;
}

export function writeSave(save: SaveData, slot: SaveSlot = 'main') {
  try {
    const current = localStorage.getItem(KEYS[slot]);
    if (current) localStorage.setItem(backupKey(slot), current);
    localStorage.setItem(KEYS[slot], JSON.stringify({ ...save, lastSavedAt: new Date().toISOString(), version: SAVE_VERSION }));
  } catch { /* private mode or full storage: the session continues in memory */ }
}

export function clearSave(slot: SaveSlot) {
  try {
    [KEYS[slot], backupKey(slot), ...(slot === 'main' ? OLD_KEYS : [])].forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
}

export function loadSettings(): GameSettings {
  // On a Mac the native resolution is far more than the GPU needs to fill, so start slightly below it
  const base = { ...DEFAULT_SETTINGS, ...(EDITION.id === 'mac' ? { renderScale: 0.85 } : {}) };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...base, ...(JSON.parse(raw) as Partial<GameSettings>) };
    const old = localStorage.getItem(OLD_SETTINGS_KEY);
    if (!old) return base;
    const s = JSON.parse(old) as Partial<GameSettings>;
    const preset = s.quality && s.quality !== 'custom' ? GRAPHICS_PRESETS[s.quality] : {};
    return { ...base, ...s, ...preset };
  } catch {
    return base;
  }
}

export function writeSettings(settings: GameSettings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
}
