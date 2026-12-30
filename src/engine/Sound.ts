import type { GameSettings } from '../types/game';
import { audioManager as engine } from './AudioManager';

/**
 * The only audio entry point the game uses.
 *
 * `AudioManager.ts` is meant to be swapped for the author's own soundtrack. That version predates the newer
 * sound names, so anything it doesn't know is mapped to the closest sound it does have instead of failing.
 */
interface BaseAudio {
  unlock(): void;
  applySettings(s: GameSettings): void;
  suspend(): void;
  resume(): void;
  setMusic(id: string): void;
  setIntensity(n: number): void;
  playSfx(id: string): void;
}
interface ExtraAudio {
  stinger(kind: string): void;
  setRain(level: number): void;
  voice(speaker: string): void;
}

const audio = engine as unknown as BaseAudio & Partial<ExtraAudio>;
const extended = typeof audio.stinger === 'function';

const SFX_FALLBACK: Record<string, string> = {
  melee_heavy: 'melee', land_heavy: 'land', beam_fire: 'charge_beam', boss_roar: 'blackhole', phase: 'chrono', stagger: 'cape_parry',
  combo_up: 'pickup', low_hp: 'hurt', rescue: 'victory', ring_pass: 'pickup', ring_finish: 'victory', breach_open: 'chrono', breach_seal: 'victory',
  pylon_online: 'victory', sigil_break: 'synergy', pool_freeze: 'arctic', firework: 'pyro', pylon_zap: 'chain', lan_ping: 'ui_click', shard: 'pickup',
};
const MUSIC_FALLBACK: Record<string, string> = { veil: 'title', siege: 'explore', season1: 'title', zx: 'vex' };

export const sound = {
  unlock: () => audio.unlock(),
  applySettings: (s: GameSettings) => audio.applySettings(s),
  suspend: () => audio.suspend(),
  resume: () => audio.resume(),
  setIntensity: (n: number) => audio.setIntensity(n),
  setMusic: (id: string) => audio.setMusic(extended ? id : MUSIC_FALLBACK[id] ?? id),
  playSfx: (id: string) => audio.playSfx(extended ? id : SFX_FALLBACK[id] ?? id),
  stinger: (kind: string) => audio.stinger?.(kind),
  setRain: (level: number) => audio.setRain?.(level),
  /** Short tone per dialogue line, pitched per character */
  voice: (speaker: string) => audio.voice?.(speaker),
};
