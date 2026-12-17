((root,factory)=>{const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TableVision=api;})(globalThis,()=>{
  'use strict';
  const MAX_IMAGE=4*1024*1024, MAX_RESPONSE=1024*1024;
  function validate(rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>300)throw Error('عدد الصفوف غير صالح.');
    const width=rows[0]?.length;
    if(!Number.isInteger(width)||width<1||width>50||rows.length*width>5000||!rows.every(row=>Array.isArray(row)&&row.length===width&&row.every(cell=>typeof cell==='string'&&cell.length<=1000))||!rows.some(row=>row.some(cell=>cell.trim()))) throw Error('الجدول المستلم غير صالح.');
    return rows;
  }
  async function readBounded(response){
    if(!response.body)throw Error('الرد فارغ.');
    const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0, output='';
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_RESPONSE)throw Error('حجم الرد أكبر من المسموح.');output+=decoder.decode(value,{stream:true});}return output+decoder.decode();}
    finally{void reader.cancel().catch(()=>{});}
  }
  async function extract({endpoint,token,image,approved,fetcher=globalThis.fetch}={}){
    if(approved!==true)throw Error('يجب تأكيد إرسال الصورة أولًا.');
    const url=new URL(endpoint);
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('أدخل رابط HTTPS آمنًا دون بيانات دخول أو معلمات.');
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{32,256}$/.test(token))throw Error('أدخل رمز وصول صالحًا للخادم، لا مفتاح المزوّد.');
    if(!(image instanceof Blob)||image.type!=='image/jpeg'||image.size<4||image.size>MAX_IMAGE)throw Error('الصورة غير صالحة أو تتجاوز 4 ميغابايت.');
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),60000);
    try {
      const response=await fetcher(url.href,{method:'POST',body:image,signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'image/jpeg'},credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
      if(response.status===401||response.status===403)throw Error('رُفض الاتصال. راجع رمز الوصول وإعدادات الخادم.');
      if(response.status===429)throw Error('تم بلوغ حد الاستخدام. حاول لاحقًا.');
      if(!response.ok)throw Error('تعذّر استخراج الجدول عبر الخادم.');
      return validate(JSON.parse(await readBounded(response)).rows);
    } catch(error){if(controller.signal.aborted)throw Error('انتهت مهلة القراءة. يمكنك العودة إلى القراءة المحلية.');if(error instanceof SyntaxError)throw Error('أرسل الخادم نتيجة غير صالحة.');throw error;}
    finally{clearTimeout(timeout);}
  }
  return {extract,validate,readBounded,MAX_IMAGE};
});
