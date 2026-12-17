const test=require('node:test'),assert=require('node:assert/strict');
const {history}=require('../table-editor');
test('bounded history supports undo, redo, snapshot isolation and divergent edits',()=>{
 const h=history(2,10000), state={rows:[['صنف'],['1']],sheets:[{name:'2',rows:[['قيمة'],['5']]}]};
 h.record(state); state.rows[1][0]='2'; h.record(state); state.rows[1][0]='3';
 const u=h.undo(state);assert.equal(u.rows[1][0],'2');assert.equal(u.sheets[0].rows[1][0],'5');
 assert.equal(h.redo(u).rows[1][0],'3');assert.equal(h.undo(state).rows[1][0],'2');
 h.record(u);assert.equal(h.canRedo(),false);
 h.record({rows:[['4']]});h.record({rows:[['5']]});h.undo(state);h.undo(state);assert.equal(h.undo(state),null);
});
test('oversized snapshot clears incompatible old history',()=>{
 const h=history(5,100);h.record({rows:[['1']]});h.record({rows:[['a'.repeat(150)]]});assert.equal(h.canUndo(),false);
});
