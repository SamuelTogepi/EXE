import * as THREE from 'three';
import { ThreatAlert } from './CombatDirector';

export interface LanUpdateInput {
  dt: number;
  time: number;
  pos: THREE.Vector3;
  playerPos: THREE.Vector3;
  playerFacing: number;
  playerFloorY: number;
  playerGrounded: boolean;
  inDanger: boolean;
  threat: ThreatAlert | null;
  shieldedNearby: boolean;
  staggeredBoss: boolean;
  following: boolean;
  camForwardX: number;
  camForwardZ: number;
  isSolid: (p: THREE.Vector3) => boolean;
  groundAt: (x: number, z: number, refY: number) => number;
}

export interface LanUpdateOutput {
  nextPos: THREE.Vector3;
  nextYaw: number;
  moveNorm: number;
  callout: string | null;
  alert: boolean;
  syncPing: boolean;
}

const CALM_LINES = [
  'Twin Circuit’s southwest — PET lab stays open.',
  'I’m the powerless one. You’re the punchline.',
  'Hub would’ve loved Halcyon’s skyline.',
  'Need clues? Pulse Scan (E). I’ll track the blips.',
  'Harborlight noodles after this. Non-negotiable.',
  'You hear that? The Seam hums quieter when you’re close.',
];

/**
 * Smart Operator Sidekick AI for Lan Hikari.
 * He NEVER fights or deals damage — instead he navigates obstacles intelligently,
 * flanks behind EXE, evades incoming threats, calls out enemy wind-ups/shields/staggers,
 * and triggers periodic PET Sync telemetry pulses that highlight openings for his twin!
 */
export class LanAI {
  public line = 'On your six, EXE.';
  public alert = false;
  public syncCooldown = 14;
  private barkTimer = 4.5;
  private alertCooldown = 0;
  private shieldSaid = false;
  private staggerSaid = false;
  private yaw = Math.PI;
  private smoothY = 0;

  step(inp: LanUpdateInput): LanUpdateOutput {
    const { dt, time, pos, playerPos, playerFacing, following, isSolid, groundAt } = inp;
    this.barkTimer -= dt;
    this.alertCooldown = Math.max(0, this.alertCooldown - dt);
    this.syncCooldown = Math.max(0, this.syncCooldown - dt);

    // 1. Wingman positioning in camera space: beside EXE and slightly ahead, so he never blocks the view
    const desired = pos.clone();
    if (following) {
      const fx = inp.camForwardX;
      const fz = inp.camForwardZ;
      const side = inp.inDanger ? 4.4 : 2.8;
      const ahead = inp.inDanger ? 0.6 : 1.3;
      const place = (dir: 1 | -1) => desired.set(playerPos.x - fz * side * dir + fx * ahead, playerPos.y, playerPos.z + fx * side * dir + fz * ahead);
      place(1);
      // Wall on the right? Swap to the left shoulder
      if (isSolid(new THREE.Vector3(desired.x, playerPos.y + 0.85, desired.z))) place(-1);
      // Hemmed in on both sides (alley, doorway): wait just ahead instead of standing inside EXE
      if (isSolid(new THREE.Vector3(desired.x, playerPos.y + 0.85, desired.z))) desired.set(playerPos.x + fx * 2.4, playerPos.y, playerPos.z + fz * 2.4);
      if (isSolid(new THREE.Vector3(desired.x, playerPos.y + 0.85, desired.z))) desired.copy(playerPos);
    }

    // 3. Obstacle-Avoiding Steering
    const nextPos = pos.clone();
    const dx = desired.x - pos.x;
    const dz = desired.z - pos.z;
    const dist = Math.hypot(dx, dz);
    let moveNorm = 0;

    if (following && dist > 44) {
      nextPos.set(desired.x, inp.playerGrounded ? playerPos.y : groundAt(desired.x, desired.z, playerPos.y), desired.z);
      this.smoothY = nextPos.y;
    } else if (dist > 0.45) {
      const spd = dist > 10 ? 14.5 : dist > 4 ? 9.5 : 4.8;
      const stepDist = Math.min(dist, spd * dt);
      const baseAngle = Math.atan2(dx, dz);
      // Probe straight ahead, then +-45deg and +-85deg if blocked by a wall or fountain
      const probes = [0, 0.75, -0.75, 1.45, -1.45];
      let moved = false;
      for (const off of probes) {
        const a = baseAngle + off;
        const cand = new THREE.Vector3(pos.x + Math.sin(a) * stepDist, pos.y + 0.85, pos.z + Math.cos(a) * stepDist);
        if (!isSolid(cand)) {
          nextPos.x = cand.x;
          nextPos.z = cand.z;
          const deltaYaw = Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw));
          this.yaw += deltaYaw * Math.min(1, dt * 10);
          moved = true;
          break;
        }
      }
      moveNorm = moved ? Math.min(1, spd / 10) : 0;
    } else {
      // Idle: gently face the same direction or slightly toward EXE
      const lookYaw = inp.inDanger
        ? playerFacing
        : Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
      const deltaYaw = Math.atan2(Math.sin(lookYaw - this.yaw), Math.cos(lookYaw - this.yaw));
      this.yaw += deltaYaw * Math.min(1, dt * 4);
    }

    const floorY = groundAt(nextPos.x, nextPos.z, inp.playerGrounded && playerPos.y < 14 ? playerPos.y + 0.6 : pos.y + 1.2);
    this.smoothY += (Math.min(floorY, inp.playerGrounded && playerPos.y < 14 ? playerPos.y : floorY) - this.smoothY) * Math.min(1, dt * 8);
    nextPos.y = this.smoothY;

    // 4. Smart Tactical Operator Callouts & PET Sync Pulse
    let callout: string | null = null;
    let syncPing = false;
    this.alert = false;

    if (inp.staggeredBoss && !this.staggerSaid) {
      this.staggerSaid = true;
      this.line = 'STAGGERED! Lay into him right now!';
      callout = this.line;
      this.alert = true;
      this.alertCooldown = 4.0;
    } else if (!inp.staggeredBoss) {
      this.staggerSaid = false;
    }

    if (!callout && inp.threat && inp.threat.urgency > 0.62 && this.alertCooldown <= 0) {
      this.alertCooldown = 4.2;
      this.alert = true;
      if (inp.threat.behind) this.line = 'Behind you — DODGE now!';
      else if (inp.threat.kind === 'brute') this.line = 'Seismic slam — jump or clear out!';
      else if (inp.threat.kind === 'sentinel' || inp.threat.kind === 'wisp') this.line = 'Shot incoming — cape guard or slide!';
      else this.line = 'Watch the wind-up!';
      callout = this.line;
    }

    if (!callout && inp.shieldedNearby && !this.shieldSaid && this.alertCooldown <= 0) {
      this.shieldSaid = true;
      this.alertCooldown = 5.0;
      this.line = 'Warden shield! Break it with finisher or Volt!';
      callout = this.line;
    } else if (!inp.shieldedNearby) {
      this.shieldSaid = false;
    }

    // Periodic non-lethal PET Sync Intel Pulse during active fights
    if (inp.inDanger && this.syncCooldown <= 0 && !inp.threat) {
      this.syncCooldown = 22;
      syncPing = true;
      this.line = 'PET Sync! I locked their rhythm — free beam ready!';
      callout = this.line;
      this.alert = true;
    }

    if (!callout && this.barkTimer <= 0) {
      this.barkTimer = inp.inDanger ? 9.5 + Math.random() * 5 : 13 + Math.random() * 8;
      if (inp.inDanger) {
        const fightLines = ['Right on your six!', 'Stay sharp — I’m reading their grid!', 'Cape up if it gets heavy!'];
        this.line = fightLines[Math.floor(time) % fightLines.length];
      } else {
        this.line = CALM_LINES[Math.floor(time * 0.7) % CALM_LINES.length];
      }
    }

    return { nextPos, nextYaw: this.yaw, moveNorm, callout, alert: this.alert, syncPing };
  }
}
