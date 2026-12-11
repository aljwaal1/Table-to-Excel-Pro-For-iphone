const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
test('export preview matches XLSX types and text mode preserves all raw cells',()=>{
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const block=html.slice(html.indexOf('function normalizeDigits'),html.indexOf('function syncEditor'));
 const context=vm.createContext({});
 vm.runInContext(block,context);
 const original=[['2026','القيمة'],['0012','1200.5'],['٢٫٥','9.00'],['۰','0'],['1234567890123456','=SUM(A1:A2)']];
 const preview=JSON.parse(JSON.stringify(context.excelPreview(original)));
 assert.deepEqual(preview,{numbers:2,textLikeNumbers:5});
 const actual=JSON.parse(JSON.stringify(context.excelRows(original,false)));
 assert.deepEqual(actual,[original[0],['0012',1200.5],original[2],['۰',0],original[4]]);
 assert.deepEqual(JSON.parse(JSON.stringify(context.excelRows(original,true))),original);
});
