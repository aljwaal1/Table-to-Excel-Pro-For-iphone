(function(g){
 function history(limit=25,budget=1500000){
  const past=[],future=[];
  const push=(stack,state)=>{
   const raw=JSON.stringify(state);
   if(raw.length>budget){past.length=future.length=0;return;}
   stack.push(raw);
   while(stack.length>limit||stack.reduce((n,v)=>n+v.length,0)>budget)stack.shift();
  };
  const move=(from,to,state)=>{
   if(!from.length)return null;
   const next=JSON.parse(from.pop());push(to,state);return next;
  };
  return {record(state){future.length=0;push(past,state)},undo:s=>move(past,future,s),redo:s=>move(future,past,s),canUndo:()=>!!past.length,canRedo:()=>!!future.length};
 }
 const api={history};
 if(typeof module==='object'&&module.exports)module.exports=api;else g.TableEditor=api;
})(globalThis);
