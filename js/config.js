// ELDVAKT — spelets siffror samlade på ett ställe.
export const VERSION = '0.5.0';

// svårighet (värden väljer vid nytt spel). hp/dmg/count/hunger multiplicerar, heal multiplicerar läkningen,
// finaleDay = tidigaste natten den sista natten kan komma, även om alla vårdkasar redan brinner.
export const DIFF = {
  normal:  { name: 'Normal',  hp: 1,    dmg: 1,    count: 1,    heal: 1,    hunger: 1,    finaleDay: 10 },
  svar:    { name: 'Svår',    hp: 1.35, dmg: 1.3,  count: 1.35, heal: 0.6,  hunger: 1.2,  finaleDay: 12 },
  mardrom: { name: 'Mardröm', hp: 1.75, dmg: 1.6,  count: 1.7,  heal: 0.35, hunger: 1.4,  finaleDay: 15 },
};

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
  FIRE_LEVELS: [0, 25, 65, 130, 220],  // ved totalt för nivå 1..5
  BEACON_COST: [30, 45, 60, 80],       // ved för första, andra … vårdkasen (kräver eldnivå 2, 3, 4, 5)
  SOUL_FEED: 12,         // en eldsjäl räknas som så här mycket ved mot eldens nivå
  HEAL_LIGHT: 1.4,       // liv per sekund i ljuset (förut 3)
  HEAL_WAIT: 5,          // sekunder efter en träff innan man läker igen
  EAT_HEAL: 6,
  BEACON_R: 9,
  BEACON_DIST: 72,
  HUNGER_RATE: 0.3,      // per sekund (100 → 0 på drygt fem minuter)
  FOOD_VALUE: 30,
  FOOD_CAP: 8,
  WOOD_CAP: 10,
  WOOD_CAP_BAG: 20,
  RESPAWN_S: 14,
  RESPAWN_FUEL: 20,      // elden tappar så här mycket när den väcker någon (den som faller tappar sin ved och halva skrotet)
  TORCH_R: 4.2,
  REGROW_TREE: 240,
  REGROW_BUSH: 180,
  REGROW_MUSH: 300,
  SNAP_HZ: 10,
  POS_HZ: 15,
  MAX_PLAYERS: 6,
  // Rået: hörs långt innan det syns, stannar och stirrar, rusar sedan fram
  RAE_HEAR: 75,          // så långt bort det hörs
  RAE_STALK: 1.9,        // smyger
  RAE_RUN: 8.2,          // rusar (spelaren springer 5.6)
  RAE_STARE_D: 12,       // här stannar det och stirrar
  RAE_DMG: 34,
  FIRE_R: [1.2, 1.45, 1.6, 1.9, 2.25],   // eldstadens storlek per nivå (krock och räckvidd)
  FINALE_LEN: 1.5,       // sista natten är så här mycket längre
  ARROW_SPEED: 20,
  ARROW_DMG: 8,
};

// vakter och bossar: liv, fart, räckvidd, skada, hur nära man får gå (aggro) och hur långt de följer (leash)
export const GUARD = {
  vatte:       { hp: 7,   sp: 4.4, reach: 1.5, dmg: 9,  cd: 1.0, aggro: 12, leash: 22, name: 'Vätte' },
  troll:       { hp: 24,  sp: 2.7, reach: 2.2, dmg: 22, cd: 1.7, aggro: 11, leash: 20, name: 'Troll' },
  stentroll:   { hp: 150, sp: 2.8, reach: 2.8, dmg: 28, cd: 2.1, aggro: 15, leash: 26, name: 'Stentrollet', size: 1.75 },
  vattekung:   { hp: 100, sp: 3.6, reach: 2.0, dmg: 20, cd: 1.3, aggro: 15, leash: 26, name: 'Vättekungen', size: 1.9 },
  raemor:      { hp: 120, sp: 3.5, reach: 2.4, dmg: 26, cd: 1.5, aggro: 16, leash: 28, name: 'Råmodern', size: 1.45 },
  skuggfurste: { hp: 120, sp: 3.3, reach: 2.4, dmg: 24, cd: 1.5, aggro: 15, leash: 26, name: 'Skuggfursten', size: 1.7 },
};
export const ITEMS = {
  lantern: { name: 'Lyktan', icon: '🏮', desc: 'Lyser längre än facklan. Skuggor och Rået vågar inte nära.' },
  mail: { name: 'Ringbrynjan', icon: '🛡️', desc: 'Du tar 40 % mindre skada.' },
  boots: { name: 'Vindkängorna', icon: '👢', desc: 'Du springer 20 % fortare.' },
  amulet: { name: 'Bärnstensamuletten', icon: '📿', desc: 'Du läker även i mörkret.' },
};

export const CR_TYPES = ['skugga', 'troll', 'rae', 'vatte', 'rovare', 'bagskytt', 'stentroll', 'vattekung', 'raemor', 'skuggfurste'];   // index skickas över nätet
export const RAE = { STALK: 0, STARE: 1, RUN: 2, FLEE: 3, AWAY: 4 };

export const CRAFTS = [
  { id: 'torch', name: 'Fackla', icon: '🔥', desc: 'Lyser i mörkret. Skuggorna tvekar, och Rået vänder oftast när det ser lågan.', wood: 2, scrap: 1, lvl: 1 },
  { id: 'bag', name: 'Stor ryggsäck', icon: '🎒', desc: 'Bär 20 ved i stället för 10.', wood: 0, scrap: 4, lvl: 2 },
  { id: 'axe2', name: 'Vass yxa', icon: '🪓', desc: 'Fäller träd dubbelt så fort.', wood: 4, scrap: 6, lvl: 3 },
  { id: 'spear', name: 'Spjut', icon: '🗡️', desc: 'Tre gånger så hårda slag mot skogens väsen.', wood: 4, scrap: 5, lvl: 3 },
  { id: 'leather', name: 'Läderrustning', icon: '🦺', desc: 'Du tar 20 % mindre skada.', wood: 6, scrap: 8, lvl: 4 },
  { id: 'sword', name: 'Glödsvärd', icon: '⚔️', desc: 'Smitt i den stora elden. Fem gånger så hårda slag.', wood: 8, scrap: 12, lvl: 5 },
];

export const COLORS = ['#d9483b', '#2f7fd6', '#e0a526', '#3fa35a', '#8d5bd1', '#e06a9c'];

export const TREES = {
  pine_a: { hp: 4, wood: 3, r: 0.42 },
  pine_b: { hp: 5, wood: 4, r: 0.5 },
  pine_c: { hp: 3, wood: 2, r: 0.36 },
  birch: { hp: 4, wood: 3, r: 0.34 },
};
