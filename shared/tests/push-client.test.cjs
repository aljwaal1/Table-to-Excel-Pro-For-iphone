const {strict:assert}=require('node:assert');
const {test}=require('node:test');
const {createPushClient}=require('../push-client.js');
const endpoint='https://web.push.apple.com/example';
const key=Buffer.concat([Buffer.from([4]),Buffer.alloc(64,3)]).toString('base64url');
function rig({deny=false,offline=false}={}){
 const log=[],map=new Map();
 let current=null;
 const subscription={
  endpoint,options:{applicationServerKey:Buffer.from(key,'base64url')},
  toJSON:()=>({endpoint,keys:{}}),
  unsubscribe:async()=>{log.push('unsubscribe');current=null;return true;}
 };
 const manager={getSubscription:async()=>current,subscribe:async()=>{log.push('subscribe');current=subscription;return current;}};
 const deps={
  Notification:{requestPermission:()=>{log.push('permission');return Promise.resolve(deny?'denied':'granted');}},
  PushManager:function(){},
  isSecureContext:true,navigator:{standalone:true},
  fetch:async(url,init)=>{log.push([url,init]);if(offline)throw Error('offline');return new Response(null,{status:204});},
  crypto:require('node:crypto').webcrypto,
  localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
 };
 const c=createPushClient({workerOrigin:'https://push.example.com',vapidPublicKey:key,app:'repetdic',registration:{pushManager:manager}},deps);
 return {c,map,log};
}
test('requests permission synchronously from the click, does not store invite, and revokes remote before local',async()=>{
 const {c,map,log}=rig();
 const pending=c.enable({invite:'i'.repeat(48),hourUtc:9});
 assert.deepEqual(log,['permission']);await pending;
 assert.equal(log[1],'subscribe');assert.equal(log[2][1].method,'PUT');
 assert.equal(log[2][1].redirect,'error');
 assert.equal([...map.values()].length,1);assert.doesNotMatch([...map.values()][0],/iiii/);
 await c.disable();assert.equal(log[3][1].method,'DELETE');assert.equal(log[4],'unsubscribe');
 assert.equal(map.size,0);
});
test('denied permission never contacts worker or creates a subscription',async()=>{
 const {c,map,log}=rig({deny:true});
 await assert.rejects(c.enable({invite:'i'.repeat(48),hourUtc:9}),/الإذن/);
 assert.deepEqual(log,['permission']);assert.equal(map.size,0);
});
test('transport failure retains deletion token; off still attempts to stop local delivery',async()=>{
 const {c,map,log}=rig({offline:true});
 await assert.rejects(c.enable({invite:'i'.repeat(48),hourUtc:9}),/offline/);
 assert.equal(map.size,1);
 const outcome=await c.disable();
 assert.deepEqual(outcome,{serverRemoved:false});assert.equal(log.at(-1),'unsubscribe');
 assert.equal(map.size,1);
});
