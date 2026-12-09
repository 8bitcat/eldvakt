// Spelets siffror samlade på ett ställe. Texter som spelaren ser är par tt('svenska', 'English') (js/sprak.js).
import { tt } from './sprak.js';

// SPELETS NAMN – den enda platsen. Menyn, <title>, appens namn under ikonen (app/build.mjs skriver SHORT_NAME i
// capacitor.config.json och Info.plist) och butikstexterna ({NAME} i store/, tools/asc-app.mjs) läses härifrån.
// Carls beslut 2026-12-09: «Last Fire: Survive the Night». Namnet översätts inte (undertitlar i butiken gör det).
export const NAME = 'Last Fire: Survive the Night';
export const SHORT_NAME = 'Last Fire';          // under ikonen på hemskärmen (får plats)
export const VERSION = '0.6.0';

// svårighet (värden väljer vid nytt spel). hp/dmg/count/hunger multiplicerar, heal multiplicerar läkningen.
export const DIFF = {
  normal:  { name: tt('Normal', 'Normal'),   hp: 1,    dmg: 1,    count: 1,    heal: 1,    hunger: 1 },
  svar:    { name: tt('Svår', 'Hard'),       hp: 1.35, dmg: 1.3,  count: 1.35, heal: 0.6,  hunger: 1.2 },
  mardrom: { name: tt('Mardröm', 'Nightmare'), hp: 1.75, dmg: 1.6,  count: 1.7,  heal: 0.35, hunger: 1.4 },
};

export const C = {
  // Natt 1–15 är gratis. Den som har köpt hela spelet (värden, i ett rum) fortsätter till natt 99, som är den sista
  // natten (Carl 2026-12-09). Utan köpet stannar spelet i gryningen efter natt 15 och betalrutan kommer; sparfilen
  // ligger kvar, så man fortsätter därifrån efter köpet. docs/KOP.md.
  FREE_NIGHTS: 15,
  LAST_NIGHT: 99,
  POWER_SOFT: 15,        // efter natt 15 växer nattens styrka långsammare (power() i sim.js), annars blir natt 99 omöjlig
  RAIDER_DAY: 4,         // rövarna kommer från natt 4 (Carl 2026-12-09, förut natt 3)
  ARCHER_DAY: 6,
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

// SILVER: spelets valuta. Man tjänar lite genom att spela (värden delar ut, sim.js) och kan köpa mer för riktiga
// pengar (SILVER_PACKS, köp i appen). Det spenderas i butiken på startsaker (SHOP). docs/KOP.md.
export const EARN = {
  dawn: 5,               // varje gryning: 5 + natten (högst +20), till alla som är med
  dawnPerNight: 1, dawnMax: 20,
  beacon: 25,            // en vårdkase tänds: till alla
  boss: 40,              // till den som fäller bossen
  treasure: 15,          // till den som öppnar en skattkista vid en gravhög
  win: 500,              // natt 99 klarad
};

// Startbutiken: köps för silver i menyn och följer med in i nästa spel man startar eller går med i (en gång).
// tool = samma sak som vid arbetsbänken (CRAFTS), wood = full ryggsäck ved, food = mat.
export const SHOP = [
  { id: 'torch',   icon: '🔥', price: 40,  tool: 'torch',   name: tt('Fackla', 'Torch'), desc: tt('Lyser i mörkret från första natten.', 'Lights up the dark from the first night.') },
  { id: 'bag',     icon: '🎒', price: 60,  tool: 'bag',     name: tt('Stor ryggsäck', 'Big backpack'), desc: tt('Bär 20 ved i stället för 10.', 'Carry 20 wood instead of 10.') },
  { id: 'axe2',    icon: '🪓', price: 90,  tool: 'axe2',    name: tt('Vass yxa', 'Sharp axe'), desc: tt('Fäller träd dubbelt så fort.', 'Chops trees twice as fast.') },
  { id: 'spear',   icon: '🗡️', price: 90,  tool: 'spear',   name: tt('Spjut', 'Spear'), desc: tt('Tre gånger så hårda slag.', 'Hits three times as hard.') },
  { id: 'leather', icon: '🦺', price: 150, tool: 'leather', name: tt('Läderrustning', 'Leather armour'), desc: tt('Du tar 20 % mindre skada.', 'You take 20% less damage.') },
  { id: 'wood',    icon: '🪵', price: 20,  name: tt('Vedbörda', 'Bundle of wood'), desc: tt('Börja med full ryggsäck ved.', 'Start with a full pack of wood.') },
  { id: 'food',    icon: '🍓', price: 20,  name: tt('Matsäck', 'Food pouch'), desc: tt('Börja med fyra mat extra.', 'Start with four extra food.') },
];

// Köpen i appen (App Store). Priserna här visas bara om Apple inte svarar; i appen visas Apples pris i spelarens
// valuta. Carl kan ändra priserna i App Store Connect (docs/KOP.md); silvermängden ändras här.
export const FULL_GAME = { id: 'full', sku: 'io.eightbitcat.eldvakt.fullgame', usd: 1.99 };
export const SILVER_PACKS = [
  { id: 'silver1', sku: 'io.eightbitcat.eldvakt.silver300',  usd: 0.99, silver: 300,  bonus: 0 },
  { id: 'silver2', sku: 'io.eightbitcat.eldvakt.silver1000', usd: 2.99, silver: 1000, bonus: 10 },
  { id: 'silver3', sku: 'io.eightbitcat.eldvakt.silver2000', usd: 4.99, silver: 2000, bonus: 30 },
];

// vakter och bossar: liv, fart, räckvidd, skada, hur nära man får gå (aggro) och hur långt de följer (leash)
export const GUARD = {
  vatte:       { hp: 7,   sp: 4.4, reach: 1.5, dmg: 9,  cd: 1.0, aggro: 12, leash: 22, name: tt('Vätte', 'Goblin') },
  troll:       { hp: 24,  sp: 2.7, reach: 2.2, dmg: 22, cd: 1.7, aggro: 11, leash: 20, name: tt('Troll', 'Troll') },
  stentroll:   { hp: 150, sp: 2.8, reach: 2.8, dmg: 28, cd: 2.1, aggro: 15, leash: 26, name: tt('Stentrollet', 'The Stone Troll'), size: 1.75 },
  vattekung:   { hp: 100, sp: 3.6, reach: 2.0, dmg: 20, cd: 1.3, aggro: 15, leash: 26, name: tt('Vättekungen', 'The Goblin King'), size: 1.9 },
  raemor:      { hp: 120, sp: 3.5, reach: 2.4, dmg: 26, cd: 1.5, aggro: 16, leash: 28, name: tt('Råmodern', 'The Rå Mother'), size: 1.45 },
  skuggfurste: { hp: 120, sp: 3.3, reach: 2.4, dmg: 24, cd: 1.5, aggro: 15, leash: 26, name: tt('Skuggfursten', 'The Shadow Prince'), size: 1.7 },
};
export const ITEMS = {
  lantern: { name: tt('Lyktan', 'The Lantern'), icon: '🏮', desc: tt('Lyser längre än facklan. Skuggor och Rået vågar inte nära.', 'Shines further than the torch. Shadows and the Rå keep their distance.') },
  mail: { name: tt('Ringbrynjan', 'The Chain Mail'), icon: '🛡️', desc: tt('Du tar 40 % mindre skada.', 'You take 40% less damage.') },
  boots: { name: tt('Vindkängorna', 'The Wind Boots'), icon: '👢', desc: tt('Du springer 20 % fortare.', 'You run 20% faster.') },
  amulet: { name: tt('Bärnstensamuletten', 'The Amber Amulet'), icon: '📿', desc: tt('Du läker även i mörkret.', 'You heal even in the dark.') },
};

export const CR_TYPES = ['skugga', 'troll', 'rae', 'vatte', 'rovare', 'bagskytt', 'stentroll', 'vattekung', 'raemor', 'skuggfurste'];   // index skickas över nätet
export const RAE = { STALK: 0, STARE: 1, RUN: 2, FLEE: 3, AWAY: 4 };

export const CRAFTS = [
  { id: 'torch', name: tt('Fackla', 'Torch'), icon: '🔥', desc: tt('Lyser i mörkret. Skuggorna tvekar, och Rået vänder oftast när det ser lågan.', 'Lights up the dark. Shadows hesitate, and the Rå usually turns when it sees the flame.'), wood: 2, scrap: 1, lvl: 1 },
  { id: 'bag', name: tt('Stor ryggsäck', 'Big backpack'), icon: '🎒', desc: tt('Bär 20 ved i stället för 10.', 'Carry 20 wood instead of 10.'), wood: 0, scrap: 4, lvl: 2 },
  { id: 'axe2', name: tt('Vass yxa', 'Sharp axe'), icon: '🪓', desc: tt('Fäller träd dubbelt så fort.', 'Chops trees twice as fast.'), wood: 4, scrap: 6, lvl: 3 },
  { id: 'spear', name: tt('Spjut', 'Spear'), icon: '🗡️', desc: tt('Tre gånger så hårda slag mot skogens väsen.', 'Hits the creatures of the forest three times as hard.'), wood: 4, scrap: 5, lvl: 3 },
  { id: 'leather', name: tt('Läderrustning', 'Leather armour'), icon: '🦺', desc: tt('Du tar 20 % mindre skada.', 'You take 20% less damage.'), wood: 6, scrap: 8, lvl: 4 },
  { id: 'sword', name: tt('Glödsvärd', 'Ember sword'), icon: '⚔️', desc: tt('Smitt i den stora elden. Fem gånger så hårda slag.', 'Forged in the great fire. Hits five times as hard.'), wood: 8, scrap: 12, lvl: 5 },
];

export const COLORS = ['#d9483b', '#2f7fd6', '#e0a526', '#3fa35a', '#8d5bd1', '#e06a9c'];

export const TREES = {
  pine_a: { hp: 4, wood: 3, r: 0.42 },
  pine_b: { hp: 5, wood: 4, r: 0.5 },
  pine_c: { hp: 3, wood: 2, r: 0.36 },
  birch: { hp: 4, wood: 3, r: 0.34 },
};
