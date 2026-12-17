(function(global){
  function checkRows(rows){
    const w=Array.isArray(rows) && rows.length ? rows[0]?.length : 0;
    if(!Array.isArray(rows)||rows.length>5000||w>150||rows.length*w>30000||
       (rows.length&&(!w||!rows.every(r=>Array.isArray(r)&&r.length===w&&r.every(v=>typeof v==='string')))))
      throw new Error('شكل مسودة الجدول غير صالح أو أكبر من حد الحفظ.');
  }
  function checkSheets(sheets,index){
    if(!Array.isArray(sheets)||sheets.length<1||sheets.length>30||!Number.isInteger(index)||index<0||index>=sheets.length)throw new Error('مسودة المصنف غير صالحة.');
    let cells=0;
    for(const sheet of sheets){
      if(typeof sheet?.name!=='string'||sheet.name.length>256||!sheet.rows?.length)throw new Error('مسودة الورقة غير صالحة.');
      checkRows(sheet.rows);cells+=sheet.rows.length*sheet.rows[0].length;
    }
    if(cells>30000)throw new Error('مسودة المصنف أكبر من حد الحفظ.');
  }
  function createDraft(storage,key){
    return {
      read(){return this.readWorkbook()?.rows??null},
      readWorkbook(){
        const raw=storage.getItem(key);
        if(raw===null)return null;
        let data;
        try{data=JSON.parse(raw)}catch{throw new Error('تعذّرت قراءة مسودة الجدول.')}
        if(data?.version===1){checkRows(data.rows);return {rows:data.rows,sheets:[],sheetIndex:0}}
        if(data?.version!==2)throw new Error('تعذّرت قراءة إصدار مسودة الجدول.');
        checkSheets(data.sheets,data.sheetIndex);
        return {rows:data.sheets[data.sheetIndex].rows,sheets:data.sheets,sheetIndex:data.sheetIndex};
      },
      write(rows,sheets=[],sheetIndex=0){
        let raw;
        if(sheets.length){checkSheets(sheets,sheetIndex);raw=JSON.stringify({version:2,sheets,sheetIndex})}
        else{checkRows(rows);raw=JSON.stringify({version:1,rows})}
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
