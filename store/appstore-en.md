# Last Fire – App Store-sidan (en-US, huvudspråk)

Läses av `node tools/asc-app.mjs` (kodblocken under varje fetstilad rubrik). `{NAME}` byts mot spelets namn ur
`js/config.js` (NAME) när texten läses – skriv aldrig namnet för hand. De andra 14 språken: `store/sprak/<locale>.md`.
Kontrollerat mot spelet (js/config.js, js/sim.js, docs/KOP.md): elden har 5 nivåer, 4 vårdkasar, 6 saker vid
arbetsbänken, 4 bossar, 4 skatter, rövare från natt 4, pilbågar från natt 6, 3 svårighetsgrader, högst 6 spelare i ett
rum, gratis till och med natt 15, natt 99 är den sista. Från 0.7.0 (app 1.1): 6 delar (CHAPTERS), 4 runstenar, 6 sorters
väder (WEATHER), 8 ranger (RANKS), 16 bedrifter (FEATS), dagens gåva (DAILY), påminnelser bara om spelaren säger ja.

**Name** (högst 30)
```
{NAME}
```

**Subtitle** (högst 30)
```
Campfire survival with friends
```

**Promotional Text** (högst 170)
```
Keep the campfire alive, chop wood by day and stay in the light at night. The Rå watches from the dark with red eyes. Hold out for 99 nights – alone or with friends.
```

**Description** (högst 4 000)
```
A campfire in a dark forest. Chop wood while the sun is up. When night falls, stay in the light – something out there is watching you.

KEEP THE FIRE ALIVE
The fire burns down all the time and faster at night. Chop trees, carry the wood back and feed it. The more wood it gets, the bigger it grows: five levels, from a ring of stones to a great bonfire with glowing runes – and every level lights up more of the forest and unlocks new gear at the workbench.

THE CREATURES OF THE NIGHT
Shadows hunt in packs and circle around you. Slow trolls hit hard. Raiders come from night 4 – they are not afraid of the light and try to put out your fire – and from night 6 some carry bows. And then there is the Rå: you hear it long before you see it, branches snapping and knocking on the trees, until it stands between the pines and stares at you with glowing red eyes. Then it charges.

LIGHT THE FOUR BEACONS
Far out in the forest stand four old beacons, guarded by goblins and trolls. Each one burning drives the guards away and lights up the dark. Four bosses rule the corners of the forest – the Stone Troll, the Goblin King, the Rå Mother and the Shadow Prince – and each one drops a fire spirit that makes your campfire roar. Hidden by the burial mounds lie four treasures: the Lantern, the Chain Mail, the Wind Boots and the Amber Amulet.

A STORY IN SIX PARTS
The beacons are only part one. Then come the treasures of the barrows, the rune stones that only wake in the dark, the lords of the forest – and at last the Lord of Darkness himself, who is not afraid of the light. The last part is the last night.

WIND, RAIN AND THUNDERSTORMS
The weather changes from day to day. Wind and rain make the fire burn faster, fog hides what is coming, snow makes you hungry – and in a thunderstorm lightning can strike the trees around you. Stand close to the fire and listen to it crackle while the rain falls in the forest.

BUILD AND PREPARE
Collect scrap and build a torch, a big backpack, a sharp axe, a spear, leather armour and finally an ember sword at the workbench. Pick berries and mushrooms – you only heal when you are fed and in the light.

PLAY TOGETHER
Up to 6 players around the same fire. Tap "Play together", start a room and share the four-letter code, or add friends with their friend code: you see when they are online and can invite them with one tap – they get a notification and land straight in your camp.

99 NIGHTS
Nights 1–15 are free. The full game (one purchase) takes you all the way to night 99, the last night – every night stronger than the one before. Three difficulties: Normal, Hard and Nightmare.

RANKS, FEATS AND A DAILY GIFT
Every night, beacon and boss gives XP. Climb eight ranks from Wanderer to Lord of the Fire, collect 16 feats, and pick up a gift of silver every day you come back.

THE SHOP
Earn silver for every night you survive, every beacon and every boss, and spend it on starting gear before a new game: a torch, a big backpack, a sharp axe, a spear, leather armour, wood and food. Silver can also be bought. No ads, no account, no subscriptions.

Swedish folklore in low poly. In 15 languages.
```

**What's New** (högst 4 000, visas från version 1.1)
```
The biggest update yet:
• A story in six parts – the beacons are only the beginning. Wake the rune stones, defeat the lords of the forest and face the Lord of Darkness.
• Weather: wind, rain, fog, snow and thunderstorms where lightning can fell trees.
• All-new sound: the crackling fire, the forest by day and by night, rain and storms, and new music.
• A new main menu with your camp in 3D, ranks, feats and a daily gift.
• Pause, volume for music and sound, and reminders if you want them.
```

**Keywords** (högst 100, komman utan mellanslag)
```
survival,campfire,forest,night,coop,multiplayer,monster,folklore,horror,craft,low poly,friends,troll
```

**Support URL**
```
https://8bitcat.github.io/lastfire/support.html
```

**Marketing URL**
```
https://8bitcat.github.io/lastfire/
```

**Copyright**
```
2026 8bitcat Productions
```

**Notes** (till App Review, högst 4 000)
```
1. SCREEN RECORDING
A screen recording of the app is attached to this submission.

2. PURPOSE AND AUDIENCE
{NAME} is a survival game for teens and adults (cartoon/fantasy violence, mild horror). The player keeps a campfire burning in a forest, gathers wood, food and scrap by day, and stays in the light at night when fantasy creatures from Scandinavian folklore attack. Alone or with up to 6 players.

3. HOW TO USE IT
No login, no account, no demo account needed. Tap "New game" on the main menu, then "Walk into the forest". Move with the left side of the screen (drag), use/strike with the big button on the right. Chop trees, then walk to the fire in the middle and tap the button to put the wood on it. "Play together" → "Start a room" shows a four-letter code; another phone joins with "Join". The pause button (top centre) has the settings. "Friends" shows your friend code; add a friend's code to become friends and invite them to your room. "Shop" on the main menu sells starting gear for in-game silver.

4. EXTERNAL SERVICES
Multiplayer uses PeerJS (WebRTC) through the public PeerJS signalling server (0.peerjs.com); the game data goes directly between the phones. The friends feature uses our own server at https://lastfire.8bitcat.io (Cloudflare), which stores a random friend code, the player name the player types, the friend list, when the app was last open and the push token for invitations. No email, no location, no tracking, no ads, no third-party analytics. The game also sends anonymous usage statistics to our own server stats.8bitcat.io (a random install ID, days played, game version and game steps reached, such as the first night survived; no name, Apple ID, advertising ID or location, and IP addresses are not stored). Local notifications (at most three one-off reminders while the player is away: the daily gift the next evening, and after 3 and 7 days) are only scheduled if the player says yes in the game first; they are scheduled on the device and no data leaves it.

5. IN-APP PURCHASES AND REGIONS
Nights 1–15 are free. "Full Game" (non-consumable, $1.99) unlocks nights 16–99; it is offered in the "Shop" on the main menu and on the screen that appears at dawn after night 15. "Restore Purchases" is in both places. Three consumable silver packs (300, 1000 and 2000 silver) are in the "Shop"; silver is also earned by playing and is spent on starting gear. No subscriptions, no loot boxes, no random rewards. The app is the same in all regions.

6. REGULATED CONTENT
No regulated industry, no gambling, no user-generated content shown to others except the player name (max 12 characters) and no chat.

Contact: hello@8bitcat.io
```
