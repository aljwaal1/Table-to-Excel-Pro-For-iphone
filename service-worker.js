'use strict';
importScripts('./table-offline.js');
const {ASSETS,CACHE:ENGINE,key} = TableOfflineConfig;
const PREFIX = 'smart-table-shell-';
const CACHE = PREFIX + 'v16-ios-reminders';
const SHELL = ['./explapp-reminders.js','./explapp-reminders.css','./index.html','./explapp-base.v1.css','./table-draft.js','./table-projects.js','./ocr-grid.js','./table-offline.js','./table-workbook.js','./table-editor.js','./table-find.js','./table-batch.js','./manifest.json','./icon-192.png','./icon-512.png'];
const base = self.registration.scope;
const byRoute = new Set(Object.keys(ASSETS).map(name=>key(name,base)));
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
      return hit||fetch(req);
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
