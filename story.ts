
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
  ],
};

export const CANON_TRACKER = [
  { item: 'Name: EXE', status: 'CONFIRMED', note: 'Used everywhere. The meaning of the name (the PROTECT.EXE command) is a story proposal.' },
  { item: 'Character design', status: 'CONFIRMED', note: 'Model rebuilt from the caped reference art: helmet crest and V visor, mint fins, scarf collar, chest emblem, big gauntlets and boots.' },
  { item: 'Floor-length living cape', status: 'CONFIRMED', note: 'Simulated cloth in one shared blue with the gloves and boots. It pools on the ground, guards, lashes and glides.' },
  { item: 'Original universe', status: 'CONFIRMED', note: 'Halcyon City, the Seam and the whole cast are original to this game.' },
  { item: '50 established powers', status: 'CONFIRMED', note: 'All catalogued. 13 are castable; others work as passives or story moments. The rest are labelled Planned.' },
  { item: 'Powers 51–70', status: 'PROPOSAL', note: 'Waiting for your approval. None are in the game.' },
  { item: 'Finite Aetherium (88,888)', status: 'CONFIRMED', note: 'Finite in the story. The Heaven condition only exists in the Veil Simulator.' },
  { item: 'Story: Vex, Corvus, NULL, the twist', status: 'PROPOSAL', note: 'Written for this build. Change anything you like.' },
  { item: '10.5-inch iPad Pro', status: 'NOT DEVICE-TESTED', note: 'Checked only in a desktop browser at the iPad’s screen size. Frame rate and comfort need the real device.' },
  { item: 'Deadline: May 14, 2027', status: 'TRACKED', note: 'See docs/GAME-DESIGN.md for what is left.' },
];
