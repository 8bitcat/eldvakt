// Visar TestFlight-byggena för Eldvakt och om Apple har behandlat dem klart.  node app/tools/asc-bygge.mjs [--vanta]
import fs from 'fs';
import crypto from 'crypto';
const APP = '6843512242', ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53';
const p8 = fs.readFileSync('C:/Users/palss/Downloads/AuthKey_94H7H2CY53.p8', 'utf8');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const jwt = () => { const now = Math.floor(Date.now() / 1000); const h = b64({ alg: 'ES256', kid: KID, typ: 'JWT' }), p = b64({ iss: ISS, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' }); return `${h}.${p}.${crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key: p8, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`; };
const get = async (p) => { const r = await fetch('https://api.appstoreconnect.apple.com' + p, { headers: { Authorization: `Bearer ${jwt()}` } }); if (!r.ok) throw new Error(`${p} → ${r.status}`); return r.json(); };
const vanta = process.argv.includes('--vanta');
for (let i = 0; i < (vanta ? 80 : 1); i++) {
  const j = await get(`/v1/builds?filter[app]=${APP}&sort=-uploadedDate&limit=5&include=buildBetaDetail`);
  const rows = j.data.map((b) => { const d = (j.included || []).find((x) => x.id === b.relationships?.buildBetaDetail?.data?.id); return `bygge ${b.attributes.version}: ${b.attributes.processingState}, internt ${d?.attributes?.internalBuildState || '?'}`; });
  if (!vanta || (j.data[0] && j.data[0].attributes.processingState !== 'PROCESSING')) { console.log(rows.join('\n') || 'inga byggen syns hos Apple än'); if (!vanta || j.data[0]) break; }
  await new Promise((r) => setTimeout(r, 30000));
}
