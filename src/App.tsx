import { useCallback, useEffect, useRef, useState } from 'react';
import { Gem, Hand, MapPin, Pause, Soup, Sparkles, Timer, Trophy, Zap } from 'lucide-react';
import { BossBar, BossIntroCard, CinematicBars, ComboMeter, DistrictBanner, LoadingScreen } from './components/CinematicBits';
import { CodexModal } from './components/CodexModal';
import { DialogueOverlay } from './components/DialogueOverlay';
import { CharacterPortrait } from './components/ExePortrait';
import { Minimap } from './components/Minimap';
import { PauseMenu } from './components/PauseMenu';
import { PowerIcon } from './components/PowerIcon';
import { RadialWheel } from './components/RadialWheel';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { UpgradesModal } from './components/UpgradesModal';
import { CAMPAIGN_DIALOGUE, createDefaultCampaign, LAST_STAGE } from './data/campaign';
import { ACTIVE_POWER_MAP, DEFAULT_EQUIPPED_SLOTS, STARTING_AETHERIUM } from './data/powers';
import { SEASON1_DIALOGUE, SEASON1_MISSIONS } from './data/season1';
import { EDITION } from './edition';
import { keyName, translateKey } from './keys';
import { sound as audioManager } from './engine/Sound';
import { clearSave, createDefaultSave, createSeasonOneSave, loadSave, loadSettings, SaveSlot, writeSave, writeSettings } from './engine/SaveManager';
import { Game3D, Game3DOptions } from './engine3d/Game3D';
import { ActivePowerId, DialogueSequence, GameSettings, HudSnapshot, InputState, SaveData } from './types/game';

const ALL_DIALOGUE: Record<string, DialogueSequence> = { ...CAMPAIGN_DIALOGUE, ...SEASON1_DIALOGUE };
type Slots = [ActivePowerId, ActivePowerId, ActivePowerId, ActivePowerId];

const hintText = (id: string, touch: boolean, key: (code: string) => string): string => {
  const text: Record<string, [string, string]> = {
    move: [`Move with ${key('KeyW')} ${key('KeyA')} ${key('KeyS')} ${key('KeyD')}. Drag the mouse to look around`, 'Move with the left stick. Drag anywhere to look around'],
    strike: [`Press ${key('KeyJ')} to strike. Three in a row ends in a heavy hit`, 'Tap STRIKE. Three in a row ends in a heavy hit'],
    blast: [`Tap ${key('KeyK')} to shoot, or hold it to charge a beam`, 'Tap BLAST to shoot, or hold it to charge a beam'],
    dodge: [`Press ${key('KeyL')} to dodge just before a hit lands for slow motion`, 'Tap DODGE just before a hit lands for slow motion'],
    guard: [`Hold ${key('ShiftLeft')} to wrap your cape and reflect shots`, 'Hold CAPE to wrap your cape and reflect shots'],
    wall: [`Hold ${key('Space')} while running into a building to run up it`, 'Hold JUMP while running into a building to run up it'],
  };
  return text[id][touch ? 1 : 0];
};

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

export function App() {
  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [saves, setSaves] = useState<Record<SaveSlot, SaveData | null>>(() => ({ main: loadSave('main'), season1: loadSave('season1') }));
  const [slot, setSlot] = useState<SaveSlot>('main');
  const save = saves[slot];
  const [mode, setMode] = useState<'campaign' | 'sandbox'>('campaign');
  const [sessionId, setSessionId] = useState(0);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [mapRects, setMapRects] = useState<Array<[number, number, number, number]>>([]);
  const [paused, setPaused] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [upgradesOpen, setUpgradesOpen] = useState(false);
  const [dialogue, setDialogueState] = useState<{ seq: DialogueSequence; idx: number } | null>(null);
  const [result, setResult] = useState<'victory' | 'defeat' | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [bossIntro, setBossIntro] = useState<{ name: string; title: string } | null>(null);
  const [playtime, setPlaytime] = useState(0);
  const [loading, setLoading] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(() => detectTouchDevice());
  const lastBossRef = useRef<string>('');

  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Game3D | null>(null);
  const savesRef = useRef(saves);
  const slotRef = useRef<SaveSlot>('main');
  const sessionCfg = useRef<Game3DOptions | null>(null);
  const dialogueRef = useRef<{ seq: DialogueSequence; idx: number } | null>(null);
  const dialogueQueue = useRef<string[]>([]);
  const pendingUpgrades = useRef(false);
  const pendingVictory = useRef(false);
  const lastDistrict = useRef<string>('');
  const bannerTimer = useRef<number | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const inputRef = useRef<InputState>({
    moveX: 0, moveY: 0, jumpHeld: false, jumpPressed: false, meleePressed: false, blastHeld: false, blastReleased: false,
    capeHeld: false, capeLashPressed: false, scanPressed: false, anchorPressed: false, interactPressed: false, dodgePressed: false,
    slotPressed: [false, false, false, false],
  });
  const keysHeld = useRef<Set<string>>(new Set());
  const touchMoveRef = useRef({ x: 0, y: 0 });

  // ---------- Settings ----------
  useEffect(() => {
    audioManager.applySettings(settings);
    writeSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  useEffect(() => {
    const onTouchStart = () => setIsTouchDevice(true);
    window.addEventListener('touchstart', onTouchStart, { passive: true, once: true });
    return () => window.removeEventListener('touchstart', onTouchStart);
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) { if (screen === 'playing') { engineRef.current?.saveNow(); setPaused(true); } audioManager.suspend(); }
      else audioManager.resume();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [screen]);

  // ---------- Save helpers ----------
  const storeSave = useCallback((to: SaveSlot, data: SaveData | null) => {
    savesRef.current = { ...savesRef.current, [to]: data };
    setSaves(savesRef.current);
  }, []);
  const persist = useCallback((updater: (prev: SaveData) => SaveData) => {
    const active = slotRef.current;
    const next = updater(savesRef.current[active] || createDefaultSave());
    storeSave(active, next);
    writeSave(next, active);
  }, [storeSave]);

  // ---------- Dialogue queue ----------
  const setDialogue = useCallback((v: { seq: DialogueSequence; idx: number } | null) => {
    dialogueRef.current = v;
    setDialogueState(v);
  }, []);

  const onDialogueClosed = useCallback(() => {
    if (pendingVictory.current) { pendingVictory.current = false; setResult('victory'); return; }
    if (pendingUpgrades.current) { pendingUpgrades.current = false; setUpgradesOpen(true); }
  }, []);

  const showDialogue = useCallback((id: string) => {
    const seq = ALL_DIALOGUE[id];
    if (!seq) return;
    if (dialogueRef.current) dialogueQueue.current.push(id);
    else setDialogue({ seq, idx: 0 });
  }, [setDialogue]);

  const nextQueued = useCallback(() => {
    while (dialogueQueue.current.length) {
      const id = dialogueQueue.current.shift()!;
      if (ALL_DIALOGUE[id]) { setDialogue({ seq: ALL_DIALOGUE[id], idx: 0 }); return; }
    }
    setDialogue(null);
    onDialogueClosed();
  }, [setDialogue, onDialogueClosed]);

  const advanceDialogue = useCallback(() => {
    const d = dialogueRef.current;
    if (!d) return;
    audioManager.playSfx('ui_click');
    if (d.idx + 1 < d.seq.lines.length) setDialogue({ ...d, idx: d.idx + 1 });
    else nextQueued();
  }, [setDialogue, nextQueued]);

  const skipDialogue = useCallback(() => {
    audioManager.playSfx('ui_click');
    nextQueued();
  }, [nextQueued]);

  // ---------- Session start ----------
  const startSession = useCallback((m: 'campaign' | 'sandbox', fresh: boolean, to: SaveSlot = slotRef.current) => {
    audioManager.unlock();
    audioManager.playSfx('ui_click');
    slotRef.current = to;
    setSlot(to);
    let s = savesRef.current[to];
    if (m === 'campaign' && (fresh || !s)) {
      s = to === 'season1' ? createSeasonOneSave() : createDefaultSave();
      storeSave(to, s);
      writeSave(s, to);
    }
    const base = s || createDefaultSave();
    sessionCfg.current = {
      mode: m,
      aetherium: m === 'sandbox' ? STARTING_AETHERIUM : base.aetherium,
      equipped: (base.equippedSlots || [...DEFAULT_EQUIPPED_SLOTS]) as Slots,
      campaign: m === 'sandbox' ? createDefaultCampaign() : base.campaign,
      shards: m === 'sandbox' ? 2000 : base.shards,
      upgrades: base.upgrades || {},
      settings: settingsRef.current,
    };
    dialogueQueue.current = [];
    pendingUpgrades.current = false;
    pendingVictory.current = false;
    lastDistrict.current = '';
    setDialogue(null);
    setMode(m);
    setResult(null);
    setPaused(false);
    setWheelOpen(false);
    setUpgradesOpen(false);
    setHud(null);
    setPlaytime(0);
    setLoading(true);
    setBossIntro(null);
    lastBossRef.current = '';
    setScreen('playing');
    setSessionId((n) => n + 1);
  }, [setDialogue, storeSave]);

  // ---------- Engine lifecycle ----------
  useEffect(() => {
    if (screen !== 'playing' || !mountRef.current || !sessionCfg.current) return;
    const cfg = sessionCfg.current;
    const mount = mountRef.current;
    let engine: Game3D | null = null;
    // Building the city blocks for a moment, so let the loading screen paint first
    const boot = window.setTimeout(() => {
      engine = new Game3D(mount, inputRef.current, { ...cfg, settings: settingsRef.current }, {
        onHudUpdate: (snap) => {
          setHud(snap);
          const d = snap.world?.district;
          if (d && d !== lastDistrict.current) {
            lastDistrict.current = d;
            setBanner(d);
            if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
            bannerTimer.current = window.setTimeout(() => setBanner(null), 2600);
          }
          // Boss intro title card on first sight of each boss
          const bname = snap.boss ? `${snap.boss.name}|${snap.boss.title}` : '';
          if (bname && bname !== lastBossRef.current) {
            lastBossRef.current = bname;
            setBossIntro({ name: snap.boss!.name, title: snap.boss!.title });
          } else if (!bname && lastBossRef.current) {
            lastBossRef.current = '';
          }
        },
        onTriggerDialogue: (id) => showDialogue(id),
        onProgress: (campaign, shards, aetherium) => {
          if (cfg.mode === 'sandbox') return;
          persist((prev) => ({ ...prev, campaign, shards, aetherium, bossDefeated: prev.bossDefeated || campaign.bossDefeated }));
        },
        onVictory: (score) => {
          pendingVictory.current = true;
          persist((prev) => ({ ...prev, bestScore: Math.max(prev.bestScore, score), bossDefeated: true }));
        },
        onPlayerDefeated: () => setResult('defeat'),
        onLoreCollected: (title, text) => {
          if (cfg.mode === 'sandbox') return;
          const f = `${title}: ${text}`;
          persist((prev) => ({ ...prev, collectedLore: prev.collectedLore.includes(f) ? prev.collectedLore : [...prev.collectedLore, f] }));
        },
        onOpenUpgrades: () => { pendingUpgrades.current = true; },
      });
      engineRef.current = engine;
      if (new URLSearchParams(window.location.search).has('debug')) Object.assign(window, { __exe: engine, __audio: audioManager });
      setMapRects(engine.getMapRects());
      if (cfg.mode === 'sandbox') showDialogue('sandbox_intro');
      else if (cfg.campaign.stage === 0 && cfg.campaign.kills === 0) showDialogue('ch1_intro');
      else if (cfg.campaign.stage >= LAST_STAGE) {
        const s1 = cfg.campaign.season1;
        if (slotRef.current === 'season1' && s1.mission === 0 && s1.visited.length === 0) showDialogue('s1_skip_recap');
        else if (s1.mission >= SEASON1_MISSIONS.length) showDialogue('epilogue_tip');
      }
      setLoading(false);
    }, 80);
    return () => {
      window.clearTimeout(boot);
      engine?.dispose();
      if (engine && engineRef.current === engine) engineRef.current = null;
    };
  }, [screen, sessionId, persist, showDialogue]);

  // A short character tone with each dialogue line
  useEffect(() => { if (dialogue) audioManager.voice(dialogue.seq.lines[dialogue.idx].speaker); }, [dialogue]);

  // Pause / slow-mo sync
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const hard = paused || codexOpen || settingsOpen || upgradesOpen || !!dialogue || !!result;
    engine.setPaused(hard);
    engine.setSlowMoWheel(wheelOpen && !hard);
  }, [paused, codexOpen, settingsOpen, upgradesOpen, dialogue, result, wheelOpen, sessionId, loading]);

  useEffect(() => { if (screen === 'title') audioManager.setMusic('title'); }, [screen]);

  // The boss card waits until the conversation before the fight is over, then plays once
  const bossCardOn = !!bossIntro && !dialogue && !paused && !result;
  useEffect(() => {
    if (!bossCardOn) return;
    audioManager.playSfx('boss_roar');
    const t = window.setTimeout(() => setBossIntro(null), 2600);
    return () => window.clearTimeout(t);
  }, [bossCardOn]);

  // Session playtime ticker (pauses with the game)
  useEffect(() => {
    if (screen !== 'playing' || paused || result || loading) return;
    const t = window.setInterval(() => setPlaytime((p) => p + 1), 1000);
    return () => window.clearInterval(t);
  }, [screen, paused, result, sessionId, loading]);

  // ---------- Keyboard ----------
  useEffect(() => {
    if (screen !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      audioManager.unlock();
      const code = translateKey(e.code, settingsRef.current.keys);
      if (settingsOpen || codexOpen) return;
      if (dialogueRef.current) {
        if (code === 'Space' || code === 'Enter' || code === 'KeyF') { e.preventDefault(); advanceDialogue(); }
        else if (code === 'Escape') skipDialogue();
        return;
      }
      if (code === 'Escape' || code === 'KeyP' || code === 'KeyM') {
        e.preventDefault();
        if (wheelOpen) setWheelOpen(false);
        else if (upgradesOpen) setUpgradesOpen(false);
        else setPaused((p) => !p);
        return;
      }
      if (code === 'KeyQ' || code === 'Tab') { e.preventDefault(); setWheelOpen((w) => !w); return; }
      if (keysHeld.current.has(code)) return;
      keysHeld.current.add(code);
      const inp = inputRef.current;
      if (code === 'Space') { e.preventDefault(); inp.jumpHeld = true; inp.jumpPressed = true; }
      else if (code === 'KeyJ' || code === 'KeyZ') inp.meleePressed = true;
      else if (code === 'KeyK' || code === 'KeyX') inp.blastHeld = true;
      else if (code === 'ShiftLeft' || code === 'ShiftRight') inp.capeHeld = true;
      else if (code === 'KeyL') inp.dodgePressed = true;
      else if (code === 'KeyC') inp.capeLashPressed = true;
      else if (code === 'KeyE') inp.scanPressed = true;
      else if (code === 'KeyF') inp.interactPressed = true;
      else if (code === 'KeyT') engineRef.current?.toggleCompanion();
      else if (code.startsWith('Digit')) {
        const n = parseInt(code.slice(5), 10);
        if (n >= 1 && n <= 4) inp.slotPressed[n - 1] = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const code = translateKey(e.code, settingsRef.current.keys);
      keysHeld.current.delete(code);
      const inp = inputRef.current;
      if (code === 'Space') inp.jumpHeld = false;
      else if (code === 'KeyK' || code === 'KeyX') { inp.blastHeld = false; inp.blastReleased = true; }
      else if (code === 'ShiftLeft' || code === 'ShiftRight') inp.capeHeld = false;
    };
    const onBlur = () => {
      keysHeld.current.clear();
      const inp = inputRef.current;
      inp.jumpHeld = false; inp.blastHeld = false; inp.capeHeld = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      keysHeld.current.clear();
    };
  }, [screen, wheelOpen, upgradesOpen, settingsOpen, codexOpen, advanceDialogue, skipDialogue]);

  // Merge keyboard + touch stick + gamepad into InputState each frame (engine consumes & clears one-shot presses)
  const padPrev = useRef<boolean[]>([]);
  const padHeld = useRef({ jump: false, blast: false, cape: false });
  useEffect(() => {
    if (screen !== 'playing') return;
    let raf = 0;
    const frame = () => {
      const k = keysHeld.current;
      const kbX = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const kbY = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      const inp = inputRef.current;
      let mx = Math.abs(touchMoveRef.current.x) > 0.05 ? touchMoveRef.current.x : kbX;
      let my = Math.abs(touchMoveRef.current.y) > 0.05 ? touchMoveRef.current.y : kbY;

      // ---- Gamepad (Xbox / PlayStation / MFi via the standard Gamepad API mapping) ----
      const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads && Array.from(pads).find((p) => p && p.connected);
      if (pad) {
        const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
        if (Math.abs(dz(pad.axes[0] || 0)) + Math.abs(dz(pad.axes[1] || 0)) > 0) { mx = dz(pad.axes[0]); my = dz(pad.axes[1]); }
        engineRef.current?.addCameraDelta(dz(pad.axes[2] || 0) * 0.05, dz(pad.axes[3] || 0) * 0.035);
        const b = pad.buttons.map((x) => x.pressed);
        const pressed = (i: number) => !!b[i] && !padPrev.current[i];
        const inDialogue = !!dialogueRef.current;
        if (inDialogue) {
          if (pressed(0)) advanceDialogue();
          if (pressed(1)) skipDialogue();
        } else {
          if (pressed(0)) inp.jumpPressed = true;
          if (pressed(2)) inp.meleePressed = true;
          if (pressed(1)) inp.dodgePressed = true;
          if (pressed(11)) inp.capeLashPressed = true;
          if (pressed(3)) inp.interactPressed = true;
          if (pressed(6)) inp.scanPressed = true;
          [12, 15, 13, 14].forEach((bi, slot) => { if (pressed(bi)) inp.slotPressed[slot] = true; });
          if (pressed(7)) setWheelOpen((w) => !w);
          if (pressed(9)) setPaused((p) => !p);
          if (pressed(8)) setPaused(true);
          // Held buttons — only drive state on transitions so keyboard/touch are not overridden
          if (b[0] !== padHeld.current.jump) { inp.jumpHeld = !!b[0]; padHeld.current.jump = !!b[0]; }
          if (b[4] !== padHeld.current.cape) { inp.capeHeld = !!b[4]; padHeld.current.cape = !!b[4]; }
          if (b[5] !== padHeld.current.blast) {
            if (b[5]) inp.blastHeld = true;
            else { inp.blastHeld = false; inp.blastReleased = true; }
            padHeld.current.blast = !!b[5];
          }
        }
        padPrev.current = b;
      }
      inp.moveX = mx;
      inp.moveY = my;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [screen, advanceDialogue, skipDialogue]);

  const showTouch = settings.touchControlsMode === 'always' || (settings.touchControlsMode === 'auto' && (isTouchDevice || EDITION.id === 'ipad'));
  const key = (code: string) => keyName(settings.keys[code] ?? code);
  const world = hud?.world;
  const unlocked = world?.unlocked || [];

  const assignSlot = (slotIndex: number, powerId: ActivePowerId) => {
    const next: Slots = [...(hud?.equippedSlots || DEFAULT_EQUIPPED_SLOTS)] as Slots;
    next[slotIndex] = powerId;
    engineRef.current?.setEquippedSlots(next);
    persist((prev) => ({ ...prev, equippedSlots: next }));
    audioManager.playSfx('ui_click');
  };

  const buyUpgrade = (id: string, cost: number) => {
    const current = world?.shards ?? savesRef.current[slotRef.current]?.shards ?? 0;
    if (current < cost) return;
    const ups = { ...(savesRef.current[slotRef.current]?.upgrades || {}) };
    ups[id] = (ups[id] || 0) + 1;
    const shards = current - cost;
    if (mode === 'campaign') persist((prev) => ({ ...prev, upgrades: ups, shards }));
    else if (sessionCfg.current) sessionCfg.current.upgrades = ups;
    engineRef.current?.setUpgrades(ups, shards);
    audioManager.playSfx('victory');
  };

  const currentUpgrades = mode === 'campaign' ? save?.upgrades || {} : sessionCfg.current?.upgrades || {};

  return (
    <div className="relative w-full h-full bg-[#060a16] overflow-hidden select-none">
      {screen === 'title' ? (
        <TitleScreen
          save={saves.main}
          seasonSave={saves.season1}
          quality={settings.quality}
          onStartNew={() => startSession('campaign', true, 'main')}
          onContinue={() => startSession('campaign', false, 'main')}
          onSkipToSeason={() => startSession('campaign', true, 'season1')}
          onContinueSeason={() => startSession('campaign', false, 'season1')}
          onSelectLevel={() => startSession('sandbox', false, 'main')}
          onOpenCodex={() => { audioManager.unlock(); setCodexOpen(true); }}
          onOpenSettings={() => { audioManager.unlock(); setSettingsOpen(true); }}
        />
      ) : (
        <>
          <div ref={mountRef} className="absolute inset-0" />
          <LoadingScreen on={loading} seed={sessionId} />

          {/* ===== TOP HUD ===== */}
          {hud && (
            <div className={`pointer-events-none fixed inset-x-0 top-0 z-20 safe-top safe-x pt-2.5 flex items-start justify-between gap-3 transition-opacity duration-300 ${dialogue ? 'opacity-0 [&_*]:!pointer-events-none' : 'opacity-100'}`}>
              <div className="hud-left pointer-events-auto flex flex-col gap-1.5">
                <div className="flex items-center gap-2.5 bg-[#070f24]/85 border border-[#38bdf8]/40 rounded-2xl p-2 pr-3.5 backdrop-blur-md shadow-xl">
                  <CharacterPortrait speaker="exe" expression={hud.expression} size={50} />
                  <div className="w-40 sm:w-52 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-black">
                      <span className="text-white tracking-wider">EXE</span>
                      <span className="text-emerald-300">HP {hud.hp}/{hud.maxHp}</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-900 overflow-hidden border border-slate-700 relative">
                      <div className="ghost-bar absolute inset-y-0 left-0 bg-rose-200/70" style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }} />
                      <div className={`absolute inset-y-0 left-0 transition-all duration-100 ${hud.hp / hud.maxHp < 0.3 ? 'bg-gradient-to-r from-rose-600 to-orange-400 animate-pulse' : 'bg-gradient-to-r from-emerald-500 to-teal-300'}`} style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }} />
                    </div>
                    {hud.chargeRatio > 0.05 && (
                      <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden border border-cyan-400/50 charge-throb">
                        <div className="h-full bg-gradient-to-r from-cyan-300 via-white to-amber-300" style={{ width: `${Math.min(100, hud.chargeRatio * 100)}%` }} />
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] font-black">
                      <span className="text-sky-300 flex items-center gap-1"><Zap className="w-3 h-3 text-amber-300" />AETHERIUM</span>
                      <span className={hud.heavenMode ? 'text-amber-300' : 'text-cyan-200'}>{hud.heavenMode ? '∞ HEAVEN' : hud.aetherium.toLocaleString()}</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-700">
                      <div className={`h-full transition-all duration-100 ${hud.heavenMode ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-cyan-300' : 'bg-gradient-to-r from-[#1B85DA] via-sky-400 to-[#94EED8]'}`} style={{ width: hud.heavenMode ? '100%' : `${Math.max(0, (hud.aetherium / hud.maxAetherium) * 100)}%` }} />
                    </div>
                  </div>
                </div>
                {world && (
                  <div className="self-start px-2.5 py-1 rounded-lg bg-violet-950/80 border border-violet-400/40 text-[11px] font-black text-violet-200 flex items-center gap-1.5">
                    <Gem className="w-3 h-3" /> {world.shards.toLocaleString()} SHARDS
                  </div>
                )}
                {world?.companion && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleCompanion()}
                    aria-label={world.companion.following ? 'Ask Lan to wait' : 'Ask Lan to follow'}
                    className={`text-left active:scale-[0.97] self-start flex items-center gap-2 px-2.5 py-1.5 rounded-xl backdrop-blur-md shadow-xl max-w-[280px] transition-colors ${
                      world.companion.alert
                        ? 'bg-[#2b0f0a]/92 border-2 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.45)]'
                        : 'bg-[#1a0c08]/85 border border-orange-400/50'
                    }`}
                  >
                    <CharacterPortrait speaker="lan" size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[9px] font-black tracking-wider">
                        <span className={world.companion.alert ? 'text-amber-300 animate-pulse' : 'text-orange-300'}>
                          {world.companion.name} · {world.companion.following ? 'FOLLOWING' : 'HOLDING'}
                        </span>
                        <span className="text-sky-300">PET</span>
                      </div>
                      <div className="text-[10px] font-bold text-orange-50/95 truncate">{world.companion.line}</div>
                      <div className="mt-1 h-1 w-full rounded-full bg-slate-950/90 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-sky-400 to-cyan-200 transition-all duration-150"
                          style={{ width: `${Math.round((world.companion.syncReady ?? 0) * 100)}%` }}
                        />
                      </div>
                      <div className="mt-1 text-[9px] font-bold text-orange-200/70">Tap to {world.companion.following ? 'wait here' : 'follow'}</div>
                    </div>
                  </button>
                )}
              </div>

              <div className="hidden md:flex flex-col items-center gap-1.5 flex-1 max-w-lg">
                <div className="px-4 py-1.5 rounded-2xl bg-[#070f24]/85 border border-slate-700/80 backdrop-blur-md text-center shadow-lg">
                  <div className="text-[10px] font-black tracking-widest text-amber-300 uppercase">{hud.levelTitle}</div>
                  <div className="text-xs font-bold text-slate-100 flex items-center justify-center gap-1.5">
                    {hud.objective}
                    {world?.objectiveDistance !== null && world?.objectiveDistance !== undefined && (
                      <span className="text-amber-300 font-black flex items-center gap-0.5"><MapPin className="w-3 h-3" />{world.objectiveDistance}m</span>
                    )}
                  </div>
                </div>
                {hud.boss && (
                  <BossBar
                    name={hud.boss.name}
                    title={hud.boss.title}
                    hp={hud.boss.hp}
                    maxHp={hud.boss.maxHp}
                    phase={hud.boss.phase}
                    staggered={hud.boss.staggered}
                    poise={hud.boss.poise}
                  />
                )}
              </div>

              <div className="hud-right pointer-events-auto flex flex-col items-end gap-2">
                <div className="flex items-center gap-2">
                  {hud.isSandbox && (
                    <button type="button" onClick={() => engineRef.current?.setHeavenMode(!hud.heavenMode)} className={`px-3 py-2 rounded-xl border text-xs font-black transition shadow-lg ${hud.heavenMode ? 'bg-amber-400/25 border-amber-300 text-amber-200' : 'bg-slate-900/85 border-slate-700 text-slate-300 hover:text-white'}`}>
                      {hud.heavenMode ? '∞ HEAVEN ON' : 'HEAVEN OFF'}
                    </button>
                  )}
                  {!showTouch && (
                    <button type="button" onClick={() => setWheelOpen(true)} className="px-3 py-2.5 rounded-xl bg-[#10254d]/90 hover:bg-[#193870] border border-[#38bdf8]/60 text-sky-200 text-xs font-black flex items-center gap-1.5 shadow-lg">
                    <Sparkles className="w-4 h-4 text-amber-300" /><span className="hidden sm:inline">WHEEL (Q)</span>
                  </button>
                  )}
                  <button type="button" onClick={() => setPaused(true)} className="w-11 h-11 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-600 flex items-center justify-center text-white shadow-lg" aria-label="Pause and map">
                    <Pause className="w-5 h-5" />
                  </button>
                </div>
                {world && (
                  <button type="button" onClick={() => setPaused(true)} className="relative" aria-label="Open map">
                    <Minimap world={world} rects={mapRects} size={isTouchDevice ? 128 : 150} />
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-black text-sky-200 bg-slate-950/80 px-1.5 rounded whitespace-nowrap">{world.timeOfDay.toUpperCase()}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Low-HP danger vignette */}
          {hud && hud.hp > 0 && hud.hp / hud.maxHp < 0.3 && (
            <div className="pointer-events-none fixed inset-0 z-10 animate-pulse" style={{ boxShadow: 'inset 0 0 120px 30px rgba(225,29,72,0.55)' }} />
          )}
          {hud?.soulScanActive && (
            <div className="pointer-events-none fixed inset-0 z-10" style={{ boxShadow: 'inset 0 0 140px 20px rgba(94,234,212,0.28)' }} />
          )}

          {/* High-speed sprint / flight / dive edge vignette */}
          {world?.speedRatio != null && world.speedRatio > 0.15 && (
            <div
              className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-150"
              style={{
                opacity: world.speedRatio * 0.55,
                boxShadow: 'inset 0 0 130px 28px rgba(56,189,248,0.45)',
              }}
            />
          )}

          {/* AAA Directional Threat Arc Indicator */}
          {world?.threat && !dialogue && !paused && !result && (
            <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
              <div
                className="relative w-52 h-52 sm:w-64 sm:h-64 transition-transform duration-75"
                style={{ transform: `rotate(${(world.threat.angleRad * 180) / Math.PI}deg)` }}
              >
                <div
                  className={`absolute top-0 left-1/2 -translate-x-1/2 w-16 h-2.5 rounded-full ${
                    world.threat.behind ? 'bg-rose-500 animate-pulse shadow-[0_0_20px_rgba(244,63,94,0.95)]' : 'bg-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.85)]'
                  }`}
                  style={{ opacity: Math.min(1, 0.45 + world.threat.urgency * 0.65) }}
                />
              </div>
              {world.threat.behind && world.threat.urgency > 0.45 && (
                <div className="absolute bottom-[31%] px-3 py-1 rounded-full bg-rose-600/90 border border-rose-200 text-[11px] font-black text-white tracking-[0.2em] animate-pulse shadow-[0_0_18px_rgba(244,63,94,0.8)]">
                  BEHIND YOU
                </div>
              )}
            </div>
          )}

          {/* District banner */}
          {banner && !dialogue && !hud?.boss && !world?.delivery && !world?.ringRun && <DistrictBanner district={banner} />}

          {/* Boss intro title card */}
          {bossCardOn && bossIntro && (
            <BossIntroCard name={bossIntro.name} title={bossIntro.title} />
          )}

          {/* Cinematic letterbox during dialogue + boss intros */}
          <CinematicBars on={!!dialogue || bossCardOn} />

          {/* Center banners */}
          {hud && (
            <div className="hud-center pointer-events-none fixed inset-x-0 top-24 md:top-32 z-20 flex flex-col items-center gap-1.5 px-4">
              <div className="md:hidden px-3 py-1 rounded-xl bg-[#070f24]/85 border border-slate-700 text-[11px] font-bold text-slate-100 text-center max-w-xs">
                {hud.objective}{world?.objectiveDistance != null ? ` • ${world.objectiveDistance}m` : ''}
              </div>
              {hud.boss && (
                <div className="md:hidden w-full max-w-sm">
                  <BossBar
                    name={hud.boss.name}
                    title={hud.boss.title}
                    hp={hud.boss.hp}
                    maxHp={hud.boss.maxHp}
                    phase={hud.boss.phase}
                    staggered={hud.boss.staggered}
                    poise={hud.boss.poise}
                    compact
                  />
                </div>
              )}
              {world?.delivery && (
                <div className="w-64 px-3.5 py-2 rounded-2xl bg-[#2a1406]/92 border-2 border-amber-300/80 shadow-xl">
                  <div className="flex items-center justify-between text-xs font-black text-amber-100">
                    <span className="flex items-center gap-1.5"><Soup className="w-4 h-4 text-amber-300" />BOWL {world.delivery.stop} OF {world.delivery.total}</span>
                    <span>{world.delivery.climb > 2 ? `${world.delivery.climb} m up` : world.delivery.climb < -2 ? `${-world.delivery.climb} m down` : 'level with you'}</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-slate-950 overflow-hidden">
                    <div className={`h-full ${world.delivery.heat < 0.3 ? 'bg-sky-400 animate-pulse' : 'bg-gradient-to-r from-amber-500 to-rose-500'}`} style={{ width: `${Math.max(0, world.delivery.heat * 100)}%` }} />
                  </div>
                </div>
              )}
              {world?.ringRun && (
                <div className="px-4 py-1.5 rounded-full bg-cyan-950/90 border-2 border-cyan-300 text-sm font-black text-cyan-100 flex items-center gap-2 shadow-xl">
                  <Timer className="w-4 h-4" /> SKYRING {world.ringRun.ring}/{world.ringRun.total} • {Math.max(0, 60 - world.ringRun.time).toFixed(1)}s
                </div>
              )}
              {hud.synergyBanner && (
                <div className="px-4 py-1.5 rounded-full bg-slate-950/90 border-2 text-xs sm:text-sm font-black tracking-wider shadow-xl" style={{ borderColor: hud.synergyBanner.color, color: hud.synergyBanner.color }}>
                  ★ {hud.synergyBanner.title}
                </div>
              )}
              <ComboMeter combo={hud.comboCount} />
              {hud.statusToast && (
                <div className="px-3.5 py-1.5 rounded-xl bg-slate-950/90 border border-sky-400/50 text-xs font-bold text-sky-200 shadow-lg text-center">{hud.statusToast}</div>
              )}
            </div>
          )}

          {/* First-minute control hints */}
          {world?.hint && !dialogue && !paused && !result && (
            <div className="hud-hint pointer-events-none fixed inset-x-0 bottom-[27%] z-20 flex justify-center">
              <div className="rise-in px-5 py-2.5 rounded-2xl bg-white/95 text-[#0a1238] text-[15px] font-extrabold shadow-xl" key={world.hint}>
                {hintText(world.hint, showTouch, key)}
              </div>
            </div>
          )}

          {/* Interact prompt (desktop) */}
          {world?.interact && !showTouch && !dialogue && (
            <div className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex justify-center">
              <div className="px-4 py-2 rounded-2xl bg-amber-500/90 border-2 border-amber-200 text-white text-sm font-black flex items-center gap-2 shadow-xl">
                <Hand className="w-4 h-4" /> <kbd className="px-1.5 rounded bg-white/20">{key('KeyF')}</kbd> {world.interact}
              </div>
            </div>
          )}

          {/* Desktop quick slots */}
          {hud && !showTouch && (
            <div className="pointer-events-auto fixed bottom-3 inset-x-0 z-20 flex justify-center px-3">
              <div className="flex items-center gap-2 bg-[#070f24]/90 border border-slate-700/80 rounded-2xl px-3 py-2 backdrop-blur-md shadow-2xl">
                {hud.equippedSlots.map((id, idx) => {
                  const def = ACTIVE_POWER_MAP[id];
                  const cd = hud.cooldowns[id] || 0;
                  const locked = !unlocked.includes(id);
                  return (
                    <button key={`${id}_${idx}`} type="button" onClick={() => engineRef.current?.triggerPowerById(id)} className="relative px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border text-left min-w-[84px] transition active:scale-95" style={{ borderColor: cd > 0 || locked ? '#334155' : def?.color }}>
                      <div className="flex items-center justify-between text-[10px] font-black text-slate-400">
                        <span>[{idx + 1}]</span>
                        <span className="text-cyan-300">{hud.heavenMode ? '∞' : `${def?.aetheriumCost}Æ`}</span>
                      </div>
                      <div className={`text-xs font-black flex items-center gap-1 ${locked ? 'text-slate-500' : 'text-white'}`}><PowerIcon id={id} className="w-3.5 h-3.5" color={locked ? '#64748b' : def?.color} />{def?.shortLabel}</div>
                      {cd > 0 && !locked && <div className="absolute inset-0 rounded-xl bg-slate-950/75 flex items-center justify-center text-xs font-black text-amber-300">{cd.toFixed(1)}s</div>}
                    </button>
                  );
                })}
                <div className="hidden lg:flex flex-col text-[10px] text-slate-400 pl-2 border-l border-slate-800 leading-tight">
                  <span>{[['KeyW', 'Move'], ['Space', 'Jump, glide'], ['KeyJ', 'Strike'], ['KeyK', 'Blast'], ['KeyL', 'Dodge']].map(([c, l]) => <span key={c} className="mr-2"><strong className="text-slate-200">{c === 'KeyW' && !settings.keys.KeyW ? 'WASD' : key(c)}</strong> {l}</span>)}</span>
                  <span>{[['ShiftLeft', 'Guard'], ['KeyE', 'Scan'], ['KeyF', 'Interact'], ['KeyQ', 'Powers'], ['KeyM', 'Map']].map(([c, l]) => <span key={c} className="mr-2"><strong className="text-slate-200">{key(c)}</strong> {l}</span>)}</span>
                </div>
              </div>
            </div>
          )}

          {hud && showTouch && !dialogue && !paused && !result && !wheelOpen && !upgradesOpen && (
            <TouchControls
              settings={settings}
              equippedSlots={hud.equippedSlots}
              cooldowns={hud.cooldowns}
              isFlying={hud.isFlying}
              unlocked={unlocked}
              interactLabel={world?.interact || null}
              onInteract={() => { inputRef.current.interactPressed = true; }}
              onMoveVector={(x, y) => { touchMoveRef.current = { x, y }; }}
              onJumpChange={(held, pressed) => { inputRef.current.jumpHeld = held; if (pressed) inputRef.current.jumpPressed = true; }}
              onMelee={() => { inputRef.current.meleePressed = true; }}
              onBlastChange={(held, released) => { inputRef.current.blastHeld = held; if (released) inputRef.current.blastReleased = true; }}
              onCapeChange={(held) => { inputRef.current.capeHeld = held; }}
              onCapeLash={() => { inputRef.current.capeLashPressed = true; }}
              onDodge={() => { inputRef.current.dodgePressed = true; }}
              onScan={() => { inputRef.current.scanPressed = true; }}
              onSlotTrigger={(i) => { inputRef.current.slotPressed[i] = true; }}
              onOpenWheel={() => setWheelOpen(true)}
            />
          )}

          {wheelOpen && hud && (
            <RadialWheel
              equippedSlots={hud.equippedSlots}
              aetherium={hud.aetherium}
              heavenMode={hud.heavenMode}
              unlocked={unlocked}
              onCastNow={(id) => engineRef.current?.triggerPowerById(id)}
              onAssignSlot={assignSlot}
              onClose={() => setWheelOpen(false)}
            />
          )}

          {dialogue && (
            <DialogueOverlay line={dialogue.seq.lines[dialogue.idx]} index={dialogue.idx} total={dialogue.seq.lines.length} textScale={settings.textScale} onNext={advanceDialogue} onSkip={skipDialogue} />
          )}

          {paused && !codexOpen && !settingsOpen && !upgradesOpen && (
            <PauseMenu
              world={world}
              rects={mapRects}
              sandbox={mode === 'sandbox'}
              playtime={playtime}
              score={hud?.score ?? 0}
              onResume={() => setPaused(false)}
              onRestart={() => startSession(mode, false)}
              onCodex={() => setCodexOpen(true)}
              onSettings={() => setSettingsOpen(true)}
              onUpgrades={() => setUpgradesOpen(true)}
              onTitle={() => { engineRef.current?.saveNow(); setPaused(false); setScreen('title'); }}
              onFastTravel={(id) => { engineRef.current?.fastTravel(id); setPaused(false); }}
            />
          )}

          {upgradesOpen && (
            <UpgradesModal shards={world?.shards ?? 0} upgrades={currentUpgrades} onBuy={buyUpgrade} onClose={() => setUpgradesOpen(false)} />
          )}

          {result && !dialogue && (
            <div className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
              <div className="w-full max-w-md rounded-3xl border-2 border-[#38bdf8]/60 bg-[#081228] p-6 text-center shadow-2xl space-y-4">
                {result === 'victory' ? (
                  <>
                    <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
                    <h2 className="text-2xl font-black text-white">The Seam is closed</h2>
                    <p className="text-xs text-sky-200 leading-relaxed">
                      Halcyon’s lights are back on. The city is yours to roam: free the last trapped citizens, seal breaches, chase a better Skyring time and finish your upgrades.
                    </p>
                    <div className="text-lg font-black text-amber-300">SCORE: {Math.max(hud?.score ?? 0, save?.bestScore ?? 0).toLocaleString()}</div>
                    <div className="flex flex-col gap-2.5 pt-1">
                      <button type="button" onClick={() => { setResult(null); showDialogue('epilogue_tip'); }} className="w-full py-3 rounded-xl bg-gradient-to-r from-[#1B85DA] to-cyan-500 text-white font-black text-sm">CONTINUE EXPLORING (EPILOGUE)</button>
                      <button type="button" onClick={() => startSession('sandbox', false)} className="w-full py-2.5 rounded-xl bg-indigo-700/80 hover:bg-indigo-600 text-white font-bold text-xs">VEIL SIMULATOR SANDBOX</button>
                      <button type="button" onClick={() => { setResult(null); setScreen('title'); }} className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs">TITLE SCREEN</button>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="text-2xl font-black text-rose-400">EXE DOWNED</h2>
                    <p className="text-xs text-slate-300">Watch for the wind-up and dodge late. Your cape reflects shots, and Dr. Pike’s upgrades make a real difference.</p>
                    <div className="flex flex-col gap-2.5 pt-2">
                      <button type="button" onClick={() => { engineRef.current?.respawn(); setResult(null); }} className="w-full py-3 rounded-xl bg-[#1B85DA] hover:bg-sky-500 text-white font-black text-sm">Get back up</button>
                      <button type="button" onClick={() => { setResult(null); setScreen('title'); }} className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs">RETURN TO TITLE</button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {codexOpen && <CodexModal collectedLore={save?.collectedLore || []} onClose={() => setCodexOpen(false)} />}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          inGame={screen === 'playing'}
          saves={saves}
          onImportSave={(to, data) => { storeSave(to, data); writeSave(data, to); }}
          onResetSave={(to) => { clearSave(to); storeSave(to, null); audioManager.playSfx('ui_click'); }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
