// ELDVAKT — spelets siffror samlade på ett ställe.
export const VERSION = '0.1.0';

export const C = {
  WORLD_R: 112,          // skogens radie
  CAMP_R: 11,            // fritt från träd runt elden
  DAY_LEN: 150,          // sekunder
  NIGHT_LEN: 105,
  PLAYER_SPEED: 5.6,
  PLAYER_R: 0.42,
  FUEL_MAX: 100,
  FUEL_START: 55,
  WOOD_FUEL: 7,          // bränsle per vedträ
  BURN_DAY: 0.2,         // bränsle per sekund
  BURN_NIGHT: 0.42,
  FIRE_LEVELS: [0, 14, 36, 70, 120],   // ved totalt för nivå 1..5
  BEACON_COST: [20, 30, 40, 50],       // ved för första, andra … vårdkasen
  BEACON_R: 9,
  BEACON_DIST: 72,
  HUNGER_RATE: 0.3,      // per sekund (100 → 0 på drygt fem minuter)
  FOOD_VALUE: 30,
  FOOD_CAP: 8,
  WOOD_CAP: 10,
  WOOD_CAP_BAG: 20,
  RESPAWN_S: 8,
  RESPAWN_FUEL: 12,      // elden tappar så här mycket när den väcker någon
  TORCH_R: 4.2,
  REGROW_TREE: 240,
  REGROW_BUSH: 180,
  REGROW_MUSH: 300,
  SNAP_HZ: 10,
  POS_HZ: 15,
  MAX_PLAYERS: 6,
};

export const CRAFTS = [
  { id: 'torch', name: 'Fackla', icon: '🔥', desc: 'Lyser i mörkret. Skuggorna tvekar innan de anfaller.', wood: 2, scrap: 1, lvl: 1 },
  { id: 'bag', name: 'Stor ryggsäck', icon: '🎒', desc: 'Bär 20 ved i stället för 10.', wood: 0, scrap: 4, lvl: 2 },
  { id: 'axe2', name: 'Vass yxa', icon: '🪓', desc: 'Fäller träd dubbelt så fort.', wood: 4, scrap: 6, lvl: 3 },
  { id: 'spear', name: 'Spjut', icon: '🗡️', desc: 'Tre gånger så hårda slag mot skogens väsen.', wood: 4, scrap: 5, lvl: 3 },
];

export const COLORS = ['#d9483b', '#2f7fd6', '#e0a526', '#3fa35a', '#8d5bd1', '#e06a9c'];

export const TREES = {
  pine_a: { hp: 4, wood: 3, r: 0.42 },
  pine_b: { hp: 5, wood: 4, r: 0.5 },
  pine_c: { hp: 3, wood: 2, r: 0.36 },
  birch: { hp: 4, wood: 3, r: 0.34 },
};
