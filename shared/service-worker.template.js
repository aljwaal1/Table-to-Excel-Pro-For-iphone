/* Copy into the application as a starting point. Preserve any app-specific offline assets. */
'use strict';
const scope=new URL(self.registration.scope);
const VERSION='v1';
const CACHE_PREFIX='explapp-shell:'+scope.pathname+':';
const CACHE=CACHE_PREFIX+VERSION;
const HOME=new URL('./index.html',scope).href;
const ASSETS=new Set(['./index.html','./pwa-core.js','./notifications-core.js'].map(p=>new URL(p,scope).href));
self.addEventListener('install',event=>{
 // The prior release remains active if any required shell asset is missing.
 event.waitUntil(caches.open(CACHE).then(c=>c.addAll([...ASSETS].map(x=>new Request(x,{cache:'reload',credentials:'same-origin',redirect:'error'})))));
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith(CACHE_PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data?.type==='EXPLAPP_APPLY_UPDATE'&&event.source?.url?.startsWith(scope.href))event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch',event=>{
 const {request}=event;if(request.method!=='GET'||request.headers.has('range'))return;
 const url=new URL(request.url);
 if(url.origin!==scope.origin)return;
 const atHome=request.mode==='navigate'&&(url.pathname===scope.pathname||url.pathname===new URL(HOME).pathname);
 if(!atHome&&!ASSETS.has(url.href))return;
 event.respondWith(caches.open(CACHE).then(c=>c.match(atHome?HOME:url.href)).then(hit=>hit||fetch(request)));
});

