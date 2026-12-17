const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {typed}=require('../table-workbook');
test('export preview uses the workbook type rules',()=>{
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const block=html.slice(html.indexOf('function normalizeDigits'),html.indexOf('function syncEditor'));
 const context=vm.createContext({TableWorkbook:{typed},Date});
 vm.runInContext(block,context);
 const original=[['2026','القيمة'],['0012','1200.5'],['٢٫٥','9.00'],['۰','0'],['1234567890123456','=SUM(A1:A2)'],['2026-12-17','12/17/2026']];
 assert.deepEqual(JSON.parse(JSON.stringify(context.excelPreview(original))),{numbers:5,dates:1,textLikeNumbers:2});
});
