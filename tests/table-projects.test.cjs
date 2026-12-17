'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const api=require('../table-projects.js');
const blank={rows:[],sheets:[],sheetIndex:0};
test('preserves strings, identifiers and active worksheet in portable JSON',()=>{
 const sheets=[{name:'أ',rows:[['A','B'],['0012','2026-12-17']]},{name:'ب',rows:[['C'],['=literal']]}];
 const x={title:' متابعة ',workbook:{rows:[],sheets,sheetIndex:1}};
 assert.deepEqual(api.decode(api.encode(x)),{title:'متابعة',workbook:x.workbook});
});
test('rejects malformed rows and invalid sheet index instead of silently dropping data',()=>{
 for(const workbook of [{...blank,rows:[['a'],['b','c']]},{...blank,rows:[[42]]},{...blank,rows:[],sheetIndex:1},{...blank,sheets:[{name:'s',rows:[['a']]}],sheetIndex:1}])
  assert.throws(()=>api.encode({title:'s',workbook}));
 assert.throws(()=>api.decode('{"version":1,"title":"not this format"}'));
});
test('enforces per-project UTF-8 bounds with no collection accounting',()=>{
 const x={title:'أ',workbook:{...blank,rows:[['س'.repeat(65000)]]}};
 assert.deepEqual(api.decode(api.encode(x)),x);
 const big={title:'أ',workbook:{...blank,rows:Array.from({length:33},()=>['س'.repeat(65000)])}};
 assert.throws(()=>api.encode(big),/4/);
});
test('wrong format cannot import project IDs or reserved fields',()=>{
 const x=JSON.parse(api.encode({title:'أ',workbook:blank}));
 x.id='reused';x.rev=900;x.workbook.extra=true;
 assert.deepEqual(api.decode(JSON.stringify(x)),{title:'أ',workbook:blank});
});
