const assert=require('node:assert/strict'),test=require('node:test');
const core=require('../pwa-core.js'),notify=require('../notifications-core.js');
const spec={app:'demo-app',collection:'demo-rows',version:1,validate:r=>typeof r.value==='string'};
test('backup is scoped, rejects duplicate ids, dangerous keys and bad schemas',()=>{
 const rows=[{id:'A',value:'0012'}];
 const json=core.pack(rows,spec);
 assert.deepEqual(core.unpack(json,spec),rows);
 assert.throws(()=>core.unpack(json,{...spec,app:'other-app'}));
 assert.throws(()=>core.pack([rows[0],rows[0]],spec));
 assert.throws(()=>core.pack([{id:'x',value:49}],spec));
 assert.throws(()=>core.unpack(json.replace('"value":"0012"','"value":"0012","__proto__":{"poison":true}'),spec));
});
test('deep link only returns a single allowlisted action, without side effects',()=>{
 const allowed=['review','add-task'];
 assert.equal(core.shortcutAction('https://x.test/?action=review',allowed),'review');
 assert.equal(core.shortcutAction('https://x.test/?action=review&action=add-task',allowed),null);
 assert.equal(core.shortcutAction('https://x.test/?action=start-record',allowed),null);
});
test('calendar escapes injection and folds Arabic safely without splitting unicode',()=>{
 const title='تنبيه؛ '.repeat(16)+'\r\nBEGIN:VEVENT';
 const start=new Date('2026-12-20T06:00:00Z');
 const out=notify.eventText({title,start,leadMinutes:60,uid:'local_1',now:new Date('2026-12-17T00:00:00Z')});
 assert.match(out,/DTSTART:20261220T060000Z\r\n/);
 assert.match(out,/TRIGGER:-PT60M\r\n/);
 assert.equal(out.split('\r\n').filter(x=>x==='BEGIN:VEVENT').length,1);
 assert(out.split('\r\n').every(x=>Buffer.byteLength(x)<=75));
 assert.match(out.replace(/\r\n /g,''),/\\nBEGIN:VEVENT/);
 assert.equal(notify.canRequestPush(),false);
});
test('calendar rejects backwards time and uid header injection',()=>{
 const start=new Date('2026-12-20T06:00:00Z');
 assert.throws(()=>notify.eventText({title:'Test',start,end:new Date('2026-12-19'),uid:'ok'}));
 assert.throws(()=>notify.eventText({title:'Test',start,uid:'a\r\nb'}));
});

test('IndexedDB backup import is atomic for conflicts and gated for replacement',{skip:!process.env.FAKE_IDB_MODULE},async ()=>{
 const {IDBFactory}=require(process.env.FAKE_IDB_MODULE);
 const db=core.createStorage({...spec,indexedDB:new IDBFactory()});
 await db.put({id:'A',value:'old'});
 const conflicting=new Blob([core.pack([{id:'B',value:'new'},{id:'A',value:'overwrite'}],spec)]);
 assert.deepEqual(await db.inspect(conflicting),{count:2});
 await assert.rejects(db.importJSON(conflicting));
 assert.deepEqual(await db.list(),[{id:'A',value:'old'}]);
 await assert.rejects(db.importJSON(conflicting,{mode:'replace'}));
 await db.importJSON(conflicting,{mode:'replace',confirmed:true});
 assert.deepEqual(await db.list(),[{id:'A',value:'overwrite'},{id:'B',value:'new'}]);
 assert.equal(core.unpack(await db.exportJSON(),spec).length,2);
 await db.close();
});

