import * as THREE from 'three';
import { screenBearing } from './NavGrid';

export interface AIActor {
  id: string;
  kind: string;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  facing: number;
  telegraph: number;
  attackCd: number;
  shielded: boolean;
  dead: boolean;
  remove: boolean;
  frozen: number;
  bound: number;
  stagger: number;
}

export interface ThreatAlert {
  id: string;
  kind: string;
  angleRad: number; // screen bearing (-PI..PI; 0 = ahead, positive = right, +-PI = behind)
  dist: number;
  urgency: number; // 0..1
  behind: boolean;
}

/**
 * AAA Token-Based Tactical Combat Director (inspired by Arkham / Spider-Man / Rockstar choreography).
 * Prevents awkward enemy dogpiling by issuing limited melee & ranged attack tokens,
 * assigning tactical flanking slots around EXE, maintaining soft crowd separation,
 * and surfacing off-screen threat telemetry for the HUD arc & Lan Hikari's operator AI.
 */
export class CombatDirector {
  private meleeTokens = new Map<string, number>();
  private rangedTokens = new Map<string, number>();
  private flankDir = new Map<string, number>();
  private maxMelee = 2;
  private maxRanged = 2;
  private maxHeavy = 1;
  private heavyToken: { id: string; t: number } | null = null;
  public activeThreat: ThreatAlert | null = null;
  public shieldedNearby = false;
  public staggeredBoss = false;

  update(dt: number, enemies: AIActor[], playerPos: THREE.Vector3, camForwardXZ: THREE.Vector3, difficulty: 'story' | 'standard' | 'antihero') {
    this.maxMelee = difficulty === 'story' ? 1 : difficulty === 'antihero' ? 3 : 2;
    this.maxRanged = difficulty === 'story' ? 1 : difficulty === 'antihero' ? 3 : 2;

    // Decay held tokens and prune dead/far enemies
    const alive = new Set<string>();
    let shielded = false;
    let stagBoss = false;
    for (const e of enemies) {
      if (e.dead || e.remove) continue;
      alive.add(e.id);
      const d = Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z);
      if (e.shielded && d < 24) shielded = true;
      if (e.kind.endsWith('_boss') && e.stagger > 0 && d < 40) stagBoss = true;
      if (!this.flankDir.has(e.id)) this.flankDir.set(e.id, (this.flankDir.size % 2 === 0 ? 1 : -1));
    }
    this.shieldedNearby = shielded;
    this.staggeredBoss = stagBoss;

    for (const [id, ttl] of this.meleeTokens) {
      const next = ttl - dt;
      if (!alive.has(id) || next <= 0) this.meleeTokens.delete(id);
      else this.meleeTokens.set(id, next);
    }
    for (const [id, ttl] of this.rangedTokens) {
      const next = ttl - dt;
      if (!alive.has(id) || next <= 0) this.rangedTokens.delete(id);
      else this.rangedTokens.set(id, next);
    }
    if (this.heavyToken) {
      this.heavyToken.t -= dt;
      if (!alive.has(this.heavyToken.id) || this.heavyToken.t <= 0) this.heavyToken = null;
    }

    // Track highest-urgency active windup for directional threat arc & Lan callouts
    let best: ThreatAlert | null = null;
    for (const e of enemies) {
      if (e.dead || e.remove || e.telegraph <= 0) continue;
      const dx = e.pos.x - playerPos.x;
      const dz = e.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 34) continue;
      const rel = screenBearing(dx, dz, camForwardXZ.x, camForwardXZ.z);
      const behind = Math.abs(rel) > 1.75;
      const urgency = Math.min(1, (1 - Math.min(1, e.telegraph / 1.0)) * 0.7 + (behind ? 0.35 : 0.1));
      if (!best || urgency > best.urgency) {
        best = { id: e.id, kind: e.kind, angleRad: rel, dist, urgency, behind };
      }
    }
    this.activeThreat = best;
  }

  requestMelee(id: string): boolean {
    if (this.meleeTokens.has(id)) return true;
    if (this.meleeTokens.size >= this.maxMelee) return false;
    this.meleeTokens.set(id, 2.2);
    return true;
  }

  requestRanged(id: string): boolean {
    if (this.rangedTokens.has(id)) return true;
    if (this.rangedTokens.size >= this.maxRanged) return false;
    this.rangedTokens.set(id, 2.4);
    return true;
  }

  requestHeavy(id: string): boolean {
    if (this.heavyToken?.id === id) return true;
    if (this.heavyToken && this.maxHeavy <= 1) return false;
    this.heavyToken = { id, t: 3.1 };
    return true;
  }

  release(id: string) {
    this.meleeTokens.delete(id);
    this.rangedTokens.delete(id);
    if (this.heavyToken?.id === id) this.heavyToken = null;
  }

  /** Computes tactical flanking strafe sign (+1 / -1) so enemies orbit cleanly rather than stacking. */
  getOrbitSign(id: string): number {
    return this.flankDir.get(id) ?? 1;
  }

  /** Soft separation impulse keeping nearby Riftborn readable and unclipped in combat. */
  separation(e: AIActor, enemies: AIActor[], minDist = 2.4): THREE.Vector3 {
    const out = new THREE.Vector3();
    for (const o of enemies) {
      if (o === e || o.dead || o.remove) continue;
      const dx = e.pos.x - o.pos.x;
      const dz = e.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01 && d < minDist) {
        const push = (minDist - d) / minDist;
        out.x += (dx / d) * push;
        out.z += (dz / d) * push;
      }
    }
    return out;
  }

  /** Preferred combat spacing radius when holding tactical perimeter without an attack token. */
  perimeterRadius(kind: string): number {
    if (kind === 'sentinel' || kind === 'wisp') return 14;
    if (kind === 'warden') return 6.8;
    if (kind === 'brute') return 7.4;
    return 5.6;
  }
}
