const V='isle-v33d';const SHELL=['./','index.html','sim.js','x.js?v=isle-v33d','manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png','favicon-32.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!=='isle-dem'&&k!=='isle-font'&&k!=='isle-trails'&&k!=='isle-photo').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
async function trimPhoto(){const c=await caches.open('isle-photo');const k=await c.keys();if(k.length>9000)for(const r of k.slice(0,k.length-7500))await c.delete(r)}
async function trimDem(){const c=await caches.open('isle-dem');const k=await c.keys();if(k.length>6000)for(const r of k.slice(0,k.length-5000))await c.delete(r)}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET')return;
 if(u.hostname.includes('elevation-tiles-prod')||u.pathname.includes('/terrarium/')){
  e.respondWith(caches.open('isle-dem').then(c=>c.match(e.request,{ignoreVary:true}).then(r=>r||fetch(e.request).then(res=>{if(res.ok){c.put(e.request,res.clone());if(Math.random()<.02)trimDem()}return res}))));return}
 if(u.hostname==='wmts.nlsc.gov.tw'){
  e.respondWith(caches.open('isle-photo').then(c=>c.match(e.request,{ignoreVary:true}).then(r=>r||fetch(e.request).then(res=>{if(res.ok){c.put(e.request,res.clone());if(Math.random()<.02)trimPhoto()}return res}))));return}
 if(u.hostname.includes('fonts.googleapis.com')||u.hostname.includes('fonts.gstatic.com')){
  e.respondWith(caches.open('isle-font').then(c=>c.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok||res.type==='opaque')c.put(e.request,res.clone());return res}))));return}
 if(u.origin===location.origin&&(u.pathname.includes('/trails/')||u.pathname.includes('/routes/')||u.pathname.includes('/dem/'))){
  if(u.pathname.endsWith('/index.json')){e.respondWith(fetch(e.request,{cache:'no-cache'}).then(res=>{if(res.ok){const cp=res.clone();caches.open('isle-trails').then(async c=>{await c.put(u.pathname,cp.clone());try{const j=await cp.json();for(const r of await c.keys()){const q=new URL(r.url);if(q.pathname.replace(/[^/]*$/,'')===u.pathname.replace(/[^/]*$/,'')&&!q.pathname.endsWith('index.json')&&q.searchParams.get('v')!==j.v)await c.delete(r)}}catch(_){}})}return res}).catch(()=>caches.open('isle-trails').then(c=>c.match(u.pathname)).then(r=>r||new Response('null',{status:404}))));return}
  e.respondWith(caches.open('isle-trails').then(c=>c.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok)c.put(e.request,res.clone());return res}))));return}
 if(u.origin===location.origin){
  if(e.request.mode==='navigate'){const u=new URL(e.request.url);if(/\/r\/[^/]+\.html$/.test(u.pathname))return;e.respondWith(fetch(e.request).then(res=>{if(res.ok&&/(\/|index\.html)$/.test(u.pathname)){const cp=res.clone();caches.open(V).then(c=>c.put('index.html',cp))}return res}).catch(()=>caches.match('index.html')));return}
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
 }
});
