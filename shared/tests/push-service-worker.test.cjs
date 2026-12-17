const {strict:assert}=require('node:assert');
const {test}=require('node:test');
const {runInNewContext}=require('node:vm');
const {readFileSync}=require('node:fs');
const source=readFileSync(require.resolve('../push-service-worker.js'),'utf8');
function setup(scope) {
 const events={},shown=[],opened=[];
 const self={registration:{scope,showNotification:async (...a)=>shown.push(a)},
  clients:{matchAll:async()=>[],openWindow:async u=>opened.push(u)},
  addEventListener:(key,handler)=>{events[key]=handler;}};
 runInNewContext(source,{URL,self});
 async function run(event,fields){let pending;
  events[event]({...fields,waitUntil:p=>{pending=p;}});await pending;
 }
 return {events,shown,opened,run};
}
test('subscription listener is not loaded for the spreadsheet app',()=>{
 assert.deepEqual(Object.keys(setup('https://aljwaal1.github.io/Table-to-Excel-Pro-For-iphone/').events),[]);
});
test('visible fallback and scoped navigation for a valid notification click',async()=>{
 const h=setup('https://aljwaal1.github.io/repetdic/');
 await h.run('push',{data:{json(){throw Error('not JSON');}}});
 assert.equal(h.shown[0][0],'تذكير من ExplApp');
 const {tag,data}=h.shown[0][1];
 let closed=false;
 await h.run('notificationclick',{notification:{tag,data,close(){closed=true;}}});
 assert.equal(closed,true);
 assert.deepEqual(h.opened,['https://aljwaal1.github.io/repetdic/?action=review']);
});
