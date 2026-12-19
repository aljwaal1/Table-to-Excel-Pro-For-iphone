const {test}=require('node:test');
const assert=require('node:assert/strict');
const {find}=require('../table-find.js');
test('finds headers and values without stripping identifier zeros or modifying original cells',()=>{
 const rows=[['اسم','رقم'],['إِيمَان','٠٠١٢'],['ليلى','12']];
 assert.deepEqual(find(rows,'ايمان'),[[1,0]]);
 assert.deepEqual(find(rows,'0012'),[[1,1]]);
 assert.deepEqual(find(rows,'اسم'),[[0,0]]);
 assert.deepEqual(find(rows,'   '),[]);
 assert.equal(rows[1][1],'٠٠١٢');
});
