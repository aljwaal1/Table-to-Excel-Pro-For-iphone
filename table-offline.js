(function(root){
  'use strict';
  const npm='https://cdn.jsdelivr.net/npm/';
  const lang='https://tessdata.projectnaptha.com/4.0.0_fast/';
  const core=npm+'tesseract.js-core@5.1.1';
  const worker=npm+'tesseract.js@5.1.1/dist/worker.min.js';
  const CACHE='smart-table-engine-v1';
  const PATH='offline-assets/';
  const ASSETS=Object.freeze({
    'ocr/tesseract.min.js':npm+'tesseract.js@5.1.1/dist/tesseract.min.js',
    'ocr/worker.min.js':worker,
    'core/tesseract-core-lstm.wasm.js':core+'/tesseract-core-lstm.wasm.js',
    'core/tesseract-core-simd-lstm.wasm.js':core+'/tesseract-core-simd-lstm.wasm.js',
    'lang/ara.traineddata.gz':lang+'ara.traineddata.gz',
    'lang/eng.traineddata.gz':lang+'eng.traineddata.gz',
    'excel/exceljs.min.js':npm+'exceljs@4.4.0/dist/exceljs.min.js',
    'word/mammoth.browser.min.js':npm+'mammoth@1.8.0/mammoth.browser.min.js',
    'pdf/pdf.min.mjs':npm+'pdfjs-dist@4.10.38/build/pdf.min.mjs',
    'pdf/pdf.worker.min.mjs':npm+'pdfjs-dist@4.10.38/build/pdf.worker.min.mjs'
  });
  const key=(name,base)=>new URL(PATH+name,base).href;
  function createOffline({open,fetcher,controller,base}){
    const entries=Object.entries(ASSETS);
    let installing;
    return {
      get ocrOptions(){
        return controller()?{
          workerPath:key('ocr/worker.min.js',base),workerBlobURL:false,
          corePath:key('core/',base),langPath:key('lang/',base)
        }:{workerPath:worker,corePath:core,langPath:lang};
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
                const response=await fetcher(url,{mode:'cors',credentials:'omit',redirect:'error',signal:abort.signal});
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
