import { ActivePowerId, CampaignState, DialogueSequence } from '../types/game';

export const DEFAULT_SEASON_ONE = {
  mission: 0,
  visited: [] as string[],
  medallions: [] as string[],
  countdownDone: false,
  zxDefeated: false,
};

/**
 * CAMPAIGN — RECOMMENDED DESIGN (Astra-original story proposal, not user-locked canon).
 * The chapter chain teaches powers progressively, as required by Section 08 of the master prompt.
 */
export interface ChapterDef {
  stage: number;
  title: string;
  objective: string;
  unlocksOnComplete: ActivePowerId[];
}

/** Named stages, so engine logic never depends on raw numbers. */
export const S = { PLAZA: 0, KIRA: 1, POOLS: 2, BLACKOUT: 3, ECHO: 4, SIGILS: 5, CORVUS: 6, SIEGE: 7, CRYSTALS: 8, VEIL: 9, VEX: 10, EPILOGUE: 11 } as const;

export const CHAPTERS: ChapterDef[] = [
  { stage: S.PLAZA, title: 'Chapter 1 — Breach at Aether Plaza', objective: 'Clear the Riftborn out of Aether Plaza', unlocksOnComplete: ['pyrokinesis', 'arctic_breath'] },
  { stage: S.KIRA, title: 'Chapter 2 — Kira’s Signal', objective: 'Meet Kira Vance at the Sunken Relay (east)', unlocksOnComplete: [] },
  { stage: S.POOLS, title: 'Chapter 3 — The Sunken Relay', objective: 'Freeze the 3 plasma pools with Arctic Breath', unlocksOnComplete: ['energy_absorption', 'electricity'] },
  { stage: S.BLACKOUT, title: 'Chapter 4 — Blackout', objective: 'Restart the 3 dead pylons in Old Halcyon Rows with Volt', unlocksOnComplete: ['flight'] },
  { stage: S.ECHO, title: 'Chapter 5 — Catch the Echo', objective: 'Chase down the Riftborn courier', unlocksOnComplete: ['telekinesis'] },
  { stage: S.SIGILS, title: 'Chapter 6 — The Sigil Ward', objective: 'Break the 3 guarded Sigil Pillars', unlocksOnComplete: ['time_manipulation'] },
  { stage: S.CORVUS, title: 'Chapter 7 — The Iron Wing', objective: 'Face Corvus Vale on the Skyway Overpass', unlocksOnComplete: ['black_hole'] },
  { stage: S.SIEGE, title: 'Chapter 8 — Harborlight Under Siege', objective: 'Hold Harborlight Market', unlocksOnComplete: [] },
  { stage: S.CRYSTALS, title: 'Chapter 9 — Pike’s Anchor', objective: 'Bring Dr. Pike 5 Aetherium crystals', unlocksOnComplete: [] },
  { stage: S.VEIL, title: 'Chapter 10 — The Other Side', objective: 'Enter the Seam and find out what you are', unlocksOnComplete: ['cloning'] },
  { stage: S.VEX, title: 'Chapter 11 — Fracture Spire', objective: 'Stop Vex, the Pale Conductor', unlocksOnComplete: [] },
  { stage: S.EPILOGUE, title: 'Epilogue — Our Mess', objective: 'Free roam: rescue citizens, seal breaches, beat the Skyring Run', unlocksOnComplete: [] },
];
export const LAST_STAGE = CHAPTERS.length - 1;
/** Save files from the 8-chapter build map onto the matching new chapter. */
export const OLD_STAGE_MAP = [S.PLAZA, S.KIRA, S.POOLS, S.SIGILS, S.CORVUS, S.CRYSTALS, S.VEX, S.EPILOGUE];

export const BASE_UNLOCKS: ActivePowerId[] = ['energy_projection', 'cape_manipulation', 'shadow_teleport', 'chain_manipulation'];

export function unlockedForStage(stage: number, sandbox: boolean): ActivePowerId[] {
  if (sandbox) {
    return ['energy_projection', 'cape_manipulation', 'shadow_teleport', 'chain_manipulation', 'flight', 'pyrokinesis', 'arctic_breath', 'energy_absorption', 'time_manipulation', 'black_hole', 'electricity', 'telekinesis', 'cloning'];
  }
  const set = new Set<ActivePowerId>(BASE_UNLOCKS);
  for (const ch of CHAPTERS) {
    if (ch.stage < stage) ch.unlocksOnComplete.forEach((p) => set.add(p));
  }
  return Array.from(set);
}

export function createDefaultCampaign(): CampaignState {
  return {
    stage: 0,
    kills: 0,
    sigils: [],
    crystals: [],
    plasmaFrozen: [],
    lore: [],
    civilians: [],
    pylons: [],
    checkpoints: [],
    rivalDefeated: false,
    bossDefeated: false,
    breachesCleared: 0,
    ringBest: null,
    noodleBest: null,
    season1: { ...DEFAULT_SEASON_ONE, visited: [], medallions: [] },
    pos: null,
  };
}

// ---------------- UPGRADES (Halcyon Shards economy) ----------------
export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  perLevel: string;
  costs: number[]; // per level
  color: string;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'frame', name: 'Reinforced NetFrame', description: 'Hardens EXE’s armor lattice.', perLevel: '+20 Max HP', costs: [100, 220, 380], color: '#34d399' },
  { id: 'efficiency', name: 'Aether Efficiency', description: 'Tighter Aetherium channeling through the chest emblem.', perLevel: '−10% power Aetherium cost', costs: [120, 250, 420], color: '#38bdf8' },
  { id: 'force', name: 'Gauntlet Force', description: 'Superhuman Strength & Energy Projection output.', perLevel: '+12% damage dealt', costs: [120, 260, 440], color: '#f59e0b' },
  { id: 'cape', name: 'Living Cape Weave', description: 'The cape learns to anticipate threats.', perLevel: '+0.1s parry window, stronger guard', costs: [90, 200, 360], color: '#1B85DA' },
  { id: 'regen', name: 'Regeneration Surge', description: 'Faster out-of-combat Regeneration (#5).', perLevel: '−1s regen delay, +50% regen rate', costs: [80, 180, 320], color: '#5eead4' },
];

export const SHARD_REWARDS = {
  kill: 12,
  warden: 25,
  rival: 300,
  boss: 500,
  breach: 120,
  civilian: 60,
  lore: 40,
  ring: 150,
  sigil: 30,
};

// ---------------- DIALOGUE ----------------
const L = (speaker: DialogueSequence['lines'][number]['speaker'], name: string, text: string, expression?: DialogueSequence['lines'][number]['expression']) => ({ speaker, name, text, expression });

export const CAMPAIGN_DIALOGUE: Record<string, DialogueSequence> = {
  ch1_intro: {
    id: 'ch1_intro',
    lines: [
      L('kira', 'Kira Vance', 'EXE, the Aethergrid just spiked across all of Halcyon. Something is tearing holes in Aether Plaza.'),
      L('lan', 'Lan Hikari', 'And I’m already on comms. I can’t punch a Riftborn, but I can tell you when one’s winding up.'),
      L('exe', 'EXE', 'Already here. Purple goo-creatures, glowing eyes, terrible manners. Want me to say hi?', 'smirk'),
      L('pike', 'Dr. Orson Pike', 'Those are Riftborn! Seam residue given legs! Your Aetherium reads 88,888 — finite, my boy. We are NOT in Heaven.'),
      L('lan', 'Lan Hikari', 'He’s the punch. I’m the map. Twin Circuit’s southwest if we need a reset — that’s my lab.'),
      L('exe', 'EXE', 'Noted. Punch first, budget second. Clear the Plaza, then we find who’s pulling the strings.', 'fierce'),
      L('system', 'TIP', 'STRIKE (J) to punch, BLAST (K) to shoot, hold it for a beam. When a Riftborn winds up, DODGE (L) or guard with your CAPE (Shift). Lan follows you — tap his card (or press T) to have him wait. Hold JUMP against a wall to run up it.'),
    ],
  },
  ch1_clear: {
    id: 'ch1_clear',
    lines: [
      L('exe', 'EXE', 'Plaza’s clear. These things weren’t random — they were guarding the grid conduits.', 'neutral'),
      L('kira', 'Kira Vance', 'I traced the siphon to the Sunken Relay, east side. Meet me there — and don’t fly through any windows on the way.'),
      L('pike', 'Dr. Orson Pike', 'And I’ve unsealed Pyrokinesis and Arctic Breath in your NetFrame. Fire for burning, frost for freezing. Science!'),
      L('exe', 'EXE', 'Fire and ice. Very subtle, Doc.', 'smirk'),
    ],
  },
  kira_early: {
    id: 'kira_early',
    lines: [L('kira', 'Kira Vance', 'Plaza first, hero. I can’t trace a siphon while Riftborn are chewing through the conduits.')],
  },
  kira_meet: {
    id: 'kira_meet',
    lines: [
      L('kira', 'Kira Vance', 'Took your time. See those red pools? That’s raw Seam plasma leaking up through the Relay floor.'),
      L('exe', 'EXE', 'Looks like strawberry jam with a grudge.', 'smirk'),
      L('kira', 'Kira Vance', 'It’s feeding the siphon. Freeze all three with Arctic Breath and the flow chokes off. Then we see who comes running.'),
      L('exe', 'EXE', 'Three pools, one breath each. Easy.', 'neutral'),
    ],
  },
  kira_idle: {
    id: 'kira_idle',
    lines: [
      L('kira', 'Kira Vance', 'Halcyon’s civilians are getting caught in rift cocoons. Pulse Soul Perception (E / SCAN) and you’ll see them. Free them — please.'),
      L('exe', 'EXE', 'Already on it. I’m an anti-hero, not a monster.', 'neutral'),
    ],
  },
  relay_frozen: {
    id: 'relay_frozen',
    lines: [
      L('exe', 'EXE', 'Three pools on ice. Siphon’s choking.', 'smirk'),
      L('kira', 'Kira Vance', 'And it took Old Halcyon Rows down with it. The whole west side just went dark. Hospital, trams, everything.'),
      L('exe', 'EXE', '…That was me, wasn’t it.', 'hurt'),
      L('kira', 'Kira Vance', 'That was us. So we fix it. Three grid pylons need a jump-start.'),
      L('pike', 'Dr. Orson Pike', 'I’ve opened Volt and Energy Absorption in your frame! Bind Volt from your Power Wheel, zap a pylon, then stay close while it spins up. The noise WILL attract Riftborn. Sorry in advance!'),
    ],
  },
  pylon_first: {
    id: 'pylon_first',
    lines: [
      L('kira', 'Kira Vance', 'First block has lights again! People are cheering out of their windows.'),
      L('exe', 'EXE', 'Tell them to close the windows. More company coming.', 'fierce'),
    ],
  },
  blackout_done: {
    id: 'blackout_done',
    lines: [
      L('kira', 'Kira Vance', 'The Rows are back. An old man just told me a blue ghost fixed his toaster.'),
      L('exe', 'EXE', 'I’ve been called worse.', 'smirk'),
      L('pike', 'Dr. Orson Pike', 'With the west grid stable I can finally unlock Flight! Hold JUMP to climb, CAPE to come down. Try not to hit any hover-cars, they’re insured by lunatics.'),
      L('kira', 'Kira Vance', 'EXE, something small just left the grid room at speed. A courier. It’s carrying somebody’s orders.'),
      L('exe', 'EXE', 'Then let’s read his mail.', 'fierce'),
    ],
  },
  echo_caught: {
    id: 'echo_caught',
    lines: [
      L('exe', 'EXE', 'Got you, you slippery little eyeball. What’s this… sheet music?', 'smirk'),
      L('kira', 'Kira Vance', 'That’s not music, it’s a schedule. Three Sigil Pillars, one Spire, one “final chord”. Signed V.V.'),
      L('pike', 'Dr. Orson Pike', 'Varian Vex?! He designed the Aethergrid! He taught me everything I pretend to know!'),
      L('exe', 'EXE', 'Congratulations, your teacher’s a supervillain. Where are the pillars?', 'neutral'),
      L('pike', 'Dr. Orson Pike', 'Marked on your map. The courier’s lift core also gave me Telekinesis. Pick up a Riftborn. Throw it at another Riftborn. Physics!'),
    ],
  },

  sigils_done: {
    id: 'sigils_done',
    lines: [
      L('pike', 'Dr. Orson Pike', 'The wards are broken! Their resonance gave me just enough data to unlock Time Manipulation — Chrono Dilation!'),
      L('kira', 'Kira Vance', 'Bad news: a flyer just touched down on the Skyway Overpass. Armored, winged. He’s been watching you since the Plaza.'),
      L('exe', 'EXE', 'A fan? Great. I’ll sign something.', 'smirk'),
    ],
  },
  rival_intro: {
    id: 'rival_intro',
    lines: [
      L('corvus', 'Corvus Vale', 'So this is the blue phantom the news keeps talking about. Flashy cape. Sloppy footwork.'),
      L('exe', 'EXE', 'And you are…? Wait, let me guess — brooding guy with metal wings. Huge shock.', 'smirk'),
      L('corvus', 'Corvus Vale', 'Corvus Vale. I protected this city for eight years before you crawled out of nowhere. Let’s see if you’ve earned it.'),
      L('exe', 'EXE', 'You picked the wrong night to audition, bird boy.', 'fierce'),
    ],
  },
  rival_defeat: {
    id: 'rival_defeat',
    lines: [
      L('corvus', 'Corvus Vale', 'Tch… fine. You hit like a freight train. So it’s true.'),
      L('exe', 'EXE', 'What’s true?', 'neutral'),
      L('corvus', 'Corvus Vale', 'Twelve years ago the Seam cracked open under Halcyon. Varian Vex sealed it. Barely. The records say something walked out before it closed.'),
      L('corvus', 'Corvus Vale', 'Something blue. Wearing a cape.'),
      L('exe', 'EXE', '…You’re telling me I’m a leak.', 'hurt'),
      L('corvus', 'Corvus Vale', 'I’m telling you Vex thinks you’re the last open wound. He isn’t closing the Seam to rule this city. He’s closing it to erase you.'),
      L('exe', 'EXE', 'Well. That’s personal, then.', 'fierce'),
      L('kira', 'Kira Vance', 'EXE! Harborlight Market’s being overrun. There are families in there!'),
      L('corvus', 'Corvus Vale', 'Go. My wings are scrap, no thanks to you. Take my core. Your doctor will know what to do with it.'),
      L('pike', 'Dr. Orson Pike', 'It opens Black Hole Creation! Please use it responsibly. Please. I’m begging you.'),
    ],
  },
  siege_start: {
    id: 'siege_start',
    lines: [
      L('civilian', 'Noodle Stand Owner', 'It’s the cape guy! Everybody get behind the cape guy!'),
      L('exe', 'EXE', 'Behind me. Heads down. And somebody save me a bowl.', 'smirk'),
    ],
  },
  siege_boss: {
    id: 'siege_boss',
    lines: [
      L('kira', 'Kira Vance', 'Big one coming up the street. Vex’s score calls it the Percussionist.'),
      L('exe', 'EXE', 'Of course it’s got a name. Jump the shockwaves. Hit the drummer. Got it.', 'fierce'),
    ],
  },
  siege_done: {
    id: 'siege_done',
    lines: [
      L('civilian', 'Noodle Stand Owner', 'Free noodles for life! I mean it! Extra spicy!'),
      L('exe', 'EXE', 'You know what they told me tonight? That I’m the thing that broke this city.', 'hurt'),
      L('civilian', 'Noodle Stand Owner', 'Kid, I’ve been here twenty years. The things that break this city don’t stop to ask if everybody’s okay.'),
      L('exe', 'EXE', '…Extra spicy, huh.', 'smirk'),
      L('pike', 'Dr. Orson Pike', 'EXE! I can build an Anchor to get us past Vex’s barrier! I need five Aetherium crystals. Bring them to the Plaza!'),
    ],
  },

  pike_anchor: {
    id: 'pike_anchor',
    lines: [
      L('pike', 'Dr. Orson Pike', 'To get through Vex’s Spire barrier I’m building an Anchor! It needs five Aetherium crystals. Bring them here and I’ll do the rest!'),
      L('exe', 'EXE', 'Five shiny rocks. Should I also bring you a coffee?', 'smirk'),
      L('pike', 'Dr. Orson Pike', 'Black, three sugars! …Pulse Soul Perception if you can’t find them — they glow on the map.'),
    ],
  },
  pike_anchor_done: {
    id: 'pike_anchor_done',
    lines: [
      L('pike', 'Dr. Orson Pike', 'Anchor’s live! But the Spire barrier won’t open. It’s asking for… a command name. It’s locked to whatever came out of the Seam that night.'),
      L('exe', 'EXE', 'Meaning me.', 'neutral'),
      L('pike', 'Dr. Orson Pike', 'The answer’s on the other side. I can hold a door open, right here in the Plaza. I can’t tell you what’s behind it.'),
      L('kira', 'Kira Vance', 'You don’t have to do this alone.'),
      L('exe', 'EXE', 'Yeah, I do. Keep the noodles warm.', 'smirk'),
    ],
  },
  veil_enter: {
    id: 'veil_enter',
    lines: [
      L('exe', 'EXE', 'So this is the inside of the crack. Smells like a thunderstorm in a library.', 'neutral'),
      L('system', 'THE VEIL', 'Cross the islands and gather the four memory shards. If you fall, the Veil returns you to the last island you stood on.'),
    ],
  },
  mem_1: { id: 'mem_1', lines: [L('vex', 'Varian Vex, 12 years ago', 'It’s open. God, it’s open. Nine hundred thousand people asleep on top of it. Get me a terminal. Any terminal!')] },
  mem_2: { id: 'mem_2', lines: [L('vex', 'Varian Vex, 12 years ago', 'The seal won’t hold without a guide. Something has to go in and pull it shut from the inside. Something that won’t be afraid.')] },
  mem_3: {
    id: 'mem_3',
    lines: [
      L('vex', 'Varian Vex, 12 years ago', 'There’s no time to build a body for it. I’ll just… run it. Raw. Straight into the breach. If anyone’s listening in there: please.'),
      L('exe', 'EXE', 'Run it. He said run it.', 'hurt'),
    ],
  },
  mem_4: {
    id: 'mem_4',
    lines: [
      L('system', 'TERMINAL LOG', 'VVEX > run PROTECT.EXE'),
      L('exe', 'EXE', '…', 'hurt'),
      L('exe', 'EXE', 'I’m not the wound. I’m what he sent to close it.', 'neutral'),
      L('exe', 'EXE', 'He asked for help. The Seam gave me hands. And then he forgot he ever asked.', 'fierce'),
    ],
  },
  null_intro: {
    id: 'null_intro',
    lines: [
      L('null', 'NULL', 'You left a hole when you walked out. I grew in it.'),
      L('exe', 'EXE', 'Oh good. Me, but goth.', 'smirk'),
      L('null', 'NULL', 'Every command has an end. You are still running. I am what it looks like when you stop.'),
      L('exe', 'EXE', 'Then you’re going to be waiting a while.', 'fierce'),
    ],
  },
  null_defeat: {
    id: 'null_defeat',
    lines: [
      L('null', 'NULL', 'If you go back… he will still call you a mistake.'),
      L('exe', 'EXE', 'Maybe. I’m going anyway. That’s kind of the whole job.', 'neutral'),
      L('null', 'NULL', '…Then take the rest of me. You will need more than one of you.'),
      L('system', 'POWER UNLOCKED', 'Cloning. Two echoes of EXE fight beside you.'),
      L('pike', 'Dr. Orson Pike', 'You’re back! The barrier just dropped! What was the command name?'),
      L('exe', 'EXE', 'Mine.', 'fierce'),
    ],
  },

  pike_idle: {
    id: 'pike_idle',
    lines: [
      L('pike', 'Dr. Orson Pike', 'Ah, EXE! Bring me Halcyon Shards from Riftborn, breaches and rescues and I’ll tune your NetFrame. Let’s see the upgrade bench!'),
    ],
  },
  vex_intro: {
    id: 'vex_intro',
    lines: [
      L('vex', 'Vex, the Pale Conductor', 'Twelve years I have kept this wound stitched. Twelve years of noise above it. And then you. The one note I could never silence.'),
      L('exe', 'EXE', 'PROTECT dot E-X-E. Ring any bells, Varian?', 'neutral'),
      L('vex', 'Vex, the Pale Conductor', '…Where did you hear that.'),
      L('exe', 'EXE', 'You typed it. The night it opened. You begged for help, and help showed up, and you’ve been trying to kill it ever since.', 'fierce'),
      L('vex', 'Vex, the Pale Conductor', 'No. No, the program failed. I listened for hours. Nothing answered! If you are real then everything I have done…'),
      L('vex', 'Vex, the Pale Conductor', '…must be finished. From the top!'),
      L('system', 'TIP', 'Guard reflects his notes. Jump his shockwaves. Keep walking ahead of the beams. SCAN during a rift-blink to stagger him. Fill the gold bar to open him up.'),
    ],
  },

  vex_victory: {
    id: 'vex_victory',
    lines: [
      L('vex', 'Vex, the Pale Conductor', 'You… you pulled it shut. That night. From the inside. It was never me.'),
      L('exe', 'EXE', 'It was both of us. You called. I came.', 'neutral'),
      L('vex', 'Vex, the Pale Conductor', 'I called you a mistake.'),
      L('exe', 'EXE', 'Yeah. You also dropped a building on me. We’re going to talk about that. But not tonight.', 'smirk'),
      L('kira', 'Kira Vance', 'Spire’s down. Grid’s green in every district. EXE… you did it.'),
      L('corvus', 'Corvus Vale', 'Not bad, phantom. The city’s big enough for two of us. Barely.'),
      L('pike', 'Dr. Orson Pike', 'There are still stragglers, and people in cocoons, and one VERY insistent noodle vendor.'),
      L('exe', 'EXE', 'Messy city. Our mess. Let’s clean it up.', 'smirk'),
    ],
  },

  gus_talk: {
    id: 'gus_talk',
    lines: [
      L('gus', 'Gus the Pigeon', 'Coo. You’re the blue one. The one who talks to animals. Number twenty-four, right? Coo.'),
      L('exe', 'EXE', 'Animal Communication, yeah. Didn’t think I’d use it on a pigeon with an attitude.', 'smirk'),
      L('gus', 'Gus the Pigeon', 'Folks are stuck in purple bubbles all over town. You can only see ’em with the soul-sight thing. Also: bread. Coo.'),
    ],
  },
  ring_intro: {
    id: 'ring_intro',
    lines: [
      L('pike', 'Dr. Orson Pike', 'The Skyring Run! Fly through all eight Aether rings in order before time runs out. For SCIENCE and Halcyon Shards!'),
    ],
  },
  noodle_start: {
    id: 'noodle_start',
    lines: [
      L('civilian', 'Marisol, noodle stand', 'Three bowls, three rooftops. The lift’s been dead since the breach and my customers are very, very hungry.'),
      L('exe', 'EXE', 'I close holes in reality for a living.', 'neutral'),
      L('civilian', 'Marisol, noodle stand', 'Then stairs won’t scare you. Hold JUMP and run up the wall. Go, go, it’s getting cold!'),
    ],
  },
  ring_locked: {
    id: 'ring_locked',
    lines: [L('pike', 'Dr. Orson Pike', 'The Skyring Run needs Flight, my boy! Come back once the Rows have power.')],
  },
  epilogue_tip: {
    id: 'epilogue_tip',
    lines: [L('system', 'EPILOGUE', 'Halcyon City is yours to explore. Rescue the remaining civilians, close Rift Breaches, beat your Ring Run time, and spend Shards on upgrades with Dr. Pike.')],
  },
  lan_follow: {
    id: 'lan_follow',
    lines: [
      L('lan', 'Lan Hikari', 'Okay, I’m on your six. I can’t throw a punch — never could, not even when you were Hub.'),
      L('exe', 'EXE', 'You remember that?', 'hurt'),
      L('lan', 'Lan Hikari', 'Pieces. Twin brother. Same face, different job. You got the powers. I got the PET and the bad jokes.'),
      L('exe', 'EXE', 'Stay close. If something looks at you funny, I delete it.', 'fierce'),
    ],
  },
  lan_stay: {
    id: 'lan_stay',
    lines: [
      L('lan', 'Lan Hikari', 'I’ll hold here. You go be the superhero. Radio if you need a read on a wind-up.'),
      L('exe', 'EXE', 'Don’t wander. Halcyon’s rude today.', 'smirk'),
    ],
  },
  lan_twin: {
    id: 'lan_twin',
    lines: [
      L('lan', 'Lan Hikari', 'Welcome to Twin Circuit. Left ring’s you. Right ring’s me. The PET in the middle still thinks your name is Hub.'),
      L('exe', 'EXE', 'Hub Hikari. Past life, twin brother, operator… pick one.', 'neutral'),
      L('lan', 'Lan Hikari', 'All of them, probably. I’m the powerless one. That’s not a complaint. Someone has to yell “behind you.”'),
      L('pike', 'Dr. Orson Pike', 'Fascinating! A linked operator-Navi pair across a Seam reincarnation! I need a paper! And a sandwich!'),
    ],
  },
  sandbox_intro: {
    id: 'sandbox_intro',
    lines: [
      L('pike', 'Dr. Orson Pike', 'Welcome to the Veil Simulator — a full copy of Halcyon City with every power unlocked and Riftborn that respawn!'),
      L('lan', 'Lan Hikari', 'I’m coming too. Powerless, remember. I’ll still yell if something’s behind you.'),
      L('exe', 'EXE', 'And a Heaven Condition switch at the top. Infinite Aetherium. Let’s break some physics.', 'smirk'),
    ],
  },
};

/** Twelve trapped citizens, each with a name and their own thank-you. Order matches civ_0 … civ_11 in the world. */
export const CITIZENS: Array<[name: string, line: string]> = [
  ['Ines, coffee cart', 'My coffee cart started brewing tea backwards. Then the bubble ate me. Thanks, cape guy!'],
  ['Theo, busker', 'I filmed you punching a Riftborn into orbit. Fifty thousand views. You’re welcome.'],
  ['Dain, night-shift medic', 'Is this… is this real? I was in that thing for two days. Tell Kira the night-shift crew is okay.'],
  ['Sana, architect', 'My kid’s gonna lose it. EXE saved her mom. Can I get a selfie? No? Totally fair.'],
  ['Wren, librarian', 'The Seam whispers in there, you know. It said your name. Like it missed you.'],
  ['Marisol, noodle stand', 'I run the noodle stand on Harborlight. Free bowl for life. Even the spicy one.'],
  ['Pallavi, florist', 'The pigeons organised a watch rota while I was stuck. Gus runs a tight ship. Coo.'],
  ['Mr. Brandt, teacher', 'I was grading exams in there. Gave the Seam a C-minus for penmanship.'],
  ['June, student', 'I could hear your friend on the radio the whole time. He never stopped talking. It really helped.'],
  ['Kofi, courier', 'Saw the whole fight through the goo. Ten out of ten. Would get cocooned again. …Kidding! Please no.'],
  ['Okafor, tram driver', 'My tram’s still running its route with nobody aboard. Halcyon’s finest ghost service.'],
  ['Lucía, dance teacher', 'You fight like my grandma dances: fast, loud, and impossible to look away from.'],
];

CITIZENS.forEach(([name, line], i) => {
  CAMPAIGN_DIALOGUE[`civ_${i}`] = {
    id: `civ_${i}`,
    lines: [
      { speaker: 'civilian', name, text: line },
      { speaker: 'exe', name: 'EXE', text: ['Stay safe. Head for the Plaza, it’s clear now.', 'Go on, get home. I’ve got this.', 'Breathe. Plaza’s that way. Run, don’t walk.'][i % 3], expression: 'smirk' },
    ],
  };
});

// ---------------- EXE combat barks (personality: confident, sarcastic, never cruel to civilians) ----------------
export const EXE_BARKS = {
  kill: ['Next.', 'That all you got?', 'Sit. Stay.', 'Riftborn, meet pavement.', 'Too slow.', 'Halcyon says no.', 'Was that supposed to hurt?', 'Damn, these things are ugly.', 'Cape sends its regards.', 'Recycled.'],
  combo: ['Now we’re cooking.', 'Keep ’em coming!', 'Cape’s warmed up.', 'Oh, I’m just getting started.', 'This is the fun part.'],
  lowHp: ['Okay. Ow. Noted.', 'Regroup, idiot. Regroup.', 'Not like this. Come on, Regeneration…', 'Cape, a little help?'],
  synergy: ['Textbook.', 'Did everyone see that? Kira, tell me you saw that.', 'Fire, ice, chains. Pick a lane? Nah.', 'Physics called. It surrenders.'],
  breach: ['Another hole in my city. Great.', 'Who keeps leaving the Seam open?!', 'I’m going in loud.'],
  rescue: ['Got you. You’re okay.', 'Out you come. Easy.'],
  victory: ['Halcyon one, apocalypse nil.', 'And stay stitched.', 'Somebody mop up the goo.'],
};

// ---------------- Boss lines, spoken mid-fight between attacks ----------------
export const BOSS_TAUNTS: Record<string, string[]> = {
  corvus_boss: [
    'CORVUS: “Eight years I held this sky. You’ve held it for eight minutes.”',
    'CORVUS: “You fight like nobody ever taught you to fall.”',
    'CORVUS: “Again. Faster. The city won’t wait for you.”',
  ],
  drum_boss: ['KIRA: “It’s keeping time for the whole siege. Break its rhythm!”', 'KIRA: “It rests after the long charge. That’s your opening!”'],
  null_boss: ['NULL: “I know this combo. I was there when you learned it.”', 'NULL: “You are tired. I am what tired becomes.”', 'NULL: “Tell me what you are for, once he stops needing you.”'],
  vex_boss: ['VEX: “You are feedback in a finished chord!”', 'VEX: “Do you know how quiet it was, before you?”', 'VEX: “Tempo! You are dragging the whole city off the beat!”'],
  zx_boss: [
    'MODEL ZX: “Do you hear that? No one is cheering. This is what you are without them.”',
    'MODEL ZX: “I could have been kind to you. Remember that.”',
    'MODEL ZX: “Every move you make, I have already seen.”',
    'LAN: “He needs a second after every big attack. Use it!”',
    'LAN: “Don’t let him rest, EXE. He heals!”',
  ],
};

export const BREACH_NAMES = ['Static Bloom', 'Glass Howl', 'Ink Tide', 'Choir Fracture', 'Violet Undertow', 'Hollow Bell', 'Ashen Waltz', 'Neon Maw', 'Quiet Sever', 'Copper Rain'];

export const RING_RUN_QUIPS = ['PIKE: “Eight rings! Try not to redecorate any rooftops!”', 'KIRA: “Grid’s watching. Make it boring for them. Fast and boring.”', 'PIKE: “I have wagered a sandwich on you! No pressure!”'];
