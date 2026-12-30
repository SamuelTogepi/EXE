/**
 * Save schema v4 — migration, export and import.
 *
 * Pure functions only (no localStorage, no DOM) so the migration path can be unit-tested
 * without a browser. SaveManager does the actual persistence and backup rotation.
 *
 * v3 → v4 (The New Year's Update 2027):
 *   - campaign.season1 is created when missing (Season 1 — New Year, First Steps)
 *   - settings gain ambience/dialogue mixes, text scale, MacBook Neo graphics fields
 *   - unknown future fields are preserved, never silently dropped
 */
import type { CampaignState, SaveData, SeasonOneState } from '../types/game';

export const SAVE_VERSION = 4;

export function defaultSeasonOne(): SeasonOneState {
  return { mission: 0, visited: [], medallions: [], countdownDone: false, zxDefeated: false };
}

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function asRecord(v: unknown): Record<string, number> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, number>) : {};
}

export function migrateCampaign(raw: unknown): CampaignState {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<CampaignState> & { season1?: unknown };
  const base: CampaignState = {
    stage: 0,
    kills: 0,
    sigils: [],
    crystals: [],
    plasmaFrozen: [],
    lore: [],
    civilians: [],
    pylons: [],
    checkpoints: [],
    rivalDefeated: false,
    bossDefeated: false,
    breachesCleared: 0,
    ringBest: null,
    noodleBest: null,
    season1: defaultSeasonOne(),
    pos: null,
  };
  const s = (c.season1 && typeof c.season1 === 'object' ? c.season1 : {}) as Partial<SeasonOneState>;
  const season1: SeasonOneState = {
    mission: typeof s.mission === 'number' && Number.isFinite(s.mission) ? Math.max(0, Math.min(9, Math.floor(s.mission))) : 0,
    visited: asArray<string>(s.visited),
    medallions: asArray<string>(s.medallions),
    countdownDone: !!s.countdownDone,
    zxDefeated: !!s.zxDefeated,
  };
  return {
    ...base,
    ...c,
    season1,
    sigils: asArray<string>(c.sigils),
    crystals: asArray<string>(c.crystals),
    plasmaFrozen: asArray<string>(c.plasmaFrozen),
    lore: asArray<string>(c.lore),
    civilians: asArray<string>(c.civilians),
    pylons: asArray<string>(c.pylons),
    checkpoints: asArray<string>(c.checkpoints),
    stage: typeof c.stage === 'number' ? c.stage : 0,
    kills: typeof c.kills === 'number' ? c.kills : 0,
    breachesCleared: typeof c.breachesCleared === 'number' ? c.breachesCleared : 0,
    pos: Array.isArray(c.pos) && c.pos.length === 3 ? (c.pos as [number, number, number]) : null,
  };
}

export function migrateSave(raw: unknown): SaveData {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<SaveData> & Record<string, unknown>;
  const campaign = migrateCampaign(r.campaign);
  const equipped = Array.isArray(r.equippedSlots) && r.equippedSlots.length === 4 ? r.equippedSlots : ['energy_projection', 'cape_manipulation', 'shadow_teleport', 'chain_manipulation'];
  return {
    version: SAVE_VERSION,
    lastSavedAt: typeof r.lastSavedAt === 'string' ? r.lastSavedAt : new Date().toISOString(),
    currentLevelIndex: typeof r.currentLevelIndex === 'number' ? r.currentLevelIndex : 0,
    unlockedLevelIndex: typeof r.unlockedLevelIndex === 'number' ? r.unlockedLevelIndex : 0,
    aetherium: typeof r.aetherium === 'number' && Number.isFinite(r.aetherium) ? r.aetherium : 88888,
    unlockedPowers: (Array.isArray(r.unlockedPowers) && r.unlockedPowers.length > 0 ? r.unlockedPowers : ['energy_projection', 'cape_manipulation', 'shadow_teleport', 'chain_manipulation']) as SaveData['unlockedPowers'],
    equippedSlots: equipped as SaveData['equippedSlots'],
    collectedLore: asArray<string>(r.collectedLore),
    bossDefeated: !!r.bossDefeated,
    bestScore: typeof r.bestScore === 'number' ? r.bestScore : 0,
    campaign,
    shards: typeof r.shards === 'number' ? r.shards : 0,
    upgrades: asRecord(r.upgrades),
  };
}

/* ---------- Export / import (base64 with checksum, human-inspectable JSON) ---------- */

function checksum(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

const EXPORT_MAGIC = 'EXE:VB:SAVE:v4';

/** Serialize a save for file download / copy-paste. Never includes settings or device data. */
export function exportSaveString(save: SaveData): string {
  const body = JSON.stringify(save);
  const payload = `${EXPORT_MAGIC}\n${checksum(body)}\n${body}`;
  return btoa(String.fromCharCode(...new TextEncoder().encode(payload)));
}

/** Parse an exported save. Returns null on any corruption — the caller must refuse, never guess. */
export function parseExportedSave(encoded: string): SaveData | null {
  try {
    const decoded = new TextDecoder().decode(Uint8Array.from(atob(encoded.trim()), (c) => c.charCodeAt(0)));
    const [magic, sum, ...rest] = decoded.split('\n');
    const body = rest.join('\n');
    if (magic !== EXPORT_MAGIC) return null;
    if (checksum(body) !== sum) return null;
    return migrateSave(JSON.parse(body));
  } catch {
    return null;
  }
}
