// M-Cut Studio - service worker: chạy offline sau lần mở đầu tiên.
// Đổi VER mỗi khi bạn cập nhật index.html để máy người dùng nhận bản mới.
const VER='bs-v20', RUNTIME='bs-runtime';
const SHELL=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png','icons/apple-touch-icon.png','icons/favicon-32.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VER).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('bs-')&&k!==VER&&k!==RUNTIME&&k!=='bs-share').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method==='POST'&&new URL(req.url).pathname.endsWith('/share-target')){
    e.respondWith((async()=>{
      try{
        const fd=await req.formData();const c=await caches.open('bs-share');
        for(const k of await c.keys())await c.delete(k);
        let i=0;for(const f of fd.getAll('media')){if(f&&f.size)await c.put(new Request('./shared/'+Date.now()+'-'+(i++)+'-'+encodeURIComponent(f.name||'video.mp4')),new Response(f,{headers:{'Content-Type':f.type||'video/mp4'}}))}
      }catch(err){}
      return Response.redirect('./?share=1',303);
    })());
    return;
  }
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  // 0) version.json: luôn lấy mới từ mạng để biết có bản cập nhật
  if(url.origin===location.origin&&url.pathname.endsWith('/version.json')){
    e.respondWith(fetch(req,{cache:'no-store'}).catch(()=>new Response('{}',{status:503})));
    return;
  }
  // 1) File của app: lấy từ bộ nhớ trước (mở ngay, offline được), âm thầm cập nhật ở nền
  if(url.origin===location.origin){
    e.respondWith((async()=>{
      const c=await caches.open(VER);
      const hit=await c.match(req,{ignoreSearch:true})||(req.mode==='navigate'?await c.match('index.html'):null);
      const net=fetch(req).then(r=>{if(r&&r.ok)c.put(req,r.clone());return r}).catch(()=>null);
      return hit||(await net)||new Response('Offline',{status:503});
    })());
    return;
  }
  // 2) Bộ chuyển đổi video (ffmpeg ~30MB) và ảnh lớp phủ của gói hiệu ứng: tải 1 lần, lần sau dùng offline
  if(url.protocol==='https:'&&(url.hostname==='cdn.jsdelivr.net'||req.destination==='image')){
    e.respondWith((async()=>{
      const c=await caches.open(RUNTIME);
      const hit=await c.match(req);if(hit)return hit;
      const r=await fetch(req);if(r&&(r.ok||r.type==='opaque'))c.put(req,r.clone());return r;
    })());
  }
});
