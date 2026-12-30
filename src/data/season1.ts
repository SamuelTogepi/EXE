/**
 * SEASON 1: NEW YEAR, FIRST STEPS (v0.0.4, The New Year's Update 2027)
 *
 * Nine missions that follow the epilogue. Model ZX acts alone: no organisation, no machines, no allies.
 * Riftborn that appear are the existing Seam wildlife, stirred up by his use of the Aethergrid.
 * The cast is EXE, Lan, Kira, Pike, Marisol and citizens already in the game. No new characters except Model ZX.
 */
import type { DialogueSequence } from '../types/game';

export const SEASON = { number: 1, name: 'New Year, First Steps', update: 'The New Year’s Update 2027', version: '0.0.4' } as const;

export type MissionKind = 'visit' | 'talk' | 'scene' | 'anomaly' | 'duel' | 'defend' | 'countdown' | 'boss';

export interface MissionTarget {
  id: string; x: number; z: number; r: number;
  /** Interact prompt, or place name for visits */
  label: string;
  dialogue?: string;
  /** Model ZX powers shown at this spot */
  demos?: string[];
}
export interface MissionDef {
  id: string; title: string; objective: string; kind: MissionKind; targets: MissionTarget[];
  /** Where Model ZX stands in person during this mission, and what he shows off */
  zx?: { x: number; z: number; demos: string[] };
  intro: string;
  /** Played on arrival, before a fight */
  arrive?: string;
  done: string;
  shards: number;
  night?: boolean;
}

export const SEASON1_MISSIONS: MissionDef[] = [
  {
    id: 's1_m1', title: 'Mission 1 — A New Year Begins', kind: 'visit', shards: 150, night: true,
    objective: 'Take in the celebrations with Lan', intro: 's1_m1_intro', done: 's1_m1_done',
    targets: [
      { id: 'arch', x: 0, z: 27, r: 8, label: 'Countdown Arch' },
      { id: 'lanterns', x: 23, z: 112, r: 12, label: 'Harborlight lanterns' },
      { id: 'overlook', x: 0, z: -72, r: 11, label: 'Spire overlook' },
    ],
  },
  {
    id: 's1_m2', title: 'Mission 2 — A New Hero Rises', kind: 'scene', shards: 150,
    objective: 'Find out who is drawing a crowd in Aether Plaza', intro: 's1_m2_intro', done: 's1_m2_address',
    zx: { x: 0, z: -19, demos: ['zx_flight', 'zx_translation', 'zx_healing_people', 'zx_force_fields'] },
    targets: [{ id: 'address', x: 0, z: -15, r: 7, label: 'Listen to Model ZX' }],
  },
  {
    id: 's1_m3', title: 'Mission 3 — First Impressions', kind: 'talk', shards: 200,
    objective: 'Ask around about Model ZX', intro: 's1_m3_intro', done: 's1_m3_done',
    zx: { x: -19, z: 6, demos: ['zx_super_hearing', 'zx_x_ray_vision', 'zx_animal_communication'] },
    targets: [
      { id: 'ask_marisol', x: 23, z: 116, r: 6, label: 'Ask Marisol about Model ZX', dialogue: 's1_ask_marisol' },
      { id: 'ask_theo', x: -14, z: 10, r: 6, label: 'Ask Theo about Model ZX', dialogue: 's1_ask_theo' },
      { id: 'ask_brandt', x: -45, z: 23, r: 6, label: 'Ask Mr. Brandt about Model ZX', dialogue: 's1_ask_brandt' },
    ],
  },
  {
    id: 's1_m4', title: 'Mission 4 — Strange Signals', kind: 'anomaly', shards: 250,
    objective: 'Clear the Aethergrid disturbances', intro: 's1_m4_intro', done: 's1_m4_done',
    zx: { x: 23, z: -36, demos: ['zx_genius', 'zx_earth_manipulation', 'zx_vortex', 'zx_electrokinesis'] },
    targets: [
      { id: 'signal_east', x: 23, z: -45, r: 6, label: 'Disrupt the signal' },
      { id: 'signal_rows', x: -45, z: -11, r: 6, label: 'Disrupt the signal' },
      { id: 'signal_south', x: -11, z: 57, r: 6, label: 'Disrupt the signal' },
    ],
  },
  {
    id: 's1_m5', title: 'Mission 5 — The Perfect Protector', kind: 'duel', shards: 300,
    objective: 'Meet Model ZX at Fracture Spire', intro: 's1_m5_intro', arrive: 's1_m5_arrive', done: 's1_m5_done',
    targets: [{ id: 'duel', x: 0, z: -84, r: 9, label: 'Fracture Spire' }],
  },
  {
    id: 's1_m6', title: 'Mission 6 — The Other Side of Heroism', kind: 'talk', shards: 250,
    objective: 'Recover the recordings Lan traced', intro: 's1_m6_intro', done: 's1_m6_done',
    targets: [
      { id: 'rec_harbor', x: 23, z: 91, r: 6, label: 'Play the harbour recording', dialogue: 's1_rec_harbor', demos: ['zx_underwater_breathing'] },
      { id: 'rec_orbit', x: 57, z: 23, r: 6, label: 'Play the orbital recording', dialogue: 's1_rec_orbit', demos: ['zx_space_survival'] },
      { id: 'rec_rows', x: -79, z: 23, r: 6, label: 'Play the rooftop recording', dialogue: 's1_rec_rows', demos: ['zx_portal_creation'] },
    ],
  },
  {
    id: 's1_m7', title: 'Mission 7 — No One Above Him', kind: 'defend', shards: 300,
    objective: 'Protect Harborlight Market', intro: 's1_m7_intro', arrive: 's1_m7_arrive', done: 's1_m7_done',
    zx: { x: 23, z: 125, demos: ['zx_force_fields', 'zx_shockwave', 'zx_force_fields', 'zx_strength'] },
    targets: [{ id: 'market', x: 23, z: 121, r: 13, label: 'Harborlight Market' }],
  },
  {
    id: 's1_m8', title: 'Mission 8 — Midnight Meridian', kind: 'countdown', shards: 350, night: true,
    objective: 'Join the countdown in Aether Plaza', intro: 's1_m8_intro', arrive: 's1_m8_arrive', done: 's1_m8_done',
    zx: { x: 0, z: -19, demos: ['zx_portal_creation', 'zx_lightning', 'zx_invisibility'] },
    targets: [{ id: 'countdown', x: 0, z: 14, r: 12, label: 'Aether Plaza' }],
  },
  {
    id: 's1_m9', title: 'Mission 9 — First Steps', kind: 'boss', shards: 1000, night: true,
    objective: 'Stop Model ZX in Aether Plaza', intro: 's1_m9_intro', arrive: 's1_m9_arrive', done: 's1_finale',
    targets: [{ id: 'finale', x: 0, z: 14, r: 12, label: 'Aether Plaza' }],
  },
];

export const MEDALLIONS: Array<{ id: string; x: number; z: number }> = [
  [17, 34], [16, 14], [-16, -14], [23, 57], [-45, 57], [57, 57], [23, 100], [-45, 91], [-79, 23], [57, -11], [-11, -45], [14, -88],
].map(([x, z], i) => ({ id: `med_${i + 1}`, x, z }));

const line = (speaker: DialogueSequence['lines'][number]['speaker'], name: string) =>
  (text: string, expression?: DialogueSequence['lines'][number]['expression']) => ({ speaker, name, text, expression });
const exe = line('exe', 'EXE');
const lan = line('lan', 'Lan Hikari');
const kira = line('kira', 'Kira Vance');
const pike = line('pike', 'Dr. Orson Pike');
const zx = line('zx', 'Mega Man Model ZX');
const who = (name: string) => line('civilian', name);
const marisol = who('Marisol, noodle stand');
const theo = who('Theo, busker');
const brandt = who('Mr. Brandt, teacher');
const system = line('system', 'NEW YEAR’S EVE');

const scenes: Record<string, DialogueSequence['lines']> = {
  s1_skip_recap: [
    line('system', 'THE STORY SO FAR')('EXE came through a crack in Halcyon’s sky. With Lan Hikari, Kira Vance and Dr. Pike, he beat Corvus Vale, faced NULL in the Veil, and stopped Vex at Fracture Spire.'),
    line('system', 'THE STORY SO FAR')('The Seam is closed. It is the last night of December 2026, and the city wants to celebrate.'),
  ],
  s1_m1_intro: [
    lan('EXE! Tell me you’re not on a rooftop brooding. It’s New Year’s Eve.'),
    exe('I’m on a rooftop. The brooding is a bonus.', 'smirk'),
    lan('The whole city’s out tonight. Come and look at what you saved. Arch, lanterns, Spire. That’s an order from your operator.'),
    exe('You’re not my boss.', 'neutral'),
    lan('No. But I’ve got snacks.'),
  ],
  s1_m1_done: [
    exe('It’s loud. It’s bright. Somebody painted my face on a balloon.', 'neutral'),
    lan('They like you, EXE. You’re allowed to notice.'),
    kira('Sorry to cut in. There’s a crowd forming in Aether Plaza, and someone in red armour is hovering over it.'),
  ],
  s1_m2_intro: [
    lan('He’s all over the feeds already. Nobody knows where he came from.'),
    exe('Then let’s go and ask him.', 'fierce'),
  ],
  s1_m2_address: [
    zx('Halcyon! I am Mega Man Model ZX. You have lived through a terrible year, and you did it without anyone you could truly rely on.', 'smirk'),
    zx('That ends tonight. Call my name and I will hear it. Get hurt and I will heal it. Be afraid and I will end it.'),
    theo('Did you see that? He fixed that guy’s arm. Just touched it!'),
    zx('And you must be EXE. I expected someone taller.', 'smirk'),
    exe('I expected someone humbler. Guess we both had a rough night.', 'smirk'),
    zx('They cheered when you arrived. Interesting. We will talk again.', 'neutral'),
    lan('He healed someone, he was polite, and every hair on my neck is standing up. Is it just me?'),
    exe('It’s not just you.', 'neutral'),
  ],
  s1_m3_intro: [
    lan('Let’s do this properly. Marisol, Theo and Mr. Brandt have all met him. Go and listen, and try not to glare.'),
    exe('This is my listening face.', 'neutral'),
  ],
  s1_ask_marisol: [
    marisol('He fixed my freezer, hero. Took him two seconds. Then he asked how many free bowls I give you.'),
    exe('What did you tell him?', 'neutral'),
    marisol('The truth. All of them. He stopped smiling after that.'),
  ],
  s1_ask_theo: [
    theo('He’s amazing! He heard a kid crying six blocks away and pulled her out from behind a wall.'),
    theo('I put the clip up next to one of yours. Yours got more views. He came back and asked me to take it down.'),
  ],
  s1_ask_brandt: [
    brandt('I asked him what happens when he makes a mistake. He said he does not make them.'),
    brandt('I have taught for thirty years. That is never the answer of the best student in the room.'),
  ],
  s1_m3_done: [
    lan('So he’s helpful, he’s fast, and he’s counting how much people like you.'),
    exe('Plenty of people don’t like me. He can have those.', 'smirk'),
    lan('I’m serious. Pike’s picking up odd readings on the Aethergrid, too. They started the hour he landed.'),
  ],
  s1_m4_intro: [
    pike('Three disturbances, my boy! Something is drawing on the grid, and the leftover Riftborn are swarming to it like moths.'),
    lan('Knock each one out and be ready for company.'),
  ],
  s1_m4_done: [
    pike('Remarkable. The grid was not attacked. Someone was testing how much of the city he could feel at once.'),
    lan('ZX was standing right there. He “fixed” the fault before we could trace it.'),
    exe('Hard to miss a fire when you’re holding the match.', 'fierce'),
  ],
  s1_m5_intro: [
    lan('Message for you. From him. “Fracture Spire. Come without an audience.”'),
    exe('Now he doesn’t want a crowd?', 'smirk'),
    lan('That’s what worries me.'),
  ],
  s1_m5_arrive: [
    zx('Thank you for coming. I wanted to give you the chance to stop.', 'neutral'),
    exe('Stop what?', 'neutral'),
    zx('This. You come and go as you please. You answer to nobody. And they love you for it, when they should be frightened.', 'fierce'),
    zx('A city needs one protector. One voice. One set of hands. I was made for that. You simply fell out of the sky.'),
    exe('You want me to work for you.', 'neutral'),
    zx('I want you to kneel, or to leave. I am being generous. Shall I show you the third option?', 'fierce'),
  ],
  s1_m5_done: [
    zx('You are stronger than you look. That is exactly the problem.', 'hurt'),
    exe('You held back.', 'neutral'),
    zx('So did you. Only one of us will do it next time.', 'fierce'),
    lan('EXE? Are you okay? What did he want?'),
    exe('He doesn’t want to beat me, Lan. He wants there to be no one left to compare him to.', 'neutral'),
  ],
  s1_m6_intro: [
    lan('I can’t punch the guy, so I did what I do. The PET matched his energy signature to three old recordings. They’re stored in public grid terminals.'),
    exe('You did that in one night?', 'neutral'),
    lan('I had snacks.'),
  ],
  s1_rec_harbor: [
    zx('Six hours on the harbour floor. I lifted the ferry by myself. Forty-one people went home.'),
    zx('The paper ran a picture of the captain.', 'hurt'),
  ],
  s1_rec_orbit: [
    zx('I turned the satellite aside with my hands. No suit. No air. No one below will ever know how close it was.'),
    zx('They were watching EXE that night.', 'hurt'),
  ],
  s1_rec_rows: [
    zx('Two protectors means two opinions. Two opinions means hesitation. Hesitation costs lives.'),
    zx('First EXE. Then anyone else who thinks a cape makes them my equal. I will carry this city alone.', 'fierce'),
  ],
  s1_m6_done: [
    lan('He really did save those people. All of it checks out.'),
    exe('I know. That’s what makes it sad.', 'neutral'),
    lan('And the last one makes it scary. He isn’t only after you. He means every hero, everywhere.'),
    exe('Then he starts with me, and he finishes with me.', 'fierce'),
  ],
  s1_m7_intro: [
    kira('Riftborn at Harborlight Market! ZX is there already. He’s got the crowd under a shield and he’s talking to the cameras.'),
    lan('He’s protecting them, but he isn’t stopping the Riftborn. He’s waiting for you to be late.'),
  ],
  s1_m7_arrive: [
    zx('Stay calm, everyone. You are safe with me. Ah, look. EXE has decided to join us.', 'smirk'),
    exe('You could have ended this five minutes ago.', 'fierce'),
    zx('And who would have learned anything?', 'smirk'),
  ],
  s1_m7_done: [
    marisol('He just stood there! He had us under glass and he stood there!'),
    zx('I kept every one of you alive. You should be thanking me.', 'fierce'),
    marisol('I’m thanking the one who got his hands dirty.'),
    zx('No. No, you do not get to choose him. Not after everything I have done for you!', 'hurt'),
    lan('Did the whole market just see that?'),
    exe('Yeah. So did he.', 'neutral'),
  ],
  s1_m8_intro: [
    lan('Everyone’s heading to the Plaza for midnight. ZX hasn’t been seen since the market.'),
    exe('He’ll be there. He’d never miss a crowd.', 'neutral'),
  ],
  s1_m8_arrive: [
    lan('One minute to go. Whatever happens, happy almost New Year, EXE.'),
    exe('You too, Lan. Stay close.', 'smirk'),
  ],
  s1_midnight: [
    system('THREE. TWO. ONE. HAPPY NEW YEAR, HALCYON! WELCOME TO 2027!'),
    zx('Listen to them. They are shouting for a year. For a number. They have never once shouted like that for me.', 'hurt'),
  ],
  s1_m8_done: [
    zx('Then let the first thing they see in 2027 be the end of their favourite.', 'fierce'),
    lan('EXE, he’s opened a gate over the Plaza. I’m getting people out!'),
    exe('Go. I’ve got him.', 'fierce'),
  ],
  s1_m9_intro: [
    kira('The Plaza’s clear. It’s only him now. He’s waiting for you.'),
    lan('I’m on comms the whole way. Remember, he heals if you give him room, so don’t.'),
  ],
  s1_m9_arrive: [
    zx('No crowd. No cameras. Only the one person who will ever know I was right.', 'neutral'),
    exe('You saved forty-one people on that ferry. I heard the recording.', 'neutral'),
    zx('You… you know about that?', 'hurt'),
    exe('It was a good thing. It was good before anyone clapped, and you couldn’t live with that.', 'neutral'),
    zx('Do not pity me! There is one protector in this city, and tonight I stop sharing the title!', 'fierce'),
  ],
  s1_finale: [
    zx('Why do you keep standing up? No one is even watching.', 'hurt'),
    exe('That’s kind of the job.', 'neutral'),
    zx('This is not finished. A world with no heroes but me would have been peaceful. You will all wish you had let me.', 'fierce'),
    lan('He’s gone. He opened a gate and just… left. Are you okay?'),
    exe('Ask me next year.', 'smirk'),
    lan('EXE. It is next year.'),
    exe('Huh. Then yeah. First steps. Let’s go and eat your snacks.', 'smirk'),
    pike('He will be back, you know. A man like that does not forget an audience.'),
    exe('Then we’ll be here.', 'fierce'),
  ],
  s1_medallion: [lan('Ooh, a Countdown Medallion! There are twelve around the city. They’re worth shards, and I definitely don’t want one for my backpack.')],
  s1_zx_crowd: [zx('Go on, look around. Ask them who they feel safe with. I already know the answer.', 'smirk')],
};

export const SEASON1_DIALOGUE: Record<string, DialogueSequence> =
  Object.fromEntries(Object.entries(scenes).map(([id, lines]) => [id, { id, lines }]));
