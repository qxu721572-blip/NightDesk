const group='nightdesk-offline-'+self.registration.scope+'-';
const version=group+'BUILD_ID';
const files=['./','./index.html','./app.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(
 keys.filter(k=>k.startsWith(group)&&k!==version).map(k=>caches.delete(k))
))));
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||!files.some(f=>new URL(f,self.registration.scope).href===req.url))return;
 e.respondWith(caches.open(version).then(async cache=>(await cache.match(req))||fetch(req)))
});
