/**
 * Two editions of one game. They share the engine, story and save format; only the shell differs.
 * Chosen by ?edition=ipad|mac, then the VITE_EDITION the build was made with, then the device.
 */
import type { GameSettings } from './types/game';

export type EditionId = 'ipad' | 'mac';
export interface Edition { id: EditionId; name: string; note: string }

const EDITIONS: Record<EditionId, Edition> = {
  ipad: { id: 'ipad', name: 'iPad Edition', note: 'Touch controls in landscape. Add to Home Screen in Safari for full screen. Needs iPadOS 16.4 or newer.' },
  mac: { id: 'mac', name: 'MacBook Neo Edition', note: 'Keyboard, mouse or trackpad. Keys can be changed in Settings. Runs in a desktop browser.' },
};

function resolve(): EditionId {
  const q = new URLSearchParams(window.location.search).get('edition');
  if (q === 'ipad' || q === 'mac') return q;
  const built = import.meta.env.VITE_EDITION;
  if (built === 'ipad' || built === 'mac') return built;
  return window.matchMedia('(pointer: coarse)').matches ? 'ipad' : 'mac';
}
export const EDITION: Edition = EDITIONS[resolve()];

type Preset = Pick<GameSettings, 'renderScale' | 'shadowQuality' | 'effectsQuality' | 'viewDistance'>;
export const GRAPHICS_PRESETS: Record<'low' | 'medium' | 'high' | 'ultra', Preset> = {
  low: { renderScale: 0.85, shadowQuality: 'off', effectsQuality: 'low', viewDistance: 'near' },
  medium: { renderScale: 0.9, shadowQuality: 'low', effectsQuality: 'high', viewDistance: 'far' },
  high: { renderScale: 1, shadowQuality: 'low', effectsQuality: 'high', viewDistance: 'far' },
  ultra: { renderScale: 1.15, shadowQuality: 'high', effectsQuality: 'high', viewDistance: 'far' },
};
