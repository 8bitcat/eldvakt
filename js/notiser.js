// Påminnelser i telefonen (0.7.0, @capacitor/local-notifications). De ligger i telefonen och skickas inte via någon
// server. När spelaren lämnar appen läggs tre påminnelser, och de tas bort och läggs om varje gång appen öppnas:
//   • dagen efter kl 18:00   dagens gåva väntar (silver, dag N i rad)
//   • efter tre dagar        elden falnar – lägret och natten man var på, eller skogen som väntar
//   • efter en vecka         huvuduppdraget: delen man är på
// I webbläsaren finns inga påminnelser (allt här blir tyst).
import { t } from './sprak.js';

const ID = [7101, 7102, 7103];
const LN = () => { try { const C = window.Capacitor; return C?.isNativePlatform?.() ? C.Plugins?.LocalNotifications || null : null; } catch { return null; } };
export const finns = () => !!LN();
// statistiken (js/stats8.js): notis_ja / notis_nej / notis_oppnad
const stats = (n) => { try { window.stats8?.h(n); } catch { /* ok */ } };

/** 'granted' | 'denied' | 'prompt' | null (ingen app) */
export async function lage() {
  const P = LN(); if (!P) return null;
  try { const r = await P.checkPermissions(); return r.display === 'prompt-with-rationale' ? 'prompt' : r.display; } catch { return null; }
}
export async function fraga() {
  const P = LN(); if (!P) return false;
  try {
    const fore = await lage();
    const ja = (await P.requestPermissions()).display === 'granted';
    if (fore === 'prompt') stats(ja ? 'notis_ja' : 'notis_nej');   // bara när telefonens fråga faktiskt visades
    return ja;
  } catch { return false; }
}
// ett tryck på en påminnelse (också när appen startas av trycket): bara statistiken
try { LN()?.addListener?.('localNotificationActionPerformed', () => stats('notis_oppnad')); } catch { /* äldre bygge */ }

const vid = (dagar, tim, min = 0) => { const d = new Date(); d.setDate(d.getDate() + dagar); d.setHours(tim, min, 0, 0); return d; };

/**
 * Lägger om påminnelserna. info = { gava: { silver, streak }, natt (sparat spel: natten), del: { n, namn } | null }
 * Anropas när appen göms. Utan tillstånd händer inget.
 */
export async function planera(info) {
  const P = LN(); if (!P) return;
  try {
    await P.cancel({ notifications: ID.map(id => ({ id })) });
    if ((await lage()) !== 'granted') return;
    const n = [];
    if (info.gava) n.push({ id: ID[0], at: vid(1, 18),
      title: t('🎁 Dagens gåva väntar', '🎁 Your daily gift is waiting'),
      body: t('{n} silver ligger vid lägerelden – dag {d} i rad. Hämta det innan elden falnar.', '{n} silver is waiting by the campfire – day {d} in a row. Collect it before the fire dies down.', { n: info.gava.silver, d: info.gava.streak }) });
    n.push({ id: ID[1], at: vid(3, 19, 30),
      title: t('🔥 Elden falnar …', '🔥 The fire is dying down …'),
      body: info.natt ? t('Lägret väntar på dig vid natt {n}. Rået har setts i skogen.', 'The camp is waiting for you at night {n}. The Rå has been seen in the forest.', { n: info.natt })
        : t('Skogen väntar. Hur många nätter klarar du?', 'The forest is waiting. How many nights can you survive?') });
    if (info.del) n.push({ id: ID[2], at: vid(7, 18, 30),
      title: t('📜 Del {n}: {namn}', '📜 Part {n}: {namn}', { n: info.del.n, namn: info.del.namn }),
      body: t('Berättelsen fortsätter. Kom tillbaka till lägerelden.', 'The story continues. Come back to the campfire.') });
    await P.schedule({ notifications: n.map(x => ({ id: x.id, title: x.title, body: x.body, schedule: { at: x.at, allowWhileIdle: true } })) });
  } catch { /* ok */ }
}
