// Last Fire – vänservern (Cloudflare Worker + EN Durable Object med SQLite, gratisnivån). Driftsätt: bash tools/server-deploy.sh
// Mönstret är Pixelcitys vänner (D:\GamesProjects\snabbfilen\server\kbk-push) och Earn Your Times APNs-kod, men med
// SQLite i en Durable Object i stället för KV: närvaron skrivs varje minut, och KV:s gratisnivå tål bara 1 000
// skrivningar om dagen. Se D:\GamesProjects\SERVER-OCH-NOTISER.md.
//
// Spelaren har en vänkod (vid, 8 tecken) och en hemlig nyckel (32 hex) som bara finns i telefonen; servern sparar
// nyckelns SHA-256. Allt utom /ny kräver {vid, hemlig}.
//   POST /ny          {namn, lang}                    → {ok, vid, hemlig}   ny spelare (högst 30 i timmen per IP)
//   POST /lage        {vid, hemlig, namn, lang, rum}  «här»: senast sedd + rummet → {vanner, fragor, inbjudningar}
//                       vanner = [{kod, namn, van (båda har lagt till), online (sedd < 2 min), rum (bara vän + online)}]
//                       fragor = [{kod, namn}] de som lagt till mig utan att jag lagt till dem
//   POST /lagg-till   {…, kod}                        lägg till / säg ja. Är det nytt får den andra en notis
//   POST /ta-bort     {…, kod}                        tar bort åt båda hållen (också ett nej till en förfrågan)
//   POST /bjud        {…, till, rum}                  bara vänner åt båda hållen → notis med rumskoden (högst 60/dag)
//   POST /kvittera    {…, id}                         inbjudan sedd (tas bort)
//   POST /push        {…, token}                      telefonens APNs-token (en token hör till en spelare)
//   POST /inne        {…}                             appen öppnad → notis till vännerna (högst var 30:e minut)
//   GET  /            {ok, spelare}                   (bara antalet)
//   GET  /r/<KOD>     en liten sida som öppnar spelet i rummet (lastfire://rum/<KOD>)
// Det som sparas: vänkoden, nyckelns SHA-256, spelarnamnet (som spelaren själv skriver, högst 12 tecken), språket,
// när appen senast var öppen och rummet just då, vännerna, telefonens push-token och inbjudningar (en timme).
// Inget mejl, inget telefonnummer, ingen plats. Integritetssidan: 8bitcat.github.io/lastfire/privacy.html.
// Hemlighet: APNS_KEY (Apples .p8, teamnyckeln LSUKCX663J). Variabler: TEAM_ID, APNS_KEY_ID, TOPIC, APNS_HOST (test).

const ALFABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const JSONH = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };
const svar = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: JSONH });
const ren = (v, n = 12) => String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);
const slump = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => ALFABET[x % ALFABET.length]).join('');
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const VID = /^[0-9A-Z]{8}$/, RUM = /^[A-Z]{4}$/, TOKEN = /^[0-9a-f]{64,200}$/i;
const ONLINE_MS = 120000, SPARR_MS = 30 * 60000, INBJ_MS = 60 * 60000;
const SPRAK = ['en', 'sv', 'da', 'de', 'es', 'fr', 'id', 'it', 'nb', 'nl', 'pl', 'pt', 'tr', 'vi', 'ar'];

// Notiserna på spelarens språk. {n} = vännens namn, {r} = rumskoden. Spelets namn översätts inte.
const TEXT = {
  en: { bjud: ['{n} invites you', 'Tap to join them at the campfire (room {r}).'], fraga: ['New friend', '{n} wants to be your friend in Last Fire.'], ja: ['New friend', '{n} is now your friend. Invite them to your camp!'], inne: ['Last Fire', '{n} is at the campfire. Play together?'] },
  sv: { bjud: ['{n} bjuder in dig', 'Tryck för att gå med vid lägerelden (rum {r}).'], fraga: ['Ny vän', '{n} vill bli din vän i Last Fire.'], ja: ['Ny vän', '{n} är nu din vän. Bjud in till lägret!'], inne: ['Last Fire', '{n} är vid lägerelden. Spela ihop?'] },
  da: { bjud: ['{n} inviterer dig', 'Tryk for at slutte dig til lejrbålet (rum {r}).'], fraga: ['Ny ven', '{n} vil være din ven i Last Fire.'], ja: ['Ny ven', '{n} er nu din ven. Inviter til lejren!'], inne: ['Last Fire', '{n} er ved lejrbålet. Spil sammen?'] },
  de: { bjud: ['{n} lädt dich ein', 'Tippe, um ans Lagerfeuer zu kommen (Raum {r}).'], fraga: ['Neuer Freund', '{n} möchte in Last Fire mit dir befreundet sein.'], ja: ['Neuer Freund', '{n} ist jetzt dein Freund. Lade ins Lager ein!'], inne: ['Last Fire', '{n} ist am Lagerfeuer. Zusammen spielen?'] },
  es: { bjud: ['{n} te invita', 'Toca para unirte junto a la hoguera (sala {r}).'], fraga: ['Nuevo amigo', '{n} quiere ser tu amigo en Last Fire.'], ja: ['Nuevo amigo', '{n} ya es tu amigo. ¡Invítalo a tu campamento!'], inne: ['Last Fire', '{n} está junto a la hoguera. ¿Jugáis juntos?'] },
  fr: { bjud: ['{n} t’invite', 'Touche pour le rejoindre au feu de camp (salle {r}).'], fraga: ['Nouvel ami', '{n} veut être ton ami dans Last Fire.'], ja: ['Nouvel ami', '{n} est maintenant ton ami. Invite-le au camp !'], inne: ['Last Fire', '{n} est au feu de camp. Jouer ensemble ?'] },
  id: { bjud: ['{n} mengundangmu', 'Ketuk untuk bergabung di api unggun (ruang {r}).'], fraga: ['Teman baru', '{n} ingin berteman denganmu di Last Fire.'], ja: ['Teman baru', '{n} sekarang temanmu. Undang ke perkemahan!'], inne: ['Last Fire', '{n} ada di api unggun. Main bersama?'] },
  it: { bjud: ['{n} ti invita', 'Tocca per unirti al fuoco da campo (stanza {r}).'], fraga: ['Nuovo amico', '{n} vuole essere tuo amico in Last Fire.'], ja: ['Nuovo amico', '{n} ora è tuo amico. Invitalo al campo!'], inne: ['Last Fire', '{n} è al fuoco da campo. Giocate insieme?'] },
  nb: { bjud: ['{n} inviterer deg', 'Trykk for å bli med ved bålet (rom {r}).'], fraga: ['Ny venn', '{n} vil bli vennen din i Last Fire.'], ja: ['Ny venn', '{n} er nå vennen din. Inviter til leiren!'], inne: ['Last Fire', '{n} er ved bålet. Spille sammen?'] },
  nl: { bjud: ['{n} nodigt je uit', 'Tik om mee te doen bij het kampvuur (kamer {r}).'], fraga: ['Nieuwe vriend', '{n} wil je vriend zijn in Last Fire.'], ja: ['Nieuwe vriend', '{n} is nu je vriend. Nodig hem uit in je kamp!'], inne: ['Last Fire', '{n} zit bij het kampvuur. Samen spelen?'] },
  pl: { bjud: ['{n} cię zaprasza', 'Dotknij, aby dołączyć przy ognisku (pokój {r}).'], fraga: ['Nowy znajomy', '{n} chce zostać twoim znajomym w Last Fire.'], ja: ['Nowy znajomy', '{n} jest teraz twoim znajomym. Zaproś do obozu!'], inne: ['Last Fire', '{n} jest przy ognisku. Gracie razem?'] },
  pt: { bjud: ['{n} convidou você', 'Toque para entrar na fogueira (sala {r}).'], fraga: ['Novo amigo', '{n} quer ser seu amigo no Last Fire.'], ja: ['Novo amigo', '{n} agora é seu amigo. Convide para o acampamento!'], inne: ['Last Fire', '{n} está na fogueira. Vamos jogar juntos?'] },
  tr: { bjud: ['{n} seni davet ediyor', 'Kamp ateşine katılmak için dokun (oda {r}).'], fraga: ['Yeni arkadaş', '{n}, Last Fire’da arkadaşın olmak istiyor.'], ja: ['Yeni arkadaş', '{n} artık arkadaşın. Kampına davet et!'], inne: ['Last Fire', '{n} kamp ateşinin başında. Birlikte oynayalım mı?'] },
  vi: { bjud: ['{n} mời bạn', 'Chạm để tham gia bên đống lửa (phòng {r}).'], fraga: ['Bạn mới', '{n} muốn kết bạn với bạn trong Last Fire.'], ja: ['Bạn mới', '{n} giờ là bạn của bạn. Mời vào trại nhé!'], inne: ['Last Fire', '{n} đang ở bên đống lửa. Chơi cùng nhé?'] },
  ar: { bjud: ['{n} يدعوك', 'اضغط للانضمام عند نار المخيم (الغرفة {r}).'], fraga: ['صديق جديد', '{n} يريد أن يكون صديقك في Last Fire.'], ja: ['صديق جديد', '{n} صار صديقك الآن. ادعه إلى مخيمك!'], inne: ['Last Fire', '{n} عند نار المخيم. هل تلعبان معًا؟'] },
};
const text = (lang, k, v) => (TEXT[lang] || TEXT.en)[k].map((s) => s.replace('{n}', v.n || '').replace('{r}', v.r || ''));

// ---------- APNs (samma som Earn Your Time) ----------
let jwt = null, jwtT = 0;
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function apnsJwt(env) {
  const s = Math.floor(Date.now() / 1000);
  if (jwt && s - jwtT < 50 * 60) return jwt;
  const pem = String(env.APNS_KEY || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const h = enc({ alg: 'ES256', kid: env.APNS_KEY_ID }), k = enc({ iss: env.TEAM_ID, iat: s });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${h}.${k}`));
  jwt = `${h}.${k}.${b64u(sig)}`; jwtT = s;
  return jwt;
}
async function skickaPush(env, token, title, body, data = {}, grupp) {
  if (env.APNS_TEST) { (globalThis.__push ||= []).push({ token, title, body, data }); return { status: 200 }; }   // (testerna)
  if (!env.APNS_KEY || !token) return { status: 0 };
  const host = env.APNS_HOST || 'https://api.push.apple.com';
  const r = await fetch(`${host}/3/device/${token}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${await apnsJwt(env)}`, 'apns-topic': env.TOPIC, 'apns-push-type': 'alert', 'apns-priority': '10',
      'apns-expiration': String(Math.floor(Date.now() / 1000) + 3600), 'content-type': 'application/json',
      ...(grupp ? { 'apns-collapse-id': grupp.slice(0, 64) } : {}),
    },
    body: JSON.stringify({ aps: { alert: { title, body }, sound: 'default' }, ...data }),
  });
  if (r.status === 200) return { status: 200 };
  const f = await r.json().catch(() => ({}));
  return { status: r.status, reason: f.reason || '' };
}

// ---------- allt i en Durable Object ----------
export class Nav {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS spelare (vid TEXT PRIMARY KEY, h TEXT NOT NULL, namn TEXT, lang TEXT, sedd INTEGER, rum TEXT, skapad INTEGER);
      CREATE TABLE IF NOT EXISTS van (a TEXT, b TEXT, t INTEGER, PRIMARY KEY (a, b));
      CREATE INDEX IF NOT EXISTS van_b ON van (b);
      CREATE TABLE IF NOT EXISTS push (token TEXT PRIMARY KEY, vid TEXT, lang TEXT);
      CREATE INDEX IF NOT EXISTS push_vid ON push (vid);
      CREATE TABLE IF NOT EXISTS inbj (id TEXT PRIMARY KEY, till TEXT, fran TEXT, rum TEXT, t INTEGER);
      CREATE TABLE IF NOT EXISTS sparr (k TEXT PRIMARY KEY, n INTEGER, t INTEGER);`);
  }
  rad(q, ...v) { return this.sql.exec(q, ...v).toArray()[0] || null; }
  rader(q, ...v) { return this.sql.exec(q, ...v).toArray(); }
  // räknare per nyckel och tidsfönster: true när gränsen är nådd. IP-adressen sparas bara som en del av en hash.
  sparr(k, max, ms) {
    const nu = Date.now();
    this.sql.exec('DELETE FROM sparr WHERE t < ?', nu - 86400000);   // inget sparas längre än ett dygn
    const r = this.rad('SELECT n, t FROM sparr WHERE k = ?', k);
    if (r && nu - r.t < ms) { if (r.n >= max) return true; this.sql.exec('UPDATE sparr SET n = n + 1 WHERE k = ?', k); return false; }
    this.sql.exec('INSERT OR REPLACE INTO sparr (k, n, t) VALUES (?, 1, ?)', k, nu);
    return false;
  }
  vanner(a, b) { return !!this.rad('SELECT 1 AS x FROM van WHERE a = ? AND b = ?', a, b) && !!this.rad('SELECT 1 AS x FROM van WHERE a = ? AND b = ?', b, a); }
  async pusha(vid, k, v, data = {}, grupp) {
    const tel = this.rader('SELECT token, lang FROM push WHERE vid = ?', vid);
    const res = await Promise.all(tel.map((t) => { const [title, body] = text(t.lang, k, v); return skickaPush(this.env, t.token, title, body, data, grupp).catch((e) => ({ status: 0, reason: String(e) })); }));
    res.forEach((r, i) => { if (r.status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(r.reason || '')) this.sql.exec('DELETE FROM push WHERE token = ?', tel[i].token); });
    return res.length;
  }

  async fetch(req) {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/') return svar({ ok: true, spelare: this.rad('SELECT COUNT(*) AS n FROM spelare').n });
    const d = await req.json().catch(() => ({}));
    const nu = Date.now(), lang = SPRAK.includes(d.lang) ? d.lang : 'en';
    if (p === '/ny') {
      if (this.sparr('ny:' + (await sha('ip:' + (req.headers.get('x-ip') || '?'))).slice(0, 16), 30, 3600000)) return svar({ ok: false, fel: 'för många' }, 429);
      for (let i = 0; i < 5; i++) {
        const vid = slump(8), hemlig = hex(crypto.getRandomValues(new Uint8Array(16)));
        if (this.rad('SELECT 1 AS x FROM spelare WHERE vid = ?', vid)) continue;
        this.sql.exec('INSERT INTO spelare (vid, h, namn, lang, sedd, skapad) VALUES (?, ?, ?, ?, ?, ?)', vid, await sha(hemlig), ren(d.namn) || '?', lang, nu, nu);
        return svar({ ok: true, vid, hemlig });
      }
      return svar({ ok: false, fel: 'försök igen' }, 503);
    }
    // allt annat: vem är det?
    const vid = String(d.vid || '');
    const jag = VID.test(vid) && this.rad('SELECT * FROM spelare WHERE vid = ?', vid);
    if (!jag || jag.h !== await sha(String(d.hemlig || ''))) return svar({ ok: false, fel: 'fel nyckel' }, 403);
    const namn = ren(d.namn) || jag.namn;
    if (p === '/lage') {
      const rum = RUM.test(String(d.rum || '')) ? d.rum : null;
      this.sql.exec('UPDATE spelare SET sedd = ?, rum = ?, namn = ?, lang = ? WHERE vid = ?', nu, rum, namn, lang, vid);
      const mina = this.rader('SELECT s.vid, s.namn, s.sedd, s.rum, (SELECT 1 FROM van v2 WHERE v2.a = s.vid AND v2.b = ?) AS tillbaka FROM van v JOIN spelare s ON s.vid = v.b WHERE v.a = ? ORDER BY s.sedd DESC LIMIT 100', vid, vid);
      const vanner = mina.map((s) => { const van = !!s.tillbaka, online = van && nu - s.sedd < ONLINE_MS; return { kod: s.vid, namn: s.namn, van, online, rum: online ? s.rum : null }; });
      const fragor = this.rader('SELECT s.vid AS kod, s.namn FROM van v JOIN spelare s ON s.vid = v.a WHERE v.b = ? AND NOT EXISTS (SELECT 1 FROM van v2 WHERE v2.a = ? AND v2.b = v.a) LIMIT 20', vid, vid);
      this.sql.exec('DELETE FROM inbj WHERE t < ?', nu - INBJ_MS);
      const inbjudningar = this.rader('SELECT i.id, i.fran AS kod, s.namn, i.rum, i.t FROM inbj i JOIN spelare s ON s.vid = i.fran WHERE i.till = ? ORDER BY i.t DESC LIMIT 5', vid);
      return svar({ ok: true, vanner, fragor, inbjudningar });
    }
    if (p === '/lagg-till') {
      const kod = String(d.kod || '').toUpperCase();
      if (!VID.test(kod) || kod === vid) return svar({ ok: false, fel: 'okänd kod' }, 400);
      const den = this.rad('SELECT vid, namn FROM spelare WHERE vid = ?', kod);
      if (!den) return svar({ ok: false, fel: 'okänd kod' }, 404);
      if (this.rad('SELECT COUNT(*) AS n FROM van WHERE a = ?', vid).n >= 100) return svar({ ok: false, fel: 'högst 100 vänner' }, 429);
      if (this.sparr('till:' + vid, 40, 86400000)) return svar({ ok: false, fel: 'för många i dag' }, 429);
      const nytt = !this.rad('SELECT 1 AS x FROM van WHERE a = ? AND b = ?', vid, kod);
      this.sql.exec('INSERT OR IGNORE INTO van (a, b, t) VALUES (?, ?, ?)', vid, kod, nu);
      const van = this.vanner(vid, kod);
      if (nytt) await this.pusha(kod, van ? 'ja' : 'fraga', { n: namn }, {}, 'van-' + vid);
      return svar({ ok: true, van, namn: den.namn });
    }
    if (p === '/ta-bort') {
      const kod = String(d.kod || '').toUpperCase();
      this.sql.exec('DELETE FROM van WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', vid, kod, kod, vid);
      return svar({ ok: true });
    }
    if (p === '/bjud') {
      const till = String(d.till || '').toUpperCase(), rum = String(d.rum || '').toUpperCase();
      if (!VID.test(till) || !RUM.test(rum)) return svar({ ok: false, fel: 'trasig inbjudan' }, 400);
      if (!this.vanner(vid, till)) return svar({ ok: false, fel: 'inte vänner' }, 403);
      if (this.sparr('bjud:' + vid, 60, 86400000)) return svar({ ok: false, fel: 'för många i dag' }, 429);
      const id = nu.toString(36) + slump(4);
      this.sql.exec('DELETE FROM inbj WHERE till = ? AND fran = ?', till, vid);
      this.sql.exec('INSERT INTO inbj (id, till, fran, rum, t) VALUES (?, ?, ?, ?, ?)', id, till, vid, rum, nu);
      const n = await this.pusha(till, 'bjud', { n: namn, r: rum }, { rum, id }, 'bjud-' + vid);
      return svar({ ok: true, id, skickade: n });
    }
    if (p === '/kvittera') { this.sql.exec('DELETE FROM inbj WHERE id = ? AND till = ?', String(d.id || ''), vid); return svar({ ok: true }); }
    if (p === '/push') {
      const token = String(d.token || '').toLowerCase();
      if (!TOKEN.test(token)) return svar({ ok: false, fel: 'ogiltig token' }, 400);
      this.sql.exec('INSERT OR REPLACE INTO push (token, vid, lang) VALUES (?, ?, ?)', token, vid, lang);
      return svar({ ok: true });
    }
    if (p === '/inne') {
      if (this.sparr('inne:' + vid, 1, SPARR_MS)) return svar({ ok: true, skickade: 0, sparr: true });
      const mina = new Set(this.rader('SELECT token FROM push WHERE vid = ?', vid).map((r) => r.token));
      let n = 0;
      for (const f of this.rader('SELECT v.b AS vid FROM van v WHERE v.a = ? AND EXISTS (SELECT 1 FROM van v2 WHERE v2.a = v.b AND v2.b = ?)', vid, vid)) {
        if (nu - (this.rad('SELECT sedd FROM spelare WHERE vid = ?', f.vid)?.sedd || 0) < ONLINE_MS) continue;   // är redan inne och ser det i spelet
        if (this.rader('SELECT token FROM push WHERE vid = ?', f.vid).some((t) => mina.has(t.token))) continue;   // samma telefon
        n += await this.pusha(f.vid, 'inne', { n: namn }, {}, 'inne-' + vid);
      }
      return svar({ ok: true, skickade: n });
    }
    return svar({ ok: false, fel: 'okänd adress' }, 404);
  }
}

const SIDA = (kod) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Last Fire – ${kod}</title><style>body{font:18px system-ui,sans-serif;background:#0b1016;color:#f4e3c3;text-align:center;padding:48px 16px}
b{font-size:44px;letter-spacing:8px;color:#ffb347;display:block;margin:16px}a{color:#ffb347}</style></head><body>
<h1>🔥 Last Fire: Survive the Night</h1><p>Room code / Rumskod</p><b>${kod}</b>
<p><a href="lastfire://rum/${kod}">Open in the app</a></p><p><a href="https://apps.apple.com/app/id6843512242">App Store</a></p>
<script>location.href = 'lastfire://rum/${kod}';</script></body></html>`;

export default {
  async fetch(req, env) {
    try {
      const url = new URL(req.url);
      if (req.method === 'OPTIONS') return new Response(null, { headers: JSONH });
      const m = /^\/r\/([A-Za-z]{4})$/.exec(url.pathname);
      if (m) return new Response(SIDA(m[1].toUpperCase()), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (req.method !== 'POST' && url.pathname !== '/') return svar({ ok: false, fel: 'bara POST' }, 405);
      const nav = env.NAV.get(env.NAV.idFromName('nav'));
      return nav.fetch(new Request(req.url, { method: req.method, headers: { 'content-type': 'application/json', 'x-ip': req.headers.get('cf-connecting-ip') || '' }, body: req.method === 'POST' ? await req.text() : undefined }));
    } catch (e) {
      return svar({ ok: false, fel: 'serverfel: ' + String(e.message || e).slice(0, 200) }, 500);
    }
  },
};
