import React from 'react';
import { Sliders, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { GameSettings } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onResetSave,
  onClose,
}) => {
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
            <div className="grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => update('quality', q)}
                  className={`py-2.5 rounded-xl font-black uppercase border transition ${
                    settings.quality === q ? 'bg-[#1B85DA] border-sky-300 text-white' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">Low turns off shadows and smoothing for older iPads. Shadow changes apply the next time you enter the world. Resolution adjusts itself if the frame rate drops.</p>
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
            <span className="block font-extrabold text-sky-300 uppercase tracking-wider">Visual Comfort</span>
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

          <div className="rounded-2xl border border-sky-500/30 bg-sky-950/30 p-4 space-y-1.5">
            <span className="block font-extrabold text-sky-300 uppercase tracking-wider">Device Lab · v0.0.2</span>
            <p className="text-slate-200 font-semibold leading-relaxed">
              <strong className="text-white">EXE Veilbreaker v0.0.2</strong> — A superhero open-world action game. Laid out for the <strong className="text-white">M1 12.9&quot; iPad Pro</strong> (Wi-Fi, 512 GB, Space Gray) in landscape. Add to Home Screen in Safari.
            </p>
            <p className="text-slate-400 leading-relaxed">
              Next devices to test, in order: iPad Air 11&quot; (M2) for the smaller tablet HUD, iPhone 15/16 Pro for phone layout, then a Mac with Safari for keyboard/mouse polish. Needs iOS / iPadOS 16.4 or newer; older iPads should use Graphics Quality: Low.
            </p>
          </div>

          {/* Save Management */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onResetSave}
              className="px-3.5 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/40 text-rose-200 font-bold flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Reset Local Save
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-[#1B85DA] hover:bg-sky-500 text-white font-black"
            >
              DONE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
