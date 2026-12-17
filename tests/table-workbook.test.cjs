const test=require('node:test'), a=require('node:assert/strict');
const {build}=require('../table-workbook');
const ExcelJS=process.env.EXCELJS_DIR?require(process.env.EXCELJS_DIR):null;
test('real ExcelJS round trip', {skip:!ExcelJS},async()=>{
 const w=build(ExcelJS,[{name:'A/B',rows:[['الصنف','Date','ID','Input'],['١٬٢٣٤٫٥','2024-02-29','0012','=2+2'],['2','2023-02-29','1234567890123456','2/3/24']]},{name:'A:B',rows:[['H'],['2']]}],{totals:true});
 const read=new ExcelJS.Workbook();await read.xlsx.load(await w.xlsx.writeBuffer());
 const [s,t]=read.worksheets;
 a.notEqual(s.name,t.name);a.equal(s.views[0].rightToLeft,true);a.equal(s.views[0].ySplit,1);a.equal(s.autoFilter,'A1:D3');
 a.equal(s.getCell('A2').value,1234.5);a.equal(s.getCell('A4').formula,'SUM(A2:A3)');
 a.equal(s.getCell('B2').value.toISOString(),'2024-02-29T00:00:00.000Z');
 for(const [c,v] of Object.entries({B3:'2023-02-29',C2:'0012',C3:'1234567890123456',D2:'=2+2',D3:'2/3/24'}))a.equal(s.getCell(c).value,v);
 a.equal(build(ExcelJS,[{rows:[['H'],['42']]}],{allText:true,totals:true}).worksheets[0].getCell('A2').value,'42');
});
test('safe conversions and workbook caps without a dependency',()=>{
 const {typed}=require('../table-workbook');
 for(const v of ['۰۰۱۲','-012','0.00000000000000001','+5','@SUM(A1)','2024-02-30','1900-02-28','12,34','1,234'])a.equal(typed(v),v);
 a.equal(typed('۱۲٫۵'),12.5);
 a.throws(()=>build({Workbook:class{}},Array(31).fill({})),RangeError);
 a.throws(()=>build({Workbook:class{}},[{rows:[Array(257)]}]),RangeError);
});
test('chosen identifier columns stay textual without stopping amount totals or changing other sheets',{skip:!ExcelJS},async()=>{
 const input=[{name:'عقود',rows:[['حساب','مرجع','مبلغ'],['12345','2026-12-17','25'],['67890','4','-4']],textColumns:[0,1,999,-1,'2']},{name:'قيم',rows:[['قيمة'],['12345']]}];
 const w=build(ExcelJS,input,{totals:true});
 const read=new ExcelJS.Workbook();await read.xlsx.load(await w.xlsx.writeBuffer());
 const [contracts,values]=read.worksheets;
 a.equal(contracts.getCell('A2').value,'12345');
 a.equal(contracts.getCell('B2').value,'2026-12-17');
 a.equal(contracts.getCell('C2').value,25);
 a.equal(contracts.getCell('C4').formula,'SUM(C2:C3)');
 a.equal(contracts.getCell('C4').value.result,21);
 a.equal(values.getCell('A2').value,12345);
 a.deepEqual(input[0].textColumns,[0,1,999,-1,'2']);
});
