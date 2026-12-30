/**
 * Model ZX's 30 established powers, and exactly where each one appears in v0.0.4.
 *   BATTLE  - he uses it against the player in the Mission 5 duel and/or the Mission 9 fight
 *   STORY   - shown with its own effect in a mission scene
 *   PASSIVE - always on
 */
export type ZXAbilityUse = 'BATTLE' | 'STORY' | 'PASSIVE';
export interface ZXAbility { number: number; id: string; name: string; use: ZXAbilityUse; where: string; counter: string; color: string }

const A = (number: number, id: string, name: string, use: ZXAbilityUse, where: string, counter: string, color: string): ZXAbility => ({ number, id: `zx_${id}`, name, use, where, counter, color });

export const MODEL_ZX_ABILITIES: ZXAbility[] = [
  A(1, 'strength', 'Superhuman Strength', 'BATTLE', 'Close-range blow that cracks the ground', 'Step out of the ring or guard', '#ff9a4d'),
  A(2, 'telekinesis', 'Telekinesis', 'BATTLE', 'Lifts rubble around himself, then throws it at you', 'Keep moving, or reflect it with the cape', '#b59ad6'),
  A(3, 'invulnerability', 'Invulnerability', 'PASSIVE', 'The highest stagger resistance of any boss', 'Heavy finishers and beams wear it down', '#ffffff'),
  A(4, 'hand_blasts', 'Hand Blasts', 'BATTLE', 'Fan of energy bolts from his palms', 'Cape guard reflects them', '#ff6b8d'),
  A(5, 'invisibility', 'Invisibility', 'BATTLE', 'Fades out, then reappears for an ambush', 'A ring marks where he will strike', '#a5f3fc'),
  A(6, 'teleportation', 'Teleportation', 'BATTLE', 'Changes position when you keep your distance', 'Listen for the chime', '#c084fc'),
  A(7, 'healing_factor', 'Healing Factor', 'BATTLE', 'Recovers health if left alone for five seconds', 'Keep up the pressure', '#4ade80'),
  A(8, 'healing_people', 'Healing People', 'STORY', 'Mission 2: heals an injured citizen in public', 'None needed', '#86efac'),
  A(9, 'underwater_breathing', 'Underwater Breathing', 'STORY', 'Mission 6: a recording from the harbour floor', 'None needed', '#7cd4ff'),
  A(10, 'psychic', 'Psychic Powers', 'BATTLE', 'Reads your movement and shoots where you are going', 'Change direction after the halo appears', '#f0abfc'),
  A(11, 'sonic_scream', 'Sonic Scream', 'BATTLE', 'Long cone of sound', 'Leave the marked lane', '#fde047'),
  A(12, 'skeletal_arm', 'Skeletal Arm Manipulation', 'BATTLE', 'A giant skeletal arm grabs, strikes or shields', 'Leave the cracking ground; beams break the shield', '#e9e6da'),
  A(13, 'ice_breath', 'Ice Breath', 'BATTLE', 'Freezing cone that grows ice spikes and slows you', 'Dodge sideways', '#bdf3ff'),
  A(14, 'electrokinesis', 'Electrokinesis', 'BATTLE', 'Electric burst around his body', 'Back away when he crackles', '#fff06b'),
  A(15, 'lightning', 'Lightning Control', 'BATTLE', 'Three strikes that follow your path', 'Do not stand still', '#fff7b0'),
  A(16, 'pyrokinesis', 'Pyrokinesis', 'BATTLE', 'Ring of fire that spreads across the ground', 'Jump it or dodge through', '#ff7a2b'),
  A(17, 'earth_manipulation', 'Earth Manipulation', 'BATTLE', 'A line of stone that erupts towards you', 'Step off the line', '#8b6f52'),
  A(18, 'flight', 'Flight', 'BATTLE', 'Hovers through every fight', 'He comes down to strike', '#aee6ff'),
  A(19, 'space_survival', 'Space Survival', 'STORY', 'Mission 6: a recording from orbit', 'None needed', '#3f7fd0'),
  A(20, 'force_fields', 'Force Fields', 'BATTLE', 'Mission 7 dome over the market; a frontal guard in battle', 'Heavy finishers and beams break it', '#7dd3fc'),
  A(21, 'portal_creation', 'Portal Creation', 'BATTLE', 'Opens over the city at midnight; fires through one in battle', 'Watch behind you', '#c4b5fd'),
  A(22, 'translation', 'Universal Translation', 'STORY', 'Mission 2: greets the crowd in every language at once', 'None needed', '#a7f3d0'),
  A(23, 'time_slowing', 'Time Slowing', 'BATTLE', 'Speeds up his own attacks for a few seconds', 'Play defensively until it ends', '#f5d0fe'),
  A(24, 'x_ray_vision', 'X-Ray Vision', 'STORY', 'Mission 3: finds a person trapped behind a wall', 'None needed', '#fb7185'),
  A(25, 'shockwave', 'Shockwave Projection', 'BATTLE', 'Clap that sends out a ground ring', 'Jump over the ring', '#ffe0bd'),
  A(26, 'vortex', 'Vortex Creation', 'BATTLE', 'Whirlwind that drags you in', 'Run against it or dodge', '#9be8f7'),
  A(27, 'animal_communication', 'Animal Communication', 'STORY', 'Mission 3: calls the city’s birds down to him', 'None needed', '#3b4260'),
  A(28, 'genius', 'Genius-Level Intellect', 'STORY', 'Mission 4: solves the Aethergrid fault in seconds', 'None needed', '#bfdbfe'),
  A(29, 'super_speed', 'Superhuman Speed', 'BATTLE', 'Straight-line rush', 'Leave the marked lane', '#d92f50'),
  A(30, 'super_hearing', 'Super Hearing', 'STORY', 'Mission 3: hears a call for help across the city', 'None needed', '#d1fae5'),
];

export const ZX_ABILITY = Object.fromEntries(MODEL_ZX_ABILITIES.map((a) => [a.id, a])) as Record<string, ZXAbility>;

export const MODEL_ZX_TAUNTS = {
  phase2: 'MODEL ZX: “Good. I was afraid you would make this look easy for me.”',
  phase3: 'MODEL ZX: “They were supposed to be cheering for ME!”',
  duelEnd: 'MODEL ZX: “Enough. I have seen what I needed to see.”',
  heal: 'MODEL ZX: “You give me time. I use it.”',
} as const;
