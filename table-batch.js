(function(g){
 const MAX_FILES=10, MAX_FILE=25*1024*1024, MAX_TOTAL=75*1024*1024;
 const MAX_CELLS=30000;
 async function collect(files,read,progress=()=>{}){
  if(files.length>MAX_FILES||files.reduce((n,f)=>n+(f.size||0),0)>MAX_TOTAL)throw Error('اختر حتى 10 ملفات بإجمالي لا يزيد على 75 MB.');
  const sheets=[],failed=[];let used=0;
  for(const [i,f] of files.entries()){
   progress(i+1,files.length);
   try{
    if(f.size>MAX_FILE)throw Error('الحد الأقصى 25 MB للصورة.');
    const {data:rows}=await read(f);
    if(!rows.some(r=>r.some(s=>String(s??'').trim())))throw Error('لم تظهر خلايا قابلة للقراءة.');
    const cells=rows.length*rows[0].length;
    if(used+cells>MAX_CELLS)throw Error('تم بلوغ حد الخلايا في الدفعة.');
    used+=cells;
    sheets.push({name:(f.name||'صورة '+(i+1)).replace(/\.[^.]+$/,''),rows});
   }catch(error){failed.push({name:f.name||'صورة '+(i+1),error:error.message||'تعذّرت القراءة.'});}
  }
  return {sheets,failed};
 }
 function merge(sheets){
  if(!sheets.length)return [];
  const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const first=sheets[0].rows[0],w=Math.max(...sheets.map(s=>s.rows[0].length));
  const rows=sheets.flatMap((s,i)=>i&&same(s.rows[0],first)?s.rows.slice(1):s.rows);
  if(rows.length>5000||rows.length*w>MAX_CELLS)throw Error('الدمج يتجاوز حد الخلايا؛ اختر التصدير إلى أوراق منفصلة.');
  return rows.map(r=>Array.from({length:w},(_,i)=>r[i]??''));
 }
 const api={collect,merge,MAX_FILES,MAX_TOTAL};
 if(typeof module==='object'&&module.exports)module.exports=api;else g.TableBatch=api;
})(globalThis);
