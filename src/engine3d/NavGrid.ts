/**
 * Ground navigation for Riftborn: a coarse occupancy grid over the city plus a breadth-first
 * flow field toward the player. Pure logic (no rendering) so it can be tested in isolation.
 */
export interface NavRect { minX: number; maxX: number; minZ: number; maxZ: number; topY: number; bottomY?: number }

const UNSEEN = 0xffff;

export class NavGrid {
  readonly cell = 2;
  private readonly n: number;
  private readonly blocked: Uint8Array;
  private readonly dist: Uint16Array;
  private readonly queue: Int32Array;
  private visited = 0;
  private goal = -1;

  constructor(rects: NavRect[], private readonly half: number, agentRadius = 0.6) {
    this.n = Math.ceil((half * 2) / this.cell);
    this.blocked = new Uint8Array(this.n * this.n);
    this.dist = new Uint16Array(this.n * this.n).fill(UNSEEN);
    this.queue = new Int32Array(this.n * this.n);
    for (const r of rects) {
      // Only geometry that obstructs someone standing on the street
      if ((r.bottomY ?? 0) >= 1.5 || r.topY <= 0.8) continue;
      const x0 = this.col(r.minX - agentRadius);
      const x1 = this.col(r.maxX + agentRadius);
      const z0 = this.col(r.minZ - agentRadius);
      const z1 = this.col(r.maxZ + agentRadius);
      for (let j = z0; j <= z1; j++) {
        for (let i = x0; i <= x1; i++) {
          const cx = this.center(i);
          const cz = this.center(j);
          if (cx > r.minX - agentRadius && cx < r.maxX + agentRadius && cz > r.minZ - agentRadius && cz < r.maxZ + agentRadius) this.blocked[j * this.n + i] = 1;
        }
      }
    }
  }

  private col(v: number) { return Math.max(0, Math.min(this.n - 1, Math.floor((v + this.half) / this.cell))); }
  private center(i: number) { return -this.half + (i + 0.5) * this.cell; }

  isBlocked(x: number, z: number): boolean { return this.blocked[this.col(z) * this.n + this.col(x)] === 1; }

  /** Closest open point to (x, z), searching outward ring by ring. */
  nearestFree(x: number, z: number, maxRings = 20): [number, number] {
    if (!this.isBlocked(x, z)) return [x, z];
    const ci = this.col(x);
    const cj = this.col(z);
    for (let r = 1; r <= maxRings; r++) {
      let best: [number, number] | null = null;
      let bd = Infinity;
      for (let j = cj - r; j <= cj + r; j++) {
        for (let i = ci - r; i <= ci + r; i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
          if (i < 0 || j < 0 || i >= this.n || j >= this.n || this.blocked[j * this.n + i]) continue;
          const d = (this.center(i) - x) ** 2 + (this.center(j) - z) ** 2;
          if (d < bd) { bd = d; best = [this.center(i), this.center(j)]; }
        }
      }
      if (best) return best;
    }
    return [x, z];
  }

  /** Rebuilds the flow field when the goal moves to a new cell. Cost is bounded by `radius`. */
  setGoal(x: number, z: number, radius = 64): void {
    const [gx, gz] = this.nearestFree(x, z, 4);
    const gi = this.col(gx);
    const gj = this.col(gz);
    const goal = gj * this.n + gi;
    if (goal === this.goal) return;
    this.goal = goal;
    for (let k = 0; k < this.visited; k++) this.dist[this.queue[k]] = UNSEEN;
    const max = Math.ceil(radius / this.cell);
    let head = 0;
    let tail = 0;
    this.queue[tail++] = goal;
    this.dist[goal] = 0;
    while (head < tail) {
      const c = this.queue[head++];
      const i = c % this.n;
      const j = (c - i) / this.n;
      const d = this.dist[c] + 1;
      const push = (ni: number, nj: number) => {
        if (ni < 0 || nj < 0 || ni >= this.n || nj >= this.n) return;
        if (Math.abs(ni - gi) > max || Math.abs(nj - gj) > max) return;
        const k = nj * this.n + ni;
        if (this.blocked[k] || this.dist[k] !== UNSEEN) return;
        this.dist[k] = d;
        this.queue[tail++] = k;
      };
      push(i + 1, j);
      push(i - 1, j);
      push(i, j + 1);
      push(i, j - 1);
    }
    this.visited = tail;
  }

  /** Unit step from (x, z) toward the goal around obstacles, or null if the goal is unreachable. */
  direction(x: number, z: number): { x: number; z: number } | null {
    const i = this.col(x);
    const j = this.col(z);
    let best = this.dist[j * this.n + i];
    let bi = -1;
    let bj = -1;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= this.n || nj >= this.n) continue;
        // Never cut a building corner diagonally
        if (di && dj && (this.blocked[j * this.n + ni] || this.blocked[nj * this.n + i])) continue;
        const d = this.dist[nj * this.n + ni];
        if (d < best) { best = d; bi = ni; bj = nj; }
      }
    }
    if (bi < 0) return null;
    const dx = this.center(bi) - x;
    const dz = this.center(bj) - z;
    const len = Math.hypot(dx, dz) || 1;
    return { x: dx / len, z: dz / len };
  }

  /** True when nothing solid sits on the straight line between two ground points. */
  lineClear(x0: number, z0: number, x1: number, z1: number): boolean {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.ceil(len / (this.cell * 0.5));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (this.isBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
    }
    return true;
  }
}

/** Screen-space bearing of a threat: 0 = straight ahead, positive = to the player's right (CSS clockwise). */
export function screenBearing(dx: number, dz: number, camForwardX: number, camForwardZ: number): number {
  return Math.atan2(camForwardX * dz - camForwardZ * dx, camForwardX * dx + camForwardZ * dz);
}

/** Where to aim so a projectile of `speed` meets a moving target. `skill` 0 = aim at where they are now. */
export function leadOffset(distance: number, speed: number, vx: number, vz: number, skill: number): [number, number] {
  const t = Math.min(1.1, distance / Math.max(1, speed));
  return [vx * t * skill, vz * t * skill];
}
