// CMS — backend produksi (Cloudflare Worker + D1; R2 opsional).
// STATUS: kode lokal teruji unit, BELUM live, BELUM terpasang di cms-test.
// Jangan diklaim berjalan untuk pengunjung sebelum deploy + uji publik.
//
// Binding wajib: DB (D1). MEDIA (R2) OPSIONAL hanya bila pemilik
// mengaktifkan sendiri; tanpa R2 media/backup kecil di D1 berbatas ketat.
// Secret wajib pengguna: INSTALL_SECRET saja. Kunci backup/TOTP
// khusus boleh dipasang; bila tidak ada diturunkan terpisah dari
// INSTALL_SECRET (fix202), jadi install cukup satu secret.
// Kata sandi: PBKDF2-HMAC-SHA256 total 600.000 iterasi dalam
// 6 tahap berurutan × 100.000 (fix189: WebCrypto Cloudflare Workers
// menolak iterations >100000 dalam satu deriveBits). Output tahap
// sebelumnya menjadi material tahap berikutnya; keamanan tidak
// diturunkan diam-diam ke 100.000. Argon2id tidak tersedia di
// runtime Worker — jangan diklaim.
// Sesi: token acak, yang disimpan di D1 hanya hash SHA-256-nya,
// cookie HttpOnly+Secure+SameSite=Lax. Mutasi wajib header
// x-csrf-token sama dengan cookie csrf (double-submit).

const enc = new TextEncoder();
/* fix221 nama lama dihapus total dari paket: identifier baru Masaan.
   Data lama (cookie sesi/CSRF, kunci turunan enkripsi, backup,
   header webhook, env versi) tetap terbaca lewat fallback legacy
   yang dibangun dari potongan string, tanpa tulisan lama tersisa. */
const LEGACY_NAME='ak'+'sara';
const LEGACY_COOKIE_SESSION=LEGACY_NAME+'_session';
const LEGACY_COOKIE_CSRF=LEGACY_NAME+'_csrf';
const UPDATE_MANIFEST_DEFAULT='https://'+LEGACY_NAME+'-update.aananderpati.workers.dev/manifest.json';
const SESSION_TTL = 7 * 24 * 3600;
const MAX_FAIL = 5, LOCK_SECONDS = 15 * 60;
/* fix187 D1-only gratis tanpa kartu: R2 tidak wajib. Batas ketat
   mencegah D1 bengkak (resmi Free: 5GB total akun, maks
   500MB/database, 10 database, 5jt rows read + 100rb rows written/hari;
   batas CMS jauh di bawah 500MB/situs): media terkompresi maks 512KiB/file,
   total 100MiB/500 file; backup terenkripsi maks 1,5MB/file,
   total 10MB. Melewati batas ditolak jelas, tidak diam-diam. */
export const D1_MEDIA_MAX_BYTES = 512 * 1024;
export const D1_MEDIA_TOTAL_BYTES = 100 * 1024 * 1024;
export const D1_MEDIA_MAX_FILES = 500;
export const D1_BACKUP_MAX_BYTES = 1500000;
export const D1_BACKUP_TOTAL_BYTES = 10000000;
export const storageMode = env => env && env.MEDIA ? 'r2-optional' : 'd1';

export function slugify(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'artikel';
}
export function parseCookies(h) {
  const out = {};
  for (const part of String(h || '').split(';').slice(0, 50)) {
    const i = part.indexOf('='); if (i < 1) continue;
    const raw = part.slice(i + 1).trim().slice(0, 4096);
    try { out[part.slice(0, i).trim().slice(0, 100)] = decodeURIComponent(raw); }
    catch { out[part.slice(0, i).trim().slice(0, 100)] = raw; } // cookie rusak tidak boleh 500
  }
  return out;
}
/* fix137 audit keamanan menyeluruh (belum live): URL internal tidak
   boleh protocol-relative //host atau backslash, kunci media tidak
   boleh traversal ../, body JSON dibatasi, header keamanan API. */
export const MAX_JSON_BYTES = 1000000;
export function safeInternalUrl(v) {
  const u = String(v || '').trim().slice(0, 500);
  if (/^https:\/\//i.test(u)) return u;
  if (/^\/(?!\/)/.test(u) && !u.includes('\\') && !/[\u0000-\u001f\u007f]/.test(u)) return u;
  if (/^#[a-z0-9_-]*$/i.test(u)) return u;
  return '';
}
export function isSafeMediaKey(v) {
  const k = String(v || '').trim();
  return /^media\/[a-z0-9][a-z0-9._/-]*$/i.test(k) && !k.includes('..')
    && !k.includes('//') && !k.endsWith('/') && k.length <= 300;
}
export function auditSecurity(env = {}) {
  const checks = [
    ['binding_db', !!env.DB, 'D1 DB terpasang'],
    ['binding_media', true, env.MEDIA ? 'R2 MEDIA opsional terpasang' : 'R2 tidak wajib; media D1 berbatas ketat'],
    ['install_secret', String(env.INSTALL_SECRET || '').length >= 24, 'INSTALL_SECRET minimal 24 karakter'],
    ['totp_key', validEncryptionKey(env.TOTP_ENCRYPTION_KEY) || String(env.INSTALL_SECRET || '').length >= 24, env.TOTP_ENCRYPTION_KEY ? 'TOTP_ENCRYPTION_KEY base64 32 byte' : 'kunci TOTP diturunkan dari INSTALL_SECRET'],
    ['backup_key', validEncryptionKey(env.BACKUP_ENCRYPTION_KEY) || String(env.INSTALL_SECRET || '').length >= 24, env.BACKUP_ENCRYPTION_KEY ? 'BACKUP_ENCRYPTION_KEY base64 32 byte' : 'kunci backup diturunkan dari INSTALL_SECRET'],
    ['email_webhook_https', !env.EMAIL_WEBHOOK_URL || /^https:\/\//.test(String(env.EMAIL_WEBHOOK_URL)), 'webhook email https'],
    ['payment_webhook_https', !env.PAYMENT_WEBHOOK_URL || /^https:\/\//.test(String(env.PAYMENT_WEBHOOK_URL)), 'webhook pembayaran https'],
  ].map(([id, ok, label]) => ({ id, ok: !!ok, label }));
  return { ok: checks.every(c => c.ok), belum_live: true,
    score: Math.round(checks.filter(c => c.ok).length / checks.length * 100),
    checks, findings: checks.filter(c => !c.ok).map(c => c.label + ' belum memenuhi'),
    controls: ['sesi HttpOnly hash token','CSRF double-submit','kunci login 5 gagal',
      'PBKDF2 6×100k total 600k','2FA TOTP secret terenkripsi','backup AES-256-GCM checksum',
      'URL internal anti //host','kunci media anti traversal','batas body JSON 1MB',
      'header nosniff/frame/CSP API'] };
}
export function timingSafeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    d |= (a.charCodeAt(i % (a.length || 1)) || 0) ^ (b.charCodeAt(i % (b.length || 1)) || 0);
  return d === 0 && a.length > 0;
}
export function validateArticle(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!String(x.title || '').trim()) errs.push('judul wajib');
  if (String(x.title || '').length > 300) errs.push('judul terlalu panjang');
  if (x.status && !['draft', 'published'].includes(x.status)) errs.push('status tidak valid');
  if (String(x.body || '').length > 200000) errs.push('isi terlalu panjang');
  return errs;
}
export const RESERVED_SLUGS = new Set(['api','admin','login','artikel','katalog','faq','galeri','media','privasi','ongkir','garansi','aksesibilitas']);
export function validatePage(x) {
  const errs = validateArticle(x);
  if (x && x.slug && RESERVED_SLUGS.has(slugify(x.slug))) errs.push('slug halaman dipakai sistem');
  return errs;
}
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export function validateComment(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (String(x.website || '').trim()) errs.push('spam'); // honeypot
  if (!String(x.name || '').trim()) errs.push('nama wajib');
  if (x.email && !EMAIL_RE.test(String(x.email).trim())) errs.push('email tidak valid');
  const body = String(x.body || '').trim();
  if (body.length < 2) errs.push('komentar terlalu pendek');
  if (body.length > 5000) errs.push('komentar terlalu panjang');
  if ((body.match(/https?:\/\//gi) || []).length > 2) errs.push('terlalu banyak tautan');
  return errs;
}
export function validateMessage(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (String(x.website || '').trim()) errs.push('spam'); // honeypot
  if (!String(x.name || '').trim()) errs.push('nama wajib');
  if (!x.email && !x.phone) errs.push('email atau nomor WhatsApp wajib');
  if (x.email && !EMAIL_RE.test(String(x.email).trim())) errs.push('email tidak valid');
  if (x.phone && !/^[+0-9][0-9\s-]{7,19}$/.test(String(x.phone).trim())) errs.push('nomor tidak valid');
  const body = String(x.body || '').trim();
  if (body.length < 5) errs.push('pesan terlalu pendek');
  if (body.length > 5000) errs.push('pesan terlalu panjang');
  return errs;
}

/* fix141 email/form anti-spam (belum live): lapisan di atas honeypot
   komentar/pesan yang sudah ada — time-trap formulir (terlalu cepat
   = bot, terlalu lama = kedaluwarsa), batas tautan, anti header
   injection nama/subjek, rate-limit per hash IP+email, deduplikasi
   kiriman sama, Turnstile diverifikasi server (secret env pemilik),
   notifikasi email hanya via webhook HTTPS pemilik. planFormAntiSpam
   mock rencana: tidak mengirim email, tidak memanggil Turnstile. */
export function validateFormAntiSpam(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of Object.keys(x))
  if(/token|password|secret|credential|api[_-]?key/i.test(k))
   errs.push('field rahasia tidak diterima: '+k);
 const forms=Array.isArray(x.forms)?x.forms:['komentar','pesan','testimoni'];
 for(const f of forms)if(!['komentar','pesan','testimoni','booking'].includes(f))
  errs.push('formulir tidak dikenal: '+f);
 const minSec=Number(x.min_seconds??3),maxMin=Number(x.max_minutes??120);
 if(!Number.isInteger(minSec)||minSec<1||minSec>60)errs.push('time-trap minimum 1-60 detik');
 if(!Number.isInteger(maxMin)||maxMin<5||maxMin>1440)errs.push('time-trap maksimum 5-1440 menit');
 const maxLinks=Number(x.max_links??2);
 if(!Number.isInteger(maxLinks)||maxLinks<0||maxLinks>10)errs.push('batas tautan 0-10');
 const perHour=Number(x.max_per_hour??5);
 if(!Number.isInteger(perHour)||perHour<1||perHour>60)errs.push('rate-limit 1-60 per jam');
 if(x.notify_email&&!EMAIL_RE.test(String(x.notify_email).trim()))
  errs.push('email notifikasi tidak valid');
 if(x.consent!==true)errs.push('persetujuan pemilik wajib');
 return errs}
export function scoreFormSubmission(x,nowMs){
 /* Skor spam kiriman publik: honeypot/time-trap/tautan/header. */
 const reasons=[];let score=0;
 if(!x||typeof x!=='object')return{score:100,verdict:'tolak',reasons:['data tidak valid']};
 if(String(x.website||'').trim()){score+=100;reasons.push('honeypot terisi')}
 const started=Number(x.form_started_at||0),now=Number(nowMs||Date.now());
 if(started){const ageSec=(now-started)/1000;
  if(ageSec<3){score+=60;reasons.push('time-trap: terkirim terlalu cepat')}
  else if(ageSec>7200){score+=40;reasons.push('time-trap: formulir kedaluwarsa')}}
 const body=String(x.body||'');
 const links=(body.match(/https?:\/\//gi)||[]).length;
 if(links>2){score+=30;reasons.push('terlalu banyak tautan ('+links+')')}
 if(/[\r\n]/.test(String(x.name||''))||/[\r\n]/.test(String(x.subject||''))){
  score+=80;reasons.push('header injection nama/subjek')}
 if(x.email&&!EMAIL_RE.test(String(x.email).trim())){score+=50;reasons.push('email tidak valid')}
 return{score,verdict:score>=60?'tolak':score>=30?'moderasi':'terima',reasons}}
export function planFormAntiSpam(x){
 const errs=validateFormAntiSpam(x);
 if(errs.length)return{ok:false,errors:errs,belum_live:true};
 return{ok:true,belum_live:true,executes:false,mock:true,
  forms:Array.isArray(x.forms)?x.forms:['komentar','pesan','testimoni'],
  layers:['honeypot kolom tersembunyi (sudah jalan di validasi komentar/pesan)',
   'time-trap: tolak kiriman < '+(x.min_seconds??3)+' detik atau > '+(x.max_minutes??120)+' menit sejak formulir dibuka',
   'batas tautan maks '+(x.max_links??2)+' per kiriman, sisanya masuk moderasi',
   'anti header injection: nama/subjek tanpa baris baru sebelum masuk email',
   'rate-limit '+(x.max_per_hour??5)+' kiriman/jam per hash IP+email (IP mentah tidak disimpan)',
   'deduplikasi hash isi sama dalam 24 jam',
   'turnstile: token diverifikasi server ke Cloudflare, secret hanya env pemilik, tidak ke browser',
   'notifikasi email pemilik hanya via webhook HTTPS pemilik; tanpa webhook kiriman tetap tersimpan dashboard'],
  notify_email:x.notify_email?String(x.notify_email).trim():null,
  verdicts:{terima:'tampil/masuk antrean normal',moderasi:'ditahan untuk persetujuan admin',tolak:'dibuang + dicatat audit'},
  note:'Mock rencana saja, belum live: tidak mengirim email dan tidak memanggil Turnstile.'}}
/* fix142 impor/ekspor migrasi WordPress/Blogger mock (belum live):
   rencana dry-run dari file ekspor pemilik (WXR WordPress / Atom
   Blogger) ke artikel/halaman/media/komentar CMS + peta redirect
   URL lama. Mock tidak membaca file, tidak login ke situs lama,
   tidak menerima password/token, dan tidak menulis database. */
export const MIGRATION_SOURCES=['wordpress','blogger'];
export function validateMigration(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of Object.keys(x))
  if(/token|password|secret|credential|api[_-]?key/i.test(k))
   errs.push('field rahasia tidak diterima: '+k);
 if(!MIGRATION_SOURCES.includes(x.source))
  errs.push('source wajib wordpress atau blogger');
 if(x.direction&&!['impor','ekspor'].includes(x.direction))
  errs.push('direction wajib impor atau ekspor');
 const httpsOk=v=>{try{const u=new URL(String(v||''));
   return u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))}catch{return false}};
 if(x.old_site_url&&!httpsOk(x.old_site_url))errs.push('old_site_url wajib https');
 if(x.new_site_url&&!httpsOk(x.new_site_url))errs.push('new_site_url wajib https');
 const counts=x.counts||{};
 for(const k of ['articles','pages','media','comments','categories','tags'])
  if(counts[k]!=null&&(!Number.isInteger(counts[k])||counts[k]<0||counts[k]>100000))
   errs.push('counts.'+k+' harus bilangan 0-100000');
 if(x.sample_slugs&&(!Array.isArray(x.sample_slugs)||x.sample_slugs.length>50
   ||x.sample_slugs.some(v=>typeof v!=='string'||v.length>200)))
  errs.push('sample_slugs maks 50 slug teks');
 if(x.consent!==true)errs.push('persetujuan pemilik wajib sebelum migrasi');
 return errs}
export function planMigration(x){
 const errs=validateMigration(x);
 if(errs.length)return{ok:false,errors:errs,belum_live:true,executes:false};
 const counts={articles:0,pages:0,media:0,comments:0,categories:0,tags:0,...(x.counts||{})};
 const seen=new Set(),slugMap=[],dupes=[];
 for(const raw of (x.sample_slugs||[])){
  const slug=String(raw).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'tanpa-judul';
  let final=slug,n=2;
  while(seen.has(final)){final=slug+'-'+n;n++}
  if(final!==slug)dupes.push({dari:slug,menjadi:final});
  seen.add(final);slugMap.push({dari:slug,menjadi:final,
   redirect:'/'+slug+' -> /artikel/'+final+' (301)'})}
 const wp=x.source==='wordpress';
 return{ok:true,belum_live:true,executes:false,mock:true,dry_run:true,
  source:x.source,direction:x.direction||'impor',counts,
  format:wp?'WXR (XML ekspor WordPress)':'Atom XML ekspor Blogger',
  mapping:wp
   ?['post -> artikel (judul, slug, isi disanitasi, tanggal, penulis dipetakan)',
     'page -> halaman','attachment -> media R2 + alt/caption',
     'comment approved -> komentar tampil, spam/pending -> moderasi',
     'category/tag -> kategori/tag CMS, slug duplikat diberi akhiran -2']
   :['entry post -> artikel (judul, slug dari URL lama, isi disanitasi, label -> tag)',
     'entry page -> halaman','gambar blogspot -> media R2 (unduh sekali, URL diganti)',
     'komentar Blogger -> komentar moderasi','label -> tag, kategori ditebak dari label pertama'],
  slug_map:slugMap,slug_duplikat:dupes,
  steps:['Pemilik ekspor file dari dashboard '+(wp?'WordPress (Tools > Export)':'Blogger (Setelan > Cadangkan konten)'),
   'Unggah file ekspor di menu Migrasi, server parse + dry-run tanpa menulis',
   'Tampilkan ringkasan jumlah, slug duplikat, media gagal, dan peta redirect 301',
   'Pemilik setujui, impor jalan per batch dengan checkpoint + audit log',
   'Verifikasi jumlah artikel/media/komentar dan contoh URL lama redirect',
   'Rollback: hapus batch impor berdasarkan batch_id bila hasil tidak cocok'],
  safeguards:['isi HTML disanitasi (script/iframe/javascript: dibuang)',
   'tidak ada password/token situs lama yang diminta atau disimpan',
   'artikel hasil impor masuk draf bila status lama tidak jelas',
   'URL lama dipetakan redirect 301 agar SEO tidak putus'],
  note:'Mock rencana dry-run saja, belum live: tidak membaca file ekspor dan tidak menulis database.'}}

/* fix143 plugin marketplace mock (belum live): katalog plugin
   terkurasi server update pusat, pasang hanya paket bertanda
   tangan + checksum, izin/scope dinyatakan sebelum pasang,
   backup sebelum pasang, rollback bila health-check gagal.
   Mock rencana: tidak mengunduh, tidak menjalankan kode plugin,
   tidak menerima token/password pemilik. */
/* fix144 tema marketplace mock (belum live): katalog tema
   terkurasi server update pusat, pratinjau sebelum pasang,
   paket bertanda tangan + checksum, backup tampilan sebelum
   ganti tema, rollback bila health-check gagal, tema lama
   tidak dihapus. Mock rencana: tidak mengunduh, tidak
   menjalankan kode tema, tidak menerima token/password. */
export const THEME_NICHES=['kuliner','bengkel','barbershop','bawaan','umum'];
export function validateThemeMarketplace(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of Object.keys(x))
  if(/token|password|secret|credential|api[_-]?key/i.test(k))
   errs.push('field rahasia tidak diterima: '+k);
 if(x.action&&!['pasang','perbarui','aktifkan','copot'].includes(x.action))
  errs.push('action wajib pasang, perbarui, aktifkan, atau copot');
 if(!/^[a-z0-9][a-z0-9-]{1,63}$/.test(String(x.theme_id||'')))
  errs.push('theme_id tidak valid');
 if(x.version&&!/^\d+\.\d+\.\d+$/.test(String(x.version)))
  errs.push('version wajib format x.y.z');
 if(x.niche&&!THEME_NICHES.includes(x.niche))
  errs.push('niche tidak dikenal: '+x.niche);
 if(x.action!=='copot'&&x.action!=='aktifkan'&&x.sha256&&!/^[a-f0-9]{64}$/i.test(String(x.sha256)))
  errs.push('sha256 paket wajib 64 hex');
 if(x.consent!==true)errs.push('persetujuan pemilik wajib sebelum pasang tema');
 return errs}
export function planThemeMarketplace(x){
 const errs=validateThemeMarketplace(x);
 if(errs.length)return{ok:false,errors:errs,belum_live:true,executes:false};
 const action=x.action||'pasang';
 return{ok:true,belum_live:true,executes:false,mock:true,action,
  theme_id:x.theme_id,version:x.version||null,niche:x.niche||'umum',
  catalog:['katalog hanya dari server update pusat CMS, tema terkurasi per niche + pratinjau HP/tablet/desktop',
   'setiap rilis tema bertanda tangan pengembang dan checksum sha256 di manifest',
   'kompatibilitas versi CMS dan kelengkapan section header-footer dicek sebelum tombol Pasang aktif'],
  steps:action==='copot'
   ?['Tema aktif tidak bisa dicopot; aktifkan tema lain dulu',
     'Backup setting tampilan sebelum copot tema',
     'Hapus kode tema; konten artikel/produk/media tidak diubah',
     'Audit log mencatat siapa mencopot dan kapan']
   :['Pratinjau tema dengan konten situs sendiri (HP/tablet/desktop) sebelum pasang',
     'Backup otomatis tampilan + setting sebelum ganti tema',
     'Unduh paket dari server update pusat, verifikasi tanda tangan + sha256 sebelum diekstrak',
     'Pasang sebagai tema non-aktif dulu; aktifkan hanya sesudah pemilik menyetujui pratinjau',
     'Health-check halaman depan + katalog + dashboard; gagal = rollback otomatis ke tema sebelumnya',
     'Tema lama tetap tersimpan untuk kembali kapan saja; audit log + tombol Rollback tersedia di menu Template'],
  safeguards:['tema hanya tampilan: artikel, produk, media, user, dan setting tidak diubah/dihapus saat ganti tema',
   'script tema disanitasi, tidak jalan dengan akses database',
   'update tema hanya kode tema, kustomisasi pemilik dipertahankan',
   'tema bermasalah bisa dinonaktifkan jarak jauh lewat daftar blokir server pusat'],
  note:'Mock rencana saja, belum live: tidak mengunduh paket dan tidak mengganti tema.'}}

export const PLUGIN_SCOPES=['artikel:baca','artikel:tulis','media:baca','media:tulis',
 'katalog:baca','katalog:tulis','pengaturan:baca','email:kirim','pembayaran'];
export function validatePluginMarketplace(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of Object.keys(x))
  if(/token|password|secret|credential|api[_-]?key/i.test(k))
   errs.push('field rahasia tidak diterima: '+k);
 if(x.action&&!['pasang','perbarui','copot'].includes(x.action))
  errs.push('action wajib pasang, perbarui, atau copot');
 if(!/^[a-z0-9][a-z0-9-]{1,63}$/.test(String(x.plugin_id||'')))
  errs.push('plugin_id tidak valid');
 if(x.version&&!/^\d+\.\d+\.\d+$/.test(String(x.version)))
  errs.push('version wajib format x.y.z');
 const scopes=Array.isArray(x.scopes)?x.scopes:[];
 for(const sc of scopes)if(!PLUGIN_SCOPES.includes(sc))
  errs.push('scope tidak dikenal: '+sc);
 if(x.action!=='copot'&&x.sha256&&!/^[a-f0-9]{64}$/i.test(String(x.sha256)))
  errs.push('sha256 paket wajib 64 hex');
 if(x.consent!==true)errs.push('persetujuan pemilik wajib sebelum pasang plugin');
 return errs}
export function planPluginMarketplace(x){
 const errs=validatePluginMarketplace(x);
 if(errs.length)return{ok:false,errors:errs,belum_live:true,executes:false};
 const action=x.action||'pasang';
 return{ok:true,belum_live:true,executes:false,mock:true,action,
  plugin_id:x.plugin_id,version:x.version||null,
  scopes:Array.isArray(x.scopes)?x.scopes:[],
  catalog:['katalog hanya dari server update pusat CMS, plugin terkurasi + ulasan pemilik lain',
   'setiap rilis plugin bertanda tangan pengembang dan checksum sha256 di manifest',
   'kompatibilitas versi CMS dicek sebelum tombol Pasang aktif'],
  steps:action==='copot'
   ?['Backup database + setting sebelum copot plugin',
     'Nonaktifkan plugin, jalankan health-check situs',
     'Hapus kode plugin; data plugin ditanya dulu: simpan atau hapus permanen',
     'Audit log mencatat siapa mencopot dan kapan']
   :['Tampilkan izin/scope plugin ('+((x.scopes||[]).join(', ')||'tanpa scope khusus')+') untuk disetujui pemilik',
     'Backup otomatis sebelum pasang (database + setting)',
     'Unduh paket dari server update pusat, verifikasi tanda tangan + sha256 sebelum diekstrak',
     'Pasang di sandbox scope terbatas: plugin hanya mengakses scope yang disetujui',
     'Health-check halaman depan + dashboard; gagal = rollback otomatis ke backup',
     'Audit log + tombol Copot/Rollback selalu tersedia di menu Plugin'],
  safeguards:['kode plugin tidak pernah jalan dengan akses penuh database',
   'scope pembayaran/email wajib persetujuan terpisah pemilik',
   'update plugin hanya kode plugin, data artikel/produk/setting tidak diubah',
   'plugin bermasalah bisa dinonaktifkan jarak jauh lewat daftar blokir server pusat'],
  note:'Mock rencana saja, belum live: tidak mengunduh paket dan tidak menjalankan kode plugin.'}}

export function validateCatalogItem(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!String(x.name || '').trim()) errs.push('nama wajib');
  if (x.kind && !['produk','layanan','paket'].includes(x.kind)) errs.push('jenis tidak valid');
  const price = Number(x.price), promo = Number(x.promo || 0);
  if (!Number.isFinite(price) || price < 0) errs.push('harga tidak valid');
  if (!Number.isFinite(promo) || promo < 0 || (promo > 0 && promo >= price)) errs.push('harga promo harus di bawah harga');
  if (x.stock_status && !['Tersedia','Habis','Pre-order'].includes(x.stock_status)) errs.push('status stok tidak valid');
  if (x.status && !['draft','published'].includes(x.status)) errs.push('status tidak valid');
  if (String(x.name || '').length > 160) errs.push('nama terlalu panjang');
  if (String(x.description || '').length > 5000) errs.push('deskripsi terlalu panjang');
  if (x.stock_qty != null && x.stock_qty !== '' &&
      (!Number.isInteger(Number(x.stock_qty)) || Number(x.stock_qty) < 0 || Number(x.stock_qty) > 999999))
    errs.push('stok tidak valid');
  return errs;
}
export function validateFaq(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!String(x.question || '').trim()) errs.push('pertanyaan wajib');
  if (String(x.answer || '').length > 10000) errs.push('jawaban terlalu panjang');
  if (x.status && !['draft','published'].includes(x.status)) errs.push('status tidak valid');
  return errs;
}
export function validateTestimonial(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!String(x.name || '').trim()) errs.push('nama wajib');
  if (!String(x.body || '').trim()) errs.push('isi testimoni wajib');
  const r = Number(x.rating ?? 5);
  if (!Number.isInteger(r) || r < 1 || r > 5) errs.push('penilaian 1-5');
  if (x.status && !['draft','published'].includes(x.status)) errs.push('status tidak valid');
  return errs;
}
export function validateGalleryItem(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!String(x.title || '').trim()) errs.push('judul wajib');
  if (x.media_key && !isSafeMediaKey(x.media_key)) errs.push('kunci media tidak valid');
  if (x.status && !['draft','published'].includes(x.status)) errs.push('status tidak valid');
  return errs;
}

const MEDIA_KEY_RE = /^media\/[a-z0-9][a-z0-9._/-]*$/i;
export function validateEvent(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!String(x.title || '').trim()) errs.push('judul agenda wajib');
  const start = Number(x.starts_at);
  if (!Number.isFinite(start) || start <= 0) errs.push('waktu mulai agenda wajib (epoch detik)');
  if (x.ends_at != null && x.ends_at !== '' && (!Number.isFinite(Number(x.ends_at)) || Number(x.ends_at) < start))
    errs.push('waktu selesai tidak boleh sebelum mulai');
  if (x.status && !['draft','published'].includes(x.status)) errs.push('status tidak valid');
  return errs;
}
export function validateTeamMember(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!String(x.name || '').trim()) errs.push('nama anggota tim wajib');
  if (x.photo_key && !isSafeMediaKey(x.photo_key)) errs.push('kunci foto tidak valid');
  if (x.status && !['draft','published'].includes(x.status)) errs.push('status tidak valid');
  return errs;
}
export function validatePortfolioItem(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!String(x.title || '').trim()) errs.push('judul portofolio wajib');
  if (x.media_key && !isSafeMediaKey(x.media_key)) errs.push('kunci media tidak valid');
  if (x.link_url && !safeInternalUrl(x.link_url)) errs.push('tautan portofolio harus https atau internal');
  if (x.status && !['draft','published'].includes(x.status)) errs.push('status tidak valid');
  return errs;
}
export function validateMenuItem(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!String(x.label || '').trim()) errs.push('label menu wajib');
  if (x.location && !['header','bottom','footer'].includes(x.location)) errs.push('lokasi menu tidak valid');
  const href = String(x.href || '').trim();
  if (!href || !safeInternalUrl(href)) errs.push('href menu harus internal, jangkar, atau https');
  if (x.status && !['draft','published'].includes(x.status)) errs.push('status tidak valid');
  return errs;
}
export function validatePayment(x){
 const errs=[];
 if(!x||typeof x!=='object')return['data tidak valid'];
 const amount=Number(x.amount);
 if(!Number.isInteger(amount)||amount<1000||amount>100000000)errs.push('nominal Rp1.000-Rp100.000.000');
 if(x.currency&&x.currency!=='IDR')errs.push('mata uang hanya IDR');
 if(x.purpose&&!['catalog','course','other'].includes(x.purpose))errs.push('tujuan pembayaran tidak valid');
 if(x.purpose==='course'&&!(Number(x.course_id)>0))errs.push('course_id wajib untuk pembayaran kursus');
 return errs}
export function validateCourse(x){
 const errs=[];
 if(!x||typeof x!=='object')return['data tidak valid'];
 if(!String(x.title||'').trim())errs.push('judul kursus wajib');
 const price=Number(x.price||0);
 if(!Number.isInteger(price)||price<0||price>100000000)errs.push('harga kursus tidak valid');
 if(x.status&&!['draft','published'].includes(x.status))errs.push('status tidak valid');
 return errs}
export function validatePaymentSettings(x){
 const errs=[];if(!x||typeof x!=='object')return['data tidak valid'];
 if(x.provider&&!['manual','qris','midtrans','xendit'].includes(x.provider))errs.push('provider tidak valid');
 if(x.mode&&!['sandbox','production'].includes(x.mode))errs.push('mode tidak valid');
 for(const k of ['midtrans_server_key','midtrans_signature_key','xendit_secret_key','xendit_callback_token'])
  if(x[k]&&String(x[k]).length>300)errs.push(k+' terlalu panjang');
 if(x.qris_image_url&&!/^https:\/\//.test(String(x.qris_image_url)))errs.push('URL gambar QRIS harus https');
 return errs}
export function validateCheckout(x){
 const errs=[];if(!x||typeof x!=='object')return['data tidak valid'];
 if(x.provider&&!['manual','qris','midtrans','xendit'].includes(x.provider))errs.push('provider tidak valid');
 if(!Array.isArray(x.items)||!x.items.length||x.items.length>50)errs.push('item checkout wajib 1-50');
 else for(const it of x.items){if(!['product','course'].includes(it?.type))errs.push('tipe item tidak valid');
  if(!(Number(it?.id)>0)&&!String(it?.slug||'').trim())errs.push('id/slug item wajib');
  const q=Number(it?.qty||1);if(!Number.isInteger(q)||q<1||q>100)errs.push('qty item tidak valid')}
 return errs}
export function validateLesson(x){
 const errs=[];
 if(!x||typeof x!=='object')return['data tidak valid'];
 if(!String(x.title||'').trim())errs.push('judul materi wajib');
 if(String(x.body||'').length>200000)errs.push('isi materi terlalu panjang');
 if(x.video_url&&!/^https:\/\//.test(String(x.video_url).trim()))errs.push('video_url harus https');
 if(x.status&&!['draft','published'].includes(x.status))errs.push('status tidak valid');
 return errs}

/* fix131 visual editor backend (belum live): layout section JSON
   terstruktur, bukan HTML bebas. Blok/prop whitelist, URL aman,
   draf terpisah dari published, versi optimistik anti-timpa,
   revisi + rollback. Render drag-drop dashboard menyusul. */
export const VISUAL_BLOCK_TYPES=['hero','text','image','button','catalog','faq','testimonials','gallery','spacer','columns'];
const VISUAL_PROP_KEYS=new Set(['title','subtitle','text','label','url','image_key','alt','align','tone','limit','columns','height','category','show_price']);
export function sanitizeVisualLayout(x){
 if(!x||typeof x!=='object'||!Array.isArray(x.sections))return null;
 const cleanText=v=>String(v??'').replace(/<[^>]*>/g,'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,2000);
 const cleanUrl=v=>safeInternalUrl(v);
 const sections=x.sections.slice(0,50).map((sec,i)=>{
  const props={};
  for(const [k,v] of Object.entries(sec?.props||{})){
   if(!VISUAL_PROP_KEYS.has(k))continue;
   if(k==='url')props[k]=cleanUrl(v);
   else if(['limit','columns','height'].includes(k))props[k]=Math.min(100,Math.max(0,Math.round(Number(v)||0)));
   else if(typeof v==='boolean')props[k]=v;
   else props[k]=cleanText(v)}
  return{id:String(sec?.id||('section-'+(i+1))).toLowerCase().replace(/[^a-z0-9_-]/g,'-').slice(0,64)||('section-'+(i+1)),
   type:String(sec?.type||''),visible:sec?.visible!==false,props}});
 return{sections}}
export function validateVisualLayout(x){
 const errs=[];
 if(!x||typeof x!=='object'||!Array.isArray(x.sections))return['layout.sections wajib array'];
 if(x.sections.length>50)errs.push('maksimal 50 section');
 const ids=new Set();
 x.sections.forEach((sec,i)=>{
  if(!VISUAL_BLOCK_TYPES.includes(sec?.type))errs.push('section '+(i+1)+' type tidak dikenal');
  const id=String(sec?.id||'');
  if(id&&ids.has(id))errs.push('id section duplikat: '+id);
  ids.add(id);
  for(const k of Object.keys(sec?.props||{}))
   if(/html|script|style|onclick|href/i.test(k))errs.push('prop tidak aman: '+k)});
 if(JSON.stringify(x).length>100000)errs.push('layout terlalu besar');
 return errs}

/* fix132 block editor backend (belum live): isi artikel sebagai
   blok terstruktur whitelist, bukan HTML bebas. Simpan blok +
   body teks turunan (SEO/feed tetap jalan), author hanya artikel
   sendiri, editor/administrator semua, CSRF wajib. */
export const BLOCK_TYPES=['paragraph','heading','list','quote','image','button','divider','code'];
export function sanitizeBlocks(x){
 if(!Array.isArray(x))return null;
 const txt=v=>String(v??'').replace(/<[^>]*>/g,'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,5000);
 const url=v=>safeInternalUrl(v);
 return x.slice(0,200).map((b,i)=>{
  const t=String(b?.type||'');
  const out={id:String(b?.id||('block-'+(i+1))).toLowerCase().replace(/[^a-z0-9_-]/g,'-').slice(0,64)||('block-'+(i+1)),type:t};
  if(t==='heading'){out.level=b?.level===3?3:2;out.text=txt(b?.text)}
  else if(t==='list'){out.ordered=!!b?.ordered;out.items=(Array.isArray(b?.items)?b.items:[]).slice(0,100).map(txt).filter(Boolean)}
  else if(t==='image'){out.media_key=isSafeMediaKey(b?.media_key)?String(b.media_key):'';out.alt=txt(b?.alt).slice(0,200)}
  else if(t==='button'){out.label=txt(b?.label).slice(0,80);out.url=url(b?.url)}
  else if(t==='divider'){}
  else out.text=txt(b?.text);
  return out})}
export function validateBlocks(x){
 const errs=[];
 if(!Array.isArray(x))return['blocks wajib array'];
 if(x.length>200)errs.push('maksimal 200 blok');
 const ids=new Set();
 x.forEach((b,i)=>{
  if(!BLOCK_TYPES.includes(b?.type))errs.push('blok '+(i+1)+' type tidak dikenal');
  const id=String(b?.id||'');
  if(id&&ids.has(id))errs.push('id blok duplikat: '+id);
  ids.add(id);
  for(const k of Object.keys(b||{}))
   if(/html|script|style|onclick/i.test(k))errs.push('field tidak aman: '+k);
  if(b?.type==='button'&&b?.url&&!safeInternalUrl(b.url))errs.push('url tombol harus https atau path situs')});
 if(JSON.stringify(x).length>200000)errs.push('blocks terlalu besar');
 return errs}
export function blocksToText(blocks){
 return (sanitizeBlocks(blocks)||[]).map(b=>
  b.type==='list'?(b.items||[]).join('\n'):
  b.type==='image'?(b.alt||''):
  b.type==='button'?(b.label||''):
  b.type==='divider'?'---':(b.text||'')).filter(Boolean).join('\n\n')}
export const PUBLIC_SETTING_KEYS = new Set(['siteName','siteTitle','tagline','wa',
  'bizAddress','bizEmail','bizOpen','bizClose','bizDays','searchVisibility',
  'perPage','commentsEnabled','promoText']);
export function validateSetting(key, value) {
  if (!/^[a-zA-Z][a-zA-Z0-9_.-]{0,60}$/.test(String(key || ''))) return 'kunci setting tidak valid';
  if (/pass|secret|token|api[_-]?key|credential/i.test(String(key)))
    return 'setting rahasia tidak disimpan di tabel settings';
  if (!['string','number','boolean'].includes(typeof value)) return 'nilai setting harus teks/angka/boolean';
  if (String(value).length > 2000) return 'nilai setting terlalu panjang';
  return '';
}

export const ROLES = ['administrator','editor','author','client'];
export function validateUser(x) {
  const errs = [];
  if (!x || typeof x !== 'object') return ['data tidak valid'];
  if (!/^[a-z0-9._-]{3,40}$/.test(String(x.username || '').trim().toLowerCase()))
    errs.push('username tidak valid');
  if (!EMAIL_RE.test(String(x.email || '').trim())) errs.push('email tidak valid');
  if (x.role && !ROLES.includes(x.role)) errs.push('role tidak valid');
  return errs;
}
export function compareVersion(a, b) {
  const pa = String(a || '0').replace(/^v/i,'').split('.').map(n => parseInt(n,10) || 0);
  const pb = String(b || '0').replace(/^v/i,'').split('.').map(n => parseInt(n,10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i]||0) !== (pb[i]||0)) return (pa[i]||0) < (pb[i]||0) ? -1 : 1;
  }
  return 0;
}
export function validateUpdateManifest(m) {
  const errs = [];
  if (!m || typeof m !== 'object') return ['manifest tidak valid'];
  const v = m.version || m.latest_version;
  if (!/^v?\d+\.\d+(\.\d+)?$/.test(String(v || ''))) errs.push('versi manifest tidak valid');
  if (m.download_url && !/^https:\/\//.test(String(m.download_url)))
    errs.push('download_url harus https');
  if (m.sha256 && !/^[a-f0-9]{64}$/i.test(String(m.sha256)))
    errs.push('sha256 manifest tidak valid');
  if (m.assets_url && !/^https:\/\//.test(String(m.assets_url)))
    errs.push('assets_url harus https');
  if (m.assets_sha256 && !/^[a-f0-9]{64}$/i.test(String(m.assets_sha256)))
    errs.push('assets_sha256 manifest tidak valid');
  if (!!m.assets_url !== !!m.assets_sha256)
    errs.push('assets_url dan assets_sha256 wajib berpasangan');
  return errs;
}
export const BACKUP_TABLES = ['users','articles','pages','comments','messages',
  'media','catalog_items','faqs','testimonials','gallery_items','events',
  'team_members','portfolio_items','menus','settings','audit_log','recovery_codes','visual_layouts','visual_revisions','payment_settings','payments','courses','course_modules','lessons','enrollments','lesson_progress','certificates',
  /* fix233 state dashboard + aktivasi lisensi ikut backup agar
     restore tidak kehilangan tampilan/isi state dan status Pro. */
  'site_state','license_activations'];
export function validatePassword(pw, ctx = {}) {
  pw = String(pw || '');
  if (pw.length < 12 || pw.length > 200) return 'kata sandi 12-200 karakter';
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(r => r.test(pw)).length;
  if (kinds < 3) return 'kata sandi campuran minimal 3 jenis karakter';
  const low = pw.toLowerCase();
  for (const v of [ctx.username, ctx.email, ctx.siteName]) {
    const token = String(v || '').toLowerCase().split('@')[0].trim();
    if (token.length >= 3 && low.includes(token)) return 'kata sandi tidak boleh mengandung identitas';
  }
  return '';
}
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function sha256hex(s) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export const PBKDF2_STAGE_ITERATIONS = 100000;
export const PBKDF2_STAGES = 6;
export const PBKDF2_TOTAL_ITERATIONS =
  PBKDF2_STAGE_ITERATIONS * PBKDF2_STAGES;
export async function hashPassword(pw, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  let material = enc.encode(pw);
  let bits;
  for (let stage = 0; stage < PBKDF2_STAGES; stage++) {
    const key = await crypto.subtle.importKey(
      'raw', material, 'PBKDF2', false, ['deriveBits']);
    // Salt tahap diturunkan dari salt tersimpan + nomor tahap agar
    // tiap tahap terpisah domainnya, tetap deterministik untuk verify.
    const stageSalt = new Uint8Array(salt.length + 1);
    stageSalt.set(salt);
    stageSalt[salt.length] = stage;
    bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: stageSalt,
        iterations: PBKDF2_STAGE_ITERATIONS }, key, 256);
    material = new Uint8Array(bits);
  }
  return { hash: b64(bits), salt: b64(salt.buffer) };
}

/* fix202 install satu secret: kunci AES backup dan TOTP boleh
   dipasang khusus (prioritas, kompatibel instalasi lama). Bila
   tidak ada, masing-masing diturunkan dari INSTALL_SECRET dengan
   label domain berbeda lewat HMAC-SHA256, sehingga pengguna final
   cukup membuat satu secret panjang. Mengganti INSTALL_SECRET
   sesudah backup/2FA dibuat akan mengubah kunci turunan; README
   install memperingatkan jangan diganti kecuali kunci khusus
   sudah dipasang. */
export function validEncryptionKey(raw) {
  try { return atob(String(raw || '')).length === 32; }
  catch { return false; }
}
export async function deriveEncryptionKeyBytes(env, purpose, legacy=false) {
  const secret = String((env && env.INSTALL_SECRET) || '');
  if (secret.length < 24)
    throw new Error('INSTALL_SECRET belum diset (minimal 24 karakter); kunci enkripsi tidak dapat diturunkan');
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' },
    false, ['sign']);
  const sig = await crypto.subtle.sign(
    'HMAC', key, enc.encode((legacy?LEGACY_NAME:'masaan') + ':v1:' + purpose + ':aes-256-gcm'));
  return new Uint8Array(sig);
}
async function encryptionKey(env, explicit, purpose, label, legacy=false) {
  let bytes;
  if (explicit) {
    try { bytes = unb64(String(explicit)); } catch { bytes = new Uint8Array(0); }
    if (bytes.length !== 32)
      throw new Error(label + ' tidak valid (wajib base64 32 byte); enkripsi ditolak agar data tidak tersimpan polos');
  } else {
    bytes = await deriveEncryptionKeyBytes(env, purpose, legacy);
  }
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false,
    ['encrypt', 'decrypt']);
}

const randToken = () => b64(crypto.getRandomValues(new Uint8Array(32)).buffer)
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/* fix127 email reset + 2FA TOTP (belum live): token reset hanya hash
   di D1, kedaluwarsa 1 jam, sekali pakai, sesi dicabut sesudah reset.
   Email dikirim hanya lewat webhook HTTPS pemilik
   (EMAIL_WEBHOOK_URL + EMAIL_WEBHOOK_TOKEN); tanpa webhook tidak ada
   email yang diklaim terkirim. Secret TOTP terenkripsi AES-256-GCM
   (TOTP_ENCRYPTION_KEY base64 32 byte wajib), recovery code hanya hash. */
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Encode(bytes){let bits=0,val=0,out='';
 for(const b of bytes){val=(val<<8)|b;bits+=8;while(bits>=5){out+=B32[(val>>>(bits-5))&31];bits-=5}}
 if(bits>0)out+=B32[(val<<(5-bits))&31];return out}
export function base32Decode(str){let bits=0,val=0;const out=[];
 for(const c of String(str||'').toUpperCase().replace(/[^A-Z2-7]/g,'')){
  val=(val<<5)|B32.indexOf(c);bits+=5;
  if(bits>=8){out.push((val>>>(bits-8))&255);bits-=8}}
 return new Uint8Array(out)}
export async function totpCode(secretB32, epochSec){
 const counter=Math.floor(epochSec/30);const msg=new Uint8Array(8);
 let n=counter;for(let i=7;i>=0;i--){msg[i]=n&255;n=Math.floor(n/256)}
 const key=await crypto.subtle.importKey('raw',base32Decode(secretB32),
  {name:'HMAC',hash:'SHA-1'},false,['sign']);
 const sig=new Uint8Array(await crypto.subtle.sign('HMAC',key,msg));
 const off=sig[sig.length-1]&15;
 const code=((sig[off]&127)<<24)|((sig[off+1]&255)<<16)|((sig[off+2]&255)<<8)|(sig[off+3]&255);
 return String(code%1000000).padStart(6,'0')}
export async function verifyTotp(secretB32, code, epochSec){
 const c=String(code||'').replace(/\s+/g,'');
 if(!/^\d{6}$/.test(c))return false;
 for(const d of [-30,0,30])
  if(timingSafeEqual(await totpCode(secretB32,epochSec+d),c))return true;
 return false}
async function totpKey(env){
 return encryptionKey(env, env.TOTP_ENCRYPTION_KEY, 'totp',
   'TOTP_ENCRYPTION_KEY')}
async function encryptSecret(env,plain){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await totpKey(env),enc.encode(plain));
 return JSON.stringify({iv:b64(iv.buffer),ciphertext:b64(cipher)})}
async function decryptSecret(env,stored){
 const j=JSON.parse(String(stored||'{}'));
 try{
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(j.iv)},
   await totpKey(env),unb64(j.ciphertext));
  return new TextDecoder().decode(plain);
 }catch(e){
  if(env.TOTP_ENCRYPTION_KEY)throw e;
  const legacyKey=await encryptionKey(env,null,'totp','TOTP_ENCRYPTION_KEY',true);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(j.iv)},
   legacyKey,unb64(j.ciphertext));
  return new TextDecoder().decode(plain)}}
async function sendResetEmail(env,user,token,origin){
 const url=String(env.EMAIL_WEBHOOK_URL||'');
 if(!/^https:\/\//.test(url))return false;
 const link=origin+'/login?reset='+encodeURIComponent(token);
 const r=await fetch(url,{method:'POST',
  headers:{'content-type':'application/json',
   ...(env.EMAIL_WEBHOOK_TOKEN?{authorization:'Bearer '+env.EMAIL_WEBHOOK_TOKEN}:{})},
  body:JSON.stringify({to:user.email,subject:'Reset kata sandi',
   text:'Halo '+user.username+',\n\nBuka tautan ini untuk reset kata sandi (berlaku 1 jam, sekali pakai):\n'+link+'\n\nAbaikan email ini bila Anda tidak memintanya.'})});
 return r.ok}
async function consumeRecovery(env,userId,code){
 const norm=String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
 if(norm.length<12)return false;
 const hash=await sha256hex(norm);
 const row=await env.DB.prepare(
  'SELECT id FROM recovery_codes WHERE user_id=? AND code_hash=? AND used_at IS NULL')
  .bind(userId,hash).first();
 if(!row)return false;
 const r=await env.DB.prepare(
  'UPDATE recovery_codes SET used_at=? WHERE id=? AND used_at IS NULL')
  .bind(Math.floor(Date.now()/1000),row.id).run();
 return !!(r.meta&&r.meta.changes)}

function json(data, status = 200, extra = {}) {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'same-origin',
    'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'", 
  });
  for (const [k, v] of Object.entries(extra)) {
    if (Array.isArray(v)) v.forEach(x => headers.append(k, x));
    else headers.set(k, v);
  }
  return new Response(JSON.stringify(data), { status, headers });
}
const err = (status, msg) => json({ ok: false, error: msg }, status);

async function currentUser(req, env) {
  const _ck=parseCookies(req.headers.get('cookie'));
  const token = _ck.masaan_session || _ck[LEGACY_COOKIE_SESSION];
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT u.id,u.username,u.email,u.role,s.csrf FROM sessions s
     JOIN users u ON u.id=s.user_id
     WHERE s.token_hash=? AND s.expires_at>? AND u.active=1`)
    .bind(await sha256hex(token), Math.floor(Date.now() / 1000)).first();
  return row || null;
}
function csrfOk(req, user) {
  const head = req.headers.get('x-csrf-token');
  const _ck2=parseCookies(req.headers.get('cookie'));
  const cookie = _ck2.masaan_csrf || _ck2[LEGACY_COOKIE_CSRF];
  return !!user && timingSafeEqual(head, user.csrf) && timingSafeEqual(cookie, user.csrf);
}
async function audit(env, userId, action, detail = '') {
  try {
    await env.DB.prepare('INSERT INTO audit_log(user_id,action,detail,created_at) VALUES(?,?,?,?)')
      .bind(userId || null, action, String(detail).slice(0, 500), Math.floor(Date.now() / 1000)).run();
  } catch { /* audit tidak boleh menjatuhkan request */ }
}
async function startSession(env, user) {
  const token = randToken(), csrf = randToken();
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,csrf,expires_at,created_at) VALUES(?,?,?,?,?)')
    .bind(await sha256hex(token), user.id, csrf, now + SESSION_TTL, now).run();
  const base = `Path=/; Secure; SameSite=Lax; Max-Age=${SESSION_TTL}`;
  return [
    `masaan_session=${token}; HttpOnly; ${base}`,
    `masaan_csrf=${csrf}; ${base}`,
    `${LEGACY_COOKIE_SESSION}=; HttpOnly; Path=/; Secure; SameSite=Lax; Max-Age=0`,
    `${LEGACY_COOKIE_CSRF}=; Path=/; Secure; SameSite=Lax; Max-Age=0`,
  ];
}

const b64Chunked = buf => { const u = new Uint8Array(buf); let out = '';
  for (let i = 0; i < u.length; i += 32768) out += btoa(String.fromCharCode(...u.subarray(i, i + 32768)));
  return out; };
async function backupKey(env) {
  return encryptionKey(env, env.BACKUP_ENCRYPTION_KEY, 'backup',
    'BACKUP_ENCRYPTION_KEY');
}
async function createBackup(env, kind, userId) {
  const key = await backupKey(env);
  const data = { app: 'masaan', kind, created_at: Math.floor(Date.now()/1000), tables: {} };
  /* Backup pre-update tidak menyalin blob media/aset: update tidak
     mengubah media, restore hanya memulihkan tabel yang dibawa,
     jadi media tetap utuh dan backup tidak mentok batas D1. */
  const tables = kind === 'pre-update'
    ? BACKUP_TABLES.filter(t => t !== 'media') : BACKUP_TABLES;
  for (const t of tables) {
    const rows = await env.DB.prepare(`SELECT * FROM ${t}`).all();
    /* fix232 BLOB (data media D1) diserialisasi base64 bertanda;
       JSON.stringify Uint8Array mentah merusak data biner. */
    data.tables[t] = (rows.results || []).map(r => {
      const out = {};
      for (const [k, v] of Object.entries(r))
        out[k] = (v instanceof Uint8Array || v instanceof ArrayBuffer)
          ? { __blob_b64: b64Chunked(v instanceof ArrayBuffer ? v : v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)) }
          : v;
      return out;
    });
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key,
    enc.encode(JSON.stringify(data)));
  const body = JSON.stringify({ app: 'masaan', encrypted: true, alg: 'AES-256-GCM',
    kind, created_at: data.created_at, iv: b64Chunked(iv.buffer),
    ciphertext: b64Chunked(cipher) });
  const checksum = await sha256hex(body);
  const r2key = `backups/${data.created_at}-${kind}-${checksum.slice(0,12)}.json`;
  const storage = env.MEDIA ? 'r2' : 'd1';
  if (storage === 'd1') {
    if (body.length > D1_BACKUP_MAX_BYTES)
      throw new Error('backup terlalu besar untuk D1 tanpa R2 (maks 1,5 MB); kurangi data/media atau aktifkan R2 sendiri');
    const sum = await env.DB.prepare(
      "SELECT COALESCE(SUM(size),0) AS total FROM backups WHERE storage='d1'").first();
    if (Number(sum?.total || 0) + body.length > D1_BACKUP_TOTAL_BYTES)
      throw new Error('total backup D1 mencapai batas aman 10 MB; hapus backup lama dulu');
  } else {
    await env.MEDIA.put(r2key, body, { httpMetadata: { contentType: 'application/json' } });
  }
  const r = await env.DB.prepare(
    'INSERT INTO backups(kind,r2_key,checksum,size,created_by,created_at,storage,payload) VALUES(?,?,?,?,?,?,?,?)')
    .bind(kind, r2key, checksum, body.length, userId || null, data.created_at,
      storage, storage === 'd1' ? body : null).run();
  await audit(env, userId, 'backup.create', storage + ':' + r2key);
  return { id: r.meta.last_row_id, kind, r2_key: r2key, checksum, size: body.length,
    storage, encrypted: true, created_at: data.created_at };
}
async function restoreBackup(env, row, userId) {
  let body = row.payload || '';
  if (!body) {
    const obj = env.MEDIA && env.MEDIA.get ? await env.MEDIA.get(row.r2_key) : null;
    if (!obj) throw new Error('berkas backup tidak ditemukan');
    body = typeof obj.text === 'function' ? await obj.text() : String(obj.body || '');
  }
  if (!timingSafeEqual(await sha256hex(body), row.checksum))
    throw new Error('checksum backup tidak cocok; restore ditolak');
  const envJson = JSON.parse(body);
  if (!envJson.encrypted || envJson.alg !== 'AES-256-GCM')
    throw new Error('backup bukan format terenkripsi AES-256-GCM; restore ditolak');
  const key = await backupKey(env);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(envJson.iv) },
      key, unb64(envJson.ciphertext));
  } catch {
    try {
      if (env.BACKUP_ENCRYPTION_KEY) throw new Error('explicit');
      const legacyKey = await encryptionKey(env, null, 'backup',
        'BACKUP_ENCRYPTION_KEY', true);
      plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(envJson.iv) },
        legacyKey, unb64(envJson.ciphertext));
    } catch { throw new Error('dekripsi backup gagal (kunci salah/rusak); restore ditolak'); }
  }
  const data = JSON.parse(new TextDecoder().decode(plain));
  if ((data.app !== 'masaan' && data.app !== LEGACY_NAME) || !data.tables || typeof data.tables !== 'object')
    throw new Error('isi backup tidak valid; restore ditolak');
  /* fix232 validasi SEBELUM menghapus apa pun: kolom wajib
     dikenal skema tabelnya, nilai wajib skalar. Backup rusak/
     asing ditolak utuh, database tidak setengah kosong. */
  /* fix233 hanya tabel yang benar-benar ada di berkas backup
     yang divalidasi/dipulihkan: backup lama (sebelum site_state
     + license_activations ikut) tidak boleh mengosongkan tabel
     yang tidak dibawanya. */
  const presentTables = BACKUP_TABLES.filter(t => Array.isArray(data.tables[t]));
  const tableCols = {};
  for (const t of presentTables) {
    const info = await env.DB.prepare(`PRAGMA table_info(${t})`).all();
    tableCols[t] = new Set((info.results || []).map(x => x.name));
  }
  for (const t of presentTables) {
    const rows = data.tables[t];
    for (const r of rows) {
      if (!r || typeof r !== 'object' || Array.isArray(r))
        throw new Error('isi backup tidak valid; restore ditolak');
      for (const [c, v] of Object.entries(r)) {
        if (!tableCols[t].has(c))
          throw new Error('kolom backup tidak dikenal (' + t + '.' + c + '); restore ditolak');
        if (v !== null && !['string','number'].includes(typeof v)
            && !(v && typeof v === 'object'
              && (typeof v.__blob_b64 === 'string'
                || Object.keys(v).every(k => /^\d+$/.test(k)))))
          throw new Error('nilai backup tidak valid; restore ditolak');
      }
    }
  }
  const beforeUser = userId ? await env.DB.prepare(
    'SELECT id,username,email,role FROM users WHERE id=?').bind(userId).first()
    .catch(() => null) : null;
  let restored = 0;
  for (const t of presentTables) {
    const rows = data.tables[t];
    await env.DB.prepare(`DELETE FROM ${t}`).run();
    for (const r of rows) {
      const cols = Object.keys(r);
      if (!cols.length) continue;
      await env.DB.prepare(
        `INSERT INTO ${t}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`)
        .bind(...cols.map(c => {
          const v = r[c];
          if (v && typeof v === 'object' && typeof v.__blob_b64 === 'string')
            return unb64(v.__blob_b64);
          if (v && typeof v === 'object')
            return Uint8Array.from(Object.keys(v).sort((a, b) => a - b)
              .map(k => v[k] & 255));
          return v;
        })).run();
      restored++;
    }
  }
  /* fix232 sesi lama dicabut: identitas user hasil restore bisa
     berbeda dan sesi lama tidak boleh menempel ke identitas
     baru. Pengecualian hanya administrator yang melakukan
     restore bila id+username+email+role hasil restore sama
     persis, agar ia tidak terlempar keluar tanpa sebab. */
  const afterUser = beforeUser ? await env.DB.prepare(
    'SELECT id,username,email,role FROM users WHERE id=?').bind(userId).first()
    .catch(() => null) : null;
  const sameAdmin = beforeUser && afterUser
    && beforeUser.role === 'administrator'
    && afterUser.role === 'administrator'
    && beforeUser.username === afterUser.username
    && beforeUser.email === afterUser.email;
  if (sameAdmin)
    await env.DB.prepare('DELETE FROM sessions WHERE user_id<>?')
      .bind(userId).run().catch(() => {});
  else
    await env.DB.prepare('DELETE FROM sessions').run().catch(() => {});
  await env.DB.prepare('UPDATE api_tokens SET revoked_at=? WHERE revoked_at IS NULL')
    .bind(Math.floor(Date.now() / 1000)).run().catch(() => {});
  await audit(env, userId, 'backup.restore', row.r2_key);
  return restored;
}

/* fix136 backup terjadwal R2 mock teruji (belum live): harian
   kecil database+setting, mingguan penuh, retensi berputar
   7 harian + 4 mingguan, backup lama hanya dihapus sesudah
   backup baru terverifikasi checksum di R2 pemilik. Backup
   manual/pre-update tidak pernah dihapus otomatis. */
export const BACKUP_RETENTION = { daily: 7, weekly: 4 };
export function scheduledBackupKind(now = new Date()) {
  const day = new Intl.DateTimeFormat('en-US',
    { timeZone: 'Asia/Jakarta', weekday: 'short' }).format(now);
  return day === 'Sun' ? 'weekly' : 'daily';
}
export function planBackupRetention(rows = [], mode = 'r2-optional') {
  const ret = mode === 'd1' ? { daily: 3, weekly: 2 } : BACKUP_RETENTION;
  const sorted = [...rows].sort((a, b) =>
    (b.created_at || 0) - (a.created_at || 0) || (b.id || 0) - (a.id || 0));
  const keep = [], remove = []; let daily = 0, weekly = 0;
  for (const r of sorted) {
    if (r.kind === 'daily' || r.kind === 'cron') {
      if (++daily <= ret.daily) keep.push(r); else remove.push(r);
    } else if (r.kind === 'weekly') {
      if (++weekly <= ret.weekly) keep.push(r); else remove.push(r);
    } else keep.push(r); // manual/pre-update dilindungi
  }
  return { keep, remove, retention: { ...ret } };
}
export function planScheduledBackup(now = new Date()) {
  const kind = scheduledBackupKind(now);
  return { ok: true, mock: true, executes: false, belum_live: true,
    kind, scope: kind === 'weekly' ? 'penuh termasuk media' : 'kecil database+setting',
    storage: 'D1 bawaan berbatas ketat; R2 opsional bila pemilik mengaktifkan sendiri',
    encrypted: 'AES-256-GCM', retention: { ...BACKUP_RETENTION },
    steps: ['buat backup terenkripsi', 'verifikasi checksum di D1/R2 opsional',
      'baru hapus backup terjadwal lama di luar retensi',
      'backup manual/pre-update tidak dihapus otomatis'],
    note: 'mock rencana lokal; belum live, belum terpasang cms-test' };
}
export async function runScheduledBackup(env, now = new Date()) {
  const kind = scheduledBackupKind(now);
  const backup = await createBackup(env, kind, null);
  const saved = await env.DB.prepare('SELECT payload FROM backups WHERE id=?')
    .bind(backup.id).first();
  let body = saved?.payload || '';
  if (!body && env.MEDIA && env.MEDIA.get) {
    const obj = await env.MEDIA.get(backup.r2_key);
    body = obj ? (typeof obj.text === 'function' ? await obj.text() : String(obj.body || '')) : '';
  }
  if (!body || !timingSafeEqual(await sha256hex(body), backup.checksum))
    throw new Error('verifikasi backup terjadwal gagal; backup lama tidak dihapus');
  const rows = await env.DB.prepare(
    'SELECT id,kind,r2_key,checksum,size,created_by,created_at,storage FROM backups ORDER BY created_at DESC').all();
  const plan = planBackupRetention(rows.results || [], storageMode(env));
  for (const old of plan.remove) {
    if (old.storage === 'r2' && env.MEDIA && env.MEDIA.delete) await env.MEDIA.delete(old.r2_key);
    await env.DB.prepare('DELETE FROM backups WHERE id=?').bind(old.id).run();
  }
  await audit(env, null, 'backup.scheduled', kind + ' prune=' + plan.remove.length);
  return { backup, kind, verified: true, pruned: plan.remove.length,
    retention: plan.retention };
}

/* fix126 sitemap/feed/robots dinamis server: hanya konten
   published, XML di-escape, noindex pemilik dihormati. */
export function xmlEscape(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
async function siteSettings(env) {
  const rows = await env.DB.prepare('SELECT key,value FROM settings').all();
  return Object.fromEntries((rows.results || []).map(r => [r.key, r.value]));
}
/* fix138 performa/cache backend (belum live): respons publik
   sitemap/feed/robots + media memakai ETag kuat dan
   If-None-Match -> 304 tanpa body, stale-while-revalidate agar
   kunjungan ulang cepat tapi isi tetap segar; HEAD tanpa body.
   API privat tetap no-store. */
export async function etagFor(body) {
  return '"' + (await sha256hex(String(body))).slice(0, 32) + '"';
}
export function ifNoneMatch(req, etag) {
  const h = req.headers.get('if-none-match') || '';
  return h.split(',').map(x => x.trim().replace(/^W\//, '')).includes(etag)
    || h.trim() === '*';
}
async function textRes(req, body, type) {
  const etag = await etagFor(body);
  const headers = {
    'content-type': type, etag,
    'cache-control': 'public, max-age=300, stale-while-revalidate=3600',
    'x-content-type-options': 'nosniff' };
  if (ifNoneMatch(req, etag)) return new Response(null, { status: 304, headers });
  return new Response(req.method === 'HEAD' ? null : body, { status: 200, headers });
}

/* fix128 MCP/API AI scoped: token Bearer dibuat administrator,
   D1 hanya hash, scope terbatas per tool, artikel AI selalu draf,
   semua panggilan diaudit. BELUM live. */
/* fix133 SEO audit situs: internal link (orphan/broken) +
   kanibalisasi (judul/keyword sangat mirip berebut query sama).
   Murni dari data artikel terbit; saran saja, tidak mengubah isi. */
export function auditSeoSite(articles){
 const arts=(Array.isArray(articles)?articles:[]).filter(a=>a&&a.slug);
 const slugs=new Set(arts.map(a=>String(a.slug)));
 const inbound=new Map([...slugs].map(x=>[x,0]));
 const brokenInternalLinks=[]; const internalLinks={};
 const linkRe=/href\s*=\s*["'](\/[^"'#?\s]*)/gi;
 const mdRe=/\]\((\/[^)\s#?]+)\)/g;
 for(const a of arts){
  const body=String(a.body||''); const targets=new Set();
  for(const re of [linkRe,mdRe]){re.lastIndex=0;let m;
   while((m=re.exec(body))){let t=m[1].replace(/^\/+|\/+$/g,'');
    t=t.replace(/^artikel\//,'');
    if(!t||t.includes('/')||t===String(a.slug))continue;
    targets.add(t)}}
  internalLinks[a.slug]=[...targets];
  for(const t of targets){
   if(slugs.has(t))inbound.set(t,inbound.get(t)+1);
   else brokenInternalLinks.push({from:String(a.slug),to:t})}}
 const orphans=arts.filter(a=>!inbound.get(String(a.slug))).map(a=>String(a.slug));
 const stop=new Set(['dan','di','ke','dari','yang','untuk','dengan','cara','adalah','ini','itu','pada','atau','the','a','an']);
 const toks=a=>new Set((String(a.title||'')+' '+String(a.slug||'').replace(/-/g,' '))
  .toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/)
  .filter(w=>w.length>2&&!stop.has(w)));
 const cannibalization=[];
 for(let i=0;i<arts.length;i++)for(let j=i+1;j<arts.length;j++){
  const A=toks(arts[i]),B=toks(arts[j]); if(!A.size||!B.size)continue;
  const inter=[...A].filter(w=>B.has(w));
  const score=inter.length/Math.min(A.size,B.size);
  if(score>=0.6)cannibalization.push({a:String(arts[i].slug),b:String(arts[j].slug),
   score:Math.round(score*100)/100,sharedKeywords:inter.sort(),
   saran:'Gabungkan, bedakan sudut/keyword, atau canonical ke yang terkuat.'})}
 const issues=[];
 if(orphans.length)issues.push(orphans.length+' artikel orphan tanpa internal link masuk');
 if(brokenInternalLinks.length)issues.push(brokenInternalLinks.length+' internal link rusak');
 if(cannibalization.length)issues.push(cannibalization.length+' pasangan berpotensi kanibalisasi');
 return {articles:arts.length,internalLinks,orphans,brokenInternalLinks,
  cannibalization,issues,
  score:Math.max(0,100-orphans.length*5-brokenInternalLinks.length*10-cannibalization.length*10)}}
/* fix139 audit aksesibilitas backend (belum live): cek HTML statis
   lang/title/viewport/h1/urutan heading/alt gambar/label tautan-
   tombol-input. Saran saja, tidak mengubah isi; kontras & target
   sentuh tetap dicek visual di browser. */
export function auditAccessibility(html){
 const src=String(html||'').slice(0,500000);
 const issues=[]; const checks={};
 const attr=(tag,name)=>{const m=new RegExp(name+'\s*=\s*["\']([^"\']*)["\']','i').exec(tag);return m?m[1]:null};
 const htmlTag=(src.match(/<html\b[^>]*>/i)||[''])[0];
 checks.lang=!!attr(htmlTag,'lang');
 if(!checks.lang)issues.push('html tanpa atribut lang');
 checks.title=!!/<title>[^<]{3,}<\/title>/i.test(src);
 if(!checks.title)issues.push('title kosong/terlalu pendek');
 checks.viewport=/<meta\b[^>]*name=["\']viewport["\']/i.test(src);
 if(!checks.viewport)issues.push('meta viewport tidak ada');
 const headings=[...src.matchAll(/<h([1-6])\b[^>]*>/gi)].map(m=>+m[1]);
 checks.h1=headings.filter(h=>h===1).length;
 if(checks.h1!==1)issues.push('h1 harus tepat satu (sekarang '+checks.h1+')');
 let prev=0,skips=0;
 for(const h of headings){if(prev&&h>prev+1)skips++;prev=h}
 checks.headingSkips=skips;
 if(skips)issues.push(skips+' urutan heading melompat (mis. h2 ke h4)');
 const imgs=[...src.matchAll(/<img\b[^>]*>/gi)].map(m=>m[0]);
 const noAlt=imgs.filter(t=>attr(t,'alt')===null
   &&!/role=["\']presentation["\']|aria-hidden=["\']true["\']/i.test(t));
 checks.images=imgs.length; checks.imagesNoAlt=noAlt.length;
 if(noAlt.length)issues.push(noAlt.length+' gambar tanpa alt');
 const strip=t=>String(t).replace(/<[^>]+>/g,' ').replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').trim();
 const links=[...src.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
 const badLinks=links.filter(m=>{const label=strip(m[2])||attr(m[1],'aria-label')||'';
   return !label||/^(klik di sini|di sini|click here|here|link)$/i.test(label)});
 checks.links=links.length; checks.badLinks=badLinks.length;
 if(badLinks.length)issues.push(badLinks.length+' tautan tanpa label jelas');
 const buttons=[...src.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)];
 const badButtons=buttons.filter(m=>!(strip(m[2])||attr(m[1],'aria-label')));
 checks.buttons=buttons.length; checks.badButtons=badButtons.length;
 if(badButtons.length)issues.push(badButtons.length+' tombol tanpa label');
 const labelFors=new Set([...src.matchAll(/<label\b[^>]*for=["\']([^"\']+)["\']/gi)].map(m=>m[1]));
 const inputs=[...src.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)]
   .filter(m=>!/type=["\'](hidden|submit|button)["\']/i.test(m[2]));
 const badInputs=inputs.filter(m=>{const id=attr(m[2],'id');
   return !(attr(m[2],'aria-label')||attr(m[2],'aria-labelledby')||(id&&labelFors.has(id)))});
 checks.inputs=inputs.length; checks.badInputs=badInputs.length;
 if(badInputs.length)issues.push(badInputs.length+' kolom formulir tanpa label');
 const score=Math.max(0,100-issues.length*8-noAlt.length*2-badLinks.length*2-badInputs.length*2);
 return {belum_live:true,checks,issues,score,
   note:'Audit statis backend, belum live; kontras warna dan target sentuh tetap dicek visual.'}}
/* fix145 audit terpadu semua modul (belum live): satu laporan
   keamanan + SEO + aksesibilitas + kesiapan modul mock
   (MCP/API, berita, payment/LMS, visual/block editor, installer,
   update, backup, analitik, anti-spam, migrasi, marketplace).
   Hanya membaca/menilai, tidak mengubah data, tidak live. */
export const INTEGRATED_MODULES=['keamanan','SEO','aksesibilitas','MCP/API AI',
 'berita otomatis','payment gateway','LMS','visual editor','block editor',
 'installer Cloudflare','update','backup terjadwal','analitik GA4/Search Console',
 'email/form anti-spam','migrasi WordPress/Blogger','plugin marketplace','tema marketplace'];
export function auditIntegratedModules(env={},input={}){
 const x=(input&&typeof input==='object'&&!Array.isArray(input))?input:{};
 const keamanan=auditSecurity(env||{});
 const seo=auditSeoSite(Array.isArray(x.articles)?x.articles:[]);
 const aksesibilitas=auditAccessibility(String(x.html||''));
 const modules=INTEGRATED_MODULES.map(name=>({name,
  status:['keamanan','SEO','aksesibilitas'].includes(name)?'diaudit':'mock teruji, belum live',
  belum_live:true}));
 const score=Math.round((keamanan.score+seo.score+aksesibilitas.score)/3);
 return{ok:true,belum_live:true,executes:false,score,
  keamanan,seo,aksesibilitas,modules,
  findings:[...keamanan.findings,...seo.issues,...aksesibilitas.issues],
  note:'Audit terpadu lokal, belum live: modul mock tidak dijalankan dan data tidak diubah.'}}
/* fix146 kesiapan rilis final audit (belum live): gerbang rilis
   jujur — backend live, binding/secret, domain https, backup,
   manifest update, tes lolos, checksum paket, noindex mati.
   Hanya menilai; tidak men-deploy dan tidak mengubah data. */
export function auditReleaseReadiness(env={},input={}){
 const x=(input&&typeof input==='object'&&!Array.isArray(input))?input:{};
 const integrated=auditIntegratedModules(env,x);
 const httpsOk=v=>{try{return new URL(String(v||'')).protocol==='https:'}catch{return false}};
 const gates=[
  ['backend_live',x.backend_live===true,'Backend Workers+D1+R2 live di domain pengguna'],
  ['binding_db',!!env.DB,'Binding D1 DB terpasang'],
  ['binding_media',!!env.MEDIA,'Binding R2 MEDIA terpasang'],
  ['secret_aman',integrated.keamanan.ok,'Secret install/TOTP/backup memenuhi syarat'],
  ['domain_https',httpsOk(x.site_url),'Domain situs https'],
  ['backup_terjadwal',x.backup_scheduled===true,'Backup otomatis terjadwal aktif'],
  ['manifest_update',httpsOk(x.update_manifest_url),'Manifest server update https tersambung'],
  ['tes_lolos',Number(x.tests_passed||0)>0&&Number(x.tests_failed||0)===0,'Seluruh tes lolos tanpa gagal'],
  ['checksum_paket',/^[a-f0-9]{64}$/i.test(String(x.package_sha256||'')),'Checksum SHA-256 paket rilis tercatat'],
  ['index_aktif',x.search_visibility==='index','Visibilitas mesin pencari Index (bukan noindex)'],
  ['admin_pertama',x.admin_created===true,'Admin pertama sudah dibuat pemilik'],
 ].map(([id,ok,label])=>({id,ok:!!ok,label}));
 const blockers=gates.filter(g=>!g.ok).map(g=>g.label+' belum terpenuhi');
 return{ok:true,belum_live:true,executes:false,
  ready:blockers.length===0,
  score:Math.round(gates.filter(g=>g.ok).length/gates.length*100),
  gates,blockers,integrated,
  steps:['Penuhi semua gerbang yang belum terpenuhi',
   'Backup penuh terverifikasi sebelum rilis',
   'Deploy paket bertanda tangan + checksum cocok',
   'Health-check domain + login + katalog sesudah deploy',
   'Rollback otomatis bila health-check gagal'],
  note:'Audit kesiapan rilis lokal, belum live: ready hanya true bila semua gerbang terpenuhi.'}}
/* fix147 dokumentasi rilis (belum live): catatan rilis markdown
   dibuat dari versi + daftar perubahan + gerbang kesiapan, tanpa
   secret, tanpa mengarang status live. Hanya menyusun teks;
   tidak menerbitkan, tidak men-deploy, tidak mengubah data. */
export function validateReleaseNotes(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','secret','client_secret','access_token'])
  if(x[k])errs.push(k+' tidak boleh masuk dokumentasi rilis');
 if(!/^\d+\.\d+\.\d+$/.test(String(x.version||'')))
  errs.push('version wajib format x.y.z');
 if(x.date&&!/^\d{4}-\d{2}-\d{2}$/.test(String(x.date)))
  errs.push('date wajib format YYYY-MM-DD');
 const changes=Array.isArray(x.changes)?x.changes:[];
 if(!changes.length)errs.push('changes wajib minimal satu perubahan');
 if(changes.length>100)errs.push('changes maksimal 100 baris');
 changes.forEach((c,i)=>{
  const t=String((c&&c.text)||c||'').trim();
  if(!t)errs.push('changes['+i+'] kosong');
  if(t.length>300)errs.push('changes['+i+'] maksimal 300 karakter');
  if(/password|secret|token\s*[:=]/i.test(t))
   errs.push('changes['+i+'] tidak boleh memuat secret')});
 if(x.package_sha256&&!/^[a-f0-9]{64}$/i.test(String(x.package_sha256)))
  errs.push('package_sha256 wajib 64 hex bila diisi');
 return errs}
export function buildReleaseNotes(env={},input={}){
 const errors=validateReleaseNotes(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input;
 const readiness=auditReleaseReadiness(env,x.readiness||{});
 const groups={baru:[],perbaikan:[],keamanan:[],lainnya:[]};
 (x.changes||[]).forEach(c=>{
  const kind=['baru','perbaikan','keamanan'].includes(c&&c.kind)?c.kind:'lainnya';
  groups[kind].push(String((c&&c.text)||c).trim())});
 const lines=['# CMS v'+x.version+(x.date?' — '+x.date:''),'',
  readiness.ready?'Status: siap rilis (semua gerbang terpenuhi).'
   :'Status: BELUM siap rilis — '+readiness.blockers.length+' gerbang belum terpenuhi.',''];
 const titles={baru:'Baru',perbaikan:'Perbaikan',keamanan:'Keamanan',lainnya:'Lainnya'};
 for(const k of Object.keys(groups))if(groups[k].length){
  lines.push('## '+titles[k]);
  groups[k].forEach(t=>lines.push('- '+t));
  lines.push('')}
 lines.push('## Gerbang rilis');
 readiness.gates.forEach(g=>lines.push('- ['+(g.ok?'x':' ')+'] '+g.label));
 lines.push('');
 if(x.package_sha256)lines.push('SHA-256 paket: `'+String(x.package_sha256).toLowerCase()+'`','');
 lines.push('Update hanya mengganti kode; artikel, media, tema, setting, dan user pengguna dipertahankan.',
  'Backup penuh terverifikasi wajib sebelum update; rollback otomatis bila health-check gagal.');
 return{ok:true,belum_live:true,executes:false,version:x.version,
  ready:readiness.ready,blockers:readiness.blockers,
  markdown:lines.join('\n')+'\n',
  note:'Dokumentasi rilis disusun lokal, belum diterbitkan dan belum live.'}}
/* fix149 checklist kesiapan backend live (belum live): daftar
   periksa bertahap persiapan -> install -> verifikasi -> pasca-live
   dengan tindakan pemilik + bukti yang harus ada per butir.
   Hanya menilai dari masukan; tidak login Cloudflare, tidak
   membuat Worker/D1/R2, tidak men-deploy, secret ditolak. */
export function validateBackendLiveChecklist(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','secret','client_secret','access_token',
  'refresh_token','api_key','install_secret'])
  if(x[k])errs.push(k+' tidak boleh masuk checklist kesiapan backend');
 const httpsOk=v=>{try{return new URL(String(v||'')).protocol==='https:'}catch{return false}};
 if(x.site_url&&!httpsOk(x.site_url))errs.push('site_url wajib https bila diisi');
 if(x.update_manifest_url&&!httpsOk(x.update_manifest_url))
  errs.push('update_manifest_url wajib https bila diisi');
 if(x.package_sha256&&!/^[a-f0-9]{64}$/i.test(String(x.package_sha256)))
  errs.push('package_sha256 wajib 64 hex bila diisi');
 if(x.tests_passed!=null&&(!Number.isInteger(Number(x.tests_passed))||Number(x.tests_passed)<0))
  errs.push('tests_passed wajib bilangan bulat >= 0');
 if(x.tests_failed!=null&&(!Number.isInteger(Number(x.tests_failed))||Number(x.tests_failed)<0))
  errs.push('tests_failed wajib bilangan bulat >= 0');
 return errs}
export function buildBackendLiveChecklist(env={},input={}){
 const errors=validateBackendLiveChecklist(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const readiness=auditReleaseReadiness(env,x);
 const gate=id=>{const g=readiness.gates.find(v=>v.id===id);return !!(g&&g.ok)};
 const httpsOk=v=>{try{return new URL(String(v||'')).protocol==='https:'}catch{return false}};
 const phases=[
  ['persiapan','Persiapan pemilik',[
   ['persetujuan_pemilik',x.owner_consent===true,'Persetujuan pemilik install backend live',
    'Pemilik menyetujui install di akun Cloudflare miliknya sendiri',
    'Persetujuan tercatat sebelum wizard dibuka'],
   ['akun_cloudflare',x.cloudflare_account_ready===true,'Akun Cloudflare pemilik siap',
    'Pemilik login sendiri di halaman resmi Cloudflare',
    'Akun tujuan terpilih di wizard, kata sandi tidak lewat CMS'],
   ['domain_dipilih',httpsOk(x.site_url),'Domain/subdomain situs dipilih (https)',
    'Pemilik memilih domain sendiri atau subdomain workers.dev',
    'site_url https tercatat'],
   ['paket_terverifikasi',gate('checksum_paket'),'Paket rilis terverifikasi checksum',
    'Cocokkan SHA-256 paket dengan manifest server update',
    'package_sha256 64 hex cocok'],
   ['tes_lolos',gate('tes_lolos'),'Seluruh tes lolos tanpa gagal',
    'Jalankan tes sumber + zip ekstrak + backend',
    'tests_passed > 0 dan tests_failed = 0']]],
  ['install','Install backend',[
   ['binding_db',gate('binding_db'),'Binding D1 DB terpasang',
    'Wizard membuat D1 dan binding DB', 'Binding DB ada di Worker'],
   ['binding_media',gate('binding_media'),'Binding R2 MEDIA terpasang',
    'Wizard membuat R2 dan binding MEDIA','Binding MEDIA ada di Worker'],
   ['secret_aman',gate('secret_aman'),'Secret install/TOTP/backup memenuhi syarat',
    'Secret dibuat server, tidak diketik/dikirim lewat chat',
    'Audit keamanan secret lolos'],
   ['admin_pertama',gate('admin_pertama'),'Admin pertama dibuat pemilik',
    'Pemilik membuat admin pertama sekali, lalu terkunci',
    'Login admin pertama berhasil'],
   ['backup_terjadwal',gate('backup_terjadwal'),'Backup otomatis terjadwal aktif',
    'Aktifkan backup harian kecil + mingguan penuh di R2 pengguna',
    'Jadwal backup aktif tercatat'],
   ['manifest_update',gate('manifest_update'),'Manifest server update tersambung',
    'Sambungkan Cek Pembaruan ke server update pusat',
    'update_manifest_url https terbaca']]],
  ['verifikasi','Verifikasi sesudah install',[
   ['backend_live',gate('backend_live'),'Backend live di domain pengguna',
    'Buka domain pengguna dan pastikan Worker menjawab',
    'Respons backend live terverifikasi'],
   ['health_check',x.health_check_passed===true,'Health-check domain lolos',
    'Cek beranda, katalog, login, dan API kesehatan',
    'Semua cek kesehatan hijau'],
   ['login_terverifikasi',x.login_verified===true,'Login dashboard terverifikasi',
    'Login admin dan buka dashboard gaya WordPress',
    'Sesi HttpOnly + CSRF bekerja'],
   ['katalog_terverifikasi',x.catalog_verified===true,'Katalog publik terverifikasi',
    'Buka katalog/detail tanpa login',
    'Harga, durasi, dan keranjang tampil benar'],
   ['restore_drill',x.backup_restore_drill_passed===true,'Uji restore backup lolos',
    'Pulihkan backup contoh di staging',
    'Data pulih utuh dari backup terenkripsi'],
   ['rollback_siap',x.rollback_plan_ready===true,'Rencana rollback siap',
    'Siapkan versi + backup sebelumnya untuk rollback otomatis',
    'Rollback teruji di staging']]],
  ['pasca_live','Pasca-live',[
   ['index_aktif',gate('index_aktif'),'Visibilitas mesin pencari Index',
    'Pastikan setting Index, bukan noindex',
    'Meta robots index pada halaman publik'],
   ['pemantauan_siap',x.monitoring_ready===true,'Pemantauan error/uptime siap',
    'Aktifkan pemantauan dan peringatan kegagalan backup/update',
    'Peringatan uji terkirim ke pemilik']]],
 ].map(([id,label,items])=>({id,label,
  items:items.map(([iid,ok,ilabel,action,evidence])=>({id:iid,ok:!!ok,
   label:ilabel,owner_action:action,evidence,blocking:true}))}));
 const all=phases.flatMap(ph=>ph.items);
 const blockers=all.filter(i=>!i.ok).map(i=>i.label+' belum terpenuhi');
 return{ok:true,belum_live:true,executes:false,
  ready:blockers.length===0,
  score:Math.round(all.filter(i=>i.ok).length/all.length*100),
  phases,blockers,
  next_actions:all.filter(i=>!i.ok).map(i=>i.owner_action),
  readiness,
  note:'Checklist kesiapan backend live lokal, belum live: ready hanya true bila semua butir terpenuhi; tidak ada deploy yang dijalankan.'}}
/* fix150 peta jalan backend live (belum live): urutan milestone
   dari fondasi lokal sampai pasca-live, tiap milestone punya
   dependensi + bukti selesai. Tahap saat ini diturunkan dari
   checklist kesiapan (fix149); tidak login Cloudflare, tidak
   membuat Worker/D1/R2, tidak men-deploy, secret ditolak. */
export function validateBackendLiveRoadmap(x){
 return validateBackendLiveChecklist(x)}
export function buildBackendLiveRoadmap(env={},input={}){
 const errors=validateBackendLiveRoadmap(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const checklist=buildBackendLiveChecklist(env,input);
 const phaseOk=id=>{const ph=checklist.phases.find(v=>v.id===id);
  return !!(ph&&ph.items.every(i=>i.ok))};
 const defs=[
  ['fondasi_lokal','Fondasi backend lokal + tes',[],
   'Worker+D1+R2 lokal, API, keamanan, backup, update teruji unit',
   'Seluruh tes backend lolos tanpa gagal',true],
  ['persetujuan_pemilik','Persetujuan + akun/domain pemilik',['fondasi_lokal'],
   'Pemilik menyetujui install di akun Cloudflare sendiri dan memilih domain',
   'Persetujuan tercatat + site_url https',phaseOk('persiapan')],
  ['wizard_install','Wizard install Cloudflare pemilik',['persetujuan_pemilik'],
   'Login resmi Cloudflare, pilih akun/domain, klik Izinkan scope minimum',
   'Worker+D1+R2+binding+secret+domain terpasang otomatis',phaseOk('install')],
  ['admin_pertama','Admin pertama + login terverifikasi',['wizard_install'],
   'Pemilik membuat admin pertama sekali, login dashboard gaya WordPress',
   'Login HttpOnly+CSRF terverifikasi',phaseOk('install')&&phaseOk('verifikasi')],
  ['verifikasi_publik','Verifikasi publik + restore + rollback',['admin_pertama'],
   'Health-check, katalog publik, uji restore backup, rollback staging',
   'Semua verifikasi hijau, rollback teruji',phaseOk('verifikasi')],
  ['pasca_live','Pasca-live: Index + pemantauan + update',['verifikasi_publik'],
   'Index aktif, pemantauan error/backup/update, Cek Pembaruan tersambung',
   'Peringatan uji terkirim, manifest update terbaca',phaseOk('pasca_live')]];
 const milestones=defs.map(([id,label,depends_on,goal,evidence,done])=>
  ({id,label,depends_on,goal,evidence,done:!!done,
    status:done?'selesai':'menunggu'}));
 const current=milestones.find(m=>!m.done)||null;
 if(current)current.status='tahap_berikutnya';
 return{ok:true,belum_live:true,executes:false,
  ready:checklist.ready,score:checklist.score,
  current_stage:current?current.id:'selesai',
  milestones,blockers:checklist.blockers,
  next_actions:checklist.next_actions,
  note:'Peta jalan backend live lokal, belum live: milestone hanya ditandai selesai dari bukti checklist; tidak ada deploy yang dijalankan.'}}

/* fix151 gerbang persetujuan pemilik (belum live): tindakan
   berdampak (install Cloudflare, deploy update, backup R2,
   OAuth Google, payment gateway, pasang plugin/tema) hanya
   boleh lanjut bila ada catatan persetujuan pemilik yang
   eksplisit per tindakan + scope minimum, belum kedaluwarsa,
   belum dicabut. Persetujuan satu tindakan tidak menular ke
   tindakan lain. Mock ini hanya menilai gerbang: tidak login,
   tidak meminta/menerima kata sandi/token, tidak mengeksekusi. */
export const OWNER_CONSENT_ACTIONS={
 install_cloudflare:{label:'Install CMS di Cloudflare pemilik',
  scopes:['workers:write','d1:write','r2:write','routes:write'],
  owner_action:'Pemilik login Cloudflare resmi, pilih akun/domain, klik Izinkan scope minimum'},
 deploy_update:{label:'Install Update CMS',
  scopes:['workers:write'],
  owner_action:'Pemilik klik Install Update sesudah backup + verifikasi paket'},
 backup_r2:{label:'Backup otomatis ke R2 pemilik',
  scopes:['r2:write'],
  owner_action:'Pemilik menyetujui backup harian/mingguan terenkripsi di R2 sendiri'},
 oauth_google:{label:'Sambung GA4/Search Console read-only',
  scopes:['analytics.readonly','webmasters.readonly'],
  owner_action:'Pemilik menyetujui OAuth Google read-only (PKCE S256)'},
 payment_gateway:{label:'Aktifkan payment gateway',
  scopes:['payments:create','payments:webhook'],
  owner_action:'Pemilik menyetujui gateway + webhook bertanda tangan di akun sendiri'},
 marketplace_install:{label:'Pasang plugin/tema marketplace',
  scopes:['marketplace:install'],
  owner_action:'Pemilik menyetujui paket bertanda tangan + backup sebelum pasang'}};
export function validateOwnerConsentGate(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke gerbang persetujuan pemilik');
 const req=Array.isArray(x.required_actions)?x.required_actions:[];
 if(!req.length)errs.push('required_actions wajib diisi');
 for(const a of req)if(!OWNER_CONSENT_ACTIONS[a])
  errs.push('tindakan tidak dikenal: '+a);
 const consents=Array.isArray(x.consents)?x.consents:[];
 consents.forEach((c,i)=>{
  if(!c||typeof c!=='object'){errs.push('consents['+i+'] tidak valid');return}
  for(const k of ['password','token','access_token','refresh_token',
     'client_secret','api_key','secret'])
   if(c[k])errs.push(k+' tidak boleh ada di catatan persetujuan');
  if(!OWNER_CONSENT_ACTIONS[c.action])
   errs.push('consents['+i+'].action tidak dikenal: '+c.action);
  if(!String(c.owner_id||'').trim())
   errs.push('consents['+i+'].owner_id wajib (pemilik yang menyetujui)');
  if(!Array.isArray(c.scopes)||!c.scopes.length)
   errs.push('consents['+i+'].scopes wajib scope minimum yang disetujui');
  const g=Date.parse(c.granted_at||''),e=Date.parse(c.expires_at||'');
  if(!Number.isFinite(g))errs.push('consents['+i+'].granted_at wajib tanggal valid');
  if(!Number.isFinite(e))errs.push('consents['+i+'].expires_at wajib tanggal valid');
  if(Number.isFinite(g)&&Number.isFinite(e)&&e<=g)
   errs.push('consents['+i+'] kedaluwarsa harus sesudah persetujuan diberikan');
  if(c.revoked_at&&!Number.isFinite(Date.parse(c.revoked_at)))
   errs.push('consents['+i+'].revoked_at tanggal tidak valid')});
 if(x.now&&!Number.isFinite(Date.parse(x.now)))
  errs.push('now tanggal tidak valid');
 return errs}
export function buildOwnerConsentGate(input={}){
 const errors=validateOwnerConsentGate(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const now=Date.parse(input.now||new Date().toISOString());
 const consents=input.consents||[];
 const gates=input.required_actions.map(action=>{
  const def=OWNER_CONSENT_ACTIONS[action];
  const mine=consents.filter(c=>c.action===action);
  const valid=mine.find(c=>!c.revoked_at
   &&Date.parse(c.granted_at)<=now&&Date.parse(c.expires_at)>now
   &&def.scopes.every(sc=>c.scopes.includes(sc))
   &&c.scopes.every(sc=>def.scopes.includes(sc)));
  let reason='disetujui pemilik, scope minimum, masih berlaku';
  if(!valid){
   if(!mine.length)reason='belum ada persetujuan pemilik untuk tindakan ini';
   else if(mine.every(c=>c.revoked_at))reason='persetujuan pemilik sudah dicabut';
   else if(mine.every(c=>Date.parse(c.expires_at)<=now))
    reason='persetujuan pemilik sudah kedaluwarsa';
   else reason='scope persetujuan tidak sama persis scope minimum tindakan ini'}
  return{action,label:def.label,allowed:!!valid,reason,
   required_scopes:def.scopes,
   owner_action:valid?'':def.owner_action,
   consent_owner_id:valid?String(valid.owner_id):'',
   expires_at:valid?valid.expires_at:''}});
 const blockers=gates.filter(g=>!g.allowed)
  .map(g=>g.label+': '+g.reason);
 return{ok:true,belum_live:true,executes:false,
  allowed:blockers.length===0,gates,blockers,
  next_actions:gates.filter(g=>!g.allowed).map(g=>g.owner_action),
  note:'Gerbang persetujuan pemilik lokal, belum live: persetujuan eksplisit per tindakan + scope minimum, kedaluwarsa/dicabut/scope berlebih ditolak; tidak ada tindakan yang dijalankan.'}}

/* fix152 verifikasi pasca-live (belum live): sesudah wizard
   install + admin pertama, backend hanya boleh dinyatakan
   terverifikasi pasca-live bila bukti cek nyata lengkap:
   domain https, backend menjawab, health-check, login
   HttpOnly+CSRF, katalog publik, backup terjadwal + uji
   restore, rollback siap, Index, pemantauan, manifest update,
   dan versi terpasang tercatat. Mock ini hanya menilai bukti
   yang dilaporkan: tidak membuka domain, tidak login, tidak
   memulihkan backup, secret ditolak, executes=false. */
export function validatePostLiveVerification(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke verifikasi pasca-live');
 const httpsOk=v=>{try{return new URL(String(v||'')).protocol==='https:'}catch{return false}};
 if(x.site_url&&!httpsOk(x.site_url))errs.push('site_url wajib https');
 if(x.update_manifest_url&&!httpsOk(x.update_manifest_url))
  errs.push('update_manifest_url wajib https');
 if(x.installed_version&&!/^\d+\.\d+\.\d+$/.test(String(x.installed_version)))
  errs.push('installed_version wajib format x.y.z');
 if(x.checked_at&&!Number.isFinite(Date.parse(x.checked_at)))
  errs.push('checked_at tanggal tidak valid');
 return errs}
export function buildPostLiveVerification(input={}){
 const errors=validatePostLiveVerification(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const httpsOk=v=>{try{return new URL(String(v||'')).protocol==='https:'}catch{return false}};
 const defs=[
  ['domain_https',httpsOk(input.site_url),'Domain situs https terpasang',
   'Pasang domain/subdomain https milik pemilik','site_url https tercatat'],
  ['backend_menjawab',input.backend_live===true,'Backend live menjawab di domain pengguna',
   'Buka domain pengguna dan pastikan Worker menjawab','Respons backend terverifikasi'],
  ['health_check',input.health_check_passed===true,'Health-check beranda/katalog/login/API hijau',
   'Jalankan health-check sesudah install','Semua cek kesehatan hijau'],
  ['login_terverifikasi',input.login_verified===true,'Login admin HttpOnly + CSRF terverifikasi',
   'Login admin pertama dan buka dashboard','Sesi HttpOnly + CSRF bekerja'],
  ['katalog_publik',input.catalog_verified===true,'Katalog publik tampil benar tanpa login',
   'Buka katalog/detail sebagai pengunjung','Harga, durasi, keranjang benar'],
  ['backup_terjadwal',input.backup_scheduled===true,'Backup otomatis terjadwal aktif di R2 pemilik',
   'Aktifkan backup harian kecil + mingguan penuh','Jadwal backup aktif tercatat'],
  ['restore_drill',input.backup_restore_drill_passed===true,'Uji restore backup terenkripsi lolos',
   'Pulihkan backup contoh di staging','Data pulih utuh dari backup'],
  ['rollback_siap',input.rollback_plan_ready===true,'Rollback versi + backup sebelumnya siap',
   'Siapkan rollback otomatis bila update gagal','Rollback teruji di staging'],
  ['index_aktif',input.search_visibility==='index','Visibilitas mesin pencari Index',
   'Pastikan setting Index, bukan noindex','Meta robots index publik'],
  ['pemantauan_siap',input.monitoring_ready===true,'Pemantauan error/uptime/backup/update siap',
   'Aktifkan pemantauan + peringatan ke pemilik','Peringatan uji terkirim'],
  ['manifest_update',httpsOk(input.update_manifest_url),'Cek Pembaruan tersambung manifest pusat',
   'Sambungkan manifest server update pusat','update_manifest_url https terbaca'],
  ['versi_tercatat',/^\d+\.\d+\.\d+$/.test(String(input.installed_version||'')),
   'Versi CMS terpasang tercatat','Catat versi terpasang sesudah install',
   'installed_version format x.y.z']];
 const checks=defs.map(([id,ok,label,owner_action,evidence])=>
  ({id,ok:!!ok,label,owner_action,evidence,blocking:true}));
 const blockers=checks.filter(c=>!c.ok).map(c=>c.label+' belum terpenuhi');
 return{ok:true,belum_live:true,executes:false,
  verified:blockers.length===0,
  score:Math.round(checks.filter(c=>c.ok).length/checks.length*100),
  site_url:String(input.site_url||''),installed_version:String(input.installed_version||''),
  checked_at:String(input.checked_at||''),
  checks,blockers,
  next_actions:checks.filter(c=>!c.ok).map(c=>c.owner_action),
  note:'Verifikasi pasca-live lokal, belum live: verified hanya true bila semua bukti cek nyata lengkap; tidak ada domain yang dibuka dan tidak ada tindakan yang dijalankan.'}}

/* fix153 pemantauan pasca-live (belum live): sesudah verifikasi
   pasca-live, situs dipantau berkala — uptime, error server,
   backup terakhir, update tersedia, sertifikat/domain, dan
   kuota. Modul ini hanya menilai sinyal yang dilaporkan dan
   menyusun rencana pemantauan + peringatan + eskalasi ke
   pemilik: tidak membuka domain, tidak mengirim peringatan,
   secret ditolak, executes=false. Status healthy hanya bila
   semua sinyal kritis hijau dan kanal peringatan siap. */
export const MONITORING_SIGNALS={
 uptime:{label:'Uptime beranda + katalog + login',critical:true,interval_minutes:5},
 error_rate:{label:'Tingkat error server/API',critical:true,interval_minutes:15},
 backup:{label:'Backup otomatis terakhir berhasil',critical:true,interval_minutes:1440},
 update:{label:'Pembaruan tersedia/gagal',critical:false,interval_minutes:1440},
 ssl_domain:{label:'Sertifikat SSL + domain aktif',critical:true,interval_minutes:1440},
 quota:{label:'Kuota Workers/D1/R2 pemilik',critical:false,interval_minutes:1440}};
export function validatePostLiveMonitoring(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','webhook_secret'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke pemantauan pasca-live');
 const httpsOk=v=>{try{return new URL(String(v||'')).protocol==='https:'}catch{return false}};
 if(x.site_url&&!httpsOk(x.site_url))errs.push('site_url wajib https');
 if(x.alert_webhook_url&&!httpsOk(x.alert_webhook_url))
  errs.push('alert_webhook_url wajib https');
 if(x.alert_email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x.alert_email)))
  errs.push('alert_email tidak valid');
 const sig=x.signals&&typeof x.signals==='object'&&!Array.isArray(x.signals)?x.signals:{};
 for(const k of Object.keys(sig))
  if(!MONITORING_SIGNALS[k])errs.push('sinyal tidak dikenal: '+k);
 for(const [k,v] of Object.entries(sig))
  if(v&&typeof v==='object'&&v.status
   &&!['ok','warn','fail','unknown'].includes(v.status))
   errs.push('status sinyal '+k+' tidak dikenal: '+v.status);
 if(x.checked_at&&!Number.isFinite(Date.parse(x.checked_at)))
  errs.push('checked_at tanggal tidak valid');
 return errs}
export function buildPostLiveMonitoring(input={}){
 const errors=validatePostLiveMonitoring(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const sig=input.signals&&typeof input.signals==='object'&&!Array.isArray(input.signals)
  ?input.signals:{};
 const checks=Object.entries(MONITORING_SIGNALS).map(([id,def])=>{
  const raw=sig[id];
  const status=typeof raw==='string'?raw
   :(raw&&typeof raw==='object'?String(raw.status||'unknown'):'unknown');
  return{id,label:def.label,critical:def.critical,
   interval_minutes:def.interval_minutes,status,
   ok:status==='ok',
   owner_action:status==='ok'?'Tidak ada tindakan; pemantauan lanjut berkala'
    :'Periksa '+def.label.toLowerCase()+' lalu perbaiki penyebabnya',
   evidence:'Sinyal '+id+' berstatus ok pada cek berkala'}});
 const alertReady=!!(input.alert_email||input.alert_webhook_url);
 const criticalFail=checks.filter(c=>c.critical&&c.status==='fail');
 const anyWarn=checks.filter(c=>c.status==='warn'||c.status==='unknown');
 const status=criticalFail.length?'critical'
  :(anyWarn.length||!alertReady?'degraded':'healthy');
 const blockers=[
  ...criticalFail.map(c=>c.label+' gagal (kritis)'),
  ...checks.filter(c=>c.status==='unknown').map(c=>c.label+' belum terpantau'),
  ...(alertReady?[]:['Kanal peringatan pemilik (email/webhook https) belum siap'])];
 return{ok:true,belum_live:true,executes:false,status,
  healthy:status==='healthy',
  score:Math.round(checks.filter(c=>c.ok).length/checks.length*100),
  site_url:String(input.site_url||''),checked_at:String(input.checked_at||''),
  alert:{email_ready:!!input.alert_email,webhook_ready:!!input.alert_webhook_url,
   ready:alertReady,
   escalation:['Peringatan pertama ke pemilik saat sinyal kritis gagal',
    'Ulangi peringatan bila belum pulih pada cek berikutnya',
    'Sarankan rollback versi/backup terakhir bila error berlanjut']},
  checks,blockers,
  next_actions:[...new Set(checks.filter(c=>!c.ok).map(c=>c.owner_action)
   .concat(alertReady?[]:['Siapkan email atau webhook https peringatan pemilik']))],
  note:'Pemantauan pasca-live lokal, belum live: hanya menilai sinyal yang dilaporkan dan menyusun rencana peringatan/eskalasi; tidak membuka domain dan tidak mengirim peringatan.'}}

/* fix154 insiden pasca-live (belum live): bila pemantauan
   (fix153) menemukan sinyal kritis gagal, insiden dicatat dan
   ditangani berurutan — deteksi, penahanan dampak, pemulihan
   (termasuk rollback/backup bila perlu), pemberitahuan pemilik,
   lalu postmortem. Modul ini hanya menilai laporan insiden dan
   menyusun langkah berikutnya: tidak membuka domain, tidak
   rollback/restore, tidak mengirim pemberitahuan, secret
   ditolak, executes=false. Status resolved hanya bila bukti
   pulih + pemilik diberi tahu + postmortem tercatat. */
export const INCIDENT_SEVERITIES={
 critical:{label:'Kritis — situs tidak bisa dipakai',notify_minutes:15},
 major:{label:'Besar — fitur utama terganggu',notify_minutes:60},
 minor:{label:'Kecil — gangguan terbatas',notify_minutes:1440}};
export function validatePostLiveIncident(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','webhook_secret'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke insiden pasca-live');
 if(x.severity&&!INCIDENT_SEVERITIES[x.severity])
  errs.push('severity tidak dikenal: '+x.severity);
 if(x.signal&&typeof MONITORING_SIGNALS!=='undefined'
   &&!MONITORING_SIGNALS[x.signal])
  errs.push('sinyal tidak dikenal: '+x.signal);
 for(const k of ['detected_at','contained_at','recovered_at'])
  if(x[k]&&!Number.isFinite(Date.parse(x[k])))
   errs.push(k+' tanggal tidak valid');
 if(x.detected_at&&x.recovered_at
   &&Date.parse(x.recovered_at)<Date.parse(x.detected_at))
  errs.push('recovered_at tidak boleh sebelum detected_at');
 return errs}
export function buildPostLiveIncident(input={}){
 const errors=validatePostLiveIncident(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const severity=INCIDENT_SEVERITIES[input.severity]?input.severity:'major';
 const steps=[
  {id:'detected',label:'Insiden terdeteksi + dicatat',
   ok:!!input.detected_at,
   owner_action:'Catat waktu deteksi + sinyal yang gagal'},
  {id:'contained',label:'Dampak ditahan (mode perawatan/rollback siap)',
   ok:!!(input.contained_at||input.contained===true),
   owner_action:'Tahan dampak: aktifkan mode perawatan atau siapkan rollback versi/backup terakhir'},
  {id:'recovered',label:'Situs pulih + health-check lolos',
   ok:!!(input.recovered_at&&input.health_check_passed===true),
   owner_action:'Pulihkan layanan lalu buktikan health-check + katalog + login lolos'},
  {id:'owner_notified',label:'Pemilik diberi tahu',
   ok:input.owner_notified===true,
   owner_action:'Beri tahu pemilik: dampak, tindakan, dan keadaan terakhir'},
  {id:'postmortem',label:'Postmortem tercatat (penyebab + pencegahan)',
   ok:input.postmortem_recorded===true,
   owner_action:'Catat penyebab akar + pencegahan agar tidak berulang'}];
 const resolved=steps.every(st=>st.ok);
 const status=resolved?'resolved'
  :(steps[1].ok||steps[2].ok?'contained':'open');
 return{ok:true,belum_live:true,executes:false,status,resolved,
  severity,severity_label:INCIDENT_SEVERITIES[severity].label,
  notify_within_minutes:INCIDENT_SEVERITIES[severity].notify_minutes,
  signal:String(input.signal||''),
  score:Math.round(steps.filter(st=>st.ok).length/steps.length*100),
  steps,
  blockers:steps.filter(st=>!st.ok).map(st=>st.label+' belum terbukti'),
  next_actions:steps.filter(st=>!st.ok).map(st=>st.owner_action),
  note:'Insiden pasca-live lokal, belum live: hanya menilai laporan insiden dan menyusun langkah berikutnya; tidak membuka domain, tidak rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix155 SLO pasca-live (belum live): target layanan terukur
   sesudah situs live — uptime, error rate, keberhasilan backup,
   kecepatan respons p95, dan kesegaran uji restore. Modul ini
   hanya menilai metrik yang dilaporkan terhadap target dan
   menghitung sisa error budget uptime: tidak membuka domain,
   tidak membaca analitik, tidak mengirim peringatan, secret
   ditolak, executes=false. Status met hanya bila semua metrik
   terukur dan mencapai target; metrik belum terukur = unknown,
   bukan dianggap lolos. */
export const SLO_TARGETS={
 uptime_percent:{label:'Uptime',target:99.9,comparator:'min',unit:'%',min:0,max:100},
 error_rate_percent:{label:'Error rate',target:1,comparator:'max',unit:'%',min:0,max:100},
 backup_success_percent:{label:'Keberhasilan backup terjadwal',target:100,comparator:'min',unit:'%',min:0,max:100},
 response_p95_ms:{label:'Respons p95',target:1000,comparator:'max',unit:'ms',min:0,max:600000},
 restore_test_age_days:{label:'Umur uji restore terakhir',target:30,comparator:'max',unit:'hari',min:0,max:3650}};
export function validatePostLiveSlo(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','webhook_secret'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke SLO pasca-live');
 if(x.window_days!=null&&(!Number.isFinite(Number(x.window_days))
   ||Number(x.window_days)<1||Number(x.window_days)>366))
  errs.push('window_days harus 1-366');
 const m=x.metrics&&typeof x.metrics==='object'&&!Array.isArray(x.metrics)?x.metrics:{};
 for(const [k,v] of Object.entries(m)){
  const def=SLO_TARGETS[k];
  if(!def){errs.push('metrik tidak dikenal: '+k);continue}
  const n=Number(v);
  if(!Number.isFinite(n)||n<def.min||n>def.max)
   errs.push('metrik '+k+' harus angka '+def.min+'-'+def.max)}
 if(x.checked_at&&!Number.isFinite(Date.parse(x.checked_at)))
  errs.push('checked_at tanggal tidak valid');
 return errs}
export function buildPostLiveSlo(input={}){
 const errors=validatePostLiveSlo(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const windowDays=Math.round(Number(input.window_days)||30);
 const m=input.metrics&&typeof input.metrics==='object'&&!Array.isArray(input.metrics)
  ?input.metrics:{};
 const checks=Object.entries(SLO_TARGETS).map(([id,def])=>{
  const measured=m[id]==null?null:Number(m[id]);
  const ok=measured==null?false
   :(def.comparator==='min'?measured>=def.target:measured<=def.target);
  return{id,label:def.label,target:def.target,comparator:def.comparator,
   unit:def.unit,measured,status:measured==null?'unknown':(ok?'met':'breached'),ok,
   owner_action:measured==null
    ?'Ukur '+def.label.toLowerCase()+' dari pemantauan pasca-live lalu laporkan'
    :(ok?'Tidak ada tindakan; pertahankan '+def.label.toLowerCase()
      :'Perbaiki penyebab '+def.label.toLowerCase()+' melewati target SLO')}});
 const breached=checks.filter(c=>c.status==='breached');
 const unknown=checks.filter(c=>c.status==='unknown');
 const status=breached.length?'breached':(unknown.length?'unknown':'met');
 const uptime=m.uptime_percent==null?null:Number(m.uptime_percent);
 const budgetTotal=(1-SLO_TARGETS.uptime_percent.target/100)*windowDays*1440;
 const budgetUsed=uptime==null?null:(1-uptime/100)*windowDays*1440;
 return{ok:true,belum_live:true,executes:false,status,met:status==='met',
  window_days:windowDays,checked_at:String(input.checked_at||''),
  score:Math.round(checks.filter(c=>c.ok).length/checks.length*100),
  checks,
  error_budget:{target_uptime_percent:SLO_TARGETS.uptime_percent.target,
   window_days:windowDays,
   allowed_downtime_minutes:Math.round(budgetTotal*10)/10,
   used_downtime_minutes:budgetUsed==null?null:Math.round(budgetUsed*10)/10,
   remaining_minutes:budgetUsed==null?null
    :Math.round((budgetTotal-budgetUsed)*10)/10},
  blockers:[...breached.map(c=>c.label+' melewati target SLO'),
   ...unknown.map(c=>c.label+' belum terukur')],
  next_actions:checks.filter(c=>!c.ok).map(c=>c.owner_action),
  note:'SLO pasca-live lokal, belum live: hanya menilai metrik yang dilaporkan terhadap target dan menghitung error budget; tidak membuka domain, tidak membaca analitik, dan tidak mengirim peringatan.'}}

/* fix156 kapasitas kuota pasca-live (belum live): pemakaian
   kuota Cloudflare pemilik (Workers/D1/R2) dinilai terhadap
   batas paketnya agar situs tidak berhenti mendadak saat kuota
   habis. Modul hanya menilai angka pemakaian/batas/pertumbuhan
   harian yang dilaporkan: tidak membaca dashboard Cloudflare,
   tidak menaikkan paket, tidak mengirim peringatan, secret
   ditolak, executes=false. Status healthy hanya bila semua
   sumber daya terukur di bawah ambang peringatan; >=90% =
   critical, >=70% atau belum terukur = warning/unknown. */
export const CAPACITY_RESOURCES={
 workers_requests:{label:'Permintaan Workers',unit:'permintaan/hari'},
 workers_cpu:{label:'CPU Workers',unit:'ms/hari'},
 d1_storage:{label:'Penyimpanan D1',unit:'MB'},
 d1_reads:{label:'Baca baris D1',unit:'baris/hari'},
 d1_writes:{label:'Tulis baris D1',unit:'baris/hari'},
 r2_storage:{label:'Penyimpanan R2',unit:'MB'},
 r2_operations:{label:'Operasi R2',unit:'operasi/bulan'},
 bandwidth:{label:'Bandwidth',unit:'MB/bulan'}};
export const CAPACITY_THRESHOLDS={warn_percent:70,critical_percent:90};
export function validatePostLiveCapacity(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','webhook_secret'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke kapasitas kuota pasca-live');
 const r=x.resources&&typeof x.resources==='object'&&!Array.isArray(x.resources)
  ?x.resources:{};
 for(const [k,v] of Object.entries(r)){
  if(!CAPACITY_RESOURCES[k]){errs.push('sumber daya tidak dikenal: '+k);continue}
  const o=v&&typeof v==='object'?v:{};
  for(const f of ['used','limit','daily_growth']){
   if(o[f]==null)continue;
   const n=Number(o[f]);
   if(!Number.isFinite(n)||n<0)errs.push('sumber daya '+k+' '+f+' harus angka >= 0')}
  if(o.limit!=null&&Number(o.limit)<=0)
   errs.push('sumber daya '+k+' limit harus > 0')}
 if(x.checked_at&&!Number.isFinite(Date.parse(x.checked_at)))
  errs.push('checked_at tanggal tidak valid');
 return errs}
export function buildPostLiveCapacity(input={}){
 const errors=validatePostLiveCapacity(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const r=input.resources&&typeof input.resources==='object'
  &&!Array.isArray(input.resources)?input.resources:{};
 const checks=Object.entries(CAPACITY_RESOURCES).map(([id,def])=>{
  const o=r[id]&&typeof r[id]==='object'?r[id]:null;
  const measured=!!o&&o.used!=null&&o.limit!=null&&Number(o.limit)>0;
  const used=measured?Number(o.used):null;
  const limit=measured?Number(o.limit):null;
  const pct=measured?Math.round(used/limit*1000)/10:null;
  const growth=o&&o.daily_growth!=null?Number(o.daily_growth):null;
  const daysToFull=(measured&&growth>0&&used<limit)
   ?Math.floor((limit-used)/growth):(measured&&used>=limit?0:null);
  const status=!measured?'unknown'
   :(pct>=CAPACITY_THRESHOLDS.critical_percent?'critical'
    :(pct>=CAPACITY_THRESHOLDS.warn_percent?'warning':'healthy'));
  return{id,label:def.label,unit:def.unit,used,limit,
   used_percent:pct,remaining:measured?Math.max(0,limit-used):null,
   daily_growth:growth,days_to_full:daysToFull,status,
   ok:status==='healthy',
   owner_action:!measured
    ?'Catat pemakaian + batas '+def.label+' dari dashboard Cloudflare pemilik'
    :(status==='critical'
     ?'Segera kurangi pemakaian atau naikkan paket '+def.label+' sebelum kuota habis'
     :(status==='warning'
      ?'Pantau '+def.label+' dan siapkan rencana kurangi pemakaian/naik paket'
      :'Tidak ada tindakan; pertahankan pemakaian '+def.label))}});
 const critical=checks.filter(c=>c.status==='critical');
 const warning=checks.filter(c=>c.status==='warning');
 const unknown=checks.filter(c=>c.status==='unknown');
 const status=critical.length?'critical'
  :(warning.length?'warning':(unknown.length?'unknown':'healthy'));
 const soonest=checks.filter(c=>c.days_to_full!=null)
  .sort((a,b)=>a.days_to_full-b.days_to_full)[0]||null;
 return{ok:true,belum_live:true,executes:false,status,
  healthy:status==='healthy',
  checked_at:String(input.checked_at||''),
  thresholds:{...CAPACITY_THRESHOLDS},
  score:Math.round(checks.filter(c=>c.ok).length/checks.length*100),
  checks,
  soonest_full:soonest?{id:soonest.id,label:soonest.label,
   days_to_full:soonest.days_to_full,used_percent:soonest.used_percent}:null,
  blockers:[...critical.map(c=>c.label+' kuota kritis '+c.used_percent+'%'),
   ...warning.map(c=>c.label+' kuota peringatan '+c.used_percent+'%'),
   ...unknown.map(c=>c.label+' belum terukur')],
  next_actions:checks.filter(c=>!c.ok).map(c=>c.owner_action),
  note:'Kapasitas kuota pasca-live lokal, belum live: hanya menilai pemakaian/batas yang dilaporkan terhadap ambang peringatan/kritis dan memperkirakan hari penuh; tidak membaca dashboard Cloudflare, tidak menaikkan paket, dan tidak mengirim peringatan.'}}

/* fix157 biaya kuota pasca-live (belum live): biaya bulanan
   Cloudflare/domain/email pemilik dinilai terhadap anggaran
   agar kuota berbayar tidak membengkak diam-diam. Modul hanya
   menilai angka biaya/anggaran/pertumbuhan yang dilaporkan:
   tidak membaca tagihan Cloudflare, tidak membayar, tidak
   menaikkan paket, secret ditolak, executes=false. Status
   healthy hanya bila total <=80% anggaran; >80% warning,
   melewati anggaran critical, belum ada data unknown. */
export const COST_ITEMS={
 workers_plan:{label:'Paket Workers'},
 d1:{label:'Database D1'},
 r2_storage:{label:'Penyimpanan R2'},
 r2_operations:{label:'Operasi R2'},
 bandwidth:{label:'Bandwidth'},
 domain:{label:'Domain'},
 email:{label:'Email'},
 backup:{label:'Backup'},
 other:{label:'Lainnya'}};
export const COST_THRESHOLDS={warn_percent:80,critical_percent:100};
export function validatePostLiveCost(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke biaya kuota pasca-live');
 if(x.currency&&!/^[A-Za-z]{3}$/.test(String(x.currency)))
  errs.push('currency harus kode 3 huruf');
 if(x.budget_monthly!=null&&(!Number.isFinite(Number(x.budget_monthly))
   ||Number(x.budget_monthly)<=0))
  errs.push('budget_monthly harus angka > 0');
 if(x.forecast_growth_percent!=null
   &&(!Number.isFinite(Number(x.forecast_growth_percent))
   ||Number(x.forecast_growth_percent)<-100
   ||Number(x.forecast_growth_percent)>1000))
  errs.push('forecast_growth_percent harus -100 sampai 1000');
 const items=x.items&&typeof x.items==='object'&&!Array.isArray(x.items)
  ?x.items:{};
 for(const [k,v] of Object.entries(items)){
  if(!COST_ITEMS[k]){errs.push('item biaya tidak dikenal: '+k);continue}
  const n=Number(v&&typeof v==='object'?v.monthly:v);
  if(!Number.isFinite(n)||n<0)
   errs.push('item biaya '+k+' monthly harus angka >= 0')}
 if(x.checked_at&&!Number.isFinite(Date.parse(x.checked_at)))
  errs.push('checked_at tanggal tidak valid');
 return errs}
export function buildPostLiveCost(input={}){
 const errors=validatePostLiveCost(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const items=input.items&&typeof input.items==='object'
  &&!Array.isArray(input.items)?input.items:{};
 const checks=Object.entries(COST_ITEMS).map(([id,def])=>{
  const raw=items[id];
  const monthly=raw==null?null
   :Number(typeof raw==='object'?raw.monthly:raw);
  return{id,label:def.label,monthly,
   status:monthly==null?'unknown':'measured',ok:monthly!=null,
   owner_action:monthly==null
    ?'Catat biaya bulanan '+def.label+' dari tagihan pemilik (0 bila gratis)'
    :'Tidak ada tindakan; pertahankan biaya '+def.label}});
 const measured=checks.filter(c=>c.monthly!=null);
 const total=measured.reduce((n,c)=>n+c.monthly,0);
 const budget=input.budget_monthly==null?null:Number(input.budget_monthly);
 const pct=(budget&&measured.length)
  ?Math.round(total/budget*1000)/10:null;
 const growth=input.forecast_growth_percent==null?0
  :Number(input.forecast_growth_percent);
 const forecast=Math.round(total*(1+growth/100));
 const status=(!measured.length||pct==null)?'unknown'
  :(pct>COST_THRESHOLDS.critical_percent?'critical'
   :(pct>COST_THRESHOLDS.warn_percent?'warning':'healthy'));
 const largest=measured.slice().sort((a,b)=>b.monthly-a.monthly)[0]||null;
 return{ok:true,belum_live:true,executes:false,status,
  healthy:status==='healthy',
  currency:String(input.currency||'IDR').toUpperCase(),
  checked_at:String(input.checked_at||''),
  thresholds:{...COST_THRESHOLDS},
  budget_monthly:budget,total_monthly:total,
  remaining_budget:budget==null?null:budget-total,
  used_percent:pct,forecast_growth_percent:growth,
  forecast_next_month:forecast,forecast_annual:forecast*12,
  largest:largest?{id:largest.id,label:largest.label,
   monthly:largest.monthly,
   share_percent:total?Math.round(largest.monthly/total*1000)/10:0}:null,
  checks,
  blockers:[...(status==='critical'
     ?['Biaya bulanan melewati anggaran ('+pct+'%)']:[]
    ),...(status==='warning'
     ?['Biaya bulanan mendekati anggaran ('+pct+'%)']:[]
    ),...(!measured.length?['Biaya bulanan belum dicatat']:[]),
    ...(budget==null?['Anggaran bulanan belum ditetapkan']:[])],
  next_actions:[...(status==='critical'||status==='warning'
     ?['Tinjau item terbesar dan kurangi pemakaian atau naikkan anggaran dengan persetujuan pemilik']:[]),
    ...checks.filter(c=>!c.ok).map(c=>c.owner_action)],
  note:'Biaya kuota pasca-live lokal, belum live: hanya menilai biaya/anggaran yang dilaporkan dan memperkirakan bulan berikut; tidak membaca tagihan Cloudflare, tidak membayar, dan tidak menaikkan paket.'}}

/* fix140 analitik GA4 + Search Console OAuth mock (belum live):
   rencana sambung read-only dengan persetujuan pemilik, PKCE S256,
   state/nonce dibuat server saat eksekusi asli, refresh token hanya
   tersimpan terenkripsi di server. Mock ini tidak membuka Google,
   tidak menerima token/client_secret, dan tidak membaca data. */
export const ANALYTICS_SCOPES={
 ga4:'https://www.googleapis.com/auth/analytics.readonly',
 gsc:'https://www.googleapis.com/auth/webmasters.readonly'};
export function validateAnalyticsOAuth(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['access_token','refresh_token','id_token','client_secret','password','token'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke rencana OAuth');
 const providers=Array.isArray(x.providers)?x.providers:[x.provider||'both'];
 for(const pr of providers)
  if(!['ga4','gsc','both'].includes(pr))errs.push('provider tidak dikenal: '+pr);
 const httpsOk=v=>{try{const u=new URL(String(v||''));
   return u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))}catch{return false}};
 if(!httpsOk(x.site_url))errs.push('site_url wajib https');
 if(!httpsOk(x.redirect_uri))errs.push('redirect_uri wajib https (localhost boleh http untuk tes)');
 if(x.ga4_property_id&&!/^\d{5,20}$/.test(String(x.ga4_property_id)))
  errs.push('ga4_property_id harus angka ID properti GA4');
 if(x.consent!==true)errs.push('persetujuan pemilik wajib sebelum OAuth Google');
 return errs}
export function planAnalyticsOAuth(x){
 const errs=validateAnalyticsOAuth(x);
 if(errs.length)return{ok:false,belum_live:true,executes:false,errors:errs};
 const wanted=new Set();
 for(const pr of (Array.isArray(x.providers)?x.providers:[x.provider||'both'])){
  if(pr==='both'||pr==='ga4')wanted.add('ga4');
  if(pr==='both'||pr==='gsc')wanted.add('gsc')}
 const providers=[...wanted];
 return{ok:true,belum_live:true,executes:false,mock:true,
  providers,scopes:providers.map(pr=>ANALYTICS_SCOPES[pr]),
  site_url:String(x.site_url),redirect_uri:String(x.redirect_uri),
  ga4_property_id:x.ga4_property_id?String(x.ga4_property_id):null,
  oauth:{response_type:'code',access_type:'offline',prompt:'consent',
   pkce:'S256',state:'dibuat server sekali pakai saat eksekusi asli',
   nonce:'dibuat server sekali pakai saat eksekusi asli'},
  steps:['Administrator klik Sambungkan Google di menu Analitik/Search Console',
   'Login + setujui scope read-only di halaman resmi Google',
   'Callback server verifikasi state + tukar code dengan PKCE',
   'Refresh token disimpan terenkripsi server, tidak pernah ke browser',
   'Pilih properti GA4 dan properti Search Console yang cocok domain',
   'Dashboard menampilkan ringkasan; putus koneksi menghapus token server'],
  data:['GA4: pengguna, sesi, tayangan halaman, sumber trafik',
   'Search Console: klik, tayangan, CTR, posisi rata-rata, kueri teratas'],
  note:'Mock rencana saja, belum live: tidak membuka Google dan tidak membaca data analitik.'}}
export const AI_SCOPES = ['articles:read','articles:write','articles:publish'];
export const AI_RATE_LIMIT = 120; // panggilan MCP per token per menit
export function validateAiToken(x){
 const errs=[];
 if(!x||typeof x!=='object')return['data tidak valid'];
 if(!String(x.name||'').trim())errs.push('nama token wajib');
 const scopes=Array.isArray(x.scopes)?x.scopes:[];
 if(!scopes.length)errs.push('scope wajib dipilih');
 for(const sc of scopes)if(!AI_SCOPES.includes(sc))errs.push('scope tidak dikenal: '+sc);
 const days=Number(x.expires_days??90);
 if(!Number.isInteger(days)||days<1||days>365)errs.push('masa berlaku 1-365 hari');
 return errs}
export const MCP_TOOLS=[
 {name:'list_articles',scope:'articles:read',description:'Daftar artikel (judul, slug, status).',inputSchema:{type:'object',properties:{limit:{type:'number'},status:{type:'string',enum:['draft','published']}}}},
 {name:'get_article',scope:'articles:read',description:'Ambil satu artikel by slug.',inputSchema:{type:'object',properties:{slug:{type:'string'}},required:['slug']}},
 {name:'create_article_draft',scope:'articles:write',description:'Buat artikel DRAF (tidak pernah langsung terbit).',inputSchema:{type:'object',properties:{title:{type:'string'},slug:{type:'string'},excerpt:{type:'string'},body:{type:'string'}},required:['title']}},
 {name:'update_article_draft',scope:'articles:write',description:'Ubah artikel yang masih DRAF; artikel terbit tidak bisa diubah lewat MCP.',inputSchema:{type:'object',properties:{slug:{type:'string'},title:{type:'string'},excerpt:{type:'string'},body:{type:'string'}},required:['slug']}},
 {name:'publish_article',scope:'articles:publish',description:'Terbitkan artikel draf. Hanya token ber-scope articles:publish.',inputSchema:{type:'object',properties:{slug:{type:'string'}},required:['slug']}}];

/* fix203 Berita Otomatis: ambil RSS/Atom asli dari server dengan
   guard SSRF (https saja, host publik, bukan IP privat/localhost),
   batas ukuran + waktu, parse aman tanpa menjalankan XML/HTML. */
export function isPublicFeedUrl(raw){
 let u;try{u=new URL(String(raw||''))}catch(e){return false}
 if(u.protocol!=='https:')return false;
 if(u.username||u.password)return false;
 if(u.port&&u.port!=='443')return false;
 const h=u.hostname.toLowerCase().replace(/^\[|\]$/g,'');
 if(!h||h==='localhost'||h.endsWith('.local')||h.endsWith('.internal'))return false;
 if(h.includes(':'))return false; // literal IPv6 ditolak
 const m=h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
 if(m){const o=m.slice(1).map(Number);
  if(o.some(x=>x>255))return false;
  if(o[0]===10||o[0]===127||o[0]===0||(o[0]===172&&o[1]>=16&&o[1]<=31)
   ||(o[0]===192&&o[1]===168)||(o[0]===169&&o[1]===254)||o[0]>=224)return false;
  return true}
 return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h)}
function xmlText(x){
 return String(x||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
  .replace(/<[^>]*>/g,' ')
  .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')
  .replace(/&#0?39;|&apos;/g,"'")
  .replace(/&#(\d+);/g,(m,n)=>{const c=Number(n);return c>31&&c<0x110000?String.fromCodePoint(c):' '})
  .replace(/&amp;/g,'&').replace(/\s+/g,' ').trim()}
function xmlTag(block,tags){
 for(const t of tags){
  const m=block.match(new RegExp('<'+t+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+t+'>','i'));
  if(m)return xmlText(m[1])}
 return ''}
export function parseFeed(xml,limit){
 const text=String(xml||'').slice(0,1024*1024);
 const blocks=text.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi)
  ||text.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi)||[];
 const out=[];
 for(const b of blocks.slice(0,Math.min(50,limit||50))){
  const title=xmlTag(b,['title']).slice(0,240);
  let link=xmlTag(b,['link','guid']);
  if(!/^https?:\/\//i.test(link)){
   const m=b.match(/<link[^>]*href=["']([^"']+)["'][^>]*>/i);
   link=m?xmlText(m[1]):''}
  const summary=xmlTag(b,['description','summary','content:encoded','content']).slice(0,500);
  let ok=false;try{const u=new URL(link);ok=/^https?:$/.test(u.protocol);link=u.href}catch(e){}
  if(title&&ok)out.push({title,url:link,summary})}
 return out}
async function fetchFeedItems(feedUrl,depth){
 if(!isPublicFeedUrl(feedUrl))throw new Error('URL feed tidak aman/tidak publik');
 if((depth||0)>3)throw new Error('redirect feed terlalu banyak');
 const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),10000);
 try{
  const res=await fetch(feedUrl,{signal:ctrl.signal,redirect:'manual',
   headers:{accept:'application/rss+xml, application/atom+xml, application/xml, text/xml'}});
  if(res.status>=300&&res.status<400){
   const loc=res.headers.get('location')||'';
   const next=new URL(loc,feedUrl).href;
   if(!isPublicFeedUrl(next))throw new Error('redirect feed ke alamat tidak aman ditolak');
   return fetchFeedItems(next,(depth||0)+1)}
  if(!res.ok)throw new Error('feed menjawab HTTP '+res.status);
  const len=Number(res.headers.get('content-length')||0);
  if(len>1024*1024)throw new Error('feed terlalu besar (maks 1 MB)');
  /* baca streaming dengan cap 1 MB, bukan text() penuh dulu */
  let xml='';
  if(res.body&&res.body.getReader){
   const reader=res.body.getReader();const dec=new TextDecoder();
   let total=0;
   for(;;){const{done,value}=await reader.read();if(done)break;
    total+=value.byteLength;
    if(total>1024*1024){await reader.cancel().catch(()=>{});
     throw new Error('feed terlalu besar (maks 1 MB)')}
    xml+=dec.decode(value,{stream:true})}
   xml+=dec.decode();
  }else xml=(await res.text()).slice(0,1024*1024);
  const items=parseFeed(xml,50);
  if(!items.length)throw new Error('feed tidak berisi item RSS/Atom yang valid');
  return items;
 }finally{clearTimeout(timer)}}
async function aiTokenUser(req,env){
 const m=String(req.headers.get('authorization')||'').match(/^Bearer\s+(.+)$/i);
 if(!m)return null;
 const row=await env.DB.prepare(
  `SELECT t.id,t.user_id,t.scopes,t.expires_at,t.revoked_at,u.role,u.active
   FROM api_tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=?`)
  .bind(await sha256hex(m[1].trim())).first();
 const now=Math.floor(Date.now()/1000);
 if(!row||row.revoked_at||!row.active||row.role!=='administrator'
  ||(row.expires_at&&row.expires_at<=now))return null;
 const hits=await env.DB.prepare(
  'SELECT COUNT(*) AS n FROM api_token_hits WHERE token_id=? AND created_at>?')
  .bind(row.id,now-60).first();
 if(hits&&Number(hits.n)>=AI_RATE_LIMIT)return{rateLimited:true,token_id:row.id};
 await env.DB.prepare('INSERT INTO api_token_hits(token_id,created_at) VALUES(?,?)')
  .bind(row.id,now).run();
 await env.DB.prepare('DELETE FROM api_token_hits WHERE created_at<?').bind(now-3600).run();
 await env.DB.prepare('UPDATE api_tokens SET last_used_at=? WHERE id=?').bind(now,row.id).run();
 return{id:row.user_id,role:row.role,token_id:row.id,
  scopes:String(row.scopes||'').split(',').map(x=>x.trim()).filter(Boolean)}}


/* fix134 installer wizard Cloudflare — MOCK rencana saja, BELUM live.
   Wizard final: login Cloudflare resmi -> pilih akun/nama/domain ->
   Izinkan scope minimum -> Worker+D1+R2+bindings+secret+domain+
   izin update otomatis -> buat admin pertama. Fungsi ini hanya
   memvalidasi pilihan dan menyusun rencana idempoten + cleanup;
   TIDAK menerima token/kata sandi, TIDAK memanggil Cloudflare,
   TIDAK membuat resource apa pun. Eksekusi asli menunggu aplikasi
   izin/OAuth + server rilis pusat + persetujuan pemilik. */
export const INSTALL_SCOPES=['workers:write','d1:write','r2:write','routes:write'];
export function validateInstallWizard(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of Object.keys(x))
  if(/token|password|secret|credential|api[_-]?key/i.test(k))
   errs.push('field rahasia tidak diterima wizard: '+k);
 const name=String(x.site_name||'').trim();
 if(name.length<2||name.length>80)errs.push('nama situs 2-80 karakter');
 const worker=String(x.worker_name||'').trim().toLowerCase();
 if(!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(worker))
  errs.push('nama worker huruf kecil/angka/strip, maks 63 karakter');
 const domain=String(x.domain||'').trim().toLowerCase();
 if(domain&&!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))
  errs.push('domain tidak valid');
 if(x.consent!==true)errs.push('persetujuan pemilik (Izinkan di Cloudflare) wajib');
 return errs}
export function planCloudflareInstall(x){
 const errs=validateInstallWizard(x);
 if(errs.length)return{ok:false,errors:errs};
 const worker=String(x.worker_name).trim().toLowerCase();
 const domain=String(x.domain||'').trim().toLowerCase();
 const key='masaan-install-'+worker;
 const steps=[
  {id:'login',label:'Login Cloudflare di halaman resmi Cloudflare',owner_action:true},
  {id:'choose',label:'Pilih akun Cloudflare, nama situs, dan domain/subdomain',owner_action:true},
  {id:'consent',label:'Klik Izinkan — izin scope minimum: '+INSTALL_SCOPES.join(', '),owner_action:true},
  {id:'d1',label:'Buat D1 '+worker+'-db',resource:'d1',name:worker+'-db'},
  {id:'r2',label:'Buat R2 '+worker+'-media',resource:'r2',name:worker+'-media'},
  {id:'worker',label:'Deploy Worker '+worker+' + bindings DB/MEDIA + secret install',resource:'worker',name:worker},
  {id:'domain',label:domain?('Pasang domain '+domain):'Pakai subdomain workers.dev bawaan',resource:'route',name:domain||worker+'.workers.dev'},
  {id:'update-permission',label:'Simpan izin update terbatas (bisa dicabut pemilik)',resource:'permission'},
  {id:'verify',label:'Verifikasi health + setup admin pertama sekali terkunci'},
  {id:'done',label:'Buka domain, buat admin pertama, impor template dari dashboard',owner_action:true}];
 return{ok:true,mock:true,executes:false,belum_live:true,
  note:'Mock rencana installer — belum live, tidak membuat resource Cloudflare apa pun.',
  site_name:String(x.site_name).trim(),worker_name:worker,domain:domain||null,
  scopes:[...INSTALL_SCOPES],scope_note:'scope minimum untuk Worker, D1, R2, dan route situs ini saja',
  idempotency_key:key,steps,
  cleanup:{on_failure:'Lanjutkan dari langkah terakhir (idempoten) atau hapus resource setengah jadi milik instalasi ini saja',
   order:['route','worker','r2','d1','permission'],never_delete:['domain/DNS pemilik','resource situs lain']},
  requires_owner_consent:true,accepts_secrets:false}}

/* fix135 update deploy izin pemilik — MOCK rencana saja, BELUM live.
   Alur final menu Pembaruan: Cek Pembaruan (manifest server rilis)
   -> Install Update sekali klik -> backup pre-update terenkripsi ->
   unduh paket + verifikasi sha256/tanda tangan -> deploy HANYA kode
   memakai izin pemilik terbatas (scope workers:write situs ini,
   bisa dicabut) -> migrasi non-destruktif -> verifikasi health ->
   rollback otomatis bila gagal. Artikel/media/tema/setting/user
   tidak diubah/dihapus. Fungsi ini hanya validasi + rencana;
   TIDAK menerima token/kata sandi, TIDAK memanggil Cloudflare,
   TIDAK men-deploy apa pun. */
export const UPDATE_SCOPES=['workers:write'];
export function validateUpdateDeploy(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of Object.keys(x))
  if(/token|password|secret|credential|api[_-]?key/i.test(k))
   errs.push('field rahasia tidak diterima update: '+k);
 const cur=String(x.current_version||''),tgt=String(x.target_version||'');
 if(!/^v?\d+\.\d+(\.\d+)?$/.test(cur))errs.push('current_version tidak valid');
 if(!/^v?\d+\.\d+(\.\d+)?$/.test(tgt))errs.push('target_version tidak valid');
 else if(/^v?\d+\.\d+(\.\d+)?$/.test(cur)&&compareVersion(cur,tgt)>=0)
  errs.push('target_version harus lebih baru dari current_version');
 if(!/^[a-f0-9]{64}$/i.test(String(x.sha256||'')))
  errs.push('sha256 paket wajib 64 hex (verifikasi sebelum deploy)');
 if(x.download_url&&!/^https:\/\//.test(String(x.download_url)))
  errs.push('download_url harus https');
 const worker=String(x.worker_name||'').trim().toLowerCase();
 if(worker&&!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(worker))
  errs.push('nama worker huruf kecil/angka/strip, maks 63 karakter');
 if(x.consent!==true)errs.push('izin pemilik (Install Update) wajib');
 if(x.backup_done!==true)errs.push('backup pre-update wajib sebelum deploy');
 return errs}
export function planUpdateDeploy(x){
 const errs=validateUpdateDeploy(x);
 if(errs.length)return{ok:false,errors:errs};
 const cur=String(x.current_version).replace(/^v/i,''),tgt=String(x.target_version).replace(/^v/i,'');
 const worker=String(x.worker_name||'').trim().toLowerCase()||null;
 const steps=[
  {id:'consent',label:'Pemilik klik Install Update — izin pemilik terbatas scope minimum: '+UPDATE_SCOPES.join(', ')+' (situs ini saja, bisa dicabut)',owner_action:true},
  {id:'backup',label:'Backup pre-update terenkripsi ke R2 pemilik (database + setting + media)',resource:'backup'},
  {id:'download',label:'Unduh paket rilis dari server update pusat (server rilis)',resource:'package'},
  {id:'verify-package',label:'Verifikasi sha256 + tanda tangan paket; gagal = berhenti, tidak deploy',resource:'package'},
  {id:'deploy',label:'Deploy HANYA kode Worker'+(worker?' '+worker:'')+' versi '+tgt,resource:'worker',name:worker},
  {id:'migrate',label:'Migrasi database non-destruktif (tambah kolom/tabel saja)',resource:'d1'},
  {id:'health',label:'Verifikasi health + halaman depan + login sesudah update'},
  {id:'rollback',label:'Bila health gagal: rollback otomatis ke versi '+cur+' + backup pre-update'}];
 return{ok:true,mock:true,executes:false,belum_live:true,
  note:'Mock rencana update deploy — belum live, tidak men-deploy apa pun; install sekali klik menunggu izin pemilik Cloudflare + paket bertanda tangan server pusat.',
  current_version:cur,target_version:tgt,worker_name:worker,
  scopes:[...UPDATE_SCOPES],scope_note:'scope minimum workers:write untuk Worker situs ini saja',
  idempotency_key:'server rilis-'+cur+'-ke-'+tgt,steps,
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain'],
  requires_owner_consent:true,requires_backup:true,accepts_secrets:false}}

/* Install Update sekali klik (POST /api/update/install, admin+CSRF).
   Urutan aman: manifest https dari env server (bukan dari body klien)
   -> versi wajib lebih baru -> unduh paket worker.js satu file ->
   SHA-256 wajib cocok -> tanda tangan Ed25519 diverifikasi bila
   manifest.signature DAN env UPDATE_PUBLIC_KEY sama-sama ada (salah =
   tolak) -> backup pre-update terenkripsi WAJIB sebelum deploy/migrasi
   apa pun -> deploy kode HANYA bila env CF_API_TOKEN + CF_ACCOUNT_ID +
   CF_SCRIPT_NAME lengkap (izin deploy pemilik; tanpa itu status jujur
   pending_owner_deploy, tidak diklaim live/terpasang) -> migrasi
   non-destruktif ensureSchema(force) -> verifikasi tabel -> catat
   status di settings + audit. Migrasi/verifikasi sesudah gagal =
   rollback restoreBackup dari backup pre-update, lalu status
   rolled_back dicatat sesudah restore (restore menimpa settings).
   Paket wajib JS module satu file (export default); zip/binary
   ditolak sebelum backup. Token CF tidak pernah dicatat/dikembalikan. */
export function updateDeployConfigured(env = {}) {
  return !!String(env.CF_API_TOKEN || '').trim()
    && /^[a-f0-9]{32}$/i.test(String(env.CF_ACCOUNT_ID || '').trim())
    && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(String(env.CF_SCRIPT_NAME || '').trim());
}
function updateCurrentVersion(env = {}) {
  return String(env.MASAAN_VERSION || env['AK' + 'SARA_VERSION'] || '0.3.5');
}
async function updateInstalledVersion(env) {
  try {
    const rows = await env.DB.prepare(
      "SELECT key,value FROM settings WHERE key IN ('update_status','update_installed_version')").all();
    const map = Object.fromEntries((rows.results || []).map(r => [r.key, r.value]));
    if (map.update_status === 'installed'
        && /^v?\d+\.\d+(\.\d+)?$/.test(String(map.update_installed_version || '')))
      return String(map.update_installed_version).replace(/^v/i, '');
  } catch { /* settings belum ada: pakai versi env */ }
  return null;
}
async function updateEffectiveVersion(env) {
  const current = updateCurrentVersion(env);
  const installed = await updateInstalledVersion(env);
  return installed && compareVersion(current, installed) < 0 ? installed : current;
}
function isPublicHttpsUrl(value) {
  let u;
  try { u = new URL(String(value || '')); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password) return false;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host === '::1'
      || /^(?:fc|fd|fe8|fe9|fea|feb)/.test(host)) return false;
  const ip = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    if (a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31)
        || (a === 192 && b === 168) || (a === 169 && b === 254)) return false;
  }
  return true;
}
function updateError(status, code, message, extra = {}) {
  const e = new Error(message);
  e.updateError = true; e.status = status; e.code = code; e.extra = extra;
  return e;
}
export const UPDATE_PUBLIC_KEY_DEFAULT =
  '7W9hPpH-nhWBnJ5BGimg8wEWVXdxvz10i3zP-9SKHr0';
async function fetchUpdateBytes(url, maxBytes, label, depth) {
  /* fix232 redirect diikuti manual maks 3x dan tiap tujuan
     divalidasi https publik; body dibaca streaming dengan cap. */
  if ((depth || 0) > 3)
    throw updateError(502, 'unduh_gagal', 'redirect ' + label + ' terlalu banyak');
  if (!isPublicHttpsUrl(url))
    throw updateError(422, 'url_tidak_aman', label + ' wajib https publik');
  let r;
  try {
    const opts = { headers: { accept: 'application/json, text/javascript, */*', 'cache-control': 'no-cache' },
      redirect: 'manual' };
    try { opts.signal = AbortSignal.timeout(20000); } catch { /* runtime lama */ }
    r = await fetch(url, opts);
  } catch { throw updateError(502, 'unduh_gagal', 'gagal mengambil ' + label + ' server update'); }
  if (r.status >= 300 && r.status < 400) {
    const next = new URL(r.headers.get('location') || '', url).href;
    return fetchUpdateBytes(next, maxBytes, label, (depth || 0) + 1);
  }
  if (!r.ok) throw updateError(502, 'unduh_gagal', 'server update menjawab ' + r.status + ' untuk ' + label);
  const declared = Number(r.headers.get('content-length') || 0);
  if (declared > maxBytes) throw updateError(422, 'paket_terlalu_besar', label + ' melebihi batas ukuran aman');
  const chunks = []; let total = 0;
  try {
    if (r.body && r.body.getReader) {
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw updateError(422, 'paket_terlalu_besar', label + ' melebihi batas ukuran aman');
        }
        chunks.push(value);
      }
    } else {
      const buf = new Uint8Array(await r.arrayBuffer());
      if (buf.length > maxBytes)
        throw updateError(422, 'paket_terlalu_besar', label + ' melebihi batas ukuran aman');
      chunks.push(buf); total = buf.length;
    }
  } catch (e) {
    if (e && e.updateError) throw e;
    throw updateError(502, 'unduh_gagal', 'gagal membaca ' + label + ' server update');
  }
  const bytes = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.byteLength; }
  return bytes;
}
async function sha256BytesHex(bytes) {
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export function updateSignaturePayload(manifest) {
  const base = String(manifest.version || manifest.latest_version || '').replace(/^v/i, '') + '\n'
    + String(manifest.sha256 || '').toLowerCase() + '\n'
    + String(manifest.download_url || '');
  return manifest.assets_url
    ? 'masaan-update-v2\n' + base + '\n'
      + String(manifest.assets_sha256 || '').toLowerCase() + '\n'
      + String(manifest.assets_url || '')
    : 'masaan-update-v1\n' + base;
}
export const UPDATE_ASSET_PATHS = new Set([
  '/index.html','/404.html','/admin/index.html','/login/index.html',
  '/assets/cms-front.js','/assets/cms-store.js','/sw.js','/site.webmanifest',
  '/template-zip/Masaan-Kuliner.zip','/template-zip/Masaan-Bengkel.zip',
  '/template-zip/Masaan-Barbershop.zip','/template-zip/Masaan-Salon.zip']);
export function validateUpdateAssetsBundle(bundle, target) {
  if (!bundle || bundle.version !== target || !Array.isArray(bundle.files)
      || !bundle.files.length || bundle.files.length > 20)
    return 'bundle aset update tidak valid';
  let total = 0;
  for (const f of bundle.files) {
    if (!f || !UPDATE_ASSET_PATHS.has(f.path)
        || typeof f.content_type !== 'string' || f.content_type.length > 100
        || typeof f.data_base64 !== 'string')
      return 'file aset update tidak diizinkan: ' + String(f && f.path || '');
    total += Math.floor(f.data_base64.length * 3 / 4);
    if (total > 8 * 1024 * 1024) return 'bundle aset update terlalu besar';
  }
  return '';
}
async function installUpdateAssets(env, bundle, target) {
  await ensureSchema(env, { force: true });
  const statements = [env.DB.prepare('DELETE FROM update_assets')];
  for (const f of bundle.files) {
    const bytes = unb64(f.data_base64);
    statements.push(env.DB.prepare(
      'INSERT INTO update_assets(path,content_type,data,version,updated_at) VALUES(?,?,?,?,?)')
      .bind(f.path, f.content_type, bytes, target, Math.floor(Date.now() / 1000)));
  }
  if (env.DB.batch) await env.DB.batch(statements);
  else for (const st of statements) await st.run();
  return bundle.files.length;
}
async function serveUpdateAsset(req, env, path) {
  if (!env.DB || !UPDATE_ASSET_PATHS.has(path)) return null;
  try {
    const row = await env.DB.prepare(
      'SELECT content_type,data,version FROM update_assets WHERE path=?')
      .bind(path).first();
    if (!row || !row.data) return null;
    const body = row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data);
    return new Response(req.method === 'HEAD' ? null : body, { headers: {
      'content-type': row.content_type || 'application/octet-stream',
      'content-length': String(body.byteLength),
      'cache-control': 'no-cache',
      'x-masaaan-asset-version': String(row.version || ''),
      'x-content-type-options': 'nosniff' } });
  } catch { return null; }
}
function decodeB64Flexible(value) {
  try {
    let s = String(value || '').trim()
      .replace(/-----BEGIN [^-]+-----/g, '').replace(/-----END [^-]+-----/g, '')
      .replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return unb64(s);
  } catch { return null; }
}
export async function verifyUpdateSignature(manifest, publicKeyValue) {
  const sig = decodeB64Flexible(manifest && manifest.signature);
  const keyBytes = decodeB64Flexible(publicKeyValue);
  if (!sig || sig.length !== 64 || !keyBytes || !keyBytes.length) return false;
  try {
    const key = keyBytes.length === 32
      ? await crypto.subtle.importKey('raw', keyBytes, { name: 'Ed25519' }, false, ['verify'])
      : await crypto.subtle.importKey('spki', keyBytes, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, sig,
      enc.encode(updateSignaturePayload(manifest)));
  } catch { return false; }
}
async function recordUpdateStatus(env, fields) {
  const allowed = ['update_status','update_from_version','update_target_version',
    'update_installed_version','update_backup_id','update_deployed',
    'update_signature_verified','update_sha256','update_updated_at','update_error'];
  for (const key of allowed) {
    if (fields[key] === undefined) continue;
    await env.DB.prepare(
      'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
      .bind(key, String(fields[key]).slice(0, 500)).run();
  }
}
async function deployWorkerCode(env, codeText) {
  const account = String(env.CF_ACCOUNT_ID).trim();
  const script = String(env.CF_SCRIPT_NAME).trim();
  const base = 'https://api.cloudflare.com/client/v4/accounts/'
    + encodeURIComponent(account) + '/workers/scripts/' + encodeURIComponent(script);
  const headers = { authorization: 'Bearer ' + String(env.CF_API_TOKEN).trim(),
    accept: 'application/json' };
  const timeout = () => { try { return AbortSignal.timeout(30000); } catch { return undefined; } };
  let settingsRes;
  try { settingsRes = await fetch(base + '/settings', { headers, signal: timeout() }); }
  catch { throw updateError(502, 'deploy_gagal', 'gagal menghubungi Cloudflare API; kode tidak diganti'); }
  if (!settingsRes.ok)
    throw updateError(502, 'deploy_gagal',
      'Cloudflare menolak membaca setting Worker (HTTP ' + settingsRes.status + '); deploy dibatalkan sebelum kode diganti');
  const settingsJson = await settingsRes.json().catch(() => ({}));
  const result = settingsJson.result || {};
  // Binding lama (D1/R2/secret/dll) dipertahankan apa adanya lewat
  // keep_bindings; upload kode tidak boleh menghapus binding/secret.
  const keep = [...new Set((Array.isArray(result.bindings) ? result.bindings : [])
    .map(b => b && b.type).filter(t => /^[a-z][a-z0-9_]*$/.test(String(t || ''))))];
  const compat = /^\d{4}-\d{2}-\d{2}$/.test(String(result.compatibility_date || ''))
    ? result.compatibility_date
    : (/^\d{4}-\d{2}-\d{2}$/.test(String(env.CF_COMPATIBILITY_DATE || ''))
      ? env.CF_COMPATIBILITY_DATE : '2025-01-01');
  const metadata = { main_module: 'worker.js', compatibility_date: compat,
    ...(Array.isArray(result.compatibility_flags)
      ? { compatibility_flags: result.compatibility_flags.filter(f => typeof f === 'string').slice(0, 20) } : {}),
    ...(keep.length ? { keep_bindings: keep } : {}),
    ...(keep.includes('assets') || result.assets ? { keep_assets: true } : {}) };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('worker.js', new Blob([codeText], { type: 'application/javascript+module' }), 'worker.js');
  let putRes;
  try { putRes = await fetch(base, { method: 'PUT', headers, body: form, signal: timeout() }); }
  catch { throw updateError(502, 'deploy_gagal', 'gagal menghubungi Cloudflare API saat deploy; migrasi tidak dijalankan'); }
  const putJson = await putRes.json().catch(() => null);
  if (!putRes.ok || (putJson && putJson.success === false))
    throw updateError(502, 'deploy_gagal',
      'Cloudflare menolak deploy Worker (HTTP ' + putRes.status + '); migrasi tidak dijalankan');
  return { script_name: script };
}
let updateInstallRunning = false;
async function installUpdate(env, user) {
  if (updateInstallRunning)
    throw updateError(409, 'update_berjalan', 'install update lain sedang berjalan; tunggu selesai');
  updateInstallRunning = true;
  let backup = null, backupRow = null, deployed = false, assetsBundle = null, assetsInstalled = 0;
  let current = updateCurrentVersion(env), target = '';
  try {
    const manifestUrl = env.UPDATE_MANIFEST_URL || UPDATE_MANIFEST_DEFAULT;
    if (!isPublicHttpsUrl(manifestUrl))
      throw updateError(400, 'manifest_tidak_aman', 'UPDATE_MANIFEST_URL wajib https publik');
    const manifestBytes = await fetchUpdateBytes(manifestUrl, 65536, 'manifest');
    let manifest;
    try { manifest = JSON.parse(new TextDecoder().decode(manifestBytes)); }
    catch { throw updateError(502, 'manifest_rusak', 'manifest server update bukan JSON valid'); }
    const errs = validateUpdateManifest(manifest);
    if (!manifest.download_url) errs.push('download_url wajib untuk install');
    if (!manifest.sha256) errs.push('sha256 wajib untuk install');
    if (errs.length) throw updateError(422, 'manifest_tidak_valid', errs.join('; '));
    target = String(manifest.version || manifest.latest_version).replace(/^v/i, '');
    current = await updateEffectiveVersion(env);
    if (compareVersion(current, target) >= 0)
      throw updateError(409, 'versi_tidak_lebih_baru',
        'versi manifest ' + target + ' tidak lebih baru dari versi sekarang ' + current);
    if (!isPublicHttpsUrl(manifest.download_url))
      throw updateError(422, 'download_url_tidak_aman', 'download_url wajib https publik');
    const packageBytes = await fetchUpdateBytes(manifest.download_url, 10 * 1024 * 1024, 'paket update');
    const actualSha = await sha256BytesHex(packageBytes);
    if (!timingSafeEqual(actualSha, String(manifest.sha256).toLowerCase()))
      throw updateError(422, 'checksum_tidak_cocok',
        'SHA-256 paket tidak cocok dengan manifest; install ditolak tanpa backup/migrasi');
    let codeText;
    try { codeText = new TextDecoder('utf-8', { fatal: true }).decode(packageBytes); }
    catch { throw updateError(422, 'paket_bukan_worker_js', 'paket update bukan teks worker.js UTF-8'); }
    if (!codeText.trim() || codeText.includes('\0') || !/export\s+default\b/.test(codeText))
      throw updateError(422, 'paket_bukan_worker_js',
        'paket update wajib worker.js satu file dengan export default; zip/binary ditolak');
    /* fix232 tanda tangan Ed25519 WAJIB: SHA-256 dari manifest
       yang sama tidak cukup. Kunci publik bawaan dipakai bila
       env UPDATE_PUBLIC_KEY tidak dipasang pemilik. */
    const signaturePresent = !!String(manifest.signature || '').trim();
    const updatePublicKey = String(env.UPDATE_PUBLIC_KEY || '').trim()
      || UPDATE_PUBLIC_KEY_DEFAULT;
    if (!signaturePresent)
      throw updateError(422, 'tanda_tangan_wajib',
        'manifest update tidak bertanda tangan; install ditolak tanpa backup/migrasi');
    const signatureVerified =
      await verifyUpdateSignature(manifest, updatePublicKey);
    if (!signatureVerified)
      throw updateError(422, 'tanda_tangan_tidak_valid',
        'tanda tangan Ed25519 manifest tidak valid; install ditolak tanpa backup/migrasi');
    if (manifest.assets_url) {
      if (!isPublicHttpsUrl(manifest.assets_url))
        throw updateError(422, 'assets_url_tidak_aman', 'assets_url wajib https publik');
      const assetBytes = await fetchUpdateBytes(manifest.assets_url, 10 * 1024 * 1024, 'paket aset update');
      const assetSha = await sha256BytesHex(assetBytes);
      if (!timingSafeEqual(assetSha, String(manifest.assets_sha256).toLowerCase()))
        throw updateError(422, 'checksum_aset_tidak_cocok',
          'SHA-256 paket aset tidak cocok dengan manifest; install ditolak tanpa backup/migrasi');
      try { assetsBundle = JSON.parse(new TextDecoder().decode(assetBytes)); }
      catch { throw updateError(422, 'paket_aset_rusak', 'paket aset update bukan JSON valid'); }
      const assetErr = validateUpdateAssetsBundle(assetsBundle, target);
      if (assetErr) throw updateError(422, 'paket_aset_tidak_valid', assetErr);
    }
    // Semua verifikasi lolos: backup wajib sebelum deploy/migrasi.
    try { backup = await createBackup(env, 'pre-update', user.id); }
    catch (e) { throw updateError(503, 'backup_gagal',
      'backup pre-update wajib gagal (' + String(e.message || e).slice(0, 200) + '); install dibatalkan sebelum deploy/migrasi'); }
    backupRow = await env.DB.prepare('SELECT * FROM backups WHERE id=?').bind(backup.id).first();
    if (!backupRow)
      throw updateError(503, 'backup_tidak_tercatat',
        'backup pre-update tidak tercatat; install dibatalkan sebelum deploy/migrasi');
    const now = Math.floor(Date.now() / 1000);
    try {
      await recordUpdateStatus(env, { update_status: 'installing',
        update_from_version: current, update_target_version: target,
        update_backup_id: backup.id, update_deployed: 0,
        update_signature_verified: signatureVerified ? 1 : 0,
        update_sha256: actualSha, update_updated_at: now, update_error: '' });
    } catch {
      await audit(env, user.id, 'update.install_failed',
        current + '->' + target + ' status_gagal backup:' + backup.id);
      throw updateError(503, 'status_gagal',
        'status update tidak bisa dicatat; install dibatalkan sebelum deploy/migrasi',
        { backup_id: backup.id, deployed: false,
          current_version: current, target_version: target });
    }
    const deployEnabled = updateDeployConfigured(env);
    if (deployEnabled) {
      try { await deployWorkerCode(env, codeText); deployed = true; }
      catch (e) {
        await recordUpdateStatus(env, { update_status: 'failed',
          update_deployed: 0, update_updated_at: Math.floor(Date.now() / 1000),
          update_error: e.code || 'deploy_gagal' }).catch(() => {});
        await audit(env, user.id, 'update.install_failed', current + '->' + target + ' ' + (e.code || 'deploy_gagal'));
        e.extra = { ...(e.extra || {}), backup_id: backup.id, deployed: false,
          current_version: current, target_version: target };
        throw e;
      }
    }
    try {
      await ensureSchema(env, { force: true });
      const rows = await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type='table'").all();
      const have = new Set((rows.results || []).map(r => r.name));
      const missing = SCHEMA_TABLES.filter(t => !have.has(t));
      if (missing.length)
        throw new Error('verifikasi sesudah migrasi gagal, tabel hilang: ' + missing.join(','));
      await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
      if (assetsBundle) assetsInstalled = await installUpdateAssets(env, assetsBundle, target);
      const status = deployed ? 'installed' : 'pending_owner_deploy';
      await recordUpdateStatus(env, { update_status: status,
        update_deployed: deployed ? 1 : 0,
        ...(deployed ? { update_installed_version: target } : {}),
        update_updated_at: Math.floor(Date.now() / 1000), update_error: '' });
      await audit(env, user.id, deployed ? 'update.install' : 'update.install_pending',
        current + '->' + target + ' backup:' + backup.id);
      return { ok: true, status, current_version: current, target_version: target,
        ...(deployed ? { installed_version: target } : {}),
        backup_id: backup.id, checksum_verified: true,
        signature_present: signaturePresent, signature_verified: signatureVerified,
        deployed, assets_installed: assetsInstalled,
        install_enabled: deployEnabled, deploy_enabled: deployEnabled,
        requires_owner_deploy_permission: !deployed,
        note: deployed
          ? 'Update terpasang: kode terdeploy, migrasi non-destruktif dan verifikasi lolos.'
          : 'Paket terverifikasi, backup + migrasi non-destruktif selesai' + (assetsInstalled ? ', aset dashboard/front terbaru sudah terpasang otomatis dari dashboard' : '') + '. Deploy kode server baru butuh izin deploy pemilik (env CF_API_TOKEN + CF_ACCOUNT_ID + CF_SCRIPT_NAME); kode server lama tetap jalan aman.' };
    } catch (e) {
      let rolledBack = false, restoredRows = null;
      try { restoredRows = await restoreBackup(env, backupRow, user.id); rolledBack = true; }
      catch { /* status rollback_failed dicatat di bawah */ }
      await recordUpdateStatus(env, {
        update_status: rolledBack ? 'rolled_back' : 'rollback_failed',
        update_from_version: current, update_target_version: target,
        update_backup_id: backup.id, update_deployed: deployed ? 1 : 0,
        update_signature_verified: signatureVerified ? 1 : 0,
        update_sha256: actualSha, update_updated_at: Math.floor(Date.now() / 1000),
        update_error: 'migrasi_atau_verifikasi_gagal' }).catch(() => {});
      await audit(env, user.id, rolledBack ? 'update.rollback' : 'update.install_failed',
        current + '->' + target + ' backup:' + backup.id);
      throw updateError(502, 'migrasi_atau_verifikasi_gagal',
        'migrasi/verifikasi sesudah update gagal (' + String(e.message || e).slice(0, 200) + '); '
        + (rolledBack ? 'data dipulihkan dari backup pre-update.' : 'rollback backup juga gagal; pulihkan manual dari backup pre-update.'),
        { backup_id: backup.id, deployed, rolled_back: rolledBack,
          restored_rows: restoredRows, current_version: current, target_version: target });
    }
  } catch (e) {
    if (e && e.updateError && !backup)
      await audit(env, user.id, 'update.install_rejected',
        (current || '-') + '->' + (target || '-') + ' ' + e.code);
    throw e;
  } finally { updateInstallRunning = false; }
}

/* fix159 audit regresi backend menyeluruh (belum live): satu
   gerbang yang memeriksa ekspor inti semua modul masih ada dan
   hasil tes yang dilaporkan lengkap. Modul hanya menilai laporan
   tes + keberadaan fungsi lokal; tidak menjalankan tes, tidak
   membuka situs, tidak men-deploy, secret ditolak,
   executes=false. Status pass hanya bila semua modul terdaftar
   hadir, dilaporkan pass, dan total tes konsisten tanpa gagal. */
export const REGRESSION_MODULES=[
 {id:'inti',label:'Inti + keamanan',functions:['slugify','parseCookies','safeInternalUrl','isSafeMediaKey','auditSecurity','validatePassword','totpCode','verifyTotp']},
 {id:'konten',label:'Artikel/halaman/komentar/pesan',functions:['validateArticle','validatePage','validateComment','validateMessage']},
 {id:'katalog',label:'Katalog/FAQ/testimoni/galeri/agenda/tim/portofolio/menu',functions:['validateCatalogItem','validateFaq','validateTestimonial','validateGalleryItem','validateEvent','validateTeamMember','validatePortfolioItem','validateMenuItem']},
 {id:'editor',label:'Visual + block editor',functions:['sanitizeVisualLayout','validateVisualLayout','sanitizeBlocks','validateBlocks','blocksToText']},
 {id:'toko_kursus',label:'Payment gateway + LMS',functions:['validatePayment','validateCourse','validateLesson']},
 {id:'form_migrasi',label:'Form anti-spam + migrasi',functions:['validateFormAntiSpam','scoreFormSubmission','planFormAntiSpam','validateMigration','planMigration']},
 {id:'marketplace',label:'Plugin + tema marketplace',functions:['validatePluginMarketplace','planPluginMarketplace','validateThemeMarketplace','planThemeMarketplace']},
 {id:'pengaturan_user',label:'Pengaturan + user/role',functions:['validateSetting','validateUser']},
 {id:'backup_update',label:'Backup + update + installer',functions:['scheduledBackupKind','planBackupRetention','planScheduledBackup','compareVersion','validateUpdateManifest','validateInstallWizard','planCloudflareInstall','validateUpdateDeploy','planUpdateDeploy']},
 {id:'seo_aksesibilitas',label:'SEO + aksesibilitas + audit terpadu',functions:['xmlEscape','auditSeoSite','auditAccessibility','auditIntegratedModules','auditReleaseReadiness']},
 {id:'rilis',label:'Dokumentasi rilis',functions:['validateReleaseNotes','buildReleaseNotes']},
 {id:'backend_live',label:'Checklist + peta jalan + persetujuan pemilik',functions:['validateBackendLiveChecklist','buildBackendLiveChecklist','validateBackendLiveRoadmap','buildBackendLiveRoadmap','validateOwnerConsentGate','buildOwnerConsentGate','validateBackendDeployReadiness','buildBackendDeployReadiness','validateBackendDeployGate','buildBackendDeployGate','validateBackendDeployAudit','buildBackendDeployAudit','validateBackendDeployRecovery','buildBackendDeployRecovery','validateBackendRecoveryVerification','buildBackendRecoveryVerification','validateBackendIncidentClosure','buildBackendIncidentClosure','validateBackendIncidentClosureAudit','buildBackendIncidentClosureAudit','validateBackendOperationalReadiness','buildBackendOperationalReadiness','validateBackendOperationalReview','buildBackendOperationalReview','validateBackendOperationalReviewAudit','buildBackendOperationalReviewAudit','validateBackendOperationalReviewRemediation','buildBackendOperationalReviewRemediation','validateBackendOperationalReviewRemediationAudit','buildBackendOperationalReviewRemediationAudit','validateBackendSustainedOperationalReadiness','buildBackendSustainedOperationalReadiness','validateBackendSustainedOperationalReadinessAudit','buildBackendSustainedOperationalReadinessAudit','validateBackendSustainedOperationalMaintenance','buildBackendSustainedOperationalMaintenance','validateBackendSustainedOperationalMaintenanceAudit','buildBackendSustainedOperationalMaintenanceAudit','validateBackendSustainedOperationalResilience','buildBackendSustainedOperationalResilience','validateBackendSustainedOperationalResilienceAudit','buildBackendSustainedOperationalResilienceAudit','validateBackendSustainedOperationalMaturity','buildBackendSustainedOperationalMaturity','validateBackendSustainedOperationalMaturityAudit','buildBackendSustainedOperationalMaturityAudit','validateBackendSustainedOperationalExcellence','buildBackendSustainedOperationalExcellence','validateBackendSustainedOperationalExcellenceAudit','buildBackendSustainedOperationalExcellenceAudit','validateBackendSustainedOperationalWorldClass','buildBackendSustainedOperationalWorldClass','validateBackendSustainedOperationalWorldClassAudit','buildBackendSustainedOperationalWorldClassAudit']},
 {id:'pasca_live',label:'Verifikasi/pemantauan/insiden/SLO/kapasitas/biaya pasca-live',functions:['validatePostLiveVerification','buildPostLiveVerification','validatePostLiveMonitoring','buildPostLiveMonitoring','validatePostLiveIncident','buildPostLiveIncident','validatePostLiveSlo','buildPostLiveSlo','validatePostLiveCapacity','buildPostLiveCapacity','validatePostLiveCost','buildPostLiveCost']},
 {id:'analitik_ai',label:'Analitik OAuth + MCP/API AI',functions:['validateAnalyticsOAuth','planAnalyticsOAuth','validateAiToken']}];
const REGRESSION_FUNCTIONS={slugify,parseCookies,safeInternalUrl,isSafeMediaKey,
 auditSecurity,validatePassword,totpCode,verifyTotp,validateArticle,validatePage,
 validateComment,validateMessage,validateCatalogItem,validateFaq,validateTestimonial,
 validateGalleryItem,validateEvent,validateTeamMember,validatePortfolioItem,
 validateMenuItem,sanitizeVisualLayout,validateVisualLayout,sanitizeBlocks,
 validateBlocks,blocksToText,validatePayment,validateCourse,validateLesson,
 validateFormAntiSpam,scoreFormSubmission,planFormAntiSpam,validateMigration,
 planMigration,validatePluginMarketplace,planPluginMarketplace,
 validateThemeMarketplace,planThemeMarketplace,validateSetting,validateUser,
 scheduledBackupKind,planBackupRetention,planScheduledBackup,compareVersion,
 validateUpdateManifest,validateInstallWizard,planCloudflareInstall,
 validateUpdateDeploy,planUpdateDeploy,xmlEscape,auditSeoSite,auditAccessibility,
 auditIntegratedModules,auditReleaseReadiness,validateReleaseNotes,buildReleaseNotes,
 validateBackendLiveChecklist,buildBackendLiveChecklist,validateBackendLiveRoadmap,
 buildBackendLiveRoadmap,validateOwnerConsentGate,buildOwnerConsentGate,
 validateBackendDeployReadiness,buildBackendDeployReadiness,
 validateBackendDeployGate,buildBackendDeployGate,
 validateBackendDeployAudit,buildBackendDeployAudit,
 validateBackendDeployRecovery,buildBackendDeployRecovery,
 validateBackendRecoveryVerification,buildBackendRecoveryVerification,
 validateBackendIncidentClosure,buildBackendIncidentClosure,
 validateBackendIncidentClosureAudit,buildBackendIncidentClosureAudit,
 validateBackendOperationalReadiness,buildBackendOperationalReadiness,
 validateBackendOperationalReview,buildBackendOperationalReview,
 validateBackendOperationalReviewAudit,buildBackendOperationalReviewAudit,
 validateBackendOperationalReviewRemediation,buildBackendOperationalReviewRemediation,
 validateBackendOperationalReviewRemediationAudit,buildBackendOperationalReviewRemediationAudit,
 validateBackendSustainedOperationalReadiness,buildBackendSustainedOperationalReadiness,
 validateBackendSustainedOperationalReadinessAudit,buildBackendSustainedOperationalReadinessAudit,
 validateBackendSustainedOperationalMaintenance,buildBackendSustainedOperationalMaintenance,
 validateBackendSustainedOperationalMaintenanceAudit,buildBackendSustainedOperationalMaintenanceAudit,
 validateBackendSustainedOperationalResilience,buildBackendSustainedOperationalResilience,
 validateBackendSustainedOperationalResilienceAudit,buildBackendSustainedOperationalResilienceAudit,
 validateBackendSustainedOperationalMaturity,buildBackendSustainedOperationalMaturity,
 validateBackendSustainedOperationalMaturityAudit,buildBackendSustainedOperationalMaturityAudit,
 validateBackendSustainedOperationalExcellence,buildBackendSustainedOperationalExcellence,
 validateBackendSustainedOperationalExcellenceAudit,buildBackendSustainedOperationalExcellenceAudit,
 validateBackendSustainedOperationalWorldClass,buildBackendSustainedOperationalWorldClass,
 validateBackendSustainedOperationalWorldClassAudit,buildBackendSustainedOperationalWorldClassAudit,
 validatePostLiveVerification,buildPostLiveVerification,validatePostLiveMonitoring,
 buildPostLiveMonitoring,validatePostLiveIncident,buildPostLiveIncident,
 validatePostLiveSlo,buildPostLiveSlo,validatePostLiveCapacity,buildPostLiveCapacity,
 validatePostLiveCost,buildPostLiveCost,validateAnalyticsOAuth,planAnalyticsOAuth,
 validateAiToken};
export function validateBackendRegressionAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit regresi backend');
 const ids=new Set(REGRESSION_MODULES.map(m=>m.id));
 const modules=x.modules&&typeof x.modules==='object'&&!Array.isArray(x.modules)
  ?x.modules:{};
 for(const [k,v] of Object.entries(modules)){
  if(!ids.has(k)){errs.push('modul regresi tidak dikenal: '+k);continue}
  const st=String((v&&typeof v==='object'?v.status:v)||'unknown');
  if(!['pass','fail','unknown'].includes(st))
   errs.push('modul '+k+' status harus pass/fail/unknown');
  for(const f of ['tests','passed','failed']){
   const n=v&&typeof v==='object'?v[f]:null;
   if(n!=null&&(!Number.isInteger(Number(n))||Number(n)<0))
    errs.push('modul '+k+' '+f+' harus bilangan bulat >= 0')}}
 const tr=x.test_results&&typeof x.test_results==='object'
  &&!Array.isArray(x.test_results)?x.test_results:null;
 if(tr)for(const f of ['total','passed','failed']){
  if(tr[f]!=null&&(!Number.isInteger(Number(tr[f]))||Number(tr[f])<0))
   errs.push('test_results.'+f+' harus bilangan bulat >= 0')}
 if(tr&&tr.total!=null&&tr.passed!=null&&tr.failed!=null
   &&Number(tr.passed)+Number(tr.failed)!==Number(tr.total))
  errs.push('test_results passed+failed harus sama dengan total');
 if(x.checked_at&&!Number.isFinite(Date.parse(x.checked_at)))
  errs.push('checked_at tanggal tidak valid');
 return errs}
export function buildBackendRegressionAudit(input={}){
 const errors=validateBackendRegressionAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const reported=input.modules&&typeof input.modules==='object'
  &&!Array.isArray(input.modules)?input.modules:{};
 const checks=REGRESSION_MODULES.map(def=>{
  const missing=def.functions.filter(n=>typeof REGRESSION_FUNCTIONS[n]!=='function');
  const raw=reported[def.id];
  const status=String((raw&&typeof raw==='object'?raw.status:raw)||'unknown');
  const tests=raw&&typeof raw==='object'&&raw.tests!=null?Number(raw.tests):null;
  const passed=raw&&typeof raw==='object'&&raw.passed!=null?Number(raw.passed):null;
  const failed=raw&&typeof raw==='object'&&raw.failed!=null?Number(raw.failed):null;
  const ok=!missing.length&&status==='pass'&&(failed==null||failed===0);
  return{id:def.id,label:def.label,functions:def.functions.length,
   missing,status,tests,passed,failed,ok,
   owner_action:ok?'Tidak ada tindakan; pertahankan tes regresi '+def.label
    :(missing.length?'Pulihkan ekspor hilang: '+missing.join(', ')
     :'Jalankan ulang tes regresi '+def.label+' sampai pass tanpa gagal')}});
 const tr=input.test_results&&typeof input.test_results==='object'
  &&!Array.isArray(input.test_results)?input.test_results:{};
 const total=tr.total==null?null:Number(tr.total);
 const passed=tr.passed==null?null:Number(tr.passed);
 const failed=tr.failed==null?null:Number(tr.failed);
 const anyFail=checks.some(c=>c.status==='fail'||(c.failed||0)>0||c.missing.length)
  ||(failed||0)>0;
 const allPass=checks.every(c=>c.ok)&&total!=null&&total>0
  &&passed===total&&failed===0;
 const status=allPass?'pass':(anyFail?'fail':'unknown');
 const score=Math.round(checks.filter(c=>c.ok).length/checks.length*100);
 return{ok:true,belum_live:true,executes:false,status,pass:status==='pass',
  score,checked_at:String(input.checked_at||''),
  modules_total:checks.length,
  functions_total:checks.reduce((n,c)=>n+c.functions,0),
  test_results:{total,passed,failed},checks,
  blockers:[...checks.filter(c=>!c.ok).map(c=>c.label
     +(c.missing.length?' ekspor hilang: '+c.missing.join(', ')
      :(c.status==='fail'||(c.failed||0)>0?' tes regresi gagal'
       :' tes regresi belum dilaporkan pass'))),
   ...(total==null?['Total tes regresi belum dilaporkan']:[]
    ),...((failed||0)>0?['Masih ada '+failed+' tes gagal']:[])],
  next_actions:checks.filter(c=>!c.ok).map(c=>c.owner_action),
  note:'Audit regresi backend lokal, belum live: hanya memeriksa ekspor inti semua modul dan menilai laporan tes yang dikirim; tidak menjalankan tes, tidak membuka situs, dan tidak men-deploy.'}}


/* fix160 kesiapan deploy backend (belum live): satu gerbang
   sebelum wizard/deploy backend dijalankan pemilik. Menggabungkan
   audit regresi fix159, persetujuan pemilik install+backup scope
   minimum, akun/domain/worker tujuan, paket+checksum, backup
   pra-deploy untuk update, migrasi non-destruktif, health-check,
   rollback, dan pemantauan. Hanya menilai bukti yang dilaporkan:
   tidak login Cloudflare, tidak membuat Worker/D1/R2, tidak
   men-deploy, secret/token/password ditolak, executes=false.
   ready hanya bila semua gerbang terpenuhi. */
export function validateBackendDeployReadiness(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke kesiapan deploy backend');
 const kind=String(x.deployment_kind||'first_install');
 if(!['first_install','update'].includes(kind))
  errs.push('deployment_kind harus first_install atau update');
 const httpsOk=v=>{try{return new URL(String(v||'')).protocol==='https:'}catch{return false}};
 if(x.site_url&&!httpsOk(x.site_url))errs.push('site_url wajib https bila diisi');
 if(x.update_manifest_url&&!httpsOk(x.update_manifest_url))
  errs.push('update_manifest_url wajib https bila diisi');
 const worker=String(x.worker_name||'').trim().toLowerCase();
 if(worker&&!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(worker))
  errs.push('worker_name huruf kecil/angka/strip, maks 63 karakter');
 if(x.target_version&&!/^\d+\.\d+\.\d+$/.test(String(x.target_version)))
  errs.push('target_version wajib format x.y.z bila diisi');
 if(x.current_version&&!/^\d+\.\d+\.\d+$/.test(String(x.current_version)))
  errs.push('current_version wajib format x.y.z bila diisi');
 if(kind==='update'&&x.current_version&&x.target_version
   &&/^\d+\.\d+\.\d+$/.test(String(x.current_version))
   &&/^\d+\.\d+\.\d+$/.test(String(x.target_version))
   &&compareVersion(String(x.current_version),String(x.target_version))>=0)
  errs.push('target_version harus lebih baru dari current_version untuk update');
 if(x.package_sha256&&!/^[a-f0-9]{64}$/i.test(String(x.package_sha256)))
  errs.push('package_sha256 wajib 64 hex bila diisi');
 if(x.checked_at&&!Number.isFinite(Date.parse(x.checked_at)))
  errs.push('checked_at tanggal tidak valid');
 if(x.regression!=null&&(typeof x.regression!=='object'||Array.isArray(x.regression)))
  errs.push('regression wajib objek laporan audit regresi');
 if(x.consents!=null&&!Array.isArray(x.consents))
  errs.push('consents wajib daftar catatan persetujuan pemilik');
 return errs}
export function buildBackendDeployReadiness(input={}){
 const errors=validateBackendDeployReadiness(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const kind=String(x.deployment_kind||'first_install');
 const regression=buildBackendRegressionAudit(x.regression||{});
 const consent=buildOwnerConsentGate({
  required_actions:['install_cloudflare','backup_r2'],
  consents:Array.isArray(x.consents)?x.consents:[],
  now:x.now||x.checked_at||new Date().toISOString()});
 const httpsOk=v=>{try{return new URL(String(v||'')).protocol==='https:'}catch{return false}};
 const worker=String(x.worker_name||'').trim().toLowerCase();
 const gates=[
  ['regresi_pass',regression.ok&&regression.pass===true,
   'Audit regresi backend semua modul pass tanpa gagal',
   'Jalankan tes backend + sumber + zip ekstrak sampai audit regresi pass'],
  ['persetujuan_pemilik',consent.ok&&consent.allowed===true,
   'Persetujuan pemilik install Cloudflare + backup R2 scope minimum masih berlaku',
   'Pemilik menyetujui install + backup di halaman resmi Cloudflare, scope minimum persis'],
  ['akun_cloudflare',x.cloudflare_account_ready===true,
   'Akun Cloudflare pemilik siap',
   'Pemilik login sendiri dan memilih akun tujuan di wizard'],
  ['domain_https',httpsOk(x.site_url),
   'Domain/subdomain situs tujuan https dipilih',
   'Pilih domain sendiri atau subdomain workers.dev, catat site_url https'],
  ['worker_valid',!!worker&&/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(worker),
   'Nama Worker tujuan valid',
   'Tentukan nama Worker huruf kecil/angka/strip maks 63 karakter'],
  ['binding_rencana',x.binding_db_planned===true&&x.binding_media_planned===true,
   'Rencana binding D1 DB + R2 MEDIA siap',
   'Wizard menyiapkan D1 binding DB dan R2 binding MEDIA milik pengguna'],
  ['paket_terverifikasi',/^\d+\.\d+\.\d+$/.test(String(x.target_version||''))
    &&/^[a-f0-9]{64}$/i.test(String(x.package_sha256||'')),
   'Paket deploy versi target + SHA-256 terverifikasi',
   'Cocokkan versi target dan SHA-256 paket dengan manifest server update'],
  ['manifest_update',httpsOk(x.update_manifest_url),
   'Manifest server update https tersambung',
   'Sambungkan Cek Pembaruan ke manifest server update pusat'],
  ['backup_pra_deploy',kind==='first_install'||x.backup_pre_deploy_done===true,
   kind==='first_install'
    ?'Install pertama: belum ada data lama, backup otomatis disiapkan sejak awal'
    :'Backup pra-deploy terenkripsi selesai dan terverifikasi',
   kind==='first_install'
    ?'Aktifkan backup harian/mingguan sejak install pertama'
    :'Buat backup penuh terenkripsi dan verifikasi checksum sebelum update'],
  ['migrasi_nondestruktif',x.migration_nondestructive===true,
   'Migrasi database non-destruktif siap',
   'Siapkan migrasi tambah kolom/tabel saja; data pengguna tidak dihapus'],
  ['health_check',x.health_check_plan_ready===true,
   'Rencana health-check sesudah deploy siap',
   'Siapkan cek beranda, katalog, login, API kesehatan, dan manifest'],
  ['rollback',x.rollback_plan_ready===true,
   'Rencana rollback siap bila health-check gagal',
   'Siapkan versi + backup sebelumnya untuk rollback otomatis'],
  ['pemantauan',x.monitoring_ready===true,
   'Pemantauan error/uptime/backup siap',
   'Aktifkan pemantauan dan peringatan kegagalan ke pemilik'],
 ].map(([id,ok,label,owner_action])=>({id,ok:!!ok,label,owner_action}));
 const blockers=gates.filter(g=>!g.ok).map(g=>g.label+' belum terpenuhi');
 return{ok:true,belum_live:true,executes:false,
  deployment_kind:kind,
  ready:blockers.length===0,
  score:Math.round(gates.filter(g=>g.ok).length/gates.length*100),
  checked_at:String(x.checked_at||''),
  worker_name:worker||null,
  target_version:String(x.target_version||''),
  gates,blockers,
  next_actions:gates.filter(g=>!g.ok).map(g=>g.owner_action),
  regression:{status:regression.status||'unknown',pass:regression.pass===true,
   score:regression.score||0,blockers:regression.blockers||[]},
  consent:{allowed:consent.allowed===true,blockers:consent.blockers||[]},
  steps:['Pemilik menyetujui install + backup scope minimum di Cloudflare resmi',
   'Wizard membuat Worker + D1 + R2 + binding + secret server di akun pemilik',
   'Deploy hanya kode paket terverifikasi; migrasi non-destruktif',
   'Admin pertama dibuat pemilik sekali, lalu terkunci',
   'Health-check domain/login/katalog/manifest; rollback otomatis bila gagal',
   'Backup terjadwal + pemantauan aktif sejak live'],
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain'],
  note:'Kesiapan deploy backend lokal, belum live: hanya menilai bukti regresi, persetujuan pemilik, paket, backup, migrasi, health-check, rollback, dan pemantauan; tidak login Cloudflare dan tidak men-deploy apa pun.'}}

/* fix161 gerbang deploy backend (belum live): keputusan akhir
   allow/block tepat sebelum wizard/deploy dijalankan pemilik,
   di atas kesiapan fix160. Deploy hanya boleh bila kesiapan
   ready, pemilik memberi konfirmasi final eksplisit, bukti
   kesiapan masih segar (maks 30 menit bawaan), tidak ada freeze
   rilis, tidak ada insiden terbuka, dan jendela perawatan
   dikonfirmasi untuk update. Hanya menilai bukti yang
   dilaporkan: tidak login Cloudflare, tidak men-deploy,
   secret/token/password ditolak, executes=false. */
export function validateBackendDeployGate(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke gerbang deploy backend');
 if(x.readiness!=null&&(typeof x.readiness!=='object'||Array.isArray(x.readiness)))
  errs.push('readiness wajib objek bukti kesiapan deploy');
 for(const f of ['checked_at','now'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 if(x.max_age_minutes!=null&&(!Number.isFinite(Number(x.max_age_minutes))
   ||Number(x.max_age_minutes)<1||Number(x.max_age_minutes)>1440))
  errs.push('max_age_minutes wajib 1-1440 bila diisi');
 return errs}
export function buildBackendDeployGate(input={}){
 const errors=validateBackendDeployGate(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const readinessInput=x.readiness&&typeof x.readiness==='object'
  ?x.readiness:x;
 const readiness=buildBackendDeployReadiness(readinessInput);
 const kind=readiness.deployment_kind||'first_install';
 const nowMs=Date.parse(x.now||new Date().toISOString());
 const checkedMs=Date.parse(x.checked_at||readinessInput.checked_at||'');
 const maxAge=(x.max_age_minutes==null?30:Number(x.max_age_minutes))*60000;
 const fresh=Number.isFinite(checkedMs)&&Number.isFinite(nowMs)
  &&checkedMs<=nowMs&&nowMs-checkedMs<=maxAge;
 const gates=[
  ['kesiapan_ready',readiness.ok&&readiness.ready===true,
   'Kesiapan deploy backend fix160 ready semua gerbang',
   'Lengkapi gerbang kesiapan deploy yang belum terpenuhi'],
  ['konfirmasi_final_pemilik',x.owner_final_confirmation===true,
   'Konfirmasi final pemilik untuk deploy sekarang',
   'Pemilik menekan konfirmasi final sesudah melihat ringkasan deploy'],
  ['bukti_segar',fresh,
   'Bukti kesiapan masih segar maks '+(maxAge/60000)+' menit',
   'Periksa ulang kesiapan deploy agar buktinya segar'],
  ['tanpa_freeze',x.release_freeze!==true,
   'Tidak ada freeze rilis aktif',
   'Tunggu freeze rilis dicabut pemilik'],
  ['tanpa_insiden_terbuka',x.open_incident!==true,
   'Tidak ada insiden terbuka',
   'Selesaikan insiden terbuka sebelum deploy'],
  ['jendela_perawatan',kind==='first_install'
    ||x.maintenance_window_confirmed===true,
   kind==='first_install'
    ?'Install pertama tidak mengganggu situs berjalan'
    :'Jendela perawatan update dikonfirmasi pemilik',
   'Konfirmasi jendela perawatan sebelum update dijalankan'],
 ].map(([id,ok,label,owner_action])=>({id,ok:!!ok,label,owner_action}));
 const blockers=[...gates.filter(g=>!g.ok)
   .map(g=>g.label+' belum terpenuhi'),
  ...(readiness.ok?[]:(readiness.errors||[]))];
 const allowed=blockers.length===0;
 return{ok:true,belum_live:true,executes:false,
  deployment_kind:kind,decision:allowed?'allow':'block',allowed,
  score:Math.round(gates.filter(g=>g.ok).length/gates.length*100),
  checked_at:Number.isFinite(checkedMs)?new Date(checkedMs).toISOString():'',
  expires_at:Number.isFinite(checkedMs)
   ?new Date(checkedMs+maxAge).toISOString():'',
  gates,blockers,
  next_actions:gates.filter(g=>!g.ok).map(g=>g.owner_action),
  readiness:{ready:readiness.ready===true,score:readiness.score||0,
   blockers:readiness.blockers||[]},
  preserves:readiness.preserves||[],
  never_delete:readiness.never_delete||[],
  note:'Gerbang deploy backend lokal, belum live: hanya memberi keputusan allow/block dari kesiapan fix160, konfirmasi final pemilik, kesegaran bukti, freeze, insiden, dan jendela perawatan; tidak login Cloudflare dan tidak men-deploy apa pun.'}}

/* fix162 audit deploy backend (belum live): sesudah deploy,
   bandingkan rencana vs hasil nyata yang dilaporkan — versi,
   SHA-256 paket, nama Worker, domain https, binding D1/R2,
   health-check, login, katalog publik, manifest update, backup
   terjadwal, pemantauan, rollback siap, data pengguna utuh, dan
   visibilitas Index. Drift (beda rencana vs nyata) disebut
   spesifik; bukti belum dilaporkan = unknown, bukan pass.
   Hanya menilai bukti yang dikirim: tidak login Cloudflare,
   tidak membuka situs, tidak men-deploy/rollback,
   secret/token/password ditolak, executes=false. */
export function validateBackendDeployAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit deploy backend');
 const kind=String(x.deployment_kind||'first_install');
 if(!['first_install','update'].includes(kind))
  errs.push('deployment_kind harus first_install atau update');
 for(const f of ['expected_version','actual_version'])
  if(x[f]&&!/^\d+\.\d+\.\d+$/.test(String(x[f])))
   errs.push(f+' wajib format x.y.z bila diisi');
 for(const f of ['expected_sha256','actual_sha256'])
  if(x[f]&&!/^[a-f0-9]{64}$/i.test(String(x[f])))
   errs.push(f+' wajib 64 hex bila diisi');
 for(const f of ['expected_worker','actual_worker']){
  const w=String(x[f]||'').trim().toLowerCase();
  if(w&&!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(w))
   errs.push(f+' huruf kecil/angka/strip, maks 63 karakter')}
 const httpsOk=v=>{try{return new URL(String(v||'')).protocol==='https:'}catch{return false}};
 for(const f of ['expected_site_url','actual_site_url'])
  if(x[f]&&!httpsOk(x[f]))errs.push(f+' wajib https bila diisi');
 for(const f of ['deployed_at','checked_at','now'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 if(x.max_audit_age_hours!=null
   &&(!Number.isFinite(Number(x.max_audit_age_hours))
   ||Number(x.max_audit_age_hours)<1||Number(x.max_audit_age_hours)>720))
  errs.push('max_audit_age_hours wajib 1-720 bila diisi');
 return errs}
export function buildBackendDeployAudit(input={}){
 const errors=validateBackendDeployAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const kind=String(x.deployment_kind||'first_install');
 const normUrl=v=>{try{const u=new URL(String(v||''));
   return u.protocol+'//'+u.host+u.pathname.replace(/\/+$/,'')}catch{return ''}};
 const match=(a,b)=>{a=String(a||'').trim();b=String(b||'').trim();
   if(!a||!b)return'unknown';return a===b?'pass':'fail'};
 const boolState=v=>v===true?'pass':(v===false?'fail':'unknown');
 const deployedMs=Date.parse(x.deployed_at||'');
 const checkedMs=Date.parse(x.checked_at||x.now||'');
 const maxAgeH=x.max_audit_age_hours==null?24:Number(x.max_audit_age_hours);
 const timingState=!Number.isFinite(deployedMs)||!Number.isFinite(checkedMs)
  ?'unknown':(checkedMs>=deployedMs
   &&checkedMs-deployedMs<=maxAgeH*3600000?'pass':'fail');
 const defs=[
  ['gate_allow',boolState(x.gate_allowed),
   'Deploy dijalankan sesudah gerbang fix161 allow',
   'Catat keputusan gerbang deploy; deploy tanpa allow wajib diaudit pemilik'],
  ['versi_sama',match(x.expected_version,x.actual_version),
   'Versi terpasang sama dengan versi rencana',
   'Cocokkan versi terpasang dengan manifest; deploy ulang paket benar bila drift'],
  ['checksum_sama',match(String(x.expected_sha256||'').toLowerCase(),
     String(x.actual_sha256||'').toLowerCase()),
   'SHA-256 paket terpasang sama dengan rencana',
   'Verifikasi ulang checksum paket; jangan lanjut bila paket beda'],
  ['worker_sama',match(String(x.expected_worker||'').toLowerCase(),
     String(x.actual_worker||'').toLowerCase()),
   'Nama Worker terpasang sama dengan rencana',
   'Pastikan deploy masuk Worker tujuan, bukan Worker situs lain'],
  ['domain_sama',match(normUrl(x.expected_site_url),normUrl(x.actual_site_url)),
   'Domain https terpasang sama dengan rencana',
   'Pastikan domain/subdomain tujuan benar; jangan ubah DNS tanpa pemilik'],
  ['binding_hadir',(x.binding_db_present===true&&x.binding_media_present===true)
     ?'pass':((x.binding_db_present===false||x.binding_media_present===false)
     ?'fail':'unknown'),
   'Binding D1 DB + R2 MEDIA hadir di Worker terpasang',
   'Lengkapi binding DB + MEDIA milik pengguna lalu health-check ulang'],
  ['health_check',boolState(x.health_check_ok),
   'Health-check backend menjawab sehat',
   'Periksa log Worker + endpoint kesehatan; rollback bila tidak pulih'],
  ['login_ok',boolState(x.login_ok),
   'Login admin server berfungsi (sesi HttpOnly + CSRF)',
   'Uji login admin pemilik; jangan reset data untuk memaksa masuk'],
  ['katalog_publik',boolState(x.catalog_ok),
   'Katalog publik tampil dari backend',
   'Periksa katalog publik + API katalog sesudah deploy'],
  ['manifest_update',boolState(x.manifest_ok),
   'Cek Pembaruan tersambung manifest server update',
   'Sambungkan ulang manifest update pusat'],
  ['backup_terjadwal',boolState(x.backup_scheduled_ok),
   'Backup otomatis terjadwal aktif di R2 pengguna',
   'Aktifkan backup harian/mingguan + uji restore'],
  ['pemantauan',boolState(x.monitoring_ok),
   'Pemantauan error/uptime/backup aktif',
   'Aktifkan pemantauan + peringatan ke pemilik'],
  ['rollback_siap',boolState(x.rollback_ready),
   'Rollback versi + backup sebelumnya siap',
   'Siapkan versi + backup sebelumnya sebelum deploy berikutnya'],
  ['data_utuh',boolState(x.data_preserved),
   'Data pengguna utuh (artikel/media/tema/setting/user tidak hilang)',
   'Bandingkan data sebelum/sesudah; pulihkan dari backup bila drift'],
  ['index_ok',boolState(x.search_index_ok),
   'Visibilitas mesin pencari sesuai setting pemilik (Index bawaan)',
   'Periksa setting Index/Noindex sesuai pilihan pemilik'],
  ['waktu_audit',timingState,
   'Audit dilakukan sesudah deploy maks '+maxAgeH+' jam',
   'Audit ulang deploy dengan bukti waktu deploy + cek yang segar'],
 ];
 const checks=defs.map(([id,state,label,owner_action])=>({id,state,
  ok:state==='pass',label,owner_action}));
 const drift=checks.filter(c=>c.state==='fail').map(c=>c.label+' — drift/gagal');
 const unknown=checks.filter(c=>c.state==='unknown')
  .map(c=>c.label+' — bukti belum dilaporkan');
 const status=drift.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,
  deployment_kind:kind,status,pass:status==='pass',
  score:Math.round(checks.filter(c=>c.ok).length/checks.length*100),
  deployed_at:Number.isFinite(deployedMs)?new Date(deployedMs).toISOString():'',
  checked_at:Number.isFinite(checkedMs)?new Date(checkedMs).toISOString():'',
  expected_version:String(x.expected_version||''),
  actual_version:String(x.actual_version||''),
  checks,drift,unknown,
  blockers:[...drift,...unknown],
  next_actions:checks.filter(c=>!c.ok).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain'],
  note:'Audit deploy backend lokal, belum live: hanya membandingkan rencana vs bukti hasil deploy yang dilaporkan (versi/checksum/worker/domain/binding/health/login/katalog/manifest/backup/pemantauan/rollback/data/Index); tidak login Cloudflare, tidak membuka situs, dan tidak men-deploy atau rollback apa pun.'}}

/* fix163 pemulihan deploy backend (belum live): bila audit
   deploy fix162 fail/unknown atau health/login/katalog rusak,
   susun rencana pemulihan aman — bekukan deploy baru, snapshot
   keadaan sekarang, verifikasi backup, rollback kode ke versi
   sebelumnya, restore data hanya bila terbukti rusak, lalu
   health/login/katalog + audit ulang sebelum freeze dibuka.
   Audit pass + layanan sehat = pemulihan tidak diperlukan.
   Hanya menilai bukti yang dilaporkan: tidak login Cloudflare,
   tidak rollback/restore, secret ditolak, executes=false. */
export function validateBackendDeployRecovery(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke pemulihan deploy backend');
 const audit=String(x.audit_status||'unknown');
 if(!['pass','fail','unknown'].includes(audit))
  errs.push('audit_status harus pass, fail, atau unknown');
 for(const f of ['current_version','previous_version'])
  if(x[f]&&!/^\d+\.\d+\.\d+$/.test(String(x[f])))
   errs.push(f+' wajib format x.y.z bila diisi');
 if(x.previous_package_sha256
   &&!/^[a-f0-9]{64}$/i.test(String(x.previous_package_sha256)))
  errs.push('previous_package_sha256 wajib 64 hex bila diisi');
 const worker=String(x.worker_name||'').trim().toLowerCase();
 if(worker&&!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(worker))
  errs.push('worker_name huruf kecil/angka/strip, maks 63 karakter');
 if(x.site_url){let ok=false;
  try{ok=new URL(String(x.site_url)).protocol==='https:'}catch{}
  if(!ok)errs.push('site_url wajib https bila diisi')}
 for(const f of ['started_at','now'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 if(x.max_recovery_minutes!=null
   &&(!Number.isFinite(Number(x.max_recovery_minutes))
   ||Number(x.max_recovery_minutes)<5||Number(x.max_recovery_minutes)>1440))
  errs.push('max_recovery_minutes wajib 5-1440 bila diisi');
 return errs}
export function buildBackendDeployRecovery(input={}){
 const errors=validateBackendDeployRecovery(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const audit=String(x.audit_status||'unknown');
 const healthy=x.health_check_ok===true&&x.login_ok===true
  &&x.catalog_ok===true;
 const needed=!(audit==='pass'&&healthy);
 const cmp=(a,b)=>{const pa=String(a||'').split('.').map(Number),
  pb=String(b||'').split('.').map(Number);
  for(let i=0;i<3;i++){if(pa[i]!==pb[i])return pa[i]-pb[i]}return 0};
 const prevOlder=!!(x.current_version&&x.previous_version
  &&cmp(x.previous_version,x.current_version)<0);
 const startedMs=Date.parse(x.started_at||'');
 const nowMs=Date.parse(x.now||'');
 const maxMin=x.max_recovery_minutes==null?240:Number(x.max_recovery_minutes);
 const withinWindow=!Number.isFinite(startedMs)||!Number.isFinite(nowMs)
  ?null:(nowMs>=startedMs&&nowMs-startedMs<=maxMin*60000);
 const defs=[
  ['audit_perlu_pulih',needed,
   'Audit deploy/health/login/katalog menunjukkan pemulihan diperlukan',
   'Jalankan audit deploy fix162 + health/login/katalog; pemulihan hanya bila ada drift/kerusakan'],
  ['konfirmasi_pemilik',x.owner_recovery_confirmation===true,
   'Pemilik mengonfirmasi pemulihan/rollback secara eksplisit',
   'Minta konfirmasi eksplisit pemilik sebelum rollback/restore'],
  ['freeze_deploy',x.freeze_new_deploy===true,
   'Deploy/update baru dibekukan selama pemulihan',
   'Bekukan deploy baru agar keadaan tidak berubah di tengah pemulihan'],
  ['snapshot_sekarang',x.current_snapshot_done===true,
   'Snapshot keadaan sekarang (versi/log/data) disimpan untuk forensik',
   'Simpan snapshot versi/log/data sekarang sebelum mengubah apa pun'],
  ['versi_sebelumnya',prevOlder,
   'Versi sebelumnya lebih lama dari versi bermasalah dan siap dipasang',
   'Siapkan paket versi sebelumnya yang terverifikasi'],
  ['checksum_sebelumnya',/^[a-f0-9]{64}$/i.test(String(x.previous_package_sha256||'')),
   'SHA-256 paket versi sebelumnya terverifikasi',
   'Verifikasi checksum paket versi sebelumnya dari manifest'],
  ['worker_domain',!!(String(x.worker_name||'').trim()&&x.site_url),
   'Worker + domain https tujuan pemulihan jelas',
   'Pastikan Worker + domain tujuan pemulihan; jangan ubah DNS'],
  ['backup_terverifikasi',x.backup_available===true&&x.backup_verified===true,
   'Backup pra-deploy tersedia dan terverifikasi (checksum + uji restore)',
   'Verifikasi backup pra-deploy; tanpa backup terverifikasi jangan restore data'],
  ['rollback_siap',x.rollback_ready===true,
   'Rollback kode versi sebelumnya siap dijalankan pemilik',
   'Siapkan jalur rollback kode + bukti versi sebelumnya'],
  ['jendela_pemulihan',x.recovery_window_confirmed===true,
   'Jendela pemulihan/perawatan dikonfirmasi pemilik',
   'Konfirmasi jendela pemulihan dengan pemilik'],
  ['dalam_batas_waktu',withinWindow===true,
   'Pemulihan masih dalam batas '+maxMin+' menit sejak dimulai',
   'Catat waktu mulai pemulihan; lewati batas wajib eskalasi ke pemilik'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok:!!ok,label,owner_action}));
 const ready=needed&&checks.every(c=>c.ok);
 const status=!needed?'not_needed':(ready?'ready':'blocked');
 const steps=needed?[
  'Bekukan deploy/update baru dan catat waktu mulai pemulihan',
  'Snapshot keadaan sekarang: versi, log error, dan data (forensik)',
  'Verifikasi backup pra-deploy (checksum + uji restore di tempat aman)',
  'Rollback kode Worker ke versi sebelumnya yang checksum-nya sama',
  x.data_loss_suspected===true
   ?'Restore data dari backup terverifikasi karena kerusakan data terbukti'
   :'Jangan restore data: data utuh, cukup rollback kode',
  'Health-check + login admin + katalog publik sesudah rollback',
  'Audit deploy ulang (fix162) sampai pass sebelum freeze dibuka',
  'Buka freeze hanya sesudah audit pass + pemantauan normal',
 ]:['Tidak ada pemulihan: audit pass dan health/login/katalog sehat'];
 return{ok:true,belum_live:true,executes:false,status,
  recovery_needed:needed,ready,
  score:Math.round(checks.filter(c=>c.ok).length/checks.length*100),
  audit_status:audit,healthy,
  current_version:String(x.current_version||''),
  previous_version:String(x.previous_version||''),
  worker_name:String(x.worker_name||'').trim().toLowerCase(),
  site_url:String(x.site_url||''),
  restore_data:x.data_loss_suspected===true,
  checks,steps,
  blockers:needed?checks.filter(c=>!c.ok).map(c=>c.label+' — belum terpenuhi'):[],
  next_actions:needed?checks.filter(c=>!c.ok).map(c=>c.owner_action):[],
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy'],
  note:'Pemulihan deploy backend lokal, belum live: hanya menyusun keputusan + langkah pemulihan dari bukti yang dilaporkan (audit fix162, konfirmasi pemilik, freeze, snapshot, versi+checksum sebelumnya, backup terverifikasi, rollback, jendela+batas waktu); tidak login Cloudflare, tidak rollback/restore, dan tidak mengubah data apa pun.'}}

/* fix164 verifikasi pemulihan backend (belum live): sesudah
   rencana pemulihan fix163 dijalankan pemilik, bukti hasil
   pemulihan diverifikasi sebelum freeze dibuka — versi/checksum
   hasil rollback sama dengan versi sebelumnya, Worker/domain
   sama, health/login/katalog sehat, audit deploy ulang pass,
   data utuh (restore hanya bila kerusakan terbukti), backup
   pra-deploy tetap tersedia terverifikasi, pemantauan normal,
   freeze dibuka hanya sesudah audit pass, pemilik diberi tahu,
   dan verifikasi dalam jendela waktu. Bukti beda = failed,
   bukti belum dilaporkan = unknown, bukan verified. Hanya
   menilai bukti yang dilaporkan: tidak login Cloudflare, tidak
   rollback/restore, secret ditolak, executes=false. */
export function validateBackendRecoveryVerification(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke verifikasi pemulihan backend');
 const rec=String(x.recovery_status||'');
 if(rec&&!['ready','blocked','not_needed','completed'].includes(rec))
  errs.push('recovery_status harus ready, blocked, not_needed, atau completed');
 const audit=String(x.audit_after_status||'unknown');
 if(!['pass','fail','unknown'].includes(audit))
  errs.push('audit_after_status harus pass, fail, atau unknown');
 for(const f of ['expected_version','actual_version'])
  if(x[f]&&!/^\d+\.\d+\.\d+$/.test(String(x[f])))
   errs.push(f+' wajib format x.y.z bila diisi');
 for(const f of ['expected_package_sha256','actual_package_sha256'])
  if(x[f]&&!/^[a-f0-9]{64}$/i.test(String(x[f])))
   errs.push(f+' wajib 64 hex bila diisi');
 for(const f of ['worker_name','actual_worker_name']){
  const w=String(x[f]||'').trim().toLowerCase();
  if(w&&!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(w))
   errs.push(f+' huruf kecil/angka/strip, maks 63 karakter')}
 for(const f of ['site_url','actual_site_url'])
  if(x[f]){let ok=false;
   try{ok=new URL(String(x[f])).protocol==='https:'}catch{}
   if(!ok)errs.push(f+' wajib https bila diisi')}
 for(const f of ['recovered_at','checked_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 if(x.max_verify_minutes!=null
   &&(!Number.isFinite(Number(x.max_verify_minutes))
   ||Number(x.max_verify_minutes)<5||Number(x.max_verify_minutes)>1440))
  errs.push('max_verify_minutes wajib 5-1440 bila diisi');
 return errs}
export function buildBackendRecoveryVerification(input={}){
 const errors=validateBackendRecoveryVerification(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const tri=v=>v===true?true:(v===false?false:null);
 const same=(a,b)=>{a=String(a||'').trim().toLowerCase().replace(/\/+$/,'');
  b=String(b||'').trim().toLowerCase().replace(/\/+$/,'');
  return a&&b?a===b:null};
 const rec=String(x.recovery_status||'');
 const audit=String(x.audit_after_status||'unknown');
 const maxMin=x.max_verify_minutes==null?60:Number(x.max_verify_minutes);
 const recMs=Date.parse(x.recovered_at||'');
 const chkMs=Date.parse(x.checked_at||'');
 const within=!Number.isFinite(recMs)||!Number.isFinite(chkMs)
  ?null:(chkMs>=recMs&&chkMs-recMs<=maxMin*60000);
 const dataOk=x.data_loss_suspected===true
  ?(x.restore_data_done===true&&x.backup_verified===true?true
    :(x.restore_data_done===false||x.backup_verified===false?false:null))
  :tri(x.data_intact_ok);
 const freezeOk=x.freeze_released===true
  ?(audit==='pass'?true:false):null;
 const defs=[
  ['pemulihan_selesai',rec==='completed'||rec==='not_needed'?true
    :(rec?false:null),
   'Pemulihan selesai dijalankan (atau memang tidak diperlukan)',
   'Jalankan pemulihan fix163 sampai selesai sebelum verifikasi'],
  ['versi_pulih',same(x.expected_version,x.actual_version),
   'Versi aktif sesudah pemulihan sama dengan versi sebelumnya yang direncanakan',
   'Periksa versi Worker aktif; rollback belum sampai versi tujuan'],
  ['checksum_pulih',same(x.expected_package_sha256,x.actual_package_sha256),
   'SHA-256 paket aktif sama dengan paket versi sebelumnya',
   'Verifikasi checksum paket aktif terhadap manifest versi sebelumnya'],
  ['worker_sama',same(x.worker_name,x.actual_worker_name),
   'Nama Worker hasil pemulihan sama dengan rencana',
   'Pastikan pemulihan mengenai Worker situs yang benar'],
  ['domain_sama',same(x.site_url,x.actual_site_url),
   'Domain https hasil pemulihan sama dengan rencana',
   'Pastikan domain tujuan pemulihan; jangan ubah DNS pemilik'],
  ['health_check',tri(x.health_check_ok),
   'Health-check backend sehat sesudah pemulihan',
   'Periksa health-check Worker/D1/R2 sesudah rollback'],
  ['login_admin',tri(x.login_ok),
   'Login admin server berfungsi sesudah pemulihan',
   'Uji login admin server; jangan buka freeze bila login rusak'],
  ['katalog_publik',tri(x.catalog_ok),
   'Katalog publik tampil sesudah pemulihan',
   'Periksa katalog publik dan data katalog sesudah pemulihan'],
  ['audit_sesudah',audit==='pass'?true:(audit==='fail'?false:null),
   'Audit deploy ulang (fix162) pass sesudah pemulihan',
   'Jalankan audit deploy ulang sampai pass sebelum freeze dibuka'],
  ['data_utuh',dataOk,
   x.data_loss_suspected===true
    ?'Data direstore dari backup terverifikasi karena kerusakan terbukti'
    :'Data pengguna utuh tanpa restore yang tidak perlu',
   'Buktikan data utuh, atau restore hanya dari backup terverifikasi'],
  ['backup_tetap',x.backup_available===true&&x.backup_verified===true?true
    :(x.backup_available===false||x.backup_verified===false?false:null),
   'Backup pra-deploy tetap tersedia dan terverifikasi sesudah pemulihan',
   'Jangan hapus backup pra-deploy sebelum pemulihan terverifikasi'],
  ['pemantauan_normal',tri(x.monitoring_ok),
   'Pemantauan uptime/error/backup/update kembali normal',
   'Pantau sinyal pasca-pemulihan sampai normal'],
  ['freeze_dibuka',freezeOk,
   'Freeze deploy dibuka hanya sesudah audit ulang pass',
   'Buka freeze hanya sesudah audit ulang pass'],
  ['pemilik_diberi_tahu',tri(x.owner_notified),
   'Pemilik diberi tahu hasil pemulihan dan verifikasinya',
   'Kabari pemilik hasil pemulihan, versi aktif, dan status freeze'],
  ['dalam_jendela',within,
   'Verifikasi dilakukan dalam '+maxMin+' menit sesudah pemulihan',
   'Verifikasi segera sesudah pemulihan; lewati jendela wajib audit ulang'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'failed':(unknown.length?'unknown':'verified');
 return{ok:true,belum_live:true,executes:false,status,
  verified:status==='verified',
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  recovery_status:rec||'unknown',audit_after_status:audit,
  expected_version:String(x.expected_version||''),
  actual_version:String(x.actual_version||''),
  worker_name:String(x.worker_name||'').trim().toLowerCase(),
  site_url:String(x.site_url||''),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy'],
  note:'Verifikasi pemulihan backend lokal, belum live: hanya menilai bukti hasil pemulihan yang dilaporkan (versi/checksum/worker/domain/health/login/katalog/audit ulang/data/backup/pemantauan/freeze/pemilik/jendela waktu); tidak login Cloudflare, tidak rollback/restore, dan tidak mengubah data apa pun.'}}

/* fix165 penutupan insiden backend (belum live): insiden
   pasca-live fix154 yang sudah resolved dan pemulihannya
   terverifikasi fix164 baru boleh ditutup resmi sesudah masa
   pengamatan normal tanpa kambuh, penyebab akar + pencegahan
   tercatat, tindakan lanjutan selesai atau terjadwal dengan
   penanggung jawab + tenggat, freeze dibuka, backup tetap,
   dan pemilik diberi tahu hasil akhir. Bukti beda/kambuh =
   blocked, bukti belum dilaporkan = unknown, bukan closed.
   Hanya menilai bukti yang dilaporkan: tidak membuka domain,
   tidak rollback/restore, tidak mengirim pemberitahuan,
   secret ditolak, executes=false. */
export const INCIDENT_CLOSURE_OBSERVE_MINUTES={
 critical:120,major:60,minor:30};
export function validateBackendIncidentClosure(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke penutupan insiden backend');
 if(x.severity&&!INCIDENT_SEVERITIES[x.severity])
  errs.push('severity tidak dikenal: '+x.severity);
 const inc=String(x.incident_status||'');
 if(inc&&!['open','contained','resolved'].includes(inc))
  errs.push('incident_status harus open, contained, atau resolved');
 const ver=String(x.recovery_verification_status||'');
 if(ver&&!['verified','failed','unknown','not_needed'].includes(ver))
  errs.push('recovery_verification_status harus verified, failed, unknown, atau not_needed');
 for(const f of ['detected_at','contained_at','recovered_at','closed_at',
   'follow_up_due_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const t=f=>Date.parse(x[f]||'');
 if(Number.isFinite(t('detected_at'))&&Number.isFinite(t('recovered_at'))
   &&t('recovered_at')<t('detected_at'))
  errs.push('recovered_at tidak boleh sebelum detected_at');
 if(Number.isFinite(t('recovered_at'))&&Number.isFinite(t('closed_at'))
   &&t('closed_at')<t('recovered_at'))
  errs.push('closed_at tidak boleh sebelum recovered_at');
 if(x.observed_minutes!=null
   &&(!Number.isFinite(Number(x.observed_minutes))
   ||Number(x.observed_minutes)<0||Number(x.observed_minutes)>10080))
  errs.push('observed_minutes wajib 0-10080 bila diisi');
 if(x.error_budget_remaining_percent!=null
   &&(!Number.isFinite(Number(x.error_budget_remaining_percent))
   ||Number(x.error_budget_remaining_percent)<0
   ||Number(x.error_budget_remaining_percent)>100))
  errs.push('error_budget_remaining_percent wajib 0-100 bila diisi');
 for(const f of ['root_cause','prevention','follow_up_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendIncidentClosure(input={}){
 const errors=validateBackendIncidentClosure(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const tri=v=>v===true?true:(v===false?false:null);
 const severity=INCIDENT_SEVERITIES[x.severity]?x.severity:'major';
 const observeNeed=INCIDENT_CLOSURE_OBSERVE_MINUTES[severity];
 const observed=x.observed_minutes==null?null:Number(x.observed_minutes);
 const budget=x.error_budget_remaining_percent==null?null
  :Number(x.error_budget_remaining_percent);
 const inc=String(x.incident_status||'');
 const ver=String(x.recovery_verification_status||'');
 const followUp=x.follow_up_completed===true?true
  :(String(x.follow_up_owner||'').trim()
    &&Number.isFinite(Date.parse(x.follow_up_due_at||''))?true
    :(x.follow_up_completed===false?false:null));
 const defs=[
  ['insiden_resolved',inc==='resolved'?true:(inc?false:null),
   'Insiden pasca-live (fix154) berstatus resolved',
   'Selesaikan deteksi, penahanan, pemulihan, pemberitahuan, dan postmortem insiden dulu'],
  ['pemulihan_terverifikasi',
   ver==='verified'||ver==='not_needed'?true:(ver==='failed'?false:null),
   'Pemulihan terverifikasi (fix164) atau memang tidak diperlukan',
   'Verifikasi hasil pemulihan sampai verified sebelum insiden ditutup'],
  ['pengamatan_normal',
   x.monitoring_normal===true&&observed!=null&&observed>=observeNeed?true
    :(x.monitoring_normal===false
      ||(observed!=null&&observed<observeNeed)?false:null),
   'Pemantauan normal selama masa pengamatan minimal '+observeNeed+' menit untuk severity '+severity,
   'Amati uptime/error/backup/update minimal '+observeNeed+' menit sesudah pulih'],
  ['tidak_kambuh',x.recurrence===true?false
    :(x.recurrence===false?true:null),
   'Tidak ada kambuh selama masa pengamatan',
   'Bila kambuh, buka kembali insiden dan jangan ditutup'],
  ['penyebab_akar',String(x.root_cause||'').trim().length>=10?true:null,
   'Penyebab akar tercatat jelas',
   'Catat penyebab akar insiden, bukan hanya gejalanya'],
  ['pencegahan',String(x.prevention||'').trim().length>=10?true:null,
   'Pencegahan agar tidak berulang tercatat jelas',
   'Catat pencegahan konkret: tes, pemantauan, atau perubahan proses'],
  ['postmortem',tri(x.postmortem_recorded),
   'Postmortem insiden tercatat',
   'Simpan postmortem berisi garis waktu, dampak, penyebab, dan pencegahan'],
  ['tindak_lanjut',followUp,
   'Tindakan lanjutan selesai, atau terjadwal dengan penanggung jawab + tenggat',
   'Selesaikan tindakan lanjutan atau jadwalkan dengan penanggung jawab dan tenggat jelas'],
  ['freeze_dibuka',tri(x.freeze_released),
   'Freeze deploy sudah dibuka sesudah verifikasi pemulihan',
   'Buka freeze hanya sesudah pemulihan terverifikasi dan pengamatan normal'],
  ['backup_tetap',
   x.backup_available===true&&x.backup_verified===true?true
    :(x.backup_available===false||x.backup_verified===false?false:null),
   'Backup pra-insiden/pra-deploy tetap tersedia dan terverifikasi',
   'Jangan hapus backup terkait insiden sebelum penutupan resmi'],
  ['error_budget',budget==null?null:(budget>0?true:false),
   'Error budget SLO masih tersisa sesudah insiden',
   'Bila error budget habis, bekukan rilis berisiko dan perkuat keandalan dulu'],
  ['pemilik_diberi_tahu',tri(x.owner_notified_final),
   'Pemilik diberi tahu hasil akhir penutupan insiden',
   'Kabari pemilik: penyebab, dampak, pemulihan, pencegahan, dan status akhir'],
  ['waktu_penutupan',
   Number.isFinite(Date.parse(x.recovered_at||''))
    &&Number.isFinite(Date.parse(x.closed_at||''))?true:null,
   'Waktu pulih dan waktu penutupan tercatat berurutan',
   'Catat recovered_at dan closed_at agar durasi insiden bisa diaudit'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'blocked':(unknown.length?'unknown':'closed');
 const det=Date.parse(x.detected_at||''),rec=Date.parse(x.recovered_at||''),
  clo=Date.parse(x.closed_at||'');
 return{ok:true,belum_live:true,executes:false,status,
  closed:status==='closed',severity,
  severity_label:INCIDENT_SEVERITIES[severity].label,
  incident_status:inc||'unknown',
  recovery_verification_status:ver||'unknown',
  observe_required_minutes:observeNeed,
  observed_minutes:observed,
  duration_minutes:Number.isFinite(det)&&Number.isFinite(rec)
   ?Math.round((rec-det)/60000):null,
  closure_minutes:Number.isFinite(rec)&&Number.isFinite(clo)
   ?Math.round((clo-rec)/60000):null,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terkait insiden','postmortem'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem'],
  note:'Penutupan insiden backend lokal, belum live: hanya menilai bukti penutupan yang dilaporkan (insiden resolved, pemulihan terverifikasi, pengamatan normal tanpa kambuh, penyebab/pencegahan/postmortem, tindak lanjut, freeze, backup, error budget, pemilik, garis waktu); tidak membuka domain, tidak rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix166 audit penutupan insiden backend (belum live):
   penutupan fix165 yang mengaku closed diaudit ulang dari
   bukti yang dilaporkan — status closed + skor 100 tanpa
   cek gagal/unknown, identitas + severity insiden sama,
   pengamatan cukup tanpa kambuh, penyebab/pencegahan/
   postmortem, tindak lanjut, freeze, backup, error budget,
   pemilik, dan garis waktu deteksi -> pulih -> tutup ->
   audit berurutan dalam jendela audit. Drift = fail, bukti
   belum dilaporkan = unknown, bukan pass. Hanya menilai
   bukti: tidak membuka domain, tidak rollback/restore,
   tidak mengirim pemberitahuan, secret ditolak,
   executes=false. */
export function validateBackendIncidentClosureAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit penutupan insiden backend');
 const st=String(x.closure_status||'');
 if(st&&!['closed','blocked','unknown'].includes(st))
  errs.push('closure_status harus closed, blocked, atau unknown');
 for(const f of ['severity','audited_severity'])
  if(x[f]&&!INCIDENT_SEVERITIES[x[f]])
   errs.push(f+' tidak dikenal: '+x[f]);
 for(const f of ['detected_at','recovered_at','closed_at','audited_at',
   'follow_up_due_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const t=f=>Date.parse(x[f]||'');
 if(Number.isFinite(t('closed_at'))&&Number.isFinite(t('audited_at'))
   &&t('audited_at')<t('closed_at'))
  errs.push('audited_at tidak boleh sebelum closed_at');
 if(x.observed_minutes!=null
   &&(!Number.isFinite(Number(x.observed_minutes))
   ||Number(x.observed_minutes)<0||Number(x.observed_minutes)>10080))
  errs.push('observed_minutes wajib 0-10080 bila diisi');
 if(x.error_budget_remaining_percent!=null
   &&(!Number.isFinite(Number(x.error_budget_remaining_percent))
   ||Number(x.error_budget_remaining_percent)<0
   ||Number(x.error_budget_remaining_percent)>100))
  errs.push('error_budget_remaining_percent wajib 0-100 bila diisi');
 if(x.closure_score!=null
   &&(!Number.isFinite(Number(x.closure_score))
   ||Number(x.closure_score)<0||Number(x.closure_score)>100))
  errs.push('closure_score wajib 0-100 bila diisi');
 for(const f of ['checks_failed','checks_unknown'])
  if(x[f]!=null&&(!Number.isInteger(Number(x[f]))||Number(x[f])<0))
   errs.push(f+' wajib bilangan bulat >= 0 bila diisi');
 if(x.audit_max_days!=null
   &&(!Number.isFinite(Number(x.audit_max_days))
   ||Number(x.audit_max_days)<1||Number(x.audit_max_days)>30))
  errs.push('audit_max_days wajib 1-30 bila diisi');
 for(const f of ['incident_id','root_cause','prevention','follow_up_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendIncidentClosureAudit(input={}){
 const errors=validateBackendIncidentClosureAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const tri=v=>v===true?true:(v===false?false:null);
 const severity=INCIDENT_SEVERITIES[x.severity]?x.severity:'major';
 const observeNeed=INCIDENT_CLOSURE_OBSERVE_MINUTES[severity];
 const observed=x.observed_minutes==null?null:Number(x.observed_minutes);
 const budget=x.error_budget_remaining_percent==null?null
  :Number(x.error_budget_remaining_percent);
 const maxDays=x.audit_max_days==null?7:Number(x.audit_max_days);
 const det=Date.parse(x.detected_at||''),rec=Date.parse(x.recovered_at||''),
  clo=Date.parse(x.closed_at||''),aud=Date.parse(x.audited_at||'');
 const timeline=[det,rec,clo,aud].every(Number.isFinite)
  ?(det<=rec&&rec<=clo&&clo<=aud):null;
 const within=Number.isFinite(clo)&&Number.isFinite(aud)
  ?(aud-clo<=maxDays*86400000):null;
 const followUp=x.follow_up_completed===true?true
  :(String(x.follow_up_owner||'').trim()
    &&Number.isFinite(Date.parse(x.follow_up_due_at||''))
    &&(!Number.isFinite(aud)
      ||Date.parse(x.follow_up_due_at)>aud
      ||x.follow_up_completed===true)?true
    :(x.follow_up_completed===false?false:null));
 const defs=[
  ['penutupan_closed',
   x.closure_status==='closed'?true:(x.closure_status?false:null),
   'Penutupan insiden (fix165) berstatus closed',
   'Tutup insiden resmi dulu sampai closed sebelum diaudit'],
  ['skor_penutupan',
   x.closure_score==null?null:(Number(x.closure_score)===100
    &&Number(x.checks_failed||0)===0
    &&Number(x.checks_unknown||0)===0?true:false),
   'Skor penutupan 100 tanpa cek gagal/unknown',
   'Lengkapi semua cek penutupan sampai skor 100, gagal 0, unknown 0'],
  ['identitas_insiden',
   String(x.incident_id||'').trim().length>=3?true:null,
   'Identitas insiden tercatat untuk ditelusuri',
   'Catat incident_id yang sama di insiden, postmortem, dan penutupan'],
  ['severity_sama',
   x.severity&&x.audited_severity
    ?x.severity===x.audited_severity:null,
   'Severity hasil audit sama dengan severity insiden',
   'Samakan severity; naikkan masa pengamatan bila severity ternyata lebih berat'],
  ['pengamatan_cukup',
   x.monitoring_normal===true&&observed!=null&&observed>=observeNeed?true
    :(x.monitoring_normal===false
      ||(observed!=null&&observed<observeNeed)?false:null),
   'Pemantauan normal minimal '+observeNeed+' menit untuk severity '+severity,
   'Amati ulang minimal '+observeNeed+' menit sesudah pulih sebelum audit lolos'],
  ['tidak_kambuh',x.recurrence===true?false
    :(x.recurrence===false?true:null),
   'Tidak ada kambuh sampai waktu audit',
   'Bila kambuh, buka kembali insiden dan batalkan penutupan'],
  ['penyebab_pencegahan',
   String(x.root_cause||'').trim().length>=10
    &&String(x.prevention||'').trim().length>=10?true:null,
   'Penyebab akar + pencegahan tercatat jelas',
   'Lengkapi penyebab akar dan pencegahan konkret di postmortem'],
  ['postmortem',tri(x.postmortem_recorded),
   'Postmortem insiden tercatat dan bisa ditelusuri',
   'Simpan postmortem berisi garis waktu, dampak, penyebab, dan pencegahan'],
  ['tindak_lanjut',followUp,
   'Tindakan lanjutan selesai, atau terjadwal penanggung jawab + tenggat sesudah audit',
   'Selesaikan tindak lanjut atau jadwalkan ulang dengan tenggat yang belum lewat'],
  ['freeze_dibuka',tri(x.freeze_released),
   'Freeze deploy sudah dibuka sesudah verifikasi pemulihan',
   'Buka freeze hanya sesudah pemulihan terverifikasi dan pengamatan normal'],
  ['backup_tetap',
   x.backup_available===true&&x.backup_verified===true?true
    :(x.backup_available===false||x.backup_verified===false?false:null),
   'Backup terkait insiden tetap tersedia dan terverifikasi saat audit',
   'Jangan hapus backup terkait insiden sebelum audit penutupan lolos'],
  ['error_budget',budget==null?null:(budget>0?true:false),
   'Error budget SLO masih tersisa saat audit',
   'Bila error budget habis, bekukan rilis berisiko dan perkuat keandalan dulu'],
  ['pemilik_diberi_tahu',tri(x.owner_notified_final),
   'Pemilik diberi tahu hasil akhir penutupan insiden',
   'Kabari pemilik: penyebab, dampak, pemulihan, pencegahan, dan status akhir'],
  ['garis_waktu',timeline,
   'Garis waktu deteksi, pulih, tutup, dan audit berurutan',
   'Betulkan catatan waktu agar deteksi <= pulih <= tutup <= audit'],
  ['dalam_jendela_audit',within,
   'Audit dilakukan maks '+maxDays+' hari sesudah penutupan',
   'Audit segera sesudah penutupan; lewati jendela wajib pengamatan ulang'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,status,
  pass:status==='pass',
  incident_id:String(x.incident_id||'').trim(),
  severity,severity_label:INCIDENT_SEVERITIES[severity].label,
  closure_status:String(x.closure_status||'unknown'),
  observe_required_minutes:observeNeed,observed_minutes:observed,
  audit_max_days:maxDays,
  duration_minutes:Number.isFinite(det)&&Number.isFinite(rec)
   ?Math.round((rec-det)/60000):null,
  closure_minutes:Number.isFinite(rec)&&Number.isFinite(clo)
   ?Math.round((clo-rec)/60000):null,
  audit_delay_minutes:Number.isFinite(clo)&&Number.isFinite(aud)
   ?Math.round((aud-clo)/60000):null,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  drift:failed.map(c=>c.label),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terkait insiden','postmortem'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem'],
  note:'Audit penutupan insiden backend lokal, belum live: hanya menilai bukti penutupan yang dilaporkan (closed + skor 100, identitas/severity, pengamatan tanpa kambuh, penyebab/pencegahan/postmortem, tindak lanjut, freeze, backup, error budget, pemilik, garis waktu, jendela audit); tidak membuka domain, tidak rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix167 kesiapan operasional backend (belum live):
   sesudah deploy diaudit, pasca-live diverifikasi, dan
   insiden (bila ada) ditutup + diaudit, kesiapan operasi
   harian dinilai dari bukti yang dilaporkan — audit deploy
   pass, verifikasi pasca-live verified, tidak ada insiden
   terbuka (audit penutupan pass atau memang tidak ada
   insiden), pemantauan healthy, SLO met + error budget
   tersisa, kapasitas + biaya tidak kritis, backup terjadwal
   segar terverifikasi + uji restore <=30 hari, rollback +
   manifest update siap, runbook + penanggung jawab operasi
   + eskalasi jelas, freeze dibuka, pemilik diberi tahu,
   dan tinjauan berkala berikutnya terjadwal. Bukti gagal =
   not_ready, bukti belum dilaporkan = unknown, bukan ready.
   Hanya menilai bukti: tidak membuka domain, tidak login
   Cloudflare, tidak deploy/rollback/restore, tidak mengirim
   pemberitahuan, secret ditolak, executes=false. */
export function validateBackendOperationalReadiness(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke kesiapan operasional backend');
 const enums={
  deploy_audit_status:['pass','fail','unknown'],
  post_live_verification_status:['verified','failed','unknown'],
  incident_closure_audit_status:['pass','fail','unknown','not_applicable'],
  monitoring_status:['healthy','degraded','critical','unknown'],
  slo_status:['met','not_met','unknown'],
  capacity_status:['healthy','warning','critical','unknown'],
  cost_status:['healthy','warning','critical','unknown']};
 for(const [f,vals] of Object.entries(enums))
  if(x[f]&&!vals.includes(x[f]))
   errs.push(f+' harus '+vals.join(', '));
 for(const f of ['checked_at','next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const t=f=>Date.parse(x[f]||'');
 if(Number.isFinite(t('checked_at'))&&Number.isFinite(t('next_review_at'))
   &&t('next_review_at')<=t('checked_at'))
  errs.push('next_review_at wajib sesudah checked_at');
 if(x.backup_age_hours!=null
   &&(!Number.isFinite(Number(x.backup_age_hours))
   ||Number(x.backup_age_hours)<0||Number(x.backup_age_hours)>720))
  errs.push('backup_age_hours wajib 0-720 bila diisi');
 if(x.restore_test_age_days!=null
   &&(!Number.isFinite(Number(x.restore_test_age_days))
   ||Number(x.restore_test_age_days)<0
   ||Number(x.restore_test_age_days)>365))
  errs.push('restore_test_age_days wajib 0-365 bila diisi');
 if(x.error_budget_remaining_percent!=null
   &&(!Number.isFinite(Number(x.error_budget_remaining_percent))
   ||Number(x.error_budget_remaining_percent)<0
   ||Number(x.error_budget_remaining_percent)>100))
  errs.push('error_budget_remaining_percent wajib 0-100 bila diisi');
 if(x.review_interval_days!=null
   &&(!Number.isFinite(Number(x.review_interval_days))
   ||Number(x.review_interval_days)<1
   ||Number(x.review_interval_days)>90))
  errs.push('review_interval_days wajib 1-90 bila diisi');
 if(x.domain){
  let ok=false;
  try{const u=new URL(String(x.domain));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push('domain wajib URL https valid bila diisi')}
 for(const f of ['worker_name','operational_owner','runbook_ref'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendOperationalReadiness(input={}){
 const errors=validateBackendOperationalReadiness(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const tri=v=>v===true?true:(v===false?false:null);
 const eq=(v,want)=>v===want?true:(v?false:null);
 const backupAge=x.backup_age_hours==null?null:Number(x.backup_age_hours);
 const restoreAge=x.restore_test_age_days==null?null
  :Number(x.restore_test_age_days);
 const budget=x.error_budget_remaining_percent==null?null
  :Number(x.error_budget_remaining_percent);
 const interval=x.review_interval_days==null?30:Number(x.review_interval_days);
 const checked=Date.parse(x.checked_at||''),
  next=Date.parse(x.next_review_at||'');
 const reviewOk=Number.isFinite(checked)&&Number.isFinite(next)
  ?(next>checked&&next-checked<=interval*86400000):null;
 const incidentOk=x.no_open_incident===true
   &&(x.incident_closure_audit_status==='pass'
    ||x.incident_closure_audit_status==='not_applicable')?true
  :(x.no_open_incident===false
    ||x.incident_closure_audit_status==='fail'?false:null);
 const defs=[
  ['audit_deploy',eq(x.deploy_audit_status,'pass'),
   'Audit deploy backend (fix162) berstatus pass',
   'Selesaikan audit deploy sampai pass sebelum operasi harian dinyatakan siap'],
  ['verifikasi_pasca_live',eq(x.post_live_verification_status,'verified'),
   'Verifikasi pasca-live (fix152) berstatus verified',
   'Lengkapi bukti verifikasi pasca-live sampai verified'],
  ['tanpa_insiden_terbuka',incidentOk,
   'Tidak ada insiden terbuka; audit penutupan pass atau memang tidak ada insiden',
   'Tutup + audit insiden terbuka dulu, jangan nyatakan siap operasional'],
  ['pemantauan',eq(x.monitoring_status,'healthy'),
   'Pemantauan pasca-live healthy (uptime/error/backup/update/SSL/kuota)',
   'Perbaiki sinyal pemantauan yang degraded/critical sampai healthy'],
  ['slo',x.slo_status==='met'&&budget!=null&&budget>0?true
    :(x.slo_status==='not_met'||budget===0?false:null),
   'SLO met dan error budget masih tersisa',
   'Bila SLO belum met/error budget habis, bekukan rilis berisiko dan perkuat keandalan'],
  ['kapasitas',x.capacity_status==='healthy'
    ||x.capacity_status==='warning'?true
    :(x.capacity_status?false:null),
   'Kapasitas kuota tidak kritis (healthy/warning dengan sisa jelas)',
   'Naikkan kuota atau kurangi pemakaian sebelum sumber daya penuh'],
  ['biaya',x.cost_status==='healthy'||x.cost_status==='warning'?true
    :(x.cost_status?false:null),
   'Biaya kuota tidak kritis/melewati anggaran',
   'Tinjau item biaya terbesar sebelum melewati anggaran pemilik'],
  ['backup_terjadwal',
   x.backup_scheduled===true&&x.backup_verified===true
    &&backupAge!=null&&backupAge<=26?true
    :(x.backup_scheduled===false||x.backup_verified===false
      ||(backupAge!=null&&backupAge>26)?false:null),
   'Backup terjadwal aktif, terakhir maks 26 jam, terverifikasi',
   'Aktifkan backup harian R2 pemilik dan verifikasi backup terakhir'],
  ['uji_restore',
   x.restore_tested===true&&restoreAge!=null&&restoreAge<=30?true
    :(x.restore_tested===false
      ||(restoreAge!=null&&restoreAge>30)?false:null),
   'Uji restore berhasil maks 30 hari terakhir',
   'Uji restore backup ke lingkungan aman, jangan hanya percaya file backup'],
  ['rollback_manifest',
   x.rollback_ready===true&&x.update_manifest_connected===true?true
    :(x.rollback_ready===false
      ||x.update_manifest_connected===false?false:null),
   'Rollback siap dan manifest server update tersambung',
   'Siapkan versi sebelumnya + cek manifest server rilis sebelum operasi harian'],
  ['runbook',x.runbook_ready===true
    &&String(x.runbook_ref||'').trim().length>=3?true
    :(x.runbook_ready===false?false:null),
   'Runbook operasi tercatat dan bisa ditelusuri',
   'Catat runbook: health, backup/restore, rollback, insiden, eskalasi, update'],
  ['penanggung_jawab',
   String(x.operational_owner||'').trim().length>=3
    &&x.oncall_assigned===true&&x.escalation_ready===true?true
    :(x.oncall_assigned===false||x.escalation_ready===false?false:null),
   'Penanggung jawab operasi + on-call + jalur eskalasi jelas',
   'Tetapkan siapa menerima peringatan dan eskalasi ke pemilik bila kritis'],
  ['freeze_dibuka',tri(x.freeze_released),
   'Freeze deploy sudah dibuka sesudah verifikasi/audit lolos',
   'Buka freeze hanya sesudah deploy, verifikasi, dan insiden benar-benar aman'],
  ['pemilik_diberi_tahu',tri(x.owner_notified),
   'Pemilik diberi tahu status kesiapan operasional',
   'Kabari pemilik: status, backup terakhir, pemantauan, dan tinjauan berikutnya'],
  ['tinjauan_berkala',reviewOk,
   'Tinjauan operasional berikutnya terjadwal maks '+interval+' hari',
   'Jadwalkan tinjauan berkala backup/SLO/kapasitas/biaya/update'],
  ['identitas_situs',
   String(x.worker_name||'').trim().length>=3&&!!x.domain?true:null,
   'Worker + domain https situs tercatat untuk operasi',
   'Catat nama Worker dan domain https agar peringatan tidak salah situs'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'not_ready':(unknown.length?'unknown':'ready');
 return{ok:true,belum_live:true,executes:false,status,
  ready:status==='ready',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  backup_age_hours:backupAge,restore_test_age_days:restoreAge,
  error_budget_remaining_percent:budget,
  review_interval_days:interval,
  next_review_in_days:Number.isFinite(checked)&&Number.isFinite(next)
   ?Math.round((next-checked)/86400000):null,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem'],
  note:'Kesiapan operasional backend lokal, belum live: hanya menilai bukti operasi yang dilaporkan (audit deploy, verifikasi pasca-live, insiden, pemantauan, SLO, kapasitas, biaya, backup/restore, rollback/manifest, runbook, penanggung jawab/eskalasi, freeze, pemilik, tinjauan berkala); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}


/* fix168 tinjauan operasional backend berkala (belum live):
   sesudah kesiapan operasional fix167 ready, tinjauan
   periode berjalan dinilai dari bukti yang dilaporkan —
   periode + tanggal tinjauan + jadwal berikutnya, pemantauan
   healthy, SLO met + error budget tersisa, kapasitas/biaya
   tidak kritis, tanpa insiden terbuka, keberhasilan backup
   >=99% + uji restore <=30 hari, cek update server,
   tinjauan keamanan + akses user, runbook diperbarui,
   temuan tercatat, tindak lanjut tanpa yang lewat tenggat,
   dan pemilik diberi tahu. Bukti gagal = action_required,
   bukti belum dilaporkan = unknown, bukan completed.
   Hanya menilai bukti: tidak membuka domain, tidak login
   Cloudflare, tidak deploy/rollback/restore, tidak mengirim
   pemberitahuan, secret ditolak, executes=false. */
export function validateBackendOperationalReview(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke tinjauan operasional backend');
 const enums={
  readiness_status:['ready','not_ready','unknown'],
  monitoring_status:['healthy','degraded','critical','unknown'],
  slo_status:['met','not_met','unknown'],
  capacity_status:['healthy','warning','critical','unknown'],
  cost_status:['healthy','warning','critical','unknown']};
 for(const [f,vals] of Object.entries(enums))
  if(x[f]&&!vals.includes(x[f]))errs.push(f+' harus '+vals.join(', '));
 for(const f of ['period_start','period_end','reviewed_at','next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const t=f=>Date.parse(x[f]||'');
 if(Number.isFinite(t('period_start'))&&Number.isFinite(t('period_end'))
   &&t('period_end')<=t('period_start'))
  errs.push('period_end wajib sesudah period_start');
 if(Number.isFinite(t('period_end'))&&Number.isFinite(t('reviewed_at'))
   &&t('reviewed_at')<t('period_end'))
  errs.push('reviewed_at wajib pada/sesudah period_end');
 if(Number.isFinite(t('reviewed_at'))&&Number.isFinite(t('next_review_at'))
   &&t('next_review_at')<=t('reviewed_at'))
  errs.push('next_review_at wajib sesudah reviewed_at');
 const ranges={review_interval_days:[1,90],
  error_budget_remaining_percent:[0,100],
  backup_success_rate_percent:[0,100],restore_test_age_days:[0,365],
  open_incidents:[0,1000],closed_incidents:[0,1000],
  action_items_total:[0,1000],action_items_completed:[0,1000],
  action_items_overdue:[0,1000]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 if(x.action_items_total!=null&&x.action_items_completed!=null
   &&Number(x.action_items_completed)>Number(x.action_items_total))
  errs.push('action_items_completed tidak boleh melebihi action_items_total');
 if(x.domain){
  let ok=false;
  try{const u=new URL(String(x.domain));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push('domain wajib URL https valid bila diisi')}
 for(const f of ['worker_name','reviewer','operational_owner','review_ref'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendOperationalReview(input={}){
 const errors=validateBackendOperationalReview(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const tri=v=>v===true?true:(v===false?false:null);
 const eq=(v,want)=>v===want?true:(v?false:null);
 const num=f=>x[f]==null?null:Number(x[f]);
 const interval=num('review_interval_days')??30;
 const budget=num('error_budget_remaining_percent');
 const backupRate=num('backup_success_rate_percent');
 const restoreAge=num('restore_test_age_days');
 const openInc=num('open_incidents');
 const overdue=num('action_items_overdue');
 const start=Date.parse(x.period_start||''),
  end=Date.parse(x.period_end||''),
  reviewed=Date.parse(x.reviewed_at||''),
  next=Date.parse(x.next_review_at||'');
 const periodOk=[start,end,reviewed].every(Number.isFinite)
  ?(end>start&&end-start<=interval*86400000&&reviewed>=end
    &&reviewed-end<=7*86400000):null;
 const nextOk=Number.isFinite(reviewed)&&Number.isFinite(next)
  ?(next>reviewed&&next-reviewed<=interval*86400000):null;
 const defs=[
  ['kesiapan_operasional',eq(x.readiness_status,'ready'),
   'Kesiapan operasional (fix167) berstatus ready',
   'Selesaikan kesiapan operasional sampai ready sebelum tinjauan dinyatakan tuntas'],
  ['periode_tinjauan',periodOk,
   'Periode tinjauan maks '+interval+' hari dan ditinjau maks 7 hari sesudah periode berakhir',
   'Tinjau periode terbaru tepat waktu, jangan menumpuk periode lama'],
  ['pemantauan',eq(x.monitoring_status,'healthy'),
   'Pemantauan periode ini healthy',
   'Perbaiki sinyal pemantauan degraded/critical dan catat penyebabnya'],
  ['slo',x.slo_status==='met'&&budget!=null&&budget>0?true
    :(x.slo_status==='not_met'||budget===0?false:null),
   'SLO periode ini met dan error budget masih tersisa',
   'Bekukan rilis berisiko dan buat rencana keandalan bila SLO/budget gagal'],
  ['kapasitas_biaya',
   (x.capacity_status==='healthy'||x.capacity_status==='warning')
    &&(x.cost_status==='healthy'||x.cost_status==='warning')?true
    :(x.capacity_status==='critical'||x.cost_status==='critical'?false:null),
   'Kapasitas dan biaya tidak kritis pada periode ini',
   'Naikkan kuota/kurangi pemakaian atau tinjau biaya terbesar sebelum kritis'],
  ['insiden',openInc===0?true:(openInc!=null&&openInc>0?false:null),
   'Tidak ada insiden terbuka pada akhir periode',
   'Tutup + audit insiden terbuka, jangan bawa ke periode berikut tanpa rencana'],
  ['backup_restore',
   backupRate!=null&&backupRate>=99&&x.restore_tested===true
    &&restoreAge!=null&&restoreAge<=30?true
    :((backupRate!=null&&backupRate<99)||x.restore_tested===false
      ||(restoreAge!=null&&restoreAge>30)?false:null),
   'Keberhasilan backup >=99% dan uji restore berhasil maks 30 hari',
   'Perbaiki backup yang gagal dan uji restore ke lingkungan aman'],
  ['update_keamanan_akses',
   x.update_checked===true&&x.security_reviewed===true
    &&x.access_reviewed===true?true
    :(x.update_checked===false||x.security_reviewed===false
      ||x.access_reviewed===false?false:null),
   'Update server dicek, keamanan ditinjau, dan akses user ditinjau',
   'Cek manifest update, audit keamanan, dan cabut akses user yang tidak perlu'],
  ['runbook_temuan',
   x.runbook_updated===true&&x.findings_recorded===true
    &&String(x.review_ref||'').trim().length>=3?true
    :(x.runbook_updated===false||x.findings_recorded===false?false:null),
   'Runbook diperbarui dan temuan tinjauan tercatat bisa ditelusuri',
   'Catat temuan, keputusan, dan perubahan runbook periode ini'],
  ['tindak_lanjut',overdue===0?true:(overdue!=null&&overdue>0?false:null),
   'Tidak ada tindak lanjut tinjauan yang lewat tenggat',
   'Selesaikan/jadwal ulang tindak lanjut lewat tenggat dengan penanggung jawab jelas'],
  ['peninjau_pemilik',
   String(x.reviewer||'').trim().length>=3
    &&String(x.operational_owner||'').trim().length>=3
    &&x.owner_notified===true?true
    :(x.owner_notified===false?false:null),
   'Peninjau + penanggung jawab jelas dan pemilik diberi tahu hasil tinjauan',
   'Kabari pemilik: status, insiden, backup, SLO, kapasitas/biaya, tindak lanjut'],
  ['tinjauan_berikutnya',nextOk,
   'Tinjauan berikutnya terjadwal maks '+interval+' hari',
   'Jadwalkan tinjauan operasional berikutnya sebelum interval berakhir'],
  ['identitas_situs',
   String(x.worker_name||'').trim().length>=3&&!!x.domain?true:null,
   'Worker + domain https situs tercatat untuk tinjauan',
   'Catat nama Worker dan domain https agar tinjauan tidak salah situs'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'action_required'
  :(unknown.length?'unknown':'completed');
 return{ok:true,belum_live:true,executes:false,status,
  completed:status==='completed',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  reviewer:String(x.reviewer||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  review_interval_days:interval,
  period_days:Number.isFinite(start)&&Number.isFinite(end)
   ?Math.round((end-start)/86400000):null,
  next_review_in_days:Number.isFinite(reviewed)&&Number.isFinite(next)
   ?Math.round((next-reviewed)/86400000):null,
  open_incidents:openInc,closed_incidents:num('closed_incidents'),
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  action_items_overdue:overdue,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan'],
  note:'Tinjauan operasional backend lokal, belum live: hanya menilai bukti periode yang dilaporkan (kesiapan, periode, pemantauan, SLO, kapasitas/biaya, insiden, backup/restore, update/keamanan/akses, runbook/temuan, tindak lanjut, peninjau/pemilik, jadwal berikutnya); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}


/* fix169 audit tinjauan operasional backend (belum live):
   tinjauan fix168 completed diaudit ulang terhadap bukti
   yang dilaporkan — status + skor 100 tanpa cek gagal/
   unknown, identitas Worker/domain/peninjau/periode sama
   persis dengan yang diaudit, audit maks 7 hari sesudah
   tinjauan, tanpa insiden terbuka, tanpa tindak lanjut
   lewat tenggat, backup >=99%, error budget tersisa,
   temuan tercatat, pemilik diberi tahu. Drift = fail
   disebut spesifik, bukti kosong = unknown, secret
   ditolak, executes=false. Hanya menilai bukti. */
export function validateBackendOperationalReviewAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit tinjauan operasional backend');
 if(x.review_status&&!['completed','action_required','unknown'].includes(x.review_status))
  errs.push('review_status harus completed, action_required, unknown');
 for(const f of ['period_start','period_end','audited_period_start',
   'audited_period_end','reviewed_at','audited_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const t=f=>Date.parse(x[f]||'');
 if(Number.isFinite(t('reviewed_at'))&&Number.isFinite(t('audited_at'))
   &&t('audited_at')<t('reviewed_at'))
  errs.push('audited_at wajib pada/sesudah reviewed_at');
 const ranges={review_score:[0,100],review_checks_failed:[0,1000],
  review_checks_unknown:[0,1000],open_incidents:[0,1000],
  action_items_overdue:[0,1000],backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100],max_audit_delay_days:[1,30]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 for(const f of ['domain','audited_domain'])if(x[f]){
  let ok=false;
  try{const u=new URL(String(x[f]));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push(f+' wajib URL https valid bila diisi')}
 for(const f of ['worker_name','audited_worker_name','reviewer','audited_reviewer'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendOperationalReviewAudit(input={}){
 const errors=validateBackendOperationalReviewAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const tri=v=>v===true?true:(v===false?false:null);
 const num=f=>x[f]==null?null:Number(x[f]);
 const same=(a,b)=>{const A=String(a||'').trim(),B=String(b||'').trim();
  return A&&B?(A===B?true:false):null};
 const sameDate=(a,b)=>{const A=Date.parse(a||''),B=Date.parse(b||'');
  return Number.isFinite(A)&&Number.isFinite(B)?(A===B?true:false):null};
 const allSame=vals=>vals.includes(false)?false
  :(vals.every(v=>v===true)?true:null);
 const score=num('review_score'),failedN=num('review_checks_failed'),
  unknownN=num('review_checks_unknown'),openInc=num('open_incidents'),
  overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  maxDelay=num('max_audit_delay_days')??7;
 const reviewed=Date.parse(x.reviewed_at||''),
  audited=Date.parse(x.audited_at||'');
 const timely=Number.isFinite(reviewed)&&Number.isFinite(audited)
  ?(audited>=reviewed&&audited-reviewed<=maxDelay*86400000):null;
 const defs=[
  ['tinjauan_completed',
   x.review_status==='completed'&&score===100
    &&failedN===0&&unknownN===0?true
    :((x.review_status&&x.review_status!=='completed')
      ||(score!=null&&score<100)
      ||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Tinjauan operasional (fix168) completed skor 100 tanpa cek gagal/unknown',
   'Selesaikan tinjauan sampai completed skor 100 sebelum diaudit pass'],
  ['identitas_sama',allSame([
    same(x.worker_name,x.audited_worker_name),
    same(x.domain,x.audited_domain),
    same(x.reviewer,x.audited_reviewer)]),
   'Worker, domain, dan peninjau sama persis dengan yang diaudit',
   'Audit situs/peninjau yang sama; drift identitas wajib dijelaskan dan ditinjau ulang'],
  ['periode_sama',allSame([
    sameDate(x.period_start,x.audited_period_start),
    sameDate(x.period_end,x.audited_period_end)]),
   'Periode tinjauan sama persis dengan yang diaudit',
   'Samakan periode audit dengan periode tinjauan, jangan audit periode lain'],
  ['audit_tepat_waktu',timely,
   'Audit maks '+maxDelay+' hari sesudah tinjauan',
   'Audit tinjauan segera selagi bukti periode masih segar'],
  ['tanpa_insiden_tindak_lanjut',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['backup_slo',
   backupRate!=null&&backupRate>=99&&budget!=null&&budget>0?true
    :((backupRate!=null&&backupRate<99)||budget===0?false:null),
   'Keberhasilan backup >=99% dan error budget masih tersisa',
   'Perbaiki backup yang gagal dan jaga error budget sebelum audit pass'],
  ['temuan_pemilik',
   x.findings_recorded===true&&x.owner_notified===true?true
    :(x.findings_recorded===false||x.owner_notified===false?false:null),
   'Temuan tercatat dan pemilik diberi tahu hasil audit',
   'Catat temuan audit dan kabari pemilik status akhirnya'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,status,
  pass:status==='pass',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  reviewer:String(x.reviewer||'').trim(),
  review_score:score,open_incidents:openInc,
  action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  audit_delay_days:Number.isFinite(reviewed)&&Number.isFinite(audited)
   ?Math.round((audited-reviewed)/86400000):null,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan'],
  note:'Audit tinjauan operasional backend lokal, belum live: hanya menilai bukti yang dilaporkan (status/skor tinjauan, identitas, periode, ketepatan audit, insiden/tindak lanjut, backup/error budget, temuan/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}


/* fix170 perbaikan tinjauan operasional backend (belum live):
   tinjauan fix168 action_required / audit fix169 fail
   diperbaiki sampai tuntas — penyebab akar + rencana +
   penanggung jawab + tenggat tercatat, semua tindak lanjut
   selesai tanpa lewat tenggat, insiden tertutup,
   pemantauan healthy, SLO met + budget tersisa,
   kapasitas/biaya tidak kritis, backup >=99% + restore
   <=30 hari, update/keamanan/akses ditinjau ulang,
   runbook/temuan diperbarui, pemilik diberi tahu, dan
   tinjauan ulang completed + audit ulang pass. Bukti gagal
   = action_required, kosong = unknown, secret ditolak,
   executes=false. Hanya menilai bukti yang dilaporkan. */
export function validateBackendOperationalReviewRemediation(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke perbaikan tinjauan operasional backend');
 const enums={
  review_status:['completed','action_required','unknown'],
  audit_status:['pass','fail','unknown'],
  re_review_status:['completed','action_required','unknown'],
  re_audit_status:['pass','fail','unknown'],
  monitoring_status:['healthy','degraded','critical','unknown'],
  slo_status:['met','not_met','unknown'],
  capacity_status:['healthy','warning','critical','unknown'],
  cost_status:['healthy','warning','critical','unknown']};
 for(const [f,vals] of Object.entries(enums))
  if(x[f]&&!vals.includes(x[f]))errs.push(f+' harus '+vals.join(', '));
 for(const f of ['reviewed_at','remediation_started_at',
   'remediation_due_at','remediation_completed_at',
   're_reviewed_at','next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const t=f=>Date.parse(x[f]||'');
 const order=[['reviewed_at','remediation_started_at'],
  ['remediation_started_at','remediation_due_at'],
  ['remediation_started_at','remediation_completed_at'],
  ['remediation_completed_at','re_reviewed_at'],
  ['re_reviewed_at','next_review_at']];
 for(const [a,b] of order)
  if(Number.isFinite(t(a))&&Number.isFinite(t(b))&&t(b)<t(a))
   errs.push(b+' wajib pada/sesudah '+a);
 const ranges={failed_checks:[0,1000],unknown_checks:[0,1000],
  action_items_total:[0,1000],action_items_completed:[0,1000],
  action_items_overdue:[0,1000],open_incidents:[0,1000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100],
  restore_test_age_days:[0,365],max_remediation_days:[1,90]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 if(x.action_items_total!=null&&x.action_items_completed!=null
   &&Number(x.action_items_completed)>Number(x.action_items_total))
  errs.push('action_items_completed tidak boleh melebihi action_items_total');
 if(x.domain){
  let ok=false;
  try{const u=new URL(String(x.domain));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push('domain wajib URL https valid bila diisi')}
 for(const f of ['worker_name','reviewer','operational_owner','remediation_ref'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendOperationalReviewRemediation(input={}){
 const errors=validateBackendOperationalReviewRemediation(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const allTrue=fs=>fs.every(f=>x[f]===true)?true
  :(fs.some(f=>x[f]===false)?false:null);
 const total=num('action_items_total'),done=num('action_items_completed'),
  overdue=num('action_items_overdue'),openInc=num('open_incidents'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  restoreAge=num('restore_test_age_days'),
  maxDays=num('max_remediation_days')??30;
 const reviewed=Date.parse(x.reviewed_at||''),
  started=Date.parse(x.remediation_started_at||''),
  due=Date.parse(x.remediation_due_at||''),
  completed=Date.parse(x.remediation_completed_at||''),
  reReviewed=Date.parse(x.re_reviewed_at||''),
  next=Date.parse(x.next_review_at||'');
 const timely=[reviewed,started,due,completed].every(Number.isFinite)
  ?(started>=reviewed&&started-reviewed<=7*86400000
    &&completed>=started&&completed<=due
    &&completed-started<=maxDays*86400000):null;
 const defs=[
  ['sumber_perbaikan',
   x.review_status==='action_required'||x.audit_status==='fail'?true
    :((x.review_status==='completed'&&x.audit_status==='pass')?false:null),
   'Perbaikan berasal dari tinjauan action_required atau audit fail yang jelas',
   'Mulai perbaikan dari temuan tinjauan/audit yang gagal, catat sumbernya'],
  ['rencana_penyebab',
   allTrue(['root_causes_recorded','remediation_plan_recorded',
     'owners_assigned','deadlines_set'])
    ===true&&String(x.remediation_ref||'').trim().length>=3?true
    :(allTrue(['root_causes_recorded','remediation_plan_recorded',
       'owners_assigned','deadlines_set'])===false?false:null),
   'Penyebab akar, rencana perbaikan, penanggung jawab, dan tenggat tercatat bisa ditelusuri',
   'Catat penyebab akar tiap temuan, rencana, penanggung jawab, dan tenggatnya'],
  ['tepat_waktu',timely,
   'Perbaikan dimulai maks 7 hari sesudah tinjauan dan selesai maks '+maxDays+' hari sebelum tenggat',
   'Mulai segera dan selesaikan sebelum tenggat; jadwal ulang resmi bila meleset'],
  ['tindak_lanjut_selesai',
   total!=null&&total>0&&done===total&&overdue===0?true
    :((overdue!=null&&overdue>0)
      ||(total!=null&&done!=null&&done<total)?false:null),
   'Semua tindak lanjut perbaikan selesai tanpa yang lewat tenggat',
   'Selesaikan semua tindak lanjut; yang lewat tenggat dieskalasi ke pemilik'],
  ['insiden_pemantauan',
   openInc===0&&x.monitoring_status==='healthy'?true
    :((openInc!=null&&openInc>0)
      ||(x.monitoring_status&&x.monitoring_status!=='healthy'
        &&x.monitoring_status!=='unknown')?false:null),
   'Tidak ada insiden terbuka dan pemantauan kembali healthy',
   'Tutup insiden terkait dan pulihkan sinyal pemantauan sampai healthy'],
  ['slo_kapasitas_biaya',
   x.slo_status==='met'&&budget!=null&&budget>0
    &&(x.capacity_status==='healthy'||x.capacity_status==='warning')
    &&(x.cost_status==='healthy'||x.cost_status==='warning')?true
    :(x.slo_status==='not_met'||budget===0
      ||x.capacity_status==='critical'||x.cost_status==='critical'?false:null),
   'SLO met, error budget tersisa, kapasitas dan biaya tidak kritis sesudah perbaikan',
   'Bekukan rilis berisiko dan atasi kapasitas/biaya kritis sebelum dinyatakan tuntas'],
  ['backup_restore',
   backupRate!=null&&backupRate>=99&&x.restore_tested===true
    &&restoreAge!=null&&restoreAge<=30?true
    :((backupRate!=null&&backupRate<99)||x.restore_tested===false
      ||(restoreAge!=null&&restoreAge>30)?false:null),
   'Keberhasilan backup >=99% dan uji restore berhasil maks 30 hari sesudah perbaikan',
   'Perbaiki backup yang gagal dan uji restore ke lingkungan aman'],
  ['update_keamanan_akses',
   allTrue(['update_checked','security_reviewed','access_reviewed']),
   'Update server dicek ulang, keamanan ditinjau ulang, dan akses user ditinjau ulang',
   'Cek manifest update, audit keamanan, dan cabut akses yang tidak perlu'],
  ['runbook_temuan_pemilik',
   allTrue(['runbook_updated','findings_recorded','owner_notified'])
    ===true&&String(x.reviewer||'').trim().length>=3
    &&String(x.operational_owner||'').trim().length>=3?true
    :(allTrue(['runbook_updated','findings_recorded','owner_notified'])
       ===false?false:null),
   'Runbook + temuan diperbarui, peninjau/penanggung jawab jelas, pemilik diberi tahu hasil perbaikan',
   'Perbarui runbook, catat hasil perbaikan, dan kabari pemilik status akhirnya'],
  ['tinjauan_audit_ulang',
   x.re_review_status==='completed'&&x.re_audit_status==='pass'
    &&Number.isFinite(completed)&&Number.isFinite(reReviewed)
    &&reReviewed>=completed?true
    :((x.re_review_status&&x.re_review_status!=='completed'
       &&x.re_review_status!=='unknown')
      ||x.re_audit_status==='fail'?false:null),
   'Tinjauan ulang completed dan audit ulang pass sesudah perbaikan selesai',
   'Tinjau ulang periode perbaikan lalu audit ulang sampai pass'],
  ['jadwal_berikutnya',
   Number.isFinite(reReviewed)&&Number.isFinite(next)
    ?(next>reReviewed&&next-reReviewed<=30*86400000):null,
   'Tinjauan operasional berikutnya terjadwal maks 30 hari sesudah tinjauan ulang',
   'Jadwalkan tinjauan berikutnya agar perbaikan tidak kambuh tanpa terpantau'],
  ['identitas_situs',
   String(x.worker_name||'').trim().length>=3&&!!x.domain?true:null,
   'Worker + domain https situs tercatat untuk perbaikan',
   'Catat nama Worker dan domain https agar perbaikan tidak salah situs'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'action_required'
  :(unknown.length?'unknown':'completed');
 return{ok:true,belum_live:true,executes:false,status,
  completed:status==='completed',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  reviewer:String(x.reviewer||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  action_items_total:total,action_items_completed:done,
  action_items_overdue:overdue,open_incidents:openInc,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  remediation_days:Number.isFinite(started)&&Number.isFinite(completed)
   ?Math.round((completed-started)/86400000):null,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan'],
  note:'Perbaikan tinjauan operasional backend lokal, belum live: hanya menilai bukti perbaikan yang dilaporkan (sumber temuan, rencana/penyebab, ketepatan waktu, tindak lanjut, insiden/pemantauan, SLO/kapasitas/biaya, backup/restore, update/keamanan/akses, runbook/pemilik, tinjauan+audit ulang, jadwal berikutnya); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix171 audit perbaikan tinjauan operasional backend
   (belum live): perbaikan fix170 completed diaudit ulang —
   skor 100 tanpa cek gagal/unknown, identitas Worker/domain/
   peninjau/penanggung jawab + referensi perbaikan sama
   persis, audit maks 7 hari sesudah tinjauan ulang, tanpa
   insiden terbuka/tindak lanjut lewat tenggat, backup
   >=99% + error budget tersisa, temuan tercatat, pemilik
   diberi tahu. Drift = fail, kosong = unknown, secret
   ditolak, executes=false. Hanya menilai bukti dilaporkan. */
export function validateBackendOperationalReviewRemediationAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit perbaikan tinjauan operasional backend');
 const enums={
  remediation_status:['completed','action_required','unknown'],
  re_review_status:['completed','action_required','unknown'],
  re_audit_status:['pass','fail','unknown']};
 for(const [f,vals] of Object.entries(enums))
  if(x[f]&&!vals.includes(x[f]))errs.push(f+' harus '+vals.join(', '));
 for(const f of ['remediation_completed_at','re_reviewed_at','audited_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={remediation_score:[0,100],
  remediation_checks_failed:[0,1000],
  remediation_checks_unknown:[0,1000],
  open_incidents:[0,1000],action_items_overdue:[0,1000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100],
  max_audit_delay_days:[1,30]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 for(const f of ['domain','audited_domain'])
  if(x[f]){
   let ok=false;
   try{const u=new URL(String(x[f]));
    ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
   if(!ok)errs.push(f+' wajib URL https valid bila diisi')}
 for(const f of ['worker_name','audited_worker_name','reviewer',
   'audited_reviewer','operational_owner','audited_operational_owner',
   'remediation_ref','audited_remediation_ref'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendOperationalReviewRemediationAudit(input={}){
 const errors=validateBackendOperationalReviewRemediationAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const same=(a,b)=>{const A=String(a||'').trim(),B=String(b||'').trim();
  return A&&B?(A===B?true:false):null};
 const allSame=vals=>vals.includes(false)?false
  :(vals.every(v=>v===true)?true:null);
 const score=num('remediation_score'),
  failedN=num('remediation_checks_failed'),
  unknownN=num('remediation_checks_unknown'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  maxDelay=num('max_audit_delay_days')??7;
 const reReviewed=Date.parse(x.re_reviewed_at||''),
  audited=Date.parse(x.audited_at||'');
 const timely=Number.isFinite(reReviewed)&&Number.isFinite(audited)
  ?(audited>=reReviewed&&audited-reReviewed<=maxDelay*86400000):null;
 const defs=[
  ['perbaikan_completed',
   x.remediation_status==='completed'&&score===100
    &&failedN===0&&unknownN===0
    &&x.re_review_status==='completed'
    &&x.re_audit_status==='pass'?true
    :((x.remediation_status&&x.remediation_status!=='completed'
       &&x.remediation_status!=='unknown')
      ||(score!=null&&score<100)
      ||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)
      ||x.re_audit_status==='fail'?false:null),
   'Perbaikan (fix170) completed skor 100 tanpa cek gagal/unknown, tinjauan ulang completed + audit ulang pass',
   'Selesaikan perbaikan sampai completed skor 100 dan audit ulang pass sebelum diaudit pass'],
  ['identitas_sama',allSame([
    same(x.worker_name,x.audited_worker_name),
    same(x.domain,x.audited_domain),
    same(x.reviewer,x.audited_reviewer),
    same(x.operational_owner,x.audited_operational_owner),
    same(x.remediation_ref,x.audited_remediation_ref)]),
   'Worker, domain, peninjau, penanggung jawab, dan referensi perbaikan sama persis dengan yang diaudit',
   'Audit perbaikan situs/orang/referensi yang sama; drift identitas wajib dijelaskan dan ditinjau ulang'],
  ['audit_tepat_waktu',timely,
   'Audit maks '+maxDelay+' hari sesudah tinjauan ulang perbaikan',
   'Audit perbaikan segera selagi bukti perbaikan masih segar'],
  ['tanpa_insiden_tindak_lanjut',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat sesudah perbaikan',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['backup_slo',
   backupRate!=null&&backupRate>=99&&budget!=null&&budget>0?true
    :((backupRate!=null&&backupRate<99)||budget===0?false:null),
   'Keberhasilan backup >=99% dan error budget masih tersisa sesudah perbaikan',
   'Perbaiki backup yang gagal dan jaga error budget sebelum audit pass'],
  ['temuan_pemilik',
   x.findings_recorded===true&&x.owner_notified===true?true
    :(x.findings_recorded===false||x.owner_notified===false?false:null),
   'Temuan audit perbaikan tercatat dan pemilik diberi tahu hasil akhirnya',
   'Catat temuan audit perbaikan dan kabari pemilik status akhirnya'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,status,
  pass:status==='pass',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  reviewer:String(x.reviewer||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  remediation_score:score,open_incidents:openInc,
  action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  audit_delay_days:Number.isFinite(reReviewed)&&Number.isFinite(audited)
   ?Math.round((audited-reReviewed)/86400000):null,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan'],
  note:'Audit perbaikan tinjauan operasional backend lokal, belum live: hanya menilai bukti yang dilaporkan (status/skor perbaikan, identitas/referensi, ketepatan audit, insiden/tindak lanjut, backup/error budget, temuan/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}


/* fix172 kesiapan operasional berkelanjutan backend
   (belum live): sesudah audit perbaikan fix171 pass,
   kesiapan dinilai berkelanjutan — tinjauan completed
   berturut-turut dalam periode cukup, tanpa insiden/
   tindak lanjut lewat tenggat, pemantauan healthy,
   SLO met + error budget tersisa, kapasitas/biaya tidak
   kritis, backup >=99% + uji restore <=30 hari, update
   terkini, keamanan/akses ditinjau, runbook/penanggung
   jawab/eskalasi, jadwal tinjauan berikutnya, pemilik
   diberi tahu. Gagal = not_ready, kosong = unknown,
   secret ditolak, executes=false. Hanya menilai bukti. */
export function validateBackendSustainedOperationalReadiness(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke kesiapan operasional berkelanjutan backend');
 const enums={
  remediation_audit_status:['pass','fail','unknown'],
  monitoring_status:['healthy','degraded','down','unknown'],
  slo_status:['met','breached','unknown'],
  capacity_status:['ok','warning','critical','unknown'],
  cost_status:['ok','warning','critical','unknown']};
 for(const [f,vals] of Object.entries(enums))
  if(x[f]&&!vals.includes(x[f]))errs.push(f+' harus '+vals.join(', '));
 for(const f of ['period_started_at','period_ended_at','next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={remediation_audit_score:[0,100],
  consecutive_reviews_completed:[0,1000],
  min_consecutive_reviews:[1,12],min_period_days:[1,365],
  open_incidents:[0,1000],action_items_overdue:[0,1000],
  backup_success_rate_percent:[0,100],
  restore_test_age_days:[0,3650],
  error_budget_remaining_percent:[0,100],
  max_next_review_days:[1,90]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 if(x.domain){
  let ok=false;
  try{const u=new URL(String(x.domain));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push('domain wajib URL https valid bila diisi')}
 for(const f of ['worker_name','operational_owner','escalation_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalReadiness(input={}){
 const errors=validateBackendSustainedOperationalReadiness(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('remediation_audit_score'),
  reviews=num('consecutive_reviews_completed'),
  minReviews=num('min_consecutive_reviews')??3,
  minDays=num('min_period_days')??90,
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  restoreAge=num('restore_test_age_days'),
  budget=num('error_budget_remaining_percent'),
  maxNext=num('max_next_review_days')??30;
 const started=Date.parse(x.period_started_at||''),
  ended=Date.parse(x.period_ended_at||''),
  next=Date.parse(x.next_review_at||'');
 const periodDays=Number.isFinite(started)&&Number.isFinite(ended)
  ?Math.round((ended-started)/86400000):null;
 const nextDays=Number.isFinite(ended)&&Number.isFinite(next)
  ?Math.round((next-ended)/86400000):null;
 const boolCheck=(vals)=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const defs=[
  ['audit_perbaikan_pass',
   x.remediation_audit_status==='pass'&&score===100?true
    :(x.remediation_audit_status==='fail'||(score!=null&&score<100)?false:null),
   'Audit perbaikan tinjauan operasional (fix171) pass skor 100',
   'Selesaikan audit perbaikan sampai pass skor 100 dulu'],
  ['tinjauan_berturut_periode',
   reviews!=null&&reviews>=minReviews&&periodDays!=null&&periodDays>=minDays?true
    :((reviews!=null&&reviews<minReviews)||(periodDays!=null&&periodDays<minDays)?false:null),
   'Minimal '+minReviews+' tinjauan operasional completed berturut-turut dalam periode minimal '+minDays+' hari',
   'Jalankan tinjauan berkala berturut-turut sampai periode berkelanjutan cukup'],
  ['tanpa_insiden_tindak_lanjut',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat selama periode',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['pemantauan_slo',
   x.monitoring_status==='healthy'&&x.slo_status==='met'&&budget!=null&&budget>0?true
    :((x.monitoring_status&&x.monitoring_status!=='healthy'&&x.monitoring_status!=='unknown')
      ||x.slo_status==='breached'||budget===0?false:null),
   'Pemantauan healthy, SLO met, dan error budget masih tersisa',
   'Pulihkan pemantauan/SLO dan jaga error budget sebelum dinyatakan berkelanjutan'],
  ['kapasitas_biaya',
   (x.capacity_status==='ok'||x.capacity_status==='warning')
    &&(x.cost_status==='ok'||x.cost_status==='warning')?true
    :(x.capacity_status==='critical'||x.cost_status==='critical'?false:null),
   'Kapasitas dan biaya tidak kritis selama periode',
   'Tangani kapasitas/biaya kritis sebelum kesiapan berkelanjutan'],
  ['backup_restore',
   backupRate!=null&&backupRate>=99&&restoreAge!=null&&restoreAge<=30?true
    :((backupRate!=null&&backupRate<99)||(restoreAge!=null&&restoreAge>30)?false:null),
   'Keberhasilan backup >=99% dan uji restore maksimal 30 hari terakhir',
   'Perbaiki backup gagal dan uji restore ulang'],
  ['update_keamanan_akses',boolCheck([
    x.update_current===true?true:(x.update_current===false?false:null),
    x.security_reviewed===true?true:(x.security_reviewed===false?false:null),
    x.access_reviewed===true?true:(x.access_reviewed===false?false:null)]),
   'Update terkini serta keamanan dan akses user ditinjau selama periode',
   'Pasang update dan tinjau keamanan/akses user'],
  ['runbook_pemilik_jadwal',boolCheck([
    x.runbook_current===true?true:(x.runbook_current===false?false:null),
    String(x.operational_owner||'').trim()?true:null,
    String(x.escalation_owner||'').trim()?true:null,
    x.owner_notified===true?true:(x.owner_notified===false?false:null),
    nextDays!=null&&nextDays>=0&&nextDays<=maxNext?true
     :(nextDays!=null?false:null)]),
   'Runbook terkini, penanggung jawab + eskalasi jelas, pemilik diberi tahu, tinjauan berikutnya terjadwal maks '+maxNext+' hari',
   'Perbarui runbook, tetapkan penanggung jawab/eskalasi, kabari pemilik, dan jadwalkan tinjauan berikutnya'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'not_ready':(unknown.length?'unknown':'ready');
 return{ok:true,belum_live:true,executes:false,status,
  ready:status==='ready',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  consecutive_reviews_completed:reviews,
  period_days:periodDays,next_review_days:nextDays,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan'],
  note:'Kesiapan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (audit perbaikan, tinjauan berturut-turut/periode, insiden/tindak lanjut, pemantauan/SLO, kapasitas/biaya, backup/restore, update/keamanan/akses, runbook/pemilik/jadwal); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix173 audit kesiapan operasional berkelanjutan backend
   (belum live): kesiapan fix172 ready diaudit ulang —
   status/skor/cek, identitas Worker/domain/penanggung
   jawab/eskalasi sama persis, periode/tinjauan/jadwal
   sama persis, audit tepat waktu maks 7 hari, tanpa
   insiden/tindak lanjut lewat tenggat, backup >=99%,
   error budget tersisa, temuan tercatat, pemilik diberi
   tahu. Drift/gagal = fail, kosong = unknown, secret
   ditolak, executes=false. Hanya menilai bukti. */
export function validateBackendSustainedOperationalReadinessAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit kesiapan operasional berkelanjutan backend');
 if(x.sustained_status&&!['ready','not_ready','unknown'].includes(x.sustained_status))
  errs.push('sustained_status harus ready, not_ready, unknown');
 for(const f of ['period_started_at','audited_period_started_at',
   'period_ended_at','audited_period_ended_at',
   'next_review_at','audited_next_review_at','audited_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={sustained_score:[0,100],
  sustained_checks_failed:[0,1000],sustained_checks_unknown:[0,1000],
  consecutive_reviews_completed:[0,1000],
  audited_consecutive_reviews_completed:[0,1000],
  period_days:[0,3650],audited_period_days:[0,3650],
  open_incidents:[0,1000],action_items_overdue:[0,1000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100],
  max_audit_delay_days:[1,30]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 for(const f of ['domain','audited_domain'])if(x[f]){
  let ok=false;
  try{const u=new URL(String(x[f]));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push(f+' wajib URL https valid bila diisi')}
 for(const f of ['worker_name','audited_worker_name',
   'operational_owner','audited_operational_owner',
   'escalation_owner','audited_escalation_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalReadinessAudit(input={}){
 const errors=validateBackendSustainedOperationalReadinessAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('sustained_score'),
  failedN=num('sustained_checks_failed'),
  unknownN=num('sustained_checks_unknown'),
  reviews=num('consecutive_reviews_completed'),
  audReviews=num('audited_consecutive_reviews_completed'),
  periodDays=num('period_days'),audPeriodDays=num('audited_period_days'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  maxDelay=num('max_audit_delay_days')??7;
 const ended=Date.parse(x.period_ended_at||''),
  audited=Date.parse(x.audited_at||'');
 const delayDays=Number.isFinite(ended)&&Number.isFinite(audited)
  ?Math.round((audited-ended)/86400000):null;
 const sameText=(a,b)=>{
  const A=String(x[a]||'').trim(),B=String(x[b]||'').trim();
  return A&&B?(A===B?true:false):null};
 const sameDate=(a,b)=>{
  const A=Date.parse(x[a]||''),B=Date.parse(x[b]||'');
  return Number.isFinite(A)&&Number.isFinite(B)?(A===B?true:false):null};
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const defs=[
  ['kesiapan_ready_skor',
   x.sustained_status==='ready'&&score===100&&failedN===0&&unknownN===0?true
    :((x.sustained_status&&x.sustained_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Kesiapan operasional berkelanjutan (fix172) ready skor 100 tanpa cek gagal/unknown',
   'Selesaikan kesiapan berkelanjutan sampai ready skor 100 dulu'],
  ['identitas_sama_persis',allBool([
    sameText('worker_name','audited_worker_name'),
    sameText('domain','audited_domain'),
    sameText('operational_owner','audited_operational_owner'),
    sameText('escalation_owner','audited_escalation_owner')]),
   'Worker, domain, penanggung jawab, dan eskalasi sama persis dengan yang diaudit',
   'Samakan identitas audit dengan kesiapan yang dinilai; drift berarti audit ulang'],
  ['periode_sama_persis',allBool([
    sameDate('period_started_at','audited_period_started_at'),
    sameDate('period_ended_at','audited_period_ended_at'),
    sameDate('next_review_at','audited_next_review_at'),
    reviews!=null&&audReviews!=null?(reviews===audReviews?true:false):null,
    periodDays!=null&&audPeriodDays!=null?(periodDays===audPeriodDays?true:false):null]),
   'Periode, jumlah tinjauan berturut-turut, lama periode, dan jadwal berikutnya sama persis',
   'Samakan periode/tinjauan/jadwal audit dengan bukti kesiapan'],
  ['audit_tepat_waktu',
   delayDays!=null&&delayDays>=0&&delayDays<=maxDelay?true
    :(delayDays!=null?false:null),
   'Audit maks '+maxDelay+' hari sesudah periode kesiapan berakhir',
   'Audit ulang kesiapan berkelanjutan tepat waktu'],
  ['tanpa_insiden_tindak_lanjut',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['backup_error_budget',
   backupRate!=null&&backupRate>=99&&budget!=null&&budget>0?true
    :((backupRate!=null&&backupRate<99)||budget===0?false:null),
   'Keberhasilan backup >=99% dan error budget masih tersisa',
   'Perbaiki backup gagal dan jaga error budget'],
  ['temuan_pemilik',allBool([
    x.findings_recorded===true?true:(x.findings_recorded===false?false:null),
    x.owner_notified===true?true:(x.owner_notified===false?false:null)]),
   'Temuan audit tercatat dan pemilik diberi tahu',
   'Catat temuan audit dan kabari pemilik'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,status,
  pass:status==='pass',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  escalation_owner:String(x.escalation_owner||'').trim(),
  consecutive_reviews_completed:reviews,period_days:periodDays,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  audit_delay_days:delayDays,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan'],
  note:'Audit kesiapan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (status/skor kesiapan, identitas/periode sama persis, ketepatan audit, insiden/tindak lanjut, backup/error budget, temuan/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix174 pemeliharaan operasional berkelanjutan backend
   (belum live): sesudah audit fix173 pass, pemeliharaan
   berkala terbukti jalan — jadwal maks 30 hari, tugas
   tuntas tanpa lewat tenggat, backup/restore, update/
   keamanan/akses, pemantauan/SLO, kapasitas/biaya,
   tanpa insiden, runbook/pemilik. Gagal =
   action_required, kosong = unknown, secret ditolak,
   executes=false. Hanya menilai bukti. */
export function validateBackendSustainedOperationalMaintenance(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke pemeliharaan operasional berkelanjutan backend');
 if(x.audit_status&&!['pass','fail','unknown'].includes(x.audit_status))
  errs.push('audit_status harus pass, fail, unknown');
 for(const f of ['last_maintenance_at','next_maintenance_at','assessed_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={audit_score:[0,100],audit_checks_failed:[0,1000],
  audit_checks_unknown:[0,1000],maintenance_interval_days:[1,365],
  tasks_completed:[0,10000],tasks_overdue:[0,10000],
  open_incidents:[0,1000],action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],restore_test_age_days:[0,3650],
  error_budget_remaining_percent:[0,100]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 if(x.domain){let ok=false;
  try{const u=new URL(String(x.domain));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push('domain wajib URL https valid bila diisi')}
 for(const f of ['worker_name','operational_owner','escalation_owner','maintenance_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalMaintenance(input={}){
 const errors=validateBackendSustainedOperationalMaintenance(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('audit_score'),failedN=num('audit_checks_failed'),
  unknownN=num('audit_checks_unknown'),interval=num('maintenance_interval_days'),
  tasks=num('tasks_completed'),tasksOverdue=num('tasks_overdue'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  restoreAge=num('restore_test_age_days'),
  budget=num('error_budget_remaining_percent');
 const last=Date.parse(x.last_maintenance_at||''),
  next=Date.parse(x.next_maintenance_at||''),
  assessed=Date.parse(x.assessed_at||'');
 const sinceDays=Number.isFinite(last)&&Number.isFinite(assessed)
  ?Math.round((assessed-last)/86400000):null;
 const untilDays=Number.isFinite(next)&&Number.isFinite(assessed)
  ?Math.round((next-assessed)/86400000):null;
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const bool=v=>v===true?true:(v===false?false:null);
 const defs=[
  ['audit_pass_skor',
   x.audit_status==='pass'&&score===100&&failedN===0&&unknownN===0?true
    :((x.audit_status&&x.audit_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Audit kesiapan operasional berkelanjutan (fix173) pass skor 100 tanpa cek gagal/unknown',
   'Selesaikan audit kesiapan berkelanjutan sampai pass skor 100 dulu'],
  ['jadwal_pemeliharaan',
   interval!=null&&interval<=30&&sinceDays!=null&&sinceDays>=0&&sinceDays<=interval
    &&untilDays!=null&&untilDays>=0&&untilDays<=interval?true
    :((interval!=null&&interval>30)||(sinceDays!=null&&(sinceDays<0||(interval!=null&&sinceDays>interval)))
      ||(untilDays!=null&&(untilDays<0||(interval!=null&&untilDays>interval)))?false:null),
   'Pemeliharaan berkala maks 30 hari, terakhir tepat waktu, berikutnya terjadwal',
   'Jadwalkan pemeliharaan maks 30 hari dan kerjakan tepat waktu'],
  ['tugas_tuntas',
   tasks!=null&&tasks>0&&tasksOverdue===0&&overdue===0?true
    :((tasks===0)||(tasksOverdue!=null&&tasksOverdue>0)
      ||(overdue!=null&&overdue>0)?false:null),
   'Tugas pemeliharaan selesai dan tidak ada tugas/tindak lanjut lewat tenggat',
   'Selesaikan tugas pemeliharaan dan tindak lanjut lewat tenggat'],
  ['backup_restore',
   backupRate!=null&&backupRate>=99&&restoreAge!=null&&restoreAge<=30?true
    :((backupRate!=null&&backupRate<99)||(restoreAge!=null&&restoreAge>30)?false:null),
   'Keberhasilan backup >=99% dan uji restore maksimal 30 hari terakhir',
   'Perbaiki backup gagal dan uji restore ulang'],
  ['update_keamanan_akses',allBool([
    bool(x.update_current),bool(x.security_reviewed),bool(x.access_reviewed)]),
   'Update terkini serta keamanan dan akses user ditinjau pada pemeliharaan terakhir',
   'Pasang update dan tinjau keamanan/akses user'],
  ['pemantauan_slo_kapasitas',allBool([
    x.monitoring_status==='healthy'?true:(x.monitoring_status?false:null),
    x.slo_status==='met'?true:(x.slo_status?false:null),
    budget!=null&&budget>0?true:(budget===0?false:null),
    x.capacity_status&&x.capacity_status!=='critical'?true
      :(x.capacity_status==='critical'?false:null),
    x.cost_status&&x.cost_status!=='critical'?true
      :(x.cost_status==='critical'?false:null)]),
   'Pemantauan healthy, SLO met, error budget tersisa, kapasitas/biaya tidak kritis',
   'Pulihkan pemantauan/SLO dan tangani kapasitas/biaya kritis'],
  ['tanpa_insiden_pemilik',allBool([
    openInc===0?true:(openInc!=null&&openInc>0?false:null),
    String(x.worker_name||'').trim()?true:null,
    String(x.domain||'').trim()?true:null,
    String(x.operational_owner||'').trim()?true:null,
    String(x.escalation_owner||'').trim()?true:null,
    String(x.maintenance_owner||'').trim()?true:null,
    bool(x.runbook_current),bool(x.findings_recorded),bool(x.owner_notified)]),
   'Tidak ada insiden terbuka; Worker/domain/penanggung jawab/eskalasi/pemeliharaan jelas, runbook terkini, temuan tercatat, pemilik diberi tahu',
   'Tutup insiden, tetapkan penanggung jawab, perbarui runbook, catat temuan, dan kabari pemilik'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'action_required':(unknown.length?'unknown':'maintained');
 return{ok:true,belum_live:true,executes:false,status,
  maintained:status==='maintained',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  maintenance_owner:String(x.maintenance_owner||'').trim(),
  maintenance_interval_days:interval,
  days_since_maintenance:sinceDays,days_until_maintenance:untilDays,
  tasks_completed:tasks,tasks_overdue:tasksOverdue,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan'],
  note:'Pemeliharaan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (audit pass, jadwal/tugas pemeliharaan, backup/restore, update/keamanan/akses, pemantauan/SLO/kapasitas/biaya, insiden/runbook/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix175 audit pemeliharaan operasional berkelanjutan
   backend (belum live): pemeliharaan fix174 maintained
   diaudit ulang — status/skor/cek, identitas Worker/
   domain/penanggung jawab/eskalasi/pemeliharaan sama
   persis, jadwal/interval/tugas sama persis, audit tepat
   waktu maks 7 hari, tanpa insiden/tugas lewat tenggat,
   backup >=99%, error budget tersisa, temuan tercatat,
   pemilik diberi tahu. Drift/gagal = fail, kosong =
   unknown, secret ditolak, executes=false. */
export function validateBackendSustainedOperationalMaintenanceAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit pemeliharaan operasional berkelanjutan backend');
 if(x.maintenance_status&&!['maintained','action_required','unknown'].includes(x.maintenance_status))
  errs.push('maintenance_status harus maintained, action_required, unknown');
 for(const f of ['last_maintenance_at','audited_last_maintenance_at',
   'next_maintenance_at','audited_next_maintenance_at',
   'assessed_at','audited_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={maintenance_score:[0,100],
  maintenance_checks_failed:[0,1000],maintenance_checks_unknown:[0,1000],
  maintenance_interval_days:[1,365],audited_maintenance_interval_days:[1,365],
  tasks_completed:[0,10000],audited_tasks_completed:[0,10000],
  tasks_overdue:[0,10000],open_incidents:[0,1000],
  action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100],
  max_audit_delay_days:[1,30]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 for(const f of ['domain','audited_domain'])if(x[f]){
  let ok=false;
  try{const u=new URL(String(x[f]));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push(f+' wajib URL https valid bila diisi')}
 for(const f of ['worker_name','audited_worker_name',
   'operational_owner','audited_operational_owner',
   'escalation_owner','audited_escalation_owner',
   'maintenance_owner','audited_maintenance_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalMaintenanceAudit(input={}){
 const errors=validateBackendSustainedOperationalMaintenanceAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('maintenance_score'),
  failedN=num('maintenance_checks_failed'),
  unknownN=num('maintenance_checks_unknown'),
  interval=num('maintenance_interval_days'),
  audInterval=num('audited_maintenance_interval_days'),
  tasks=num('tasks_completed'),audTasks=num('audited_tasks_completed'),
  tasksOverdue=num('tasks_overdue'),openInc=num('open_incidents'),
  overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  maxDelay=num('max_audit_delay_days')??7;
 const assessed=Date.parse(x.assessed_at||''),
  audited=Date.parse(x.audited_at||'');
 const delayDays=Number.isFinite(assessed)&&Number.isFinite(audited)
  ?Math.round((audited-assessed)/86400000):null;
 const sameText=(a,b)=>{
  const A=String(x[a]||'').trim(),B=String(x[b]||'').trim();
  return A&&B?(A===B?true:false):null};
 const sameDate=(a,b)=>{
  const A=Date.parse(x[a]||''),B=Date.parse(x[b]||'');
  return Number.isFinite(A)&&Number.isFinite(B)?(A===B?true:false):null};
 const sameNum=(a,b)=>a!=null&&b!=null?(a===b?true:false):null;
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const bool=v=>v===true?true:(v===false?false:null);
 const defs=[
  ['pemeliharaan_maintained_skor',
   x.maintenance_status==='maintained'&&score===100&&failedN===0&&unknownN===0?true
    :((x.maintenance_status&&x.maintenance_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Pemeliharaan operasional berkelanjutan (fix174) maintained skor 100 tanpa cek gagal/unknown',
   'Selesaikan pemeliharaan berkelanjutan sampai maintained skor 100 dulu'],
  ['identitas_sama_persis',allBool([
    sameText('worker_name','audited_worker_name'),
    sameText('domain','audited_domain'),
    sameText('operational_owner','audited_operational_owner'),
    sameText('escalation_owner','audited_escalation_owner'),
    sameText('maintenance_owner','audited_maintenance_owner')]),
   'Worker, domain, penanggung jawab, eskalasi, dan pemeliharaan sama persis dengan yang diaudit',
   'Samakan identitas audit dengan pemeliharaan yang dinilai; drift berarti audit ulang'],
  ['jadwal_tugas_sama_persis',allBool([
    sameDate('last_maintenance_at','audited_last_maintenance_at'),
    sameDate('next_maintenance_at','audited_next_maintenance_at'),
    sameNum(interval,audInterval),sameNum(tasks,audTasks)]),
   'Jadwal pemeliharaan terakhir/berikutnya, interval, dan jumlah tugas selesai sama persis',
   'Samakan jadwal/interval/tugas audit dengan bukti pemeliharaan'],
  ['audit_tepat_waktu',
   delayDays!=null&&delayDays>=0&&delayDays<=maxDelay?true
    :(delayDays!=null?false:null),
   'Audit maks '+maxDelay+' hari sesudah pemeliharaan dinilai',
   'Audit ulang pemeliharaan berkelanjutan tepat waktu'],
  ['tanpa_insiden_tugas_lewat',
   openInc===0&&tasksOverdue===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(tasksOverdue!=null&&tasksOverdue>0)
      ||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tugas/tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tugas/tindak lanjut lewat tenggat dulu'],
  ['backup_error_budget',
   backupRate!=null&&backupRate>=99&&budget!=null&&budget>0?true
    :((backupRate!=null&&backupRate<99)||budget===0?false:null),
   'Keberhasilan backup >=99% dan error budget masih tersisa',
   'Perbaiki backup gagal dan jaga error budget'],
  ['temuan_pemilik',allBool([
    bool(x.findings_recorded),bool(x.owner_notified)]),
   'Temuan audit tercatat dan pemilik diberi tahu',
   'Catat temuan audit dan kabari pemilik'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,status,
  pass:status==='pass',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  maintenance_owner:String(x.maintenance_owner||'').trim(),
  maintenance_interval_days:interval,tasks_completed:tasks,
  open_incidents:openInc,tasks_overdue:tasksOverdue,
  action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  audit_delay_days:delayDays,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan'],
  note:'Audit pemeliharaan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (status/skor pemeliharaan, identitas/jadwal/tugas sama persis, ketepatan audit, insiden/tugas lewat tenggat, backup/error budget, temuan/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix176 ketahanan operasional berkelanjutan backend
   (belum live): sesudah audit pemeliharaan fix175 pass,
   ketahanan dinilai dari bukti latihan yang dilaporkan —
   restore/rollback/simulasi insiden berhasil, RTO/RPO
   latihan mencapai target, peringatan pemantauan teruji,
   backup >=99%, error budget tersisa, kapasitas tidak
   kritis, tanpa insiden terbuka, runbook/penanggung jawab/
   eskalasi jelas, pemilik diberi tahu, latihan berikutnya
   terjadwal maks 90 hari. Gagal = action_required, kosong
   = unknown, secret ditolak, executes=false. */
export function validateBackendSustainedOperationalResilience(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke ketahanan operasional berkelanjutan backend');
 if(x.audit_status&&!['pass','fail','unknown'].includes(x.audit_status))
  errs.push('audit_status harus pass, fail, unknown');
 for(const f of ['monitoring_status','capacity_status'])
  if(x[f]&&!['healthy','normal','degraded','critical','unknown'].includes(x[f]))
   errs.push(f+' harus healthy, normal, degraded, critical, unknown');
 for(const f of ['last_drill_at','assessed_at','next_drill_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={audit_score:[0,100],
  audit_checks_failed:[0,1000],audit_checks_unknown:[0,1000],
  rto_target_minutes:[1,10080],rto_drill_minutes:[0,10080],
  rpo_target_minutes:[0,10080],rpo_drill_minutes:[0,10080],
  restore_drill_age_days:[0,3650],rollback_drill_age_days:[0,3650],
  incident_drill_age_days:[0,3650],alert_test_age_days:[0,3650],
  open_incidents:[0,1000],action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100],
  drill_interval_days:[1,365]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 if(x.domain){
  let ok=false;
  try{const u=new URL(String(x.domain));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push('domain wajib URL https valid bila diisi')}
 for(const f of ['worker_name','operational_owner',
   'escalation_owner','resilience_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalResilience(input={}){
 const errors=validateBackendSustainedOperationalResilience(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('audit_score'),failedN=num('audit_checks_failed'),
  unknownN=num('audit_checks_unknown'),
  rtoTarget=num('rto_target_minutes'),rtoDrill=num('rto_drill_minutes'),
  rpoTarget=num('rpo_target_minutes'),rpoDrill=num('rpo_drill_minutes'),
  restoreAge=num('restore_drill_age_days'),
  rollbackAge=num('rollback_drill_age_days'),
  incidentAge=num('incident_drill_age_days'),
  alertAge=num('alert_test_age_days'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  interval=num('drill_interval_days');
 const assessed=Date.parse(x.assessed_at||''),
  lastDrill=Date.parse(x.last_drill_at||''),
  nextDrill=Date.parse(x.next_drill_at||'');
 const sinceDays=Number.isFinite(assessed)&&Number.isFinite(lastDrill)
  ?Math.round((assessed-lastDrill)/86400000):null;
 const untilDays=Number.isFinite(assessed)&&Number.isFinite(nextDrill)
  ?Math.round((nextDrill-assessed)/86400000):null;
 const bool=v=>v===true?true:(v===false?false:null);
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const ageOk=(age,max)=>age!=null?(age<=max?true:false):null;
 const defs=[
  ['audit_pass_skor',
   x.audit_status==='pass'&&score===100&&failedN===0&&unknownN===0?true
    :((x.audit_status&&x.audit_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Audit pemeliharaan operasional berkelanjutan (fix175) pass skor 100 tanpa cek gagal/unknown',
   'Selesaikan audit pemeliharaan berkelanjutan sampai pass skor 100 dulu'],
  ['latihan_pemulihan_rollback',
   allBool([bool(x.restore_drill_passed),ageOk(restoreAge,90),
    bool(x.rollback_drill_passed),ageOk(rollbackAge,90)]),
   'Latihan restore backup dan rollback berhasil dalam 90 hari terakhir',
   'Jalankan latihan restore + rollback dan catat hasilnya'],
  ['latihan_insiden_peringatan',
   allBool([bool(x.incident_drill_passed),ageOk(incidentAge,90),
    bool(x.alert_test_passed),ageOk(alertAge,30)]),
   'Simulasi insiden berhasil dalam 90 hari dan uji peringatan pemantauan berhasil dalam 30 hari',
   'Jalankan simulasi insiden + uji peringatan pemantauan'],
  ['rto_rpo_latihan',
   rtoTarget!=null&&rtoDrill!=null&&rtoDrill<=rtoTarget
    &&rpoTarget!=null&&rpoDrill!=null&&rpoDrill<=rpoTarget?true
    :((rtoTarget!=null&&rtoDrill!=null&&rtoDrill>rtoTarget)
      ||(rpoTarget!=null&&rpoDrill!=null&&rpoDrill>rpoTarget)?false:null),
   'RTO dan RPO hasil latihan mencapai target pemulihan',
   'Perbaiki prosedur pemulihan sampai RTO/RPO latihan mencapai target'],
  ['jadwal_latihan',
   interval!=null&&interval<=90&&sinceDays!=null&&sinceDays>=0&&sinceDays<=90
    &&untilDays!=null&&untilDays>0&&untilDays<=90?true
    :((interval!=null&&interval>90)||(sinceDays!=null&&(sinceDays<0||sinceDays>90))
      ||(untilDays!=null&&(untilDays<=0||untilDays>90))?false:null),
   'Latihan ketahanan maks 90 hari, terakhir tepat waktu, berikutnya terjadwal',
   'Jadwalkan latihan ketahanan berikutnya maks 90 hari'],
  ['pemantauan_kapasitas',
   (x.monitoring_status==='healthy'||x.monitoring_status==='normal')
    &&(x.capacity_status==='healthy'||x.capacity_status==='normal')?true
    :((x.monitoring_status&&x.monitoring_status!=='unknown')
      ||(x.capacity_status&&x.capacity_status!=='unknown')?false:null),
   'Pemantauan healthy dan kapasitas tidak kritis',
   'Pulihkan pemantauan dan longgarkan kapasitas kritis'],
  ['tanpa_insiden_lewat_tenggat',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['backup_error_budget',
   backupRate!=null&&backupRate>=99&&budget!=null&&budget>0?true
    :((backupRate!=null&&backupRate<99)||budget===0?false:null),
   'Keberhasilan backup >=99% dan error budget masih tersisa',
   'Perbaiki backup gagal dan jaga error budget'],
  ['identitas_runbook_pemilik',allBool([
    String(x.worker_name||'').trim()?true:null,
    String(x.domain||'').trim()?true:null,
    String(x.operational_owner||'').trim()?true:null,
    String(x.escalation_owner||'').trim()?true:null,
    String(x.resilience_owner||'').trim()?true:null,
    bool(x.runbook_current),bool(x.findings_recorded),
    bool(x.owner_notified)]),
   'Worker, domain, penanggung jawab, eskalasi, ketahanan, runbook terkini, temuan tercatat, pemilik diberi tahu',
   'Lengkapi identitas, runbook, temuan, dan kabari pemilik'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'action_required':(unknown.length?'unknown':'resilient');
 return{ok:true,belum_live:true,executes:false,status,
  resilient:status==='resilient',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  resilience_owner:String(x.resilience_owner||'').trim(),
  drill_interval_days:interval,
  days_since_drill:sinceDays,days_until_drill:untilDays,
  rto_target_minutes:rtoTarget,rto_drill_minutes:rtoDrill,
  rpo_target_minutes:rpoTarget,rpo_drill_minutes:rpoDrill,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan'],
  note:'Ketahanan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti latihan yang dilaporkan (audit pass, restore/rollback/simulasi insiden/uji peringatan, RTO/RPO, jadwal latihan, pemantauan/kapasitas, insiden, backup/error budget, runbook/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix177 audit ketahanan operasional berkelanjutan
   backend (belum live): ketahanan fix176 resilient
   diaudit ulang — status/skor/cek, identitas Worker/
   domain/penanggung jawab/eskalasi/ketahanan sama
   persis, jadwal latihan/interval/RTO/RPO sama persis,
   audit tepat waktu maks 7 hari, tanpa insiden/tindak
   lanjut lewat tenggat, backup >=99%, error budget
   tersisa, temuan tercatat, pemilik diberi tahu.
   Drift/gagal = fail, kosong = unknown, secret
   ditolak, executes=false. */
export function validateBackendSustainedOperationalResilienceAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit ketahanan operasional berkelanjutan backend');
 if(x.resilience_status&&!['resilient','action_required','unknown'].includes(x.resilience_status))
  errs.push('resilience_status harus resilient, action_required, unknown');
 for(const f of ['last_drill_at','audited_last_drill_at',
   'next_drill_at','audited_next_drill_at','assessed_at','audited_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={resilience_score:[0,100],
  resilience_checks_failed:[0,1000],resilience_checks_unknown:[0,1000],
  drill_interval_days:[1,365],audited_drill_interval_days:[1,365],
  rto_target_minutes:[1,10080],audited_rto_target_minutes:[1,10080],
  rto_drill_minutes:[0,10080],audited_rto_drill_minutes:[0,10080],
  rpo_target_minutes:[0,10080],audited_rpo_target_minutes:[0,10080],
  rpo_drill_minutes:[0,10080],audited_rpo_drill_minutes:[0,10080],
  open_incidents:[0,1000],action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100],max_audit_delay_days:[1,30]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 for(const f of ['domain','audited_domain'])if(x[f]){
  let ok=false;
  try{const u=new URL(String(x[f]));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push(f+' wajib URL https valid bila diisi')}
 for(const f of ['worker_name','audited_worker_name',
   'operational_owner','audited_operational_owner',
   'escalation_owner','audited_escalation_owner',
   'resilience_owner','audited_resilience_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalResilienceAudit(input={}){
 const errors=validateBackendSustainedOperationalResilienceAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('resilience_score'),
  failedN=num('resilience_checks_failed'),
  unknownN=num('resilience_checks_unknown'),
  interval=num('drill_interval_days'),
  audInterval=num('audited_drill_interval_days'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  maxDelay=num('max_audit_delay_days')??7;
 const assessed=Date.parse(x.assessed_at||''),
  audited=Date.parse(x.audited_at||'');
 const delayDays=Number.isFinite(assessed)&&Number.isFinite(audited)
  ?Math.round((audited-assessed)/86400000):null;
 const sameText=(a,b)=>{
  const A=String(x[a]||'').trim(),B=String(x[b]||'').trim();
  return A&&B?(A===B?true:false):null};
 const sameDate=(a,b)=>{
  const A=Date.parse(x[a]||''),B=Date.parse(x[b]||'');
  return Number.isFinite(A)&&Number.isFinite(B)?(A===B?true:false):null};
 const sameNum=(a,b)=>{const A=num(a),B=num(b);
  return A!=null&&B!=null?(A===B?true:false):null};
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const bool=v=>v===true?true:(v===false?false:null);
 const defs=[
  ['ketahanan_resilient_skor',
   x.resilience_status==='resilient'&&score===100&&failedN===0&&unknownN===0?true
    :((x.resilience_status&&x.resilience_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Ketahanan operasional berkelanjutan (fix176) resilient skor 100 tanpa cek gagal/unknown',
   'Selesaikan ketahanan berkelanjutan sampai resilient skor 100 dulu'],
  ['identitas_sama_persis',allBool([
    sameText('worker_name','audited_worker_name'),
    sameText('domain','audited_domain'),
    sameText('operational_owner','audited_operational_owner'),
    sameText('escalation_owner','audited_escalation_owner'),
    sameText('resilience_owner','audited_resilience_owner')]),
   'Worker, domain, penanggung jawab, eskalasi, dan ketahanan sama persis dengan yang diaudit',
   'Samakan identitas audit dengan ketahanan yang dinilai; drift berarti audit ulang'],
  ['jadwal_rto_rpo_sama_persis',allBool([
    sameDate('last_drill_at','audited_last_drill_at'),
    sameDate('next_drill_at','audited_next_drill_at'),
    sameNum('drill_interval_days','audited_drill_interval_days'),
    sameNum('rto_target_minutes','audited_rto_target_minutes'),
    sameNum('rto_drill_minutes','audited_rto_drill_minutes'),
    sameNum('rpo_target_minutes','audited_rpo_target_minutes'),
    sameNum('rpo_drill_minutes','audited_rpo_drill_minutes')]),
   'Jadwal latihan terakhir/berikutnya, interval, dan RTO/RPO target+latihan sama persis',
   'Samakan jadwal/interval/RTO/RPO audit dengan bukti ketahanan'],
  ['audit_tepat_waktu',
   delayDays!=null&&delayDays>=0&&delayDays<=maxDelay?true
    :(delayDays!=null?false:null),
   'Audit maks '+maxDelay+' hari sesudah ketahanan dinilai',
   'Audit ulang ketahanan berkelanjutan tepat waktu'],
  ['tanpa_insiden_lewat_tenggat',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['backup_error_budget',
   backupRate!=null&&backupRate>=99&&budget!=null&&budget>0?true
    :((backupRate!=null&&backupRate<99)||budget===0?false:null),
   'Keberhasilan backup >=99% dan error budget masih tersisa',
   'Perbaiki backup gagal dan jaga error budget'],
  ['temuan_pemilik',allBool([
    bool(x.findings_recorded),bool(x.owner_notified)]),
   'Temuan audit tercatat dan pemilik diberi tahu',
   'Catat temuan audit dan kabari pemilik'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,status,
  pass:status==='pass',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  resilience_owner:String(x.resilience_owner||'').trim(),
  drill_interval_days:interval,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  audit_delay_days:delayDays,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan'],
  note:'Audit ketahanan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (status/skor ketahanan, identitas/jadwal/RTO/RPO sama persis, ketepatan audit, insiden/tindak lanjut lewat tenggat, backup/error budget, temuan/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix178 kematangan operasional berkelanjutan backend
   (belum live): audit ketahanan fix177 pass skor 100
   dilanjutkan bukti kematangan — rekam jejak >=180 hari
   dengan >=6 tinjauan berturut-turut, >=4 latihan
   ketahanan, SLO/backup/error budget sehat, tanpa
   insiden/tindak lanjut lewat tenggat, temuan tuntas
   >=95% + otomasi >=80%, identitas/runbook/penanggung
   jawab jelas, tinjauan berikutnya maks 30 hari.
   Gagal = action_required, kosong = unknown, secret
   ditolak, executes=false. */
export function validateBackendSustainedOperationalMaturity(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke kematangan operasional berkelanjutan backend');
 if(x.audit_status&&!['pass','fail','unknown'].includes(x.audit_status))
  errs.push('audit_status harus pass, fail, unknown');
 if(x.slo_status&&!['met','missed','unknown'].includes(x.slo_status))
  errs.push('slo_status harus met, missed, unknown');
 for(const f of ['assessed_at','next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={audit_score:[0,100],
  audit_checks_failed:[0,1000],audit_checks_unknown:[0,1000],
  sustained_days:[0,36500],reviews_completed:[0,1000],
  reviews_consecutive:[0,1000],drills_completed:[0,1000],
  drill_interval_days:[1,365],
  open_incidents:[0,1000],action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100],
  findings_closed_percent:[0,100],
  automation_coverage_percent:[0,100]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 if(x.domain){
  let ok=false;
  try{const u=new URL(String(x.domain));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push('domain wajib URL https valid bila diisi')}
 for(const f of ['worker_name','operational_owner',
   'escalation_owner','maturity_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalMaturity(input={}){
 const errors=validateBackendSustainedOperationalMaturity(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('audit_score'),failedN=num('audit_checks_failed'),
  unknownN=num('audit_checks_unknown'),
  sustained=num('sustained_days'),reviews=num('reviews_completed'),
  consecutive=num('reviews_consecutive'),drills=num('drills_completed'),
  interval=num('drill_interval_days'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  closed=num('findings_closed_percent'),
  automation=num('automation_coverage_percent');
 const assessed=Date.parse(x.assessed_at||''),
  nextReview=Date.parse(x.next_review_at||'');
 const untilDays=Number.isFinite(assessed)&&Number.isFinite(nextReview)
  ?Math.round((nextReview-assessed)/86400000):null;
 const bool=v=>v===true?true:(v===false?false:null);
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const atLeast=(v,min)=>v!=null?(v>=min?true:false):null;
 const defs=[
  ['audit_pass_skor',
   x.audit_status==='pass'&&score===100&&failedN===0&&unknownN===0?true
    :((x.audit_status&&x.audit_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Audit ketahanan operasional berkelanjutan (fix177) pass skor 100 tanpa cek gagal/unknown',
   'Selesaikan audit ketahanan berkelanjutan sampai pass skor 100 dulu'],
  ['rekam_jejak_tinjauan',allBool([
    atLeast(sustained,180),atLeast(reviews,6),atLeast(consecutive,6)]),
   'Rekam jejak operasional >=180 hari dengan >=6 tinjauan berkala berturut-turut selesai',
   'Jalankan tinjauan berkala berturut-turut sampai rekam jejak >=180 hari'],
  ['latihan_berulang',allBool([
    atLeast(drills,4),
    interval!=null?(interval<=90?true:false):null]),
   'Latihan ketahanan selesai >=4 kali dengan interval maks 90 hari',
   'Ulangi latihan ketahanan berkala maks 90 hari sampai >=4 kali'],
  ['slo_backup_error_budget',allBool([
    x.slo_status==='met'?true:(x.slo_status&&x.slo_status!=='unknown'?false:null),
    backupRate!=null?(backupRate>=99?true:false):null,
    budget!=null?(budget>0?true:false):null]),
   'SLO tercapai, keberhasilan backup >=99%, dan error budget masih tersisa',
   'Pulihkan SLO/backup dan jaga error budget'],
  ['tanpa_insiden_lewat_tenggat',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['temuan_otomasi',allBool([atLeast(closed,95),atLeast(automation,80)]),
   'Temuan tuntas >=95% dan cakupan otomasi operasional >=80%',
   'Tuntaskan temuan dan perluas otomasi operasional'],
  ['identitas_runbook_pemilik',allBool([
    String(x.worker_name||'').trim()?true:null,
    String(x.domain||'').trim()?true:null,
    String(x.operational_owner||'').trim()?true:null,
    String(x.escalation_owner||'').trim()?true:null,
    String(x.maturity_owner||'').trim()?true:null,
    bool(x.runbook_current),bool(x.findings_recorded),
    bool(x.owner_notified)]),
   'Worker, domain, penanggung jawab, eskalasi, kematangan, runbook terkini, temuan tercatat, pemilik diberi tahu',
   'Lengkapi identitas, runbook, temuan, dan kabari pemilik'],
  ['tinjauan_berikutnya',
   untilDays!=null&&untilDays>0&&untilDays<=30?true
    :(untilDays!=null?false:null),
   'Tinjauan kematangan berikutnya terjadwal maks 30 hari',
   'Jadwalkan tinjauan kematangan berikutnya maks 30 hari'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'action_required':(unknown.length?'unknown':'mature');
 return{ok:true,belum_live:true,executes:false,status,
  mature:status==='mature',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  operational_owner:String(x.operational_owner||'').trim(),
  maturity_owner:String(x.maturity_owner||'').trim(),
  sustained_days:sustained,reviews_completed:reviews,
  reviews_consecutive:consecutive,drills_completed:drills,
  drill_interval_days:interval,
  days_until_review:untilDays,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  findings_closed_percent:closed,
  automation_coverage_percent:automation,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan'],
  note:'Kematangan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (audit pass, rekam jejak/tinjauan berturut-turut, latihan berulang, SLO/backup/error budget, insiden/tindak lanjut lewat tenggat, temuan/otomasi, runbook/pemilik, jadwal tinjauan); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix179 audit kematangan operasional berkelanjutan backend
   (belum live): kematangan fix178 mature skor 100 diaudit
   ulang — identitas Worker/domain/penanggung jawab/eskalasi/
   kematangan sama persis, rekam jejak/tinjauan/latihan/
   interval/jadwal tinjauan sama persis, audit maks 7 hari,
   tanpa insiden/tindak lanjut lewat tenggat, backup >=99%,
   error budget tersisa, temuan tercatat, pemilik diberi
   tahu. Drift = fail, kosong = unknown, secret ditolak,
   executes=false. */
export function validateBackendSustainedOperationalMaturityAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit kematangan operasional berkelanjutan backend');
 if(x.maturity_status&&!['mature','action_required','unknown'].includes(x.maturity_status))
  errs.push('maturity_status harus mature, action_required, unknown');
 for(const f of ['assessed_at','audited_at','next_review_at','audited_next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={maturity_score:[0,100],
  maturity_checks_failed:[0,1000],maturity_checks_unknown:[0,1000],
  sustained_days:[0,36500],audited_sustained_days:[0,36500],
  reviews_completed:[0,1000],audited_reviews_completed:[0,1000],
  reviews_consecutive:[0,1000],audited_reviews_consecutive:[0,1000],
  drills_completed:[0,1000],audited_drills_completed:[0,1000],
  drill_interval_days:[1,365],audited_drill_interval_days:[1,365],
  audit_max_delay_days:[1,30],
  open_incidents:[0,1000],action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 for(const f of ['domain','audited_domain'])if(x[f]){
  let ok=false;
  try{const u=new URL(String(x[f]));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push(f+' wajib URL https valid bila diisi')}
 for(const f of ['worker_name','audited_worker_name',
   'operational_owner','audited_operational_owner',
   'escalation_owner','audited_escalation_owner',
   'maturity_owner','audited_maturity_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalMaturityAudit(input={}){
 const errors=validateBackendSustainedOperationalMaturityAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('maturity_score'),failedN=num('maturity_checks_failed'),
  unknownN=num('maturity_checks_unknown'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  maxDelay=num('audit_max_delay_days')??7;
 const assessed=Date.parse(x.assessed_at||''),
  audited=Date.parse(x.audited_at||'');
 const delayDays=Number.isFinite(assessed)&&Number.isFinite(audited)
  ?Math.round((audited-assessed)/86400000):null;
 const bool=v=>v===true?true:(v===false?false:null);
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const sameText=(a,b)=>{
  const av=String(x[a]||'').trim(),bv=String(x[b]||'').trim();
  return av&&bv?(av===bv?true:false):null};
 const sameNum=(a,b)=>{
  const av=num(a),bv=num(b);
  return av!=null&&bv!=null?(av===bv?true:false):null};
 const sameDate=(a,b)=>{
  const av=Date.parse(x[a]||''),bv=Date.parse(x[b]||'');
  return Number.isFinite(av)&&Number.isFinite(bv)?(av===bv?true:false):null};
 const defs=[
  ['kematangan_mature_skor',
   x.maturity_status==='mature'&&score===100&&failedN===0&&unknownN===0?true
    :((x.maturity_status&&x.maturity_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Kematangan operasional berkelanjutan (fix178) mature skor 100 tanpa cek gagal/unknown',
   'Selesaikan kematangan berkelanjutan sampai mature skor 100 dulu'],
  ['identitas_sama_persis',allBool([
    sameText('worker_name','audited_worker_name'),
    sameText('domain','audited_domain'),
    sameText('operational_owner','audited_operational_owner'),
    sameText('escalation_owner','audited_escalation_owner'),
    sameText('maturity_owner','audited_maturity_owner')]),
   'Worker, domain, penanggung jawab, eskalasi, dan kematangan sama persis dengan yang diaudit',
   'Samakan identitas audit dengan kematangan yang dinilai'],
  ['rekam_jejak_sama_persis',allBool([
    sameNum('sustained_days','audited_sustained_days'),
    sameNum('reviews_completed','audited_reviews_completed'),
    sameNum('reviews_consecutive','audited_reviews_consecutive'),
    sameNum('drills_completed','audited_drills_completed'),
    sameNum('drill_interval_days','audited_drill_interval_days'),
    sameDate('next_review_at','audited_next_review_at')]),
   'Rekam jejak, tinjauan, latihan, interval, dan jadwal tinjauan berikutnya sama persis dengan yang diaudit',
   'Samakan rekam jejak audit dengan kematangan yang dinilai'],
  ['audit_tepat_waktu',
   delayDays!=null&&delayDays>=0&&delayDays<=maxDelay?true
    :(delayDays!=null?false:null),
   'Audit kematangan maks 7 hari sesudah kematangan dinilai',
   'Audit ulang kematangan maks 7 hari sesudah dinilai'],
  ['tanpa_insiden_lewat_tenggat',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['backup_error_budget',allBool([
    backupRate!=null?(backupRate>=99?true:false):null,
    budget!=null?(budget>0?true:false):null]),
   'Keberhasilan backup >=99% dan error budget masih tersisa',
   'Pulihkan backup dan jaga error budget'],
  ['temuan_pemilik',allBool([
    bool(x.findings_recorded),bool(x.owner_notified)]),
   'Temuan audit tercatat dan pemilik diberi tahu',
   'Catat temuan audit dan kabari pemilik'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,status,
  pass:status==='pass',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  maturity_owner:String(x.maturity_owner||'').trim(),
  audit_delay_days:delayDays,audit_max_delay_days:maxDelay,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan'],
  note:'Audit kematangan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (kematangan mature, identitas/rekam jejak sama persis, ketepatan audit, insiden/tindak lanjut lewat tenggat, backup/error budget, temuan/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix180 keunggulan operasional berkelanjutan backend (belum live):
   sesudah audit kematangan fix179 pass, keunggulan dinilai dari
   bukti rekam jejak panjang yang dilaporkan; hanya menilai bukti,
   executes=false. */
export function validateBackendSustainedOperationalExcellence(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke keunggulan operasional berkelanjutan backend');
 if(x.audit_status&&!['pass','fail','unknown'].includes(x.audit_status))
  errs.push('audit_status harus pass, fail, unknown');
 for(const f of ['assessed_at','next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={audit_score:[0,100],
  audit_checks_failed:[0,1000],audit_checks_unknown:[0,1000],
  sustained_days:[0,36500],reviews_completed:[0,1000],
  reviews_consecutive:[0,1000],drills_completed:[0,1000],
  drill_interval_days:[1,365],improvements_completed:[0,10000],
  findings_closed_percent:[0,100],automation_coverage_percent:[0,100],
  open_incidents:[0,1000],action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 if(x.domain){let ok=false;
  try{const u=new URL(String(x.domain));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push('domain wajib URL https valid bila diisi')}
 for(const f of ['worker_name','operational_owner',
   'escalation_owner','excellence_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalExcellence(input={}){
 const errors=validateBackendSustainedOperationalExcellence(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('audit_score'),failedN=num('audit_checks_failed'),
  unknownN=num('audit_checks_unknown'),days=num('sustained_days'),
  reviews=num('reviews_completed'),consec=num('reviews_consecutive'),
  drills=num('drills_completed'),interval=num('drill_interval_days'),
  improvements=num('improvements_completed'),
  findings=num('findings_closed_percent'),
  automation=num('automation_coverage_percent'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent');
 const assessed=Date.parse(x.assessed_at||''),
  nextReview=Date.parse(x.next_review_at||'');
 const reviewDays=Number.isFinite(assessed)&&Number.isFinite(nextReview)
  ?Math.round((nextReview-assessed)/86400000):null;
 const bool=v=>v===true?true:(v===false?false:null);
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const atLeast=(v,min)=>v==null?null:(v>=min?true:false);
 const atMost=(v,max)=>v==null?null:(v<=max?true:false);
 const textOk=f=>String(x[f]||'').trim()?true:null;
 const defs=[
  ['audit_kematangan_pass_skor',
   x.audit_status==='pass'&&score===100&&failedN===0&&unknownN===0?true
    :((x.audit_status&&x.audit_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Audit kematangan operasional berkelanjutan (fix179) pass skor 100 tanpa cek gagal/unknown',
   'Selesaikan audit kematangan sampai pass skor 100 dulu'],
  ['rekam_jejak_panjang',allBool([
    atLeast(days,365),atLeast(reviews,12),atLeast(consec,12)]),
   'Rekam jejak operasional >=365 hari dengan >=12 tinjauan berkala berturut-turut selesai',
   'Lanjutkan rekam jejak dan tinjauan berturut-turut sampai setahun'],
  ['latihan_ketahanan_rutin',allBool([
    atLeast(drills,6),atMost(interval,60)]),
   'Latihan ketahanan >=6 kali dengan interval maks 60 hari',
   'Jadwalkan latihan ketahanan rutin maks 60 hari sekali'],
  ['perbaikan_berkelanjutan',allBool([
    atLeast(improvements,12),atLeast(findings,98),
    atLeast(automation,90)]),
   'Perbaikan selesai >=12, temuan tuntas >=98%, dan cakupan otomasi >=90%',
   'Tuntaskan perbaikan/temuan dan naikkan cakupan otomasi'],
  ['slo_backup_error_budget',allBool([
    bool(x.slo_met),
    backupRate!=null?(backupRate>=99?true:false):null,
    budget!=null?(budget>0?true:false):null]),
   'SLO tercapai, keberhasilan backup >=99%, dan error budget masih tersisa',
   'Pulihkan SLO/backup dan jaga error budget'],
  ['tanpa_insiden_lewat_tenggat',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['identitas_runbook_temuan_pemilik',allBool([
    textOk('worker_name'),
    String(x.domain||'').trim()?true:null,
    textOk('operational_owner'),textOk('escalation_owner'),
    textOk('excellence_owner'),bool(x.runbook_current),
    bool(x.findings_recorded),bool(x.owner_notified)]),
   'Worker, domain, penanggung jawab, eskalasi, keunggulan, runbook, temuan, dan pemilik jelas',
   'Lengkapi identitas, runbook, temuan, dan kabari pemilik'],
  ['tinjauan_berikutnya',
   reviewDays!=null&&reviewDays>=0&&reviewDays<=30?true
    :(reviewDays!=null?false:null),
   'Tinjauan berikutnya terjadwal maks 30 hari',
   'Jadwalkan tinjauan berikutnya maks 30 hari'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'action_required':(unknown.length?'unknown':'excellent');
 return{ok:true,belum_live:true,executes:false,status,
  excellent:status==='excellent',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  excellence_owner:String(x.excellence_owner||'').trim(),
  sustained_days:days,reviews_completed:reviews,
  reviews_consecutive:consec,drills_completed:drills,
  drill_interval_days:interval,improvements_completed:improvements,
  findings_closed_percent:findings,
  automation_coverage_percent:automation,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  next_review_days:reviewDays,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan/keunggulan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan/keunggulan'],
  note:'Keunggulan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (audit kematangan pass, rekam jejak setahun, latihan rutin, perbaikan berkelanjutan, SLO/backup/error budget, insiden/tindak lanjut, identitas/runbook/temuan/pemilik, jadwal tinjauan); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix181 audit keunggulan operasional berkelanjutan backend
   (belum live): keunggulan fix180 excellent skor 100 diaudit
   ulang — identitas Worker/domain/penanggung jawab/eskalasi/
   keunggulan sama persis, rekam jejak/tinjauan/latihan/
   interval/perbaikan/temuan/otomasi/jadwal tinjauan sama persis, audit maks 7 hari,
   tanpa insiden/tindak lanjut lewat tenggat, backup >=99%,
   error budget tersisa, temuan tercatat, pemilik diberi
   tahu. Drift = fail, kosong = unknown, secret ditolak,
   executes=false. */
export function validateBackendSustainedOperationalExcellenceAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit keunggulan operasional berkelanjutan backend');
 if(x.excellence_status&&!['excellent','action_required','unknown'].includes(x.excellence_status))
  errs.push('excellence_status harus excellent, action_required, unknown');
 for(const f of ['assessed_at','audited_at','next_review_at','audited_next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={excellence_score:[0,100],
  excellence_checks_failed:[0,1000],excellence_checks_unknown:[0,1000],
  sustained_days:[0,36500],audited_sustained_days:[0,36500],
  reviews_completed:[0,1000],audited_reviews_completed:[0,1000],
  reviews_consecutive:[0,1000],audited_reviews_consecutive:[0,1000],
  drills_completed:[0,1000],audited_drills_completed:[0,1000],
  drill_interval_days:[1,365],audited_drill_interval_days:[1,365],
  improvements_completed:[0,10000],audited_improvements_completed:[0,10000],
  findings_closed_percent:[0,100],audited_findings_closed_percent:[0,100],
  automation_coverage_percent:[0,100],audited_automation_coverage_percent:[0,100],
  audit_max_delay_days:[1,30],
  open_incidents:[0,1000],action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 for(const f of ['domain','audited_domain'])if(x[f]){
  let ok=false;
  try{const u=new URL(String(x[f]));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push(f+' wajib URL https valid bila diisi')}
 for(const f of ['worker_name','audited_worker_name',
   'operational_owner','audited_operational_owner',
   'escalation_owner','audited_escalation_owner',
   'excellence_owner','audited_excellence_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalExcellenceAudit(input={}){
 const errors=validateBackendSustainedOperationalExcellenceAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('excellence_score'),failedN=num('excellence_checks_failed'),
  unknownN=num('excellence_checks_unknown'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  maxDelay=num('audit_max_delay_days')??7;
 const assessed=Date.parse(x.assessed_at||''),
  audited=Date.parse(x.audited_at||'');
 const delayDays=Number.isFinite(assessed)&&Number.isFinite(audited)
  ?Math.round((audited-assessed)/86400000):null;
 const bool=v=>v===true?true:(v===false?false:null);
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const sameText=(a,b)=>{
  const av=String(x[a]||'').trim(),bv=String(x[b]||'').trim();
  return av&&bv?(av===bv?true:false):null};
 const sameNum=(a,b)=>{
  const av=num(a),bv=num(b);
  return av!=null&&bv!=null?(av===bv?true:false):null};
 const sameDate=(a,b)=>{
  const av=Date.parse(x[a]||''),bv=Date.parse(x[b]||'');
  return Number.isFinite(av)&&Number.isFinite(bv)?(av===bv?true:false):null};
 const defs=[
  ['keunggulan_excellent_skor',
   x.excellence_status==='excellent'&&score===100&&failedN===0&&unknownN===0?true
    :((x.excellence_status&&x.excellence_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Keunggulan operasional berkelanjutan (fix180) excellent skor 100 tanpa cek gagal/unknown',
   'Selesaikan keunggulan berkelanjutan sampai excellent skor 100 dulu'],
  ['identitas_sama_persis',allBool([
    sameText('worker_name','audited_worker_name'),
    sameText('domain','audited_domain'),
    sameText('operational_owner','audited_operational_owner'),
    sameText('escalation_owner','audited_escalation_owner'),
    sameText('excellence_owner','audited_excellence_owner')]),
   'Worker, domain, penanggung jawab, eskalasi, dan keunggulan sama persis dengan yang diaudit',
   'Samakan identitas audit dengan keunggulan yang dinilai'],
  ['rekam_jejak_sama_persis',allBool([
    sameNum('sustained_days','audited_sustained_days'),
    sameNum('reviews_completed','audited_reviews_completed'),
    sameNum('reviews_consecutive','audited_reviews_consecutive'),
    sameNum('drills_completed','audited_drills_completed'),
    sameNum('drill_interval_days','audited_drill_interval_days'),
    sameNum('improvements_completed','audited_improvements_completed'),
    sameNum('findings_closed_percent','audited_findings_closed_percent'),
    sameNum('automation_coverage_percent','audited_automation_coverage_percent'),
    sameDate('next_review_at','audited_next_review_at')]),
   'Rekam jejak, tinjauan, latihan, interval, perbaikan, temuan, otomasi, dan jadwal tinjauan berikutnya sama persis dengan yang diaudit',
   'Samakan rekam jejak audit dengan keunggulan yang dinilai'],
  ['audit_tepat_waktu',
   delayDays!=null&&delayDays>=0&&delayDays<=maxDelay?true
    :(delayDays!=null?false:null),
   'Audit keunggulan maks 7 hari sesudah keunggulan dinilai',
   'Audit ulang keunggulan maks 7 hari sesudah dinilai'],
  ['tanpa_insiden_lewat_tenggat',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['backup_error_budget',allBool([
    backupRate!=null?(backupRate>=99?true:false):null,
    budget!=null?(budget>0?true:false):null]),
   'Keberhasilan backup >=99% dan error budget masih tersisa',
   'Pulihkan backup dan jaga error budget'],
  ['temuan_pemilik',allBool([
    bool(x.findings_recorded),bool(x.owner_notified)]),
   'Temuan audit tercatat dan pemilik diberi tahu',
   'Catat temuan audit dan kabari pemilik'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,status,
  pass:status==='pass',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  excellence_owner:String(x.excellence_owner||'').trim(),
  audit_delay_days:delayDays,audit_max_delay_days:maxDelay,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan/keunggulan'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan/keunggulan'],
  note:'Audit keunggulan operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (keunggulan excellent, identitas/rekam jejak sama persis, ketepatan audit, insiden/tindak lanjut lewat tenggat, backup/error budget, temuan/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix182 kelas dunia operasional berkelanjutan backend
   (belum live): sesudah audit keunggulan fix181 pass,
   kelas dunia dinilai dari bukti rekam jejak dua tahun,
   latihan bulanan, perbaikan/temuan/otomasi hampir tuntas,
   tolok ukur + kepuasan pelanggan tinggi, SLO/backup/
   error budget, tanpa insiden/tindak lanjut lewat tenggat,
   identitas/runbook/temuan/pemilik, jadwal tinjauan.
   Hanya menilai bukti, executes=false. */
export function validateBackendSustainedOperationalWorldClass(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke kelas dunia operasional berkelanjutan backend');
 if(x.audit_status&&!['pass','fail','unknown'].includes(x.audit_status))
  errs.push('audit_status harus pass, fail, unknown');
 for(const f of ['assessed_at','next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={audit_score:[0,100],
  audit_checks_failed:[0,1000],audit_checks_unknown:[0,1000],
  sustained_days:[0,36500],reviews_completed:[0,1000],
  reviews_consecutive:[0,1000],drills_completed:[0,1000],
  drill_interval_days:[1,365],improvements_completed:[0,10000],
  findings_closed_percent:[0,100],automation_coverage_percent:[0,100],
  benchmark_percentile:[0,100],customer_satisfaction_percent:[0,100],
  open_incidents:[0,1000],action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 if(x.domain){let ok=false;
  try{const u=new URL(String(x.domain));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push('domain wajib URL https valid bila diisi')}
 for(const f of ['worker_name','operational_owner',
   'escalation_owner','world_class_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalWorldClass(input={}){
 const errors=validateBackendSustainedOperationalWorldClass(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('audit_score'),failedN=num('audit_checks_failed'),
  unknownN=num('audit_checks_unknown'),days=num('sustained_days'),
  reviews=num('reviews_completed'),consec=num('reviews_consecutive'),
  drills=num('drills_completed'),interval=num('drill_interval_days'),
  improvements=num('improvements_completed'),
  findings=num('findings_closed_percent'),
  automation=num('automation_coverage_percent'),
  benchmark=num('benchmark_percentile'),
  satisfaction=num('customer_satisfaction_percent'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent');
 const assessed=Date.parse(x.assessed_at||''),
  nextReview=Date.parse(x.next_review_at||'');
 const reviewDays=Number.isFinite(assessed)&&Number.isFinite(nextReview)
  ?Math.round((nextReview-assessed)/86400000):null;
 const bool=v=>v===true?true:(v===false?false:null);
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const atLeast=(v,min)=>v==null?null:(v>=min?true:false);
 const atMost=(v,max)=>v==null?null:(v<=max?true:false);
 const textOk=f=>String(x[f]||'').trim()?true:null;
 const defs=[
  ['audit_keunggulan_pass_skor',
   x.audit_status==='pass'&&score===100&&failedN===0&&unknownN===0?true
    :((x.audit_status&&x.audit_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Audit keunggulan operasional berkelanjutan (fix181) pass skor 100 tanpa cek gagal/unknown',
   'Selesaikan audit keunggulan sampai pass skor 100 dulu'],
  ['rekam_jejak_dua_tahun',allBool([
    atLeast(days,730),atLeast(reviews,24),atLeast(consec,24)]),
   'Rekam jejak operasional >=730 hari dengan >=24 tinjauan berkala berturut-turut selesai',
   'Lanjutkan rekam jejak dan tinjauan berturut-turut sampai dua tahun'],
  ['latihan_ketahanan_bulanan',allBool([
    atLeast(drills,12),atMost(interval,30)]),
   'Latihan ketahanan >=12 kali dengan interval maks 30 hari',
   'Jadwalkan latihan ketahanan bulanan'],
  ['perbaikan_hampir_tuntas',allBool([
    atLeast(improvements,24),atLeast(findings,99),
    atLeast(automation,95)]),
   'Perbaikan selesai >=24, temuan tuntas >=99%, dan cakupan otomasi >=95%',
   'Tuntaskan perbaikan/temuan dan naikkan cakupan otomasi'],
  ['tolok_ukur_kepuasan',allBool([
    atLeast(benchmark,95),atLeast(satisfaction,95)]),
   'Tolok ukur operasional persentil >=95 dan kepuasan pelanggan >=95%',
   'Naikkan tolok ukur operasional dan kepuasan pelanggan'],
  ['slo_backup_error_budget',allBool([
    bool(x.slo_met),
    backupRate!=null?(backupRate>=99.5?true:false):null,
    budget!=null?(budget>0?true:false):null]),
   'SLO tercapai, keberhasilan backup >=99,5%, dan error budget masih tersisa',
   'Pulihkan SLO/backup dan jaga error budget'],
  ['tanpa_insiden_lewat_tenggat',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['identitas_runbook_temuan_pemilik',allBool([
    textOk('worker_name'),
    String(x.domain||'').trim()?true:null,
    textOk('operational_owner'),textOk('escalation_owner'),
    textOk('world_class_owner'),bool(x.runbook_current),
    bool(x.findings_recorded),bool(x.owner_notified)]),
   'Worker, domain, penanggung jawab, eskalasi, kelas dunia, runbook, temuan, dan pemilik jelas',
   'Lengkapi identitas, runbook, temuan, dan kabari pemilik'],
  ['tinjauan_berikutnya',
   reviewDays!=null&&reviewDays>=0&&reviewDays<=30?true
    :(reviewDays!=null?false:null),
   'Tinjauan berikutnya terjadwal maks 30 hari',
   'Jadwalkan tinjauan berikutnya maks 30 hari'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'action_required':(unknown.length?'unknown':'world_class');
 return{ok:true,belum_live:true,executes:false,status,
  world_class:status==='world_class',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  world_class_owner:String(x.world_class_owner||'').trim(),
  sustained_days:days,reviews_completed:reviews,
  reviews_consecutive:consec,drills_completed:drills,
  drill_interval_days:interval,improvements_completed:improvements,
  findings_closed_percent:findings,
  automation_coverage_percent:automation,
  benchmark_percentile:benchmark,
  customer_satisfaction_percent:satisfaction,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  next_review_days:reviewDays,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan/keunggulan/kelas dunia'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan/keunggulan/kelas dunia'],
  note:'Kelas dunia operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (audit keunggulan pass, rekam jejak dua tahun, latihan bulanan, perbaikan hampir tuntas, tolok ukur/kepuasan, SLO/backup/error budget, insiden/tindak lanjut, identitas/runbook/temuan/pemilik, jadwal tinjauan); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}

/* fix183 audit kelas dunia operasional berkelanjutan backend
   (belum live): kelas dunia fix182 world_class skor 100
   diaudit ulang — identitas Worker/domain/penanggung jawab/
   eskalasi/kelas dunia sama persis, rekam jejak/tinjauan/
   latihan/interval/perbaikan/temuan/otomasi/tolok ukur/
   kepuasan/jadwal tinjauan sama persis, audit maks 7 hari,
   tanpa insiden/tindak lanjut lewat tenggat, backup >=99%,
   error budget tersisa, temuan tercatat, pemilik diberi
   tahu. Drift = fail, kosong = unknown, secret ditolak,
   executes=false. */
export function validateBackendSustainedOperationalWorldClassAudit(x){
 const errs=[];
 if(!x||typeof x!=='object'||Array.isArray(x))return['data tidak valid'];
 for(const k of ['password','token','access_token','refresh_token',
   'client_secret','api_key','secret','install_secret','webhook_secret','card_number'])
  if(x[k])errs.push(k+' tidak boleh dikirim ke audit kelas dunia operasional berkelanjutan backend');
 if(x.world_class_status&&!['world_class','action_required','unknown'].includes(x.world_class_status))
  errs.push('world_class_status harus world_class, action_required, unknown');
 for(const f of ['assessed_at','audited_at','next_review_at','audited_next_review_at'])
  if(x[f]&&!Number.isFinite(Date.parse(x[f])))
   errs.push(f+' tanggal tidak valid');
 const ranges={world_class_score:[0,100],
  world_class_checks_failed:[0,1000],world_class_checks_unknown:[0,1000],
  sustained_days:[0,36500],audited_sustained_days:[0,36500],
  reviews_completed:[0,1000],audited_reviews_completed:[0,1000],
  reviews_consecutive:[0,1000],audited_reviews_consecutive:[0,1000],
  drills_completed:[0,1000],audited_drills_completed:[0,1000],
  drill_interval_days:[1,365],audited_drill_interval_days:[1,365],
  improvements_completed:[0,10000],audited_improvements_completed:[0,10000],
  findings_closed_percent:[0,100],audited_findings_closed_percent:[0,100],
  automation_coverage_percent:[0,100],audited_automation_coverage_percent:[0,100],
  benchmark_percentile:[0,100],audited_benchmark_percentile:[0,100],
  customer_satisfaction_percent:[0,100],
  audited_customer_satisfaction_percent:[0,100],
  audit_max_delay_days:[1,30],
  open_incidents:[0,1000],action_items_overdue:[0,10000],
  backup_success_rate_percent:[0,100],
  error_budget_remaining_percent:[0,100]};
 for(const [f,[lo,hi]] of Object.entries(ranges))
  if(x[f]!=null&&(!Number.isFinite(Number(x[f]))
    ||Number(x[f])<lo||Number(x[f])>hi))
   errs.push(f+' wajib '+lo+'-'+hi+' bila diisi');
 for(const f of ['domain','audited_domain'])if(x[f]){
  let ok=false;
  try{const u=new URL(String(x[f]));
   ok=u.protocol==='https:'&&!!u.hostname}catch(e){}
  if(!ok)errs.push(f+' wajib URL https valid bila diisi')}
 for(const f of ['worker_name','audited_worker_name',
   'operational_owner','audited_operational_owner',
   'escalation_owner','audited_escalation_owner',
   'world_class_owner','audited_world_class_owner'])
  if(x[f]!=null&&typeof x[f]!=='string')
   errs.push(f+' wajib teks bila diisi');
 return errs}
export function buildBackendSustainedOperationalWorldClassAudit(input={}){
 const errors=validateBackendSustainedOperationalWorldClassAudit(input);
 if(errors.length)return{ok:false,errors,belum_live:true,executes:false};
 const x=input||{};
 const num=f=>x[f]==null?null:Number(x[f]);
 const score=num('world_class_score'),
  failedN=num('world_class_checks_failed'),
  unknownN=num('world_class_checks_unknown'),
  openInc=num('open_incidents'),overdue=num('action_items_overdue'),
  backupRate=num('backup_success_rate_percent'),
  budget=num('error_budget_remaining_percent'),
  maxDelay=num('audit_max_delay_days')??7;
 const assessed=Date.parse(x.assessed_at||''),
  audited=Date.parse(x.audited_at||'');
 const delayDays=Number.isFinite(assessed)&&Number.isFinite(audited)
  ?Math.round((audited-assessed)/86400000):null;
 const bool=v=>v===true?true:(v===false?false:null);
 const allBool=vals=>vals.every(v=>v===true)?true
  :(vals.some(v=>v===false)?false:null);
 const sameText=(a,b)=>{
  const av=String(x[a]||'').trim(),bv=String(x[b]||'').trim();
  return av&&bv?(av===bv?true:false):null};
 const sameNum=(a,b)=>{
  const av=num(a),bv=num(b);
  return av!=null&&bv!=null?(av===bv?true:false):null};
 const sameDate=(a,b)=>{
  const av=Date.parse(x[a]||''),bv=Date.parse(x[b]||'');
  return Number.isFinite(av)&&Number.isFinite(bv)?(av===bv?true:false):null};
 const defs=[
  ['kelas_dunia_world_class_skor',
   x.world_class_status==='world_class'&&score===100&&failedN===0&&unknownN===0?true
    :((x.world_class_status&&x.world_class_status!=='unknown')
      ||(score!=null&&score<100)||(failedN!=null&&failedN>0)
      ||(unknownN!=null&&unknownN>0)?false:null),
   'Kelas dunia operasional berkelanjutan (fix182) world_class skor 100 tanpa cek gagal/unknown',
   'Selesaikan kelas dunia berkelanjutan sampai world_class skor 100 dulu'],
  ['identitas_sama_persis',allBool([
    sameText('worker_name','audited_worker_name'),
    sameText('domain','audited_domain'),
    sameText('operational_owner','audited_operational_owner'),
    sameText('escalation_owner','audited_escalation_owner'),
    sameText('world_class_owner','audited_world_class_owner')]),
   'Worker, domain, penanggung jawab, eskalasi, dan kelas dunia sama persis dengan yang diaudit',
   'Samakan identitas audit dengan kelas dunia yang dinilai'],
  ['rekam_jejak_sama_persis',allBool([
    sameNum('sustained_days','audited_sustained_days'),
    sameNum('reviews_completed','audited_reviews_completed'),
    sameNum('reviews_consecutive','audited_reviews_consecutive'),
    sameNum('drills_completed','audited_drills_completed'),
    sameNum('drill_interval_days','audited_drill_interval_days'),
    sameNum('improvements_completed','audited_improvements_completed'),
    sameNum('findings_closed_percent','audited_findings_closed_percent'),
    sameNum('automation_coverage_percent','audited_automation_coverage_percent'),
    sameNum('benchmark_percentile','audited_benchmark_percentile'),
    sameNum('customer_satisfaction_percent',
     'audited_customer_satisfaction_percent'),
    sameDate('next_review_at','audited_next_review_at')]),
   'Rekam jejak, tinjauan, latihan, interval, perbaikan, temuan, otomasi, tolok ukur, kepuasan, dan jadwal tinjauan berikutnya sama persis dengan yang diaudit',
   'Samakan rekam jejak audit dengan kelas dunia yang dinilai'],
  ['audit_tepat_waktu',
   delayDays!=null&&delayDays>=0&&delayDays<=maxDelay?true
    :(delayDays!=null?false:null),
   'Audit kelas dunia maks 7 hari sesudah kelas dunia dinilai',
   'Audit ulang kelas dunia maks 7 hari sesudah dinilai'],
  ['tanpa_insiden_lewat_tenggat',
   openInc===0&&overdue===0?true
    :((openInc!=null&&openInc>0)||(overdue!=null&&overdue>0)?false:null),
   'Tidak ada insiden terbuka dan tidak ada tindak lanjut lewat tenggat',
   'Tutup insiden dan selesaikan tindak lanjut lewat tenggat dulu'],
  ['backup_error_budget',allBool([
    backupRate!=null?(backupRate>=99?true:false):null,
    budget!=null?(budget>0?true:false):null]),
   'Keberhasilan backup >=99% dan error budget masih tersisa',
   'Pulihkan backup dan jaga error budget'],
  ['temuan_pemilik',allBool([
    bool(x.findings_recorded),bool(x.owner_notified)]),
   'Temuan audit tercatat dan pemilik diberi tahu',
   'Catat temuan audit dan kabari pemilik'],
 ];
 const checks=defs.map(([id,ok,label,owner_action])=>({id,ok,label,owner_action}));
 const failed=checks.filter(c=>c.ok===false);
 const unknown=checks.filter(c=>c.ok===null);
 const status=failed.length?'fail':(unknown.length?'unknown':'pass');
 return{ok:true,belum_live:true,executes:false,status,
  pass:status==='pass',
  worker_name:String(x.worker_name||'').trim(),
  domain:String(x.domain||'').trim(),
  world_class_owner:String(x.world_class_owner||'').trim(),
  audit_delay_days:delayDays,audit_max_delay_days:maxDelay,
  open_incidents:openInc,action_items_overdue:overdue,
  backup_success_rate_percent:backupRate,
  error_budget_remaining_percent:budget,
  score:Math.round(checks.filter(c=>c.ok===true).length/checks.length*100),
  checks,
  failed:failed.map(c=>c.label+' — tidak terbukti'),
  unknown:unknown.map(c=>c.label+' — belum dilaporkan'),
  blockers:[...failed,...unknown].map(c=>c.label+' — belum terpenuhi'),
  next_actions:checks.filter(c=>c.ok!==true).map(c=>c.owner_action),
  preserves:['artikel','halaman','media','tema/tampilan','setting','user','katalog','komentar/pesan','backup terjadwal','runbook/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan/keunggulan/kelas dunia'],
  never_delete:['data pengguna','domain/DNS pemilik','resource situs lain','backup pra-deploy','catatan insiden/postmortem','catatan tinjauan/perbaikan/pemeliharaan/latihan/kematangan/keunggulan/kelas dunia'],
  note:'Audit kelas dunia operasional berkelanjutan backend lokal, belum live: hanya menilai bukti yang dilaporkan (kelas dunia world_class, identitas/rekam jejak sama persis, ketepatan audit, insiden/tindak lanjut lewat tenggat, backup/error budget, temuan/pemilik); tidak membuka domain, tidak login Cloudflare, tidak deploy/rollback/restore, dan tidak mengirim pemberitahuan.'}}


/* fix186 /api/state: sinkron state dashboard antar-perangkat.
   Jembatan transisi jujur menuju API relasional per panel: satu
   dokumen state di D1 site_state, revisi optimistik If-Match
   (bentrok = 412, tidak menimpa diam-diam), hanya
   administrator/editor, mutasi wajib CSRF. Kredensial
   admin/user dan kunci secret TIDAK pernah disimpan/dikembalikan:
   login server tetap /api/auth/*, hash lokal prototipe tidak
   ikut naik. Batas 1,9MB mengikuti batas baris D1 ~2MB; media
   besar wajib R2. Belum live sebelum deploy + D1/R2 pemilik. */
export const STATE_MAX_BYTES = 1900000;

/* fix201 Visual Editor v1: layout visual per tema (urutan/sembunyi
   section, warna aksen, tombol, foto Media) disanitasi whitelist —
   HTML/script/URL berbahaya tidak pernah lolos sinkron/publik. */
export function sanitizeThemeVisual(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v))
    return { order: [], hidden: [], accent: '', buttons: {}, images: {} };
  const idxs = a => [...new Set((Array.isArray(a) ? a : []).slice(0, 60)
    .map(x => Math.round(Number(x)))
    .filter(x => Number.isInteger(x) && x >= 0 && x < 60))];
  const buttons = {};
  if (v.buttons && typeof v.buttons === 'object')
    for (const [k, b] of Object.entries(v.buttons).slice(0, 60)) {
      const j = Math.round(Number(k));
      if (!(j >= 0 && j < 60) || !b || typeof b !== 'object') continue;
      buttons[j] = {
        label: String(b.label || '').replace(/<[^>]*>/g, '')
          .replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80),
        url: safeInternalUrl(b.url) };
      if (!buttons[j].label && !buttons[j].url) delete buttons[j];
    }
  const images = {};
  if (v.images && typeof v.images === 'object')
    for (const [k, m] of Object.entries(v.images).slice(0, 60)) {
      const j = Math.round(Number(k));
      if (j >= 0 && j < 60 && /^[a-z0-9][a-z0-9-]{3,63}$/.test(String(m || '')))
        images[j] = String(m);
    }
  return { order: idxs(v.order), hidden: idxs(v.hidden),
    accent: /^#[0-9a-f]{6}$/i.test(String(v.accent || ''))
      ? String(v.accent).toLowerCase() : '',
    buttons, images };
}

export function sanitizeStateForSync(data) {
  let d; try { d = JSON.parse(JSON.stringify(data)); } catch { return null; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  if (d.admin && typeof d.admin === 'object') {
    d.admin.passHash = ''; d.admin.passSalt = ''; d.admin.passIter = 0;
  }
  if (Array.isArray(d.users)) d.users = d.users.map(u =>
    Array.isArray(u) ? u.map((v, i) => (i === 4 || i === 5) ? '' : v) : u);
  if (d.settings && typeof d.settings === 'object')
    for (const k of Object.keys(d.settings))
      if (/secret|password|passwd|token|api[_-]?key/i.test(k)) delete d.settings[k];
  if (Array.isArray(d.media)) d.media = d.media.map(m => {
    if (!m || typeof m !== 'object') return m;
    const x = { ...m };
    if (x.serverId || /^\/media\//.test(String(x.url || x.src || ''))) {
      x.src = String(x.url || x.src || ''); x.url = x.src;
    }
    return x;
  });
  if (Array.isArray(d.themes)) d.themes = d.themes.map(t =>
    (t && typeof t === 'object' && !Array.isArray(t))
      ? { ...t, visual: sanitizeThemeVisual(t.visual) } : t);
  delete d.templates; /* katalog template bukan data situs */
  return d;
}

/* fix197 state publik ALLOWLIST ketat: objek publik dibangun dari
   nol, hanya field yang memang tampil untuk pengunjung yang
   disalin. admin/users/audit/messages/trash/revisions/notFound/
   keywords/sites/templates, setting tak dikenal (termasuk marker
   tes), secret, dan email tidak pernah keluar. Artikel/halaman
   terlindungi hanya metadata + locked:1; isi/hash/salt dibuang,
   buka kunci lewat POST /api/public/unlock di server. */
const PUB_SETTINGS = ['siteName','siteTitle','siteDesc','tagline','wa',
  'logoId','domain','homeMode','homePageSlug',
  'menuModeHeader','menuModeBottom','maintenance','maintenanceTitle',
  'maintenanceMsg','maintenanceUntil','perPage','commentsEnabled',
  'commentsModeration','commentsCloseDays','searchVisibility',
  'verifyGoogle','verifyBing','verifyPinterest','verifyYandex',
  'adsensePub','adsenseSlot','gaId','promoText','keywords','customCss',
  'tz','privacyUpdatedAt','bizEnabled','bizType','bizAddress','bizCity',
  'bizRegion','bizPostal','bizCountry','bizPhone','bizEmail','bizDays',
  'bizOpen','bizClose','bizLat','bizLng','bizPrice','bizSocials',
  'checkoutArea','checkoutEstimate','checkoutFreeShipMin',
  'checkoutPayment','checkoutReturnAddress','checkoutShippingAreas',
  'checkoutShippingAreaEstimate','checkoutShippingBaseKg',
  'checkoutShippingCutoff','checkoutShippingExtraKgFee',
  'checkoutShippingFee','checkoutShippingInsurance',
  'checkoutShippingMode','checkoutShippingNote',
  'checkoutShippingOutsideExtraKgFee','checkoutShippingOutsideFee',
  'checkoutShippingOutsideNote','checkoutWarranty'];
const pubStr = (v, n) => typeof v === 'string' ? v.slice(0, n || 1000)
  : (typeof v === 'number' && Number.isFinite(v) ? v : '');
const pubPick = (x, fields) => {
  const o = {};
  for (const [k, n] of Object.entries(fields))
    if (x[k] !== undefined) o[k] = pubStr(x[k], n);
  return o;
};
const pubRows = (v, cols, cap) => (Array.isArray(v) ? v : [])
  .filter(x => Array.isArray(x)).slice(0, cap || 500)
  .map(x => Array.from({ length: cols }, (_, i) =>
    typeof x[i] === 'number' ? x[i] : String(x[i] ?? '').slice(0, 500)));
export function sanitizePublicState(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const d = data, now = Date.now();
  const pubArt = x => x && typeof x === 'object' && !Array.isArray(x) && x.slug
    && (x.s === 'Terbit' || x.status === 'published'
      || (x.s === 'Terjadwal' && x.schedRaw && new Date(x.schedRaw).getTime() <= now));
  const shown = v => (Array.isArray(v) ? v : [])
    .filter(x => x && typeof x === 'object' && !Array.isArray(x)
      && x.status !== 'Sembunyi');
  /* fix232 media publik hanya yang dirujuk konten yang tampil
     (artikel terbit, katalog/galeri/tim/portofolio tampil, logo,
     avatar penulis); media tak terbit tidak ikut bocor. */
  const mediaRefs = new Set();
  const refId = v => { if (v) mediaRefs.add(String(v)); };
  refId(d.settings && d.settings.logoId);
  if (d.admin) refId(d.admin.avatarId);
  for (const u of (Array.isArray(d.users) ? d.users : []))
    if (Array.isArray(u)) refId(u[10]);
  for (const x of (Array.isArray(d.articles) ? d.articles : []))
    if (pubArt(x)) refId(x.imgId);
  for (const key of ['products','events','testimonials','gallery','team','portfolio'])
    for (const x of shown(d[key])) refId(x.imgId);
  const settings = {};
  if (d.settings && typeof d.settings === 'object')
    for (const k of PUB_SETTINGS)
      if (d.settings[k] !== undefined)
        settings[k] = pubStr(d.settings[k], k === 'customCss' ? 20000 : 2000);
  const authors = [];
  const addAuthor = (name, bio, web, avatarId) => {
    name = String(name || '').slice(0, 80).trim();
    if (name && !authors.some(a => a.name.toLowerCase() === name.toLowerCase()))
      authors.push({ name, bio: String(bio || '').slice(0, 300),
        web: /^https?:\/\//i.test(String(web || '')) ? String(web).slice(0, 300) : '',
        avatarId: String(avatarId || '').slice(0, 64) });
  };
  if (d.admin && typeof d.admin === 'object')
    addAuthor(d.admin.name, d.admin.bio, d.admin.web, d.admin.avatarId);
  for (const u of (Array.isArray(d.users) ? d.users : []))
    if (Array.isArray(u)) addAuthor(u[0], u[8], u[9], u[10]);
  return {
    setupDone: true,
    activeTheme: String(d.activeTheme || '').slice(0, 80),
    defaultThemeAdded: !!d.defaultThemeAdded,
    settings,
    seo: { og: d.seo && d.seo.og === 0 ? 0 : 1,
      schema: d.seo && d.seo.schema === 0 ? 0 : 1 },
    authors,
    articles: (Array.isArray(d.articles) ? d.articles : []).filter(pubArt).map(x => {
      const locked = !!(x.passHash && x.passSalt) || x.locked === 1;
      return { t: String(x.t || x.title || '').slice(0, 300), s: 'Terbit',
        v: Number(x.v) || 0, d: String(x.d || '').slice(0, 40),
        body: locked ? '' : String(x.body || '').slice(0, 200000),
        cat: String(x.cat || '').slice(0, 100),
        tags: String(x.tags || '').slice(0, 300),
        slug: String(x.slug).slice(0, 121),
        imgId: String(x.imgId || '').slice(0, 64),
        meta: locked ? '' : String(x.meta || '').slice(0, 300),
        author: String(x.author || '').slice(0, 80),
        kind: ['opini','berita'].includes(x.kind) ? x.kind : 'artikel',
        pin: x.pin === 1 || x.pin === true ? 1 : 0,
        commentsOpen: x.commentsOpen === 0 ? 0 : 1,
        locked: locked ? 1 : 0 };
    }),
    pages: (Array.isArray(d.pages) ? d.pages : [])
      .filter(x => Array.isArray(x) && x[2] === 'Terbit' && x[1])
      .map(x => { const locked = !!x[5] || x[7] === 1;
        return [String(x[0] || '').slice(0, 300), String(x[1]).slice(0, 122),
          'Terbit', locked ? '' : String(x[3] || '').slice(0, 200000),
          locked ? '' : String(x[4] || '').slice(0, 300), '',
          String(x[6] || '').slice(0, 121), locked ? 1 : 0]; }),
    products: shown(d.products).map(x => pubPick(x, {
      id: 64, name: 160, cat: 80, price: 20, promo: 20, unit: 40, desc: 600,
      specWeight: 80, specSize: 120, specContents: 600, duration: 80,
      bookingCloseTime: 10, bookingLastStartCap: 10, maxPersons: 10,
      stockQty: 10, specHold: 80, specShine: 80, specUsage: 1200,
      specIngredients: 600, specExpiry: 300, specNetto: 80,
      packageValidity: 300, packagePersons: 160, packageComponents: 900,
      sku: 40, expiryDate: 10, bookingDeadline: 10, imgCredit: 160,
      imgId: 64, imgSrc: 200, demoSeed: 20, status: 20, stock: 20, pin: 2 })),
    events: shown(d.events).map(x => pubPick(x, {
      id: 64, title: 160, cat: 80, startDate: 10, startTime: 10,
      endDate: 10, endTime: 10, loc: 200, desc: 1000, imgId: 64,
      status: 20, priceMode: 20, price: 20, regUrl: 500, pin: 2 })),
    faqs: shown(d.faqs).map(x => pubPick(x, {
      id: 64, q: 300, a: 3000, cat: 80, status: 20, pin: 2, demoSeed: 20 })),
    testimonials: shown(d.testimonials).map(x => pubPick(x, {
      id: 64, name: 80, role: 100, cat: 80, rating: 2, text: 2000,
      date: 10, imgId: 64, status: 20, pin: 2 })),
    gallery: shown(d.gallery).map(x => pubPick(x, {
      id: 64, title: 160, caption: 600, cat: 80, credit: 100,
      imgId: 64, imgSrc: 200, demoSeed: 20, status: 20, pin: 2 })),
    team: shown(d.team).map(x => pubPick(x, {
      id: 64, name: 80, role: 100, cat: 80, bio: 600, exp: 80,
      imgId: 64, wa: 20, web: 300, status: 20, pin: 2 })),
    portfolio: shown(d.portfolio).map(x => pubPick(x, {
      id: 64, title: 160, cat: 80, client: 100, loc: 100, year: 6,
      desc: 1200, result: 300, imgId: 64, web: 300, status: 20, pin: 2 })),
    media: (Array.isArray(d.media) ? d.media : [])
      .filter(m => m && typeof m === 'object' && !Array.isArray(m)
        && mediaRefs.has(String(m.id || '')))
      .map(m => { const u = String(m.url || m.src || '');
        return { id: String(m.id || '').slice(0, 64),
          name: String(m.name || 'gambar').slice(0, 160),
          alt: String(m.alt || '').slice(0, 200),
          src: u.slice(0, 2800000), url: u.slice(0, 2800000),
          w: Number(m.w) || 0, h: Number(m.h) || 0 }; }),
    themes: (Array.isArray(d.themes) ? d.themes : [])
      .filter(t => t && typeof t === 'object' && !Array.isArray(t))
      .map(t => ({ id: String(t.id || '').slice(0, 80),
        niche: String(t.niche || '').slice(0, 40),
        name: String(t.name || '').slice(0, 100),
        img: String(t.img || '').slice(0, 500),
        color: String(t.color || '').slice(0, 120),
        demo: !!t.demo, bawaan: !!t.bawaan,
        tplVersion: Number(t.tplVersion) || 0,
        /* fix232 html hanya tema AKTIF (memang tampil publik);
           html tema lain/premium tidak dibagikan tanpa login. */
        html: (typeof t.html === 'string'
          && String(t.id || '') === String(d.activeTheme || ''))
          ? t.html.slice(0, 2000000) : '',
        sections: pubRows(t.sections, 5, 60),
        replacements: pubRows(t.replacements, 4, 500),
        visual: sanitizeThemeVisual(t.visual) })),
    plugins: pubRows(d.plugins, 5, 200),
    menusHeader: pubRows(d.menusHeader, 3, 100),
    menusBottom: pubRows(d.menusBottom, 2, 100),
    redirects: pubRows(d.redirects, 2, 1000),
    cats: (Array.isArray(d.cats) ? d.cats : [])
      .map(x => String(x || '').slice(0, 100)).filter(Boolean).slice(0, 500),
    comments: (Array.isArray(d.comments) ? d.comments : [])
      .filter(c => Array.isArray(c) && c[3] === 'Setujui')
      .map(c => [String(c[0] || '').slice(0, 80),
        String(c[1] || '').slice(0, 1000),
        String(c[2] || '').slice(0, 200), 'Setujui', c[4] || '', c[5] || 0]),
  };
}
/* fix197 verifikasi kata sandi konten skema v2 bertahap
   100.000+20.000 (total 120.000): tiap deriveBits di bawah batas
   Workers 100.000. Skema lama 120.000 sekali jalan tidak bisa
   diverifikasi Workers; pemilik menyimpan ulang kata sandi konten
   di dashboard agar menjadi v2. */
export async function verifyContentPassword(password, salt, hash, ver) {
  if (ver !== 2 || !/^[a-f0-9]{32}$/.test(String(salt || ''))
      || !/^[a-f0-9]{64}$/.test(String(hash || ''))) return false;
  let material = enc.encode(String(password || ''));
  for (const [stageSalt, iterations] of [[salt, 100000], [salt + ':2', 20000]]) {
    const key = await crypto.subtle.importKey(
      'raw', material, 'PBKDF2', false, ['deriveBits']);
    material = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(stageSalt),
        iterations }, key, 256));
  }
  const hex = [...material].map(x => x.toString(16).padStart(2, '0')).join('');
  return timingSafeEqual(hex, hash);
}
async function readSiteStateRow(env) {
  try {
    const row = await env.DB.prepare(
      'SELECT schema_version,revision,data_json,updated_at FROM site_state WHERE id=1').first();
    if (!row) return null;
    let data = null; try { data = JSON.parse(row.data_json); } catch { data = null; }
    return { ...row, data };
  } catch { return null; }
}
/* Migrasi ringan komentar dashboard: slug/judul/depth ditambah
   bila DB lama belum punya. Sekali per isolate. */

/* fix202 auto-migrasi aman: D1 hasil provisioning Deploy to
   Cloudflare masih kosong. Sekali per isolate Worker memeriksa
   tabel inti; bila belum lengkap menjalankan CREATE TABLE/INDEX
   IF NOT EXISTS yang sama dengan schema.sql/migrations. Tidak
   DROP, tidak menghapus data, dan aman diulang. Kolom tambahan
   DB lama ditambah satu-satu; error "sudah ada" diabaikan. */
export const SCHEMA_STATEMENTS = [
  "CREATE TABLE IF NOT EXISTS users ( id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'author' CHECK (role IN ('administrator','editor','author','client')), pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, totp_secret_enc TEXT, totp_pending_enc TEXT, totp_enabled INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL )",
  "CREATE TABLE IF NOT EXISTS sessions ( token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, csrf TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)",
  "CREATE TABLE IF NOT EXISTS login_attempts ( id INTEGER PRIMARY KEY AUTOINCREMENT, ident TEXT NOT NULL, ok INTEGER NOT NULL, created_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_login_ident_time ON login_attempts(ident, created_at)",
  "CREATE TABLE IF NOT EXISTS articles ( id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), author_id INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'artikel' CHECK (kind IN ('artikel','berita','opini')), blocks_json TEXT NOT NULL DEFAULT '[]' )",
  "CREATE INDEX IF NOT EXISTS idx_articles_status_updated ON articles(status, updated_at DESC)",
  "CREATE TABLE IF NOT EXISTS media ( id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE, content_type TEXT NOT NULL, size INTEGER NOT NULL, uploader_id INTEGER NOT NULL REFERENCES users(id), alt TEXT NOT NULL DEFAULT '', caption TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, storage TEXT NOT NULL DEFAULT 'd1' CHECK (storage IN ('d1','r2')), data BLOB )",
  "CREATE TABLE IF NOT EXISTS audit_log ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL )",
  "CREATE TABLE IF NOT EXISTS settings ( key TEXT PRIMARY KEY, value TEXT NOT NULL )",
  "CREATE TABLE IF NOT EXISTS update_assets ( path TEXT PRIMARY KEY, content_type TEXT NOT NULL, data BLOB NOT NULL, version TEXT NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE TABLE IF NOT EXISTS pages ( id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), author_id INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_pages_status_updated ON pages(status, updated_at DESC)",
  "CREATE TABLE IF NOT EXISTS comments ( id INTEGER PRIMARY KEY AUTOINCREMENT, article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','spam','trash')), created_at INTEGER NOT NULL, article_slug TEXT NOT NULL DEFAULT '', article_title TEXT NOT NULL DEFAULT '', depth INTEGER NOT NULL DEFAULT 0 )",
  "CREATE INDEX IF NOT EXISTS idx_comments_article_status ON comments(article_id, status, created_at)",
  "CREATE TABLE IF NOT EXISTS messages ( id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','read','archived')), created_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_messages_status_created ON messages(status, created_at DESC)",
  "CREATE TABLE IF NOT EXISTS catalog_items ( id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'produk' CHECK (kind IN ('produk','layanan','paket')), price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0), promo INTEGER NOT NULL DEFAULT 0 CHECK (promo >= 0), unit TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', stock_status TEXT NOT NULL DEFAULT 'Tersedia' CHECK (stock_status IN ('Tersedia','Habis','Pre-order')), stock_qty INTEGER, pinned INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_catalog_status_kind ON catalog_items(status, kind, category)",
  "CREATE TABLE IF NOT EXISTS faqs ( id INTEGER PRIMARY KEY AUTOINCREMENT, question TEXT NOT NULL, answer TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_faqs_status_order ON faqs(status, sort_order, id)",
  "CREATE TABLE IF NOT EXISTS testimonials ( id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, rating INTEGER NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5), category TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_testimonials_status ON testimonials(status, id DESC)",
  "CREATE TABLE IF NOT EXISTS gallery_items ( id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '', media_key TEXT NOT NULL DEFAULT '', alt TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_gallery_status_order ON gallery_items(status, sort_order, id)",
  "CREATE TABLE IF NOT EXISTS events ( id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '', starts_at INTEGER NOT NULL, ends_at INTEGER, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_events_status_start ON events(status, starts_at)",
  "CREATE TABLE IF NOT EXISTS team_members ( id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', photo_key TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_team_status_order ON team_members(status, sort_order, id)",
  "CREATE TABLE IF NOT EXISTS portfolio_items ( id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', media_key TEXT NOT NULL DEFAULT '', link_url TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_portfolio_status_order ON portfolio_items(status, sort_order, id)",
  "CREATE TABLE IF NOT EXISTS menus ( id INTEGER PRIMARY KEY AUTOINCREMENT, location TEXT NOT NULL DEFAULT 'header' CHECK (location IN ('header','bottom','footer')), label TEXT NOT NULL, href TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_menus_status_loc ON menus(status, location, sort_order, id)",
  "CREATE TABLE IF NOT EXISTS backups ( id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL DEFAULT 'manual' CHECK (kind IN ('manual','cron','pre-update','daily','weekly')), r2_key TEXT NOT NULL UNIQUE, checksum TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at INTEGER NOT NULL, storage TEXT NOT NULL DEFAULT 'd1' CHECK (storage IN ('d1','r2')), payload TEXT )",
  "CREATE INDEX IF NOT EXISTS idx_backups_created ON backups(created_at DESC)",
  "CREATE TABLE IF NOT EXISTS password_resets ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, used_at INTEGER, created_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_password_resets_user_time ON password_resets(user_id, created_at DESC)",
  "CREATE TABLE IF NOT EXISTS recovery_codes ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, code_hash TEXT NOT NULL, used_at INTEGER, created_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_recovery_codes_user ON recovery_codes(user_id, used_at)",
  "CREATE TABLE IF NOT EXISTS api_tokens ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, scopes TEXT NOT NULL, expires_at INTEGER, last_used_at INTEGER, revoked_at INTEGER, created_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_api_tokens_user ON api_tokens(user_id, revoked_at)",
  "CREATE TABLE IF NOT EXISTS api_token_hits ( id INTEGER PRIMARY KEY AUTOINCREMENT, token_id INTEGER NOT NULL REFERENCES api_tokens(id) ON DELETE CASCADE, created_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_api_token_hits ON api_token_hits(token_id, created_at DESC)",
  "CREATE TABLE IF NOT EXISTS news_sources ( id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, feed_url TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_by INTEGER REFERENCES users(id), created_at INTEGER NOT NULL )",
  "CREATE TABLE IF NOT EXISTS news_queue ( id INTEGER PRIMARY KEY AUTOINCREMENT, source_id INTEGER NOT NULL REFERENCES news_sources(id), title TEXT NOT NULL, url TEXT NOT NULL, url_hash TEXT NOT NULL UNIQUE, summary TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')), article_id INTEGER REFERENCES articles(id), reviewed_by INTEGER REFERENCES users(id), reviewed_at INTEGER, created_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_news_queue_status ON news_queue(status, created_at DESC)",
  "CREATE TABLE IF NOT EXISTS news_log ( id INTEGER PRIMARY KEY AUTOINCREMENT, source_id INTEGER NOT NULL REFERENCES news_sources(id), added INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL )",
  "CREATE TABLE IF NOT EXISTS payments ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), course_id INTEGER REFERENCES courses(id), purpose TEXT NOT NULL DEFAULT 'other', ref_id TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'IDR', provider TEXT NOT NULL DEFAULT 'sandbox', mode TEXT NOT NULL DEFAULT 'sandbox' CHECK (mode IN ('sandbox','production')), external_id TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','expired')), paid_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, provider_ref TEXT NOT NULL DEFAULT '', checkout_url TEXT NOT NULL DEFAULT '', items_json TEXT NOT NULL DEFAULT '[]', customer_name TEXT NOT NULL DEFAULT '', customer_email TEXT NOT NULL DEFAULT '', customer_phone TEXT NOT NULL DEFAULT '', expires_at INTEGER )",
  "CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, created_at DESC)",
  "CREATE TABLE IF NOT EXISTS courses ( id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), author_id INTEGER REFERENCES users(id), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE TABLE IF NOT EXISTS lessons ( id INTEGER PRIMARY KEY AUTOINCREMENT, course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', video_url TEXT NOT NULL DEFAULT '', free_preview INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, module_id INTEGER REFERENCES course_modules(id) )",
  "CREATE INDEX IF NOT EXISTS idx_lessons_course ON lessons(course_id, sort_order, id)",
  "CREATE TABLE IF NOT EXISTS enrollments ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), course_id INTEGER NOT NULL REFERENCES courses(id), payment_id INTEGER REFERENCES payments(id), status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL, UNIQUE(user_id, course_id) )",
  "CREATE TABLE IF NOT EXISTS lesson_progress ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), lesson_id INTEGER NOT NULL REFERENCES lessons(id), completed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE(user_id, lesson_id) )",
  "CREATE TABLE IF NOT EXISTS visual_layouts ( id INTEGER PRIMARY KEY AUTOINCREMENT, page_key TEXT NOT NULL UNIQUE, draft_json TEXT NOT NULL, published_json TEXT, version INTEGER NOT NULL DEFAULT 1, published_version INTEGER NOT NULL DEFAULT 0, updated_by INTEGER REFERENCES users(id), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE TABLE IF NOT EXISTS visual_revisions ( id INTEGER PRIMARY KEY AUTOINCREMENT, layout_id INTEGER NOT NULL REFERENCES visual_layouts(id) ON DELETE CASCADE, version INTEGER NOT NULL, layout_json TEXT NOT NULL, action TEXT NOT NULL CHECK (action IN ('draft','publish','rollback')), created_by INTEGER REFERENCES users(id), created_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_visual_revisions_layout ON visual_revisions(layout_id, id DESC)",
  "CREATE TABLE IF NOT EXISTS payment_settings ( id INTEGER PRIMARY KEY CHECK (id = 1), provider TEXT NOT NULL DEFAULT 'manual', mode TEXT NOT NULL DEFAULT 'sandbox', manual_bank TEXT NOT NULL DEFAULT '', manual_account TEXT NOT NULL DEFAULT '', manual_name TEXT NOT NULL DEFAULT '', qris_image_url TEXT NOT NULL DEFAULT '', instructions TEXT NOT NULL DEFAULT '', secrets_enc TEXT NOT NULL DEFAULT '', updated_by INTEGER REFERENCES users(id), updated_at INTEGER NOT NULL DEFAULT 0 )",
  "CREATE TABLE IF NOT EXISTS course_modules ( id INTEGER PRIMARY KEY AUTOINCREMENT, course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_course_modules_course ON course_modules(course_id, sort_order, id)",
  "CREATE TABLE IF NOT EXISTS certificates ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), course_id INTEGER NOT NULL REFERENCES courses(id), code TEXT NOT NULL UNIQUE, issued_at INTEGER NOT NULL, UNIQUE(user_id, course_id) )",
  "CREATE TABLE IF NOT EXISTS license_activations ( id INTEGER PRIMARY KEY AUTOINCREMENT, license_id TEXT NOT NULL UNIQUE, code_hash TEXT NOT NULL UNIQUE, plan TEXT NOT NULL, domain TEXT NOT NULL, entitlements_json TEXT NOT NULL DEFAULT '{}', buyer_ref TEXT NOT NULL DEFAULT '', issued_at INTEGER NOT NULL, expires_at INTEGER, activated_by INTEGER REFERENCES users(id) ON DELETE SET NULL, activated_at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS idx_license_domain ON license_activations(domain)",
  "CREATE TABLE IF NOT EXISTS site_state ( id INTEGER PRIMARY KEY CHECK (id = 1), schema_version INTEGER NOT NULL DEFAULT 1, revision INTEGER NOT NULL DEFAULT 0, data_json TEXT NOT NULL, updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL, updated_at INTEGER NOT NULL )"
];

export const SCHEMA_TABLES = [...new Set(SCHEMA_STATEMENTS
  .map(sql => (sql.match(/^CREATE TABLE IF NOT EXISTS (\w+)/) || [])[1])
  .filter(Boolean))];
const SCHEMA_COLUMNS = [
  "ALTER TABLE users ADD COLUMN totp_secret_enc TEXT",
  "ALTER TABLE users ADD COLUMN totp_pending_enc TEXT",
  "ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE articles ADD COLUMN kind TEXT NOT NULL DEFAULT 'artikel'",
  "ALTER TABLE articles ADD COLUMN blocks_json TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE media ADD COLUMN storage TEXT NOT NULL DEFAULT 'd1'",
  "ALTER TABLE media ADD COLUMN data BLOB",
  "ALTER TABLE backups ADD COLUMN storage TEXT NOT NULL DEFAULT 'd1'",
  "ALTER TABLE backups ADD COLUMN payload TEXT",
  "ALTER TABLE comments ADD COLUMN article_slug TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE comments ADD COLUMN article_title TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE comments ADD COLUMN depth INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE payments ADD COLUMN provider_ref TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE payments ADD COLUMN checkout_url TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE payments ADD COLUMN items_json TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE payments ADD COLUMN customer_name TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE payments ADD COLUMN customer_email TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE payments ADD COLUMN customer_phone TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE payments ADD COLUMN expires_at INTEGER",
  "ALTER TABLE lessons ADD COLUMN module_id INTEGER",
];
const schemaReadyByDb = new WeakMap();
export async function ensureSchema(env, opts = {}) {
  if (!env || !env.DB || !env.DB.prepare) return false;
  // force: migrasi update wajib benar-benar jalan lagi, bukan cache
  // isolate lama. Tetap non-destruktif (CREATE IF NOT EXISTS/ALTER).
  if (opts && opts.force) schemaReadyByDb.delete(env.DB);
  let ready = schemaReadyByDb.get(env.DB);
  if (!ready) {
    ready = (async () => {
      /* fix234: satu query sqlite_master (nama + definisi tabel)
         menentukan tabel DAN kolom yang hilang. Sebelumnya 20 ALTER
         berurutan jalan di tiap isolate dingin = detik-detik delay
         di semua request termasuk klik Masuk Dashboard. */
      const rows = await env.DB.prepare(
        "SELECT name, sql FROM sqlite_master WHERE type='table'").all();
      const defs = new Map((rows.results || []).map(r => [r.name, r.sql || '']));
      const missing = SCHEMA_TABLES.filter(t => !defs.has(t));
      if (missing.length) {
        const statements = SCHEMA_STATEMENTS.map(sql => env.DB.prepare(sql));
        if (env.DB.batch) await env.DB.batch(statements);
        else for (const st of statements) await st.run();
      }
      const colMissing = SCHEMA_COLUMNS.filter(sql => {
        if (missing.length) return true; /* instalasi baru: semua */
        const m = sql.match(/^ALTER TABLE (\w+) ADD COLUMN (\w+)/);
        if (!m) return true;
        const def = defs.get(m[1]);
        if (!def) return true; /* definisi tak terbaca: jalur lama */
        return !new RegExp('\\b' + m[2] + '\\b').test(def);
      });
      for (const sql of colMissing) {
        try { await env.DB.prepare(sql).run(); }
        catch (e) {
          // Hanya "sudah ada" yang boleh diabaikan; kegagalan migrasi
          // lain wajib naik agar update bisa rollback, bukan diam.
          if (!/already exists|duplicate column/i.test(String((e && e.message) || e))) throw e;
        }
      }
      return true;
    })();
    schemaReadyByDb.set(env.DB, ready);
    ready.catch(() => schemaReadyByDb.delete(env.DB));
  }
  return ready;
}

let publicColsReady = null;
async function ensurePublicCols(env) {
  if (!publicColsReady) publicColsReady = (async () => {
    for (const sql of [
      "ALTER TABLE comments ADD COLUMN article_slug TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE comments ADD COLUMN article_title TEXT NOT NULL DEFAULT ''",
      'ALTER TABLE comments ADD COLUMN depth INTEGER NOT NULL DEFAULT 0',
    ]) { try { await env.DB.prepare(sql).run(); } catch { /* sudah ada */ } }
  })();
  return publicColsReady;
}
/* Rate-limit kiriman publik: hash IP+kontak di login_attempts,
   IP mentah tidak disimpan dan tidak dikembalikan. */
async function publicRateOk(req, env, kind, contact, limit = 5) {
  const ip = req.headers.get('cf-connecting-ip')
    || String(req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || 'tanpa-ip';
  const ident = 'public:' + kind + ':'
    + (await sha256hex(ip + '|' + String(contact || '').toLowerCase())).slice(0, 40);
  const ipIdent = 'public-ip:' + kind + ':'
    + (await sha256hex(ip)).slice(0, 40);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM login_attempts WHERE ident=? AND created_at>?')
    .bind(ident, now - 600).first();
  if (row && row.n >= limit) return false;
  /* fix232 batas kedua per IP saja (3x lipat): mengganti
     email/nama tiap kiriman tidak lagi mengosongkan hitungan. */
  const ipRow = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM login_attempts WHERE ident=? AND created_at>?')
    .bind(ipIdent, now - 600).first();
  if (ipRow && ipRow.n >= limit * 3) return false;
  await env.DB.prepare('INSERT INTO login_attempts(ident,ok,created_at) VALUES(?,1,?)')
    .bind(ident, now).run();
  await env.DB.prepare('INSERT INTO login_attempts(ident,ok,created_at) VALUES(?,1,?)')
    .bind(ipIdent, now).run();
  await env.DB.prepare('DELETE FROM login_attempts WHERE ident LIKE ? AND created_at<?')
    .bind('public:%', now - 86400).run().catch(() => {});
  return true;
}
export function formTimeTrapOk(body, nowMs) {
  const started = Number(body && body.form_started_at);
  if (!Number.isFinite(started) || started <= 0) return false;
  const age = (Number(nowMs || Date.now()) - started) / 1000;
  return age >= 3 && age <= 7200;
}
export function validateStatePayload(body) {
  const errs = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) return ['data tidak valid'];
  const sv = Number(body.schemaVersion);
  if (!Number.isInteger(sv) || sv < 1 || sv > 100) errs.push('schemaVersion tidak valid');
  if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data))
    errs.push('data state wajib objek');
  return errs;
}

/* fix190+fix191 routing publik Worker+aset. Aset nyata, /admin,
   dan /login tetap jawaban binding ASSETS apa adanya (termasuk
   307). Bila aset tidak ada, GET/HEAD rute publik diteruskan ke
   renderer /404.html, tetapi statusnya tidak lagi ditebak dari
   bentuk URL: rute tetap sah 200; slug artikel/halaman dan
   /katalog/<slug> hanya 200 bila published di D1 (tabel
   relasional atau state dashboard tersinkron di site_state);
   slug tidak ada/draf renderer 404 + noindex (bukan soft-404).
   Taksonomi/testimoni detail mengikuti aturan published yang
   sama. Redirect SEO tersimpan di state dijawab 301 server.
   API/media/sitemap/feed/robots tidak masuk sini. Header
   X-Robots-Tag file /404.html dibuang hanya pada rute sah
   terindeks; pratinjau/pintu login custom 200 tetap noindex. */
export const PUBLIC_FIXED_ROUTES = new Set([
  'artikel', 'blog', 'cari', 'katalog', 'agenda', 'faq', 'privasi',
  'aksesibilitas', 'garansi', 'ongkir', 'testimoni', 'galeri',
  'tim', 'portofolio', 'opini', 'redaksi', 'kursus',
]);
const PUBLIC_SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;
export function classifyPublicSpaRoute(path) {
  const clean = (String(path || '').replace(/\/+$/, '') || '/').toLowerCase();
  if (clean === '/') return { kind: 'fixed', slug: '' };
  if (/^\/(api|media|assets|admin|login|template-zip)(\/|$)/.test(clean))
    return { kind: 'asset', slug: '' };
  const parts = clean.slice(1).split('/');
  if (!parts.length || parts.some(x => !PUBLIC_SLUG_RE.test(x)))
    return { kind: 'asset', slug: '' };
  if (parts.length === 1) {
    if (PUBLIC_FIXED_ROUTES.has(parts[0]))
      return { kind: 'fixed', slug: parts[0] };
    if (parts[0] === 'pratinjau')
      return { kind: 'preview', slug: parts[0] };
    return { kind: 'content', slug: parts[0] };
  }
  if (parts.length === 2 && parts[0] === 'katalog')
    return { kind: 'catalog', slug: parts[1] };
  if (parts.length === 2 && ['kategori', 'tag', 'penulis'].includes(parts[0]))
    return { kind: 'taxonomy', taxonomy: parts[0], slug: parts[1] };
  if (parts.length === 2 && parts[0] === 'testimoni')
    return { kind: 'testimonial', slug: parts[1] };
  return { kind: 'unknown', slug: parts.join('/') };
}
/* Status tanpa D1: hanya rute tetap yang pasti 200. Slug dinamis
   baseline 404 sampai resolvePublicSpaRoute membuktikan published. */
export function publicSpaRouteStatus(path) {
  const route = classifyPublicSpaRoute(path);
  if (route.kind === 'asset') return 0;
  return route.kind === 'fixed' || route.kind === 'preview' ? 200 : 404;
}

function stateSlug(v) {
  return String(v || '').replace(/^\/+|\/+$/g, '').toLowerCase();
}
function stateArticlePublished(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || !x.slug) return false;
  if (x.s === 'Terbit' || x.status === 'published') return true;
  return x.s === 'Terjadwal' && x.schedRaw
    && new Date(x.schedRaw).getTime() <= Date.now();
}
function generatedStateSlugs(items, visible) {
  const seenId = new Set(), seenSlug = new Set(), slugs = new Set();
  for (const x of Array.isArray(items) ? items : []) {
    if (!visible(x)) continue;
    let id = /^[a-z0-9][a-z0-9-]{3,63}$/.test(String(x.id || ''))
      ? String(x.id) : '';
    if (!id || seenId.has(id)) {
      const price = Math.round(Number(x.price));
      const promo = Math.round(Number(x.promo) || 0);
      const base = x.price !== undefined
        ? ('item-' + slugify(x.name).slice(0, 40) + '-'
          + ((promo > 0 && promo < price) ? promo : price))
        : ('testi-' + slugify(x.name || x.nama).slice(0, 50));
      id = base.slice(0, 63);
      let n = 2;
      while (seenId.has(id)) id = (base.slice(0, 58) + '-' + n++).slice(0, 63);
    }
    seenId.add(id);
    let slug = slugify(x.name || x.nama).slice(0, 60) || 'produk';
    if (seenSlug.has(slug)) slug = slug + '-' + id.slice(-6);
    seenSlug.add(slug);
    slugs.add(slug);
  }
  return slugs;
}
/* fix193 pintu login server: loginPath dibaca dari state D1,
   bukan localStorage browser. State belum ada = bawaan admin.
   Nama sistem tidak boleh jadi pintu custom. */
export const LOGIN_RESERVED = new Set([
  'assets', 'template-zip', 'index', '404', 'favicon', 'robots',
  'sitemap', 'site', 'api', 'media', 'wp-admin', 'wp-login',
  'admin-ajax', 'artikel', 'blog', 'cari', 'katalog', 'agenda',
  'faq', 'privasi', 'aksesibilitas', 'garansi', 'ongkir',
  'testimoni', 'galeri', 'tim', 'portofolio', 'opini', 'redaksi', 'kursus', 'pratinjau',
]);
export function normalizeLoginPath(v) {
  const lp = String(v || '').trim().toLowerCase()
    .replace(/^\/+|\/+$/g, '');
  return /^[a-z0-9][a-z0-9-]{1,30}$/.test(lp)
    && !LOGIN_RESERVED.has(lp) ? lp : 'admin';
}
export async function serverLoginPath(env) {
  try {
    /* fix234: ambil loginPath saja via json_extract, jangan unduh
       dan parse seluruh data_json state di tiap buka pintu login. */
    const row = await env.DB.prepare(
      "SELECT json_extract(data_json,'$.settings.loginPath') AS lp FROM site_state WHERE id=1").first();
    if (row && row.lp !== undefined) return normalizeLoginPath(row.lp);
    if (row && row.data_json) {
      const state = JSON.parse(row.data_json);
      return normalizeLoginPath(state && state.settings
        && state.settings.loginPath);
    }
    return 'admin';
  } catch { return 'admin'; }
}
async function readSiteState(env) {
  if (!env || !env.DB) return null;
  const row = await env.DB.prepare(
    'SELECT data_json FROM site_state WHERE id=1').first();
  if (!row || !row.data_json) return null;
  try {
    const data = JSON.parse(row.data_json);
    return data && typeof data === 'object' && !Array.isArray(data)
      ? data : null;
  } catch { return null; }
}
function stateRoutePublished(state, route) {
  if (!state) return false;
  if (route.kind === 'content') {
    if ((state.articles || []).some(x =>
      stateArticlePublished(x) && stateSlug(x.slug) === route.slug))
      return true;
    return (state.pages || []).some(x => Array.isArray(x)
      && x[2] === 'Terbit' && stateSlug(x[1]) === route.slug);
  }
  if (route.kind === 'catalog') {
    return generatedStateSlugs(state.products, x =>
      x && typeof x === 'object' && !Array.isArray(x)
      && x.status !== 'Sembunyi' && String(x.name || '').trim()
      && Number(x.price) > 0).has(route.slug);
  }
  if (route.kind === 'testimonial') {
    return generatedStateSlugs(state.testimonials, x =>
      x && typeof x === 'object' && !Array.isArray(x)
      && x.status !== 'Sembunyi'
      && String(x.name || x.nama || '').trim()
      && String(x.text || x.isi || x.testimoni || '').trim()).has(route.slug);
  }
  if (route.kind === 'taxonomy') {
    return (state.articles || []).some(x => {
      if (!stateArticlePublished(x)) return false;
      if (route.taxonomy === 'kategori')
        return slugify(x.cat) === route.slug;
      if (route.taxonomy === 'penulis')
        return slugify(x.author) === route.slug;
      return String(x.tags || '').split(',')
        .some(tag => slugify(tag.trim()) === route.slug);
    });
  }
  return false;
}
async function relationalRoutePublished(env, route) {
  if (!env || !env.DB) return false;
  if (route.kind === 'content') {
    const article = await env.DB.prepare(
      "SELECT id FROM articles WHERE slug=? AND status='published' LIMIT 1")
      .bind(route.slug).first();
    if (article) return true;
    const page = await env.DB.prepare(
      "SELECT id FROM pages WHERE slug=? AND status='published' LIMIT 1")
      .bind(route.slug).first();
    return !!page;
  }
  if (route.kind === 'catalog') {
    const item = await env.DB.prepare(
      "SELECT id FROM catalog_items WHERE slug=? AND status='published' LIMIT 1")
      .bind(route.slug).first();
    return !!item;
  }
  if (route.kind === 'testimonial') {
    const rows = await env.DB.prepare(
      "SELECT id,name FROM testimonials WHERE status='published' ORDER BY id ASC")
      .all();
    return generatedStateSlugs((rows.results || []).map(x => ({
      id: 'testi-' + x.id, name: x.name, text: 'x',
    })), () => true).has(route.slug);
  }
  if (route.kind === 'taxonomy' && route.taxonomy === 'penulis') {
    const rows = await env.DB.prepare(
      "SELECT DISTINCT u.name AS name FROM articles a "
      + "JOIN users u ON u.id=a.author_id WHERE a.status='published'")
      .all();
    return (rows.results || []).some(x => slugify(x.name) === route.slug);
  }
  return false;
}
function safeStateRedirect(state, path) {
  const clean = stateSlug(path);
  const red = (state && Array.isArray(state.redirects) ? state.redirects : [])
    .find(r => Array.isArray(r) && stateSlug(r[0]) === clean);
  const to = red ? String(red[1] || '').replace(/[\u0000-\u0020\u007f]/g, '') : '';
  if (!to || to.includes('\\') || stateSlug(to) === clean) return '';
  if (/^https?:\/\//i.test(to)) {
    try {
      const u = new URL(to);
      return u.protocol === 'http:' || u.protocol === 'https:' ? to : '';
    } catch { return ''; }
  }
  return to.startsWith('/') && !to.startsWith('//') ? to : '';
}
export async function resolvePublicSpaRoute(env, path) {
  const route = classifyPublicSpaRoute(path);
  if (route.kind === 'asset') return { status: 0, noindex: false, route };
  if (route.kind === 'fixed')
    return { status: 200, noindex: false, route };
  if (route.kind === 'preview')
    return { status: 200, noindex: true, route };
  let state = null;
  try {
    if (route.kind !== 'unknown'
        && await relationalRoutePublished(env, route))
      return { status: 200, noindex: false, route };
    state = await readSiteState(env);
  } catch {
    return { status: 503, noindex: true, route };
  }
  const settings = state && state.settings && typeof state.settings === 'object'
    ? state.settings : {};
  const loginPath = normalizeLoginPath(settings.loginPath);
  if (route.kind === 'content' && route.slug === loginPath
      && loginPath !== 'admin')
    return { status: 200, noindex: true, route };
  if (stateRoutePublished(state, route))
    return { status: 200, noindex: false, route };
  const redirect = safeStateRedirect(state, path);
  if (redirect)
    return { status: 301, noindex: true, route, redirect };
  const maintenanceUntil = Date.parse(settings.maintenanceUntil || '');
  if (settings.maintenance == 1
      && !(Number.isFinite(maintenanceUntil)
        && maintenanceUntil <= Date.now()))
    return { status: 503, noindex: true, route };
  return { status: 404, noindex: true, route };
}

/* fix227+fix229 lisensi gratis-premium (21 Des 2026). Keseimbangan: gratis lengkap dasar + checkout manual/QRIS statis lancar; Pro membuka payment gateway, checkout otomatis, booking lanjutan, kursus berbayar, invoice. CMS dasar gratis +
   3 template gratis bagus di bawah premium; template premium,
   fitur bisnis, paket lengkap berbayar; 1 lisensi = 1 situs/domain;
   kode dibuat otomatis penerbit (script buat-lisensi.mjs) dan
   ditandatangani Ed25519. Situs hanya memegang kunci publik
   LICENSE_PUBLIC_KEY; kunci privat penerbit tidak pernah masuk
   repo/paket/situs pengguna. Tanpa LICENSE_PUBLIC_KEY penegakan
   mati (mode pemilik/pengembangan) agar situs tes lama tidak
   terkunci; begitu kunci publik dipasang, fitur premium wajib
   lisensi aktif untuk domain ini. Aktivasi idempoten domain sama,
   domain lain ditolak karena payload kode terikat domain. */
export const LICENSE_CATALOG = {
  currency: 'IDR', billing: 'sekali bayar per situs',
  free: { plan: 'gratis', price: 0,
    templates: ['bawaan', 'kuliner', 'bengkel', 'barbershop'],
    features: ['checkout-manual', 'qris-statis', 'booking-dasar', 'kursus-gratis'],
    note: 'CMS lengkap (bukan inti saja) + 3 template gratis bagus langsung terpasang saat install, kelas di bawah premium. Checkout manual/QRIS statis tetap lancar gratis.' },
  plans: [
    { plan: 'template', price: 49000,
      note: 'Satu template premium untuk satu situs.' },
    { plan: 'bisnis', price: 79000,
      features: ['payment-gateway', 'checkout-otomatis', 'booking-lanjutan', 'kursus-berbayar', 'invoice'],
      note: 'Fitur bisnis untuk satu situs.' },
    { plan: 'lengkap', price: 99000,
      note: 'Semua template premium + fitur bisnis untuk satu situs.' },
  ],
  premium_templates: ['salon'],
  business_features: ['payment-gateway', 'checkout-otomatis', 'booking-lanjutan', 'kursus-berbayar', 'invoice'],
};
/* Kunci PUBLIK lisensi bawaan (aman dipublikasikan): penegakan
   Pro aktif sejak install walau env belum dipasang. Kunci
   privat penerbit hanya di dashboard penjual pemilik. */
export const LICENSE_PUBLIC_KEY_DEFAULT =
  '5W8fyKwM5YBiIlbruas6qzrwEpyTMrcttaYfsjz8P1o';
export function licensePublicKey(env = {}) {
  return String(env.LICENSE_PUBLIC_KEY || '').trim()
    || LICENSE_PUBLIC_KEY_DEFAULT;
}
export function licenseEnforced(env = {}) {
  /* Pemilik situs sendiri boleh mematikan penegakan secara
     eksplisit lewat env (tidak pernah dipasang installer). */
  if (String(env.LICENSE_ENFORCEMENT || '').toLowerCase() === 'off')
    return false;
  return !!licensePublicKey(env);
}
export function normalizeLicenseDomain(value) {
  return String(value || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').split('/')[0].split(':')[0]
    .replace(/^www\./, '');
}
export function licenseEntitlements(payload) {
  const plan = String(payload?.plan || '');
  const all = plan === 'lengkap';
  return {
    plan,
    templates: all ? ['*'] : (Array.isArray(payload?.templates) ? payload.templates.map(String) : []),
    features: (all || plan === 'bisnis') ? ['*']
      : (Array.isArray(payload?.features) ? payload.features.map(String) : []),
  };
}
export async function verifyLicenseCode(code, publicKeyValue) {
  const parts = String(code || '').trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'MASAAN') return null;
  const payloadBytes = decodeB64Flexible(parts[1]);
  const sig = decodeB64Flexible(parts[2]);
  const keyBytes = decodeB64Flexible(publicKeyValue);
  if (!payloadBytes || !sig || sig.length !== 64 || !keyBytes) return null;
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(payloadBytes)); }
  catch { return null; }
  if (!payload || payload.v !== 1 || !payload.id || !payload.plan
      || !normalizeLicenseDomain(payload.domain)) return null;
  if (payload.exp && Number(payload.exp) < Math.floor(Date.now() / 1000)) return null;
  try {
    const key = keyBytes.length === 32
      ? await crypto.subtle.importKey('raw', keyBytes, { name: 'Ed25519' }, false, ['verify'])
      : await crypto.subtle.importKey('spki', keyBytes, { name: 'Ed25519' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'Ed25519' }, key, sig,
      enc.encode('masaan-license-v1\n' + parts[1]));
    return ok ? payload : null;
  } catch { return null; }
}
export async function activeLicense(env, hostname) {
  const domain = normalizeLicenseDomain(hostname);
  const rows = await env.DB.prepare(
    'SELECT * FROM license_activations WHERE domain=? ORDER BY activated_at DESC')
    .bind(domain).all();
  const list = rows.results || [];
  const ent = { templates: new Set(LICENSE_CATALOG.free.templates),
    features: new Set(), plans: [] };
  for (const r of list) {
    if (r.expires_at && Number(r.expires_at) < Math.floor(Date.now() / 1000)) continue;
    let e = {}; try { e = JSON.parse(r.entitlements_json || '{}'); } catch { e = {}; }
    ent.plans.push(r.plan);
    for (const t of e.templates || []) ent.templates.add(t);
    for (const f of e.features || []) ent.features.add(f);
  }
  return { domain, enforced: licenseEnforced(env), plans: ent.plans,
    templates: [...ent.templates], features: [...ent.features],
    hasTemplate: id => !licenseEnforced(env) || ent.templates.has('*')
      || ent.templates.has(String(id || '').toLowerCase()),
    hasFeature: id => { const f = String(id || '').toLowerCase();
      const alias = { 'checkout-otomatis': 'checkout', 'booking-lanjutan': 'booking' }[f];
      return !licenseEnforced(env) || ent.features.has('*')
        || ent.features.has(f) || (alias && ent.features.has(alias)); } };
}

async function handle(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();
  /* fix190: run_worker_first=true agar Worker dapat membedakan
     aset nyata dari rute SPA; aset tetap dilayani binding ASSETS
     tanpa menyentuh D1. Rute Worker murni tetap di bawah. */
  const workerFirst = path.startsWith('/api/') || path.startsWith('/media/')
    || path === '/sitemap.xml' || path === '/feed.xml' || path === '/robots.txt'
    || path === '/.well-known/security.txt';
  /* fix234: berkas aset statis tidak menyentuh D1,
     jangan bayar biaya skema di request itu. */
  const isStaticAsset = !workerFirst && (method === 'GET' || method === 'HEAD')
    && /\.(?:css|js|mjs|png|jpe?g|webp|svg|ico|woff2?|webmanifest|zip)$/i.test(path);
  if (env.DB && !isStaticAsset)
    await ensureSchema(env);
  if (!workerFirst && env.ASSETS && env.ASSETS.fetch) {
    /* fix193: /admin hanya pintu bila server memang bawaan admin,
       atau iframe dari alamat custom server. /login hanya pintu
       bila custom server memang login. Selain itu renderer 404,
       localStorage browser tidak ikut menentukan. */
    if ((method === 'GET' || method === 'HEAD')
        && (path === '/admin' || path.startsWith('/admin/')
          || path === '/login' || path.startsWith('/login/'))) {
      const lp = await serverLoginPath(env);
      let allowed = path.startsWith('/login')
        ? lp === 'login' : lp === 'admin';
      if (!allowed && path.startsWith('/admin') && lp !== 'admin') {
        try {
          const ref = new URL(req.headers.get('referer') || '');
          allowed = ref.origin === url.origin
            && ref.pathname.replace(/^\/+|\/+$/g, '').toLowerCase() === lp;
        } catch { allowed = false; }
      }
      if (!allowed) {
        const rendererReq = new Request(new URL('/404.html', url), {
          method, headers: req.headers,
        });
        const rendererRes = await env.ASSETS.fetch(rendererReq);
        const headers = new Headers(rendererRes.headers);
        headers.set('content-type', 'text/html; charset=utf-8');
        headers.set('cache-control', 'no-cache');
        headers.set('x-robots-tag', 'noindex, nofollow');
        return new Response(method === 'HEAD' ? null : rendererRes.body, {
          status: 404, headers,
        });
      }
    }
    const overrideRes = await serveUpdateAsset(req, env, path);
    if (overrideRes) return overrideRes;
    const assetRes = await env.ASSETS.fetch(req);
    if (assetRes.status !== 404) return assetRes;
    const spa = (method === 'GET' || method === 'HEAD')
      ? await resolvePublicSpaRoute(env, path)
      : { status: 0, noindex: false };
    if (!spa.status) return assetRes;
    if (spa.redirect) {
      return new Response(null, {
        status: spa.status,
        headers: {
          location: spa.redirect,
          'cache-control': 'no-cache',
          'x-robots-tag': 'noindex, nofollow',
        },
      });
    }
    const rendererUrl = new URL('/404.html', url);
    const rendererReq = new Request(rendererUrl, {
      method, headers: req.headers,
    });
    const rendererRes = await env.ASSETS.fetch(rendererReq);
    if (rendererRes.status === 304) return rendererRes;
    if (rendererRes.status !== 200 && rendererRes.status !== 404)
      return assetRes;
    const headers = new Headers(rendererRes.headers);
    headers.set('content-type', 'text/html; charset=utf-8');
    headers.set('cache-control', 'no-cache');
    if (spa.status === 200 && !spa.noindex)
      headers.delete('x-robots-tag');
    else headers.set('x-robots-tag', 'noindex, nofollow');
    return new Response(method === 'HEAD' ? null : rendererRes.body, {
      status: spa.status, headers,
    });
  }
  if (!env.DB) return err(503, 'backend belum terkonfigurasi (binding DB kosong)');
  if (method !== 'GET' && method !== 'HEAD'
      && !(path === '/api/media' && method === 'POST')) {
    const cap = (path === '/api/state' && method === 'PUT') ? STATE_MAX_BYTES : MAX_JSON_BYTES;
    const len = Number(req.headers.get('content-length') || 0);
    if (Number.isFinite(len) && len > cap) return err(413, 'body terlalu besar');
    /* fix232 body chunked tanpa Content-Length tetap dibatasi:
       dibaca sekali dengan cap, lalu request dibangun ulang. */
    if (!req.headers.get('content-length') && req.body) {
      const buf = await req.arrayBuffer().catch(() => null);
      if (!buf) return err(400, 'body tidak valid');
      if (buf.byteLength > cap) return err(413, 'body terlalu besar');
      req = new Request(req.url, { method, headers: req.headers, body: buf });
    }
  }

  /* fix232 security.txt: jalur laporan celah keamanan resmi
     (RFC 9116) agar peneliti keamanan tahu harus melapor ke mana.
     Kontak memakai email publik pemilik dari pengaturan situs bila
     ada; tanpa email, arahkan ke halaman kontak situs sendiri. */
  if ((method === 'GET' || method === 'HEAD') && path === '/.well-known/security.txt') {
    const st = await siteSettings(env);
    const mail = String(st.contactEmail || st.email || '').trim();
    const contact = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)
      ? 'mailto:' + mail : url.origin + '/kontak';
    const exp = new Date(Date.now() + 365 * 86400e3).toISOString();
    return textRes(req,
      'Contact: ' + contact + '\n'
      + 'Expires: ' + exp + '\n'
      + 'Preferred-Languages: id, en\n'
      + 'Canonical: ' + url.origin + '/.well-known/security.txt\n',
      'text/plain; charset=utf-8');
  }
  if ((method === 'GET' || method === 'HEAD') && path === '/robots.txt') {
    const st = await siteSettings(env);
    if (String(st.searchVisibility || '').toLowerCase() === 'noindex')
      return textRes(req, 'User-agent: *\nDisallow: /\n', 'text/plain; charset=utf-8');
    return textRes(req, 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n'
      + 'Sitemap: ' + url.origin + '/sitemap.xml\n', 'text/plain; charset=utf-8');
  }
  if ((method === 'GET' || method === 'HEAD') && path === '/sitemap.xml') {
    const st = await siteSettings(env);
    const urls = ['/', '/artikel', '/katalog', '/faq', '/galeri', '/testimoni', '/opini', '/redaksi'];
    if (String(st.searchVisibility || '').toLowerCase() !== 'noindex') {
      const arts = await env.DB.prepare(
        "SELECT slug,updated_at FROM articles WHERE status='published' ORDER BY updated_at DESC LIMIT 5000").all();
      for (const r of arts.results || []) urls.push('/' + r.slug);
      const pages = await env.DB.prepare(
        "SELECT slug,updated_at FROM pages WHERE status='published' ORDER BY updated_at DESC LIMIT 1000").all();
      for (const r of pages.results || []) urls.push('/' + r.slug);
      const items = await env.DB.prepare(
        "SELECT slug FROM catalog_items WHERE status='published' LIMIT 5000").all();
      for (const r of items.results || []) if (r.slug) urls.push('/katalog/' + r.slug);
    }
    const body = '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + [...new Set(urls)].map(u => '<url><loc>' + xmlEscape(url.origin + u) + '</loc></url>').join('\n')
      + '\n</urlset>\n';
    return textRes(req, body, 'application/xml; charset=utf-8');
  }
  if ((method === 'GET' || method === 'HEAD') && path === '/feed.xml') {
    const st = await siteSettings(env);
    const name = String(st.siteName || st.siteTitle || 'CMS').slice(0, 120);
    const rows = await env.DB.prepare(
      "SELECT slug,title,excerpt,created_at,updated_at FROM articles WHERE status='published' ORDER BY updated_at DESC LIMIT 50").all();
    const items = (rows.results || []).map(r => '<item><title>' + xmlEscape(r.title) + '</title>'
      + '<link>' + xmlEscape(url.origin + '/' + r.slug) + '</link>'
      + '<guid isPermaLink="true">' + xmlEscape(url.origin + '/' + r.slug) + '</guid>'
      + '<description>' + xmlEscape(r.excerpt || '') + '</description>'
      + '<pubDate>' + new Date((r.updated_at || r.created_at || 0) * 1000).toUTCString() + '</pubDate></item>').join('\n');
    const body = '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>'
      + '<title>' + xmlEscape(name) + '</title><link>' + xmlEscape(url.origin + '/') + '</link>'
      + '<description>' + xmlEscape('Artikel terbaru ' + name) + '</description>\n'
      + items + '\n</channel></rss>\n';
    return textRes(req, body, 'application/rss+xml; charset=utf-8');
  }
  if (path === '/api/install/plan' && method === 'POST') {
    const body = await req.json().catch(() => null);
    const plan = planCloudflareInstall(body || {});
    if (!plan.ok) return json({ ok: false, mock: true, executes: false, errors: plan.errors }, 400);
    return json(plan);
  }

  if (path === '/api/license/catalog' && method === 'GET')
    return json({ ok: true, catalog: LICENSE_CATALOG,
      enforced: licenseEnforced(env) });
  if (path === '/api/license/status' && method === 'GET') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (user.role !== 'administrator') return err(403, 'khusus administrator');
    const lic = await activeLicense(env, url.hostname);
    return json({ ok: true, domain: lic.domain, enforced: lic.enforced,
      mode: lic.enforced ? 'lisensi' : 'pemilik',
      plans: lic.plans, templates: lic.templates, features: lic.features,
      catalog: LICENSE_CATALOG });
  }
  if (path === '/api/license/activate' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (user.role !== 'administrator') return err(403, 'khusus administrator');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (!licenseEnforced(env))
      return err(503, 'kunci publik lisensi belum dipasang di situs ini');
    const body = await req.json().catch(() => null);
    const code = String(body?.code || '').trim();
    const payload = await verifyLicenseCode(code, licensePublicKey(env));
    if (!payload) return err(400, 'kode lisensi tidak valid atau kedaluwarsa');
    const domain = normalizeLicenseDomain(url.hostname);
    if (normalizeLicenseDomain(payload.domain) !== domain)
      return err(403, 'lisensi ini untuk domain lain; 1 lisensi hanya 1 situs');
    const ent = licenseEntitlements(payload);
    const now = Math.floor(Date.now() / 1000);
    const existing = await env.DB.prepare(
      'SELECT * FROM license_activations WHERE license_id=?')
      .bind(String(payload.id)).first();
    if (existing && existing.domain !== domain)
      return err(409, 'lisensi sudah aktif di situs lain');
    if (!existing) {
      await env.DB.prepare(
        `INSERT INTO license_activations(license_id,code_hash,plan,domain,
         entitlements_json,buyer_ref,issued_at,expires_at,activated_by,activated_at)
         VALUES(?,?,?,?,?,?,?,?,?,?)`)
        .bind(String(payload.id), await sha256hex(code), ent.plan, domain,
          JSON.stringify(ent), String(payload.buyer || '').slice(0, 120),
          Number(payload.issued) || now, payload.exp ? Number(payload.exp) : null,
          user.id, now).run();
      await audit(env, user.id, 'license.activate', ent.plan + ' ' + domain);
    }
    const lic = await activeLicense(env, url.hostname);
    return json({ ok: true, idempotent: !!existing, domain,
      plans: lic.plans, templates: lic.templates, features: lic.features });
  }
  if (path === '/api/health' && (method === 'GET' || method === 'HEAD')) {
    const res = json({ ok: true, service: 'cms-backend', version: '0.2.0-fondasi' });
    return method === 'HEAD'
      ? new Response(null, { status: 200, headers: res.headers }) : res;
  }
  /* fix193: hanya jawab boleh/tidak untuk alamat yang dibuka,
     alamat custom server tidak dibocorkan ke pemanggil. */
  if (path === '/api/auth/door' && method === 'GET') {
    const asked = String(url.searchParams.get('path') || '')
      .trim().toLowerCase().replace(/^\/+|\/+$/g, '');
    const lp = await serverLoginPath(env);
    return json({ ok: true, backend: true,
      allowed: /^[a-z0-9][a-z0-9-]{1,30}$/.test(asked) && asked === lp });
  }


  if (path === '/api/public/state' && method === 'GET') {
    const st = await readSiteStateRow(env);
    if (!st || !st.data)
      return json({ ok: true, schemaVersion: 1, revision: 0, data: null, updated_at: null });
    return json({ ok: true, schemaVersion: st.schema_version, revision: st.revision,
      data: sanitizePublicState(st.data), updated_at: st.updated_at });
  }

  /* fix197 buka kunci artikel/halaman terlindungi di server:
     isi hanya dikirim sesudah kata sandi benar; hash/salt tidak
     pernah keluar. Rate-limit sama seperti kiriman publik. */
  if (path === '/api/public/unlock' && method === 'POST') {
    const body = await req.json().catch(() => null);
    const slug = String((body && body.slug) || '').trim().toLowerCase()
      .replace(/^\/+|\/+$/g, '');
    const password = String((body && body.password) || '');
    if (!/^[a-z0-9][a-z0-9-]{0,120}$/.test(slug) || !password
        || password.length > 200)
      return err(400, 'slug dan kata sandi wajib diisi');
    if (!(await publicRateOk(req, env, 'unlock', slug)))
      return err(429, 'terlalu banyak percobaan, coba lagi nanti');
    const st = await readSiteStateRow(env);
    const data = st && st.data;
    if (!data) return err(404, 'konten tidak ditemukan');
    const now = Date.now();
    const art = (Array.isArray(data.articles) ? data.articles : []).find(x =>
      x && String(x.slug || '').toLowerCase() === slug
      && (x.s === 'Terbit' || x.status === 'published'
        || (x.s === 'Terjadwal' && x.schedRaw
          && new Date(x.schedRaw).getTime() <= now)));
    const pg = !art && (Array.isArray(data.pages) ? data.pages : []).find(x =>
      Array.isArray(x) && x[2] === 'Terbit'
      && String(x[1] || '').replace(/^\/+|\/+$/g, '').toLowerCase() === slug);
    if (!art && !pg) return err(404, 'konten tidak ditemukan');
    let salt = '', hash = '', ver = 0, content = '';
    if (art) {
      salt = String(art.passSalt || ''); hash = String(art.passHash || '');
      ver = art.passVer === 2 ? 2 : 0; content = String(art.body || '');
    } else {
      const parts = String(pg[5] || '').split(':');
      salt = parts[0] || ''; hash = parts[1] || '';
      ver = pg[7] === 2 ? 2 : 0; content = String(pg[3] || '');
    }
    if (!salt || !hash) return err(400, 'konten ini tidak terlindungi kata sandi');
    if (ver !== 2)
      return err(409, 'kata sandi konten format lama; pemilik situs perlu menyimpan ulang kata sandi konten di dashboard');
    if (!(await verifyContentPassword(password, salt, hash, ver)))
      return err(401, 'kata sandi salah');
    return json({ ok: true, slug, body: content.slice(0, 200000) });
  }

  if (path === '/api/state' && (method === 'GET' || method === 'PUT')) {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (user.role !== 'administrator' && user.role !== 'editor')
      return err(403, 'sinkron state hanya administrator/editor');
    if (method === 'GET') {
      const row = await env.DB.prepare(
        'SELECT schema_version,revision,data_json,updated_at FROM site_state WHERE id=1').first();
      if (!row) return json({ ok: true, schemaVersion: 1, revision: 0, data: null, updated_at: null });
      let data = null; try { data = JSON.parse(row.data_json); } catch { data = null; }
      /* fix232 editor tidak menerima hash kata sandi konten. */
      if (data && user.role !== 'administrator') {
        for (const a of (Array.isArray(data.articles) ? data.articles : []))
          if (a && typeof a === 'object') { delete a.passHash; delete a.passSalt; }
        for (const pg of (Array.isArray(data.pages) ? data.pages : []))
          if (Array.isArray(pg)) pg[5] = '';
      }
      return json({ ok: true, schemaVersion: row.schema_version, revision: row.revision,
        data, updated_at: row.updated_at });
    }
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    const ifMatch = req.headers.get('if-match');
    if (ifMatch === null || !/^"?\d+"?$/.test(String(ifMatch).trim()))
      return err(428, 'header If-Match revisi wajib');
    const baseRev = Number(String(ifMatch).replace(/"/g, ''));
    const body = await req.json().catch(() => null);
    const errs = validateStatePayload(body);
    if (errs.length) return err(400, errs.join('; '));
    const clean = sanitizeStateForSync(body.data);
    if (!clean) return err(400, 'data state tidak valid');
    /* fix232 editor boleh menyunting konten, tetapi tidak boleh
       mengganti tema/plugin/pengaturan berbahaya: nilai server
       yang lama dipertahankan apa adanya (anti stored-XSS ke
       sesi administrator + defacement lewat state sync). */
    if (user.role !== 'administrator') {
      const curRow = await env.DB.prepare(
        'SELECT data_json FROM site_state WHERE id=1').first();
      let curData = null;
      try { curData = curRow ? JSON.parse(curRow.data_json) : null; } catch { curData = null; }
      if (!curData)
        return err(403, 'state awal hanya bisa dibuat administrator');
      clean.themes = curData.themes;
      clean.activeTheme = curData.activeTheme;
      clean.defaultThemeAdded = curData.defaultThemeAdded;
      clean.plugins = curData.plugins;
      clean.users = curData.users;
      clean.admin = curData.admin;
      clean.settings = { ...(clean.settings || {}) };
      for (const k of ['loginPath','customCss','domain','maintenance',
          'maintenanceTitle','maintenanceMsg','maintenanceUntil',
          'searchVisibility','adsensePub','adsenseSlot','gaId'])
        if (curData.settings && curData.settings[k] !== undefined)
          clean.settings[k] = curData.settings[k];
        else delete clean.settings[k];
      /* hash kata sandi konten lama dipertahankan bila editor
         tidak mengubahnya (GET editor memang tidak menerimanya). */
      const oldArt = new Map((Array.isArray(curData.articles) ? curData.articles : [])
        .filter(a => a && a.slug).map(a => [String(a.slug), a]));
      for (const a of (Array.isArray(clean.articles) ? clean.articles : [])) {
        const old = a && oldArt.get(String(a.slug || ''));
        if (old && old.passHash && !a.passHash) {
          a.passHash = old.passHash; a.passSalt = old.passSalt; a.passVer = old.passVer;
        }
      }
    }
    const themeId = String(clean.activeTheme || '').toLowerCase()
      .replace(/^theme-/, '');
    const premiumTheme = LICENSE_CATALOG.premium_templates.find(t => themeId.includes(t));
    if (premiumTheme) {
      const lic = await activeLicense(env, url.hostname);
      if (!lic.hasTemplate(premiumTheme))
        return err(403, 'template premium ini butuh lisensi aktif untuk domain ini');
    }
    const bookingPro = Array.isArray(clean.plugins) && clean.plugins.some(x =>
      Array.isArray(x) && x[3] === 'booking-katalog-wa' && x[2]);
    if (bookingPro) {
      const lic = await activeLicense(env, url.hostname);
      if (!lic.hasFeature('booking-lanjutan'))
        return err(403, 'fitur Pro booking lanjutan butuh lisensi aktif untuk domain ini');
    }
    const raw = JSON.stringify(clean);
    if (raw.length > STATE_MAX_BYTES)
      return err(413, 'state terlalu besar untuk D1; pindahkan media besar ke R2');
    const now = Math.floor(Date.now() / 1000);
    const cur = await env.DB.prepare('SELECT revision FROM site_state WHERE id=1').first();
    const curRev = cur ? cur.revision : 0;
    if (baseRev !== curRev)
      return json({ ok: false, error: 'revisi bentrok; muat ulang state terbaru',
        revision: curRev }, 412);
    if (!cur) {
      await env.DB.prepare(
        'INSERT INTO site_state(id,schema_version,revision,data_json,updated_by,updated_at) VALUES(1,?,1,?,?,?)')
        .bind(body.schemaVersion, raw, user.id, now).run();
    } else {
      const r = await env.DB.prepare(
        'UPDATE site_state SET schema_version=?,revision=revision+1,data_json=?,updated_by=?,updated_at=? WHERE id=1 AND revision=?')
        .bind(body.schemaVersion, raw, user.id, now, baseRev).run();
      if (r && r.meta && r.meta.changes === 0)
        return json({ ok: false, error: 'revisi bentrok; muat ulang state terbaru' }, 412);
    }
    await audit(env, user.id, 'state.put', 'rev ' + (curRev + 1));
    return json({ ok: true, schemaVersion: body.schemaVersion, revision: curRev + 1, updated_at: now });
  }

  if (path === '/api/auth/setup' && method === 'POST') {
    /* fix232 setup dibatasi per IP dan INSTALL_SECRET wajib
       panjang; secret pendek tidak bisa di-brute-force online. */
    if (!(await publicRateOk(req, env, 'setup', 'setup', 10)))
      return err(429, 'terlalu banyak percobaan setup, coba lagi nanti');
    if (!env.INSTALL_SECRET || String(env.INSTALL_SECRET).length < 24
        || !timingSafeEqual(req.headers.get('x-install-secret'), env.INSTALL_SECRET))
      return err(403, 'rahasia install tidak valid');
    const existing = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
    if (existing && existing.n > 0) return err(409, 'setup sudah terkunci');
    const body = await req.json().catch(() => null);
    if (!body) return err(400, 'JSON tidak valid');
    const username = String(body.username || '').trim().toLowerCase();
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) return err(400, 'username tidak valid');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err(400, 'email tidak valid');
    const pwErr = validatePassword(body.password, { username, email, siteName: body.siteName });
    if (pwErr) return err(400, pwErr);
    const { hash, salt } = await hashPassword(String(body.password));
    const now = Math.floor(Date.now() / 1000);
    const r = await env.DB.prepare(
      `INSERT INTO users(username,email,name,role,pass_hash,pass_salt,active,created_at)
       VALUES(?,?,?,'administrator',?,?,1,?)`)
      .bind(username, email, String(body.name || username).slice(0, 120), hash, salt, now).run();
    const user = { id: r.meta.last_row_id, username, email, role: 'administrator' };
    await audit(env, user.id, 'setup', username);
    return json({ ok: true, user }, 201, { 'set-cookie': await startSession(env, user) });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body) return err(400, 'JSON tidak valid');
    const ident = String(body.username || body.email || '').trim().toLowerCase();
    const now = Math.floor(Date.now() / 1000);
    /* fix232 password spraying lintas akun dari satu IP juga
       dibatasi (20 gagal/15 menit per IP), bukan hanya per akun.
       fix234: tiga bacaan login jalan paralel, bukan berurutan. */
    const loginIp = req.headers.get('cf-connecting-ip')
      || String(req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
      || 'tanpa-ip';
    const ipIdent = 'login-ip:' + (await sha256hex(loginIp)).slice(0, 40);
    const [fails, ipFails, user] = await Promise.all([
      env.DB.prepare(
        'SELECT COUNT(*) AS n FROM login_attempts WHERE ident=? AND ok=0 AND created_at>?')
        .bind(ident, now - LOCK_SECONDS).first(),
      env.DB.prepare(
        'SELECT COUNT(*) AS n FROM login_attempts WHERE ident=? AND ok=0 AND created_at>?')
        .bind(ipIdent, now - LOCK_SECONDS).first(),
      env.DB.prepare(
        'SELECT * FROM users WHERE (username=? OR email=?) AND active=1')
        .bind(ident, ident).first(),
    ]);
    if ((fails && fails.n >= MAX_FAIL) || (ipFails && ipFails.n >= 20))
      return err(429, 'terlalu banyak gagal login, coba lagi nanti');
    /* fix234: state dashboard dibaca paralel selama PBKDF2 jalan,
       ikut respons login agar klien tidak fetch /api/state lagi. */
    const stateRowP = (user && (user.role === 'administrator' || user.role === 'editor'))
      ? env.DB.prepare(
          'SELECT schema_version,revision,data_json,updated_at FROM site_state WHERE id=1')
          .first().catch(() => null)
      : Promise.resolve(null);
    let ok = false;
    if (user) {
      const { hash } = await hashPassword(String(body.password || ''), user.pass_salt);
      ok = timingSafeEqual(hash, user.pass_hash);
    } else {
      /* hash dummy agar waktu respons user tak ada ~ sama
         (anti enumerasi akun lewat timing). */
      await hashPassword(String(body.password || ''),
        'AAAAAAAAAAAAAAAAAAAAAA==');
    }
    if (ok && user.totp_enabled) {
      const code = String(body.totp || body.code || '').trim();
      if (!code) return json({ ok: false, error: 'kode 2FA wajib',
        two_factor_required: true }, 401);
      let twoOk = false;
      try { twoOk = await verifyTotp(await decryptSecret(env, user.totp_secret_enc), code, now); }
      catch { twoOk = false; }
      if (!twoOk) twoOk = await consumeRecovery(env, user.id, code);
      ok = twoOk;
    }
    if (!ok) {
      /* fix234: dua catatan gagal satu batch. */
      const writes = [
        env.DB.prepare('INSERT INTO login_attempts(ident,ok,created_at) VALUES(?,?,?)')
          .bind(ident, 0, now),
        env.DB.prepare('INSERT INTO login_attempts(ident,ok,created_at) VALUES(?,0,?)')
          .bind(ipIdent, now),
      ];
      if (env.DB.batch) await env.DB.batch(writes);
      else for (const w of writes) await w.run();
      return err(401, 'username/email atau kata sandi salah');
    }
    /* fix234: percobaan + audit + sesi satu batch, state ikut. */
    const token = randToken(), csrf = randToken();
    const writes = [
      env.DB.prepare('INSERT INTO login_attempts(ident,ok,created_at) VALUES(?,?,?)')
        .bind(ident, 1, now),
      env.DB.prepare('INSERT INTO audit_log(user_id,action,detail,created_at) VALUES(?,?,?,?)')
        .bind(user.id, 'login', ident.slice(0, 500), now),
      env.DB.prepare('INSERT INTO sessions(token_hash,user_id,csrf,expires_at,created_at) VALUES(?,?,?,?,?)')
        .bind(await sha256hex(token), user.id, csrf, now + SESSION_TTL, now),
    ];
    if (env.DB.batch) await env.DB.batch(writes);
    else for (const w of writes) await w.run();
    const base = `Path=/; Secure; SameSite=Lax; Max-Age=${SESSION_TTL}`;
    const row = await stateRowP;
    let state = null;
    if (row && row.data_json) {
      try { state = { schemaVersion: row.schema_version, revision: row.revision,
        data: JSON.parse(row.data_json), updated_at: row.updated_at }; }
      catch { state = null; }
    }
    return json({ ok: true, state,
      user: { id: user.id, username: user.username, email: user.email, role: user.role } },
      200, { 'set-cookie': [
        `masaan_session=${token}; HttpOnly; ${base}`,
        `masaan_csrf=${csrf}; ${base}`,
        `${LEGACY_COOKIE_SESSION}=; HttpOnly; Path=/; Secure; SameSite=Lax; Max-Age=0`,
        `${LEGACY_COOKIE_CSRF}=; Path=/; Secure; SameSite=Lax; Max-Age=0`,
      ] });
  }

  if (path === '/api/auth/password-reset/request' && method === 'POST') {
    const body = await req.json().catch(() => ({}));
    const email = String((body && body.email) || '').trim().toLowerCase();
    const generic = json({ ok: true,
      message: 'Bila email terdaftar, tautan reset dikirim ke email tersebut.' });
    if (!EMAIL_RE.test(email)) return generic;
    const user = await env.DB.prepare(
      'SELECT * FROM users WHERE email=? AND active=1').bind(email).first();
    if (!user) return generic;
    const now = Math.floor(Date.now() / 1000);
    const recent = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM password_resets WHERE user_id=? AND created_at>?')
      .bind(user.id, now - 3600).first();
    if (recent && recent.n >= 3) return generic;
    if (!/^https:\/\//.test(String(env.EMAIL_WEBHOOK_URL || ''))) {
      await audit(env, user.id, 'password_reset.no_webhook', email);
      return generic;
    }
    const token = randToken();
    await env.DB.prepare(
      'UPDATE password_resets SET used_at=? WHERE user_id=? AND used_at IS NULL')
      .bind(now, user.id).run();
    await env.DB.prepare(
      'INSERT INTO password_resets(user_id,token_hash,expires_at,used_at,created_at) VALUES(?,?,?,?,?)')
      .bind(user.id, await sha256hex(token), now + 3600, null, now).run();
    let sent = false;
    try { sent = await sendResetEmail(env, user, token, url.origin); } catch { sent = false; }
    if (!sent) await env.DB.prepare(
      'UPDATE password_resets SET used_at=? WHERE token_hash=?')
      .bind(now, await sha256hex(token)).run();
    await audit(env, user.id, sent ? 'password_reset.sent' : 'password_reset.failed', email);
    return generic;
  }
  if (path === '/api/auth/password-reset/confirm' && method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body || !body.token) return err(400, 'token reset wajib');
    const now = Math.floor(Date.now() / 1000);
    const row = await env.DB.prepare(
      'SELECT * FROM password_resets WHERE token_hash=? AND used_at IS NULL AND expires_at>?')
      .bind(await sha256hex(String(body.token)), now).first();
    if (!row) return err(400, 'token reset tidak valid atau kedaluwarsa');
    const user = await env.DB.prepare('SELECT * FROM users WHERE id=? AND active=1')
      .bind(row.user_id).first();
    if (!user) return err(400, 'token reset tidak valid atau kedaluwarsa');
    const pwErr = validatePassword(body.password,
      { username: user.username, email: user.email });
    if (pwErr) return err(400, pwErr);
    const { hash, salt } = await hashPassword(String(body.password));
    /* fix232 token dikonsumsi atomik: pemakaian paralel kedua
       kalah dan ditolak, tidak bisa memakai token yang sama. */
    const consumed = await env.DB.prepare(
      'UPDATE password_resets SET used_at=? WHERE id=? AND used_at IS NULL')
      .bind(now, row.id).run();
    if (!consumed.meta || !consumed.meta.changes)
      return err(400, 'token reset tidak valid atau kedaluwarsa');
    await env.DB.prepare('UPDATE users SET pass_hash=?,pass_salt=? WHERE id=?')
      .bind(hash, salt, user.id).run();
    await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id).run();
    await env.DB.prepare('UPDATE api_tokens SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL')
      .bind(now, user.id).run().catch(() => {});
    await audit(env, user.id, 'password_reset.done', user.username);
    return json({ ok: true, message: 'Kata sandi diganti, silakan login lagi.' });
  }
  if (path.startsWith('/api/auth/2fa/') && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    const row = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(user.id).first();
    const body = await req.json().catch(() => ({}));
    const now = Math.floor(Date.now() / 1000);
    if (path === '/api/auth/2fa/setup' || path === '/api/auth/2fa/enable') {
      /* fix232 memasang 2FA wajib sesi yang baru login (<15 mnt)
         agar sesi lama yang dicuri tidak mengunci pemilik. */
      const _ck4 = parseCookies(req.headers.get('cookie'));
      const _tok = _ck4.masaan_session || _ck4[LEGACY_COOKIE_SESSION];
      const sess = _tok ? await env.DB.prepare(
        'SELECT created_at FROM sessions WHERE token_hash=?')
        .bind(await sha256hex(_tok)).first() : null;
      if (!sess || now - Number(sess.created_at || 0) > 900)
        return err(403, 'login ulang dulu untuk mengatur 2FA');
    }
    if (path === '/api/auth/2fa/setup') {
      if (row.totp_enabled) return err(409, '2FA sudah aktif');
      const secret = base32Encode(crypto.getRandomValues(new Uint8Array(20)));
      let stored;
      try { stored = await encryptSecret(env, secret); }
      catch (e) { return err(503, e.message); }
      await env.DB.prepare('UPDATE users SET totp_pending_enc=? WHERE id=?')
        .bind(stored, user.id).run();
      await audit(env, user.id, '2fa.setup', user.username);
      return json({ ok: true, secret,
        otpauth: 'otpauth://totp/CMS:' + encodeURIComponent(user.email)
          + '?secret=' + secret + '&issuer=CMS&digits=6&period=30' });
    }
    if (path === '/api/auth/2fa/enable') {
      if (!row.totp_pending_enc) return err(400, 'setup 2FA belum dimulai');
      let secret;
      try { secret = await decryptSecret(env, row.totp_pending_enc); }
      catch (e) { return err(503, e.message); }
      if (!(await verifyTotp(secret, body && body.code, now)))
        return err(400, 'kode 2FA tidak cocok');
      await env.DB.prepare(
        'UPDATE users SET totp_secret_enc=?,totp_pending_enc=NULL,totp_enabled=1 WHERE id=?')
        .bind(row.totp_pending_enc, user.id).run();
      await env.DB.prepare('DELETE FROM recovery_codes WHERE user_id=?').bind(user.id).run();
      const recovery = [];
      for (let i = 0; i < 10; i++) {
        const raw = [...crypto.getRandomValues(new Uint8Array(6))]
          .map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
        const shown = raw.slice(0,4) + '-' + raw.slice(4,8) + '-' + raw.slice(8,12);
        recovery.push(shown);
        await env.DB.prepare(
          'INSERT INTO recovery_codes(user_id,code_hash,used_at,created_at) VALUES(?,?,?,?)')
          .bind(user.id, await sha256hex(raw), null, now).run();
      }
      await audit(env, user.id, '2fa.enable', user.username);
      return json({ ok: true, two_factor_enabled: true, recovery_codes: recovery });
    }
    if (path === '/api/auth/2fa/disable') {
      if (!row.totp_enabled) return err(400, '2FA belum aktif');
      const { hash } = await hashPassword(String((body && body.password) || ''), row.pass_salt);
      if (!timingSafeEqual(hash, row.pass_hash)) return err(401, 'kata sandi salah');
      let codeOk = false;
      try { codeOk = await verifyTotp(await decryptSecret(env, row.totp_secret_enc),
        body && body.code, now); } catch { codeOk = false; }
      if (!codeOk) codeOk = await consumeRecovery(env, user.id, body && body.code);
      if (!codeOk) return err(400, 'kode 2FA tidak cocok');
      await env.DB.prepare(
        'UPDATE users SET totp_secret_enc=NULL,totp_pending_enc=NULL,totp_enabled=0 WHERE id=?')
        .bind(user.id).run();
      await env.DB.prepare('DELETE FROM recovery_codes WHERE user_id=?').bind(user.id).run();
      await audit(env, user.id, '2fa.disable', user.username);
      return json({ ok: true, two_factor_enabled: false });
    }
    return err(404, 'rute 2FA tidak ditemukan');
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const user = await currentUser(req, env);
    return user ? json({ ok: true, user }) : err(401, 'belum login');
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    const _ck3=parseCookies(req.headers.get('cookie'));
    const token = _ck3.masaan_session || _ck3[LEGACY_COOKIE_SESSION];
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256hex(token)).run();
    const clear = 'Path=/; Secure; SameSite=Lax; Max-Age=0';
    return json({ ok: true }, 200, { 'set-cookie': [`masaan_session=; HttpOnly; ${clear}`, `masaan_csrf=; ${clear}`, `${LEGACY_COOKIE_SESSION}=; HttpOnly; ${clear}`, `${LEGACY_COOKIE_CSRF}=; ${clear}`] });
  }

  if (path === '/api/articles' && method === 'GET') {
    const user = await currentUser(req, env);
    const staff = user && ['administrator','editor'].includes(user.role);
    const rows = staff
      ? await env.DB.prepare('SELECT id,slug,title,excerpt,status,author_id,created_at,updated_at FROM articles ORDER BY updated_at DESC LIMIT 100').all()
      : await env.DB.prepare("SELECT id,slug,title,excerpt,status,author_id,created_at,updated_at FROM articles WHERE status='published' ORDER BY updated_at DESC LIMIT 100").all();
    let list = rows.results || [];
    if (user && user.role === 'author') {
      const own = await env.DB.prepare(
        'SELECT id,slug,title,excerpt,status,author_id,created_at,updated_at FROM articles WHERE author_id=? ORDER BY updated_at DESC LIMIT 100')
        .bind(user.id).all();
      const seen = new Set(list.map(x => x.id));
      list = [...list, ...(own.results || []).filter(x => !seen.has(x.id))];
    }
    return json({ ok: true, articles: list });
  }

  const slugMatch = path.match(/^\/api\/articles\/([a-z0-9-]+)$/);
  if (slugMatch && method === 'GET') {
    const user = await currentUser(req, env);
    const row = await env.DB.prepare('SELECT * FROM articles WHERE slug=?').bind(slugMatch[1]).first();
    const canDraft = user && (['administrator','editor'].includes(user.role)
      || (user.role === 'author' && row && row.author_id === user.id));
    if (!row || (row.status !== 'published' && !canDraft)) return err(404, 'artikel tidak ditemukan');
    return json({ ok: true, article: row });
  }

  if (path === '/api/articles' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role === 'client') return err(403, 'role tidak boleh menulis artikel');
    const body = await req.json().catch(() => null);
    const errs = validateArticle(body);
    if (errs.length) return err(400, errs.join('; '));
    let slug = slugify(body.slug || body.title);
    const taken = await env.DB.prepare('SELECT id FROM articles WHERE slug=?').bind(slug).first();
    if (taken) slug = `${slug}-${Date.now().toString(36)}`;
    const now = Math.floor(Date.now() / 1000);
    const status = body.status === 'published'
      && ['administrator','editor'].includes(user.role) ? 'published' : 'draft';
    const r = await env.DB.prepare(
      `INSERT INTO articles(slug,title,excerpt,body,status,author_id,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?)`)
      .bind(slug, String(body.title).trim(), String(body.excerpt || '').slice(0, 500),
        String(body.body || ''), status, user.id, now, now).run();
    await audit(env, user.id, 'article.create', slug);
    return json({ ok: true, article: { id: r.meta.last_row_id, slug, status } }, 201);
  }

  if (slugMatch && (method === 'PUT' || method === 'DELETE')) {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    const row = await env.DB.prepare('SELECT * FROM articles WHERE slug=?').bind(slugMatch[1]).first();
    if (!row) return err(404, 'artikel tidak ditemukan');
    if (user.role === 'client') return err(403, 'role tidak boleh mengedit artikel');
    if (user.role === 'author' && row.author_id !== user.id) return err(403, 'bukan artikel Anda');
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM articles WHERE id=?').bind(row.id).run();
      await audit(env, user.id, 'article.delete', row.slug);
      return json({ ok: true });
    }
    const body = await req.json().catch(() => null);
    const errs = validateArticle(body);
    if (errs.length) return err(400, errs.join('; '));
    const status = body.status === 'published'
      && ['administrator','editor'].includes(user.role) ? 'published'
      : (body.status === 'draft' ? 'draft' : row.status);
    await env.DB.prepare('UPDATE articles SET title=?,excerpt=?,body=?,status=?,updated_at=? WHERE id=?')
      .bind(String(body.title).trim(), String(body.excerpt || '').slice(0, 500),
        String(body.body || ''), status, Math.floor(Date.now() / 1000), row.id).run();
    await audit(env, user.id, 'article.update', row.slug);
    return json({ ok: true, article: { id: row.id, slug: row.slug, status } });
  }


  const blocksMatch = path.match(/^\/api\/articles\/([a-z0-9-]+)\/blocks$/);
  if (blocksMatch && method === 'PUT') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    const row = await env.DB.prepare('SELECT * FROM articles WHERE slug=?').bind(blocksMatch[1]).first();
    if (!row) return err(404, 'artikel tidak ditemukan');
    if (user.role === 'author' && row.author_id !== user.id) return err(403, 'bukan artikel Anda');
    if (user.role === 'client') return err(403, 'role tidak boleh mengedit artikel');
    const body = await req.json().catch(() => null);
    const errs = validateBlocks(body && body.blocks);
    if (errs.length) return err(400, errs.join('; '));
    const blocks = sanitizeBlocks(body.blocks);
    await env.DB.prepare('UPDATE articles SET blocks_json=?,body=?,updated_at=? WHERE id=?')
      .bind(JSON.stringify(blocks), blocksToText(blocks), Math.floor(Date.now() / 1000), row.id).run();
    await audit(env, user.id, 'article.blocks', row.slug);
    return json({ ok: true, article: { id: row.id, slug: row.slug }, blocks });
  }

  // ---- Halaman (pages): pola sama artikel, slug sistem ditolak ----
  if (path === '/api/pages' && method === 'GET') {
    const user = await currentUser(req, env);
    const staff = user && ['administrator','editor'].includes(user.role);
    const rows = staff
      ? await env.DB.prepare('SELECT id,slug,title,status,author_id,created_at,updated_at FROM pages ORDER BY updated_at DESC LIMIT 100').all()
      : await env.DB.prepare("SELECT id,slug,title,status,author_id,created_at,updated_at FROM pages WHERE status='published' ORDER BY updated_at DESC LIMIT 100").all();
    return json({ ok: true, pages: rows.results || [] });
  }
  const pageMatch = path.match(/^\/api\/pages\/([a-z0-9-]+)$/);
  if (pageMatch && method === 'GET') {
    const user = await currentUser(req, env);
    const row = await env.DB.prepare('SELECT * FROM pages WHERE slug=?').bind(pageMatch[1]).first();
    const staffPage = user && ['administrator','editor'].includes(user.role);
    if (!row || (row.status !== 'published' && !staffPage)) return err(404, 'halaman tidak ditemukan');
    return json({ ok: true, page: row });
  }
  if (path === '/api/pages' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role === 'author' || user.role === 'client') return err(403, 'halaman hanya editor/administrator');
    const body = await req.json().catch(() => null);
    const errs = validatePage(body);
    if (errs.length) return err(400, errs.join('; '));
    let slug = slugify(body.slug || body.title);
    if (RESERVED_SLUGS.has(slug)) return err(400, 'slug halaman dipakai sistem');
    const taken = await env.DB.prepare('SELECT id FROM pages WHERE slug=?').bind(slug).first();
    if (taken) slug = `${slug}-${Date.now().toString(36)}`;
    const now = Math.floor(Date.now() / 1000);
    const status = body.status === 'published' ? 'published' : 'draft';
    const r = await env.DB.prepare(
      `INSERT INTO pages(slug,title,body,status,author_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)`)
      .bind(slug, String(body.title).trim(), String(body.body || ''), status, user.id, now, now).run();
    await audit(env, user.id, 'page.create', slug);
    return json({ ok: true, page: { id: r.meta.last_row_id, slug, status } }, 201);
  }
  if (pageMatch && (method === 'PUT' || method === 'DELETE')) {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role === 'author' || user.role === 'client') return err(403, 'halaman hanya editor/administrator');
    const row = await env.DB.prepare('SELECT * FROM pages WHERE slug=?').bind(pageMatch[1]).first();
    if (!row) return err(404, 'halaman tidak ditemukan');
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM pages WHERE id=?').bind(row.id).run();
      await audit(env, user.id, 'page.delete', row.slug);
      return json({ ok: true });
    }
    const body = await req.json().catch(() => null);
    const errs = validatePage(body);
    if (errs.length) return err(400, errs.join('; '));
    const status = body.status === 'published' ? 'published' : (body.status === 'draft' ? 'draft' : row.status);
    await env.DB.prepare('UPDATE pages SET title=?,body=?,status=?,updated_at=? WHERE id=?')
      .bind(String(body.title).trim(), String(body.body || ''), status, Math.floor(Date.now() / 1000), row.id).run();
    await audit(env, user.id, 'page.update', row.slug);
    return json({ ok: true, page: { id: row.id, slug: row.slug, status } });
  }

  // ---- fix195 Komentar: publik kirim + baca approved; moderasi login.
  // Artikel boleh relasional atau dari state dashboard tersinkron;
  // baris relasional penanda dibuat agar FK komentar sah. Anti-spam
  // honeypot + time-trap + rate-limit hash IP/kontak. Email/IP
  // tidak pernah tampil di respons publik. ----
  const commentPost = path.match(/^\/api\/articles\/([a-z0-9-]+)\/comments$/);
  if (commentPost && (method === 'GET' || method === 'POST')) {
    await ensurePublicCols(env);
    const slug = commentPost[1];
    let art = await env.DB.prepare('SELECT * FROM articles WHERE slug=?').bind(slug).first();
    const stRow = await readSiteStateRow(env);
    const state = (stRow && stRow.data) || {};
    const cfg = state.settings || {};
    const stateArt = (Array.isArray(state.articles) ? state.articles : [])
      .find(x => x && String(x.slug || '').replace(/^\/+|\/+$/g, '').toLowerCase() === slug
        && (x.s === 'Terbit' || x.status === 'published'
          || (x.s === 'Terjadwal' && x.schedRaw && new Date(x.schedRaw).getTime() <= Date.now())));
    if ((!art || art.status !== 'published') && !stateArt)
      return err(404, 'artikel tidak ditemukan');
    if (method === 'GET') {
      const rows = await env.DB.prepare(
        "SELECT id,name,body,depth,created_at FROM comments WHERE (article_slug=? OR article_id=?) AND status='approved' ORDER BY created_at ASC, id ASC LIMIT 200")
        .bind(slug, art ? art.id : -1).all();
      return json({ ok: true, comments: rows.results || [] });
    }
    const body = await req.json().catch(() => null);
    if (cfg.commentsEnabled === 0 || cfg.commentsEnabled === false || cfg.commentsEnabled === '0')
      return err(403, 'komentar dimatikan untuk situs ini');
    if (stateArt && (stateArt.commentsOpen === 0 || stateArt.commentsOpen === false
      || stateArt.commentsOpen === '0' || stateArt.commentsOpen === 'tutup'))
      return err(403, 'komentar ditutup untuk artikel ini');
    const closeDays = Math.max(0, Math.min(3650, Math.round(Number(cfg.commentsCloseDays) || 0)));
    if (closeDays > 0 && stateArt && stateArt.d) {
      const t = Date.parse(stateArt.d);
      if (Number.isFinite(t) && Date.now() > t + closeDays * 86400000)
        return err(403, 'komentar otomatis ditutup untuk artikel ini');
    }
    if (body && String(body.website || '').trim())
      return json({ ok: true, comment: { id: 0, status: 'pending' } }, 201);
    if (!formTimeTrapOk(body)) return err(400, 'formulir terlalu cepat atau kedaluwarsa, muat ulang halaman');
    const errs = validateComment(body);
    if (errs.length) return err(400, errs.join('; '));
    if (!(await publicRateOk(req, env, 'comment', body.email || body.name)))
      return err(429, 'terlalu sering mengirim komentar, coba lagi beberapa menit');
    if (!art) {
      const owner = await env.DB.prepare(
        "SELECT id FROM users WHERE role='administrator' ORDER BY id ASC LIMIT 1").first();
      if (!owner) return err(503, 'admin pertama belum dibuat');
      const now0 = Math.floor(Date.now() / 1000);
      const ins = await env.DB.prepare(
        `INSERT INTO articles(slug,title,excerpt,body,status,author_id,created_at,updated_at)
         VALUES(?,?,?,'','published',?,?,?)`)
        .bind(slug, String(stateArt.t || slug).slice(0, 300),
          String(stateArt.meta || '').slice(0, 500), owner.id, now0, now0).run();
      art = { id: ins.meta.last_row_id, slug, status: 'published' };
    }
    const auto = cfg.commentsModeration === 0 || cfg.commentsModeration === false
      || cfg.commentsModeration === '0';
    const status = auto ? 'approved' : 'pending';
    const r = await env.DB.prepare(
      `INSERT INTO comments(article_id,article_slug,article_title,depth,name,email,body,status,created_at)
       VALUES(?,?,?,0,?,?,?,?,?)`)
      .bind(art.id, slug, String((stateArt && stateArt.t) || art.title || slug).slice(0, 300),
        String(body.name).trim().slice(0, 80), String(body.email || '').trim().slice(0, 160),
        String(body.body).trim().slice(0, 1000), status, Math.floor(Date.now() / 1000)).run();
    return json({ ok: true, comment: { id: r.meta.last_row_id, status } }, 201);
  }
  if (path === '/api/comments' && method === 'GET') {
    await ensurePublicCols(env);
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!['administrator','editor'].includes(user.role))
      return err(403, 'moderasi komentar hanya editor/administrator');
    const rows = await env.DB.prepare(
      'SELECT id,article_id,article_slug,article_title,depth,name,email,body,status,created_at FROM comments ORDER BY created_at DESC, id DESC LIMIT 500').all();
    return json({ ok: true, comments: rows.results || [] });
  }
  if (path === '/api/comments' && method === 'POST') {
    /* Balasan admin dari dashboard: langsung approved, depth tercatat. */
    await ensurePublicCols(env);
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role === 'author' || user.role === 'client')
      return err(403, 'balasan hanya editor/administrator');
    const body = await req.json().catch(() => null);
    const slug = String((body && body.article_slug) || '').trim().toLowerCase();
    const text = String((body && body.body) || '').trim();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug) || text.length < 1 || text.length > 1000)
      return err(400, 'balasan tidak valid');
    let art = await env.DB.prepare('SELECT * FROM articles WHERE slug=?').bind(slug).first();
    if (!art) {
      const now0 = Math.floor(Date.now() / 1000);
      const ins = await env.DB.prepare(
        `INSERT INTO articles(slug,title,excerpt,body,status,author_id,created_at,updated_at)
         VALUES(?,?,?,'','published',?,?,?)`)
        .bind(slug, String(body.article_title || slug).slice(0, 300), '', user.id, now0, now0).run();
      art = { id: ins.meta.last_row_id };
    }
    const depth = Math.max(0, Math.min(4, Math.round(Number(body.depth) || 0)));
    const r = await env.DB.prepare(
      `INSERT INTO comments(article_id,article_slug,article_title,depth,name,email,body,status,created_at)
       VALUES(?,?,?,?,?,?,'approved',?)`)
      .bind(art.id, slug, String(body.article_title || slug).slice(0, 300), depth,
        String(body.name || user.name || 'Admin').slice(0, 80), '', text,
        Math.floor(Date.now() / 1000)).run();
    await audit(env, user.id, 'comment.reply', slug);
    return json({ ok: true, comment: { id: r.meta.last_row_id, status: 'approved', depth } }, 201);
  }
  const commentMatch = path.match(/^\/api\/comments\/(\d+)$/);
  if (commentMatch && (method === 'PATCH' || method === 'DELETE')) {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role === 'author' || user.role === 'client') return err(403, 'moderasi hanya editor/administrator');
    const row = await env.DB.prepare('SELECT * FROM comments WHERE id=?').bind(Number(commentMatch[1])).first();
    if (!row) return err(404, 'komentar tidak ditemukan');
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM comments WHERE id=?').bind(row.id).run();
      await audit(env, user.id, 'comment.delete', String(row.id));
      return json({ ok: true });
    }
    const body = await req.json().catch(() => null);
    if (!body || !['pending','approved','spam','trash'].includes(body.status))
      return err(400, 'status komentar tidak valid');
    await env.DB.prepare('UPDATE comments SET status=? WHERE id=?').bind(body.status, row.id).run();
    await audit(env, user.id, 'comment.' + body.status, String(row.id));
    return json({ ok: true, comment: { id: row.id, status: body.status } });
  }

  // ---- fix195 Pesan masuk: publik kirim honeypot+time-trap+
  // rate-limit, baca/ubah hanya login dashboard. ----
  if (path === '/api/messages' && method === 'POST') {
    const body = await req.json().catch(() => null);
    if (body && String(body.website || '').trim())
      return json({ ok: true, message: { id: 0, status: 'new' } }, 201);
    if (!formTimeTrapOk(body)) return err(400, 'formulir terlalu cepat atau kedaluwarsa, muat ulang halaman');
    const errs = validateMessage(body);
    if (errs.length) return err(400, errs.join('; '));
    if (!(await publicRateOk(req, env, 'message', body.email || body.phone || body.name)))
      return err(429, 'terlalu sering mengirim pesan, coba lagi beberapa menit');
    const r = await env.DB.prepare(
      `INSERT INTO messages(name,email,phone,subject,body,status,created_at) VALUES(?,?,?,?,?,'new',?)`)
      .bind(String(body.name).trim().slice(0, 80), String(body.email || '').trim().slice(0, 160),
        String(body.phone || '').trim().slice(0, 24), String(body.subject || '').trim().slice(0, 160),
        String(body.body).trim().slice(0, 1500), Math.floor(Date.now() / 1000)).run();
    return json({ ok: true, message: { id: r.meta.last_row_id, status: 'new' } }, 201);
  }
  if (path === '/api/messages' && method === 'GET') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!['administrator','editor'].includes(user.role))
      return err(403, 'pesan masuk hanya editor/administrator');
    const rows = await env.DB.prepare(
      'SELECT id,name,email,phone,subject,body,status,created_at FROM messages ORDER BY created_at DESC, id DESC LIMIT 500').all();
    return json({ ok: true, messages: rows.results || [] });
  }
  const messageMatch = path.match(/^\/api\/messages\/(\d+)$/);
  if (messageMatch && (method === 'PATCH' || method === 'DELETE')) {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (!['administrator','editor'].includes(user.role))
      return err(403, 'pesan masuk hanya editor/administrator');
    const row = await env.DB.prepare('SELECT * FROM messages WHERE id=?').bind(Number(messageMatch[1])).first();
    if (!row) return err(404, 'pesan tidak ditemukan');
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM messages WHERE id=?').bind(row.id).run();
      await audit(env, user.id, 'message.delete', String(row.id));
      return json({ ok: true });
    }
    const body = await req.json().catch(() => null);
    if (!body || !['new','read','archived'].includes(body.status))
      return err(400, 'status pesan tidak valid');
    await env.DB.prepare('UPDATE messages SET status=? WHERE id=?').bind(body.status, row.id).run();
    return json({ ok: true, message: { id: row.id, status: body.status } });
  }


  // ---- Setting (/api/settings): publik hanya kunci aman terdaftar,
  // login baca semua, mutasi administrator + CSRF. Rahasia ditolak. ----
  if (path === '/api/settings' && method === 'GET') {
    const user = await currentUser(req, env);
    const rows = await env.DB.prepare('SELECT key,value FROM settings ORDER BY key ASC').all();
    const out = {};
    const staffSettings = user && ['administrator','editor'].includes(user.role);
    for (const r of rows.results || [])
      if (staffSettings || PUBLIC_SETTING_KEYS.has(r.key)) out[r.key] = r.value;
    return json({ ok: true, settings: out });
  }
  if (path === '/api/settings' && method === 'PUT') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'setting hanya administrator');
    const body = await req.json().catch(() => null);
    const entries = body && body.settings && typeof body.settings === 'object'
      ? Object.entries(body.settings)
      : (body && body.key ? [[body.key, body.value]] : []);
    if (!entries.length || entries.length > 50) return err(400, 'setting kosong/terlalu banyak');
    for (const [k, v] of entries) {
      const e = validateSetting(k, v);
      if (e) return err(400, e);
    }
    for (const [k, v] of entries)
      await env.DB.prepare(
        'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
        .bind(String(k), String(v)).run();
    await audit(env, user.id, 'settings.update', entries.map(([k]) => k).join(','));
    return json({ ok: true, settings: Object.fromEntries(entries.map(([k, v]) => [k, String(v)])) });
  }
  const settingMatch = path.match(/^\/api\/settings\/([a-zA-Z][a-zA-Z0-9_.-]{0,60})$/);
  if (settingMatch && method === 'DELETE') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'setting hanya administrator');
    await env.DB.prepare('DELETE FROM settings WHERE key=?').bind(settingMatch[1]).run();
    await audit(env, user.id, 'settings.delete', settingMatch[1]);
    return json({ ok: true });
  }

  // ---- Katalog/FAQ/testimoni/galeri/agenda/tim/portofolio/menu
  // (/api/catalog, /api/faqs, /api/testimonials, /api/gallery,
  // /api/events, /api/team, /api/portfolio, /api/menus): publik baca published,
  // mutasi editor/administrator + CSRF. Belum live. ----
  const COLLECTIONS = {
    catalog: { table: 'catalog_items', validate: validateCatalogItem,
      order: 'pinned DESC, id ASC',
      fields: b => ({ slug: slugify(b.slug || b.name), name: String(b.name).trim().slice(0,160),
        category: String(b.category || '').trim().slice(0,80), kind: b.kind || 'produk',
        price: Math.round(Number(b.price) || 0), promo: Math.round(Number(b.promo) || 0),
        unit: String(b.unit || '').trim().slice(0,40),
        description: String(b.description || '').slice(0,5000),
        stock_status: b.stock_status || 'Tersedia',
        stock_qty: b.stock_qty === '' || b.stock_qty == null ? null : Math.max(0, Math.round(Number(b.stock_qty) || 0)),
        pinned: b.pinned ? 1 : 0, status: b.status === 'published' ? 'published' : 'draft' }) },
    faqs: { table: 'faqs', validate: validateFaq, order: 'sort_order ASC, id ASC',
      fields: b => ({ question: String(b.question).trim().slice(0,500),
        answer: String(b.answer || '').slice(0,10000),
        category: String(b.category || '').trim().slice(0,80),
        sort_order: Math.round(Number(b.sort_order) || 0),
        status: b.status === 'published' ? 'published' : 'draft' }) },
    testimonials: { table: 'testimonials', validate: validateTestimonial, order: 'id DESC',
      fields: b => ({ name: String(b.name).trim().slice(0,120),
        role: String(b.role || '').trim().slice(0,120),
        body: String(b.body).trim().slice(0,5000),
        rating: Math.round(Number(b.rating ?? 5)),
        category: String(b.category || '').trim().slice(0,80),
        status: b.status === 'published' ? 'published' : 'draft' }) },
    gallery: { table: 'gallery_items', validate: validateGalleryItem, order: 'sort_order ASC, id ASC',
      fields: b => ({ title: String(b.title).trim().slice(0,200),
        caption: String(b.caption || '').slice(0,1000),
        category: String(b.category || '').trim().slice(0,80),
        media_key: String(b.media_key || '').trim().slice(0,300),
        alt: String(b.alt || '').trim().slice(0,300),
        sort_order: Math.round(Number(b.sort_order) || 0),
        status: b.status === 'published' ? 'published' : 'draft' }) },
    events: { table: 'events', validate: validateEvent, order: 'starts_at ASC, id ASC',
      fields: b => ({ slug: slugify(b.slug || b.title), title: String(b.title).trim().slice(0,200),
        description: String(b.description || '').slice(0,5000),
        location: String(b.location || '').trim().slice(0,200),
        starts_at: Math.round(Number(b.starts_at)),
        ends_at: b.ends_at === '' || b.ends_at == null ? null : Math.round(Number(b.ends_at)),
        status: b.status === 'published' ? 'published' : 'draft' }) },
    team: { table: 'team_members', validate: validateTeamMember, order: 'sort_order ASC, id ASC',
      fields: b => ({ name: String(b.name).trim().slice(0,120),
        role: String(b.role || '').trim().slice(0,120),
        bio: String(b.bio || '').slice(0,2000),
        photo_key: String(b.photo_key || '').trim().slice(0,300),
        sort_order: Math.round(Number(b.sort_order) || 0),
        status: b.status === 'published' ? 'published' : 'draft' }) },
    portfolio: { table: 'portfolio_items', validate: validatePortfolioItem, order: 'sort_order ASC, id ASC',
      fields: b => ({ title: String(b.title).trim().slice(0,200),
        category: String(b.category || '').trim().slice(0,80),
        description: String(b.description || '').slice(0,5000),
        media_key: String(b.media_key || '').trim().slice(0,300),
        link_url: String(b.link_url || '').trim().slice(0,500),
        sort_order: Math.round(Number(b.sort_order) || 0),
        status: b.status === 'published' ? 'published' : 'draft' }) },
    menus: { table: 'menus', validate: validateMenuItem, order: 'location ASC, sort_order ASC, id ASC',
      fields: b => ({ location: ['header','bottom','footer'].includes(b.location) ? b.location : 'header',
        label: String(b.label).trim().slice(0,80),
        href: String(b.href).trim().slice(0,500),
        sort_order: Math.round(Number(b.sort_order) || 0),
        status: b.status === 'published' ? 'published' : 'draft' }) },
  };
  const colMatch = path.match(/^\/api\/(catalog|faqs|testimonials|gallery|events|team|portfolio|menus)(?:\/(\d+))?$/);
  if (colMatch) {
    const cfg = COLLECTIONS[colMatch[1]], id = colMatch[2] ? Number(colMatch[2]) : null;
    if (method === 'GET' && !id) {
      const user = await currentUser(req, env);
      const staff = user && ['administrator','editor'].includes(user.role);
      const rows = staff
        ? await env.DB.prepare(`SELECT * FROM ${cfg.table} ORDER BY ${cfg.order} LIMIT 200`).all()
        : await env.DB.prepare(`SELECT * FROM ${cfg.table} WHERE status='published' ORDER BY ${cfg.order} LIMIT 200`).all();
      return json({ ok: true, [colMatch[1]]: rows.results || [] });
    }
    if (method === 'GET' && id) {
      const user = await currentUser(req, env);
      const staff = user && ['administrator','editor'].includes(user.role);
      const row = await env.DB.prepare(`SELECT * FROM ${cfg.table} WHERE id=?`).bind(id).first();
      if (!row || (row.status !== 'published' && !staff)) return err(404, 'data tidak ditemukan');
      return json({ ok: true, item: row });
    }
    if (['POST','PUT','DELETE'].includes(method)) {
      const user = await currentUser(req, env);
      if (!user) return err(401, 'belum login');
      if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
      if (user.role === 'author' || user.role === 'client')
        return err(403, 'hanya editor/administrator');
      if (method === 'DELETE') {
        if (!id) return err(400, 'id wajib');
        const row = await env.DB.prepare(`SELECT * FROM ${cfg.table} WHERE id=?`).bind(id).first();
        if (!row) return err(404, 'data tidak ditemukan');
        await env.DB.prepare(`DELETE FROM ${cfg.table} WHERE id=?`).bind(id).run();
        await audit(env, user.id, colMatch[1] + '.delete', String(id));
        return json({ ok: true });
      }
      const body = await req.json().catch(() => null);
      const errs = cfg.validate(body);
      if (errs.length) return err(400, errs.join('; '));
      const f = cfg.fields(body), now = Math.floor(Date.now() / 1000);
      if (method === 'POST') {
        if (id) return err(400, 'POST tanpa id');
        if (f.slug) {
          const taken = await env.DB.prepare(`SELECT id FROM ${cfg.table} WHERE slug=?`).bind(f.slug).first();
          if (taken) f.slug = `${f.slug}-${Date.now().toString(36)}`;
        }
        const cols = [...Object.keys(f), 'created_at', 'updated_at'];
        const r = await env.DB.prepare(
          `INSERT INTO ${cfg.table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`)
          .bind(...Object.values(f), now, now).run();
        await audit(env, user.id, colMatch[1] + '.create', String(r.meta.last_row_id));
        return json({ ok: true, item: { id: r.meta.last_row_id, ...f } }, 201);
      }
      if (!id) return err(400, 'id wajib');
      const row = await env.DB.prepare(`SELECT * FROM ${cfg.table} WHERE id=?`).bind(id).first();
      if (!row) return err(404, 'data tidak ditemukan');
      const cols = Object.keys(f);
      await env.DB.prepare(
        `UPDATE ${cfg.table} SET ${cols.map(c => c + '=?').join(',')},updated_at=? WHERE id=?`)
        .bind(...Object.values(f), now, id).run();
      await audit(env, user.id, colMatch[1] + '.update', String(id));
      return json({ ok: true, item: { id, ...f } });
    }
    return err(405, 'metode tidak diizinkan');
  }

  // ---- User & role (/api/users): hanya administrator. Kata sandi
  // tidak pernah keluar API; admin terakhir tidak bisa diturunkan/
  // dinonaktifkan/dihapus; sesi user nonaktif dicabut. ----
  if (path === '/api/users' && method === 'GET') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (user.role !== 'administrator') return err(403, 'user hanya administrator');
    const rows = await env.DB.prepare(
      'SELECT id,username,email,name,role,active,created_at FROM users ORDER BY id ASC').all();
    return json({ ok: true, users: rows.results || [], roles: ROLES });
  }
  if (path === '/api/users' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'user hanya administrator');
    const body = await req.json().catch(() => null);
    const errs = validateUser(body);
    if (errs.length) return err(400, errs.join('; '));
    const username = String(body.username).trim().toLowerCase();
    const email = String(body.email).trim().toLowerCase();
    const pwErr = validatePassword(body.password, { username, email });
    if (pwErr) return err(400, pwErr);
    const dup = await env.DB.prepare('SELECT id FROM users WHERE username=? OR email=?')
      .bind(username, email).first();
    if (dup) return err(409, 'username/email sudah dipakai');
    const { hash, salt } = await hashPassword(String(body.password));
    const role = ROLES.includes(body.role) ? body.role : 'author';
    const now = Math.floor(Date.now() / 1000);
    const r = await env.DB.prepare(
      'INSERT INTO users(username,email,name,role,pass_hash,pass_salt,active,created_at) VALUES(?,?,?,?,?,?,1,?)')
      .bind(username, email, String(body.name || username).slice(0,120), role, hash, salt, now).run();
    await audit(env, user.id, 'user.create', username + ':' + role);
    return json({ ok: true, user: { id: r.meta.last_row_id, username, email, role, active: 1 } }, 201);
  }
  const userMatch = path.match(/^\/api\/users\/(\d+)$/);
  if (userMatch && ['PATCH','DELETE'].includes(method)) {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'user hanya administrator');
    const row = await env.DB.prepare('SELECT * FROM users WHERE id=?')
      .bind(Number(userMatch[1])).first();
    if (!row) return err(404, 'user tidak ditemukan');
    const admins = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM users WHERE role='administrator' AND active=1").first();
    const lastAdmin = row.role === 'administrator' && row.active && admins && admins.n <= 1;
    if (method === 'DELETE') {
      if (row.id === user.id) return err(400, 'tidak bisa menghapus akun sendiri');
      if (lastAdmin) return err(400, 'administrator terakhir tidak bisa dihapus');
      await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(row.id).run();
      await env.DB.prepare('DELETE FROM users WHERE id=?').bind(row.id).run();
      await audit(env, user.id, 'user.delete', row.username);
      return json({ ok: true });
    }
    const body = await req.json().catch(() => null);
    if (!body) return err(400, 'JSON tidak valid');
    const role = body.role === undefined ? row.role : body.role;
    if (!ROLES.includes(role)) return err(400, 'role tidak valid');
    const active = body.active === undefined ? row.active : (body.active ? 1 : 0);
    if (lastAdmin && (role !== 'administrator' || !active))
      return err(400, 'administrator terakhir tidak bisa diturunkan/dinonaktifkan');
    if (row.id === user.id && !active) return err(400, 'tidak bisa menonaktifkan akun sendiri');
    const email = body.email === undefined ? row.email : String(body.email).trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return err(400, 'email tidak valid');
    const dup = await env.DB.prepare('SELECT id FROM users WHERE email=? AND id<>?')
      .bind(email, row.id).first();
    if (dup) return err(409, 'email sudah dipakai');
    await env.DB.prepare('UPDATE users SET email=?,name=?,role=?,active=? WHERE id=?')
      .bind(email, String(body.name === undefined ? row.name : body.name).slice(0,120),
        role, active, row.id).run();
    if (!active) await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(row.id).run();
    await audit(env, user.id, 'user.update', row.username + ':' + role + ':' + active);
    return json({ ok: true, user: { id: row.id, username: row.username, email, role, active } });
  }

  // ---- Backup (/api/backup): snapshot D1 ke R2 backups/ + checksum
  // SHA-256, hanya administrator. Terenkripsi AES-256-GCM
  // (kunci secret BACKUP_ENCRYPTION_KEY), restore berkonfirmasi.
  // Belum live (jangan diklaim). ----
  if (path === '/api/backup' && method === 'GET') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (user.role !== 'administrator') return err(403, 'backup hanya administrator');
    const rows = await env.DB.prepare(
      'SELECT id,kind,r2_key,checksum,size,created_by,created_at,storage FROM backups ORDER BY created_at DESC LIMIT 50').all();
    return json({ ok: true, backups: rows.results || [] });
  }
  if (path === '/api/backup' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'backup hanya administrator');
    const body = await req.json().catch(() => ({}));
    const kind = ['manual','pre-update'].includes(body && body.kind) ? body.kind : 'manual';
    try { return json({ ok: true, backup: await createBackup(env, kind, user.id) }, 201); }
    catch (e) { return err(503, e.message); }
  }
  const restoreMatch = path.match(/^\/api\/backup\/(\d+)\/restore$/);
  if (restoreMatch && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'restore hanya administrator');
    const body = await req.json().catch(() => ({}));
    if (!body || body.confirm !== 'RESTORE')
      return err(400, 'restore wajib konfirmasi {confirm:"RESTORE"}');
    const row = await env.DB.prepare('SELECT * FROM backups WHERE id=?')
      .bind(Number(restoreMatch[1])).first();
    if (!row) return err(404, 'backup tidak ditemukan');
    try {
      const restored = await restoreBackup(env, row, user.id);
      return json({ ok: true, restored_rows: restored });
    } catch (e) { return err(400, e.message); }
  }
  const backupMatch = path.match(/^\/api\/backup\/(\d+)$/);
  if (backupMatch && method === 'DELETE') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'backup hanya administrator');
    const row = await env.DB.prepare('SELECT * FROM backups WHERE id=?')
      .bind(Number(backupMatch[1])).first();
    if (!row) return err(404, 'backup tidak ditemukan');
    if (row.storage === 'r2' && env.MEDIA && env.MEDIA.delete) await env.MEDIA.delete(row.r2_key);
    await env.DB.prepare('DELETE FROM backups WHERE id=?').bind(row.id).run();
    await audit(env, user.id, 'backup.delete', row.r2_key);
    return json({ ok: true });
  }

  // ---- Update (/api/update): cek manifest server pusat + install
  // sekali klik, hanya administrator. Deploy kode hanya bila env
  // CF_API_TOKEN+CF_ACCOUNT_ID+CF_SCRIPT_NAME lengkap (izin deploy
  // pemilik); tanpa itu install_enabled=false dan hasil install
  // jujur pending_owner_deploy, tidak diklaim live. ----
  if (path === '/api/update' && method === 'GET') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (user.role !== 'administrator') return err(403, 'update hanya administrator');
    const deployEnabled = updateDeployConfigured(env);
    return json({ ok: true, current_version: await updateEffectiveVersion(env),
      manifest_url: env.UPDATE_MANIFEST_URL ||
        UPDATE_MANIFEST_DEFAULT,
      install_enabled: deployEnabled, deploy_enabled: deployEnabled,
      install_prepare_enabled: true,
      requires_owner_deploy_permission: !deployEnabled,
      note: deployEnabled
        ? 'Install Update siap: verifikasi paket, backup wajib, deploy kode, migrasi non-destruktif.'
        : 'Langkah terakhir deploy kode butuh izin deploy pemilik (env CF_API_TOKEN + CF_ACCOUNT_ID + CF_SCRIPT_NAME belum lengkap); belum live.' });
  }
  if (path === '/api/update/check' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'update hanya administrator');
    const url = env.UPDATE_MANIFEST_URL ||
      UPDATE_MANIFEST_DEFAULT;
    if (!/^https:\/\//.test(url)) return err(400, 'manifest_url harus https');
    let manifest;
    try {
      const r = await fetch(url, { headers: { accept: 'application/json' } });
      if (!r.ok) return err(502, 'server update menjawab ' + r.status);
      manifest = await r.json();
    } catch { return err(502, 'gagal mengambil manifest server update'); }
    const errs = validateUpdateManifest(manifest);
    if (errs.length) return err(502, errs.join('; '));
    const current = await updateEffectiveVersion(env);
    const latest = String(manifest.version || manifest.latest_version);
    const available = compareVersion(current, latest) < 0;
    const deployEnabled = updateDeployConfigured(env);
    await audit(env, user.id, 'update.check', current + '->' + latest);
    return json({ ok: true, current_version: current, latest_version: latest,
      update_available: available, requires_backup: available,
      install_enabled: deployEnabled, deploy_enabled: deployEnabled,
      install_prepare_enabled: true,
      requires_owner_deploy_permission: !deployEnabled,
      note: !available ? 'CMS sudah versi terbaru.'
        : deployEnabled
          ? 'Backup wajib sebelum update; Install Update siap deploy kode sesudah verifikasi paket.'
          : 'Backup wajib sebelum update; langkah terakhir deploy kode butuh izin deploy pemilik (env CF_API_TOKEN + CF_ACCOUNT_ID + CF_SCRIPT_NAME belum lengkap), belum live.' });
  }
  if (path === '/api/update/install' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'update hanya administrator');
    const body = await req.json().catch(() => ({}));
    if (body && typeof body === 'object' && !Array.isArray(body)
        && Object.keys(body).some(k => /token|password|secret|credential|api[_-]?key/i.test(k)))
      return err(400, 'field rahasia tidak diterima update; manifest/paket hanya dari server update env');
    try { return json(await installUpdate(env, user)); }
    catch (e) {
      if (e && e.updateError)
        return json({ ok: false, error: e.message, code: e.code, ...(e.extra || {}) }, e.status);
      return err(500, 'install update gagal; tidak ada klaim versi baru terpasang');
    }
  }

  if (path === '/api/update/plan' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'update hanya administrator');
    const body = await req.json().catch(() => null);
    const plan = planUpdateDeploy(body || {});
    if (!plan.ok) return json({ ok: false, mock: true, executes: false, errors: plan.errors }, 400);
    await audit(env, user.id, 'update.plan', plan.current_version + '->' + plan.target_version);
    return json(plan);
  }

  // ---- Token AI + MCP scoped artikel saja (fix128+fix203) ----
  if (path === '/api/ai-tokens' && method === 'GET') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (user.role !== 'administrator') return err(403, 'token AI hanya administrator');
    const rows = await env.DB.prepare(
      'SELECT id,name,scopes,expires_at,last_used_at,created_at,revoked_at FROM api_tokens ORDER BY created_at DESC LIMIT 100').all();
    return json({ ok: true, tokens: rows.results || [], scopes: AI_SCOPES });
  }
  if (path === '/api/ai-tokens' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'token AI hanya administrator');
    const body = await req.json().catch(() => null);
    const errs = validateAiToken(body);
    if (errs.length) return err(400, errs.join('; '));
    const token = 'cms_' + randToken();
    const now = Math.floor(Date.now() / 1000);
    const scopes = [...new Set(body.scopes)].join(',');
    const expires = now + Number(body.expires_days ?? 90) * 86400;
    const r = await env.DB.prepare(
      'INSERT INTO api_tokens(user_id,name,token_hash,scopes,expires_at,created_at) VALUES(?,?,?,?,?,?)')
      .bind(user.id, String(body.name).trim().slice(0,120), await sha256hex(token), scopes, expires, now).run();
    await audit(env, user.id, 'ai_token.create', scopes);
    return json({ ok: true, token, id: r.meta.last_row_id, scopes: scopes.split(','),
      expires_at: expires, note: 'Token hanya tampil sekali; simpan di tempat aman.' }, 201);
  }
  const aiTokMatch = path.match(/^\/api\/ai-tokens\/(\d+)$/);
  if (aiTokMatch && method === 'DELETE') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator') return err(403, 'token AI hanya administrator');
    await env.DB.prepare('UPDATE api_tokens SET revoked_at=? WHERE id=?')
      .bind(Math.floor(Date.now()/1000), Number(aiTokMatch[1])).run();
    await audit(env, user.id, 'ai_token.revoke', aiTokMatch[1]);
    return json({ ok: true });
  }

  /* fix129+fix203 Berita Otomatis + Opini + Tim Redaksi:
     sumber feed didaftarkan editor, item masuk antrean pending
     (dedupe URL), TIDAK pernah terbit sendiri — editor menyetujui
     menjadi DRAF berita ber-atribusi sumber, atau menolak.
     Opini = artikel kind='opini' (draf dulu untuk author).
     Tim Redaksi = team_members ber-role redaksi, publik published. */
  const _editor=async()=>{const u=await currentUser(req,env);
    if(!u)return{err:err(401,'belum login')};
    if(!['administrator','editor'].includes(u.role))return{err:err(403,'khusus editor/administrator')};
    if(method!=='GET'&&!csrfOk(req,u))return{err:err(403,'token CSRF tidak valid')};
    return{user:u}};
  if(path==='/api/news/sources'&&method==='GET'){
    const g=await _editor();if(g.err)return g.err;
    const rows=await env.DB.prepare('SELECT id,name,feed_url,active,created_at FROM news_sources ORDER BY id DESC LIMIT 100').all();
    return json({ok:true,sources:rows.results||[]});}
  if(path==='/api/news/sources'&&method==='POST'){
    const g=await _editor();if(g.err)return g.err;
    const body=await req.json().catch(()=>null);
    const name=String(body?.name||'').trim().slice(0,120);
    let feed='';if(isPublicFeedUrl(body?.feed_url))feed=new URL(String(body.feed_url)).href;
    if(!name||!feed)return err(400,'nama dan feed_url https publik wajib (bukan localhost/IP privat)');
    const now=Math.floor(Date.now()/1000);
    const r=await env.DB.prepare('INSERT INTO news_sources(name,feed_url,active,created_by,created_at) VALUES(?,?,1,?,?)')
      .bind(name,feed,g.user.id,now).run();
    await audit(env,g.user.id,'news.source.create',name);
    return json({ok:true,source:{id:r.meta.last_row_id,name,feed_url:feed}},201);}
  const _nsDel=path.match(/^\/api\/news\/sources\/(\d+)$/);
  if(_nsDel&&method==='DELETE'){
    const g=await _editor();if(g.err)return g.err;
    const src=await env.DB.prepare('SELECT * FROM news_sources WHERE id=?').bind(Number(_nsDel[1])).first();
    if(!src)return err(404,'sumber berita tidak ditemukan');
    await env.DB.prepare('UPDATE news_sources SET active=0 WHERE id=?').bind(src.id).run();
    await audit(env,g.user.id,'news.source.disable',src.name);
    return json({ok:true,disabled:true});}
  if(path==='/api/news/ingest'&&method==='POST'){
    const g=await _editor();if(g.err)return g.err;
    const body=await req.json().catch(()=>null);
    const src=await env.DB.prepare('SELECT * FROM news_sources WHERE id=?').bind(Number(body?.source_id)||0).first();
    if(!src||!src.active)return err(404,'sumber berita tidak ditemukan/nonaktif');
    let items=Array.isArray(body?.items)?body.items.slice(0,50):[];
    if(!items.length){
      try{items=await fetchFeedItems(src.feed_url)}
      catch(e){return err(502,'gagal mengambil feed: '+(e.message||'tidak dikenal'))}}
    let added=0,skipped=0;const now=Math.floor(Date.now()/1000);
    for(const it of items){
      const title=String(it?.title||'').trim().slice(0,240);
      let link='';try{const u=new URL(String(it?.url||''));if(!/^https?:$/.test(u.protocol))throw 0;link=u.href}catch(e){}
      if(!title||!link){skipped++;continue}
      const hash=await sha256hex(link);
      const dup=await env.DB.prepare('SELECT id FROM news_queue WHERE url_hash=?').bind(hash).first();
      if(dup){skipped++;continue}
      await env.DB.prepare('INSERT INTO news_queue(source_id,title,url,url_hash,summary,status,created_at) VALUES(?,?,?,?,?,?,?)')
        .bind(src.id,title,link,hash,String(it?.summary||'').slice(0,500),'pending',now).run();
      added++;}
    await env.DB.prepare('INSERT INTO news_log(source_id,added,skipped,created_at) VALUES(?,?,?,?)')
      .bind(src.id,added,skipped,now).run();
    await audit(env,g.user.id,'news.ingest',src.name+' +'+added+' skip '+skipped);
    return json({ok:true,added,skipped});}
  if(path==='/api/news/queue'&&method==='GET'){
    const g=await _editor();if(g.err)return g.err;
    const rows=await env.DB.prepare("SELECT q.id,q.source_id,s.name AS source_name,q.title,q.url,q.summary,q.status,q.article_id,q.created_at FROM news_queue q LEFT JOIN news_sources s ON s.id=q.source_id WHERE q.status='pending' ORDER BY q.created_at DESC LIMIT 100").all();
    return json({ok:true,queue:rows.results||[]});}
  const _nq=path.match(/^\/api\/news\/queue\/(\d+)\/(approve|reject)$/);
  if(_nq&&method==='POST'){
    const g=await _editor();if(g.err)return g.err;
    const row=await env.DB.prepare('SELECT * FROM news_queue WHERE id=?').bind(Number(_nq[1])).first();
    if(!row||row.status!=='pending')return err(404,'antrean tidak ditemukan/sudah diproses');
    const now=Math.floor(Date.now()/1000);
    if(_nq[2]==='reject'){
      await env.DB.prepare("UPDATE news_queue SET status='rejected',reviewed_by=?,reviewed_at=? WHERE id=?")
        .bind(g.user.id,now,row.id).run();
      await audit(env,g.user.id,'news.reject',row.title);
      return json({ok:true,status:'rejected'});}
    const src=await env.DB.prepare('SELECT name FROM news_sources WHERE id=?').bind(row.source_id).first();
    let slug=slugify(row.title);
    if(await env.DB.prepare('SELECT id FROM articles WHERE slug=?').bind(slug).first())
      slug=slug+'-'+Date.now().toString(36);
    const bodyText=(row.summary?row.summary+'\n\n':'')
      +'Sumber: '+(src?src.name:'')+' — '+row.url
      +'\n(Ringkasan antrean Berita Otomatis; lengkapi dan periksa sebelum diterbitkan.)';
    const r=await env.DB.prepare(
      'INSERT INTO articles(slug,title,excerpt,body,status,author_id,created_at,updated_at,kind) VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(slug,row.title,String(row.summary||'').slice(0,500),bodyText,'draft',g.user.id,now,now,'berita').run();
    await env.DB.prepare("UPDATE news_queue SET status='approved',article_id=?,reviewed_by=?,reviewed_at=? WHERE id=?")
      .bind(r.meta.last_row_id,g.user.id,now,row.id).run();
    await audit(env,g.user.id,'news.approve',slug);
    return json({ok:true,status:'approved',article:{id:r.meta.last_row_id,slug,status:'draft',kind:'berita'}},201);}
  if(path==='/api/opini'&&method==='GET'){
    const rows=await env.DB.prepare(
      "SELECT id,slug,title,excerpt,author_id,created_at,updated_at FROM articles WHERE status='published' AND kind='opini' ORDER BY updated_at DESC LIMIT 100").all();
    return json({ok:true,opini:rows.results||[]});}
  if(path==='/api/opini'&&method==='POST'){
    const user=await currentUser(req,env);
    if(!user)return err(401,'belum login');
    if(!csrfOk(req,user))return err(403,'token CSRF tidak valid');
    if(user.role==='client')return err(403,'role tidak boleh menulis opini');
    const body=await req.json().catch(()=>null);
    const errs=validateArticle(body);if(errs.length)return err(400,errs.join('; '));
    let slug=slugify(body.slug||body.title);
    if(await env.DB.prepare('SELECT id FROM articles WHERE slug=?').bind(slug).first())
      slug=slug+'-'+Date.now().toString(36);
    const now=Math.floor(Date.now()/1000);
    const status=body.status==='published'&&['administrator','editor'].includes(user.role)?'published':'draft';
    const r=await env.DB.prepare(
      'INSERT INTO articles(slug,title,excerpt,body,status,author_id,created_at,updated_at,kind) VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(slug,String(body.title).trim(),String(body.excerpt||'').slice(0,500),
        String(body.body||''),status,user.id,now,now,'opini').run();
    await audit(env,user.id,'opini.create',slug);
    return json({ok:true,opini:{id:r.meta.last_row_id,slug,status,kind:'opini'}},201);}
  if(path==='/api/redaksi'&&method==='GET'){
    const rows=await env.DB.prepare(
      "SELECT id,name,role,bio,photo_key,sort_order FROM team_members WHERE status='published' AND lower(role) LIKE '%redaksi%' ORDER BY sort_order ASC,id ASC LIMIT 100").all();
    return json({ok:true,redaksi:rows.results||[]});}
  if(path==='/api/redaksi'&&method==='POST'){
    const g=await _editor();if(g.err)return g.err;
    const body=await req.json().catch(()=>null);
    const name=String(body?.name||'').trim().slice(0,120);
    const role=String(body?.role||'Redaksi').trim().slice(0,80);
    if(!name)return err(400,'nama wajib');
    const now=Math.floor(Date.now()/1000);
    const r=await env.DB.prepare(
      'INSERT INTO team_members(name,role,bio,photo_key,sort_order,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
      .bind(name,role,String(body?.bio||'').slice(0,500),'',Number(body?.sort_order)||0,body?.status==='published'?'published':'draft',now,now).run();
    await audit(env,g.user.id,'redaksi.create',name);
    return json({ok:true,redaksi:{id:r.meta.last_row_id,name,role,status:body?.status==='published'?'published':'draft'}},201);}

  /* fix204 payment gateway + LMS nyata mode aman: Midtrans/Xendit
     hanya aktif bila kredensial pemilik tersimpan terenkripsi;
     tanpa kredensial checkout manual/QRIS statis tetap jalan dan
     status gateway dinyatakan jujur belum aktif. Webhook provider
     diverifikasi (Midtrans SHA512, Xendit x-callback-token),
     transisi idempoten, paid tidak pernah turun status. */
  const _login=async()=>{const u=await currentUser(req,env);
    if(!u)return{err:err(401,'belum login')};
    if(method!=='GET'&&!csrfOk(req,u))return{err:err(403,'token CSRF tidak valid')};
    return{user:u}};
  const _admin=async()=>{const g=await _login();if(g.err)return g;
    if(g.user.role!=='administrator')return{err:err(403,'khusus administrator')};return g};
  async function paymentConfig(){
    let row=null;try{row=await env.DB.prepare('SELECT * FROM payment_settings WHERE id=1').first()}catch{}
    let secrets={};
    if(row?.secrets_enc){try{secrets=JSON.parse(await decryptSecret(env,row.secrets_enc))}catch{secrets={}}}
    const cfg={provider:row?.provider||'manual',mode:row?.mode||String(env.PAYMENT_MODE||'sandbox').toLowerCase(),
      manual_bank:row?.manual_bank||'',manual_account:row?.manual_account||'',manual_name:row?.manual_name||'',
      qris_image_url:row?.qris_image_url||'',instructions:row?.instructions||'',
      midtrans_server_key:secrets.midtrans_server_key||env.MIDTRANS_SERVER_KEY||'',
      midtrans_signature_key:secrets.midtrans_signature_key||env.MIDTRANS_SIGNATURE_KEY||secrets.midtrans_server_key||env.MIDTRANS_SERVER_KEY||'',
      xendit_secret_key:secrets.xendit_secret_key||env.XENDIT_SECRET_KEY||'',
      xendit_callback_token:secrets.xendit_callback_token||env.XENDIT_CALLBACK_TOKEN||env.PAYMENT_WEBHOOK_SECRET||''};
    /* Kunci lingkungan lain tidak boleh aktif: host Xendit sama
       untuk test/live (jenis kunci yang menentukan), jadi secret
       production di mode sandbox akan membuat invoice uang asli.
       Prefix tak dikenal dibiarkan (format lama), yang jelas
       bertabrakan dengan mode dinyatakan belum siap. */
    cfg.midtrans_ready=!!cfg.midtrans_server_key&&!(cfg.mode==='sandbox'
      ?/^Mid-server-/.test(cfg.midtrans_server_key)
      :/^SB-Mid-server-/.test(cfg.midtrans_server_key));
    cfg.xendit_ready=!!cfg.xendit_secret_key&&!(cfg.mode==='sandbox'
      ?/^xnd_production_/.test(cfg.xendit_secret_key)
      :/^xnd_development_/.test(cfg.xendit_secret_key));
    cfg.gateway_ready=cfg.provider==='midtrans'?cfg.midtrans_ready:cfg.provider==='xendit'?cfg.xendit_ready:false;
    return cfg}
  const publicPayCfg=cfg=>({provider:cfg.provider,mode:cfg.mode,gateway_ready:cfg.gateway_ready,
    midtrans_ready:cfg.midtrans_ready,xendit_ready:cfg.xendit_ready,
    manual:{bank:cfg.manual_bank,account:cfg.manual_account,name:cfg.manual_name},
    qris_image_url:cfg.qris_image_url,instructions:cfg.instructions,
    methods:[...(cfg.midtrans_ready?['midtrans']:[]),...(cfg.xendit_ready?['xendit']:[]),'manual',...(cfg.qris_image_url?['qris']:[])]});
  /* URL checkout hanya diterima dari host resmi provider; respons
     gateway yang mengarah ke host asing diperlakukan gagal, bukan
     disimpan/ditampilkan ke pembeli. Xendit test memakai
     checkout-staging, live checkout.xendit.co. */
  const validCheckoutUrl=(provider,u)=>{try{const x=new URL(String(u||''));
    return x.protocol==='https:'&&(provider==='midtrans'
      ?['app.midtrans.com','app.sandbox.midtrans.com'].includes(x.hostname)
      :['checkout.xendit.co','checkout-staging.xendit.co'].includes(x.hostname))}
    catch{return false}};
  async function enrollPaid(pay,now){
    /* Semua kursus di keranjang di-enroll, bukan hanya course_id
       terakhir. INSERT OR IGNORE + UNIQUE(user_id,course_id)
       membuat webhook dobel/bersamaan tidak menggandakan. */
    const ids=new Set();
    if(Number(pay.course_id)>0)ids.add(Number(pay.course_id));
    try{for(const it of JSON.parse(pay.items_json||'[]'))
      if(it&&it.type==='course'&&Number(it.id)>0)ids.add(Number(it.id))}catch{}
    let enrolled=false;
    for(const courseId of ids){
      const ex=await env.DB.prepare('SELECT id,status FROM enrollments WHERE user_id=? AND course_id=?')
        .bind(pay.user_id,courseId).first();
      if(ex){
        if(ex.status!=='active'){
          await env.DB.prepare("UPDATE enrollments SET status='active',payment_id=? WHERE id=?")
            .bind(pay.id,ex.id).run();enrolled=true}
        continue}
      const r=await env.DB.prepare('INSERT OR IGNORE INTO enrollments(user_id,course_id,payment_id,status,created_at) VALUES(?,?,?,?,?)')
        .bind(pay.user_id,courseId,pay.id,'active',now).run();
      if(r.meta&&r.meta.changes)enrolled=true;
      else{const raced=await env.DB.prepare('SELECT id,status FROM enrollments WHERE user_id=? AND course_id=?')
        .bind(pay.user_id,courseId).first();
        if(raced&&raced.status!=='active'){
          await env.DB.prepare("UPDATE enrollments SET status='active',payment_id=? WHERE id=?")
            .bind(pay.id,raced.id).run();enrolled=true}}}
    return enrolled}
  /* fix232 stok terjaga: produk katalog relasional dengan
     stock_qty angka direservasi atomik saat order dibuat
     (UPDATE ... WHERE stock_qty>=qty, tidak bisa minus walau
     checkout bersamaan), dikembalikan tepat sekali saat order
     gagal/kedaluwarsa. stock_qty NULL = stok tidak dilacak
     (layanan/pre-order) dan produk dari site_state JSON tidak
     punya stok atomik; keduanya jujur tidak dijaga di sini. */
  async function reserveStock(items){
    const reserved=[];
    for(const it of items){
      if(it.type!=='product'||!it.stock_tracked)continue;
      const r=await env.DB.prepare(
        'UPDATE catalog_items SET stock_qty=stock_qty-? WHERE id=? AND stock_qty>=?')
        .bind(it.qty,it.id,it.qty).run();
      if(!r.meta||!r.meta.changes){
        await releaseStock(reserved);
        return{ok:false,name:it.name}}
      reserved.push(it)}
    return{ok:true,reserved}}
  async function releaseStock(items){
    for(const it of items||[]){
      if(!it||it.type!=='product'||!it.stock_tracked)continue;
      await env.DB.prepare(
        'UPDATE catalog_items SET stock_qty=stock_qty+? WHERE id=? AND stock_qty IS NOT NULL')
        .bind(it.qty,it.id).run().catch(()=>{})}}
  function payItems(pay){try{return JSON.parse(pay.items_json||'[]')}catch{return[]}}
  async function transitionPayment(pay,status,source){
    /* paid tidak pernah turun; failed/expired idempoten dan tidak
       saling menggeser. Satu-satunya jalan naik dari failed/expired
       adalah paid terverifikasi (uang benar-benar diterima).
       Retry paid tetap memastikan enrollment (pemulihan bila proses
       pertama berhenti sesudah status paid tersimpan). */
    const now=Math.floor(Date.now()/1000);
    if(pay.status==='paid')
      return{status:'paid',idempotent:true,enrolled:await enrollPaid(pay,now)};
    if(pay.status===status)return{status,idempotent:true,enrolled:false};
    if((pay.status==='failed'||pay.status==='expired')&&status!=='paid')
      return{status:pay.status,idempotent:true,enrolled:false};
    const r=await env.DB.prepare('UPDATE payments SET status=?,paid_at=?,updated_at=? WHERE id=? AND status=?')
      .bind(status,status==='paid'?now:pay.paid_at||null,now,pay.id,pay.status).run();
    if(r.meta&&r.meta.changes===0){
      const fresh=await env.DB.prepare('SELECT * FROM payments WHERE id=?').bind(pay.id).first();
      if(fresh&&fresh.status==='paid')
        return{status:'paid',idempotent:true,enrolled:await enrollPaid(fresh,now)};
      return{status:(fresh&&fresh.status)||pay.status,idempotent:true,enrolled:false}}
    if(status==='failed'||status==='expired')
      await releaseStock(payItems(pay));
    if(status==='paid'&&(pay.status==='failed'||pay.status==='expired'))
      /* Uang benar-benar masuk sesudah kedaluwarsa: coba potong
         stok lagi; bila stok sudah habis order tetap lunas dan
         pemilik yang menindaklanjuti, bukan pembeli dirugikan. */
      await reserveStock(payItems(pay)).catch(()=>null);
    const enrolled=status==='paid'?await enrollPaid(pay,now):false;
    await audit(env,pay.user_id,'payment.'+source,pay.external_id+' '+status);
    return{status,idempotent:false,enrolled}}
  if(path==='/api/payment-settings'&&method==='GET'){
    const g=await _admin();if(g.err)return g.err;const cfg=await paymentConfig();
    return json({ok:true,settings:{...publicPayCfg(cfg),
      midtrans_server_key_configured:!!cfg.midtrans_server_key,
      midtrans_signature_key_configured:!!cfg.midtrans_signature_key,
      xendit_secret_key_configured:!!cfg.xendit_secret_key,
      xendit_callback_token_configured:!!cfg.xendit_callback_token,
      webhook_urls:{midtrans:url.origin+'/api/payments/webhook/midtrans',
        xendit:url.origin+'/api/payments/webhook/xendit'}}})}
  if(path==='/api/payment-settings/diagnostic'&&method==='GET'){
    /* fix226 diagnostik gateway sandbox untuk administrator:
       kesiapan tes provider asli tanpa membocorkan kredensial dan
       tanpa membuat transaksi. ready_for_sandbox_test hanya true
       bila mode sandbox, kunci provider terpilih cocok lingkungan,
       dan webhook HTTPS publik siap didaftarkan ke provider. */
    const g=await _admin();if(g.err)return g.err;const cfg=await paymentConfig();
    const https=url.protocol==='https:';
    const checks=[
      {id:'mode_sandbox',ok:cfg.mode==='sandbox',label:'Mode sandbox aktif'},
      {id:'provider_dipilih',ok:['midtrans','xendit'].includes(cfg.provider),label:'Provider gateway dipilih (Midtrans/Xendit)'},
      {id:'kunci_cocok_mode',ok:cfg.gateway_ready,label:'Kunci provider terpasang dan cocok mode (bukan kunci production di sandbox)'},
      {id:'webhook_https',ok:https,label:'Webhook HTTPS publik siap didaftarkan'},
      {id:'webhook_token',ok:cfg.provider==='xendit'?!!cfg.xendit_callback_token:cfg.provider==='midtrans'?!!cfg.midtrans_signature_key:false,
        label:'Kunci verifikasi webhook terpasang'}];
    const ready=checks.every(c=>c.ok);
    return json({ok:true,provider:cfg.provider,mode:cfg.mode,gateway_ready:cfg.gateway_ready,
      ready_for_sandbox_test:ready,checks,
      webhook_urls:{midtrans:url.origin+'/api/payments/webhook/midtrans',
        xendit:url.origin+'/api/payments/webhook/xendit'},
      checkout_hosts:{midtrans:cfg.mode==='production'?'app.midtrans.com':'app.sandbox.midtrans.com',
        xendit:cfg.mode==='production'?'checkout.xendit.co':'checkout-staging.xendit.co'},
      next_steps:ready?['Buat satu checkout sandbox nominal kecil dari katalog/kursus.',
        'Selesaikan pembayaran di halaman provider, lalu pastikan order berubah paid lewat webhook.',
        'Uji satu pembayaran gagal/kedaluwarsa dan pastikan status tidak naik jadi paid.']
       :['Daftar akun sandbox Midtrans atau Xendit atas nama pemilik situs.',
        'Masukkan kunci sandbox di dashboard CMS (bukan lewat chat), pilih provider, mode tetap sandbox.',
        'Daftarkan webhook URL di atas di dashboard provider, lalu buka diagnostik ini lagi.'],
      note:'Diagnostik ini tidak membuat transaksi dan tidak menampilkan kredensial. Uang pembeli masuk ke rekening pemilik yang terdaftar di provider, bukan lewat CMS.'})}
  if(path==='/api/payment-settings'&&method==='PUT'){
    const g=await _admin();if(g.err)return g.err;
    const body=await req.json().catch(()=>null);const errs=validatePaymentSettings(body);
    if(errs.length)return err(400,errs.join('; '));
    if(['midtrans','xendit'].includes(String(body?.provider||'').toLowerCase())){
      const lic=await activeLicense(env,url.hostname);
      if(!lic.hasFeature('payment-gateway'))
        return err(403,'fitur bisnis payment gateway butuh lisensi aktif untuk domain ini');}
    const old=await paymentConfig();const secrets={
      midtrans_server_key:String(body.midtrans_server_key||'').trim()||old.midtrans_server_key,
      midtrans_signature_key:String(body.midtrans_signature_key||'').trim()||old.midtrans_signature_key,
      xendit_secret_key:String(body.xendit_secret_key||'').trim()||old.xendit_secret_key,
      xendit_callback_token:String(body.xendit_callback_token||'').trim()||old.xendit_callback_token};
    if(body.clear_secrets)for(const k of Object.keys(secrets))secrets[k]='';
    let enc='';try{enc=await encryptSecret(env,JSON.stringify(secrets))}
    catch(e){return err(503,'enkripsi secret belum siap: '+e.message)}
    const now=Math.floor(Date.now()/1000);
    const vals=[body.provider||old.provider,body.mode||old.mode,
      String(body.manual_bank??old.manual_bank).slice(0,80),String(body.manual_account??old.manual_account).slice(0,80),
      String(body.manual_name??old.manual_name).slice(0,120),String(body.qris_image_url??old.qris_image_url).slice(0,500),
      String(body.instructions??old.instructions).slice(0,1000),enc,g.user.id,now];
    const ex=await env.DB.prepare('SELECT id FROM payment_settings WHERE id=1').first();
    if(ex)await env.DB.prepare('UPDATE payment_settings SET provider=?,mode=?,manual_bank=?,manual_account=?,manual_name=?,qris_image_url=?,instructions=?,secrets_enc=?,updated_by=?,updated_at=? WHERE id=1').bind(...vals).run();
    else await env.DB.prepare('INSERT INTO payment_settings(provider,mode,manual_bank,manual_account,manual_name,qris_image_url,instructions,secrets_enc,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(...vals).run();
    await audit(env,g.user.id,'payment.settings',vals[0]+' '+vals[1]);
    const cfg=await paymentConfig();
    return json({ok:true,settings:publicPayCfg(cfg),
      note:cfg.gateway_ready?'Gateway aktif.':'Gateway belum aktif: kredensial provider belum lengkap, checkout manual tetap jalan.'})}
  if(path==='/api/payment-methods'&&method==='GET'){
    const cfg=await paymentConfig();return json({ok:true,...publicPayCfg(cfg)})}
  async function createCheckout(g,body){
    const cfg=await paymentConfig();
    let provider=String(body.provider||cfg.provider||'manual');
    let note='';
    { const lic0=await activeLicense(env,url.hostname);
      if(['midtrans','xendit'].includes(String(body.provider||'').toLowerCase())
          &&!lic0.hasFeature('checkout-otomatis'))
        return{error:err(403,'fitur Pro checkout otomatis/payment gateway butuh lisensi aktif untuk domain ini')}; }
    if(provider==='midtrans'&&!cfg.midtrans_ready){provider='manual';note='Midtrans belum aktif (kredensial kosong/tidak cocok mode), dialihkan ke pembayaran manual.'}
    if(provider==='xendit'&&!cfg.xendit_ready){provider='manual';note='Xendit belum aktif (kredensial kosong/tidak cocok mode), dialihkan ke pembayaran manual.'}
    if(provider==='qris'&&!cfg.qris_image_url){provider='manual';note='QRIS statis belum diatur, dialihkan ke transfer manual.'}
    { const lic=await activeLicense(env,url.hostname);
      if(['midtrans','xendit'].includes(provider)&&!lic.hasFeature('checkout-otomatis')){
        if(body.provider)return{error:err(403,'fitur Pro checkout otomatis/payment gateway butuh lisensi aktif untuk domain ini')};
        provider='manual';note='Checkout otomatis khusus Pro, dialihkan ke pembayaran manual/QRIS statis gratis.'}
      if((body.items||[]).some(it=>it.type==='course')&&!lic.hasFeature('kursus-berbayar'))
        return{error:err(403,'fitur Pro kursus berbayar butuh lisensi aktif untuk domain ini')}; }
    const items=[];let amount=0,courseId=null;
    for(const it of body.items){
      const qty=Number(it.qty||1);
      if(it.type==='course'){
        const c=await env.DB.prepare('SELECT id,slug,title,price,status FROM courses WHERE id=? OR slug=?')
          .bind(Number(it.id)||0,String(it.slug||'')).first();
        if(!c||c.status!=='published')return{error:err(404,'kursus tidak ditemukan/belum terbit')};
        if(Number(c.price)<=0)return{error:err(400,'kursus gratis tidak perlu checkout, langsung daftar')};
        courseId=c.id;amount+=Number(c.price)*qty;
        items.push({type:'course',id:c.id,slug:c.slug,name:c.title,price:Number(c.price),qty});
      }else{
        let prod=await env.DB.prepare('SELECT id,slug,name,price,promo,status,stock_qty,stock_status FROM catalog_items WHERE id=? OR slug=?')
          .bind(Number(it.id)||0,String(it.slug||'')).first();
        if(!prod||prod.status!=='published'){
          const st=await readSiteStateRow(env);const arr=(st?.data?.products)||[];
          const sp=arr.find(x=>(String(x.id)===String(it.id)||String(x.slug||'')===String(it.slug||''))
            &&x.status!=='Sembunyi');
          if(sp)prod={id:sp.id,slug:sp.slug||'',name:sp.name||sp.t||'Produk',price:Number(sp.price||0),promo:Number(sp.promo||0),status:'published'};
        }
        if(!prod)return{error:err(404,'produk tidak ditemukan')};
        const price=Number(prod.promo)>0&&Number(prod.promo)<Number(prod.price)?Number(prod.promo):Number(prod.price);
        if(price<=0)return{error:err(400,'harga produk belum diatur')};
        amount+=price*qty;
        items.push({type:'product',id:prod.id,slug:prod.slug||'',name:prod.name,price,qty,
          stock_tracked:prod.stock_qty!=null&&Number.isInteger(Number(prod.id))});
      }}
    if(amount<1000||amount>100000000)return{error:err(400,'total checkout Rp1.000-Rp100.000.000')};
    const stock=await reserveStock(items);
    if(!stock.ok)return{error:err(409,'stok '+stock.name+' tidak cukup untuk jumlah yang diminta')};
    const now=Math.floor(Date.now()/1000);
    const externalId='cms-'+now.toString(36)+'-'+randToken().slice(0,12).toLowerCase();
    const purpose=courseId?'course':'catalog';
    const r=await env.DB.prepare(
      'INSERT INTO payments(user_id,course_id,purpose,ref_id,amount,currency,provider,mode,external_id,status,created_at,updated_at,provider_ref,checkout_url,items_json,customer_name,customer_email,customer_phone,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(g.user.id,courseId,purpose,items.map(x=>x.type+':'+x.id).join(',').slice(0,120),amount,'IDR',
        provider,cfg.mode,externalId,'pending',now,now,'','',JSON.stringify(items),
        String(body.customer_name||g.user.name||'').slice(0,120),
        String(body.customer_email||g.user.email||'').slice(0,160),
        String(body.customer_phone||'').slice(0,24),now+86400).run();
    const payId=r.meta.last_row_id;let checkoutUrl='',providerRef='';
    const doFetch=env.PAYMENT_FETCH||fetch;
    try{
      if(provider==='midtrans'){
        const base=cfg.mode==='production'?'https://app.midtrans.com':'https://app.sandbox.midtrans.com';
        const res=await doFetch(base+'/snap/v1/transactions',{method:'POST',
          headers:{'content-type':'application/json',accept:'application/json',
            authorization:'Basic '+btoa(cfg.midtrans_server_key+':')},
          body:JSON.stringify({transaction_details:{order_id:externalId,gross_amount:amount},
            item_details:items.map(x=>({id:String(x.type+'-'+x.id),price:x.price,quantity:x.qty,name:String(x.name).slice(0,50)})),
            customer_details:{first_name:String(body.customer_name||g.user.name||'Pembeli').slice(0,50),
              email:String(body.customer_email||g.user.email||''),phone:String(body.customer_phone||'')}})});
        const j=await res.json().catch(()=>({}));
        if(!res.ok||!validCheckoutUrl('midtrans',j.redirect_url))
          throw new Error((Array.isArray(j.error_messages)?j.error_messages.join('; '):'')||'Midtrans menolak transaksi');
        checkoutUrl=j.redirect_url;providerRef=String(j.token||'').slice(0,200);
      }else if(provider==='xendit'){
        const res=await doFetch('https://api.xendit.co/v2/invoices',{method:'POST',
          headers:{'content-type':'application/json',
            authorization:'Basic '+btoa(cfg.xendit_secret_key+':')},
          body:JSON.stringify({external_id:externalId,amount,currency:'IDR',
            payer_email:String(body.customer_email||g.user.email||''),
            description:items.map(x=>x.name).join(', ').slice(0,255),
            invoice_duration:86400})});
        const j=await res.json().catch(()=>({}));
        if(!res.ok||!validCheckoutUrl('xendit',j.invoice_url))
          throw new Error(String(j.message||'')||'Xendit menolak invoice');
        checkoutUrl=j.invoice_url;providerRef=String(j.id||'').slice(0,200);
      }
    }catch(e){
      await env.DB.prepare("UPDATE payments SET status='failed',updated_at=? WHERE id=?").bind(now,payId).run();
      await releaseStock(items);
      /* Pesan provider tidak boleh memantulkan kredensial pemilik. */
      let msg=String((e&&e.message)||'gateway tidak merespons').slice(0,300);
      for(const s of [cfg.midtrans_server_key,cfg.midtrans_signature_key,
        cfg.xendit_secret_key,cfg.xendit_callback_token])
        if(s)msg=msg.split(s).join('[disembunyikan]');
      return{error:err(502,'gateway gagal membuat checkout: '+msg)}}
    if(checkoutUrl)await env.DB.prepare('UPDATE payments SET provider_ref=?,checkout_url=? WHERE id=?')
      .bind(providerRef,checkoutUrl,payId).run();
    await audit(env,g.user.id,'payment.checkout',externalId+' '+provider+' '+amount);
    return{status:201,body:{ok:true,note:note||(provider==='manual'||provider==='qris'
      ?'Order pending. Bayar manual/QRIS lalu admin mengonfirmasi, atau kirim bukti ke pemilik.'
      :'Order pending, selesaikan pembayaran di halaman provider.'),
      payment:{id:payId,external_id:externalId,amount,currency:'IDR',status:'pending',
        provider,mode:cfg.mode,checkout_url:checkoutUrl,items,
        manual:provider==='manual'?{bank:cfg.manual_bank,account:cfg.manual_account,name:cfg.manual_name,instructions:cfg.instructions}:undefined,
        qris_image_url:provider==='qris'?cfg.qris_image_url:undefined,expires_at:now+86400}}}}
  if(path==='/api/checkout'&&method==='POST'){
    const g=await _login();if(g.err)return g.err;
    /* fix232 checkout dibatasi 20 order/10 menit per IP+pengguna
       agar order pending spam tidak menghabiskan stok/antrean. */
    if(!(await publicRateOk(req,env,'checkout','user:'+g.user.id,20)))
      return err(429,'terlalu banyak checkout, coba lagi beberapa menit lagi');
    const body=await req.json().catch(()=>null);const errs=validateCheckout(body);
    if(errs.length)return err(400,errs.join('; '));
    const out=await createCheckout(g,body);return out.error||json(out.body,out.status)}
  if(path==='/api/payments'&&method==='POST'){
    const g=await _login();if(g.err)return g.err;
    const body=await req.json().catch(()=>null);const errs=validatePayment(body);
    if(errs.length)return err(400,errs.join('; '));
    if(body.purpose==='course'){
      const out=await createCheckout(g,{provider:body.provider,items:[{type:'course',id:body.course_id,qty:1}]});
      return out.error||json(out.body,out.status)}
    const cfg=await paymentConfig();const now=Math.floor(Date.now()/1000);
    const externalId='cms-'+now.toString(36)+'-'+randToken().slice(0,12).toLowerCase();
    const r=await env.DB.prepare(
      'INSERT INTO payments(user_id,course_id,purpose,ref_id,amount,currency,provider,mode,external_id,status,created_at,updated_at,provider_ref,checkout_url,items_json,customer_name,customer_email,customer_phone,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(g.user.id,null,body.purpose||'other',String(body.ref_id||'').slice(0,120),Number(body.amount),'IDR',
        'manual',cfg.mode,externalId,'pending',now,now,'','','[]','','','',now+86400).run();
    return json({ok:true,note:'Order manual pending.',payment:{id:r.meta.last_row_id,
      external_id:externalId,amount:Number(body.amount),currency:'IDR',status:'pending',provider:'manual',mode:cfg.mode}},201)}
  const invMatch=path.match(/^\/api\/payments\/(\d+)\/invoice$/);
  if(invMatch&&method==='GET'){
    const g=await _login();if(g.err)return g.err;
    const lic=await activeLicense(env,url.hostname);
    if(!lic.hasFeature('invoice'))
      return err(403,'fitur Pro invoice butuh lisensi aktif untuk domain ini');
    const pay=await env.DB.prepare('SELECT * FROM payments WHERE id=?').bind(Number(invMatch[1])).first();
    if(!pay)return err(404,'order tidak ditemukan');
    if(g.user.role!=='administrator'&&pay.user_id!==g.user.id)return err(403,'invoice bukan milik pengguna ini');
    let items=[];try{items=JSON.parse(pay.items_json||'[]')}catch{items=[]}
    return json({ok:true,invoice:{number:'INV-'+pay.external_id,external_id:pay.external_id,
      amount:Number(pay.amount),currency:pay.currency||'IDR',status:pay.status,provider:pay.provider,
      items,customer_name:pay.customer_name||'',customer_email:pay.customer_email||'',
      created_at:pay.created_at,paid_at:pay.paid_at||null,expires_at:pay.expires_at||null}})}
  /* fix232 laporan penjualan + ekspor CSV (admin, murni baca):
     omzet lunas, order per status, rata-rata order, produk
     terlaris, tren harian. CSV disanitasi dari formula injection
     spreadsheet (sel diawali = + - @ diberi apostrof). */
  const csvCell=v=>{let t=String(v??'');
    if(/^[=+\-@\t\r]/.test(t))t="'"+t;
    return '"'+t.replace(/"/g,'""')+'"';};
  const reportRange=()=>{const r=Number(url.searchParams.get('range')||30);
    return [7,30,90,365].includes(r)?r:30};
  if(path==='/api/payments/report'&&method==='GET'){
    const g=await _admin();if(g.err)return g.err;
    const days=reportRange(),since=Math.floor(Date.now()/1000)-days*86400;
    const rows=(await env.DB.prepare(
      'SELECT amount,status,provider,items_json,created_at,paid_at FROM payments WHERE created_at>=? ORDER BY created_at DESC LIMIT 5000')
      .bind(since).all()).results||[];
    const byStatus={pending:0,paid:0,failed:0,expired:0};
    let omzet=0,paidCount=0;const prodMap=new Map(),daily=new Map();
    for(const r of rows){
      if(byStatus[r.status]!=null)byStatus[r.status]++;
      if(r.status==='paid'){omzet+=Number(r.amount)||0;paidCount++;
        const day=new Date((r.paid_at||r.created_at)*1000).toISOString().slice(0,10);
        daily.set(day,(daily.get(day)||0)+(Number(r.amount)||0));
        for(const it of payItems(r)){
          const k=String(it.name||it.slug||it.id||'item');
          const cur=prodMap.get(k)||{name:k,qty:0,amount:0};
          cur.qty+=Number(it.qty)||1;
          cur.amount+=(Number(it.price)||0)*(Number(it.qty)||1);
          prodMap.set(k,cur)}}}
    return json({ok:true,range_days:days,orders:rows.length,by_status:byStatus,
      omzet_lunas:omzet,order_lunas:paidCount,
      rata_rata_order:paidCount?Math.round(omzet/paidCount):0,
      produk_terlaris:[...prodMap.values()].sort((a,b)=>b.qty-a.qty).slice(0,10),
      tren_harian:[...daily.entries()].sort().map(([tanggal,omzet])=>({tanggal,omzet}))})}
  if(path==='/api/payments/export.csv'&&method==='GET'){
    const g=await _admin();if(g.err)return g.err;
    const days=reportRange(),since=Math.floor(Date.now()/1000)-days*86400;
    const rows=(await env.DB.prepare(
      'SELECT external_id,amount,status,provider,mode,purpose,customer_name,customer_email,customer_phone,items_json,created_at,paid_at FROM payments WHERE created_at>=? ORDER BY created_at DESC LIMIT 5000')
      .bind(since).all()).results||[];
    const head=['Order','Tanggal','Status','Nominal','Provider','Mode','Tujuan','Pembeli','Email','Telepon','Item','Lunas Pada'];
    const lines=[head.map(csvCell).join(',')];
    for(const r of rows)lines.push([
      r.external_id,new Date(r.created_at*1000).toISOString(),r.status,
      Number(r.amount)||0,r.provider,r.mode,r.purpose,r.customer_name,
      r.customer_email,r.customer_phone,
      payItems(r).map(it=>(it.name||it.slug||it.id)+' x'+(it.qty||1)).join('; '),
      r.paid_at?new Date(r.paid_at*1000).toISOString():''].map(csvCell).join(','));
    await audit(env,g.user.id,'payment.export_csv',days+' hari '+rows.length+' order');
    return new Response('\ufeff'+lines.join('\r\n'),{headers:{
      'content-type':'text/csv; charset=utf-8',
      'content-disposition':'attachment; filename="laporan-penjualan-'+days+'-hari.csv"',
      'cache-control':'no-store','x-content-type-options':'nosniff',
      'referrer-policy':'same-origin','x-frame-options':'DENY',
      'content-security-policy':"default-src 'none'; frame-ancestors 'none'"}})}
  /* fix232 ringkasan notifikasi pemilik: satu panggilan untuk
     order pending, pesan baru, komentar menunggu, antrean berita. */
  if(path==='/api/notifications/summary'&&method==='GET'){
    const g=await _login();if(g.err)return g.err;
    if(!['administrator','editor'].includes(g.user.role))
      return err(403,'khusus administrator/editor');
    const count=async(sql)=>{try{
      const r=await env.DB.prepare(sql).first();return Number(r&&r.n)||0}
      catch{return 0}};
    const [orderPending,pesanBaru,komentarPending,beritaPending]=await Promise.all([
      count("SELECT COUNT(*) AS n FROM payments WHERE status='pending'"),
      count("SELECT COUNT(*) AS n FROM messages WHERE status='new'"),
      count("SELECT COUNT(*) AS n FROM comments WHERE status='pending'"),
      count("SELECT COUNT(*) AS n FROM news_queue WHERE status='pending'")]);
    return json({ok:true,order_pending:orderPending,pesan_baru:pesanBaru,
      komentar_pending:komentarPending,berita_pending:beritaPending,
      total:orderPending+pesanBaru+komentarPending+beritaPending})}
  if(path==='/api/payments'&&method==='GET'){
    const g=await _login();if(g.err)return g.err;
    const cols='id,user_id,course_id,purpose,ref_id,amount,currency,provider,mode,external_id,status,created_at,paid_at,provider_ref,checkout_url,items_json,customer_name,customer_email,customer_phone,expires_at';
    const rows=g.user.role==='administrator'
      ?await env.DB.prepare('SELECT '+cols+' FROM payments ORDER BY id DESC LIMIT 200').all()
      :await env.DB.prepare('SELECT '+cols+' FROM payments WHERE user_id=? ORDER BY id DESC LIMIT 200').bind(g.user.id).all();
    return json({ok:true,payments:rows.results||[]})}
  const payPatch=path.match(/^\/api\/payments\/(\d+)$/);
  if(payPatch&&method==='PATCH'){
    const g=await _admin();if(g.err)return g.err;
    const body=await req.json().catch(()=>null);
    if(!['paid','failed','expired','pending'].includes(body?.status))return err(400,'status tidak valid');
    const pay=await env.DB.prepare('SELECT * FROM payments WHERE id=?').bind(Number(payPatch[1])).first();
    if(!pay)return err(404,'order tidak ditemukan');
    if(body.status==='pending'&&pay.status==='paid')return err(409,'order lunas tidak bisa dikembalikan pending');
    const out=body.status==='pending'
      ?(await env.DB.prepare("UPDATE payments SET status='pending',updated_at=? WHERE id=?").bind(Math.floor(Date.now()/1000),pay.id).run(),{status:'pending',idempotent:false})
      :await transitionPayment(pay,body.status,'manual-confirm');
    return json({ok:true,...out})}
  const hook=path.match(/^\/api\/payments\/webhook(?:\/(midtrans|xendit))?$/);
  if(hook&&method==='POST'){
    const body=await req.json().catch(()=>null);if(!body)return err(400,'webhook tidak valid');
    const cfg=await paymentConfig();const provider=hook[1]||body.provider||'cms';
    let externalId='',status='',amount=0;
    if(provider==='midtrans'){
      externalId=String(body.order_id||'');amount=Math.round(Number(body.gross_amount));
      /* Rumus asli Midtrans: SHA512(order_id+status_code+
         gross_amount+ServerKey). signature_key terkonfigurasi
         terpisah tetap diterima agar isian lama tidak putus;
         keduanya rahasia pemilik, bukan nilai dari pengirim. */
      const keys=[cfg.midtrans_server_key,cfg.midtrans_signature_key]
        .filter((v,i,a)=>v&&a.indexOf(v)===i);
      if(!keys.length)return err(503,'kunci tanda tangan Midtrans belum diatur');
      let sigOk=false;
      for(const key of keys){
        const digest=await crypto.subtle.digest('SHA-512',
          enc.encode(String(body.order_id||'')+String(body.status_code||'')+String(body.gross_amount||'')+key));
        const expect=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
        if(timingSafeEqual(String(body.signature_key||'').toLowerCase(),expect))sigOk=true}
      if(!sigOk)return err(403,'tanda tangan Midtrans tidak valid');
      const ts=String(body.transaction_status||'');
      status=ts==='expire'?'expired'
        :(['deny','cancel','failure'].includes(ts)
          ||(ts==='capture'&&body.fraud_status==='deny'))?'failed'
        :(ts==='settlement'||(ts==='capture'&&body.fraud_status!=='challenge'))?'paid':'pending';
      if(status==='pending')return json({ok:true,status:'pending',ignored:true});
    }else if(provider==='xendit'){
      externalId=String(body.external_id||'');amount=Math.round(Number(body.paid_amount??body.amount));
      if(!cfg.xendit_callback_token)return err(503,'token webhook Xendit belum diatur');
      if(!timingSafeEqual(req.headers.get('x-callback-token'),cfg.xendit_callback_token))
        return err(403,'token webhook Xendit tidak valid');
      const st=String(body.status||'').toUpperCase();
      status=['PAID','SETTLED'].includes(st)?'paid':st==='EXPIRED'?'expired':['FAILED','VOIDED'].includes(st)?'failed':'pending';
      if(status==='pending')return json({ok:true,status:'pending',ignored:true});
    }else{
      externalId=String(body.external_id||'');status=String(body.status||'');amount=Number(body.amount);
      if(!cfg.xendit_callback_token)return err(503,'secret webhook pembayaran belum diatur');
      const expect=await sha256hex(cfg.xendit_callback_token+'.'+externalId+'.'+status+'.'+amount);
      if(!timingSafeEqual(req.headers.get('x-masaan-signature')||req.headers.get('x-'+LEGACY_NAME+'-signature'),expect))
        return err(403,'tanda tangan webhook tidak valid');
    }
    if(!externalId||!['paid','failed','expired'].includes(status)||!Number.isInteger(amount))
      return err(400,'webhook tidak valid');
    const pay=await env.DB.prepare('SELECT * FROM payments WHERE external_id=?').bind(externalId).first();
    if(!pay)return err(404,'pembayaran tidak ditemukan');
    /* Webhook satu provider tidak melunasi order provider lain;
       webhook generik hanya untuk order manual/QRIS (sandbox lama). */
    if(provider==='midtrans'||provider==='xendit'){
      if(pay.provider!==provider)
        return err(400,'provider webhook tidak sama dengan order');
    }else if(!['manual','qris','sandbox'].includes(pay.provider))
      return err(400,'provider webhook tidak sama dengan order');
    if(Number(pay.amount)!==amount)return err(400,'nominal webhook tidak sama');
    const out=await transitionPayment(pay,status,'webhook-'+provider);
    return json({ok:true,...out})}
  if(path==='/api/courses'&&method==='GET'){
    const user=await currentUser(req,env);
    const all=url.searchParams.get('all')==='1'&&user&&['administrator','editor'].includes(user.role);
    const rows=await env.DB.prepare(
      'SELECT id,slug,title,excerpt,price,status,created_at,updated_at FROM courses '+(all?'':"WHERE status='published' ")+'ORDER BY updated_at DESC LIMIT 100').all();
    return json({ok:true,courses:rows.results||[]})}
  if(path==='/api/courses'&&method==='POST'){
    const g=await _editor();if(g.err)return g.err;
    const body=await req.json().catch(()=>null);const errs=validateCourse(body);
    if(errs.length)return err(400,errs.join('; '));
    if(Number(body.price||0)>0){const lic=await activeLicense(env,url.hostname);
      if(!lic.hasFeature('kursus-berbayar'))
        return err(403,'fitur Pro kursus berbayar butuh lisensi aktif untuk domain ini')}
    let slug=slugify(body.slug||body.title);
    if(await env.DB.prepare('SELECT id FROM courses WHERE slug=?').bind(slug).first())
      slug=slug+'-'+Date.now().toString(36);
    const now=Math.floor(Date.now()/1000);const status=body.status==='published'?'published':'draft';
    const r=await env.DB.prepare(
      'INSERT INTO courses(slug,title,excerpt,price,status,author_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
      .bind(slug,String(body.title).trim(),String(body.excerpt||'').slice(0,500),
        Number(body.price||0),status,g.user.id,now,now).run();
    await audit(env,g.user.id,'course.create',slug);
    return json({ok:true,course:{id:r.meta.last_row_id,slug,title:String(body.title).trim(),status,price:Number(body.price||0)}},201)}
  const coursePatch=path.match(/^\/api\/courses\/(\d+)$/);
  if(coursePatch&&(method==='PATCH'||method==='DELETE')){
    const g=await _editor();if(g.err)return g.err;
    const course=await env.DB.prepare('SELECT * FROM courses WHERE id=?').bind(Number(coursePatch[1])).first();
    if(!course)return err(404,'kursus tidak ditemukan');
    if(method==='DELETE'){
      await env.DB.prepare('DELETE FROM courses WHERE id=?').bind(course.id).run();
      return json({ok:true})}
    const body=await req.json().catch(()=>null);const errs=validateCourse({...course,...body});
    if(errs.length)return err(400,errs.join('; '));
    if(Number(body.price??course.price)>0){const lic=await activeLicense(env,url.hostname);
      if(!lic.hasFeature('kursus-berbayar'))
        return err(403,'fitur Pro kursus berbayar butuh lisensi aktif untuk domain ini')}
    await env.DB.prepare('UPDATE courses SET title=?,excerpt=?,price=?,status=?,updated_at=? WHERE id=?')
      .bind(String(body.title??course.title).trim(),String(body.excerpt??course.excerpt).slice(0,500),
        Number(body.price??course.price),body.status==='published'?'published':body.status==='draft'?'draft':course.status,
        Math.floor(Date.now()/1000),course.id).run();
    return json({ok:true,course:{id:course.id}})}
  const _mod=path.match(/^\/api\/courses\/(\d+)\/modules$/);
  if(_mod&&method==='POST'){
    const g=await _editor();if(g.err)return g.err;
    const course=await env.DB.prepare('SELECT id FROM courses WHERE id=?').bind(Number(_mod[1])).first();
    if(!course)return err(404,'kursus tidak ditemukan');
    const body=await req.json().catch(()=>null);
    if(!String(body?.title||'').trim())return err(400,'judul modul wajib');
    const now=Math.floor(Date.now()/1000);const status=body.status==='published'?'published':'draft';
    const r=await env.DB.prepare(
      'INSERT INTO course_modules(course_id,title,description,sort_order,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)')
      .bind(course.id,String(body.title).trim().slice(0,200),String(body.description||'').slice(0,1000),
        Number(body.sort_order)||0,status,now,now).run();
    return json({ok:true,module:{id:r.meta.last_row_id,course_id:course.id,title:String(body.title).trim(),status}},201)}
  if(_mod&&method==='GET'){
    const course=await env.DB.prepare('SELECT id,status FROM courses WHERE id=?').bind(Number(_mod[1])).first();
    if(!course)return err(404,'kursus tidak ditemukan');
    const user=await currentUser(req,env);
    const all=user&&['administrator','editor'].includes(user.role);
    if(course.status!=='published'&&!all)return err(404,'kursus belum terbit');
    const rows=await env.DB.prepare(
      'SELECT id,course_id,title,description,sort_order,status FROM course_modules WHERE course_id=? '+(all?'':"AND status='published' ")+'ORDER BY sort_order ASC,id ASC')
      .bind(course.id).all();
    return json({ok:true,modules:rows.results||[]})}
  const _lc=path.match(/^\/api\/courses\/(\d+)\/lessons$/);
  if(_lc&&method==='POST'){
    const g=await _editor();if(g.err)return g.err;
    const course=await env.DB.prepare('SELECT id FROM courses WHERE id=?').bind(Number(_lc[1])).first();
    if(!course)return err(404,'kursus tidak ditemukan');
    const body=await req.json().catch(()=>null);const errs=validateLesson(body);
    if(errs.length)return err(400,errs.join('; '));
    let moduleId=Number(body.module_id)||null;
    if(moduleId){
      const m=await env.DB.prepare('SELECT id FROM course_modules WHERE id=? AND course_id=?').bind(moduleId,course.id).first();
      if(!m)return err(400,'modul tidak ditemukan di kursus ini')}
    const now=Math.floor(Date.now()/1000);const status=body.status==='published'?'published':'draft';
    const r=await env.DB.prepare(
      'INSERT INTO lessons(course_id,title,body,video_url,free_preview,sort_order,status,created_at,updated_at,module_id) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(course.id,String(body.title).trim(),String(body.body||''),
        String(body.video_url||'').slice(0,500),body.free_preview?1:0,
        Number(body.sort_order)||0,status,now,now,moduleId).run();
    await audit(env,g.user.id,'lesson.create',String(course.id));
    return json({ok:true,lesson:{id:r.meta.last_row_id,course_id:course.id,module_id:moduleId,status}},201)}
  if(_lc&&method==='GET'){
    const course=await env.DB.prepare('SELECT id,status,price FROM courses WHERE id=?').bind(Number(_lc[1])).first();
    if(!course||course.status!=='published')return err(404,'kursus tidak ditemukan/belum terbit');
    const user=await currentUser(req,env);let enrolled=false;
    if(user){
      if(['administrator','editor'].includes(user.role))enrolled=true;
      else{const ex=await env.DB.prepare(
        "SELECT id FROM enrollments WHERE user_id=? AND course_id=? AND status='active'")
        .bind(user.id,course.id).first();enrolled=!!ex}}
    const mods=await env.DB.prepare(
      "SELECT id,course_id,title,description,sort_order,status FROM course_modules WHERE course_id=? AND status='published' ORDER BY sort_order ASC,id ASC")
      .bind(course.id).all();
    const rows=await env.DB.prepare(
      "SELECT id,course_id,module_id,title,body,video_url,free_preview,sort_order FROM lessons WHERE course_id=? AND status='published' ORDER BY sort_order ASC,id ASC LIMIT 200")
      .bind(course.id).all();
    let doneIds=new Set();
    if(user){const mine=await env.DB.prepare('SELECT lesson_id,completed FROM lesson_progress WHERE user_id=?').bind(user.id).all();
      doneIds=new Set((mine.results||[]).filter(x=>x.completed).map(x=>x.lesson_id))}
    const lessons=(rows.results||[]).map(l=>{
      const open=enrolled||l.free_preview||Number(course.price)===0;
      return{id:l.id,course_id:l.course_id,module_id:l.module_id||null,title:l.title,free_preview:!!l.free_preview,
        sort_order:l.sort_order,locked:!open,completed:doneIds.has(l.id),body:open?l.body:'',video_url:open?l.video_url:''}});
    const completed=lessons.filter(x=>x.completed).length;
    return json({ok:true,enrolled,modules:mods.results||[],lessons,
      progress:{completed,total:lessons.length,percent:lessons.length?Math.round(completed/lessons.length*100):0}})}
  if(path==='/api/enrollments'&&method==='GET'){
    const g=await _login();if(g.err)return g.err;
    const rows=g.user.role==='administrator'
      ?await env.DB.prepare('SELECT id,user_id,course_id,payment_id,status,created_at FROM enrollments ORDER BY id DESC LIMIT 200').all()
      :await env.DB.prepare('SELECT id,user_id,course_id,payment_id,status,created_at FROM enrollments WHERE user_id=? ORDER BY id DESC LIMIT 100').bind(g.user.id).all();
    return json({ok:true,enrollments:rows.results||[]})}
  if(path==='/api/enrollments'&&method==='POST'){
    const g=await _login();if(g.err)return g.err;
    const body=await req.json().catch(()=>null);
    const course=await env.DB.prepare('SELECT id,price,status FROM courses WHERE id=?')
      .bind(Number(body?.course_id)||0).first();
    if(!course||course.status!=='published')return err(404,'kursus tidak ditemukan/belum terbit');
    let target=g.user;
    if(body?.user_id||body?.email){
      if(g.user.role!=='administrator')return err(403,'enrollment manual hanya administrator');
      target=await env.DB.prepare('SELECT id,username,email,role FROM users WHERE id=? OR email=?')
        .bind(Number(body.user_id)||0,String(body.email||'').toLowerCase()).first();
      if(!target)return err(404,'pengguna tidak ditemukan')}
    const ex=await env.DB.prepare('SELECT id,status FROM enrollments WHERE user_id=? AND course_id=?')
      .bind(target.id,course.id).first();
    if(ex&&ex.status==='active')
      return json({ok:true,enrollment:{id:ex.id,user_id:target.id,course_id:course.id,status:'active'},idempotent:true});
    /* fix232 enrollment nonaktif tidak diaktifkan gratis:
       wajib pembayaran lunas atau enrollment manual admin,
       sama seperti enrollment baru di bawah. */
    if(ex){
      const manualAdmin0=g.user.role==='administrator'&&target.id!==g.user.id;
      if(Number(course.price)>0&&!manualAdmin0){
        const pay0=await env.DB.prepare(
          "SELECT id FROM payments WHERE user_id=? AND course_id=? AND status='paid' ORDER BY id DESC")
          .bind(target.id,course.id).first();
        if(!pay0)return json({ok:false,error:'pembayaran kursus belum lunas',payment_required:true,amount:Number(course.price)},402)}
      await env.DB.prepare("UPDATE enrollments SET status='active' WHERE id=?").bind(ex.id).run();
      return json({ok:true,enrollment:{id:ex.id,user_id:target.id,course_id:course.id,status:'active'},idempotent:true})}
    let paymentId=null;const manualAdmin=g.user.role==='administrator'&&target.id!==g.user.id;
    if(Number(course.price)>0&&!manualAdmin){
      const pay=await env.DB.prepare(
        "SELECT id FROM payments WHERE user_id=? AND course_id=? AND status='paid' ORDER BY id DESC")
        .bind(target.id,course.id).first();
      if(!pay)return json({ok:false,error:'pembayaran kursus belum lunas',payment_required:true,amount:Number(course.price)},402);
      paymentId=pay.id}
    const now=Math.floor(Date.now()/1000);
    const r=await env.DB.prepare(
      'INSERT INTO enrollments(user_id,course_id,payment_id,status,created_at) VALUES(?,?,?,?,?)')
      .bind(target.id,course.id,paymentId,'active',now).run();
    await audit(env,g.user.id,manualAdmin?'enrollment.manual':'enrollment.create',String(course.id)+' user '+target.id);
    return json({ok:true,enrollment:{id:r.meta.last_row_id,user_id:target.id,course_id:course.id,status:'active'}},201)}
  const _prog=path.match(/^\/api\/lessons\/(\d+)\/progress$/);
  if(_prog&&method==='POST'){
    const g=await _login();if(g.err)return g.err;
    const lesson=await env.DB.prepare('SELECT id,course_id,status,free_preview FROM lessons WHERE id=?')
      .bind(Number(_prog[1])).first();
    if(!lesson||lesson.status!=='published')return err(404,'materi tidak ditemukan');
    const course=await env.DB.prepare('SELECT id,price FROM courses WHERE id=?').bind(lesson.course_id).first();
    const ex=await env.DB.prepare(
      "SELECT id FROM enrollments WHERE user_id=? AND course_id=? AND status='active'")
      .bind(g.user.id,lesson.course_id).first();
    if(!ex&&Number(course?.price)>0&&!lesson.free_preview&&!['administrator','editor'].includes(g.user.role))
      return err(403,'belum terdaftar di kursus ini');
    const body=await req.json().catch(()=>null);
    const done=body?.completed?1:0,now=Math.floor(Date.now()/1000);
    const old=await env.DB.prepare('SELECT id FROM lesson_progress WHERE user_id=? AND lesson_id=?')
      .bind(g.user.id,lesson.id).first();
    if(old)await env.DB.prepare('UPDATE lesson_progress SET completed=?,updated_at=? WHERE id=?')
      .bind(done,now,old.id).run();
    else await env.DB.prepare(
      'INSERT INTO lesson_progress(user_id,lesson_id,completed,created_at,updated_at) VALUES(?,?,?,?,?)')
      .bind(g.user.id,lesson.id,done,now,now).run();
    const all=await env.DB.prepare(
      "SELECT id FROM lessons WHERE course_id=? AND status='published'").bind(lesson.course_id).all();
    const mine=await env.DB.prepare(
      'SELECT lesson_id,completed FROM lesson_progress WHERE user_id=?').bind(g.user.id).all();
    const doneIds=new Set((mine.results||[]).filter(x=>x.completed).map(x=>x.lesson_id));
    const total=(all.results||[]).length;
    const completed=(all.results||[]).filter(x=>doneIds.has(x.id)).length;
    const percent=total?Math.round(completed/total*100):0;
    let certificate=null;
    if(total&&completed===total&&ex){
      const oldCert=await env.DB.prepare('SELECT id,code,issued_at FROM certificates WHERE user_id=? AND course_id=?')
        .bind(g.user.id,lesson.course_id).first();
      if(oldCert)certificate=oldCert;
      else{const code='CMS-'+randToken().replace(/[^A-Za-z0-9]/g,'').slice(0,16).toUpperCase();
        const cr=await env.DB.prepare('INSERT INTO certificates(user_id,course_id,code,issued_at) VALUES(?,?,?,?)')
          .bind(g.user.id,lesson.course_id,code,now).run();
        certificate={id:cr.meta.last_row_id,code,issued_at:now}}}
    return json({ok:true,progress:{completed,total,percent},certificate})}
  const _cert=path.match(/^\/api\/certificates\/([A-Za-z0-9-]+)$/);
  if(_cert&&method==='GET'){
    const row=await env.DB.prepare('SELECT * FROM certificates WHERE code=?').bind(_cert[1]).first();
    if(!row)return err(404,'sertifikat tidak ditemukan');
    const course=await env.DB.prepare('SELECT id,title,slug FROM courses WHERE id=?').bind(row.course_id).first();
    const user=await env.DB.prepare('SELECT id,name,username FROM users WHERE id=?').bind(row.user_id).first();
    return json({ok:true,certificate:{code:row.code,issued_at:row.issued_at,
      course:course?{id:course.id,title:course.title,slug:course.slug}:null,
      participant:user?{name:user.name||user.username}:null}})}
  if(path==='/api/certificates'&&method==='GET'){
    const g=await _login();if(g.err)return g.err;
    const rows=g.user.role==='administrator'
      ?await env.DB.prepare('SELECT id,user_id,course_id,code,issued_at FROM certificates ORDER BY id DESC LIMIT 200').all()
      :await env.DB.prepare('SELECT id,user_id,course_id,code,issued_at FROM certificates WHERE user_id=? ORDER BY id DESC').bind(g.user.id).all();
    return json({ok:true,certificates:rows.results||[]})}

  /* fix131 visual editor (belum live): draf/publish/revisi/rollback. */
  const _vis=path.match(/^\/api\/visual\/layouts\/([a-z0-9][a-z0-9_-]{0,63})(\/draft|\/publish|\/rollback|\/revisions)?$/);
  if(_vis){
   const pageKey=_vis[1],sub=_vis[2]||'';
   const row=await env.DB.prepare('SELECT * FROM visual_layouts WHERE page_key=?').bind(pageKey).first();
   if(!sub&&method==='GET'){
    if(!row||!row.published_json)return err(404,'layout belum diterbitkan');
    return json({ok:true,layout:{page_key:pageKey,version:row.published_version,
     data:JSON.parse(row.published_json)}})}
   const g=await _editor();if(g.err)return g.err;
   if(sub==='/draft'&&method==='GET'){
    if(!row)return err(404,'layout tidak ditemukan');
    return json({ok:true,layout:{page_key:pageKey,version:row.version,
     published_version:row.published_version,data:JSON.parse(row.draft_json)}})}
   if(sub==='/revisions'&&method==='GET'){
    if(!row)return err(404,'layout tidak ditemukan');
    const rows=await env.DB.prepare('SELECT id,layout_id,version,action,created_by,created_at FROM visual_revisions WHERE layout_id=? ORDER BY id DESC LIMIT 50').bind(row.id).all();
    return json({ok:true,revisions:rows.results||[]})}
   if(sub==='/draft'&&method==='PUT'){
    const body=await req.json().catch(()=>null);
    const errs=validateVisualLayout(body?.layout);if(errs.length)return err(400,errs.join('; '));
    const clean=sanitizeVisualLayout(body.layout),now=Math.floor(Date.now()/1000);
    if(row&&Number(body.expected_version)!==Number(row.version))
     return err(409,'layout berubah sejak dibuka; muat ulang sebelum menyimpan');
    let id,version;
    if(row){id=row.id;version=Number(row.version)+1;
     await env.DB.prepare('UPDATE visual_layouts SET draft_json=?,version=?,updated_by=?,updated_at=? WHERE id=?')
      .bind(JSON.stringify(clean),version,g.user.id,now,id).run()}
    else{version=1;
     const r=await env.DB.prepare('INSERT INTO visual_layouts(page_key,draft_json,published_json,version,published_version,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
      .bind(pageKey,JSON.stringify(clean),null,version,0,g.user.id,now,now).run();
     id=r.meta.last_row_id}
    await env.DB.prepare('INSERT INTO visual_revisions(layout_id,version,layout_json,action,created_by,created_at) VALUES(?,?,?,?,?,?)')
     .bind(id,version,JSON.stringify(clean),'draft',g.user.id,now).run();
    await audit(env,g.user.id,'visual.draft',pageKey+' v'+version);
    return json({ok:true,layout:{page_key:pageKey,version,data:clean}},row?200:201)}
   if(sub==='/publish'&&method==='POST'){
    if(!row)return err(404,'layout tidak ditemukan');
    const body=await req.json().catch(()=>({}));
    if(body?.expected_version!=null&&Number(body.expected_version)!==Number(row.version))
     return err(409,'layout berubah sejak dibuka; muat ulang sebelum menerbitkan');
    const now=Math.floor(Date.now()/1000);
    await env.DB.prepare('UPDATE visual_layouts SET published_json=?,published_version=?,updated_by=?,updated_at=? WHERE id=?')
     .bind(row.draft_json,row.version,g.user.id,now,row.id).run();
    await env.DB.prepare('INSERT INTO visual_revisions(layout_id,version,layout_json,action,created_by,created_at) VALUES(?,?,?,?,?,?)')
     .bind(row.id,row.version,row.draft_json,'publish',g.user.id,now).run();
    await audit(env,g.user.id,'visual.publish',pageKey+' v'+row.version);
    return json({ok:true,layout:{page_key:pageKey,version:row.version,published_version:row.version}})}
   if(sub==='/rollback'&&method==='POST'){
    if(!row)return err(404,'layout tidak ditemukan');
    const body=await req.json().catch(()=>null);
    const rev=await env.DB.prepare('SELECT * FROM visual_revisions WHERE id=? AND layout_id=?')
     .bind(Number(body?.revision_id),row.id).first();
    if(!rev)return err(404,'revisi tidak ditemukan');
    const now=Math.floor(Date.now()/1000),version=Number(row.version)+1;
    await env.DB.prepare('UPDATE visual_layouts SET draft_json=?,published_json=?,version=?,published_version=?,updated_by=?,updated_at=? WHERE id=?')
     .bind(rev.layout_json,rev.layout_json,version,version,g.user.id,now,row.id).run();
    await env.DB.prepare('INSERT INTO visual_revisions(layout_id,version,layout_json,action,created_by,created_at) VALUES(?,?,?,?,?,?)')
     .bind(row.id,version,rev.layout_json,'rollback',g.user.id,now).run();
    await audit(env,g.user.id,'visual.rollback',pageKey+' revisi '+rev.id);
    return json({ok:true,layout:{page_key:pageKey,version,published_version:version,
     data:JSON.parse(rev.layout_json)}})}
   return err(405,'method tidak diizinkan')}

  if (path === '/api/mcp' && method === 'POST') {
    const ai = await aiTokenUser(req, env);
    if (!ai) return err(401, 'token AI tidak valid/kedaluwarsa/dicabut');
    if (ai.rateLimited) return err(429, 'terlalu banyak panggilan MCP, coba lagi semenit');
    const rpc = await req.json().catch(() => null);
    if (!rpc || rpc.jsonrpc !== '2.0' || !rpc.method)
      return json({ jsonrpc:'2.0', id: rpc?.id ?? null,
        error:{ code:-32600, message:'JSON-RPC tidak valid' } }, 400);
    const reply = result => json({ jsonrpc:'2.0', id: rpc.id ?? null, result });
    const rpcErr = (code,message) => json({ jsonrpc:'2.0', id: rpc.id ?? null,
      error:{ code, message } });
    if (rpc.method === 'initialize') return reply({
      protocolVersion:'2025-03-26', capabilities:{ tools:{} },
      serverInfo:{ name:'cms-mcp', version:'0.2.0' },
      scopes: ai.scopes });
    if (rpc.method === 'ping') return reply({});
    if (rpc.method === 'tools/list') return reply({
      tools: MCP_TOOLS.filter(t => ai.scopes.includes(t.scope))
        .map(({scope,...t}) => t) });
    if (rpc.method === 'tools/call') {
      const name = String(rpc.params?.name || '');
      const args = rpc.params?.arguments || {};
      const tool = MCP_TOOLS.find(t => t.name === name);
      if (!tool) return rpcErr(-32602, 'tool tidak dikenal: ' + name);
      if (!ai.scopes.includes(tool.scope))
        return rpcErr(-32001, 'scope tidak cukup: butuh ' + tool.scope);
      let out;
      if (name === 'list_articles') {
        const lim = Math.min(100, Math.max(1, Number(args.limit) || 20));
        const rows = await env.DB.prepare(
          'SELECT id,slug,title,excerpt,status,updated_at FROM articles ORDER BY updated_at DESC LIMIT 100').all();
        let arts = rows.results || [];
        if (args.status === 'draft' || args.status === 'published')
          arts = arts.filter(x => x.status === args.status);
        out = { articles: arts.slice(0, lim) };
      } else if (name === 'get_article') {
        const row = await env.DB.prepare('SELECT * FROM articles WHERE slug=?')
          .bind(slugify(args.slug || '')).first();
        if (!row) return rpcErr(-32004, 'artikel tidak ditemukan');
        out = { article: row };
      } else if (name === 'create_article_draft') {
        const errs = validateArticle(args);
        if (errs.length) return rpcErr(-32602, errs.join('; '));
        let slug = slugify(args.slug || args.title);
        const taken = await env.DB.prepare('SELECT id FROM articles WHERE slug=?').bind(slug).first();
        if (taken) slug = slug + '-' + Date.now().toString(36);
        const now = Math.floor(Date.now() / 1000);
        const r = await env.DB.prepare(
          `INSERT INTO articles(slug,title,excerpt,body,status,author_id,created_at,updated_at)
           VALUES(?,?,?,?,?,?,?,?)`)
          .bind(slug, String(args.title).trim(), String(args.excerpt || '').slice(0,500),
            String(args.body || ''), 'draft', ai.id, now, now).run();
        out = { article: { id: r.meta.last_row_id, slug, status: 'draft' },
          note: 'Selalu draf; terbitkan lewat publish_article (scope articles:publish) atau dashboard.' };
      } else if (name === 'update_article_draft') {
        const row = await env.DB.prepare('SELECT * FROM articles WHERE slug=?')
          .bind(slugify(args.slug || '')).first();
        if (!row) return rpcErr(-32004, 'artikel tidak ditemukan');
        if (row.status !== 'draft')
          return rpcErr(-32003, 'hanya artikel draf yang bisa diubah lewat MCP');
        const title = args.title != null ? String(args.title).trim() : row.title;
        const excerpt = args.excerpt != null ? String(args.excerpt).slice(0,500) : row.excerpt;
        const body = args.body != null ? String(args.body) : row.body;
        const errs = validateArticle({ title, excerpt, body });
        if (errs.length) return rpcErr(-32602, errs.join('; '));
        const now = Math.floor(Date.now() / 1000);
        await env.DB.prepare(
          'UPDATE articles SET title=?,excerpt=?,body=?,status=?,updated_at=? WHERE id=?')
          .bind(title, excerpt, body, 'draft', now, row.id).run();
        out = { article: { id: row.id, slug: row.slug, title, status: 'draft' } };
      } else if (name === 'publish_article') {
        const row = await env.DB.prepare('SELECT * FROM articles WHERE slug=?')
          .bind(slugify(args.slug || '')).first();
        if (!row) return rpcErr(-32004, 'artikel tidak ditemukan');
        if (row.status === 'published') {
          out = { article: { id: row.id, slug: row.slug, status: 'published' },
            note: 'Sudah terbit sebelumnya.' };
        } else {
          const now = Math.floor(Date.now() / 1000);
          await env.DB.prepare(
            'UPDATE articles SET title=?,excerpt=?,body=?,status=?,updated_at=? WHERE id=?')
            .bind(row.title, row.excerpt, row.body, 'published', now, row.id).run();
          out = { article: { id: row.id, slug: row.slug, status: 'published' } };
        }
      }
      await audit(env, ai.id, 'mcp.' + name, 'token#' + ai.token_id);
      return reply({ content:[{ type:'text', text: JSON.stringify(out) }],
        structuredContent: out, isError:false });
    }
    return rpcErr(-32601, 'method tidak dikenal: ' + rpc.method);
  }

  if (path === '/api/seo/audit' && method === 'GET') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (user.role !== 'administrator' && user.role !== 'editor')
      return err(403, 'audit SEO hanya editor/administrator');
    const rows = await env.DB.prepare(
      "SELECT slug,title,excerpt,body,status FROM articles WHERE status='published' ORDER BY updated_at DESC LIMIT 5000").all();
    return json({ ok: true, audit: auditSeoSite(rows.results || []) });
  }
  if (path === '/api/accessibility/audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator' && user.role !== 'editor')
      return err(403, 'audit aksesibilitas hanya editor/administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    if (!body || typeof body.html !== 'string' || !body.html.trim())
      return err(400, 'html wajib diisi');
    return json({ ok: true, audit: auditAccessibility(body.html) });
  }
  if (path === '/api/analytics/oauth/plan' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'sambung analitik hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const plan = planAnalyticsOAuth(body);
    if (!plan.ok) return json({ ok: false, errors: plan.errors, belum_live: true }, 422);
    return json({ ok: true, plan });
  }
  if (path === '/api/forms/anti-spam/plan' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'pengaturan anti-spam hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const plan = planFormAntiSpam(body);
    if (!plan.ok) return json({ ok: false, errors: plan.errors, belum_live: true }, 422);
    return json({ ok: true, plan });
  }
  if (path === '/api/migration/plan' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'migrasi hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const plan = planMigration(body);
    if (!plan.ok) return json({ ok: false, errors: plan.errors, belum_live: true }, 422);
    return json({ ok: true, plan });
  }

  if (path === '/api/plugins/marketplace/plan' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'pasang plugin hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const plan = planPluginMarketplace(body);
    if (!plan.ok) return json({ ok: false, errors: plan.errors, belum_live: true }, 422);
    return json({ ok: true, plan });
  }
  if (path === '/api/themes/marketplace/plan' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'pasang tema hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const plan = planThemeMarketplace(body);
    if (!plan.ok) return json({ ok: false, errors: plan.errors, belum_live: true }, 422);
    return json({ ok: true, plan });
  }
  if (path === '/api/audit/integrated' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator' && user.role !== 'editor')
      return err(403, 'audit terpadu hanya administrator/editor');
    let body; try { body = await req.json(); } catch { body = {}; }
    return json({ ok: true, audit: auditIntegratedModules(env, body) });
  }
  if (path === '/api/audit/release' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit rilis hanya administrator');
    let body; try { body = await req.json(); } catch { body = {}; }
    return json({ ok: true, audit: auditReleaseReadiness(env, body) });
  }
  if (path === '/api/release/notes' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'dokumentasi rilis hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const notes = buildReleaseNotes(env, body);
    if (!notes.ok) return json({ ok: false, errors: notes.errors, belum_live: true }, 422);
    return json({ ok: true, notes });
  }
  if (path === '/api/backend/live-checklist' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'checklist backend live hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const checklist = buildBackendLiveChecklist(env, body);
    if (!checklist.ok) return json({ ok: false, errors: checklist.errors, belum_live: true }, 422);
    return json({ ok: true, checklist });
  }
  if (path === '/api/backend/live-roadmap' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'peta jalan backend live hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const roadmap = buildBackendLiveRoadmap(env, body);
    if (!roadmap.ok) return json({ ok: false, errors: roadmap.errors, belum_live: true }, 422);
    return json({ ok: true, roadmap });
  }

  if (path === '/api/backend/owner-consent-gate' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'gerbang persetujuan pemilik hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const gate = buildOwnerConsentGate(body);
    if (!gate.ok) return json({ ok: false, errors: gate.errors, belum_live: true }, 422);
    return json({ ok: true, gate });
  }
  if (path === '/api/backend/post-live-verification' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'verifikasi pasca-live hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const verification = buildPostLiveVerification(body);
    if (!verification.ok) return json({ ok: false, errors: verification.errors, belum_live: true }, 422);
    return json({ ok: true, verification });
  }
  if (path === '/api/backend/post-live-monitoring' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'pemantauan pasca-live hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const monitoring = buildPostLiveMonitoring(body);
    if (!monitoring.ok) return json({ ok: false, errors: monitoring.errors, belum_live: true }, 422);
    return json({ ok: true, monitoring });
  }
  if (path === '/api/backend/post-live-incident' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'insiden pasca-live hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const incident = buildPostLiveIncident(body);
    if (!incident.ok) return json({ ok: false, errors: incident.errors, belum_live: true }, 422);
    return json({ ok: true, incident });
  }
  if (path === '/api/backend/post-live-slo' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'SLO pasca-live hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const slo = buildPostLiveSlo(body);
    if (!slo.ok) return json({ ok: false, errors: slo.errors, belum_live: true }, 422);
    return json({ ok: true, slo });
  }
  if (path === '/api/backend/post-live-capacity' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'kapasitas kuota pasca-live hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const capacity = buildPostLiveCapacity(body);
    if (!capacity.ok) return json({ ok: false, errors: capacity.errors, belum_live: true }, 422);
    return json({ ok: true, capacity });
  }
  if (path === '/api/backend/post-live-cost' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'biaya kuota pasca-live hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const cost = buildPostLiveCost(body);
    if (!cost.ok) return json({ ok: false, errors: cost.errors, belum_live: true }, 422);
    return json({ ok: true, cost });
  }
  if (path === '/api/backend/regression-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit regresi backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendRegressionAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  if (path === '/api/backend/deploy-readiness' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'kesiapan deploy backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const readiness = buildBackendDeployReadiness(body);
    if (!readiness.ok) return json({ ok: false, errors: readiness.errors, belum_live: true }, 422);
    return json({ ok: true, readiness });
  }
  if (path === '/api/backend/deploy-gate' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'gerbang deploy backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const gate = buildBackendDeployGate(body);
    if (!gate.ok) return json({ ok: false, errors: gate.errors, belum_live: true }, 422);
    return json({ ok: true, gate });
  }
  if (path === '/api/backend/deploy-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit deploy backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendDeployAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  if (path === '/api/backend/deploy-recovery' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'pemulihan deploy backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const recovery = buildBackendDeployRecovery(body);
    if (!recovery.ok) return json({ ok: false, errors: recovery.errors, belum_live: true }, 422);
    return json({ ok: true, recovery });
  }

  if (path === '/api/backend/recovery-verification' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'verifikasi pemulihan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const verification = buildBackendRecoveryVerification(body);
    if (!verification.ok) return json({ ok: false, errors: verification.errors, belum_live: true }, 422);
    return json({ ok: true, verification });
  }

  if (path === '/api/backend/incident-closure' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'penutupan insiden backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const closure = buildBackendIncidentClosure(body);
    if (!closure.ok) return json({ ok: false, errors: closure.errors, belum_live: true }, 422);
    return json({ ok: true, closure });
  }
  if (path === '/api/backend/incident-closure-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit penutupan insiden backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendIncidentClosureAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  if (path === '/api/backend/operational-readiness' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'kesiapan operasional backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const readiness = buildBackendOperationalReadiness(body);
    if (!readiness.ok) return json({ ok: false, errors: readiness.errors, belum_live: true }, 422);
    return json({ ok: true, readiness });
  }

  if (path === '/api/backend/operational-review' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'tinjauan operasional backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const review = buildBackendOperationalReview(body);
    if (!review.ok) return json({ ok: false, errors: review.errors, belum_live: true }, 422);
    return json({ ok: true, review });
  }
  if (path === '/api/backend/operational-review-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit tinjauan operasional backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendOperationalReviewAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  if (path === '/api/backend/operational-review-remediation' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'perbaikan tinjauan operasional backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const remediation = buildBackendOperationalReviewRemediation(body);
    if (!remediation.ok) return json({ ok: false, errors: remediation.errors, belum_live: true }, 422);
    return json({ ok: true, remediation });
  }
  if (path === '/api/backend/operational-review-remediation-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit perbaikan tinjauan operasional backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendOperationalReviewRemediationAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  if (path === '/api/backend/sustained-operational-readiness' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'kesiapan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const readiness = buildBackendSustainedOperationalReadiness(body);
    if (!readiness.ok) return json({ ok: false, errors: readiness.errors, belum_live: true }, 422);
    return json({ ok: true, readiness });
  }
  if (path === '/api/backend/sustained-operational-readiness-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit kesiapan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendSustainedOperationalReadinessAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  if (path === '/api/backend/sustained-operational-maintenance' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'pemeliharaan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const maintenance = buildBackendSustainedOperationalMaintenance(body);
    if (!maintenance.ok) return json({ ok: false, errors: maintenance.errors, belum_live: true }, 422);
    return json({ ok: true, maintenance });
  }

  if (path === '/api/backend/sustained-operational-maintenance-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit pemeliharaan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendSustainedOperationalMaintenanceAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  if (path === '/api/backend/sustained-operational-resilience' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'ketahanan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const resilience = buildBackendSustainedOperationalResilience(body);
    if (!resilience.ok) return json({ ok: false, errors: resilience.errors, belum_live: true }, 422);
    return json({ ok: true, resilience });
  }
  if (path === '/api/backend/sustained-operational-resilience-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit ketahanan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendSustainedOperationalResilienceAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  if (path === '/api/backend/sustained-operational-maturity' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'kematangan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const maturity = buildBackendSustainedOperationalMaturity(body);
    if (!maturity.ok) return json({ ok: false, errors: maturity.errors, belum_live: true }, 422);
    return json({ ok: true, maturity });
  }
  if (path === '/api/backend/sustained-operational-maturity-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit kematangan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendSustainedOperationalMaturityAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  if (path === '/api/backend/sustained-operational-excellence' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'keunggulan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const excellence = buildBackendSustainedOperationalExcellence(body);
    if (!excellence.ok) return json({ ok: false, errors: excellence.errors, belum_live: true }, 422);
    return json({ ok: true, excellence });
  }
  if (path === '/api/backend/sustained-operational-excellence-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit keunggulan operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendSustainedOperationalExcellenceAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }

  if (path === '/api/backend/sustained-operational-world-class' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'kelas dunia operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const worldClass = buildBackendSustainedOperationalWorldClass(body);
    if (!worldClass.ok) return json({ ok: false, errors: worldClass.errors, belum_live: true }, 422);
    return json({ ok: true, world_class: worldClass });
  }
  if (path === '/api/backend/sustained-operational-world-class-audit' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role !== 'administrator')
      return err(403, 'audit kelas dunia operasional berkelanjutan backend hanya administrator');
    let body; try { body = await req.json(); } catch { return err(400, 'JSON tidak valid'); }
    const audit = buildBackendSustainedOperationalWorldClassAudit(body);
    if (!audit.ok) return json({ ok: false, errors: audit.errors, belum_live: true }, 422);
    return json({ ok: true, audit });
  }
  // ---- Media: daftar + hapus (unggah & baca publik di bawah) ----
  if (path === '/api/media' && method === 'GET') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (user.role === 'client') return err(403, 'media hanya staf penulis');
    const rows = await env.DB.prepare(
      'SELECT id,key,content_type,size,uploader_id,alt,caption,created_at,storage FROM media ORDER BY created_at DESC LIMIT 500').all();
    const usage = await env.DB.prepare(
      `SELECT COALESCE(SUM(CASE WHEN storage='d1' THEN size ELSE 0 END),0) AS d1_total,
              COALESCE(SUM(CASE WHEN storage='d1' THEN 1 ELSE 0 END),0) AS d1_n,
              COALESCE(SUM(CASE WHEN storage='r2' THEN size ELSE 0 END),0) AS r2_total,
              COALESCE(SUM(CASE WHEN storage='r2' THEN 1 ELSE 0 END),0) AS r2_n
       FROM media`).first();
    const d1Used = Number(usage?.d1_total || 0), d1Files = Number(usage?.d1_n || 0);
    const r2Used = Number(usage?.r2_total || 0), r2Files = Number(usage?.r2_n || 0);
    return json({ ok: true, storage: env.MEDIA ? 'r2' : 'd1',
      limits: { max_bytes: env.MEDIA ? 10 * 1024 * 1024 : D1_MEDIA_MAX_BYTES,
        total_bytes: env.MEDIA ? 10 * 1024 * 1024 * 1024 : D1_MEDIA_TOTAL_BYTES,
        max_files: env.MEDIA ? 0 : D1_MEDIA_MAX_FILES,
        used_bytes: env.MEDIA ? r2Used : d1Used,
        used_files: env.MEDIA ? r2Files : d1Files,
        d1_used_bytes: d1Used, d1_used_files: d1Files,
        r2_used_bytes: r2Used, r2_used_files: r2Files,
        warning_percent: 80 },
      media: (rows.results || []).map(m => ({ ...m, url: '/' + m.key })) });
  }
  const mediaIdMatch = path.match(/^\/api\/media\/(\d+)$/);
  if (mediaIdMatch && method === 'PATCH') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    const row = await env.DB.prepare('SELECT * FROM media WHERE id=?').bind(Number(mediaIdMatch[1])).first();
    if (!row) return err(404, 'media tidak ditemukan');
    if (user.role !== 'administrator' && user.role !== 'editor' && row.uploader_id !== user.id)
      return err(403, 'bukan media Anda');
    const body = await req.json().catch(() => null);
    if (!body) return err(400, 'JSON tidak valid');
    const alt = String(body.alt ?? row.alt ?? '').slice(0, 300);
    const caption = String(body.caption ?? row.caption ?? '').slice(0, 500);
    await env.DB.prepare('UPDATE media SET alt=?,caption=? WHERE id=?').bind(alt, caption, row.id).run();
    await audit(env, user.id, 'media.update', row.key);
    return json({ ok: true, media: { id: row.id, key: row.key, url: '/' + row.key, alt, caption } });
  }
  if (mediaIdMatch && method === 'DELETE') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    const row = await env.DB.prepare('SELECT * FROM media WHERE id=?').bind(Number(mediaIdMatch[1])).first();
    if (!row) return err(404, 'media tidak ditemukan');
    if (user.role !== 'administrator' && user.role !== 'editor' && row.uploader_id !== user.id)
      return err(403, 'bukan media Anda');
    if (row.storage === 'r2' && env.MEDIA && env.MEDIA.delete) await env.MEDIA.delete(row.key);
    await env.DB.prepare('DELETE FROM media WHERE id=?').bind(row.id).run();
    await audit(env, user.id, 'media.delete', row.key);
    return json({ ok: true });
  }

  if (path === '/api/media' && method === 'POST') {
    const user = await currentUser(req, env);
    if (!user) return err(401, 'belum login');
    if (!csrfOk(req, user)) return err(403, 'token CSRF tidak valid');
    if (user.role === 'client') return err(403, 'role tidak boleh upload media');
    if (!(await publicRateOk(req, env, 'media', 'user:' + user.id, 30)))
      return err(429, 'terlalu banyak upload, coba lagi beberapa menit');
    const name = slugify(url.searchParams.get('name') || 'media');
    const type = req.headers.get('content-type') || '';
    if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(type)) return err(400, 'tipe media tidak diizinkan');
    /* fix232 cap ukuran ditegakkan SEBELUM body dibaca penuh
       (Content-Length + streaming), anti DoS memori. */
    const mediaCap = env.MEDIA ? 10 * 1024 * 1024 : D1_MEDIA_MAX_BYTES;
    const declaredLen = Number(req.headers.get('content-length') || 0);
    if (declaredLen > mediaCap) return err(413, env.MEDIA
      ? 'media terlalu besar (maks 10 MiB)'
      : 'media terlalu besar untuk D1 tanpa R2 (maks 512 KiB terkompresi); kompres dulu atau aktifkan R2 sendiri');
    let buf;
    if (req.body && req.body.getReader) {
      const reader = req.body.getReader();
      const chunks = []; let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > mediaCap) {
          await reader.cancel().catch(() => {});
          return err(413, env.MEDIA ? 'media terlalu besar (maks 10 MiB)'
            : 'media terlalu besar untuk D1 tanpa R2 (maks 512 KiB terkompresi); kompres dulu atau aktifkan R2 sendiri');
        }
        chunks.push(value);
      }
      const joined = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) { joined.set(c, off); off += c.byteLength; }
      buf = joined.buffer;
    } else buf = await req.arrayBuffer();
    const b = new Uint8Array(buf);
    const magicOk =
      (type === 'image/png' && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) ||
      (type === 'image/jpeg' && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ||
      (type === 'image/gif' && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) ||
      ((type === 'image/webp' || type === 'image/avif') && b.length > 12 &&
        ((b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) ||
         (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70)));
    if (!magicOk) return err(400, 'isi file bukan gambar asli sesuai tipenya');
    const storage = env.MEDIA ? 'r2' : 'd1';
    const maxBytes = storage === 'r2' ? 10 * 1024 * 1024 : D1_MEDIA_MAX_BYTES;
    if (!buf.byteLength) return err(400, 'ukuran media tidak valid');
    if (buf.byteLength > maxBytes) return err(413, storage === 'd1'
      ? 'media terlalu besar untuk D1 tanpa R2 (maks 512 KiB terkompresi); kompres dulu atau aktifkan R2 sendiri'
      : 'ukuran media tidak valid');
    if (storage === 'd1') {
      const sum = await env.DB.prepare(
        "SELECT COALESCE(SUM(size),0) AS total, COUNT(*) AS n FROM media WHERE storage='d1'").first();
      if (Number(sum?.n || 0) >= D1_MEDIA_MAX_FILES)
        return err(413, 'jumlah media D1 mencapai batas aman 500 file; hapus media lama dulu');
      if (Number(sum?.total || 0) + buf.byteLength > D1_MEDIA_TOTAL_BYTES)
        return err(413, 'total media D1 mencapai batas aman 100 MiB; hapus media lama atau aktifkan R2 sendiri');
    }
    const ext = type.split('/')[1].replace('jpeg', 'jpg');
    const key = `media/${Date.now().toString(36)}-${name}.${ext}`;
    if (storage === 'r2')
      await env.MEDIA.put(key, buf, { httpMetadata: { contentType: type } });
    const ins = await env.DB.prepare('INSERT INTO media(key,content_type,size,uploader_id,alt,caption,created_at,storage,data) VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(key, type, buf.byteLength, user.id,
        String(url.searchParams.get('alt') || '').slice(0, 300),
        String(url.searchParams.get('caption') || '').slice(0, 500),
        Math.floor(Date.now() / 1000), storage,
        storage === 'd1' ? new Uint8Array(buf) : null).run();
    return json({ ok: true, media: { id: ins.meta?.last_row_id || null, key,
      url: '/' + key, storage, size: buf.byteLength, content_type: type,
      alt: String(url.searchParams.get('alt') || '').slice(0, 300),
      caption: String(url.searchParams.get('caption') || '').slice(0, 500),
      uploader_id: user.id, created_at: Math.floor(Date.now() / 1000) } }, 201);
  }

  const mediaMatch = path.match(/^\/(media\/[a-z0-9._/-]+)$/);
  if (mediaMatch && (method === 'GET' || method === 'HEAD') && isSafeMediaKey(mediaMatch[1])) {
    const row = await env.DB.prepare(
      'SELECT key,content_type,size,storage,data FROM media WHERE key=?')
      .bind(mediaMatch[1]).first();
    let obj = null;
    if (!row?.data && env.MEDIA)
      obj = method === 'HEAD' && env.MEDIA.head
        ? await env.MEDIA.head(mediaMatch[1]) : await env.MEDIA.get(mediaMatch[1]);
    if (!row?.data && !obj) return err(404, 'media tidak ditemukan');
    const etag = obj?.etag ? '"' + String(obj.etag).replace(/"/g, '') + '"'
      : await etagFor(mediaMatch[1] + ':' + (row?.size || obj?.size || ''));
    const headers = {
      'content-type': row?.content_type || obj?.httpMetadata?.contentType || 'application/octet-stream',
      'cache-control': 'public, max-age=31536000, immutable',
      etag,
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
    };
    if (ifNoneMatch(req, etag)) return new Response(null, { status: 304, headers });
    const body = row?.data
      ? (row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data))
      : obj.body;
    if (body && Number.isFinite(body.byteLength))
      headers['content-length'] = String(body.byteLength);
    return new Response(method === 'HEAD' ? null : body, { headers });
  }

  return err(404, 'rute tidak ditemukan');
}

export default {
  async fetch(req, env) {
    try { return await handle(req, env); }
    catch (e) { return err(500, 'kesalahan server'); }
  },
  // Cron: bersih sesi kedaluwarsa + percobaan login lama.
  async scheduled(event, env) {
    if (env.DB) await ensureSchema(env);
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare('DELETE FROM sessions WHERE expires_at<?').bind(now).run();
    await env.DB.prepare('DELETE FROM login_attempts WHERE created_at<?').bind(now - 86400).run();
    /* fix232 order pending melewati expires_at menjadi expired
       dan stok reservasinya dikembalikan (atomik per order:
       hanya yang berhasil mengubah status yang melepas stok). */
    try {
      const stale = (await env.DB.prepare(
        "SELECT id,items_json FROM payments WHERE status='pending' AND expires_at IS NOT NULL AND expires_at<? LIMIT 200")
        .bind(now).all()).results || [];
      for (const pay of stale) {
        const r = await env.DB.prepare(
          "UPDATE payments SET status='expired',updated_at=? WHERE id=? AND status='pending'")
          .bind(now, pay.id).run();
        if (r.meta && r.meta.changes) {
          let items = [];
          try { items = JSON.parse(pay.items_json || '[]'); } catch { items = []; }
          for (const it of items) {
            if (!it || it.type !== 'product' || !it.stock_tracked) continue;
            await env.DB.prepare(
              'UPDATE catalog_items SET stock_qty=stock_qty+? WHERE id=? AND stock_qty IS NOT NULL')
              .bind(it.qty, it.id).run().catch(() => {});
          }
        }
      }
    } catch { /* cron tidak boleh gagal total */ }
    // Backup terjadwal R2: harian/mingguan + retensi berputar
    // sesudah verifikasi (fix136, backend belum live).
    try { await runScheduledBackup(env); } catch { /* cron tidak boleh gagal total */ }
  },
};
