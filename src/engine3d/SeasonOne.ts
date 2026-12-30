/**
 * Runs the nine Season 1 missions inside the live world. State lives in `campaign.season1`, so it saves with
 * everything else. Nothing here depends on the real date or a network connection.
 */
import * as THREE from 'three';
import { ZX_ABILITY } from '../data/modelzx';
import { MEDALLIONS, MissionDef, MissionTarget, SEASON1_MISSIONS } from '../data/season1';
import type { MapMarker, QuestEntry, SeasonOneState } from '../types/game';
import { Character, makeCharacter } from './Characters';

export interface SeasonHooks {
  pos(): THREE.Vector3;
  free(x: number, z: number): [number, number];
  spawnRiftborn(x: number, z: number, count: number): string[];
  isAlive(id: string): boolean;
  spawnZX(kind: 'duel' | 'boss'): void;
  playPower(id: string, at: THREE.Vector3, target: THREE.Vector3): void;
  dialogue(id: string): void;
  toast(msg: string): void;
  shards(n: number, at: THREE.Vector3): void;
  music(id: string): void;
  sfx(id: string): void;
  fireworks(count: number): void;
  save(): void;
}

const COUNTDOWN = 45;
const DEFEND_WAVES = [3, 4];
const TALKERS: Record<string, number> = { ask_marisol: 0, ask_theo: 1, ask_brandt: 2 };

export class SeasonOne {
  private root = new THREE.Group();
  private beacons = new THREE.Group();
  private medallions = new Map<string, THREE.Mesh>();
  private nodes = new Map<string, THREE.Object3D>();
  private people: Array<{ id: string; c: Character }> = [];
  private zx: Character;
  private entered = -1;
  private active = false;
  /** A breather after the main story ends, so its closing scenes play first */
  private wait: number;
  private arrived = false;
  private bossUp = false;
  private bossDelay = 0;
  private guards = new Map<string, string[]>();
  private wave = 0;
  private waveIds: string[] = [];
  private clock = 0;
  private lastTick = 99;
  private demoT = 1.5;
  private demoI = 0;
  private fireworkT = 3;

  constructor(scene: THREE.Scene, private hooks: SeasonHooks, private state: SeasonOneState, resumed: boolean) {
    this.wait = resumed ? 0.6 : 4;
    scene.add(this.root);
    this.root.add(this.beacons);
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xa86e00, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.3 });
    const coin = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18).rotateX(Math.PI / 2);
    for (const m of MEDALLIONS) {
      const mesh = new THREE.Mesh(coin, gold);
      const [x, z] = hooks.free(m.x, m.z);
      mesh.position.set(x, 1.2, z);
      mesh.visible = !state.medallions.includes(m.id);
      this.root.add(mesh);
      this.medallions.set(m.id, mesh);
    }
    for (const def of SEASON1_MISSIONS) for (const t of def.targets) [t.x, t.z] = hooks.free(t.x, t.z);
    this.zx = makeCharacter('zx_boss');
    this.zx.group.visible = false;
    this.root.add(this.zx.group);
  }

  get mission(): MissionDef | null { return this.active ? SEASON1_MISSIONS[this.state.mission] ?? null : null; }
  get inFight() { return this.bossUp || (this.mission?.kind === 'defend' && this.arrived) || (this.mission?.kind === 'countdown' && this.arrived); }
  get wantsNight() { return !!this.mission?.night; }
  set visible(v: boolean) { this.root.visible = v; }

  private left(def: MissionDef) { return def.targets.filter((t) => !this.state.visited.includes(t.id)); }

  // ---------- Mission flow ----------
  private enter() {
    this.entered = this.state.mission;
    this.arrived = this.bossUp = false;
    this.bossDelay = 0;
    this.guards.clear();
    this.waveIds = [];
    this.wave = 0;
    this.demoT = 1.5;
    this.demoI = 0;
    this.nodes.forEach((n) => this.root.remove(n));
    this.nodes.clear();
    this.people.forEach((p) => this.root.remove(p.c.group));
    this.people = [];
    const def = this.mission;
    this.zx.group.visible = !!def?.zx;
    this.refreshBeacons();
    if (!def) return;
    if (def.zx) {
      const [x, z] = this.hooks.free(def.zx.x, def.zx.z);
      this.zx.group.position.set(x, 0, z);
    }
    for (const t of this.left(def)) {
      if (def.kind === 'anomaly') {
        const n = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 0), new THREE.MeshStandardMaterial({ color: 0x8b3dff, emissive: 0x5a1fb8, emissiveIntensity: 1.4, flatShading: true }));
        n.position.set(t.x, 1.6, t.z);
        this.addNode(t.id, n);
      } else if (def.kind === 'talk' && t.id in TALKERS) {
        const c = makeCharacter('citizen', TALKERS[t.id]);
        c.group.position.set(t.x, 0, t.z);
        this.root.add(c.group);
        this.people.push({ id: t.id, c });
      } else if (def.kind === 'talk') {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1, 10), new THREE.MeshStandardMaterial({ color: 0x26355f, metalness: 0.5, roughness: 0.4 }));
        base.position.y = 0.5;
        const holo = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, wireframe: true }));
        holo.position.y = 1.7;
        g.add(base, holo);
        g.position.set(t.x, 0, t.z);
        this.addNode(t.id, g);
      }
    }
    this.hooks.dialogue(def.intro);
  }
  private addNode(id: string, o: THREE.Object3D) { this.root.add(o); this.nodes.set(id, o); }

  private refreshBeacons() {
    for (const c of [...this.beacons.children]) { this.beacons.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    const def = this.mission;
    if (!def) return;
    const color = def.kind === 'boss' || def.kind === 'duel' ? 0xff3b5c : 0xffc84a;
    for (const t of this.left(def)) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.1, 30, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(t.x, 15, t.z);
      this.beacons.add(m);
    }
  }

  private finishTarget(def: MissionDef, t: MissionTarget) {
    if (!this.state.visited.includes(t.id)) this.state.visited.push(t.id);
    const node = this.nodes.get(t.id);
    if (node) { this.root.remove(node); this.nodes.delete(t.id); }
    this.hooks.sfx('pickup');
    this.refreshBeacons();
    if (this.left(def).length === 0) this.complete(def);
    else this.hooks.save();
  }

  private complete(def: MissionDef) {
    this.state.mission++;
    this.hooks.dialogue(def.done);
    this.hooks.shards(def.shards, this.hooks.pos().clone().add(new THREE.Vector3(0, 2.4, 0)));
    this.hooks.sfx('victory');
    this.hooks.toast(`${def.title.split(' — ')[0].toUpperCase()} COMPLETE`);
    this.hooks.fireworks(3);
    if (this.state.mission >= SEASON1_MISSIONS.length) this.hooks.music('season1');
    this.hooks.save();
  }

  /** Called when EXE gets back up. Fights restart cleanly instead of leaving the mission half-done. */
  onRespawn() {
    this.guards.clear();
    this.waveIds = [];
    this.wave = 0;
    this.bossUp = false;
    this.bossDelay = 1.5;
    if (this.mission?.kind === 'defend' || this.mission?.kind === 'countdown') this.arrived = false;
  }

  onZXBeaten() {
    const def = this.mission;
    this.bossUp = false;
    if (!def || (def.kind !== 'duel' && def.kind !== 'boss')) return;
    if (def.kind === 'boss') this.state.zxDefeated = true;
    this.finishTarget(def, def.targets[0]);
  }

  private nearest(def: MissionDef): MissionTarget | null {
    const p = this.hooks.pos();
    let best: MissionTarget | null = null;
    let bd = Infinity;
    for (const t of this.left(def)) {
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      if (d < t.r && d < bd && p.y < 6) { bd = d; best = t; }
    }
    return best;
  }

  prompt(): string | null {
    const def = this.mission;
    if (!def || this.entered !== this.state.mission || !['talk', 'scene', 'anomaly'].includes(def.kind)) return null;
    const t = this.nearest(def);
    return t && !this.guards.has(t.id) ? t.label : null;
  }

  /** Returns true if the season used this button press. */
  interact(): boolean {
    const def = this.mission;
    if (!def || !this.prompt()) return false;
    const t = this.nearest(def)!;
    const at = new THREE.Vector3(t.x, 0, t.z);
    if (def.kind === 'anomaly') {
      this.guards.set(t.id, this.hooks.spawnRiftborn(t.x, t.z, 2 + (def.targets.length - this.left(def).length)));
      this.hooks.sfx('breach_open');
      this.hooks.toast('RIFTBORN INCOMING. CLEAR THEM OUT');
      return true;
    }
    t.demos?.forEach((id) => this.hooks.playPower(id, at, this.hooks.pos()));
    if (t.dialogue) this.hooks.dialogue(t.dialogue);
    this.finishTarget(def, t);
    return true;
  }

  // ---------- Per frame ----------
  update(dt: number, time: number, active: boolean, night: number) {
    this.collectMedallions(dt, time);
    if (!active) return;
    if (this.wait > 0) { this.wait -= dt; return; }
    this.active = true;
    if (this.entered !== this.state.mission) this.enter();
    this.fireworkT -= dt;
    if (this.fireworkT <= 0 && night > 0.35) { this.fireworkT = 3 + Math.random() * 4; this.hooks.fireworks(1); }
    const def = this.mission;
    if (!def) return;

    this.nodes.forEach((n) => { n.rotation.y += dt; });
    const p = this.hooks.pos();
    this.people.forEach(({ c }) => {
      const d = Math.hypot(p.x - c.group.position.x, p.z - c.group.position.z);
      if (d < 9) c.group.rotation.y = Math.atan2(p.x - c.group.position.x, p.z - c.group.position.z);
      c.animate({ time, dt, move: 0, tell: 0, strike: 0, talking: d < 6 });
    });
    if (def.zx) this.updateActor(def, dt, time);

    if (def.kind === 'visit') {
      const t = this.nearest(def);
      if (t) { this.hooks.toast(t.label.toUpperCase()); this.hooks.fireworks(2); this.finishTarget(def, t); }
    } else if (def.kind === 'anomaly') {
      for (const [id, ids] of this.guards) {
        if (ids.some((e) => this.hooks.isAlive(e))) continue;
        this.guards.delete(id);
        const t = def.targets.find((x) => x.id === id)!;
        this.hooks.toast('SIGNAL DISRUPTED');
        this.finishTarget(def, t);
        return;
      }
    } else if (def.kind === 'duel' || def.kind === 'boss') this.updateFight(def, dt);
    else if (def.kind === 'defend') this.updateDefend(def);
    else if (def.kind === 'countdown') this.updateCountdown(def, dt);
  }

  private updateActor(def: MissionDef, dt: number, time: number) {
    const g = this.zx.group;
    const p = this.hooks.pos();
    const d = Math.hypot(p.x - g.position.x, p.z - g.position.z);
    g.position.y = 0.9 + Math.sin(time * 1.4) * 0.15; // he always hovers a little above everyone else
    g.rotation.y = Math.atan2(p.x - g.position.x, p.z - g.position.z);
    this.demoT -= dt;
    this.zx.animate({ time, dt, move: 0, tell: this.demoT < 0.5 && d < 45 ? 1 : 0, strike: this.demoT > 3.3 ? 1 : 0, talking: d < 10 });
    if (this.demoT <= 0 && d < 45) {
      this.demoT = 3.8;
      const id = def.zx!.demos[this.demoI++ % def.zx!.demos.length];
      const target = g.position.clone().setY(0).lerp(p.clone().setY(0), Math.min(1, 4 / Math.max(d, 0.1)));
      this.hooks.playPower(id, g.position, target);
      this.hooks.toast(`MODEL ZX: ${ZX_ABILITY[id].name.toUpperCase()}`);
    }
  }

  private updateFight(def: MissionDef, dt: number) {
    if (this.bossUp) return;
    this.bossDelay -= dt;
    if (!this.nearest(def) || this.bossDelay > 0) return;
    if (!this.arrived) { this.arrived = true; this.bossDelay = 0.4; this.hooks.dialogue(def.arrive!); return; }
    this.bossUp = true;
    this.hooks.spawnZX(def.kind as 'duel' | 'boss');
  }

  private updateDefend(def: MissionDef) {
    const t = def.targets[0];
    if (!this.arrived) {
      if (!this.nearest(def)) return;
      this.arrived = true;
      this.wave = 0;
      this.hooks.dialogue(def.arrive!);
      this.hooks.music('siege');
    }
    if (this.waveIds.some((id) => this.hooks.isAlive(id))) return;
    if (this.wave < DEFEND_WAVES.length) {
      this.waveIds = this.hooks.spawnRiftborn(t.x, t.z, DEFEND_WAVES[this.wave]);
      this.wave++;
      this.hooks.toast(`WAVE ${this.wave} OF ${DEFEND_WAVES.length}`);
    } else {
      this.hooks.music('explore');
      this.finishTarget(def, t);
    }
  }

  private updateCountdown(def: MissionDef, dt: number) {
    const t = def.targets[0];
    if (!this.arrived) {
      if (!this.nearest(def)) return;
      this.arrived = true;
      this.clock = COUNTDOWN;
      this.lastTick = 99;
      this.hooks.dialogue(def.arrive!);
      this.hooks.music('season1');
    }
    const before = this.clock;
    this.clock -= dt;
    if (before > 34 && this.clock <= 34) { this.hooks.spawnRiftborn(t.x, t.z, 3); this.hooks.toast('RIFTBORN IN THE CROWD! KEEP THE PARTY GOING'); }
    if (Math.floor(before / 6) !== Math.floor(this.clock / 6)) this.hooks.fireworks(1);
    const s = Math.ceil(this.clock);
    if (s <= 10 && s > 0 && s !== this.lastTick) { this.lastTick = s; this.hooks.toast(`${s}`); this.hooks.sfx('lan_ping'); }
    if (this.clock <= 0) {
      this.state.countdownDone = true;
      this.hooks.fireworks(10);
      this.hooks.dialogue('s1_midnight');
      this.finishTarget(def, t);
    }
  }

  private collectMedallions(dt: number, time: number) {
    const p = this.hooks.pos();
    this.medallions.forEach((m, id) => {
      if (!m.visible) return;
      m.rotation.y += dt * 1.6;
      m.position.y = 1.2 + Math.sin(time * 2 + m.position.x) * 0.15;
      if (Math.hypot(p.x - m.position.x, p.y + 1 - m.position.y, p.z - m.position.z) > 2.1) return;
      m.visible = false;
      this.state.medallions.push(id);
      const n = this.state.medallions.length;
      this.hooks.shards(n === MEDALLIONS.length ? 340 : 40, m.position.clone());
      this.hooks.sfx('pickup');
      this.hooks.toast(n === MEDALLIONS.length ? 'ALL 12 MEDALLIONS! LAN’S GOLD HEADBAND UNLOCKED' : `COUNTDOWN MEDALLION ${n}/${MEDALLIONS.length}`);
      if (n === 1) this.hooks.dialogue('s1_medallion');
      this.hooks.save();
    });
  }

  get allMedallions() { return this.state.medallions.length >= MEDALLIONS.length; }

  // ---------- HUD ----------
  objective(): string | null {
    const def = this.mission;
    if (!def) return null;
    if (this.guards.size) return 'Defeat the Riftborn around the signal';
    if (this.bossUp) return 'Defeat Model ZX. He heals if you give him room';
    if (def.kind === 'defend' && this.arrived) return `Hold the market (wave ${this.wave} of ${DEFEND_WAVES.length})`;
    if (def.kind === 'countdown' && this.arrived) return `Midnight in ${Math.max(0, Math.ceil(this.clock))} seconds`;
    const total = def.targets.length;
    return total > 1 ? `${def.objective} (${total - this.left(def).length}/${total})` : def.objective;
  }
  objectivePos(): THREE.Vector3 | null {
    const def = this.mission;
    if (!def) return null;
    const p = this.hooks.pos();
    const t = this.left(def).sort((a, b) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(p.x - b.x, p.z - b.z))[0];
    return t ? new THREE.Vector3(t.x, 0, t.z) : null;
  }
  markers(): MapMarker[] {
    const out: MapMarker[] = [];
    const def = this.mission;
    if (def) for (const t of this.left(def)) out.push({ x: t.x, z: t.z, kind: 'objective', label: t.label });
    if (def?.zx) out.push({ x: this.zx.group.position.x, z: this.zx.group.position.z, kind: 'npc', label: 'Model ZX' });
    const p = this.hooks.pos();
    this.medallions.forEach((m) => { if (m.visible && Math.hypot(p.x - m.position.x, p.z - m.position.z) < 50) out.push({ x: m.position.x, z: m.position.z, kind: 'lore' }); });
    return out;
  }
  quests(): QuestEntry[] {
    const q: QuestEntry[] = [];
    if (this.active && !this.mission) q.push({ title: 'Season 1 — New Year, First Steps', detail: 'Complete. Model ZX escaped, and Halcyon is watching the sky.', done: true });
    q.push({ title: 'Countdown Medallions', detail: `Hidden around the city (${this.state.medallions.length}/${MEDALLIONS.length})`, done: this.allMedallions });
    return q;
  }
}
