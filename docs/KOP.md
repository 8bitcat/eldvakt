# Köpen i appen och silvret

Carls beställning 2026-12-09. Siffrorna ligger i `js/config.js` (`C.FREE_NIGHTS`, `FULL_GAME`, `SILVER_PACKS`,
`EARN`, `SHOP`), köpen i `js/kop.js` (StoreKit 2 via `@capgo/native-purchases`) och reglerna i `js/sim.js`.

## Hela spelet (NON_CONSUMABLE)

| Produkt-id | Pris (USA, bas) | Vad |
|---|---|---|
| `io.eightbitcat.eldvakt.fullgame` | $1.99 | Natt 16–99 och den sista natten |

- Natt 1–15 är gratis. I gryningen efter natt 15 stannar spelet och betalrutan kommer. Sparfilen ligger kvar, så
  man fortsätter därifrån direkt efter köpet (eller senare, med «Fortsätt»).
- Natt 99 är den sista natten. Nattens styrka växer som förut till natt 15 och sedan långsammare
  (`power()` i `sim.js`: 15 + 8·ln(1 + (n − 15)/6), natt 30 ≈ 25, natt 99 ≈ 37).
- «Återställ köp» finns i betalrutan och i butiken (krav från Apple för engångsköp).
- **Spela ihop: värdens köp gäller hela rummet.** Värden kör reglerna (`sim.js`) och skickar `full` till alla. Har
  värden köpt spelet kan gästerna spela till natt 99 utan eget köp. Har bara en gäst köpt stannar rummet efter natt 15;
  gästen ser att värden har gratisdelen och att den som har hela spelet kan starta ett eget rum. Valet gjordes för att
  det ska vara lätt att spela ihop: en vän som köpt kan bjuda in vem som helst. Apple tillåter det (köpet låser upp
  innehåll i värdens app; gästerna köper inget och får inget som följer med ut ur rummet).

## Silver (CONSUMABLE)

Silver är spelets valuta. Det köps för riktiga pengar eller tjänas genom att spela, och spenderas i butiken i menyn
på startsaker som följer med in i nästa spel (en gång).

| Produkt-id | Pris (USA, bas) | Silver | Bonus jämfört med minsta paketet |
|---|---|---|---|
| `io.eightbitcat.eldvakt.silver300` | $0.99 | 300 | – |
| `io.eightbitcat.eldvakt.silver1000` | $2.99 | 1 000 | +10 % |
| `io.eightbitcat.eldvakt.silver2000` | $4.99 | 2 000 | +30 % |

Apple räknar fram priset i övriga länder ur USA-priset. Alla köp finns i 174 länder (inte Kina, som appen).
Ett köp bokförs en gång per `transactionId` (`kop.js`), så ett köp som StoreKit visar två gånger ger inte dubbelt.

### Tjäna silver (`EARN`, delas ut av värden till alla som är med)

| Vad | Silver |
|---|---|
| Varje gryning | 5 + nattens nummer, högst 25 |
| En vårdkase tänds | 25 till alla |
| Fäll en boss | 40 till den som fäller den |
| Öppna en skattkista | 15 till den som öppnar |
| Klara natt 99 | 500 till alla |

En vanlig första kväll (natt 1–5) ger ungefär 50–100 silver, alltså en fackla eller en ryggsäck.

### Butiken (`SHOP`)

| Sak | Silver | Vad |
|---|---|---|
| Fackla | 40 | Lyser från första natten |
| Stor ryggsäck | 60 | Bär 20 ved i stället för 10 |
| Vass yxa | 90 | Fäller träd dubbelt så fort |
| Spjut | 90 | Tre gånger så hårda slag |
| Läderrustning | 150 | 20 % mindre skada |
| Vedbörda | 20 | Börja med full ryggsäck ved |
| Matsäck | 20 | Börja med fyra mat extra |

Ett tryck köper. Det köpta syns som raden «Packning» i menyn och dras när man startar eller går
med i ett spel (`anvandKit`). Värden ger sakerna bara till nya spelare, inte när någon kommer tillbaka till ett rum.

## Ändra priserna

Priserna sätts i App Store Connect (`tools/asc-iap.mjs pris`). Ändra också `usd` i `js/config.js` (visas bara om
Apple inte svarar) och tabellerna här. Ett ändrat pris kräver Carls ja.
