/* Import conditionally from the app's own Service Worker only when Push is configured. */
(function (sw) {
 'use strict';
 const root=new URL(sw.registration.scope);
 const app=root.pathname.split('/').filter(Boolean).at(-1);
 const routes=new Map([['repetdic','review'],['Newiphonetask',''],['Purchased-list','']]);
 if(!routes.has(app))return;
 const route=routes.get(app);
 function destination(){
  const url=new URL('./',root);
  if(route)url.searchParams.set('action',route);
  return url.href;
 }
 sw.addEventListener('push',event=>{
  let data=null;
  try{data=event.data?.json();}catch{/* user-visible fallback below */}
  const safe=(s,n,f)=>typeof s==='string'&&s.trim()?s.slice(0,n).replace(/[\u0000-\u001f\u007f]/g,' '):f;
  event.waitUntil(sw.registration.showNotification(safe(data?.title,80,'تذكير من ExplApp'),{
   body:safe(data?.body,140,'افتح التطبيق لمراجعة تذكيراتك.'),tag:'explapp-daily',data:{scope:root.href}
  }));
 });
 sw.addEventListener('notificationclick',event=>{
  if(event.notification.tag!=='explapp-daily'||event.notification.data?.scope!==root.href)return;
  event.notification.close();
  event.waitUntil((async()=>{
   const url=destination();
   const found=(await sw.clients.matchAll({type:'window',includeUncontrolled:true})).find(x=>x.url===url);
   if(found)await found.focus();else await sw.clients.openWindow(url);
  })());
 });
})(self);
