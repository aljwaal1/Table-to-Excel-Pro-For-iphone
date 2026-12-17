/**
 * ExplApp shared client-side foundation. No dependencies, telemetry or backend.
 * A consumer supplies its own collection schema and explicitly stages imports.
 */
(function(g){
'use strict';
const MAX_BYTES=4*1024*1024,MAX_ROWS=10000;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const encode=v=>new TextEncoder().encode(v).byteLength;
const TOKEN=/^[a-z][a-z0-9-]{1,47}$/;
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const blocked=new Set(['__proto__','prototype','constructor']);
function safe(value,depth=0){
 if(depth>24)throw Error('بنية السجل أعمق من الحد المسموح.');
 if(value==null||typeof value==='string'||typeof value==='boolean'||Number.isFinite(value))return;
 if(Array.isArray(value)){for(const e of value)safe(e,depth+1);return;}
 if(!object(value))throw Error('بنية بيانات غير صالحة.');
 for(const k of Object.keys(value)){if(blocked.has(k))throw Error('مفتاح غير صالح في ملف النسخة.');safe(value[k],depth+1);}
}
function contract(app,collection,version,validate){
 if(!TOKEN.test(app)||!TOKEN.test(collection)||!Number.isSafeInteger(version)||version<1||typeof validate!=='function')throw Error('إعداد قاعدة البيانات غير صالح.');
}
function verifiedRows(rows,validate){
 if(!Array.isArray(rows)||rows.length>MAX_ROWS)throw Error('عدد السجلات يتجاوز الحد أو أن القائمة غير صالحة.');
 const seen=new Set();
 for(const row of rows){
  safe(row);
  if(!object(row)||typeof row.id!=='string'||!ID.test(row.id)||seen.has(row.id)||validate(row)!==true)throw Error('سجل غير مطابق أو معرّف مكرر.');
  seen.add(row.id);
 }
}
function pack(rows,{app,collection,version,validate},now=new Date()){
 contract(app,collection,version,validate);verifiedRows(rows,validate);
 const json=JSON.stringify({format:'explapp-backup',app,collection,version,exportedAt:now.toISOString(),rows});
 if(encode(json)>MAX_BYTES)throw Error('النسخة أكبر من الحد المسموح.');
 return json;
}
function unpack(json,{app,collection,version,validate}){
 contract(app,collection,version,validate);
 if(typeof json!=='string'||json.length>MAX_BYTES||encode(json)>MAX_BYTES)throw Error('ملف النسخة غير صالح أو أكبر من الحد.');
 let input;try{input=JSON.parse(json)}catch{throw Error('ملف JSON غير صالح.')}
 if(!object(input)||input.format!=='explapp-backup'||input.app!==app||input.collection!==collection||input.version!==version)throw Error('النسخة تخص تطبيقًا أو مجموعة بيانات أو إصدارًا مختلفًا.');
 safe(input);verifiedRows(input.rows,validate);return input.rows;
}
function createStorage({app,collection,version=1,validate,indexedDB=g.indexedDB}){
 contract(app,collection,version,validate);
 const spec={app,collection,version,validate};
 let pending;
 function open(){
  if(!indexedDB)return Promise.reject(Error('التخزين المحلي غير متاح.'));
  if(!pending)pending=new Promise((resolve,reject)=>{
   const req=indexedDB.open('explapp:'+app+':'+collection+':v'+version,1);let settled=false;
   req.onupgradeneeded=()=>req.result.createObjectStore('items',{keyPath:'id'});
   req.onblocked=()=>{settled=true;reject(Error('أغلق النسخ الأخرى من التطبيق ثم حاول مجددًا.'))};
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{
    const db=req.result;if(settled){db.close();return;}
    db.onversionchange=()=>{db.close();pending=null};
    db.onclose=()=>{pending=null};resolve(db);
   };
  }).catch(e=>{pending=null;throw e});
  return pending;
 }
 async function transaction(mode,fn){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('items',mode);let result,fault;
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(fault||tx.error||Error('لم تُحفظ التغييرات.'));
   try{fn(tx.objectStore('items'),v=>{result=v},(e)=>{fault=e;tx.abort()})}
   catch(e){fault=e;tx.abort()}
  });
 }
 const readAll=()=>transaction('readonly',(store,done)=>{const q=store.getAll();q.onsuccess=()=>done(q.result)});
 async function write(rows,mode,allowOverwrite=false){
  if(rows.length===0&&mode==='merge')return 0;
  return transaction('readwrite',(store,done,fail)=>{
   const q=store.getAll();q.onsuccess=()=>{
    try{
     const next=mode==='replace'?new Map():new Map(q.result.map(r=>[r.id,r]));
     for(const r of rows){
      if(!allowOverwrite&&next.has(r.id)&&JSON.stringify(next.get(r.id))!==JSON.stringify(r))throw Error('تعارض مع سجل موجود. لم تتغيّر بياناتك.');
      next.set(r.id,r);
     }
     // Capacity validation happens inside the same write transaction.
     pack(Array.from(next.values()),spec);
     if(mode==='replace')store.clear();
     for(const r of rows)store.put(r);
     done(rows.length);
    }catch(e){fail(e)}
   };
  });
 }
 return Object.freeze({
  list:readAll,
  put(row){const rows=unpack(pack([row],spec),spec);return write(rows,'merge',true);},
  async exportJSON(){return pack(await readAll(),spec)},
  async inspect(file){if(!file||file.size>MAX_BYTES)throw Error('النسخة أكبر من الحد المسموح.');const rows=unpack(await file.text(),spec);return {count:rows.length}},
  async importJSON(file,{mode='merge',confirmed=false}={}){
   if(mode!=='merge'&&mode!=='replace')throw Error('طريقة الاستيراد غير صالحة.');
   if(mode==='replace'&&confirmed!==true)throw Error('يلزم تأكيد استبدال البيانات.');
   if(!file||file.size>MAX_BYTES)throw Error('النسخة أكبر من الحد المسموح.');
   return write(unpack(await file.text(),spec),mode);
  },
  remove(id){if(typeof id!=='string'||!ID.test(id))throw Error('معرّف سجل غير صالح.');return transaction('readwrite',store=>store.delete(id))},
  async close(){if(pending)(await pending).close();pending=null;}
 });
}
function deliverFile(file,nav=g.navigator,doc=g.document){
 const payload={files:[file]};
 if(typeof nav?.share==='function'&&typeof nav?.canShare==='function'&&nav.canShare(payload)){
  return nav.share(payload).then(()=> 'shared',e=>{if(e?.name==='AbortError')return 'cancelled';throw e});
 }
 if(!doc)throw Error('التنزيل غير متاح هنا.');
 const a=doc.createElement('a'),url=URL.createObjectURL(file);
 a.href=url;a.download=file.name;doc.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
 return Promise.resolve('downloaded');
}
function shortcutAction(url,allowed){
 const u=new URL(url), params=u.searchParams.getAll('action');
 return params.length===1&&Array.isArray(allowed)&&allowed.includes(params[0])?params[0]:null;
}
const api={createStorage,pack,unpack,deliverFile,shortcutAction,MAX_BYTES};
if(typeof module==='object'&&module.exports)module.exports=api;else g.ExplAppCore=Object.freeze(api);
})(globalThis);

