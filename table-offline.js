(function(root){
  'use strict';
  const CACHE='smart-table-engine-local-v1';
  const PATH='vendor/v1/';
  const ASSETS=Object.freeze(Object.fromEntries([
    'ocr/tesseract.min.js',
    'ocr/worker.min.js',
    'core/tesseract-core-lstm.wasm.js',
    'core/tesseract-core-simd-lstm.wasm.js',
    'lang/ara.traineddata.gz',
    'lang/eng.traineddata.gz',
    'excel/exceljs.min.js',
    'word/mammoth.browser.min.js',
    'pdf/pdf.min.mjs',
    'pdf/pdf.worker.min.mjs',
  ].map(name=>[name,'./'+PATH+name])));
  const key=(name,base)=>new URL(PATH+name,base).href;
  function createOffline({open,fetcher,controller,base}){
    const entries=Object.entries(ASSETS);
    let installing;
    return {
      get ocrOptions(){
        return {
          workerPath:key('ocr/worker.min.js',base),workerBlobURL:false,
          corePath:key('core/',base),langPath:key('lang/',base)
        };
      },
      async isReady(){
        if(!controller())return false;
        try{
          const cache=await open(CACHE);
          for(const [name] of entries)if(!await cache.match(key(name,base)))return false;
          return true;
        }catch{return false;}
      },
      install(progress=()=>{}){
        if(!installing)installing=(async()=>{
          if(!controller())throw Error('أعد فتح التطبيق عبر الإنترنت ليبدأ التخزين دون اتصال.');
          const cache=await open(CACHE);
          let done=0;progress({done,total:entries.length});
          for(const [name,url] of entries){
            const target=key(name,base);
            if(!await cache.match(target)){
              const abort=new AbortController();
              const timer=setTimeout(()=>abort.abort(),60000);
              try{
                const response=await fetcher(target,{mode:'cors',credentials:'omit',redirect:'error',signal:abort.signal});
                if(!response.ok||response.status===206||response.type==='opaque')throw Error('تعذّر تنزيل '+name);
                await cache.put(target,response);
              }finally{clearTimeout(timer);}
            }
            progress({done:++done,total:entries.length});
          }
        })().finally(()=>{installing=null;});
        return installing;
      }
    };
  }
  const exported={ASSETS,CACHE,PATH,key,createOffline};
  if(typeof module!=='undefined'&&module.exports)module.exports=exported;
  else {
    root.TableOfflineConfig=exported;
    if(root.document)root.TableOffline=createOffline({
      open:name=>root.caches.open(name),fetcher:(...args)=>root.fetch(...args),
      controller:()=>!!root.navigator.serviceWorker?.controller,base:new URL('.',root.document.baseURI).href
    });
  }
})(typeof self!=='undefined'?self:globalThis);
