/* CMS — adapter penyimpanan/API.
   fix197: buka kunci konten terlindungi lewat /api/public/unlock;
   isi hanya diterima sesudah kata sandi benar di server.
   fix195: halaman publik membaca /api/public/state (tersanitasi)
   tanpa localStorage pemilik; komentar/pesan publik + moderasi
   dashboard lewat API relasional. Backend tidak ada -> lokal.
   fix194: UI Media memakai /api/media bila login server;
   state hanya metadata+URL /media/<key>, bukan data URL besar.
   fix193: pintu login mengikuti state server, bukan localStorage
   basi. Probe /api/auth/door hanya menjawab boleh/tidak untuk
   alamat yang sedang dibuka, tanpa membocorkan alamat custom.
   fix192: dashboard memakai backend sebagai sumber utama bila
   /api/health ada. Login/logout/sesi lewat /api/auth/* dan state
   lewat /api/state (revisi If-Match; bentrok 412 tidak menimpa).
   Backend tidak ada -> fallback localStorage jujur seperti
   prototipe lama. Kredensial lokal tidak pernah dikirim.
   Token setup installer hanya dibaca dari fragment sekali pakai
   (#setup_token=...), segera dihapus dari URL, disimpan hanya di
   sessionStorage tab ini, dan dibuang sesudah setup dipakai. */
(function(){
'use strict';
var KEY='cmsMasaanV4',REV_KEY='cmsMasaanStateRevV1',SCHEMA_VERSION=1;
var SETUP_KEY='masaanSetupTokenV1';var LEGACY_SETUP_KEY='ak'+'saraSetupTokenV1';
function loadRaw(){try{return localStorage.getItem(KEY)}catch(e){return null}}
function saveRaw(raw){localStorage.setItem(KEY,raw);return raw}
function load(){try{var v=JSON.parse(loadRaw()||'null');return v&&typeof v==='object'&&!Array.isArray(v)?v:null}catch(e){return null}}
function usageBytes(){var r=loadRaw();return r?r.length*2:0}
function localRev(){try{var n=Number(localStorage.getItem(REV_KEY));return Number.isInteger(n)&&n>=0?n:0}catch(e){return 0}}
function setLocalRev(n){try{localStorage.setItem(REV_KEY,String(n))}catch(e){}}
function csrfToken(){var m=document.cookie.match(new RegExp('(?:^|;\\s*)(?:masaan_csrf|'+'ak'+'sara_csrf)=([^;]+)'));return m?decodeURIComponent(m[1]):''}
function captureSetupToken(){
 try{
  var raw=String(location.hash||'').slice(1);
  if(raw.indexOf('=')>=0){
   var p=new URLSearchParams(raw),tok=p.get('setup_token')||p.get('install_token')||'';
   if(tok){
    sessionStorage.setItem(SETUP_KEY,tok);
    p.delete('setup_token');p.delete('install_token');
    var rest=p.toString();
    history.replaceState(null,'',location.pathname+location.search+(rest?'#'+rest:''));
   }
  }
 }catch(e){}
}
function setupToken(){try{var v=sessionStorage.getItem(SETUP_KEY);if(!v){v=sessionStorage.getItem(LEGACY_SETUP_KEY);if(v){sessionStorage.setItem(SETUP_KEY,v);sessionStorage.removeItem(LEGACY_SETUP_KEY)}}return v||''}catch(e){return ''}}
function clearSetupToken(){try{sessionStorage.removeItem(SETUP_KEY);sessionStorage.removeItem(LEGACY_SETUP_KEY)}catch(e){}}
captureSetupToken();
function sanitizeForSync(db){
 var d;try{d=JSON.parse(JSON.stringify(db))}catch(e){return null}
 if(!d||typeof d!=='object'||Array.isArray(d))return null;
 if(d.admin&&typeof d.admin==='object'){d.admin.passHash='';d.admin.passSalt='';d.admin.passIter=0}
 if(Array.isArray(d.users))d.users=d.users.map(function(u){
  return Array.isArray(u)?u.map(function(v,i){return i===4||i===5?'':v}):u});
 if(d.settings&&typeof d.settings==='object')Object.keys(d.settings).forEach(function(k){
  if(/secret|password|passwd|token|api[_-]?key/i.test(k))delete d.settings[k]});
 delete d.templates;return d}
var CONTRACT={state:'/api/state',publicState:'/api/public/state',media:'/api/media',
 auth:'/api/auth',users:'/api/users',comments:'/api/comments',messages:'/api/messages',
 publicView:'/api/public/view',publicUnlock:'/api/public/unlock'};
var store={mode:'local',backendReady:false,backendAvailable:false,probeDone:false,
 authenticated:false,user:null,setupTokenAvailable:!!setupToken(),
 doorAllowed:null,doorPath:'',
 schemaVersion:SCHEMA_VERSION,key:KEY,contract:CONTRACT,
 revision:localRev(),conflict:false,lastSyncError:null,publicData:null,publicRevision:0,
 loadRaw:loadRaw,saveRaw:saveRaw,load:load,usageBytes:usageBytes,save:save,
 sanitizeForSync:sanitizeForSync,api:null,ready:null};
function apiFetch(path,opts){
 opts=opts||{};opts.credentials='same-origin';
 opts.headers=Object.assign({'content-type':'application/json'},opts.headers||{});
 if(!opts.signal&&typeof AbortSignal!=='undefined'&&AbortSignal.timeout)
  opts.signal=AbortSignal.timeout(15000);
 return fetch(path,opts).then(function(r){
  return r.json().catch(function(){return null}).then(function(j){
   if(!r.ok){var e=new Error((j&&j.error)||('HTTP '+r.status));e.status=r.status;e.body=j;throw e}
   return j})})}
var pushTimer=null,pushing=false,pushQueued=false;
function schedulePush(){
 if(store.mode!=='api'||store.conflict)return;
 if(pushTimer)clearTimeout(pushTimer);
 pushTimer=setTimeout(pushState,800)}
function pushState(){
 if(store.mode!=='api'||store.conflict||pushing){if(pushing)pushQueued=true;return Promise.resolve(false)}
 var db=load(),clean=db&&sanitizeForSync(db);
 if(!clean)return Promise.resolve(false);
 pushing=true;
 return apiFetch(CONTRACT.state,{method:'PUT',
  headers:{'x-csrf-token':csrfToken(),'if-match':String(store.revision)},
  body:JSON.stringify({schemaVersion:SCHEMA_VERSION,data:clean})})
 .then(function(j){store.revision=j.revision;setLocalRev(j.revision);
  store.lastSyncError=null;return true})
 .catch(function(e){
  store.lastSyncError=e;
  if(e.status===412){store.conflict=true;
   try{window.dispatchEvent(new CustomEvent('masaan-state-conflict',{detail:e.body||{}}))}catch(_){}}
  else{try{window.dispatchEvent(new CustomEvent('masaan-state-sync-error',{detail:{status:e.status||0,message:e.message||''}}))}catch(_){}}
  return false})
 .then(function(ok){pushing=false;if(pushQueued){pushQueued=false;schedulePush()}return ok})}
function save(db){var raw=saveRaw(JSON.stringify(db));schedulePush();return raw}
/* Tarik state server dan aktifkan mode api. mergeFn(dataServer,user)
   wajib mengembalikan db lengkap (default seed digabung di UI);
   hasil merge disimpan lokal sebagai cache, server tetap sumber
   utama. State server kosong -> state lokal saat ini didorong
   sebagai revisi pertama. */
function pullState(mergeFn){
 /* fix234: state yang ikut respons login dipakai langsung,
    tidak fetch /api/state kedua sesudah klik Masuk Dashboard. */
 var pre=store._loginState;store._loginState=null;
 var src=pre?Promise.resolve(pre):apiFetch(CONTRACT.state);
 return src.then(function(st){
  var serverRev=Number(st.revision)||0;
  store.revision=serverRev;setLocalRev(serverRev);
  store.mode='api';store.backendReady=true;store.conflict=false;
  if(st.data&&typeof mergeFn==='function'){
   var merged=mergeFn(st.data,store.user);
   if(merged&&typeof merged==='object')saveRaw(JSON.stringify(merged));
  }
  if(!st.data)schedulePush();
  return st})}
function activateUser(user){store.user=user||null;store.authenticated=!!user;return user}
function topDoorPath(){
 try{return window.top.location.pathname.replace(/^\/+|\/+$/g,'').toLowerCase()}
 catch(e){return location.pathname.replace(/^\/+|\/+$/g,'').toLowerCase()}}
function probePublic(){
 if(typeof fetch!=='function'){store.probeDone=true;return Promise.resolve(store)}
 return apiFetch(CONTRACT.publicState).then(function(st){
  if(!st||!st.ok)throw new Error('public state');
  store.backendAvailable=true;
  store.publicData=st.data||null;
  store.publicRevision=Number(st.revision)||0;
 }).catch(function(){
  store.backendAvailable=false;store.publicData=null;
 }).then(function(){store.probeDone=true;return store})}
function probe(){
 if(!/\/admin(\/|$)/.test(location.pathname))return probePublic();
 if(typeof fetch!=='function'){
  store.probeDone=true;return Promise.resolve(store)}
 store.doorPath=topDoorPath()||'admin';
 /* fix234: health + door + me paralel, bukan tiga antrean. */
 return Promise.all([
  apiFetch('/api/health'),
  apiFetch(CONTRACT.auth+'/door?path='+encodeURIComponent(store.doorPath))
   .catch(function(){return null}),
  apiFetch(CONTRACT.auth+'/me').catch(function(){return null}),
 ]).then(function(r){
  if(!r[0]||!r[0].ok)throw new Error('health');
  store.backendAvailable=true;
  store.doorAllowed=r[1]?!!r[1].allowed:null;
  if(r[2]&&r[2].ok&&r[2].user)activateUser(r[2].user);
  else activateUser(null);
 }).catch(function(){
  store.backendAvailable=false;store.doorAllowed=null;activateUser(null);
 }).then(function(){store.probeDone=true;return store})}
function belumUI(what){return function(){return Promise.reject(
 new Error(what+' API belum disambungkan UI; jalur lokal tetap jalan.'))}}
store.api={
 load:function(){return apiFetch(CONTRACT.state)},
 pull:pullState,
 save:function(db){var c=sanitizeForSync(db);
  if(!c)return Promise.reject(new Error('data tidak valid'));
  return apiFetch(CONTRACT.state,{method:'PUT',
   headers:{'x-csrf-token':csrfToken(),'if-match':String(store.revision)},
   body:JSON.stringify({schemaVersion:SCHEMA_VERSION,data:c})})
  .then(function(j){store.revision=j.revision;setLocalRev(j.revision);return j})},
 push:pushState,
 media:{
  list:function(){return apiFetch(CONTRACT.media)},
  upload:function(blob,meta){
   meta=meta||{};var q='?name='+encodeURIComponent(meta.name||'media')
    +'&alt='+encodeURIComponent(meta.alt||'')
    +'&caption='+encodeURIComponent(meta.caption||'');
   return fetch(CONTRACT.media+q,{method:'POST',credentials:'same-origin',
    headers:{'content-type':blob.type||'application/octet-stream',
     'x-csrf-token':csrfToken()},body:blob,
    signal:(typeof AbortSignal!=='undefined'&&AbortSignal.timeout)?AbortSignal.timeout(30000):undefined})
   .then(function(r){return r.json().catch(function(){return null}).then(function(j){
    if(!r.ok){var e=new Error((j&&j.error)||('HTTP '+r.status));e.status=r.status;throw e}
    return j})})},
  update:function(id,patch){return apiFetch(CONTRACT.media+'/'+encodeURIComponent(id),
   {method:'PATCH',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(patch||{})})},
  remove:function(id){return apiFetch(CONTRACT.media+'/'+encodeURIComponent(id),
   {method:'DELETE',headers:{'x-csrf-token':csrfToken()},body:'{}'})}},
 auth:{
  me:function(){return apiFetch(CONTRACT.auth+'/me').then(function(me){
   if(me&&me.user)activateUser(me.user);return me})},
  login:function(u,p){return apiFetch(CONTRACT.auth+'/login',
   {method:'POST',body:JSON.stringify({username:u,password:p})})
   .then(function(j){activateUser(j.user);
    store._loginState=j.state||null;return j})},
  setup:function(payload){
   var tok=setupToken();
   if(!tok){var e=new Error('Token setup installer tidak ada. Buka tautan setup sekali pakai dari installer.');e.status=403;return Promise.reject(e)}
   return apiFetch(CONTRACT.auth+'/setup',{method:'POST',
    headers:{'x-install-secret':tok},body:JSON.stringify(payload||{})})
   .then(function(j){clearSetupToken();store.setupTokenAvailable=false;
    activateUser(j.user);return j})
   .catch(function(e){
    if(e.status===409){clearSetupToken();store.setupTokenAvailable=false}
    throw e})},
  logout:function(){return apiFetch(CONTRACT.auth+'/logout',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},body:'{}'})
   .then(function(j){activateUser(null);store.mode='local';
    store.backendReady=false;store.conflict=false;return j})}},
 inbox:{
  comments:function(){return apiFetch(CONTRACT.comments)},
  messages:function(){return apiFetch(CONTRACT.messages)},
  commentStatus:function(id,status){return apiFetch(CONTRACT.comments+'/'+encodeURIComponent(id),
   {method:'PATCH',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify({status:status})})},
  commentDelete:function(id){return apiFetch(CONTRACT.comments+'/'+encodeURIComponent(id),
   {method:'DELETE',headers:{'x-csrf-token':csrfToken()},body:'{}'})},
  commentReply:function(payload){return apiFetch(CONTRACT.comments,
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})},
  messageStatus:function(id,status){return apiFetch(CONTRACT.messages+'/'+encodeURIComponent(id),
   {method:'PATCH',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify({status:status})})},
  messageDelete:function(id){return apiFetch(CONTRACT.messages+'/'+encodeURIComponent(id),
   {method:'DELETE',headers:{'x-csrf-token':csrfToken()},body:'{}'})}},
 aiTokens:{
  list:function(){return apiFetch('/api/ai-tokens')},
  create:function(payload){return apiFetch('/api/ai-tokens',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})},
  revoke:function(id){return apiFetch('/api/ai-tokens/'+encodeURIComponent(id),
   {method:'DELETE',headers:{'x-csrf-token':csrfToken()},body:'{}'})}},
 news:{
  sources:function(){return apiFetch('/api/news/sources')},
  addSource:function(payload){return apiFetch('/api/news/sources',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})},
  disableSource:function(id){return apiFetch('/api/news/sources/'+encodeURIComponent(id),
   {method:'DELETE',headers:{'x-csrf-token':csrfToken()},body:'{}'})},
  ingest:function(sourceId){return apiFetch('/api/news/ingest',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify({source_id:sourceId})})},
  queue:function(){return apiFetch('/api/news/queue')},
  approve:function(id){return apiFetch('/api/news/queue/'+encodeURIComponent(id)+'/approve',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},body:'{}'})},
  reject:function(id){return apiFetch('/api/news/queue/'+encodeURIComponent(id)+'/reject',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},body:'{}'})}},
 opini:{
  list:function(){return apiFetch('/api/opini')},
  create:function(payload){return apiFetch('/api/opini',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})}},
 redaksi:{
  list:function(){return apiFetch('/api/redaksi')},
  create:function(payload){return apiFetch('/api/redaksi',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})}},
 commerce:{
  settings:function(){return apiFetch('/api/payment-settings')},
  saveSettings:function(payload){return apiFetch('/api/payment-settings',
   {method:'PUT',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})},
  methods:function(){return apiFetch('/api/payment-methods')},
  checkout:function(payload){return apiFetch('/api/checkout',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})},
  payments:function(){return apiFetch('/api/payments')},
  report:function(days){return apiFetch('/api/payments/report?range='+(days||30))},
  notifications:function(){return apiFetch('/api/notifications/summary')},
  paymentStatus:function(id,status){return apiFetch('/api/payments/'+encodeURIComponent(id),
   {method:'PATCH',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify({status:status})})},
  courses:function(){return apiFetch('/api/courses?all=1')},
  createCourse:function(payload){return apiFetch('/api/courses',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})},
  modules:function(courseId){return apiFetch('/api/courses/'+encodeURIComponent(courseId)+'/modules')},
  createModule:function(courseId,payload){return apiFetch('/api/courses/'+encodeURIComponent(courseId)+'/modules',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})},
  lessons:function(courseId){return apiFetch('/api/courses/'+encodeURIComponent(courseId)+'/lessons')},
  createLesson:function(courseId,payload){return apiFetch('/api/courses/'+encodeURIComponent(courseId)+'/lessons',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})},
  enrollments:function(){return apiFetch('/api/enrollments')},
  enroll:function(payload){return apiFetch('/api/enrollments',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify(payload||{})})},
  progress:function(lessonId,completed){return apiFetch('/api/lessons/'+encodeURIComponent(lessonId)+'/progress',
   {method:'POST',headers:{'x-csrf-token':csrfToken()},
    body:JSON.stringify({completed:!!completed})})},
  certificates:function(){return apiFetch('/api/certificates')}},
 public:{
  state:function(){return apiFetch(CONTRACT.publicState)},
  comments:function(slug){return apiFetch('/api/articles/'+encodeURIComponent(slug)+'/comments')},
  comment:function(slug,payload){return apiFetch('/api/articles/'+encodeURIComponent(slug)+'/comments',
   {method:'POST',body:JSON.stringify(payload||{})})},
  message:function(payload){return apiFetch(CONTRACT.messages,
   {method:'POST',body:JSON.stringify(payload||{})})},
  view:belumUI('View'),
  unlock:function(slug,password){return apiFetch(CONTRACT.publicUnlock,
   {method:'POST',body:JSON.stringify({slug:slug,password:password})})}}};
window.CmsStore=store;
store.ready=probe();store.publicReady=store.ready;
})();
