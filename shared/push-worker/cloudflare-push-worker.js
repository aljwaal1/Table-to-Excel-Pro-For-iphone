import { buildPushPayload } from '@block65/webcrypto-web-push';

const MESSAGES = Object.freeze({
  repetdic: { title: 'مراجعة الكلمات', body: 'حان موعد مراجعة كلماتك.', action: 'review' },
  Newiphonetask: { title: 'مهام اليوم', body: 'افتح التطبيق لمراجعة مهامك.', action: '' },
  'Purchased-list': { title: 'قائمة المشتريات', body: 'افتح التطبيق لمراجعة قائمتك.', action: '' },
});
const hosts = new Set(['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com']);
const encoder = new TextEncoder();
const hourMs = 3600000;
const maxIntake = 4096;
function isEndpoint(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && hosts.has(u.hostname) && !u.port &&
      !u.username && !u.password && !u.search && !u.hash && u.pathname !== '/' && u.href === raw;
  } catch { return false; }
}
const localToken = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
const key = (s,n) => typeof s === 'string' && s.length === n && /^[A-Za-z0-9_-]+$/.test(s);
const digest = async s => new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
const hashToken = async s => Array.from(await digest(s),b=>b.toString(16).padStart(2,'0')).join('');
async function validInvite(req, invite) {
  const supplied = req.headers.get('Authorization') ?? '';
  if (typeof invite !== 'string' || invite.length < 32 || supplied.length > 256) return false;
  const [a,b] = await Promise.all([digest(supplied),digest('Bearer '+invite)]);
  let diff = 0;
  for (let i=0;i<a.length;i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function body(req) {
  if (req.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json' || !req.body) return null;
  const reader = req.body.getReader();
  const data = new Uint8Array(maxIntake);
  let used = 0;
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      if (used + value.length > maxIntake) { await reader.cancel(); return null; }
      data.set(value,used);
      used += value.length;
    }
    const x = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(0,used)));
    return x && typeof x === 'object' && !Array.isArray(x) ? x : null;
  } catch { return null; }
  finally { reader.releaseLock(); }
}
export async function handle(req, env) {
  const origin = req.headers.get('Origin');
  if (!origin || origin !== env.PUSH_ORIGIN) return new Response(null,{status:403});
  const finish = status => new Response(null,{status,headers:{
    'Access-Control-Allow-Origin':origin,
    'Access-Control-Allow-Methods':'PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':'Authorization, Content-Type',
    'Cache-Control':'no-store','Vary':'Origin',
  }});
  if (new URL(req.url).pathname !== '/subscriptions') return finish(404);
  if (req.method === 'OPTIONS') return finish(204);
  if (req.method !== 'PUT' && req.method !== 'DELETE') return finish(405);
  if (req.method === 'PUT' && !(await validInvite(req,env.PILOT_INVITE))) return finish(401);
  const payload = await body(req);
  if (!payload || !localToken(payload.token)) return finish(400);
  try {
    if (req.method === 'DELETE') {
      if (!isEndpoint(payload.endpoint)) return finish(400);
      await env.PUSH_DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND token_hash = ?')
        .bind(payload.endpoint,await hashToken(payload.token)).run();
      return finish(204);
    }
    const {app,hourUtc,subscription} = payload;
    const {endpoint,keys:p} = subscription ?? {};
    if (!Object.hasOwn(MESSAGES,app) || !Number.isInteger(hourUtc) || hourUtc<0 || hourUtc>23 ||
        !isEndpoint(endpoint) || !key(p?.p256dh,87) || !key(p?.auth,22)) return finish(400);
    // One atomic statement: maximum 20 registrations; only owner can edit an existing row.
    const result = await env.PUSH_DB.prepare(`INSERT INTO push_subscriptions(endpoint,app,token_hash,p256dh,auth,hour_utc)
      SELECT ?1,?2,?3,?4,?5,?6 WHERE (SELECT count(*) FROM push_subscriptions) < 20
        OR EXISTS (SELECT 1 FROM push_subscriptions WHERE endpoint = ?1)
      ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh, auth=excluded.auth, hour_utc=excluded.hour_utc
      WHERE push_subscriptions.token_hash=excluded.token_hash AND push_subscriptions.app=excluded.app`)
      .bind(endpoint,app,await hashToken(payload.token),p.p256dh,p.auth,hourUtc).run();
    return finish(result.meta.changes ? 204 : 409);
  } catch { return finish(503); }
}
export async function sendDue(env, scheduledAt, send=fetch) {
  // A pilot only: 20 recipients worldwide at most. Never accept custom notification texts or URLs.
  if (![env.VAPID_SUBJECT,env.VAPID_PUBLIC_KEY,env.VAPID_PRIVATE_KEY].every(x=>typeof x==='string'&&x)) {
    throw new Error('Push sender is not configured');
  }
  const slot = Math.floor(scheduledAt / hourMs);
  const hour = new Date(scheduledAt).getUTCHours();
  const {results} = await env.PUSH_DB.prepare('SELECT * FROM push_subscriptions WHERE hour_utc = ? AND last_slot < ? LIMIT 20')
    .bind(hour,slot).all();
  let accepted=0, failed=0, removed=0;
  for (const row of results) {
    if (!isEndpoint(row.endpoint) || !Object.hasOwn(MESSAGES,row.app)) continue;
    try {
      const sub = {endpoint:row.endpoint,expirationTime:null,keys:{p256dh:row.p256dh,auth:row.auth}};
      const init = await buildPushPayload({data:MESSAGES[row.app],options:{ttl:1800,urgency:'normal',topic:'explapp-daily'}},
        sub,{subject:env.VAPID_SUBJECT,publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY});
      // Claim current UTC day before sending. Retries in the same day never duplicate.
      const dayStart=slot-hour;
      const claim = await env.PUSH_DB.prepare('UPDATE push_subscriptions SET last_slot = ? WHERE endpoint = ? AND token_hash = ? AND hour_utc = ? AND last_slot < ?')
        .bind(slot,row.endpoint,row.token_hash,hour,dayStart).run();
      if (!claim.meta.changes) continue;
      const res = await send(row.endpoint,{...init,redirect:'error',signal:AbortSignal.timeout(5000)});
      if (res.status===404 || res.status===410) {
        await env.PUSH_DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND token_hash = ? AND last_slot = ?')
          .bind(row.endpoint,row.token_hash,slot).run();
        removed++;
      } else if (res.ok) accepted++;
      else failed++;
      if (res.body) await res.body.cancel();
    } catch { failed++; }
  }
  return {accepted,failed,removed};
}
export default {
  fetch:handle,
  async scheduled(controller,env) {
    // Only counts appear in logs: never endpoints, keys, device tokens, or content.
    console.log(JSON.stringify(await sendDue(env,controller.scheduledTime)));
  },
};
