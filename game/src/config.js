// config.js — board geometry, terrain, unit classes and the four campaign missions.
export const COLS = 12, ROWS = 9, TILE = 68;
export const BOARD_X = 24, BOARD_Y = 104;
export const VIEW_W = 1280, VIEW_H = 800;

// Terrain: move cost (Infinity = impassable), defence bonus, ranged-cover hit penalty.
export const TERRAIN = {
  '.': { name: 'Causeway stone', cost: 1, def: 0, cover: 0, blurb: 'Open ground. No bonus.' },
  'F': { name: 'Lantern pine', cost: 2, def: 1, cover: 20, blurb: '+1 DEF, ranged shots at you −20% hit. Costs 2 to enter.' },
  'H': { name: 'High step', cost: 2, def: 1, cover: 0, blurb: '+1 DEF; attacking from here +10% hit, +1 damage. Costs 2.' },
  'W': { name: 'Floodwater', cost: Infinity, def: 0, cover: 0, blurb: 'Too deep to wade. Impassable.' },
  'R': { name: 'Broken pillar', cost: Infinity, def: 0, cover: 0, blurb: 'Blocks movement and ranged line of sight.' },
  'B': { name: 'Plank bridge', cost: 1, def: 0, cover: 0, blurb: 'Dry planks over the flood.' },
  'M': { name: 'Silt marsh', cost: 3, def: 0, cover: 0, blurb: 'Sucking mud. Costs 3 to enter, −10% evasion.' },
  'S': { name: 'Lantern shrine', cost: 1, def: 1, cover: 0, blurb: '+1 DEF. End a hero turn here to mend 4 HP. Seize it when ordered.' },
};

// Unit classes. range is [min, max] Manhattan distance. ability is the Q-key special.
export const CLASSES = {
  warden: { title: 'Warden', glyph: 'W', hp: 28, atk: 9, def: 4, move: 4, range: [1, 1], hit: 90, crit: 5, color: '#2dd4bf', dark: '#0f766e',
    ability: 'Shieldwall', abilityText: 'Guard: +4 DEF until your next turn. Adjacent allies gain +2 DEF.',
    blurb: 'Shield and short blade. Holds the line so others can work.' },
  lancer: { title: 'Lancer', glyph: 'L', hp: 23, atk: 8, def: 2, move: 5, range: [1, 2], hit: 88, crit: 10, color: '#fbbf24', dark: '#b45309',
    ability: 'Piercing thrust', abilityText: 'Strike at range 1–2 for +3 damage, ignoring DEF and cover.',
    blurb: 'A long ash spear. Hits over the Warden’s shoulder.' },
  archer: { title: 'Archer', glyph: 'A', hp: 19, atk: 8, def: 1, move: 4, range: [2, 3], hit: 86, crit: 15, color: '#a3e635', dark: '#4d7c0f',
    ability: 'Long volley', abilityText: 'Shoot at range 2–4 for +2 damage at −10% hit.',
    blurb: 'Glass-tipped arrows. Deadly from a high step, helpless up close.' },
  spark: { title: 'Spark', glyph: 'S', hp: 17, atk: 10, def: 1, move: 4, range: [1, 2], hit: 84, crit: 10, color: '#c084fc', dark: '#7e22ce',
    ability: 'Ember nova', abilityText: 'Blast a tile: every enemy on or beside it takes the hit. 2-turn cooldown.',
    blurb: 'Carries bottled lightning. Clusters of husks fear her.' },
  mender: { title: 'Mender', glyph: 'M', hp: 19, atk: 5, def: 2, move: 4, range: [1, 2], hit: 85, crit: 0, color: '#fda4af', dark: '#be123c',
    ability: 'Lantern mend', abilityText: 'Restore 12 HP to an ally at range 1–2 (normal mend restores 8).',
    blurb: 'Keeps the lanterns — and the company — lit.' },
  scout: { title: 'Scout', glyph: 'C', hp: 21, atk: 7, def: 2, move: 6, range: [1, 1], hit: 92, crit: 25, color: '#38bdf8', dark: '#0369a1',
    ability: 'Slip away', abilityText: 'After acting, move again up to 4 tiles. Sets up flanks, escapes brutes.',
    blurb: 'Fast feet, twin knives, no patience for fair fights.' },
  husk: { title: 'Husk', glyph: 'h', hp: 18, atk: 7, def: 1, move: 4, range: [1, 1], hit: 82, crit: 5, color: '#fb7185', dark: '#881337',
    ability: '—', abilityText: '', blurb: 'A drowned toll-keeper, still collecting.' },
  brute: { title: 'Brute', glyph: 'b', hp: 34, atk: 11, def: 3, move: 3, range: [1, 1], hit: 78, crit: 5, color: '#f43f5e', dark: '#4c0519',
    ability: '—', abilityText: '', blurb: 'Slow, armoured, and very hard to argue with.' },
  spitter: { title: 'Spitter', glyph: 'p', hp: 16, atk: 8, def: 0, move: 4, range: [2, 3], hit: 84, crit: 5, color: '#e879f9', dark: '#701a75',
    ability: '—', abilityText: '', blurb: 'Lobs burning silt from behind the pillars.' },
  wraith: { title: 'Wraith', glyph: 'w', hp: 18, atk: 9, def: 1, move: 5, range: [1, 1], hit: 88, crit: 15, color: '#94a3b8', dark: '#334155',
    ability: '—', abilityText: '', blurb: 'Drifts over marsh and pine alike; hard to pin down.' },
  hexer: { title: 'Hexer', glyph: 'x', hp: 17, atk: 9, def: 1, move: 4, range: [1, 2], hit: 86, crit: 10, color: '#fb923c', dark: '#7c2d12',
    ability: '—', abilityText: '', blurb: 'Reads names off the water. Yours is next.' },
  regent: { title: 'Drowned Regent', glyph: 'R', hp: 46, atk: 12, def: 4, move: 4, range: [1, 2], hit: 88, crit: 10, color: '#ef4444', dark: '#450a0a',
    ability: '—', abilityText: '', blurb: 'He taxed the flood, and the flood obeyed.' },
};

export const HEROES = [
  { cls: 'warden', name: 'Mira' }, { cls: 'lancer', name: 'Tomas' }, { cls: 'archer', name: 'Sef' },
  { cls: 'spark', name: 'Ilya' }, { cls: 'mender', name: 'Noor' }, { cls: 'scout', name: 'Pip' },
];

// Maps are 12x9 strings of terrain codes. Heroes deploy bottom, the drowned hold the top.
export const MISSIONS = [
  {
    name: 'Mission 1 · The Toll Causeway', objective: 'rout', objectiveText: 'Rout the drowned toll-keepers',
    intro: 'The causeway lanterns are out. Relight them the hard way.',
    map: [
      'WW..FF....WW',
      'W...FF.HH..W',
      '..F....HH.F.',
      '..F..RR...F.',
      '....B..B....',
      '.FF..RR..FF.',
      '.FF....HH...',
      'W....FF....W',
      'WW........WW',
    ],
    heroes: [[4, 8], [5, 8], [3, 7], [6, 8], [7, 8], [8, 7]],
    foes: [['husk', 4, 2], ['husk', 7, 2], ['spitter', 9, 1], ['husk', 2, 4], ['brute', 6, 1]],
  },
  {
    name: 'Mission 2 · Forest of Bells', objective: 'seize', objectiveText: 'Seize the lantern shrine (stand on it, press Seize)',
    intro: 'Bells hang in the pines. Whoever holds the shrine holds the road.',
    map: [
      'FF.F.S.F.FF.',
      'F.FF...FF.F.',
      '..F.RR.F....',
      '.F..FF..F.F.',
      '....WW....F.',
      '.FF.WW.FF...',
      '..F....F..F.',
      '.F..HH...F..',
      '....HH..FF..',
    ],
    heroes: [[4, 8], [5, 8], [3, 8], [6, 8], [7, 8], [8, 8]],
    foes: [['husk', 3, 2], ['hexer', 7, 1], ['spitter', 9, 2], ['wraith', 2, 4], ['husk', 8, 4], ['brute', 5, 1]],
  },
  {
    name: 'Mission 3 · The Flooded Archive', objective: 'boss', objectiveText: 'Destroy the Archive Warden (the brute in red)',
    intro: 'The tax rolls are underwater. Their keeper is not.',
    map: [
      '..RR.WW.RR..',
      '.R...WW...R.',
      '..FF.WW.FF..',
      '.....BB.....',
      '.FF..WW..FF.',
      '....MWW.....',
      '.F..MWW.FF..',
      '....WW......',
      '..FF.WW.FF..',
    ],
    heroes: [[2, 8], [3, 8], [1, 7], [4, 8], [2, 7], [5, 8]],
    foes: [['brute', 8, 1], ['spitter', 9, 3], ['hexer', 7, 2], ['husk', 8, 5], ['wraith', 10, 6], ['husk', 6, 6], ['spitter', 10, 1]],
    bossIndex: 0,
    reinforce: { turn: 3, foes: [['wraith', 10, 0], ['husk', 9, 0]] },
  },
  {
    name: 'Mission 4 · Court of the Drowned Regent', objective: 'boss', objectiveText: 'Destroy the Drowned Regent',
    intro: 'He still holds court. Adjourn it.',
    map: [
      'RR...SS...RR',
      'R....FF....R',
      '..R......R..',
      '..F..HH..F..',
      '....HHHH....',
      '.FF......FF.',
      '..R..MM..R..',
      '.....MM.....',
      '.FF......FF.',
    ],
    heroes: [[4, 8], [5, 8], [3, 8], [6, 8], [7, 8], [8, 8]],
    foes: [['regent', 5, 0], ['hexer', 3, 1], ['hexer', 8, 1], ['brute', 4, 3], ['brute', 7, 3], ['spitter', 1, 4], ['spitter', 10, 4], ['wraith', 5, 5]],
    bossIndex: 0,
    reinforce: { turn: 3, foes: [['wraith', 0, 0], ['wraith', 11, 0]] },
  },
];
