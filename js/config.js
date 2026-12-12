// Spelets siffror samlade på ett ställe. Texter som spelaren ser är par tt('svenska', 'English') (js/sprak.js).
import { tt } from './sprak.js';

// SPELETS NAMN – den enda platsen. Menyn, <title>, appens namn under ikonen (app/build.mjs skriver SHORT_NAME i
// capacitor.config.json och Info.plist) och butikstexterna ({NAME} i store/, tools/asc-app.mjs) läses härifrån.
// Carls beslut 2026-12-09: «Last Fire: Survive the Night». Namnet översätts inte (undertitlar i butiken gör det).
export const NAME = 'Last Fire: Survive the Night';
export const SHORT_NAME = 'Last Fire';          // under ikonen på hemskärmen (får plats)
export const VERSION = '0.7.0';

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
  RAE_DMG: 62,           // ett hugg tar mer än halva livet (Carl 2026-12-11: «ska skada väldigt mycket»; förut 34)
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
  raemor:      { hp: 120, sp: 3.5, reach: 2.4, dmg: 38, cd: 1.5, aggro: 16, leash: 28, name: tt('Råmodern', 'The Rå Mother'), size: 1.45 },
  skuggfurste: { hp: 120, sp: 3.3, reach: 2.4, dmg: 24, cd: 1.5, aggro: 15, leash: 26, name: tt('Skuggfursten', 'The Shadow Prince'), size: 1.7 },
  // Del 5: slutbossen. Ingen vakt – han kommer till elden på natten och är inte rädd för ljuset (sim.js stepLord)
  morkret:     { hp: 420, sp: 3.2, reach: 3.0, dmg: 30, cd: 1.6, aggro: 99, leash: 999, name: tt('Mörkrets herre', 'The Lord of Darkness'), size: 2.6 },
};

// ---------------------------------------------------------------- huvuduppdragen (0.7.0)
// Spelet är sex delar. Varje del har mål som räknas fram ur världen (sim.js questGoals), så att ett sparat spel
// hamnar rätt. När alla mål i en del är klara får alla silver och nästa del börjar.
export const CHAPTERS = [
  { id: 'vardkasar', name: tt('Vårdkasarna', 'The Beacons'), reward: 50,
    intro: tt('Fyra vårdkasar står ute i skogen. Tänd dem, så ser hela landet att lägret lever.', 'Four beacons stand out in the forest. Light them, and the whole land will see that the camp lives.') },
  { id: 'skatter', name: tt('Gravhögarnas skatter', 'Treasures of the Barrows'), reward: 60,
    intro: tt('Under gravhögarna ligger de gamlas skatter. Vättarna vaktar dem dag som natt.', 'Beneath the burial mounds lie the treasures of the old ones. Goblins guard them day and night.') },
  { id: 'runor', name: tt('Runstenarna', 'The Rune Stones'), reward: 80,
    intro: tt('Vid varje vårdkase står en runsten. Runorna vaknar bara i mörkret – stå vid stenen och håll ut medan skogen anfaller.', 'A rune stone stands by every beacon. The runes only wake in the dark – stand by the stone and hold out while the forest attacks.') },
  { id: 'harskare', name: tt('Skogens härskare', 'Lords of the Forest'), reward: 120,
    intro: tt('Fyra härskare styr skogens fyra delar. Fäll dem och bär deras eldsjälar till lägerelden.', 'Four lords rule the four parts of the forest. Defeat them and carry their fire spirits to the campfire.') },
  { id: 'morkret', name: tt('Mörkrets herre', 'The Lord of Darkness'), reward: 200,
    intro: tt('Skogens härskare är fällda, och mörkret har märkt det. Nästa natt kommer Mörkrets herre själv till elden.', 'The lords of the forest have fallen, and the darkness has noticed. Next night the Lord of Darkness himself comes to the fire.') },
  { id: 'sista', name: tt('Den sista natten', 'The Last Night'), reward: 0,
    intro: tt('Mörkret samlar sig för sista gången. Håll elden vid liv till den sista natten.', 'The darkness gathers for the last time. Keep the fire alive until the last night.') },
];

// Runstenarna (Del 3): en ritual på natten vid stenen bredvid en tänd vårdkase. Varje sten ger hela lägret en välsignelse.
export const RUNES = [
  { id: 'fehu', rune: 'ᚠ', name: tt('Fehu – rikedomen', 'Fehu – wealth'), desc: tt('Buskarna ger mer bär och svamparna mer mat.', 'Bushes give more berries and mushrooms more food.') },
  { id: 'kenaz', rune: 'ᚲ', name: tt('Kenaz – facklan', 'Kenaz – the torch'), desc: tt('Elden brinner 15 % långsammare.', 'The fire burns 15% slower.') },
  { id: 'algiz', rune: 'ᛉ', name: tt('Algiz – skyddet', 'Algiz – protection'), desc: tt('Alla tar 10 % mindre skada, och ljuset bränner väsen dubbelt så fort.', 'Everyone takes 10% less damage, and the light burns creatures twice as fast.') },
  { id: 'sowilo', rune: 'ᛊ', name: tt('Sowilo – solen', 'Sowilo – the sun'), desc: tt('Man läker hälften så fort till i ljuset.', 'You heal half again as fast in the light.') },
];
export const RITE = { LEN: 8, R: 3.4, SCRAP: 4 };   // sekunder vid stenen, avstånd, skrot som offras

// ---------------------------------------------------------------- vädret (0.7.0)
// Värden bestämmer vädret och skickar det i snapshot (wx). burn = hur mycket fortare elden brinner vid full styrka
// (en härd av sten, eldnivå 3+, tar halva), hunger = hur mycket fortare man blir hungrig, wind = hur mycket träden rör sig.
export const WEATHER = {
  clear: { burn: 1,    hunger: 1,    wind: 0.12, from: 1, w: 5, name: tt('Klart', 'Clear'), icon: '' },
  wind:  { burn: 1.15, hunger: 1,    wind: 0.75, from: 2, w: 3, name: tt('Blåst', 'Wind'), icon: '💨',
    say: tt('Det börjar blåsa. Vinden river i elden – den brinner fortare.', 'The wind is picking up. It tears at the fire – it burns faster.') },
  fog:   { burn: 1,    hunger: 1,    wind: 0.05, from: 2, w: 2, name: tt('Dimma', 'Fog'), icon: '🌫️',
    say: tt('Dimman sänker sig. Man ser inte långt – håll dig nära elden.', 'The fog is settling. You cannot see far – stay close to the fire.') },
  rain:  { burn: 1.35, hunger: 1,    wind: 0.3,  from: 3, w: 3, name: tt('Regn', 'Rain'), icon: '🌧️',
    say: tt('Det börjar regna. Elden brinner fortare – håll den matad.', 'It is starting to rain. The fire burns faster – keep it fed.') },
  storm: { burn: 1.6,  hunger: 1.1,  wind: 1,    from: 5, w: 2, name: tt('Storm', 'Storm'), icon: '⛈️',
    say: tt('Ett oväder drar in! Blixten kan fälla träd – och elden behöver mycket ved.', 'A storm is rolling in! Lightning can fell trees – and the fire needs a lot of wood.') },
  snow:  { burn: 1.2,  hunger: 1.25, wind: 0.25, from: 8, w: 2, name: tt('Snö', 'Snow'), icon: '❄️',
    say: tt('Det snöar. Kylan gör dig hungrig fortare.', 'It is snowing. The cold makes you hungry faster.') },
};
export const WX_KINDS = Object.keys(WEATHER);         // index skickas över nätet

// ---------------------------------------------------------------- framsteg i telefonen (js/framsteg.js)
// Rangen räknas ur erfarenhet (xp), som man får för allt man gör. Ny rang ger silver.
export const RANKS = [
  { xp: 0,     name: tt('Vandrare', 'Wanderer') },
  { xp: 150,   name: tt('Vedbärare', 'Wood Carrier') },
  { xp: 450,   name: tt('Eldvakt', 'Fire Keeper') },
  { xp: 1000,  name: tt('Väktare', 'Warden') },
  { xp: 2000,  name: tt('Vårdkasbärare', 'Beacon Bearer') },
  { xp: 3600,  name: tt('Runväktare', 'Rune Warden') },
  { xp: 6000,  name: tt('Skogens skräck', 'Terror of the Forest') },
  { xp: 10000, name: tt('Eldens herre', 'Lord of the Fire') },
];
export const XP = { night: 25, kill: 2, boss: 80, beacon: 30, chapter: 150, treasure: 40, wood: 0.5, rune: 40, lord: 300, win: 1000 };
// Bedrifter: stat ≥ n. Silver hämtas i menyn.
export const FEATS = [
  { id: 'n1',    stat: 'nights', n: 1,   silver: 20,  icon: '🌙', name: tt('Första natten', 'The first night'), desc: tt('Överlev en natt.', 'Survive a night.') },
  { id: 'n10',   stat: 'nights', n: 10,  silver: 40,  icon: '🌙', name: tt('Nattvandrare', 'Night walker'), desc: tt('Överlev 10 nätter sammanlagt.', 'Survive 10 nights in total.') },
  { id: 'n50',   stat: 'nights', n: 50,  silver: 120, icon: '🌌', name: tt('Mörkrets vän', 'Friend of the dark'), desc: tt('Överlev 50 nätter sammanlagt.', 'Survive 50 nights in total.') },
  { id: 'b7',    stat: 'best',   n: 7,   silver: 40,  icon: '📅', name: tt('En vecka i skogen', 'A week in the forest'), desc: tt('Nå natt 7 i ett spel.', 'Reach night 7 in one game.') },
  { id: 'b15',   stat: 'best',   n: 15,  silver: 80,  icon: '📅', name: tt('Femton nätter', 'Fifteen nights'), desc: tt('Nå natt 15 i ett spel.', 'Reach night 15 in one game.') },
  { id: 'b40',   stat: 'best',   n: 40,  silver: 200, icon: '📅', name: tt('Skogens veteran', 'Forest veteran'), desc: tt('Nå natt 40 i ett spel.', 'Reach night 40 in one game.') },
  { id: 'k50',   stat: 'kills',  n: 50,  silver: 40,  icon: '⚔️', name: tt('Väsenjägare', 'Creature hunter'), desc: tt('Fäll 50 väsen.', 'Defeat 50 creatures.') },
  { id: 'k500',  stat: 'kills',  n: 500, silver: 150, icon: '⚔️', name: tt('Skogens skräck', 'Terror of the Forest'), desc: tt('Fäll 500 väsen.', 'Defeat 500 creatures.') },
  { id: 'w300',  stat: 'wood',   n: 300, silver: 50,  icon: '🪵', name: tt('Vedhuggare', 'Woodcutter'), desc: tt('Lägg 300 ved på elden.', 'Put 300 wood on the fire.') },
  { id: 'bc1',   stat: 'beacons', n: 1,  silver: 25,  icon: '🗼', name: tt('Det första ljuset', 'The first light'), desc: tt('Tänd en vårdkase.', 'Light a beacon.') },
  { id: 'c1',    stat: 'chapters', n: 1, silver: 50,  icon: '📜', name: tt('Del 1 klar', 'Part 1 complete'), desc: tt('Tänd alla fyra vårdkasar.', 'Light all four beacons.') },
  { id: 'c3',    stat: 'chapters', n: 3, silver: 100, icon: '📜', name: tt('Runornas vän', 'Friend of the runes'), desc: tt('Klara de tre första delarna.', 'Complete the first three parts.') },
  { id: 'boss1', stat: 'bosses', n: 1,   silver: 60,  icon: '👑', name: tt('Härskarfällare', 'Lord slayer'), desc: tt('Fäll en av skogens härskare.', 'Defeat one of the lords of the forest.') },
  { id: 'lord',  stat: 'lord',   n: 1,   silver: 250, icon: '🌑', name: tt('Ljusbringaren', 'Light bringer'), desc: tt('Besegra Mörkrets herre.', 'Defeat the Lord of Darkness.') },
  { id: 'mp',    stat: 'together', n: 1, silver: 30,  icon: '👥', name: tt('Inte ensam', 'Not alone'), desc: tt('Överlev en natt tillsammans med en vän.', 'Survive a night together with a friend.') },
  { id: 'win',   stat: 'wins',   n: 1,   silver: 500, icon: '🏆', name: tt('Den sista natten', 'The last night'), desc: tt('Överlev den sista natten.', 'Survive the last night.') },
];
// dagens gåva: dag 1–7 i rad (sedan börjar den om på 7)
export const DAILY = [10, 15, 20, 25, 30, 40, 60];
export const ITEMS = {
  lantern: { name: tt('Lyktan', 'The Lantern'), icon: '🏮', desc: tt('Lyser längre än facklan. Skuggor och Rået vågar inte nära.', 'Shines further than the torch. Shadows and the Rå keep their distance.') },
  mail: { name: tt('Ringbrynjan', 'The Chain Mail'), icon: '🛡️', desc: tt('Du tar 40 % mindre skada.', 'You take 40% less damage.') },
  boots: { name: tt('Vindkängorna', 'The Wind Boots'), icon: '👢', desc: tt('Du springer 20 % fortare.', 'You run 20% faster.') },
  amulet: { name: tt('Bärnstensamuletten', 'The Amber Amulet'), icon: '📿', desc: tt('Du läker även i mörkret.', 'You heal even in the dark.') },
};

export const CR_TYPES = ['skugga', 'troll', 'rae', 'vatte', 'rovare', 'bagskytt', 'stentroll', 'vattekung', 'raemor', 'skuggfurste', 'morkret'];   // index skickas över nätet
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
