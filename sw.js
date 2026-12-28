/* Offline copy of the app. Raise the version when the list of files changes. */
const CACHE='magazijn-barcodes-v2';
const FILES=['./','index.html','jsbarcode.min.js','manifest.json','icon-180.png','icon-192.png','icon-512.png','products.json'];
/* Text recognition for the camera: big files that never change, so the saved copy is used first. */
const BIG=['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','eng.traineddata.gz'];

self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.concat(BIG).map(f=>c.add(f).catch(()=>{})))));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

function timeout(ms){return new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms))}

/* Product list: answer from the saved copy at once, fetch a fresh one in the background,
   and tell the open app when the fresh one is different. */
async function products(req){
  const c=await caches.open(CACHE),old=await c.match('products.json');
  const fresh=fetch(req,{cache:'no-store'}).then(async r=>{
    if(!r.ok)return r;
    const text=await r.clone().text(),before=old?await old.clone().text():null;
    await c.put('products.json',r.clone());
    if(before!==null&&before!==text)(await self.clients.matchAll()).forEach(cl=>cl.postMessage({type:'products'}));
    return r;
  });
  if(old){fresh.catch(()=>{});return old.clone()}
  return fresh;
}
/* App files: newest version when the connection answers within 3 seconds, saved copy otherwise. */
async function appFile(req){
  const c=await caches.open(CACHE);
  try{
    const r=await Promise.race([fetch(req,{cache:'no-cache'}),timeout(3000)]);
    if(r.ok)c.put(req,r.clone());
    return r;
  }catch(e){
    const hit=await c.match(req,{ignoreSearch:true})||(req.mode==='navigate'?await c.match('index.html'):null);
    if(hit)return hit;
    throw e;
  }
}
/* Fonts from another site: saved copy first. */
async function other(req){
  const c=await caches.open(CACHE),hit=await c.match(req);
  if(hit)return hit;
  const r=await fetch(req);c.put(req,r.clone());return r;
}
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==location.origin){e.respondWith(other(req));return}
  if(url.pathname.endsWith('/products.json')){e.respondWith(products(req));return}
  if(BIG.some(f=>url.pathname.endsWith('/'+f))){e.respondWith(other(req));return}
  e.respondWith(appFile(req));
});
