'use strict';
importScripts('./table-offline.js');
const {ASSETS,CACHE:ENGINE,PATH,key} = TableOfflineConfig;
const PREFIX = 'smart-table-shell-';
const CACHE = PREFIX + 'v9-advanced-tables';
const SHELL = ['./index.html','./table-draft.js','./ocr-grid.js','./table-offline.js','./table-workbook.js','./table-editor.js','./table-batch.js','./table-vision.js','./manifest.json','./icon-192.png','./icon-512.png'];
const base = self.registration.scope;
const byRoute = new Map(Object.entries(ASSETS).map(([name,url])=>[key(name,base),url]));
const byCDN = new Map(Object.entries(ASSETS).map(([name,url])=>[url,key(name,base)]));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req=event.request;
  if(req.method!=='GET')return;
  const url = new URL(req.url);
  if(byRoute.has(url.href)){
    event.respondWith((async()=>{
      const cache=await caches.open(ENGINE);
      const hit=await cache.match(url.href);
      const resource=hit||await fetch(byRoute.get(url.href),{mode:'cors',credentials:'omit',redirect:'error'});
      return new Response(resource.body,{status:resource.status,headers:{'content-type':resource.headers.get('content-type')||'application/octet-stream'}});
    })());
    return;
  }
  if(byCDN.has(url.href)){
    event.respondWith((async()=>{
      const cache=await caches.open(ENGINE);
      return await cache.match(byCDN.get(url.href))||fetch(req);
    })());
    return;
  }
  const scope=new URL(base);
  if(url.origin!==scope.origin)return;
  if(req.mode==='navigate' && [scope.pathname,new URL('./index.html',base).pathname].includes(url.pathname)){
    // Keep the HTML and its local scripts from the same installed shell version.
    event.respondWith(caches.open(CACHE).then(cache=>cache.match('./index.html')).then(response=>response||fetch(req)));
  }else if(SHELL.slice(1).some(asset=>new URL(asset,base).href===url.href)){
    event.respondWith(caches.open(CACHE).then(cache=>cache.match(req)).then(response=>response||fetch(req)));
  }
});
