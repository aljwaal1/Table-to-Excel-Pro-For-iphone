(function(global){
  function checkRows(rows){
    const w=Array.isArray(rows) && rows.length ? rows[0]?.length : 0;
    if(!Array.isArray(rows)||rows.length>5000||w>150||rows.length*w>30000||
       (rows.length&&(!w||!rows.every(r=>Array.isArray(r)&&r.length===w&&r.every(v=>typeof v==='string')))))
      throw new Error('شكل مسودة الجدول غير صالح أو أكبر من حد الحفظ.');
  }
  function createDraft(storage,key){
    return {
      read(){
        const raw=storage.getItem(key);
        if(raw===null)return null;
        let data;
        try{data=JSON.parse(raw)}catch{throw new Error('تعذّرت قراءة مسودة الجدول.')}
        if(data?.version!==1)throw new Error('تعذّرت قراءة إصدار مسودة الجدول.');
        checkRows(data.rows);
        return data.rows;
      },
      write(rows){
        checkRows(rows);
        const raw=JSON.stringify({version:1,rows});
        if(raw.length>1500000)throw new Error('مسودة الجدول كبيرة. صدّرها لحفظها.');
        storage.setItem(key,raw);
      },
      clear(){storage.removeItem(key)}
    };
  }
  const api={createDraft};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else global.tableDraft=api;
})(globalThis);
