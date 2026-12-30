import React, { useEffect, useState } from 'react';
import { Download, Maximize, Sliders, Trash2, Upload, Volume2, VolumeX, X } from 'lucide-react';
import { EDITION, GRAPHICS_PRESETS } from '../edition';
import { exportSaveString, parseExportedSave, SaveSlot } from '../engine/SaveManager';
import { assignKey, KEY_ACTIONS, keyName } from '../keys';
import { GameSettings, SaveData } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  inGame: boolean;
  saves: Record<SaveSlot, SaveData | null>;
  onImportSave: (slot: SaveSlot, data: SaveData) => void;
  onResetSave: (slot: SaveSlot) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  inGame,
  saves,
  onImportSave,
  onResetSave,
  onClose,
}) => {
  const [binding, setBinding] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [confirmReset, setConfirmReset] = useState<SaveSlot | null>(null);

  useEffect(() => {
    if (!binding) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code !== 'Escape') onChange({ ...settings, keys: assignKey(settings.keys, binding, e.code) });
      setBinding(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [binding, onChange, settings]);

  const setGraphics = (next: Partial<GameSettings>) => onChange({ ...settings, ...next, quality: 'custom' });

  const exportSave = (slot: SaveSlot) => {
    const url = URL.createObjectURL(new Blob([exportSaveString(saves[slot]!)], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `exe-veilbreaker-${slot}.exesave`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importSave = async (slot: SaveSlot, file: File | undefined) => {
    if (!file) return;
    const data = parseExportedSave(await file.text());
    if (!data) { setMessage('That file is damaged or is not an EXE save. Nothing was changed.'); return; }
    onImportSave(slot, data);
    setMessage('Save imported.');
  };
  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-xl max-h-[90vh] rounded-3xl border border-[#38bdf8]/40 bg-[#091227] shadow-2xl flex flex-col overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#0c1836]">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-[#38bdf8]" />
            <h2 className="text-base font-black tracking-wide">Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto exe-scroll p-5 space-y-5 text-xs">
          {/* Difficulty */}
          <div>
            <label className="block font-extrabold text-sky-300 uppercase tracking-wider mb-2">Combat Difficulty</label>
            <div className="grid grid-cols-3 gap-2">
              {(['story', 'standard', 'antihero'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => update('difficulty', d)}
                  className={`py-2.5 rounded-xl font-black uppercase border transition ${
                    settings.difficulty === d
                      ? 'bg-[#1B85DA] border-sky-300 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {d === 'antihero' ? 'Anti-Hero' : d}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics */}
          <div>
            <label className="block font-extrabold text-sky-300 uppercase tracking-wider mb-2">Graphics Quality (3D)</label>
            <div className="grid grid-cols-4 gap-2">
              {(['low', 'medium', 'high', 'ultra'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onChange({ ...settings, ...GRAPHICS_PRESETS[q], quality: q })}
                  className={`py-2.5 rounded-xl font-black uppercase border transition ${
                    settings.quality === q ? 'bg-[#1B85DA] border-sky-300 text-white' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400 mt-1.5">
              {settings.quality === 'custom' ? 'Custom settings. ' : ''}Shadows and view distance change the next time you enter the city. Resolution also drops by itself if the frame rate does.
            </p>
            <Slider label="Resolution" value={settings.renderScale} min={0.6} max={1.25} onChange={(v) => setGraphics({ renderScale: v })} />
            <Choice label="Shadows" value={settings.shadowQuality} options={[['off', 'Off'], ['low', 'Standard'], ['high', 'Sharp']]} onChange={(v) => setGraphics({ shadowQuality: v })} />
            <Choice label="Particles" value={settings.effectsQuality} options={[['low', 'Fewer'], ['high', 'Full']]} onChange={(v) => setGraphics({ effectsQuality: v })} />
            <Choice label="View distance" value={settings.viewDistance} options={[['near', 'Near'], ['far', 'Far']]} onChange={(v) => setGraphics({ viewDistance: v })} />
            <div className="mt-3">
              <div className="flex justify-between mb-1 text-slate-300">
                <span>Camera Drag Sensitivity</span>
                <span>{Math.round(settings.cameraSensitivity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.05}
                value={settings.cameraSensitivity}
                onChange={(e) => update('cameraSensitivity', parseFloat(e.target.value))}
                className="w-full accent-[#1B85DA]"
              />
            </div>
            <label className="flex items-center justify-between pt-3 cursor-pointer">
              <span className="text-slate-200 font-semibold">Invert camera up and down</span>
              <input type="checkbox" checked={settings.cameraInvertY} onChange={(e) => update('cameraInvertY', e.target.checked)} className="w-4 h-4 accent-[#1B85DA]" />
            </label>
            <label className="flex items-center justify-between pt-3 cursor-pointer">
              <span className="text-slate-200 font-semibold">Camera follows bosses and nearby threats</span>
              <input
                type="checkbox"
                checked={settings.cameraAssist}
                onChange={(e) => update('cameraAssist', e.target.checked)}
                className="w-4 h-4 accent-[#1B85DA]"
              />
            </label>
          </div>

          {/* Audio */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-sky-300 uppercase tracking-wider">Audio Mix</span>
              <button
                type="button"
                onClick={() => update('muted', !settings.muted)}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 ${
                  settings.muted ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                {settings.muted ? 'Muted' : 'Active'}
              </button>
            </div>
            <div>
              <div className="flex justify-between mb-1 text-slate-300">
                <span>Music Volume</span>
                <span>{Math.round(settings.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) => update('musicVolume', parseFloat(e.target.value))}
                className="w-full accent-[#1B85DA]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1 text-slate-300">
                <span>SFX Volume</span>
                <span>{Math.round(settings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => update('sfxVolume', parseFloat(e.target.value))}
                className="w-full accent-[#1B85DA]"
              />
            </div>
            <Slider label="Master volume" value={settings.masterVolume} min={0} max={1} onChange={(v) => update('masterVolume', v)} />
            <Slider label="Weather and ambience" value={settings.ambienceVolume} min={0} max={1} onChange={(v) => update('ambienceVolume', v)} />
            <Slider label="Dialogue tones" value={settings.dialogueVolume} min={0} max={1} onChange={(v) => update('dialogueVolume', v)} />
          </div>

          {/* Keyboard */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-sky-300 uppercase tracking-wider">Keyboard</span>
              <button type="button" onClick={() => update('keys', {})} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-bold">Use default keys</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
              {KEY_ACTIONS.map(([code, label]) => (
                <div key={code} className="flex items-center justify-between gap-2">
                  <span className="text-slate-200 font-semibold">{label}</span>
                  <button type="button" aria-label={`Change key for ${label}`} onClick={() => setBinding(code)} className={`min-w-[92px] px-2 py-1.5 rounded-lg border font-black ${binding === code ? 'bg-amber-400 border-amber-200 text-slate-950' : 'bg-slate-950 border-slate-700 text-white hover:border-sky-400'}`}>
                    {binding === code ? 'Press a key' : keyName(settings.keys[code] ?? code)}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* iPad Touch Controls */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <span className="block font-extrabold text-sky-300 uppercase tracking-wider">Touch controls</span>
            <div className="grid grid-cols-3 gap-2">
              {(['auto', 'always', 'hidden'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => update('touchControlsMode', m)}
                  className={`py-2 rounded-xl font-bold uppercase border ${
                    settings.touchControlsMode === m
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div>
              <div className="flex justify-between mb-1 text-slate-300">
                <span>Control Scale</span>
                <span>{Math.round(settings.touchScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.25}
                step={0.05}
                value={settings.touchScale}
                onChange={(e) => update('touchScale', parseFloat(e.target.value))}
                className="w-full accent-[#1B85DA]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1 text-slate-300">
                <span>Control Opacity</span>
                <span>{Math.round(settings.touchOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.05}
                value={settings.touchOpacity}
                onChange={(e) => update('touchOpacity', parseFloat(e.target.value))}
                className="w-full accent-[#1B85DA]"
              />
            </div>
            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="text-slate-200 font-semibold">Left-Handed Layout (Swap Stick & Actions)</span>
              <input
                type="checkbox"
                checked={settings.leftHanded}
                onChange={(e) => update('leftHanded', e.target.checked)}
                className="w-4 h-4 accent-[#1B85DA]"
              />
            </label>
          </div>

          {/* Comfort & Accessibility */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5">
            <span className="block font-extrabold text-sky-300 uppercase tracking-wider">Comfort</span>
            <Slider label="Dialogue text size" value={settings.textScale} min={0.8} max={1.6} onChange={(v) => update('textScale', v)} />
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-200 font-semibold">Reduced Screen Shake</span>
              <input
                type="checkbox"
                checked={settings.reducedShake}
                onChange={(e) => update('reducedShake', e.target.checked)}
                className="w-4 h-4 accent-[#1B85DA]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-200 font-semibold">Reduced Flashing & Particle Density</span>
              <input
                type="checkbox"
                checked={settings.reducedFlash}
                onChange={(e) => update('reducedFlash', e.target.checked)}
                className="w-4 h-4 accent-[#1B85DA]"
              />
            </label>
          </div>

          {/* Saves */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <span className="block font-extrabold text-sky-300 uppercase tracking-wider">Saves</span>
            {([['main', 'Main story'], ['season1', 'Season 1 (skipped)']] as Array<[SaveSlot, string]>).map(([slot, label]) => (
              <div key={slot} className="flex flex-wrap items-center gap-2">
                <span className="text-slate-200 font-semibold mr-auto">{label}{!saves[slot] && ': no save yet'}</span>
                <button type="button" disabled={!saves[slot]} onClick={() => exportSave(slot)} className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 font-bold flex items-center gap-1.5"><Download className="w-4 h-4" />Export</button>
                <label className={`px-3 py-2 rounded-lg bg-slate-800 font-bold flex items-center gap-1.5 ${inGame ? 'opacity-40' : 'hover:bg-slate-700 cursor-pointer'}`}>
                  <Upload className="w-4 h-4" />Import
                  <input type="file" disabled={inGame} className="sr-only" onChange={(e) => { void importSave(slot, e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                <button type="button" disabled={inGame || !saves[slot]} onClick={() => { if (confirmReset === slot) { onResetSave(slot); setConfirmReset(null); } else setConfirmReset(slot); }} className="px-3 py-2 rounded-lg bg-rose-950/70 hover:bg-rose-900/80 disabled:opacity-40 border border-rose-500/40 text-rose-200 font-bold flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4" />{confirmReset === slot ? 'Erase for good?' : 'Erase'}
                </button>
              </div>
            ))}
            <p role="status" className="text-slate-400">{message || (inGame ? 'Import and erase are available from the title screen.' : 'The game saves by itself and keeps one backup of each save.')}</p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <span className="text-slate-400">EXE: Veilbreaker v0.0.4, {EDITION.name}</span>
            <div className="flex gap-2">
              {document.fullscreenEnabled && (
                <button type="button" onClick={() => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); }} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold flex items-center gap-1.5"><Maximize className="w-4 h-4" />Full screen</button>
              )}
              <button type="button" onClick={onClose} className="px-5 py-2 rounded-xl bg-[#1B85DA] hover:bg-sky-500 text-white font-black">Done</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Slider: React.FC<{ label: string; value: number; min: number; max: number; onChange: (v: number) => void }> = ({ label, value, min, max, onChange }) => (
  <label className="block pt-2">
    <span className="flex justify-between mb-1 text-slate-300"><span>{label}</span><span>{Math.round(value * 100)}%</span></span>
    <input type="range" min={min} max={max} step={0.05} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} className="w-full accent-[#1B85DA]" />
  </label>
);

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center justify-between pt-2.5">
      <span className="text-slate-300">{label}</span>
      <div className="flex gap-1.5">
        {options.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`px-3 py-1.5 rounded-lg border font-bold ${value === id ? 'bg-sky-500/25 border-sky-400 text-sky-200' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'}`}>{name}</button>
        ))}
      </div>
    </div>
  );
}
