(function(root){
'use strict';
const LIMIT=4*1024*1024,FORMAT='explapp-table-project';
const enc=new TextEncoder();
function safeRows(rows,allowEmpty){
 if(!Array.isArray(rows)||rows.length>5000||(!allowEmpty&&!rows.length))throw new Error('عدد صفوف المشروع غير صالح.');
 if(!rows.length)return 0;
 const w=rows[0]?.length;
 if(!w||w>150||rows.length*w>30000||!rows.every(r=>Array.isArray(r)&&r.length===w&&r.every(v=>typeof v==='string')))throw new Error('شكل خلايا المشروع غير صالح.');
 return rows.length*w;
}
function normalize(value){
 const title=typeof value?.title==='string'?value.title.trim():'';
 if(!title||title.length>80)throw new Error('أدخل اسم مشروع من 1 إلى 80 حرفًا.');
 const w=value?.workbook;
 if(!w||!Array.isArray(w.sheets)||w.sheets.length>30||!Number.isInteger(w.sheetIndex))throw new Error('بنية المصنف غير صالحة.');
 safeRows(w.rows,true);
 if(!w.sheets.length){if(w.sheetIndex!==0)throw new Error('رقم الورقة غير صالح.');}
 else{
  if(w.rows.length||w.sheetIndex<0||w.sheetIndex>=w.sheets.length)throw new Error('رقم الورقة غير صالح.');
  let n=0;
  for(const s of w.sheets){if(typeof s?.name!=='string'||s.name.length>256)throw new Error('اسم الورقة غير صالح.');n+=safeRows(s.rows,false);}
  if(n>30000)throw new Error('عدد خلايا المصنف أكبر من حد المشروع.');
 }
 return {title,workbook:{rows:w.rows,sheets:w.sheets.map(s=>({name:s.name,rows:s.rows})),sheetIndex:w.sheetIndex}};
}
function encode(value){
 const v=normalize(value);
 const raw=JSON.stringify({format:FORMAT,version:1,...v});
 if(enc.encode(raw).length>LIMIT)throw new Error('حجم المشروع أكبر من 4 ميغابايت. صدّره بصيغة Excel لحفظه.');
 return raw;
}
function decode(raw){
 if(typeof raw!=='string'||raw.length>LIMIT||enc.encode(raw).length>LIMIT)throw new Error('حجم المشروع أكبر من 4 ميغابايت.');
 let v;
 try{v=JSON.parse(raw)}catch{throw new Error('الملف ليس نسخة مشروع صالحة.');}
 if(v?.format!==FORMAT||v.version!==1)throw new Error('تنسيق ملف المشروع غير مدعوم.');
 return normalize(v);
}
function createStore(factory=root.indexedDB){
 let opening;
 function open(){
  if(!factory)return Promise.reject(new Error('حفظ المشاريع غير متاح في هذا المتصفح.'));
  if(!opening){
   opening=new Promise((resolve,reject)=>{
    const r=factory.open('explapp-smart-table-projects',1);let blocked=false;
    r.onupgradeneeded=()=>{r.result.createObjectStore('catalog',{keyPath:'id'});r.result.createObjectStore('books');};
    r.onblocked=()=>{blocked=true;reject(new Error('أغلق تبويبات التطبيق الأخرى ثم أعد المحاولة.'));};
    r.onerror=()=>reject(r.error);
    r.onsuccess=()=>{const db=r.result;if(blocked){db.close();return;}db.onversionchange=()=>{db.close();opening=null;};resolve(db);};
   }).catch(e=>{opening=null;throw e;});
  }
  return opening;
 }
 async function tx(stores,mode,run){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const t=db.transaction(stores,mode);
   let result, failure;
   const set=x=>{result=x;};
   const abort=e=>{failure=e;try{t.abort()}catch{}};
   t.oncomplete=()=>resolve(result);
   t.onabort=()=>reject(failure||t.error||new Error('تعذّر إتمام عملية التخزين.'));
   try{run(t,set,abort)}catch(e){abort(e);}
  });
 }
 function id(){
  if(root.crypto?.randomUUID)return root.crypto.randomUUID();
  if(!root.crypto?.getRandomValues)throw new Error('تعذّر إنشاء معرّف آمن للمشروع.');
  return Array.from(root.crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 }
 function fileResult(r,meta){
  if(typeof r!=='string')throw new Error('بيانات المشروع غير متاحة.');
  const data=decode(r);
  if(data.title!==meta.title)throw new Error('تعذّرت مطابقة بيانات المشروع.');
  return {...meta,workbook:data.workbook};
 }
 return {
  list:()=>tx(['catalog'],'readonly',(t,set)=>{const r=t.objectStore('catalog').getAll();r.onsuccess=()=>set(r.result.sort((a,b)=>b.updated-a.updated||a.title.localeCompare(b.title)));}),
  async get(key){
   const pair=await tx(['catalog','books'],'readonly',(t,set)=>{
    const m=t.objectStore('catalog').get(key),b=t.objectStore('books').get(key);
    set({m,b});
   });
   return pair.m.result?fileResult(pair.b.result,pair.m.result):null;
  },
  async save(value,previous=null){
   const raw=encode(value),data=decode(raw);
   const key=previous?.id||id(), updated=Date.now();
   return tx(['catalog','books'],'readwrite',(t,set,abort)=>{
    const cat=t.objectStore('catalog'),book=t.objectStore('books');
    function commit(rev){
      const meta={id:key,title:data.title,rev,updated};
      if(previous){cat.put(meta);book.put(raw,key);}else{cat.add(meta);book.add(raw,key);}
      set(meta);
    }
    if(!previous){commit(1);return;}
    const r=cat.get(key);
    r.onsuccess=()=>{
      if(!r.result||r.result.rev!==previous.rev){abort(new Error('تغيّر المشروع في نافذة أخرى. لم تُستبدل بياناته؛ احفظ عملك كنسخة جديدة.'));return;}
      try{commit(r.result.rev+1);}catch(e){abort(e);}
    };
   });
  }
 };
}
const api={LIMIT,encode,decode,createStore};
if(typeof module==='object'&&module.exports)module.exports=api;else root.TableProjects=api;
})(globalThis);
