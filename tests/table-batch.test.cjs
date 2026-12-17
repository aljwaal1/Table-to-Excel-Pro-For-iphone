const test=require('node:test'),assert=require('node:assert/strict');
const {collect,merge}=require('../table-batch');
test('reads independently, retains successes in order and reports failed inputs',async()=>{
 const res=await collect([{name:'1'},{name:'2'},{name:'3'}],async f=>{
  if(f.name==='2')throw Error('broken');return {data:[['A'],[f.name]]};
 });
 assert.deepEqual(res.sheets.map(x=>x.rows[1][0]),['1','3']);assert.deepEqual(res.failed.map(x=>x.name),['2']);
});
test('merge removes only headers identical to first and preserves extra columns',()=>{
 assert.deepEqual(merge([{rows:[['A'],['1']]},{rows:[['A'],['2']]},{rows:[['B','C'],['3','4']]}]),[['A',''],['1',''],['2',''],['B','C'],['3','4']]);
});
