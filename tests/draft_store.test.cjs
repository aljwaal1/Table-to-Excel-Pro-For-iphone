const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('Editing cannot lose user-controlled local draft over lifecycle', ()=>{
  const filename=require('node:path').join(__dirname,'../table-draft.js');
  assert.equal(fs.existsSync(filename),true,'missing local draft store');
  const {createDraft}=require(filename);
  const local=new Map();
  const storage={
    getItem:k=>local.get(k)??null,
    setItem:(k,v)=>local.set(k,v),
    removeItem:k=>local.delete(k)
  };
  const draft=createDraft(storage,'fixture');
  assert.deepEqual(draft.read(),null);
  const rows=[['مرجع','بيان'],['0012','۱۲۳']];
  draft.write(rows);
  assert.deepEqual(draft.read(),rows);
  assert.notStrictEqual(draft.read(),rows);
  draft.clear();
  assert.equal(draft.read(),null);
  local.set('fixture','{"rows":[[123]]}');
  assert.throws(()=>draft.read(), /مسودة/);
});

test('Table drafts permit only bounded string cell arrays', ()=>{
  const {createDraft}=require('../table-draft.js');
  const storage={getItem:()=>null,setItem:()=>assert.fail('wrong payload'),removeItem:()=>{}};
  const draft=createDraft(storage,'fixture');
  for(const rows of [ [ ['x'],['y','z'] ], [ [1] ], Array.from({length:5001},()=>['x']), [Array(151).fill('')] ]) assert.throws(()=>draft.write(rows),/مسودة/);
});

test('preserves all workbook sheets and visible edit pointer across reload while reading v1 drafts',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 const {createDraft}=require('../table-draft');
 const draft=createDraft(storage,'legacy');
 draft.write([['قديم']]);assert.deepEqual(draft.readWorkbook(),{rows:[['قديم']],sheets:[],sheetIndex:0});
 const sheets=[{name:'a',rows:[['a']]},{name:'b',rows:[['b'],['0012']]}];
 draft.write(sheets[1].rows,sheets,1);
 assert.deepEqual(draft.readWorkbook(),{rows:sheets[1].rows,sheets,sheetIndex:1});
});
