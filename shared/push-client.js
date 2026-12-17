/* Optional, invitation-only pilot. Never call enable except from a user's tap. */
(function (g) {
 'use strict';
 const apps=new Set(['repetdic','Newiphonetask','Purchased-list']);
 function createPushClient({workerOrigin,vapidPublicKey,app,registration},w=g){
  const u=new URL(workerOrigin);
  if(u.protocol!=='https:'||u.origin!==workerOrigin||!apps.has(app))throw Error('إعدادات التنبيه غير صالحة.');
  if(!/^[A-Za-z0-9_-]{87}$/.test(vapidPublicKey))throw Error('مفتاح التنبيه العام غير صالح.');
  const pub=Uint8Array.from(atob(vapidPublicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  if(pub.length!==65||pub[0]!==4)throw Error('مفتاح التنبيه العام غير صالح.');
  const slot='explapp:push:v1:'+app+':'+u.origin;
  const manager=registration?.pushManager;
  const canEnable=()=>Boolean(w.isSecureContext&&(w.navigator?.standalone===true||w.matchMedia?.('(display-mode: standalone)').matches)&&manager&&w.Notification&&w.PushManager);
  let busy=false;
  function read(){
   const raw=w.localStorage.getItem(slot);
   if(!raw)return null;
   const x=JSON.parse(raw);
   if(!x||typeof x.endpoint!=='string'||!/^[0-9a-f]{64}$/.test(x.token))throw Error('بيانات اشتراك التنبيه غير صالحة.');
   return x;
  }
  async function update(method,data,invite){
   const headers={'Content-Type':'application/json'};
   if(method==='PUT')headers.Authorization='Bearer '+invite;
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),8000);
   try{
    const res=await w.fetch(u.origin+'/subscriptions',{method,headers,body:JSON.stringify(data),signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store'});
    if(!res.ok)throw Error(res.status===401?'رمز التجربة غير صالح.':res.status===409?'التجربة ممتلئة أو الاشتراك مسجل مسبقًا.':'تعذّر تحديث اشتراك التنبيه.');
   }finally{clearTimeout(timer);}
  }
  async function enable({invite,hourUtc}={}){
   if(busy)throw Error('انتظر حتى تنتهي عملية التنبيه الحالية.');
   if(!canEnable())throw Error('افتح التطبيق من شاشة الآيفون الرئيسية لتفعيل التنبيه.');
   if(typeof invite!=='string'||invite.length<32||invite.length>128||!Number.isInteger(hourUtc)||hourUtc<0||hourUtc>23)throw Error('أدخل رمز التجربة وساعة صالحة.');
   busy=true;
   try{
    // No await or network before permission; iOS requires a user gesture.
    if(await w.Notification.requestPermission()!=='granted')throw Error('لم يتم منح الإذن للتنبيهات.');
    let local=read();
    let sub=await manager.getSubscription();
    if(sub&&(!local||local.endpoint!==sub.endpoint))throw Error('يوجد اشتراك محلي مختلف. أوقفه من إعدادات التطبيق أولًا.');
    if(local&&!sub){
     await update('DELETE',local);
     w.localStorage.removeItem(slot);
     local=null;
    }
    if(sub){
     const existing=new Uint8Array(sub.options?.applicationServerKey??[]);
     if(existing.length!==pub.length||!pub.every((b,i)=>existing[i]===b))throw Error('مفتاح الاشتراك تغيّر؛ أوقف التنبيه وأعد تفعيله.');
    }else{
     sub=await manager.subscribe({userVisibleOnly:true,applicationServerKey:pub});
     const token=Array.from(w.crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
     local={endpoint:sub.endpoint,token};
     try{w.localStorage.setItem(slot,JSON.stringify(local));}
     catch(e){await sub.unsubscribe();throw e;}
    }
    // Preserve local control on indeterminate network failure so the same registration can be retried or deleted.
    await update('PUT',{app,hourUtc,token:local.token,subscription:sub.toJSON()},invite);
   }finally{busy=false;}
  }
  async function disable(){
   if(busy)throw Error('انتظر حتى تنتهي عملية التنبيه الحالية.');
   busy=true;
   try{
    const local=read();
    if(!local)return {serverRemoved:true};
    let serverRemoved=false;
    try{await update('DELETE',local);serverRemoved=true;}catch{/* retained for retry */}
    const sub=await manager.getSubscription();
    if(sub?.endpoint===local.endpoint&&!(await sub.unsubscribe()))throw Error('تعذّر إلغاء التنبيه على هذا الجهاز.');
    if(serverRemoved)w.localStorage.removeItem(slot);
    return {serverRemoved};
   }finally{busy=false;}
  }
  return Object.freeze({canEnable,enable,disable});
 }
 const api={createPushClient};
 if(typeof module==='object'&&module.exports)module.exports=api;else g.ExplAppPush=Object.freeze(api);
})(globalThis);
