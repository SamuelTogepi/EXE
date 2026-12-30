
export const WORLD_BIBLE = {
  title: 'EXE: VEILBREAKER',
  subtitleNote: 'Working Subtitle Proposal (Recommended Design — Not Locked Canon)',
  settingName: 'Halcyon City & The Seam',
  premise:
    'Halcyon City runs on the Aethergrid, a power network built on top of a supernatural faultline called the Seam. Twelve years ago it cracked open. Its designer, Varian Vex, sealed it and has guarded it ever since. Now he is tearing the city apart to close it for good, because he believes the caped stranger who walked out that night is the last open wound. That stranger is EXE.',
  aetheriumRule:
    'In normal Halcyon reality, EXE operates on a finite Aetherium reserve starting at 88,888. Basic agility and melee cost zero Aetherium; supernatural powers consume scaled Aetherium and can be replenished via Energy Absorption, Rift crystals, and combat drops. Unlimited Energy remains strictly tied to the special Heaven story condition.',
  cast: [
    {
      id: 'exe',
      name: 'EXE',
      role: 'Supernatural Superhero Anti-Hero (Protagonist)',
      bio: 'Confident, sharp-tongued, compassionate underneath the bravado, and utterly ruthless toward villains who cross the line. Wears blue armored gear, emerald eyes, red-and-gold chest emblem, and a living floor-length blue cape that reacts to every fight.',
    },
    {
      id: 'kira',
      name: 'Kira Vance',
      role: 'Paranormal Archivist & Tactical Partner',
      bio: 'Ex-municipal grid analyst who knows Halcyon’s subterranean conduits inside out. Unafraid to call EXE out when his grandstanding causes collateral damage.',
    },
    {
      id: 'pike',
      name: 'Dr. Orson Pike',
      role: 'Eccentric Aetherium Theorist',
      bio: 'Understands roughly sixty percent of supernatural physics and invents the other forty percent with astonishing confidence. Supplies comic relief and surprisingly accurate tech hacks.',
    },
    {
      id: 'vex',
      name: 'Vex, the Pale Conductor',
      role: 'Rival & Fracture Spire Antagonist',
      bio: 'A theatrical dimensional warden who views Halcyon’s messy freedom as corrupted noise. Hunts Seam fractures to stitch together a silent, controlled realm — and sees EXE as the ultimate rogue variable.',
    },
    {
      id: 'lan',
      name: 'Lan Hikari',
      role: 'Powerless Sidekick & Operator',
      bio: 'EXE’s twin from a past life as Hub Hikari. No powers, no cape — just a PET, a headband, and the job of yelling “behind you.” Follows EXE through Halcyon and holds Twin Circuit as their lab.',
    },
    {
      id: 'corvus',
      name: 'Corvus Vale, the Iron Wing',
      role: 'Rival Guardian of Halcyon',
      bio: 'Guarded the city for eight years before EXE. Duel him on the Skyway. He becomes a grudging ally.',
    },
  ],
};

export const CANON_TRACKER = [
  { item: 'Name: EXE', status: 'CONFIRMED', note: 'Used everywhere. The meaning of the name (the PROTECT.EXE command) is a story proposal.' },
  { item: 'Character design', status: 'CONFIRMED', note: 'Model rebuilt from the caped reference art: helmet crest and V visor, mint fins, scarf collar, chest emblem, big gauntlets and boots.' },
  { item: 'Floor-length living cape', status: 'CONFIRMED', note: 'Simulated cloth in one shared blue with the gloves and boots. It pools on the ground, guards, lashes and glides.' },
  { item: 'Original universe', status: 'CONFIRMED', note: 'Halcyon City, the Seam and the supporting cast were created for this game. EXE and Lan Hikari are Capcom’s characters, used with the permission the project owner has obtained.' },
  { item: '50 established powers', status: 'CONFIRMED', note: 'All catalogued. 13 are castable; others work as passives or story moments. The rest are labelled Planned.' },
  { item: 'Powers 51–70', status: 'PROPOSAL', note: 'Waiting for your approval. None are in the game.' },
  { item: 'Finite Aetherium (88,888)', status: 'CONFIRMED', note: 'Finite in the story. The Heaven condition only exists in the Veil Simulator.' },
  { item: 'Story: Vex, Corvus, NULL, the twist', status: 'PROPOSAL', note: 'Written for this build. Change anything you like.' },
  { item: 'Lan Hikari sidekick', status: 'CONFIRMED', note: 'Powerless operator. Follows EXE, waits on command, barks in combat. Twin Circuit is his lab.' },
  { item: 'M1 12.9-inch iPad Pro (v0.0.2)', status: 'PRIMARY TARGET', note: 'Wi-Fi, 512 GB, Space Gray. Landscape, Add to Home Screen. Checked in headless Chromium at this screen size; frame rate and comfort still need the real device.' },
  { item: '10.5-inch iPad Pro', status: 'NOT DEVICE-TESTED', note: 'Was the old target. Next recommended test after the 12.9" M1: iPad Air 11" then iPhone 15 Pro.' },
  { item: 'Deadline: May 14, 2027', status: 'TRACKED', note: 'See docs/GAME-DESIGN.md for what is left.' },
];
