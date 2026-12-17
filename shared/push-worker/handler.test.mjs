import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createECDH, randomBytes } from 'node:crypto';
import { handle, sendDue } from './cloudflare-push-worker.js';

const origin='https://aljwaal1.github.io', app='https://push.example.com';
const token='a'.repeat(64), invite='z'.repeat(48);
const { privateKey }=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const jwk=privateKey.export({format:'jwk'});
const vapidPublic=Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,'base64url'),Buffer.from(jwk.y,'base64url')]).toString('base64url');
const client=createECDH('prime256v1'); client.generateKeys();
const endpoint='https://web.push.apple.com/fixture';
const sub={endpoint,keys:{p256dh:client.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
function req(data,opts={}){
 return new Request(app+'/subscriptions',{method:opts.method??'PUT',headers:{Origin:opts.origin??origin,'Content-Type':'application/json','Authorization':'Bearer '+(opts.invite??invite)},body:JSON.stringify(data)});
}
const data={app:'repetdic',hourUtc:9,token,subscription:sub};
const env={PUSH_ORIGIN:origin,PILOT_INVITE:invite,VAPID_SUBJECT:'mailto:example@example.com',VAPID_PUBLIC_KEY:vapidPublic,VAPID_PRIVATE_KEY:jwk.d};
test('rejects unapproved Origin, wrong invitation, unknown apps and unsupported endpoint origins before touching storage',async()=>{
 assert.equal((await handle(req(data,{origin:'https://example.com'}),env)).status,403);
 assert.equal((await handle(req(data,{invite:'wrong'}),env)).status,401);
 assert.equal((await handle(req({...data,app:'gold'}),env)).status,400);
 assert.equal((await handle(req({...data,subscription:{...sub,endpoint:'https://web.push.apple.com.example.com/fixture'}}),env)).status,400);
});
test('preflight permits only configured app origin',async()=>{
 const res=await handle(new Request(app+'/subscriptions',{method:'OPTIONS',headers:{Origin:origin}}),env);
 assert.equal(res.status,204);assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
});
test('register stores only hashed removal token and minimal subscription data',async()=>{
 let args;
 const cfg={...env,PUSH_DB:{prepare:()=>({bind:(...v)=>{args=v;return {run:async()=>({meta:{changes:1}})};}})}};
 const res=await handle(req(data),cfg);
 assert.equal(res.status,204);
 assert.equal(args[0],endpoint);assert.equal(args[1],'repetdic');
 assert.match(args[2],/^[0-9a-f]{64}$/);assert.notEqual(args[2],token);
 assert.deepEqual(args.slice(3),[sub.keys.p256dh,sub.keys.auth,9]);
});
test('deletion does not require invitation and is limited to the endpoint/token pair',async()=>{
 let sql,args;
 const cfg={...env,PUSH_DB:{prepare:s=>{sql=s;return {bind:(...v)=>{args=v;return {run:async()=>({})};}};}}};
 assert.equal((await handle(req({endpoint,token},{method:'DELETE',invite:'wrong'}),cfg)).status,204);
 assert.match(sql,/WHERE endpoint = \? AND token_hash = \?/);assert.equal(args[0],endpoint);assert.notEqual(args[1],token);
});
test('hourly batch encrypts request, blocks redirect, deduplicates and removes expired subscriptions',async()=>{
 const slot=Date.UTC(2026,11,17,9)/3600000;
 let last=-1, sends=0,deleted=0;
 const cfg={...env,PUSH_DB:{prepare:sql=>({bind:()=>({
  all:async()=>({results:[{endpoint,app:'repetdic',p256dh:sub.keys.p256dh,auth:sub.keys.auth,token_hash:'hash'}]}),
  run:async()=>{if(sql.startsWith('UPDATE')){if(last===slot)return {meta:{changes:0}};last=slot;return {meta:{changes:1}};}deleted++;return {};}
 })})}};
 const send=async(url,init)=>{sends++;assert.equal(url,endpoint);assert.equal(init.redirect,'error');
  assert.equal(new Headers(init.headers).get('Content-Encoding'),'aes128gcm');assert.ok(init.body.byteLength>100);
  return new Response(null,{status:410});
 };
 await sendDue(cfg,slot*3600000,send);await sendDue(cfg,slot*3600000,send);
 assert.equal(sends,1);assert.equal(deleted,1);
});

test('SQLite schema enforces capacity, ownership, daily dedup and removal',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {readFileSync}=await import('node:fs');
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 const DB={prepare:(sql)=>({bind:(...values)=>{
  const isNumbered=sql.includes('?1'), st=db.prepare(sql);
  const args=isNumbered?[Object.fromEntries(values.map((v,i)=>['?'+(i+1),v]))]:values;
  return {run:async()=>({meta:{changes:st.run(...args).changes}}),all:async()=>({results:st.all(...args)})};
 }})};
 const cfg={...env,PUSH_DB:DB};
 const payload=(i,secret=token,hourUtc=9)=>({...data,token:secret,hourUtc,subscription:{...sub,endpoint:endpoint+'-'+i}});
 for(let i=0;i<20;i++)assert.equal((await handle(req(payload(i)),cfg)).status,204);
 assert.equal((await handle(req(payload(20)),cfg)).status,409);
 assert.equal((await handle(req(payload(0,'b'.repeat(64))),cfg)).status,409);
 const now=Date.UTC(2026,11,17,9);
 let seen=0;
 const send=async()=>{seen++;return new Response(null,{status:201});};
 assert.deepEqual(await sendDue(cfg,now,send),{accepted:20,failed:0,removed:0});
 assert.equal((await handle(req(payload(0,token,10)),cfg)).status,204);
 assert.deepEqual(await sendDue(cfg,now+3600000,send),{accepted:0,failed:0,removed:0});
 assert.equal(seen,20);
 const target=payload(0).subscription.endpoint;
 await handle(req({token:'b'.repeat(64),endpoint:target},{method:'DELETE'}),cfg);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get().n,20);
 await handle(req({token,endpoint:target},{method:'DELETE'}),cfg);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get().n,19);
 assert.equal((await handle(req(payload(20)),cfg)).status,204);
 db.close();
});
