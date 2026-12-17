const test=require('node:test'), a=require('node:assert/strict'), V=require('../table-vision.js');
const image=new Blob([Uint8Array.of(255,216,255,217)],{type:'image/jpeg'});
const base={endpoint:'https://own.example/vision',token:'x'.repeat(32),image};
test('no upload without consent',async()=>{await a.rejects(V.extract({...base,fetcher:()=>a.fail()}));});
test('authenticated bounded table, no redirects or credentials',async()=>{a.deepEqual(await V.extract({...base,approved:true,fetcher:async(url,opts)=>{a.equal(opts.redirect,'error');a.equal(opts.credentials,'omit');return new Response(JSON.stringify({rows:[['001',''],['قلم','2']]}));}}),[['001',''],['قلم','2']]);});
test('rejects non-string and uneven rows',()=>{a.throws(()=>V.validate([[1]]));a.throws(()=>V.validate([['1'],['1','2']]));});
