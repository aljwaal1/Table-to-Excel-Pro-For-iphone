const {test}=require('node:test');
const assert=require('node:assert/strict');
const {ASSETS, createOffline}=require('../table-offline.js');
test('packs both core variants, qualified languages and no arbitrary requests',()=>{
  for(const path of ['ocr/worker.min.js','core/tesseract-core-lstm.wasm.js','core/tesseract-core-simd-lstm.wasm.js','lang/ara.traineddata.gz','lang/eng.traineddata.gz']) assert.match(ASSETS[path],/^https:\/\//);
});
test('offline install resumes after a failed file and verifies availability',async()=>{
  const entries=new Map(); let requests=0; let shouldFail=true;
  const f=createOffline({
    open:async()=>({match:key=>entries.get(key),put:(key,value)=>entries.set(key,value)}),
    fetcher:async()=>{requests++;if(shouldFail&&requests===2)throw Error('network');return {ok:true,type:'cors'}},
    controller:()=>true, base:'https://app.example/sub/'
  });
  assert.equal(await f.isReady(),false);
  await assert.rejects(()=>f.install(),/network/);
  const updates=[];await f.install(p=>updates.push(p));
  assert.equal(requests,Object.keys(ASSETS).length+1);
  assert.equal(await f.isReady(),true);
  assert.deepEqual(updates.at(-1),{done:Object.keys(ASSETS).length,total:Object.keys(ASSETS).length});
  assert.equal(f.ocrOptions.workerBlobURL,false);
});
test('worker only intercepts its allowlist and serves locally reconstructed core responses',async()=>{
  const {runInNewContext}=require('node:vm');
  const {readFileSync}=require('node:fs');
  const {resolve}=require('node:path');
  const config=require('../table-offline.js');
  const handlers={};const read=new Response('core',{headers:{'content-type':'application/javascript'}});
  const scope='https://app.example/sub/';
  runInNewContext(readFileSync(resolve(__dirname,'../service-worker.js'),'utf8'),{
    importScripts:()=>{},TableOfflineConfig:config,URL,Response,
    self:{registration:{scope},addEventListener:(name,fn)=>{handlers[name]=fn;}},
    caches:{open:async()=>({match:async()=>read})},
  });
  function requested(url,method='GET'){
    let pending=null;
    handlers.fetch({request:{method,url,mode:'same-origin'},respondWith:p=>{pending=p;}});
    return pending;
  }
  assert.equal(requested(scope+'private-vision','POST'),null);
  assert.equal(requested('https://provider.example/anything'),null);
  assert.equal(requested(scope+'offline-assets/not-allowlisted.js'),null);
  const response=await requested(scope+'offline-assets/core/tesseract-core-lstm.wasm.js');
  assert.equal(response.headers.get('content-type'),'application/javascript');
  assert.equal(await response.text(),'core');
});
