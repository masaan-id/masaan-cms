/* CMS — renderer halaman depan bersama (beranda + artikel/halaman publik).
   Satu sumber: tema aktif, Custom per section, dan plugin diterapkan sama
   di beranda maupun slug artikel, jadi header/footer/plugin tidak beda. */
const CMS_BASE=(()=>{try{const s=document.currentScript&&document.currentScript.src;if(s)return new URL(s).pathname.replace(/assets\/cms-front\.js$/,'')}catch(e){}return '/'})();
/* Service worker file publik dinamis (/sitemap.xml /feed.xml /robots.txt)
   dari IndexedDB yang ditulis dashboard — hanya browser ini. */
try{if('serviceWorker' in navigator)navigator.serviceWorker.register(CMS_BASE+'sw.js',{scope:CMS_BASE}).catch(()=>{})}catch(e){}
window.__cmsVisualPreview=(()=>{try{return new URLSearchParams(location.search).get('cms-visual')==='1'}catch(e){return false}})();
function readDb(){try{
 /* fix201 draft Visual Editor hanya di tab pratinjau (sessionStorage),
    tidak pernah menimpa data publik/localStorage pemilik. */
 if(window.__cmsVisualPreview){const raw=sessionStorage.getItem('cmsVisualDraftV1');
  if(raw){const d=JSON.parse(raw);if(d&&typeof d==='object')return d}}
 if(window.__cmsPublicDb)return window.__cmsPublicDb;return window.CmsStore?CmsStore.load():JSON.parse(localStorage.getItem('cmsMasaanV4')||'null')}catch(e){return null}}
function backendPublic(){return !!(window.CmsStore&&CmsStore.backendAvailable&&window.__cmsPublicDb)}
function readDbRaw(){try{return window.CmsStore?CmsStore.loadRaw():localStorage.getItem('cmsMasaanV4')}catch(e){return null}}
/* Tulis data pengunjung (komentar/pesan/views/404) lewat adapter;
   data versi lebih baru dari CMS ini tidak ditimpa halaman depan lama. */
function writeDb(db){if(window.__cmsVisualPreview)return true; /* draft pratinjau tidak ditulis */
 if(window.__cmsPublicDb&&db===window.__cmsPublicDb)return true; /* state server publik tidak ditulis ke localStorage pemilik */
 if(Number(db&&db.schemaVersion)>((window.CmsStore&&CmsStore.schemaVersion)||1))return false;
 try{if(window.CmsStore)CmsStore.save(db);else localStorage.setItem('cmsMasaanV4',JSON.stringify(db));return true}catch(e){return false}}
/* Instalasi fresh sebelum admin pertama dibuka: plugin inti yang aktif
   bawaan (SEO Pro, Kecepatan, Anti Spam) tetap jalan di halaman depan,
   jadi canonical/OG/schema tidak kosong hanya karena db belum dibuat. */
const DEFAULT_PLUGINS=[['SEO Pro','',1,'seo-pro'],['Kecepatan','',1,'kecepatan'],['Anti Spam & Keamanan','',1,'anti-spam']];
function articleAuthorFallback(db,x){const v=String((x&&(x.author||x.penulis||x.by||x.writer))||'').trim();if(v)return v.slice(0,80);const a=(db&&db.admin)||{};return String(a.name||a.username||((db&&db.settings)||{}).siteName||'Tim Redaksi').trim().slice(0,80)||'Tim Redaksi'}
function dbOrDefault(){const db=readDb();if(db&&typeof db==='object'&&!Array.isArray(db)){if(!db.settings||typeof db.settings!=='object')db.settings={};if(!Array.isArray(db.plugins))db.plugins=DEFAULT_PLUGINS;const now=Date.now();(Array.isArray(db.articles)?db.articles:[]).forEach(x=>{if(x&&x.s==='Terjadwal'&&x.schedRaw&&new Date(x.schedRaw).getTime()<=now)x.s='Terbit';if(x&&typeof x==='object')x.author=articleAuthorFallback(db,x)});ensureDemoCatalog(db);ensureDemoFaq(db);return db}return{settings:{},plugins:DEFAULT_PLUGINS}}

/* Katalog demo per niche: Impor Demo menanam produk/layanan demo yang
   sama dengan yang dijual di template (pomade/menu/layanan), bisa
   diedit/dihapus di menu Katalog. Template kosong tidak menanam.
   Migrasi demo lama: katalog kosong + belum pernah diedit pemilik
   (settings.catalogTouched) ditanam sekali. */
const DEMO_CATALOG={
 barbershop:[
  ['Matte Pomade','Styling Rambut',45000,'/pcs','Hold kuat, hasil matte natural tanpa kilau. Cocok untuk fade dan undercut. Isi 100 gram, water-based mudah dibilas. Cara pakai: colek seujung jari, gosok di telapak, ratakan pada rambut kering. Stok ready di barbershop, bisa diambil langsung atau dikirim — ongkir area utama Rp10.000 per pesanan, luar area utama Rp20.000 per pesanan via ekspedisi reguler (estimasi tiba 2–4 hari kerja), ambil di tempat Rp0.','barbershop-produk-matte-pomade-label.jpg',1],
  ['Oil Based Pomade','Styling Rambut',55000,'/pcs','Kilau basah klasik untuk pompadour dan slick back. Isi 100 gram, hold medium-kuat dan tahan seharian. Cara pakai: ratakan tipis pada rambut setengah kering, sisir ke belakang. Stok ready, ambil di tempat atau kirim — ongkir area utama Rp10.000 per pesanan, luar area utama Rp20.000 per pesanan via ekspedisi reguler (estimasi tiba 2–4 hari kerja), ambil di tempat Rp0.','barbershop-produk-oil-pomade-label.jpg',0],
  ['Hair Powder','Styling Rambut',40000,'/pcs','Volume instan tanpa lengket, untuk rambut tipis dan lepek. Isi 20 gram, hasil matte natural. Cara pakai: taburkan sedikit di akar rambut kering lalu acak dengan jari. Stok ready, ambil di tempat atau kirim — ongkir area utama Rp10.000 per pesanan, luar area utama Rp20.000 per pesanan via ekspedisi reguler (estimasi tiba 2–4 hari kerja), ambil di tempat Rp0.','barbershop-produk-hair-powder-label.jpg',0],
  ['Potong Fade','Potong Rambut',35000,'/orang','Gradasi rapi di sisi, atas tetap tebal. Bersih dan modern.','barbershop-gaya-fade.jpg',0],
  ['Potong Undercut','Potong Rambut',35000,'/orang','Sisi tipis kontras dengan atas yang panjang, fleksibel ditata.','barbershop-gaya-undercut.jpg',0],
  ['Potong Pompadour','Potong Rambut',40000,'/orang','Volume di atas dengan sentuhan klasik elegan, cocok untuk acara spesial.','barbershop-gaya-pompadour.jpg',0],
  ['Potong Buzz Cut','Potong Rambut',25000,'/orang','Pendek praktis dengan perawatan mudah, tetap terlihat maskulin dan segar.','barbershop-gaya-buzz-cut.jpg',0],
  ['Paket Rapi','Bundel Perawatan',45000,'/paket','Potong rambut semua gaya, hair wash premium, styling pomade.','barbershop-potongan-presisi-demo-barbershop.jpg',0],
  ['Paket Gentleman','Bundel Perawatan',75000,'/paket','Potong rambut, hair wash, cukur jenggot, hot towel, styling pomade, pijat ringan, konsultasi gaya & perawatan di rumah.','barbershop-cukur-jenggot-dan-hot-towel.jpg',0],
  ['Paket Premium','Bundel Perawatan',120000,'/paket','Potong rambut, hair wash, cukur jenggot, hot towel, styling pomade, pijat ringan, konsultasi gaya & perawatan di rumah, coloring rambut, pijat kepala relaksasi.','barbershop-detail-cukur-rapi.jpg',0],
  ['Potong Rambut','Potong Rambut',35000,'/orang','Potong rambut semua gaya, konsultasi bentuk wajah, bilas dan styling.','barbershop-potongan-presisi-demo-barbershop.jpg',0],
  ['Cukur Jenggot','Perawatan Jenggot',25000,'/orang','Cukur jenggot dengan pisau dan oil, garis rapi dan kulit tetap nyaman.','barbershop-cukur-jenggot-dan-hot-towel.jpg',0],
  ['Hot Towel Shave','Cukur Hot Towel',45000,'/orang','Cukur dengan handuk panas dan pijat ringan, hasil halus dan rileks.','barbershop-cukur-jenggot-dan-hot-towel.jpg',0],
  ['Hair Wash','Perawatan Rambut',15000,'/orang','Keramas premium dan pijat kepala ringan sebelum atau sesudah potong.','barbershop-suasana-interior-barbershop.jpg',0],
  ['Coloring','Perawatan Rambut',85000,'/orang','Cat rambut penuh dengan warna merata, termasuk bilas dan styling.','barbershop-gaya-pompadour.jpg',0],
  ['Potong Anak','Potong Rambut',25000,'/orang','Potong rambut anak usia 5–12 tahun, sabar dan rapi.','barbershop-gaya-buzz-cut.jpg',0]],
 kuliner:[
  ['Nasi Ayam Geprek','Menu Unggulan',18000,'/porsi','Ayam crispy digeprek sambal bawang, nasi hangat, lalapan segar, kerupuk.','kuliner-nasi-ayam-geprek.jpg',1],
  ['Mie Ayam Bakso','Menu Unggulan',15000,'/porsi','Mie kenyal ayam cincang gurih, bakso sapi, kuah kaldu hangat.','kuliner-mie-ayam-bakso.jpg',0],
  ['Nasi Rendang Sapi','Menu Unggulan',28000,'/porsi','Rendang empuk bumbu rempah, nasi dan sambal.','kuliner-produk-nasi-rendang.jpg',0],
  ['Sate Ayam Madura','Menu Unggulan',22000,'/porsi','Sate ayam bakar arang, bumbu kacang kental, lontong.','kuliner-sate-ayam.jpg',0],
  ['Paket Rumahan','Reservasi & Bundel',20000,'/orang','1 nasi + 1 lauk pilihan, sayur dan sambal, 1 minuman.','kuliner-galeri-hidangan-utama.jpg',0],
  ['Paket Keluarga','Reservasi & Bundel',85000,'/paket','Untuk 4–5 orang: aneka lauk rumahan, nasi, minuman untuk semua.','kuliner-produk-paket-keluarga.jpg',0],
  ['Nasi Telur Balado','Menu Unggulan',14000,'/porsi','Nasi hangat, telur balado pedas manis, sambal dan kerupuk.','kuliner-aneka-lauk.jpg',0],
  ['Nasi Ayam Bakar','Menu Unggulan',20000,'/porsi','Ayam bakar bumbu rempah, nasi hangat, sambal dan lalapan.','kuliner-hidangan-kuliner-rumahan.jpg',0],
  ['Mie Goreng Spesial','Menu Unggulan',16000,'/porsi','Mie goreng spesial dengan telur, sayur segar, dan bumbu gurih.','kuliner-galeri-mie.jpg',0],
  ['Bakso Sapi Komplit','Menu Unggulan',17000,'/porsi','Bakso sapi komplit dengan kuah kaldu hangat dan tetelan.','kuliner-kategori-sate-bakso.jpg',0],
  ['Es Teh Manis','Minuman & Tambahan',5000,'/gelas','Es teh manis segar pendamping hidangan.','kuliner-kategori-minuman.jpg',0],
  ['Es Jeruk Peras','Minuman & Tambahan',6000,'/gelas','Jeruk peras segar dengan es, manisnya pas.','kuliner-kategori-minuman.jpg',0],
  ['Es Kelapa Muda','Minuman & Tambahan',8000,'/gelas','Kelapa muda segar dengan air kelapa asli.','kuliner-kategori-minuman.jpg',0],
  ['Kerupuk / Sambal Extra','Minuman & Tambahan',3000,'/porsi','Tambahan kerupuk renyah atau sambal extra sesuai selera.','kuliner-aneka-lauk.jpg',0]],
 bengkel:[
  ['Servis Oli & Filter','Perawatan Kendaraan',75000,'/servis','Ganti oli mesin, cek filter oli, periksa level oli mobil.','bengkel-produk-servis-oli.jpg',1],
  ['Ban, Rem & Kaki-Kaki','Perawatan Kendaraan',50000,'/servis','Ban mobil, kampas rem, spooring-balancing, cek kaki-kaki.','bengkel-produk-ban-rem.jpg',0],
  ['Tune-Up Mesin','Perawatan Kendaraan',150000,'/servis','Tune-up injeksi, filter udara, busi dan throttle.','bengkel-produk-tune-up.jpg',0],
  ['Kelistrikan & Aki','Perawatan Kendaraan',75000,'/servis','Cek aki, alternator, lampu, dan pengapian sampai beres.','bengkel-produk-kelistrikan-aki.jpg',0],
  ['Paket Ringan','Bundel Servis',75000,'/servis','Ganti oli mesin, cek filter dan busi, cek tekanan angin ban, cek air radiator.','bengkel-produk-servis-oli.jpg',0],
  ['Paket Lengkap','Bundel Servis',250000,'/paket','Servis ringan, tune-up, rem dan kaki-kaki, cuci mobil gratis.','bengkel-produk-paket-lengkap.jpg',0],
  ['Paket Tune-Up','Bundel Servis',150000,'/servis','Tune-up injeksi mobil, bersihkan filter udara, cek kelistrikan dasar, garansi 7 hari.','bengkel-produk-tune-up.jpg',0]],
 salon:[["Potong, Hair Spa & Blow", "Perawatan Rambut", 85000, "/orang", "Potong sesuai bentuk wajah, masker nutrisi, pijat kepala, dan styling akhir. Durasi 60–90 menit.", "salon-rambut.jpg", 1], ["Facial Glow + Manicure", "Wajah & Kuku", 150000, "/orang", "Pembersihan lembut, eksfoliasi, masker, pijat wajah, perawatan kuku dan kutikula. Durasi 90–120 menit.", "salon-wajah-kuku.jpg", 0], ["Makeup & Sanggul Pengantin", "Pengantin", 750000, "/paket", "Makeup tahan lama, sanggul modern/tradisional, touch-up kit, dan trial makeup.", "salon-pengantin.jpg", 0], ["Glow Basic", "Paket Perawatan", 125000, "/paket", "Facial basic, pijat wajah, masker, dan finishing moisturizer. Durasi ±75 menit.", "salon-wajah-kuku.jpg", 0], ["Cantik Lengkap", "Paket Perawatan", 295000, "/paket", "Hair spa, facial glow, manicure, pedicure, dan blow styling. Durasi ±3 jam, hemat Rp70.000.", "salon-interior.jpg", 1], ["Pengantin Anggun", "Paket Pengantin", 1250000, "/paket", "Trial makeup, makeup hari H, sanggul, hijab styling, dan touch-up kit.", "salon-pengantin.jpg", 0], ["Hair Mask Argan", "Produk Perawatan", 89000, "/pcs", "Masker rambut kering dan rusak untuk perawatan di rumah.", "salon-rambut.jpg", 0], ["Serum Wajah Glow", "Produk Perawatan", 129000, "/pcs", "Serum ringan untuk kulit kusam, dipakai pagi dan malam.", "salon-wajah-kuku.jpg", 0], ["Nail Care Set", "Produk Perawatan", 59000, "/pcs", "Perawatan kuku dan kutikula untuk di rumah.", "salon-wajah-kuku.jpg", 0], ["Bridal Touch-Up Kit", "Produk Pengantin", 99000, "/pcs", "Kit kecil untuk touch-up makeup di hari istimewa.", "salon-pengantin.jpg", 0]]};
const DEMO_SPECS={
 'Matte Pomade':{specIngredients:'Komposisi utama: air (aqua), wax pengemulsi, PVP, propylene glycol, pengawet, dan parfum — daftar INCI lengkap tercetak di label jar, cek sebelum pakai bila kulit sensitif',specExpiry:'Tanggal kedaluwarsa tercetak di jar; gunakan maks 12 bulan sesudah dibuka, simpan tertutup jauh dari panas dan sinar matahari langsung',specWeight:'100 gram',specSize:'Jar Ø 7 cm × tinggi 3,5 cm',specContents:'1 jar pomade water-based 100 gram; segel jar; panduan singkat cara pakai di label',specHold:'Hold kuat',specShine:'Matte — tanpa kilau',specUsage:'Takaran: colek sebesar koin kecil (±1–2 gram) untuk rambut pendek, tambah sedikit bila rambut lebih tebal. Urutan: gosok di kedua telapak sampai rata dan tidak menggumpal. Ratakan dari belakang ke depan pada rambut kering, lalu bentuk dengan jari atau sisir. Tambah takaran sedikit demi sedikit bila hold kurang, jangan langsung banyak. Peringatan: hindari kontak mata dan kulit luka; hentikan bila iritasi; mudah dibilas air dan sampo.'},
 'Oil Based Pomade':{specIngredients:'Komposisi utama: petrolatum, beeswax (lilin lebah), mineral oil, lanolin, dan parfum — daftar INCI lengkap tercetak di label jar, cek sebelum pakai bila kulit sensitif',specExpiry:'Tanggal kedaluwarsa tercetak di jar; gunakan maks 12 bulan sesudah dibuka, simpan tertutup jauh dari panas agar tidak meleleh',specWeight:'100 gram',specSize:'Jar Ø 7 cm × tinggi 3,5 cm',specContents:'1 jar pomade oil-based 100 gram; segel jar; panduan singkat cara pakai di label',specHold:'Hold medium-kuat',specShine:'Kilau basah klasik',specUsage:'Takaran: mulai sebesar koin kecil (±1–2 gram), oil-based lebih berat jadi jangan berlebihan. Urutan: gosok di telapak sampai lembut, ratakan tipis pada rambut setengah kering dari belakang ke depan. Sisir ke belakang untuk pompadour atau slick back, rapikan tepi dengan sisa di jari. Peringatan: bisa terasa lengket dan sulit dibilas, pakai sampo 2 kali; hindari mata dan kulit luka; hentikan bila iritasi.'},
 'Hair Powder':{specIngredients:'Komposisi utama: silica, air (aqua), sodium benzoate, dan parfum ringan — daftar INCI lengkap tercetak di label botol',specExpiry:'Tanggal kedaluwarsa tercetak di botol; gunakan maks 12 bulan sesudah dibuka, simpan kering dan tertutup rapat',specWeight:'20 gram',specSize:'Botol tabur Ø 4 cm × tinggi 9 cm',specContents:'1 botol hair powder 20 gram; tutup tabur; panduan singkat cara pakai di label',specHold:'Hold ringan, volume instan',specShine:'Matte natural',specUsage:'Takaran: taburkan 2–3 kali ketukan ringan (±0,5 gram) di akar rambut kering. Urutan: bagi rambut beberapa bagian, taburkan dekat akar, diamkan 10 detik. Acak dan angkat dengan jari dari akar ke atas sampai volume terbentuk. Tambah sedikit bila perlu, jangan menumpuk di satu titik agar tidak putih. Peringatan: jangan hirup debunya; hindari mata; hentikan bila kulit kepala gatal atau iritasi.'},
 'Potong Fade':{specContents:'Konsultasi gaya dan bentuk wajah; potong fade bertahap; rapikan garis leher dan tepi telinga; bilas; styling akhir',specUsage:'Urutan: booking dan datang sesuai jadwal, tunjukkan contoh gaya bila ada. Konsultasi dulu tinggi fade dan panjang atas sebelum mesin jalan. Proses potong, cek gradasi dua sisi, bilas, lalu styling. Peringatan: sampaikan bila kulit kepala sensitif, ada luka, atau alergi produk styling.'},
 'Potong Undercut':{specContents:'Konsultasi gaya dan bentuk wajah; potong undercut; rapikan garis sambungan dan tepi; bilas; styling akhir',specUsage:'Urutan: booking dan datang sesuai jadwal, tunjukkan contoh gaya bila ada. Konsultasi dulu kontras sisi dan panjang atas sebelum potong. Proses potong, cek garis sambungan, bilas, lalu styling. Peringatan: sampaikan bila kulit kepala sensitif, ada luka, atau alergi produk styling.'},
 'Paket Rapi':{specContents:'Potong rambut semua gaya; hair wash premium; styling pomade',specUsage:'Urutan: booking dulu via WhatsApp agar kursi dan barber siap. Datang 5 menit sebelum jadwal, konsultasi gaya, potong, hair wash sesudah potong, terakhir styling pomade sebagai finishing. Peringatan: sampaikan bila kulit kepala sensitif atau alergi produk styling.'},
 'Paket Premium':{specContents:'Potong rambut; hair wash; cukur jenggot; hot towel; styling pomade; pijat ringan (termasuk paket); konsultasi gaya & perawatan di rumah (termasuk paket); coloring rambut; pijat kepala relaksasi',specUsage:'Urutan: booking dulu via WhatsApp karena durasinya paling lama, mulai terakhir lebih awal. Datang 5 menit sebelum jadwal, konsultasi gaya dan warna, coloring dikerjakan dan menunggu meresap sambil pijat kepala, lalu rangkaian Paket Gentleman: potong, hair wash, hot towel dan cukur jenggot, terakhir styling. Peringatan: sampaikan riwayat cat/bleaching, kulit sensitif, mudah iritasi pisau cukur, atau alergi produk sebelum mulai.'},
 'Paket Gentleman':{specContents:'Potong rambut semua gaya; hair wash premium; cukur jenggot hot towel; pijat ringan; styling pomade; konsultasi perawatan di rumah',specUsage:'Urutan: booking dulu via WhatsApp agar kursi dan barber siap. Datang 5 menit sebelum jadwal, konsultasi gaya, potong, hair wash, hot towel dan cukur jenggot, terakhir styling. Peringatan: sampaikan bila kulit sensitif, mudah iritasi pisau cukur, atau alergi produk.'},
 'Nasi Ayam Geprek':{specIngredients:'Bahan: nasi, ayam, tepung terigu (gluten), telur, cabai rawit, bawang putih, garam, minyak goreng, lalapan segar, kerupuk',specExpiry:'Dimasak segar per pesanan; konsumsi maks 4 jam di suhu ruang, atau simpan di kulkas maks 1 hari lalu panaskan sampai benar-benar panas',specWeight:'±350 gram per porsi',specContents:'1 porsi nasi hangat; ayam crispy geprek; sambal bawang sesuai level; lalapan segar; kerupuk; sendok dan tisu',specUsage:'Takaran pedas: tulis level 0–5 di catatan pesanan, level 3 ke atas sangat pedas. Urutan: pesan, sebutkan level dan mau sambal dipisah atau langsung digeprek. Sajikan segera selagi ayam renyah. Peringatan: mengandung cabai, bawang, dan gluten tepung crispy; sampaikan alergi sebelum pesan.'},
 'Mie Ayam Bakso':{specIngredients:'Bahan: mie terigu (gluten), telur, ayam cincang, bakso sapi, kaldu ayam, daun bawang, kecap, sambal terpisah',specExpiry:'Dimasak segar per pesanan; konsumsi maks 4 jam di suhu ruang, kuah dan mie dipisah bila disimpan di kulkas maks 1 hari',specWeight:'±400 gram per porsi',specContents:'1 porsi mie kenyal; ayam cincang gurih; bakso sapi; kuah kaldu hangat; pangsit dan daun bawang; sambal terpisah',specUsage:'Takaran: sambal dan kecap ditambah sedikit demi sedikit sesuai selera. Urutan: tuang kuah, aduk mie dan ayam, cicipi dulu sebelum tambah sambal. Sajikan selagi hangat. Peringatan: kuah panas; mengandung gluten dan telur; sampaikan alergi sebelum pesan.'},
 'Paket Keluarga':{specIngredients:'Bahan: nasi, aneka lauk rumahan hari ini, sayur, sambal, minuman, kerupuk — lauk tertentu bisa mengandung telur, kacang, atau gluten, tanyakan sebelum pesan bila alergi',specExpiry:'Dimasak segar per pesanan; konsumsi maks 4 jam di suhu ruang, sisa lauk simpan di kulkas maks 1 hari dan panaskan kembali',specContents:'Nasi untuk 4–5 orang; aneka lauk rumahan pilihan hari ini; sayur; sambal; minuman untuk semua; kerupuk',specUsage:'Takaran: untuk 4–5 orang, tambah lauk atau nasi bila rombongan lebih besar. Urutan: pesan 1–2 jam sebelumnya, sebutkan jumlah orang, level pedas, dan lauk yang dihindari. Konfirmasi jam ambil atau antar. Peringatan: menu lauk mengikuti masakan hari ini; sampaikan alergi dan pantangan sebelum pesan.'},
 'Paket Rumahan':{specIngredients:'Bahan: nasi, lauk pilihan hari ini, sayur, sambal, minuman, kerupuk — tanyakan bahan lauk hari ini sebelum pesan bila alergi',specExpiry:'Dimasak segar per pesanan; konsumsi maks 4 jam di suhu ruang, atau simpan di kulkas maks 1 hari lalu panaskan',specContents:'1 nasi hangat; 1 lauk pilihan; sayur hari ini; sambal; 1 minuman; kerupuk',specUsage:'Takaran: 1 paket untuk 1 orang. Urutan: pilih lauk, sebutkan level pedas dan minuman, lalu konfirmasi ambil atau antar. Peringatan: lauk mengikuti menu hari ini; sampaikan alergi sebelum pesan.'},
 'Servis Oli & Filter':{specWeight:'Oli mesin ±3–5 liter sesuai tipe mobil',specIngredients:'Material: oli mesin sesuai spesifikasi pabrikan mobil Anda dan filter oli baru bila diganti; merek/tipe oli dikonfirmasi admin sebelum pengerjaan',specExpiry:'Tidak ada kedaluwarsa produk — layanan dikerjakan di tempat; ganti oli berikutnya umumnya 5.000–10.000 km atau maks 6 bulan sesuai buku manual mobil',specContents:'Ganti oli mesin sesuai spesifikasi mobil; cek atau ganti filter oli; periksa level dan kebocoran oli; cek air radiator dan tekanan ban; catatan hasil pemeriksaan',specUsage:'Urutan: booking dan bawa mobil sesuai jadwal, sebutkan tipe mobil dan riwayat oli terakhir. Mekanik cek level oli dan kebocoran, kuras oli lama, ganti filter bila perlu, isi oli baru sesuai takaran pabrikan, lalu cek ulang levelnya. Catat kilometer, jenis oli, dan tanggal servis berikutnya untuk pengingat Anda. Peringatan: mesin dan oli bekas panas; jangan buka tutup radiator saat mesin panas; estimasi selesai diinfokan admin.'},
 'Tune-Up Mesin':{specWeight:'Tanpa berat produk — layanan di tempat',specIngredients:'Material: cairan pembersih throttle dan busi/filter udara baru hanya bila perlu diganti dan sudah Anda setujui biayanya',specExpiry:'Tidak ada kedaluwarsa produk — layanan dikerjakan di tempat; tune-up berikutnya mengikuti jadwal servis berkala buku manual mobil',specContents:'Tune-up injeksi; bersihkan atau cek filter udara; cek busi; bersihkan throttle; cek kelistrikan dasar; catatan hasil pemeriksaan',specUsage:'Urutan: booking, sebutkan keluhan dan tipe mobil. Mekanik scan dan cek pengapian, filter udara, busi, dan throttle satu per satu, lalu uji jalan singkat. Peringatan: sampaikan riwayat mogok atau lampu indikator menyala; komponen yang perlu ganti dikonfirmasi dulu sebelum dipasang.'},
 'Paket Ringan':{specWeight:'Oli mesin ±3–5 liter sesuai tipe mobil',specIngredients:'Material: oli mesin sesuai spesifikasi pabrikan; filter/busi baru hanya bila perlu diganti dan sudah Anda setujui',specExpiry:'Tidak ada kedaluwarsa produk — layanan dikerjakan di tempat; servis berikutnya umumnya 5.000–10.000 km atau maks 6 bulan',specContents:'Ganti oli mesin; cek filter dan busi; cek tekanan angin ban; cek air radiator; catatan hasil pemeriksaan',specUsage:'Urutan: booking dan bawa mobil sesuai jadwal. Mekanik ganti oli sesuai takaran pabrikan, cek filter, busi, ban, dan radiator, lalu laporkan temuan. Peringatan: mesin panas sesudah jalan; temuan di luar paket dikonfirmasi dulu sebelum dikerjakan.'},
 'Paket Lengkap':{specWeight:'Oli mesin ±3–5 liter sesuai tipe mobil',specIngredients:'Material: oli dan komponen servis sesuai kebutuhan mobil; komponen pengganti hanya dipasang sesudah Anda setujui jenis dan biayanya',specExpiry:'Tidak ada kedaluwarsa produk — layanan dikerjakan di tempat; jadwal servis berikutnya dicatat di nota hasil pemeriksaan',specContents:'Servis ringan; tune-up injeksi; cek rem dan kaki-kaki; cek kelistrikan dasar; cuci mobil; catatan hasil pemeriksaan menyeluruh',specUsage:'Urutan: booking dulu via WhatsApp, siapkan STNK untuk data kendaraan, sebutkan semua keluhan. Mekanik periksa mesin, rem, kaki-kaki, dan kelistrikan, kerjakan servis dan tune-up, uji jalan, terakhir cuci mobil. Peringatan: komponen yang perlu ganti dan biaya tambahan dikonfirmasi dulu; jangan tinggalkan barang berharga di mobil.'},
 'Nasi Rendang Sapi':{specWeight:'±380 gram per porsi',specContents:'1 porsi nasi hangat; rendang sapi empuk; sambal; lalapan; kerupuk',specIngredients:'Bahan: nasi, daging sapi, santan kelapa, cabai, bawang merah, bawang putih, jahe, lengkuas, serai, daun jeruk, garam',specExpiry:'Dimasak segar hari ini; konsumsi maks 4 jam di suhu ruang, atau simpan di kulkas maks 2 hari lalu panaskan sampai mendidih',specUsage:'Urutan: pesan, sebutkan mau kuah rendang banyak atau kering. Sajikan selagi hangat. Peringatan: mengandung santan dan cabai; sampaikan alergi sebelum pesan.'},
 'Sate Ayam Madura':{specWeight:'±300 gram per porsi',specContents:'10 tusuk sate ayam bakar arang; bumbu kacang kental; lontong; acar; kerupuk',specIngredients:'Bahan: ayam, kacang tanah, kecap manis, bawang merah, cabai, lontong beras, acar mentimun',specExpiry:'Dibakar segar per pesanan; konsumsi maks 4 jam di suhu ruang, bumbu kacang simpan di kulkas maks 1 hari',specUsage:'Urutan: pesan, sebutkan level pedas bumbu. Sajikan selagi hangat. Peringatan: mengandung kacang tanah — sampaikan alergi kacang sebelum pesan.'},
 'Nasi Telur Balado':{specWeight:'±330 gram per porsi',specContents:'1 porsi nasi hangat; telur balado; sambal; lalapan; kerupuk',specIngredients:'Bahan: nasi, telur ayam, cabai merah, tomat, bawang merah, bawang putih, garam, gula, minyak goreng',specExpiry:'Dimasak segar hari ini; konsumsi maks 4 jam di suhu ruang, atau simpan di kulkas maks 1 hari lalu panaskan',specUsage:'Urutan: pesan dan sebutkan level pedas. Peringatan: mengandung telur dan cabai; sampaikan alergi sebelum pesan.'},
 'Nasi Ayam Bakar':{specWeight:'±380 gram per porsi',specContents:'1 porsi nasi hangat; ayam bakar bumbu rempah; sambal; lalapan; kerupuk',specIngredients:'Bahan: nasi, ayam, kecap manis, bawang merah, bawang putih, ketumbar, jahe, lengkuas, cabai untuk sambal',specExpiry:'Dibakar segar per pesanan; konsumsi maks 4 jam di suhu ruang, atau simpan di kulkas maks 1 hari lalu panaskan',specUsage:'Urutan: pesan, sebutkan mau sambal terpisah atau langsung. Peringatan: mengandung kecap (kedelai); sampaikan alergi sebelum pesan.'},
 'Mie Goreng Spesial':{specWeight:'±400 gram per porsi',specContents:'1 porsi mie goreng; telur; sayur segar; bumbu gurih; acar; kerupuk',specIngredients:'Bahan: mie terigu (gluten), telur, kol, sawi, bawang merah, bawang putih, kecap manis, garam, minyak goreng',specExpiry:'Dimasak segar per pesanan; konsumsi maks 4 jam di suhu ruang, atau simpan di kulkas maks 1 hari lalu panaskan di wajan',specUsage:'Urutan: pesan, sebutkan level pedas dan mau telur mata sapi atau orak-arik. Peringatan: mengandung gluten dan telur.'},
 'Bakso Sapi Komplit':{specWeight:'±450 gram per porsi',specContents:'Bakso sapi komplit; tetelan; kuah kaldu hangat; mie/bihun; pangsit; sambal terpisah',specIngredients:'Bahan: daging sapi, tepung tapioka, kaldu sapi, bawang putih, merica, garam, mie/bihun, pangsit (gluten)',specExpiry:'Dimasak segar per pesanan; konsumsi maks 4 jam di suhu ruang, kuah dipisah bila disimpan di kulkas maks 1 hari',specUsage:'Urutan: pesan, sebutkan sambal dipisah atau langsung. Peringatan: kuah panas; mengandung gluten pada pangsit/mie.'},
 'Es Teh Manis':{specWeight:'±350 ml per gelas',specContents:'1 gelas es teh manis segar',specIngredients:'Bahan: teh, gula pasir, air, es batu dari air matang',specExpiry:'Dibuat segar per pesanan; konsumsi maks 2 jam, es mencair mengubah rasa',specUsage:'Urutan: pesan, sebutkan manis normal atau kurang manis. Peringatan: mengandung gula; sampaikan bila ingin tanpa gula.'},
 'Es Jeruk Peras':{specWeight:'±350 ml per gelas',specContents:'1 gelas jeruk peras segar dengan es',specIngredients:'Bahan: jeruk peras segar, gula pasir seperlunya, air, es batu dari air matang',specExpiry:'Diperas segar per pesanan; konsumsi maks 2 jam agar vitamin dan rasanya terjaga',specUsage:'Urutan: pesan, sebutkan manis normal atau kurang manis. Peringatan: rasa asam jeruk bisa mengganggu lambung sensitif.'},
 'Es Kelapa Muda':{specWeight:'±400 ml per gelas',specContents:'1 gelas air kelapa muda asli dengan daging kelapa dan es',specIngredients:'Bahan: air kelapa muda, daging kelapa muda, es batu dari air matang, gula hanya bila diminta',specExpiry:'Dibuka segar per pesanan; konsumsi maks 2 jam di suhu ruang',specUsage:'Urutan: pesan, sebutkan pakai gula atau murni tanpa gula. Peringatan: sampaikan bila ada pantangan kalium.'},
 'Kerupuk / Sambal Extra':{specWeight:'±50 gram per porsi',specContents:'1 porsi kerupuk renyah atau sambal extra sesuai pilihan',specIngredients:'Bahan kerupuk: tepung tapioka, garam, minyak goreng. Bahan sambal: cabai, bawang, garam, minyak goreng',specExpiry:'Kerupuk renyah maks 3 hari dalam wadah tertutup kering; sambal extra konsumsi maks 4 jam di suhu ruang',specUsage:'Urutan: sebutkan pilih kerupuk atau sambal extra dan level pedasnya. Peringatan: sambal mengandung cabai.'},
 'Ban, Rem & Kaki-Kaki':{specWeight:'Tanpa berat produk — layanan di tempat',specContents:'Cek ban dan tekanan angin; cek kampas rem; spooring-balancing; cek kaki-kaki; catatan hasil pemeriksaan',specIngredients:'Material: kampas rem/ban baru hanya bila perlu diganti dan sudah Anda setujui merek serta biayanya',specExpiry:'Tidak ada kedaluwarsa produk — layanan dikerjakan di tempat; cek rem dan kaki-kaki berikutnya mengikuti jadwal servis berkala',specUsage:'Urutan: booking, sebutkan keluhan bunyi/getar dan tipe mobil. Mekanik cek ban, rem, dan kaki-kaki, lalu laporkan temuan. Peringatan: komponen yang perlu ganti dikonfirmasi dulu sebelum dipasang.'},
 'Kelistrikan & Aki':{specWeight:'Tanpa berat produk — layanan di tempat',specContents:'Cek aki dan tegangan pengisian; cek alternator; cek lampu; cek pengapian; catatan hasil pemeriksaan',specIngredients:'Material: aki/lampu/busi baru hanya bila perlu diganti dan sudah Anda setujui merek serta biayanya',specExpiry:'Tidak ada kedaluwarsa produk — layanan dikerjakan di tempat; umur aki umumnya 1,5–2 tahun tergantung pemakaian',specUsage:'Urutan: booking, sebutkan gejala susah starter atau lampu redup. Mekanik ukur aki dan pengisian satu per satu. Peringatan: jangan lepas kabel aki sendiri bila mobil memakai ECU sensitif.'},
 'Paket Tune-Up':{specWeight:'Tanpa berat produk — layanan di tempat',specContents:'Tune-up injeksi; bersihkan filter udara; cek kelistrikan dasar; catatan hasil pemeriksaan; garansi servis 7 hari kalender',specIngredients:'Material: cairan pembersih throttle; busi/filter baru hanya bila perlu diganti dan sudah Anda setujui',specExpiry:'Tidak ada kedaluwarsa produk — layanan dikerjakan di tempat; garansi servis berlaku 7 hari kalender sejak servis diterima',specUsage:'Urutan: booking, sebutkan keluhan dan tipe mobil. Mekanik tune-up dan cek kelistrikan dasar, lalu uji jalan singkat. Peringatan: komponen yang perlu ganti dikonfirmasi dulu.'}};

const DEMO_DURATION={'Potong Fade':'30–45 menit','Potong Undercut':'30–45 menit','Potong Pompadour':'40–60 menit','Potong Buzz Cut':'15–25 menit','Paket Rapi':'45–60 menit','Paket Gentleman':'75–90 menit','Paket Premium':'120–150 menit','Potong Rambut':'15–60 menit tergantung gaya','Cukur Jenggot':'20–30 menit','Hot Towel Shave':'30–45 menit','Hair Wash':'15–20 menit','Coloring':'60–90 menit','Potong Anak':'20–30 menit','Servis Oli & Filter':'45–60 menit','Ban, Rem & Kaki-Kaki':'60–120 menit','Tune-Up Mesin':'60–90 menit','Kelistrikan & Aki':'45–90 menit','Paket Ringan':'45–60 menit','Paket Lengkap':'180–240 menit','Paket Tune-Up':'60–90 menit','Potong, Hair Spa & Blow':'60–90 menit','Facial Glow + Manicure':'90–120 menit','Makeup & Sanggul Pengantin':'Trial + hari H','Glow Basic':'±75 menit','Cantik Lengkap':'±3 jam','Pengantin Anggun':'Konsultasi + trial + hari H'};
/* fix134 syarat paket + isi netto demo: masa berlaku, jumlah
   orang/kendaraan, rincian komponen berharga satuan (hemat
   terhitung dari total satuan - harga paket), dan isi netto
   eksplisit terpisah dari berat kirim. Semua bisa diedit di
   menu Katalog; migrasi hanya mengisi yang masih kosong. */
const DEMO_PACKAGE_TERMS={
 'Paket Rapi':{packageValidity:'Batas penukaran maks 30 hari sejak booking dikonfirmasi admin. Semua isi dipakai sekaligus dalam 1 kunjungan pada hari yang dipilih; tidak bisa dipecah ke hari lain atau orang lain.',packagePersons:'1 orang per paket; tidak bisa dipakai bergantian.',packageComponents:'Potong rambut semua gaya — Rp35.000\nHair wash premium — Rp15.000\nStyling pomade — Rp10.000'},
 'Paket Gentleman':{packageValidity:'Batas penukaran maks 30 hari sejak booking dikonfirmasi admin. Semua isi dipakai sekaligus dalam 1 kunjungan pada hari yang dipilih; tidak bisa dipecah ke hari lain atau orang lain.',packagePersons:'1 orang per paket; tidak bisa dipakai bergantian.',packageComponents:'Potong rambut — Rp35.000\nHair wash — Rp15.000\nCukur jenggot — Rp25.000\nHot towel — Rp20.000\nStyling pomade — Rp10.000\nPijat ringan (termasuk paket) — Rp0\nKonsultasi gaya & perawatan di rumah (termasuk paket) — Rp0'},
 'Paket Premium':{packageValidity:'Batas penukaran maks 30 hari sejak booking dikonfirmasi admin. Semua isi dipakai sekaligus dalam 1 kunjungan pada hari yang dipilih; tidak bisa dipecah ke hari lain atau orang lain.',packagePersons:'1 orang per paket; tidak bisa dipakai bergantian.',packageComponents:'Paket Gentleman — Rp75.000\nColoring rambut — Rp85.000\nPijat kepala relaksasi — Rp25.000'},
 'Paket Rumahan':{packageValidity:'Berlaku pada hari pemesanan/reservasi yang dikonfirmasi admin; menu lauk mengikuti masakan hari itu.',packagePersons:'1 orang per paket.',packageComponents:'Nasi + lauk pilihan — Rp15.000\nSayur dan sambal — Rp5.000\nMinuman — Rp5.000'},
 'Paket Keluarga':{packageValidity:'Berlaku pada hari pemesanan/reservasi yang dikonfirmasi admin; pesan 1–2 jam sebelumnya.',packagePersons:'4–5 orang per paket.',packageComponents:'Nasi untuk 4–5 orang — Rp25.000\nAneka lauk rumahan — Rp55.000\nSayur dan sambal — Rp10.000\nMinuman untuk semua — Rp15.000\nKerupuk — Rp5.000'},
 'Paket Ringan':{packageValidity:'Batas penukaran maks 30 hari sejak booking dikonfirmasi admin. Semua isi dikerjakan sekaligus dalam 1 kunjungan servis pada hari yang dipilih; tidak bisa dipecah ke hari lain atau kendaraan lain.',packagePersons:'1 kendaraan per paket.',packageComponents:'Ganti oli mesin — Rp50.000\nCek filter dan busi — Rp20.000\nCek tekanan ban — Rp10.000\nCek air radiator — Rp10.000'},
 'Paket Lengkap':{packageValidity:'Batas penukaran maks 30 hari sejak booking dikonfirmasi admin. Semua isi dikerjakan sekaligus dalam 1 kunjungan servis pada hari yang dipilih; tidak bisa dipecah ke hari lain atau kendaraan lain.',packagePersons:'1 kendaraan per paket.',packageComponents:'Servis ringan — Rp75.000\nTune-up injeksi — Rp150.000\nCek rem dan kaki-kaki — Rp50.000\nCek kelistrikan dasar — Rp30.000\nCuci mobil — Rp20.000'},
 'Paket Tune-Up':{packageValidity:'Batas penukaran maks 30 hari sejak booking dikonfirmasi admin. Semua isi dikerjakan sekaligus dalam 1 kunjungan servis pada hari yang dipilih; tidak bisa dipecah ke hari lain atau kendaraan lain. Garansi servis 7 hari kalender.',packagePersons:'1 kendaraan per paket.',packageComponents:'Tune-up injeksi — Rp120.000\nBersihkan filter udara — Rp25.000\nCek kelistrikan dasar — Rp30.000'}};
const DEMO_NETTO={'Matte Pomade':'100 gram','Oil Based Pomade':'100 gram','Hair Powder':'20 gram',
 'Nasi Ayam Geprek':'±350 gram per porsi','Mie Ayam Bakso':'±400 gram per porsi',
 'Nasi Rendang Sapi':'±380 gram per porsi','Sate Ayam Madura':'±300 gram per porsi',
 'Nasi Telur Balado':'±330 gram per porsi','Nasi Ayam Bakar':'±380 gram per porsi',
 'Mie Goreng Spesial':'±400 gram per porsi','Bakso Sapi Komplit':'±450 gram per porsi',
 'Es Teh Manis':'±350 ml per gelas','Es Jeruk Peras':'±350 ml per gelas',
 'Es Kelapa Muda':'±400 ml per gelas','Kerupuk / Sambal Extra':'±50 gram per porsi'};
/* fix135 SKU + tanggal demo: SKU jelas per item, tanggal
   kedaluwarsa produk dan batas booking paket contoh demo
   (bisa diubah pemilik di menu Katalog; migrasi hanya yang kosong). */
const DEMO_SKU={'Matte Pomade':'GAYA-MATTE-100','Oil Based Pomade':'GAYA-OIL-100','Hair Powder':'GAYA-POWDER-20',
 'Paket Rapi':'GAYA-PKT-RAPI','Paket Gentleman':'GAYA-PKT-GENTLEMAN','Paket Premium':'GAYA-PKT-PREMIUM',
 'Potong Fade':'GAYA-SVC-FADE','Potong Undercut':'GAYA-SVC-UNDERCUT','Potong Pompadour':'GAYA-SVC-POMPADOUR',
 'Potong Buzz Cut':'GAYA-SVC-BUZZ','Potong Rambut':'GAYA-SVC-POTONG','Cukur Jenggot':'GAYA-SVC-JENGGOT',
 'Paket Rumahan':'RASA-PKT-RUMAHAN','Paket Keluarga':'RASA-PKT-KELUARGA',
 'Paket Ringan':'GARASI-PKT-RINGAN','Paket Lengkap':'GARASI-PKT-LENGKAP','Paket Tune-Up':'GARASI-PKT-TUNEUP',
 'Servis Oli & Filter':'GARASI-SVC-OLI','Tune-Up Mesin':'GARASI-SVC-TUNEUP'};
const DEMO_EXPIRY_DATE={'Matte Pomade':'2027-12-31','Oil Based Pomade':'2027-12-31','Hair Powder':'2027-12-31'};
const DEMO_BOOKING_DEADLINE={'Paket Rapi':'2027-12-31','Paket Gentleman':'2027-12-31','Paket Premium':'2027-12-31',
 'Paket Rumahan':'2027-12-31','Paket Keluarga':'2027-12-31','Paket Ringan':'2027-12-31',
 'Paket Lengkap':'2027-12-31','Paket Tune-Up':'2027-12-31',
 /* fix136 layanan satuan demo juga punya contoh batas booking;
    pemilik bisa mengubah/mengosongkan sesudah edit katalog. */
 'Potong Fade':'2027-12-31','Potong Undercut':'2027-12-31','Potong Pompadour':'2027-12-31',
 'Potong Buzz Cut':'2027-12-31','Potong Rambut':'2027-12-31','Cukur Jenggot':'2027-12-31',
 'Servis Oli & Filter':'2027-12-31','Tune-Up Mesin':'2027-12-31'};
/* fix137 jam mulai terakhir per durasi + kapasitas realistis:
   jam tutup dan batas mulai umum per item bisa diedit di Katalog;
   mulai terakhir = min(batas umum, jam tutup - durasi terpanjang).
   Demo barbershop tutup 22.00, batas umum 20.30, maks 3 orang
   (Premium 2); bengkel tutup 21.00 maks 2 kendaraan. */
const DEMO_BOOKING_RULES={
 'Potong Fade':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Potong Undercut':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Potong Pompadour':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Potong Buzz Cut':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Potong Rambut':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Cukur Jenggot':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Hot Towel Shave':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Hair Wash':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Coloring':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:2},
 'Potong Anak':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Paket Rapi':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Paket Gentleman':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:3},
 'Paket Premium':{bookingCloseTime:'22.00',bookingLastStartCap:'20.30',maxPersons:2},
 'Servis Oli & Filter':{bookingCloseTime:'21.00',bookingLastStartCap:'19.30',maxPersons:2},
 'Ban, Rem & Kaki-Kaki':{bookingCloseTime:'21.00',bookingLastStartCap:'19.30',maxPersons:2},
 'Tune-Up Mesin':{bookingCloseTime:'21.00',bookingLastStartCap:'19.30',maxPersons:2},
 'Kelistrikan & Aki':{bookingCloseTime:'21.00',bookingLastStartCap:'19.30',maxPersons:2},
 'Paket Ringan':{bookingCloseTime:'21.00',bookingLastStartCap:'19.30',maxPersons:2},
 'Paket Lengkap':{bookingCloseTime:'21.00',bookingLastStartCap:'19.30',maxPersons:2},
 'Paket Tune-Up':{bookingCloseTime:'21.00',bookingLastStartCap:'19.30',maxPersons:2}};
const DEMO_STOCK={'Matte Pomade':20,'Oil Based Pomade':14,'Hair Powder':9,'Nasi Ayam Geprek':24,'Mie Ayam Bakso':18,'Nasi Rendang Sapi':12,'Sate Ayam Madura':16,'Nasi Telur Balado':20,'Nasi Ayam Bakar':14,'Mie Goreng Spesial':15,'Bakso Sapi Komplit':17,'Es Teh Manis':40,'Es Jeruk Peras':25,'Es Kelapa Muda':11,'Kerupuk / Sambal Extra':60,'Hair Mask Argan':18,'Serum Wajah Glow':15,'Nail Care Set':24,'Bridal Touch-Up Kit':10};
function demoCatalogProducts(niche){
 return (DEMO_CATALOG[niche]||[]).map((r,i)=>({id:'demo-'+niche+'-'+(i+1),name:r[0],cat:r[1],
  price:r[2],promo:0,unit:r[3],desc:r[4],imgId:'',imgSrc:'/assets/templates/img/'+r[5],
  status:'Tampil',stock:'Tersedia',stockQty:DEMO_STOCK[r[0]]??'',pin:r[6]?1:0,demoSeed:niche,duration:DEMO_DURATION[r[0]]||'',updatedAt:'2026-12-'+String(19-(i%5)).padStart(2,'0'),...(DEMO_SPECS[r[0]]||{}),...(DEMO_PACKAGE_TERMS[r[0]]||{}),...(DEMO_NETTO[r[0]]?{specNetto:DEMO_NETTO[r[0]]}:{}),...(DEMO_SKU[r[0]]?{sku:DEMO_SKU[r[0]]}:{}),...(DEMO_EXPIRY_DATE[r[0]]?{expiryDate:DEMO_EXPIRY_DATE[r[0]]}:{}),...(DEMO_BOOKING_DEADLINE[r[0]]?{bookingDeadline:DEMO_BOOKING_DEADLINE[r[0]]}:{}),...(DEMO_BOOKING_RULES[r[0]]||{})}))}
function ensureDemoCatalog(db){
 try{
  if(!db||typeof db!=='object'||!db.setupDone)return false;
  if(!Array.isArray(db.products))db.products=[];
  let _mig=false;
  db.products.forEach(x=>{
   if(!x||typeof x!=='object'||x.imgId||!DEMO_CATALOG[x.demoSeed])return;
   const row=DEMO_CATALOG[x.demoSeed].find(r=>r[0]===x.name);
   if(!row)return;
   if(x.imgSrc!=='/assets/templates/img/'+row[5]){x.imgSrc='/assets/templates/img/'+row[5];_mig=true}
   if(x.unit==='/pak'&&row[3]==='/pcs'){x.unit='/pcs';_mig=true}
   if(!String(x.duration||'').trim()&&DEMO_DURATION[x.name]){x.duration=DEMO_DURATION[x.name];_mig=true}
   /* fix138 batas usia Potong Anak konsisten 5–12 tahun di katalog,
      daftar harga, FAQ, dan detail (demo lama "di bawah 12"). */
   if(x.name==='Potong Anak'&&typeof x.desc==='string'&&/di bawah 12/.test(x.desc)){x.desc=x.desc.replace(/usia di bawah 12(?: tahun| thn)?/g,'usia 5–12 tahun');_mig=true}
   const _pt=DEMO_PACKAGE_TERMS[x.name];if(_pt)Object.keys(_pt).forEach(k=>{if(!String(x[k]||'').trim()){x[k]=_pt[k];_mig=true}})
   if(!String(x.specNetto||'').trim()&&DEMO_NETTO[x.name]){x.specNetto=DEMO_NETTO[x.name];_mig=true}
   if(!String(x.sku||'').trim()&&DEMO_SKU[x.name]){x.sku=DEMO_SKU[x.name];_mig=true}
   if(!String(x.expiryDate||'').trim()&&DEMO_EXPIRY_DATE[x.name]){x.expiryDate=DEMO_EXPIRY_DATE[x.name];_mig=true}
   if(!String(x.bookingDeadline||'').trim()&&DEMO_BOOKING_DEADLINE[x.name]){x.bookingDeadline=DEMO_BOOKING_DEADLINE[x.name];_mig=true}
   {const _br=DEMO_BOOKING_RULES[x.name];if(_br)Object.keys(_br).forEach(k=>{if(x[k]==null||x[k]===''){x[k]=_br[k];_mig=true}})}
   /* fix87 kategori katalog sesuai isi: Hair Wash + Coloring demo lama
      berkategori "Perawatan Hot Towel" dimigrasi ke "Perawatan Rambut";
      kategori hasil edit pemilik (catalogTouched) tidak ditimpa. */
   /* fix122 kategori demo lama yang mengulang Jenis / salah isi
      (Paket, Layanan Potong, Perawatan Hot Towel untuk Cukur
      Jenggot, dst) dimigrasi ke nama kategori baru yang spesifik;
      edit pemilik (catalogTouched) tidak ditimpa. */
   if(!(db.settings&&db.settings.catalogTouched)
    &&['Perawatan Hot Towel','Produk Styling','Layanan Potong','Paket','Paket & Reservasi','Layanan Servis','Paket Servis'].includes(x.cat)
    &&row[1]!==x.cat){x.cat=row[1];_mig=true}
   const _oldDesc={'Matte Pomade':'Hold kuat, hasil matte natural. Cocok untuk fade dan undercut.',
    'Oil Based Pomade':'Kilau basah klasik untuk pompadour dan slick back.',
    'Hair Powder':'Volume instan tanpa lengket, untuk rambut tipis dan lepek.'};
   if(_oldDesc[x.name]&&x.desc===_oldDesc[x.name]){x.desc=row[4];_mig=true}
   /* fix77 ongkir luar area estimasi kurir konsisten: desc demo lama
      "ongkir dikonfirmasi admin" bertabrakan tarif tetap katalog/detail,
      dimigrasi ke tarif area + luar area yang sama. */
   if(typeof x.desc==='string'&&x.desc.includes('ongkir dikonfirmasi admin via WhatsApp')){x.desc=x.desc.replace('ongkir dikonfirmasi admin via WhatsApp.','ongkir area utama Rp10.000 per pesanan, luar area utama Rp20.000 per pesanan via ekspedisi reguler (estimasi tiba 2–4 hari kerja), ambil di tempat Rp0.');_mig=true}
   const _sp=DEMO_SPECS[x.name];if(_sp){const _oldU={'Matte Pomade':'Colek seujung jari, gosok di telapak, ratakan pada rambut kering; mudah dibilas air.','Oil Based Pomade':'Ratakan tipis pada rambut setengah kering, sisir ke belakang.','Hair Powder':'Taburkan sedikit di akar rambut kering, lalu acak dengan jari.','Potong Fade':'Datang sesuai jadwal booking; tunjukkan contoh gaya bila ada.','Potong Undercut':'Datang sesuai jadwal booking; tunjukkan contoh gaya bila ada.','Paket Gentleman':'Booking dulu via WhatsApp agar kursi dan barber siap.','Nasi Ayam Geprek':'Level pedas bisa ditulis di catatan pesanan.','Paket Keluarga':'Pesan 1–2 jam sebelumnya agar siap tepat waktu.','Servis Oli & Filter':'Bawa mobil sesuai jadwal; estimasi selesai diinfokan admin.','Paket Lengkap':'Booking dulu via WhatsApp; siapkan STNK untuk data kendaraan.'};
   const _oldC={'Matte Pomade':'1 jar pomade water-based','Oil Based Pomade':'1 jar pomade oil-based','Hair Powder':'1 botol hair powder','Potong Fade':'Konsultasi gaya, potong fade, bilas, styling','Potong Undercut':'Konsultasi gaya, potong undercut, bilas, styling','Paket Gentleman':'Potong rambut, hair wash, cukur jenggot, hot towel, styling pomade','Nasi Ayam Geprek':'Ayam crispy geprek sambal bawang, nasi, lalapan, kerupuk','Paket Keluarga':'Aneka lauk rumahan, nasi, minuman untuk 4–5 orang','Servis Oli & Filter':'Ganti oli mesin, cek filter oli, periksa level oli','Paket Lengkap':'Servis ringan, tune-up, rem & kaki-kaki, cuci mobil'};
   Object.keys(_sp).forEach(k=>{const cur=String(x[k]||'').trim();
    if(!cur||(k==='specUsage'&&cur===_oldU[x.name])||(k==='specContents'&&cur===_oldC[x.name])){x[k]=_sp[k];_mig=true}})};if(x.stockQty===undefined||x.stockQty===null){x.stockQty=DEMO_STOCK[x.name]??'';_mig=true}else if(!(db.settings&&db.settings.catalogTouched)&&DEMO_STOCK[x.name]!=null&&[20,30,50].includes(Number(x.stockQty))&&Number(x.stockQty)!==DEMO_STOCK[x.name]){x.stockQty=DEMO_STOCK[x.name];_mig=true}});
  /* Katalog demo lama: item paket/gaya yang baru ditambahkan ikut
     ditanam bila belum ada (edit pemilik tidak ditimpa). */
  const _th0=Array.isArray(db.themes)?db.themes:[];const _t0=_th0.find(x=>x&&x.id===db.activeTheme);
  if(_t0&&_t0.demo&&DEMO_CATALOG[_t0.niche]&&db.products.some(x=>x&&x.demoSeed===_t0.niche)){
   const _have=new Set(db.products.map(x=>String(x&&x.name||'').toLowerCase()));
   demoCatalogProducts(_t0.niche).forEach(p=>{if(!_have.has(p.name.toLowerCase())){db.products.push(p);_mig=true}})}
  if(_mig)writeDb(db);
  if(db.products.length)return false;
  const st=db.settings||(db.settings={});
  if(st.catalogTouched)return false;
  const themes=Array.isArray(db.themes)?db.themes:[];
  const t=themes.find(x=>x&&x.id===db.activeTheme);
  if(!t||!t.demo||!DEMO_CATALOG[t.niche])return false;
  if(st.demoCatalogSeeded===t.niche)return false;
  db.products=demoCatalogProducts(t.niche);
  st.demoCatalogSeeded=t.niche;
  writeDb(db);return true;
 }catch(e){return false}}
/* fix97 FAQ demo per niche (sama section FAQ template demo): Impor
   Demo / tema demo aktif menanam FAQ bila menu FAQ masih kosong,
   agar /faq tidak 0 pertanyaan padahal beranda demo punya FAQ.
   FAQ pemilik (termasuk semua Sembunyi) tidak ditimpa/ditambah;
   pemilik yang sudah menghapus FAQ (faqTouched) tidak ditanami
   lagi; tema kosong/bawaan tidak menanam. */
const DEMO_FAQ={
 kuliner:[["Apakah bisa pesan antar?", "Bisa. Pesan lewat WhatsApp 0895-3907-02571, makanan dibungkus rapi dan diantar ke area utama (Kota Magelang Selatan/Tengah/Utara, Mertoyudan, Mungkid, Secang, Tempuran) dengan estimasi tiba 30–60 menit sesudah pesanan dikonfirmasi. Pesan terakhir pukul 20.30 WIB.", "Pemesanan"],
  ["Bagaimana cara membayar?", "Pembayaran mudah: tunai saat makanan diterima, transfer, atau QRIS. Setelah membayar, kirim bukti pembayaran lewat WhatsApp agar pesanan segera diproses dapur; simpan bukti sampai pesanan diterima.", "Pembayaran"],
  ["Apakah bisa reservasi untuk rombongan?", "Bisa. Chat WhatsApp dan sebutkan jumlah orang, tanggal, jam, serta menu pilihan; admin mengonfirmasi ketersediaan meja dan total biaya sebelum hari H. Menu paket rombongan juga bisa dilihat di section Paket & Reservasi.", "Reservasi"],
  ["Menu apa yang paling laris?", "Nasi Ayam Geprek adalah menu terlaris, disusul Mie Ayam Bakso dan Rendang Sapi. Cek juga Promo Hari Ini di halaman utama untuk menu promo yang sedang berjalan hari ini.", "Menu"],
  ["Jam buka dan lokasi di mana?", "Kami buka setiap hari 08.00–21.00 WIB di Jl. Merdeka No. 12, Magelang, Jawa Tengah 56111 (dekat pusat kota). Lihat section Lokasi untuk peta dan petunjuk arah ke tempat kami.", "Lokasi & Jam"],
  ["Bagaimana cara mengubah atau membatalkan pesanan dan reservasi?", "Chat WhatsApp secepatnya dan sebutkan nama pemesan serta jam pesan/reservasi. Pesanan yang belum dimasak bisa diubah atau dibatalkan tanpa biaya; yang sudah dimasak atau dikirim tidak bisa dibatalkan. Reservasi rombongan bisa diubah/dibatalkan maks 3 jam sebelum jam reservasi agar meja bisa dialihkan ke tamu lain.", "Pemesanan"],
  ["Apakah reservasi rombongan perlu DP?", "Reservasi rombongan dan paket besar memakai DP 30% untuk mengunci meja dan menu, dan DP itu dikurangkan dari total tagihan. Batal maks 1 hari sebelum hari H, DP kembali penuh atau bisa dijadwal ulang; batal mendadak DP dipakai menutup bahan yang sudah disiapkan, dan admin menjelaskannya sebelum Anda transfer.", "Pembayaran"],
  ["Bagaimana garansi pesanan salah, kurang, atau rusak?", "Pesanan yang salah, kurang, atau rusak saat diterima diganti atau uang kembali sesuai syarat dan hasil pemeriksaan. Lapor lewat WhatsApp maks 1×24 jam sesudah diterima dan sertakan foto pesanan; ongkir pengembalian karena kesalahan kami ditanggung kami dua arah. Rincian lengkap ada di halaman Garansi.", "Garansi"],
  ["Berapa ongkir antar dan apa syarat gratis ongkir?", "Ongkir area utama Rp5.000 per pesanan (estimasi tiba 30–60 menit), luar area utama Rp15.000 per pesanan (estimasi 60–90 menit). Gratis ongkir area utama bila subtotal makanan/minuman yang diantar mencapai min Rp100.000 dalam satu pesanan; reservasi/layanan di tempat tidak dihitung. Luar area utama tidak dapat gratis ongkir berapa pun belanja Anda. Ambil sendiri di tempat Rp0. Tarif lengkap ada di halaman Ongkir & Pengiriman.", "Pengiriman"],
  ["Apa batas waktu booking dan pesan antar?", "Pesan antar yang dikonfirmasi maks pukul 20.30 WIB diantar hari yang sama; lewat pukul 20.30 WIB diantar pada jam buka berikutnya sesudah dikonfirmasi admin. Reservasi rombongan sebaiknya booking H-1 agar meja dan menu pasti disiapkan; booking hari H bisa selama meja kosong dan dikonfirmasi admin.", "Reservasi"]],
 bengkel:[["Berapa lama servis ringan?", "Sekitar 45–60 menit untuk servis ringan dan ganti oli, tergantung antrean dan kondisi mobil. Untuk servis besar kami infokan estimasi waktu dan biaya di awal, dan bila ada temuan lain kami konfirmasi dulu sebelum dikerjakan.", "Servis"],
  ["Apakah bisa booking dulu?", "Bisa. Chat via WhatsApp, sebutkan merk mobil, tahun, dan keluhannya; kami konfirmasi jadwal dan siapkan sparepartnya agar mobil tidak menunggu lama. Datang sesuai jam booking supaya slot Anda tidak terisi antrean lain.", "Booking"],
  ["Apakah ada garansi servis?", "Ada. Setiap pekerjaan servis bergaransi 7 hari kalender untuk pekerjaan yang sama; jika ada kendala dari hasil servis kami, kami perbaiki tanpa biaya. Klaim lewat WhatsApp dengan menyertakan nota dan foto/video kendalanya.", "Garansi"],
  ["Mobil apa saja yang dilayani?", "Semua merk mobil LCGC, sedan, MPV, dan SUV: Toyota, Honda, Daihatsu, Suzuki, Mitsubishi, dan lainnya. Untuk mobil dengan kebutuhan khusus, chat dulu agar kami pastikan alat dan sparepartnya tersedia.", "Layanan"],
  ["Bagaimana cara membayar?", "Pembayaran mudah: tunai, transfer, atau QRIS langsung di bengkel setelah servis selesai dan mobil dicek bersama. Nota pekerjaan dan garansi kami berikan sesudah pembayaran.", "Pembayaran"],
  ["Bagaimana cara mengubah atau membatalkan booking servis?", "Chat WhatsApp maks 2 jam sebelum jadwal booking agar slot bisa dialihkan ke pelanggan lain, sebutkan nama dan jam booking Anda. Bila mobil sudah dibongkar, perubahan pekerjaan dan tambahan biayanya selalu kami konfirmasi dulu sebelum dilanjutkan.", "Booking"],
  ["Apakah booking servis perlu DP?", "Booking servis ringan dan servis berkala tidak perlu DP. Sparepart khusus atau pesanan indent memakai DP 50% dari harga sparepart dan dikurangkan dari total tagihan; batal sebelum sparepart dipesan DP kembali penuh, sesudah dipesan mengikuti ketentuan supplier yang admin jelaskan sebelum Anda transfer.", "Pembayaran"],
  ["Bagaimana garansi sparepart yang dibeli di sini?", "Sparepart salah kirim atau rusak dari kami diganti maks 7 hari kalender sejak diterima, sesuai syarat dan hasil pemeriksaan. Lapor lewat WhatsApp dengan nota dan foto sparepart; ongkir pengembalian karena kesalahan kami ditanggung kami dua arah. Rincian lengkap ada di halaman Garansi.", "Garansi"],
  ["Berapa ongkir kirim sparepart dan apa syarat gratis ongkir?", "Ongkir area utama Rp10.000 per pesanan (estimasi tiba 1–2 hari kerja), luar area utama Rp20.000 per pesanan (estimasi 2–4 hari kerja). Gratis ongkir area utama bila subtotal sparepart/produk fisik yang dikirim mencapai min Rp150.000 dalam satu pesanan; layanan/paket servis di bengkel tidak dihitung. Luar area utama tidak dapat gratis ongkir berapa pun belanja Anda. Ambil sendiri di bengkel Rp0. Tarif lengkap ada di halaman Ongkir & Pengiriman.", "Pengiriman"],
  ["Apa batas waktu booking servis dan kirim sparepart?", "Booking servis hari yang sama diterima selama slot kosong; servis besar disarankan booking H-1 agar sparepart dan mekanik disiapkan. Pesanan sparepart yang dibayar dan dikonfirmasi maks pukul 16.00 WIB dikirim hari kerja yang sama, lewat pukul 16.00 WIB dikirim hari kerja berikutnya.", "Booking"]],
 barbershop:[["Perlu booking dulu atau bisa langsung datang?", "Keduanya bisa. Booking lewat WhatsApp membuat Anda tidak perlu antre dan bisa memilih jam serta barber, tapi walk-in tetap kami layani selama kursi kosong. Jam buka setiap hari 10.00–22.00 WIB.", "Booking"],
  ["Apakah bisa pilih barber tertentu?", "Bisa. Sebutkan nama barber saat booking (Rizky, Fajar, atau Dimas), kami usahakan sesuai jadwalnya. Bila barber pilihan berhalangan, admin mengabari Anda untuk memilih jam lain atau barber lain sebelum datang.", "Barber"],
  ["Berapa lama satu kali potong?", "Potong rambut 15–60 menit tergantung gaya (Buzz Cut 15–25 menit, Fade/Undercut 30–45 menit, Pompadour 40–60 menit) termasuk konsultasi gaya dan finishing. Paket Gentleman 75–90 menit dan Paket Premium 120–150 menit, jadi sediakan waktu lebih longgar untuk paket itu. Potong Anak 20–30 menit.", "Layanan"],
  ["Apakah melayani potong anak?", "Ada. Potong anak usia 5–12 tahun Rp25.000, durasi 20–30 menit, mulai terakhir 20.30 WIB. Bisa booking dulu lewat WhatsApp agar tidak menunggu antrean panjang, atau walk-in selama kursi kosong; anak didampingi orang tua selama proses. Di luar usia 5–12 tahun, harga dan gaya dikonfirmasi barber sebelum mulai. Kapasitas maks 3 orang per booking, dan garansi hasil potong maks 3 hari kalender sesudah potong. Lihat detail Potong Anak untuk rincian dan booking.", "Layanan"],
  ["Bagaimana cara membayar?", "Pembayaran mudah: tunai, transfer, atau QRIS langsung di barbershop setelah selesai. Produk styling yang dibeli di tempat juga bisa dibayar sekalian dalam satu transaksi.", "Pembayaran"],
  ["Bagaimana cara mengubah atau membatalkan booking?", "Chat WhatsApp maks 2 jam sebelum jadwal booking agar slot bisa dialihkan ke pelanggan lain, sebutkan nama dan jam booking Anda. Bila terlambat lebih dari 15 menit, jadwal bisa digeser mengikuti antrean agar pelanggan lain tidak ikut menunggu.", "Booking"],
  ["Apakah booking perlu DP?", "Booking potong reguler tidak perlu DP, cukup nama dan jam kedatangan. Paket rombongan atau panggilan khusus bisa diminta DP 30% untuk mengunci jadwal dan dikurangkan dari total; batal maks 1 hari sebelum hari H DP kembali penuh atau bisa dijadwal ulang.", "Pembayaran"],
  ["Bagaimana garansi hasil potong dan produk?", "Hasil potong yang kurang rapi diperbaiki gratis maks 3 hari kalender sesudah potong, dan produk salah kirim atau segel rusak diganti maks 7 hari kalender sejak diterima sesuai syarat dan hasil pemeriksaan. Lapor lewat WhatsApp dan sertakan foto; rincian lengkap ada di halaman Garansi.", "Garansi"],
  ["Berapa ongkir kirim produk dan apa syarat gratis ongkir?", "Ongkir area utama Rp10.000 per pesanan (estimasi tiba 1–2 hari kerja), luar area utama Rp20.000 per pesanan (estimasi 2–4 hari kerja). Gratis ongkir area utama bila subtotal produk fisik yang dikirim mencapai min Rp150.000 dalam satu pesanan; layanan/paket di tempat tidak dihitung. Luar area utama tidak dapat gratis ongkir berapa pun belanja Anda. Ambil sendiri di barbershop Rp0. Tarif lengkap ada di halaman Ongkir & Pengiriman.", "Pengiriman"],
  ["Apa batas waktu booking terakhir?", "Booking terakhir pukul 20.30 WIB untuk kebanyakan layanan. Paket Premium mulai terakhir 19.30 WIB karena durasinya paling lama. Jadwal pasti dikonfirmasi admin via WhatsApp.", "Booking"]],
 salon:[["Apakah harus booking dulu?", "Disarankan booking WhatsApp agar jadwal dan terapis tersedia. Datang langsung tetap dilayani bila slot kosong. Jam buka setiap hari 09.00–20.00 WIB.", "Booking"], ["Apakah ada konsultasi sebelum perawatan?", "Ada, gratis. Kondisi rambut/kulit, pilihan perawatan, durasi, dan harga dijelaskan sebelum mulai.", "Konsultasi"], ["Berapa lama perawatan rambut dan facial?", "Potong, hair spa, dan blow 60–90 menit. Facial glow + manicure 90–120 menit. Paket Cantik Lengkap sekitar 3 jam.", "Layanan"], ["Bisa home service pengantin?", "Bisa untuk area Magelang dan sekitarnya, menyesuaikan jadwal dan jarak. Konsultasi dan trial makeup dijadwalkan sebelum hari H.", "Pengantin"], ["Produk apa yang dipakai?", "Produk salon terdaftar dan dipilih sesuai kondisi rambut/kulit pelanggan. Sampaikan alergi atau kulit sensitif sebelum perawatan.", "Produk"], ["Bagaimana cara mengubah atau membatalkan booking?", "Chat WhatsApp maks 2 jam sebelum jadwal agar slot bisa dialihkan, sebutkan nama dan jam booking. Paket pengantin mengikuti kesepakatan konsultasi.", "Booking"], ["Apakah booking perlu DP?", "Booking perawatan reguler tidak perlu DP. Paket pengantin/home service memakai DP untuk mengunci tanggal, dikurangkan dari total dan dijelaskan sebelum transfer.", "Pembayaran"], ["Bagaimana garansi hasil perawatan dan produk?", "Hasil perawatan yang kurang sesuai dikonsultasikan ulang maks 3 hari. Produk salah kirim/segel rusak diganti maks 7 hari sesuai syarat dan pemeriksaan.", "Garansi"], ["Berapa ongkir kirim produk dan apa syarat gratis ongkir?", "Ongkir area utama Rp10.000 per pesanan, luar area utama Rp20.000 per pesanan. Gratis ongkir area utama bila subtotal produk fisik yang dikirim min Rp150.000; layanan/paket di salon tidak dihitung. Luar area utama tidak dapat gratis ongkir berapa pun belanja Anda.", "Pengiriman"], ["Apa batas waktu booking terakhir?", "Booking hari yang sama diterima selama slot kosong. Perawatan panjang dan paket pengantin sebaiknya booking H-1 agar terapis dan produk disiapkan.", "Booking"]]};
function demoFaqItems(niche){
 return (DEMO_FAQ[niche]||[]).map((r,i)=>({id:'demo-faq-'+niche+'-'+(i+1),q:r[0],a:r[1],cat:r[2],
  status:'Tampil',pin:i===0?1:0,demoSeed:niche}))}
function ensureDemoFaq(db){
 try{
  if(!db||typeof db!=='object'||!db.setupDone)return false;
  if(!Array.isArray(db.faqs))db.faqs=[];
  const st=db.settings||(db.settings={});
  /* fix138 FAQ demo lama usia anak disamakan 5–12 tahun. */
  let _ageMig=false;db.faqs.forEach(x=>{if(x&&x.demoSeed==='barbershop'&&typeof x.a==='string'&&/di bawah 12/.test(x.a)){x.a=x.a.replace(/usia di bawah 12(?: tahun| thn)?/g,'usia 5–12 tahun');_ageMig=true}});
  /* fix175 FAQ demo lama syarat gratis ongkir diperjelas:
     minimum dari subtotal fisik yang dikirim, bukan total
     belanja; layanan/paket/reservasi tidak dihitung.
     fix177 FAQ demo lama juga ditegaskan luar area utama
     tidak dapat gratis ongkir berapa pun belanja. */
  db.faqs.forEach(x=>{if(x&&DEMO_FAQ[x.demoSeed]&&typeof x.a==='string'
    &&/gratis ongkir/i.test(x.q||'')
    &&(/belanja min Rp/.test(x.a)
      ||(/Gratis ongkir area utama bila/.test(x.a)
        &&!/tidak dapat gratis ongkir berapa pun belanja/i.test(x.a)
        &&/Tarif lengkap ada di halaman Ongkir/.test(x.a)))){
    const _new=(DEMO_FAQ[x.demoSeed].find(r=>r[0]===x.q)||[])[1];
    if(_new&&x.a!==_new){x.a=_new;_ageMig=true}}});
  /* fix139 FAQ anak demo lama dilengkapi (durasi/mulai terakhir/
     booking/walk-in/pendamping/luar usia + tautan detail). */
  db.faqs.forEach(x=>{if(x&&x.demoSeed==='barbershop'&&x.q==='Apakah melayani potong anak?'
    &&typeof x.a==='string'&&(!/detail Potong Anak/.test(x.a)||!/orang per booking/.test(x.a)||!/garansi hasil potong/.test(x.a))){
    x.a=DEMO_FAQ.barbershop[3][1];_ageMig=true}});
  if(_ageMig)writeDb(db);
  if(st.faqTouched)return false;
  const themes=Array.isArray(db.themes)?db.themes:[];
  const t=themes.find(x=>x&&x.id===db.activeTheme);
  if(!t||!t.demo||!DEMO_FAQ[t.niche])return false;
  /* fix98 migrasi FAQ demo lama 5 -> 10: hanya bila kelimanya
     persis set demo lama niche ini (demoSeed sama, pertanyaan sama);
     jawaban hasil edit pemilik dipertahankan, 5 pertanyaan baru
     (ubah/batal, DP, garansi, ongkir, batas booking) ditambahkan.
     FAQ pemilik/campuran/dihapus sebagian tidak disentuh. */
  if(db.faqs.length===5&&db.faqs.every((x,i)=>x&&x.demoSeed===t.niche&&x.q===DEMO_FAQ[t.niche][i][0])){
   db.faqs=db.faqs.concat(demoFaqItems(t.niche).slice(5));
   st.demoFaqSeeded=t.niche;writeDb(db);return true}
  if(db.faqs.length)return false;
  db.faqs=demoFaqItems(t.niche);
  st.demoFaqSeeded=t.niche;
  writeDb(db);return true;
 }catch(e){return false}}
function archivePerPage(db){const n=+(((db||{}).settings||{}).perPage);return Number.isFinite(n)?Math.min(50,Math.max(3,Math.round(n))):9}
/* Identitas merek SATU sumber: Custom Header (field 1) menang, lalu
   nama situs Pengaturan, lalu merek demo niche. Dipakai header,
   footer, judul tab, WA, schema, dan skeleton — tidak boleh beda
   (temuan publik: Nama Situs Tes vs Header Baru X vs Demo). */
const NICHE_BRAND={kuliner:['DK','Demo Kuliner','RASA RUMAHAN \u00b7 MAGELANG','Pesan via WhatsApp','Jl. Merdeka No. 12, Magelang, Jawa Tengah 56111','Magelang \u00b7 Buka setiap hari 08.00\u201321.00 WIB'],
 bengkel:['DB','Demo Bengkel','BENGKEL MOBIL \u00b7 MAGELANG','Booking via WhatsApp','Jl. Jendral Sudirman No. 48, Magelang, Jawa Tengah 56111','Buka setiap hari 08.00\u201321.00 WIB'],
 salon:['C','Demo Salon','SALON KECANTIKAN','Booking WhatsApp','Semalen, Ngadirojo, Secang, Magelang, Jawa Tengah','Buka setiap hari 09.00\u201320.00 WIB'],
 barbershop:['DB','Demo Barbershop','BARBERSHOP \u00b7 MAGELANG','Booking via WhatsApp','Jl. Merdeka No. 27, Magelang, Jawa Tengah 56111','Buka setiap hari 10.00\u201322.00 WIB'],
 bawaan:['A','Situs Anda','','Masuk','Situs baru Anda sudah online.','']};
function themeOf(db,t){if(t)return t;const th=(db&&Array.isArray(db.themes))?db.themes:[];
 return th.find(x=>x&&x.id===(db&&db.activeTheme))||th[0]||null}
/* Template bawaan beranda simpel (Mas Aan): hanya nama situs,
   selamat datang di tengah, Masuk Dashboard. Tanpa menu Beranda dll,
   tanpa WA/Hubungi Kami/promo/float/keranjang/artikel sisipan. */
function isBawaanHome(){const t=themeOf(readDb()||{},null);
 /* fix221: state fresh belum punya tema tersimpan = beranda bawaan;
    menu situs tidak boleh disuntikkan ke halaman selamat datang. */
 return !!((!t||t.niche==='bawaan')&&!window.__cmsArticle&&!window.__cmsArchive&&!window.__cmsCatalog&&!window.__cmsProduct&&!window.__cmsAgenda&&!window.__cmsFaq&&!window.__cmsPrivasi&&!window.__cmsTesti&&!window.__cmsGaleri&&!window.__cmsTim&&!window.__cmsPortofolio&&!window.__cmsOpini&&!window.__cmsRedaksi&&!window.__cmsKursus&&!window.__cmsUnknown)}
function customField(t,sec,field){const r=((t&&t.replacements)||[]).find(r=>Array.isArray(r)&&r[2]===sec&&r[3]===field&&String(r[1]||'').trim());
 return r?String(r[1]).trim().slice(0,120):''}
function brandName(db,t){db=db||readDb()||{};t=themeOf(db,t);const st=db.settings||{};
 return customField(t,0,1)||String(st.siteName||st.siteTitle||'').trim()
  ||(NICHE_BRAND[t&&t.niche]||NICHE_BRAND.bawaan)[1]}
/* Monogram logo mengikuti brand Custom/pemilik bila logo belum
   diunggah: Header Baru X -> HBX, satu kata -> dua huruf pertama.
   Brand demo yang belum diganti tetap DK/DB/A bawaan niche. */
function brandMark(db,t){db=db||readDb()||{};t=themeOf(db,t);
 const nb=NICHE_BRAND[t&&t.niche]||NICHE_BRAND.bawaan;
 const brand=brandName(db,t);
 if(!brand||brand===nb[1]||brand==='Nama Situs Anda'||brand==='Situs Anda')return nb[0];
 const words=brand.normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .split(/[^A-Za-z0-9]+/).filter(Boolean);
 if(!words.length)return nb[0];
 const mark=words.length===1?words[0].slice(0,2):words.slice(0,3).map(w=>w[0]).join('');
 return mark.toUpperCase().slice(0,3)||nb[0]}
const NICHE_DESC={kuliner:'Kuliner Rumahan Magelang',bengkel:'Bengkel Mobil Magelang',barbershop:'Barbershop Magelang',salon:'Salon Kecantikan Magelang',bawaan:'Selamat Datang'};
/* Medsos demo per niche: footer demo tampil Instagram/Facebook/TikTok
   sesuai niche agar pemilik melihat bentuk jadinya; URL pemilik dari
   Pengaturan Bisnis (bizSocials) selalu menang per platform, demo hanya
   mengisi yang belum diisi dan hanya saat tema demo aktif. Tema kosong/
   bawaan tidak menampilkan medsos contoh. */
const DEMO_SOCIALS={
 kuliner:['https://www.instagram.com/demo.kuliner.magelang','https://www.facebook.com/demokulinermagelang','https://www.tiktok.com/@demo.kuliner.magelang'],
 bengkel:['https://www.instagram.com/demo.bengkel.magelang','https://www.facebook.com/demobengkelmagelang','https://www.tiktok.com/@demo.bengkel.magelang'],
 salon:['https://www.instagram.com/demo.salon.magelang','https://www.facebook.com/demosalonmagelang','https://www.tiktok.com/@demo.salon.magelang'],
 barbershop:['https://www.instagram.com/demo.barbershop.magelang','https://www.facebook.com/demobarbershopmagelang','https://www.tiktok.com/@demo.barbershop.magelang']};
function socialUrlsFor(db){
 const st=(db&&db.settings)||{};
 const own=[...new Set(String(st.bizSocials||'').split(/\r?\n/).map(x=>x.trim())
  .filter(x=>/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(x)&&x.length<=300))];
 const t=themeOf(db||{},null);
 if(!t||!t.demo||!DEMO_SOCIALS[t.niche])return own;
 const hosts=[/instagram\.com/i,/facebook\.com|fb\.com/i,/tiktok\.com/i];
 const out=[...own];
 DEMO_SOCIALS[t.niche].forEach((u,i)=>{if(!own.some(x=>hosts[i].test(x)))out.push(u)});
 return out}
/* fix81 medsos footer handle tertulis: pengunjung melihat nama akun
   (@handle) langsung di footer, bukan hanya nama platform. Handle
   diambil dari URL pemilik/demo; URL tanpa handle jelas (mis.
   profile.php) tetap label platform saja, tidak mengarang nama. */
function socialHandleLabel(label,url){
 try{const u=new URL(String(url||''));
  const seg=u.pathname.split('/').filter(Boolean).map(x=>{try{return decodeURIComponent(x)}catch(e){return x}});
  let h=seg.length?seg[seg.length-1]:'';
  if(/^(p|reel|reels|watch|profile\.php|channel|user|in|company|pages)$/i.test(h))h=seg.length>1?seg[seg.length-2]:'';
  h=h.replace(/^@+/,'').replace(/[^A-Za-z0-9._-]/g,'').slice(0,60);
  if(!h||/^(profile\.php|watch|channel)$/i.test(h))return label;
  const at=/^(Instagram|TikTok|X \(Twitter\)|Telegram|YouTube)$/.test(label)?'@':'';
  return label+' '+at+h}catch(e){return label}}
/* Judul tab beranda SATU format stabil deskriptif: Nama — Deskripsi.
   Deskripsi dari judul SEO pemilik (bagian sesudah —), tagline, lalu
   deskripsi niche. Skeleton memakai format sama (hint), jadi judul
   tab tidak berubah-ubah Memuat -> nama -> deskripsi. */
/* Info bisnis demo per niche SATU sumber untuk footer + privasi:
   alamat/jam/email demo hanya saat tema demo aktif; data pemilik
   dari Pengaturan Bisnis selalu menang per bidang. */
const DEMO_BIZ={kuliner:['Jl. Merdeka No. 12, Magelang, Jawa Tengah 56111','Setiap hari 08.00\u201321.00 WIB','halo@demo-kuliner.example.com'],
 bengkel:['Jl. Jendral Sudirman No. 48, Magelang, Jawa Tengah 56111','Setiap hari 08.00\u201321.00 WIB','halo@demo-bengkel.example.com'],
 salon:['Semalen, Ngadirojo, Secang, Magelang, Jawa Tengah','Setiap hari 09.00\u201320.00 WIB','halo@demo-salon.example.com'],
 barbershop:['Jl. Merdeka No. 27, Magelang, Jawa Tengah 56111','Setiap hari 10.00\u201322.00 WIB','halo@demo-barbershop.example.com']};
/* fix84 alamat footer kode pos bila ada: alamat pemilik dari
   Pengaturan Bisnis digabung jalan/kota/provinsi + kode pos sah
   (tidak dobel bila kode pos sudah tertulis di alamat); tema demo
   alamatnya sudah termasuk kode pos; pemilik tanpa kode pos tidak
   ditempeli kode pos demo yang bisa salah wilayah. */
function bizAddressText(db){
 const st=(db&&db.settings)||{};
 const clean=v=>String(v||'').replace(/[<>"']/g,'').trim().slice(0,220);
 const parts=[clean(st.bizAddress),clean(st.bizCity),clean(st.bizRegion)].filter(Boolean);
 const postal=clean(st.bizPostal);
 if(parts.length){
  if(/^[A-Za-z0-9][A-Za-z0-9 -]{2,11}$/.test(postal)&&!parts.join(', ').includes(postal))parts.push(postal);
  return parts.join(', ')}
 const demo=demoBizFor(db);return demo?demo[0]:''}
/* fix186 query Maps nama usaha + alamat utuh SATU sumber:
   nama dari brandName (Custom header/pengaturan pemilik menang,
   belum diisi nama demo niche) + bizAddressText. Tanpa nama
   usaha hasil Maps terlalu umum. Nama generik bawaan dan nama
   yang sudah tertulis di alamat tidak didobel. */
function mapsQueryText(db){
 const addr=bizAddressText(db);if(!addr)return '';
 const name=String(brandName(db)||'').replace(/[<>"']/g,'').trim().slice(0,120);
 if(!name||/^(nama situs anda|situs anda)$/i.test(name))return addr;
 if(addr.toLowerCase().startsWith(name.toLowerCase()))return addr;
 return name+', '+addr}
function mapsHref(db){const q=mapsQueryText(db);
 return q?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q):''}
/* fix86 garansi ongkir retur alamat retur ditegaskan: alamat
   retur khusus pemilik menang, kosong memakai alamat bisnis
   satu sumber bizAddressText (demo termasuk kode pos); tanpa
   alamat sama sekali dinyatakan dikonfirmasi admin dulu. */
function returnAddressText(db){
 const st=(db&&db.settings)||{};
 const own=String(st.checkoutReturnAddress||'').replace(/[<>"']/g,'').trim().slice(0,300);
 return own||bizAddressText(db)}
function demoBizFor(db){const t=themeOf(db||{},null);
 return (t&&t.demo&&DEMO_BIZ[t.niche])?DEMO_BIZ[t.niche]:null}
/* fix145 jam buka SATU sumber semua bagian: Pengaturan Bisnis
   (bizDays/bizOpen/bizClose) menang; belum diisi memakai contoh
   demo niche. Topbar, panel Jam Buka, FAQ template, footer, dan
   schema tidak boleh beda-beda lagi. */
function businessHoursFor(db){
 const st=(db&&db.settings)||{};
 const days={'Mo-Fr':'Senin\u2013Jumat','Mo-Sa':'Senin\u2013Sabtu','Mo-Su':'Setiap hari','Tu-Su':'Selasa\u2013Minggu'};
 const ok=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v||''));
 if(ok(st.bizOpen)&&ok(st.bizClose)&&st.bizOpen!==st.bizClose){
  const open=String(st.bizOpen).replace(':','.'),close=String(st.bizClose).replace(':','.');
  const label=days[st.bizDays]||'Setiap hari';
  return{days:st.bizDays||'Mo-Su',label,open,close,range:open+'\u2013'+close,
   text:label+' '+open+'\u2013'+close+' WIB',source:'pengaturan'}}
 const demo=demoBizFor(db);
 if(demo){const m=String(demo[1]).match(/^(.*?)\s+(\d{2}\.\d{2})\u2013(\d{2}\.\d{2})\s*WIB$/);
  if(m)return{days:({'Senin\u2013Jumat':'Mo-Fr','Senin\u2013Sabtu':'Mo-Sa','Selasa\u2013Minggu':'Tu-Su'}[m[1]]||'Mo-Su'),label:m[1],open:m[2],close:m[3],range:m[2]+'\u2013'+m[3],
   text:demo[1],source:'demo'}}
 return null}
function syncBusinessHours(doc,db){
 const h=businessHoursFor(db);if(!h||!doc||!doc.body)return false;
 const dayRe='(?:Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu)(?:\s*[\u2013-]\s*(?:Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu))?|Setiap hari';
 const rangeRe=new RegExp('('+dayRe+')\\s+\\d{2}[.:]\\d{2}\\s*[\u2013-]\\s*\\d{2}[.:]\\d{2}(\\s*WIB)?','gi');
 const roots=doc.querySelectorAll('.topbar,header,footer,#lokasi,.hours,details');
 roots.forEach(root=>{
  const walker=doc.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(n=>{
   let v=n.nodeValue||'';
   if(/jam buka|buka\s|senin|selasa|setiap hari/i.test(v))v=v.replace(rangeRe,h.text);
   if(v!==n.nodeValue)n.nodeValue=v})});
 doc.querySelectorAll('.hours li').forEach((li,i)=>{
  const label=li.querySelector('span'),val=li.querySelector('b');
  if(!label||!val||/terakhir/i.test(label.textContent||''))return;
  if(i===0){label.textContent=h.label;val.textContent=h.range+' WIB'}
  else li.remove()});
 doc.querySelectorAll('b,strong').forEach(el=>{
  const sib=el.nextElementSibling;
  if(sib&&/jam buka/i.test(sib.textContent||'')&&/^\d{1,2}\s*[\u2013-]\s*\d{1,2}$/.test((el.textContent||'').trim()))
   el.textContent=h.open.slice(0,2)+'\u2013'+h.close.slice(0,2)});
 doc.querySelectorAll('.topbar span').forEach(el=>{
  if(/buka/i.test(el.textContent||'')&&/\d{2}[.:]\d{2}/.test(el.textContent||''))
   el.innerHTML='Buka <b>'+h.text+'</b>'});
 /* fix158 koreksi Mas Aan: status buka/tutup TIDAK ditampilkan
    sebagai pil dobel di topbar/header — info alamat + jam buka
    utama sudah cukup satu kali bersih di atas. Status akurat
    Asia/Jakarta hanya di panel Jam Buka/lokasi sebagai tulisan
    bersih tegak tanpa pil oval/padding berlebih. */
 doc.querySelectorAll('.topbar .cms-open-status,header .cms-open-status').forEach(el=>el.remove());
 const st=openStatusFor(db);
 if(st){const host=doc.querySelector('.hours')||doc.querySelector('#lokasi');
  if(host){let el=host.querySelector('.cms-open-status');
   if(!el){el=doc.createElement('span');el.className='cms-open-status';host.appendChild(el)}
   el.textContent=(st.open?'\u25CF ':'\u25CB ')+st.text;
   el.setAttribute('role','status');
   const onDark=host.classList&&host.classList.contains('hours');
   el.setAttribute('style','display:block;margin:10px 0 0;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none;font-style:normal;font-weight:900;font-size:13.5px;line-height:1.4;white-space:normal;'
    +(st.open?(onDark?'color:#8fe3b0':'color:#0c5a34'):(onDark?'color:#ffb3b3':'color:#8a1f1f')))}}
 return true}
/* fix146 status buka sekarang: hari + jam Asia/Jakarta dibanding
   businessHoursFor; tutup lewat tengah malam ditangani. */
function openStatusFor(db){
 const h=businessHoursFor(db);if(!h)return null;
 const sets={'Mo-Fr':[1,2,3,4,5],'Mo-Sa':[1,2,3,4,5,6],'Mo-Su':[0,1,2,3,4,5,6],'Tu-Su':[0,2,3,4,5,6]};
 const days=sets[h.days]||sets['Mo-Su'];
 const names=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
 const now=(typeof window!=='undefined'&&window.__CMS_NOW__)?new Date(window.__CMS_NOW__):new Date();
 let wd,hh,mm;
 try{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',
   weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(now);
  const g=t=>(parts.find(x=>x.type===t)||{}).value;
  wd=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(g('weekday'));
  hh=parseInt(g('hour'),10)%24;mm=parseInt(g('minute'),10)}
 catch(e){wd=now.getDay();hh=now.getHours();mm=now.getMinutes()}
 const cur=hh*60+mm;
 const toMin=v=>{const[a,b]=String(v).split('.').map(Number);return a*60+b};
 const open=toMin(h.open),close=toMin(h.close),over=close<=open;
 const prev=(wd+6)%7;
 const isOpen=over?(days.includes(wd)&&cur>=open)||(days.includes(prev)&&cur<close)
  :(days.includes(wd)&&cur>=open&&cur<close);
 if(isOpen)return{open:true,text:'Buka sekarang \u00b7 tutup '+h.close+' WIB'};
 for(let i=0;i<8;i++){const d=(wd+i)%7;
  if(days.includes(d)&&(i>0||cur<open))
   return{open:false,text:'Tutup sekarang \u00b7 buka '+(i===0?'hari ini':names[d])+' '+h.open+' WIB'}}
 return{open:false,text:'Tutup sekarang'}}
/* Metode pembayaran footer: teks Pengaturan Pembayaran pemilik
   dipecah jadi badge rapi; tema demo bawaan Tunai/Transfer/QRIS;
   tema kosong/bawaan tanpa contoh mati bila pemilik belum mengisi. */
function paymentMethodsFor(db){
 const st=(db&&db.settings)||{};
 const raw=String(st.checkoutPayment||'').replace(/[<>"']/g,'').trim().slice(0,200);
 if(!raw)return demoBizFor(db)?['Tunai','Transfer Bank','QRIS']:[];
 const known=[['QRIS',/\bqris\b/i],['Transfer Bank',/transfer/i],
  ['Tunai',/\btunai\b|\bcash\b/i],['COD',/\bcod\b|bayar di tempat/i],
  ['Kartu Debit',/debit/i],['Kartu Kredit',/kredit/i],
  ['DANA',/\bdana\b/i],['OVO',/\bovo\b/i],['GoPay',/gopay/i],
  ['ShopeePay',/shopeepay/i],['E-Wallet',/e-?wallet|dompet digital/i]];
 const found=known.filter(([,re])=>re.test(raw)).map(([l])=>l);
 if(found.length)return [...new Set(found)].slice(0,6);
 return raw.split(/[,;|]/).map(x=>x.replace(/^\s*(atau|dan)\s+/i,'').trim())
  .filter(x=>x&&x.length<=28).slice(0,6)}
/* fix66 garansi/pengembalian publik jelas: teks pemilik
   (Pengaturan Checkout) menang; tema demo memakai ketentuan
   niche-nya; tema kosong/bawaan jujur konfirmasi admin dulu
   (tanpa janji contoh mati).
   fix75 batas garansi potong hari kalender jelas snippet:
   snippet demo menyebut "hari kalender" + sejak kapan dihitung
   (bukan hari kerja), termasuk batas klaim produk; teks pemilik
   tetap menang apa adanya sesuai usaha pemilik. */
const DEMO_WARRANTY={kuliner:'Garansi & pengembalian: pesanan salah, kurang, atau rusak saat diterima diganti atau uang kembali sesuai syarat dan hasil pemeriksaan \u2014 lapor via WhatsApp maks 1\u00d724 jam sesudah diterima, sertakan foto pesanan.',
 bengkel:'Garansi & pengembalian: garansi servis 7 hari kalender untuk pekerjaan yang sama; sparepart salah kirim atau rusak dari kami diganti maks 7 hari kalender sejak diterima, sesuai syarat dan hasil pemeriksaan \u2014 lapor via WhatsApp, sertakan nota/foto.',
 barbershop:'Garansi & pengembalian: hasil potong kurang rapi diperbaiki gratis maks 3 hari kalender sesudah potong; produk salah kirim atau segel rusak diganti maks 7 hari kalender sejak diterima, sesuai syarat dan hasil pemeriksaan \u2014 lapor via WhatsApp, sertakan foto produk.'};
/* fix67 thumbnail cepat: kartu katalog/galeri/beranda memakai
   WebP 480px (~9-43KB) bukan JPG 800px (~30-118KB); foto asli
   tetap untuk detail/lightbox/hero. Pending label solid sejak
   builder membuat img, bukan menunggu polish di akhir render. */
function cmsThumbSrc(src){return String(src||'').replace(/((?:^|\/)assets\/templates\/img\/)([^\/]+)\.jpg(\?.*)?$/i,'$1thumb/$2.webp')}
/* fix74 kutipan kartu katalog utuh batas kata elipsis: kutipan
   kartu (katalog/terkait/artikel/beranda) tidak pernah berhenti di
   tengah kata (temuan publik "Cara pa" / "water-based" tanpa
   elipsis) — dipangkas di batas kata terakhir lalu ditutup "…",
   teks pendek tampil utuh apa adanya. */
function cmsExcerpt(text,max){
 const t=String(text||'').replace(/\s+/g,' ').trim();
 const m=Math.max(40,Number(max)||140);
 if(t.length<=m)return t;
 let cut=t.slice(0,m).replace(/\s+\S*$/,'').replace(/[\s,;:—-]+$/,'').trim();
 if(cut.length<40)cut=t.slice(0,m).trim();
 return cut+'…'}
/* fix68 alt galeri ringkas: caption deskriptif saja (judul sudah
   dibaca dari figcaption + aria-label tombol), tidak dobel judul,
   maks kalimat pertama ~110 karakter agar pembaca layar ringkas.
   fix71 alt galeri tidak dobel caption: bila caption tampil visual
   di figcaption, img alt kosong (dekoratif di dalam tombol ber-
   aria-label "Perbesar foto <judul>") agar pembaca layar tidak
   mendengar caption yang sama dua kali berturutan; alt deskriptif
   disimpan di data-cms-alt untuk lightbox. Tanpa caption visual,
   alt deskriptif tetap dipakai. */
function cmsGaleriAlt(title,caption,fallback){
 const cap=String(caption||'').trim().replace(/\s+/g,' ');
 const ttl=String(title||'').trim();
 if(cap&&cap.toLowerCase()!==ttl.toLowerCase()){
  let a=cap;
  if(ttl&&a.toLowerCase().startsWith(ttl.toLowerCase())&&/^[\s]*[\u2014\u2013:-]/.test(a.slice(ttl.length)))a=a.slice(ttl.length).replace(/^[\s\u2014\u2013:,-]+/,'').trim();
  const first=a.split(/(?<=[.!?])\s+/)[0]||a;
  a=first.length>=24?first:a;
  if(a.length>110)a=a.slice(0,110).replace(/\s+\S*$/,'').trim();
  if(a)return a.charAt(0).toUpperCase()+a.slice(1)}
 return String(fallback||ttl||'Foto galeri').trim().slice(0,110)}
/* fix70 alt katalog konsisten deskriptif natural: satu pola kalimat
   natural untuk semua kartu/detail/terkait/beranda/keranjang —
   tanpa awalan "Foto" dan tanpa "(Kategori)" yang terasa templat.
   Alt pemilik yang sudah deskriptif (>=40) tetap menang, hanya
   dinormalisasi awalan/kapital/titiknya agar seragam. Alt generik
   (nama saja) diganti "<Nama> \u2014 <detail deskripsi/spesifikasi>". */
function cmsProductAlt(x,imAlt){
 const name=String((x&&x.name)||'Produk').trim()||'Produk';
 const own=String(imAlt||'').trim().replace(/\s+/g,' ');
 const generic=!own||own.toLowerCase()===name.toLowerCase()
  ||own.toLowerCase()===('foto '+name).toLowerCase()
  ||own.toLowerCase()==='produk'||own.length<40;
 const finish=a=>{a=String(a||'').trim().replace(/\s+/g,' ');
  if(a.length>160)a=a.slice(0,160).replace(/\s+\S*$/,'').trim();
  a=a.charAt(0).toUpperCase()+a.slice(1);
  return /[.!?]$/.test(a)?a:a+'.'};
 if(!generic)return finish(own.replace(/^foto\s+/i,''));
 const clean=v=>String(v||'').replace(/\s+/g,' ').trim();
 let detail=clean(x&&x.desc).replace(/\s*(?:Cara pakai|Cara booking|Proses):.*$/i,'').trim();
 detail=(detail.split(/(?<=[.!?])\s+/)[0]||'').replace(/[.!?]+$/,'').trim();
 if(detail.length<24)detail=clean(x&&x.specContents).split(/[;]/)[0].trim();
 if(detail.length<24&&x&&(x.specHold||x.specShine))detail=[x.specHold,x.specShine].filter(Boolean).join(', ');
 const cat=clean(x&&x.cat);
 if(detail&&detail.toLowerCase()!==name.toLowerCase())
  return finish(name+' \u2014 '+detail.charAt(0).toLowerCase()+detail.slice(1));
 return finish(name+' \u2014 pilihan '+(cat?cat.toLowerCase():'produk')+' kami')}
function warrantyLink(doc,label){
 const a=doc.createElement('a');a.className='cms-warranty-link';
 a.href=CMS_BASE+'garansi';a.textContent=label||'Baca syarat lengkap →';
 a.setAttribute('aria-label','Baca syarat garansi dan pengembalian lengkap');
 /* fix76 target tautan garansi cukup besar: area sentuh >=44px
    (WCAG 2.2 AA minimum 24px), bukan tautan inline setinggi baris. */
 a.setAttribute('style','color:inherit;font-weight:900;text-decoration:underline;text-underline-offset:3px;white-space:nowrap;display:inline-flex;align-items:center;min-height:44px;padding:6px 6px;margin:0 -2px;box-sizing:border-box;vertical-align:middle');
 return a}
/* fix138 badge "Memuat foto" tidak menempel di foto yang sudah
   tampil: foto srcset bisa sudah terlihat (naturalWidth>0) walau
   kandidat besar belum complete / load belum terpicu, jadi pending
   disapu berkala begitu piksel pertama tampil. */
function cmsPendingSweep(root){(root||document).querySelectorAll('img.cms-img-pending').forEach(im=>{
 if(im.naturalWidth>0){im.classList.remove('cms-img-pending');im.classList.add('cms-img-loaded')}
 else if(im.complete&&im.currentSrc){im.classList.remove('cms-img-pending');im.classList.add('cms-img-error')}})}
function cmsMarkPending(img){img.classList.add('cms-img-pending');
 const done=()=>{img.classList.remove('cms-img-pending');img.classList.add('cms-img-loaded')};
 img.addEventListener('load',done,{once:true});
 img.addEventListener('error',()=>{img.classList.remove('cms-img-pending');img.classList.add('cms-img-error')},{once:true});
 if(img.naturalWidth>0)done();
 else if(img.complete&&img.src){img.classList.remove('cms-img-pending');img.classList.add('cms-img-error')}
 else{if(img.decode)img.decode().then(done).catch(()=>{});
  [120,400,1000,2500,5000].forEach(ms=>setTimeout(()=>{if(img.naturalWidth>0)done()},ms))}}
/* fix84 ringkasan garansi footer produk maks 7 hari sesuai syarat
   hasil pemeriksaan bukan pilihan bebas: teks pemilik lama yang
   berbunyi "sesuai pilihan Anda" dinormalisasi, klaim produk tanpa
   batas waktu ditambah batas maks 7 hari kalender sejak diterima;
   batas khusus pemilik yang sudah tertulis (mis. 1x24 jam kuliner)
   tetap menang dan tidak ditimpa. */
function normalizeWarrantyText(text){
 let t=String(text||'').replace(/\s+/g,' ').trim();
 t=t.replace(/sesuai pilihan (?:Anda|mu|pembeli|pelanggan)/gi,'sesuai syarat dan hasil pemeriksaan')
    .replace(/pilihan bebas (?:Anda|pembeli|pelanggan)/gi,'syarat dan hasil pemeriksaan')
    .replace(/\(bila stok tersedia\)/gi,'(bila stok tersedia dan klaim disetujui)');
 const _prodSeg=t.split(/;/).find(v=>/produk|sparepart/i.test(v))||'';
 if(_prodSeg&&!/maks[^;.]*?(?:hari|jam)|1\u00d724 jam|24 jam/i.test(_prodSeg))
  t=t.replace(/\.?$/,'')+'. Klaim produk maks 7 hari kalender sejak diterima, sesuai syarat dan hasil pemeriksaan.';
 else if(/diganti|uang kembali|diperbaiki/i.test(t)&&!/hasil pemeriksaan|sesuai syarat/i.test(t))
  t=t.replace(/\.?$/,'')+', sesuai syarat dan hasil pemeriksaan.';
 return t}
function warrantyTextFor(db,x){const st=(db&&db.settings)||{};
 let own=String(st.checkoutWarranty||'').replace(/[<>"']/g,'').trim().replace(/\s+/g,' ');
 if(own.length>2000)own=own.slice(0,2000).replace(/\s+\S*$/,'').trim(); /* fix131 garansi tampil utuh, tidak dipotong 300 */
 const t=themeOf(db||{},null);
 /* fix83 garansi detail sesuai konteks item: detail produk fisik
    hanya garansi produk (salah kirim/segel rusak), bukan garansi
    hasil potong/servis; detail layanan sebaliknya. Footer/beranda/
    katalog tetap ketentuan umum utuh. Teks pemilik tetap menang,
    hanya klausa konteks lain disaring di detail bila bisa dipisah. */
 if(x){
  /* fix133 paket layanan di tempat (Bundel Perawatan/Paket Gentleman)
     garansinya garansi layanan, bukan produk salah kirim/segel. */
  const svc=(typeof isServiceItem==='function')&&(isServiceItem(x)||((typeof isNonShippableItem==='function')&&isNonShippableItem(db,x)));
  if(own){
   const parts=own.split(/;\s*/).map(v=>v.trim()).filter(Boolean);
   if(parts.length>1){
    const svcRe=/hasil potong|sesudah potong|garansi servis|pekerjaan yang sama|layanan/i;
    const prodRe=/produk|sparepart|segel|salah kirim|pesanan salah/i;
    const keep=parts.filter(v=>svc?!prodRe.test(v)||svcRe.test(v):!svcRe.test(v)||prodRe.test(v));
    if(keep.length&&keep.length<parts.length)return normalizeWarrantyText(keep.join('; ').replace(/\.?$/,'.')+' Lapor via WhatsApp, sertakan foto/bukti.')}
   return normalizeWarrantyText(own)}
  if(t&&t.demo){
   if(t.niche==='barbershop')return svc
    ?'Garansi & pengembalian: hasil potong kurang rapi diperbaiki gratis maks 3 hari kalender sesudah potong \u2014 lapor via WhatsApp, sertakan foto hasil potong.'
    :'Garansi & pengembalian: produk salah kirim atau segel rusak diganti maks 7 hari kalender sejak diterima, sesuai syarat dan hasil pemeriksaan \u2014 lapor via WhatsApp, sertakan foto produk.';
   if(t.niche==='bengkel')return svc
    ?'Garansi & pengembalian: garansi servis 7 hari kalender untuk pekerjaan yang sama \u2014 lapor via WhatsApp, sertakan nota/foto.'
    :'Garansi & pengembalian: sparepart salah kirim atau rusak dari kami diganti maks 7 hari kalender sejak diterima, sesuai syarat dan hasil pemeriksaan \u2014 lapor via WhatsApp, sertakan nota/foto.';
   if(DEMO_WARRANTY[t.niche])return DEMO_WARRANTY[t.niche]}
  return svc
   ?'Garansi & pengembalian: ketentuan garansi layanan dikonfirmasi admin via WhatsApp sebelum pembayaran \u2014 tanyakan dulu agar jelas.'
   :'Garansi & pengembalian: ketentuan garansi produk dikonfirmasi admin via WhatsApp sebelum pembayaran \u2014 tanyakan dulu agar jelas.'}
 if(own)return normalizeWarrantyText(own);
 if(t&&t.demo&&DEMO_WARRANTY[t.niche])return DEMO_WARRANTY[t.niche];
 return 'Garansi & pengembalian: ketentuan garansi dan pengembalian dikonfirmasi admin via WhatsApp sebelum pembayaran \u2014 tanyakan dulu agar jelas.'}
/* fix83 penilaian pelanggan satu istilah + satu format di semua
   tempat (hero, ringkasan testimoni, katalog, detail, footer):
   "Penilaian pelanggan: \u2605 4,7/5 dari 6 testimoni pelanggan".
   Bukan berganti rating/ulasan/Penilaian Anda, bukan 4.7/5 titik. */
function penilaianFmt(v){return (Math.round(Number(v)*10)/10).toFixed(1).replace('.',',')+'/5'}
function penilaianPelangganText(db){
 const items=(typeof testiItems==='function')?testiItems(db||{}):[];
 if(!items.length)return 'Penilaian pelanggan: belum ada testimoni pelanggan';
 const avg=items.reduce((a,x)=>a+x.rating,0)/items.length;
 return 'Penilaian pelanggan: \u2605 '+penilaianFmt(avg)+' dari '+items.length+' testimoni pelanggan'}
function homeTitle(db,t){db=db||readDb()||{};t=themeOf(db,t);const st=db.settings||{};
 const site=brandName(db,t);
 let desc='';
 const stTitle=String(st.siteTitle||'').trim();
 if(stTitle.includes('—'))desc=stTitle.split('—').slice(1).join('—').trim();
 if(!desc)desc=String(st.tagline||'').trim();
 if(!desc||desc.toLowerCase()===site.toLowerCase())desc=NICHE_DESC[t&&t.niche]||NICHE_DESC.bawaan;
 return site+' — '+desc.slice(0,90)}
function saveThemeHint(t,db){try{if(!t||!t.niche)return;db=db||readDb()||{};const st=db.settings||{};
 const nb=NICHE_BRAND[t.niche]||NICHE_BRAND.bawaan;
 const promo=(t.niche!=='bawaan'&&typeof pluginOn==='function'&&pluginOn(db,'banner-promo','Banner Promo'))
  ?(String(st.promoText||'').trim()||'Promo spesial hari ini \u2014 chat kami untuk info terbaru.'):'';
 localStorage.setItem('cmsMasaanThemeHintV1',JSON.stringify({niche:String(t.niche),demo:!!t.demo,
  brand:brandName(db,t),mark:brandMark(db,t),title:homeTitle(db,t),t2:customField(t,0,2)||nb[2],waLabel:customField(t,0,3)||nb[3],
  topL:bizAddressText(db)||nb[4],topR:nb[5],promo:promo.slice(0,160),wa:String(st.wa||'').replace(/[^0-9]/g,'').slice(0,15),at:Date.now()}))}catch(e){}}
/* Versi template bawaan: naikkan bila HTML demo/kosong bawaan berubah.
   Akar bug publik 6a649b01: Impor Demo lama menyimpan salinan HTML di
   localStorage (t.html), jadi deploy template baru tidak pernah tampil
   di profil lama (gaya angka/pomade monogram/galeri duplikat bertahan).
   Sekarang tema bawaan SELALU memakai file template terbaru dari paket
   CMS; Custom pengguna (replacements + gambar section) tetap diterapkan
   di atasnya, tidak terhapus. HTML tersimpan hanya fallback bila fetch
   gagal. Cache raw lama V2 dibuang. */
const CMS_TPL_VERSION=19;
const CMS_TPL_CACHE='cmsMasaanTplCacheV14';
try{localStorage.removeItem('cmsMasaanTplCacheV2');localStorage.removeItem('cmsMasaanTplCacheV3');localStorage.removeItem('cmsMasaanTplCacheV4');localStorage.removeItem('cmsMasaanTplCacheV5');localStorage.removeItem('cmsMasaanTplCacheV6');localStorage.removeItem('cmsMasaanTplCacheV7');localStorage.removeItem('cmsMasaanTplCacheV8');localStorage.removeItem('cmsMasaanTplCacheV9');localStorage.removeItem("cmsMasaanTplCacheV10");localStorage.removeItem("cmsMasaanTplCacheV11");localStorage.removeItem("cmsMasaanTplCacheV12");localStorage.removeItem("cmsMasaanTplCacheV13")}catch(e){}
function isBuiltinTheme(t){
 if(!t||typeof t!=='object')return false;
 if(t.bawaan||t.id==='theme-bawaan')return true;
 if(!['kuliner','bengkel','barbershop','salon'].includes(t.niche))return false;
 const f=String(t.file||''),d=String(t.demoFile||'');
 return t.id==='theme-'+t.niche||/bawaan CMS/i.test(d)
  ||new RegExp('^template-'+t.niche+'-(kosong|demo)\\.zip').test(f)
  ||new RegExp('^template-'+t.niche+'-(kosong|demo)\\.zip').test(d);
}
function builtinTplFile(t){return t.niche==='bawaan'?'bawaan.html':t.niche+'-'+(t.demo?'demo':'kosong')+'.html'}
function activeTheme(){
 const db=readDb(),bawaan={id:'theme-bawaan',niche:'bawaan',name:'Template Bawaan',bawaan:true,replacements:[],sections:[]};
 if(!db||typeof db!=='object')return bawaan;
 const themes=Array.isArray(db.themes)?db.themes:[];
 const found=themes.find(t=>t&&t.id===db.activeTheme);
 if(found)return found;
 if(themes.length)return themes.find(t=>t&&t.id==='theme-bawaan')||themes.find(t=>t&&typeof t==='object')||bawaan;
 if(!db.defaultThemeAdded)return bawaan;
 return null;
}
function cleanTpl(html){
 /* Tanpa regex HTML: pola lama rawan ReDoS pada template besar dan
    tidak pernah cukup melawan XSS/mXSS. Pertahanan utama sanitizeDoc()
    berbasis DOM di bawah (script/link/meta berbahaya dibuang di sana). */
 return String(html||'');
}
const DANGEROUS_TAGS=new Set(['script','iframe','object','embed','form','base','frame','frameset',
 'applet','isindex','keygen','portal','fencedframe','math','noscript','template',
 'video','audio','source','track','param','menuitem']);
function safeFrontUrl(v,allowDataImg){
 const u=String(v||'').replace(/[\u0000-\u0020\u007f]/g,'');
 if(!u)return null;
 if(u.startsWith('#'))return u;
 if(u.startsWith('//')||u.startsWith('/\\')||u.includes('\\'))return null;
 if(/^(https?:\/\/|mailto:|tel:)/i.test(u))return u;
 if(/^(\/|\.\/|\.\.\/)/.test(u))return u;
 /* data:image/svg+xml hanya untuk <img> (placeholder template kosong):
    di konteks gambar script SVG tidak dieksekusi browser. */
 if(allowDataImg&&/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(u))return u;
 if(/^[a-z0-9][a-z0-9\-._~!$&'()*+,;=:@%]*(\/[a-z0-9\-._~!$&'()*+,;=:@%]*)*([?#].*)?$/i.test(u)
    &&!/^[a-z][a-z0-9+.-]*:/i.test(u))return u;
 return null;
}
function cssUnescape(v){
 return String(v||'').replace(/\\([0-9a-f]{1,6})\s?/gi,(m,h)=>{
  const n=parseInt(h,16);return n&&n<0x110000?String.fromCodePoint(n):''})
  .replace(/\\(.)/g,'$1');
}
function sanitizeStyleText(css){
 /* Batas keras + pola terbatas: CSS template raksasa/@import berulang
    tidak boleh membuat renderer menggantung (ReDoS). Escape CSS
    (mis. @\69mport, url(\6aavascript:...)) didekode dulu untuk
    deteksi, URL luar/dangerous dibuang, relatif & data:image tetap. */
 let out=String(css||'').slice(0,200000);
 /* Normalisasi escape ASCII dulu: @\69mport dan url(\6aavascript:...)
    harus terbaca sebagai @import/javascript sebelum dibuang. Escape
    non-ASCII (mis. tanda kutip tipografi) dipertahankan. */
 out=out.replace(/\\([0-9a-f]{1,6})\s?/gi,(m,h)=>{const n=parseInt(h,16);
  return n>0&&n<128?String.fromCharCode(n):m})
  .replace(/\\([a-zA-Z0-9!#$%&()*+,.:;<=>?@\[\]^_`{|}~-])/g,'$1');
 out=out.replace(/@(?:\\[0-9a-f]{1,6}\s?|\\.|[a-z-]){0,24}import\b[^;{]{0,500};?/gi,'');
 out=out.replace(/url\(\s*(?:"([^"]{0,2000})"|'([^']{0,2000})'|([^)]{0,2000}))\s*\)/gi,(m,dq,sq,raw)=>{
  const target=cssUnescape(dq||sq||raw||'').replace(/[\u0000-\u0020\u007f]/g,'');
  if(/^(?:https?:)?\/\//i.test(target)||/^(?:javascript|vbscript|data:(?!image\/(?:png|jpe?g|webp|gif);))/i.test(target)||target.includes('\\'))return 'url("")';
  return m;
 });
 /* behavior/-moz-binding/expression hanya dibuang sebagai deklarasi
    utuh (awal aturan sesudah { atau ;), BUKAN di dalam nama properti
    sah seperti scroll-behavior — pola lama memakan "behavior:smooth}"
    dan menelan aturan body{margin:0} sesudahnya. */
 out=out.replace(/(^|[;{])\s*(?:behavior|-moz-binding)\s*:[^;}]{0,500};?/gi,'$1')
  .replace(/(^|[;{])\s*expression\s*\([^;)}]{0,500}\)\s*;?/gi,'$1');
 return out;
}
function sanitizeDoc(doc){
 doc.querySelectorAll('*').forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='meta'){
   const he=(el.getAttribute('http-equiv')||'').toLowerCase();
   if(he&&he!=='content-type')el.remove();
   /* Meta robots bawaan tema (mis. noindex warisan demo Blogger) tidak
      boleh menimpa keputusan CMS: plugin SEO memasang index,follow,
      pratinjau/pencarian memasang noindex sendiri sesudahnya. */
   if((el.getAttribute('name')||'').toLowerCase()==='robots')el.remove();
   return;
  }
  if(tag==='link'){
   const rel=(el.getAttribute('rel')||'').toLowerCase();
   const href=safeFrontUrl(el.getAttribute('href'),true);
   if(!/^(icon|shortcut icon|apple-touch-icon)$/.test(rel)||!href)el.remove();
   else el.setAttribute('href',href);
   return;
  }
  if(DANGEROUS_TAGS.has(tag)){el.remove();return}
  if(tag==='animate'||tag==='set'||tag==='foreignobject'||tag==='handler'){el.remove();return}
 });
 doc.querySelectorAll('*').forEach(el=>{
  const tag=el.tagName.toLowerCase();
  [...el.attributes].forEach(attr=>{
   const name=attr.name.toLowerCase();
   const val=attr.value;
   if(name.startsWith('on')||name==='srcdoc'||name==='formaction'||name==='action'
      ||name==='background'||name==='poster'||name==='ping'||name==='manifest'
      ||name==='data'||name==='codebase'||name==='dynsrc'||name==='lowsrc'){
    el.removeAttribute(attr.name);return;
   }
   if(name==='href'||name==='xlink:href'||name==='src'||name==='cite'||name==='longdesc'){
    const allowImg=(tag==='img'&&name==='src');
    const ok=safeFrontUrl(val,allowImg);
    if(ok===null)el.removeAttribute(attr.name);else el.setAttribute(attr.name,ok);
    return;
   }
   if(name==='srcset'){
    const parts=val.split(',').map(x=>x.trim()).filter(Boolean);
    const okParts=parts.filter(part=>safeFrontUrl(part.split(/\s+/)[0],tag==='img')!==null);
    if(okParts.length)el.setAttribute('srcset',okParts.join(', '));
    else el.removeAttribute('srcset');
    return;
   }
   if(name==='style'){el.setAttribute('style',sanitizeStyleText(val));return}
   if(name==='target'&&val==='_blank')el.setAttribute('rel','noopener noreferrer');
   /* Anti DOM-clobbering: template tidak boleh memakai id/name/for
      awalan cms yang bisa menabrak form/plugin renderer sendiri. */
   if((name==='id'||name==='name'||name==='for')&&/^cms[-_]/i.test(val))el.removeAttribute(attr.name);
  });
  if(tag==='input'){
   const type=(el.getAttribute('type')||'text').toLowerCase();
   if(type!=='checkbox'&&type!=='radio')el.remove();
  }
  if(tag==='style')el.textContent=sanitizeStyleText(el.textContent);
  if(tag==='use'){
   const href=el.getAttribute('href')||el.getAttribute('xlink:href')||'';
   if(!href.startsWith('#'))el.remove();
  }
  if(tag==='image'){
   const href=el.getAttribute('href')||el.getAttribute('xlink:href')||'';
   if(!safeFrontUrl(href,true))el.remove();
  }
  if(tag==='a'&&el.getAttribute('target')==='_blank')
   el.setAttribute('rel','noopener noreferrer');
 });
 return doc;
}
const escHtml=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const normWs=v=>String(v||'').replace(/\s+/g,' ').replace(/\s+([,.!?;:])/g,'$1').trim();
/* Ganti teks HANYA di dalam satu region (header/section/footer), kemunculan
   pertama saja — judul "Judul di sini" di section lain tidak ikut berubah.
   Pencarian melewati tag pemisah (span/em/br) lewat peta simpul teks. */
function replaceInRegion(region,oldText,newText){
 if(!region||!oldText)return false;
 const needle=normWs(oldText);if(!needle)return false;
 const walker=document.createTreeWalker(region,NodeFilter.SHOW_TEXT);
 const nodes=[];let n;while((n=walker.nextNode()))nodes.push(n);
 let norm='';const map=[]; /* map[i]=[node,offset] untuk tiap karakter norm */
 nodes.forEach((node,ni)=>{
  const v=node.nodeValue;
  if(ni>0&&norm&&!/\s$/.test(norm)&&v&&!/^[\s,.!?;:]/.test(v)){norm+=' ';map.push([nodes[ni-1],nodes[ni-1].nodeValue.length])}
  for(let i=0;i<v.length;i++){
   const ch=v[i];
   if(/\s/.test(ch)){if(norm&&!/\s$/.test(norm)){norm+=' ';map.push([node,i])}}
   else if(',.!?;:'.includes(ch)&&/\s$/.test(norm)){norm=norm.slice(0,-1)+ch;map[map.length-1]=[node,i]}
   else{norm+=ch;map.push([node,i])}
  }
 });
 const at=norm.indexOf(needle);if(at<0)return false;
 const endAt=at+needle.length;
 const startNode=map[at][0],startOff=map[at][1];
 const endNode=map[endAt-1][0],endOff=map[endAt-1][1]+1;
 if(startNode===endNode){
  startNode.nodeValue=startNode.nodeValue.slice(0,startOff)+newText+startNode.nodeValue.slice(endOff);
 }else{
  startNode.nodeValue=startNode.nodeValue.slice(0,startOff)+newText;
  let clearing=false;
  nodes.forEach(node=>{
   if(node===startNode){clearing=true;return}
   if(node===endNode){node.nodeValue=node.nodeValue.slice(endOff);clearing=false;return}
   if(clearing)node.nodeValue='';
  });
 }
 return true;
}
function replaceAllText(root,oldText,newText){
 if(!root||!oldText||oldText===newText)return;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
 while((n=walker.nextNode())){if(n.nodeValue.includes(oldText))n.nodeValue=n.nodeValue.split(oldText).join(newText)}
}
function regionFor(doc,t,sectionIdx){
 const name=((t.sections||[])[sectionIdx]||[])[0]||'';
 if(name==='Header')return doc.querySelector('header')||doc.body;
 if(name==='Footer')return doc.querySelector('footer')||doc.body;
 const secs=doc.querySelectorAll('section');
 if(secs.length)return secs[Math.max(0,sectionIdx-1)]||secs[secs.length-1];
 return doc.querySelector('main')||doc.body; /* template bawaan satu halaman */
}

function customTarget(doc,t,sectionIdx,field,region){
 const name=((t.sections||[])[sectionIdx]||[])[0]||'';
 const q=sel=>region.querySelector(sel);
 if(name==='Header'){
  if(field===1)return q('.t1')||q('.brand b')||q('.brand strong')||q('b');
  if(field===2)return q('.t2');
  if(field===3)return q('a.btn')||q('.btn');
 }
 if(name==='Hero'){
  if(field===1)return q('h1')||q('h2');
  if(field===2)return q('p');
  if(field===3)return q('.hero-badge')||q('[class*=badge]')||q('[class*=price]')||q('[class*=harga]');
 }
 if(name==='Footer'){
  if(field===1)return q('.t1')||q('b')||q('strong');
  if(field===2)return q('p');
  if(field===3)return q('a.btn')||q('.btn');
 }
 if(field===1)return q('h2')||q('h1')||q('h3');
 if(field===2)return q('p');
 if(field===3)return q('[class*=price]')||q('[class*=harga]')||q('.badge')||q('[class*=badge]');
 return null;
}
function applyCustom(doc,t,r){
 const sectionIdx=r[2],field=r[3],newText=String(r[1]??'');
 const region=regionFor(doc,t,sectionIdx);
 const target=(typeof field==='number')?customTarget(doc,t,sectionIdx,field,region):null;
 if(target){target.textContent=newText;return true}
 if(replaceInRegion(region,r[0],newText))return true;
 /* Harga/label custom tanpa elemen bawaan: tampilkan, jangan hilang diam-diam. */
 if(field===3&&newText){
  const el=doc.createElement('span');el.className='cms-custom-label';
  el.setAttribute('style','display:inline-block;margin-top:10px;padding:7px 14px;border-radius:999px;background:#ffd23f;color:#171200;font-weight:800');
  el.textContent=newText;region.appendChild(el);return true;
 }
 return false;
}
function pluginOn(db,id,name){
 return (db.plugins||[]).some(p=>p&&p[2]&&(p[3]===id||String(p[0]||'').toLowerCase()===name.toLowerCase()));
}
/* Bisnis lokal: node schema LocalBusiness dari pengaturan SEO, divalidasi
   ulang di sini agar data tamper tidak pernah tampil ke Google. */
function localBusinessNode(st,siteName,base,desc,logoUrl){
 const clean=(v,max)=>String(v??'').replace(/[<>"']/g,'').trim().slice(0,max);
 const socials=[...new Set(String(st.bizSocials||'').split(/\r?\n/).map(x=>x.trim())
  .filter(x=>/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(x)&&x.length<=300))].slice(0,6);
 if(st.bizEnabled!=1)return socials.length?{'@type':'Organization','@id':base+'/#organization',name:siteName,url:base+'/',logo:logoUrl,sameAs:socials}:null;
 const address=clean(st.bizAddress,200),city=clean(st.bizCity,80);
 if(!address||!city)return null;
 const types=['LocalBusiness','Restaurant','AutoRepair','HairSalon','Store','ProfessionalService','HealthAndBeautyBusiness','HomeAndConstructionBusiness'];
 const node={'@type':types.includes(st.bizType)?st.bizType:'LocalBusiness','@id':base+'/#bisnis',
  name:siteName,url:base+'/',logo:logoUrl,image:logoUrl,
  address:{'@type':'PostalAddress',streetAddress:address,addressLocality:city,
   addressCountry:/^[A-Za-z]{2}$/.test(String(st.bizCountry||'').trim())?String(st.bizCountry).trim().toUpperCase():'ID'}};
 const region=clean(st.bizRegion,80);if(region)node.address.addressRegion=region;
 const postal=String(st.bizPostal||'').trim();
 if(/^[A-Za-z0-9][A-Za-z0-9 -]{2,11}$/.test(postal))node.address.postalCode=postal;
 if(desc)node.description=clean(desc,300);
 let phone=String(st.bizPhone||'').replace(/[^0-9]/g,'');
 if(phone.length<9)phone=String(st.wa||'').replace(/[^0-9]/g,'');
 if(phone.length>=9&&phone.length<=15)node.telephone='+'+phone;
 const email=String(st.bizEmail||'').trim();
 if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))node.email=email;
 const timeOk=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v||''));
 if(timeOk(st.bizOpen)&&timeOk(st.bizClose)&&st.bizOpen!==st.bizClose){
  const dayMap={'Mo-Fr':['Monday','Tuesday','Wednesday','Thursday','Friday'],
   'Mo-Sa':['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],
   'Mo-Su':['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],
   'Tu-Su':['Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']};
  node.openingHoursSpecification={'@type':'OpeningHoursSpecification',
   dayOfWeek:dayMap[_bh.days]||dayMap['Mo-Sa'],opens:_bh.open.replace('.',':'),closes:_bh.close.replace('.',':')}}
 const lat=parseFloat(st.bizLat),lng=parseFloat(st.bizLng);
 if(String(st.bizLat??'').trim()!==''&&String(st.bizLng??'').trim()!==''&&
  Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180){
  node.geo={'@type':'GeoCoordinates',latitude:lat,longitude:lng};
  node.hasMap='https://www.google.com/maps?q='+lat+','+lng}
 if(['Rp','RpRp','RpRpRp','RpRpRpRp'].includes(st.bizPrice))node.priceRange=st.bizPrice;
 if(socials.length)node.sameAs=socials;
 return node}
/* OG/Twitter halaman publik harus ikut halaman itu, bukan tertinggal
   judul/URL beranda dari plugin SEO. Dipakai arsip + semua modul. */
/* fix69 meta description + OG semua rute SATU sumber: tepat satu
   description/og:/twitter: per kunci (duplikat tema/plugin dibuang),
   description tidak kosong, og:image absolut (gambar rute bila ada,
   selain itu logo situs) + og:image:alt + og:site_name. */
function syncSocialMeta(doc,title,desc,url,img,imgAlt){
 title=String(title||'').trim()||brandName();
 desc=String(desc||'').replace(/\s+/g,' ').trim().slice(0,300)||title;
 url=String(url||location.origin+'/');
 const abs=v=>{v=String(v||'').trim();if(!v)return'';
  try{return new URL(v,location.origin).href}catch(e){return''}};
 let image=abs(img);
 if(!image){const cur=doc.head.querySelector('meta[property="og:image"]');
  image=abs(cur&&cur.getAttribute('content'))}
 if(!image||/^data:/i.test(image))image=location.origin+'/assets/logo-a.png';
 const set=(sel,attrs,val)=>{const all=[...doc.head.querySelectorAll(sel)];
  let e=all[0];all.slice(1).forEach(x=>x.remove());
  if(!e){e=doc.createElement('meta');Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));doc.head.appendChild(e)}
  e.setAttribute('content',val);return e};
 set('meta[name="description"]',{name:'description'},desc);
 set('meta[property="og:type"]',{property:'og:type'},'website');
 set('meta[property="og:site_name"]',{property:'og:site_name'},brandName());
 set('meta[property="og:title"]',{property:'og:title'},title);
 set('meta[property="og:description"]',{property:'og:description'},desc);
 set('meta[property="og:url"]',{property:'og:url'},url);
 set('meta[property="og:image"]',{property:'og:image'},image);
 set('meta[property="og:image:alt"]',{property:'og:image:alt'},(()=>{let _oa=String(imgAlt||title).trim();if(_oa.length>180)_oa=_oa.slice(0,180).replace(/\s+\S*$/,'').trim();return _oa})());
 set('meta[name="twitter:card"]',{name:'twitter:card'},'summary_large_image');
 set('meta[name="twitter:title"]',{name:'twitter:title'},title);
 set('meta[name="twitter:description"]',{name:'twitter:description'},desc);
 set('meta[name="twitter:image"]',{name:'twitter:image'},image);
}
function siteNoindex(db){return !!db&&!!db.settings&&db.settings.searchVisibility==='noindex'}
function applyRobotsMeta(doc,db,forced){
 doc.head.querySelectorAll('meta[name="robots"]').forEach(e=>e.remove());
 const m=doc.createElement('meta');m.name='robots';
 m.content=forced||(siteNoindex(db)?'noindex,nofollow':'index,follow,max-image-preview:large');
 doc.head.appendChild(m);return m;
}
function applyPlugins(doc,db){
 const _simple=isBawaanHome();
 const _preview=!!(window.__cmsArticle&&window.__cmsArticle.preview);
 /* Tepat satu meta robots publik, ditentukan setting CMS — bukan
    template (sudah dibuang sanitizer) dan bukan plugin SEO. */
 applyRobotsMeta(doc,db,_preview?'noindex,nofollow':null);
 const st=db.settings||{};
 const siteName=brandName().trim();
 const base=/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(String(st.domain||''))?('https://'+st.domain):location.origin;
 const _t69=themeOf(db,null);const desc=String(st.siteDesc||'').trim()||String(st.tagline||'').trim()||((NICHE_DESC[_t69&&_t69.niche]||NICHE_DESC.bawaan)+' — '+siteName+'.');
 const _siteLogo=applySiteLogo(doc,db);applyVerification(doc,db);
 /* fix69 meta beranda selalu lengkap walau plugin SEO mati; rute
    dalam menimpa lewat syncSocialMeta masing-masing sesudah ini. */
 if(!window.__cmsArticle&&!window.__cmsArchive&&!window.__cmsCatalog&&!window.__cmsProduct&&!window.__cmsAgenda&&!window.__cmsFaq&&!window.__cmsPrivasi&&!window.__cmsTesti&&!window.__cmsTestiDetail&&!window.__cmsGaleri&&!window.__cmsTim&&!window.__cmsPortofolio&&!window.__cmsOpini&&!window.__cmsRedaksi&&!window.__cmsKursus&&!window.__cmsUnknown){
  doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
  const _can=doc.createElement('link');_can.rel='canonical';_can.href=base+'/';doc.head.appendChild(_can);
  const _himg=doc.querySelector('main img[src^="http"],section img[src^="http"],img[src^="/assets/templates/"]');
  syncSocialMeta(doc,homeTitle(db,_t69),desc,base+'/',_himg&&_himg.getAttribute('src'),_himg&&_himg.alt)}
 const addMeta=(attrs)=>{const m=doc.createElement('meta');Object.entries(attrs).forEach(([k,v])=>m.setAttribute(k,v));doc.head.appendChild(m);return m};
 if(pluginOn(db,'seo-pro','SEO Pro')){
  doc.head.querySelectorAll('link[rel="canonical"],meta[property^="og:"],meta[name^="twitter:"],script[data-cms-plugin="seo-pro"]').forEach(e=>e.remove());
  const can=doc.createElement('link');can.rel='canonical';can.href=base+'/';doc.head.appendChild(can);
  const rss=doc.createElement('link');rss.rel='alternate';rss.type='application/rss+xml';
  rss.title=siteName+' — Artikel Terbaru';rss.href=base+'/feed.xml';doc.head.appendChild(rss);
  if(st.keywords)addMeta({name:'keywords',content:String(st.keywords)});
  if(!db.seo||db.seo.og!==0){addMeta({property:'og:type',content:'website'});addMeta({property:'og:site_name',content:siteName});
  addMeta({property:'og:title',content:String(st.siteTitle||siteName)});addMeta({property:'og:description',content:desc});
  addMeta({property:'og:url',content:base+'/'});
  const img=doc.querySelector('img[src^="http"]');const ogImg=img?img.src:(/^https:\/\//i.test(_siteLogo.src)?_siteLogo.src:base+'/assets/logo-a.png');
  addMeta({property:'og:image',content:ogImg});addMeta({name:'twitter:image',content:ogImg});
  addMeta({name:'twitter:card',content:'summary_large_image'});addMeta({name:'twitter:title',content:String(st.siteTitle||siteName)});
  addMeta({name:'twitter:description',content:desc});}
  if(!db.seo||db.seo.schema!==0){const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='seo-pro';
  const _logoUrl=/^https:\/\//i.test(_siteLogo.src)?_siteLogo.src:base+'/assets/logo-a.png';
  const _biz=localBusinessNode(st,siteName,base,desc,_logoUrl);
  ld.textContent=JSON.stringify({'@context':'https://schema.org','@graph':[
   {'@type':'WebSite',name:siteName,url:base+'/',description:desc},
   _biz||{'@type':'Organization',name:siteName,url:base+'/',logo:_logoUrl}]}).replace(/<\//g,'<\\/');
  doc.head.appendChild(ld);}
 }
 if(pluginOn(db,'adsense','AdSense')&&!_preview){
  const pub=String(st.adsensePub||'').trim(),slot=String(st.adsenseSlot||'').trim();
  /* Belum ada Publisher ID asli = tidak ada kotak/label kosong di
     publik. Slot hanya dirender bila kode iklan valid. */
  /* Publisher + Slot ID dua-duanya wajib valid; slot belum diisi =
     tidak ada iframe Advertisement kosong di publik. */
  if(/^ca-pub-\d{10,}$/.test(pub)&&/^\d{6,}$/.test(slot)){
   const wrap=doc.createElement('div');wrap.dataset.cmsPlugin='adsense-slot';
   /* Sembunyi sampai iklan benar-benar terisi (data-ad-status=filled):
      iklan kosong/unfilled tidak menyisakan kotak Advertisement. */
   wrap.setAttribute('style','display:none;max-width:1140px;margin:18px auto;padding:0 20px;text-align:center;box-sizing:border-box');
   const ins=doc.createElement('ins');ins.className='adsbygoogle';ins.style.cssText='display:block;min-height:90px;width:100%';
   ins.setAttribute('data-ad-client',pub);
   ins.setAttribute('data-ad-slot',slot);
   ins.setAttribute('data-ad-format','auto');ins.setAttribute('data-full-width-responsive','true');
   wrap.appendChild(ins);
   const first=doc.querySelector('section');
   if(first&&first.parentNode)first.parentNode.insertBefore(wrap,first.nextSibling);else doc.body.appendChild(wrap);
  }
 }
 if(pluginOn(db,'analitik-ga4','Analitik GA4')&&!_preview){
  const ga=String(st.gaId||'').trim();
  if(/^G-[A-Z0-9]{6,}$/i.test(ga)){
   const sc=doc.createElement('script');sc.async=true;sc.dataset.cmsPlugin='analitik-ga4';
   sc.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(ga);doc.head.appendChild(sc);
   const init=doc.createElement('script');
   init.textContent="window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',"+JSON.stringify(ga)+");";
   doc.head.appendChild(init);
  }
 }
 if(pluginOn(db,'kecepatan','Kecepatan')){
  doc.querySelectorAll('img').forEach((img,i)=>{
   img.decoding='async';
   /* fix52: thumbnail katalog/galeri + gambar eager/high yang sudah
      diprioritaskan builder TIDAK diturunkan jadi lazy/low — itu
      penyebab thumbnail muat lambat/kotak kosong di publik. */
   const _prio=img.loading==='eager'||img.getAttribute('fetchpriority')==='high'
    ||!!img.closest('.cms-catalog-card,.cms-galeri-item,.cms-related-card,.cms-home-article-card,.cms-archive-card,.cms-product-media');
   if(i===0||_prio){img.loading='eager';
    if(i===0||img.getAttribute('fetchpriority')==='high')img.setAttribute('fetchpriority','high');
    else if(img.getAttribute('fetchpriority')==='low')img.setAttribute('fetchpriority','auto')}
   else{img.loading='lazy';img.setAttribute('fetchpriority','low')}
  });
 }
 if(pluginOn(db,'anti-spam','Anti Spam & Keamanan')){
  addMeta({name:'referrer',content:'strict-origin-when-cross-origin'});
  doc.querySelectorAll('a[target="_blank"]').forEach(a=>{a.rel='noopener noreferrer'});
 }
 let wa=String(st.wa||'').replace(/[^0-9]/g,'');
 if(wa.length<9){const m=doc.body.innerHTML.match(/wa\.me\/(\d{9,15})/);if(m)wa=m[1]}
 if(!_simple&&pluginOn(db,'banner-promo','Banner Promo')){
  /* fix114 banner promo bisa ditutup pengunjung (sebelumnya
     menempel terus tanpa tombol tutup); tertutup diingat selama
     sesi browser yang sama, promo baru tampil lagi. */
  const _promoText=(String(st.promoText||'').trim()||'Promo spesial hari ini — tanya via WhatsApp');
  let _promoKey='cmsPromoClosedV1:'+_promoText;
  let _promoClosed=false;try{_promoClosed=sessionStorage.getItem(_promoKey)==='1'}catch(e){}
  if(!_promoClosed){
   const bar=doc.createElement('div');bar.dataset.cmsPlugin='banner-promo';
   bar.setAttribute('style','position:relative;z-index:1;display:flex;align-items:center;gap:6px;box-sizing:border-box;background:#1b2c4d;color:#ffd23f;text-align:center;padding:5px 8px 5px 18px;margin:0;width:100%;max-width:none;border-radius:0;border:0;box-shadow:none;line-height:1.45;font-weight:800;font-family:system-ui,sans-serif');
   const _plink=doc.createElement(wa.length>=9?'a':'span');
   if(wa.length>=9){_plink.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+siteName+', saya mau info promo hari ini.');_plink.target='_blank';_plink.rel='noopener noreferrer';_plink.setAttribute('aria-label','Tanya promo hari ini via WhatsApp')}
   _plink.setAttribute('style','flex:1 1 auto;min-width:0;color:inherit;text-decoration:none;padding:6px 0;box-sizing:border-box');
   _plink.textContent=_promoText+(wa.length>=9?' \u2192':'');bar.appendChild(_plink);
   const _pclose=doc.createElement('button');_pclose.type='button';_pclose.className='cms-promo-close';
   _pclose.textContent='\u00d7';_pclose.setAttribute('aria-label','Tutup banner promo');
   _pclose.setAttribute('style','flex:0 0 auto;width:44px;height:44px;min-height:44px;border:0;border-radius:12px;background:transparent;color:inherit;font-size:24px;line-height:1;cursor:pointer;padding:0');
   _pclose.addEventListener('click',()=>{try{sessionStorage.setItem(_promoKey,'1')}catch(e){}bar.remove();dispatchEvent(new Event('resize'))});
   bar.appendChild(_pclose);doc.body.insertBefore(bar,doc.body.firstChild);
  }
 }
 if(!_simple&&pluginOn(db,'form-whatsapp','Form WhatsApp')&&wa.length>=9){
  const a=doc.createElement('a');a.dataset.cmsPlugin='form-whatsapp';
  a.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+siteName+', saya mau bertanya.');
  a.target='_blank';a.rel='noopener noreferrer';a.textContent='Chat via WhatsApp';
  a.setAttribute('style','position:fixed !important;right:20px !important;left:auto !important;bottom:84px !important;top:auto !important;z-index:2147483000 !important;max-width:calc(100vw - 40px);box-sizing:border-box;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);padding:13px 18px;border:0;border-radius:14px;font-weight:800;text-decoration:none;box-shadow:none;font-family:system-ui,sans-serif');
  doc.body.appendChild(a);
 }
 if(!_simple&&pluginOn(db,'booking-katalog-wa','Booking & Katalog WA')&&wa.length>=9){
  doc.querySelectorAll('a').forEach(a=>{
   const txt=(a.textContent||'').trim();
   if(/booking|pesan|order|reservasi/i.test(txt)&&(!a.getAttribute('href')||a.getAttribute('href')==='#')){
    a.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+siteName+', saya mau '+txt.toLowerCase()+'.');
    a.target='_blank';a.rel='noopener noreferrer';a.dataset.cmsPlugin='booking-katalog-wa';
   }
  });
 }
 if(!_simple&&pluginOn(db,'tombol-ke-atas','Tombol ke Atas')){
  const b=doc.createElement('button');b.type='button';b.dataset.cmsPlugin='tombol-ke-atas';b.textContent='↑ Atas';
  b.setAttribute('style','position:fixed;right:20px;bottom:calc(24px + env(safe-area-inset-bottom));z-index:9999;border:0;background:#16233c;color:#fff;min-height:48px;padding:11px 15px;border-radius:999px;font-weight:800;cursor:pointer;box-shadow:none;opacity:0;visibility:hidden;transform:translateY(10px);pointer-events:none;transition:opacity .25s ease,transform .25s ease,visibility .25s');b.setAttribute('aria-hidden','true');b.tabIndex=-1;
  b.setAttribute('onclick','try{history.replaceState(null,"",location.pathname+location.search)}catch(e){}window.scrollTo({top:0,behavior:"smooth"})');doc.body.appendChild(b);
 }
 if(!_simple&&pluginOn(db,'aksesibilitas','Aksesibilitas')){
  const wrap=doc.createElement('div');wrap.dataset.cmsPlugin='aksesibilitas';
  wrap.setAttribute('style','position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:9999;display:flex;gap:6px');
  [['A−',-1],['A+',1]].forEach(([label,delta])=>{
   const b=doc.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label','Ukuran huruf '+label);
   b.setAttribute('style','border:0;background:#fff;color:#16233c;min-width:44px;min-height:44px;padding:10px 13px;border-radius:999px;font-weight:800;cursor:pointer;box-shadow:none');
   b.setAttribute('onclick','document.documentElement.style.fontSize=(parseFloat(getComputedStyle(document.documentElement).fontSize)+('+(delta*2)+'))+"px"');
   wrap.appendChild(b);
  });doc.body.appendChild(wrap);
 }
 if(!_simple&&pluginOn(db,'galeri-lightbox','Galeri Lightbox')){
  doc.querySelectorAll('img').forEach(img=>{img.dataset.cmsPlugin='galeri-lightbox';img.style.cursor='zoom-in';
   img.setAttribute('onclick','var o=document.createElement("div");o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px";o.onclick=function(){o.remove();document.body.classList.remove("cms-lightbox-open")};var i=document.createElement("img");i.src=this.src;i.alt=this.alt;i.style.cssText="max-width:100%;max-height:100%;border-radius:16px";o.appendChild(i);document.body.classList.add("cms-lightbox-open");document.body.appendChild(o)')});
 }
 if(!_simple&&pluginOn(db,'faq-accordion','FAQ Accordion')){
  /* fix88 FAQ jawaban tampil terbuka tertutup benar: summary di
     dalam <details> buka/tutupnya bawaan browser — plugin lama
     menyembunyikan jawaban (nextElementSibling) tepat saat summary
     diklik, jadi details terbuka tetapi jawaban tidak terlihat.
     Summary kini hanya menyinkronkan aria-expanded dan memastikan
     jawaban tidak disembunyikan inline; h3 (tanpa details) tetap
     toggle jawaban + aria-expanded yang jujur. */
  doc.querySelectorAll('#faq summary,.faq summary,.cms-faq-item summary').forEach(h=>{
   h.dataset.cmsPlugin='faq-accordion';h.style.cursor='pointer';
   const det=h.closest('details');
   h.setAttribute('aria-expanded',det&&det.open?'true':'false');
   [...(det?det.children:[])].forEach(el=>{if(el!==h&&el.style)el.style.removeProperty('display')});
   h.setAttribute('onclick','var s=this;setTimeout(function(){var d=s.parentElement;s.setAttribute("aria-expanded",d&&d.open?"true":"false");if(d)[].forEach.call(d.children,function(el){if(el!==s&&el.style)el.style.removeProperty("display")})},0)')});
  doc.querySelectorAll('#faq h3,.faq h3').forEach(h=>{h.dataset.cmsPlugin='faq-accordion';h.style.cursor='pointer';
   const n=h.nextElementSibling;
   h.setAttribute('aria-expanded',n&&n.style.display==='none'?'false':'true');
   h.setAttribute('onclick','var n=this.nextElementSibling;if(n){var open=n.style.display==="none";n.style.display=open?"":"none";this.setAttribute("aria-expanded",open?"true":"false")}')});
 }
 /* CSS kustom admin: dimuat paling akhir agar menang atas tema/plugin.
    Disanitasi sama seperti CSS tema: @import & URL luar dibuang. */
 const _cc=String(st.customCss||'').slice(0,20000);
 if(_cc.trim()){
  doc.head.querySelectorAll('style[data-cms-custom-css]').forEach(e=>e.remove());
  const cs=doc.createElement('style');cs.dataset.cmsCustomCss='1';
  cs.textContent=sanitizeStyleText(_cc.replace(/<\/(style|script)[^>]*>/gi,''));
  doc.head.appendChild(cs);
 }
}

/* ===== Menu custom dari admin (Menu Header + Menu Bawah Mobile) =====
   Pilihan mode per menu (menu Menu di admin):
   - "gabung" (bawaan): item custom DITAMBAHKAN ke navigasi bawaan tema,
     navigasi bawaan tidak hilang; duplikat label+URL dilewati.
   - "ganti": item custom menggantikan navigasi bawaan — hanya bila admin
     memang memilihnya sendiri.
   Menu kosong = navigasi bawaan tema tetap dipakai. Ikon SVG + kelas
   "hot" menu bawah dipertahankan agar tampilan tema tidak rusak. */
function cleanMenuItems(items){
 if(!Array.isArray(items))return [];
 /* Kolom ketiga 1 = anak menu (submenu) dari menu utama di atasnya;
    nilai lain = menu utama. Anak yatim di awal naik jadi menu utama. */
 let seenTop=false;
 return items.filter(m=>Array.isArray(m)&&String(m[0]||'').trim())
  .slice(0,24).map(m=>{const depth=(m[2]===1||m[2]==='1')&&seenTop?1:0;
   if(!depth)seenTop=true;
   let url=safeFrontUrl(m[1]);
   /* fix99 menu FAQ selalu ke halaman /faq, bukan jangkar #faq. */
   if(url&&/(^|\/)#faq$/i.test(url)&&/faq/i.test(String(m[0])))url=CMS_BASE+'faq';
   if(!url||url==='#'){const lb=String(m[0]).trim().toLowerCase();
    url=/beranda|home/.test(lb)?CMS_BASE:/artikel|blog/.test(lb)?CMS_BASE+'artikel'
     :/katalog|produk|menu|harga|layanan/.test(lb)?CMS_BASE+'katalog'
     :/faq/.test(lb)?CMS_BASE+'faq':/galeri/.test(lb)?CMS_BASE+'galeri':''}
   return url?[String(m[0]).trim().slice(0,80),url,depth]:null}).filter(Boolean);
}
function ensureSubmenuStyle(doc){
 if(doc.getElementById('cms-submenu-style'))return;
 const st=doc.createElement('style');st.id='cms-submenu-style';
 st.textContent='.cms-has-sub{position:relative;display:inline-flex;align-items:center;gap:2px}'
 +'.cms-sub-toggle{background:none;border:0;cursor:pointer;color:inherit;font:inherit;font-size:.85em;line-height:1;padding:6px 4px;border-radius:999px;min-width:44px;min-height:44px;display:inline-grid;place-items:center;flex:none}'
 +'.cms-submenu{display:none;position:absolute;top:calc(100% + 10px);left:0;min-width:210px;max-width:min(300px,86vw);background:#fff;color:#16233c;border:1px solid #e7dfc8;border-radius:18px;box-shadow:none;padding:8px;z-index:9999}'
 +'.cms-submenu a{display:flex;align-items:center;min-height:44px;padding:10px 14px;border-radius:12px;color:#16233c !important;text-decoration:none;font-weight:700;white-space:normal}'
 +'.cms-submenu a:hover,.cms-submenu a:focus{background:#fdf6e0}'
 +'.cms-has-sub.open .cms-submenu,.cms-has-sub:focus-within .cms-submenu{display:block}'
 +'.cms-has-sub.cms-force-closed .cms-submenu{display:none !important}'
 +'@media(hover:hover) and (min-width:821px){.cms-has-sub:hover .cms-submenu{display:block}}'
 +'@media(max-width:820px){.cms-has-sub{display:flex;flex-wrap:wrap;width:100%}.cms-submenu{position:static;width:100%;min-width:0;max-width:none;box-shadow:none;border:0;background:transparent;padding:2px 0 6px 20px}}';
 doc.head.appendChild(st);
}
function fillCustomNav(doc,nav,items,bottom,replace){
 const old=[...nav.querySelectorAll(':scope > a')];
 const keyOf=(label,href)=>{let h=String(href||'').trim().toLowerCase().replace(/^\.\//,'');if(h&&!/^(https?:|#|mailto:|tel:)/.test(h)&&h[0]!=='/')h='/'+h;return String(label||'').trim().toLowerCase()+'|'+h.replace(/\/$/,'')};
 const seen=new Set(replace?[]:old.map(a=>keyOf(a.textContent,a.getAttribute('href'))));
 if(replace)nav.innerHTML='';
 let lastTop=null,lastSub=null;
 items.forEach((m,i)=>{
  const isChild=!bottom&&m[2]===1&&lastTop;
  if(!isChild&&seen.has(keyOf(m[0],m[1])))return; /* jangan dobel dengan navigasi bawaan */
  seen.add(keyOf(m[0],m[1]));
  const a=doc.createElement('a');
  a.href=m[1];a.dataset.cmsCustomMenu=bottom?'bottom':'header';if(!bottom)a.style.whiteSpace='nowrap';
  if(/^https?:\/\//i.test(m[1])){a.target='_blank';a.rel='noopener noreferrer'}
  const prev=old[i]||old[old.length-1];
  if(bottom&&prev){
   if(prev.className)a.className=prev.className.replace(/\bhot\b/g,'').trim();
   const icon=prev.querySelector('svg,img');
   if(icon)a.appendChild(icon.cloneNode(true));
  }
  a.appendChild(doc.createTextNode(m[0]));
  if(isChild){
   /* Anak menu masuk dropdown menu utama tepat di atasnya. */
   ensureSubmenuStyle(doc);
   if(!lastSub){
    const wrap=doc.createElement('span');wrap.className='cms-has-sub';
    nav.insertBefore(wrap,lastTop);wrap.appendChild(lastTop);
    const tog=doc.createElement('button');tog.type='button';tog.className='cms-sub-toggle';
    tog.textContent='▾';tog.setAttribute('aria-haspopup','true');tog.setAttribute('aria-expanded','false');
    tog.dataset.cmsSubLabel=lastTop.textContent.trim();
    tog.setAttribute('aria-label','Buka submenu '+lastTop.textContent.trim());
    lastSub=doc.createElement('span');lastSub.className='cms-submenu';
    lastSub.id='cmsSubmenu-'+Math.random().toString(36).slice(2,8);
    tog.setAttribute('aria-controls',lastSub.id);
    tog.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();
     const open=wrap.classList.toggle('open');if(open)wrap.classList.remove('cms-force-closed');tog.setAttribute('aria-expanded',open?'true':'false');
     tog.setAttribute('aria-label',(open?'Tutup submenu ':'Buka submenu ')+tog.dataset.cmsSubLabel)});
    wrap.appendChild(tog);wrap.appendChild(lastSub);
    nav.style.overflow='visible';
    const hdr=nav.closest('header');if(hdr)hdr.style.overflow='visible';
   }
   a.dataset.cmsSubmenu='1';lastSub.appendChild(a);return;
  }
  nav.appendChild(a);lastTop=a;lastSub=null;
 });
 nav.dataset.cmsCustomMenu=bottom?'bottom':'header';
 nav.dataset.cmsMenuMode=replace?'ganti':'gabung';
}

/* Nav situs seragam Beranda/Artikel/Katalog: header, footer, menu bawah
   mobile — semua halaman publik termasuk beranda, detail, pencarian.
   Mode menu "ganti" pilihan pemilik tetap dihormati untuk header/bawah. */
/* fix100 FAQ menu utama situs (header/footer), bukan tersembunyi
   di Lainnya — halaman /faq 10 pertanyaan mudah ditemukan. */
function siteNavLinks(){return [['Beranda',CMS_BASE],['Artikel',CMS_BASE+'artikel'],['Katalog',CMS_BASE+'katalog'],['Testimoni',CMS_BASE+'testimoni'],['Galeri',CMS_BASE+'galeri'],['FAQ',CMS_BASE+'faq']]}
function activeNavKey(){
 let path='';try{path=decodeURIComponent(location.pathname)}catch(e){path=location.pathname}
 if(CMS_BASE!=='/'&&path.startsWith(CMS_BASE))path=path.slice(CMS_BASE.length);
 path=path.replace(/^\/+|\/+$/g,'').toLowerCase();
 if(!path||path==='index.html')return CMS_BASE;
 const first=path.split('/')[0];
 if(['artikel','blog','kategori','tag','penulis','cari'].includes(first)||window.__cmsArchive||window.__cmsArticle)return CMS_BASE+'artikel';
 if(first==='katalog'||window.__cmsCatalog||window.__cmsProduct)return CMS_BASE+'katalog';
 if(first==='testimoni'||window.__cmsTesti)return CMS_BASE+'testimoni';
 if(first==='galeri'||window.__cmsGaleri)return CMS_BASE+'galeri';
 if(first==='faq'||window.__cmsFaq)return CMS_BASE+'faq';
 return '';
}
function normNavHref(h){h=String(h||'').trim();
 if(h==='./'||h==='.'||h==='')return CMS_BASE;
 if(!/^(https?:|#|mailto:|tel:|\/)/i.test(h))h=CMS_BASE+h.replace(/^\.\//,'');
 return h.replace(/\/$/,'')||'/';}
function markActiveNav(doc){
 let active=activeNavKey();
 const _hash=(location.hash||'').replace('#','').toLowerCase();
 const _hashMap={galeri:'galeri',testimoni:'testimoni',katalog:'katalog',harga:'katalog',paket:'katalog','paket-gentleman':'katalog',gaya:'katalog',menu:'katalog',layanan:'katalog',artikel:'artikel'};
 if(_hashMap[_hash])active=CMS_BASE+_hashMap[_hash];
 doc.querySelectorAll('header nav a,footer nav a,nav.bnav a,.cms-footer-nav a').forEach(a=>{
  const h=(a.getAttribute('href')||'').trim();
  if(_hash&&(h==='#'+_hash||h===CMS_BASE+'#'+_hash||h==='/'+'#'+_hash))a.dataset.cmsAnchorActive='1';else delete a.dataset.cmsAnchorActive});
 if(!doc.getElementById('cms-nav-active-style')){const st=doc.createElement('style');st.id='cms-nav-active-style';
  /* Penanda aktif sama jelasnya di header, footer, dan menu bawah:
     tebal + garis bawah 3px + latar pil emas lembut di footer/bawah.
     Padding pil disiapkan di semua tautan footer agar tidak bergeser. */
  st.textContent='.cms-nav-active{font-weight:900 !important;text-decoration:underline !important;text-decoration-thickness:3px !important;text-underline-offset:5px}'
  +'nav.bnav a.cms-nav-active{background:rgba(255,210,63,.32) !important;border-radius:14px}'
  +'.cms-footer-nav a.cms-nav-active{background:rgba(255,210,63,.28);border-radius:999px}'
  +'footer nav a.cms-nav-active{background:rgba(255,210,63,.22);border-radius:999px}';
  doc.head.appendChild(st)}
 const key=active?active.replace(/\/$/,'')||'/':'';
 /* SATU aktif persisten per wilayah nav: jangkar section menang atas
    tautan situs (Katalog tidak ikut aktif saat section Gaya aktif),
    footer sama persis header, menu bawah satu. */
 const _regions=[[...doc.querySelectorAll('header nav a')],
  [...doc.querySelectorAll('footer nav a,.cms-footer-nav a')],
  [...doc.querySelectorAll('nav.bnav a')]];
 const _score=a=>{const h=(a.getAttribute('href')||'').trim(),t=(a.textContent||'').trim().toLowerCase();
  if(a.dataset.cmsAnchorActive)return 3;
  if(window.__cmsTesti&&(/testimoni/i.test(h)||t==='testimoni'))return 2;
  if(window.__cmsGaleri&&(/\/galeri\/?($|[?#])/i.test(h)||t==='galeri'))return 2;
  if(window.__cmsFaq&&(/\/faq\/?($|[?#])/i.test(h)||t==='faq'))return 2;
  if(key&&normNavHref(h)===key)return 1;return 0};
 _regions.forEach(list=>{let best=null,bs=0;
  list.forEach(a=>{const sc=_score(a);if(sc>bs){bs=sc;best=a}});
  list.forEach(a=>{if(a===best){a.classList.add('cms-nav-active');
    a.setAttribute('aria-current',bs===3?'true':'page')}
   else{a.classList.remove('cms-nav-active');a.removeAttribute('aria-current')}})});
 /* Halaman aktif di dalam Lainnya: tombolnya ikut aktif agar terlihat,
    submenu tetap bisa dibuka manual (tidak dipaksa terbuka). */
 doc.querySelectorAll('.cms-nav-more').forEach(w=>{
  const tog=w.querySelector('.cms-nav-more-btn');
  const inside=!!w.querySelector('.cms-nav-more-menu a.cms-nav-active');
  if(tog){tog.classList.toggle('cms-nav-active',inside);
   if(inside)tog.setAttribute('aria-current','true');else tog.removeAttribute('aria-current')}
  w.classList.toggle('cms-nav-more-active',inside)});
}
/* Tombol melayang di atas menu bawah mobile, tidak menutupinya. */
function adjustFloatingButtons(){
 if(innerWidth>820||!document.querySelector('nav.bnav'))return;
 const atas=document.querySelector('[data-cms-plugin="tombol-ke-atas"]');
 if(atas)atas.style.bottom='';
 const wa=document.querySelector('[data-cms-plugin="form-whatsapp"]');
 if(wa)wa.style.bottom='';
 const aks=document.querySelector('[data-cms-plugin="aksesibilitas"]');
 if(aks)aks.style.bottom='';
}
/* fix96 satu footer saja semua rute/tema: tema pemilik/impor lama
   bisa membawa footer kedua sederhana (brand + Beranda) sesudah
   footer lengkap, atau footer skeleton tertinggal — pengunjung
   melihat dua footer bertumpuk di galeri/detail/rute lain.
   Penegak ini memilih footer paling lengkap (nav CMS/foot-grid/
   copyright/tautan terbanyak), membuang footer lain + landmark
   contentinfo dobel + skeleton, memindahkan yang dipertahankan ke
   level body (agar builder rute tidak ikut menghapusnya bersama
   section), dan membuatkan satu footer bila tema tidak punya.
   Beranda bawaan tetap footer Powered by sederhana. */
function ensureSingleFooter(doc,db){
 if(!doc||!doc.body)return null;
 syncBusinessHours(doc,db||{});
 const bawaanHome=isBawaanHome();
 const score=f=>{
  let s=0;
  if(f.querySelector('.cms-footer-nav'))s+=100;
  if(f.querySelector('.foot-grid'))s+=50;
  if(f.querySelector('.copyright'))s+=20;
  if(bawaanHome&&f.classList.contains('powered-bawaan'))s+=200;
  s+=Math.min(30,f.querySelectorAll('a').length);
  s+=Math.min(20,Math.floor((f.textContent||'').trim().length/200));
  return s};
 let footers=[...doc.querySelectorAll('footer')];
 /* Skeleton bukan footer asli: buang bila ada footer asli, dan
    buang juga bila sendirian di dokumen hasil render (skeleton
    hanya untuk keadaan memuat di 404.html). */
 footers.filter(f=>f.classList.contains('skl-footfull')||f.classList.contains('skl-foot'))
  .forEach(f=>f.remove());
 footers=[...doc.querySelectorAll('footer')];
 let keep=null;
 if(footers.length){
  keep=footers.reduce((best,f)=>score(f)>score(best)?f:best,footers[0]);
  footers.forEach(f=>{if(f!==keep)f.remove()});
 }
 /* Landmark contentinfo bukan <footer> (div role=contentinfo dari
    tema lama) tidak boleh jadi footer kedua. */
 doc.querySelectorAll('[role="contentinfo"]').forEach(el=>{
  if(el!==keep&&el.tagName.toLowerCase()!=='footer')el.remove()});
 if(!keep){
  keep=doc.createElement('footer');
  if(bawaanHome){
   keep.className='powered-bawaan';
   keep.innerHTML='Powered by <a href="https://www.masaan.id" target="_blank" rel="noopener noreferrer">Mas Aan</a>';
  }else{
   keep.className='site';
   const span=doc.createElement('span');
   span.textContent='© '+new Date().getFullYear()+' '+brandName(db);
   keep.appendChild(span);
  }
 }
 if(keep.parentNode!==doc.body){
  const bnav=doc.querySelector('nav.bnav');
  if(bnav&&bnav.parentNode===doc.body)doc.body.insertBefore(keep,bnav);
  else doc.body.appendChild(keep);
 }
 return keep;
}
/* fix216 copyright footer presisi tengah semua perangkat:
   format © tahun Demo [Niche] — Powered by Mas Aan (tautan tab
   baru), nama demo pendek agar mobile satu baris tidak pecah.
   State lama "Mas Aan | Web Dev"/Demo Salon Kecantikan
   dinormalisasi renderer tanpa mengubah bagian lain. */
function ensureCopyright(doc,db,footer){
 if(!footer||footer.classList.contains('powered-bawaan'))return;
 const t=themeOf(db||{},null);
 const short={kuliner:'Demo Kuliner',bengkel:'Demo Bengkel',barbershop:'Demo Barbershop',salon:'Demo Salon'};
 let name=(t&&t.demo&&short[t.niche])?short[t.niche]:brandName(db,t);
 if(name==='Demo Salon Kecantikan')name='Demo Salon';
 let el=footer.querySelector('.copyright,.copy');
 if(!el){el=doc.createElement('p');el.className='copyright';footer.appendChild(el)}
 el.textContent='';
 el.appendChild(doc.createTextNode('\u00A9 '+new Date().getFullYear()+' '+name+' \u2014 Powered by '));
 const a=doc.createElement('a');a.href='https://www.masaan.id';a.target='_blank';
 a.rel='noopener noreferrer';a.textContent='Mas Aan';el.appendChild(a);
 el.setAttribute('style',(el.getAttribute('style')||'')
  +';display:flex;align-items:center;justify-content:center;gap:0 .3em;flex-wrap:wrap;text-align:center');
}
/* fix217+fix225 footer simpel racikan Kuliner untuk SEMUA niche
   (Mas Aan konfirmasi 21 Des 2026): footer tidak perlu
   Beranda/Artikel/Katalog/Testimoni/Galeri/FAQ. Isinya hanya
   brand + deskripsi singkat, alamat, jam buka, email, sosial,
   copyright tengah Powered by Mas Aan. State lama yang masih
   membawa baris menu/kolom tautan footer dibersihkan renderer. */
function ensureFooterKuliner(doc,db){
 const footer=ensureSingleFooter(doc,db);if(!footer)return;
 ensureCopyright(doc,db,footer);
 if(footer.classList.contains('powered-bawaan'))return;
 footer.querySelectorAll('h4,h5,h6').forEach(h=>{
  const h2=doc.createElement('h2');
  [...h.attributes].forEach(a=>h2.setAttribute(a.name,a.value));
  h2.classList.add('cms-footer-heading');
  h2.setAttribute('style',(h.getAttribute('style')||'')+';font-size:16px;margin:0 0 14px');
  while(h.firstChild)h2.appendChild(h.firstChild);
  h.replaceWith(h2)});
 /* Hapus total menu/tautan navigasi + kotak demo + kontak statis
    template (diganti kontak satu sumber kolom kanan di bawah).
    Ikon sosial tetap di kolom brand kiri. */
 footer.querySelectorAll('nav,.cms-footer-nav,.demo-box,.foot-contact,.foot-contact-col,.cms-footer-contact-info')
  .forEach(el=>el.remove());
 /* Kolom selain brand (tautan section/kontak lama) dibuang.
    Susunan satu kolom berurutan: brand, deskripsi, alamat, jam
    buka, email, sosial, copyright tengah (racikan Kuliner). */
 footer.querySelectorAll('.foot-grid,.foot').forEach(grid=>{
  [...grid.children].forEach((col,i)=>{if(i>0)col.remove()})});
 /* Tautan sisa selain brand + copyright dibuang (legal/section/
    kembali ke atas/media sosial tidak tampil di footer). */
 footer.querySelectorAll('a').forEach(a=>{
  if(a.closest('.copyright,.copy,.social'))return;
  if(a.classList.contains('cms-footer-brand'))return;
  if(/masaan\.id/.test(a.getAttribute('href')||''))return;
  a.remove()});
 /* Kontak + jam buka ringkas satu sumber Pengaturan Bisnis/demo. */
 const _st=(db&&db.settings)||{};
 const _demo=demoBizFor(db);
 const _addr=bizAddressText(db);
 const _bh=businessHoursFor(db);const _hours=_bh?_bh.text:'';
 const _email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(_st.bizEmail||'').trim())
  ?String(_st.bizEmail).trim():(_demo?_demo[2]:'');
 if(_addr||_hours||_email){
  const info=doc.createElement('address');info.className='cms-footer-contact-info';
  info.setAttribute('style','display:flex;flex-direction:column;gap:0;align-items:flex-start;margin:0;font-style:normal;font-size:13.5px;line-height:1.55;opacity:1;text-align:left;max-width:360px');
  const item=(icon,text,href)=>{const sp=doc.createElement(href?'a':'span');
   sp.textContent=icon+' '+text;
   sp.setAttribute('style','color:inherit;text-decoration:'+(href?'underline':'none')+';text-underline-offset:4px;min-height:34px;display:inline-flex;align-items:center;padding:0 2px;box-sizing:border-box');
   if(href){sp.href=href;if(/^https:/.test(href)){sp.target='_blank';sp.rel='noopener noreferrer'}}
   info.appendChild(sp)};
  if(_addr)item('\uD83D\uDCCD',_addr,mapsHref(db));
  if(_hours)item('\uD83D\uDD50','Jam buka: '+_hours,'');
  if(_email)item('\u2709\uFE0F',_email,'mailto:'+_email);
  const grid=footer.querySelector('.foot-grid,.foot');
  const brandCol=grid?grid.querySelector(':scope > div'):null;
  if(brandCol){const soc=brandCol.querySelector('.social');
   if(soc)brandCol.insertBefore(info,soc);else brandCol.appendChild(info)}
  else{const copy=footer.querySelector('.copyright,.copy');
   if(copy&&copy.parentNode)copy.parentNode.insertBefore(info,copy);
   else footer.appendChild(info)}}
 /* Judul footer kontras dari luminansi latar, opacity penuh. */
 const _bg=getComputedStyle(footer).backgroundColor;
 const _m=_bg.match(/[\d.]+/g)||[0,0,0];
 const _lum=(0.2126*_m[0]+0.7152*_m[1]+0.0722*_m[2])/255;
 const _hc=_lum<0.45?'#ffffff':'#0b1e3f';
 footer.querySelectorAll('h2,h3,.cms-footer-heading').forEach(h=>{
  h.style.setProperty('color',_hc,'important');
  h.style.setProperty('opacity','1','important')});
}
function ensureFooterNav(doc,db){
 /* fix225: footer sederhana tanpa menu untuk semua niche. */
 const _t217=themeOf(db||{},null);
 if(isBawaanHome()){ensureSingleFooter(doc,db);return}
 if(_t217&&['kuliner','bengkel','barbershop','salon'].includes(_t217.niche)){ensureFooterKuliner(doc,db);return}
 const footer=ensureSingleFooter(doc,db);if(!footer)return;
 ensureCopyright(doc,db,footer);
 /* fix65 heading footer urut: judul kolom footer h4-h6 (loncat dari
    h2 section) dinaikkan jadi h2, tampilan dipertahankan 16px. */
 footer.querySelectorAll('h4,h5,h6').forEach(h=>{
  const h2=doc.createElement('h2');
  [...h.attributes].forEach(a=>h2.setAttribute(a.name,a.value));
  h2.classList.add('cms-footer-heading');
  h2.setAttribute('style',(h.getAttribute('style')||'')+';font-size:16px;margin:0 0 14px');
  while(h.firstChild)h2.appendChild(h.firstChild);
  h.replaceWith(h2)});
 if(footer.querySelector('.cms-footer-nav'))return;
 const nav=doc.createElement('nav');nav.className='cms-footer-nav';
 nav.setAttribute('aria-label','Navigasi situs');
 nav.setAttribute('style','display:block;padding:16px 16px 6px;box-sizing:border-box');
 /* Baris 1: Beranda/Artikel/Katalog. Baris 2: menu utama header tema
    (Gaya/Harga/Paket/dst) agar footer tidak kalah lengkap dari header,
    tetap rapi dua baris responsif, tidak ramai satu baris panjang. */
 const row1=doc.createElement('div');row1.className='cms-footer-jelajahi';
 /* fix123 judul footer sesuai konteks halaman mana pun: baris
    halaman situs adalah Menu utama; tautan section tema adalah
    bagian beranda, bukan menu utama. */
 row1.setAttribute('aria-label','Menu utama');
 row1.setAttribute('style','display:flex;gap:4px 10px;flex-wrap:wrap;justify-content:center;align-items:center');
 /* fix122 semua grup footer berjudul terlihat: Jelajahi / Menu
    utama / Lainnya / Layanan pelanggan / Media sosial — tidak ada
    grup tanpa judul, hukum dan medsos tidak campur satu baris. */
 const _glabel=(row,label)=>{const gl=doc.createElement('span');
  gl.className='cms-footer-group-label';gl.textContent=label;
  gl.setAttribute('style','opacity:.72;font-weight:800;font-size:12px;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;padding:0 4px');
  row.appendChild(gl)};
 /* fix215 tanpa label grup footer */
 siteNavLinks().forEach(([label,href])=>{const a=doc.createElement('a');a.href=href;a.textContent=label;
  a.setAttribute('style','color:inherit;font-weight:800;text-decoration:none;min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:999px;box-sizing:border-box');row1.appendChild(a)});
 nav.appendChild(row1);
 const seen=new Set(siteNavLinks().map(([l,h])=>l.toLowerCase()+'|'+normNavHref(h)));
 /* fix95 footer tidak duplikasi legal/medsos: menu header pemilik
    yang berisi Kebijakan Privasi/aksesibilitas/garansi/ongkir
    tidak disalin lagi ke baris menu utama footer — baris layanan
    pelanggan di bawah sudah memuatnya tepat satu kali. */
 const _legalLabels=new Set(['kebijakan privasi','privasi','pernyataan aksesibilitas','aksesibilitas','syarat garansi','garansi & pengembalian','retur & ongkir balik','retur & pengembalian','ongkir & pengiriman','hubungi kami']);
 const _legalHrefs=new Set(['privasi','aksesibilitas','garansi','ongkir'].map(x=>normNavHref(CMS_BASE+x)));
 const extras=[];const extrasMore=[];
 doc.querySelectorAll('header nav a').forEach(a=>{
  const label=(a.textContent||'').trim().replace(/\s+/g,' ');
  let href=(a.getAttribute('href')||'').trim();
  if(!label||label.length>40||(extras.length+extrasMore.length)>=12)return;
  if(/masuk|login|dashboard|admin/i.test(label))return;
  if(/^https?:\/\//i.test(href)||/^(mailto:|tel:)/i.test(href))return;
  if(!href||href==='#')return;
  if(/^faq$/i.test(label)&&/(^|\/)#faq$/i.test(href))href=CMS_BASE+'faq'; /* fix99 footer FAQ ke /faq */
  else if(href.startsWith('#'))href=CMS_BASE+href; /* section beranda dari halaman mana pun */
  else if(!href.startsWith('/'))href=CMS_BASE+href.replace(/^\.\//,'');
  if(_legalLabels.has(label.toLowerCase()))return;
  if(_legalHrefs.has(normNavHref(href.replace(/\.html($|[?#])/,'$1'))))return;
  const k=label.toLowerCase()+'|'+normNavHref(href);
  if(seen.has(k))return;seen.add(k);
  /* fix121 isi dropdown Lainnya header tidak dicampur diam-diam
     ke Menu utama footer: dipisah grup berlabel Lainnya. */
  (a.closest('.cms-nav-more-menu')?extrasMore:extras).push([label,href]);
 });
 /* Grup footer berlabel terlihat (tulisan bersih tanpa garis oval)
    agar pengelompokan jelas: Menu utama vs Lainnya. */
 const _footGroup=(cls,label,items)=>{
  if(!items.length)return;
  const row=doc.createElement('div');row.className=cls;
  row.setAttribute('aria-label',label);
  row.setAttribute('style','display:flex;gap:2px 6px;flex-wrap:wrap;justify-content:center;align-items:center;margin-top:2px');
  const gl=doc.createElement('span');gl.className='cms-footer-group-label';gl.textContent=label;
  gl.setAttribute('style','opacity:.72;font-weight:800;font-size:12px;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;padding:0 4px');
  row.appendChild(gl);
  items.forEach(([l,href])=>{const a=doc.createElement('a');a.href=href;a.textContent=l;
   a.setAttribute('style','color:inherit;opacity:.92;font-weight:700;font-size:13.5px;text-decoration:none;min-height:44px;display:inline-flex;align-items:center;padding:0 10px;border-radius:999px;box-sizing:border-box;white-space:nowrap');row.appendChild(a)});
  nav.appendChild(row)};
 const _sectionOnly=items=>items.length&&items.every(([,h])=>/(^|\/)#[^/]+$/.test(h));
 /* fix215 footer sederhana: hanya menu utama, tanpa grup tambahan */
 /* Baris 3: layanan pelanggan (privasi/aksesibilitas/garansi/
    ongkir) + media sosial resmi dari Pengaturan Bisnis.
    fix79 label footer grup layanan pelanggan bukan privasi
    medsos: garansi & ongkir adalah layanan pelanggan, bukan
    privasi — label grup menyebut layanan pelanggan lebih dulu.
    Medsos belum diisi tidak ditampilkan mati; WhatsApp dari nomor situs. */
 {const _st=(db&&db.settings)||{};
  const _mkRow=(cls,label)=>{const r=doc.createElement('div');r.className=cls;
   r.setAttribute('aria-label',label);
   r.setAttribute('style','display:flex;gap:2px 6px;flex-wrap:wrap;justify-content:center;align-items:center;margin-top:2px');
   const gl=doc.createElement('span');gl.className='cms-footer-group-label';gl.textContent=label;
   gl.setAttribute('style','opacity:.72;font-weight:800;font-size:12px;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;padding:0 4px');
   r.appendChild(gl);return r};
  const row3=_mkRow('cms-footer-layanan','Layanan pelanggan');
  const rowSocial=_mkRow('cms-footer-medsos','Media sosial');
  const mk=(label,href,ext,row)=>{const a=doc.createElement('a');a.href=href;a.textContent=label;
   if(ext){a.target='_blank';a.rel='noopener noreferrer'}
   a.setAttribute('style','color:inherit;opacity:.92;font-weight:700;font-size:13.5px;text-decoration:underline;text-underline-offset:4px;min-height:44px;display:inline-flex;align-items:center;padding:0 10px;border-radius:999px;box-sizing:border-box;white-space:nowrap');
   (row||row3).appendChild(a);return a};
  mk('Kebijakan Privasi',CMS_BASE+'privasi',false);
  mk('Pernyataan Aksesibilitas',CMS_BASE+'aksesibilitas',false);
  /* fix89 label footer garansi vs retur tidak membingungkan: dua
     label mirip (Garansi & Pengembalian / Retur & Pengembalian)
     untuk satu halaman membuat pengunjung ragu mana yang diklik —
     kini Syarat Garansi (halaman penuh) vs Retur & Ongkir Balik
     (langsung bagian retur). */
  const _gar=mk('Syarat Garansi',CMS_BASE+'garansi',false);
  _gar.className='cms-footer-garansi-link';
  _gar.setAttribute('aria-label','Syarat garansi: yang ditanggung, batas waktu, dan cara klaim');
  /* fix88 footer tautan Retur tersendiri ke bagian retur garansi:
     pengunjung yang mencari retur tidak harus menebak retur ada di
     dalam halaman garansi — tautan langsung ke jangkar #retur. */
  const _ret=mk('Retur & Ongkir Balik',CMS_BASE+'garansi#retur',false);
  _ret.className='cms-footer-retur-link';
  _ret.setAttribute('aria-label','Retur dan pengembalian: ongkir retur dan alamat retur');
  mk('Ongkir & Pengiriman',CMS_BASE+'ongkir',false);
  const _hosts=[['Instagram',/instagram\.com/i],['Facebook',/facebook\.com|fb\.com/i],
   ['TikTok',/tiktok\.com/i],['YouTube',/youtube\.com|youtu\.be/i],
   ['X (Twitter)',/twitter\.com|x\.com/i],['Telegram',/t\.me|telegram/i],['LinkedIn',/linkedin\.com/i]];
  const _urls=socialUrlsFor(db);
  _hosts.forEach(([label,re])=>{const u=_urls.find(x=>re.test(x));
   if(u){const _lab=socialHandleLabel(label,u);const _a=mk(_lab,u,true,rowSocial);
    _a.setAttribute('aria-label',_lab+' (buka di tab baru)')}});
  const _wa=String(_st.wa||'').replace(/[^0-9]/g,'');
  if(_wa.length>=9&&_wa.length<=15)mk('WhatsApp','https://wa.me/'+_wa,true,rowSocial);
  const _hub=mk('Hubungi Kami','#kontak-cms',false);_hub.className='cms-footer-contact-link';
  /* fix215 footer sederhana: tanpa baris layanan pelanggan/medsos */
  /* fix62 footer alamat lengkap + jam + email: Pengaturan Bisnis
     pemilik menang per bidang; tema demo mengisi yang belum diisi
     agar bentuk jadinya terlihat; tema kosong/bawaan tanpa contoh. */
  const _demo=demoBizFor(db);
  const _clean=v=>String(v||'').replace(/[<>"']/g,'').trim().slice(0,220);
  const _addr=bizAddressText(db);
  const _bh=businessHoursFor(db);const _hours=_bh?_bh.text:'';
  const _email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(_st.bizEmail||'').trim())
   ?String(_st.bizEmail).trim():(_demo?_demo[2]:'');
  if(_addr||_hours||_email){
   const info=doc.createElement('address');info.className='cms-footer-contact-info';
   info.setAttribute('style','display:flex;gap:4px 18px;flex-wrap:wrap;justify-content:center;align-items:center;margin-top:8px;font-style:normal;font-size:13.5px;line-height:1.6;opacity:.95;text-align:center');
   const item=(icon,text,href)=>{const sp=doc.createElement(href?'a':'span');
    sp.textContent=icon+' '+text;
    sp.setAttribute('style','color:inherit;text-decoration:'+(href?'underline':'none')+';text-underline-offset:4px;min-height:44px;display:inline-flex;align-items:center;padding:0 4px;box-sizing:border-box');
    if(href){sp.href=href;if(/^https:/.test(href)){sp.target='_blank';sp.rel='noopener noreferrer'}}
    info.appendChild(sp)};
   if(_addr)item('\uD83D\uDCCD',_addr,mapsHref(db));
   if(_hours)item('\uD83D\uDD50','Jam buka: '+_hours,'');
   if(_email)item('\u2709\uFE0F',_email,'mailto:'+_email);
   nav.appendChild(info)}
  /* fix63 footer metode pembayaran: label teks + badge rapi satu
     baris wrap tengah, kontras di footer gelap maupun terang. */
  const _pays=paymentMethodsFor(db);
  if(_pays.length){
   const prow=doc.createElement('div');prow.className='cms-footer-payment';
   prow.setAttribute('aria-label','Metode pembayaran');
   prow.setAttribute('style','display:flex;gap:6px;flex-wrap:wrap;justify-content:center;align-items:center;margin-top:10px;text-align:center');
   const plab=doc.createElement('span');plab.className='cms-footer-payment-label';
   plab.textContent='\uD83D\uDCB3 Pembayaran:';
   plab.setAttribute('style','font-size:13.5px;font-weight:800;opacity:.95;min-height:32px;display:inline-flex;align-items:center');
   prow.appendChild(plab);
   _pays.forEach(m=>{const b=doc.createElement('span');b.className='cms-payment-badge';
    b.textContent=m;
    b.setAttribute('style','display:inline-flex;align-items:center;min-height:32px;padding:5px 12px;border-radius:999px;background:#ffffff;color:#0b1e3f;border:1.5px solid #0b1e3f;font-size:12.5px;font-weight:900;box-sizing:border-box;white-space:nowrap');
    prow.appendChild(b)});
   /* fix215 tanpa metode pembayaran di footer */}
  /* fix79 ringkasan ongkir footer utuh seperti garansi: tarif
     area + luar area + estimasi + gratis ongkir syaratnya tampil
     penuh di footer semua halaman (satu sumber shippingInfoText,
     sama persis strip katalog/detail/keranjang), bukan hanya
     tautan /ongkir. Dipaksa membungkus normal tidak terpotong
     tema, tautan lengkap target >=44px. */
  /* fix83 penilaian pelanggan tampil di footer semua halaman,
     satu istilah/format sama hero/testimoni/katalog/detail. */
  const _rate=doc.createElement('p');_rate.className='cms-footer-rating';
  _rate.appendChild(doc.createTextNode('\u2B50 '+penilaianPelangganText(db)+' '));
  const _rateA=doc.createElement('a');_rateA.href=CMS_BASE+'testimoni';
  _rateA.textContent='Baca testimoni pelanggan \u2192';
  _rateA.setAttribute('aria-label','Baca testimoni dan penilaian pelanggan');
  _rateA.setAttribute('style','color:inherit;font-weight:900;text-decoration:underline;text-underline-offset:3px;white-space:nowrap;display:inline-flex;align-items:center;min-height:44px;padding:6px 6px;margin:0 -2px;box-sizing:border-box;vertical-align:middle');
  /* fix124 tautan testimoni cukup di Menu utama, tidak dobel di baris penilaian */
  _rate.setAttribute('style','display:block;margin:12px auto 0;max-width:760px;text-align:center;font-size:13.5px;line-height:1.65;font-weight:700;opacity:1;padding:0 8px;box-sizing:border-box;max-height:none;overflow:visible;text-overflow:clip;white-space:normal');
  /* fix215 tanpa rating di footer */
  /* fix98 footer ongkir+garansi dua blok ringkas berdampingan
     (bertumpuk di HP), bukan dinding teks padat; inti tarif/batas
     tetap utuh, rincian lengkap tertaut /ongkir + /garansi. */
  const _sw=doc.createElement('div');_sw.className='cms-footer-shipwar';
  _sw.setAttribute('style','display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin:14px auto 0;max-width:860px;padding:0 8px;box-sizing:border-box;text-align:left');
  const _card='flex:1 1 300px;max-width:420px;margin:0;padding:12px 14px;border:1.5px solid rgba(127,140,160,.55);border-radius:14px;background:rgba(127,140,160,.14);font-size:13.5px;line-height:1.6;font-weight:700;opacity:1;box-sizing:border-box;max-height:none;overflow:visible;text-overflow:clip;white-space:normal';
  const _ship=doc.createElement('div');_ship.className='cms-footer-shipping';
  _ship.appendChild(doc.createTextNode('\uD83D\uDE9A '+shippingFooterText(db)+' '));
  /* fix178 footer daftar wilayah area utama jelas: pengunjung
     tidak perlu membuka /ongkir hanya untuk memastikan alamatnya
     masuk area utama. Daftar terstruktur satu sumber
     shippingConfig (setting pemilik menang) tampil di kartu
     ongkir footer semua halaman; kosong dinyatakan jujur
     dikonfirmasi admin; mode ambil saja tanpa daftar. */
  {const _cfg=shippingConfig(db);
   if(_cfg.mode!=='ambil'){
    const _at=doc.createElement('span');_at.className='cms-footer-areas-title';
    _at.textContent='Wilayah area utama:';
    _at.setAttribute('style','display:block;margin-top:10px;font-weight:900');
    _ship.appendChild(_at);
    const _list=buildShippingAreaList(doc,_cfg.areas,'cms-footer-area-list');
    if(_list){_list.style.color='#16233c';
     _list.style.gridTemplateColumns='repeat(2,minmax(0,1fr))';
     if(_list.firstElementChild)_list.firstElementChild.style.gridColumn='1 / -1';
     _ship.appendChild(_list);
     const _an=doc.createElement('span');_an.className='cms-footer-areas-note';
     _an.textContent='Di luar daftar wilayah itu masuk tarif luar area utama.';
     _an.setAttribute('style','display:block;margin-top:8px');
     _ship.appendChild(_an)}
    else{const _an=doc.createElement('span');_an.className='cms-footer-areas-note';
     _an.textContent='Daftar wilayah area utama dikonfirmasi admin sebelum pembayaran.';
     _an.setAttribute('style','display:block;margin-top:6px');
     _ship.appendChild(_an)}}}
  /* fix124 tautan ongkir cukup di Layanan pelanggan */
  _ship.setAttribute('style',_card);
  _sw.appendChild(_ship);
  /* fix66 garansi/pengembalian di footer publik semua template
     (bawaan simpel tanpa footer nav tidak ikut). */
  const _war=doc.createElement('p');_war.className='cms-footer-warranty';
  _war.appendChild(doc.createTextNode('\uD83D\uDEE1\uFE0F '+warrantyFooterText(db)+' ')); /* fix124 tautan garansi cukup di Layanan pelanggan */
  _war.setAttribute('style',_card);
  _sw.appendChild(_war);
  /* fix215 tanpa rincian ongkir/garansi/wilayah di footer */}
 /* fix66 kontras judul footer terukur: warna judul kolom dipilih
    dari luminansi latar footer (putih di gelap, navy di terang),
    opacity penuh \u2014 judul tidak tenggelam di latar footer. */
 {const _bg=getComputedStyle(footer).backgroundColor;
  const _m=_bg.match(/[\d.]+/g)||[0,0,0];
  const _lum=(0.2126*_m[0]+0.7152*_m[1]+0.0722*_m[2])/255;
  const _hc=_lum<0.45?'#ffffff':'#0b1e3f';
  footer.querySelectorAll('h2,h3,.cms-footer-heading').forEach(h=>{
   h.style.setProperty('color',_hc,'important');
   h.style.setProperty('opacity','1','important')})}
 /* fix68 footer tidak dobel navigasi/kontak: Navigasi situs CMS
    (nav) adalah satu-satunya daftar menu+kontak footer. Kolom tema
    Jelajahi/Hubungi di foot-grid dihapus seluruhnya (tautan section
    + WhatsApp/alamatnya sudah ada di nav/kontak CMS); yang tinggal
    brand + deskripsi + copyright (medsos teks handle di nav,
    fix95 ikon dobelnya dihapus). Tautan tema lain
    di luar foot-grid yang label/href-nya sama dengan nav juga
    dihapus; kolom tinggal judul disembunyikan. */
 /* fix124 brand footer tema ditandai agar tidak dihitung tautan
    duplikat Beranda (logo ke beranda memang wajar). */
 footer.querySelectorAll('.foot-grid > div:first-child a').forEach(a=>{
  if(normNavHref(a.getAttribute('href')||'')===normNavHref(CMS_BASE))
   a.classList.add('cms-footer-brand')});
 footer.querySelectorAll('a').forEach(a=>{if(/kembali ke atas/i.test((a.textContent||'').trim()))a.remove()});
 footer.querySelectorAll('.foot-grid > div').forEach((col,ci)=>{
  if(ci===0)return;
  const _h=col.querySelector('h2,h3,h4,h5,h6');
  const _ht=(_h?_h.textContent:'').trim().toLowerCase();
  if(/jelajahi|hubungi|menu|navigasi|tautan|kontak/.test(_ht))col.remove()});
 const _grid=footer.querySelector('.foot-grid');
 if(_grid&&_grid.children.length===1)_grid.style.gridTemplateColumns='1fr';
 const _navLabels=new Set([...nav.querySelectorAll('a')].map(a=>(a.textContent||'').trim().toLowerCase()));
 const _navHrefs=new Set([...nav.querySelectorAll('a')].map(a=>normNavHref(a.getAttribute('href')||'')));
 /* fix95 medsos footer tidak dobel teks+ikon: baris layanan
    pelanggan sudah memuat teks handle per platform (fix81), jadi
    ikon sosial tema platform yang sama dihapus — satu platform
    tepat satu tautan footer. Ikon platform yang belum ada teksnya
    tetap tinggal. Href legal .html dianggap sama (/privasi.html
    = /privasi) agar Kebijakan Privasi tidak tampil dua kali. */
 const _plats=['instagram','facebook','tiktok','youtube','x (twitter)','telegram','linkedin','whatsapp'];
 const _navPlats=new Set(_plats.filter(p=>[..._navLabels].some(l=>l===p||l.startsWith(p+' '))));
 footer.querySelectorAll('a').forEach(a=>{
  if(nav.contains(a))return;
  if(a.classList.contains('cms-footer-brand'))return;
  const _l=(a.textContent||'').trim().toLowerCase();
  const _href=normNavHref((a.getAttribute('href')||'').replace(/\.html($|[?#])/,'$1'));
  const _aria=(a.getAttribute('aria-label')||'').trim().toLowerCase();
  /* fix122 tautan hukum tema di luar nav (label "Privasi" href
     #privasi / privasi.html) tidak tampil kedua kali di samping
     Kebijakan Privasi grup Layanan pelanggan. */
  if(/^(kebijakan )?privasi$|^pernyataan aksesibilitas$|^aksesibilitas$|^syarat garansi$|^garansi( & pengembalian)?$|^retur( & ongkir balik| & pengembalian)?$|^ongkir( & pengiriman)?$/.test(_l)){a.remove();return}
  if(/(^|[/#])(privasi|aksesibilitas|garansi|ongkir)(\.html)?([?#]|$)/.test(_href)){a.remove();return}
  if(_navPlats.has(_aria)){a.remove();return}
  if(_l&&_navLabels.has(_l)&&!/mas aan/i.test(_l)){a.remove();return}
  if(_href&&_href!=='#'&&_navHrefs.has(_href)&&!/masaan\.id/.test(_href))a.remove()});
 footer.querySelectorAll('.social').forEach(box=>{
  if(!box.querySelector('a'))box.remove()});
 footer.querySelectorAll('div').forEach(d=>{
  if(d.children.length===1&&/^H[1-6]$/.test(d.children[0].tagName)&&!d.querySelector('a'))d.style.display='none'});
 footer.insertBefore(nav,footer.firstChild);
}
function fixPlaceholderLinks(doc,db){
 /* Ikon sosial: URL dari Pengaturan Bisnis (bizSocials) / nomor WA
    dipasang bila ada; yang belum diisi DISEMBUNYIKAN, bukan tampil
    seperti bisa diklik padahal mati. */
 const _st=(db&&db.settings)||{};
 const _socialUrls=socialUrlsFor(db);
 const _waNum=String(_st.wa||'').replace(/[^0-9]/g,'');
 const _socialHosts={instagram:/instagram\.com/i,facebook:/facebook\.com|fb\.com/i,
  tiktok:/tiktok\.com/i,youtube:/youtube\.com|youtu\.be/i,
  twitter:/twitter\.com|x\.com/i,telegram:/t\.me|telegram/i,linkedin:/linkedin\.com/i};
 doc.querySelectorAll('a').forEach(a=>{
  const name=String(a.getAttribute('aria-label')||a.getAttribute('title')||'').trim().toLowerCase();
  const key=Object.keys(_socialHosts).find(k=>name.includes(k))
   ||(name.includes('whatsapp')?'whatsapp':'');
  if(!key)return;
  const href=(a.getAttribute('href')||'').trim();
  if(href&&href!=='#'&&!/^#/.test(href))return; /* sudah ada alamat asli */
  let url='';
  if(key==='whatsapp'&&_waNum.length>=9&&_waNum.length<=15)url='https://wa.me/'+_waNum;
  else if(_socialHosts[key])url=_socialUrls.find(u=>_socialHosts[key].test(u))||'';
  if(url){a.setAttribute('href',url);a.target='_blank';a.rel='noopener noreferrer';return}
  a.removeAttribute('href');a.setAttribute('aria-hidden','true');
  a.setAttribute('tabindex','-1');a.dataset.cmsSocialHidden='1';
  a.style.display='none';
 });
 /* Wadah ikon yang isinya semua tersembunyi ikut disembunyikan agar
    tidak menyisakan ruang kosong aneh di footer. */
 doc.querySelectorAll('[data-cms-social-hidden]').forEach(a=>{
  const p=a.parentElement;
  if(p&&p.children.length&&[...p.children].every(c=>c.dataset&&c.dataset.cmsSocialHidden==='1'))
   p.style.display='none';
 });
 doc.querySelectorAll('.social').forEach(box=>{
  const visible=[...box.querySelectorAll('a')].filter(a=>a.style.display!=='none');
  if(!visible.length){box.style.display='none';return}
  box.style.display='flex';box.style.alignItems='center';box.style.gap='10px';box.style.flexWrap='wrap';
  if(visible.length===1&&!box.querySelector('.cms-social-note')){
   const note=doc.createElement('span');note.className='cms-social-note';
   note.textContent='Hubungi kami di WhatsApp';
   note.setAttribute('style','font-size:13px;font-weight:700;opacity:.92');
   box.appendChild(note);
  }
 });
 /* Tautan placeholder "#" / jangkar section yang tidak ada di halaman ini
    diarahkan ke halaman aslinya, bukan diam di tempat. */
 doc.querySelectorAll('a[href]').forEach(a=>{
  if(a.classList.contains('cms-sub-toggle')||a.classList.contains('cms-skip-link'))return; /* tombol Lainnya + skip link bukan placeholder */
  const href=a.getAttribute('href')||'';
  const m=href.match(/^(?:\/)?#([a-z0-9-_]+)$/i)||href.match(/^#([a-z0-9-_]+)$/i);
  if(href!=='#'&&!m)return;
  const id=m?m[1].toLowerCase():'';
  if(id&&doc.getElementById(id))return; /* jangkar sah di halaman ini */
  if(a.classList.contains('cms-footer-contact-link')){a.setAttribute('href','#kontak-cms');return}
  const label=(a.textContent||'').trim().toLowerCase();
  const probe=id+' '+label;
  let to='';
  if(/beranda|home|awal/.test(probe))to=CMS_BASE;
  else if(/artikel|blog|berita/.test(probe))to=CMS_BASE+'artikel';
  else if(/katalog|produk|menu|harga|paket|layanan|gaya|barber|pomade|booking|pesan|order/.test(probe))to=CMS_BASE+'katalog';
  else if(/faq|tanya/.test(probe))to=CMS_BASE+'faq';
  else if(/galeri|foto/.test(probe))to=CMS_BASE+'galeri';
  else if(/agenda|acara|jadwal/.test(probe))to=CMS_BASE+'agenda';
  else if(/testimoni/.test(probe))to=CMS_BASE+'testimoni';
  else if(/tim|mekanik/.test(probe))to=CMS_BASE+'tim';
  else if(/portofolio/.test(probe))to=CMS_BASE+'portofolio';
  else if(/kontak|hubungi|lokasi|alamat/.test(probe))to=CMS_BASE+'#kontak';
  if(to)a.setAttribute('href',to);
  else{a.removeAttribute('href');a.setAttribute('aria-disabled','true')}
 });
}
function groupHeaderNav(doc){
 const nav=doc.querySelector('header nav.links,header nav:not(.bnav),nav.links');
 if(!nav||nav.querySelector('.cms-nav-more'))return;
 /* Label sama dengan tautan situs (Galeri/Testimoni jangkar tema)
    tidak tampil dobel di header. */
 const siteLabels=new Set(siteNavLinks().map(([l])=>l.toLowerCase()));
 [...nav.querySelectorAll(':scope > a')].forEach(a=>{
  const l=(a.textContent||'').trim().toLowerCase(),h=a.getAttribute('href')||'';
  if(siteLabels.has(l)&&/^#/.test(h))a.remove()});
 let links=[...nav.querySelectorAll(':scope > a')].filter(a=>a.style.display!=='none');
 if(links.length<=8)return;
 /* fix100 FAQ tampil menu utama header bila muat: batas tampil
    tetap 8 + Lainnya, tetapi FAQ diprioritaskan masuk 8 itu
    (tautan ke-8 lama geser ke Lainnya), bukan FAQ yang
    tersembunyi. Mode menu ganti pilihan pemilik dihormati. */
 if(nav.dataset.cmsMenuMode!=='ganti'){
  const _fi=links.findIndex(a=>/^faq$/i.test((a.textContent||'').trim())&&/\/faq\/?($|[?#])/.test(a.getAttribute('href')||''));
  if(_fi>=8){nav.insertBefore(links[_fi],links[7]);
   links=[...nav.querySelectorAll(':scope > a')].filter(a=>a.style.display!=='none')}}
 ensureSubmenuStyle(doc);
 const wrap=doc.createElement('span');wrap.className='cms-has-sub cms-nav-more';
 /* fix77 menu Lainnya semantik tombol aria-expanded: tombol asli
    (bukan tautan #), aria-controls ke submenu, label Buka/Tutup
    ikut keadaan — pembaca layar tahu ini tombol buka/tutup menu. */
 const tog=doc.createElement('button');tog.type='button';tog.className='cms-sub-toggle cms-nav-more-btn';
 tog.textContent='Lainnya ▾';tog.setAttribute('aria-haspopup','true');tog.setAttribute('aria-expanded','false');
 tog.setAttribute('aria-label','Buka menu lainnya');
 tog.setAttribute('style','white-space:nowrap;padding:6px 8px;background:none;border:0;color:inherit;cursor:pointer');
 /* fix120 menu Lainnya huruf sama menu lain: salin font terukur
    tautan menu pertama (tema memperkecil tautan, tombol tidak),
    disalin ulang saat ukuran layar berubah. */
 const _syncMoreFont=()=>{const a=links.find(x=>x.getBoundingClientRect().width>0);if(!a)return;
  const c=getComputedStyle(a);tog.style.fontFamily=c.fontFamily;tog.style.fontSize=c.fontSize;
  tog.style.fontWeight=c.fontWeight;tog.style.letterSpacing=c.letterSpacing;tog.style.textTransform=c.textTransform};
 requestAnimationFrame(_syncMoreFont);addEventListener('resize',_syncMoreFont,{passive:true});
 /* Header ringkas saat gulir mengubah ukuran tautan: sinkron ulang. */
 let _syncT=0;addEventListener('scroll',()=>{if(_syncT)return;_syncT=setTimeout(()=>{_syncT=0;_syncMoreFont()},120)},{passive:true});
 setTimeout(_syncMoreFont,900);setTimeout(_syncMoreFont,2200);
 const sub=doc.createElement('span');sub.className='cms-submenu cms-nav-more-menu';sub.id='cmsNavMoreMenu';
 tog.setAttribute('aria-controls',sub.id);
 tog.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();
  const open=wrap.classList.toggle('open');if(open)wrap.classList.remove('cms-force-closed');tog.setAttribute('aria-expanded',open?'true':'false');
  tog.setAttribute('aria-label',open?'Tutup menu lainnya':'Buka menu lainnya')});
 wrap.appendChild(tog);wrap.appendChild(sub);
 nav.appendChild(wrap);
 links.slice(8).forEach(a=>sub.appendChild(a));
 nav.style.overflow='visible';
 const hdr=nav.closest('header');if(hdr)hdr.style.overflow='visible';
}
function applyCustomMenus(doc,db,siteLinks){
 /* fix96 dedupe footer sebelum apa pun: beranda bawaan pun tepat
    satu footer Powered by, rute lain satu footer lengkap. */
 ensureSingleFooter(doc,db);
 if(isBawaanHome()){doc.querySelectorAll('header nav,nav.bnav,.cms-footer-nav').forEach(n=>n.remove());return}
 /* Di luar beranda, menu Galeri/Testimoni menuju halaman aslinya
    (bukan jangkar section beranda) agar aktifnya jelas. */
 doc.querySelectorAll('a').forEach(a=>{
  const _l=(a.textContent||'').trim().toLowerCase(),_h=a.getAttribute('href')||'';
  if(_l==='galeri'&&/#galeri$/.test(_h))a.setAttribute('href',CMS_BASE+'galeri');
  if(_l==='testimoni'&&/#testimoni$/.test(_h))a.setAttribute('href',CMS_BASE+'testimoni');
  /* fix99 menu/footer FAQ ke halaman /faq (10 pertanyaan), bukan
     jangkar section beranda #faq yang hanya pratinjau 5. */
  if(_l==='faq'&&/(^|\/)#faq$/.test(_h))a.setAttribute('href',CMS_BASE+'faq')});
 const headerItems=cleanMenuItems(db&&db.menusHeader);
 const bottomItems=cleanMenuItems(db&&db.menusBottom);
 const st=(db&&db.settings)||{};
 /* Tanpa pilihan eksplisit "ganti", navigasi bawaan tema tidak dihilangkan. */
 const headerReplace=st.menuModeHeader==='ganti';
 const bottomReplace=st.menuModeBottom==='ganti';
 /* Halaman normal (artikel/arsip/katalog/dll) di tema demo: navigasi tema
    hanya jangkar section beranda. Mode Gabung menambahkan tautan situs
    Beranda/Artikel/Katalog di depan agar pengunjung bisa berpindah halaman;
    menu custom pemilik tetap ditambahkan sesudahnya dan tidak dobel.
    Mode Ganti dengan menu custom tetap dihormati penuh. */
 const defaults=(!headerReplace)
  ?siteNavLinks().map(([l,h])=>[l,h,0])
   .filter(d=>!headerItems.some(m=>String(m[1]||'').replace(/\/$/,'')===d[1].replace(/\/$/,'')))
  :[];
 const allHeader=[...defaults,...headerItems];
 if(allHeader.length){
  let nav=doc.querySelector('header nav.links,header nav:not(.bnav),nav.links');
  if(!nav){
   nav=doc.createElement('nav');nav.className='links cms-custom-menu';
   nav.setAttribute('style','display:flex;gap:18px;flex-wrap:wrap;align-items:center;margin-left:auto');
   const header=doc.querySelector('header');
   if(header)header.appendChild(nav);else doc.body.insertBefore(nav,doc.body.firstChild);
  }
  /* Menu header desktop satu baris tengah (CSS tema), panel HP kolom:
     jangan paksa wrap inline yang membuat header membengkak. */
  nav.style.removeProperty('flex-wrap');nav.style.removeProperty('row-gap');
  fillCustomNav(doc,nav,allHeader,false,headerReplace);
 }
 const bottomDefaults=bottomReplace?[]:siteNavLinks().slice(0,3).map(([l,h])=>[l,h,0])
  .filter(d=>!bottomItems.some(m=>String(m[1]||'').replace(/\/$/,'')===d[1].replace(/\/$/,'')));
 const allBottom=[...bottomDefaults,...bottomItems];
 if(allBottom.length){
  let nav=doc.querySelector('nav.bnav');
  if(!nav){
   nav=doc.createElement('nav');nav.className='bnav cms-custom-bottom';
   nav.setAttribute('style','position:fixed;left:0;right:0;bottom:0;z-index:9998;display:flex;justify-content:space-around;gap:4px;background:#fff;border-top:1px solid #e3e8f2;padding:10px 6px calc(10px + env(safe-area-inset-bottom));box-shadow:none;font-family:system-ui,sans-serif');
   const st=doc.createElement('style');
   st.textContent='.cms-custom-bottom a{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:52px;min-width:52px;gap:3px;color:#16233c;text-decoration:none;font-size:12px;font-weight:700;padding:4px 6px}.cms-custom-bottom svg{width:22px;height:22px}@media(min-width:821px){.cms-custom-bottom{display:none !important}}';
   doc.head.appendChild(st);
   doc.body.appendChild(nav);
   const cur=doc.body.getAttribute('style')||'';
   if(!/padding-bottom/.test(cur))doc.body.setAttribute('style',cur+';padding-bottom:76px');
  }
  fillCustomNav(doc,nav,allBottom,true,bottomReplace);
 }
 /* Beranda/Artikel/Katalog selalu di depan header & menu bawah mobile. */
 doc.querySelectorAll('header nav,nav.bnav').forEach(nav=>{
  const _links=nav.classList.contains('bnav')?siteNavLinks().slice(0,3):siteNavLinks();
  const first=_links.map(([,href])=>[...nav.querySelectorAll(':scope > a')]
   .find(x=>normNavHref(x.getAttribute('href'))===normNavHref(href))).filter(Boolean);
  first.slice().reverse().forEach(a=>nav.insertBefore(a,nav.firstChild));
 });
 doc.querySelectorAll('nav.bnav').forEach(nav=>{
  /* Menu bawah tidak duplikat: Beranda tema (#beranda) kalah dari
     Beranda situs (/), label sama tampil sekali. */
  const _seenB=new Set();
  [...nav.querySelectorAll(':scope > a')].forEach(a=>{
   const _l=(a.textContent||'').trim().toLowerCase();
   if(_l&&_seenB.has(_l))a.style.display='none';else _seenB.add(_l)});
  const links=[...nav.querySelectorAll(':scope > a')].filter(a=>a.style.display!=='none');
  if(links.length>5){let kept=0;
   links.forEach(a=>{const href=normNavHref(a.getAttribute('href'));
    const isSite=siteNavLinks().slice(0,3).some(([,h])=>normNavHref(h)===href);
    const label=(a.textContent||'').trim().toLowerCase();
    const keep=isSite||a.classList.contains('hot')||/booking|kontak|pesan/.test(label);
    if(keep&&kept<5){kept++;a.style.display=''}else a.style.display='none';});
  }
 });
 /* fix85 alamat header/topbar kode pos sama footer: span alamat
    topbar disinkronkan dari bizAddressText SATU sumber dengan
    footer + kontak privasi (demo termasuk kode pos 56111, alamat
    + kode pos pemilik menang, pemilik tanpa kode pos tidak
    ditempeli demo). Tema kosong tanpa alamat: placeholder tetap. */
 {const _ta=bizAddressText(db);const _ts=doc.querySelector('.topbar .wrap>span,.topbar .in>span,.topbar>div>span');
  if(_ta&&_ts){_ts.textContent=_ta;_ts.classList.add('cms-topbar-address');
   /* fix186 alamat topbar tertaut tujuan Maps yang sama
      (nama usaha + alamat utuh), teks tampilan tetap alamat. */
   if(_ts.tagName!=='A'&&!_ts.querySelector('a')){
    const _la=doc.createElement('a');_la.href=mapsHref(db);
    _la.target='_blank';_la.rel='noopener noreferrer';
    _la.setAttribute('aria-label','Buka lokasi '+mapsQueryText(db)+' di Google Maps');
    _la.setAttribute('style','color:inherit;text-decoration:underline;text-underline-offset:3px');
    _la.textContent=_ta;_ts.textContent='';_ts.appendChild(_la)}}}
 groupHeaderNav(doc);ensureFooterNav(doc,db);fixPlaceholderLinks(doc,db);markActiveNav(doc);
}
/* Tema custom/zip lama (bukan bawaan) yang masih membawa placeholder
   lama: gaya hanya angka, pomade monogram .pbox, galeri foto duplikat.
   Deteksi + ganti foto lokal yang sesuai, teks Custom tidak disentuh. */
function upgradeOldPlaceholders(doc,t){
 const niche=t&&t.niche;if(!['kuliner','bengkel','barbershop'].includes(niche))return;
 if(t&&!t.demo)return; /* kosong: slot placeholder memang disengaja */
 const IMG=CMS_BASE+'assets/templates/img/';
 const maps={
  barbershop:{'.gaya':[['fade','barbershop-gaya-fade.jpg','Gaya rambut fade'],['undercut','barbershop-gaya-undercut.jpg','Gaya rambut undercut'],['pompadour','barbershop-gaya-pompadour.jpg','Gaya rambut pompadour'],['buzz','barbershop-gaya-buzz-cut.jpg','Gaya rambut buzz cut']],
   '.produk':[['matte','barbershop-produk-matte-pomade.jpg','Produk styling matte pomade'],['oil','barbershop-produk-oil-pomade.jpg','Produk styling oil based pomade'],['powder','barbershop-produk-hair-powder.jpg','Produk styling hair powder']]},
  kuliner:{'.kat':[['makanan','kuliner-nasi-ayam-geprek.jpg','Kategori makanan'],['minuman','kuliner-mie-ayam-bakso.jpg','Kategori minuman'],['paket','kuliner-sate-ayam.jpg','Kategori paket']]},
  bengkel:{'.feat':[['garansi','bengkel-keunggulan-garansi.jpg','Keunggulan garansi'],['harga','bengkel-keunggulan-harga.jpg','Keunggulan harga transparan'],['mekanik','bengkel-keunggulan-mekanik.jpg','Keunggulan mekanik berpengalaman'],['sparepart','bengkel-keunggulan-sparepart.jpg','Keunggulan sparepart asli']]}
 }[niche]||{};
 let used=false;
 Object.entries(maps).forEach(([sel,list])=>{
  doc.querySelectorAll(sel).forEach((card,i)=>{
   if(card.querySelector('img'))return;
   const h=(card.querySelector('h3')||{}).textContent||'';
   const hit=list.find(([k])=>h.toLowerCase().includes(k))||list[i%list.length];
   if(!hit)return;
   const img=doc.createElement('img');img.className='card-photo cms-upgraded-photo';
   img.src=IMG+hit[1];img.alt=hit[2];img.loading='lazy';img.decoding='async';
   const pbox=card.querySelector('.pbox');
   if(pbox)pbox.replaceWith(img);else card.insertBefore(img,card.firstChild);
   used=true;
  });
 });
 /* Galeri duplikat: foto sama tampil dua kali -> yang berikutnya diganti
    foto lokal berbeda sesuai caption (Detail Cukur Rapi dst). */
 const galPool={barbershop:['barbershop-potongan-presisi-demo-barbershop.jpg','barbershop-cukur-jenggot-dan-hot-towel.jpg','barbershop-galeri-area-tunggu.jpg','barbershop-detail-cukur-rapi.jpg'],
  kuliner:['kuliner-galeri-hidangan-utama.jpg','kuliner-galeri-suasana.jpg','kuliner-galeri-mie.jpg','kuliner-galeri-aneka-lauk.jpg'],
  bengkel:['bengkel-galeri-ruang-servis.jpg','bengkel-galeri-area-mekanik.jpg','bengkel-galeri-ganti-oli.jpg','bengkel-galeri-ban-rem.jpg']}[niche]||[];
 const seen=new Set();
 doc.querySelectorAll('.gal figure, .galeri figure, figure').forEach(fig=>{
  const img=fig.querySelector('img');if(!img)return;
  const cap=((fig.querySelector('figcaption')||{}).textContent||img.alt||'').toLowerCase();
  const src=img.getAttribute('src')||'';
  if(!seen.has(src)){seen.add(src);return}
  let pick=galPool.find(f=>cap.includes('detail')?f.includes('detail'):!seen.has(IMG+f)&&!seen.has('/assets/templates/img/'+f));
  if(!pick)pick=galPool.find(f=>![...seen].some(x=>x.endsWith(f)));
  if(pick){img.src=IMG+pick;seen.add(img.src);used=true}
 });
 /* Avatar inisial barber/mekanik demo diganti foto suasana niche. */
 const avaPool={barbershop:[['barbershop-gaya-fade.jpg','28% 42%'],['barbershop-gaya-pompadour.jpg','82% 28%'],['barbershop-detail-cukur-rapi.jpg','50% 42%']],
  bengkel:['bengkel-keunggulan-mekanik.jpg','bengkel-galeri-area-mekanik.jpg','bengkel-galeri-ganti-oli.jpg'],
  kuliner:['kuliner-galeri-suasana.jpg','kuliner-suasana-makan.jpg','kuliner-galeri-hidangan-utama.jpg']}[niche]||[];
 doc.querySelectorAll('.ava').forEach((ava,i)=>{
  if(ava.querySelector('img')||!avaPool.length)return;
  const card=ava.closest('div');const nm=((card&&card.querySelector('h3'))||{}).textContent||'Tim kami';
  const img=doc.createElement('img');img.className='cms-ava-photo';
  const _ava=avaPool[i%avaPool.length];const _avaSrc=Array.isArray(_ava)?_ava[0]:_ava;const _avaPos=Array.isArray(_ava)?_ava[1]:'50% 35%';
  img.src=IMG+_avaSrc;img.alt='Foto '+nm.trim();img.loading='lazy';img.decoding='async';
  img.setAttribute('style','width:100%;height:100%;object-fit:cover;object-position:'+_avaPos+';display:block;border-radius:50%');
  ava.textContent='';ava.style.overflow='hidden';ava.style.padding='0';ava.appendChild(img);used=true});
 if(used&&!doc.getElementById('cms-upgrade-style')){
  const st=doc.createElement('style');st.id='cms-upgrade-style';
  st.textContent='.cms-upgraded-photo{max-width:none;width:calc(100% + 44px);height:172px;object-fit:cover;display:block;margin:-22px -22px 16px;background:#d8e2d9}@media(max-width:760px){.cms-upgraded-photo{width:calc(100% + 36px);margin:-18px -18px 14px;height:190px}}';
  doc.head.appendChild(st);
 }
}
function polishImages(doc){
 /* fix64 audit aksesibilitas: skip link ke konten utama, fokus
    keyboard terlihat global, gerak dikurangi bila diminta sistem. */
 if(doc.body&&!doc.querySelector('.cms-skip-link')){
  const _m=doc.querySelector('main');
  if(_m){if(!_m.id)_m.id='cmsMainContent';_m.setAttribute('tabindex','-1');
   const _sk=doc.createElement('a');_sk.className='cms-skip-link';
   _sk.href=location.pathname+'#'+_m.id;_sk.textContent='Lewati ke konten utama';
   doc.body.insertBefore(_sk,doc.body.firstChild)}}
 if(!doc.getElementById('cms-a11y-style')){const _as=doc.createElement('style');
  _as.id='cms-a11y-style';
  _as.textContent='.cms-skip-link{position:absolute;left:12px;top:-64px;z-index:9999;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font-weight:900;padding:12px 18px;border-radius:999px;text-decoration:none;transition:top .15s ease}'
  +'.cms-skip-link:focus{top:12px}'
  +'a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible,[tabindex]:focus-visible{outline:3px solid #f2b705;outline-offset:2px}'
  +'@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms !important;animation-iteration-count:1 !important;transition-duration:.01ms !important;scroll-behavior:auto !important}}';
  doc.head.appendChild(_as)}
 /* Performa + aksesibilitas gambar depan: gambar pertama prioritas,
    sisanya lazy; decoding async; alt kosong diisi dari nama file bila ada.
    Hero tidak boleh tampil bidang krem kosong saat gambar belum termuat:
    latar gradasi hangat di gambar + wadahnya, preload gambar hero,
    dan bila gagal alt tampil terbaca di atas gradasi (bukan opacity 0). */
 if(!doc.getElementById('cms-img-style')){const st=doc.createElement('style');st.id='cms-img-style';
  st.textContent='.cms-hero-img{background:#e3d9c2}'+'.cms-hero-wrap{position:relative}'+'.cms-hero-label{position:absolute;inset:auto 14px 14px auto;z-index:2;padding:6px 12px;border-radius:999px;background:rgba(11,30,63,.72);color:#fff;font-size:12px;font-weight:800;pointer-events:none;transition:opacity .3s ease}'
  +'.cms-content-img{background:#e6ddc9}'
  +'img.cms-img-pending{background:#ddd2b8;color:#33415e;font-weight:700}'
  +'.cms-card-skeleton{position:absolute;inset:0;z-index:5;min-height:320px;background:var(--cms-panel-bg,#fff);border-radius:inherit;padding:18px;box-sizing:border-box;pointer-events:none;overflow:hidden;opacity:1;transition:opacity .35s ease}'
  +'.cms-card-skeleton i{display:block;border-radius:14px;background:var(--cms-panel-tint,#e8dfc2)}'+'.cms-card-skeleton .sk-label{display:none !important;position:absolute;top:30px;left:50%;transform:translateX(-50%);z-index:2;padding:8px 16px;border-radius:999px;background:var(--cms-panel-accent,#0b1e3f);color:var(--cms-panel-bg,#fff);font-size:13.5px;font-weight:900;white-space:nowrap;box-shadow:none;border:1.5px solid var(--cms-panel-border,#fff)}'+'.cms-card-skeleton .sk-img{height:190px}'
  +'.cms-card-skeleton .sk-img{height:190px;border-radius:18px;margin-bottom:14px}'
  +'.cms-card-skeleton .sk-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.cms-card-skeleton .sk-chips i{height:28px;border-radius:999px;width:86px}.cms-card-skeleton .sk-chips i:nth-child(2){width:64px}.cms-card-skeleton .sk-chips i:nth-child(3){width:76px}.cms-card-skeleton .sk-chips i:nth-child(4){width:70px}'
  +'.cms-card-skeleton .sk-line{height:16px;margin-bottom:10px}.cms-card-skeleton .sk-line.short{width:62%}'
  +'.cms-card-skeleton .sk-title{height:20px;width:72%;margin-bottom:12px}.cms-card-skeleton .sk-price{height:26px;width:46%;margin:14px 0}.cms-card-skeleton .sk-btn{height:46px;border-radius:999px;margin-bottom:10px}'
  +'@media(prefers-reduced-motion:reduce){.cms-card-skeleton i{animation:none}}'
  +'@media(prefers-reduced-motion:reduce){img.cms-img-pending{animation:none}}'
  +'.cms-img-badge{position:absolute;inset:auto 12px 12px auto;z-index:2;display:inline-flex;align-items:center;gap:7px;padding:6px 12px;border-radius:999px;background:rgba(12,59,46,.82);color:#fff;font-size:12px;font-weight:800;pointer-events:none;transition:opacity .3s ease}'
  +'.cms-img-badge img{width:16px;height:16px;border-radius:4px;object-fit:contain}'
  +'img.cms-img-error{object-fit:contain !important;box-sizing:border-box;padding:28px;'
  +'background:#e3d9c2;color:#33415e;'
  +'font-weight:700;text-align:center;min-height:180px}';
  doc.head.appendChild(st)}
 let heroPreloaded=false;
 let _thumbN=0;let _thumbPreload=0;
 /* fix73 skeleton testimoni cepat: rute dalam tanpa foto utama
    (testimoni/detail testimoni/privasi/arsip/agenda/FAQ/tim/
    portofolio) tidak menambah preload gambar hero/thumbnail
    template beranda — bandwidth untuk isi halaman itu sendiri. */
 const _noImgPreload=!!(window.__cmsTesti||window.__cmsTestiDetail||window.__cmsPrivasi||window.__cmsArchive||window.__cmsAgenda||window.__cmsFaq||window.__cmsTim||window.__cmsPortofolio);
 doc.querySelectorAll('img').forEach((img,i)=>{
  img.decoding='async';
  const _thumb=!!img.closest('.cms-catalog-card,.cms-galeri-item,.cms-related-card,.cms-home-article-card,.cms-archive-card,section#galeri,.galeri,.produk,.gaya,.paket,.svc,.mek,.grid3,.grid4');
  if(_thumb&&!img.closest('.hero,[class*="hero"]')){
   const _full=img.getAttribute('src')||'';const _th=cmsThumbSrc(_full);
   if(_th!==_full){img.dataset.cmsFullSrc=_full;img.src=_th}
   /* fix71 alt kosong galeri (caption tampil) tidak diisi ulang di polish. */
   /* fix70 alt kartu beranda non-katalog (mis. reservasi) ikut pola
      natural: tanpa awalan Foto, kalimat ditutup titik. */
   if(img.alt&&img.alt.trim().length>=40){let _a=img.alt.trim().replace(/^foto\s+/i,'');
    _a=_a.charAt(0).toUpperCase()+_a.slice(1);img.alt=/[.!?]$/.test(_a)?_a:_a+'.'}}
  if(i===0){img.loading='eager';img.fetchPriority='high';if(_thumb)_thumbN++}
  else if(_thumb){const _tn=_thumbN++;img.loading='eager';
   /* fix71 di rute detail, thumbnail terkait prioritas rendah dan
      tanpa preload — bandwidth untuk foto utama detail dulu. */
   img.setAttribute('fetchpriority',window.__cmsProduct?'low':(_tn<3?'high':'auto'));
   const _ts=img.getAttribute('src')||'';
   if(!_noImgPreload&&!window.__cmsProduct&&_tn<3&&/^(https:\/\/|\/)/i.test(_ts)&&!doc.head.querySelector('link[rel="preload"][as="image"][href="'+_ts.replace(/"/g,'')+'"]')){_thumbPreload++;
    const _pl=doc.createElement('link');_pl.rel='preload';_pl.as='image';_pl.href=_ts;
    _pl.setAttribute('fetchpriority','high');doc.head.appendChild(_pl)}}
  else if(!img.getAttribute('loading'))img.loading='lazy';
  if(!img.hasAttribute('alt')){const f=(img.getAttribute('src')||'').split('/').pop().split('?')[0].replace(/\.[a-z0-9]+$/i,'').replace(/[-_]+/g,' ').trim();img.alt=f||''}
  const src=img.getAttribute('src')||'';
  const isLogo=/logo/i.test(img.className||'')||/logo-a/.test(src)
   ||!!img.closest('header .brand,header .logo,footer .brand,.skl-brand');
  const inHero=!!img.closest('.hero,[class*="hero"],.beranda')||/hero/.test(img.className||'');
  if(isLogo)return;
  if(inHero||i===0){
   img.classList.add('cms-hero-img');
   const wrap=img.closest('figure,picture,[class*="hero-photo"],[class*="hero-media"],[class*="hero-img"],[class*="photo"]');
   if(wrap&&!wrap.style.background)wrap.style.background='#e3d9c2';
   if(wrap&&img.alt){wrap.classList.add('cms-hero-wrap');
    const lab=doc.createElement('span');lab.className='cms-hero-label';lab.textContent=img.alt;
    wrap.appendChild(lab);
    img.addEventListener('load',()=>{lab.style.opacity='0';setTimeout(()=>lab.remove(),350)},{once:true});
    img.addEventListener('error',()=>{lab.textContent=img.alt},{once:true});
   }
   img.classList.add('cms-img-pending');
   img.setAttribute('onerror',"this.classList.remove('cms-img-pending');this.classList.add('cms-img-error');this.style.opacity='1'");
   img.setAttribute('onload',"this.classList.remove('cms-img-pending');this.classList.remove('cms-img-error');this.style.opacity='1'");
   if(img.naturalWidth>0){img.classList.remove('cms-img-pending');img.classList.add('cms-img-loaded')}
   if(!_noImgPreload&&!heroPreloaded&&(/^(https:\/\/|\/)/i.test(src))){
    heroPreloaded=true;
    const pl=doc.createElement('link');pl.rel='preload';pl.as='image';pl.href=src;
    pl.setAttribute('fetchpriority','high');doc.head.appendChild(pl);
   }
  }else if(!img.closest('header,footer,nav')){
   img.classList.add('cms-content-img');
   img.classList.add('cms-img-pending');
   /* Galeri/kartu pending: badge logo + label di atas shimmer, bukan
      kotak beige polos. Badge hilang saat foto tampil. */
   const fig=img.closest('figure');
   /* Caption tidak dobel bertumpuk: figure ber-figcaption sudah punya
      caption di bawah foto, jangan tambah badge alt di atasnya. */
   if(fig&&img.alt&&!fig.querySelector('figcaption')){
    fig.style.position=fig.style.position||'relative';
    const bd=doc.createElement('span');bd.className='cms-img-badge';
    const lg=doc.createElement('img');lg.src=CMS_BASE+'assets/logo-a-192.png';lg.alt='';bd.appendChild(lg);
    bd.appendChild(doc.createTextNode(img.alt.slice(0,42)));fig.appendChild(bd);
    img.addEventListener('load',()=>{bd.style.opacity='0';setTimeout(()=>bd.remove(),320)},{once:true});
   }
   img.setAttribute('onerror',"this.classList.remove('cms-img-pending');this.classList.add('cms-img-error');this.style.opacity='1'");
   img.setAttribute('onload',"this.classList.remove('cms-img-pending');this.classList.remove('cms-img-error')");
   if(img.naturalWidth>0){img.classList.remove('cms-img-pending');img.classList.add('cms-img-loaded');
    const _bd=img.closest('figure')&&img.closest('figure').querySelector('.cms-img-badge');if(_bd)_bd.remove()}
  }
 });
 /* fix67 preload disiplin: buang preload gambar yang sudah tidak
    ada di halaman (render awal beranda -> katalog/galeri) dan
    duplikatnya, sisakan maks 4 agar tidak berebut bandwidth. */
 {const _live=new Set([...doc.images].map(i=>i.getAttribute('src')||''));
  const _seen=new Set();let _kept=0;
  const _cap=(window.__cmsGaleri||window.__cmsCatalog)?6:4; /* fix70 galeri: 6 thumbnail boleh preload semua; fix72 katalog sama */
  doc.head.querySelectorAll('link[rel="preload"][as="image"]').forEach(pl=>{
   const h=pl.getAttribute('href')||'';
   if(_seen.has(h)||_kept>=_cap||(_live.size&&![..._live].some(x=>x===h||('/'+x.replace(/^\//,''))===h)))pl.remove();
   else{_seen.add(h);_kept++}})}
}
/* Harga SATU sumber = menu Katalog. Kartu template demo yang namanya
   sama dengan item katalog (Matte Pomade, Nasi Ayam Geprek, Servis
   Oli, Paket Gentleman, dst) harganya disinkronkan dari katalog —
   kartu beranda, katalog, detail, keranjang, WA, schema tidak boleh
   beda (temuan: Matte kartu Rp45.000 vs detail Rp75.000). Format
   seragam Rp45.000 di semua niche. */
/* fix129 ikon keranjang SATU pola SVG currentColor tegas di semua
   tombol/bar/panel (emoji troli pucat beda-beda antar perangkat). */
const CMS_CART_SVG='<svg class="cms-cart-ico" aria-hidden="true" focusable="false" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex:0 0 auto;vertical-align:-3px"><circle cx="9" cy="20" r="1.6" fill="currentColor" stroke="none"/><circle cx="17" cy="20" r="1.6" fill="currentColor" stroke="none"/><path d="M2.5 3h2l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.9a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/></svg>';
function setCartAddLabel(btn,x,iconOnly){
 /* fix218 Kuliner baris menu: cukup ikon keranjang, tanpa tulisan,
    agar tetap satu baris di samping harga dan kartu tidak melebar
    ke bawah. Nama aksesibel tetap di aria-label tombol. */
 if(iconOnly){btn.innerHTML=CMS_CART_SVG;btn.classList.add('cms-prow-add-icon');
  btn.style.display='inline-flex';btn.style.alignItems='center';btn.style.justifyContent='center';btn.style.gap='0';return}
 if(x&&x.stock==='Habis'){btn.textContent=habisLabel(x);return}
 btn.innerHTML=CMS_CART_SVG+'<span>+ Keranjang</span>';
 btn.style.display='inline-flex';btn.style.alignItems='center';btn.style.justifyContent='center';btn.style.gap='7px'}
/* fix130 ikon keranjang header + jumlah: selalu terlihat di header
   tema (desktop/mobile), klik membuka panel keranjang halaman ini;
   jumlah = total qty keranjang pengunjung, diperbarui renderCart. */
function updateHeaderCart(doc,count){
 const panel=doc.getElementById?doc.getElementById('cmsCartPanel'):null;
 const open=!!(panel&&!panel.hidden);
 doc.querySelectorAll('.cms-header-cart').forEach(b=>{
  const c=b.querySelector('.cms-header-cart-count');
  if(c)c.textContent=String(Math.max(0,Math.round(Number(count)||0)));
  b.setAttribute('aria-expanded',open?'true':'false');
  b.setAttribute('aria-controls','cmsCartPanel');
  /* fix164 label header ikut status panel tanpa menjadi tombol
     tutup kedua: terbuka = panel terbuka (klik menuju panel),
     tertutup = lihat; satu-satunya tombol tutup = × Tutup panel. */
  b.setAttribute('aria-label','Keranjang Anda, '+(count?count+' item':'masih kosong')
   +(open?' — panel terbuka':' — lihat keranjang'))})}
function ensureHeaderCart(doc,db){
 if(typeof isBawaanHome==='function'&&isBawaanHome())return;
 const header=doc.querySelector('header.site,header');if(!header)return;
 if(!catalogItems(db||{}).some(x=>x.stock!=='Habis'))return;
 let btn=header.querySelector('.cms-header-cart');
 if(!btn){
  btn=doc.createElement('button');btn.type='button';btn.className='cms-header-cart';
  btn.dataset.cartOpen='1';btn.dataset.headerCart='1';
  btn.innerHTML=CMS_CART_SVG+'<span class="cms-header-cart-count" aria-hidden="true">0</span>';
  btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','cmsCartPanel');
  const nav=header.querySelector('.nav')||header;
  const anchor=nav.querySelector('.burger,label[for="navtoggle"]')||nav.querySelector('a.btn[href*="wa.me"],a.btn');
  if(anchor&&anchor.parentNode===nav)nav.insertBefore(btn,anchor);else nav.appendChild(btn)}
 let count=0;try{count=cartLines(db||{}).reduce((n,l)=>n+l.qty,0)}catch(e){}
 updateHeaderCart(doc,count)}
/* fix157 kontras kartu gelap beranda: baris suntikan CMS
   (durasi/penilaian/ketersediaan/satuan harga) warnanya gelap
   tetap untuk kartu terang, sehingga di kartu paket gelap
   (Gentleman hijau zamrud, Garasi arang) hampir tidak terbaca
   (kontras 1,0-1,9). Luminansi latar kartu diukur saat render;
   kartu gelap memakai teks terang satu tone netral, kartu
   terang tidak diubah. */
function cmsDarkCardContrast(doc,card){
 try{
  const bg=getComputedStyle(card).backgroundColor||'';
  const m=bg.match(/[\d.]+/g);if(!m||m.length<3)return;
  if(m.length>3&&Number(m[3])===0)return;
  const f=v=>{v=Number(v)/255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};
  const lum=0.2126*f(m[0])+0.7152*f(m[1])+0.0722*f(m[2]);
  if(lum>0.18)return;
  card.classList.add('cms-card-dark');
  card.querySelectorAll('.cms-home-duration,.cms-home-rating,.cms-home-stock-line')
   .forEach(e=>{e.style.color='#f2f7f4'});
  card.querySelectorAll('.price small,.harga small,[class*=price] small,[class*=harga] small')
   .forEach(e=>{e.style.color='#e2ede6'});
  card.querySelectorAll('.price s,.harga s').forEach(e=>{e.style.color='#c9d8cf'});
  card.querySelectorAll('.cms-hemat-label').forEach(e=>{e.style.color='#ffc9b8'});
 }catch(e){}}
function syncCatalogPrices(doc,db,site){
 syncBusinessHours(doc,db||{});
 const items=(typeof catalogItems==='function')?catalogItems(db||{}):[];
 const byName=new Map(items.map(x=>[x.name.toLowerCase(),x]));
 [['fade','Potong Fade'],['undercut','Potong Undercut'],['pompadour','Potong Pompadour'],['buzz cut','Potong Buzz Cut']]
  .forEach(([alias,name])=>{const x=byName.get(name.toLowerCase());if(x&&!byName.has(alias))byName.set(alias,x)});
 const fmt=n=>'Rp'+Math.round(Number(n)||0).toLocaleString('id-ID');
 doc.querySelectorAll('h3').forEach(h=>{
  const x=byName.get((h.textContent||'').trim().toLowerCase());if(!x)return;
  const card=h.closest('div,article,li,section');if(!card)return;
  /* fix166 tautan Paket Gentleman menuju kartu spesifik
     #paket-gentleman, bukan judul umum section #paket:
     kartu beranda diberi id slug-nya dan tautan menu/footer
     lama berlabel persis Paket Gentleman href #paket
     dinormalkan; judul/gambar kartu tetap tautan detail
     /katalog/paket-gentleman. */
  if(x.slug==='paket-gentleman'&&card.closest('section#paket')&&!card.id)
   card.id='paket-gentleman';
  /* Judul + gambar kartu beranda = tautan detail, sama seperti katalog. */
  if(!h.querySelector('a')){const hl=doc.createElement('a');
   hl.href=CMS_BASE+'katalog/'+x.slug;hl.className='cms-home-detail-link';
   hl.setAttribute('style','color:inherit;text-decoration:none');
   while(h.firstChild)hl.appendChild(h.firstChild);h.appendChild(hl)}
  const _im=card.querySelector('img');if(_im)_im.alt=cmsProductAlt(x,_im.alt);
  if(_im&&!_im.closest('a')){const ia=doc.createElement('a');
   ia.href=CMS_BASE+'katalog/'+x.slug;ia.className='cms-home-detail-img';
   ia.setAttribute('aria-label',x.name);ia.setAttribute('style','display:block');
   _im.parentNode.insertBefore(ia,_im);ia.appendChild(_im)}
  const priceEl=card.querySelector('.price,.harga,[class*=price],[class*=harga]');
  if(priceEl){
   const _mulai=/^\s*Mulai\b/i.test(priceEl.textContent||'')||card.classList.contains('gaya');
   priceEl.style.whiteSpace='nowrap';priceEl.dataset.priceValue=x.promo||x.price;
   priceEl.textContent=_mulai?'Mulai ':'';
   if(x.promo){const sEl=doc.createElement('s');sEl.textContent=fmt(x.price);
    sEl.setAttribute('style','color:#4d5f7d;margin-right:8px;font-size:.78em');priceEl.appendChild(sEl)}
   priceEl.appendChild(doc.createTextNode(fmt(x.promo||x.price)));
   if(x.promo&&!styleRangeFor(readDb(),x).isRange){const hm=doc.createElement('span');hm.className='cms-hemat-label';
    hm.textContent=' Hemat '+Math.round((1-x.promo/x.price)*100)+'%';
    hm.setAttribute('style','color:#8a1f1f;font-weight:900;font-size:.78em');priceEl.appendChild(hm)}
   if(x.unit){const sm=doc.createElement('small');sm.textContent=x.unit;priceEl.appendChild(sm)}
  }
  /* Badge SATU builder dengan katalog/detail/terkait: jumlah, urutan,
     dan wrap chip sama persis di semua kartu. */
  card.querySelectorAll('.tag').forEach(tg=>tg.remove());
  if(!card.querySelector('.cms-product-badges,.cms-home-badges')){
   const bd=productBadges(doc,x);bd.classList.add('cms-home-badges');
   h.parentNode.insertBefore(bd,h);
  }else{
   const old=card.querySelector('.cms-product-badges,.cms-home-badges');
   const bd=productBadges(doc,x);bd.classList.add('cms-home-badges');
   old.replaceWith(bd);
  }
  /* fix91 kartu beranda jumlah stok + penilaian tampil eksplisit
     sama seperti kartu katalog, tepat di bawah badge. */
  card.querySelectorAll('.cms-home-stock-line,.cms-home-rating,.cms-home-duration').forEach(e=>e.remove());
  {const _bd=card.querySelector('.cms-home-badges');
   if(_bd){const _sl=productStockLine(doc,x,'cms-home-stock-line');
    const _rl=productRatingLine(doc,db,x,'cms-home-rating');
    const _dl=productDurationLine(doc,x,'cms-home-duration');
    _bd.after(_rl);if(_dl)_bd.after(_dl);_bd.after(_sl)}}
  /* fix152 kartu paket beranda isi = detail: ul template statis
     (Gentleman 4 item, Premium "Semua isi...") diganti daftar isi
     katalog yang sama persis dengan detail. */
  {const _ul=card.querySelector('ul');const _isi=_ul?packageContentsList(db,x):[];
   if(_ul&&_isi.length){_ul.className='cms-paket-isi';_ul.textContent='';
    _isi.forEach(t=>{const li=doc.createElement('li');li.textContent=t;_ul.appendChild(li)})}}
  cmsDarkCardContrast(doc,card);
  card.querySelectorAll('a[href*="wa.me/"]').forEach(a=>{
   const m=(a.getAttribute('href')||'').match(/wa\.me\/(\d{9,15})/);if(!m)return;
   a.href='https://wa.me/'+m[1]+'?text='+encodeURIComponent('Halo '+(site||brandName(db))
    +', saya mau pesan '+x.name+' ('+fmt(x.promo||x.price)+(x.unit||'')+').');
   a.classList.add('cms-catalog-order');
   if(!/via WhatsApp$/.test((a.textContent||'').trim()))
    a.textContent=/paket/i.test(x.name)?'Pesan Paket via WhatsApp'
     :x.stock==='Pre-order'?'Pre-order via WhatsApp':'Pesan via WhatsApp';
   /* Aksi beranda sama katalog/detail: tombol + Keranjang di samping
      Pesan via WhatsApp (Habis: tombol mati jujur). Hanya beranda:
      kartu katalog/detail sudah punya aksi sendiri, jangan dobel. */
   const _isHome=!window.__cmsUnknown&&!window.__cmsArticle&&!window.__cmsArchive&&!window.__cmsCatalog&&!window.__cmsProduct&&!window.__cmsAgenda&&!window.__cmsFaq&&!window.__cmsPrivasi&&!window.__cmsTesti&&!window.__cmsGaleri&&!window.__cmsTim&&!window.__cmsPortofolio&&!window.__cmsOpini&&!window.__cmsRedaksi&&!window.__cmsKursus;
   if(_isHome&&!card.querySelector('.cms-home-detail-btn')){
    const det=doc.createElement('a');det.className='cms-home-detail-btn';
    det.href=CMS_BASE+'katalog/'+x.slug;det.textContent='Lihat Detail \u2192';det.setAttribute('aria-label','Lihat Detail '+x.name);
    a.parentNode.insertBefore(det,a)}
   if(_isHome&&!card.querySelector('[data-cart-add="'+x.id+'"]')){
    const cb=doc.createElement('button');cb.type='button';cb.className='cms-cart-add cms-home-cart-add';
    cb.dataset.cartAdd=x.id;setCartAddLabel(cb,x);
    cb.setAttribute('aria-label','Tambahkan '+x.name+' ke keranjang');
    if(x.stock==='Habis')cb.disabled=true;
    cb.setAttribute('style','border:2px solid #0b1e3f;background:#fff;color:#0b1e3f;font:inherit;cursor:pointer');
    a.parentNode.insertBefore(cb,a.nextSibling);
   }
   /* fix56 CTA beranda tidak ramai: sesudah Detail+Keranjang
      terpasang, tautan WA kartu dihapus (WA header/detail tetap). */
   if(_isHome)a.remove();
  });
 });
 function _isHomeCard(card){return !window.__cmsUnknown&&!window.__cmsArticle&&!window.__cmsArchive&&!window.__cmsCatalog&&!window.__cmsProduct&&!window.__cmsAgenda&&!window.__cmsFaq&&!window.__cmsPrivasi&&!window.__cmsTesti&&!window.__cmsGaleri&&!window.__cmsTim&&!window.__cmsPortofolio&&!window.__cmsOpini&&!window.__cmsRedaksi&&!window.__cmsKursus}
 /* Kartu gaya tanpa tautan WA tetap punya Lihat Detail. */
 doc.querySelectorAll('.gaya').forEach(card=>{
  const h=card.querySelector('h3');if(!h)return;
  const x=byName.get((h.textContent||'').trim().toLowerCase());if(!x)return;
  let act=card.querySelector('.cms-gaya-actions');
  if(!act){act=doc.createElement('div');act.className='cms-gaya-actions';card.appendChild(act)}
  if(!act.querySelector('.cms-home-detail-btn')){
   const det=doc.createElement('a');det.className='cms-home-detail-btn';
   det.href=CMS_BASE+'katalog/'+x.slug;det.textContent='Lihat Detail \u2192';
   det.setAttribute('aria-label','Lihat Detail '+x.name);act.appendChild(det)}
  if(!card.querySelector('[data-cart-add="'+x.id+'"]')){
   const cb=doc.createElement('button');cb.type='button';cb.className='cms-cart-add cms-home-cart-add';
   cb.dataset.cartAdd=x.id;setCartAddLabel(cb,x);
   cb.setAttribute('aria-label','Tambahkan '+x.name+' ke keranjang');if(x.stock==='Habis')cb.disabled=true;
   act.appendChild(cb)}
});
 /* Baris daftar harga (.prow) satu sumber katalog juga: nama persis
    atau alias sate; harga promo coret + Hemat% sama seperti katalog. */
 [['sate ayam (10 tusuk)','Sate Ayam Madura']].forEach(([alias,name])=>{
  const x=byName.get(name.toLowerCase());if(x&&!byName.has(alias))byName.set(alias,x)});
 doc.querySelectorAll('.prow').forEach(row=>{
  const nm=row.querySelector('.nm'),pr=row.querySelector('.pr');if(!nm||!pr)return;
  const x=byName.get((nm.textContent||'').trim().toLowerCase());if(!x)return;
  row.classList.add('cms-prow-orderable','cms-prow-grid');row.dataset.catalogSlug=x.slug;
  if(!nm.querySelector('a')){const hl=doc.createElement('a');
   hl.href=CMS_BASE+'katalog/'+x.slug;hl.className='cms-prow-detail-link';
   hl.setAttribute('style','color:inherit;text-decoration:none');
   hl.setAttribute('aria-label','Lihat Detail '+x.name);
   while(nm.firstChild)hl.appendChild(nm.firstChild);nm.appendChild(hl)}
  /* fix129 daftar harga vs kartu gaya tidak bertentangan: baris
     "Potong Rambut — semua gaya" menampilkan RENTANG harga gaya
     dari katalog (termurah-termahal), bukan satu angka yang
     menyangkal kartu Pompadour/Buzz Cut. */
  const _ds=row.querySelector('.ds');
  if(_ds&&x.name==='Potong Anak')_ds.textContent=(_ds.textContent||'').replace(/usia di bawah 12(?: tahun| thn)?/g,'usia 5–12 tahun');
  if(x.name==='Potong Rambut'&&_ds&&/semua gaya/i.test(_ds.textContent||'')){
   const _gaya=items.filter(y=>/^Potong (Fade|Undercut|Pompadour|Buzz Cut)$/.test(y.name));
   if(_gaya.length>1){const _ps=_gaya.map(y=>y.promo||y.price);
    _ds.textContent='Rincian gaya: '+_gaya.map(y=>y.name.replace(/^Potong /,'')+' '+fmt(y.promo||y.price)+(y.duration?' ('+y.duration+')':'')).join(' · ')
      +(()=>{const _ls=bookingLastStart(x);return x.duration?' · Durasi '+x.duration+(_ls?' · '+bookingLastStartShort(_ls):''):''})();
    _ds.classList.add('cms-prow-style-prices');
    _ds.setAttribute('style','white-space:normal;overflow:visible;text-overflow:clip;line-height:1.55');
    pr.dataset.priceValue=Math.min(..._ps);pr.dataset.priceMax=Math.max(..._ps);
    pr.textContent=fmt(Math.min(..._ps))+'\u2013'+fmt(Math.max(..._ps))+(x.unit||'');
    if(!row.querySelector('.cms-prow-add')){
     const cb=doc.createElement('button');cb.type='button';
     cb.className='cms-cart-add cms-prow-add';cb.dataset.cartAdd=x.id;
     setCartAddLabel(cb,x,(themeOf(db||readDb()||{},null)||{}).niche==='kuliner');
     cb.setAttribute('aria-label','Tambahkan '+x.name+' ke keranjang');
     if(x.stock==='Habis')cb.disabled=true;
     cb.setAttribute('style','flex:0 0 auto;min-height:44px;padding:8px 13px;border:0;border-radius:14px;font:inherit;font-size:12.5px;font-weight:900;cursor:pointer;box-sizing:border-box;white-space:nowrap');
     row.appendChild(cb)}
    return}}
  pr.dataset.priceValue=x.promo||x.price;pr.textContent='';
  if(x.promo){const sEl=doc.createElement('s');sEl.textContent=fmt(x.price);
   sEl.setAttribute('style','color:#4d5f7d;margin-right:6px;font-size:.82em');pr.appendChild(sEl)}
  pr.appendChild(doc.createTextNode(fmt(x.promo||x.price)+(x.unit||'')));
   if(_ds&&x.duration&&!/Mulai terakhir/.test(_ds.textContent||'')){
    const _ls=bookingLastStart(x);
    const _pn=packageDurationCardNote(x);
    _ds.textContent=(_ds.textContent?_ds.textContent.trim()+' · ':'')
     +'Durasi '+x.duration+(_ls?' · '+bookingLastStartShort(_ls):'')
     +(_pn?' · '+_pn:'');
    _ds.setAttribute('style','white-space:normal;overflow:visible;text-overflow:clip;line-height:1.55')}
  if(x.promo&&!styleRangeFor(readDb(),x).isRange){const hm=doc.createElement('span');hm.className='cms-hemat-label';
   hm.textContent=' Hemat '+Math.round((1-x.promo/x.price)*100)+'%';
   hm.setAttribute('style','color:#8a1f1f;font-weight:900;font-size:.82em');pr.appendChild(hm)}
  if(!row.querySelector('.cms-prow-add')){
   const cb=doc.createElement('button');cb.type='button';
   cb.className='cms-cart-add cms-prow-add';cb.dataset.cartAdd=x.id;
   setCartAddLabel(cb,x,(themeOf(db||readDb()||{},null)||{}).niche==='kuliner');
   cb.setAttribute('aria-label','Tambahkan '+x.name+' ke keranjang');
   if(x.stock==='Habis')cb.disabled=true;
   cb.setAttribute('style','flex:0 0 auto;min-height:44px;padding:8px 13px;border:0;border-radius:14px;font:inherit;font-size:12.5px;font-weight:900;cursor:pointer;box-sizing:border-box;white-space:nowrap');
   row.appendChild(cb)}});
 /* Badge hero "Mulai Rp…" = harga termurah katalog saat ini. */
 const _hb=doc.querySelector('.hero-badge');
 if(_hb&&items.length&&/Mulai\s+Rp/i.test(_hb.textContent||'')){
  const _min=Math.min(...items.map(x=>x.promo||x.price).filter(v=>v>0));
  if(isFinite(_min)){_hb.textContent='Mulai '+fmt(_min);_hb.dataset.priceValue=_min}}
 /* Beranda punya panel + bar keranjang yang sama seperti katalog/
    detail bila ada kartu produk beranda yang bisa dipesan. */
 if(doc.querySelector('.cms-home-cart-add,.cms-prow-add')&&!doc.getElementById('cmsCartPanel')){
  const wrap=doc.createElement('div');wrap.className='cms-home-cart';
  wrap.setAttribute('style','max-width:1140px;margin:0 auto;padding:8px 20px 8px;box-sizing:border-box;width:100%');
  wrap.appendChild(buildCartBar(doc));wrap.appendChild(buildCartPanel(doc,db||{}));
  const footer=doc.querySelector('footer');
  if(footer)doc.body.insertBefore(wrap,footer);else doc.body.appendChild(wrap);
 }
 /* fix166 tautan lama menu/footer berlabel persis
    Paket Gentleman yang masih href #paket diarahkan ke kartu
    spesifik; tautan Paket umum tema lain tidak diubah. */
 doc.querySelectorAll('header nav a,footer a,nav.bnav a,.cms-footer-nav a')
  .forEach(a=>{
   if((a.textContent||'').trim()!=='Paket Gentleman')return;
   const href=a.getAttribute('href')||'';
   if(href==='#paket')a.setAttribute('href','#paket-gentleman');
   else if(href===CMS_BASE+'#paket'||href==='/#paket')
    a.setAttribute('href',CMS_BASE+'#paket-gentleman')});
 /* Normalisasi format harga teks template: Rp 45.000 / Rp45 ribu /
    Rp45rb -> Rp45.000. */
 const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);let n;
 while((n=walker.nextNode())){
  if(!/Rp/.test(n.nodeValue))continue;
  n.nodeValue=n.nodeValue
   .replace(/Rp\s*(\d+(?:[.,]\d+)?)\s*(?:ribu|rb)\b/gi,(m,v)=>fmt(parseFloat(v.replace(',','.'))*1000))
   .replace(/Rp\s+(\d[\d.]*)/g,'Rp$1')
   .replace(/(Rp\d[\d.]*)\s+\/(pak|paket|porsi|orang|servis|pcs|unit|item)\b/g,'$1/$2');
 }
}
/* Detailing publik satu pola: tepi container sejajar, strip atas
   satu garis, label WA seragam, sapaan Anda, spasi titik dua/pisah,
   panah konsisten, breadcrumb satu pemisah. */
function polishPublic(doc){
 /* Warna WhatsApp mengikuti tone template, bukan hijau generik:
    kuliner emas, bengkel oranye/arang, barbershop zamrud-emas,
    bawaan navy-emas. Teks kontras tinggi, ikon WA tetap dikenali. */
 const _db=readDb()||{};const _t=themeOf(_db,null);
 const _niche=(_t&&(_t.niche||(['kuliner','bengkel','barbershop'].find(n=>String(_t.id||_t.name||'').toLowerCase().includes(n)))))||'bawaan';
 if(doc.documentElement)doc.documentElement.dataset.cmsNiche=_niche;if(doc.body){doc.body.dataset.cmsNiche=_niche;
  const _isContent=!!(window.__cmsArticle||window.__cmsArchive||window.__cmsTesti||window.__cmsTestiDetail||window.__cmsGaleri||window.__cmsAgenda||window.__cmsFaq||window.__cmsPrivasi||window.__cmsTim||window.__cmsPortofolio);
  doc.body.classList.toggle('cms-content-page',_isContent)}
 if(!doc.getElementById('cms-polish-style')){const ps=doc.createElement('style');ps.id='cms-polish-style';
  const _av={kuliner:['#ffd23f','#241a00','#8a6500'],bengkel:['#ff8c3b','#201005','#7c2d12'],barbershop:['#116149','#ffe873','#c9a24b']}[_niche]||['#123a75','#ffd23f','#c9a24b'];
  ps.textContent=
  /* Tiga lapis strip atas (promo plugin, topbar, strip/pil) tepinya
     sejajar container konten 1100px (wrap 1140 - gutter 20x2). */
  'body{margin:0}'
  +'[data-cms-plugin="banner-promo"],.strip{width:min(1100px,calc(100% - 40px)) !important;max-width:1100px !important;margin-left:auto !important;margin-right:auto !important;box-sizing:border-box}'
  +'.topbar .wrap,header.site .wrap,header.site .nav,footer.site .wrap{max-width:1140px;margin-left:auto;margin-right:auto;padding-left:20px;padding-right:20px;box-sizing:border-box}'
  /* Promo/topbar/pil satu garis, tidak bertumpuk aneh. */
  +'[data-cms-plugin="banner-promo"]{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  +'.topbar .wrap{flex-wrap:nowrap !important}.topbar .wrap>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}'
  +'.pill{white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}'
  /* Header sticky ringkas saat scroll: menu tetap ada, lebih ramping,
     tidak menutupi konten (scroll-margin jangkar disiapkan). */
  +'html{scroll-padding-top:calc(var(--cms-header-h,84px) + var(--cms-cartbar-h,50px) + var(--cms-chips-h,0px) + 36px);scroll-padding-bottom:calc(176px + env(safe-area-inset-bottom))}'
  +'header.site .links{gap:2px 13px !important}header.site .links a{font-size:13.5px;white-space:nowrap}'
  /* Bentuk header SATU di atas & sticky: sudut bawah rata selalu, tidak berubah membulat ke siku. */
  +'header.site{position:sticky;top:0;z-index:70;transition:box-shadow .2s ease;border-bottom-left-radius:0 !important;border-bottom-right-radius:0 !important}section[id],article[id]{scroll-margin-top:0}'
  +'header.site.cms-header-compact{box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;border-bottom-left-radius:0 !important;border-bottom-right-radius:0 !important}'
  +'header.site.cms-header-compact .nav{padding-top:5px !important;padding-bottom:5px !important;gap:2px 14px !important}'
  +'header.site.cms-header-compact .mark{width:34px !important;height:34px !important}'
  +'header.site.cms-header-compact .t1{font-size:16px !important}'
  +'header.site.cms-header-compact .t2{display:none !important}'
  /* Scroll ringkas: nav penting TETAP aksesibel — baris menu tetap
     tampil lebih ramping (tidak hilang), brand+CTA di atasnya.
     Tinggi header terukur ulang tiap scroll sehingga strip keranjang
     berjarak aman 10px dan scroll-padding jangkar tidak menutupi judul konten. */
  +'header.site.cms-header-compact .links{display:flex !important;flex-wrap:wrap;justify-content:center;gap:2px 16px !important;margin-top:1px !important;padding-top:3px !important;padding-bottom:2px !important}'
  /* Di lebar burger menu mobile/tablet hanya tampil bila hamburger
     diklik (checkbox tercentang); scroll/compact tidak boleh
     membuka menu sendiri (temuan Demo Salon 23 Des 2026). */
  +'@media(max-width:1024px){header.site.cms-header-compact .nav-toggle:not(:checked)~.links{display:none !important}header.site.cms-header-compact .nav-toggle:checked~.links{display:flex !important}}'
  +'header.site.cms-header-compact .links a{display:inline-flex;align-items:center;min-height:28px !important;font-size:12.5px !important;white-space:nowrap}'
  +'header.site.cms-header-compact .nav .btn{padding:8px 14px !important;font-size:13px !important}'
  /* Bar keranjang sticky ringkas di bawah header, posisi sama semua halaman. */
  /* Tepi promo/marquee strip/bar keranjang satu garis container konten. */
  +'[data-cms-plugin="banner-promo"],.strip,#cmsCartBar{width:min(1100px,calc(100% - 40px)) !important;max-width:1100px !important;margin-left:auto !important;margin-right:auto !important;box-sizing:border-box}'
  +'@media(max-width:820px){[data-cms-plugin="banner-promo"],.strip,#cmsCartBar{width:calc(100% - 40px) !important}}'
  /* Bar keranjang sticky ringkas: offset di bawah header ringkas,
     scroll-margin jangkar/panel/aside dihitung dari header+bar agar
     tidak menimpa konten saat scroll maupun lompat jangkar. */
  +'#cmsCartBar{position:sticky;top:calc(var(--cms-header-h,84px) + 12px);z-index:65;margin-top:10px;margin-bottom:10px;padding:6px 8px 6px 16px !important;height:50px;min-height:50px;max-height:50px;background:var(--cms-cart-bg,rgba(11,30,63,.97)) !important;color:var(--cms-cart-fg,#fff) !important;border:1px solid var(--cms-cart-border,transparent);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none;display:flex !important;flex-wrap:nowrap !important;align-items:center !important;gap:12px;overflow:hidden !important;box-sizing:border-box !important}'+'#cmsCartBarText{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+'#cmsCartBar [data-cart-open]{flex:0 0 auto;max-width:46%;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box}'
  +'#cmsCartBar [data-cart-open]{height:40px !important;min-height:40px !important;max-height:40px;padding:8px 15px !important;align-self:center;line-height:1.2}'
  +'.strip{margin-top:14px !important;margin-bottom:0 !important}'
  +'#cmsCartBar{margin-top:12px !important}'
  +'#cmsCartPanel{width:min(1100px,100%) !important;max-width:1100px !important;margin-left:auto !important;margin-right:auto !important;box-sizing:border-box}'
  +'main #cmsCartBar{margin-top:0;width:100% !important}main .cms-global-cart{padding-left:0 !important;padding-right:0 !important;max-width:none !important}'
    /* Satu sumber offset: scroll-padding html saja; scroll-margin nol
       agar jangkar tidak berhenti dobel jauh dari judul. */
    +'section[id]:not(.hero){padding-top:36px !important}section[id],article[id]{scroll-margin-top:-28px !important}#cmsCartPanel,h1[id],h2[id],h3[id],main h2,.cms-catalog-chips,.cms-catalog-tools{scroll-margin-top:0 !important}main h1{scroll-margin-top:19px !important}'
  +'main{scroll-margin-top:0}'
  +'.cms-product-aside{top:calc(var(--cms-header-h,84px) + var(--cms-cartbar-h,56px) + 48px) !important;max-height:none !important;overflow:visible !important;align-self:start !important}'
  +'.cms-product-aside{gap:10px !important}.cms-aside-price{padding:14px 16px !important}.cms-aside-help{padding:10px 14px !important;font-size:12.5px !important;line-height:1.45 !important}.cms-product-info-box{padding:10px 12px !important;margin-bottom:12px !important;font-size:13.5px !important}.cms-aside-actions>a,.cms-aside-actions>button{height:46px !important;min-height:46px !important;max-height:46px !important}.cms-aside-help ul{gap:2px !important}.cms-aside-help p{margin-top:6px !important}.cms-product-stock{margin-bottom:8px !important}.cms-aside-price h2{margin-bottom:6px !important}.cms-product-price{margin-bottom:4px !important}.cms-product-price strong{font-size:27px !important}.cms-aside-help h3{margin-bottom:4px !important}'
  /* Tombol melayang satu tepi kanan, tidak terpotong safe-area. */
  /* Float SATU BARIS: Chat WA + Atas sejajar, tidak bertumpuk,
     tidak menutupi kredit footer (ruang bawah body disiapkan). */
  +'[data-cms-plugin="form-whatsapp"],.wa-float{right:calc(20px + env(safe-area-inset-right)) !important;left:auto !important;width:188px !important;max-width:calc(100vw - 40px);box-sizing:border-box;display:inline-flex !important;align-items:center;justify-content:center;height:50px !important;min-height:50px !important;text-align:center;transition:right .25s ease}'
  +'[data-cms-plugin="tombol-ke-atas"]{width:118px !important;height:50px !important;min-height:50px !important;right:calc(20px + env(safe-area-inset-right)) !important;left:auto !important;box-sizing:border-box;display:inline-flex !important;align-items:center;justify-content:center;text-align:center;bottom:calc(24px + env(safe-area-inset-bottom)) !important;box-shadow:none;opacity:0 !important;visibility:hidden !important;transform:translateY(10px) !important;pointer-events:none !important;transition:opacity .25s ease,transform .25s ease,visibility .25s}'
  +'body.cms-scrolled [data-cms-plugin="tombol-ke-atas"]{opacity:1 !important;visibility:visible !important;transform:none !important;pointer-events:auto !important}'
  +'[data-cms-plugin="form-whatsapp"],.wa-float{bottom:calc(24px + env(safe-area-inset-bottom)) !important}'
  +'body.cms-scrolled [data-cms-plugin="form-whatsapp"],body.cms-scrolled .wa-float{right:calc(148px + env(safe-area-inset-right)) !important}'
  +'@media(max-width:560px){[data-cms-plugin="form-whatsapp"],.wa-float{width:158px !important;font-size:13.5px}body.cms-scrolled [data-cms-plugin="form-whatsapp"],body.cms-scrolled .wa-float{right:calc(126px + env(safe-area-inset-right)) !important}[data-cms-plugin="tombol-ke-atas"]{width:98px !important}}'
  +'[data-cms-plugin="aksesibilitas"]{left:calc(16px + env(safe-area-inset-left)) !important;max-width:calc(100vw - 32px);box-sizing:border-box}'
  +'@media(max-width:820px){body:has(nav.bnav) [data-cms-plugin="tombol-ke-atas"]{bottom:calc(94px + env(safe-area-inset-bottom)) !important}'
  +'body:has(nav.bnav) [data-cms-plugin="form-whatsapp"],body:has(nav.bnav) .wa-float{bottom:calc(94px + env(safe-area-inset-bottom)) !important}'
  +'body:has(nav.bnav) [data-cms-plugin="aksesibilitas"]{bottom:calc(94px + env(safe-area-inset-bottom)) !important}'
  +'body:has(nav.bnav){padding-bottom:calc(86px + env(safe-area-inset-bottom)) !important}}'
  /* Chip satu sistem: tinggi/wrap sama kartu, detail, terkait. */
  +'.cms-product-badges,.cms-home-badges{display:flex !important;flex-wrap:wrap !important;gap:6px !important;align-items:center !important;text-align:left !important;margin:0 0 12px !important;width:auto;max-width:100%;box-sizing:border-box}'
  +'.cms-product-badges>span,.cms-home-badges>span,.cms-product-badges>a,.cms-home-badges>a{display:inline-flex !important;flex:0 1 auto;width:auto;align-items:center;justify-content:center;height:28px;min-height:28px;padding:4px 11px !important;white-space:nowrap;box-sizing:border-box;font-size:12.5px !important;line-height:1.35;letter-spacing:.01em}'
  /* Testimoni beranda = halaman: border 2px, radius/padding sama. */
  +'section#testimoni .testi{border:2px solid var(--cms-testi-line,#e3e8f2) !important;border-radius:22px !important;padding:24px !important;height:100%;box-sizing:border-box;display:flex;flex-direction:column}'
  +'section#testimoni .testi.cms-testi-pin,section#testimoni .testi.cms-testi-item-pin{border-color:#f2b705 !important}'
  +'section#testimoni .testi .cms-pin-badge{display:inline-block;margin-left:8px;padding:3px 10px;border-radius:12px;background:#fff3c4;color:#7a5c00;font-size:11.5px;font-weight:900;vertical-align:2px}'
  +'body{--cms-testi-line:'+({kuliner:'#f0dfba',bengkel:'#30353d',barbershop:'#e5dcc8'}[_niche]||'#e3e8f2')+'}'
  /* Kartu testimoni seragam: tinggi sama, pin/border satu pola. */
  +'#cmsTestiGrid{align-items:stretch}.cms-testi-item{display:flex;flex-direction:column;height:100%;border:2px solid var(--cms-testi-line,#e3e8f2) !important;border-radius:22px !important;padding:24px !important}'+'.cms-testi-item.cms-testi-item-pin{border-color:#f2b705 !important}'
  +'.cms-testi-item .cms-testi-who{margin-top:auto !important;padding-top:14px}'
  +'section#testimoni .grid,section#testimoni .cards,section#testimoni .grid3{align-items:stretch}'
  +'.cms-testi-chip{display:inline-flex;align-items:center;align-self:flex-start;min-height:28px;padding:5px 11px;border-radius:12px;background:#eef3ff;color:#0b1e3f;font-size:12px;font-weight:900;box-sizing:border-box;margin:0 0 10px}'
  +'section#testimoni .testi .stars,.cms-testi-item .cms-testi-stars{color:#e8a400;font-size:19px;letter-spacing:2px;margin:0 0 10px}'
  +'section#testimoni .testi>p{color:#33415e;line-height:1.7;margin:0 0 10px}'
  +'section#testimoni .cms-testi-who,.cms-testi-item .cms-testi-who{display:flex;gap:12px;align-items:center;margin-top:auto;padding-top:14px;text-align:left}'
  +'section#testimoni .cms-testi-meta,.cms-testi-item .cms-testi-meta{color:#4d5f7d;font-size:13px;margin:2px 0 0;line-height:1.5;text-wrap:balance}'+'.cms-testi-meta .cms-meta-role,.cms-testi-meta .cms-meta-date{white-space:normal;overflow-wrap:break-word}.cms-testi-who>div{min-width:0}.cms-testi-meta .cms-meta-sep{white-space:nowrap}'
  +'.cms-testi-summary-home{display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin:0 0 22px;padding:20px 24px;border:1px solid #f0dfba;border-radius:22px;background:#fff8dd;box-sizing:border-box;text-align:left}'
  /* Filter katalog sama lebar: grid 4 kolom (HP 2x2), bukan pill
     mengikuti panjang teks. */
  +'.cms-catalog-chips{display:flex !important;flex-wrap:wrap;gap:8px !important;max-width:100%}'
  +'.cms-catalog-chips .cms-catalog-chip{width:auto;flex:0 1 auto;text-align:center;white-space:nowrap}'
  +'@media(max-width:560px){.cms-catalog-chips{max-width:none}}'
  /* Chip filter sticky di bawah bar keranjang: latar panel buram,
     jarak aman, konten tidak tertutup chip (grid di bawahnya). */
  +'.cms-catalog-chips{width:100%;max-width:100%;position:sticky;top:calc(var(--cms-header-h,84px) + var(--cms-cartbar-h,56px) + 24px);z-index:64;flex-wrap:nowrap !important;overflow-x:auto;overflow-y:hidden;scrollbar-width:thin;background:var(--cms-panel-bg,#fff);border:1px solid var(--cms-panel-border,#e3e8f2);border-radius:18px;padding:6px 8px;box-shadow:none;box-sizing:border-box}'
  +'.cms-catalog-chip{font-size:13.5px !important}'
  +'.cms-catalog-avail[aria-pressed="true"]{background:var(--cms-panel-accent,#0b1e3f) !important;color:var(--cms-panel-bg,#ffd23f) !important;border-color:var(--cms-panel-accent,#0b1e3f) !important}'
  +'.cms-catalog-avail{font-size:13.5px !important}'
  +'.cms-catalog-chip[aria-pressed="true"]{background:var(--cms-panel-accent,#0b1e3f) !important;color:var(--cms-panel-bg,#ffd23f) !important;border-color:var(--cms-panel-accent,#0b1e3f) !important}'
  +'.cms-catalog-chip[aria-pressed="false"]{background:#fff !important;color:var(--cms-panel-accent,#0b1e3f) !important;border-color:var(--cms-panel-border,#e3e8f2) !important}'
  +'.cms-galeri-chips-filter{width:100%;max-width:100%;position:sticky;top:calc(var(--cms-header-h,84px) + var(--cms-cartbar-h,56px) + 24px);z-index:64;background:var(--cms-panel-bg,#fff);border:1px solid var(--cms-panel-border,#e3e8f2);border-radius:18px;padding:6px 8px;box-shadow:none;box-sizing:border-box;display:flex;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;scrollbar-width:thin;gap:8px;margin:0 0 16px}'
  +'.cms-testi-tools{position:sticky;top:calc(var(--cms-header-h,84px) + var(--cms-cartbar-h,50px) + 24px);z-index:64;background:var(--cms-panel-bg,#fff);border:1px solid var(--cms-panel-border,#e3e8f2);border-radius:18px;padding:8px 10px;box-shadow:none;box-sizing:border-box;flex-wrap:nowrap !important;overflow-x:auto;overflow-y:hidden;scrollbar-width:thin}'
  +'.cms-testi-tools .cms-field{min-width:min(220px,72vw) !important}'
  +'.cms-galeri-chip{min-height:44px;padding:10px 18px;border-radius:999px;border:2px solid var(--cms-panel-border,#e3e8f2);background:#fff;color:var(--cms-panel-accent,#0b1e3f);font:inherit;font-size:13.5px;font-weight:800;cursor:pointer;box-sizing:border-box}'
  +'.cms-galeri-chip[aria-pressed="true"]{background:var(--cms-panel-accent,#0b1e3f);color:var(--cms-panel-bg,#ffd23f);border-color:var(--cms-panel-accent,#0b1e3f)}'
  +'.cms-catalog-chip,.cms-catalog-avail,.cms-galeri-chip,.cms-tax-chip{flex:0 0 auto !important;width:auto !important;white-space:nowrap !important;overflow:visible !important;text-overflow:clip !important}'+'.cms-catalog-chip:focus-visible,.cms-catalog-avail:focus-visible,.cms-galeri-chip:focus-visible,.cms-tax-chip:focus-visible,.cms-prow-add:focus-visible{outline:3px solid var(--cms-panel-accent,#0b1e3f);outline-offset:2px}'
  +'.prow{flex-wrap:wrap}.prow .dots{min-width:18px}.cms-prow-detail-link:focus-visible{outline:3px solid var(--cms-panel-accent,#0b1e3f);outline-offset:2px;border-radius:6px}'
  +'.cms-filter-reset{min-height:44px;padding:10px 18px;border-radius:999px;border:2px dashed var(--cms-panel-border,#b9c7de);background:transparent;color:var(--cms-panel-accent,#0b1e3f);font:inherit;font-size:13.5px;font-weight:800;cursor:pointer;box-sizing:border-box}'
  /* Pin pill testimoni spasi rapi, tidak menempel nama. */
  +'.cms-testi-name-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px}'
  +'.cms-testi-name-row .cms-pin-badge{margin-left:0 !important}'
  /* Aksi produk proporsional satu pola di beranda/katalog/detail. */
  +'.cms-home-detail-btn,.cms-home-cart-add{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:11px 18px;border-radius:999px;font-weight:800;box-sizing:border-box;vertical-align:middle;text-decoration:none}'
  +'.cms-home-detail-btn{margin:10px 8px 0 0;border:2px solid #e3e8f2;background:#fff;color:#0b1e3f}'
  +'.cms-home-cart-add{margin:10px 0 0 8px}'
  +'#cmsCartPanel.cms-cart-highlight{outline:3px solid #f2b705;outline-offset:3px;box-shadow:none}'
  +'#cmsCartPanel:focus{outline:3px solid #f2b705;outline-offset:3px}'
   +'body.cms-lightbox-open{overflow:hidden !important}'
  +'body.cms-cart-panel-visible [data-cms-plugin="form-whatsapp"],body.cms-cart-panel-visible .wa-float,body.cms-scrolled.cms-cart-panel-visible [data-cms-plugin="tombol-ke-atas"],body.cms-cart-panel-visible [data-cms-plugin="aksesibilitas"]{opacity:0 !important;visibility:hidden !important;pointer-events:none !important}'
  +'[data-cms-plugin="banner-promo"]{padding:6px 16px !important;font-size:12.5px;line-height:1.3;margin-top:8px !important}'
  +'.strip{padding:7px 16px !important;font-size:12px !important;line-height:1.35 !important}'
  +'.topbar{font-size:11.5px !important;line-height:1.3;padding-top:4px !important;padding-bottom:4px !important}'
  +'.cms-catalog-chips,.cms-galeri-chips-filter{width:100% !important}'
  +'.cms-aside-price h2,.cms-aside-product-name{text-align:left !important;margin-left:0 !important}'
  +'@media(max-width:820px){[data-cms-plugin="banner-promo"]{padding:7px 12px !important;font-size:12.5px;margin-top:8px !important}.strip{padding:8px 12px !important;font-size:11.5px !important;margin-top:8px !important}.topbar{font-size:11px !important}}'
  +'@media(max-width:820px){header.site .nav{gap:8px !important}header.site .brand{min-width:0;flex:1 1 auto}'
  +'header.site .brand .t1{white-space:nowrap;overflow:visible;text-overflow:clip;font-size:15px !important}'
   +'header.site .mark{flex:0 0 auto}header.site .nav .btn{padding:10px 12px !important;font-size:13px !important;white-space:nowrap}'
  +'@media(max-width:560px){header.site .nav .btn{display:none !important}header.site .brand .t1{font-size:16px !important}}'
  +'#cmsCartBar{top:calc(var(--cms-header-h,64px) + 12px);width:calc(100% - 40px);padding:4px 5px 4px 12px !important;min-height:50px;flex-wrap:nowrap !important;gap:8px !important}'
  +'#cmsCartBarText{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}'
  +'#cmsCartBar [data-cart-open]{padding:8px 11px !important;font-size:12.5px;min-height:42px !important;max-width:none !important;white-space:nowrap}'
  +'#cmsCartPanel{padding:20px !important}'
  +'header.site.cms-header-compact .mark{width:34px !important;height:34px !important}'
  +'header.site.cms-header-compact .nav{padding-top:5px !important;padding-bottom:5px !important}'
  +'main #cmsCartBar{width:100%}}'
  +'body{--cms-wa-bg:'+({kuliner:'#ffd23f',bengkel:'#ff8c3b',barbershop:'#116149'}[_niche]||'#123a75')
  +';--cms-wa-fg:'+({kuliner:'#1c1c1c',bengkel:'#201005',barbershop:'#ffe9a8'}[_niche]||'#ffd23f')
  +';--cms-wa-border:'+({kuliner:'#d99a00',bengkel:'#17191c',barbershop:'#c9a24b'}[_niche]||'#f2b705')+'}'
  +'.cms-faq-stickybar,.cms-faq-item,.cms-home-faq-card,.card{border:0 !important}'
  +'.cms-ticker-pause-btn{display:none !important}'
  +'.pill,.badge,.chip,.cms-chip,.cms-pin-badge,.cms-faq-cat,.slot{border-radius:9px !important}'
  +'a.cms-catalog-order,#cmsCartCheckout:not([aria-disabled="true"]),[data-cms-plugin="form-whatsapp"],.wa-float,.cms-testi-send,.cms-catalog-empty-wa,.cms-aside-wa,.cms-product-wa,a.btn[href*="wa.me"],.cms-wa-btn{background:var(--cms-wa-bg) !important;color:var(--cms-wa-fg) !important;border:1px solid var(--cms-wa-border) !important}'
  /* Warna keranjang + Atas karakter tema (koreksi Mas Aan 14.39):
     barbershop zamrud tua senada kolom buka, kuliner emas/ivory,
     bengkel arang-oranye, bawaan navy-emas. Bukan navy generik. */
  /* fix125 palet satu tone per tema: Gaya hitam-hijau-emas, Rasa
     emas-kuning-oranye lembut, Garasi arang-oranye; navy hanya
     bawaan yang identitasnya memang navy-emas. */
  +'body{--cms-tone-bg:'+({kuliner:'#ffd23f',bengkel:'#262b33',barbershop:'#116149'}[_niche]||'#123a75')
  +';--cms-tone-solid:'+({kuliner:'#b97a00',bengkel:'#262b33',barbershop:'#0c3b2e'}[_niche]||'#0b1e3f')
  +';--cms-tone-fg:'+({kuliner:'#3a2600',bengkel:'#fff4e8',barbershop:'#fff7e0'}[_niche]||'#ffffff')
  +';--cms-tone-head:'+({kuliner:'#5c3a00',bengkel:'#ff8c3b',barbershop:'#ffd23f'}[_niche]||'#ffd23f')
  +';--cms-tone-soft:'+({kuliner:'#6b4a12',bengkel:'#ffd9bd',barbershop:'#cfe8d8'}[_niche]||'#bcd0f2')+'}'
  +'body{--cms-cart-bg:'+({kuliner:'#fff0c2',bengkel:'#262b33',barbershop:'#0e4a38'}[_niche]||'#123a75')
  +';--cms-cart-fg:'+({kuliner:'#4a3200',bengkel:'#fff4e8',barbershop:'#fff7e0'}[_niche]||'#ffffff')
  +';--cms-cart-border:'+({kuliner:'#e3b93c',bengkel:'#ff7a18',barbershop:'#c9a24b'}[_niche]||'#f2b705')
  +';--cms-cart-btn-bg:'+({kuliner:'#7a4d00',bengkel:'#ff7a18',barbershop:'#c9a24b'}[_niche]||'#ffd23f')
  +';--cms-cart-btn-fg:'+({kuliner:'#fff8e1',bengkel:'#201005',barbershop:'#082e23'}[_niche]||'#171200')
  +';--cms-panel-fg:'+({kuliner:'#3d2a00',bengkel:'#26201b',barbershop:'#12362a'}[_niche]||'#16233c')
  +';--cms-panel-bg:'+({kuliner:'#fffaf0',bengkel:'#ffffff',barbershop:'#fffdf6'}[_niche]||'#ffffff')
  +';--cms-panel-border:'+({kuliner:'#ecd28a',bengkel:'#d8cfc4',barbershop:'#d8c690'}[_niche]||'#e3e8f2')
  +';--cms-panel-accent:'+({kuliner:'#7a4d00',bengkel:'#b34a00',barbershop:'#0c3b2e'}[_niche]||'#0b1e3f')
  +';--cms-panel-tint:'+({kuliner:'#fff3d6',bengkel:'#fdf1e7',barbershop:'#eef5ef'}[_niche]||'#f4f6fb')
  +';--cms-atas-bg:'+({kuliner:'#ffc400',bengkel:'#17191c',barbershop:'#082e23'}[_niche]||'#0b1e3f')
  +';--cms-atas-fg:'+({kuliner:'#1c1c1c',bengkel:'#ffb37a',barbershop:'#ffe9a8'}[_niche]||'#ffd23f')
  +';--cms-atas-border:'+({kuliner:'#d99a00',bengkel:'#ff7a18',barbershop:'#c9a24b'}[_niche]||'#f2b705')+'}'
  +'#cmsCartBar [data-cart-open]{background:var(--cms-cart-btn-bg) !important;color:var(--cms-cart-btn-fg) !important;border:1px solid var(--cms-cart-border) !important}'
  /* fix128 tombol Lihat Keranjang di detail juga satu tone tema, bukan putih/krem generik */
  +'.cms-detail-cart-toggle{background:var(--cms-cart-btn-bg) !important;color:var(--cms-cart-btn-fg) !important}'
  /* fix138 daftar harga grid anti tumpang tindih: nama tidak lagi
     menyusut nowrap menimpa deskripsi (temuan publik 5 layanan);
     nama+ harga + tombol baris pertama, deskripsi/durasi baris
     kedua selebar baris, semua perangkat. */
  +'.prow{display:grid !important;grid-template-columns:minmax(150px,1fr) auto 132px !important;column-gap:14px !important;row-gap:4px !important;align-items:center !important}'
  +'.prow .nm{grid-column:1 !important;grid-row:1 !important;min-width:0 !important;white-space:normal !important;overflow-wrap:break-word !important;line-height:1.35 !important}'
  +'.prow .ds{grid-column:1/-1 !important;grid-row:2 !important;min-width:0 !important;white-space:normal !important;overflow:visible !important;text-overflow:clip !important;line-height:1.55 !important}'
  +'.prow .dots{display:none !important}'
  +'.prow .pr{grid-column:2 !important;grid-row:1 !important;flex:none !important;text-align:right !important;white-space:nowrap !important}'
  +'.prow .cms-prow-add{grid-column:3 !important;grid-row:1 !important;flex:none !important;width:132px !important;min-height:44px !important;align-self:center !important;margin:0 !important}'
  +'@media(max-width:640px){.prow{grid-template-columns:minmax(0,1fr) auto !important}.prow .pr{grid-column:2 !important}.prow .ds{grid-column:1 !important;grid-row:2 !important}.prow .cms-prow-add{grid-column:2 !important;grid-row:2 !important;width:132px !important}}'
  /* fix218 Kuliner: tombol cukup ikon keranjang tanpa tulisan,
     tetap di samping harga satu baris (nama | harga | ikon 44px),
     utuh di dalam kartu, kartu tidak melebar ke bawah. Template
     lain tidak diubah. */
  +(_niche==='kuliner'
   ?'.prow{grid-template-columns:minmax(0,1fr) auto 44px !important;column-gap:10px !important;row-gap:4px !important;align-items:center !important}'
   +'.prow .nm{grid-column:1 !important;grid-row:1 !important}'
   +'.prow .pr{grid-column:2 !important;grid-row:1 !important;justify-self:end !important}'
   +'.prow .ds{grid-column:1/-1 !important;grid-row:2 !important}'
   +'.prow .cms-prow-add{grid-column:3 !important;grid-row:1 !important;justify-self:end !important;width:44px !important;min-width:44px !important;max-width:44px !important;height:44px !important;min-height:44px !important;padding:0 !important}'
   +'.prow .cms-prow-add-icon svg{width:20px !important;height:20px !important}'
   +'@media(max-width:640px){.prow{grid-template-columns:minmax(0,1fr) auto 44px !important;column-gap:8px !important}.prow .cms-prow-add{grid-column:3 !important;grid-row:1 !important;width:44px !important}}'
   /* fix217 footer Kuliner ringkas dua kolom semua perangkat */
   +'footer.site{padding:34px 0 18px !important}'
   +'footer.site .foot-grid{grid-template-columns:1fr !important;gap:0 !important}'
   +'footer.site .copyright{margin-top:20px !important;padding-top:14px !important;padding-bottom:2px !important}'
   +'@media(max-width:640px){footer.site{padding-top:28px !important}}'
   :'')
  /* fix130 ikon keranjang header berjumlah, satu tone tema. */
  +'.cms-header-cart{position:relative !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;width:44px !important;height:44px !important;min-width:44px !important;min-height:44px !important;padding:0 !important;margin-left:8px !important;border:0 !important;border-radius:14px !important;background:var(--cms-panel-tint,#eef3f8) !important;color:var(--cms-panel-accent,#0b1e3f) !important;cursor:pointer !important;flex:0 0 auto !important;box-sizing:border-box !important}'
  +'.cms-header-cart .cms-cart-ico{width:21px !important;height:21px !important}'
  +'header.site .nav{position:relative !important}'
  +'@media(min-width:821px){.cms-header-cart{position:absolute !important;right:234px !important;top:11px !important;margin:0 !important;z-index:5 !important}}'
  +'@media(max-width:820px){.cms-header-cart{position:absolute !important;right:72px !important;top:8px !important;margin:0 !important;z-index:5 !important}}'
  +'.cms-header-cart-count{position:absolute !important;top:-6px !important;right:-6px !important;min-width:20px !important;height:20px !important;padding:0 5px !important;border-radius:999px !important;background:var(--cms-cart-btn-bg,#ffd23f) !important;color:var(--cms-cart-btn-fg,#171200) !important;font-size:11.5px !important;font-weight:900 !important;line-height:20px !important;text-align:center !important;box-sizing:border-box !important;pointer-events:none !important}'
  /* fix126 tombol + Keranjang tegas satu tone tema di semua
     tempat (beranda/katalog/detail/terkait), bukan putih-navy
     pucat generik; nonaktif habis tetap redup jujur. */
  +'.cms-cart-add:not(:disabled){background:var(--cms-cart-btn-bg) !important;color:var(--cms-cart-btn-fg) !important;border:0 !important}'
  +'.cms-detail-link,.cms-home-detail-btn{color:var(--cms-panel-accent) !important;border-color:var(--cms-panel-border) !important}'
  /* fix126 spasi info header lega: topbar tidak rapat menempel. */
  +'.topbar{padding-top:9px !important;padding-bottom:9px !important;line-height:1.55 !important}'
  +'.topbar .wrap{gap:4px 28px !important}'
  +'#cmsCartPanel{background:var(--cms-panel-bg) !important;border:1.5px solid var(--cms-panel-border) !important;color:var(--cms-panel-fg) !important}'
  +'#cmsCartPanel button:not(#cmsCartCheckout){color:var(--cms-panel-accent) !important;border-color:var(--cms-panel-border) !important}'
  +'#cmsCartEmpty{background:var(--cms-panel-tint) !important;color:var(--cms-panel-fg) !important}'
  +'#cmsCartStatus{color:var(--cms-panel-accent) !important}'
  +'[data-cms-plugin="banner-promo"]{background:var(--cms-cart-bg) !important;color:var(--cms-cart-fg) !important;border-color:var(--cms-cart-border) !important}'
  +'.cms-type-badge{background:var(--cms-panel-accent) !important;color:var(--cms-panel-bg) !important}'
  +'.cms-cat-badge,.cms-testi-chip{background:var(--cms-panel-tint) !important;color:var(--cms-panel-accent) !important;border:1px solid var(--cms-panel-border)}'
  +'.cms-stock-badge[data-stock="Tersedia"]{background:#116149 !important;color:#ffffff !important;border:1px solid #0c3b2e}'
  +'.cms-stock-badge[data-stock="Habis"]{background:#eef1f5 !important;color:#5b6b82 !important;border:1px solid #d5dce8}'
  +'.cms-stock-badge[data-stock="Pre-order"]{background:var(--cms-panel-tint) !important;color:var(--cms-panel-accent) !important;border:1px dashed var(--cms-panel-border)}'
  +'.cms-choice-badge{background:#fff !important;color:var(--cms-panel-accent) !important;border:1px solid var(--cms-panel-border)}'
  +'.cms-aside-price,.cms-aside-help{background:var(--cms-panel-bg) !important;border-color:var(--cms-panel-border) !important;color:var(--cms-panel-fg) !important}'
  +'.cms-aside-price h2,.cms-aside-help h3,.cms-product-info h1,.cms-catalog-main h1,.cms-testi-main h1{color:var(--cms-panel-accent) !important}'
  +'.cms-product-info-box{background:var(--cms-panel-tint) !important;border-color:var(--cms-panel-border) !important;color:var(--cms-panel-fg) !important}'
  +'#cmsCartPanel h2,#cmsCartPanel .cms-cart-line b,#cmsCartPanel .cms-cart-qty,#cmsCartPanel .cms-cart-subtotal{color:var(--cms-panel-accent) !important}'
  +'#cmsCartSummary,.cms-checkout-info{background:var(--cms-panel-tint) !important;border-color:var(--cms-panel-border) !important}'
  +'#cmsCartPanel input,#cmsCartPanel select,#cmsCartPanel textarea{border-color:var(--cms-panel-border) !important}'
  +'#cmsCartPanel.cms-cart-highlight{outline-color:var(--cms-cart-border);box-shadow:none}'
  +'#cmsCartPanel:focus{outline-color:var(--cms-cart-border)}'
  +'[data-cms-plugin="tombol-ke-atas"]{background:var(--cms-atas-bg) !important;color:var(--cms-atas-fg) !important;border:1.5px solid var(--cms-atas-border) !important}'
  +'[data-cms-plugin="aksesibilitas"] button{color:var(--cms-panel-accent) !important;border:1px solid var(--cms-panel-border) !important}'
  /* Panel keranjang tidak tertutup float: ruang gulir bawah cukup
     agar tombol checkout bisa naik di atas WA/Atas/menu bawah. */
  +'body:has(#cmsCartPanel){padding-bottom:calc(152px + env(safe-area-inset-bottom)) !important}'
  +'@media(max-width:820px){html{scroll-padding-bottom:calc(236px + env(safe-area-inset-bottom))}body:has(nav.bnav):has(#cmsCartPanel){padding-bottom:calc(292px + env(safe-area-inset-bottom)) !important}}'
  /* Strip keranjang STATIS (temuan publik f692d91d): tidak sticky,
     sehingga saat scroll tidak pernah menutupi foto/teks/chip/
     deskripsi di rute mana pun. Chip filter sticky hanya di
     bawah header ringkas; scroll-padding tanpa tinggi bar. */
  +'#cmsCartBar{position:relative !important;top:auto !important;z-index:1 !important}'
  +'.cms-catalog-chips,.cms-galeri-chips-filter,.cms-testi-tools{position:relative !important;top:auto !important;z-index:1 !important}'
  +'html{scroll-padding-top:calc(var(--cms-header-h,64px) + var(--cms-chips-h,0px) + 24px)}'
  +'.cms-product-aside{top:calc(var(--cms-header-h,64px) + 24px) !important}'
  +'body.cms-content-page #cmsCartPanel{max-width:860px !important}'
  +'body.cms-lightbox-open [data-cms-plugin="tombol-ke-atas"],body.cms-lightbox-open [data-cms-plugin="form-whatsapp"],body.cms-lightbox-open .wa-float,body.cms-lightbox-open [data-cms-plugin="aksesibilitas"]{opacity:0 !important;visibility:hidden !important;pointer-events:none !important}'
  +'#cmsCartPanel{scroll-margin-top:calc(var(--cms-header-h,64px) + 24px) !important}'
  +'.cms-global-cart{padding-top:4px !important;padding-bottom:18px !important}'
  +'.hero{padding-top:30px !important}.hero h1{margin-top:0 !important}'
  +'@media(max-width:820px){.hero{padding-top:22px !important}}'
  +'.cms-product-media{max-height:380px}.cms-related-section .cms-product-badges{margin-bottom:8px !important}'
  +'.cms-spec-mini{display:grid;gap:6px;margin:12px 0 0;padding:12px 14px;border-radius:14px;background:var(--cms-panel-tint,#f4f6fb);border:1px solid var(--cms-panel-border,#e3e8f2);font-size:13.5px;line-height:1.5;text-align:left}'
  +'.cms-spec-mini b{color:var(--cms-panel-accent,#0b1e3f)}'
  +'.cms-product-badges>a,.cms-home-badges>a{min-height:28px !important;height:28px !important}'
  +'body.cms-cart-open [data-cms-plugin=form-whatsapp],body.cms-cart-open [data-cms-plugin=tombol-ke-atas]{display:none !important}'
  +'@media(max-width:820px){.cms-product-media{height:168px !important;min-height:168px !important}}'
  +'.cms-ticker-link:focus-visible,.cms-product-badges>a:focus-visible,.cms-home-galeri-more:focus-visible{outline:3px solid #f2b705;outline-offset:2px;border-radius:999px}'
  +'.strip{display:block !important;overflow:hidden !important}'
  +'.cms-ticker-track{display:flex;gap:18px;padding-left:22px;box-sizing:border-box;width:max-content;max-width:none;animation:cmsTickerMove 24s linear infinite;will-change:transform}'
  +'.cms-ticker-group{display:flex;align-items:center;gap:18px;flex:0 0 auto;white-space:nowrap}'
  +'.strip:hover .cms-ticker-track,.strip:focus-within .cms-ticker-track{animation-play-state:paused}'
  +'@keyframes cmsTickerMove{from{transform:translateX(0)}to{transform:translateX(calc(-50% - 9px))}}'
  +'@media(prefers-reduced-motion:reduce){.cms-ticker-track{animation:none;flex-wrap:wrap;width:auto;justify-content:center}}'
  +'.strip{position:relative;overflow:hidden;-webkit-mask-image:none;mask-image:none}'
  +'.cms-ticker-link{display:inline-flex;align-items:center;min-height:44px;padding:6px 2px;margin:-6px 0;color:inherit}'
  +'.cms-ticker-sep{color:inherit;opacity:.9;font-weight:900}'
  +'.cms-catalog-chip:disabled,.cms-catalog-avail:disabled,.cms-galeri-chip:disabled{opacity:1 !important;background:#eef1f6 !important;color:#3d4f73 !important;border:2px dashed #8fa3c4 !important;cursor:not-allowed}'
  +'.cms-catalog-chips,.cms-galeri-chips-filter{flex-wrap:wrap !important;overflow-x:visible !important}'
  +'.cms-catalog-chip,.cms-catalog-avail,.cms-galeri-chip{max-width:100% !important;white-space:normal !important;line-height:1.3;text-align:center;overflow-wrap:anywhere}'
  +'.cms-catalog-chip[aria-pressed="false"],.cms-catalog-avail[aria-pressed="false"],.cms-galeri-chip[aria-pressed="false"]{border-color:#7c8fb3 !important}'
  +'.cms-detail-link{display:flex !important;align-items:center;justify-content:center;min-height:48px !important;border:2px solid #7c8fb3 !important;background:#f4f7fc !important;color:#0b1e3f !important;font-weight:900}'
  +'.cms-home-detail-btn{min-height:48px !important;border:2px solid #7c8fb3 !important;background:#f4f7fc !important;color:#0b1e3f !important;font-weight:900}'
  +'.stats span{color:'+({kuliner:'#4a3d1c',bengkel:'#ffd9bd',barbershop:'#33523f',salon:'#6d2e3f'}[_niche]||'#33415e')+' !important;font-size:11.5px !important;font-weight:800 !important;letter-spacing:.1em}'
  +'.cms-testi-stars{color:#8a5a00 !important}'
  +'select#cmsCatalogCat,select#cmsTestiCat,select#cmsGaleriCat{width:100%;max-width:100%;box-sizing:border-box}'
  +'@media(max-width:560px){[data-cms-plugin="aksesibilitas"]{bottom:calc(154px + env(safe-area-inset-bottom)) !important}body:has(nav.bnav) [data-cms-plugin="aksesibilitas"]{bottom:calc(224px + env(safe-area-inset-bottom)) !important}}'
  +'.cms-catalog-chip[aria-pressed="true"],.cms-catalog-avail[aria-pressed="true"],.cms-galeri-chip[aria-pressed="true"]{color:#fff !important}'
  +'.cms-detail-cart-toggle{grid-column:1/-1;background:var(--cms-cart-btn-bg) !important;color:var(--cms-cart-btn-fg) !important;border:2px solid var(--cms-cart-border) !important}' /* fix128 satu tone, bukan putih/krem */
  +'.cms-testi-chip:disabled,.cms-tax-chip:disabled{opacity:1 !important;background:#eef1f6 !important;color:#2f4266 !important;border:2px dashed #7c8fb3 !important;cursor:not-allowed}'
  +'select option:disabled{color:#2f4266;background:#eef1f6}select{color:#16233c}'
  +'.cms-breadcrumb,.cms-page-breadcrumb{color:#33415e !important}.cms-breadcrumb a,.cms-page-breadcrumb a,.cms-breadcrumb-link{color:#6b4e00 !important}'
  +'.cms-testi-stars,section#testimoni .testi .stars{color:#7a4d00 !important}'
  +'.cms-choice-badge{color:#2f4266 !important;background:#e8eef7 !important;border:1px solid #7c8fb3 !important}'
  +'.cms-card-skeleton i{background:var(--cms-panel-tint,#e8dfc2) !important}'
  +'body:has(.cms-detail-cart-toggle) #cmsCartBar [data-cart-open]{display:none !important}'
  +'.cms-wa-icon{display:inline-flex;flex:0 0 auto;width:18px;height:18px;margin-right:8px;vertical-align:-3px}'
  +'.cms-wa-icon svg{width:18px;height:18px;display:block}'
  /* fix39 presisi publik */
  +'.gaya{overflow:hidden;box-sizing:border-box}.cms-gaya-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;width:100%;box-sizing:border-box}.cms-gaya-actions>*{flex:1 1 132px;min-width:0;max-width:100%;margin:0 !important;white-space:normal;text-align:center;overflow-wrap:anywhere;box-sizing:border-box}.cms-gaya-wa{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:11px 14px;border-radius:999px;font-weight:900;text-decoration:none}'
  +'.cms-home-detail-btn,.cms-home-cart-add,a.cms-catalog-order{max-width:100%;white-space:normal;overflow-wrap:anywhere}'
  +'.cms-product-media{position:relative;overflow:hidden}.cms-product-media img.cms-img-pending{clip-path:none !important}.cms-product-card>.cms-card-skeleton{display:none !important}'
  +'.cms-testi-summary{align-items:center}.cms-testi-summary-empty{justify-content:flex-start}.cms-testi-avg{min-width:64px;text-align:center}'
  +'.strip{overflow:hidden !important;-webkit-mask-image:none !important;mask-image:none !important}.cms-ticker-track{padding-left:14px}.cms-ticker-link{min-height:48px;padding:10px 8px;margin:-10px -2px}.strip:active .cms-ticker-track,.strip.cms-ticker-paused .cms-ticker-track{animation-play-state:paused !important}'
  +'#cmsCartBar{width:100% !important;max-width:1100px !important;margin-left:auto !important;margin-right:auto !important;box-sizing:border-box !important}main #cmsCartBar{width:100% !important}'
  +'@keyframes cmsCartOpen{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}#cmsCartPanel.cms-cart-opening{animation:cmsCartOpen .28s ease both}@media(prefers-reduced-motion:reduce){#cmsCartPanel.cms-cart-opening{animation:none}}'
  +'.cms-send-disabled,.cms-send-disabled:disabled{opacity:.48 !important;cursor:not-allowed !important;filter:grayscale(.25)}'
  +'address,footer address,.cms-address{color:inherit !important;opacity:1 !important}.cms-breadcrumb,.cms-page-breadcrumb{color:#24365c !important}.cms-breadcrumb a,.cms-page-breadcrumb a,.cms-breadcrumb-link{color:#5c4300 !important;text-decoration:underline;text-underline-offset:3px}'
  +'.cms-help,.cms-hint,#cmsCartHint,.cms-filter-hint{color:#2f4266 !important}.cms-product-badges>a,.cms-home-badges>a,.cms-galeri-badge,.cms-testi-chip{opacity:1 !important}.cms-product-badges svg,.cms-home-badges svg,.cms-wa-icon{opacity:1 !important;color:currentColor}'
  +'.price small,.harga small,.cms-product-price small{color:#2f4266 !important;font-weight:800;opacity:1 !important}'
  +'html{scroll-padding-top:calc(var(--cms-header-h,64px) + 16px) !important}section[id],article[id],h1[id],h2[id],h3[id]{scroll-margin-top:calc(var(--cms-header-h,64px) + 16px) !important}'
  +'#cmsGaleriGrid{grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr)) !important;align-items:stretch !important}.cms-galeri-item{display:flex;flex-direction:column;height:100%}.cms-galeri-item figcaption{flex:1}.cms-galeri-photo{aspect-ratio:4/3;height:auto !important}'
  /* fix40 per bagian: CMS inti + bawaan/Rasa/Garasi/Gaya */
  +'input::placeholder,textarea::placeholder{color:#54698c !important;opacity:1 !important}'
  +'button:disabled,.cms-send-disabled:disabled{cursor:not-allowed !important}'
  +'.cms-form-hint{color:#2f4266 !important}'
  +'.strip{overflow:hidden !important;clip-path:inset(0 round 18px)}.strip .cms-ticker-track{animation-play-state:running}.strip:hover .cms-ticker-track,.strip:focus-within .cms-ticker-track,.strip.cms-ticker-paused .cms-ticker-track{animation-play-state:paused !important}'
  +'.cms-galeri-lightbox-img{width:min(96vw,1200px) !important;max-height:calc(100dvh - 170px) !important;object-fit:contain !important}'
  +'.cms-product-media img{width:100%;height:100%;object-fit:contain !important}'
  +'#cmsCartBar{scroll-margin-top:calc(var(--cms-header-h,64px) + 16px)}#cmsCartPanel{scroll-margin-top:calc(var(--cms-header-h,64px) + 16px) !important}'
  +'.cms-breadcrumb,.cms-page-breadcrumb{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;line-height:1.5}'
  +'.cms-testi-avatar,.cms-testi-initial{flex:0 0 48px !important;width:48px !important;height:48px !important;border-radius:50% !important;display:grid !important;place-items:center !important;font-weight:900 !important;border:2px solid rgba(255,255,255,.65);box-shadow:none}'
  +'.cms-galeri-item figcaption,.cms-home-galeri figcaption{background:rgba(5,20,16,.72) !important;color:#fff !important}'
  +'.cms-galeri-item figcaption *,.cms-home-galeri figcaption *{color:#fff !important}'
  +'.cms-catalog-chip:disabled,.cms-testi-chip:disabled,.cms-galeri-chip:disabled,button:disabled:not([data-galeri-prev]):not([data-galeri-next]){opacity:1 !important}'
  +'.cms-catalog-chip:disabled,.cms-testi-chip:disabled,.cms-galeri-chip:disabled{background:#eef1f6 !important;color:#24365c !important;border:2px dashed #7c8fb3 !important}'
  +'.gaya .cms-gaya-actions>*{flex:1 1 120px !important;min-width:0 !important}'
  /* fix41 affordance + presisi per bagian */
  +'.cms-catalog-chip,.cms-catalog-avail,.cms-galeri-chip,.cms-testi-chip{cursor:pointer;box-shadow:none;transition:transform .15s ease,box-shadow .15s ease,background .15s ease}'
  +'.cms-catalog-chip:hover,.cms-catalog-avail:hover,.cms-galeri-chip:hover,.cms-testi-chip:hover{transform:translateY(-1px);box-shadow:none;text-decoration:underline;text-underline-offset:3px}'
  +'.cms-catalog-chip:active,.cms-catalog-avail:active,.cms-galeri-chip:active,.cms-testi-chip:active{transform:translateY(0)}'
  +'.cms-galeri-chip[aria-pressed="false"]{background:#fff !important;color:#24365c !important;border:2px solid #5f769f !important}'
  +'.cms-galeri-chip[aria-pressed="true"]{background:#0c3b2e !important;color:#fff !important;border-color:#0c3b2e !important}'
  +'.cms-product-badges{gap:6px !important}.cms-product-badges>a{cursor:pointer;box-shadow:none;transition:transform .15s ease,box-shadow .15s ease}'
  +'.cms-product-badges>a:hover{transform:translateY(-1px);box-shadow:none;text-decoration:underline !important;text-underline-offset:3px}'
  +'.cms-choice-badge{background:#fff3c4 !important;color:#6b4e00 !important;border:1.5px solid #b8860b !important}'
  +'.cms-pin-badge{background:#f2b705 !important;color:#171200 !important;border:1.5px solid #8a6400 !important}'
  +'.gaya .cms-product-badges{gap:5px !important;margin-bottom:8px !important}.gaya .cms-product-badges>a{min-height:30px !important;height:auto !important;padding:5px 8px !important;font-size:11px !important;line-height:1.25}'
  +'.gaya .cms-gaya-actions{display:grid !important;grid-template-columns:1fr 1fr;gap:8px}.gaya .cms-gaya-actions>*{min-height:48px !important;display:inline-flex !important;align-items:center;justify-content:center}.gaya .cms-gaya-wa{grid-column:1/-1}'
  +'.cms-ticker-link{border:2px solid rgba(255,255,255,.55);background:rgba(255,255,255,.14);border-radius:999px;padding:8px 14px !important;margin:-8px 0 !important;text-decoration:underline !important;text-underline-offset:3px;cursor:pointer;box-shadow:none}'
  +'.cms-ticker-link:hover,.cms-ticker-link:focus-visible{background:#116149;border-color:#ffd23f;color:#fff}'
  +'.cms-lightbox-thumb:focus-visible{outline:3px solid #ffd23f !important;outline-offset:2px}'
  +'.cms-testi-avatar,.cms-testi-initial{background:#116149 !important;color:#ffe873 !important;border:2px solid #c9a24b !important;font-size:17px !important}'
  +'input::placeholder,textarea::placeholder{color:#43597d !important;opacity:1 !important}'
  /* fix42: tombol kartu gaya tidak menyempit/patah, ticker rapat,
     avatar testimoni seragam, overlay galeri kontras, status lightbox
     bukan tombol, backdrop pekat */
  +'.gaya .cms-gaya-actions{grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:10px !important}'
  +'.gaya .cms-gaya-actions>*{min-width:0 !important;width:100% !important;padding:12px 10px !important;font-size:14px !important;line-height:1.3 !important;white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important;overflow-wrap:normal !important;word-break:normal !important}'
  +'@media(max-width:360px){.gaya .cms-gaya-actions{grid-template-columns:1fr !important}.gaya .cms-gaya-wa{grid-column:auto !important}}'
  +'.cms-ticker-track{gap:10px !important;padding-left:10px !important}.cms-ticker-group{gap:10px !important}'
  +'.cms-ticker-link{padding:7px 11px !important;margin:-7px 0 !important;min-height:44px !important}'
  +'.cms-testi-who{display:flex !important;align-items:center !important;gap:12px !important}'
  +'.cms-galeri-item figcaption,.cms-home-galeri figcaption{background:rgba(3,16,12,.86) !important}'
  +'.cms-galeri-item figcaption .cms-galeri-badge,.cms-home-galeri figcaption .cms-galeri-badge{background:#ffd23f !important;color:#082e23 !important;border:1.5px solid #082e23 !important;font-weight:900 !important}'
  +'#cmsGaleriLightbox{background:rgba(2,6,16,.985) !important;backdrop-filter:none !important}'
  +'.cms-galeri-lightbox-status{border:0 !important;background:transparent !important;box-shadow:none;padding:0 !important;cursor:default !important;pointer-events:none !important;font-size:13px !important;letter-spacing:.02em}'
  +'.cms-galeri-lightbox-count{border:0 !important;background:transparent !important;box-shadow:none}'
  /* fix44: header awal ringkas, foto Matte tegas tidak pucat,
     avatar per niche, galeri keterangan spesifik, float/bar
     tidak menutupi akhir konten, nol memudar putih/shimmer */
  +'.topbar{padding-top:4px !important;padding-bottom:4px !important;font-size:11.5px !important;line-height:1.4 !important}'
  +'header.site .nav{padding-top:7px !important;padding-bottom:7px !important}'
  +'header.site .mark{width:40px !important;height:40px !important}'
  +'.strip{padding-top:6px !important;padding-bottom:6px !important}'
  +'@media(max-width:820px){.topbar .wrap{flex-wrap:wrap !important;justify-content:center !important;text-align:center;gap:1px 10px !important}.topbar .wrap>span{white-space:normal !important;overflow:visible !important;text-overflow:clip !important}header.site .links{flex-wrap:nowrap !important;overflow-x:auto !important;justify-content:flex-start !important;scrollbar-width:none}header.site .links::-webkit-scrollbar{display:none}}'
  +'.cms-product-media{background:#123528 !important}.cms-product-media img{object-fit:cover !important;object-position:center 42% !important;opacity:1 !important;filter:saturate(1.12) contrast(1.06) !important;background:#123528 !important}'
  +'.cms-catalog-card img,.cms-related-card img,.produk img{opacity:1 !important;filter:saturate(1.08) contrast(1.04)}'
  +'.cms-testi-avatar,.cms-testi-initial{background:'+_av[0]+' !important;color:'+_av[1]+' !important;border-color:'+_av[2]+' !important}'
  +'.cms-testi-who .cms-testi-avatar{flex:0 0 48px !important}'
  +'.cms-galeri-caption{font-size:14px !important;line-height:1.65 !important}'
  +'.cms-testi-tools{flex-wrap:wrap !important;overflow:visible !important}.cms-testi-tools .cms-field{flex:1 1 160px !important;min-width:min(160px,100%) !important}.cms-testi-tools select,.cms-testi-tools input{width:100% !important;max-width:100% !important;box-sizing:border-box !important}'
  +'body{padding-bottom:calc(86px + env(safe-area-inset-bottom)) !important}footer.site,footer{padding-bottom:calc(28px + env(safe-area-inset-bottom))}'
  +'@media(max-width:820px){body:has(nav.bnav){padding-bottom:calc(168px + env(safe-area-inset-bottom)) !important}}'
  +'img.cms-img-pending,.cms-card-skeleton i{animation:none !important}'
  +'header.site{border-bottom-left-radius:0 !important;border-bottom-right-radius:0 !important;box-shadow:none}'
  +'.hero{border-bottom-left-radius:20px !important;border-bottom-right-radius:20px !important}footer.site{border-top-left-radius:20px !important;border-top-right-radius:20px !important}'
  +'.hero-img{border-radius:24px !important;border:4px solid #e3c878 !important;box-shadow:none}'
  +'.strip{border-radius:18px !important;box-shadow:none}'
  /* fix45: header atas ringkas sejak awal (promo+topbar+header+strip),
     sticky tidak menutupi judul (satu offset), avatar barber wajah
     tidak terpotong, foto Matte muat pertama, bar keranjang awal.
     Nol oval memudar putih tetap: semua latar solid tegas. */
  +'[data-cms-plugin="banner-promo"]{margin-top:6px !important;margin-bottom:6px !important;padding:5px 14px !important;font-size:12px !important;line-height:1.35 !important}'
  +'.topbar{padding-top:3px !important;padding-bottom:3px !important}'
  +'header.site .nav{padding-top:6px !important;padding-bottom:6px !important;gap:4px 12px !important}'
  +'header.site .mark{width:38px !important;height:38px !important}'
  +'.strip{margin-top:8px !important;padding-top:2px !important;padding-bottom:2px !important}'
  +'@media(min-width:821px){header.site .nav{flex-wrap:nowrap !important}header.site .brand{flex:0 1 auto !important}header.site .links{flex-wrap:nowrap !important;gap:2px 8px !important;margin-left:auto}header.site .links a{font-size:13px !important;padding:8px 4px !important;min-height:40px !important;white-space:nowrap !important}header.site .nav .btn{padding:9px 14px !important;font-size:13.5px !important;white-space:nowrap !important}header.site .t1{font-size:16.5px !important}header.site .t2{font-size:9px !important}}'
  +'@media(max-width:820px){.topbar .wrap{flex-wrap:nowrap !important;justify-content:center !important}.topbar .wrap>span{white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important}header.site .nav{padding-top:5px !important;padding-bottom:5px !important}}'
  +'@media(max-width:560px){.topbar .wrap span:first-child{display:none !important}}'
  +'html{scroll-padding-top:calc(var(--cms-header-h,64px) + 16px) !important}section[id],article[id],h1[id],h2[id],h3[id],main h1,main h2{scroll-margin-top:0 !important}'
  +'.barber .ava{width:72px !important;height:72px !important}.barber .ava img,.cms-ava-photo{width:100% !important;height:100% !important;object-fit:cover !important;display:block !important;border-radius:50% !important}'
  +'.barber:nth-child(1) .ava img{object-position:28% 42% !important}.barber:nth-child(2) .ava img{object-position:82% 28% !important}.barber:nth-child(3) .ava img{object-position:50% 42% !important}'
  +'.cms-product-media img{object-position:center 42% !important}.cms-catalog-card img{object-position:center 42%}'
  +'#cmsCartBar{margin-top:8px !important;margin-bottom:12px !important}'
  +'body>header:not(.site){padding-top:8px !important;padding-bottom:8px !important;justify-content:center !important}body>header:not(.site) .logo{flex:0 1 auto !important}body>header:not(.site) nav.links a{min-height:40px !important;padding:6px 8px !important}'
  +'main .cms-global-cart{padding:0 0 4px !important}'
  /* Koreksi Mas Aan: kolom oval ticker dihilangkan semua template/CMS.
     Tulisan ticker bersih tegas tanpa oval/border/latar/memudar putih;
     hover/fokus cukup garis bawah. Aturan tetap nol pudar putih
     bentuk apa pun di kolom/pojokan mana pun, sekarang dan ke depan. */
  +'.cms-ticker-link{border:0 !important;background:transparent !important;border-radius:0 !important;box-shadow:none;text-decoration:none !important;padding:6px 2px !important;margin:-6px 0 !important;min-height:44px !important}'
  +'.cms-ticker-link:hover,.cms-ticker-link:focus-visible{background:transparent !important;border:0 !important;text-decoration:underline !important;text-underline-offset:4px}'
  +'.strip{border-radius:14px !important}'
  /* Header atas lebih ringkas sejak awal semua perangkat. */
  +'@media(min-width:821px){header.site .nav{padding-top:5px !important;padding-bottom:5px !important;flex-wrap:wrap !important}header.site .links{flex-basis:100%;justify-content:center !important;gap:0 10px !important;margin-top:0;height:32px !important;align-items:center !important}header.site .links a{min-height:30px !important;padding:4px 3px !important;font-size:12.5px !important}header.site .mark{width:34px !important;height:34px !important}header.site .t2{display:none !important}header.site .nav .btn{min-height:38px !important;padding:7px 14px !important}}'
  +'@media(max-width:820px){header.site .nav{padding-top:4px !important;padding-bottom:4px !important}.burger{width:42px !important;height:42px !important;min-width:42px !important;min-height:42px !important}header.site .mark{width:36px !important;height:36px !important}header.site .t2{display:none !important}.topbar{font-size:10.5px !important}}'
  +'header.site a.brand{min-height:38px !important}header.site .links a{line-height:1.2 !important}'
  /* fix46 (publik bb4449f6): ticker strip persegi penuh selebar layar
     bukan pil oval; promo + bar keranjang radius kecil tegas bukan
     oval pil; tombol Lihat Keranjang tegas; header awal tetap
     ringkas tetapi nav tidak rapat; nol pudar putih tetap. */
  +'.strip{width:100% !important;max-width:none !important;margin:0 !important;border-radius:0 !important;clip-path:none !important;box-shadow:none;border-left:0 !important;border-right:0 !important;padding-top:4px !important;padding-bottom:4px !important}'
  +'[data-cms-plugin="banner-promo"]{border-radius:12px !important;margin-top:4px !important;margin-bottom:4px !important;padding-top:4px !important;padding-bottom:4px !important}'
  +'#cmsCartBar{border-radius:12px !important}'
  +'#cmsCartBar [data-cart-open],.cms-detail-cart-toggle{border-radius:10px !important;border:2px solid var(--cms-cart-border,#8a6400) !important;font-weight:900 !important;min-height:44px !important;box-shadow:none;cursor:pointer !important}'
  +'#cmsCartBar [data-cart-open]:hover,.cms-detail-cart-toggle:hover{text-decoration:underline !important;text-underline-offset:3px}'
  +'#cmsCartBar [data-cart-open]:focus-visible,.cms-detail-cart-toggle:focus-visible{outline:3px solid #f2b705 !important;outline-offset:2px}'
  +'.cms-cart-thumb{width:56px !important;height:56px !important;flex:0 0 56px !important}'
  /* fix53 audit 449c9023: nav header ringkas (Lainnya), bar
     keranjang kosong tidak selalu tampil. */
  +'.cms-nav-more-btn{min-height:36px !important;background:transparent !important}'
  +'@media(max-width:820px){.cms-nav-more{display:flex !important;flex-wrap:wrap;width:100%}.cms-nav-more-btn{min-height:44px !important}.cms-nav-more-menu{position:static !important;width:100%;box-shadow:none;border:0 !important;background:transparent !important;padding:2px 0 6px 20px !important}}'
  +'#cmsCartBar.cms-cart-empty{display:none !important}'
  +'body.cms-cart-is-empty .cms-detail-cart-toggle{display:none !important}'
  /* fix47 publik f2e13f22 */
  +'[data-cms-plugin="banner-promo"]{width:100% !important;max-width:none !important;margin:0 !important;border-radius:0 !important;box-shadow:none}'
  +'#cmsCartBar{border-radius:8px !important}#cmsCartBar [data-cart-open],.cms-detail-cart-toggle{border-radius:8px !important}'
  +'.cms-cart-thumb{background:var(--cms-panel-tint,#d8dee9) !important;opacity:1 !important;transition:none !important}'
  +'html{scroll-padding-top:calc(var(--cms-header-h,64px) + 32px) !important}'
  +'.cms-catalog-card,.cms-home-card,.cms-related-card,.gaya,.paket,.cms-galeri-item,.cms-testi-item,button,a.btn,.btn{scroll-margin-top:calc(var(--cms-header-h,64px) + 24px) !important}'
  +'.cms-product-aside{top:calc(var(--cms-header-h,64px) + 24px) !important}'
  +'@media(min-width:821px){header.site .links{gap:0 20px !important;height:38px !important}header.site .links a{font-size:13px !important;padding:6px 6px !important;min-height:36px !important}}'
  +'@media(min-width:821px) and (max-width:1100px){header.site .links{gap:0 14px !important}header.site .links a{font-size:12.5px !important;padding:6px 4px !important}}'
  +'@media(max-width:820px){header.site .links a{min-height:44px !important;padding:10px 12px !important}}'
  +'.topbar{padding-top:9px !important;padding-bottom:9px !important;line-height:1.55 !important}' /* fix126 spasi info header lega */
  +'body:has(footer.powered-bawaan){padding-bottom:0 !important}footer.powered-bawaan{margin-top:auto !important}'
  /* fix48 publik 01522655: thumbnail loading solid tanpa skeleton/
     pudar putih, kartu harga sticky utuh di bawah header, hint
     filter ringkas, marquee tenang tidak ramai, foto paket/artikel */
  +'.cms-card-skeleton{display:none !important}img{transition:none !important}.cms-cart-thumb,.cms-catalog-card img,.cms-related-card img,.cms-home-article-card img,.paket img{background:var(--cms-panel-tint,#d8dee9) !important;opacity:1 !important}'
  +'.cms-product-aside{top:calc(var(--cms-header-h,64px) + 28px) !important;max-height:min(560px,calc(100svh - var(--cms-header-h,64px) - 44px)) !important;overflow-y:auto !important;scrollbar-width:thin}'
  +'.cms-filter-hint,#cmsTestiFilterHint,#cmsGaleriFilterHint{font-size:12.5px !important;line-height:1.45 !important;margin:0 0 8px !important}'
  +'.cms-ticker-track{animation-duration:44s !important;gap:26px !important}.cms-ticker-group{gap:26px !important}.cms-ticker-link{font-weight:800 !important;letter-spacing:.04em}.cms-ticker-sep{opacity:.55 !important}'
  +'.paket{overflow:hidden}.paket .cms-paket-photo{width:calc(100% + 48px);height:150px;object-fit:cover;display:block;margin:-24px -24px 16px}'
  +'.cms-home-article-card img{height:168px !important;object-fit:cover !important}'
  /* fix49 publik b274bac6: teks kecil kontras, sticky manual tidak
     menutupi kartu/form, panel harga tanpa scroll internal sempit,
     thumbnail Matte indikator loading solid (tanpa pudar putih). */
  +'.cms-filter-hint,#cmsTestiFilterHint,#cmsGaleriFilterHint,.cms-catalog-desc,.cms-product-desc,.cms-aside-product-name,.cms-spec-mini,.cms-aside-help,.cms-breadcrumb,.cms-page-breadcrumb,.cms-testi-meta,.cms-galeri-caption,.cms-home-galeri-desc{color:#33415e !important;opacity:1 !important}'
  +'.cms-filter-hint,#cmsTestiFilterHint,#cmsGaleriFilterHint{font-size:13px !important;line-height:1.55 !important;font-weight:600 !important}'
  +'.cms-product-badges>a,.cms-home-badges>a,.cms-article-badges span,.cms-type-badge,.cms-catalog-chip,.cms-galeri-chip,.cms-testi-chip{font-size:12.5px !important;line-height:1.35 !important}'
  +'.topbar{font-size:13px !important;line-height:1.45 !important;opacity:1 !important}.topbar *{opacity:1 !important}'
  +'footer.site,footer.site a,footer.site p,footer.site small{opacity:1 !important}footer.site small,.cms-footer-note{font-size:13px !important;line-height:1.55 !important}'
  +'.kicker,.eyebrow,.hero-badge{font-size:12.5px !important;line-height:1.45 !important;opacity:1 !important}'
  +'input::placeholder,textarea::placeholder{color:#33415e !important;opacity:1 !important}'
  +'html{scroll-padding-top:calc(var(--cms-header-h,64px) + 20px) !important;scroll-padding-bottom:112px !important}'
  +'section[id],article[id],form[id],.cms-catalog-card,.cms-home-card,.cms-home-article-card,.cms-related-card,.cms-archive-card,.cms-galeri-item,.cms-testi-item,.gaya,.paket,.cms-field,input,select,textarea{scroll-margin-top:18px !important;scroll-margin-bottom:112px !important}'
  +'.cms-product-aside{top:calc(var(--cms-header-h,64px) + 20px) !important;max-height:none !important;overflow:visible !important;padding:18px !important}'
  +'.cms-aside-actions{gap:8px !important}.cms-aside-actions>a,.cms-aside-actions>button{min-height:46px !important;height:46px !important;max-height:46px !important;padding-top:10px !important;padding-bottom:10px !important}'
  +'.cms-aside-help{padding:10px 12px !important}.cms-product-info-box{padding:10px 12px !important}'
  +'@media(max-height:780px) and (min-width:1025px){.cms-product-aside{position:static !important}}'
  +'.cms-catalog-card,.cms-related-card,.cms-home-article-card,.cms-archive-card,.cms-galeri-item{position:relative}'
  +'.cms-catalog-card:has(img.cms-img-pending)::after,.cms-related-card:has(img.cms-img-pending)::after,.cms-home-article-card:has(img.cms-img-pending)::after,.cms-archive-card:has(img.cms-img-pending)::after,.cms-product-media:has(img.cms-img-pending)::after{content:"● Memuat foto…";position:absolute;top:12px;left:12px;z-index:6;padding:7px 11px;border:2px solid #ffd23f;border-radius:8px;background:var(--cms-tone-solid,#0b1e3f);color:#fff;font-size:13px;line-height:1.2;font-weight:900;box-shadow:none;pointer-events:none}'
  +'.cms-cart-thumb-wrap{position:relative;flex:0 0 56px;width:56px;height:56px}.cms-cart-thumb-wrap:has(img.cms-img-pending)::after{content:"●";position:absolute;right:-5px;bottom:-5px;z-index:2;width:20px;height:20px;display:grid;place-items:center;border:2px solid #fff;border-radius:50%;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font-size:11px;font-weight:900;box-shadow:none}'
  +'.cms-lightbox-thumb{position:relative;background:var(--cms-tone-solid,#0b1e3f) !important}.cms-lightbox-thumb img{background:var(--cms-tone-solid,#0b1e3f) !important;opacity:1 !important}'
  +'.stats span,.brand .t2{font-size:12.5px !important;letter-spacing:.08em !important;opacity:1 !important}'
  +'.topbar .wrap,.topbar .in,.topbar>div{flex-wrap:wrap !important}.topbar span{white-space:normal !important;overflow-wrap:anywhere !important;min-width:0 !important}'
  +'.strip{padding-top:5px !important;padding-bottom:5px !important}.cms-ticker-link{min-height:40px !important;padding-top:7px !important;padding-bottom:7px !important}'
  +'header.site .brand .t2{font-size:12.5px !important;line-height:1.15 !important;letter-spacing:.06em !important}'
  +'.topbar .wrap>span,.topbar .in>span{white-space:normal !important;overflow:visible !important;text-overflow:clip !important;overflow-wrap:anywhere !important}'
  +'@media(max-width:820px){[data-cms-plugin="banner-promo"]{padding-top:4px !important;padding-bottom:4px !important}.strip{padding-top:3px !important;padding-bottom:3px !important}.cms-ticker-link{min-height:36px !important;padding-top:6px !important;padding-bottom:6px !important}.topbar{padding-top:7px !important;padding-bottom:7px !important;line-height:1.5 !important}}'
  +'.cms-product-aside{padding:14px !important;gap:6px !important}.cms-product-aside h2{margin:0 !important;font-size:17px !important}.cms-aside-product-name{margin-bottom:6px !important}.cms-product-price{margin-bottom:2px !important}.cms-product-price strong{font-size:25px !important}.cms-product-stock{font-size:14px !important;line-height:1.35 !important;margin-bottom:6px !important}.cms-product-info-box{padding:8px 10px !important;margin-bottom:8px !important;line-height:1.4 !important}.cms-aside-actions{gap:6px !important}.cms-aside-actions>a,.cms-aside-actions>button{min-height:44px !important;height:44px !important;max-height:44px !important}.cms-aside-help{padding:8px 10px !important;font-size:13px !important;line-height:1.4 !important}'
  /* fix50 publik 2cf65f69: teks sekunder/link emas kontras AA,
     sticky jarak aman kartu, panel harga sticky publik tetap
     lengket di layar pendek, tombol disabled jelas dashed,
     thumbnail artikel full-width foto beranda + /artikel. */
  +'.cms-home-article-card>a:has(>img),.cms-archive-card>a:has(>img){display:block !important;width:calc(100% + 48px) !important;margin:-24px -24px 18px !important}'
  +'.cms-home-article-card>a>img,.cms-archive-card>a>img{width:100% !important;max-width:none !important;height:186px !important;object-fit:cover !important;display:block !important;margin:0 !important}'
  +'button:disabled:not([data-galeri-prev]):not([data-galeri-next]),.cms-send-disabled:disabled,#cmsCartPanel button:disabled,#kontak-cms button:disabled{background:#e8edf5 !important;color:#33415e !important;border:2px dashed #7c8fb3 !important;box-shadow:none;opacity:1 !important;cursor:not-allowed !important;filter:none !important}'
  +'html{scroll-padding-top:calc(var(--cms-header-h,64px) + 24px) !important}'
  +'section[id],article[id],form[id],.cms-catalog-card,.cms-home-card,.cms-home-article-card,.cms-related-card,.cms-archive-card,.cms-galeri-item,.cms-testi-item,.gaya,.paket{scroll-margin-top:24px !important}'
  +'.cms-archive-aside{top:calc(var(--cms-header-h,64px) + 24px) !important}'
  +'@media(min-width:1025px){.cms-product-aside{position:sticky !important;align-self:start !important;top:calc(var(--cms-header-h,64px) + 24px) !important}}'
  +'@media(max-height:780px) and (min-width:1025px){.cms-product-aside{position:sticky !important;top:calc(var(--cms-header-h,64px) + 16px) !important;padding:12px !important}}'
  +'footer.powered-bawaan{padding-bottom:calc(34px + env(safe-area-inset-bottom)) !important}'
  /* fix51 publik 200061b4: satu offset sticky judul/nomor/panel,
     topbar/subjudul kontras, tombol kartu gaya utuh desktop,
     chip kosong + disabled solid tidak pudar putih, foto artikel
     beranda/detail tampil foto tegas. Nol pudar putih tetap. */
  +'html{scroll-padding-top:calc(var(--cms-header-h,64px) + 18px) !important}'
  +'section[id],article[id],form[id],h1[id],h2[id],h3[id],.cms-catalog-card,.cms-home-card,.cms-home-article-card,.cms-related-card,.cms-archive-card,.cms-galeri-item,.cms-testi-item,.gaya,.paket,.cms-field,input,select,textarea{scroll-margin-top:0 !important}'
  +'.cms-product-aside,.cms-archive-aside{top:calc(var(--cms-header-h,64px) + 18px) !important}'
  +'@media(max-height:780px) and (min-width:1025px){.cms-product-aside{top:calc(var(--cms-header-h,64px) + 14px) !important}}'
  /* fix52 audit 178043a2: thumbnail katalog/galeri eager prioritas,
     pending tampil label solid + latar tint tegas — bukan kotak
     kosong/pudar putih. Sticky/kontras/chip disabled fix51 tetap. */
  +'.cms-catalog-card img,.cms-related-card img,.cms-galeri-item img,.cms-home-article-card img,.cms-archive-card img{background:var(--cms-panel-tint,#d8dee9) !important;opacity:1 !important}'
  +'.cms-galeri-item{position:relative}.cms-galeri-item:has(img.cms-img-pending)::after{content:"● Memuat foto…";position:absolute;top:12px;left:12px;z-index:6;padding:7px 11px;border:2px solid #ffd23f;border-radius:8px;background:var(--cms-tone-solid,#0b1e3f);color:#fff;font-size:13px;line-height:1.2;font-weight:900;box-shadow:none;pointer-events:none}'
  +'.topbar,.topbar *,header.site .brand .t2,.hero p,.sub,.stats span,.kicker,.eyebrow{opacity:1 !important}'
  +'.topbar{font-weight:650 !important}.topbar b{font-weight:900 !important}'
  +'.hero p,.sub{font-size:15px !important;line-height:1.65 !important}'
  +'@media(min-width:1025px){.gaya .cms-gaya-actions{grid-template-columns:1fr !important}.gaya .cms-gaya-actions>*{width:100% !important;overflow:visible !important;text-overflow:clip !important}}'
  +'.cms-catalog-chip:disabled,.cms-testi-chip:disabled,.cms-galeri-chip:disabled,.cms-tax-chip:disabled,.cms-filter-chip:disabled{background:#dfe7f3 !important;color:#24365c !important;border:2px dashed #5f769f !important;opacity:1 !important;box-shadow:none;cursor:not-allowed !important;filter:none !important}'
  +'select option:disabled{color:#24365c !important;background:#dfe7f3 !important}'
  +'button:disabled:not([data-galeri-prev]):not([data-galeri-next]),.cms-send-disabled:disabled,#cmsCartPanel button:disabled,#kontak-cms button:disabled{background:#dfe7f3 !important;color:#24365c !important;border:2px dashed #5f769f !important;box-shadow:none;opacity:1 !important;cursor:not-allowed !important;filter:none !important}'
  +'#cmsCartPanel button:disabled:not(#cmsCartCheckout),#cmsCartClear:disabled{background:#dfe7f3 !important;color:#24365c !important;border:2px dashed #5f769f !important;opacity:1 !important;cursor:not-allowed !important}'
  +'.cms-home-article-card>a>img,.cms-archive-card>a>img{object-position:center 42% !important;background:#d8dee9 !important;opacity:1 !important}'
  +'.cms-product-media img{width:100% !important;height:clamp(220px,56vw,340px) !important;object-fit:cover !important;object-position:center 42% !important;opacity:1 !important}'
  +'@media(min-width:1025px){.cms-product-media img{height:420px !important}}'
  /* fix66: kontras judul footer, marquee jeda+reduced-motion,
     header lengket tidak menutupi jangkar (scroll-margin eksplisit
     di atas scroll-padding header), garansi publik jelas. */
  +'footer .cms-footer-heading,footer .foot-grid h2,footer .foot-grid h3{opacity:1 !important;font-weight:900 !important}'
  /* fix215 penataan footer live: nav CMS, brand, kartu, copyright sejajar rapi */
  +'footer .cms-footer-nav{max-width:1180px !important;margin:0 auto !important;padding:8px 20px 4px !important;box-sizing:border-box !important}'
  +'footer .cms-footer-nav>div{justify-content:flex-start !important;gap:4px 14px !important;margin:0 0 10px !important;text-align:left !important}'
  +'footer .cms-footer-group-label{flex:0 0 150px !important;text-align:left !important;padding:0 !important;opacity:1 !important}'
  +'footer .foot-grid,footer .foot{align-items:start !important;text-align:left !important}'
  +'footer .foot-grid h2,footer .foot-grid h3,footer .foot h2,footer .foot h3{text-align:left !important;margin:0 0 12px !important}'
  +'footer .copyright,footer .copy{display:flex !important;align-items:center !important;justify-content:center !important;gap:0 .3em !important;flex-wrap:wrap !important;text-align:center !important}'
  +'footer .copyright a,footer .copy a{margin-left:0 !important;float:none !important}'
  /* fix216 kontras tulisan diperjelas: pemisah strip tidak pudar, placeholder/meta/disabled terbaca, nol blur */
  +'.cms-ticker-sep{opacity:1 !important}'
  +'input::placeholder,textarea::placeholder{color:#3d4f6e !important;opacity:1 !important}'
  +'.sub,.hero p,.cms-catalog-desc,.cms-related-desc,.cms-archive-excerpt,.cms-home-article-excerpt,footer p,footer a,footer small{opacity:1 !important}'
  /* fix216 sederhanakan: label/kotak mubazir hilang, jarak section lebih lega, warna/fitur/layout besar tetap */
  +'body .cms-hero-greeting,body .strip,body .cms-ticker,body .demo-box,body .cms-home-warranty,body .cms-home-stock-line,body .cms-home-rating{display:none !important}'
  +'main section{padding-top:64px !important;padding-bottom:64px !important}'
  +'@media(max-width:640px){main section{padding-top:48px !important;padding-bottom:48px !important}.stats{gap:18px !important}}'
  +'.kicker{margin-bottom:6px !important}.sub{margin-bottom:34px !important}'
  +'footer .foot-grid a,footer .foot a{display:block !important;padding:5px 0 !important}footer .social a{display:flex !important;padding:0 !important}'
  +'footer .cms-footer-shipwar{justify-content:flex-start !important;margin-left:0 !important;margin-right:0 !important;padding:0 !important}'
  +'@media(min-width:641px) and (max-width:1024px){footer .foot{grid-template-columns:1fr 1fr !important;gap:24px 32px !important}}'
  +'@media(max-width:640px){footer .cms-footer-group-label{flex-basis:100% !important}footer .foot-grid,footer .foot{grid-template-columns:1fr !important;gap:22px !important}}'
  +'.cms-footer-rating,.cms-footer-warranty,.cms-footer-shipping,.cms-warranty-info,.cms-product-warranty{overflow-wrap:anywhere}'
  /* fix73 ringkasan garansi beranda/footer tidak terpotong: teks
     garansi selalu tampil utuh membungkus normal — tidak boleh
     kena max-height/overflow/line-clamp/ellipsis dari tema. */
  +'.testi p,.cms-testi-text p,.cms-review-item p{display:block !important;max-height:none !important;height:auto !important;overflow:visible !important;text-overflow:clip !important;-webkit-line-clamp:unset !important;white-space:normal !important;overflow-wrap:anywhere}'
  +'.cms-footer-shipwar{height:auto !important;max-height:none !important;overflow:visible !important}.cms-footer-shipwar>*{min-width:0 !important}'
  +'.cms-home-warranty,.cms-footer-rating,.cms-footer-warranty,.cms-footer-shipping,.cms-warranty-info,.cms-product-warranty,.cms-checkout-info,.cms-catalog-info-box,.cms-catalog-duration,.cms-home-duration,.cms-related-duration{display:block !important;max-height:none !important;height:auto !important;overflow:visible !important;text-overflow:clip !important;-webkit-line-clamp:unset !important;white-space:normal !important;overflow-wrap:anywhere}.cms-checkout-info>div{max-height:none !important;overflow:visible !important;text-overflow:clip !important;white-space:normal !important}'
  /* fix173 daftar wilayah ringkas mobile: 2 kolom, item
     pertama (sublist) selebar baris, agar catatan + tautan
     ongkir tidak terdorong jauh di bawah dock checkout. */
  +'.cms-cart-area-list,.cms-ongkir-area-list{grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr)) !important}'
  +'@media(max-width:640px){.cms-cart-area-list,.cms-ongkir-area-list{grid-template-columns:repeat(2,minmax(0,1fr)) !important}.cms-cart-area-list>li:first-child,.cms-ongkir-area-list>li:first-child{grid-column:1/-1 !important}}'
  +'.strip{position:relative !important;padding-right:118px !important;box-sizing:border-box !important;min-height:44px !important}'
  +'.cms-ticker-pause-btn{position:absolute;right:10px;width:auto !important;max-width:112px;top:50%;transform:translateY(-50%);z-index:5;min-height:36px;min-width:44px;padding:6px 12px;border-radius:999px;border:2px solid #ffd23f;background:var(--cms-tone-solid,#0b1e3f);color:#ffffff;font:inherit;font-size:12.5px;font-weight:900;cursor:pointer;box-sizing:border-box;white-space:nowrap}'
  +'.cms-ticker-pause-btn:focus-visible{outline:3px solid #ffd23f;outline-offset:2px}'
  /* fix109 Laporan 17 audit 4 template: tombol Jeda tidak lagi
     menimpa teks ticker (strip flex, track terpotong di kotaknya,
     tombol statis di kanan); statistik hero 3 kolom sejajar di
     mobile, tidak patah 2+1 (Rasa/Gaya). */
  +'.strip{display:flex !important;align-items:center !important;gap:8px !important;padding-right:10px !important}'
  +'.strip .cms-ticker-track{flex:1 1 0 !important;width:auto !important;min-width:0 !important;overflow:hidden !important}'
  +'.strip{flex-wrap:nowrap !important}'
  +'.strip .cms-ticker-pause-btn{position:static !important;transform:none !important;flex:0 0 auto !important}'
  +'@media(max-width:1024px){.stats{display:grid !important;grid-template-columns:repeat(3,minmax(0,1fr)) !important;gap:14px !important}.stats span{display:block !important;font-size:11px !important;letter-spacing:.05em !important;line-height:1.35 !important}}'
  +'@media(max-width:640px){.stats{gap:12px !important}.stats b{font-size:18px !important}.stats span{font-size:10.5px !important}.hero-inner{padding-top:8px !important}.hero h1{margin-top:10px !important}.hero p{margin-bottom:12px !important}}'
  +'.strip.cms-ticker-manual-paused .cms-ticker-track{animation-play-state:paused !important}'
  +'@media(prefers-reduced-motion:reduce){.cms-ticker-track{animation:none !important;flex-wrap:wrap !important;width:auto !important;justify-content:center !important}.strip{padding-right:118px !important}}'
  /* fix89 jangkar FAQ/retur tidak tertutup header lengket:
     scroll-padding header+16 + scroll-margin 12 = mendarat 28px
     di bawah header compact; pendaratan hash awal dihitung ulang
     manual dari tinggi header compact terukur (cmsLandHash). */
  +'html{scroll-padding-top:calc(var(--cms-header-h,64px) + 16px) !important}'
  +'section[id],article[id],form[id],h1[id],h2[id],h3[id],main h1,main h2,.cms-catalog-card,.cms-home-card,.cms-home-article-card,.cms-related-card,.cms-archive-card,.cms-galeri-item,.cms-testi-item,.gaya,.paket,.cms-field,input,select,textarea{scroll-margin-top:12px !important}'
  +'#cmsCartPanel{scroll-margin-top:12px !important}'
  /* fix67: thumbnail pending label solid semua kartu (termasuk
     beranda .produk/.gaya/.paket/.gal), latar tint tegas bukan
     kotak kosong; teks emas kecil header/footer kontras+ukuran. */
  +'.produk,.gaya,.paket,.gal figure,.svc-row,.mek>div{position:relative}'
  +'.produk:has(img.cms-img-pending)::after,.gaya:has(img.cms-img-pending)::after,.paket:has(img.cms-img-pending)::after,.gal figure:has(img.cms-img-pending)::after{content:"● Memuat foto…";position:absolute;top:12px;left:12px;z-index:6;padding:7px 11px;border:2px solid #ffd23f;border-radius:8px;background:var(--cms-tone-solid,#0b1e3f);color:#fff;font-size:13px;line-height:1.2;font-weight:900;box-shadow:none;pointer-events:none}'
  +'img.cms-img-pending{background:#c9d6c5 !important;color:#0b1e3f !important;font-weight:800 !important;opacity:1 !important}'
  +'.topbar{font-size:13.5px !important;line-height:1.5 !important;font-weight:700 !important;opacity:1 !important}'
  +'.topbar b{font-weight:900 !important;opacity:1 !important}'
  +'.strip,.cms-ticker-link{font-size:13px !important;font-weight:900 !important;letter-spacing:.08em !important;opacity:1 !important}'
  +'header.site .brand .t2{font-size:12.5px !important;font-weight:900 !important;opacity:1 !important}'
  +'footer.site p,footer.site a,footer.site small,footer.site .copyright,.cms-footer-contact-info,.cms-footer-warranty,.cms-footer-payment-label{font-size:14px !important;line-height:1.65 !important;opacity:1 !important}'
  +'footer.site .copyright a{font-weight:900 !important;text-decoration:underline !important;text-underline-offset:4px !important}'
  /* fix68 kontras meta kecil kartu: tanggal/kategori/penulis/meta
     kartu katalog-artikel-testimoni navy tegas 13,5px di kartu
     terang (terukur >=7:1), tautan penulis/kategori emas tua;
     meta galeri di figcaption gelap tetap putih tegas. */
  +'.cms-catalog-updated-line,.cms-catalog-updated,.cms-archive-meta,.cms-article-meta,.cms-home-article-meta,.cms-testi-meta,.cms-related-note{color:#24365c !important;font-size:13.5px !important;line-height:1.55 !important;font-weight:650 !important;opacity:1 !important}'
  +'.cms-catalog-desc,.cms-related-desc,.cms-archive-excerpt,.cms-home-article-excerpt{color:#33415e !important;opacity:1 !important}'
  /* fix74 kutipan kartu utuh batas kata elipsis: kutipan yang sudah
     dipangkas rapi di batas kata tidak dipotong lagi oleh
     line-clamp/max-height tema di tengah kata. */
  +'.cms-catalog-desc,.cms-related-desc,.cms-archive-excerpt,.cms-home-article-excerpt{display:block !important;max-height:none !important;overflow:visible !important;text-overflow:clip !important;-webkit-line-clamp:unset !important;white-space:normal !important}'
  +'.cms-archive-meta a,.cms-home-article-meta a,.cms-article-meta a{color:#5c4300 !important;font-weight:800 !important;opacity:1 !important}'
  +'.cms-catalog-price s,.cms-related-price s{color:#33415e !important;opacity:1 !important}'
  +'.cms-galeri-item figcaption .cms-galeri-credit,.cms-galeri-item figcaption .cms-galeri-updated-line,.cms-galeri-item figcaption .cms-galeri-caption{color:#ffffff !important;font-size:13.5px !important;font-weight:650 !important;opacity:1 !important}'
  +'.cms-home-galeri-desc,.cms-home-galeri-credit{opacity:1 !important}'
  +'.cms-galeri-item figcaption{background:#0a1f18 !important;color:#ffffff !important}'
  /* fix77 target sentuh promo breadcrumb header footer min 44px:
     strip promo, tautan header/nav, breadcrumb, tautan footer,
     ticker + tombol jeda semua area sentuh >=44px (di atas minimum
     WCAG 2.2 AA 24px), tanpa mengubah warna/identitas tema. */
  +'[data-cms-plugin="banner-promo"]{min-height:44px !important;display:flex !important;align-items:center !important;justify-content:center !important;padding-top:10px !important;padding-bottom:10px !important;box-sizing:border-box !important}'
  +'header.site .links{height:auto !important;min-height:44px !important}header.site .links a,header nav a,header.site a.brand,header a.brand{min-height:44px !important;display:inline-flex !important;align-items:center !important;box-sizing:border-box !important}'
  +'.cms-nav-more-btn{min-height:44px !important;min-width:44px !important}'
  +'.cms-breadcrumb,.cms-page-breadcrumb,nav[aria-label="Breadcrumb"]{min-height:44px !important;align-items:center !important}'
  +'.cms-breadcrumb a,.cms-page-breadcrumb a,.cms-breadcrumb-link,nav[aria-label="Breadcrumb"] a{min-height:44px !important;min-width:44px !important;display:inline-flex !important;align-items:center !important;padding:8px 6px !important;box-sizing:border-box !important}'
  +'footer a,footer.site a{min-height:44px !important;display:inline-flex !important;align-items:center !important;box-sizing:border-box !important}'
  +'footer .social a,footer.site .social a{min-width:44px !important;min-height:44px !important;justify-content:center !important}'
  +'.topbar a{min-height:44px !important;display:inline-flex !important;align-items:center !important;box-sizing:border-box !important}'
  +'.strip{min-height:44px !important}.cms-ticker-link{min-height:44px !important;display:inline-flex !important;align-items:center !important;padding-top:8px !important;padding-bottom:8px !important;box-sizing:border-box !important}'
  +'.cms-ticker-pause-btn{min-height:44px !important;min-width:44px !important}'
  /* fix181 strip berjalan tidak terduplikasi membingungkan: satu
     rangkaian istilah selebar strip penuh; salinan loop mulai di
     luar layar untuk sambungan mulus, bukan tampil dobel bersamaan.
     Reduced-motion hanya rangkaian pertama statis. */
  +'.cms-ticker-track{gap:0 !important;padding-left:0 !important;animation-name:cmsTickerMove181 !important}'
  +'.cms-ticker-group{min-width:100vw !important;justify-content:space-evenly !important;padding:0 13px !important;box-sizing:border-box !important}'
  +'@keyframes cmsTickerMove181{from{transform:translateX(0)}to{transform:translateX(-50%)}}'
  +'@media(prefers-reduced-motion:reduce){.cms-ticker-track{animation:none !important;flex-wrap:nowrap !important;width:auto !important;justify-content:center !important}.cms-ticker-group{min-width:0 !important;justify-content:center !important}.cms-ticker-group[aria-hidden="true"]{display:none !important}}'
  +'.cms-has-sub.cms-force-closed .cms-submenu{display:none !important}'
  /* fix184 koreksi Mas Aan 20 Des 2026 17.55 WIB: dropdown/
     menu terbuka menutupi strip/bar di bawahnya itu overlay
     normal dan tampilan sebelum fix182 sudah pas. Spacer/
     padding/ruang bebas panjang fix182 DICABUT TOTAL di semua
     tema/perangkat; dropdown kembali overlay ringkas alami
     persis sebelum fix182, tanpa menggeser isi halaman. */
  +'header.site .links .cms-submenu a,header nav .cms-submenu a{display:flex !important;width:100% !important;box-sizing:border-box !important}'
   +(_niche==='barbershop'?'.cms-nav-more-btn{color:#d9ece3 !important}@media(max-width:820px){.cms-nav-more-btn{color:#0c3b2e !important}}'
    :_niche==='bengkel'?'.cms-nav-more-btn{color:#c9ced4 !important}@media(max-width:820px){.cms-nav-more-btn{color:#f4f5f7 !important}}'
    :_niche==='kuliner'?'.cms-nav-more-btn{color:#4a4234 !important}@media(max-width:820px){.cms-nav-more-btn{color:#1c1c1c !important}}':'')
  /* fix114 koreksi Mas Aan: TIDAK ada garis mengelilingi teks/kontrol
     (outline oval/pill) di CMS/template mana pun — cukup tulisan bersih
     atau latar lembut, sudut melengkung lembut 14px bukan oval penuh. */
  +'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]),select,textarea{border:0 !important;border-radius:14px !important;background:var(--cms-panel-tint,#eef3f8) !important;box-shadow:none}'
  +'button,.btn,a.btn,[role="button"],.slot,.cms-chip,.chip,.pill,.badge,.cms-pin-badge,.cms-faq-cat{border:0 !important;border-radius:14px !important}'
  +'.btn.ghost:not([href*="wa.me"]),a.btn.ghost:not([href*="wa.me"]),.btn.light:not([href*="wa.me"]){background:var(--cms-panel-tint,#eef3f8) !important;color:var(--cms-panel-accent,#0b1e3f) !important}'
  +'a.btn.ghost[href*="wa.me"],a.btn.light[href*="wa.me"]{background:var(--cms-wa-bg) !important;color:var(--cms-wa-fg) !important}'
  +'input:focus,select:focus,textarea:focus{background:var(--cms-panel-border,#e2ebf5) !important;outline:none !important}'
  +'button:focus-visible,.btn:focus-visible,a.btn:focus-visible{outline:none !important;background-image:rgba(217,164,65,.20) !important}'
  +'.cms-faq-toggle-all{background:transparent !important;color:#47597a !important}'
  +'.cms-faq-reset-bar{background:transparent !important;color:#9a6200 !important}'
  /* fix115 Laporan 23: tombol nonaktif tulisan redup/latar lembut,
     TANPA oval/garis putus-putus di mana pun (aturan terkunci
     Mas Aan); lebar konsisten box-sizing sama tombol aktif. */
  +'button:disabled:not([data-galeri-prev]):not([data-galeri-next]),.btn:disabled,[role="button"][aria-disabled="true"],.cms-send-disabled:disabled,#cmsCartPanel button:disabled,#kontak-cms button:disabled,#cmsCartPanel button:disabled:not(#cmsCartCheckout),#cmsCartClear:disabled,.cms-catalog-chip:disabled,.cms-catalog-avail:disabled,.cms-galeri-chip:disabled,.cms-testi-chip:disabled,.cms-tax-chip:disabled,.cms-filter-chip:disabled{background:var(--cms-panel-tint,#eef3f8) !important;color:#5b6b87 !important;border:0 !important;outline:none !important;box-shadow:none;opacity:.62 !important;cursor:not-allowed !important;filter:none !important;border-radius:14px !important;box-sizing:border-box !important}'
  +'.cms-faq-stickybar button.cms-faq-toggle-all:disabled,.cms-faq-toggle-row button.cms-faq-toggle-all:disabled,.cms-faq-stickybar button.cms-faq-reset-bar:disabled{background:transparent !important;color:#46586e !important;border:0 !important;outline:none !important;box-shadow:none;opacity:.9 !important}'
  +'.cms-faq-toggle-all,.cms-faq-reset-bar{box-sizing:border-box !important}'
  +'#cmsFaqQ,#cmsFaqCat{background:var(--cms-panel-tint,#eef3f8) !important}'
  +'a.cms-catalog-order,#cmsCartCheckout,[data-cms-plugin="form-whatsapp"],.wa-float,.cms-testi-send,.cms-catalog-empty-wa,.cms-aside-wa,.cms-product-wa,a.btn[href*="wa.me"],.cms-wa-btn,#cmsCartBar [data-cart-open],.cms-home-detail-btn{border:0 !important;border-radius:14px !important}'
  /* fix158 topbar ringkas profesional sesudah pil status dobel
     dihapus: padding vertikal 6px + line-height 1.35, warna dan
     ukuran tulisan tetap, alamat/jam satu baris bersih. */
  +'.topbar{padding-top:6px !important;padding-bottom:6px !important;line-height:1.35 !important}'
  +'@media(max-width:820px){.topbar{padding-top:6px !important;padding-bottom:6px !important;line-height:1.35 !important}}'
  +({barbershop:'.topbar{background:#082e23 !important;color:#ffffff !important}.topbar b,.strip,.cms-ticker-link,header.site .brand .t2{color:#ffe873 !important}footer.site{background:#082e23 !important;color:#ffffff !important}footer.site a,footer.site p,footer.site small,footer.site .copyright{color:#ffffff !important}footer.site .copyright a{color:#ffe873 !important}',
     kuliner:'.topbar{background:#fff7e0 !important;color:#4a3600 !important}.topbar b,header.site .brand .t2{color:#6b4e00 !important}footer.site{background:#141414 !important;color:#ffffff !important}footer.site a,footer.site p,footer.site small,footer.site .copyright{color:#ffffff !important}footer.site .copyright a{color:#ffd23f !important}',
     bengkel:'.topbar{background:#101215 !important;color:#ffffff !important}.topbar b,header.site .brand .t2{color:#ffa25e !important}footer.site{background:#0c0d0f !important;color:#ffffff !important}footer.site a,footer.site p,footer.site small,footer.site .copyright{color:#ffffff !important}footer.site .copyright a{color:#ffa25e !important}'}[_niche]
    ||'.topbar b,.strip,.cms-ticker-link{color:#ffe873 !important}footer.site .copyright a{color:#ffd23f !important}')
  /* fix159 audit total header awal/sticky: warna, isi menu, dan
     topbar satu info tidak diubah; pil status topbar tidak kembali.
     Awal dirapikan tipis, sticky benar-benar lebih pendek dari awal
     di semua perangkat. Dropdown mobile/tablet tetap target 44px. */
  +'header.site .nav{padding-top:3px !important;padding-bottom:3px !important;row-gap:2px !important}'
  +'@media(min-width:821px){header.site .links{min-height:44px !important;padding-top:2px !important;padding-bottom:1px !important;margin-top:0 !important}'
  +'header.site.cms-header-compact .nav{padding-top:2px !important;padding-bottom:2px !important;row-gap:1px !important}'
  +'header.site.cms-header-compact .mark{width:32px !important;height:32px !important}'
  +'header.site.cms-header-compact a.brand,header.site.cms-header-compact .nav .btn{min-height:38px !important}'
  +'header.site.cms-header-compact .nav .btn{padding-top:7px !important;padding-bottom:7px !important}'
  +'header.site.cms-header-compact .links{min-height:38px !important;padding-top:1px !important;padding-bottom:0 !important;margin-top:0 !important}'
  +'header.site.cms-header-compact .links a{min-height:34px !important;padding-top:4px !important;padding-bottom:4px !important}}'
  +'@media(max-width:820px){header.site.cms-header-compact .nav{padding-top:2px !important;padding-bottom:2px !important}'
  +'header.site.cms-header-compact .links{padding:10px 14px !important}'
  +'header.site.cms-header-compact .links a{min-height:44px !important;padding-top:10px !important;padding-bottom:10px !important}}'
  /* fix160 tombol keranjang header masuk alur flex nav (bukan
     absolut jarak tetap): ruangnya dipesan layout sehingga tidak
     menimpa brand, baris menu desktop, tombol Booking tablet,
     maupun burger/dropdown mobile-tablet. Urutan baris atas:
     brand -> keranjang -> Booking -> burger; menu desktop baris
     berikutnya. Margin vertikal negatif tipis saat compact agar
     target 44px tidak menambah tinggi sticky. */
  +'header.site .nav{display:flex !important;flex-wrap:wrap !important;align-items:center !important}'
  +'header.site a.brand{order:1 !important;flex:0 1 auto !important;min-width:0 !important;margin-right:auto !important}'
  +'header.site .cms-header-cart{position:relative !important;right:auto !important;top:auto !important;order:2 !important;margin:0 !important;flex:0 0 44px !important;align-self:center !important}'
  +'header.site .nav > a.btn{order:3 !important;flex:0 0 auto !important;margin-left:0 !important}'
  +'header.site .burger{order:4 !important;flex:0 0 auto !important}'
  +'header.site.cms-header-compact .cms-header-cart{margin-top:-3px !important;margin-bottom:-3px !important}'
  +'@media(min-width:821px){header.site .links{order:5 !important;flex-basis:100% !important}header.site.cms-header-compact .links{margin-top:3px !important}}'
  +'@media(max-width:820px){header.site a.brand{max-width:calc(100% - 112px) !important}'
  +'header.site .brand .t1{white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important}}'
  /* fix161 tombol keranjang sticky utuh tidak terpotong: badge
     jumlah sebelumnya top:-6px/right:-6px keluar tombol dan
     margin vertikal -3px compact membuat tepi atas tombol
     melewati header, sehingga saat sticky menempel viewport
     badge + sudut tombol terpotong (badge y -4..-7 terukur).
     Kini badge di dalam tombol pojok kanan atas dengan cincin
     latar tombol, ikon digeser kiri-bawah agar tidak tertutup,
     margin negatif dihapus; target tetap 44px dan badge dua
     digit tetap utuh di dalam tombol semua tema/perangkat. */
  +'header.site .cms-header-cart{overflow:visible !important}'
  +'header.site .cms-header-cart .cms-cart-ico{transform:translate(-3px,3px) !important}'
  +'header.site .cms-header-cart-count{top:2px !important;right:2px !important;min-width:19px !important;height:19px !important;line-height:19px !important;padding:0 4px !important;box-shadow:none;z-index:2 !important}'
  +'header.site.cms-header-compact .cms-header-cart{margin-top:0 !important;margin-bottom:0 !important}'
  /* fix162 baris judul + tombol tutup panel keranjang sticky:
     tetap terlihat dekat isi saat panel digulir jauh ke checkout,
     latar panel solid satu tone tema, target 44px, fokus jelas,
     tanpa pil oval mengelilingi tulisan. */
  +'#cmsCartPanel .cms-cart-head{position:sticky !important;top:calc(var(--cms-header-h,64px) + 8px) !important;z-index:6 !important;background:var(--cms-panel-bg,#fff) !important}'
  +'#cmsCartPanel .cms-cart-close{background:var(--cms-panel-tint,#eef3f8) !important;color:var(--cms-panel-accent,#0b1e3f) !important;border:1.5px solid var(--cms-panel-border,#cfd9ea) !important;border-radius:12px !important;min-height:44px !important}'
  +'#cmsCartPanel .cms-cart-close:hover{text-decoration:underline !important;text-underline-offset:3px}'
  +'#cmsCartPanel .cms-cart-close:focus-visible{outline:3px solid var(--cms-panel-accent,#0b1e3f) !important;outline-offset:2px}'
  +'@media(max-width:560px){#cmsCartPanel .cms-cart-head h2{font-size:21px !important}#cmsCartPanel .cms-cart-close{min-width:88px !important;padding:10px 12px !important}}'
  /* fix168 panel Harga & Pemesanan sticky tidak terpotong:
     isi panel detail bisa 1.100-1.800px (pilihan gaya, jumlah,
     info pembayaran/ongkir/garansi) sehingga tombol WA +
     Keranjang di bawahnya lewat viewport saat panel menempel.
     Desktop panel dibatasi tinggi viewport di bawah header;
     isi selain tombol digulir di dalam panel (.cms-aside-scroll)
     dan baris tombol tetap utuh di dasar panel. Mobile/tablet
     panel statis seperti semula, tombol ikut alur halaman. */
  +'.cms-aside-scroll{display:block;min-width:0}'
  +'.cms-aside-scroll:focus-visible{outline:3px solid var(--cms-panel-accent,#0b1e3f);outline-offset:2px;border-radius:12px}'
  +'@media(min-width:1025px){.cms-product-aside{top:calc(var(--cms-header-h,64px) + 18px) !important;max-height:calc(100dvh - var(--cms-header-h,64px) - 48px) !important}'
  +'.cms-aside-price{display:flex !important;flex-direction:column !important;max-height:calc(100dvh - var(--cms-header-h,64px) - 48px) !important;overflow:hidden !important;box-sizing:border-box !important}'
  +'.cms-aside-scroll{flex:1 1 auto !important;min-height:0 !important;overflow-y:auto !important;overscroll-behavior:contain !important;scrollbar-width:thin !important;padding-right:4px !important}'
  +'.cms-aside-actions{flex:0 0 auto !important;margin-top:12px !important;padding-top:12px !important;border-top:1px solid var(--cms-panel-border,#e3e8f2) !important;background:#fbfcff !important}}'
  /* fix169 bar keranjang STICKY global tidak tertutup header:
     sebelumnya bar statis (position:relative) di pembungkus
     pendek dekat panel, sehingga saat digulir ia masuk ke
     bawah header sticky (tepi emas saja mengintip, teks tidak
     terbaca) lalu hilang sama sekali sesudah section-nya.
     Kini bar dipindah ke awal <main> (normalizeCartPlacement)
     dan sticky tepat 8px di bawah header compact terukur
     sepanjang main; teks + tombol utuh terbaca. Semua sticky
     lain (kepala panel, FAQ, aside harga) dan pendaratan
     jangkar dihitung di bawah header + bar agar tidak ada
     yang tertutup bar. Bar kosong tetap tersembunyi. */
  +'#cmsCartBar{position:sticky !important;top:calc(var(--cms-header-h,64px) + 8px) !important;z-index:65 !important;width:min(1100px,calc(100% - 40px)) !important;margin:12px auto !important}'
  +'main #cmsCartBar{width:min(1100px,calc(100% - 40px)) !important;margin:12px auto !important}'
  +'html{scroll-padding-top:calc(var(--cms-header-h,64px) + var(--cms-cartbar-h,0px) + 24px) !important}'
  +'#cmsCartPanel .cms-cart-head{top:calc(var(--cms-header-h,64px) + var(--cms-cartbar-h,0px) + 16px) !important}'
  +'.cms-faq-stickybar{top:calc(var(--cms-header-h,64px) + var(--cms-cartbar-h,0px) + 16px) !important}'
  +'@media(min-width:1025px){.cms-product-aside{top:calc(var(--cms-header-h,64px) + var(--cms-cartbar-h,0px) + 18px) !important;max-height:calc(100dvh - var(--cms-header-h,64px) - var(--cms-cartbar-h,0px) - 48px) !important}'
  +'.cms-aside-price{max-height:calc(100dvh - var(--cms-header-h,64px) - var(--cms-cartbar-h,0px) - 48px) !important}}'
  /* fix170 tombol Checkout WhatsApp terlihat saat panel pertama
     terbuka: panel bisa 1.200-2.100px (isi, pengiriman,
     ringkasan, nama, catatan, info) sehingga checkout di dasar
     panel jauh di bawah lipatan. Baris aksi (.cms-cart-actions)
     sticky di dasar viewport selama panel terlihat
     (IntersectionObserver .cms-cart-actions-dock), di atas menu
     bawah mobile + safe-area, latar panel solid satu tone,
     checkout + Kosongkan satu baris target >=52px. Panel tidak
     terlihat: dock lepas, tidak melayang menimpa konten lain. */
  +'#cmsCartPanel .cms-cart-actions{display:flex !important;gap:12px !important;flex-wrap:nowrap !important;align-items:stretch !important;box-sizing:border-box !important}'
  +'#cmsCartPanel.cms-cart-actions-dock .cms-cart-actions{position:sticky !important;bottom:calc(12px + env(safe-area-inset-bottom)) !important;z-index:6 !important;background:var(--cms-panel-bg,#fff) !important;padding:12px 0 4px !important;margin-top:4px !important;border-top:1px solid var(--cms-panel-border,#e3e8f2) !important;box-shadow:none}'
  +'#cmsCartPanel #cmsCartCheckout{flex:1 1 auto !important;min-width:0 !important;min-height:52px !important;box-sizing:border-box !important}'
  +'#cmsCartPanel #cmsCartClear{flex:0 0 auto !important;min-height:52px !important;box-sizing:border-box !important}'
  +'@media(max-width:820px){body:has(nav.bnav) #cmsCartPanel.cms-cart-actions-dock .cms-cart-actions{bottom:calc(84px + env(safe-area-inset-bottom)) !important}#cmsCartPanel .cms-cart-actions{gap:8px !important}#cmsCartPanel #cmsCartCheckout{padding:12px 14px !important}#cmsCartPanel #cmsCartClear{padding:12px 14px !important}}'
  /* fix171 bar keranjang sticky tidak menutupi ongkir/wilayah
     panel: tumpukan header + bar (50px) + kepala panel sticky
     memakan ~180px atas viewport sehingga baris Ongkir dan
     kotak Wilayah tertutup saat panel digulir. Saat panel
     terlihat (body.cms-cart-panel-visible) bar minggir naik
     (opacity/visibility/pointer-events + translateY, ruang
     alurnya tetap jadi tidak ada lompatan layout) dan
     --cms-cartbar-h dihitung 0 agar kepala panel naik tepat
     di bawah header; ongkir/wilayah terbaca utuh. Panel
     ditutup/dilewati: bar kembali sticky terbaca (fix169).
     Kepala panel (judul + x Tutup) dan dock checkout tetap. */
  +'#cmsCartBar{transition:opacity .25s ease,transform .25s ease,visibility .25s !important}'
  +'body.cms-cart-panel-visible #cmsCartBar{opacity:0 !important;visibility:hidden !important;pointer-events:none !important;transform:translateY(calc(-100% - 16px)) !important}'
  +'#cmsCartPanel .cms-cart-head{transition:top .25s ease !important}'
  +'body.cms-cart-panel-visible #cmsCartPanel .cms-cart-head{top:calc(var(--cms-header-h,64px) + 8px) !important;padding:6px 0 8px !important}'
  +'@media(prefers-reduced-motion:reduce){#cmsCartBar,#cmsCartPanel .cms-cart-head{transition:none !important}}'


  /* fix208 tulisan jelas semua bagian/mode, layout patokan tetap:
     Garasi kartu gelap tulisan terang, Rasa tombol cokelat tulisan
     krem, Gaya tag di kartu gelap emas terang tulisan gelap. */
  +'.cms-skip-link,.cms-testi-all{background:#7a4d00 !important;color:#fff8e1 !important}'
  +(_niche==='bengkel'?'.cms-home-galeri-desc,.cms-testi-meta,.cms-meta-role,.cms-meta-sep,.cms-meta-date{color:#ffd9bd !important}section#testimoni .testi p,.cms-testi-item p{color:#fff4e8 !important}section#testimoni .testi .stars{color:#ffb37a !important}#cmsHomeFaqCount{color:#26201b !important}':'')
  +(_niche==='barbershop'?'.paket .tag,.band .tag{background:#e3c878 !important;color:#3a2c00 !important}.gal{color:#fff7e0 !important}':'')
  doc.head.appendChild(ps)}
 try{wireHomeGallery(doc)}catch(e){}
 /* Ticker/strip istilah bukan teks palsu: tiap istilah tautan
    saring katalog yang benar-benar berfungsi. */
 const _stripSeen=new Set();
 doc.querySelectorAll('.strip').forEach(strip=>{
  if(strip.dataset.cmsTicker)return;strip.dataset.cmsTicker='1';
  /* fix181: istilah berulang dalam strip dan strip identik kedua
     dibuang; yang tampil satu rangkaian saja. */
  const terms=[...new Set(strip.textContent.split(/[·|…]/)
   .map(x=>x.trim()).filter(Boolean))];
  const _stripKey=terms.join('|').toLowerCase();
  if(_stripSeen.has(_stripKey)){strip.remove();return}
  _stripSeen.add(_stripKey);
  if(terms.length<2){
   if(terms.length===1){strip.textContent='';
    const a=doc.createElement('a');a.className='cms-ticker-link';
    a.href=CMS_BASE+'katalog?q='+encodeURIComponent(terms[0].toLowerCase());
    a.textContent=terms[0];a.title='Klik untuk lihat '+terms[0]+' di katalog';
    a.setAttribute('aria-label','Lihat '+terms[0]+' di katalog');
    a.setAttribute('style','color:inherit;text-decoration:none;font-weight:900');
    strip.appendChild(a)}
   return}
  strip.textContent='';
  /* fix65 marquee tidak dobel pembaca layar: tanpa aria-label
     strip; hanya tautan grup pertama yang dibaca, salinan
     pengulangan aria-hidden + inert + tabindex -1. */
  strip.removeAttribute('aria-label');
  const track=doc.createElement('div');track.className='cms-ticker-track';
  [0,1].forEach(copy=>{
   const group=doc.createElement('div');group.className='cms-ticker-group';
   if(copy){group.setAttribute('aria-hidden','true');try{group.inert=true}catch(e){}}
   terms.forEach((term,i)=>{
    const dot=doc.createElement('span');dot.className='cms-ticker-sep';dot.textContent='\u00B7';dot.setAttribute('aria-hidden','true');group.appendChild(dot)
    const a=doc.createElement('a');a.className='cms-ticker-link';
    a.href=CMS_BASE+'katalog?q='+encodeURIComponent(term.toLowerCase());
    a.textContent=term;a.title='Klik untuk lihat '+term+' di katalog';a.setAttribute('aria-label','Lihat '+term+' di katalog');
    if(copy){a.tabIndex=-1;a.setAttribute('aria-hidden','true')}
    a.setAttribute('style','color:inherit;text-decoration:none;font-weight:900');
    group.appendChild(a)});
   track.appendChild(group)});
  strip.appendChild(track);
  /* fix114 koreksi Mas Aan: tombol/tulisan Jeda DIHILANGKAN,
     tidak ada tulisan fitur di luar template. Strip tetap berhenti
     sendiri saat disentuh/hover/fokus dan statis pada
     prefers-reduced-motion, tanpa kontrol bertulisan. */
  const _rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  strip.classList.toggle('cms-ticker-manual-paused',!!_rm);
  strip.querySelectorAll('.cms-ticker-pause-btn').forEach(b=>b.remove());
  if(!strip.dataset.cmsTickerPause){strip.dataset.cmsTickerPause='1';
   const _pause=on=>strip.classList.toggle('cms-ticker-paused',on);
   strip.addEventListener('pointerdown',()=>_pause(true));
   ['pointerup','pointercancel','pointerleave'].forEach(ev=>strip.addEventListener(ev,()=>_pause(false)))}});
 /* Teaser galeri: tombol kontras, tengah, ruang rapi, warna
    menyambung niche (Kuliner coklat emas seperti tombol
    keranjang; lain tetap emas-zamrud band gelap). */
 doc.querySelectorAll('.cms-home-galeri-more').forEach(a=>{
  a.setAttribute('style','display:flex;align-items:center;justify-content:center;width:fit-content;max-width:100%;min-height:48px;margin:22px auto 6px;padding:12px 24px;border-radius:14px;font-weight:900;text-decoration:none;box-sizing:border-box;'
   +(_niche==='kuliner'?'border:1px solid #d99a00;background:#7a4d00;color:#fff8e1'
    :'border:0;background:#c9a24b;color:#082e23'))});
 /* Label menu mobile eksplisit: burger checkbox template tidak punya
    teks, pembaca layar harus tahu ini tombol buka/tutup menu. */
 doc.querySelectorAll('header nav').forEach(n=>{if(!n.getAttribute('aria-label'))n.setAttribute('aria-label','Menu utama')});
 doc.querySelectorAll('nav.bnav').forEach(n=>n.setAttribute('aria-label','Menu bawah'));
 ensureHeaderCart(doc,_db);
 doc.querySelectorAll('.burger,label[for="navtoggle"]').forEach(l=>{
  l.setAttribute('role','button');l.setAttribute('tabindex','0');
  /* fix76 menu mobile aria-expanded + aria-controls ke nav utama. */
  const _navEl=doc.querySelector('header nav.links,header nav');
  if(_navEl){if(!_navEl.id)_navEl.id='cmsMainNav';l.setAttribute('aria-controls',_navEl.id)}
  const cb=doc.getElementById(l.getAttribute('for')||'navtoggle');
  const sync=()=>{const open=!!(cb&&cb.checked);
   l.setAttribute('aria-label',open?'Tutup menu':'Buka menu');
   l.setAttribute('aria-expanded',open?'true':'false');
   if(cb){cb.setAttribute('aria-label',open?'Tutup menu':'Buka menu');
    cb.setAttribute('aria-expanded',open?'true':'false')}};
  sync();
  if(cb&&!cb.dataset.cmsMenuLabel){cb.dataset.cmsMenuLabel='1';cb.addEventListener('change',sync)}
  if(!l.dataset.cmsMenuKey){l.dataset.cmsMenuKey='1';
   l.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();if(cb){cb.checked=!cb.checked;cb.dispatchEvent(new Event('change',{bubbles:true}))}}})}});
 const ANDA=[['favoritmu','favorit Anda'],['langgananmu','langganan Anda'],['wajahmu','wajah Anda'],
  ['pilihanmu','pilihan Anda'],['rambutmu','rambut Anda'],['pesananmu','pesanan Anda'],
  ['keranjangmu','keranjang Anda'],['alamatmu','alamat Anda'],['namamu','nama Anda'],
  ['emailmu','email Anda'],['kebutuhanmu','kebutuhan Anda'],['gayamu','gaya Anda'],
  ['membuatmu','membuat Anda'],['untukmu','untuk Anda'],['kamu datang','Anda datang'],
  ['saat kamu','saat Anda'],['Chat WhatsApp kami','Chat via WhatsApp dengan kami'],
  ['Chat WhatsApp 0','Chat via WhatsApp: 0'],['Chat WhatsApp,','Chat via WhatsApp,'],
  ['lewat WhatsApp 0','lewat WhatsApp: 0'],['WhatsApp 0895','WhatsApp: 0895'],
  ['· WA ','· WhatsApp: '],['WA <b>','WhatsApp: <b>']];
 const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);let n;
 while((n=walker.nextNode())){
  const tag=n.parentElement&&n.parentElement.tagName;
  if(!tag||['SCRIPT','STYLE','TEXTAREA','OPTION'].includes(tag))continue;
  let v=n.nodeValue;
  if(/^\s*Chat WhatsApp\s*$/.test(v))v=v.replace('Chat WhatsApp','Chat via WhatsApp');
  ANDA.forEach(([a,b])=>{v=v.split(a).join(b)});
  v=v.replace(/([A-Za-z])\s+:/g,'$1:').replace(/([A-Za-z]):(?=[A-Za-z0-9])/g,'$1: ')
     .replace(/([A-Za-z0-9])\s*—\s*(?=[A-Za-z0-9])/g,'$1 — ')
     .replace(/([A-Za-z0-9])·([A-Za-z0-9])/g,'$1 · $2')
     .replace(/\s{2,}/g,' ');
  if(v!==n.nodeValue)n.nodeValue=v;
 }
 /* Ikon WhatsApp dikenali di tombol WA (currentColor ikut tone). */
 doc.querySelectorAll('a.cms-catalog-order,[data-cms-plugin="form-whatsapp"],.wa-float,.cms-testi-send,.cms-catalog-empty-wa,.cms-aside-wa,.cms-product-wa,a.btn[href*="wa.me"],#cmsCartCheckout').forEach(a=>{
  if(a.querySelector('.cms-wa-icon'))return;
  const ic=doc.createElement('span');ic.className='cms-wa-icon';ic.setAttribute('aria-hidden','true');
  ic.innerHTML='<svg fill="currentColor" viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm0 16.3c-1.5 0-3-.4-4.2-1.2l-.3-.2-2.7.7.7-2.6-.2-.3A7.3 7.3 0 1 1 12 19.3zm4-5.4c-.2-.1-1.3-.7-1.5-.7-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6 6 0 0 1-1.8-1.1 6.7 6.7 0 0 1-1.2-1.5c-.1-.2 0-.4.1-.5l.4-.4c.1-.2.1-.4 0-.5l-.7-1.6c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.9.9-1.1 2.2-.2 3.9a12.6 12.6 0 0 0 4.6 4c1.7.8 2.4.9 3.2.7.5-.1 1.3-.5 1.5-1 .2-.5.2-.9.1-1-.1-.1-.2-.1-.4-.2z"/></svg>';
  a.insertBefore(ic,a.firstChild)});
 /* Avatar testimoni beranda: inisial lingkaran warna sistem template,
    seragam semua kartu (unggulan tetap dibedakan badge/border wajar). */
 /* Testimoni beranda = halaman /testimoni: ringkasan rata-rata,
    chip kategori, meta peran\u00b7kategori, avatar 48px, who di bawah,
    kartu sama rata. Data sama dari testiItems (demo/pemilik). */
 const _testiSec=doc.querySelector('section#testimoni');
 if(_testiSec){
  const _items=(typeof testiItems==='function')?testiItems(_db):[];
  const _grid=_testiSec.querySelector('.grid3,.grid,.cards');
  if(_items.length&&_grid&&!_testiSec.querySelector('.cms-testi-summary-home')){
   const _avg=_items.reduce((a,x)=>a+x.rating,0)/_items.length;
   const sum=doc.createElement('div');sum.className='cms-testi-summary cms-testi-summary-home';
   const big=doc.createElement('div');big.className='cms-testi-avg';big.id='cmsTestiAvg';
   big.textContent=penilaianFmt(_avg);
   big.setAttribute('style','font-size:44px;font-weight:900;color:var(--cms-panel-accent,#0b1e3f);line-height:1');sum.appendChild(big);
   const tx=doc.createElement('div');
   const stEl=doc.createElement('div');stEl.className='cms-testi-stars';stEl.id='cmsTestiSummaryStars';
   stEl.textContent='★★★★★'.slice(0,Math.round(_avg))+'☆☆☆☆☆'.slice(0,5-Math.round(_avg));
   stEl.setAttribute('aria-label','Penilaian pelanggan rata-rata '+penilaianFmt(_avg));
   stEl.setAttribute('style','color:#8a5a00;font-size:22px;letter-spacing:2px');tx.appendChild(stEl);
   const cp=doc.createElement('p');cp.textContent='Penilaian pelanggan dari '+_items.length+' testimoni pelanggan';
   cp.setAttribute('style','color:#4d5f7d;margin:2px 0 0');tx.appendChild(cp);
   sum.appendChild(tx);_grid.parentNode.insertBefore(sum,_grid)}
  /* Rating hero (mis. 4.9/5) sinkron ringkasan testimoni nyata.
     fix92 HANYA statistik hero yang diganti rata-rata global:
     walker lama mengganti semua angka x,x/5 di beranda sehingga
     rating per item di kartu beranda ikut jadi rata-rata situs
     (4,7/5 dari 1 testimoni) dan beda dari katalog/detail (5,0/5).
     Baris rating per item tidak pernah disentuh sinkron hero. */
  if(_items.length){const _avgH=_items.reduce((a,x)=>a+x.rating,0)/_items.length;
   const _avgTxt=_avgH.toFixed(1).replace('.',',')+'/5';
   const _hw=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);let _hn;
   while((_hn=_hw.nextNode())){
    const _pe=_hn.parentElement;if(!_pe)continue;
    if(_pe.closest('section#testimoni,script,style,[data-rating-text],.cms-home-rating,.cms-catalog-rating,.cms-product-rating,.cms-related-rating,.cms-review-summary,.cms-footer-rating'))continue;
    if(_pe.closest('.hero,.stats')&&/\b\d[.,]\d\/5\b/.test(_hn.nodeValue))
     _hn.nodeValue=_hn.nodeValue.replace(/\b\d[.,]\d\/5\b/g,_avgTxt);
    if(/RATING PELANGGAN/.test(_hn.nodeValue))
     _hn.nodeValue=_hn.nodeValue.replace(/RATING PELANGGAN/g,'PENILAIAN PELANGGAN')}}
  _testiSec.querySelectorAll('.testi').forEach((card,idx)=>{
   card.classList.add('cms-testi-item');
   const b=card.querySelector('b');if(!b)return;
   let name=b.textContent.replace(/📌\s*Unggulan/g,'').trim();
   const item=_items.find(x=>x.name===name)||_items[idx]||{};
   /* Data pemilik (nama beda dari kartu template): kartu beranda
      disinkronkan penuh ke item yang sama dengan daftar/detail —
      nama, isi, bintang, tanggal tidak campur aduk. */
   /* fix132 cuplikan testimoni beranda utuh: teks kartu template
      yang lebih pendek selalu diganti isi testimoni penuh dari
      data yang sama dengan /testimoni, bukan terpotong di tengah. */
   {const _bp=card.querySelector(':scope > p');
    if(_bp&&item.text)_bp.textContent='\u201C'+item.text+'\u201D'}
   if(item.name&&item.name!==name){
    name=item.name;
    const _bst=card.querySelector('.stars,.cms-testi-stars');
    if(_bst&&item.rating)_bst.textContent='★★★★★'.slice(0,item.rating)+'☆☆☆☆☆'.slice(0,5-item.rating)}
   const cat=item.cat||'Testimoni Pelanggan';
   const metaTxt=[item.role||'',(typeof testiDateLabel==='function'?testiDateLabel(_db,item.date):'')]
    .filter(Boolean).join(' · ');
   if(idx===0||item.pin)card.classList.add('cms-testi-pin','cms-testi-item-pin');
   /* Chip layanan: perbarui bila sudah ada (data lama generik). */
   const stars=card.querySelector('.stars,.cms-testi-stars');
   let chip=card.querySelector('.cms-testi-chip');
   if(!chip&&stars){chip=doc.createElement('span');chip.className='cms-testi-chip';
    stars.parentNode.insertBefore(chip,stars.nextSibling)}
   if(chip)chip.textContent=cat;
   /* Nama + pin pill satu baris flex gap, tidak menempel. */
   let nameRow=b.closest('.cms-testi-name-row');
   if(!nameRow){nameRow=doc.createElement('div');nameRow.className='cms-testi-name-row';
    nameRow.setAttribute('style','display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px');
    b.parentNode.insertBefore(nameRow,b);nameRow.appendChild(b)}
   b.textContent=name;
   let pb=card.querySelector('.cms-pin-badge');
   if((idx===0||item.pin)&&!pb){pb=doc.createElement('span');
    pb.className='cms-pin-badge';pb.textContent='Unggulan'}
   if(pb){nameRow.appendChild(doc.createTextNode(' '));nameRow.appendChild(pb)}
   const who0=card.querySelector('.cms-testi-who');
   if(who0){
    const av0=who0.querySelector('.cms-testi-avatar,.cms-testi-initial');
    if(av0&&!who0.querySelector('img'))av0.textContent=testiInitials(name);
    let meta0=who0.querySelector('.cms-testi-meta');
    if(!meta0){meta0=doc.createElement('p');meta0.className='cms-testi-meta';
     (nameRow.parentNode||who0).appendChild(meta0)}
    meta0.textContent='';
    if(item.role){const _rs=doc.createElement('span');_rs.className='cms-meta-role';_rs.textContent=item.role;meta0.appendChild(_rs)}
    if(item.date){if(meta0.childNodes.length){const _sp=doc.createElement('span');_sp.className='cms-meta-sep';_sp.textContent=' · ';meta0.appendChild(_sp)}
     const _tm0=doc.createElement('time');_tm0.className='cms-meta-date cms-testi-date';_tm0.dateTime=item.date;
     _tm0.textContent=testiDateLabel(_db,item.date);meta0.appendChild(_tm0)}
    if(item.slug&&!card.querySelector('.cms-testi-detail-link')){
     const _dl=doc.createElement('a');_dl.className='cms-testi-detail-link';
     _dl.href=CMS_BASE+'testimoni/'+item.slug;
     _dl.textContent='Baca testimoni '+name+' \u2192';
     _dl.setAttribute('aria-label','Baca testimoni lengkap '+name);
     _dl.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;margin-top:12px;font-weight:900;text-decoration:underline;text-underline-offset:3px;color:inherit');
     card.appendChild(_dl)}
    return}
   const small=card.querySelector('small');
   const who=doc.createElement('div');who.className='cms-testi-who';
   const av=doc.createElement('span');av.className='cms-testi-avatar cms-testi-initial';av.setAttribute('aria-hidden','true');
   av.textContent=testiInitials(name);
   av.setAttribute('style','flex:0 0 48px;width:48px;height:48px;border-radius:50%;background:var(--cms-wa-bg);color:var(--cms-wa-fg);display:grid;place-items:center;font-weight:900;font-size:17px');
   who.appendChild(av);
   const tx=doc.createElement('div');
   nameRow.parentNode.insertBefore(who,nameRow);tx.appendChild(nameRow);
   const meta=doc.createElement('p');meta.className='cms-testi-meta';
   meta.textContent='';
   if(item.role){const _rs2=doc.createElement('span');_rs2.className='cms-meta-role';_rs2.textContent=item.role;meta.appendChild(_rs2)}
   if(item.date){if(meta.childNodes.length){const _sp2=doc.createElement('span');_sp2.className='cms-meta-sep';_sp2.textContent=' · ';meta.appendChild(_sp2)}
    const _tm2=doc.createElement('time');_tm2.className='cms-meta-date cms-testi-date';_tm2.dateTime=item.date;
    _tm2.textContent=testiDateLabel(_db,item.date);meta.appendChild(_tm2)}
   tx.appendChild(meta);who.appendChild(tx);
   if(small)small.remove();
   card.querySelectorAll('br').forEach(br=>br.remove());
   if(item.slug&&!card.querySelector('.cms-testi-detail-link')){
    const _dl=doc.createElement('a');_dl.className='cms-testi-detail-link';
    _dl.href=CMS_BASE+'testimoni/'+item.slug;
    _dl.textContent='Baca testimoni '+name+' \u2192';
    _dl.setAttribute('aria-label','Baca testimoni lengkap '+name);
    _dl.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;margin-top:12px;font-weight:900;text-decoration:underline;text-underline-offset:3px;color:inherit');
    card.appendChild(_dl)}});
 }
 /* fix185+186 tombol Buka di Google Maps SATU sumber nama usaha + alamat utuh:
    query memakai bizAddressText (Pengaturan Bisnis pemilik menang
    termasuk kode pos; belum diisi memakai alamat demo niche),
    sama persis tautan alamat footer — bukan hanya nama kota dari
    href statis template. Tombol agenda "Buka Maps" lokasi acara
    tidak disentuh. */
 {const _mapsHref=mapsHref(_db);
  if(_mapsHref)doc.querySelectorAll('a[href*="google.com/maps"]').forEach(a=>{
   if(/buka di google maps/i.test((a.textContent||'').trim()))a.href=_mapsHref})}
 /* Panah aksi utama konsisten: maju panah di akhir. */
 doc.querySelectorAll('a').forEach(a=>{const tx=(a.textContent||'').trim();
  if(['Lihat Gaya','Lihat Menu','Lihat Layanan','Lihat Semua Produk','Semua Artikel','Buka di Google Maps'].includes(tx))
   a.textContent=tx+' \u2192'});
 /* Breadcrumb satu pemisah › di semua halaman. */
 doc.querySelectorAll('nav[aria-label="Breadcrumb"]').forEach(bc=>{
  bc.childNodes.forEach(c=>{if(c.nodeType===3)c.nodeValue=c.nodeValue.replace(/\s*\/\s*/g,' › ')})});
 /* Footer WhatsApp: nomor dengan spasi titik dua yang benar. */
 doc.querySelectorAll('footer a[href*="wa.me/"]').forEach(a=>{
  const tx=(a.textContent||'').trim();
  const m=tx.match(/^WhatsApp\s*:?\s*([0-9][0-9\- ]*)$/);
  if(m)a.textContent='WhatsApp: '+m[1].trim()});
}
function polishAttrs(doc){
 doc.querySelectorAll('[aria-label],[title],[alt]').forEach(el=>{
  ['aria-label','title','alt'].forEach(attr=>{
   const v=el.getAttribute(attr);if(!v)return;
   const nv=v.replace(/([A-Za-z])\s*:\s*(?=[A-Za-z0-9])/g,'$1: ')
    .replace(/([A-Za-z0-9])\s*—\s*(?=[A-Za-z0-9])/g,'$1 — ')
    .replace(/\s{2,}/g,' ').trim();
   if(nv!==v)el.setAttribute(attr,nv)})});
}
/* Bar + panel keranjang konsisten di SEMUA halaman publik (bukan
   hanya katalog/detail/beranda): bar sticky ringkas dekat header,
   panel Keranjang Anda sebelum footer. Klik Lihat Keranjang membuka
   panel yang sama dan menyorotnya. */
/* Satu region keranjang saja: duplikat panel/bar (mis. sisa render
   lama) dibuang, panel ber-#cmsCartLines dipertahankan agar bar dan
   panel tidak bertolak belakang / satu kosong rusak. */
function dedupeCart(doc){
 const bars=[...doc.querySelectorAll('#cmsCartBar')];
 bars.slice(1).forEach(e=>e.remove());
 const panels=[...doc.querySelectorAll('#cmsCartPanel')];
 if(panels.length>1){
  const keep=panels.find(e=>e.querySelector('#cmsCartLines'))||panels[0];
  panels.forEach(e=>{if(e!==keep){const w=e.closest('.cms-global-cart,.cms-home-cart');e.remove();
   if(w&&!w.children.length)w.remove()}})}
 const panel=doc.querySelector('#cmsCartPanel');
 /* fix164 tombol tutup tidak dobel: sisa render lama yang
    menggandakan × Tutup di panel dibuang, satu dipertahankan. */
 if(panel)[...panel.querySelectorAll('[data-cart-close]')].slice(1)
  .forEach(e=>e.remove());
 if(panel&&!panel.querySelector('#cmsCartLines')){
  const lines=doc.createElement('div');lines.id='cmsCartLines';
  const h=panel.querySelector('h2');
  if(h&&h.nextSibling)panel.insertBefore(lines,h.nextSibling);else panel.appendChild(lines)}
}
/* fix170 dock checkout hanya selama panel terlihat: observer
   menambah .cms-cart-actions-dock saat panel masuk viewport,
   melepasnya saat panel jauh di atas/bawah viewport agar baris
   checkout tidak melayang menimpa hero/katalog lain. */
function ensureCartActionsDock(doc){
 const panel=doc.querySelector('#cmsCartPanel');
 const co=panel?panel.querySelector('#cmsCartCheckout'):null;
 if(co&&co.parentElement)co.parentElement.classList.add('cms-cart-actions');
 if(!panel||doc!==document||panel.dataset.fix170Dock)return;
 panel.dataset.fix170Dock='1';
 if(!('IntersectionObserver' in window)){panel.classList.add('cms-cart-actions-dock');return}
 const io=new IntersectionObserver(es=>{
  es.forEach(e=>panel.classList.toggle('cms-cart-actions-dock',
   !!e.isIntersecting&&!panel.hidden))},
  {root:null,rootMargin:'0px 0px -35% 0px',threshold:0});
 io.observe(panel)}
function normalizeCartPlacement(doc){
 dedupeCart(doc);ensureCartActionsDock(doc);
 const bar=doc.querySelector('#cmsCartBar'),panel=doc.querySelector('#cmsCartPanel');
 if(!bar&&!panel)return;
 let wrap=doc.querySelector('.cms-global-cart,.cms-home-cart');
 if(!wrap){wrap=doc.createElement('div');wrap.className='cms-global-cart'}
 wrap.className='cms-global-cart';
 wrap.setAttribute('style','max-width:1140px;margin:0 auto;padding:8px 20px 28px;box-sizing:border-box;width:100%');
 if(bar)wrap.appendChild(bar);
 if(panel)wrap.appendChild(panel);
 const main=doc.querySelector('main'),footer=doc.querySelector('footer');
 /* Panel dekat aksi (fix34): detail sesudah kartu produk sebelum
    terkait, katalog sesudah chip filter sebelum grid, beranda
    sesudah section produk, halaman lain sesudah main. Panel
    tertutup awal agar tidak mendorong konten; Lihat Keranjang
    membukanya di tempat yang sama. */
 if(panel&&!panel.dataset.cmsOpenInit){panel.dataset.cmsOpenInit='1';panel.hidden=true}
 doc.querySelectorAll('[data-cart-open]').forEach(_btn=>{
  _btn.setAttribute('aria-expanded',panel&&!panel.hidden?'true':'false');
  _btn.setAttribute('aria-controls','cmsCartPanel')});
 ensureHeaderCart(doc,readDb()||{});
 if(doc===document&&typeof syncCartToggles==='function')syncCartToggles();
 const _related=doc.querySelector('.cms-related-section');
 const _chips=doc.querySelector('.cms-catalog-chips');
 const _produk=doc.querySelector('section#produk');
 if(_related&&_related.parentNode)_related.parentNode.insertBefore(wrap,_related);
 else if(_chips&&_chips.parentNode)_chips.parentNode.insertBefore(wrap,_chips); /* fix45: bar keranjang sebelum chip, terlihat lebih awal */
 else if(_produk&&_produk.parentNode)_produk.parentNode.insertBefore(wrap,_produk.nextSibling);
 else if(main&&main.parentNode)main.parentNode.insertBefore(wrap,main.nextSibling);
 else if(footer&&footer.parentNode)footer.parentNode.insertBefore(wrap,footer);
 else doc.body.appendChild(wrap);
 /* fix169 bar keranjang sesudah header (induk body): sticky
    sepanjang halaman termasuk panel/checkout di bawah main,
    tepat di bawah header; panel tetap dekat konten. */
 if(bar){const _hd=doc.querySelector('header.site,header');
  if(_hd&&_hd.parentNode)_hd.parentNode.insertBefore(bar,_hd.nextSibling);
  else if(main)main.insertBefore(bar,main.firstChild);
  else doc.body.insertBefore(bar,doc.body.firstChild)}
}
function ensureGlobalCart(doc,db){
 if(isBawaanHome())return;
 dedupeCart(doc);
 const items=catalogItems(db||{});
 if(!items.some(x=>x.stock!=='Habis'))return;
 const st=(db&&db.settings)||{};
 let wa=String(st.wa||'').replace(/[^0-9]/g,'');
 if(wa.length<9||wa.length>15){const m=doc.body.innerHTML.match(/wa\.me\/(\d{9,15})/);wa=m?m[1]:''}
 if(!wa)return;
 if(!doc.querySelector('#cmsCartBar')){
  const wrap=doc.createElement('div');wrap.className='cms-global-cart';
  wrap.appendChild(buildCartBar(doc));doc.body.appendChild(wrap)}
 if(!doc.querySelector('#cmsCartPanel')){
  const wrap=doc.querySelector('.cms-global-cart')||doc.body;
  wrap.appendChild(buildCartPanel(doc,db||{}))}
 normalizeCartPlacement(doc);
}

/* fix201 Visual Editor: terapkan urutan/sembunyi/aksen/tombol/foto
   section dari theme.visual. Hanya beranda; Header/Footer terkunci.
   Nilai divalidasi ulang di sini (data tamper tidak dieksekusi). */
function applyThemeVisual(doc,t,db){
 const v=(t&&t.visual&&typeof t.visual==='object'&&!Array.isArray(t.visual))?t.visual:null;
 const secs=[...doc.querySelectorAll('section')];
 const head=doc.querySelector('header'),foot=doc.querySelector('footer');
 if(head)head.setAttribute('data-cms-visual-index','0');
 if(foot)foot.setAttribute('data-cms-visual-index',String((t.sections||[]).length-1));
 secs.forEach((el,k)=>el.setAttribute('data-cms-visual-index',String(k+1)));
 if(!v)return;
 const mid=[];for(let j=1;j<(t.sections||[]).length-1;j++)mid.push(j);
 const order=(Array.isArray(v.order)?v.order:[]).filter(j=>mid.includes(j));
 mid.forEach(j=>{if(!order.includes(j))order.push(j)});
 const hidden=new Set((Array.isArray(v.hidden)?v.hidden:[]).filter(j=>mid.includes(j)));
 /* urutan: sisipkan berurutan sesudah section pertama yang ada */
 const els=order.map(j=>secs[j-1]).filter(Boolean);
 if(els.length&&secs.length){
  const anchor=secs[0];let ref=anchor;
  els.forEach(el=>{if(el!==ref){ref.parentNode.insertBefore(el,ref.nextSibling)}ref=el});
 }
 hidden.forEach(j=>{const el=secs[j-1];if(el){el.style.display='none';
  el.setAttribute('aria-hidden','true');el.setAttribute('data-cms-visual-hidden','1')}});
 /* foto section dari Media */
 if(v.images&&typeof v.images==='object'){
  Object.entries(v.images).slice(0,60).forEach(([k,mid2])=>{
   const j=Math.round(Number(k));if(!mid.includes(j)&&j!==0)return;
   const m=((db&&db.media)||[]).find(x=>x&&x.id===mid2);
   const src=m?String(m.url||m.src||''):'';
   if(!src||!(/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src)
     ||/^\/media\/[a-z0-9][a-z0-9._/-]*$/i.test(src)))return;
   const region=j===0?head:secs[j-1];if(!region)return;
   const img=region.querySelector('img');if(img){img.src=src;img.removeAttribute('srcset')}});
 }
 /* tombol utama per section: label + tautan aman */
 if(v.buttons&&typeof v.buttons==='object'){
  Object.entries(v.buttons).slice(0,60).forEach(([k,b])=>{
   const j=Math.round(Number(k));if(!(j>=0&&j<(t.sections||[]).length)||!b||typeof b!=='object')return;
   const region=j===0?head:(j===(t.sections||[]).length-1?foot:secs[j-1]);
   if(!region)return;
   const a=region.querySelector('a.btn:not(.ghost):not(.soft),a[href*="wa.me"],a.btn,.btn');
   if(!a)return;
   const label=String(b.label||'').replace(/<[^>]*>/g,'').trim().slice(0,80);
   if(label)a.textContent=label;
   const url=safeFrontUrl(b.url,false);
   if(url&&a.tagName==='A'){a.setAttribute('href',url);
    if(/^https?:\/\//i.test(url)){a.setAttribute('target','_blank');
     a.setAttribute('rel','noopener noreferrer')}}});
 }
 /* warna aksen: kicker/harga/tombol utama, desain lain utuh */
 const accent=/^#[0-9a-f]{6}$/i.test(String(v.accent||''))?String(v.accent).toLowerCase():'';
 if(accent){
  const st=doc.createElement('style');st.id='cms-visual-accent';
  st.textContent=':root{--cms-accent:'+accent+'}'
   +'section .kicker,section .price{color:'+accent+' !important}'
   +'section a.btn:not(.ghost):not(.soft),header a.btn:not(.ghost):not(.soft)'
   +'{background:'+accent+' !important;color:#fff !important}';
  (doc.head||doc.documentElement).appendChild(st);
 }
}
/* fix201 pratinjau Visual Editor: klik section memilih di dashboard,
   tautan tidak menavigasi keluar pratinjau. */
function bindVisualPreview(){
 if(!window.__cmsVisualPreview)return;
 const style=document.createElement('style');style.id='cms-visual-preview-style';
 style.textContent='[data-cms-visual-index]{cursor:pointer}'
  +'[data-cms-visual-index]:hover{outline:3px dashed #f2b705;outline-offset:-3px}'
  +'[data-cms-visual-hidden]{display:block !important;opacity:.35}';
 document.head.appendChild(style);
 document.addEventListener('click',e=>{
  const el=e.target.closest?e.target.closest('[data-cms-visual-index]'):null;
  if(!el)return;e.preventDefault();e.stopPropagation();
  try{parent.postMessage({type:'masaan-visual-select',
   index:Number(el.getAttribute('data-cms-visual-index'))},location.origin)}catch(err){}
 },true);
}

function applyToDoc(doc,t){
 const db=readDb(),st=(db&&db.settings)||{};
 upgradeOldPlaceholders(doc,t);
 /* 1) Custom per section — hanya section itu */
 (t.replacements||[]).forEach(r=>{
  if(!Array.isArray(r)||!r[0]||r[0]===r[1])return;
  if(typeof r[2]==='number')applyCustom(doc,t,r);
  else replaceAllText(doc.body,r[0],String(r[1]??'')); /* data lama tanpa penanda section */
 });
 /* gambar section dari Custom */
 (t.sections||[]).forEach((sec,j)=>{
  if(sec&&sec[4]&&/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(sec[4])){
   const img=regionFor(doc,t,j).querySelector('img');if(img)img.src=sec[4];
  }
 });
 /* 2) Identitas merek satu sumber (brandName): Custom Header menang
       di header, footer, judul tab, dan isi; tanpa Custom, nama situs
       Pengaturan yang tampil. Custom Footer eksplisit tetap dihormati
       di footer saja. */
 const siteName=brandName(db,t);
 const hasCustom=(sec,field)=>(t.replacements||[]).some(r=>Array.isArray(r)&&r[2]===sec&&r[3]===field);
 replaceAllText(doc.body,'Nama Situs Anda',siteName);
 ['Demo Kuliner','Demo Bengkel','Demo Barbershop','Demo Salon Kecantikan','Demo Salon'].forEach(brand=>{
  if(brand===siteName)return;
  const foot=doc.querySelector('footer');
  const footCustom=hasCustom((t.sections||[]).length-1,1);
  /* Footer Custom eksplisit: jangan sentuh teks footernya. */
  if(foot&&footCustom){const keep=foot.innerHTML;replaceAllText(doc.body,brand,siteName);foot.innerHTML=keep}
  else replaceAllText(doc.body,brand,siteName);
 });
 /* Atribut + tautan WA juga identitas: alt/aria/title dan teks
    Halo Demo X di href tidak boleh tertinggal. */
 doc.querySelectorAll('[alt],[title],[aria-label]').forEach(el=>{
  ['alt','title','aria-label'].forEach(at=>{const v=el.getAttribute(at);if(!v)return;
   let nv=v.split('Nama Situs Anda').join(siteName);
   ['Demo Kuliner','Demo Bengkel','Demo Barbershop','Demo Salon Kecantikan','Demo Salon'].forEach(b=>{nv=nv.split(b).join(siteName)});
   if(nv!==v)el.setAttribute(at,nv)})});
 doc.querySelectorAll('a[href*="wa.me/"]').forEach(a=>{
  try{const u=new URL(a.getAttribute('href'));const tx=u.searchParams.get('text')||'';
   let nt=tx;['Demo Kuliner','Demo Bengkel','Demo Barbershop','Nama Situs Anda'].forEach(b=>{nt=nt.split(b).join(siteName)});
   if(nt!==tx){u.searchParams.set('text',nt);a.setAttribute('href',u.toString())}}catch(e){}});
 {const ti=doc.querySelector('title');if(ti)ti.textContent=homeTitle(db,t)}
 saveThemeHint(t,db||{});
 /* Monogram header: logo unggahan pemilik menang; belum ada logo,
    inisial mengikuti brand Custom (bukan DK/DB demo yang tertinggal).
    Ukuran huruf menyesuaikan panjang inisial agar tetap proporsional. */
 doc.querySelectorAll('header .mark').forEach(mk=>{
  const _logo=(db&&st.logoId)?articleImage(db,st.logoId):null;
  if(_logo){mk.textContent='';const im=doc.createElement('img');
   im.src=_logo.src;im.alt=_logo.alt||siteName;
   im.setAttribute('style','width:100%;height:100%;object-fit:contain;display:block;border-radius:inherit');
   mk.appendChild(im);mk.style.overflow='hidden';mk.style.padding='0'}
  else{const mark=brandMark(db,t);mk.textContent=mark;
   mk.style.fontSize=mark.length>=3?'13px':mark.length===2?'16px':'18px';
   mk.style.letterSpacing=mark.length>=3?'.02em':'0';mk.style.whiteSpace='nowrap'}});
 /* Monogram footer sama dengan header: brand tidak tampil polos. */
 doc.querySelectorAll('footer .foot-grid > div:first-child > h2,footer .foot-grid > div:first-child > h4,footer h2.cms-footer-heading,footer h4').forEach((h4,i)=>{
  if(i>0||h4.querySelector('.cms-footer-mark'))return;
  const _logo=(db&&st.logoId)?articleImage(db,st.logoId):null;
  const mk=doc.createElement('span');mk.className='cms-footer-mark';mk.setAttribute('aria-hidden','true');
  const _niche=t&&t.niche;
  const _bg=_niche==='kuliner'?'#ffc400':_niche==='bengkel'?'#ff7a1a':'#c9a24b';
  const _fg=_niche==='bengkel'?'#201005':'#0c3b2e';
  mk.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;flex:0 0 auto;border-radius:12px;background:'+_bg+';color:'+_fg+';font-weight:800;font-size:'+(brandMark(db,t).length>=3?'13px':'16px')+';overflow:hidden;vertical-align:middle');
  if(_logo){const im=doc.createElement('img');im.src=_logo.src;im.alt='';im.setAttribute('style','width:100%;height:100%;object-fit:contain;display:block');mk.appendChild(im)}
  else mk.textContent=brandMark(db,t);
  /* Monogram + nama footer = tautan beranda, label aksesibilitas
     sama persis dengan logo header. */
  const brandLink=doc.createElement('a');brandLink.className='cms-footer-brand';
  brandLink.href=CMS_BASE;brandLink.setAttribute('aria-label',siteName+' — Beranda');
  brandLink.setAttribute('style','display:inline-flex;align-items:center;gap:11px;color:inherit;text-decoration:none;min-height:44px');
  brandLink.appendChild(mk);
  while(h4.firstChild)brandLink.appendChild(h4.firstChild);
  h4.appendChild(brandLink);
  h4.setAttribute('style',(h4.getAttribute('style')||'')+';display:flex;align-items:center');
 });
 doc.querySelectorAll('header a.brand,header a.logo').forEach(a=>{
  a.setAttribute('href',CMS_BASE);a.setAttribute('aria-label',siteName+' — Beranda')});
 /* Istilah CTA WA konsisten per konteks: pesan produk = Pesan via
    WhatsApp (bukan WA), booking layanan tetap Booking via WhatsApp. */
 /* Pola label WA seragam per konteks: Booking/Pesan/Pesan Paket/
    Chat/Checkout/Tanya via WhatsApp. Footer "WhatsApp 0895-…" dan
    tombol form "Kirim Pesan" disengaja tetap. */
 const WA_LABELS={'Pesan via WA':'Pesan via WhatsApp','Chat WA':'Chat via WhatsApp',
  'Chat WhatsApp':'Chat via WhatsApp','Pesan':'Pesan via WhatsApp','Pesan \u2192':'Pesan via WhatsApp',
  'Pesan Paket Ini':'Pesan Paket via WhatsApp','Booking Sekarang':'Booking via WhatsApp',
  'Ambil Promo':'Pesan Promo via WhatsApp','Ambil Slot Kosong':'Booking via WhatsApp',
  'Reservasi via WhatsApp':'Booking via WhatsApp'};
 doc.querySelectorAll('a[href*="wa.me/"]').forEach(a=>{
  const tx=(a.textContent||'').trim();
  if(WA_LABELS[tx])a.textContent=WA_LABELS[tx];});
 /* CTA testimoni DI DALAM section testimoni template (demo): lihat
    semua + kirim testimoni, bukan hanya di halaman /testimoni. */
 doc.querySelectorAll('section#testimoni').forEach(sec=>{
  if(sec.querySelector('.cms-testi-cta')||!(t&&t.demo))return;
  const cta=doc.createElement('div');cta.className='cms-testi-cta';
  cta.setAttribute('style','display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:28px');
  const all=doc.createElement('a');all.href=CMS_BASE+'testimoni';
  all.className='cms-testi-all';all.textContent='⭐ Lihat Semua Testimoni \u2192';
  all.setAttribute('style','padding:13px 22px;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font-weight:900;text-decoration:none;box-sizing:border-box');
  cta.appendChild(all);
  const _waT=String(st.wa||'').replace(/[^0-9]/g,'');
  if(_waT.length>=9&&_waT.length<=15){const send=doc.createElement('a');
   send.href='https://wa.me/'+_waT+'?text='+encodeURIComponent('Halo '+siteName+', saya mau mengirim testimoni.');
   send.target='_blank';send.rel='noopener noreferrer';send.textContent='Kirim Testimoni via WhatsApp';
   send.setAttribute('style','padding:13px 22px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:900;text-decoration:none;box-sizing:border-box');
   cta.appendChild(send)}
  (sec.querySelector('.wrap')||sec).appendChild(cta)});
 /* Sapaan pembuka Anda eksplisit di hero demo, wajar satu baris. */
 if(false&&t&&t.demo&&t.niche!=='bawaan'){ /* fix216 sapaan hero dihilangkan: mubazir */
  const h1=doc.querySelector('main h1,section h1,h1');
  if(h1&&!/Judul di sini/.test(h1.textContent)){
   const gr=doc.createElement('p');gr.className='cms-hero-greeting';
   gr.textContent={kuliner:'Selamat datang — senang Anda mampir, silakan pilih menu favorit Anda.',
    bengkel:'Selamat datang — mobil Anda kami rawat dengan harga jelas di awal.',
    barbershop:'Selamat datang — senang Anda mampir di barbershop kami.'}[t.niche]
    ||'Selamat datang — senang Anda mampir.';
   gr.setAttribute('style','font-weight:800;letter-spacing:.02em;margin:0 0 12px;opacity:.92');
   h1.parentNode.insertBefore(gr,h1)}}
 /* Strip hijau satu posisi disengaja: tepat di bawah header di
    beranda DAN halaman dalam (urutan DOM header -> strip -> isi).
    Tema lama yang strip-nya di bawah hero dipindah ke sini agar
    tidak bergeser posisi antarhalaman. */
 doc.querySelectorAll('.strip').forEach(strip=>{
  const header=doc.querySelector('header.site,header');
  if(header&&header.parentNode&&strip.previousElementSibling!==header)
   header.parentNode.insertBefore(strip,header.nextSibling);});
 syncBusinessHours(doc,db||{});
 syncCatalogPrices(doc,db||{},siteName);
 /* fix67 garansi dekat produk beranda: strip solid di section
    produk/menu/layanan utama, bukan hanya footer/katalog/detail. */
 if(false&&!(window.__cmsCatalog||window.__cmsProduct||window.__cmsArchive||window.__cmsTesti||window.__cmsGaleri||window.__cmsArticle||window.__cmsPrivasi)&&!doc.querySelector('.cms-home-warranty')){
  const _secId={kuliner:'menu',bengkel:'layanan',barbershop:'produk'}[t&&t.niche]||'produk';
  const _sec=doc.querySelector('section#'+_secId)||doc.querySelector('section#produk,section#menu,section#layanan,section#paket');
  if(_sec){const _hw=doc.createElement('p');_hw.className='cms-home-warranty';
   _hw.appendChild(doc.createTextNode('\uD83D\uDEE1\uFE0F '+warrantyFooterText(db)+' '));_hw.appendChild(warrantyLink(doc)); /* fix148 strip beranda ringkas */
   const _tone={kuliner:['#fff3c4','#5c4300','#d99a00'],bengkel:['#fff1e6','#7c2d12','#e85d04'],barbershop:['#e6f2ec','#082e23','#116149']}[t&&t.niche]||['#eef3ff','#0b1e3f','#0b1e3f'];
   _hw.setAttribute('style','margin:22px auto 0;max-width:860px;padding:13px 18px;border:2px solid '+_tone[2]+';border-radius:16px;background:'+_tone[0]+';color:'+_tone[1]+';font-size:14.5px;line-height:1.65;font-weight:800;text-align:center;box-sizing:border-box;overflow-wrap:anywhere');
   (_sec.querySelector('.wrap')||_sec).appendChild(_hw)}}
 /* Paket reservasi gratis bukan item keranjang: beri penjelasan jujur. */
 doc.querySelectorAll('h3').forEach(h=>{
  if(!/reservasi/i.test(h.textContent||''))return;
  const card=h.closest('div,article,li,section');
  if(!card||card.querySelector('.cms-reservasi-note'))return;
  const note=doc.createElement('p');note.className='cms-reservasi-note';
  note.textContent='Reservasi dikonfirmasi via WhatsApp — tidak masuk keranjang.';
  note.setAttribute('style','color:#4d5f7d;font-size:13.5px;line-height:1.55;margin:10px 0 0');
  card.appendChild(note)});
 polishPublic(doc);
 if(st.siteDesc){const md=doc.querySelector('meta[name="description"]');if(md)md.setAttribute('content',st.siteDesc)}
 const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
 if(lp!=='admin')doc.querySelectorAll('a[href="admin/"]').forEach(a=>{a.setAttribute('href',CMS_BASE+lp+'/');a.textContent=a.textContent.replace('/admin','/'+lp)});
 polishImages(doc);
 syncHomeFaq(doc,db||{});
 applyCustomMenus(doc,db||{},!!(window.__cmsArticle||window.__cmsArchive||window.__cmsCatalog||window.__cmsProduct||window.__cmsAgenda||window.__cmsFaq||window.__cmsPrivasi||window.__cmsTesti||window.__cmsGaleri||window.__cmsTim||window.__cmsPortofolio));
 applyPlugins(doc,db||{settings:st,plugins:DEFAULT_PLUGINS});
 /* fix201 visual hanya beranda (rute dalam memakai header/footer saja) */
 if(!(window.__cmsUnknown||window.__cmsArticle||window.__cmsArchive||window.__cmsCatalog||window.__cmsProduct||window.__cmsAgenda||window.__cmsFaq||window.__cmsPrivasi||window.__cmsTesti||window.__cmsTestiDetail||window.__cmsGaleri||window.__cmsTim||window.__cmsPortofolio))
  applyThemeVisual(doc,t,db||{});
}

/* ===== Artikel/halaman publik: header & footer tema + plugin tetap tampil,
   isi tengah diganti artikel. Dipakai fallback 404.html lewat
   window.__cmsArticle. ===== */

/* Format isi aman (teks biasa): ## judul, ### subjudul, **tebal**,
   *miring*, `kode`, - daftar, 1. urut, > kutipan, --- garis,
   [teks](url) tautan aman. Semua dibangun lewat DOM textContent —
   HTML/XSS di isi artikel/halaman tidak pernah dieksekusi. */
/* Tanggal artikel selalu nama hari + tanggal + nama bulan + tahun
   (Senin, 19 Desember 2026), apa pun format simpannya: ISO,
   19/12/2026, 19 Des 2026, atau 19 Desember 2026. */
function articleDateLabel(v){
 const s=String(v||'').trim();if(!s)return'';
 const MON={jan:0,feb:1,mar:2,apr:3,mei:4,jun:5,jul:6,agu:7,ags:7,sep:8,okt:9,nov:10,des:11,
  januari:0,februari:1,maret:2,april:3,juni:5,juli:6,agustus:7,september:8,oktober:9,november:10,desember:11};
 let y,m,d,mm;
 if((mm=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))){y=+mm[1];m=+mm[2]-1;d=+mm[3]}
 else if((mm=s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/))){d=+mm[1];m=+mm[2]-1;y=+mm[3]}
 else if((mm=s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/))&&MON[mm[2].toLowerCase()]!==undefined){
  d=+mm[1];m=MON[mm[2].toLowerCase()];y=+mm[3]}
 else return s;
 const dt=new Date(Date.UTC(y,m,d));
 if(isNaN(dt)||dt.getUTCDate()!==d||dt.getUTCMonth()!==m)return s;
 try{return new Intl.DateTimeFormat('id-ID',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(dt)}
 catch(e){return s}}
function plainBody(body){
 return String(body||'')
  .replace(/!\[[^\]\n]*\]\(media:[^)\s]+\)/g,' ')
  .replace(/\[\[tombol:([^|\]]+)\|[^\]]+\]\]/g,'$1').replace(/\[([^\]\n]+)\]\([^)\s]+\)/g,'$1')
  .replace(/^\s{0,3}#{2,3}\s+/gm,'').replace(/^\s{0,3}>\s?/gm,'')
  .replace(/^\s{0,3}[-•]\s+/gm,'').replace(/^\s{0,3}\d+[.)]\s+/gm,'')
  .replace(/^\s*-{3,}\s*$/gm,'').replace(/\*\*([^*]+)\*\*/g,'$1')
  .replace(/\*([^*\n]+)\*/g,'$1').replace(/`([^`\n]+)`/g,'$1')
  .replace(/[ \t]+/g,' ').trim();
}
function inlineFmt(doc,parent,text){
 const re=/!\[([^\]\n]*)\]\(media:[^)\s]+\)|\*\*([^*]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)/g;
 let last=0,m;
 const addText=t=>{if(t)parent.appendChild(doc.createTextNode(t))};
 while((m=re.exec(text))!==null){
  addText(text.slice(last,m.index));last=m.index+m[0].length;
  if(m[1]!==undefined){addText(m[1])} /* gambar sebaris: caption saja, gambar penuh hanya blok sendiri */
  else if(m[2]!==undefined){const e=doc.createElement('strong');inlineFmt(doc,e,m[2]);parent.appendChild(e)}
  else if(m[3]!==undefined){const e=doc.createElement('em');inlineFmt(doc,e,m[3]);parent.appendChild(e)}
  else if(m[4]!==undefined){const e=doc.createElement('code');e.textContent=m[4];
   e.setAttribute('style','background:#eef2f8;border-radius:6px;padding:1px 6px;font-size:.92em');parent.appendChild(e)}
  else{
   const url=String(m[6]||'');
   const safe=/^(https?:\/\/|mailto:|tel:)/i.test(url)||(/^\/(?!\/)/.test(url))||url.startsWith('#');
   if(safe){const a=doc.createElement('a');a.href=url;inlineFmt(doc,a,m[5]);
    a.setAttribute('style','color:#7a5c00;font-weight:700');
    if(/^https?:\/\//i.test(url)){a.target='_blank';a.rel='noopener noreferrer'}
    parent.appendChild(a)}
   else inlineFmt(doc,parent,m[5]); /* tautan tidak aman: teksnya saja */
  }
 }
 addText(text.slice(last));
}
function appendBodyBlocks(doc,article,body,db){
 const usedIds=new Set();
 const lines=String(body||'').replace(/\r\n?/g,'\n').split('\n');
 const base='line-height:1.75;color:#33415e;font-size:17px';
 let i=0;
 const isBlockStart=l=>/^\s{0,3}(#{2,3}\s|>\s?|[-•]\s|\d+[.)]\s|-{3,}\s*$|!\[[^\]\n]*\]\(media:[a-z0-9-]+\)|\[\[tombol:)/.test(l);
 while(i<lines.length){
  const line=lines[i];
  if(!line.trim()){i++;continue}
  let m;
  if((m=line.match(/^\s{0,3}(#{2,3})\s+(.+)$/))){
   const h=doc.createElement(m[1].length===2?'h2':'h3');
   h.setAttribute('style','color:#0b1e3f;line-height:1.25;margin:30px 0 10px;scroll-margin-top:110px;font-size:'+(m[1].length===2?'26px':'21px'));
   inlineFmt(doc,h,m[2].trim());
   /* Anchor heading stabil & unik untuk Daftar Isi + tautan per bagian.
      Judul sama diberi nomor; judul tanpa huruf/angka jadi "bagian". */
   let hid=taxSlug(h.textContent)||'bagian',baseId=hid,nId=2;
   while(usedIds.has(hid))hid=baseId+'-'+(nId++);
   usedIds.add(hid);h.id=hid;h.className='cms-body-heading';
   article.appendChild(h);i++;continue}
  if((m=line.match(/^\s{0,3}!\[([^\]\n]*)\]\(media:([a-z0-9][a-z0-9-]{3,63})\)\s*$/))){
   /* Gambar di tengah isi: referensi ID Media (bukan salinan file).
      Media hilang/src tidak aman -> blok dilewati, tidak ada gambar rusak
      dan penanda tidak bocor ke pembaca. */
   const _im=articleImage(db,m[2]);i++;
   if(_im){const fig=doc.createElement('figure');fig.className='cms-body-image';
    fig.setAttribute('style','margin:22px 0');
    const im=doc.createElement('img');im.src=_im.src;
    im.alt=_im.alt||m[1].trim()||'Gambar isi artikel';
    im.loading='lazy';im.decoding='async';
    im.setAttribute('style','width:100%;height:auto;max-height:560px;object-fit:cover;border-radius:18px;display:block');
    fig.appendChild(im);
    const cap=m[1].trim();
    if(cap){const fc=doc.createElement('figcaption');
     fc.setAttribute('style','color:#4d5f7d;font-size:14px;text-align:center;margin-top:8px;line-height:1.5');
     inlineFmt(doc,fc,cap);fig.appendChild(fc)}
    article.appendChild(fig)}
   continue}
  if((m=line.match(/^\s{0,3}\[\[tombol:([^|\]]+)\|([^\]]+)\]\]\s*$/))){
   const url=m[2].trim();const safe=/^(https?:\/\/|mailto:|tel:)/i.test(url)||(/^\/(?!\/)/.test(url))||url.startsWith('#');
   const p=doc.createElement('p');p.setAttribute('style','margin:18px 0');
   if(safe){const a=doc.createElement('a');a.href=url;a.textContent=m[1].trim();
    a.className='cms-body-button';
    a.setAttribute('style','display:inline-block;background:var(--cms-tone-solid,#0b1e3f);color:#fff;font-weight:800;padding:12px 22px;border-radius:14px;text-decoration:none');
    if(/^https?:\/\//i.test(url)){a.target='_blank';a.rel='noopener noreferrer'}
    p.appendChild(a)}else p.textContent=m[1].trim();
   article.appendChild(p);i++;continue}
  if(/^\s*-{3,}\s*$/.test(line)){
   const hr=doc.createElement('hr');
   hr.setAttribute('style','border:0;border-top:2px solid #e3e8f2;margin:28px 0');
   article.appendChild(hr);i++;continue}
  if(/^\s{0,3}>\s?/.test(line)){
   const parts=[];
   while(i<lines.length&&/^\s{0,3}>\s?/.test(lines[i])){parts.push(lines[i].replace(/^\s{0,3}>\s?/,''));i++}
   const q=doc.createElement('blockquote');
   q.setAttribute('style',base+';margin:20px 0;padding:14px 20px;border-left:5px solid #f2b705;background:#fffaf0;border-radius:0 16px 16px 0');
   inlineFmt(doc,q,parts.join(' '));article.appendChild(q);continue}
  if(/^\s{0,3}[-•]\s+/.test(line)||/^\s{0,3}\d+[.)]\s+/.test(line)){
   const ordered=/^\s{0,3}\d+[.)]\s+/.test(line);
   const list=doc.createElement(ordered?'ol':'ul');
   list.setAttribute('style',base+';margin:14px 0;padding-left:26px');
   const itemRe=ordered?/^\s{0,3}\d+[.)]\s+(.+)$/:/^\s{0,3}[-•]\s+(.+)$/;
   while(i<lines.length&&(m=lines[i].match(itemRe))){
    const li=doc.createElement('li');li.setAttribute('style','margin:6px 0');
    inlineFmt(doc,li,m[1].trim());list.appendChild(li);i++}
   article.appendChild(list);continue}
  const parts=[line.trim()];i++;
  while(i<lines.length&&lines[i].trim()&&!isBlockStart(lines[i])){parts.push(lines[i].trim());i++}
  const p=doc.createElement('p');p.setAttribute('style',base);
  parts.forEach((part,idx)=>{if(idx)p.appendChild(doc.createElement('br'));inlineFmt(doc,p,part)});
  article.appendChild(p);
 }
}

function articleParas(body){
 const paras=String(body||'').split(/\n{2,}/).map(x=>x.trim()).filter(Boolean);
 return paras.length?paras:(body?[String(body)]:[]);
}
/* Gambar utama artikel: referensi ID media (bukan salinan file), alt dari
   Media. Src data:image aman, https, atau URL media server /media/<key>. */
function articleImage(db,imgId){
 if(!imgId||!db||!Array.isArray(db.media))return null;
 const m=db.media.find(x=>x&&x.id===imgId);if(!m)return null;
 const src=String(m.src||'');
 if(!/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(src)&&!/^https:\/\//i.test(src)&&!/^\/media\/[a-z0-9][a-z0-9._/-]*$/i.test(src))return null;
 return {src,alt:String(m.alt||m.name||'Gambar utama artikel')};
}

/* Thumbnail artikel demo tanpa gambar pemilik: foto niche asli,
   judul hanya sekali di bawah foto (tidak ganda di thumbnail). */
function nicheArticlePhoto(db){
 const t=themeOf(db||{},null);if(!t||!t.demo)return null;
 const map={kuliner:'kuliner-galeri-hidangan-utama.jpg',bengkel:'bengkel-galeri-ruang-servis.jpg',barbershop:'barbershop-suasana-interior-barbershop.jpg'};
  const f=map[t.niche];const alts={kuliner:'Hidangan kuliner rumahan',bengkel:'Ruang servis bengkel mobil',barbershop:'Suasana interior barbershop'};
  return f?{src:CMS_BASE+'assets/templates/img/'+f,alt:alts[t.niche]||''}:null;
}
/* fix70 alt artikel spesifik isi + fix72 alt artikel utuh tidak terpotong: alt menyebut judul + ringkasan/isi pertama, tetapi
   anggaran karakter dihitung dulu — ringkasan dipangkas di batas
   kata agar muat utuh, atau dibuang sekalian bila tidak muat
   bermakna; tidak pernah berhenti di tengah kata (temuan publik
   alt berhenti "...isi artikel tes se"). Selalu ditutup titik.
   Alt media pemilik yang sudah deskriptif tetap menang, dipangkas
   di batas kata juga.
   fix73 alt artikel data lama terpotong dimigrasi utuh: alt hasil
   generasi versi lama yang TERSIMPAN di media pemilik (pola
   "<scene> sebagai ilustrasi artikel ... — isi artikel tes se")
   tidak lagi dianggap alt pemilik deskriptif — scene-nya diambil,
   sisanya dibuang, alt dibangun ulang utuh dari judul+ringkasan
   artikel sekarang. Alt lama lain yang berakhir fragmen kata
   (<=2 huruf tanpa tanda akhir / elipsis) fragmennya dibuang. */
function cmsArticleAlt(x,baseAlt){
 const title=String((x&&(x.t||x.title))||'Artikel').trim()||'Artikel';
 const own=String(baseAlt||'').trim().replace(/\s+/g,' ');
 const genericScenes=['Hidangan kuliner rumahan','Ruang servis bengkel mobil','Suasana interior barbershop','Gambar utama artikel'];
 const finish=a=>{a=String(a||'').trim().replace(/\s+/g,' ');
  if(a.length>160)a=a.slice(0,160).replace(/\s+\S*$/,'').trim();
  a=a.charAt(0).toUpperCase()+a.slice(1);
  return /[.!?]$/.test(a)?a:a+'.'};
 const _gen=own.match(/^(.{3,80}?)\s+sebagai ilustrasi artikel\s+/i);
 const _sceneGen=_gen?_gen[1].trim():'';
 if(!_sceneGen&&own.length>=40&&!genericScenes.includes(own)){
  let _a=own.replace(/[…]+$/,'').trim();
  if(!/[.!?]$/.test(_a)&&( _a.split(' ').pop()||'').length<=2)_a=_a.replace(/\s+\S+$/,'').trim();
  return finish(_a)}
 const clean=v=>String(v||'').replace(/[#>*_`]/g,' ').replace(/\s+/g,' ').trim();
 let ex=clean(x&&(x.meta||x.excerpt))||clean(typeof plainBody==='function'?plainBody(x&&x.body):(x&&x.body));
 ex=(ex.split(/(?<=[.!?])\s+/)[0]||'').replace(/[.!?]+$/,'').trim();
 const scene=_sceneGen||own||'Ilustrasi artikel';
 const head=scene+' sebagai ilustrasi artikel \u201c'+title+'\u201d';
 const room=160-head.length-4; /* " — " + titik */
 if(ex&&ex.toLowerCase()!==title.toLowerCase()&&room>=24){
  let tail=ex.charAt(0).toLowerCase()+ex.slice(1);
  if(tail.length>room)tail=tail.slice(0,room).replace(/\s+\S*$/,'').trim();
  if(tail.split(' ').length>=2)return finish(head+' \u2014 '+tail)}
 if(x&&x.cat&&room>=24){const _cat=String(x.cat).toLowerCase();return finish(head+' \u2014 '+(_cat.startsWith('panduan')?_cat:'panduan '+_cat)+' dari kami')}
 return finish(head)}
/* Gambar produk: media pemilik didahulukan; produk demo memakai foto
   lokal paket CMS (imgSrc terwhitelist assets/templates/img). */
function productImage(db,x){
 const m=articleImage(db,x&&x.imgId);if(m)return{src:m.src,alt:cmsProductAlt(x,m.alt)};
 const src=String((x&&x.imgSrc)||'');
 if(/^\/assets\/templates\/img\/[a-z0-9-]+\.jpg$/.test(src))
  return {src:CMS_BASE.replace(/\/$/,'')+src,alt:cmsProductAlt(x,'')};
 return null}
/* fix90 kartu katalog foto thumbnail tampil: item katalog buatan
   pemilik yang belum punya foto di tema demo tetap menampilkan foto
   thumbnail ilustrasi sesuai niche + kata kunci nama/kategori
   (alt menyebut "foto ilustrasi" agar tidak dikira foto produk
   aslinya), bukan kartu teks saja. Foto pemilik/demo asli selalu
   menang; tema bawaan/non-demo tetap sampul fallback jujur.
   Hanya thumbnail kartu katalog — detail produk tidak memakai
   foto ilustrasi ini. */
function nicheCatalogPhoto(db,x){
 const t=themeOf(db||{},null);if(!t||!t.demo)return null;
 const probe=String(((x&&x.name)||'')+' '+((x&&x.cat)||'')).toLowerCase();
 const pick=(pairs,def)=>{for(const [re,f] of pairs)if(re.test(probe))return f;return def};
 const maps={
  kuliner:pick([[/minum|es |kopi|teh|jus/,'kuliner-kategori-minuman.jpg'],
   [/sate|bakso|mie/,'kuliner-kategori-sate-bakso.jpg'],
   [/paket|keluarga|reservasi/,'kuliner-produk-paket-keluarga.jpg'],
   [/rendang/,'kuliner-produk-nasi-rendang.jpg'],
   [/geprek|ayam/,'kuliner-nasi-ayam-geprek.jpg']],'kuliner-galeri-hidangan-utama.jpg'),
  bengkel:pick([[/oli|filter/,'bengkel-produk-servis-oli.jpg'],
   [/ban|rem/,'bengkel-produk-ban-rem.jpg'],
   [/aki|kelistrikan|listrik/,'bengkel-produk-kelistrikan-aki.jpg'],
   [/tune/,'bengkel-produk-tune-up.jpg'],
   [/paket/,'bengkel-produk-paket-lengkap.jpg']],'bengkel-galeri-ruang-servis.jpg'),
  barbershop:pick([[/pomade|powder|styling|serum|clay/,'barbershop-produk-matte-pomade.jpg'],
   [/fade/,'barbershop-gaya-fade.jpg'],[/undercut/,'barbershop-gaya-undercut.jpg'],
   [/pompadour/,'barbershop-gaya-pompadour.jpg'],[/buzz/,'barbershop-gaya-buzz-cut.jpg'],
   [/jenggot|hot towel/,'barbershop-cukur-jenggot-dan-hot-towel.jpg'],
   [/anak|wash|coloring|warna/,'barbershop-potongan-presisi-demo-barbershop.jpg']],'barbershop-suasana-interior-barbershop.jpg')};
 const f=maps[t.niche];if(!f)return null;
 return {src:CMS_BASE+'assets/templates/img/'+f,illustrative:true,
  alt:String((x&&x.name)||'Katalog')+' — foto ilustrasi '+(x&&x.cat?String(x.cat).toLowerCase():'layanan kami')+'.'}}
/* Cover fallback elegan bila artikel/produk belum punya gambar:
   gradasi deterministik dari judul + kategori + inisial/judul ringkas.
   Bukan ruang putih kosong, bukan gambar palsu. */
function fallbackCover(doc,title,cat,opts){
 const o=opts||{};const name=String(title||'Tanpa judul').trim()||'Tanpa judul';
 let hash=0;for(const ch of name)hash=(hash*31+ch.charCodeAt(0))>>>0;
 /* fix126 sampul fallback satu tone identitas tema aktif:
    variasi gelap-terang keluarga warna tema saja, tidak ada
    coklat/ungu/pink generik. Bawaan navy-emas karakternya. */
 const _niche=(doc.body&&doc.body.dataset.cmsNiche)||(doc.documentElement&&doc.documentElement.dataset.cmsNiche)||'bawaan';
 /* Koreksi Mas Aan: hero Rasa dominan kuning-emas cerah, bukan
    coklat gelap; teks gelap agar terbaca di atas kuning. */
 const palettes={salon:[['#6d2e3f','#8a4258','#f4c95d','#fff'],['#4a1f2d','#6d2e3f','#f4c95d','#fff']],
  barbershop:[['#082e23','#116149','#ffd23f','#fff'],['#0c3b2e','#116149','#e3c878','#fff'],['#082e23','#0c3b2e','#ffd23f','#fff']],
  kuliner:[['#ffd23f','#ffb703','#6b4500','#2b1d00'],['#ffe45c','#ffc400','#6b4500','#2b1d00'],['#ffcf3f','#ffb703','#6b4500','#2b1d00']],
  bengkel:[['#14171b','#262b33','#ff8c3b','#fff'],['#262b33','#3a4048','#ff7a18','#fff'],['#14171b','#262b33','#ffb37a','#fff']],
  bawaan:[['#0b1e3f','#123a75','#ffd23f','#fff'],['#0c2450','#123a75','#ffd23f','#fff'],['#0b1e3f','#1d4e89','#ffd23f','#fff']]}[_niche]
  ||[['#0b1e3f','#123a75','#ffd23f','#fff']];
 const pal=palettes[hash%palettes.length];const ink=pal[3]||'#fff';const darkInk=ink!=='#fff';
 const box=doc.createElement(o.href?'a':'div');box.className='cms-fallback-cover';
 if(o.href){box.href=o.href;box.setAttribute('aria-label',name)}
 box.setAttribute('style','display:flex;flex-direction:column;justify-content:center;gap:10px;box-sizing:border-box;overflow:hidden;text-decoration:none;color:'+ink+';'
  +(o.banner?'width:100%;height:'+(o.height||220)+'px;margin:18px 0 6px;padding:24px;border-radius:'+(o.radius||18)+'px;'
   :'width:calc(100% + '+(o.pad*2||48)+'px);height:'+(o.height||168)+'px;margin:-'+(o.pad||24)+'px -'+(o.pad||24)+'px 18px;padding:20px;'
   +'border-radius:'+(o.radius||22)+'px '+(o.radius||22)+'px 0 0;')
  +'background:#ffffff');
 const top=doc.createElement('span');
 top.textContent=String(cat||o.kicker||'Artikel').trim().slice(0,42)||'Artikel';
 top.setAttribute('style','align-self:flex-start;padding:5px 11px;border-radius:999px;background:'+(darkInk?'rgba(43,29,0,.12)':'rgba(255,255,255,.16)')+';border:0;color:'+ink+';font-size:11px;font-weight:900;letter-spacing:.08em;text-transform:uppercase');
 box.appendChild(top);
 if(!o.noTitle){const mid=doc.createElement('span');mid.className='cms-fallback-title';
 mid.textContent=name.length>64?name.slice(0,64).trim()+'\u2026':name;
 mid.setAttribute('style','font-size:'+(o.banner?30:21)+'px;line-height:1.3;font-weight:900;color:'+ink+';max-width:92%');
 box.appendChild(mid)}
 const line=doc.createElement('span');line.setAttribute('aria-hidden','true');
 line.setAttribute('style','width:54px;height:4px;border-radius:999px;background:'+pal[2]);
 box.appendChild(line);
 return box;
}
/* Grid kartu adaptif jumlah isi: 1 kartu lebar proporsional rata kiri
   (tidak menyisakan 2/3 kosong), 2 kartu seimbang maks 800px,
   3+ grid penuh. Dipakai Artikel Terbaru, arsip, katalog. */
function cardGridStyle(count){
 if(count<=1)return 'display:grid;grid-template-columns:minmax(min(320px,100%),560px);gap:16px;justify-content:start';
 if(count===2)return 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:16px;max-width:800px';
 return 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:16px'}
/* Logo situs kustom (Identitas Situs): referensi ID media dari
   Pengaturan → Umum. Kosong/media hilang = logo bawaan CMS. */
function siteLogo(db){
 const st=(db&&db.settings)||{};
 const m=articleImage(db,st.logoId);
 return m?{src:m.src,alt:m.alt||'Logo situs'}:{src:CMS_BASE+'assets/logo-a.png',alt:'Logo situs'};
}
function applySiteLogo(doc,db){
 const logo=siteLogo(db);
 doc.head.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]').forEach(e=>e.remove());
 const link=doc.createElement('link');link.rel='icon';link.href=logo.src;doc.head.appendChild(link);
 const apple=doc.createElement('link');apple.rel='apple-touch-icon';apple.href=logo.src;doc.head.appendChild(apple);
 return logo;
}
/* Verifikasi kepemilikan situs: meta tag Google/Bing/Pinterest/Yandex
   dari Pengaturan SEO. Token data tamper yang tidak aman dibuang,
   meta lama dari tema diganti agar tidak dobel. */
const VERIFY_META=[['verifyGoogle','google-site-verification'],['verifyBing','msvalidate.01'],
 ['verifyPinterest','p:domain_verify'],['verifyYandex','yandex-verification']];
function applyVerification(doc,db){
 const st=(db&&db.settings)||{};
 VERIFY_META.forEach(([k,name])=>{
  doc.head.querySelectorAll('meta[name="'+name+'"]').forEach(e=>e.remove());
  const v=String(st[k]||'').trim();
  if(/^[A-Za-z0-9._\-+/=]{8,200}$/.test(v)){
   const m=doc.createElement('meta');m.name=name;m.content=v;doc.head.appendChild(m)}});
}
/* Taksonomi publik: kategori & tag punya halaman sendiri
   /kategori/<slug> dan /tag/<slug> (SEO + navigasi), slug dari nama. */
function taxSlug(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)}
/* Profil penulis publik: bio, situs web, foto dari Media. Dicocokkan dari
   nama tampilan artikel ke admin utama / user; nilai tamper dibersihkan
   (bio teks saja, web hanya http/https, foto hanya media yang ada). */
function authorProfile(db,name){
 const clean=v=>String(v||'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').slice(0,300).trim();
 const web=v=>{v=String(v||'').replace(/[\u0000-\u0020\u007f]/g,'').trim().slice(0,300);
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v)?v:''};
 const nm=String(name||'').trim().toLowerCase();if(!nm||!db)return{bio:'',web:'',photo:null};
 const au=(Array.isArray(db.authors)?db.authors:[]).find(x=>x&&String(x.name||'').trim().toLowerCase()===nm);
 if(au)return{bio:clean(au.bio),web:web(au.web),photo:articleImage(db,au.avatarId)};
 const adm=db.admin||{};
 if([adm.name,adm.username].some(v=>String(v||'').trim().toLowerCase()===nm))
  return{bio:clean(adm.bio),web:web(adm.web),photo:articleImage(db,adm.avatarId)};
 const u=(Array.isArray(db.users)?db.users:[]).find(x=>Array.isArray(x)&&String(x[0]||'').trim().toLowerCase()===nm);
 if(u)return{bio:clean(u[8]),web:web(u[9]),photo:articleImage(db,u[10])};
 return{bio:'',web:'',photo:null}}
function tagsOf(x){return String((x&&x.tags)||'').split(',').map(y=>y.trim()).filter(Boolean)}
function taxOf(db,kind,slug){
 const arts=publishedArticles(db);
 for(const x of arts){
  if(kind==='kategori'&&x.cat&&taxSlug(x.cat)===slug)return{name:String(x.cat).trim(),arts:arts.filter(y=>taxSlug(y.cat)===slug)};
  if(kind==='tag'){const t=tagsOf(x).find(y=>taxSlug(y)===slug);
   if(t)return{name:t,arts:arts.filter(y=>tagsOf(y).some(z=>taxSlug(z)===slug))}}
  if(kind==='penulis'&&x.author&&taxSlug(x.author)===slug)
   return{name:String(x.author).trim(),arts:arts.filter(y=>taxSlug(y.author)===slug)}
 }
 return null}
function taxChip(doc,label,href,count){
 const a=doc.createElement('a');a.className='cms-tax-chip';a.href=href;
 a.textContent=label+(typeof count==='number'?' · '+count+' hasil':'');
 a.dataset.label=label;if(typeof count==='number')a.dataset.count=count;
 a.setAttribute('aria-label',a.textContent+' — buka '+(label.startsWith('#')?'tag ':'kategori ')+label.replace(/^#/,'')+', jumlah hasil untuk pilihan ini');
 a.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;padding:8px 14px;border:1px solid #e3d9b8;border-radius:999px;background:#fff8e1;color:#7a5c00;font-weight:800;font-size:13px;text-decoration:none');
 return a}
/* Konten terlindungi kata sandi: isi hanya tampil sesudah kata sandi
   benar dimasukkan (hash PBKDF2 ber-salt dicocokkan di browser ini;
   produksi diverifikasi server). Terbuka hanya untuk sesi browser ini. */
function unlockedBody(path){
 try{const v=sessionStorage.getItem('cmsUnlockBody:'+String(path||''));
  return typeof v==='string'&&v?v:null}catch(e){return null}}
function contentLocked(art){
 if(!art||art.preview)return false;
 if(art.locked)return !unlockedBody(art.path);
 if(!art.passHash||!art.passSalt)return false;
 try{return sessionStorage.getItem('cmsUnlock:'+String(art.path||''))!==art.passHash}catch(e){return true}}
async function contentPassHash(v,salt,ver){
 let material=new TextEncoder().encode(v);
 const stages=ver===2?[[salt,100000],[salt+':2',20000]]:[[salt,120000]];
 for(const [stageSalt,iterations] of stages){
  const key=await crypto.subtle.importKey('raw',material,'PBKDF2',false,['deriveBits']);
  material=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(stageSalt),iterations,hash:'SHA-256'},key,256));}
 return [...material].map(x=>x.toString(16).padStart(2,'0')).join('')}
/* Hierarki halaman: leluhur halaman ini (induk, kakek, dst) dari
   kolom ke-7 data halaman. Leluhur draf dilewati (judulnya tidak
   bocor), lingkaran data tamper diputus. */
function pageAncestors(db,parentSlug){
 const out=[];const seen=new Set();let cur=String(parentSlug||'');
 while(cur&&!seen.has(cur)&&out.length<10){seen.add(cur);
  const pg=((db&&db.pages)||[]).find(p=>Array.isArray(p)
   &&String(p[1]||'').replace(/^\/+|\/+$/g,'').toLowerCase()===cur.toLowerCase());
  if(!pg)break;
  if(pg[2]==='Terbit')out.unshift({title:String(pg[0]||''),slug:cur});
  cur=String(pg[6]||'')}
 return out}
function buildArticleMain(doc,art,db){
 const main=doc.createElement('main');main.className='cms-article-main';
 main.setAttribute('style','max-width:'+(art.kind==='article'?'1120px':'820px')+';margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const article=doc.createElement('article');article.className='cms-article';
 article.setAttribute('style','background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:36px;box-shadow:none;box-sizing:border-box');
 if(art.preview){const bn=doc.createElement('div');bn.className='cms-preview-banner';bn.setAttribute('role','status');
  bn.textContent='👁 Mode Pratinjau — '+(art.kind==='page'?'halaman':'artikel')+' ini belum terbit. Hanya Anda yang bisa melihatnya di browser ini; halaman ini tidak terindeks dan jumlah dibaca tidak bertambah.';
  bn.setAttribute('style','background:#fff8e1;border:1px solid #f0dfba;color:#7a5c00;border-radius:16px;padding:14px 18px;font-weight:800;line-height:1.55;margin-bottom:20px');
  article.appendChild(bn)}
 if(art.kind==='page'||art.kind==='article'){
  const _anc=art.kind==='page'&&art.parent?pageAncestors(db,art.parent):[];
  {const bc=doc.createElement('nav');bc.className='cms-page-breadcrumb';
   bc.setAttribute('aria-label','Breadcrumb');
   bc.setAttribute('style','font-size:14px;color:#4d5f7d;margin-bottom:6px;line-height:1.7');
   const b0=doc.createElement('a');b0.href=CMS_BASE;b0.textContent='Beranda';
   b0.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b0);
   if(art.kind==='article'){bc.appendChild(doc.createTextNode(' › '));
    const ba=doc.createElement('a');ba.className='cms-article-back';
  ba.href=CMS_BASE+'artikel';ba.textContent='Artikel';
  try{const _ret=JSON.parse(sessionStorage.getItem('cmsArchiveReturn')||'null');
   if(_ret&&typeof _ret.search==='string'&&/^\?[a-z0-9=&%+._~-]*$/i.test(_ret.search))ba.href+=_ret.search}catch(e){}
    ba.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(ba)}
   _anc.forEach(a=>{bc.appendChild(doc.createTextNode(' › '));
    const l=doc.createElement('a');l.className='cms-breadcrumb-link';
    l.href=CMS_BASE+a.slug;l.textContent=a.title;
    l.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(l)});
   bc.appendChild(doc.createTextNode(' › '));
   const cur=doc.createElement('span');cur.textContent=art.title||'';
   cur.setAttribute('aria-current','page');
   cur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(cur);
   article.appendChild(bc)}}
 const h1=doc.createElement('h1');h1.textContent=art.title||'';
 h1.setAttribute('style','font-size:clamp(28px,5vw,42px);line-height:1.15;margin:10px 0 14px;color:#0b1e3f');
 if(art.kind==='article'){const _ab=articleBadges(doc,art);if(_ab)article.appendChild(_ab)}
 article.appendChild(h1);
 if(contentLocked(art)){
  const note=doc.createElement('p');note.className='cms-lock-note';
  note.textContent='Konten ini dilindungi kata sandi. Masukkan kata sandi dari pemilik situs untuk membacanya.';
  note.setAttribute('style','color:#47597a;line-height:1.7;margin:0 0 18px');article.appendChild(note);
  const form=doc.createElement('form');form.className='cms-unlock-form';
  form.setAttribute('style','display:flex;gap:10px;flex-wrap:wrap;align-items:center');
  const lab=doc.createElement('label');lab.textContent='Kata sandi konten';lab.htmlFor='cmsUnlockPass';
  lab.setAttribute('style','font-weight:800;color:#0b1e3f;width:100%');form.appendChild(lab);
  const inp=doc.createElement('input');inp.id='cmsUnlockPass';inp.type='password';inp.required=true;
  inp.autocomplete='current-password';inp.placeholder='Kata sandi';
  inp.setAttribute('style','flex:1 1 200px;min-width:min(200px,100%);box-sizing:border-box;padding:13px 16px;font-size:16px;min-height:48px;border:0;border-radius:14px;font:inherit;background:#eef3f8;color:#16233c');
  form.appendChild(inp);
  const btn=doc.createElement('button');btn.type='submit';btn.textContent='🔓 Buka Konten';
  btn.setAttribute('style','padding:13px 20px;border:0;border-radius:999px;background:#16233c;color:#ffd23f;font-weight:900;cursor:pointer;font:inherit');
  form.appendChild(btn);
  const status=doc.createElement('p');status.className='cms-unlock-status';status.setAttribute('aria-live','polite');
  status.setAttribute('style','width:100%;margin:4px 0 0;font-weight:700');form.appendChild(status);
  article.appendChild(form);
  const back0=doc.createElement('p');back0.setAttribute('style','margin-top:28px');
  const a0=doc.createElement('a');a0.className='cms-article-back';a0.href=CMS_BASE+'artikel';a0.textContent='← Kembali ke Artikel';try{const _ret=JSON.parse(sessionStorage.getItem('cmsArchiveReturn')||'null');if(_ret&&typeof _ret.search==='string'&&/^\?[a-z0-9=&%+._~-]*$/i.test(_ret.search))a0.href+=_ret.search}catch(e){}
  a0.setAttribute('style','color:#7a5c00;font-weight:800');back0.appendChild(a0);article.appendChild(back0);
  main.appendChild(article);return main;
 }
 const _words=(plainBody(art.body).match(/\S+/g)||[]).length;
 const metaRest=[articleDateLabel(art.date),(art.kind==='article'&&_words?'±'+Math.max(1,Math.ceil(_words/200))+' menit baca':''),(art.views>0?art.views+'× dibaca':'')].filter(Boolean).join(' · ');
 if(art.cat||metaRest){const p=doc.createElement('p');p.className='cms-article-meta';
  p.setAttribute('style','color:#4d5f7d;font-size:14px');
  if(art.kind==='article'&&art.author&&taxSlug(art.author)){
   p.appendChild(doc.createTextNode('Oleh '));
   const al=doc.createElement('a');al.className='cms-author-link';
   al.href=CMS_BASE+'penulis/'+taxSlug(art.author);al.textContent=art.author;
   al.setAttribute('rel','author');
   al.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');p.appendChild(al);
   if(art.cat||metaRest)p.appendChild(doc.createTextNode(' · '));}
  if(art.kind==='article'&&art.cat&&taxSlug(art.cat)){
   const cl=doc.createElement('a');cl.className='cms-cat-link';
   cl.href=CMS_BASE+'kategori/'+taxSlug(art.cat);cl.textContent=art.cat;
   cl.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');p.appendChild(cl);
   if(metaRest)p.appendChild(doc.createTextNode(' · '+metaRest));
  }else p.textContent=[art.cat,metaRest].filter(Boolean).join(' · ');
  article.appendChild(p);}
 const _hero=art.kind==='article'?articleImage(db,art.imgId):null;
 if(_hero){const fig=doc.createElement('figure');fig.className='cms-article-hero';
  fig.setAttribute('style','margin:18px 0 6px');
  const im=doc.createElement('img');im.src=_hero.src;im.alt=cmsArticleAlt({t:art.title,cat:art.cat,meta:art.meta,body:art.body},_hero.alt);
  im.loading='eager';im.fetchPriority='high';im.decoding='async';
  im.setAttribute('style','width:100%;max-height:460px;object-fit:cover;border-radius:18px;display:block');
  fig.appendChild(im);
  if(im.alt&&im.alt!=='Gambar utama artikel.'){const fc=doc.createElement('figcaption');fc.className='cms-article-hero-caption';
   fc.textContent=im.alt; /* fix73 caption hero alt termigrasi utuh, bukan alt lama terpotong */fc.setAttribute('style','color:#4d5f7d;font-size:13.5px;line-height:1.55;margin:8px 2px 0');fig.appendChild(fc)}
  article.appendChild(fig);}
 else if(art.kind==='article'&&!contentLocked(art)){
  /* Detail tanpa cover: banner fallback elegan sama seperti kartu. */
  article.appendChild(fallbackCover(doc,art.title,art.cat,{banner:true,height:220,radius:18,kicker:'Artikel'}));
 }
 const bodyWrap=doc.createElement('div');bodyWrap.className='cms-article-body';
 appendBodyBlocks(doc,bodyWrap,art.body,db);
 /* Daftar Isi otomatis dari H2/H3 isi (artikel & halaman): tampil bila
    minimal 2 judul bagian, melengkung lembut, bisa dilipat. Tautan
    jangkar ke heading yang sama di halaman ini (bukan beranda). */
 const _heads=[...bodyWrap.querySelectorAll('h2.cms-body-heading,h3.cms-body-heading')];
 if(_heads.length>=2){
  const toc=doc.createElement('nav');toc.className='cms-toc';
  toc.setAttribute('aria-label','Daftar isi');
  toc.setAttribute('style','text-align:left;margin:24px 0 8px;padding:18px 22px;border:1px solid #e8dfc2;border-radius:18px;background:#fffaf0;box-sizing:border-box');
  const det=doc.createElement('details');det.open=true;
  const sum=doc.createElement('summary');sum.textContent='Daftar Isi';
  sum.setAttribute('style','font-weight:900;color:#0b1e3f;cursor:pointer;font-size:17px');
  det.appendChild(sum);
  const ol=doc.createElement('div');
  ol.setAttribute('style','margin:10px 0 2px;text-align:left');
  _heads.forEach(h=>{
   const a=doc.createElement('a');a.className='cms-toc-link';
   a.href='#'+h.id;a.textContent=h.textContent;
   const sub=h.tagName.toLowerCase()==='h3';
   a.setAttribute('style','display:block;padding:6px 10px;border-radius:10px;color:#7a5c00;font-weight:700;text-decoration:none;line-height:1.5;'
    +(sub?'margin-left:22px;font-size:15px;font-weight:600':''));
   ol.appendChild(a)});
  det.appendChild(ol);toc.appendChild(det);article.appendChild(toc);
 }
 article.appendChild(bodyWrap);
 if(art.kind==='page'){
  const _kids=((db&&db.pages)||[]).filter(p=>Array.isArray(p)&&p[2]==='Terbit'
   &&String(p[6]||'').toLowerCase()===String(art.path||'').toLowerCase());
  if(_kids.length){
   const h=doc.createElement('h2');h.textContent='Subhalaman';
   h.setAttribute('style','margin:32px 0 12px;color:#0b1e3f;font-size:24px');article.appendChild(h);
   const grid=doc.createElement('div');grid.className='cms-child-pages';
   grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:14px');
   _kids.forEach(p=>{const card=doc.createElement('a');card.className='cms-child-card';
    card.href=CMS_BASE+String(p[1]||'').replace(/^\/+/, '');
    card.setAttribute('style','display:block;padding:18px;border:1px solid #e3e8f2;border-radius:18px;background:#f8fafc;color:#16233c;text-decoration:none;box-sizing:border-box');
    const t=doc.createElement('b');t.textContent=p[0]||'';card.appendChild(t);
    const ex=p[5]?'🔒 Konten dilindungi kata sandi.':String(p[4]||'').trim()||plainBody(p[3]||'').replace(/\s+/g,' ').slice(0,120);
    if(ex){const m=doc.createElement('div');m.textContent=ex;
     m.setAttribute('style','color:#4d5f7d;font-size:14px;line-height:1.6;margin-top:8px');card.appendChild(m)}
    grid.appendChild(card)});
   article.appendChild(grid)}}
 if(art.kind==='article'&&art.author&&taxSlug(art.author)){
  const box=doc.createElement('div');box.className='cms-author-box';
  box.setAttribute('style','display:flex;gap:16px;align-items:center;margin-top:32px;padding:20px;border:1px solid #e3e8f2;border-radius:18px;background:#f8fafc;box-sizing:border-box');
  const _prof=authorProfile(db,art.author);
  if(_prof.photo){const av=doc.createElement('img');av.className='cms-author-photo';
   av.src=_prof.photo.src;av.alt=_prof.photo.alt||('Foto '+art.author);av.loading='lazy';av.decoding='async';
   av.setAttribute('style','flex:0 0 56px;width:56px;height:56px;border-radius:50%;object-fit:cover;display:block');
   box.appendChild(av)}
  else{const av=doc.createElement('div');av.setAttribute('aria-hidden','true');
   av.textContent=String(art.author).trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase();
   av.setAttribute('style','flex:0 0 56px;width:56px;height:56px;border-radius:50%;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);display:grid;place-items:center;font-weight:900;font-size:20px');
   box.appendChild(av)}
  const tx=doc.createElement('div');
  const sm=doc.createElement('small');sm.textContent='Ditulis oleh';
  sm.setAttribute('style','display:block;color:#4d5f7d;font-weight:800');tx.appendChild(sm);
  const al=doc.createElement('a');al.className='cms-author-link';al.rel='author';
  al.href=CMS_BASE+'penulis/'+taxSlug(art.author);al.textContent=art.author;
  al.setAttribute('style','color:#0b1e3f;font-weight:900;font-size:18px;text-decoration:none');tx.appendChild(al);
  if(_prof.bio){const bp=doc.createElement('p');bp.className='cms-author-bio';bp.textContent=_prof.bio;
   bp.setAttribute('style','color:#3d4c63;line-height:1.6;margin:6px 0 0');tx.appendChild(bp)}
  if(_prof.web){const wl=doc.createElement('a');wl.className='cms-author-web';wl.href=_prof.web;
   wl.target='_blank';wl.rel='noopener noreferrer me';wl.textContent=_prof.web.replace(/^https?:\/\//i,'').replace(/\/$/,'');
   wl.setAttribute('style','display:inline-block;color:#7a5c00;font-weight:800;font-size:14px;margin-top:6px;text-decoration:none');tx.appendChild(wl)}
  const more=doc.createElement('div');const ma=doc.createElement('a');
  ma.href=CMS_BASE+'penulis/'+taxSlug(art.author);ma.textContent='Lihat semua artikel penulis ini →';
  ma.setAttribute('style','color:#4d5f7d;text-decoration:none');more.appendChild(ma);
  more.setAttribute('style','font-size:14px;margin-top:4px');tx.appendChild(more);
  box.appendChild(tx);article.appendChild(box);}
 if(art.kind==='article'&&!art.preview){
  const url=location.origin+'/'+String(art.path||'').replace(/^\/+|\/+$/g,'');
  const share=doc.createElement('div');share.className='cms-share';
  share.setAttribute('style','display:flex;gap:10px;flex-wrap:wrap;margin-top:18px');
  [['Bagikan via WhatsApp','https://wa.me/?text='+encodeURIComponent((art.title||'')+' '+url)],
   ['Bagikan X','https://twitter.com/intent/tweet?text='+encodeURIComponent(art.title||'')+'&url='+encodeURIComponent(url)]]
  .forEach(([label,href])=>{const a=doc.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';
   a.textContent=label;a.setAttribute('style','padding:10px 16px;border-radius:999px;background:#16233c;color:#ffd23f;font-weight:800;text-decoration:none;font-size:14px');
   share.appendChild(a)});
  const _tagList=tagsOf(art);
  if(_tagList.length){const tr=doc.createElement('div');tr.className='cms-article-tags';
   tr.setAttribute('style','display:flex;gap:8px;flex-wrap:wrap;margin-top:28px');
   _tagList.forEach(tg=>{if(taxSlug(tg))tr.appendChild(taxChip(doc,'#'+tg,CMS_BASE+'tag/'+taxSlug(tg)))});
   article.appendChild(tr)}
  const copy=doc.createElement('button');copy.type='button';copy.textContent='Salin Tautan';
  copy.setAttribute('style','padding:10px 16px;border:0;border-radius:999px;background:#eef2f8;color:#16233c;font-weight:800;cursor:pointer;font-size:14px');
  copy.setAttribute('onclick','navigator.clipboard&&navigator.clipboard.writeText(location.href);this.textContent="Tautan tersalin"');
  share.appendChild(copy);article.appendChild(share);
  const tags=String(art.tags||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  const rel=((db&&db.articles)||[]).filter(x=>x&&x.s==='Terbit'&&x.slug&&
    String(x.slug).replace(/^\/+|\/+$/g,'').toLowerCase()!==String(art.path||'').toLowerCase())
   .map((x,i)=>({x,i,score:(art.cat&&x.cat===art.cat?100:0)+
     String(x.tags||'').split(',').map(y=>y.trim().toLowerCase()).filter(y=>tags.includes(y)).length}))
   .sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,3);
  if(rel.length){
   const h=doc.createElement('h2');h.textContent='Artikel Terkait';
   h.setAttribute('style','margin:32px 0 12px;color:#0b1e3f;font-size:24px');article.appendChild(h);
   const grid=doc.createElement('div');
   grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:14px');
   rel.forEach(({x})=>{const card=doc.createElement('a');
    card.href=CMS_BASE+String(x.slug).replace(/^\/+/,'');card.className='cms-related-card';
    card.setAttribute('style','display:block;padding:18px;border:1px solid #e3e8f2;border-radius:18px;background:#f8fafc;color:#16233c;text-decoration:none;box-sizing:border-box;overflow:hidden');
    const _ri=articleImage(db,x.imgId);
    if(_ri){const im=doc.createElement('img');im.src=_ri.src;im.alt=cmsArticleAlt(x,_ri.alt);im.loading='lazy';im.decoding='async';
     im.setAttribute('style','width:calc(100% + 36px);height:140px;object-fit:cover;display:block;margin:-18px -18px 14px;border-radius:18px 18px 0 0');
     card.appendChild(im)}
    else card.appendChild(fallbackCover(doc,x.t,x.cat,{height:132,pad:18,radius:18,kicker:'Artikel terkait',noTitle:true}));
    const t=doc.createElement('b');t.textContent=x.t||'';card.appendChild(t);
    const m=doc.createElement('div');m.textContent=[x.cat,x.d].filter(Boolean).join(' · ');
    m.setAttribute('style','color:#4d5f7d;font-size:13px;margin-top:8px');card.appendChild(m);
    grid.appendChild(card)});
   article.appendChild(grid);
  }
 }
 /* Navigasi artikel sebelum/sesudah menurut urutan arsip (terbaru di atas):
    artikel di atasnya = lebih baru, di bawahnya = lebih lama. */
 if(art.kind==='article'&&!art.preview){
  const pubs=publishedArticles(db);
  const idx=pubs.findIndex(x=>String(x.slug||'').replace(/^\/+|\/+$/g,'').toLowerCase()===String(art.path||'').toLowerCase());
  const newer=idx>0?pubs[idx-1]:null, older=idx>=0&&idx<pubs.length-1?pubs[idx+1]:null;
  if(newer||older){
   const nav=doc.createElement('nav');nav.setAttribute('aria-label','Artikel sebelum dan sesudah');
   nav.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:14px;margin-top:32px');
   [[older,'← Artikel lebih lama','prev'],[newer,'Artikel lebih baru →','next']].forEach(([x,label,rel])=>{
    if(!x)return;
    const a=doc.createElement('a');a.className='cms-prevnext-card';a.rel=rel;
    a.href=CMS_BASE+String(x.slug).replace(/^\/+/,'');
    a.setAttribute('style','display:block;padding:18px;border:1px solid #e3e8f2;border-radius:18px;background:#fff;color:#16233c;text-decoration:none;box-sizing:border-box');
    const sm=doc.createElement('small');sm.textContent=label;
    sm.setAttribute('style','display:block;color:#7a5c00;font-weight:800;margin-bottom:6px');a.appendChild(sm);
    const b=doc.createElement('b');b.textContent=x.t||'';a.appendChild(b);
    nav.appendChild(a)});
   article.appendChild(nav);
  }
 }
 const back=doc.createElement('p');back.setAttribute('style','margin-top:28px');
 const arch=doc.createElement('a');arch.href=CMS_BASE+'artikel';arch.textContent='Semua Artikel \u2192';
 arch.setAttribute('style','color:#7a5c00;font-weight:800;margin-right:18px');back.appendChild(arch);
 const a=doc.createElement('a');a.className='cms-article-back';a.href=CMS_BASE+'artikel';a.textContent='← Kembali ke Artikel';try{const _ret=JSON.parse(sessionStorage.getItem('cmsArchiveReturn')||'null');if(_ret&&typeof _ret.search==='string'&&/^\?[a-z0-9=&%+._~-]*$/i.test(_ret.search))a.href+=_ret.search}catch(e){}
 a.setAttribute('style','color:#7a5c00;font-weight:800');back.appendChild(a);article.appendChild(back);
 if(art.kind==='article'&&!art.preview){
  if(!doc.getElementById('cms-article-layout-style')){const ls=doc.createElement('style');ls.id='cms-article-layout-style';
   ls.textContent='.cms-article-layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:18px;align-items:start}'
   +'@media(max-width:900px){.cms-article-layout{grid-template-columns:1fr}.cms-article-aside{position:static !important}}';
   doc.head.appendChild(ls)}
  const wrap=doc.createElement('div');wrap.className='cms-article-layout';
  wrap.appendChild(article);wrap.appendChild(buildArticleAside(doc,db,art.path));
  main.appendChild(wrap);return main}
 main.appendChild(article);return main;
}
function applyArticleToDoc(doc,art,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const desc=contentLocked(art)?'Konten ini dilindungi kata sandi.':String(art.desc||'').trim()||plainBody(art.body).replace(/\s+/g,' ').slice(0,160)||String(art.title||site).trim();
 const url=art.homeStatic?location.origin+'/':location.origin+'/'+String(art.path||'').replace(/^\/+|\/+$/g,'');
 /* SEO artikel menimpa SEO beranda dari plugin/tema; halaman depan
    statis canonical + og:url-nya alamat utama situs. */
 const ti=doc.querySelector('title');if(ti)ti.textContent=(art.preview?'[Pratinjau] ':'')+(art.title||'')+' — '+site;
 if(art.preview)applyRobotsMeta(doc,db,'noindex,nofollow');
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content',desc);
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 if(!art.preview){const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can)}
 const setMeta=(sel,attrs)=>{let e=doc.head.querySelector(sel);if(!e){e=doc.createElement('meta');
  Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));doc.head.appendChild(e)}return e};
 setMeta('meta[property="og:type"]',{property:'og:type'}).setAttribute('content',art.homeStatic?'website':'article');
 setMeta('meta[property="og:title"]',{property:'og:title'}).setAttribute('content',art.title||'');
 setMeta('meta[property="og:description"]',{property:'og:description'}).setAttribute('content',desc);
 setMeta('meta[property="og:url"]',{property:'og:url'}).setAttribute('content',url);
 setMeta('meta[property="og:site_name"]',{property:'og:site_name'}).setAttribute('content',site);
 setMeta('meta[name="twitter:card"]',{name:'twitter:card'}).setAttribute('content','summary_large_image');
 if(art.kind==='article'&&!art.homeStatic){
  const _iso=(()=>{const v=String(art.date||'');const m=v.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
   if(m)return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
   return /^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):''})();
  if(_iso)setMeta('meta[property="article:published_time"]',{property:'article:published_time'}).setAttribute('content',_iso);
  if(art.author)setMeta('meta[property="article:author"]',{property:'article:author'}).setAttribute('content',art.author);
  if(art.cat)setMeta('meta[property="article:section"]',{property:'article:section'}).setAttribute('content',art.cat);
  String(art.tags||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,10).forEach(tg=>{
   const m=doc.createElement('meta');m.setAttribute('property','article:tag');m.setAttribute('content',tg);doc.head.appendChild(m)});
 }
 setMeta('meta[name="twitter:title"]',{name:'twitter:title'}).setAttribute('content',art.title||'');
 setMeta('meta[name="twitter:description"]',{name:'twitter:description'}).setAttribute('content',desc);
 /* og:image hanya URL absolut https (data: tidak dibaca crawler medsos);
    di produksi gambar utama dari R2 sehingga otomatis terpasang di sini. */
 const _og=art.kind==='article'?articleImage(db,art.imgId):null;
 const _ogUrl=_og&&/^https:\/\//i.test(_og.src)?_og.src:location.origin+'/assets/logo-a.png';
 setMeta('meta[property="og:image"]',{property:'og:image'}).setAttribute('content',_ogUrl);
 setMeta('meta[name="twitter:image"]',{name:'twitter:image'}).setAttribute('content',_ogUrl);
 setMeta('meta[property="og:image:alt"]',{property:'og:image:alt'}).setAttribute('content',_og?cmsArticleAlt({t:art.title,cat:art.cat,meta:art.meta,body:art.body},_og.alt):(art.title||site)); /* fix73 og alt artikel termigrasi utuh */
 /* fix69 tepat satu description/og per kunci di artikel juga. */
 ['meta[name="description"]','meta[property="og:type"]','meta[property="og:title"]','meta[property="og:description"]','meta[property="og:url"]','meta[property="og:site_name"]','meta[property="og:image"]','meta[property="og:image:alt"]','meta[name="twitter:card"]','meta[name="twitter:title"]','meta[name="twitter:description"]','meta[name="twitter:image"]']
  .forEach(sel=>{[...doc.head.querySelectorAll(sel)].slice(1).forEach(e=>e.remove())});
 const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='article-schema';if(!art.preview){
 ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':art.kind==='page'?'WebPage':'BlogPosting',
  headline:art.title||'',description:desc,url:url,
  mainEntityOfPage:{'@type':'WebPage','@id':url},
  ...(()=>{const v=String(art.date||'');const m=v.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
   const iso=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):(/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):'');
   return iso&&art.kind==='article'?{datePublished:iso,dateModified:iso}:{} })(),
  ...(art.kind==='article'&&art.cat?{articleSection:art.cat}:{}),
  ...(art.kind==='article'&&art.tags?{keywords:String(art.tags)}:{}),
  ...(_og&&/^https:\/\//i.test(_og.src)?{image:_ogUrl}:{}),
  author:(art.kind==='article'&&art.author)?(()=>{const _ap=authorProfile(db,art.author);
   return{'@type':'Person',name:art.author,url:location.origin+'/penulis/'+taxSlug(art.author),
    ...(_ap.bio?{description:_ap.bio}:{}),...(_ap.web?{sameAs:[_ap.web]}:{}),
    ...(_ap.photo&&/^https:\/\//i.test(_ap.photo.src)?{image:_ap.photo.src}:{})}})():{'@type':'Organization',name:site},publisher:{'@type':'Organization',name:site,logo:{'@type':'ImageObject',url:location.origin+'/assets/logo-a.png'}}});
 doc.head.appendChild(ld);
 if(art.kind==='page'&&art.parent){const _anc2=pageAncestors(db,art.parent);
  if(_anc2.length){const bc=doc.createElement('script');bc.type='application/ld+json';
   bc.dataset.cmsPlugin='breadcrumb-schema';
   bc.textContent=JSON.stringify({'@context':'https://schema.org','@type':'BreadcrumbList',
    itemListElement:[{'@type':'ListItem',position:1,name:'Beranda',item:location.origin+'/'},
     ..._anc2.map((a,i)=>({'@type':'ListItem',position:i+2,name:a.title,item:location.origin+'/'+a.slug})),
     {'@type':'ListItem',position:_anc2.length+2,name:art.title||'',item:url}]});
   doc.head.appendChild(bc)}}}
 /* Selamatkan elemen plugin sebelum isi tengah tema dibuang */
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const main=buildArticleMain(doc,art,db);
 if(ads)main.querySelector('article').appendChild(ads); /* slot iklan ikut artikel */
 const footer=doc.querySelector('footer');
 /* Buang isi tengah tema (hero/promo/main/section), pertahankan
    header, footer, nav bawah, dan elemen plugin melayang/banner. */
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 /* Tautan jangkar header/footer menuju section beranda */
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  /* Daftar Isi + tautan jangkar di dalam isi artikel tetap di halaman
     ini; hanya jangkar header/footer tema yang menuju section beranda. */
  if(a.closest('.cms-toc,.cms-article-body'))return;
  const h=a.getAttribute('href');if(h&&h.length>1)a.setAttribute('href',CMS_BASE+h);
 });
 /* Dibuka langsung dengan #judul-bagian: lompat ke heading sesudah
    render (browser tidak bisa, heading baru dibuat renderer). */
 if(location.hash.length>1){
  let target=null;try{target=doc.getElementById(decodeURIComponent(location.hash.slice(1)))}catch(e){}
  if(target&&target.classList.contains('cms-body-heading')){
   const tid=target.id;
   /* Cari ulang di dokumen hidup: jalur tanpa tema menyalin DOM parsed. */
   setTimeout(()=>{const live=document.getElementById(tid);
    if(live)live.scrollIntoView({block:'start'})},60);
  }
 }
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}
/* ===== Arsip artikel publik /artikel: daftar terbit + cari + kategori.
   Slug artikel/blog dicadangkan untuk arsip ini di admin. ===== */
function publishedArticles(db){
 const now=Date.now();
 ((db&&db.articles)||[]).forEach(x=>{if(x&&typeof x==='object')x.author=articleAuthorFallback(db,x)});
 return ((db&&db.articles)||[]).filter(x=>x&&x.slug&&
  (x.s==='Terbit'||(x.s==='Terjadwal'&&x.schedRaw&&new Date(x.schedRaw).getTime()<=now)));
}
/* Label visual di atas kolom cari/kategori/urutan (bukan placeholder
   saja): placeholder hilang saat mengetik, label tetap terbaca. */
function labeledField(doc,labelText,control,flex){
 const wrap=doc.createElement('div');wrap.className='cms-field';
 wrap.setAttribute('style','display:flex;flex-direction:column;gap:6px;'+(flex||'flex:1 1 200px;min-width:min(200px,100%)'));
 const lab=doc.createElement('label');lab.htmlFor=control.id;lab.textContent=labelText;
 /* fix121 label filter tidak patah tengah kata (Kate/gori):
    satu baris utuh, tidak menyusut di baris sebaris kontrol. */
 lab.setAttribute('style','font-size:13px;font-weight:800;color:#33415e;letter-spacing:.01em;white-space:nowrap;flex:none');
 control.style.width='100%';control.style.boxSizing='border-box';control.style.flex='none';control.style.height='48px';
 wrap.appendChild(lab);wrap.appendChild(control);return wrap}
/* Badge artikel satu sistem beranda/arsip/detail: Unggulan + kategori
   (+ Terlindungi), teks/warna sama persis di semua tempat. */
function articleBadges(doc,x){
 const row=doc.createElement('div');row.className='cms-article-badges';
 row.setAttribute('style','display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px');
 const mk=(txt,bg,fg,cls)=>{const b=doc.createElement('span');b.textContent=txt;if(cls)b.className=cls;
  b.setAttribute('style','display:inline-block;padding:5px 11px;border-radius:999px;background:'+bg+';color:'+fg+';font-size:12px;font-weight:900');row.appendChild(b)};
 if(x.pin===1||x.pin===true||x.pin==='1')mk('Unggulan','#fff3c4','#7a5c00','cms-pin-badge');
 if(String(x.cat||'').trim())mk(String(x.cat).trim(),'#eef3ff','#0b1e3f','cms-cat-badge');
 if(x.passHash||x._pass||x.locked)mk('\uD83D\uDD12 Terlindungi','#fdecec','#8a1f1f','cms-lock-badge');
 return row.children.length?row:null}
/* Aside artikel populer/kategori/terbaru — dipakai arsip DAN detail
   artikel agar pembaca detail juga menemukan bacaan lain. */
function buildArticleAside(doc,db,excludeSlug){
 const allArts=publishedArticles(db);
 const cats=[...new Set(allArts.map(x=>String(x.cat||'').trim()).filter(Boolean))];
 const aside=doc.createElement('aside');aside.className='cms-archive-aside cms-article-aside';
 aside.setAttribute('aria-label','Artikel populer, kategori, artikel terbaru, dan jelajahi juga');
 aside.setAttribute('style','background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-fg,#fff);border-radius:22px;padding:24px;box-sizing:border-box;position:sticky;top:96px;align-self:start');
 /* fix126 sidebar tidak melompong: pencarian artikel di atas. */
 {const _sf=doc.createElement('form');_sf.className='cms-aside-search';_sf.method='get';_sf.action=CMS_BASE+'cari';
  _sf.setAttribute('role','search');_sf.setAttribute('style','margin:0 0 6px');
  const _sl=doc.createElement('label');_sl.htmlFor='cmsAsideQ';_sl.textContent='Cari artikel';
  _sl.setAttribute('style','display:block;font-weight:900;font-size:18px;color:var(--cms-tone-head,#ffd23f);margin:0 0 8px');
  const _si=doc.createElement('input');_si.id='cmsAsideQ';_si.type='search';_si.name='q';
  _si.placeholder='Kata kunci artikel…';_si.setAttribute('aria-label','Cari artikel');
  _si.setAttribute('style','width:100%;box-sizing:border-box;min-height:48px;padding:12px 16px;border:0;border-radius:14px;background:rgba(255,255,255,.92);color:#16233c;font:inherit;font-weight:600');
  _sf.appendChild(_sl);_sf.appendChild(_si);aside.appendChild(_sf)}
 const mkH=(txt)=>{const h=doc.createElement('h2');h.textContent=txt;
  h.setAttribute('style','margin:18px 0 8px;font-size:18px;color:var(--cms-tone-head,#ffd23f)');return h};
 const mkLink=(label,href,meta)=>{const a=doc.createElement('a');a.href=href;
  a.setAttribute('style','display:block;color:var(--cms-tone-fg,#fff);font-weight:700;text-decoration:none;border-top:1px solid rgba(127,127,127,.35);padding:9px 0;line-height:1.45');
  a.appendChild(doc.createTextNode(label));
  if(meta){const m=doc.createElement('span');m.textContent=' \u00B7 '+meta;
   m.setAttribute('style','color:var(--cms-tone-soft,#bcd0f2);font-size:13px;font-weight:600');a.appendChild(m)}
  return a};
 const others=allArts.filter(x=>String(x.slug||'').replace(/^\/+|\/+$/g,'').toLowerCase()!==String(excludeSlug||'').toLowerCase());
 const mkNote=(txt)=>{const n=doc.createElement('p');n.textContent=txt;
  n.setAttribute('style','margin:0;color:var(--cms-tone-soft,#bcd0f2);font-size:14px;line-height:1.6');return n};
 /* Bagian sidebar kosong TIDAK tampil ke publik: tanpa catatan
    "belum ada/baru satu" yang terasa halaman belum jadi. */
 const pop=[...others].sort((a,b)=>(parseInt(b.v,10)||0)-(parseInt(a.v,10)||0)).slice(0,4);
 if(pop.length){const h=mkH('Artikel Populer');h.style.marginTop='0';aside.appendChild(h);
  pop.forEach(x=>aside.appendChild(mkLink(x.t||'Artikel',CMS_BASE+String(x.slug).replace(/^\/+/,''),(x.v>0?x.v+'\u00D7 dibaca':x.cat||''))))}
 if(cats.length){aside.appendChild(mkH('Kategori'));
  cats.forEach(c=>{if(taxSlug(c))aside.appendChild(mkLink(c,CMS_BASE+'kategori/'+taxSlug(c),
   allArts.filter(x=>String(x.cat||'').trim()===c).length+' artikel'))})}
 const latest=[...others].sort((a,b)=>(articleDateMs(b.d)||0)-(articleDateMs(a.d)||0)).slice(0,3);
 if(latest.length){const _lh=mkH('Artikel Terbaru');if(!pop.length&&!cats.length)_lh.style.marginTop='0';aside.appendChild(_lh);
  latest.forEach(x=>aside.appendChild(mkLink(x.t||'Artikel',CMS_BASE+String(x.slug).replace(/^\/+/,''),articleDateLabel(x.d))))}
 {const _jh=mkH('Jelajahi juga');if(!pop.length&&!cats.length&&!latest.length)_jh.style.marginTop='0';aside.appendChild(_jh)}
 /* fix126 ikon Jelajahi seragam: panah sama warna aksen tema,
    bukan emoji acak (FAQ merah) yang tidak satu tone. */
 [['Katalog produk & layanan',CMS_BASE+'katalog'],['Testimoni pelanggan',CMS_BASE+'testimoni'],
  ['Galeri foto',CMS_BASE+'galeri'],['FAQ',CMS_BASE+'faq']].forEach(([label,href])=>{
   const a=mkLink('',href);
   const ic=doc.createElement('span');ic.className='cms-aside-icon';ic.setAttribute('aria-hidden','true');
   ic.textContent='\u2192';
   ic.setAttribute('style','display:inline-grid;place-items:center;width:26px;height:26px;margin-right:10px;border-radius:9px;background:rgba(127,127,127,.22);color:var(--cms-tone-head,#ffd23f);font-weight:900;vertical-align:-7px');
   a.appendChild(ic);a.appendChild(doc.createTextNode(label));aside.appendChild(a)});
 const _waA=String(((db&&db.settings)||{}).wa||'').replace(/[^0-9]/g,'');
 if(_waA.length>=9&&_waA.length<=15){const a=doc.createElement('a');
  a.href='https://wa.me/'+_waA;a.target='_blank';a.rel='noopener noreferrer';
  a.textContent='Chat via WhatsApp';
  a.className='cms-catalog-order cms-aside-wa';a.setAttribute('style','display:inline-block;margin-top:16px;padding:12px 20px;border-radius:999px;font-weight:900;text-decoration:none');
  aside.appendChild(a)}
 return aside}
function buildArchiveMain(doc,db,tax){
 const main=doc.createElement('main');main.className='cms-archive-main';
 main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 {const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
  bc.setAttribute('style','font-size:14px;color:#4d5f7d');
  const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
  b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
  bc.appendChild(doc.createTextNode(' › '));
  if(tax){const b2=doc.createElement('a');b2.href=CMS_BASE+'artikel';b2.textContent='Artikel';
  b2.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b2);
  bc.appendChild(doc.createTextNode(' › '))}
  const _bcTax=doc.createElement('span');
  _bcTax.textContent=tax?(tax.kind==='cari'?'Cari':(tax.kind==='kategori'?'Kategori':tax.kind==='penulis'?'Penulis':'Tag')+': '+tax.name):'Artikel';
  _bcTax.className='cms-breadcrumb-current';_bcTax.setAttribute('aria-current','page');_bcTax.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcTax);
  main.appendChild(bc)}
 const h1=doc.createElement('h1');
 h1.textContent=tax?(tax.kind==='cari'?'Cari di Situs':tax.kind==='kategori'?'Kategori: '+tax.name:tax.kind==='penulis'?'Penulis: '+tax.name:'Tag: #'+tax.name):'Artikel';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');
 main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent=tax?(tax.kind==='cari'?'Cari artikel dan halaman terbit di situs ini — ketik kata kunci, hasil langsung tampil.':tax.kind==='penulis'?('Semua artikel yang ditulis oleh '+tax.name+'.'):('Semua artikel '+(tax.kind==='kategori'?'dalam kategori ':'bertanda ')+tax.name+'.'))
  :'Artikel terbaru dari kami — cari judul, kategori, atau kata kunci.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 20px');main.appendChild(sub);
 if(tax&&tax.kind==='penulis'){const _prof=authorProfile(db,tax.name);
  if(_prof.bio||_prof.web||_prof.photo){
   const card=doc.createElement('div');card.className='cms-author-profile';
   card.setAttribute('style','display:flex;gap:16px;align-items:center;margin:0 0 22px;padding:20px;border:1px solid #e3e8f2;border-radius:18px;background:#f8fafc;box-sizing:border-box');
   if(_prof.photo){const im=doc.createElement('img');im.className='cms-author-photo';
    im.src=_prof.photo.src;im.alt=_prof.photo.alt||('Foto '+tax.name);im.loading='lazy';im.decoding='async';
    im.setAttribute('style','flex:0 0 72px;width:72px;height:72px;border-radius:50%;object-fit:cover;display:block');card.appendChild(im)}
   const tx=doc.createElement('div');
   if(_prof.bio){const bp=doc.createElement('p');bp.className='cms-author-bio';bp.textContent=_prof.bio;
    bp.setAttribute('style','color:#3d4c63;line-height:1.65;margin:0');tx.appendChild(bp)}
   if(_prof.web){const wl=doc.createElement('a');wl.className='cms-author-web';wl.href=_prof.web;
    wl.target='_blank';wl.rel='noopener noreferrer me';wl.textContent=_prof.web.replace(/^https?:\/\//i,'').replace(/\/$/,'');
    wl.setAttribute('style','display:inline-block;color:#7a5c00;font-weight:800;font-size:14px;margin-top:6px;text-decoration:none');tx.appendChild(wl)}
   card.appendChild(tx);main.appendChild(card)}}
 const tools=doc.createElement('div');tools.className='cms-archive-tools';
 tools.setAttribute('role','search');tools.setAttribute('aria-label','Pencarian dan kategori artikel');
 tools.setAttribute('style','display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px');
 const q=doc.createElement('input');q.id='cmsArchiveQ';q.type='search';
 q.placeholder=tax&&tax.kind==='cari'?'Cari artikel atau halaman…':'Cari artikel…';q.setAttribute('aria-label',tax&&tax.kind==='cari'?'Cari artikel atau halaman':'Cari artikel');
 q.setAttribute('style','flex:1 1 140px;min-width:min(140px,100%);box-sizing:border-box;padding:10px 14px;font-size:16px;min-height:44px;border:0;border-radius:14px;font:inherit;background:#eef3f8;color:#16233c');
 tools.appendChild(labeledField(doc,tax&&tax.kind==='cari'?'Cari di situs':'Cari artikel',q));
 const allArts=publishedArticles(db);
 const arts=[...(tax?tax.arts:allArts)].sort((a,b)=>((b.pin===1||b.pin===true||b.pin==='1')?1:0)-((a.pin===1||a.pin===true||a.pin==='1')?1:0));
 const cats=[...new Set(allArts.map(x=>String(x.cat||'').trim()).filter(Boolean))];
 if(!tax){const sel=doc.createElement('select');sel.id='cmsArchiveCat';sel.setAttribute('aria-label','Kategori artikel');
  sel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:9px 8px;border:1px solid #cfd9ea;border-radius:999px;font:inherit;font-size:16px;min-height:44px;background:#fff;color:#16233c');
  /* fix90 kategori artikel selalu tampil: artikel tanpa kategori
     tetap punya pilihan "Tanpa kategori" di dropdown, bukan hanya
     "Semua kategori" yang terasa tidak ada kategori. */
  const _noCat=allArts.filter(x=>!String(x.cat||'').trim()).length;
  [['','Semua kategori · '+allArts.length+' hasil'],
   ...cats.map(c=>[c,c+' · '+allArts.filter(x=>String(x.cat||'').trim()===c).length+' hasil']),
   ...(_noCat?[['__tanpa','Tanpa kategori · '+_noCat+' hasil']]:[])].forEach(([v,l])=>{
   const o=doc.createElement('option');o.value=v;o.textContent=l;sel.appendChild(o)});
  tools.appendChild(labeledField(doc,'Kategori',sel,'flex:1 1 260px;min-width:min(260px,100%)'))}
 if(!tax){const so=doc.createElement('select');so.id='cmsArchiveSort';so.setAttribute('aria-label','Urutan artikel');
  so.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
  [['terbaru','Urutan: Terbaru'],['unggulan','Urutan: Unggulan dulu'],['terlama','Urutan: Terlama'],['judul','Urutan: Judul A–Z']].forEach(([v,l])=>{
   const o=doc.createElement('option');o.value=v;o.textContent=l;so.appendChild(o)});
  tools.appendChild(labeledField(doc,'Urutan',so,'flex:0 1 220px;min-width:min(220px,100%)'))}
 /* fix90 pencarian + kategori artikel selalu tampil di daftar
    artikel walau baru 1 artikel (temuan publik daftar artikel
    tanpa pencarian/kategori); hanya disembunyikan bila memang
    belum ada artikel terbit sama sekali. */
 const _toolsRelevant=arts.length>0;
 if(!_toolsRelevant)tools.style.display='none';
 main.appendChild(tools);
 if(!tax&&_toolsRelevant){const sl=doc.createElement('p');sl.setAttribute('style','margin:0 0 14px;font-size:14px');
  const sa=doc.createElement('a');sa.href=CMS_BASE+'cari';sa.textContent='🔎 Cari artikel & halaman di seluruh situs →';
  sa.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');sl.appendChild(sa);
  if(catalogItems(db).length){const ka=doc.createElement('a');ka.href=CMS_BASE+'katalog';ka.textContent='🛍 Lihat katalog produk & layanan →';
   ka.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none;margin-left:16px');sl.appendChild(ka)}
  if(agendaItems(db).length){const aa=doc.createElement('a');aa.href=CMS_BASE+'agenda';aa.textContent='📅 Lihat agenda & acara →';
   aa.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none;margin-left:16px');sl.appendChild(aa)}
  if(faqItems(db).length){const fa=doc.createElement('a');fa.href=CMS_BASE+'faq';fa.textContent='❓ Lihat FAQ →';
   fa.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none;margin-left:16px');sl.appendChild(fa)}
  if(testiItems(db).length){const ta=doc.createElement('a');ta.href=CMS_BASE+'testimoni';ta.textContent='⭐ Lihat testimoni pelanggan →';
   ta.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none;margin-left:16px');sl.appendChild(ta)}
  if(galleryItems(db).length){const ga=doc.createElement('a');ga.href=CMS_BASE+'galeri';ga.textContent='🖼 Lihat galeri foto →';
   ga.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none;margin-left:16px');sl.appendChild(ga)}
  if(teamItems(db).length){const tma=doc.createElement('a');tma.href=CMS_BASE+'tim';tma.textContent='👥 Kenalan dengan tim kami →';
   tma.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none;margin-left:16px');sl.appendChild(tma)}
  if(portfolioItems(db).length){const pa=doc.createElement('a');pa.href=CMS_BASE+'portofolio';pa.textContent='🏆 Lihat portofolio proyek →';
   pa.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none;margin-left:16px');sl.appendChild(pa)}
  main.appendChild(sl)}
 const _fhArchive=doc.createElement('p');_fhArchive.id='cmsArchiveFilterHint';_fhArchive.className='cms-filter-hint';
 _fhArchive.textContent='Angka menunjukkan jumlah hasil.';
 _fhArchive.setAttribute('style','color:#4d5f7d;font-size:13px;line-height:1.55;margin:0 0 8px');main.appendChild(_fhArchive);
 const count=doc.createElement('p');count.id='cmsArchiveCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');count.tabIndex=-1;count.dataset.kind=tax?tax.kind:'';
 count.setAttribute('style','color:#4d5f7d;font-size:14px;margin:0 0 16px');main.appendChild(count);
 const grid=doc.createElement('div');grid.id='cmsArchiveGrid';
 grid.setAttribute('style',cardGridStyle(arts.length));
 arts.forEach((x,_ai3)=>{
  const _locked=!!(x.passHash||x._pass||x.locked);const _exRaw2=String(x.meta||'').trim()||plainBody(x.body).replace(/\s+/g,' ');const excerpt=_locked?'🔒 Konten dilindungi kata sandi — buka untuk memasukkan kata sandi.':cmsExcerpt(_exRaw2,160);
  const card=doc.createElement('article');const _pin=x.pin===1||x.pin===true||x.pin==='1';card.className='cms-archive-card'+(_pin?' cms-archive-card-pin':'');card.dataset.pin=_pin?'1':'0';
  const cardHref=CMS_BASE+String(x.slug).replace(/^\/+/,'');
  card.dataset.cat=String(x.cat||'').trim();
  card.dataset.title=String(x.t||'').toLowerCase();
  card.dataset.dateMs=String(articleDateMs(x.d)||0);
  card.dataset.search=(String(x.t||'')+' '+String(x.cat||'')+' '+String(x.tags||'')+' '+String(x.author||'')+' '+String(x._parent||'')+' subhalaman'+' '+String(x._type||'artikel')+' '+(_pin?'unggulan disematkan ':'')+(_locked?'terlindungi kata sandi ':excerpt+' '+plainBody(x.body).slice(0,2000))).toLowerCase();
  card.setAttribute('style','display:block;width:100%;max-width:560px;padding:24px;border:1px solid '+(_pin?'#f2b705':'#e3e8f2')+';border-radius:22px;background:#fff;color:#16233c;text-decoration:none;box-shadow:none;box-sizing:border-box;overflow:hidden');
  const _ai=articleImage(db,x.imgId)||nicheArticlePhoto(db);
  if(_ai){const ia=doc.createElement('a');ia.href=cardHref;ia.setAttribute('aria-label',x.t||'Artikel');ia.setAttribute('style','display:block;width:calc(100% + 48px);margin:-24px -24px 18px');
   const im=doc.createElement('img');im.src=_ai.src;im.alt=cmsArticleAlt(x,_ai.alt);im.loading=_ai3<3?'eager':'lazy';im.decoding='async';if(_ai3===0)im.setAttribute('fetchpriority','high');
   im.setAttribute('style','width:100%;max-width:none;height:190px;object-fit:cover;display:block;margin:0;border-radius:22px 22px 0 0');
   ia.appendChild(im);card.appendChild(ia)}
  else card.appendChild(fallbackCover(doc,x.t,x.cat||x._type,{href:cardHref,height:168,pad:24,radius:22,kicker:x._type||'Artikel',noTitle:true}));
  if(x._type&&x._type!=='Artikel'){const tb=doc.createElement('span');tb.className='cms-type-badge';tb.textContent=x._type;tb.setAttribute('style','display:inline-block;padding:5px 11px;border-radius:12px;background:#eef3ff;color:#0b1e3f;font-size:12px;font-weight:900;margin:0 6px 10px 0');card.appendChild(tb)}
  const _ab=articleBadges(doc,x);if(_ab)card.appendChild(_ab);
  const t=doc.createElement('a');t.textContent=x.t||'';t.href=cardHref;
  t.setAttribute('style','font-size:19px;line-height:1.35;color:#0b1e3f;font-weight:800;text-decoration:none;display:block');card.appendChild(t);
  const m=doc.createElement('div');
  m.setAttribute('style','color:#4d5f7d;font-size:13px;margin:10px 0');
  /* fix56 daftar artikel: Oleh penulis · tanggal Indonesia · dibaca,
     tanggal <time datetime> mesin-terbaca, bukan ISO mentah. */
  m.className='cms-archive-meta';
  if(x.author&&taxSlug(x.author)){m.appendChild(doc.createTextNode('Oleh '));
   const al=doc.createElement('a');al.className='cms-author-link';al.rel='author';
   al.href=CMS_BASE+'penulis/'+taxSlug(x.author);al.textContent=x.author;
   al.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');m.appendChild(al)}
  if(x.cat&&taxSlug(x.cat)){if(m.childNodes.length)m.appendChild(doc.createTextNode(' \u00b7 '));
   const cl=doc.createElement('a');cl.className='cms-cat-link';cl.href=CMS_BASE+'kategori/'+taxSlug(x.cat);
   cl.textContent=x.cat;cl.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');m.appendChild(cl)}
  const _dl=articleDateLabel(x.d);
  if(_dl){if(m.childNodes.length)m.appendChild(doc.createTextNode(' · '));
   const tm=doc.createElement('time');tm.className='cms-archive-date';
   if(/^\d{4}-\d{2}-\d{2}/.test(String(x.d||'')))tm.dateTime=String(x.d).slice(0,10);
   tm.textContent=_dl;m.appendChild(tm)}
  if(x.v>0)m.appendChild(doc.createTextNode((m.childNodes.length?' · ':'')+x.v+'× dibaca'));
  card.appendChild(m);
  if(excerpt){const p=doc.createElement('p');p.className='cms-archive-excerpt';p.textContent=excerpt;
   p.setAttribute('style','color:#47597a;line-height:1.65;margin:0');card.appendChild(p)}
  const more=doc.createElement('a');more.textContent=x._type==='Halaman'?'Buka halaman →':x._type==='Katalog'?'Lihat produk →':x._type==='Agenda'?'Lihat di agenda →':x._type==='FAQ'?'Lihat di FAQ →':x._type==='Testimoni'?'Lihat di testimoni →':x._type==='Galeri'?'Lihat di galeri →':x._type==='Tim'?'Lihat di tim kami →':x._type==='Portofolio'?'Lihat di portofolio →':'Baca artikel →';more.href=cardHref;
  more.setAttribute('style','color:#7a5c00;font-weight:800;margin-top:14px;display:inline-block;text-decoration:none');card.appendChild(more);
  grid.appendChild(card);
 });
 /* Aside selalu ada & berguna (1 artikel maupun banyak): artikel
    populer (views), kategori + jumlah, artikel terbaru, tautan
    katalog/testimoni/WA. Desktop dua kolom, HP bertumpuk di bawah
    grid — tidak ada ruang kosong menggantung di samping kartu. */
 if(arts.length){
  if(!doc.getElementById('cms-archive-layout-style')){const ls=doc.createElement('style');ls.id='cms-archive-layout-style';
   ls.textContent='.cms-archive-layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:18px;align-items:start}'
   +'.cms-archive-layout #cmsArchiveGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr));gap:16px;max-width:none}'
   +'@media(max-width:900px){.cms-archive-layout{grid-template-columns:1fr}}';
   doc.head.appendChild(ls)}
  const wrap=doc.createElement('div');wrap.className='cms-archive-layout';
  const aside=doc.createElement('aside');aside.className='cms-archive-aside';
  aside.setAttribute('aria-label','Artikel populer dan kategori');
  aside.setAttribute('style','background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-fg,#fff);border-radius:22px;padding:24px;box-sizing:border-box;position:sticky;top:96px;align-self:start');
 /* fix126 sidebar tidak melompong: pencarian artikel di atas. */
 {const _sf=doc.createElement('form');_sf.className='cms-aside-search';_sf.method='get';_sf.action=CMS_BASE+'cari';
  _sf.setAttribute('role','search');_sf.setAttribute('style','margin:0 0 6px');
  const _sl=doc.createElement('label');_sl.htmlFor='cmsAsideQ';_sl.textContent='Cari artikel';
  _sl.setAttribute('style','display:block;font-weight:900;font-size:18px;color:var(--cms-tone-head,#ffd23f);margin:0 0 8px');
  const _si=doc.createElement('input');_si.id='cmsAsideQ';_si.type='search';_si.name='q';
  _si.placeholder='Kata kunci artikel…';_si.setAttribute('aria-label','Cari artikel');
  _si.setAttribute('style','width:100%;box-sizing:border-box;min-height:48px;padding:12px 16px;border:0;border-radius:14px;background:rgba(255,255,255,.92);color:#16233c;font:inherit;font-weight:600');
  _sf.appendChild(_sl);_sf.appendChild(_si);aside.appendChild(_sf)}
  const mkH=(txt)=>{const h=doc.createElement('h2');h.textContent=txt;
   h.setAttribute('style','margin:18px 0 8px;font-size:18px;color:var(--cms-tone-head,#ffd23f)');return h};
  const mkLink=(label,href,meta)=>{const a=doc.createElement('a');a.href=href;
   a.setAttribute('style','display:block;color:var(--cms-tone-fg,#fff);font-weight:700;text-decoration:none;border-top:1px solid rgba(127,127,127,.35);padding:9px 0;line-height:1.45');
   a.appendChild(doc.createTextNode(label));
   if(meta){const m=doc.createElement('span');m.textContent=' · '+meta;
    m.setAttribute('style','color:var(--cms-tone-soft,#bcd0f2);font-size:13px;font-weight:600');a.appendChild(m)}
   return a};
  const pop=[...allArts].sort((a,b)=>(parseInt(b.v,10)||0)-(parseInt(a.v,10)||0)).slice(0,4);
  if(pop.length){const h=mkH('Artikel Populer');h.style.marginTop='0';aside.appendChild(h);
   pop.forEach(x=>aside.appendChild(mkLink(x.t||'Artikel',CMS_BASE+String(x.slug).replace(/^\/+/,''),(x.v>0?x.v+'× dibaca':x.cat||''))))}
  if(cats.length){aside.appendChild(mkH('Kategori'));
   cats.forEach(c=>{if(taxSlug(c))aside.appendChild(mkLink(c,CMS_BASE+'kategori/'+taxSlug(c),
    allArts.filter(x=>String(x.cat||'').trim()===c).length+' artikel'))})}
  const latest=[...allArts].sort((a,b)=>(articleDateMs(b.d)||0)-(articleDateMs(a.d)||0)).slice(0,3);
  if(latest.length&&allArts.length>1){aside.appendChild(mkH('Artikel Terbaru'));
   latest.forEach(x=>aside.appendChild(mkLink(x.t||'Artikel',CMS_BASE+String(x.slug).replace(/^\/+/,''),articleDateLabel(x.d))))}
  aside.appendChild(mkH('Jelajahi juga'));
  [['Katalog produk & layanan',CMS_BASE+'katalog'],['Testimoni pelanggan',CMS_BASE+'testimoni'],
   ['Galeri foto',CMS_BASE+'galeri'],['FAQ',CMS_BASE+'faq']].forEach(([label,href])=>{
    const a=mkLink('',href);
    const ic=doc.createElement('span');ic.className='cms-aside-icon';ic.setAttribute('aria-hidden','true');
    ic.textContent='\u2192';
    ic.setAttribute('style','display:inline-grid;place-items:center;width:26px;height:26px;margin-right:10px;border-radius:9px;background:rgba(127,127,127,.22);color:var(--cms-tone-head,#ffd23f);font-weight:900;vertical-align:-7px');
    a.appendChild(ic);a.appendChild(doc.createTextNode(label));aside.appendChild(a)});
  const _waA=String(((db&&db.settings)||{}).wa||'').replace(/[^0-9]/g,'');
  if(_waA.length>=9&&_waA.length<=15){const a=doc.createElement('a');
   a.href='https://wa.me/'+_waA;a.target='_blank';a.rel='noopener noreferrer';
   a.textContent='Chat via WhatsApp →';
   a.className='cms-catalog-order cms-aside-wa';a.setAttribute('style','display:inline-block;margin-top:16px;padding:12px 20px;border-radius:999px;font-weight:900;text-decoration:none');
   aside.appendChild(a)}
  wrap.appendChild(grid);wrap.appendChild(aside);main.appendChild(wrap);
 }else main.appendChild(grid);
 const empty=doc.createElement('p');empty.id='cmsArchiveEmpty';
 /* Ikon ✎ sama seperti empty-state Artikel di admin: kotak navy, emas. */
 const _eIcon=doc.createElement('span');_eIcon.setAttribute('aria-hidden','true');_eIcon.textContent='✎';
 _eIcon.setAttribute('style','display:grid;place-items:center;width:52px;height:52px;margin:0 auto 14px;border-radius:16px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-size:25px;line-height:1;font-weight:700;text-shadow:none;box-shadow:none');
 empty.appendChild(_eIcon);
 const _eText=doc.createElement('span');
 _eText.textContent=arts.length?(tax&&tax.kind==='cari'?'Tidak ada hasil — coba kata kunci lain.':'Tidak ada artikel — coba kata atau kategori lain.')
  :'Belum ada artikel terbit. Artikel pertama akan tampil di sini.';
 empty.appendChild(_eText);
 empty.setAttribute('style','display:none;color:#4d5f7d;background:#fbfcff;border:1.5px dashed #b9c7de;border-radius:22px;padding:36px 22px;text-align:center;line-height:1.65');
 if(!arts.length)empty.style.display='block';
 main.appendChild(empty);
 const pager=doc.createElement('nav');pager.id='cmsArchivePager';
 pager.setAttribute('aria-label','Halaman arsip artikel');
 pager.setAttribute('style','display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:28px');
 main.appendChild(pager);
 return main;
}
/* Pencarian publik global /cari?q= : artikel terbit + halaman terbit.
   Draf/terjadwal belum waktunya tidak pernah ikut tampil. */
function searchItems(db){
 const arts=publishedArticles(db||{}).map(x=>({...x,_type:'Artikel'}));
 const pages=((db&&db.pages)||[]).filter(p=>Array.isArray(p)&&p[2]==='Terbit'&&p[1])
  .map(p=>{const _par=p[6]?((db.pages||[]).find(x=>Array.isArray(x)&&String(x[1]||'').replace(/^\/+|\/+$/g,'')===p[6])||[])[0]||'':'';
   return{t:p[0],slug:String(p[1]).replace(/^\/+/,''),body:p[3]||'',meta:p[4]||'',_pass:!!p[5],_type:'Halaman',_parent:_par}});
 /* fix136 pencarian situs mengindeks SKU + batas booking +
    kedaluwarsa katalog, sama seperti yang tampil di detail. */
 const prods=catalogItems(db||{}).map(x=>{const _sku=x.sku||DEMO_SKU[x.name]||'',
  _bd=x.bookingDeadline||DEMO_BOOKING_DEADLINE[x.name]||'',
  _ex=x.expiryDate||DEMO_EXPIRY_DATE[x.name]||'';
  return{t:x.name,slug:'katalog/'+x.slug,
   body:(x.desc||'')+' '+fmtRpFront(x.promo||x.price)+(x.unit||'')
    +(_sku?' SKU '+_sku:'')+(_bd?' batas booking '+_bd+' '+catalogDateLabel(_bd):'')
    +(_ex?' tanggal kedaluwarsa '+_ex+' '+catalogDateLabel(_ex):''),
   meta:(x.desc||'')+(_sku?' SKU: '+_sku+'.':''),cat:x.cat||'',_type:'Katalog'}});
 const evs=agendaItems(db||{}).map(x=>({t:x.title,slug:'agenda',body:(x.desc||'')+' '+evFrontDateLabel(db,x)+' '+(x.loc||'')+' '+(x.priceMode==='Berbayar'?fmtRpFront(x.price):x.priceMode),meta:x.desc||'',cat:x.cat||'',_type:'Agenda'}));
 const faqs=faqItems(db||{}).map(x=>({t:x.q,slug:'faq',body:x.a,meta:x.a.slice(0,150),cat:x.cat||'',_type:'FAQ'}));
 const testis=testiItems(db||{}).map(x=>({t:'Testimoni '+x.name+' ('+x.rating+' bintang)',slug:'testimoni/'+x.slug,body:x.text+' '+(x.role||''),meta:x.text.slice(0,150),cat:x.cat||'',_type:'Testimoni'}));
 const gals=galleryItems(db||{}).map(x=>({t:x.title,slug:'galeri',body:x.caption||'',meta:(x.caption||'').slice(0,150),cat:x.cat||'',_type:'Galeri'}));
 const tims=teamItems(db||{}).map(x=>({t:x.name+' — '+x.role,slug:'tim',body:(x.bio||'')+' '+(x.exp||''),meta:(x.bio||x.role).slice(0,150),cat:x.cat||'',_type:'Tim'}));
 const portos=portfolioItems(db||{}).map(x=>({t:x.title,slug:'portofolio',body:(x.desc||'')+' '+(x.result||'')+' '+(x.client||'')+' '+(x.loc||'')+' '+(x.year||''),meta:(x.desc||x.result||'').slice(0,150),cat:x.cat||'',_type:'Portofolio'}));
 return [...arts,...pages,...prods,...evs,...faqs,...testis,...gals,...tims,...portos]}
function archiveTax(db){
 const a=window.__cmsArchive;
 if(a&&typeof a==='object'&&a.kind==='cari')return{kind:'cari',slug:'',name:'',arts:searchItems(db||{})};
 if(!a||typeof a!=='object'||!a.kind||!a.slug)return null;
 const found=taxOf(db||{},a.kind,a.slug);
 return found?{kind:a.kind,slug:a.slug,name:found.name,arts:found.arts}:null}
function applyArchiveToDoc(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const tax=archiveTax(db||{});
 const basePath=tax?(tax.kind==='cari'?'/cari':'/'+tax.kind+'/'+tax.slug):'/artikel';
 const headName=tax?(tax.kind==='cari'?'Cari':tax.kind==='kategori'?'Kategori: '+tax.name:tax.kind==='penulis'?'Penulis: '+tax.name:'Tag: #'+tax.name):'Artikel';
 let _page=1;try{_page=Math.max(1,parseInt(new URLSearchParams(location.search).get('halaman'),10)||1)}catch(e){}
 const _totalPages=Math.max(1,Math.ceil((tax?tax.arts.length:publishedArticles(db||{}).length)/archivePerPage(db)));
 if(_page>_totalPages)_page=_totalPages;
 const url=location.origin+basePath+(_page>1?'?halaman='+_page:'');
 const ti=doc.querySelector('title');if(ti)ti.textContent=headName+' — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content',tax?(tax.kind==='cari'?('Cari artikel dan halaman di '+site+'.'):tax.kind==='penulis'?('Artikel yang ditulis oleh '+tax.name+' di '+site+'.'):('Artikel '+(tax.kind==='kategori'?'kategori ':'bertanda ')+tax.name+' di '+site+'.'))
  :'Daftar artikel terbaru '+site+' — cari judul, kategori, atau kata kunci.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url);
 /* rel prev/next paginasi arsip (jumlah per halaman dari Pengaturan) */
 const _pageUrl=n=>location.origin+basePath+(n>1?'?halaman='+n:'');
 if(_page>1){const l=doc.createElement('link');l.rel='prev';l.href=_pageUrl(_page-1);doc.head.appendChild(l)}
 if(_page<_totalPages){const l=doc.createElement('link');l.rel='next';l.href=_pageUrl(_page+1);doc.head.appendChild(l)}
 if(tax&&tax.kind==='cari')applyRobotsMeta(doc,db,siteNoindex(db)?'noindex,nofollow':'noindex,follow');
 const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='archive-schema';
 ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':tax&&tax.kind==='cari'?'SearchResultsPage':'CollectionPage',
  name:headName+' — '+site,url:url,isPartOf:{'@type':'WebSite',name:site,url:location.origin+'/'}});
 doc.head.appendChild(ld);
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const main=buildArchiveMain(doc,db||{},tax);
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 /* Panel global di atas main dibuang: katalog punya panel sendiri
    sesudah grid, tidak mendorong produk. Bar statis tetap di atas. */
 doc.querySelectorAll('.cms-global-cart,.cms-home-cart').forEach(el=>el.remove());
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');if(h&&h.length>1)a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}

/* ===== Katalog publik /katalog: produk & layanan + harga dari menu
   Katalog admin. Semua niche: menu kuliner, layanan bengkel, harga
   barbershop, produk toko. Item Sembunyi tidak tampil; Habis tombol
   pesan mati; pesan per item atau keranjang multi-item checkout satu
   pesan WhatsApp bisnis. Keranjang milik pengunjung (localStorage
   browsernya sendiri, kunci terpisah dari data CMS). ===== */
const fmtRpFront=n=>'Rp'+Math.round(Number(n)||0).toLocaleString('id-ID');
function catalogDateNorm(v){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v||'').trim());
 if(!m)return'';const y=+m[1],mo=+m[2],d=+m[3];if(y<2000||y>2100)return'';
 const dt=new Date(Date.UTC(y,mo-1,d));
 return dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d?String(v).trim():''}
function catalogDateLabel(v){const s=catalogDateNorm(v);if(!s)return'';
 try{return new Intl.DateTimeFormat('id-ID',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'})
  .format(new Date(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10),12)))}catch(e){return s}}
function catalogDateNote(v,kind){const s=catalogDateNorm(v);if(!s)return'';
 const today=new Date();const t=Date.UTC(today.getFullYear(),today.getMonth(),today.getDate());
 const days=Math.round((Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))-t)/86400000);
 if(days<0)return kind==='booking'?' — batas booking sudah lewat, hubungi admin untuk jadwal/paket terbaru.'
  :' — tanggal sudah lewat, hubungi admin sebelum memesan.';
 if(days<=30)return ' — tinggal '+days+' hari lagi.';
 return ''}
/* fix137 hitung jam mulai terakhir dari durasi katalog. */
function bookingTimeNorm(v){const m=/^(\d{1,2})[.:](\d{2})$/.exec(String(v||'').trim());
 if(!m)return'';const h=+m[1],mi=+m[2];if(h>23||mi>59)return'';
 return String(h).padStart(2,'0')+'.'+String(mi).padStart(2,'0')}
function bookingTimeMin(v){const t=bookingTimeNorm(v);return t?(+t.slice(0,2))*60+(+t.slice(3)):null}
function bookingMinTime(n){n=((Math.round(n)%1440)+1440)%1440;
 return String(Math.floor(n/60)).padStart(2,'0')+'.'+String(n%60).padStart(2,'0')}
function durationMaxMinutes(v){const nums=String(v||'').match(/\d+(?:[.,]\d+)?/g);
 if(!nums||!/menit/i.test(String(v||'')))return null;
 const m=Math.max(...nums.map(x=>parseFloat(x.replace(',','.'))));
 return Number.isFinite(m)&&m>0&&m<=1440?Math.ceil(m):null}
/* fix139 rentang durasi gaya + durasi komponen paket satu sumber
   katalog: Potong Rambut = rentang gaya Fade/Undercut/Pompadour/
   Buzz Cut (15–60 menit), bukan 30–45 yang menyangkal kartu gaya. */
function durationRangeMinutes(v){const nums=String(v||'').match(/\d+(?:[.,]\d+)?/g);
 if(!nums||!/menit/i.test(String(v||'')))return null;
 const vals=nums.map(x=>parseFloat(x.replace(',','.'))).filter(x=>Number.isFinite(x)&&x>0&&x<=1440);
 if(!vals.length)return null;
 return{min:Math.floor(Math.min(...vals)),max:Math.ceil(Math.max(...vals))}}
function packageComponentDuration(db,name){
 const norm=v=>String(v||'').toLowerCase().replace(/\s*\(termasuk paket\)\s*/g,'').replace(/\s+/g,' ').trim();
 const alias={'potong rambut semua gaya':'potong rambut','hair wash premium':'hair wash',
  'coloring rambut':'coloring','cat rambut':'coloring','hot towel':'hot towel shave'};
 const extra={'styling pomade':'5–10 menit','pijat kepala relaksasi':'15–20 menit',
  'pijat ringan':'10–15 menit','konsultasi gaya & perawatan di rumah':'5–10 menit','ganti oli mesin':'30–45 menit',
  'cek filter dan busi':'10–15 menit','cek tekanan ban':'5–10 menit',
  'cek air radiator':'5–10 menit','servis ringan':'45–60 menit',
  'tune-up injeksi':'60–90 menit','cek rem dan kaki-kaki':'30–45 menit',
  'cek kelistrikan dasar':'15–30 menit','cuci mobil':'20–30 menit',
  'bersihkan filter udara':'10–15 menit'};
 const key=alias[norm(name)]||norm(name);
 const hit=catalogItems(db).find(y=>norm(y.name)===key);
 return (hit&&hit.duration)||extra[norm(name)]||''}
/* fix150 penjelasan durasi paket SPESIFIK isi paket itu sendiri,
   bukan contoh generik: contoh proses bersamaan hanya disebut
   bila komponennya memang ada di paket (coloring+pijat hanya
   Premium; Rapi = hair wash sesudah potong + styling finishing;
   Gentleman = hot towel persiapan cukur jenggot; paket servis =
   rangkaian cek dalam satu kunjungan servis). Paket lain disebut
   nama komponen aslinya, tanpa mengarang proses di luar isinya. */
/* fix151 masa berlaku paket jelas satu kunjungan: batas
   penukaran 30 hari sejak booking dikonfirmasi admin berbeda
   dari hari pemakaian; semua isi dipakai sekaligus dalam
   1 kunjungan, tidak bisa dipecah. Rumusan demo lama yang
   ambigu dinormalkan saat tampil, edit pemilik lain utuh. */
function packageValidityLabel(x){
 const v=String((x&&x.packageValidity)||'').trim();
 if(/^Berlaku 30 hari sejak booking pertama; (dipakai|dikerjakan) dalam 1 kunjungan/.test(v)){
  const servis=/servis|kendaraan/i.test(v+' '+((x&&x.packagePersons)||''));
  return 'Batas penukaran maks 30 hari sejak booking dikonfirmasi admin. Semua isi '
   +(servis?'dikerjakan':'dipakai')+' sekaligus dalam 1 kunjungan'
   +(servis?' servis':'')+' pada hari yang dipilih; tidak bisa dipecah ke hari lain atau '
   +(servis?'kendaraan':'orang')+' lain.'+(/garansi servis/i.test(v)?' Garansi servis 7 hari kalender.':'')}
 return v}
function packageComponentsLabel(x){
 let v=String((x&&x.packageComponents)||'').trim();
 const oldGent='Potong rambut — Rp35.000\nHair wash — Rp15.000\nCukur jenggot — Rp25.000\nHot towel — Rp20.000\nStyling pomade — Rp10.000';
 if(x&&x.name==='Paket Gentleman'&&v===oldGent)
  v+='\nPijat ringan (termasuk paket) — Rp0\nKonsultasi gaya & perawatan di rumah (termasuk paket) — Rp0';
 return v}
/* fix152 isi paket SATU sumber katalog: daftar isi diturunkan
   dari packageComponents item itu; komponen yang berupa paket
   lain (Paket Gentleman di Premium, Servis ringan/Paket Ringan
   di Lengkap) dibuka rincian isinya, bukan ditulis "Semua isi
   ...". Dipakai kartu paket beranda, sidebar, spesifikasi,
   daftar Yang Anda dapat, dan syarat paket agar beranda/detail
   selalu sama persis. Struktur paket seragam: paket tanpa
   specContents/specUsage tetap dapat Isi + Cara booking dari
   komponennya sendiri. */
function packageComponentRows(x){
 const v=packageComponentsLabel(x)||String((DEMO_PACKAGE_TERMS[x&&x.name]||{}).packageComponents||'').trim();
 return v.split(/\n|;/).map(t=>t.trim()).filter(Boolean).map(t=>{
  const m=t.match(/^(.*?)[—–-]\s*Rp\s*([0-9.]+)\s*$/i);
  return m?{name:m[1].trim(),price:parseInt(m[2].replace(/\./g,''),10)||0,explicit:true}:{name:t,price:0}})}
function packageContentsList(db,x,seen){
 const norm=v=>String(v||'').toLowerCase().replace(/\s+/g,' ').trim();
 const alias={'servis ringan':'paket ringan'};
 const rows=packageComponentRows(x);
 if(!rows.length){
  const c=String((x&&x.specContents)||(DEMO_SPECS[x&&x.name]||{}).specContents||'').trim();
  return c?c.split(/[;\n]/).map(t=>t.trim()).filter(Boolean):[]}
 const items=catalogItems(db||{});
 const out=[];
 rows.forEach(r=>{
  const key=alias[norm(r.name)]||norm(r.name);
  const hit=items.find(y=>norm(y.name)===key&&norm(y.name)!==norm(x&&x.name));
  const hitRows=hit?packageComponentRows(hit):[];
  if(hit&&hitRows.length&&!(seen&&seen.has(key))){
   const next=new Set(seen||[]);next.add(norm(x&&x.name));next.add(key);
   out.push(...packageContentsList(db,hit,next))}
  else out.push(r.name)});
 return out}
function packageContentsText(db,x){return packageContentsList(db,x).join('; ')}
function packageUsageText(db,x){
 const u=String((x&&x.specUsage)||(DEMO_SPECS[x&&x.name]||{}).specUsage||'').trim();
 if(u)return u;
 const isi=packageContentsList(db,x);
 if(!isi.length)return '';
 return 'Urutan: booking atau pesan dulu via WhatsApp agar jadwal dan isi paket disiapkan. '
  +'Semua isi paket ('+isi.join(', ')+') dipakai sekaligus sesuai masa berlaku paket; '
  +'jadwal pasti dikonfirmasi admin. Peringatan: sampaikan kebutuhan khusus, alergi, atau pantangan sebelum mulai.'}
function packageDurationNote(x,rows,durs,totalShorter){
 const names=rows.map(r=>String(r.name||'').toLowerCase());
 const has=re=>names.some(n=>re.test(n));
 const total='Total paket '+x.duration;
 if(!totalShorter)return total+' mengikuti durasi paket di katalog';
 if(has(/coloring|cat rambut/)&&has(/pijat/))
  return total+' karena coloring menunggu meresap sambil pijat kepala'
   +(has(/gentleman|hot towel/)?' dan rangkaian Paket Gentleman (potong, hair wash, cukur jenggot hot towel, styling)':'')
   +', bukan penjumlahan penuh semua komponen';
 if(has(/hot towel/)&&has(/cukur jenggot/))
  return total+' karena hot towel adalah persiapan cukur jenggot dalam satu rangkaian'
   +(has(/hair wash/)?', hair wash sesudah potong':'')
   +(has(/styling/)?' dan styling pomade sebagai finishing':'')
   +(has(/pijat ringan/)?'; pijat ringan termasuk paket':'')
   +(has(/konsultasi/)?' dan konsultasi gaya & perawatan di rumah termasuk paket':'')
   +', bukan penjumlahan penuh semua komponen';
 if(has(/potong/)&&has(/hair wash/)&&has(/styling/))
  return total+' sebagai patokan satu kunjungan: hair wash sesudah potong,'
   +' lalu styling pomade sebagai finishing; durasi potong mengikuti gaya terpilih,'
   +' bukan penjumlahan penuh semua komponen';
 if(has(/oli|servis|tune-up|rem|kaki-kaki|kelistrikan|radiator|filter|busi|ban/))
  return total+' karena '+rows.map(r=>r.name.toLowerCase()).join(', ')
   +' dikerjakan berurutan dalam satu kunjungan servis,'
   +' bukan penjumlahan penuh semua komponen';
 return total+' karena komponen paket ini ('+rows.map(r=>r.name).join(', ')
  +') dikerjakan dalam satu rangkaian kunjungan, bukan penjumlahan penuh semua komponen'}
function bookingLastStart(x){if(!x)return null;
 const close=bookingTimeNorm(x.bookingCloseTime||(DEMO_BOOKING_RULES[x.name]||{}).bookingCloseTime);
 const cap=bookingTimeNorm(x.bookingLastStartCap||(DEMO_BOOKING_RULES[x.name]||{}).bookingLastStartCap);
 const dur=durationMaxMinutes(x.duration||DEMO_DURATION[x.name]);
 if(!close||!dur)return null;
 const byDurMin=bookingTimeMin(close)-dur;let last=byDurMin;const capMin=bookingTimeMin(cap);
 if(capMin!=null)last=Math.min(last,capMin);
 if(last<0)return null;
 return{last:bookingMinTime(last),close,cap,dur,finish:bookingMinTime(last+dur),
  byDur:bookingMinTime(byDurMin),cappedBy:(capMin!=null&&capMin<byDurMin)?'cap':(capMin!=null&&capMin===byDurMin)?'equal':'duration'}}
/* fix143 penjelasan batas booking umum vs selesai maks: jam
   mulai terakhir 20.30 adalah batas booking umum toko, BUKAN
   hasil tutup dikurangi durasi (Buzz Cut tanpa batas umum bisa
   mulai 21.35). Hanya layanan panjang (Premium 19.30) yang
   mulai terakhirnya dihitung dari tutup-durasi karena lebih
   awal dari batas umum. Selesai maks = mulai + durasi terpanjang. */
function bookingLastStartNote(ls,bare){
 if(!ls)return '';
 const head=bare?ls.last+' WIB':'Mulai terakhir '+ls.last+' WIB';
 if(ls.cap&&ls.cappedBy==='cap')
  return head+' = batas booking umum toko (bukan dihitung dari durasi; tanpa batas umum bisa mulai '
   +ls.byDur+' WIB dari tutup '+ls.close+' dikurangi durasi terpanjang '+ls.dur
   +' menit), selesai maks '+ls.finish+' WIB, tutup '+ls.close+' WIB';
 /* fix154 hasil tutup-durasi bisa SAMA PERSIS batas umum
    (Gentleman 22.00-90=20.30=batas umum): redaksinya sama
    persis, bukan lebih awal. */
 if(ls.cap&&ls.cappedBy==='equal')
  return head+' dihitung dari tutup '+ls.close+' dikurangi durasi terpanjang '+ls.dur
   +' menit, sama persis dengan batas booking umum '+ls.cap+' WIB, selesai maks '+ls.finish+' WIB';
 if(ls.cap)
  return head+' dihitung dari tutup '+ls.close+' dikurangi durasi terpanjang '+ls.dur
   +' menit, lebih awal dari batas booking umum '+ls.cap+' WIB, selesai maks '+ls.finish+' WIB';
 return head+' dihitung dari tutup '+ls.close+' dikurangi durasi terpanjang '+ls.dur
  +' menit, selesai maks '+ls.finish+' WIB'}
/* fix149 baris durasi kartu ringkas satu format untuk semua
   layanan/paket: durasi + mulai terakhir saja. Penjelasan batas
   booking umum vs hitungan tutup-durasi dan selesai maks tetap
   lengkap di detail/FAQ (bookingLastStartNote), tidak diulang
   tebal di setiap kartu katalog/beranda/terkait/daftar harga.
   fix155 kartu paket/layanan tetap ringkas tetapi dasar mulai
   terakhirnya jelas dalam kurung singkat, karena jam yang sama
   bisa berasal dari dasar berbeda: Rapi 20.30 = batas booking
   umum toko, Gentleman 20.30 = tutup-durasi terpanjang yang
   kebetulan sama batas umum, Premium 19.30 = tutup-durasi
   terpanjang lebih awal dari batas umum. Tanpa dasar ini kartu
   mudah disalahartikan sebagai hitungan durasi semua. */
function bookingLastStartShort(ls){
 if(!ls)return '';
 const basis=(ls.cap&&ls.cappedBy==='cap')?'batas booking umum toko'
  :(ls.cap&&ls.cappedBy==='equal')
   ?'tutup '+ls.close+' \u2212 durasi terpanjang = batas umum'
   :'tutup '+ls.close+' \u2212 durasi terpanjang';
 return 'Mulai terakhir '+ls.last+' WIB ('+basis+')'}
/* fix156 kartu paket: durasi yang tampil adalah durasi paket
   keseluruhan satu rangkaian, BUKAN penjumlahan durasi tiap
   komponen (komponen bisa bersamaan/berurutan dalam satu
   kunjungan; penjelasan spesifik per paket tetap di detail).
   Keterangan ringkas ini tampil di kartu katalog/beranda/
   terkait/daftar harga agar tidak disalahartikan sejak kartu;
   layanan satuan tidak diberi keterangan paket. */
function packageDurationCardNote(x){
 if(!x)return '';
 const isPaket=/paket|bundel/i.test(String(x.name||'')+' '+String(x.cat||''))
  ||String(x.unit||'').trim().toLowerCase()==='/paket';
 if(!isPaket||packageComponentRows(x).length<2)return '';
 return 'durasi paket keseluruhan, bukan jumlah durasi komponen'}
/* fix144 akar katalog gagal dimuat: _isStyleRange/_stylePrices
   hanya didefinisikan di detail, tetapi dipakai kartu katalog/
   beranda/daftar harga -> ReferenceError menjatuhkan seluruh
   halaman katalog. Satu helper dipakai semua tempat. */
function styleRangeFor(db,x){
 const styles=(x&&x.name==='Potong Rambut')
  ?catalogItems(db||{}).filter(y=>/^Potong (Fade|Undercut|Pompadour|Buzz Cut)$/.test(y.name)):[];
 const prices=styles.map(y=>y.promo||y.price);
 return{styles,prices,isRange:styles.length>1&&Math.min(...prices)<Math.max(...prices)}}
function bookingMaxQty(x){const cap=x&&x.maxPersons!==''&&x.maxPersons!=null
  ?Math.min(99,Math.max(1,Math.round(Number(x.maxPersons)||99))):99;
 const stock=x&&(x.stockQty===''||x.stockQty==null)?99
  :Math.min(99,Math.max(1,Math.round(Number(x.stockQty)||99)));
 return Math.min(cap,stock)}
/* fix138 hemat komponen sinkron katalog: harga komponen yang
   namanya sama/alias item katalog diambil dari katalog saat ini
   (promo menang), bukan angka lama di teks komponen; komponen
   tanpa item katalog (styling/pijat) memakai harga tertulis.
   fix153 metode hitung hemat SAMA untuk semua paket: semua
   komponen dihitung dari harga satuan lepas. Komponen yang
   berupa paket lain (Paket Gentleman di Premium, Servis
   ringan/Paket Ringan di Lengkap) dibuka total satuan isinya
   secara rekursif, BUKAN harga paketnya — sebelumnya Premium
   memakai harga paket Gentleman Rp75.000 (total Rp185.000,
   hemat Rp65.000) sedangkan Rapi/Gentleman memakai satuan
   lepas; kini Premium Rp105.000+Rp85.000+Rp25.000=Rp215.000,
   hemat Rp95.000, metode yang sama persis. */
function packageSatuanTotal(db,x,seen){
 return packageComponentRows(x).reduce((a,r)=>
  a+syncPackageComponentPrice(db,r.name,r.price,seen),0)}
function syncPackageComponentPrice(db,name,fallback,seen){
 const norm=v=>String(v||'').toLowerCase().replace(/\s+/g,' ').trim();
 const alias={'potong rambut semua gaya':'potong rambut','hair wash premium':'hair wash',
  'coloring rambut':'coloring','cat rambut':'coloring','servis ringan':'paket ringan'};
 const key=alias[norm(name)]||norm(name);
 const hit=catalogItems(db).find(y=>norm(y.name)===key);
 if(hit&&packageComponentRows(hit).length&&!(seen&&seen.has(key))){
  const next=new Set(seen||[]);next.add(key);
  const leaf=packageSatuanTotal(db,hit,next);
  if(leaf>0)return leaf}
 return hit?(hit.promo||hit.price||fallback):fallback}
function catalogItems(db){
 const items=(Array.isArray(db&&db.products)?db.products:[]).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)
  &&x.status!=='Sembunyi'&&String(x.name||'').trim()&&Number(x.price)>0)
  .map(x=>{const price=Math.round(Number(x.price));let promo=Math.round(Number(x.promo)||0);
   if(!(promo>0&&promo<price&&Math.round((1-promo/price)*100)>=1))promo=0; /* fix145 diskon 0% hilang */
   return{id:String(x.id||''),name:String(x.name).trim().slice(0,160),cat:String(x.cat||'').trim().slice(0,80),
    price,promo,unit:(()=>{let u=String(x.unit||'').trim().slice(0,40).replace(/^per\s+/i,'').replace(/^\/\s*/,'/');if(u&&!u.startsWith('/')&&/^[A-Za-z0-9-]+$/.test(u))u='/'+u;return u})(),desc:String(x.desc||'').trim().slice(0,2000),
    imgId:String(x.imgId||''),imgSrc:/^\/assets\/templates\/img\/[a-z0-9-]+\.jpg$/.test(String(x.imgSrc||''))?String(x.imgSrc):'',demoSeed:String(x.demoSeed||''),stock:(()=>{const q=x.stockQty===''||x.stockQty==null?null:Math.max(0,Math.min(999999,Math.round(Number(x.stockQty)||0)));let st=['Tersedia','Habis','Pre-order'].includes(x.stock)?x.stock:'Tersedia';if(q===0)st='Habis';else if(q>0&&st==='Habis')st='Tersedia';return st})(),stockQty:x.stockQty===''||x.stockQty==null?'':Math.max(0,Math.min(999999,Math.round(Number(x.stockQty)||0))),
    pin:x.pin===1||x.pin===true||x.pin==='1'?1:0,
    specWeight:String(x.specWeight||'').trim().slice(0,80),specSize:String(x.specSize||'').trim().slice(0,120),
    specContents:String(x.specContents||'').trim().slice(0,2000),specHold:String(x.specHold||'').trim().slice(0,80),
    specShine:String(x.specShine||'').trim().slice(0,80),specUsage:String(x.specUsage||'').trim().slice(0,3000),
    specIngredients:String(x.specIngredients||'').trim().slice(0,2000),specExpiry:String(x.specExpiry||'').trim().slice(0,300),specNetto:String(x.specNetto||'').trim().slice(0,80),packageValidity:String(x.packageValidity||'').trim().slice(0,300),packagePersons:String(x.packagePersons||'').trim().slice(0,160),packageComponents:String(x.packageComponents||'').trim().slice(0,2000),sku:String(x.sku||'').trim().toUpperCase().replace(/[^A-Z0-9._/-]/g,'').slice(0,40),expiryDate:catalogDateNorm(x.expiryDate),bookingDeadline:catalogDateNorm(x.bookingDeadline),
    imgCredit:String(x.imgCredit||x.photoCredit||x.credit||'').trim().slice(0,160),duration:String(x.duration||'').trim().slice(0,80),bookingCloseTime:bookingTimeNorm(x.bookingCloseTime),bookingLastStartCap:bookingTimeNorm(x.bookingLastStartCap),maxPersons:x.maxPersons===''||x.maxPersons==null?'':Math.min(99,Math.max(1,Math.round(Number(x.maxPersons)||99))),updated:itemUpdatedNorm(x)}}).map(x=>{if(x.demoSeed==='barbershop'&&/pomade|hair powder/i.test(x.name)&&x.unit==='/pak')x.unit='/pcs';return x});
 /* ID keranjang harus unik walau data tamper: ID rusak/ganda diganti
    kunci turunan nama+harga agar dua item tidak tertukar di keranjang. */
 const seen=new Set();
 items.forEach(x=>{let id=/^[a-z0-9][a-z0-9-]{3,63}$/.test(x.id)?x.id:'';
  if(!id||seen.has(id)){const base=('item-'+x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)+'-'+(x.promo||x.price)).slice(0,63);
   id=base;let n=2;while(seen.has(id))id=(base.slice(0,58)+'-'+n++).slice(0,63)}
  x.id=id;seen.add(id)});
 const seenSlug=new Set();
 items.forEach(x=>{let slug=(x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'produk');
  if(seenSlug.has(slug))slug=slug+'-'+x.id.slice(-6);seenSlug.add(slug);x.slug=slug});
 /* fix139+fix140 durasi induk Potong Rambut SELALU diturunkan
    dari rentang gaya katalog saat ini (data lama 30–45/demoSeed
    kosong tidak boleh menahan), agar beranda/detail/FAQ sinkron. */
 {const _styles=items.filter(y=>/^Potong (Fade|Undercut|Pompadour|Buzz Cut)$/.test(y.name)
    &&durationRangeMinutes(y.duration));
  const _parent=items.find(y=>y.name==='Potong Rambut');
  if(_parent&&_styles.length>1){
   const _rs=_styles.map(y=>durationRangeMinutes(y.duration));
   _parent.duration=Math.min(..._rs.map(r=>r.min))+'–'+Math.max(..._rs.map(r=>r.max))
    +' menit tergantung gaya'}}
 const _grp=x=>/paket/i.test(x.name+' '+x.cat)?2:(['layanan','servis','orang'].includes(String(x.unit||'').replace(/^\//,'').toLowerCase())||(/layanan|servis|paket/i.test(String(x.cat||''))&&String(x.unit||'').replace(/^\//,'').toLowerCase()!=='pcs'))?1:0;
 return items.map((x,i)=>[x,i]).sort((a,b)=>_grp(a[0])-_grp(b[0])||b[0].pin-a[0].pin||a[1]-b[1]).map(r=>r[0])}
/* Satuan terbaca manusia: /pcs -> pcs, /orang & /servis -> layanan. */
function unitLabel(x){const u=String((x&&x.unit)||'').replace(/^\//,'').trim().toLowerCase();
 if(!u)return'item';if(u==='orang'||u==='servis'||u==='layanan')return'layanan';return u}
function qtyLabel(l){return l.qty+' '+unitLabel(l.item)}
function cartCountLabel(lines){const by={};lines.forEach(l=>{by[unitLabel(l.item)]=(by[unitLabel(l.item)]||0)+l.qty});
 const parts=Object.entries(by).map(([u,n])=>n+' '+u);
 return parts.length?parts.join(' + '):'0 item'}
function isServiceItem(x){return['layanan','servis','orang'].includes(unitLabel(x))||/layanan|servis|paket/i.test(String(x.cat||''))&&unitLabel(x)!=='pcs'}
/* fix127 layanan/paket di tempat tidak kena ongkir di detail maupun
   keranjang: paket barbershop/bengkel/bawaan = paket layanan booking,
   paket kuliner tetap makanan yang bisa diantar (kena ongkir antar). */
function isNonShippableItem(db,x){
 const niche=String((x&&x.demoSeed)||((themeOf(db||{},null)||{}).niche)||'');
 if(niche==='kuliner')return['layanan','servis'].includes(unitLabel(x))||/layanan|servis/i.test(String((x&&x.cat)||''));
 return isServiceItem(x)||/paket|bundel/i.test(String((x&&x.name)||'')+' '+String((x&&x.cat)||''))&&unitLabel(x)!=='pcs'||unitLabel(x)==='paket'}
/* Ongkir dari setting pemilik: konfirmasi (bawaan) / tetap / gratis /
   ambil saja. Pilihan pengunjung: ambil di tempat atau kirim/antar. */
/* fix64 ongkir demo tampil jelas: tema demo tanpa setting pemilik
   memakai ongkir tetap demo per niche (nominal+area terlihat di
   katalog/detail/keranjang); setting pemilik selalu menang. */
/* fix77 ongkir luar area estimasi kurir konsisten: tarif area +
   tarif luar area + kurir + estimasi tiba satu sumber untuk strip
   katalog, detail, keranjang, dan pesan checkout — tidak ada lagi
   tarif tetap di satu tempat dan "dikonfirmasi admin" di tempat lain
   untuk demo. Setting pemilik (termasuk luar area) selalu menang. */
const DEMO_AREAS='Kota Magelang (Magelang Selatan, Magelang Tengah, Magelang Utara), Mertoyudan, Mungkid, Secang, dan Tempuran';
const DEMO_SHIPPING={kuliner:{mode:'tetap',fee:5000,freeMin:100000,note:'antar area utama',areas:DEMO_AREAS,areaEstimate:'estimasi tiba 30–60 menit sesudah pesanan dikonfirmasi',outsideFee:15000,outsideNote:'luar area utama via kurir antar, estimasi tiba 60–90 menit sesudah konfirmasi',baseKg:5,extraKgFee:2000,outsideExtraKgFee:3000,cutoff:'pesanan yang dikonfirmasi maks pukul 20.30 WIB diantar hari yang sama; lewat pukul 20.30 WIB diantar pada jam buka berikutnya sesudah dikonfirmasi admin',insurance:'tidak dikenakan biaya (Rp0) untuk antar makanan; pesanan salah/kurang/rusak diganti sesuai ketentuan garansi'},
 barbershop:{mode:'tetap',fee:10000,freeMin:150000,note:'kirim area utama',areas:DEMO_AREAS,areaEstimate:'estimasi tiba 1–2 hari kerja',outsideFee:20000,outsideNote:'luar area utama via ekspedisi reguler, estimasi tiba 2–4 hari kerja',baseKg:1,extraKgFee:5000,outsideExtraKgFee:10000,cutoff:'pesanan yang dibayar dan dikonfirmasi maks pukul 16.00 WIB dikirim hari kerja yang sama; lewat pukul 16.00 WIB dikirim hari kerja berikutnya',insurance:'opsional 0,2% dari nilai barang (min Rp5.000), ditambah hanya bila Anda setuju sebelum pembayaran'},
 bengkel:{mode:'tetap',fee:10000,freeMin:150000,note:'kirim sparepart area utama',areas:DEMO_AREAS,areaEstimate:'estimasi tiba 1–2 hari kerja',outsideFee:20000,outsideNote:'luar area utama via ekspedisi reguler, estimasi tiba 2–4 hari kerja',baseKg:1,extraKgFee:5000,outsideExtraKgFee:10000,cutoff:'pesanan yang dibayar dan dikonfirmasi maks pukul 16.00 WIB dikirim hari kerja yang sama; lewat pukul 16.00 WIB dikirim hari kerja berikutnya',insurance:'opsional 0,2% dari nilai barang (min Rp5.000), ditambah hanya bila Anda setuju sebelum pembayaran'}};
function shippingConfig(db){const st=(db&&db.settings)||{};
 const own=['konfirmasi','tetap','gratis','ambil'].includes(st.checkoutShippingMode);
 if(!own){const t=themeOf(db||{},null);
  if(t&&t.demo&&DEMO_SHIPPING[t.niche])return{...DEMO_SHIPPING[t.niche],demo:true}}
 const mode=own?st.checkoutShippingMode:'konfirmasi';
 const fee=Math.max(0,Math.round(Number(st.checkoutShippingFee)||0));
 const outsideFee=Math.max(0,Math.round(Number(st.checkoutShippingOutsideFee)||0));
 /* fix86 ongkir kg berikutnya cutoff asuransi: setting pemilik
    menang demo; kosong (belum diisi) = null dinyatakan jujur
    dikonfirmasi admin sebelum pembayaran, 0 eksplisit = Rp0. */
 const _kg=v=>(v===undefined||v===null||String(v).trim()==='')?null:Math.max(0,Math.round(Number(v)||0));
 return{mode,fee:mode==='tetap'?fee:0,freeMin:mode==='tetap'?Math.max(0,Math.round(Number(st.checkoutFreeShipMin)||0)):0,note:String(st.checkoutShippingNote||'').trim().slice(0,200),
  outsideFee:mode==='tetap'?outsideFee:0,
  areas:String(st.checkoutShippingAreas||'').trim().slice(0,400),
  areaEstimate:String(st.checkoutShippingAreaEstimate||st.checkoutEstimate||'').trim().slice(0,200),
  outsideNote:String(st.checkoutShippingOutsideNote||'').trim().slice(0,200),
  baseKg:Math.max(1,Math.round(Number(st.checkoutShippingBaseKg)||1)),
  extraKgFee:_kg(st.checkoutShippingExtraKgFee),outsideExtraKgFee:_kg(st.checkoutShippingOutsideExtraKgFee),
  cutoff:String(st.checkoutShippingCutoff||'').trim().slice(0,200),
  insurance:String(st.checkoutShippingInsurance||'').trim().slice(0,200),demo:false}}
/* fix82 istilah ongkir konsisten: zona selalu "area utama" /
   "luar area utama" (bukan area/luar area Magelang) di footer,
   katalog, detail, keranjang, checkout, dan /ongkir; tarif tetap
   selalu tertulis "per pesanan". Catatan pemilik lama yang masih
   memakai istilah kota dinormalisasi tampilannya, isi lain utuh. */
function shipNoteNorm(v){return String(v||'').trim()
 .replace(/luar area Magelang/gi,'luar area utama')
 .replace(/luar Magelang/gi,'luar area utama')
 .replace(/\barea Magelang\b/gi,'area utama')
 .replace(/\s+/g,' ')}
/* fix175 syarat gratis ongkir jelas produk fisik bukan
   layanan: minimum dihitung dari subtotal item yang benar-
   benar dikirim/diantar saja (sudah begitu di shippingLine
   sejak fix126), redaksi semua tempat kini menyebut dasar
   itu eksplisit agar total campuran layanan+produk yang
   melewati minimum tidak disangka otomatis gratis. */
function freeShippingBasis(db){
 const n=((themeOf(db||{},null)||{}).niche)||'';
 return n==='kuliner'?'subtotal makanan/minuman yang diantar'
  :n==='bengkel'?'subtotal sparepart/produk fisik yang dikirim'
  :n==='barbershop'?'subtotal produk fisik yang dikirim'
  :'subtotal item fisik yang dikirim'}
function freeShippingExcluded(db){
 const n=((themeOf(db||{},null)||{}).niche)||'';
 return n==='kuliner'?'reservasi/layanan di tempat'
  :n==='bengkel'?'layanan/paket servis di bengkel'
  :'layanan/paket di tempat'}
/* fix177 luar area tegas tidak gratis ongkir berapa pun
   belanja: redaksi satu sumber ini tampil di ringkasan
   ongkir, footer, katalog/detail, dan kotak info keranjang
   agar minimum area utama tidak disangka berlaku juga
   untuk alamat luar area utama. */
function freeShippingRuleText(db,c){
 return 'gratis ongkir area utama bila '+freeShippingBasis(db)
  +' mencapai min '+fmtRpFront(c.freeMin)
  +' dalam satu pesanan; '+freeShippingExcluded(db)+' tidak dihitung'
  +'; luar area utama tidak dapat gratis ongkir berapa pun belanja Anda'}
/* fix82 rating jujur: item tanpa ulasan yang cocok tampil
   "Belum ada ulasan", bukan 5,0 (0 ulasan). Rata-rata hanya dari
   ulasan yang benar-benar untuk item itu.
   fix92 rating kartu beranda/katalog/terkait/detail sama persis
   per item: satu fungsi productRatingText untuk semua tempat dan
   pencocokan testimoni diketatkan (nama persis atau alias
   "Potong X" = "X") — tidak lagi cocok sebagian kata, yang bisa
   membuat kartu item lain ikut menghitung testimoni item ini dan
   angka kartu vs detail terlihat beda. Rata-rata global situs
   (mis. 4,7/5 dari 6 testimoni) hanya untuk hero/footer/ringkasan
   testimoni, tidak pernah dipakai sebagai rating per item. */
function productReviews(db,x){const _norm=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
 const _name=_norm(x&&x.name);if(!_name)return[];
 return testiItems(db||{}).filter(r=>{const c=_norm(r.cat);if(!c)return false;
  return c===_name||c.replace(/^potong /,'')===_name||_name.replace(/^potong /,'')===c})}
function productRatingText(db,x){const _r=productReviews(db,x);
 if(!_r.length)return 'Penilaian pelanggan: belum ada testimoni untuk item ini';
 const _a=_r.reduce((a,r)=>a+r.rating,0)/_r.length;
 return 'Penilaian pelanggan: ★ '+penilaianFmt(_a)+' dari '+_r.length+' testimoni untuk item ini'}
function productRatingLine(doc,db,x,cls){const e=doc.createElement('p');e.className=cls||'cms-product-rating';
 e.dataset.ratingItem=String(x.slug||x.name||'');e.dataset.ratingText=productRatingText(db,x);
 e.textContent=e.dataset.ratingText;
 e.setAttribute('style','margin:10px 0 0;color:#3d5170;font-size:13.5px;font-weight:800;line-height:1.5');
 return e}
/* fix133 durasi layanan/paket tampil di kartu katalog/beranda/terkait,
   satu sumber field duration katalog (sama detail & FAQ). Produk
   fisik tanpa durasi tidak menampilkan baris ini. */
function productDurationLine(doc,x,cls){if(!x||!String(x.duration||'').trim())return null;
 const e=doc.createElement('p');e.className=cls||'cms-catalog-duration';
 const _ls=bookingLastStart(x);
 const _pn=packageDurationCardNote(x);
 e.textContent='\u23F1 Estimasi durasi: '+String(x.duration).trim()
  +(_ls?' \u00b7 '+bookingLastStartShort(_ls):'')
  +(_pn?' \u00b7 '+_pn:'');
 /* fix148 baris durasi kartu utuh: membungkus normal, tidak
    dipotong elipsis/clamp template mana pun. */
 e.setAttribute('style','margin:8px 0 0;color:#0b1e3f;font-size:13.5px;font-weight:800;line-height:1.5;white-space:normal;overflow:visible;text-overflow:clip;max-height:none;height:auto;overflow-wrap:anywhere');
 return e}
/* fix86 frasa kg berikutnya + batas order (cutoff) + harga
   asuransi satu sumber untuk ringkasan footer/katalog/detail/
   keranjang dan halaman /ongkir. */
function shippingExtraText(c){
 const kg=(c.extraKgFee==null&&c.outsideExtraKgFee==null)
  ?'tarif kg berikutnya dikonfirmasi admin sebelum pembayaran'
  :('tarif mencakup '+(c.baseKg||1)+' kg pertama, kg berikutnya '
   +(c.extraKgFee==null?'area utama dikonfirmasi admin':('area utama '+fmtRpFront(c.extraKgFee)+'/kg'))
   +' dan '+(c.outsideExtraKgFee==null?'luar area utama dikonfirmasi admin':('luar area utama '+fmtRpFront(c.outsideExtraKgFee)+'/kg'))
   +' (berat dibulatkan ke atas)');
 const cut=c.cutoff?('batas order: '+String(c.cutoff).trim().replace(/\.+$/,''))
  :'batas order (cutoff) dikonfirmasi admin sebelum pembayaran';
 const ins=c.insurance?('asuransi pengiriman: '+String(c.insurance).trim().replace(/\.+$/,''))
  :'harga asuransi pengiriman dikonfirmasi admin sebelum pembayaran (tidak ditambah tanpa persetujuan Anda)';
 return kg+'; '+cut+'; '+ins}
/* fix87 ringkasan ongkir footer/katalog/detail sebut ongkir retur
   ringkas: kesalahan penjual ditanggung penjual dua arah, tanpa
   harus membuka /ongkir atau /garansi dulu (rinciannya di sana). */
const SHIP_RETUR_RINGKAS='ongkir retur kesalahan penjual ditanggung penjual dua arah';
function shippingInfoText(db){const c=shippingConfig(db);
 /* fix65 ongkir publik tanpa kata demo: nominal+area saja.
    fix81 ringkasan ongkir sebut daftar wilayah area utama ringkas
    + estimasi area utama utuh: pengunjung tahu alamatnya masuk
    zona mana dan kapan tiba tanpa harus membuka /ongkir dulu;
    daftar/estimasi pemilik menang, kosong dinyatakan jujur. */
 const pre='Ongkir: ';
 const _areas=String(c.areas||'').trim()
  .replace(/Magelang Selatan,\s*Magelang Tengah,\s*Magelang Utara/g,'Selatan/Tengah/Utara')
  .replace(/,?\s+dan\s+/g,', ').replace(/\s+/g,' ');
 const _est=String(c.areaEstimate||'').trim().replace(/\.+$/,'');
 const _zone=_areas?('area utama: '+_areas):'daftar wilayah area utama dikonfirmasi admin sebelum pembayaran';
 const _eta=_est?(/estimasi/i.test(_est)?_est:('estimasi tiba '+_est))
  :'estimasi tiba area utama dikonfirmasi admin sebelum pembayaran';
 if(c.mode==='gratis')return pre+'gratis untuk pengiriman ('+_zone+'; '+_eta+')'
  +(c.outsideNote?'; '+shipNoteNorm(c.outsideNote):'')+'; '+shippingExtraText(c)+'; '+SHIP_RETUR_RINGKAS+'; ambil di tempat Rp0.';
 if(c.mode==='tetap')return pre+fmtRpFront(c.fee)+' per pesanan ('+(c.note?shipNoteNorm(c.note)+'; ':'')+_zone+'; '+_eta+') bila dikirim; '
  +(c.outsideFee>0?fmtRpFront(c.outsideFee)+' per pesanan '+(shipNoteNorm(c.outsideNote)||'luar area utama')
    :'luar area utama dikonfirmasi admin via WhatsApp sebelum pembayaran')
  +(c.freeMin>0?'; '+freeShippingRuleText(db,c):'')
  +'; '+shippingExtraText(c)+'; '+SHIP_RETUR_RINGKAS+'; ambil di tempat Rp0.';
 if(c.mode==='ambil')return pre+'ambil / datang ke tempat — tanpa ongkir (Rp0).';
 return pre+'dikonfirmasi admin via WhatsApp sebelum pembayaran ('+_zone+'; '+_eta+'); '+shippingExtraText(c)+'; '+SHIP_RETUR_RINGKAS+'; ambil di tempat Rp0.'}
/* fix98 footer ongkir/garansi dipadatkan: footer hanya inti tarif
   (area/luar/gratis min/ambil Rp0/retur dua arah) + inti garansi
   (batas + cara lapor), rincian wilayah/estimasi/kg/cutoff/
   asuransi/syarat lengkap tetap utuh di /ongkir dan /garansi yang
   tertaut dari footer. Strip katalog/detail/keranjang tetap
   memakai shippingInfoText/warrantyTextFor lengkap satu sumber;
   setting pemilik tetap menang di versi ringkas footer. */
function shippingFooterText(db){const c=shippingConfig(db);
 /* fix128 teks kirim konsisten: ongkir hanya untuk produk/makanan
    yang dikirim; layanan/paket di tempat tanpa ongkir. */
 const _t=themeOf(db||{},null),_n=(_t&&_t.niche)||'';
 const _what=_n==='kuliner'?'Ongkir antar makanan':_n==='bengkel'?'Ongkir sparepart':'Ongkir produk';
 const _svc=_n==='kuliner'?'reservasi/datang ke tempat Rp0':_n==='bengkel'?'layanan servis di bengkel tanpa ongkir (Rp0)':'layanan/paket di tempat tanpa ongkir (Rp0)';
 if(c.mode==='gratis')return _what+': gratis untuk pengiriman · '+_svc+' · '+SHIP_RETUR_RINGKAS+'.';
 if(c.mode==='tetap')return _what+': area utama '+fmtRpFront(c.fee)+' per pesanan · '
  +(c.outsideFee>0?'luar area utama '+fmtRpFront(c.outsideFee)+' per pesanan':'luar area utama dikonfirmasi admin sebelum pembayaran')
  +(c.freeMin>0?' · '+freeShippingRuleText(db,c):'')
  +' · '+_svc+' · '+SHIP_RETUR_RINGKAS+'.';
 if(c.mode==='ambil')return 'Ongkir: ambil / datang ke tempat — tanpa ongkir (Rp0).';
 return _what+': dikonfirmasi admin via WhatsApp sebelum pembayaran · '+_svc+' · '+SHIP_RETUR_RINGKAS+'.'}
const DEMO_WARRANTY_FOOTER={kuliner:'Garansi & pengembalian: pesanan salah/kurang/rusak diganti atau uang kembali — lapor via WhatsApp maks 1\u00d724 jam + foto pesanan.',
 bengkel:'Garansi layanan: garansi servis 7 hari kalender untuk pekerjaan yang sama; garansi produk: sparepart salah kirim/rusak diganti maks 7 hari kalender — lapor via WhatsApp + nota/foto.',
 barbershop:'Garansi layanan: hasil potong diperbaiki gratis maks 3 hari kalender sesudah potong; garansi produk: produk salah kirim/segel rusak diganti maks 7 hari kalender — lapor via WhatsApp + foto.'};
function warrantyFooterText(db){const st=(db&&db.settings)||{};
 let own=String(st.checkoutWarranty||'').replace(/[<>\"']/g,'').trim().replace(/\s+/g,' ');
 if(own.length>2000)own=own.slice(0,2000).replace(/\s+\S*$/,'').trim();
 if(own)return normalizeWarrantyText(own);
 const t=themeOf(db||{},null);
 if(t&&t.demo&&DEMO_WARRANTY_FOOTER[t.niche])return DEMO_WARRANTY_FOOTER[t.niche];
 return 'Garansi & pengembalian: ketentuan garansi layanan dan produk dikonfirmasi admin via WhatsApp sebelum pembayaran — tanyakan dulu agar jelas.'}
/* fix78 halaman Ongkir & Pengiriman tertaut footer/menu + strip
   katalog/detail: tautan jelas ke /ongkir, target sentuh >=44px. */
/* fix173 daftar wilayah area utama mudah dipindai terpisah
   paragraf: teks wilayah satu sumber shippingConfig dipecah
   menjadi item list terstruktur (koma/semicolon/baris baru di
   luar tanda kurung; isi kurung jadi sublist, mis. Kota
   Magelang -> Selatan/Tengah/Utara), bukan lagi kalimat
   panjang menempel di tengah paragraf info. Tanpa garis
   oval mengelilingi tulisan: baris latar lembut satu tone
   tema + aksen kiri, sudut melengkung lembut. */
function shippingAreaItems(text){
 const src=String(text||'').replace(/\s+/g,' ').trim().replace(/\.+$/,'');
 if(!src)return[];
 const parts=[];let depth=0,cur='';
 for(const ch of src){
  if(ch==='(')depth++;
  else if(ch===')')depth=Math.max(0,depth-1);
  if(depth===0&&(ch===','||ch===';'||ch==='\n')){parts.push(cur);cur=''}
  else cur+=ch}
 if(cur.trim())parts.push(cur);
 const clean=v=>String(v||'').trim().replace(/^dan\s+/i,'').replace(/\.+$/,'').trim();
 const splitKids=v=>String(v||'').split(/[,;]|\s+dan\s+/i).map(clean).filter(Boolean);
 return parts.map(raw=>{
  const t=clean(raw);if(!t)return null;
  const m=t.match(/^(.+?)\s*\(([^()]*)\)\s*(.*)$/);
  if(m){
   const kids=splitKids(m[2]);
   const tail=clean(m[3]);
   return{label:clean(m[1])+(tail?' '+tail:''),children:kids}}
  return{label:t,children:[]}}).filter(Boolean)}
/* fix179 subwilayah tanda termasuk jelas tidak ambigu:
   anak wilayah (mis. Magelang Selatan/Tengah/Utara di bawah
   Kota Magelang) memakai tanda centang yang sama dengan
   wilayah induk + label "(termasuk)" dan aria-label
   "termasuk wilayah area utama", bukan tanda pisah yang
   bisa terbaca tidak termasuk. Berlaku footer, panel
   keranjang, dan halaman /ongkir satu sumber daftar ini. */
function buildShippingAreaList(doc,areas,cls){
 const items=shippingAreaItems(areas);
 if(!items.length)return null;
 const ul=doc.createElement('ul');ul.className=cls||'cms-cart-area-list';
 ul.setAttribute('aria-label','Daftar wilayah area utama');
 ul.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:8px;list-style:none;margin:8px 0 0;padding:0;box-sizing:border-box');
 items.forEach(it=>{
  const li=doc.createElement('li');
  li.setAttribute('style','background:var(--cms-panel-bg,#fff);border-left:3px solid var(--cms-panel-accent,#0b1e3f);border-radius:10px;padding:9px 12px;box-sizing:border-box;min-width:0;overflow-wrap:anywhere;line-height:1.45');
  const b=doc.createElement('b');b.textContent='\u2713 '+it.label;li.appendChild(b);
  if(it.children&&it.children.length){
   const sub=doc.createElement('ul');sub.className='cms-cart-area-sublist';
   sub.setAttribute('style','list-style:none;margin:6px 0 0;padding:0 0 0 18px;display:grid;gap:3px');
   it.children.forEach(k=>{
    const sli=doc.createElement('li');sli.textContent='\u2713 '+k+' (termasuk)';
    sli.setAttribute('aria-label',k+' termasuk wilayah area utama');
    sli.setAttribute('style','min-width:0;overflow-wrap:anywhere;line-height:1.45');
    sub.appendChild(sli)});
   li.appendChild(sub)}
  ul.appendChild(li)});
 return ul}
function shippingLink(doc,label){const a=doc.createElement('a');a.className='cms-shipping-link';
 a.href=CMS_BASE+'ongkir';a.textContent=label||'Lihat ongkir & pengiriman \u2192';
 a.setAttribute('aria-label','Lihat tarif ongkir dan pengiriman lengkap');
 a.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;padding:0 6px;color:inherit;font-weight:900;text-decoration:underline;text-underline-offset:4px;box-sizing:border-box');
 return a}
function shippingLine(db,method,hasItems,subtotal,opts){
 const cfg=shippingConfig(db);
 if(!hasItems)return{label:'Ongkir',text:'—',amount:0,known:true,method:'ambil'};
 /* fix126 layanan di tempat tidak kena ongkir: keranjang isi
    layanan saja selalu Rp0; campuran, ongkir hanya untuk produk
    dan syarat gratis dihitung dari subtotal produk saja. */
 if(opts&&opts.hasShippable===false)
  return{label:'Ongkir',text:'Rp0 (layanan di tempat, tanpa ongkir)',amount:0,known:true,method:'ambil'};
 const shipSubtotal=(opts&&Number.isFinite(opts.shipSubtotal))?opts.shipSubtotal:subtotal;
 if((method!=='kirim'&&method!=='kirim-luar')||cfg.mode==='ambil')return{label:'Ongkir',text:'Rp0 (ambil di tempat)',amount:0,known:true,method:'ambil'};
 if(cfg.mode==='gratis')return{label:'Ongkir',text:'Gratis',amount:0,known:true,method};
 if(cfg.mode==='tetap'&&method==='kirim-luar'){
  if(cfg.outsideFee>0)return{label:'Ongkir',text:fmtRpFront(cfg.outsideFee)+' per pesanan ('+(shipNoteNorm(cfg.outsideNote)||'luar area utama')+')',amount:cfg.outsideFee,known:true,method};
  return{label:'Ongkir',text:'Luar area utama dikonfirmasi admin sebelum pembayaran',amount:0,known:false,method}}
 if(cfg.mode==='tetap'&&cfg.freeMin>0&&Number(shipSubtotal)>=cfg.freeMin)return{label:'Ongkir',text:'Gratis ('+freeShippingBasis(db)+' min '+fmtRpFront(cfg.freeMin)+' tercapai'+(cfg.note?', '+cfg.note:'')+')',amount:0,known:true,method:'kirim'};
 if(cfg.mode==='tetap')return{label:'Ongkir',text:fmtRpFront(cfg.fee)+' per pesanan'+(cfg.note?' ('+shipNoteNorm(cfg.note)+')':''),amount:cfg.fee,known:true,method:'kirim'};
 return{label:'Ongkir',text:'Dikonfirmasi admin sebelum pembayaran'+(cfg.note?' ('+shipNoteNorm(cfg.note)+')':''),amount:0,known:false,method}}
/* Bar Lihat Keranjang dipakai katalog, detail produk, dan beranda:
   tombol halaman sama membuka panel keranjang di halaman itu juga. */
function buildCartBar(doc){
 const bar=doc.createElement('div');bar.id='cmsCartBar';bar.className='cms-cart-empty';
 bar.setAttribute('style','display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:var(--cms-tone-solid,#0b1e3f);color:#fff;border-radius:12px;padding:14px 18px;margin:0 0 16px;box-sizing:border-box');
 const bt=doc.createElement('span');bt.id='cmsCartBarText';bt.setAttribute('aria-live','polite');
 bt.innerHTML=CMS_CART_SVG+' Keranjang Anda masih kosong \u2014 tambahkan item, checkout sekali via WhatsApp.';
 bt.setAttribute('style','font-weight:700;line-height:1.5');bar.appendChild(bt);
 const bl=doc.createElement('button');bl.type='button';bl.dataset.cartOpen='1';bl.textContent='Lihat Keranjang \u2193';bl.setAttribute('aria-label','Lihat Keranjang Anda di bawah');
 bl.setAttribute('style','background:#ffd23f;color:#171200;font-weight:900;border:2px solid #8a6400;cursor:pointer;font:inherit;padding:10px 16px;min-height:44px;border-radius:10px;white-space:nowrap;box-shadow:none');
 bar.appendChild(bl);return bar}
/* Panel keranjang dipakai katalog DAN detail produk (sama persis). */
function buildCartPanel(doc,db){
const panel=doc.createElement('section');panel.id='cmsCartPanel';panel.setAttribute('style','scroll-margin-top:110px');
  panel.setAttribute('aria-label','Keranjang Anda');
  panel.setAttribute('style','margin-top:28px;background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:26px;box-shadow:none;box-sizing:border-box;color:#16233c');
  /* fix162 tombol tutup panel keranjang dekat isi: baris judul
     sticky di bawah header situs, tombol × Tutup 44px di kanan
     judul selalu terlihat selama panel digulir sampai checkout —
     tidak lagi hanya toggle jauh di bar/header. */
  const chead=doc.createElement('div');chead.className='cms-cart-head';
  chead.setAttribute('style','display:flex;align-items:center;justify-content:space-between;gap:14px;position:sticky;top:calc(var(--cms-header-h,64px) + 8px);z-index:6;background:var(--cms-panel-bg,#fff);padding:10px 0 12px;margin:-8px 0 10px;border-bottom:1px solid var(--cms-panel-border,#e3e8f2);box-sizing:border-box');
  const ch=doc.createElement('h2');ch.innerHTML=CMS_CART_SVG+' Keranjang Anda';
  ch.setAttribute('style','display:flex;align-items:center;gap:9px;margin:0;font-size:24px;line-height:1.2;color:#0b1e3f;min-width:0');
  chead.appendChild(ch);
  const cclose=doc.createElement('button');cclose.type='button';cclose.className='cms-cart-close';
  cclose.dataset.cartClose='1';cclose.textContent='\u00d7 Tutup';
  cclose.setAttribute('aria-label','Tutup panel Keranjang Anda');
  cclose.setAttribute('aria-controls','cmsCartPanel');
  cclose.setAttribute('style','flex:0 0 auto;min-width:92px;min-height:44px;padding:10px 16px;border:1.5px solid var(--cms-panel-border,#cfd9ea);border-radius:12px;background:var(--cms-panel-tint,#eef3f8);color:var(--cms-panel-accent,#0b1e3f);font:inherit;font-size:15px;font-weight:900;line-height:1.2;cursor:pointer;box-sizing:border-box;white-space:nowrap');
  chead.appendChild(cclose);panel.appendChild(chead);
  const _st=(db&&db.settings)||{};
  const _theme=themeOf(db||{},null);const _niche=(_theme&&_theme.niche)||'';
  const cs=doc.createElement('p');
  const _shipCfg0=shippingConfig(db);
  cs.textContent='Pesan langsung = satu item lewat tombol Pesan via WhatsApp. Keranjang = beberapa item sekaligus, checkout jadi satu pesan WhatsApp. '
   +(_shipCfg0.mode==='konfirmasi'?'Total sementara, ongkir dikonfirmasi admin sebelum pembayaran.'
     :'Total sudah termasuk ongkir sesuai pilihan pengiriman Anda di bawah.');
  cs.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 16px');panel.appendChild(cs);
  const lines=doc.createElement('div');lines.id='cmsCartLines';panel.appendChild(lines);
  const shipCfg=shippingConfig(db);
  const delL=doc.createElement('label');delL.htmlFor='cmsCartDelivery';
  delL.textContent=shipCfg.mode==='ambil'?'Pengambilan Anda':'Cara menerima pesanan Anda';
  delL.setAttribute('style','display:block;font-weight:800;margin:16px 0 6px');panel.appendChild(delL);
  const delS=doc.createElement('select');delS.id='cmsCartDelivery';
  delS.setAttribute('style','width:100%;box-sizing:border-box;padding:13px 16px;border:1px solid #cfd9ea;border-radius:14px;font:inherit;background:#fff;color:#16233c;margin-bottom:6px');
  const _delOpts=shipCfg.mode==='ambil'
   ?[['ambil','Ambil / datang ke tempat — Rp0']]
   :[['ambil','Ambil di tempat — Rp0'],
     ['kirim',(_niche==='kuliner'?'Antar ke alamat Anda (area utama)':'Kirim ke alamat Anda (area utama)')
      +(shipCfg.mode==='gratis'?' — gratis ongkir'
        :shipCfg.mode==='tetap'?' — ongkir '+fmtRpFront(shipCfg.fee)+' per pesanan'+(shipCfg.note?' ('+shipNoteNorm(shipCfg.note)+')':'')
        :' — ongkir dikonfirmasi admin')],
     ['kirim-luar','Kirim luar area utama'
      +(shipCfg.mode==='gratis'?' — gratis ongkir'
        :shipCfg.mode==='tetap'&&shipCfg.outsideFee>0?' — ongkir '+fmtRpFront(shipCfg.outsideFee)+' per pesanan'+(shipCfg.outsideNote?' ('+shipNoteNorm(shipCfg.outsideNote)+')':'')
        :' — ongkir dikonfirmasi admin')]];
  _delOpts.forEach(([v,l])=>{const o=doc.createElement('option');o.value=v;o.textContent=l;delS.appendChild(o)});
  panel.appendChild(delS);
  /* fix174 pilihan ongkir dekat daftar wilayah: panduan
     wilayah tepat sesudah select pengiriman, sebelum
     ringkasan/nama/catatan, agar tarif dipilih sambil
     membaca daftar area utama; tidak lagi jauh di kotak
     info bawah. */
  const shipGuide=doc.createElement('div');shipGuide.className='cms-cart-shipping-guide';
  shipGuide.setAttribute('style','background:var(--cms-panel-tint,#f4f6fb);border:1px solid var(--cms-panel-border,#e3e8f2);border-radius:16px;padding:12px 14px;margin:2px 0 14px;box-sizing:border-box;color:#33415e;line-height:1.6;font-size:14.5px');
  panel.appendChild(shipGuide);
  const sumBox=doc.createElement('div');sumBox.id='cmsCartSummary';
  sumBox.setAttribute('style','background:#f4f6fb;border:1px solid #e3e8f2;border-radius:16px;padding:14px 16px;margin:10px 0 16px;box-sizing:border-box');
  [['cmsCartSubtotal','Subtotal'],['cmsCartShipping','Ongkir'],['cmsCartTotalLabel','Total bayar']].forEach(([id,label],i)=>{
   const rowEl=doc.createElement('div');
   rowEl.setAttribute('style','display:flex;justify-content:space-between;gap:14px;flex-wrap:nowrap;align-items:baseline;'+(i?'margin-top:6px;':'')+(i===2?'border-top:1px solid #dbe4f2;padding-top:10px;font-size:19px;font-weight:900;color:#0b1e3f':'color:#33415e'));
   const k=doc.createElement('span');k.textContent=label;rowEl.appendChild(k);
   const v=doc.createElement('span');v.id=i===2?'cmsCartTotal':id;if(i===2){k.id='cmsCartTotalLabel'}
   v.setAttribute('style','text-align:right;min-width:0;overflow-wrap:anywhere;font-weight:'+(i===2?'900':'800'));rowEl.appendChild(v);
   sumBox.appendChild(rowEl)});
  panel.appendChild(sumBox);
  const nameL=doc.createElement('label');nameL.htmlFor='cmsCartName';nameL.textContent='Nama Anda (wajib)';
  nameL.setAttribute('style','display:block;font-weight:800;margin:0 0 6px');panel.appendChild(nameL);
  const nameI=doc.createElement('input');nameI.id='cmsCartName';nameI.type='text';nameI.maxLength=80;
  nameI.autocomplete='off';nameI.value='';nameI.required=true;
  nameI.placeholder='Nama Anda — mis. Budi Santoso';
  nameI.setAttribute('aria-describedby','cmsCartHint');
  nameI.setAttribute('style','width:100%;box-sizing:border-box;padding:13px 16px;border:1px solid #cfd9ea;border-radius:14px;font:inherit;background:#fff;color:#16233c;margin-bottom:14px');
  panel.appendChild(nameI);
  const noteL=doc.createElement('label');noteL.htmlFor='cmsCartNote';noteL.textContent='Catatan Anda (opsional)';
  noteL.setAttribute('style','display:block;font-weight:800;margin:0 0 6px');panel.appendChild(noteL);
  const noteI=doc.createElement('textarea');noteI.id='cmsCartNote';noteI.rows=3;noteI.maxLength=500;
  noteI.placeholder=_niche==='kuliner'?'mis. tidak pedas, antar jam 19.00, alamat pengiriman lengkap…'
   :_niche==='barbershop'?'Produk: alamat kirim… · Layanan: gaya fade, booking jam 19.00, barber pilihan…'
   :_niche==='bengkel'?'mis. merk & tahun mobil, keluhan, jadwal servis…'
   :'mis. alamat pengiriman, jadwal, permintaan khusus…';
  noteI.setAttribute('style','width:100%;box-sizing:border-box;padding:13px 16px;border:1px solid #cfd9ea;border-radius:14px;font:inherit;background:#fff;color:#16233c;margin-bottom:16px;resize:vertical');
  panel.appendChild(noteI);
  const _pay=String(_st.checkoutPayment||'').trim()
   ||(_niche==='kuliner'?'Tunai, transfer, atau QRIS saat pesanan diterima'
     :_niche==='barbershop'?'Tunai, transfer, atau QRIS di barbershop / saat produk diterima'
     :_niche==='bengkel'?'Tunai, transfer, atau QRIS setelah servis selesai'
     :'Pembayaran dikonfirmasi admin via WhatsApp');
  const _area=String(_st.checkoutArea||'').trim()
   ||(_niche==='kuliner'?'Antar area utama & sekitarnya; luar area utama via kurir antar; ambil di tempat juga bisa'
     :_niche==='barbershop'?'Ambil di barbershop, kirim area utama, atau luar area utama via ekspedisi reguler'
     :_niche==='bengkel'?'Servis di bengkel kami di Magelang; sparepart bisa dikirim area utama atau luar area utama via ekspedisi reguler'
     :'Wilayah layanan dikonfirmasi admin via WhatsApp');
  const _est=String(_st.checkoutEstimate||'').trim()
   ||(_niche==='kuliner'?'Estimasi antar area utama 30–60 menit, luar area utama 60–90 menit sesudah pesanan dikonfirmasi'
     :_niche==='barbershop'?'Produk siap diambil hari yang sama; kirim area utama 1–2 hari kerja, luar area utama estimasi tiba 2–4 hari kerja via ekspedisi reguler'
     :_niche==='bengkel'?'Estimasi selesai diinfokan admin sesudah cek kendaraan; kirim sparepart luar area utama estimasi tiba 2–4 hari kerja via ekspedisi reguler'
     :'Estimasi waktu dikonfirmasi admin via WhatsApp');
  const info=doc.createElement('div');info.className='cms-checkout-info';
  info.setAttribute('style','background:#f4f6fb;border:1px solid #e3e8f2;border-radius:16px;padding:14px 16px;margin:0 0 14px;color:#33415e;line-height:1.65;font-size:14.5px');
  /* fix172 panel keranjang daftar wilayah utama + tautan
     Ongkir & Pengiriman jelas: daftar dari shippingConfig
     satu sumber (setting pemilik menang, demo utuh), bukan
     ringkasan generik; kosong dinyatakan jujur. Tautan
     target sentuh >=44px ke /ongkir untuk tarif lengkap.
     fix173 daftar wilayah dipisah dari paragraf menjadi
     judul + list terstruktur mudah dipindai + catatan
     luar daftar/perbatasan + tautan, bukan kalimat panjang.
     fix174 daftar itu dipindah ke shipGuide tepat sesudah
     pilihan pengiriman (dekat pilihan ongkir). */
  const _areas=String(shipCfg.areas||'').trim().replace(/\s+/g,' ');
  [['💳 Pembayaran: ',_pay],['🚚 ',shippingFooterText(db)],['🛡️ ',warrantyFooterText(db)]].forEach(([k,v],i)=>{
   const line=doc.createElement('div');if(i)line.style.marginTop='4px';
   const b=doc.createElement('b');b.textContent=k;line.appendChild(b);
   line.appendChild(doc.createTextNode(v));
   info.appendChild(line)});
  {const wil=doc.createElement('div');wil.className='cms-cart-areas';
   const head=doc.createElement('div');
   const hb=doc.createElement('b');hb.textContent='📍 Cek wilayah Anda: ';head.appendChild(hb);
   head.appendChild(doc.createTextNode('pilihan pengiriman di atas mengikuti daftar berikut.'));
   wil.appendChild(head);
   const ttl=doc.createElement('div');ttl.className='cms-cart-areas-title';
   ttl.textContent='Wilayah area utama';
   ttl.setAttribute('style','font-weight:900;color:var(--cms-panel-accent,#0b1e3f);margin-top:8px');
   wil.appendChild(ttl);
   const list=buildShippingAreaList(doc,_areas,'cms-cart-area-list');
   if(list){list.style.gridTemplateColumns='repeat(2,minmax(0,1fr))';
    const sub=list.querySelector('.cms-cart-area-sublist');
    if(sub){sub.style.display='flex';sub.style.flexWrap='wrap';sub.style.gap='2px 12px';sub.style.paddingLeft='18px'}
    wil.appendChild(list)}
   const note=doc.createElement('p');note.className='cms-cart-areas-note';
   note.textContent=list
    ?'Alamat di luar daftar masuk tarif luar area utama. Perbatasan/ragu? Tanyakan lewat WhatsApp sebelum membayar.'
    :'Daftar wilayah area utama dikonfirmasi admin via WhatsApp sebelum pembayaran.';
   note.setAttribute('style','margin:8px 0 0;line-height:1.6');
   wil.appendChild(note);
   /* fix175 status gratis ongkir hidup: subtotal fisik saat
      ini, kekurangan menuju minimum, dan nominal layanan/
      paket yang tidak dihitung — pengunjung campuran tidak
      lagi menebak kenapa total besar belum gratis. */
   const freeSt=doc.createElement('p');freeSt.className='cms-cart-free-shipping-status';
   freeSt.setAttribute('aria-live','polite');
   freeSt.setAttribute('style','margin:10px 0 0;background:var(--cms-panel-bg,#fff);border-left:3px solid var(--cms-panel-accent,#0b1e3f);border-radius:10px;padding:9px 12px;line-height:1.6;font-weight:700;box-sizing:border-box');
   wil.appendChild(freeSt);
   wil.appendChild(shippingLink(doc,'Lihat Ongkir & Pengiriman \u2192'));
   shipGuide.appendChild(wil)}
  {const line=doc.createElement('div');line.style.marginTop='4px';
   const b=doc.createElement('b');b.textContent='⏱ Estimasi: ';line.appendChild(b);
   line.appendChild(doc.createTextNode(_est));
   info.appendChild(line)}
  panel.appendChild(info);
  const row=doc.createElement('div');row.className='cms-cart-actions';
  row.setAttribute('style','display:flex;gap:12px;flex-wrap:nowrap;align-items:stretch');
  const co=doc.createElement('button');co.type='button';co.id='cmsCartCheckout';co.textContent='Checkout via WhatsApp';
  co.setAttribute('aria-describedby','cmsCartHint');
  co.setAttribute('style','flex:1;min-width:220px;text-align:center;padding:14px 20px;border:0;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font:inherit;font-weight:900;cursor:pointer;box-sizing:border-box');
  row.appendChild(co);
  const clr=doc.createElement('button');clr.type='button';clr.id='cmsCartClear';clr.textContent='Kosongkan';
  clr.setAttribute('style','padding:13px 18px;border:1px solid #cfd9ea;border-radius:999px;background:#fff;color:#47597a;font:inherit;font-weight:800;cursor:pointer');
  row.appendChild(clr);panel.appendChild(row);
  const hint=doc.createElement('p');hint.id='cmsCartHint';
  hint.setAttribute('style','color:#8a5a00;background:#fff8e1;border:1px solid #f2d98c;border-radius:14px;padding:12px 14px;line-height:1.55;margin:0 0 14px;font-weight:700');
  panel.insertBefore(hint,row);
  const status=doc.createElement('p');status.id='cmsCartStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');
  status.setAttribute('style','color:#116149;font-weight:700;margin:14px 0 0');panel.appendChild(status);
  return panel;
}
/* fix92 label stok jasa ketersediaan bukan stok: badge/baris/detail
   layanan & paket selalu "Ketersediaan: ..." (tanpa kata Stok yang
   membingungkan untuk jasa), produk fisik tetap "Stok ...". */
/* fix124 paket/bundel satuan paket juga ketersediaan (kategori
   "Bundel Perawatan" + unit /paket sebelumnya terbaca "Stok: Habis"). */
function isAvailItem(x){return isServiceItem(x)||/paket|bundel/i.test(String((x&&x.cat)||''))&&unitLabel(x)!=='pcs'||unitLabel(x)==='paket'}
function habisLabel(x){return isAvailItem(x)?'Tidak Tersedia':'Stok Habis'}
/* fix124 badge stok ringkas status saja; rincian angka/satuan/
   ketersediaan cukup baris stok di bawahnya, tidak dobel persis. */
function stockLabel(x){const st=['Tersedia','Habis','Pre-order'].includes(String(x.stock||'').trim())?String(x.stock).trim():'Tersedia';
 if(st==='Habis')return isAvailItem(x)?'Tidak tersedia':'Habis';
 return st}
/* fix91 kartu katalog jumlah stok + penilaian tampil eksplisit:
   baris stok sendiri di kartu (bukan hanya badge kecil) — fisik
   berjumlah angka + satuan + status, fisik tanpa jumlah dinyatakan
   jumlah dikonfirmasi admin, layanan/paket ketersediaan di tempat
   (tanpa stok fisik yang membingungkan). Penilaian tetap baris
   productRatingLine berdampingan di kartu yang sama. */
function productStockText(x){const st=['Tersedia','Habis','Pre-order'].includes(String(x.stock||'').trim())?String(x.stock).trim():'Tersedia';
 const q=x.stockQty===''||x.stockQty==null?null:Math.max(0,Math.round(Number(x.stockQty)||0));
 if(isAvailItem(x)){const _paket=/paket|bundel/i.test(String(x.name||'')+' '+String(x.cat||''))||unitLabel(x)==='paket';
  if(st==='Habis')return 'Tidak tersedia — tanya admin untuk jadwal berikutnya';
  if(st==='Pre-order')return 'Ketersediaan: Pre-order · jadwal dikonfirmasi admin';
  return 'Ketersediaan: Tersedia · '+(_paket?'paket layanan, booking via WhatsApp':'layanan di tempat, booking via WhatsApp')}
 if(q!==null)return 'Stok: '+q.toLocaleString('id-ID')+' '+unitLabel(x)+' · '+(q===0||st==='Habis'?'habis, tanya admin untuk restock':'siap dipesan');
 return 'Stok: '+st+(st==='Habis'?' · tanya admin untuk restock':' · jumlah dikonfirmasi admin')}
function productStockLine(doc,x,cls){const e=doc.createElement('p');e.className=cls||'cms-catalog-stock-line';
 e.textContent=productStockText(x);
 e.setAttribute('style','margin:10px 0 0;color:#0c3b2e;font-size:13.5px;font-weight:800;line-height:1.5');
 return e}
function productBadges(doc,x,align){
 const badges=doc.createElement('div');badges.className='cms-product-badges';
 badges.setAttribute('style','display:flex;gap:6px;flex-wrap:wrap;'+(align==='center'?'justify-content:center;':'')+'margin:0 0 10px');
 const mk=(txt,bg,fg,cls,href,label)=>{const b=doc.createElement(href?'a':'span');b.textContent=txt;if(cls)b.className=cls;
  if(href){b.href=href;b.setAttribute('aria-label',label||txt)}
  b.setAttribute('style','display:inline-block;padding:5px 11px;border-radius:999px;background:'+bg+';color:'+fg+';font-size:12px;font-weight:900;text-decoration:none');badges.appendChild(b)};
 const _type=/paket/i.test(x.name+' '+x.cat)?'Paket':isServiceItem(x)?'Layanan':'Produk';
 badges.dataset.type=_type.toLowerCase();
 /* fix63 badge stok kartu selalu jelas (Tersedia/Habis/Pre-order +
    jumlah bila ada) di samping Unggulan/kategori; jenis cukup di
    dataset/filter, promo di harga coret+Hemat. */
 if(x.pin===1||x.pin===true||x.pin==='1'||x.pin==='true')mk('Unggulan','#fff3c4','#7a5c00','cms-pin-badge',CMS_BASE+'katalog?q=unggulan','Lihat item unggulan di katalog');
 /* fix122 badge kategori sama persis nama filter Kategori
    (sebelumnya awalan jenis dipotong: filter "Layanan Potong"
    badge "Potong", filter "Paket" badge "Bundel" — membingungkan).
    Kategori kosong tetap badge jenisnya dan tertaut filter Jenis. */
 const _cat=String(x.cat||'').trim()||_type;
 /* fix123 badge kategori memuat tipe juga: Jenis yang dipilih
    implisit oleh kategori tertulis di URL, bukan hanya di UI. */
 const _catHref=String(x.cat||'').trim()
  ?CMS_BASE+'katalog?kategori='+encodeURIComponent(_cat)+'&tipe='+_type.toLowerCase()
  :CMS_BASE+'katalog?tipe='+_type.toLowerCase();
 mk(_cat,'#eef3ff','#0b1e3f','cms-cat-badge',_catHref,'Lihat katalog kategori '+_cat);
 if(x.promo)badges.dataset.promo='Hemat '+Math.round((1-x.promo/x.price)*100)+'%';
 const _stock=['Tersedia','Habis','Pre-order'].includes(String(x.stock||'').trim())?String(x.stock).trim():'Tersedia';
 badges.dataset.stock=_stock;
 {const _dot=_stock==='Habis'?'\u25CB ':'\u25CF ';
  mk(_dot+stockLabel(x),_stock==='Habis'?'#eef1f5':_stock==='Pre-order'?'#fff3c4':'#116149',
  _stock==='Habis'?'#4d5f7d':_stock==='Pre-order'?'#7a5c00':'#ffffff','cms-stock-badge',
  /* fix123 badge stok Habis tautan filter eksplisit habis=1,
     bukan pencarian q=habis yang bisa 0 hasil bila kata habis
     tidak ada di teks item. */
  _stock==='Habis'?CMS_BASE+'katalog?habis=1':CMS_BASE+'katalog?tersedia=1',
  _stock==='Habis'?'Lihat item yang habis / tidak tersedia di katalog':'Lihat katalog yang tersedia dan pre-order');
  badges.lastChild.dataset.stock=_stock;
  badges.lastChild.setAttribute('aria-label',stockLabel(x))}
 /* fix145 label Hampir habis HANYA produk fisik stok rendah
    (1-5 pcs); layanan/paket tidak pernah, walau stockQty kecil. */
 {const _q=x.stockQty===''||x.stockQty==null?null:Math.round(Number(x.stockQty)||0);
  if(!isAvailItem(x)&&_stock!=='Habis'&&_q!==null&&_q>=1&&_q<=5)
   mk('Hampir habis \u00b7 sisa '+_q.toLocaleString('id-ID')+' '+unitLabel(x),'#fff3c4','#7a5c00','cms-low-stock-badge')}
 return badges}
function buildCatalogMainInner(doc,db,waFallback){
 const st=(db&&db.settings)||{};
 const site=brandName();
 let wa=String(st.wa||'').replace(/[^0-9]/g,'');if(wa.length<9||wa.length>15)wa=String(waFallback||'').replace(/[^0-9]/g,'');if(wa.length<9||wa.length>15)wa='';
 const items=catalogItems(db);
 const main=doc.createElement('main');main.className='cms-catalog-main';
 main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' › '));const _bcCur=doc.createElement('span');_bcCur.textContent='Katalog';_bcCur.className='cms-breadcrumb-current';_bcCur.setAttribute('aria-current','page');_bcCur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcCur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent='Katalog Produk & Layanan';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Pilih produk atau layanan dari '+site+' — harga jelas, pesan langsung lewat WhatsApp.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 12px');main.appendChild(sub);
 {const _mu=maxUpdated(items);
  if(_mu){const _ul=updatedLine(doc,db,_mu,'cms-catalog-updated');
   _ul.firstChild.textContent='Katalog terakhir diperbarui ';_ul.style.margin='0 0 12px';main.appendChild(_ul)}}
 /* fix148 kotak ongkir+garansi katalog ringkas satu kotak:
    inti tarif+garansi satu sumber versi ringkas footer, rincian
    wilayah/kg/cutoff/asuransi/syarat lengkap hanya di /ongkir
    dan /garansi tertaut — tidak berulang panjang di katalog,
    keranjang, detail, dan footer sekaligus. */
 if(items.length){const _box=doc.createElement('div');_box.className='cms-catalog-info-box';
  /* fix149 tautan rincian ongkir/garansi posisi konsisten:
     teks dan tautan masing-masing baris sendiri, tautan selalu
     sejajar kiri di bawah teksnya (sebelumnya ongkir jatuh baris
     sendiri karena teks panjang, garansi sebaris di akhir kalimat).
     Teks kotak tidak semua tebal; hanya tautan yang tegas. */
  _box.setAttribute('style','background:var(--cms-panel-tint,#f4f6fb);border:1px solid var(--cms-panel-border,#e3e8f2);color:#16233c;border-radius:16px;padding:12px 16px;line-height:1.6;margin:0 0 20px;font-weight:600;box-sizing:border-box');
  const _infoRow=(icon,text,link,mt)=>{const r=doc.createElement('div');
   r.className='cms-catalog-info-row';
   if(mt)r.setAttribute('style','margin-top:8px');
   const t=doc.createElement('div');t.className='cms-catalog-info-text';
   t.textContent=icon+' '+text;r.appendChild(t);
   link.classList.add('cms-catalog-info-link');
   link.style.display='flex';link.style.width='fit-content';
   link.style.margin='0';link.style.padding='0 6px 0 0';
   r.appendChild(link);return r};
  _box.appendChild(_infoRow('🚚',shippingFooterText(db),
   shippingLink(doc,'Rincian ongkir →'),false));
  _box.appendChild(_infoRow('\uD83D\uDEE1\uFE0F',warrantyFooterText(db),
   warrantyLink(doc,'Rincian garansi →'),true));
  main.appendChild(_box)}
 const tools=doc.createElement('div');tools.className='cms-catalog-tools';tools.id='cmsCatalogTools';
 /* fix147 tata letak filter katalog seimbang: grid kolom sama
    lebar (desktop 3 kolom, tablet 2, HP 1), teks opsi utuh,
    Ketersediaan tidak lagi melebar penuh satu baris sendiri. */
 tools.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:12px;margin-bottom:14px;align-items:end');
 const q=doc.createElement('input');q.id='cmsCatalogQ';q.type='search';
 q.placeholder='Cari produk atau layanan…';q.setAttribute('aria-label','Cari katalog');
 q.setAttribute('style','flex:1 1 200px;min-width:min(200px,100%);box-sizing:border-box;padding:13px 16px;font-size:16px;min-height:48px;border:0;border-radius:14px;font:inherit;background:#eef3f8;color:#16233c');
 tools.appendChild(labeledField(doc,'Cari produk / layanan',q,'min-width:0;width:100%'));
 const cats=[...new Set(items.map(x=>x.cat).filter(Boolean))];
 const sel=doc.createElement('select');sel.id='cmsCatalogCat';sel.setAttribute('aria-label','Kategori katalog');
 sel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['','Semua kategori · '+items.length+' hasil'],...cats.map(c=>[c,c+' · '+items.filter(x=>x.cat===c).length+' hasil'])].forEach(([v,l])=>{
  const o=doc.createElement('option');o.value=v;o.textContent=l;sel.appendChild(o)});
 /* fix147 label Kategori di atas kontrol sama filter lain;
    sebaris label menyempitkan select sampai teks opsi
    terpotong (Semua (jenis Pro...) di desktop. */
 const _catWrap=labeledField(doc,'Kategori',sel,'min-width:0;width:100%');
 tools.appendChild(_catWrap);
 const sortSel=doc.createElement('select');sortSel.id='cmsCatalogSort';sortSel.setAttribute('aria-label','Urutan katalog');
 sortSel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['rekomendasi','Urutan: Rekomendasi'],['harga-rendah','Urutan: Harga terendah'],['harga-tinggi','Urutan: Harga tertinggi'],['nama-az','Urutan: Nama A–Z'],['nama-za','Urutan: Nama Z–A']].forEach(([v,l])=>{
  const o=doc.createElement('option');o.value=v;o.textContent=l;sortSel.appendChild(o)});
 tools.appendChild(labeledField(doc,'Urutan',sortSel,'min-width:0;width:100%'));
 /* fix56 satu bentuk filter jelas: semua dropdown berlabel dalam
    satu baris tools (Cari/Jenis/Kategori/Ketersediaan/Urutan),
    tanpa baris chip kedua yang mengulang jenis+ketersediaan. */
 const typeSel=doc.createElement('select');typeSel.id='cmsCatalogType';typeSel.setAttribute('aria-label','Jenis katalog');
 typeSel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['','Semua jenis'],['produk','Produk'],['layanan','Layanan'],['paket','Paket']].forEach(([v,l])=>{
  const _n=v?items.filter(x=>(/paket/i.test(x.name+' '+x.cat)?'paket':isServiceItem(x)?'layanan':'produk')===v).length:items.length;
  const o=doc.createElement('option');o.value=v;o.dataset.label=l;o.textContent=l+' · '+(_n?_n+' hasil':'tidak ada');o.disabled=v&&!_n;typeSel.appendChild(o)});
 tools.insertBefore(labeledField(doc,'Jenis',typeSel,'min-width:0;width:100%'),tools.children[1]);
 const availSel=doc.createElement('select');availSel.id='cmsCatalogAvail';availSel.setAttribute('aria-label','Ketersediaan katalog');
 availSel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['','Semua ketersediaan'],['1','Tersedia/pre-order'],['habis','Habis / tidak tersedia']].forEach(([v,l])=>{
  const _n=!v?items.length:items.filter(x=>v==='habis'?x.stock==='Habis':x.stock!=='Habis').length;
  const o=doc.createElement('option');o.value=v;o.dataset.label=l;o.textContent=l+' · '+(_n?_n+' hasil':'tidak ada');availSel.appendChild(o)});
 tools.appendChild(/* fix146 label filter utuh: kolom ketersediaan cukup lebar, teks opsi tidak terpotong */
  labeledField(doc,'Ketersediaan',availSel,'min-width:0;width:100%'));
 /* Katalog benar-benar kosong: cari+kategori disembunyikan (tidak ada
    yang bisa dicari), fokus ke kotak kosong + tombol WA/artikel. */
 if(items.length)main.appendChild(tools);
 if(items.length){const _hint=doc.createElement('p');_hint.id='cmsCatalogHint';
  _hint.textContent='Angka menunjukkan jumlah hasil.';
  _hint.setAttribute('style','color:#4d5f7d;font-size:13px;line-height:1.55;margin:0 0 12px');main.appendChild(_hint)}
 const count=doc.createElement('p');count.id='cmsCatalogCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
 count.setAttribute('style','color:#4d5f7d;font-size:14px;margin:0 0 16px'+(items.length?'':';display:none'));main.appendChild(count);
 const orderable=items.some(x=>x.stock!=='Habis');
 if(wa&&orderable)main.appendChild(buildCartBar(doc));
 const grid=doc.createElement('div');grid.id='cmsCatalogGrid';
 grid.setAttribute('style',cardGridStyle(items.length));
 items.forEach((x,_idx)=>{
  const card=doc.createElement('article');card.className='cms-catalog-card'+(x.pin?' cms-catalog-card-pin':'');
  card.dataset.cat=x.cat;card.dataset.stock=x.stock||'Tersedia';card.dataset.name=x.name.toLowerCase();card.dataset.price=String(x.promo||x.price);card.dataset.pin=x.pin?'1':'0';card.dataset.order=String(_idx);
  card.dataset.type=/paket/i.test(x.name+' '+x.cat)?'paket':isServiceItem(x)?'layanan':'produk';
  /* fix136 SKU ikut dicari di katalog (persis / sebagian). */
  card.dataset.search=(x.name+' '+x.cat+' '+x.desc+' '+x.stock+' '+(x.sku||DEMO_SKU[x.name]||'')
   +((x.bookingDeadline||DEMO_BOOKING_DEADLINE[x.name])?' batas booking':'')
   +(x.pin?' unggulan':'')).toLowerCase();
  card.setAttribute('style','display:flex;flex-direction:column;padding:24px;border:2px solid '+(x.pin?'#f2b705':'#e3e8f2')+';border-radius:22px;background:#fff;color:#16233c;box-shadow:none;box-sizing:border-box;overflow:hidden');
  /* fix90 thumbnail kartu katalog selalu foto tampil: foto asli
     item, atau foto ilustrasi niche (tema demo) bila item pemilik
     belum punya foto; thumbnail WebP gagal dimuat otomatis
     diganti foto aslinya sekali, tidak berhenti kotak kosong. */
  const im=productImage(db,x)||nicheCatalogPhoto(db,x);
  if(im){const img=doc.createElement('img');img.className='cms-catalog-thumb';img.dataset.cmsFullSrc=im.src;img.dataset.thumb=im.illustrative?'ilustrasi':'foto';img.src=cmsThumbSrc(im.src);img.alt=im.alt||x.name;img.loading='eager';img.decoding='async';img.setAttribute('fetchpriority',_idx<3?'high':'auto');cmsMarkPending(img);
   img.addEventListener('error',()=>{if(img.dataset.cmsFullSrc&&img.src!==img.dataset.cmsFullSrc)img.src=img.dataset.cmsFullSrc},{once:true});
   img.width=800;img.height=450;img.setAttribute('style','width:100%;height:190px;min-height:190px;object-fit:cover;object-position:center 42%;display:block;border-radius:22px 22px 0 0;background:var(--cms-panel-tint,#d8dee9)');
   const ia=doc.createElement('a');ia.className='cms-catalog-thumb-link';ia.href=CMS_BASE+'katalog/'+x.slug;ia.setAttribute('aria-label',x.name);ia.setAttribute('style','display:block;margin:-24px -24px 18px');
   ia.appendChild(img);card.appendChild(ia)}
  else card.appendChild(fallbackCover(doc,x.name,x.cat,{href:CMS_BASE+'katalog/'+x.slug,height:168,pad:24,radius:22,kicker:'Katalog'}));
  card.appendChild(productBadges(doc,x));
  const t=doc.createElement('h2');t.setAttribute('style','font-size:19px;line-height:1.35;margin:0');
  const tl=doc.createElement('a');tl.href=CMS_BASE+'katalog/'+x.slug;tl.textContent=x.name;
  tl.setAttribute('style','color:#0b1e3f;font-weight:800;text-decoration:none');t.appendChild(tl);card.appendChild(t);
  if(x.desc){const d=doc.createElement('p');d.className='cms-catalog-desc';d.textContent=x.desc;d.title=x.desc; /* fix144 deskripsi kartu utuh, tidak dipotong elipsis */
   d.setAttribute('style','color:#47597a;line-height:1.65;margin:10px 0 0;overflow-wrap:anywhere');card.appendChild(d)}
  const _sr144=styleRangeFor(db,x),_isStyleRange=_sr144.isRange,_stylePrices=_sr144.prices;
  const pr=doc.createElement('p');pr.className='cms-catalog-price';pr.dataset.priceValue=x.promo||x.price;
  pr.setAttribute('style','margin:16px 0 0;color:#0b1e3f;white-space:nowrap');
  if(x.promo){const sEl=doc.createElement('s');sEl.textContent=fmtRpFront(x.price);
   sEl.setAttribute('style','color:#4d5f7d;margin-right:8px');pr.appendChild(sEl)}
  const strong=doc.createElement('strong');strong.className='cms-price-main';strong.textContent=_isStyleRange?fmtRpFront(Math.min(..._stylePrices))+'\u2013'+fmtRpFront(Math.max(..._stylePrices)):fmtRpFront(x.promo||x.price);
  strong.setAttribute('style','font-size:22px');pr.appendChild(strong);
  if(x.promo&&!_isStyleRange){const hm=doc.createElement('span');hm.className='cms-hemat-label';
   hm.textContent=' Hemat '+Math.round((1-x.promo/x.price)*100)+'%';
   hm.setAttribute('style','color:#8a1f1f;font-weight:900;font-size:14px');pr.appendChild(hm)}
  if(x.unit){const u=doc.createElement('span');u.textContent=x.unit;
   u.setAttribute('style','color:#4d5f7d;font-size:14px');pr.appendChild(u)}
  card.appendChild(pr);
  card.appendChild(productStockLine(doc,x,'cms-catalog-stock-line'));
  {const _dl=productDurationLine(doc,x,'cms-catalog-duration');if(_dl)card.appendChild(_dl)}
  card.appendChild(productRatingLine(doc,db,x,'cms-catalog-rating'));
  {const _ul=updatedLine(doc,db,x.updated,'cms-catalog-updated-line');if(_ul)card.appendChild(_ul)}
  /* fix56 CTA kartu tidak ramai: dua tombol sejajar — Lihat Detail
     + Keranjang; Pesan via WhatsApp cukup di halaman detail. */
  const act=doc.createElement('div');act.className='cms-card-actions';
  act.setAttribute('style','margin-top:auto;padding-top:16px;display:grid;grid-template-columns:1fr 1fr;gap:10px');
  const det=doc.createElement('a');det.className='cms-detail-link';det.href=CMS_BASE+'katalog/'+x.slug;det.textContent='Lihat Detail →';det.setAttribute('aria-label','Lihat Detail '+x.name);
  det.setAttribute('style','display:flex;align-items:center;justify-content:center;text-align:center;min-height:48px;padding:12px 10px;border:2px solid #e3e8f2;border-radius:999px;color:#0b1e3f;font-weight:800;text-decoration:none;box-sizing:border-box');
  act.appendChild(det);
  if(x.stock==='Habis'){const b=doc.createElement('button');b.type='button';b.disabled=true;b.textContent=habisLabel(x);
   b.setAttribute('style','width:100%;padding:13px 18px;border:0;border-radius:999px;background:#e2e8f0;color:#4d5f7d;font:inherit;font-weight:800;cursor:not-allowed;box-sizing:border-box');
   act.appendChild(b)}
  else if(wa){const cb=doc.createElement('button');cb.type='button';cb.className='cms-cart-add';
   cb.dataset.cartAdd=x.id;setCartAddLabel(cb,x);
   cb.setAttribute('aria-label','Tambahkan '+x.name+' ke keranjang');
   cb.setAttribute('style','width:100%;min-height:48px;padding:12px 10px;border:2px solid #0b1e3f;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font:inherit;font-weight:800;cursor:pointer;box-sizing:border-box');
   act.appendChild(cb)}
  else{const p2=doc.createElement('p');p2.textContent='Hubungi kami untuk memesan.';
   p2.setAttribute('style','color:#4d5f7d;margin:0');act.appendChild(p2)}
  card.appendChild(act);grid.appendChild(card)});
 main.appendChild(grid);
 const empty=doc.createElement('div');empty.id='cmsCatalogEmpty';empty.className='cms-catalog-empty';
 empty.setAttribute('style','display:'+(items.length?'none':'block')+';color:#47597a;background:#fbfcff;border:1.5px dashed #b9c7de;border-radius:26px;padding:42px 24px;text-align:center;box-sizing:border-box');
 const _ei=doc.createElement('span');_ei.setAttribute('aria-hidden','true');_ei.textContent='🛍';
 _ei.setAttribute('style','display:grid;place-items:center;width:64px;height:64px;margin:0 auto 16px;border-radius:20px;background:#ffd23f;color:#171200;font-size:32px;line-height:1;box-shadow:none');
 empty.appendChild(_ei);
 const _eh=doc.createElement('h2');
 _eh.textContent=items.length?'Tidak ada hasil':'Katalog sedang disiapkan';
 _eh.setAttribute('style','margin:0 0 8px;color:#0b1e3f;font-size:24px;line-height:1.25');empty.appendChild(_eh);
 const _ep=doc.createElement('p');
 _ep.textContent=items.length?'Coba kata kunci atau kategori lain, atau tanya langsung lewat WhatsApp — kami bantu carikan.'
  :'Produk dan layanan '+site+' akan tampil di sini. Sementara itu, tanya kebutuhan Anda lewat WhatsApp atau baca artikel terbaru kami.';
 _ep.setAttribute('style','max-width:560px;margin:0 auto;line-height:1.7');empty.appendChild(_ep);
 const _eb=doc.createElement('div');
 _eb.setAttribute('style','display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:22px');
 if(wa){const _wa=doc.createElement('a');_wa.className='cms-catalog-empty-wa cms-catalog-order';
  _wa.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+site+', saya mau tanya produk/layanan.');
  _wa.target='_blank';_wa.rel='noopener noreferrer';_wa.textContent='Tanya via WhatsApp';
  _wa.setAttribute('style','padding:13px 20px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:900;text-decoration:none;box-sizing:border-box');
  _eb.appendChild(_wa)}
 const _rs=doc.createElement('button');_rs.type='button';_rs.id='cmsCatalogReset';_rs.className='cms-filter-reset';
 _rs.textContent='↺ Tampilkan semua';_eb.appendChild(_rs);
 const _ar=doc.createElement('a');_ar.href=CMS_BASE+'artikel';_ar.textContent='Baca Artikel';
 _ar.setAttribute('style','padding:13px 20px;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font-weight:900;text-decoration:none;box-sizing:border-box');
 _eb.appendChild(_ar);empty.appendChild(_eb);
 main.appendChild(empty);
 if(wa&&orderable)main.appendChild(buildCartPanel(doc,db));
 return main;
}
/* fix144 katalog tidak boleh gagal total: bila builder utama
   error karena data aneh, tampilkan katalog aman sederhana
   (nama + harga + tautan detail) bukan halaman gagal dimuat. */
function buildCatalogMainSafe(doc,db,waFallback){
 try{return buildCatalogMainInner(doc,db,waFallback)}catch(e){
  const main=doc.createElement('main');main.className='cms-catalog-main cms-catalog-safe';
  main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%');
  const h=doc.createElement('h1');h.textContent='Katalog Produk & Layanan';main.appendChild(h);
  let items=[];try{items=catalogItems(db||{})}catch(_e){}
  if(!items.length){const p=doc.createElement('p');p.textContent='Katalog sedang disiapkan.';main.appendChild(p)}
  items.forEach(x=>{const card=doc.createElement('article');card.className='cms-catalog-card';
   const a=doc.createElement('a');a.href=CMS_BASE+'katalog/'+x.slug;a.textContent=x.name;card.appendChild(a);
   const pr=doc.createElement('p');pr.textContent=fmtRpFront(x.promo||x.price)+(x.unit||'');card.appendChild(pr);
   if(x.desc){const d=doc.createElement('p');d.className='cms-catalog-desc';d.textContent=x.desc;card.appendChild(d)}
   main.appendChild(card)});
  return main}}
function buildCatalogMain(doc,db,waFallback){return buildCatalogMainSafe(doc,db,waFallback)}
/* fix124 judul tab katalog dari filter URL aktif. */
function catalogTabTitle(site){
 try{const p=new URLSearchParams(location.search);const parts=[];
  if(p.get('kategori'))parts.push(p.get('kategori'));
  if(p.get('q'))parts.push('“'+p.get('q')+'”');
  const tl={produk:'Produk',layanan:'Layanan',paket:'Paket'}[p.get('tipe')];
  if(tl&&!p.get('kategori'))parts.push(tl);
  if(p.get('habis')==='1')parts.push('Habis / tidak tersedia');
  else if(p.get('tersedia')==='1')parts.push('Tersedia/pre-order');
  return (parts.length?'Katalog: '+parts.join(' · '):'Katalog Produk & Layanan')+' — '+site}catch(e){
  return 'Katalog Produk & Layanan — '+site}}
function applyCatalogToDoc(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const items=catalogItems(db||{});
 const url=location.origin+'/katalog';
 const ti=doc.querySelector('title');if(ti)ti.textContent=catalogTabTitle(site);
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content','Katalog produk & layanan '+site+' — harga jelas, pesan lewat WhatsApp.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 {const _im=items.length?productImage(db,items[0]):null;syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url,_im&&_im.src,_im&&_im.alt)}
 const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='catalog-schema';
 ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'ItemList',
  name:'Katalog Produk & Layanan — '+site,url:url,numberOfItems:items.length,...(maxUpdated(items)?{dateModified:maxUpdated(items)}:{}),
  itemListElement:items.map((x,i)=>({'@type':'ListItem',position:i+1,
   item:{'@type':'Product',name:x.name,...(x.imgSrc?{image:location.origin+x.imgSrc}:{}),
    ...(x.desc?{description:x.desc}:{}),...((x.sku||DEMO_SKU[x.name])?{sku:x.sku||DEMO_SKU[x.name]}:{}),...(x.cat?{category:x.cat}:{}),
    offers:{'@type':'Offer',priceCurrency:'IDR',price:x.promo||x.price,
     availability:x.stock==='Habis'?'https://schema.org/OutOfStock':x.stock==='Pre-order'?'https://schema.org/PreOrder':'https://schema.org/InStock',
     url:location.origin+'/katalog/'+x.slug}}}))}).replace(/</g,'\\u003c');
 doc.head.appendChild(ld);
 /* fix72 skeleton katalog cepat: preload 6 thumbnail katalog
    unik pertama (3 high, 3 auto) SEBELUM main dibangun, sama pola
    galeri fix70 — unduhan jalan paralel render, skeleton tidak
    lama. Eager di builder tetap, sisanya auto. */
 [...new Set(items.map(x=>{const im=productImage(db,x);return im&&cmsThumbSrc(im.src)}).filter(Boolean))].slice(0,6)
  .forEach((src,_pi)=>{const pl=doc.createElement('link');pl.rel='preload';pl.as='image';
   pl.href=src;pl.setAttribute('fetchpriority',_pi<3?'high':'auto');doc.head.appendChild(pl)});
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const _waM=doc.body.innerHTML.match(/wa\.me\/(\d{9,15})/);const main=buildCatalogMain(doc,db||{},_waM?_waM[1]:'');
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');if(h&&h.length>1)a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}

/* Detail produk publik /katalog/<slug>: halaman sendiri, schema Product,
   pesan WA + kembali katalog. Slug dari nama, unik per katalog. */
function productPhotoCredit(x){
 const c=String((x&&x.imgCredit)||'').trim();if(c)return c;
 const who={kuliner:'dapur kami',bengkel:'tim bengkel kami',barbershop:'barber tim kami',salon:'tim salon kami'}[x&&x.demoSeed]||'tim kami';
 return 'Foto '+String((x&&x.name)||'produk')+' oleh '+who}
function buildProductMain(doc,db,x,waFallback){
 const st=(db&&db.settings)||{};const site=brandName();
 let wa=String(st.wa||'').replace(/[^0-9]/g,'');if(wa.length<9||wa.length>15)wa=String(waFallback||'').replace(/[^0-9]/g,'');if(wa.length<9||wa.length>15)wa='';
 const main=doc.createElement('main');main.className='cms-product-main';
 main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d;margin-bottom:18px;display:flex;justify-content:flex-start;gap:8px 6px;flex-wrap:wrap;align-items:center');
 let _catHref=CMS_BASE+'katalog';try{const _ret=JSON.parse(sessionStorage.getItem('cmsCatalogReturn')||'null');
  if(_ret&&typeof _ret.search==='string'&&/^\?[a-z0-9=&%+._~-]*$/i.test(_ret.search))_catHref+=_ret.search}catch(e){}
 [['Beranda',CMS_BASE],['Katalog',_catHref]].forEach(([l,h],i)=>{
  if(i)bc.appendChild(doc.createTextNode(' › '));
  const a=doc.createElement('a');a.href=h;a.textContent=l;
  a.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(a)});
 bc.className='cms-breadcrumb';bc.appendChild(doc.createTextNode(' › '));const _bcCur=doc.createElement('span');_bcCur.textContent=x.name;_bcCur.className='cms-breadcrumb-current';_bcCur.setAttribute('aria-current','page');_bcCur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcCur);
 /* fix147 Semua Katalog selalu bersih tanpa filter lama;
    breadcrumb Katalog tetap kembali ke filter sebelumnya. */
 const backTop=doc.createElement('a');backTop.href=CMS_BASE+'katalog';backTop.textContent='\u2190 Semua Katalog';
 backTop.addEventListener('click',()=>{try{sessionStorage.removeItem('cmsCatalogReturn')}catch(e){}});
 backTop.className='cms-product-back';
 backTop.setAttribute('style','margin-left:auto;color:#0b1e3f;font-weight:900;text-decoration:none;border:2px solid #e3e8f2;border-radius:999px;padding:7px 14px;background:#fff');
 bc.appendChild(backTop);main.appendChild(bc);
 const card=doc.createElement('article');card.className='cms-product-card';
 card.setAttribute('style','background:#fff;border:1px solid #e3e8f2;border-radius:26px;padding:28px;box-shadow:none;box-sizing:border-box;overflow:visible');
 /* Desktop: dua kolom foto kiri + info/harga/tombol kanan. HP: tumpuk
    foto, judul, harga dekat tombol (media query kelas khusus). */
 if(!doc.getElementById('cms-product-style')){const ps=doc.createElement('style');ps.id='cms-product-style';
  ps.textContent='.cms-product-layout{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:30px;align-items:start}'
  +'.cms-product-maincol{grid-column:1;grid-row:1;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:22px;align-items:start}'
  /* Gambar besar komposisi produk terpusat: aspek 4/3, fokus tengah. */
  +'.cms-product-media{margin:0;overflow:hidden;border-radius:22px;aspect-ratio:4/3;min-width:0;background:#e3d9c2}'
  +'.cms-product-media img{width:100%;height:100%;object-fit:contain;object-position:50% 50%;display:block;background:#f7ead2}'
  +'.cms-product-info{min-width:0;padding:6px 0;text-align:left}'
  +'.cms-product-info h1,.cms-product-info h2,.cms-spec-table,.cms-spec-table th,.cms-spec-table td{text-align:left !important}'
  +'.cms-product-aside{position:sticky;grid-column:2;grid-row:1;top:calc(var(--cms-header-h,84px) + var(--cms-cartbar-h,56px) + 48px);background:#fbfcff;border:1px solid #e3e8f2;border-radius:22px;padding:22px;box-sizing:border-box}'
  /* Bawah seimbang full-width: spesifikasi + produk lain selebar kartu,
     tidak menyisakan kolom kosong di bawah sidebar. */
  +'.cms-product-below{grid-column:1;grid-row:2;min-width:0}'
  +'.cms-product-below .cms-spec-table{max-width:none;width:100%}'
  +'.cms-product-aside{grid-row:1/span 2}'
  +'.cms-product-aside .cms-product-price{white-space:normal}'
  /* Tombol harga satu baris penuh, ikon sejajar teks. */
  +'.cms-aside-actions{display:grid;gap:10px}'
  +'.cms-aside-actions>a,.cms-aside-actions>button{display:inline-flex !important;align-items:center;justify-content:center;gap:8px;width:100%;height:52px;min-height:52px;max-height:52px;padding:13px 16px !important;white-space:nowrap;box-sizing:border-box}'
  +'.cms-aside-actions .cms-wa-icon{margin-right:0 !important}'
  +'@media(max-width:1024px){.cms-product-layout{display:flex;flex-direction:column;gap:18px}.cms-product-maincol{display:contents}.cms-product-info{order:1}.cms-product-media{order:2;aspect-ratio:16/10;max-height:440px}.cms-product-aside{order:3;position:static !important}.cms-product-photo-credit{order:3}.cms-product-descbox{order:4}.cms-product-below{order:5}}'+'@media(max-width:640px){.cms-product-main{padding:12px 12px 44px !important}.cms-product-card{padding:16px !important;border-radius:22px !important}.cms-product-layout{gap:12px !important}.cms-product-media{aspect-ratio:16/9}.cms-product-info h1{font-size:28px !important;margin-bottom:6px !important}.cms-product-badges{margin-bottom:6px !important}.cms-aside-price{padding:16px !important}.cms-product-price strong{font-size:26px !important}.cms-product-stock{margin-bottom:10px !important}.cms-aside-actions{grid-template-columns:1fr 1fr !important;gap:8px !important}.cms-aside-actions>a,.cms-aside-actions>button{font-size:13.5px !important;padding:10px 8px !important}.cms-product-desc{font-size:15.5px !important;line-height:1.65 !important;margin:0 !important}.cms-breadcrumb{margin-bottom:12px !important}.cms-product-back{margin-left:0 !important}}'
  +'@media(max-width:820px){.cms-product-maincol{grid-template-columns:1fr;gap:18px}'
  +'.cms-product-media{margin:0;border-radius:22px}.cms-product-media img{height:100%}'
  +'.cms-product-info{padding:0}}';
  doc.head.appendChild(ps)}
 const layout=doc.createElement('div');layout.className='cms-product-layout';
 const mainCol=doc.createElement('div');mainCol.className='cms-product-maincol';
 const media=doc.createElement('div');media.className='cms-product-media';
 const info=doc.createElement('div');info.className='cms-product-info';
 const aside=doc.createElement('aside');aside.className='cms-product-aside';
 aside.setAttribute('aria-label','Harga dan pemesanan '+x.name);
 const im=productImage(db,x);
 if(im){const img=doc.createElement('img');img.src=im.src;img.alt=im.alt||x.name;img.loading='eager';img.decoding='async';
  /* fix71 foto detail cepat tidak pending: srcset WebP 480 + JPG
     penuh 800, HP mengambil WebP ringan, desktop JPG tajam;
     preload srcset dipasang applyProductToDoc + head 404. */
  const _th=cmsThumbSrc(im.src);
  if(_th!==im.src){img.srcset=_th+' 480w, '+im.src+' 800w';img.sizes='(max-width:1024px) 100vw, 734px'}
  img.dataset.cmsFullSrc=im.src;cmsMarkPending(img);
  img.setAttribute('fetchpriority','high');img.width=1200;img.height=900;
  const _lb=doc.createElement('button');_lb.type='button';_lb.className='cms-galeri-open cms-product-zoom';
  _lb.dataset.galTitle=x.name;_lb.dataset.galCaption=x.desc||'';
  _lb.dataset.galCredit=productPhotoCredit(x);
  _lb.setAttribute('aria-label','Perbesar foto '+x.name+'. Kredit foto: '+productPhotoCredit(x));
  _lb.setAttribute('style','display:block;width:100%;height:100%;padding:0;border:0;background:none;cursor:zoom-in');
  _lb.appendChild(img);media.appendChild(_lb)}
 else{const fb=fallbackCover(doc,x.name,x.cat,{banner:true,height:420,radius:0,kicker:'Katalog'});
  fb.style.margin='0';fb.style.height='100%';fb.style.minHeight='420px';media.appendChild(fb)}
 mainCol.appendChild(info);mainCol.appendChild(media);
 if(im){const _cr=doc.createElement('p');_cr.className='cms-product-photo-credit';
  _cr.textContent='📷 Kredit foto: '+productPhotoCredit(x);
  _cr.setAttribute('style','margin:-8px 0 0;color:#4d5f7d;font-size:13px;font-weight:700;line-height:1.5;text-align:left');
  mainCol.appendChild(_cr)}
 const descBox=doc.createElement('div');descBox.className='cms-product-descbox';mainCol.appendChild(descBox);
 const below=doc.createElement('div');below.className='cms-product-below';
 layout.appendChild(mainCol);layout.appendChild(aside);layout.appendChild(below);card.appendChild(layout);
 info.appendChild(productBadges(doc,x));
 const h1=doc.createElement('h1');h1.textContent=x.name;
 h1.setAttribute('style','font-size:clamp(28px,5vw,42px);line-height:1.12;margin:0 0 12px;color:#0b1e3f');info.appendChild(h1);
 {const _ul=updatedLine(doc,db,x.updated,'cms-product-updated');if(_ul){_ul.style.margin='0 0 12px';info.appendChild(_ul)}}
 {const _rl=productRatingLine(doc,db,x,'cms-product-rating');_rl.style.margin='0 0 6px';info.appendChild(_rl)}
 {const _sl=productStockLine(doc,x,'cms-product-stock-line');_sl.style.margin='0 0 12px';info.appendChild(_sl)}
 const _demoRow=(DEMO_CATALOG[x.demoSeed]||[]).find(r=>r[0]===x.name);
 const _desc=(x.desc&&x.desc.length>=120)?x.desc:(_demoRow?_demoRow[4]:(x.desc||''));
 const _descShow=(x.specUsage||(DEMO_SPECS[x.name]||{}).specUsage)
  ?_desc.replace(/\s*(?:Cara pakai|Cara booking|Proses):[^]*?(?=\s+Stok\b|$)/i,' ').replace(/\s{2,}/g,' ').trim():_desc;
 if(_descShow){const d=doc.createElement('p');d.className='cms-product-desc';d.textContent=_descShow;
  d.setAttribute('style','color:#47597a;line-height:1.75;font-size:16.5px;margin:0 0 18px');descBox.appendChild(d)}
 const ah=doc.createElement('h2');ah.textContent='Harga & Pemesanan';
 ah.setAttribute('style','font-size:17px;margin:0 0 4px;color:#0b1e3f');aside.appendChild(ah);
 /* Ringkasan panel: nama produk saja — kategori/jenis/stok sudah
    tampil sekali sebagai chip di atas judul, tidak diduplikat di sini. */
 const _apn=doc.createElement('p');_apn.className='cms-aside-product-name';
 _apn.textContent=x.name;
 _apn.setAttribute('style','margin:0 0 12px;color:#4d5f7d;font-size:13.5px;font-weight:700;line-height:1.45');
 aside.appendChild(_apn);
 const pr=doc.createElement('p');pr.className='cms-product-price';pr.setAttribute('style','margin:0 0 8px;color:#0b1e3f;line-height:1.35');
 /* fix140 harga utama detail Potong Rambut = rentang gaya katalog
    yang sama dengan beranda, bukan harga dasar tunggal Rp35.000. */
 const _styleRange=(x.name==='Potong Rambut')
  ?catalogItems(db).filter(y=>/^Potong (Fade|Undercut|Pompadour|Buzz Cut)$/.test(y.name)):[];
 const _stylePrices=_styleRange.map(y=>y.promo||y.price);
 const _isStyleRange=_styleRange.length>1&&Math.min(..._stylePrices)<Math.max(..._stylePrices);
 if(x.promo&&!_isStyleRange){const sEl=doc.createElement('s');sEl.textContent=fmtRpFront(x.price);
  sEl.setAttribute('style','color:#4d5f7d;margin-right:10px;font-size:18px');pr.appendChild(sEl)}
 const strong=doc.createElement('strong');strong.className='cms-price-main';strong.textContent=_isStyleRange?fmtRpFront(Math.min(..._stylePrices))+'\u2013'+fmtRpFront(Math.max(..._stylePrices)):fmtRpFront(x.promo||x.price);
 strong.setAttribute('style','font-size:30px');pr.appendChild(strong);
 /* fix72 label hemat harga coret di detail: coret + Hemat% sama
    seperti kartu katalog/beranda (temuan publik detail tanpa
    keterangan hemat). Harga boleh membungkus agar label tidak
    meluber di HP. */
 if(x.promo&&!_isStyleRange){const hm=doc.createElement('span');hm.className='cms-hemat-label';
  hm.textContent=' Hemat '+Math.round((1-x.promo/x.price)*100)+'%';
  hm.setAttribute('style','color:#8a1f1f;font-weight:900;font-size:15px;white-space:nowrap');pr.appendChild(hm)}
 if(x.unit){const u=doc.createElement('span');u.textContent=x.unit;
  u.setAttribute('style','color:#4d5f7d');pr.appendChild(u)}
 aside.appendChild(pr);
 /* fix130 detail Potong Rambut: harga dasar tetap, tapi gaya
    pilihan punya harga sendiri — jelaskan rentang + per gaya dari
    katalog yang sama agar tidak bertentangan daftar harga/kartu. */
 if(x.name==='Potong Rambut'){
  const _gaya=catalogItems(db).filter(y=>/^Potong (Fade|Undercut|Pompadour|Buzz Cut)$/.test(y.name));
  if(_gaya.length>1){
   const _ps=_gaya.map(y=>y.promo||y.price);
   const note=doc.createElement('p');note.className='cms-price-range-note';
   note.textContent='Harga akhir tergantung gaya yang dipilih: rentang '
    +fmtRpFront(Math.min(..._ps))+'\u2013'+fmtRpFront(Math.max(..._ps))+(x.unit||'')+' — '
    +_gaya.map(y=>y.name.replace(/^Potong /,'')+' '+fmtRpFront(y.promo||y.price)+(y.duration?' ('+y.duration+')':'')).join(', ')
    +'. Gaya lain di luar daftar dikonfirmasi barber sebelum mulai.';
   note.setAttribute('style','margin:0 0 12px;padding:10px 12px;border-radius:14px;background:var(--cms-panel-tint,#eef5ef);color:var(--cms-panel-fg,#12362a);font-size:13.5px;font-weight:700;line-height:1.6;box-sizing:border-box');
   aside.appendChild(note);
   /* fix141 pemilih gaya detail Potong Rambut: harga utama,
      durasi, subtotal, pesan WA, dan item keranjang mengikuti
      gaya terpilih dari katalog (bukan harga dasar induk). */
   const pick=doc.createElement('div');pick.className='cms-style-picker';
   pick.setAttribute('style','margin:0 0 14px;padding:12px 14px;border:1px solid #e3e8f2;border-radius:16px;background:#fbfcff;box-sizing:border-box');
   const plab=doc.createElement('label');plab.htmlFor='cmsDetailStyle';
   plab.textContent='Pilih gaya';
   plab.setAttribute('style','display:block;font-weight:900;color:#0b1e3f;margin:0 0 8px;font-size:14.5px');
   pick.appendChild(plab);
   const psel=doc.createElement('select');psel.id='cmsDetailStyle';psel.className='cms-detail-style';
   psel.setAttribute('aria-label','Pilih gaya potong rambut');
   /* fix142 dropdown native memotong teks gaya (ruang aside sempit):
      pilihan gaya jadi kartu radio dua baris, teks harga+durasi utuh
      membungkus tanpa terpotong; select tetap ada tersembunyi
      sebagai sumber nilai untuk subtotal/WA/keranjang. */
   psel.setAttribute('style','position:absolute;width:1px;height:1px;opacity:0;pointer-events:none');
   psel.setAttribute('aria-hidden','true');psel.tabIndex=-1;
   _gaya.forEach(y=>{const o=doc.createElement('option');o.value=y.id;
    o.textContent=y.name.replace(/^Potong /,'')+' — '+fmtRpFront(y.promo||y.price)+(y.unit||x.unit||'')
     +(y.duration?' · '+y.duration:'');psel.appendChild(o)});
   pick.appendChild(psel);
   const grid=doc.createElement('div');grid.className='cms-style-grid';
   grid.setAttribute('role','radiogroup');grid.setAttribute('aria-label','Pilih gaya potong rambut');
   grid.setAttribute('style','display:grid;grid-template-columns:1fr 1fr;gap:8px');
   _gaya.forEach((y,i)=>{const lab=doc.createElement('label');
    lab.className='cms-style-option'+(i===0?' cms-style-option-on':'');
    lab.setAttribute('style','display:block;box-sizing:border-box;min-width:0;padding:9px 8px;border:1.5px solid '+(i===0?'#b98a00':'#cfd9ea')+';border-radius:14px;background:'+(i===0?'#fff8dd':'#fff')+';cursor:pointer;line-height:1.45;overflow-wrap:normal;word-break:normal');
    const r=doc.createElement('input');r.type='radio';r.name='cmsDetailStyleRadio';
    r.value=y.id;r.checked=i===0;r.className='cms-style-radio';
    r.setAttribute('style','accent-color:#b98a00;margin:0 6px 0 0;vertical-align:-1px');
    lab.appendChild(r);
    const nm=doc.createElement('b');nm.textContent=y.name.replace(/^Potong /,'');
    nm.setAttribute('style','color:#0b1e3f;font-size:14.5px');lab.appendChild(nm);
    /* fix143 harga gaya baris sendiri nowrap agar '/orang' tidak
       patah (Rp35.000/or ang), durasi baris berikutnya. */
    const dt=doc.createElement('span');dt.className='cms-style-option-detail';
    dt.setAttribute('style','display:block;color:#33415e;font-size:12px;letter-spacing:-.2px;font-weight:700;margin-top:2px;line-height:1.5');
    const _pr=doc.createElement('span');_pr.className='cms-style-price';
    _pr.textContent=fmtRpFront(y.promo||y.price)+(y.unit||x.unit||'');
    _pr.setAttribute('style','display:block;white-space:nowrap;overflow-wrap:normal;word-break:normal');
    dt.appendChild(_pr);
    if(y.duration){const _du=doc.createElement('span');_du.className='cms-style-duration';
     _du.textContent=y.duration;
     _du.setAttribute('style','display:block;white-space:nowrap;overflow-wrap:normal;word-break:normal');
     dt.appendChild(_du)}
    lab.appendChild(dt);grid.appendChild(lab)});
   pick.appendChild(grid);
   const psum=doc.createElement('p');psum.className='cms-style-selected';
   psum.setAttribute('aria-live','polite');
   const _g0=_gaya[0];
   psum.textContent='Gaya terpilih: '+_g0.name.replace(/^Potong /,'')+' — '
    +fmtRpFront(_g0.promo||_g0.price)+(_g0.unit||x.unit||'')
    +(_g0.duration?' · '+_g0.duration:'');
   psum.setAttribute('style','margin:8px 0 0;color:#0b1e3f;font-weight:900;line-height:1.5;overflow-wrap:normal;word-break:normal');
   pick.appendChild(psum);aside.appendChild(pick);
   const _anak=catalogItems(db).find(y=>y.name==='Potong Anak');
   if(_anak){const cp=doc.createElement('p');cp.className='cms-child-link-note';
    cp.setAttribute('style','margin:0 0 14px;color:#33415e;font-size:13.5px;font-weight:700;line-height:1.6');
    cp.appendChild(doc.createTextNode('Untuk anak usia 5–12 tahun ada layanan terpisah: '));
    const ca=doc.createElement('a');ca.href=CMS_BASE+'katalog/'+_anak.slug;
    ca.textContent='detail Potong Anak';
    ca.setAttribute('style','color:#7a5c00;font-weight:900;text-decoration:underline;text-underline-offset:3px');
    cp.appendChild(ca);cp.appendChild(doc.createTextNode(' · '));
    const cf=doc.createElement('a');cf.href=CMS_BASE+'faq#demo-faq-barbershop-4';
    cf.textContent='FAQ potong anak';
    cf.setAttribute('style','color:#7a5c00;font-weight:900;text-decoration:underline;text-underline-offset:3px');
    cp.appendChild(cf);aside.appendChild(cp)}}}
 const stock=doc.createElement('p');stock.className='cms-product-stock';
 stock.textContent=isAvailItem(x)
  ?(x.stock==='Habis'?'Tidak tersedia — tanya admin untuk jadwal berikutnya.'
   :x.stock==='Pre-order'?'Ketersediaan: Pre-order — jadwal dikonfirmasi admin via WhatsApp.'
   :'Ketersediaan: Tersedia — booking via WhatsApp.')
  :(x.stock==='Habis'?'Stok habis — tanya admin untuk restock.'
  :x.stock==='Pre-order'?'Pre-order — estimasi ready dikonfirmasi admin via WhatsApp.'
  :(x.stockQty!==''&&x.stockQty!=null?'Stok '+Number(x.stockQty).toLocaleString('id-ID')+' '+unitLabel(x)+' tersedia — siap dipesan hari ini.':'Stok tersedia — siap dipesan hari ini.'));
 stock.setAttribute('style','color:#116149;font-weight:800;margin:0 0 14px'); aside.appendChild(stock);
 /* Ringkasan spesifikasi di aside agar terlihat di fold pertama;
    tabel lengkap tetap di bawah. */
 /* fix80 detail produk isi berat bahan kedaluwarsa tampil di
    ringkasan fold pertama + tabel spesifikasi lengkap. */
 {const _netto=x.specNetto||DEMO_NETTO[x.name],_berat=x.specWeight||(DEMO_SPECS[x.name]||{}).specWeight;
  const _sm=[['SKU',x.sku||DEMO_SKU[x.name]],['Isi netto',_netto],['Berat',_berat&&_berat!==_netto?_berat:''],
   ['Isi',packageContentsText(db,x)||x.specContents||(DEMO_SPECS[x.name]||{}).specContents],
   ['Bahan / komposisi',x.specIngredients||(DEMO_SPECS[x.name]||{}).specIngredients],
   ['Tanggal kedaluwarsa',(x.expiryDate||DEMO_EXPIRY_DATE[x.name])?catalogDateLabel(x.expiryDate||DEMO_EXPIRY_DATE[x.name])+catalogDateNote(x.expiryDate||DEMO_EXPIRY_DATE[x.name],'expiry'):''],
   ['Kedaluwarsa / masa simpan',x.specExpiry||(DEMO_SPECS[x.name]||{}).specExpiry],
   ['Hold',x.specHold||(DEMO_SPECS[x.name]||{}).specHold]].filter(r=>String(r[1]||'').trim());
  if(_sm.length){const sm=doc.createElement('div');sm.className='cms-spec-mini';
   sm.setAttribute('aria-label','Ringkasan spesifikasi');
   _sm.forEach(([k,v])=>{const row=doc.createElement('div');
    const b=doc.createElement('b');b.textContent=k+': ';row.appendChild(b);
    row.appendChild(doc.createTextNode(String(v)));sm.appendChild(row)});
   aside.appendChild(sm)}}
 /* fix134 syarat paket tampil utuh di detail: masa berlaku,
    jumlah orang/kendaraan, rincian komponen + harga satuan,
    total satuan dan hemat terhitung (bukan klaim tanpa rincian).
    Komponen format per baris "Nama — RpNN.NNN" dari menu Katalog. */
 {const _pv=packageValidityLabel(x),_pp=String(x.packagePersons||'').trim(),
   _pc=packageComponentsLabel(x);
  if(_pv||_pp||_pc||x.sku||DEMO_SKU[x.name]||x.bookingDeadline||DEMO_BOOKING_DEADLINE[x.name]){const sec=doc.createElement('section');sec.className='cms-package-terms';
   sec.setAttribute('style','background:#f4f6fb;border:1px solid #e3e8f2;border-radius:14px;padding:16px 18px;margin:0 0 18px;text-align:left');
   const h=doc.createElement('h2');
   /* fix146 heading produk fisik bukan Syarat booking */
   h.textContent=(_pv||_pp||_pc)?'Syarat & rincian paket':(isAvailItem(x)?'Syarat booking':'Rincian produk');
   h.setAttribute('style','font-size:19px;margin:0 0 10px;color:#0b1e3f');sec.appendChild(h);
   const line=(label,val)=>{if(!val)return;const p=doc.createElement('p');
    p.setAttribute('style','margin:0 0 8px;line-height:1.55;color:#33415e');
    const b=doc.createElement('b');b.textContent=label+': ';p.appendChild(b);
    p.appendChild(doc.createTextNode(val));sec.appendChild(p)};
   line('SKU',x.sku||DEMO_SKU[x.name]||'');
   line('Masa berlaku',_pv);line('Untuk',_pp);
   {const _bd=x.bookingDeadline||DEMO_BOOKING_DEADLINE[x.name];
    if(_bd)line('Batas booking',catalogDateLabel(_bd)+catalogDateNote(_bd,'booking'))}
   if(_pc){const rows=_pc.split(/\n|;/).map(t=>t.trim()).filter(Boolean).map(t=>{
     const m=t.match(/^(.*?)[—–-]\s*Rp\s*([0-9.]+)\s*$/i);
     return m?{name:m[1].trim(),price:syncPackageComponentPrice(db,m[1].trim(),parseInt(m[2].replace(/\./g,''),10)||0),explicit:true}:{name:t,price:0}});
    const ul=doc.createElement('ul');ul.setAttribute('style','margin:0 0 10px;padding-left:20px;line-height:1.7;color:#33415e');
    rows.forEach(r=>{const li=doc.createElement('li');
     /* fix153 komponen berupa paket lain: harga yang tampil
        adalah total satuan isinya, diberi keterangan agar tidak
        dikira harga paketnya. */
     const _nested=(()=>{const _n=v=>String(v||'').toLowerCase().replace(/\s+/g,' ').trim();
      const _a={'servis ringan':'paket ringan'};
      const _h=catalogItems(db).find(y=>_n(y.name)===(_a[_n(r.name)]||_n(r.name))&&_n(y.name)!==_n(x.name));
      return _h&&packageComponentRows(_h).length?_h:null})();
     li.textContent=r.name+(r.price?' — '+fmtRpFront(r.price):(r.explicit?' — Rp0':''))
      +(_nested?' (total satuan isinya; harga paketnya '+fmtRpFront(_nested.promo||_nested.price)+')':'');
     /* fix152 komponen berupa paket lain dibuka rincian isinya */
     const _sub=(()=>{const _norm=v=>String(v||'').toLowerCase().replace(/\s+/g,' ').trim();
      const _alias={'servis ringan':'paket ringan'};
      const _hit=catalogItems(db).find(y=>_norm(y.name)===(_alias[_norm(r.name)]||_norm(r.name))&&_norm(y.name)!==_norm(x.name));
      return _hit?packageContentsList(db,_hit):[]})();
     if(_sub.length){const _sul=doc.createElement('ul');_sul.className='cms-package-subcontents';
      _sul.setAttribute('style','margin:4px 0 2px;padding-left:18px;line-height:1.6');
      _sub.forEach(t=>{const _sli=doc.createElement('li');_sli.textContent=t;_sul.appendChild(_sli)});
      li.appendChild(_sul)}
     ul.appendChild(li)});
    sec.appendChild(ul);
    const total=rows.reduce((a,r)=>a+r.price,0),pay=x.promo||x.price;
    if(total>0){line('Total harga satuan',fmtRpFront(total));
     if(total>pay)line('Hemat',fmtRpFront(total-pay)+' dibanding beli satuan ('+fmtRpFront(total)+' → '+fmtRpFront(pay)+')');
     line('Metode hitung hemat','semua komponen dihitung dari harga satuan lepas; '
      +'komponen yang berupa paket dibuka total satuan isinya, bukan harga paketnya. '
      +'Metode sama untuk semua paket.');
     /* fix154 patokan potong semua gaya: komponen potong paket
        dihitung satu patokan (harga induk Potong Rambut, demo
        Rp35.000 = Fade/Undercut), padahal satuan gaya sebenarnya
        berentang (Buzz Cut Rp25.000-Pompadour Rp40.000). Hemat
        yang tertulis memakai patokan itu; hemat aktual mengikuti
        gaya terpilih, harga paketnya sendiri tetap. */
     {const _styles=catalogItems(db).filter(y=>/^Potong (Fade|Undercut|Pompadour|Buzz Cut)$/.test(y.name));
      const _parent=catalogItems(db).find(y=>y.name==='Potong Rambut');
      const _hasPotong=rows.some(r=>/potong rambut/i.test(r.name))
       ||packageContentsList(db,x).some(t=>/potong rambut/i.test(t));
      if(_hasPotong&&_parent&&_styles.length>1){
       const _pr=_styles.map(y=>({n:y.name.replace(/^Potong /,''),p:y.promo||y.price}))
        .sort((a,b)=>a.p-b.p);
       const _pat=_parent.promo||_parent.price;
       if(_pr[0].p<_pr[_pr.length-1].p)
        line('Patokan potong semua gaya','komponen potong dihitung patokan '
         +fmtRpFront(_pat)+' (harga gaya '
         +_pr.filter(y=>y.p===_pat).map(y=>y.n).join('/')+'); '
         +'harga satuan gaya sebenarnya '+fmtRpFront(_pr[0].p)+'–'
         +fmtRpFront(_pr[_pr.length-1].p)+' ('+_pr[0].n+' '+fmtRpFront(_pr[0].p)
         +', '+_pr[_pr.length-1].n+' '+fmtRpFront(_pr[_pr.length-1].p)+'), '
         +'jadi hemat aktual bisa lebih kecil atau lebih besar mengikuti gaya '
         +'yang dipilih; harga paket tetap '+fmtRpFront(pay)+'.')}}}
    /* fix139+fix150 durasi paket sinkron komponen: rincian durasi
       tiap komponen dari katalog + total paket; bila total lebih
       singkat dari penjumlahan penuh, penjelasannya spesifik isi
       paket itu (packageDurationNote), bukan contoh generik. */
    {const _durs=rows.map(r=>({name:r.name,dur:packageComponentDuration(db,r.name)}))
       .filter(r=>r.dur);
     if(_durs.length&&x.duration){
      const _sum=_durs.reduce((a,r)=>{const g=durationRangeMinutes(r.dur);
        return g?{min:a.min+g.min,max:a.max+g.max}:a},{min:0,max:0});
      const _tot=durationRangeMinutes(x.duration);
      line('Durasi komponen',_durs.map(r=>r.name+' '+r.dur).join('; ')
       +'. '+packageDurationNote(x,rows,_durs,!!(_tot&&_sum.max>_tot.max))
       +'; jadwal pasti dikonfirmasi admin saat booking.')}}
   }
   below.appendChild(sec)}}
 /* Tabel spesifikasi terpisah dari deskripsi: berat/dimensi/isi/
    hold/shine/cara pakai. Data lama tanpa field spesifikasi diurai
    dari deskripsi demo (isi/cara pakai) agar tabel tetap tampil. */
 const _specRows=[];
 const _pushSpec=(k,v)=>{v=String(v||'').trim();if(v)_specRows.push([k,v])};
 const _demoSpec=DEMO_SPECS[x.name]||{};
 {const _n2=x.specNetto||DEMO_NETTO[x.name],_b2=x.specWeight||_demoSpec.specWeight;
  _pushSpec('SKU',x.sku||DEMO_SKU[x.name]);_pushSpec('Isi netto',_n2);if(_b2&&_b2!==_n2)_pushSpec('Berat',_b2)}
 _pushSpec('Dimensi',x.specSize||_demoSpec.specSize);
 _pushSpec('Isi / termasuk',packageContentsText(db,x)||x.specContents||_demoSpec.specContents);
 _pushSpec('Bahan / komposisi',x.specIngredients||_demoSpec.specIngredients);
 _pushSpec('Tanggal kedaluwarsa',(x.expiryDate||DEMO_EXPIRY_DATE[x.name])?catalogDateLabel(x.expiryDate||DEMO_EXPIRY_DATE[x.name])+catalogDateNote(x.expiryDate||DEMO_EXPIRY_DATE[x.name],'expiry'):'');
 _pushSpec('Kedaluwarsa / masa simpan',x.specExpiry||_demoSpec.specExpiry);
 _pushSpec('Batas booking',(x.bookingDeadline||DEMO_BOOKING_DEADLINE[x.name])?catalogDateLabel(x.bookingDeadline||DEMO_BOOKING_DEADLINE[x.name])+catalogDateNote(x.bookingDeadline||DEMO_BOOKING_DEADLINE[x.name],'booking'):'');
  /* fix142 spesifikasi Mulai terakhir sinkron gaya terpilih, bukan
     durasi induk 15–60: awal gaya pertama (Fade selesai maks
     21.15), berubah mengikuti pemilih gaya di panel. */
  {const _eff0=(x.name==='Potong Rambut'&&_styleRange.length)?_styleRange[0]:x;
   const _ls=bookingLastStart(_eff0);if(_ls){_pushSpec('Jam tutup',_ls.close+' WIB');
   _specRows.push(['Mulai terakhir',bookingLastStartNote(_ls,true)+(x.name==='Potong Rambut'?' (gaya '+_eff0.name.replace(/^Potong /,'')+')':''),'cms-spec-last-start'])}}
  if(x.maxPersons)_pushSpec('Maks jumlah per pesanan',x.maxPersons+' '+(x.unit==='/orang'?'orang':unitLabel(x))+' sesuai kapasitas booking');
 _pushSpec('Hold',x.specHold||_demoSpec.specHold);
 _pushSpec('Shine / hasil akhir',x.specShine||_demoSpec.specShine);
 let _usage=x.specUsage||_demoSpec.specUsage||packageUsageText(db,x)||'';
 if(!_usage){const m=_desc.match(/(?:Cara pakai|Cara booking|Proses):\s*(.+)$/i);
  if(m){_usage=(m[1].match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[]).map(t=>t.trim()).filter(t=>!/^(stok|harga|ongkir|bisa diambil|ambil di|kirim|ready)\b/i.test(t.trim())).join(' ');_usage=_usage.charAt(0).toUpperCase()+_usage.slice(1)}}
 /* Cara pakai tampil SEKALI sebagai langkah bernomor di bawah,
    tidak didobel sebagai baris tabel spesifikasi. */
 if(_specRows.length){const sh=doc.createElement('h2');sh.textContent='Spesifikasi';
  sh.className='cms-spec-title';sh.setAttribute('style','font-size:19px;margin:26px 0 10px;color:#0b1e3f;text-align:left');below.appendChild(sh);
  const tbl=doc.createElement('table');tbl.className='cms-spec-table';
  tbl.setAttribute('style','width:100%;border-collapse:collapse;margin:0 0 18px;font-size:14.5px;text-align:left');
  _specRows.forEach(([k,v,cls],i)=>{const tr=doc.createElement('tr');
   tr.setAttribute('style','background:'+(i%2?'#fff':'#f4f6fb'));
   const th=doc.createElement('th');th.scope='row';th.textContent=k;
   th.setAttribute('style','text-align:left;vertical-align:top;padding:10px 12px;border:1px solid #e3e8f2;color:#0b1e3f;width:30%;box-sizing:border-box');
   const td=doc.createElement('td');td.textContent=v;
   if(cls){td.className=cls;td.dataset.specLastStart='1'}
   td.setAttribute('style','padding:10px 12px;border:1px solid #e3e8f2;color:#33415e;line-height:1.55;box-sizing:border-box');
   tr.appendChild(th);tr.appendChild(td);tbl.appendChild(tr)});
  below.appendChild(tbl)}
 /* Cara pakai langkah jelas + pilihan isi + ulasan pembeli:
    detail produk tidak hanya tabel spesifikasi. */
 {const _rawSteps=String(_usage||'').split(/;|\.(?=\s|$)/).map(t=>t.trim()).filter(t=>t.length>3);
  const _steps=[];
  _rawSteps.forEach(t=>{const frag=/^[a-z]/.test(t)&&_steps.length;
   if(frag)_steps[_steps.length-1]+='; '+t;
   else _steps.push(t.charAt(0).toUpperCase()+t.slice(1))});
  for(let i=0;i<_steps.length;i++)_steps[i]=_steps[i].replace(/\.+$/,'')+'.';
  if(_steps.length){
   const uh=doc.createElement('h2');uh.textContent=isServiceItem(x)?'Cara booking / proses':'Cara pakai';
   uh.className='cms-usage-title';uh.setAttribute('style','font-size:19px;margin:26px 0 10px;color:#0b1e3f;text-align:left');below.appendChild(uh);
   const ol=doc.createElement('ol');ol.className='cms-usage-steps';
   ol.setAttribute('style','margin:0 0 18px;padding-left:22px;color:#33415e;line-height:1.7;display:grid;gap:6px');
   _steps.forEach(t=>{const li=doc.createElement('li');li.textContent=t;ol.appendChild(li)});
   below.appendChild(ol)}
  let _isi=packageContentsText(db,x)||x.specContents||_demoSpec.specContents||'';
  if(!String(_isi).trim()){
   const _first=(String(_desc||'').match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[])[0]||'';
   const _parts=_first.replace(/\.$/,'').split(/[,;]/).map(t=>t.trim()).filter(t=>t.length>2).slice(0,6)
    .map(t=>t.charAt(0).toUpperCase()+t.slice(1));
   _isi=_parts.length?_parts.join('; '):x.name;}
  if(_isi){
   const ih=doc.createElement('h2');ih.textContent='Pilihan isi / yang Anda dapat';
   ih.className='cms-contents-title';ih.setAttribute('style','font-size:19px;margin:26px 0 10px;color:#0b1e3f;text-align:left');below.appendChild(ih);
   const ul2=doc.createElement('ul');ul2.className='cms-contents-list';
   ul2.setAttribute('style','margin:0 0 18px;padding-left:22px;color:#33415e;line-height:1.7;display:grid;gap:6px');
   const _isiItems=String(_isi).split(/[;\n\u2022]+/).map(t=>t.trim()).filter(Boolean);
   let _isiList=_isiItems.length>1?_isiItems:String(_isi).split(/,(?!\d)/).map(t=>t.trim()).filter(Boolean);
   if(!_isiList.length)_isiList=[x.name];
   const _intro=doc.createElement('p');_intro.className='cms-contents-intro';
   _intro.textContent=_isiList.length>1?('Yang Anda dapat ('+_isiList.length+' item):'):'Yang Anda dapat:';
   _intro.setAttribute('style','margin:0 0 8px;color:#4d5f7d;font-weight:700');below.appendChild(_intro);
   ul2.setAttribute('style','margin:0 0 18px;padding:0;list-style:none;color:#33415e;line-height:1.65;display:grid;gap:7px');
   _isiList.forEach(t=>{const li=doc.createElement('li');li.className='cms-contents-item';
    li.setAttribute('style','display:flex;gap:9px;align-items:flex-start');
    const _ck=doc.createElement('span');_ck.textContent='✓';_ck.setAttribute('aria-hidden','true');
    _ck.setAttribute('style','flex:0 0 22px;width:22px;height:22px;border-radius:50%;background:#e6f7ec;color:#116149;display:grid;place-items:center;font-weight:900;font-size:13px;margin-top:1px');
    li.appendChild(_ck);const _tx=doc.createElement('span');_tx.textContent=t;li.appendChild(_tx);ul2.appendChild(li)});
   below.appendChild(ul2)}
  const _revs=productReviews(db,x);
  const _show=_revs.length?_revs:testiItems(db).slice(0,3);
  if(!_show.length){
   const rh0=doc.createElement('h2');rh0.textContent='Penilaian pelanggan';
   rh0.className='cms-review-title';rh0.setAttribute('style','font-size:19px;margin:26px 0 6px;color:#0b1e3f;text-align:left');below.appendChild(rh0);
   const rp0=doc.createElement('p');rp0.className='cms-review-summary cms-review-empty';
   rp0.textContent='Penilaian pelanggan: belum ada testimoni untuk item ini.';
   rp0.setAttribute('style','margin:0 0 18px;color:#4d5f7d;font-weight:700');below.appendChild(rp0)}
  if(_show.length){
   const rh=doc.createElement('h2');rh.textContent=_revs.length?'Penilaian pelanggan':'Testimoni pelanggan untuk item lain';
   rh.className='cms-review-title';rh.setAttribute('style','font-size:19px;margin:26px 0 6px;color:#0b1e3f;text-align:left');below.appendChild(rh);
   const rp=doc.createElement('p');rp.className='cms-review-summary';
   rp.textContent=_revs.length?(productRatingText(db,x)+'.')
    :'Belum ada testimoni untuk '+x.name+'. Berikut testimoni untuk item lain di tempat kami — bukan testimoni '+x.name+'.';
   rp.setAttribute('style','margin:0 0 12px;color:#4d5f7d;font-weight:700');below.appendChild(rp);
   const rg=doc.createElement('div');rg.className='cms-review-list';
   rg.setAttribute('style','display:grid;gap:12px;margin:0 0 18px');
   _show.slice(0,3).forEach(r=>{
    const c=doc.createElement('article');c.className='cms-review-item';
    c.setAttribute('style','border:1px solid #e3e8f2;border-radius:16px;padding:16px 18px;background:#fff;box-sizing:border-box');
    if(!_revs.length){const ol=doc.createElement('div');ol.className='cms-review-other-label';
     ol.textContent='Testimoni item lain'+(r.cat?': '+r.cat:'');
     ol.setAttribute('style','display:inline-block;margin:0 0 8px;padding:5px 10px;border-radius:999px;background:#fff3c4;color:#5c4300;font-size:12.5px;font-weight:900');
     c.appendChild(ol)}
    const st2=doc.createElement('div');st2.textContent=testiStarsFront(r.rating);
    st2.setAttribute('aria-label','Penilaian pelanggan '+penilaianFmt(r.rating));
    st2.setAttribute('style','color:#8a5a00;letter-spacing:2px;margin:0 0 6px');c.appendChild(st2);
    const tx2=doc.createElement('p');tx2.textContent='“'+r.text+'”';
    tx2.setAttribute('style','margin:0 0 8px;color:#33415e;line-height:1.65');c.appendChild(tx2);
    const who2=doc.createElement('p');who2.className='cms-review-who';who2.appendChild(doc.createTextNode(r.name+(r.role?' · '+r.role:'')+(r.cat?' · '+r.cat:'')));if(r.date){who2.appendChild(doc.createTextNode(' · '));const _rt=doc.createElement('time');_rt.className='cms-review-date';_rt.dateTime=r.date;_rt.textContent=testiDateLabel(db,r.date);who2.appendChild(_rt)}
    who2.setAttribute('style','margin:0;color:#4d5f7d;font-size:13.5px;font-weight:700');c.appendChild(who2);
    rg.appendChild(c)});
   below.appendChild(rg);
   const more=doc.createElement('a');more.href=CMS_BASE+'testimoni';more.textContent='Lihat semua testimoni →';
   more.setAttribute('style','display:inline-block;margin:0 0 18px;color:#7a5c00;font-weight:800;text-decoration:none');below.appendChild(more)}}

 /* fix93 detail produk pilihan jumlah tampil: pemilih jumlah
    eksplisit di panel Harga & Pemesanan (label Jumlah, tombol
    kurang/tambah 44px, input angka, satuan, subtotal langsung).
    Jumlah terhubung tombol + Keranjang dan Pesan via WhatsApp;
    dibatasi stok fisik bila jumlah stok diketahui, maks 99. */
 {const _qmax=x.stock==='Habis'?1:bookingMaxQty(x);
  const qwrap=doc.createElement('div');qwrap.className='cms-detail-qty';
  qwrap.setAttribute('style','margin:0 0 14px;padding:12px 14px;border:1px solid #e3e8f2;border-radius:16px;background:#fbfcff;box-sizing:border-box');
  const qlab=doc.createElement('label');qlab.htmlFor='cmsDetailQty';qlab.className='cms-detail-qty-label';
  qlab.textContent=(x.unit==='/orang'?'Jumlah orang':'Jumlah ('+unitLabel(x)+')');
  qlab.setAttribute('style','display:block;font-weight:900;color:#0b1e3f;margin:0 0 8px;font-size:14.5px');
  qwrap.appendChild(qlab);
  const qrow=doc.createElement('div');
  qrow.setAttribute('style','display:flex;align-items:center;gap:10px;flex-wrap:wrap');
  const mkQ=(txt,attr,label,dis)=>{const b=doc.createElement('button');b.type='button';b.textContent=txt;
   b.dataset[attr]='1';b.setAttribute('aria-label',label+' '+x.name);
   b.setAttribute('style','width:44px;height:44px;flex:none;border:1.5px solid #0b1e3f;border-radius:999px;background:#fff;color:#0b1e3f;font:inherit;font-size:20px;font-weight:900;cursor:pointer');
   if(dis||x.stock==='Habis'){b.disabled=true;b.setAttribute('disabled','');b.style.opacity='.45';b.style.cursor='not-allowed'}return b};
  qrow.appendChild(mkQ('−','detailQtyDec','Kurangi jumlah',true));
  const qin=doc.createElement('input');qin.id='cmsDetailQty';qin.className='cms-detail-qty-input';
  qin.type='number';qin.min='1';qin.max=String(_qmax);qin.step='1';qin.value='1';qin.setAttribute('value','1');qin.inputMode='numeric';
  qin.dataset.detailQtyFor=x.id;qin.dataset.detailQtyMax=String(_qmax);
  qin.setAttribute('aria-label','Jumlah '+(x.unit==='/orang'?'orang untuk booking ':x.name+' dalam '+unitLabel(x)+', ')+'minimum 1, maksimum '+_qmax);
  qin.setAttribute('aria-describedby','cmsDetailQtyHint cmsDetailQtyMsg cmsDetailSubtotal');
  qin.setAttribute('style','width:84px;height:44px;box-sizing:border-box;text-align:center;padding:8px;border:1.5px solid #cfd9ea;border-radius:12px;font:inherit;font-size:17px;font-weight:900;color:#0b1e3f;background:#fff');
  if(x.stock==='Habis')qin.disabled=true;
  qrow.appendChild(qin);
  qrow.appendChild(mkQ('+','detailQtyInc','Tambah jumlah'));
  const qunit=doc.createElement('span');qunit.className='cms-detail-qty-unit';
  qunit.textContent=x.unit==='/orang'?'orang':unitLabel(x);
  qunit.setAttribute('style','color:#4d5f7d;font-weight:800');qrow.appendChild(qunit);
  qwrap.appendChild(qrow);
  const qhint=doc.createElement('p');qhint.id='cmsDetailQtyHint';qhint.className='cms-detail-qty-hint';
  qhint.textContent=x.stock==='Habis'?'Item sedang tidak tersedia, jumlah tidak bisa dipilih.'
   :(x.unit==='/orang'?(x.name==='Potong Rambut'?'Pilih gaya di atas, lalu isi jumlah orang yang akan booking (1–'+_qmax+' orang sesuai kapasitas). Jadwal ditulis di catatan checkout WhatsApp.':'Isi jumlah orang yang akan booking (1–'+_qmax+' orang sesuai kapasitas). Jadwal dan gaya ditulis di catatan checkout WhatsApp.')
   :x.maxPersons&&_qmax===x.maxPersons?'Maksimal '+_qmax+' '+unitLabel(x)+' per pesanan sesuai kapasitas booking.'
    :_qmax<99?'Maksimal '+_qmax+' '+unitLabel(x)+' sesuai stok yang tersedia.'
   :'Pilih 1–99 '+unitLabel(x)+'. Jumlah ini dipakai untuk keranjang dan pesan WhatsApp.');
  qhint.setAttribute('style','margin:8px 0 0;color:#4d5f7d;font-size:13px;line-height:1.5');qwrap.appendChild(qhint);
  /* fix95 jumlah dijepit tidak diam: pesan penyesuaian tampil
     jelas (maksimal stok/minimum 1/dibulatkan/kosong) aria-live,
     hilang lagi begitu jumlah sah diketik. */
  const qmsg=doc.createElement('p');qmsg.id='cmsDetailQtyMsg';qmsg.className='cms-detail-qty-msg';
  qmsg.setAttribute('role','status');qmsg.setAttribute('aria-live','polite');qmsg.setAttribute('aria-atomic','true');
  qmsg.setAttribute('style','display:none;margin:8px 0 0;padding:9px 12px;border:1.5px solid #b45309;border-radius:12px;background:#fff7e6;color:#7a3b00;font-size:13.5px;font-weight:800;line-height:1.5;box-sizing:border-box');
  qwrap.appendChild(qmsg);
  const qsub=doc.createElement('p');qsub.id='cmsDetailSubtotal';qsub.className='cms-detail-subtotal';
  qsub.setAttribute('aria-live','polite');
  qsub.textContent='Subtotal: '+fmtRpFront(x.promo||x.price)+' (1 '+(x.unit==='/orang'?'orang':unitLabel(x))+')';
  qsub.setAttribute('style','margin:8px 0 0;color:#0b1e3f;font-weight:900;line-height:1.5');qwrap.appendChild(qsub);
  aside.appendChild(qwrap)}
 const dinfo=doc.createElement('div');dinfo.className='cms-product-info-box';
 dinfo.setAttribute('style','background:#f4f6fb;border:1px solid #e3e8f2;border-radius:16px;padding:13px 15px;margin:0 0 18px;color:#33415e;line-height:1.65;font-size:14.5px');
 const _pay2=String(st.checkoutPayment||'').trim()||'Tunai, transfer, atau QRIS';
 const _nonShip=isNonShippableItem(db,x);
 const _area2=_nonShip?'Datang / booking di tempat — tanpa pengiriman':(shipNoteNorm(st.checkoutArea)||'Ambil di tempat atau kirim area utama & sekitarnya');
 const _shipCfg=shippingConfig(db);
 const _shipTxt=_nonShip?'Tanpa ongkir (Rp0) — layanan/paket di tempat, booking via WhatsApp.'
  :_shipCfg.mode==='gratis'?'Ongkir gratis untuk pengiriman.'
  :_shipCfg.mode==='tetap'?shippingFooterText(db) /* fix148 detail ringkas */
  :_shipCfg.mode==='ambil'?'Ambil / datang ke tempat — tanpa ongkir.'
  :'Ongkir (bila kirim) dikonfirmasi admin via WhatsApp sebelum pembayaran.';
 {const _l1=doc.createElement('div');_l1.textContent='💳 '+_pay2+' · 📍 '+_area2;dinfo.appendChild(_l1);
  const _l2=doc.createElement('div');_l2.className='cms-product-shipping';
  _l2.setAttribute('style','margin-top:6px;font-weight:900;color:#0c3b2e');
  _l2.textContent=(_nonShip?'📍 ':'🚚 ')+_shipTxt+' ';if(!_nonShip)_l2.appendChild(shippingLink(doc));dinfo.appendChild(_l2);
  if(!_nonShip){const _le=doc.createElement('div');_le.className='cms-product-delivery-estimate';
   _le.setAttribute('style','margin-top:6px;font-weight:900;color:#0b1e3f');
   const _eta=String(_shipCfg.areaEstimate||'').trim().replace(/\.+$/,'');
   const _out=String(_shipCfg.outsideNote||'').trim().replace(/\.+$/,'');
   _le.textContent='\u23F1 Estimasi pengiriman: '+(_eta?(/estimasi/i.test(_eta)?_eta.replace(/^estimasi\s+/i,''):_eta):'dikonfirmasi admin via WhatsApp sebelum pembayaran')
    +(_out?'; '+shipNoteNorm(_out):'')
    +(_shipCfg.cutoff?'; '+String(_shipCfg.cutoff).trim().replace(/\.+$/,''):'')+'.';
   dinfo.appendChild(_le)}
  if(_nonShip||x.duration){const _ld=doc.createElement('div');_ld.className='cms-product-duration';
   _ld.setAttribute('style','margin-top:6px;font-weight:900;color:#0b1e3f');
   const _ls=bookingLastStart(x);
    _ld.textContent='⏱ Estimasi durasi: '+(x.duration||'dikonfirmasi admin via WhatsApp sebelum booking')
     +(_ls?' · '+bookingLastStartNote(_ls):'')
     +(x.duration?' (tergantung kondisi/antrean, jadwal pasti dikonfirmasi saat booking)':'');
   dinfo.appendChild(_ld)}
  const _l3=doc.createElement('div');_l3.className='cms-product-warranty';
  _l3.setAttribute('style','margin-top:6px;font-weight:700;color:#5c4300');
  _l3.appendChild(doc.createTextNode('\uD83D\uDEE1\uFE0F '+warrantyTextFor(db,x)+' '));_l3.appendChild(warrantyLink(doc));dinfo.appendChild(_l3);
  /* fix141 detail Potong Anak sinkron FAQ anak: pendamping,
     walk-in, kapasitas, garansi, mulai terakhir dari katalog. */
  if(x.name==='Potong Anak'){const _ct=doc.createElement('div');_ct.className='cms-child-terms';
   const _ls2=bookingLastStart(x);
   const _wm2=/maks\s+(\d+)\s+hari kalender/i.exec(warrantyTextFor(db,x));
   _ct.setAttribute('style','margin-top:8px;font-weight:800;color:#0b1e3f;line-height:1.65');
   _ct.textContent='Syarat Potong Anak: usia 5–12 tahun, didampingi orang tua selama proses. '
    +'Bisa booking dulu lewat WhatsApp agar tidak menunggu antrean panjang, atau walk-in selama kursi kosong. '
    +'Kapasitas maks '+(x.maxPersons||3)+' orang per booking'
    +(_wm2?', garansi hasil potong maks '+_wm2[1]+' hari kalender sesudah potong':'')
    +(_ls2?'. '+bookingLastStartNote(_ls2):'')
    +'. Di luar usia 5–12 tahun, harga dan gaya dikonfirmasi barber sebelum mulai.';
   dinfo.appendChild(_ct)}}
 const row=doc.createElement('div');row.className='cms-aside-actions';row.setAttribute('style','display:grid;gap:10px');
 if(x.stock!=='Habis'&&wa){const a=doc.createElement('a');
  a.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+site+', saya mau pesan '+x.name+' ('+fmtRpFront(x.promo||x.price)+(x.unit||'')+').');
  a.target='_blank';a.rel='noopener noreferrer';a.className='cms-catalog-order cms-product-wa';
  a.textContent=x.stock==='Pre-order'?'Pre-order via WhatsApp':'Pesan via WhatsApp';
  a.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;text-align:center;padding:13px 16px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:900;font-size:15px;white-space:nowrap;text-decoration:none;box-sizing:border-box');
  row.appendChild(a);
  const cb=doc.createElement('button');cb.type='button';cb.className='cms-cart-add';
  cb.dataset.cartAdd=x.id;cb.dataset.cartQtyInput='cmsDetailQty';if(x.name==='Potong Rambut')cb.dataset.cartStyleSelect='cmsDetailStyle';setCartAddLabel(cb,x);
  cb.setAttribute('aria-label','Tambahkan jumlah terpilih '+x.name+' ke keranjang');
  cb.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;padding:13px 16px;font-size:15px;white-space:nowrap;border:2px solid #0b1e3f;border-radius:999px;background:#fff;color:#0b1e3f;font:inherit;font-weight:900;cursor:pointer;box-sizing:border-box');
  row.appendChild(cb);
  const tg=doc.createElement('button');tg.type='button';tg.className='cms-detail-cart-toggle';
  tg.dataset.cartOpen='1';tg.textContent='Lihat Keranjang \u2193';
  tg.setAttribute('aria-label','Lihat Keranjang Anda di bawah');
  tg.setAttribute('aria-expanded','false');tg.setAttribute('aria-controls','cmsCartPanel');
  tg.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;width:100%;min-height:48px;padding:11px 16px;font:inherit;font-size:14.5px;font-weight:900;white-space:nowrap;border-radius:999px;cursor:pointer;box-sizing:border-box');
  row.appendChild(tg)}
 else if(x.stock==='Habis'){const b=doc.createElement('span');b.textContent=habisLabel(x);
  b.setAttribute('style','flex:1;min-width:220px;text-align:center;padding:15px 20px;border-radius:999px;background:#e2e8f0;color:#4d5f7d;font-weight:900;box-sizing:border-box');row.appendChild(b)}
 aside.appendChild(dinfo);aside.appendChild(row);
 /* Bantuan di kolom aside: mengisi ruang bawah sidebar, sticky
    menemani scroll, relevan (jaminan, testimoni, katalog). */
 /* Kartu harga sendiri sejajar tepi bawah media; kartu bantuan
    terpisah di bawahnya mengisi kolom sticky (bukan ruang kosong). */
 const priceCard=doc.createElement('div');priceCard.className='cms-aside-price';
 priceCard.setAttribute('style','background:#fbfcff;border:1px solid #e3e8f2;border-radius:22px;padding:18px;box-sizing:border-box');
 while(aside.firstChild)priceCard.appendChild(aside.firstChild);
 /* fix168 isi panel selain tombol masuk area gulir sendiri agar
    panel sticky desktop muat viewport dan tombol WA/Keranjang
    tetap utuh di dasar panel (tidak terpotong di bawah layar). */
 {const _scroll=doc.createElement('div');_scroll.className='cms-aside-scroll';
  _scroll.setAttribute('tabindex','0');
  _scroll.setAttribute('aria-label','Rincian harga dan pemesanan '+x.name);
  [...priceCard.childNodes].forEach(n=>{if(n!==row)_scroll.appendChild(n)});
  priceCard.appendChild(_scroll);priceCard.appendChild(row)}
 aside.setAttribute('style','background:transparent;border:0;padding:0;display:grid;gap:16px;align-content:start');
 aside.appendChild(priceCard);
 const help=doc.createElement('div');help.className='cms-aside-help';
 help.setAttribute('style','background:#fbfcff;border:1px solid #e3e8f2;border-radius:22px;padding:14px 18px;box-sizing:border-box;color:#33415e;line-height:1.5;font-size:13.5px');
 const hh=doc.createElement('h3');hh.textContent='Kenapa pesan di sini?';
 hh.setAttribute('style','margin:0 0 8px;font-size:15px;color:#0b1e3f');help.appendChild(hh);
 const ul=doc.createElement('ul');
 ul.setAttribute('style','margin:0;padding-left:18px;display:grid;gap:4px');
 ['Harga jelas di awal, tanpa biaya tersembunyi.','Konfirmasi cepat lewat WhatsApp sebelum pembayaran.',
  _nonShip?'Booking dulu lewat WhatsApp, datang ke tempat sesuai jadwal — tanpa ongkir.'
   :_shipCfg.mode==='ambil'?'Ambil / datang ke tempat, tanpa ongkir.'
   :'Bisa ambil di tempat atau kirim sesuai area layanan.'].forEach(t=>{
  const li=doc.createElement('li');li.textContent=t;ul.appendChild(li)});
 help.appendChild(ul);
 const hl=doc.createElement('p');hl.setAttribute('style','margin:10px 0 0;display:flex;gap:14px;flex-wrap:wrap');
 [['⭐ Lihat testimoni pelanggan',CMS_BASE+'testimoni'],['🛍 Lihat katalog lengkap',CMS_BASE+'katalog']].forEach(([label,href])=>{
  const a=doc.createElement('a');a.href=href;a.textContent=label;
  a.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');hl.appendChild(a)});
 help.appendChild(hl);help.style.marginTop='18px';below.appendChild(help);
 /* Lihat Keranjang di detail juga (sama katalog): membuka panel
    keranjang di halaman detail ini, bukan pindah halaman. */
 main.appendChild(card);
 /* Bar+panel keranjang sesudah kartu produk: produk tampil dulu
    di fold pertama, tidak terdorong bar/panel keranjang. */
 if(wa&&catalogItems(db).some(y=>y.stock!=='Habis'))main.appendChild(buildCartBar(doc));
 const _related=doc.createElement('section');_related.className='cms-related-section';_related.setAttribute('aria-label','Produk dan layanan lain');main.appendChild(_related);
 if(wa&&catalogItems(db).some(y=>y.stock!=='Habis'))main.appendChild(buildCartPanel(doc,db));
 const _typeOf=y=>/paket/i.test(y.name+' '+y.cat)?'paket':isServiceItem(y)?'layanan':'produk';
 const others=catalogItems(db).filter(y=>y.slug!==x.slug)
  .sort((a,b)=>((a.cat===x.cat?0:1)-(b.cat===x.cat?0:1))
   ||((_typeOf(a)===_typeOf(x)?0:1)-(_typeOf(b)===_typeOf(x)?0:1))
   ||(b.pin-a.pin)).slice(0,3);
 if(others.length){const h2=doc.createElement('h2');h2.textContent='Produk & layanan lain';
  h2.setAttribute('style','margin:34px 0 4px;color:#0b1e3f');_related.appendChild(h2);
  const _sub=doc.createElement('p');_sub.className='cms-related-note';
  /* fix65 catatan urutan internal tidak tampil publik. */
  _sub.textContent='Pilihan lain yang masih berkaitan untuk Anda bandingkan.';
  _sub.setAttribute('style','margin:0 0 14px;color:#4d5f7d;font-size:14px');_related.appendChild(_sub);
  const grid=doc.createElement('div');
  grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:14px');
  others.forEach(y=>{const c=doc.createElement('article');c.className='cms-related-card';c.dataset.relatedKind=y.cat===x.cat?'kategori-sama':_typeOf(y)===_typeOf(x)?'jenis-sama':'lainnya';c.dataset.relatedType=_typeOf(y);
   c.setAttribute('style','display:flex;flex-direction:column;background:#fff;border:1px solid #e3e8f2;border-radius:20px;padding:18px;color:#16233c;box-sizing:border-box;overflow:hidden');
   const yim=productImage(db,y);
   if(yim){const ia=doc.createElement('a');ia.href=CMS_BASE+'katalog/'+y.slug;ia.setAttribute('aria-label',y.name);
    ia.setAttribute('style','display:block;margin:-18px -18px 14px');
    const img=doc.createElement('img');img.dataset.cmsFullSrc=yim.src;img.src=cmsThumbSrc(yim.src);img.alt=yim.alt||y.name;img.loading='eager';img.decoding='async';img.setAttribute('fetchpriority','low');cmsMarkPending(img);
    img.setAttribute('style','width:100%;height:150px;object-fit:cover;display:block;background:var(--cms-panel-tint,#d8dee9)');ia.appendChild(img);c.appendChild(ia)}
   else c.appendChild(fallbackCover(doc,y.name,y.cat,{href:CMS_BASE+'katalog/'+y.slug,height:120,pad:18,radius:20,kicker:'Katalog'}));
   const n=doc.createElement('strong');n.textContent=y.name;n.setAttribute('style','display:block;color:#0b1e3f;margin-bottom:6px');c.appendChild(n);
   c.appendChild(productBadges(doc,y));
   if(y.desc){const _rd=doc.createElement('p');_rd.className='cms-related-desc';_rd.textContent=y.desc;_rd.title=y.desc;
    _rd.setAttribute('style','color:#47597a;line-height:1.6;margin:8px 0 10px;font-size:14px;overflow-wrap:anywhere');c.appendChild(_rd)}
   const pp=doc.createElement('span');pp.className='cms-related-price';pp.setAttribute('style','line-height:1.4');
   if(y.promo){const sEl=doc.createElement('s');sEl.textContent=fmtRpFront(y.price);
    sEl.setAttribute('style','color:#4d5f7d;margin-right:8px');pp.appendChild(sEl)}
   const pst=doc.createElement('strong');pst.textContent=fmtRpFront(y.promo||y.price);
   pst.setAttribute('style','color:#7a5c00;font-size:18px');pp.appendChild(pst);
   /* fix72 label hemat harga coret produk terkait sama katalog. */
   if(y.promo){const hm=doc.createElement('span');hm.className='cms-hemat-label';
    hm.textContent=' Hemat '+Math.round((1-y.promo/y.price)*100)+'%';
    hm.setAttribute('style','color:#8a1f1f;font-weight:900;font-size:13.5px;white-space:nowrap');pp.appendChild(hm)}
   if(y.unit){const u=doc.createElement('span');u.textContent=y.unit;
    u.setAttribute('style','color:#4d5f7d;font-size:13.5px');pp.appendChild(u)}
   c.appendChild(pp);
   c.appendChild(productStockLine(doc,y,'cms-related-stock-line'));
   {const _dl=productDurationLine(doc,y,'cms-related-duration');if(_dl)c.appendChild(_dl)}
   c.appendChild(productRatingLine(doc,db,y,'cms-related-rating'));
   const act=doc.createElement('div');act.className='cms-card-actions';act.setAttribute('style','margin-top:auto;padding-top:14px;display:grid;grid-template-columns:1fr 1fr;gap:8px');
   const det=doc.createElement('a');det.className='cms-detail-link';det.href=CMS_BASE+'katalog/'+y.slug;det.textContent='Lihat Detail →';det.setAttribute('aria-label','Lihat Detail '+y.name);
   det.setAttribute('style','display:block;text-align:center;padding:11px 16px;border:2px solid #e3e8f2;border-radius:999px;color:#0b1e3f;font-weight:800;text-decoration:none;box-sizing:border-box');
   act.appendChild(det);
   if(y.stock==='Habis'){const b=doc.createElement('span');b.textContent=habisLabel(y);
    b.setAttribute('style','display:block;text-align:center;padding:11px 16px;border-radius:999px;background:#e2e8f0;color:#4d5f7d;font-weight:800;box-sizing:border-box');act.appendChild(b)}
   else if(wa){const cb=doc.createElement('button');cb.type='button';cb.className='cms-cart-add';
    cb.dataset.cartAdd=y.id;setCartAddLabel(cb,x);
    cb.setAttribute('aria-label','Tambahkan '+y.name+' ke keranjang');
    cb.setAttribute('style','width:100%;min-height:48px;padding:11px 10px;border:2px solid #0b1e3f;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font:inherit;font-weight:800;cursor:pointer;box-sizing:border-box');
    act.appendChild(cb)}
   c.appendChild(act);grid.appendChild(c)});
  _related.appendChild(grid)}
 return main;
}
function applyProductToDoc(doc,db){
 const st=(db&&db.settings)||{};const site=brandName();
 const x=catalogItems(db||{}).find(y=>y.slug===window.__cmsProduct);if(!x)return false;
 const url=location.origin+'/katalog/'+x.slug;
 const ti=doc.querySelector('title');if(ti)ti.textContent=x.name+' — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content',(x.desc||x.name+' di '+site)+' — '+fmtRpFront(x.promo||x.price)+(x.unit||'')+'.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 {const _im=productImage(db,x);syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url,_im&&_im.src,_im&&_im.alt)}
 const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='product-schema';
 ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'Product',name:x.name,...(x.imgSrc?{image:location.origin+x.imgSrc}:{}),
  ...(x.desc?{description:x.desc}:{}),...((x.sku||DEMO_SKU[x.name])?{sku:x.sku||DEMO_SKU[x.name]}:{}),...(x.cat?{category:x.cat}:{}),...(x.updated?{dateModified:x.updated}:{}),
  offers:{'@type':'Offer',priceCurrency:'IDR',price:x.promo||x.price,url:url,
   availability:x.stock==='Habis'?'https://schema.org/OutOfStock':x.stock==='Pre-order'?'https://schema.org/PreOrder':'https://schema.org/InStock'}}).replace(/</g,'\\u003c');
 doc.head.appendChild(ld);
 /* fix71 foto detail cepat: preload foto produk (srcset sama
    dengan img detail) SEBELUM main dibangun; preload hero
    beranda dibuang agar tidak berebut bandwidth di rute detail. */
 {const _im2=productImage(db,x);
  doc.head.querySelectorAll('link[rel="preload"][as="image"]').forEach(pl=>{pl.remove()});
  if(_im2&&/^(https:\/\/|\/)/i.test(_im2.src)){const pl=doc.createElement('link');
   pl.rel='preload';pl.as='image';pl.href=_im2.src;pl.setAttribute('fetchpriority','high');
   const _th2=cmsThumbSrc(_im2.src);
   if(_th2!==_im2.src){pl.setAttribute('imagesrcset',_th2+' 480w, '+_im2.src+' 800w');
    pl.setAttribute('imagesizes','(max-width:1024px) 100vw, 734px')}
   doc.head.appendChild(pl)}
  /* fix135 preload thumb terkait (maks 3, kategori sama dulu,
     prioritas auto sesudah foto utama) agar kartu terkait tidak
     lama pending; preload head 404 yang sama tidak didobel. */
  catalogItems(db||{}).filter(y=>y.slug!==x.slug)
   .sort((a,b)=>(b.cat===x.cat)-(a.cat===x.cat)).slice(0,3)
   .forEach(y=>{const _ri=productImage(db,y);if(!_ri||!/^(https:\/\/|\/)/i.test(_ri.src))return;
    const _rt=cmsThumbSrc(_ri.src);
    if(doc.head.querySelector('link[rel="preload"][as="image"][href="'+_rt.replace(/"/g,'')+'"]'))return;
    const _rp=doc.createElement('link');_rp.rel='preload';_rp.as='image';_rp.href=_rt;
    _rp.setAttribute('fetchpriority','auto');doc.head.appendChild(_rp)})}
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const _waP=doc.body.innerHTML.match(/wa\.me\/(\d{9,15})/);const main=buildProductMain(doc,db||{},x,_waP?_waP[1]:'');if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 doc.querySelectorAll('.cms-global-cart,.cms-home-cart').forEach(el=>el.remove());
 const _gb=doc.querySelector('#cmsCartBar');if(_gb&&!main.contains(_gb))_gb.remove();
 [...doc.body.children].forEach(el=>{const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove()});
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 return true;
}
/* ===== Agenda publik /agenda: acara & jadwal dari menu Agenda admin.
   Semua niche: sekolah/kampus, masjid, kursus, promo kuliner, properti.
   Mendatang paling atas (unggulan dulu), selesai di bawah ditandai.
   Jam dinding zona waktu situs; daftar via WhatsApp/tautan https,
   lokasi Google Maps, tambah kalender .ics. Item Sembunyi tidak tampil. ===== */
const EVF_TZ_OFFSET={'Asia/Jakarta':7,'Asia/Makassar':8,'Asia/Jayapura':9};
const EVF_TZ_LABEL={'Asia/Jakarta':'WIB','Asia/Makassar':'WITA','Asia/Jayapura':'WIT'};
function evFrontTz(db){const tz=((db&&db.settings)||{}).tz;
 return ['Asia/Jakarta','Asia/Makassar','Asia/Jayapura'].includes(tz)?tz:'Asia/Jakarta'}
function evFrontValidDate(v){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v||''));if(!m)return'';
 const y=+m[1],mo=+m[2],d=+m[3];if(y<2000||y>2100)return'';
 const dt=new Date(Date.UTC(y,mo-1,d));
 return dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d?String(v):''}
function evFrontInstant(db,date,time,endOfDay){
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date||''));if(!m)return NaN;
 const t=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time||''));
 const hh=t?+t[1]:(endOfDay?23:0),mm=t?+t[2]:(endOfDay?59:0);
 return Date.UTC(+m[1],+m[2]-1,+m[3],hh,mm)-(EVF_TZ_OFFSET[evFrontTz(db)]||7)*3600000}
function agendaItems(db){
 const items=((db&&db.events)||[]).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)
  &&x.status!=='Sembunyi'&&String(x.title||'').trim()&&evFrontValidDate(x.startDate))
  .map(x=>{const startDate=evFrontValidDate(x.startDate);
   const startTime=/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.startTime||''))?String(x.startTime):'';
   let endDate=evFrontValidDate(x.endDate);
   let endTime=/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.endTime||''))?String(x.endTime):'';
   if(endTime&&!endDate)endDate=startDate;
   if(endDate&&(endDate<startDate||(endDate===startDate&&endTime&&startTime&&endTime<startTime))){endDate='';endTime=''}
   if(endDate===startDate&&!endTime)endDate='';
   const priceMode=['Gratis','Berbayar','Hubungi'].includes(x.priceMode)?x.priceMode:'Gratis';
   let price=Math.round(Number(x.price)||0);if(priceMode!=='Berbayar'||price<=0)price=0;
   const regUrl=String(x.regUrl||'').replace(/[\u0000-\u0020\u007f]/g,'').trim().slice(0,300);
   const endMs=evFrontInstant(db,endDate||startDate,endTime||startTime,true);
   return{id:String(x.id||''),title:String(x.title).trim().slice(0,160),
    cat:String(x.cat||'').trim().slice(0,80),startDate,startTime,endDate,endTime,
    loc:String(x.loc||'').trim().slice(0,200),desc:String(x.desc||'').trim().slice(0,1000),
    imgId:String(x.imgId||''),priceMode:priceMode==='Berbayar'&&!price?'Hubungi':priceMode,price,
    regUrl:/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(regUrl)?regUrl:'',
    pin:x.pin===1||x.pin===true||x.pin==='1'?1:0,
    past:Number.isFinite(endMs)&&endMs<Date.now(),
    startMs:evFrontInstant(db,startDate,startTime,false),endMs}});
 const seen=new Set();
 items.forEach(x=>{let id=/^[a-z0-9][a-z0-9-]{3,63}$/.test(x.id)?x.id:'';
  if(!id||seen.has(id)){const base=('acara-'+x.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)+'-'+x.startDate).slice(0,63);
   id=base;let n=2;while(seen.has(id))id=(base.slice(0,58)+'-'+n++).slice(0,63)}
  x.id=id;seen.add(id)});
 return items.sort((a,b)=>(a.past-b.past)||(a.past?b.startMs-a.startMs:(b.pin-a.pin)||(a.startMs-b.startMs)))}
function evFrontDateLabel(db,x){
 const tzL=EVF_TZ_LABEL[evFrontTz(db)];
 const fmt=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d||''));if(!m)return String(d||'');
  try{return new Intl.DateTimeFormat('id-ID',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'})
   .format(new Date(Date.UTC(+m[1],+m[2]-1,+m[3],12)))}catch(e){return d}};
 let s=fmt(x.startDate);if(x.startTime)s+=' · '+x.startTime.replace(':','.')+' '+tzL;
 if(x.endDate&&x.endDate!==x.startDate){s+=' — '+fmt(x.endDate);if(x.endTime)s+=' · '+x.endTime.replace(':','.')+' '+tzL}
 else if(x.endTime)s+='–'+x.endTime.replace(':','.')+' '+tzL;
 return s}
function evFrontWhenLabel(db,x){
 if(x.past)return'Selesai';
 let today='';try{today=new Intl.DateTimeFormat('en-CA',{timeZone:evFrontTz(db),year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}catch(e){}
 const toDay=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d||''));return m?Date.UTC(+m[1],+m[2]-1,+m[3])/86400000:NaN};
 const diff=Math.round(toDay(x.startDate)-toDay(today));
 if(diff<0)return'Sedang berlangsung';
 if(diff===0)return'Hari ini';
 if(diff===1)return'Besok';
 return diff+' hari lagi'}
function evFrontIso(db,date,time){
 if(!time)return date;
 const off=EVF_TZ_OFFSET[evFrontTz(db)]||7;
 return date+'T'+time+':00+'+String(off).padStart(2,'0')+':00'}
function evFrontIcs(db,x,site){
 const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const escIcs=v=>String(v||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
 const endMs=Number.isFinite(x.endMs)?x.endMs:x.startMs+3600000;
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CMS//Agenda//ID','BEGIN:VEVENT',
  'UID:'+x.id+'@'+location.hostname,'DTSTAMP:'+stamp(Date.now()),
  'DTSTART:'+stamp(x.startMs),'DTEND:'+stamp(Math.max(endMs,x.startMs+60000)),
  'SUMMARY:'+escIcs(x.title),
  ...(x.loc?['LOCATION:'+escIcs(x.loc)]:[]),
  ...(x.desc?['DESCRIPTION:'+escIcs(x.desc)]:[]),
  'END:VEVENT','END:VCALENDAR'].join('\r\n')}
function buildAgendaMain(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 let wa=String(st.wa||'').replace(/[^0-9]/g,'');if(wa.length<9||wa.length>15)wa='';
 const items=agendaItems(db);
 const main=doc.createElement('main');main.className='cms-agenda-main';
 main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' › '));const _bcCur=doc.createElement('span');_bcCur.textContent='Agenda';_bcCur.className='cms-breadcrumb-current';_bcCur.setAttribute('aria-current','page');_bcCur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcCur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent='Agenda & Acara';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Jadwal acara terbaru dari '+site+' — daftar langsung, buka lokasi di Maps, atau simpan ke kalender Anda.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 20px');main.appendChild(sub);
 const tools=doc.createElement('div');
 tools.setAttribute('style','display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px');
 const q=doc.createElement('input');q.id='cmsAgendaQ';q.type='search';
 q.placeholder='Cari acara atau lokasi…';q.setAttribute('aria-label','Cari agenda');
 q.setAttribute('style','flex:1 1 200px;min-width:min(200px,100%);box-sizing:border-box;padding:13px 16px;font-size:16px;min-height:48px;border:0;border-radius:14px;font:inherit;background:#eef3f8;color:#16233c');
 tools.appendChild(q);
 const cats=[...new Set(items.map(x=>x.cat).filter(Boolean))];
 const sel=doc.createElement('select');sel.id='cmsAgendaCat';sel.setAttribute('aria-label','Kategori agenda');
 sel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['','Semua kategori · '+items.length+' hasil'],...cats.map(c=>[c,c+' · '+items.filter(x=>x.cat===c).length+' hasil'])].forEach(([v,l])=>{
  const o=doc.createElement('option');o.value=v;o.textContent=l;sel.appendChild(o)});
 tools.appendChild(labeledField(doc,'Kategori',sel,'flex:1 1 260px;min-width:min(260px,100%)'));
 const when=doc.createElement('select');when.id='cmsAgendaWhen';when.setAttribute('aria-label','Waktu acara');
 when.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['mendatang','Mendatang'],['semua','Semua acara'],['selesai','Sudah selesai']].forEach(([v,l])=>{
  const o=doc.createElement('option');o.value=v;o.dataset.label=l;
  o.textContent=l+' · '+(v==='semua'?items.length:items.filter(x=>(x.past?'selesai':'mendatang')===v).length)+' hasil';
  when.appendChild(o)});
 when.value=items.some(x=>!x.past)?'mendatang':'semua';
 tools.appendChild(labeledField(doc,'Waktu',when,'flex:0 1 220px;min-width:min(220px,100%)'));main.appendChild(tools);
 const _fhAgenda=doc.createElement('p');_fhAgenda.id='cmsAgendaFilterHint';_fhAgenda.className='cms-filter-hint';
 _fhAgenda.textContent='Angka menunjukkan jumlah hasil.';
 _fhAgenda.setAttribute('style','color:#4d5f7d;font-size:13px;line-height:1.55;margin:0 0 8px');main.appendChild(_fhAgenda);
 const count=doc.createElement('p');count.id='cmsAgendaCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
 count.setAttribute('style','color:#4d5f7d;font-size:14px;margin:0 0 16px');main.appendChild(count);
 const grid=doc.createElement('div');grid.id='cmsAgendaGrid';
 grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:16px');
 const months=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
 items.forEach(x=>{
  const card=doc.createElement('article');
  card.className='cms-agenda-card'+(x.pin&&!x.past?' cms-agenda-card-pin':'')+(x.past?' cms-agenda-card-past':'');
  card.dataset.cat=x.cat;card.dataset.when=x.past?'selesai':'mendatang';
  card.dataset.search=(x.title+' '+x.cat+' '+x.loc+' '+x.desc+' '+evFrontDateLabel(db,x)+' '+(x.past?'selesai':'mendatang')+(x.pin?' unggulan':'')).toLowerCase();
  card.setAttribute('style','display:flex;flex-direction:column;padding:24px;border:1px solid '+(x.pin&&!x.past?'#f2b705':'#e3e8f2')+';border-radius:22px;background:#fff;color:#16233c;box-shadow:none;box-sizing:border-box;overflow:hidden'+(x.past?';opacity:.72':''));
  const im=articleImage(db,x.imgId);
  if(im){const img=doc.createElement('img');img.src=im.src;img.alt=im.alt||x.title;img.loading='lazy';img.decoding='async';
   img.setAttribute('style','width:calc(100% + 48px);height:190px;object-fit:cover;display:block;margin:-24px -24px 18px;border-radius:22px 22px 0 0');
   const ia=doc.createElement('a');ia.href=CMS_BASE+'katalog/'+x.slug;ia.setAttribute('aria-label',x.name);
   ia.appendChild(img);card.appendChild(ia)}
  const head=doc.createElement('div');
  head.setAttribute('style','display:flex;gap:14px;align-items:center;margin-bottom:14px');
  const dm=/^(\d{4})-(\d{2})-(\d{2})$/.exec(x.startDate);
  const dateBox=doc.createElement('div');dateBox.className='cms-agenda-date';
  dateBox.setAttribute('style','flex:0 0 64px;text-align:center;background:'+(x.past?'#eef2f7':'#0b1e3f')+';color:'+(x.past?'#4d5f7d':'#ffd23f')+';border-radius:16px;padding:10px 4px;box-sizing:border-box');
  const dNum=doc.createElement('div');dNum.textContent=dm?String(+dm[3]):'';
  dNum.setAttribute('style','font-size:26px;font-weight:900;line-height:1');dateBox.appendChild(dNum);
  const dMon=doc.createElement('div');dMon.textContent=dm?(months[+dm[2]-1]+' '+dm[1]):'';
  dMon.setAttribute('style','font-size:12px;font-weight:800;margin-top:4px');dateBox.appendChild(dMon);
  head.appendChild(dateBox);
  const badges=doc.createElement('div');
  const mkBadge=(txt,bg,fg,cls)=>{const b=doc.createElement('span');b.textContent=txt;if(cls)b.className=cls;
   b.setAttribute('style','display:inline-block;padding:5px 11px;border-radius:999px;background:'+bg+';color:'+fg+';font-size:12px;font-weight:900;margin:0 6px 6px 0');badges.appendChild(b);return b};
  mkBadge(evFrontWhenLabel(db,x),x.past?'#f1f5f9':'#e6f7ec',x.past?'#4d5f7d':'#116149','cms-agenda-when');
  if(x.pin&&!x.past)mkBadge('Unggulan','#fff3c4','#7a5c00','cms-pin-badge');
  if(x.cat)mkBadge(x.cat,'#eef3ff','#0b1e3f');
  mkBadge(x.priceMode==='Berbayar'?fmtRpFront(x.price):x.priceMode==='Hubungi'?'Hubungi admin':'Gratis',
   x.priceMode==='Gratis'?'#e6f7ec':'#fff3c4',x.priceMode==='Gratis'?'#116149':'#7a5c00','cms-agenda-price');
  head.appendChild(badges);card.appendChild(head);
  const t=doc.createElement('h2');t.textContent=x.title;
  t.setAttribute('style','font-size:20px;line-height:1.35;color:#0b1e3f;font-weight:800;margin:0');card.appendChild(t);
  const whenP=doc.createElement('p');whenP.className='cms-agenda-time';
  whenP.textContent='🗓 '+evFrontDateLabel(db,x);
  whenP.setAttribute('style','color:#47597a;line-height:1.6;margin:10px 0 0;font-weight:700');card.appendChild(whenP);
  if(x.loc){const lp=doc.createElement('p');lp.className='cms-agenda-loc';
   lp.textContent='📍 '+x.loc;
   lp.setAttribute('style','color:#47597a;line-height:1.6;margin:6px 0 0');card.appendChild(lp)}
  if(x.desc){const d=doc.createElement('p');d.textContent=x.desc;
   d.setAttribute('style','color:#47597a;line-height:1.65;margin:10px 0 0');card.appendChild(d)}
  const act=doc.createElement('div');act.setAttribute('style','margin-top:auto;padding-top:18px;display:flex;flex-direction:column;gap:10px');
  if(x.past){const b=doc.createElement('button');b.type='button';b.disabled=true;b.textContent='Acara Selesai';
   b.setAttribute('style','width:100%;padding:13px 18px;border:0;border-radius:999px;background:#e2e8f0;color:#4d5f7d;font:inherit;font-weight:800;cursor:not-allowed;box-sizing:border-box');
   act.appendChild(b)}
  else if(x.regUrl){const a=doc.createElement('a');a.className='cms-agenda-register';
   a.href=x.regUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Daftar Sekarang ↗';
   a.setAttribute('style','display:block;text-align:center;padding:13px 18px;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;box-sizing:border-box');
   act.appendChild(a)}
  else if(wa){const a=doc.createElement('a');a.className='cms-agenda-register';
   a.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+site+', saya mau daftar acara '+x.title+' ('+evFrontDateLabel(db,x)+').');
   a.target='_blank';a.rel='noopener noreferrer';a.textContent='Daftar via WhatsApp';
   a.setAttribute('style','display:block;text-align:center;padding:13px 18px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;box-sizing:border-box');
   act.appendChild(a)}
  const row=doc.createElement('div');row.setAttribute('style','display:flex;gap:10px;flex-wrap:wrap');
  if(!x.past){const cal=doc.createElement('a');cal.className='cms-agenda-ics';
   cal.href='data:text/calendar;charset=utf-8,'+encodeURIComponent(evFrontIcs(db,x,site));
   cal.download='agenda-'+x.id+'.ics';cal.textContent='＋ Kalender';
   cal.setAttribute('aria-label','Tambahkan '+x.title+' ke kalender');
   cal.setAttribute('style','flex:1;min-width:130px;text-align:center;padding:11px 14px;border:2px solid #0b1e3f;border-radius:999px;background:#fff;color:#0b1e3f;font-weight:800;text-decoration:none;box-sizing:border-box');
   row.appendChild(cal)}
  if(x.loc&&!/online/i.test(x.loc)){const mp=doc.createElement('a');mp.className='cms-agenda-map';
   mp.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(x.loc);
   mp.target='_blank';mp.rel='noopener noreferrer';mp.textContent='📍 Buka Maps';
   mp.setAttribute('style','flex:1;min-width:130px;text-align:center;padding:11px 14px;border:1px solid #cfd9ea;border-radius:999px;background:#fff;color:#47597a;font-weight:800;text-decoration:none;box-sizing:border-box');
   row.appendChild(mp)}
  if(row.children.length)act.appendChild(row);
  card.appendChild(act);grid.appendChild(card)});
 main.appendChild(grid);
 const empty=doc.createElement('p');empty.id='cmsAgendaEmpty';
 empty.textContent=items.length?'Tidak ada acara — coba kata, kategori, atau waktu lain.'
  :'Agenda masih kosong. Acara berikutnya akan tampil di sini.';
 empty.setAttribute('style','display:'+(items.length?'none':'block')+';color:#4d5f7d;background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:28px;text-align:center');
 main.appendChild(empty);
 return main;
}
function applyAgendaToDoc(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const items=agendaItems(db||{});
 const url=location.origin+'/agenda';
 const ti=doc.querySelector('title');if(ti)ti.textContent='Agenda & Acara — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content','Agenda & acara terbaru '+site+' — jadwal, lokasi, dan pendaftaran.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url);
 const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='agenda-schema';
 ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'ItemList',
  name:'Agenda & Acara — '+site,url:url,numberOfItems:items.length,
  itemListElement:items.map((x,i)=>({'@type':'ListItem',position:i+1,
   item:{'@type':'Event',name:x.title,
    startDate:evFrontIso(db,x.startDate,x.startTime),
    ...((x.endDate||x.endTime)?{endDate:evFrontIso(db,x.endDate||x.startDate,x.endTime||x.startTime)}:{}),
    eventStatus:x.past?'https://schema.org/EventCompleted':'https://schema.org/EventScheduled',
    eventAttendanceMode:/online/i.test(x.loc)?'https://schema.org/OnlineEventAttendanceMode':'https://schema.org/OfflineEventAttendanceMode',
    ...(x.desc?{description:x.desc}:{}),
    ...(x.loc?{location:{'@type':'Place',name:x.loc,address:x.loc}}:{}),
    organizer:{'@type':'Organization',name:site,url:location.origin+'/'},
    ...(x.priceMode!=='Hubungi'?{offers:{'@type':'Offer',priceCurrency:'IDR',
     price:x.priceMode==='Berbayar'?x.price:0,
     availability:x.past?'https://schema.org/SoldOut':'https://schema.org/InStock',
     url:x.regUrl||url}}:{})}}))}).replace(/</g,'\\u003c');
 doc.head.appendChild(ld);
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const main=buildAgendaMain(doc,db||{});
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');if(h&&h.length>1)a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}
function injectAgendaControls(){
 const q=document.getElementById('cmsAgendaQ'),sel=document.getElementById('cmsAgendaCat'),
  when=document.getElementById('cmsAgendaWhen');
 if(!q||q.dataset.cmsBound)return;q.dataset.cmsBound='1';
 try{const p=new URLSearchParams(location.search);
  if(p.get('q'))q.value=p.get('q').slice(0,100);
  if(p.get('kategori')&&sel)sel.value=p.get('kategori');
  if(p.get('waktu')&&when&&['mendatang','semua','selesai'].includes(p.get('waktu')))when.value=p.get('waktu')}catch(e){}
 const apply=(syncUrl)=>{
  const needle=q.value.trim().toLowerCase(),cat=sel?sel.value:'',w=when?when.value:'semua';
  let shown=0;
  document.querySelectorAll('.cms-agenda-card').forEach(card=>{
   const ok=(!needle||card.dataset.search.includes(needle))&&(!cat||card.dataset.cat===cat)
    &&(w==='semua'||card.dataset.when===w);
   card.style.display=ok?'':'none';if(ok)shown++});
  const _all=[...document.querySelectorAll('.cms-agenda-card')];
  if(sel)[...sel.options].forEach(o=>{
   const n=_all.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(!o.value||c.dataset.cat===o.value)&&(w==='semua'||c.dataset.when===w)).length;
   o.textContent=(o.value||'Semua kategori')+' · '+(n?n+' hasil':(o.value?'tidak ada':'0 hasil'));
   o.disabled=n===0&&!o.selected&&!!o.value;o.dataset.count=n});
  if(when)[...when.options].forEach(o=>{
   const n=_all.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(!cat||c.dataset.cat===cat)&&(o.value==='semua'||c.dataset.when===o.value)).length;
   o.textContent=(o.dataset.label||o.value)+' · '+n+' hasil';o.dataset.count=n});
  const count=document.getElementById('cmsAgendaCount');
  if(count)count.textContent=shown+' dari '+_all.length+' acara tampil';
  const empty=document.getElementById('cmsAgendaEmpty');
  if(empty)empty.style.display=shown?'none':'block';
  if(syncUrl){try{const u=new URL(location.href);
   if(q.value.trim())u.searchParams.set('q',q.value.trim().slice(0,100));else u.searchParams.delete('q');
   if(sel&&sel.value)u.searchParams.set('kategori',sel.value);else u.searchParams.delete('kategori');
   if(when&&when.value&&when.value!=='mendatang')u.searchParams.set('waktu',when.value);else u.searchParams.delete('waktu');
   history.replaceState(null,'',u)}catch(e){}}
 };
 q.addEventListener('input',()=>apply(true));
 if(sel)sel.addEventListener('change',()=>apply(true));
 if(when)when.addEventListener('change',()=>apply(true));
 apply(false);
}

/* ===== FAQ publik /faq: pertanyaan sering ditanyakan dari menu FAQ
   admin. Accordion buka/tutup (details/summary, bisa keyboard), cari +
   saring kategori, schema FAQPage. Item Sembunyi tidak tampil. ===== */
/* fix133 durasi di jawaban FAQ disinkronkan dari katalog: jawaban
   lama "Paket Gentleman ... sekitar 75 menit" mengikuti field
   duration katalog saat ini (75–90 menit), tidak bertentangan
   detail/kartu. Hanya frasa durasi sesudah nama item yang diganti. */
function syncFaqDurations(db,text){
 let t=String(text||'');
 /* fix139 FAQ durasi lama + FAQ anak disinkronkan dari katalog:
    rentang gaya, Premium, harga/durasi/mulai terakhir anak. */
 try{const _items=catalogItems(db||{});
  const _by=n=>_items.find(x=>x.name===n);
  if(/Potong rambut sekitar/i.test(t)){
   const _p=_by('Potong Rambut'),_g=_by('Paket Gentleman'),_pr=_by('Paket Premium');
   const _styles=_items.filter(y=>/^Potong (Fade|Undercut|Pompadour|Buzz Cut)$/.test(y.name)&&y.duration);
   t='Potong rambut '+((_p&&_p.duration)||'15–60 menit tergantung gaya')
    +(_styles.length?' ('+_styles.map(y=>y.name.replace(/^Potong /,'')+' '+y.duration).join(', ')+')':'')
    +' termasuk konsultasi gaya dan finishing.'
    +(_g&&_g.duration?' Paket Gentleman '+_g.duration:'')
    +(_pr&&_pr.duration?' dan Paket Premium '+_pr.duration:'')
    +', jadi sediakan waktu lebih longgar untuk paket itu.'
    +((_by('Potong Anak')||{}).duration?' Potong Anak '+_by('Potong Anak').duration+'.':'')}
  if(/Potong anak usia/i.test(t)){
   const _a=_by('Potong Anak');
   if(_a){const _ls=bookingLastStart(_a);
    t=t.replace(/Rp[0-9.]+/,fmtRpFront(_a.promo||_a.price));
    if(_a.duration)t=t.replace(/durasi\s+\d+(?:\s*[–-]\s*\d+)?\s*menit/i,'durasi '+_a.duration);
    if(_ls)t=t.replace(/mulai terakhir\s+\d{1,2}[.:]\d{2}\s*WIB/i,'mulai terakhir '+_ls.last+' WIB');
    /* fix140 FAQ anak kapasitas + garansi sinkron detail katalog:
       maks orang dari maxPersons, garansi dari warrantyTextFor item. */
    const _cap=_a.maxPersons||(DEMO_BOOKING_RULES['Potong Anak']||{}).maxPersons;
    const _wm=/maks\s+(\d+)\s+hari kalender/i.exec(warrantyTextFor(db,_a));
    const _extra=[_cap?'Kapasitas maks '+_cap+' orang per booking':'',
      _wm?'garansi hasil potong maks '+_wm[1]+' hari kalender sesudah potong':''].filter(Boolean).join(', dan ');
    if(_extra){
     if(/maks\s+\d+\s+orang per booking/i.test(t)&&/garansi hasil potong maks\s+\d+\s+hari kalender/i.test(t)){
      if(_cap)t=t.replace(/maks\s+\d+\s+orang per booking/i,'maks '+_cap+' orang per booking');
      if(_wm)t=t.replace(/garansi hasil potong maks\s+\d+\s+hari kalender/i,'garansi hasil potong maks '+_wm[1]+' hari kalender');
     }else if(/Lihat detail Potong Anak/i.test(t)){
      t=t.replace(/\s*Lihat detail Potong Anak/i,' '+_extra.charAt(0).toUpperCase()+_extra.slice(1)+'. Lihat detail Potong Anak');
     }else t=t.replace(/\.?\s*$/,'')+'. '+_extra.charAt(0).toUpperCase()+_extra.slice(1)+'.'}}}}catch(e){}
 /* fix137 FAQ batas booking lama disinkronkan dari durasi katalog:
    daftar jam mulai terakhir per item, bukan frasa kabur. */
 /* fix144 FAQ booking ringkas awam: cukup jam terakhir umum +
    pengecualian layanan panjang, tanpa rumus tutup-durasi. */
 try{if(/batas waktu booking|slot potong terakhir|Jam mulai terakhir dihitung|Booking terakhir pukul/i.test(t)){
  const _items=(typeof catalogItems==='function'?catalogItems(db||{}):[])
   .filter(x=>bookingLastStart(x));
  if(_items.length){
   const _prem=_items.find(x=>x.name==='Paket Premium');
   const _cap=(bookingLastStart(_items.find(x=>x.name==='Potong Fade')||_items[0])||{}).cap||'20.30';
   const _premLs=_prem?bookingLastStart(_prem):null;
   t='Booking terakhir pukul '+_cap+' WIB untuk kebanyakan layanan.'
    +(_premLs&&_premLs.last!==_cap?' Paket Premium mulai terakhir '+_premLs.last+' WIB karena durasinya paling lama.':'')
    +' Jadwal pasti dikonfirmasi admin via WhatsApp.'}}}catch(e){}
 try{(typeof catalogItems==='function'?catalogItems(db||{}):[]).forEach(x=>{
  if(!x.duration||t.includes(x.duration))return;
  const esc=x.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  t=t.replace(new RegExp('('+esc+'[^.]{0,80}?)(\\d+(?:\\s*[\u2013-]\\s*\\d+)?\\s*menit)','i'),
   (m,pre)=>pre.replace(/sekitar\s+$/i,'')+x.duration);
 })}catch(e){}
 return t}
function faqItems(db){
 const items=((db&&db.faqs)||[]).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)
  &&x.status!=='Sembunyi'&&String(x.q||'').trim()&&String(x.a||'').trim())
  .map(x=>({id:String(x.id||''),q:String(x.q).trim().slice(0,300),
   a:syncFaqDurations(db,String(x.a).trim().slice(0,3000)),cat:String(x.cat||'').trim().slice(0,80),
   pin:x.pin===1||x.pin===true||x.pin==='1'?1:0}));
 const seen=new Set();
 items.forEach(x=>{let id=/^[a-z0-9][a-z0-9-]{3,63}$/.test(x.id)?x.id:'';
  if(!id||seen.has(id)){const base=('faq-'+x.q.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50)).slice(0,63);
   id=base;let n=2;while(seen.has(id))id=(base.slice(0,58)+'-'+n++).slice(0,63)}
  x.id=id;seen.add(id)});
 const seenSlug=new Set();
 items.forEach(x=>{let slug=(x.q.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'faq');
  if(seenSlug.has(slug))slug=slug+'-'+x.id.slice(-6);seenSlug.add(slug);x.slug=slug});
 return items.sort((a,b)=>b.pin-a.pin)}

/* fix99 jawaban FAQ menyebut halaman Garansi/Ongkir jadi tautan
   bisa diklik; teks lain tetap text node (HTML/XSS tidak jalan). */
function appendFaqAnswer(doc,p,line){
 const re=/(halaman\s+(?:Garansi(?:\s*&\s*Pengembalian)?|Ongkir(?:\s*&\s*Pengiriman)?)|detail Potong Anak)/gi;
 let last=0,m;
 while((m=re.exec(line))){
  if(m.index>last)p.appendChild(doc.createTextNode(line.slice(last,m.index)));
  const a=doc.createElement('a');a.className='cms-faq-answer-link';
  a.href=CMS_BASE+(/detail Potong Anak/i.test(m[1])?'katalog/potong-anak'
   :/ongkir/i.test(m[1])?'ongkir':'garansi');
  a.textContent=m[1];
  a.setAttribute('aria-label',m[1]+' — buka halaman lengkapnya');
  a.setAttribute('style','color:inherit;font-weight:900;text-decoration:underline;text-underline-offset:3px;display:inline-flex;align-items:center;min-height:44px;padding:2px 4px;margin:-8px -2px;box-sizing:border-box;vertical-align:middle');
  p.appendChild(a);last=m.index+m[1].length}
 if(last<line.length)p.appendChild(doc.createTextNode(line.slice(last)))}
/* fix101 tautan langsung FAQ selalu terlihat (di luar lipatan
   details, bukan hanya sesudah pertanyaan dibuka) + tombol
   Buka semua/Tutup semua. */
function faqDeepRow(doc,x,color){
 const p=doc.createElement('p');p.className='cms-faq-deep-row';
 const a=doc.createElement('a');a.className='cms-faq-deep';
 a.href=CMS_BASE+'faq#'+x.id;a.textContent='\uD83D\uDD17 Tautan langsung';
 a.setAttribute('aria-label','Tautan langsung ke pertanyaan: '+x.q);
 a.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;padding:2px 4px;color:'+(color||'inherit')+';font-size:13px;font-weight:750;text-decoration:underline;text-underline-offset:3px;box-sizing:border-box;opacity:.82');
 p.appendChild(a);return p}
function faqToggleButtons(doc,scope,style,statusNode,sticky){
 const wrap=doc.createElement('div');wrap.className='cms-faq-toggle-row';
 /* fix103 status tampil/terbuka ikut sticky satu bar dengan
    tombol Buka/Tutup (sebelumnya status tertinggal di atas saat
    digulir, pill tombol melayang sendiri menutupi judul).
    fix104 di /faq bar ini statis di dalam bar sticky gabungan
    cari+filter+status (sticky=false), di beranda tetap sticky
    sendiri di dalam zona daftar FAQ. */
 const _st=sticky===false?'width:100%;max-width:100%;box-sizing:border-box;align-items:center;'
  :'position:sticky;top:calc(var(--cms-header-h,84px) + 10px);z-index:64;background:var(--cms-panel-bg,#fff);border:1px solid var(--cms-panel-border,#e3e8f2);border-radius:18px;padding:8px 10px;box-shadow:none;width:100%;max-width:100%;box-sizing:border-box;align-items:center;';
 wrap.setAttribute('style',_st+(style||'display:flex;gap:10px;flex-wrap:wrap;margin:0 0 14px'));
 if(statusNode)wrap.appendChild(statusNode);
 [['open','Buka semua','Buka semua pertanyaan FAQ yang tampil'],
  ['close','Tutup semua','Tutup semua pertanyaan FAQ yang tampil']].forEach(([act,label,aria])=>{
  const b=doc.createElement('button');b.type='button';
  b.className='cms-faq-toggle-all';b.dataset.faqAction=act;b.dataset.faqScope=scope;
  b.textContent=label;b.setAttribute('aria-label',aria);
  b.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;border-radius:14px;border:0;background:transparent;color:#47597a;font:inherit;font-weight:800;cursor:pointer;box-sizing:border-box');
  wrap.appendChild(b)});
 /* fix105 Laporan 12: tombol Reset SELALU ada di bar sticky
    /faq (sebelumnya hanya di kotak 0 hasil), kembali ke
    keadaan default tepat pertanyaan pertama terbuka. */
 if(scope==='page'){const rb=doc.createElement('button');rb.type='button';
  rb.className='cms-faq-reset-bar';rb.textContent='Reset';
  rb.setAttribute('aria-label','Reset pencarian, kategori, dan pertanyaan terbuka ke keadaan awal');
  rb.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;border-radius:14px;border:0;background:transparent;color:#9a6200;font:inherit;font-weight:900;cursor:pointer;box-sizing:border-box');
  wrap.appendChild(rb);
  const note=doc.createElement('p');note.className='cms-faq-toggle-note';
  note.setAttribute('role','status');
  note.setAttribute('style','display:none;grid-column:1/-1;margin:0;font-size:13px;line-height:1.5;color:#4d5f7d;box-sizing:border-box');
  wrap.appendChild(note)}
 return wrap}
/* fix99 FAQ beranda sinkron sumber sama dengan /faq: 5 pertama dari
   faqItems(db) (demo/pemilik, Sembunyi tidak tampil) + tautan
   Lihat semua FAQ ke /faq. Section statis template lama (5/10
   pertanyaan beku, tidak ikut edit admin) diganti isinya. */
function syncHomeFaq(doc,db){
 const sec=doc.querySelector('#faq');if(!sec)return;
 const items=faqItems(db||{});if(!items.length)return;
 /* fix217 Kuliner: FAQ cukup pertanyaan+jawaban, tanpa tautan
    (tautan langsung/Lihat semua/tautan jawaban) dan tanpa tombol
    Buka/Tutup semua. Template lain tidak diubah. */
 const _kul217=((themeOf(db||{},null)||{}).niche==='kuliner');
 const list=sec.querySelector('.faq-list')||sec;
 [...sec.querySelectorAll('details')].forEach(d=>d.remove());
 sec.querySelectorAll('.cms-faq-see-all,.cms-faq-toggle-row,.cms-home-faq-card,.cms-faq-zone').forEach(e=>e.remove());
 /* fix104 zona daftar beranda: sticky berhenti di akhir kartu
    FAQ, tidak melewati Lihat semua/section berikutnya. */
 const _zone=doc.createElement('div');_zone.className='cms-faq-zone';
 _zone.setAttribute('style','position:relative;box-sizing:border-box;display:flex;flex-direction:column;gap:12px');
 list.appendChild(_zone);
 /* fix101 tombol Buka/Tutup semua + tautan langsung selalu
    terlihat di dalam kartu (di luar lipatan details).
    fix103 status ikut bar sticky; awal beranda sama /faq:
    pertanyaan pertama terbuka, sisanya tertutup. */
 const _shown=Math.min(5,items.length);
 const _hst=doc.createElement('span');_hst.id='cmsHomeFaqCount';
 _hst.setAttribute('role','status');_hst.setAttribute('aria-live','polite');_hst.setAttribute('aria-atomic','true');
 _hst.textContent=_shown+' pertanyaan tampil \u00b7 1 terbuka';
 _hst.setAttribute('style','flex:1 1 180px;min-width:min(180px,100%);font-size:14px;font-weight:700;text-align:left;box-sizing:border-box');
 if(!_kul217)_zone.appendChild(faqToggleButtons(doc,'home','display:flex;gap:10px;flex-wrap:wrap;margin:0',_hst));
 items.slice(0,5).forEach((x,_hi)=>{
  const card=doc.createElement('div');card.className='cms-home-faq-card';
  card.setAttribute('style','position:relative;box-sizing:border-box');
  const det=doc.createElement('details');det.className='cms-home-faq-item';
  det.id='faq-home-'+x.id;det.dataset.faqId=x.id;
  if(_hi===0)det.open=true;
  det.setAttribute('style',(_kul217?'':'padding-bottom:46px;')+'box-sizing:border-box;scroll-margin-top:calc(var(--cms-header-h,84px) + 180px)');
  const sum=doc.createElement('summary');sum.textContent=x.q;det.appendChild(sum);
  x.a.split(/\n{2,}/).forEach(par=>{
   const p=doc.createElement('p');
   par.split('\n').forEach((line,li)=>{if(li)p.appendChild(doc.createElement('br'));if(_kul217)p.appendChild(doc.createTextNode(line));else appendFaqAnswer(doc,p,line)});
   det.appendChild(p)});
  card.appendChild(det);
  if(!_kul217){const _dp=faqDeepRow(doc,x);
  _dp.setAttribute('style','position:absolute;left:20px;right:20px;bottom:2px;margin:0;z-index:1');
  card.appendChild(_dp)}
  _zone.appendChild(card)});
 if(_kul217)return;
 const wrap=(list===sec?sec:(list.parentElement||sec));
 const p=doc.createElement('p');p.className='cms-faq-see-all';
 p.setAttribute('style','text-align:center;margin:24px 0 0');
 const a=doc.createElement('a');a.href=CMS_BASE+'faq';
 a.textContent='Lihat semua FAQ ('+items.length+' pertanyaan) \u2192';
 a.setAttribute('aria-label','Lihat semua FAQ — '+items.length+' pertanyaan di halaman FAQ');
 a.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:12px 24px;border-radius:14px;border:0;color:inherit;font-weight:900;text-decoration:none;box-sizing:border-box');
 p.appendChild(a);wrap.appendChild(p)}
function buildFaqMain(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 let wa=String(st.wa||'').replace(/[^0-9]/g,'');if(wa.length<9||wa.length>15)wa='';
 const items=faqItems(db);
 const main=doc.createElement('main');main.className='cms-faq-main';
 main.setAttribute('style','max-width:860px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' › '));const _bcCur=doc.createElement('span');_bcCur.textContent='FAQ';_bcCur.className='cms-breadcrumb-current';_bcCur.setAttribute('aria-current','page');_bcCur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcCur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent='Pertanyaan Sering Ditanyakan';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Jawaban cepat seputar '+site+' — klik pertanyaan untuk membuka jawabannya.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 20px');main.appendChild(sub);
 const tools=doc.createElement('div');tools.className='cms-faq-tools';
 tools.setAttribute('style','display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px');
 const q=doc.createElement('input');q.id='cmsFaqQ';q.type='search';
 q.placeholder='Cari pertanyaan…';q.setAttribute('aria-label','Cari FAQ');
 q.setAttribute('style','flex:1 1 200px;min-width:min(200px,100%);box-sizing:border-box;padding:13px 16px;font-size:16px;min-height:48px;border:0;border-radius:14px;font:inherit;background:#eef3f8;color:#16233c');
 tools.appendChild(q);
 const cats=[...new Set(items.map(x=>x.cat).filter(Boolean))];
 const sel=doc.createElement('select');sel.id='cmsFaqCat';sel.setAttribute('aria-label','Kategori FAQ');
 sel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 /* fix96 _rendered tidak terdefinisi di sini membuat /faq selalu
    gagal render (halaman gagal dimuat, tanpa footer) — jumlah
    hasil dari items FAQ yang benar-benar tampil. */
 [['','Semua kategori · '+items.length+' hasil'],...cats.map(c=>[c,c+' · '+items.filter(x=>x.cat===c).length+' hasil'])].forEach(([v,l])=>{
  const o=doc.createElement('option');o.value=v;o.textContent=l;sel.appendChild(o)});
 tools.appendChild(labeledField(doc,'Kategori',sel,'flex:1 1 260px;min-width:min(260px,100%)'));
 const _fhFaq=doc.createElement('p');_fhFaq.id='cmsFaqFilterHint';_fhFaq.className='cms-filter-hint';
 /* fix107 angka kategori berpenjelasan di dalam bar sticky:
    angka mengikuti kata kunci pencarian, bukan berubah diam-diam. */
 _fhFaq.textContent='Angka di kategori = jumlah pertanyaan pada kategori itu.';
 _fhFaq.setAttribute('style','display:none;color:#4d5f7d;font-size:11.5px;line-height:1.35;margin:5px 2px 0;box-sizing:border-box;white-space:nowrap;overflow:hidden;text-overflow:ellipsis');
 const count=doc.createElement('p');count.id='cmsFaqCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');count.tabIndex=-1;
 count.setAttribute('style','flex:1 1 150px;min-width:min(150px,100%);color:#4d5f7d;font-size:14px;font-weight:700;margin:0;box-sizing:border-box');
 /* fix104 Laporan 11: bar cari+filter ikut sticky satu bar
    gabungan dengan status+Buka/Tutup, dan seluruhnya di dalam
    zona daftar (.cms-faq-zone) agar sticky berhenti di akhir
    daftar — tidak melewati ke Hubungi Kami/footer. */
 const zone=doc.createElement('div');zone.className='cms-faq-zone';
 zone.setAttribute('style','position:relative;box-sizing:border-box');
 const stickybar=doc.createElement('div');stickybar.className='cms-faq-stickybar';
 stickybar.setAttribute('style','position:sticky;top:calc(var(--cms-header-h,84px) + var(--cms-cartbar-h,0px) + 16px);z-index:64;background:var(--cms-panel-bg,#fff);border:1px solid var(--cms-panel-border,#e3e8f2);border-radius:18px;padding:8px;box-shadow:none;width:100%;max-width:100%;box-sizing:border-box;margin:0 0 16px');
 tools.setAttribute('style','display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px');
 stickybar.appendChild(tools);stickybar.appendChild(_fhFaq);
 /* fix101 Buka/Tutup semua pertanyaan yang tampil.
    fix103 status count di dalam bar sticky yang sama. */
 if(items.length)stickybar.appendChild(faqToggleButtons(doc,'page','display:flex;gap:8px;flex-wrap:wrap;margin:0;color:#0b1e3f',count,false));
 else stickybar.appendChild(count);
 zone.appendChild(stickybar);
 /* fix112 pemberitahuan FAQ jujur: hash tidak valid / filter
    dibersihkan demi deep-link tidak lagi diam-diam. */
 /* fix113 banner pemberitahuan DI DALAM bar sticky: tidak
    tertinggal di atas/terpotong sticky saat digulir, dan ada
    tombol tutup X agar tidak basi menempel terus. */
 const _notice=doc.createElement('div');_notice.id='cmsFaqNotice';_notice.setAttribute('role','status');
 _notice.setAttribute('aria-live','polite');
 _notice.setAttribute('style','display:none;align-items:flex-start;gap:8px;margin-top:6px;padding:9px 10px 9px 14px;border:1px solid #ecd39c;border-radius:14px;background:#fff7e8;color:#5c4a12;font-size:13px;line-height:1.45;box-sizing:border-box');
 const _nTxt=doc.createElement('span');_nTxt.className='cms-faq-notice-text';_nTxt.setAttribute('style','flex:1 1 auto;min-width:0');
 const _nClose=doc.createElement('button');_nClose.type='button';_nClose.className='cms-faq-notice-close';
 _nClose.textContent='\u00d7';_nClose.setAttribute('aria-label','Tutup pemberitahuan FAQ');
 _nClose.setAttribute('style','flex:0 0 auto;width:44px;height:44px;margin:-8px -6px -8px 0;border:0;border-radius:12px;background:transparent;color:#5c4a12;font-size:22px;line-height:1;cursor:pointer');
 _notice.appendChild(_nTxt);_notice.appendChild(_nClose);
 stickybar.appendChild(_notice);main.appendChild(zone);
 /* fix105 bar sticky ringkas: cari+kategori sebaris, status
    satu baris, Buka/Tutup/Reset sebaris — tinggi mobile
    254px -> ~150px, item tidak tertutup lewat separuh. */
 const _fs=doc.createElement('style');
 _fs.textContent='html,body{overflow-x:clip !important}body{overflow-y:visible !important}.cms-faq-main,.cms-faq-zone{overflow:visible !important}'
  +'.cms-faq-stickybar{position:sticky !important;top:calc(var(--cms-header-h,84px) + var(--cms-cartbar-h,0px) + 16px) !important;z-index:64 !important}'
  +'.cms-faq-stickybar .cms-faq-tools{display:grid !important;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) !important;gap:8px !important;margin-bottom:0 !important}'
  +'.cms-faq-stickybar .cms-faq-tools input{font-size:15px !important;padding:10px 12px !important}'
  +'.cms-faq-stickybar .cms-faq-tools input::placeholder{opacity:1}'
  +'.cms-faq-stickybar .cms-faq-tools>*{min-width:0 !important;width:100% !important;max-width:100% !important;box-sizing:border-box !important}'
  +'.cms-faq-stickybar .cms-faq-tools input,.cms-faq-stickybar .cms-faq-tools select{height:44px !important;min-height:44px !important;width:100% !important;box-sizing:border-box !important}'
  +'.cms-faq-stickybar .cms-faq-tools select{font-size:14px !important;padding:10px 26px 10px 12px !important;text-overflow:ellipsis !important}'
  +'.cms-faq-stickybar .cms-field{position:relative !important;display:block !important}'
  +'.cms-faq-stickybar .cms-field label{position:absolute !important;width:1px !important;height:1px !important;overflow:hidden !important;clip:rect(0 0 0 0) !important;white-space:nowrap !important}'
  /* fix107 bar ringkas: status + Buka/Tutup/Reset SATU baris,
     tinggi mobile 141px -> ~118px, judul lewat tidak lama tertutup */
  +'.cms-faq-stickybar{padding:5px !important;transition:transform .25s ease,visibility .25s ease !important}'
  +'.cms-faq-stickybar .cms-faq-toggle-row{display:grid !important;grid-template-columns:114px minmax(0,1fr) minmax(0,1fr) minmax(0,.66fr);gap:6px !important;align-items:center !important;margin-top:5px !important}'
  +'.cms-faq-stickybar #cmsFaqCount{margin:0 !important;line-height:1.25 !important;font-size:11.5px !important;white-space:nowrap !important;align-self:center !important}'
  +'.cms-faq-stickybar .cms-faq-toggle-all,.cms-faq-stickybar .cms-faq-reset-bar{width:100% !important;min-height:44px !important;padding:8px 0 !important;font-size:11px !important;letter-spacing:-.01em !important;white-space:nowrap !important}'
  /* fix108 tautan langsung di dalam kartu yang sama: details
     tanpa kartu/border dobel, garis pemisah halus di tautan */
  +'.cms-faq-item details,.cms-home-faq-card details{border:0 !important;background:transparent !important;box-shadow:none;border-radius:0 !important;margin:0 !important}'
  +'.cms-faq-item .cms-faq-deep-row{border-top:1px solid #e8eef7 !important}'
  +'.cms-home-faq-card{border:1px solid #e3e8f2 !important;border-radius:22px !important;background:#fff !important;box-shadow:none;overflow:hidden !important}'
  +'.cms-home-faq-card .cms-faq-deep-row{border-top:1px solid #e8eef7 !important}'
  +'.cms-faq-stickybar .cms-faq-toggle-note{grid-column:1/-1 !important}'
  /* fix112 fokus status ring lembut melengkung; fix115 tombol
     nonaktif tulisan redup tanpa oval/garis putus-putus */
  +'.cms-faq-stickybar #cmsFaqCount{border-radius:10px !important;padding:4px 6px !important}'
  +'.cms-faq-stickybar #cmsFaqCount:focus{outline:none !important;background:#fff3d6 !important;box-shadow:none}' /* fix118 fokus status tanpa garis oval mengelilingi */
  +'.cms-faq-stickybar button.cms-faq-toggle-all:disabled,.cms-faq-toggle-row button.cms-faq-toggle-all:disabled,.cms-faq-stickybar button.cms-faq-reset-bar:disabled{background:transparent !important;color:#46586e !important;border:0 !important;outline:none !important;box-shadow:none;opacity:.9 !important;cursor:not-allowed !important}'
  /* fix119 panel ringkas saat gulir naik/berhenti di bawah:
     hanya status+Buka/Tutup/Reset, cari/kategori sembunyi,
     tanpa garis oval mengelilingi tulisan. */
  +'.cms-faq-stickybar.cms-faq-compact .cms-faq-tools,.cms-faq-stickybar.cms-faq-compact #cmsFaqFilterHint{display:none !important}'
  +'.cms-faq-stickybar.cms-faq-compact .cms-faq-toggle-row{margin-top:0 !important}';
 main.appendChild(_fs);
 const list=doc.createElement('div');list.id='cmsFaqList';
 list.setAttribute('style','display:flex;flex-direction:column;gap:12px');
 items.forEach((x,i)=>{
  /* fix101 kartu pembungkus: tautan langsung di luar lipatan
     details selalu terlihat; id/cat/search di kartu. */
  const card=doc.createElement('div');
  card.className='cms-faq-item'+(x.pin?' cms-faq-item-pin':'');
  card.id=x.id;card.dataset.cat=x.cat;card.dataset.slug=x.slug||'';
  card.dataset.search=(x.q+' '+x.a+' '+x.cat+(x.pin?' unggulan':'')).toLowerCase();
  card.setAttribute('style','border:1px solid '+(x.pin?'#f2b705':'#e3e8f2')+';border-radius:22px;background:#fff;box-shadow:none;box-sizing:border-box;overflow:hidden;scroll-margin-top:calc(var(--cms-header-h,84px) + 180px)');
  const det=doc.createElement('details');det.className='cms-faq-details';
  /* fix100 deep-link: hash id/slug pertanyaan membuka tepat
     pertanyaan itu; tanpa hash pertanyaan pertama terbuka. */
  const _hh=decodeURIComponent((location.hash||'').replace('#',''));
  if(_hh?( _hh===x.id||_hh===x.slug):i===0)det.open=true;
  const sum=doc.createElement('summary');
  sum.setAttribute('style','cursor:pointer;padding:20px 24px;font-size:17px;line-height:1.45;color:#0b1e3f;font-weight:800;box-sizing:border-box');
  sum.textContent=x.q;
  if(x.pin){const pb=doc.createElement('span');pb.className='cms-pin-badge';pb.textContent='Unggulan';pb.setAttribute('style','display:inline-block;padding:4px 10px;border-radius:12px;background:#fff3c4;color:#7a5c00;font-size:12px;font-weight:900;margin-left:10px;vertical-align:middle');
   sum.appendChild(pb)}
  if(x.cat){const cb=doc.createElement('span');cb.className='cms-faq-cat';cb.textContent=x.cat;
   cb.setAttribute('style','display:inline-block;padding:4px 10px;border-radius:12px;background:#eef3ff;color:#0b1e3f;font-size:12px;font-weight:900;margin-left:10px;vertical-align:middle');
   sum.appendChild(cb)}
  det.appendChild(sum);
  const ans=doc.createElement('div');ans.className='cms-faq-answer';
  ans.setAttribute('style','padding:0 24px 6px;color:#47597a;line-height:1.7;box-sizing:border-box');
  x.a.split(/\n{2,}/).forEach(par=>{
   const p=doc.createElement('p');p.setAttribute('style','margin:0 0 10px');
   par.split('\n').forEach((line,li)=>{
    if(li)p.appendChild(doc.createElement('br'));
    appendFaqAnswer(doc,p,line)});
   ans.appendChild(p)});
  det.appendChild(ans);card.appendChild(det);
  const _dp=faqDeepRow(doc,x,'#7a5c00');
  _dp.setAttribute('style','margin:-8px 0 0;padding:0 20px 0;box-sizing:border-box');
  card.appendChild(_dp);list.appendChild(card)});
 zone.appendChild(list);
 const empty=doc.createElement('div');empty.id='cmsFaqEmpty';
 empty.setAttribute('style','display:'+(items.length?'none':'block')+';color:#4d5f7d;background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:28px;text-align:center;box-sizing:border-box');
 const _ep=doc.createElement('p');_ep.id='cmsFaqEmptyText';_ep.style.margin='0';
 _ep.textContent=items.length?'Tidak ada pertanyaan yang cocok — coba kata atau kategori lain.'
  :'FAQ masih kosong. Pertanyaan yang sering ditanyakan akan tampil di sini.';
 empty.appendChild(_ep);
 if(items.length){const _rb=doc.createElement('button');_rb.type='button';_rb.id='cmsFaqReset';
  _rb.textContent='Tampilkan semua pertanyaan';
  _rb.setAttribute('aria-label','Reset pencarian dan kategori, tampilkan semua pertanyaan FAQ');
  _rb.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;min-height:48px;margin-top:16px;padding:12px 24px;border-radius:14px;border:0;background:transparent;color:#9a6200;font:inherit;font-weight:900;cursor:pointer;box-sizing:border-box');
  empty.appendChild(_rb)}
 zone.appendChild(empty);
 if(wa){const ask=doc.createElement('p');
  ask.setAttribute('style','margin:26px 0 0;text-align:center;color:#47597a;line-height:1.65');
  ask.appendChild(doc.createTextNode('Belum menemukan jawaban? '));
  const a=doc.createElement('a');a.className='cms-faq-ask';
  a.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+site+', saya mau bertanya.');
  a.target='_blank';a.rel='noopener noreferrer';a.textContent='Tanya via WhatsApp';
  a.setAttribute('style','display:inline-block;margin-left:8px;padding:12px 20px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;box-sizing:border-box');
  ask.appendChild(a);main.appendChild(ask)}
 return main;
}
function applyFaqToDoc(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const items=faqItems(db||{});
 const url=location.origin+'/faq';
 const ti=doc.querySelector('title');if(ti)ti.textContent='FAQ — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content','Pertanyaan yang sering ditanyakan seputar '+site+' — jawaban cepat sebelum menghubungi kami.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url);
 if(items.length){const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='faq-schema';
  ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'FAQPage',
   name:'FAQ — '+site,url:url,
   mainEntity:items.map(x=>({'@type':'Question',name:x.q,url:url+'#'+x.id,
    acceptedAnswer:{'@type':'Answer',text:x.a}}))}).replace(/</g,'\\u003c');
  doc.head.appendChild(ld)}
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const main=buildFaqMain(doc,db||{});
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');if(h&&h.length>1&&!document.getElementById(h.slice(1)))a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}
function buildPrivacyMain(doc,db){
 const st=(db&&db.settings)||{};const site=brandName();
 const _aks=!!window.__cmsAksesibilitas||/\/aksesibilitas\/?$/.test(location.pathname);
 const _gar=!!window.__cmsGaransi||/\/garansi\/?$/.test(location.pathname);
 const _ong=!!window.__cmsOngkir||/\/ongkir\/?$/.test(location.pathname);
 const _pageTitle=_ong?'Ongkir & Pengiriman':_gar?'Garansi & Pengembalian':_aks?'Pernyataan Aksesibilitas':'Kebijakan Privasi';
 const main=doc.createElement('main');main.className='cms-privacy-main';
 main.setAttribute('style','max-width:860px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' \u203a '));const cur=doc.createElement('span');
 cur.textContent=_pageTitle;cur.className='cms-breadcrumb-current';
 cur.setAttribute('aria-current','page');cur.setAttribute('style','color:#33415e;font-weight:800');
 bc.appendChild(cur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent=_pageTitle;
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');main.appendChild(h1);
 /* fix68 privasi/aksesibilitas tanggal terakhir diperbarui terlihat
    langsung di bawah judul (badge solid), bukan hanya di isi kartu. */
 {const _isoTop=itemUpdatedNorm({updatedAt:st.privacyUpdatedAt})||'2026-12-20';
  const _badge=doc.createElement('p');_badge.className='cms-privacy-updated-badge';
  _badge.setAttribute('style','display:flex;align-self:flex-start;width:fit-content;max-width:100%;flex-wrap:wrap;align-items:center;gap:4px 8px;margin:2px 0 18px;padding:9px 16px;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:#ffffff;font-size:14px;font-weight:800;line-height:1.4;box-sizing:border-box');
  _badge.appendChild(doc.createTextNode('Terakhir diperbarui '));
  const _bt=doc.createElement('time');_bt.dateTime=_isoTop;_bt.textContent=articleDateLabel(_isoTop);
  _badge.appendChild(_bt);main.appendChild(_badge)}
 const card=doc.createElement('div');card.className='cms-privacy-card';
 card.setAttribute('style','background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:26px;box-sizing:border-box;color:#33415e;line-height:1.75');
 const sec=(title,body)=>{const h=doc.createElement('h2');h.textContent=title;
  /* fix88 jangkar bagian retur: tautan footer Retur menuju tepat
     ke bagian Ongkir pengembalian (retur) di /garansi. */
  if(title==='Ongkir pengembalian'){h.id='retur';h.className='cms-retur-heading'}
  h.setAttribute('style','font-size:19px;color:#0b1e3f;margin:22px 0 8px;scroll-margin-top:120px');card.appendChild(h);
  const pp=doc.createElement('p');pp.textContent=body;pp.setAttribute('style','margin:0');card.appendChild(pp)};
 const intro=doc.createElement('p');
 intro.textContent=_ong?('Tarif ongkir, estimasi tiba, dan syarat gratis ongkir di '+site+' — jelas sebelum Anda checkout, sama persis dengan yang tampil di katalog, detail produk, dan keranjang.'):_gar?('Syarat garansi dan pengembalian di '+site+' — apa yang ditanggung, cara klaim, dan batas waktunya, jelas sebelum Anda membayar.'):_aks?('Kami berkomitmen membuat '+site+' dapat digunakan semua pengunjung, termasuk yang memakai keyboard, pembaca layar, atau memperbesar teks.'):'Halaman ini menjelaskan data yang Anda kirim lewat '+site+' dan cara kami memakainya. Kami hanya memakai data untuk melayani pesanan, booking, dan pertanyaan Anda.';
 intro.setAttribute('style','margin:0');card.appendChild(intro);
 const _eff=doc.createElement('p');_eff.className='cms-privacy-effective';
 _eff.setAttribute('style','margin:14px 0 0;font-weight:800;color:#0b1e3f');
 const _effDate=articleDateLabel('2026-12-19');
 _eff.appendChild(doc.createTextNode('Berlaku sejak '));
 const _tm=doc.createElement('time');_tm.dateTime='2026-12-19';_tm.textContent=_effDate;_eff.appendChild(_tm);
 _eff.appendChild(doc.createTextNode(_aks||_gar||_ong?'.':' \u00b7 Pengelola data: '+site+'.'));
 card.appendChild(_eff);
 /* fix71 tanggal aksesibilitas tidak dobel: "Terakhir diperbarui"
    hanya badge solid di bawah judul (fix68), tidak diulang lagi
    di isi kartu privasi/aksesibilitas/garansi. */
 if(_ong){
  /* fix78 halaman Ongkir & Pengiriman: tarif area + luar area +
     estimasi + gratis ongkir syaratnya satu sumber shippingConfig
     (setting pemilik menang demo), tertaut footer/menu/katalog/detail. */
  const _c=shippingConfig(db);const _t2=themeOf(db,null);const _n2=_t2&&_t2.demo?_t2.niche:'';
  sec('Tarif pengiriman',_c.mode==='gratis'
   ?'Pengiriman gratis ongkir'+(_c.outsideNote?' ('+shipNoteNorm(_c.outsideNote)+')':'')+'. Ambil / datang ke tempat juga Rp0 — Anda tidak membayar biaya kirim.'
   :_c.mode==='tetap'
   ?('Kirim area utama: '+fmtRpFront(_c.fee)+' per pesanan'+(_c.note?' ('+shipNoteNorm(_c.note)+')':'')+'. '
    +(_c.outsideFee>0?('Kirim luar area utama: '+fmtRpFront(_c.outsideFee)+' per pesanan'+(_c.outsideNote?' ('+shipNoteNorm(_c.outsideNote)+')':'')+'. ')
      :'Kirim luar area utama: tarifnya dikonfirmasi admin via WhatsApp sebelum pembayaran, sesuai alamat tujuan. ')
    +'Ambil / datang ke tempat: Rp0. Tarif yang sama tampil di katalog, detail produk, dan keranjang — total bayar di keranjang sudah termasuk ongkir sesuai pilihan Anda.')
   :_c.mode==='ambil'
   ?'Pesanan diambil / Anda datang ke tempat — tanpa ongkir (Rp0). Kami tidak melayani pengiriman untuk saat ini; jadwal ambil/booking dikonfirmasi lewat WhatsApp.'
   :'Ongkir dikonfirmasi admin via WhatsApp sebelum pembayaran, sesuai alamat tujuan dan isi pesanan — admin menyebutkan nominalnya dulu, Anda bebas membatalkan sebelum membayar bila tidak cocok. Ambil / datang ke tempat Rp0.');
  /* fix80 ongkir daftar wilayah area utama: pengunjung tahu
     alamatnya masuk tarif area atau luar area sebelum checkout;
     daftar pemilik menang, kosong dinyatakan jujur. */
  /* fix173 halaman Ongkir daftar wilayah list terpisah:
     judul + intro singkat + list terstruktur + catatan,
     bukan satu paragraf naratif sulit dipindai. */
  if(_c.areas&&shippingAreaItems(_c.areas).length){
   const h=doc.createElement('h2');h.textContent='Wilayah area utama';
   h.setAttribute('style','font-size:19px;color:#0b1e3f;margin:22px 0 8px;scroll-margin-top:120px');
   card.appendChild(h);
   const pp=doc.createElement('p');
   pp.textContent='Tarif area utama dan gratis ongkir area utama berlaku untuk alamat di wilayah berikut:';
   pp.setAttribute('style','margin:0');card.appendChild(pp);
   const list=buildShippingAreaList(doc,_c.areas,'cms-ongkir-area-list');
   if(list)card.appendChild(list);
   const note=doc.createElement('p');note.className='cms-ongkir-areas-note';
   note.textContent='Alamat di luar daftar wilayah itu masuk tarif luar area utama di atas. Bila alamat Anda di perbatasan atau ragu masuk wilayah mana, tanyakan lewat WhatsApp sebelum membayar — admin menyebutkan zonanya dulu, dan tarif di keranjang mengikuti zona yang dikonfirmasi.';
   note.setAttribute('style','margin:10px 0 0');card.appendChild(note)}
  else sec('Wilayah area utama','Daftar wilayah area utama belum diisi pemilik situs. Sebelum membayar, admin mengonfirmasi lewat WhatsApp apakah alamat Anda masuk tarif area utama atau luar area utama, beserta nominal ongkirnya — Anda bebas membatalkan sebelum membayar bila tidak cocok.');
  sec('Estimasi tiba',String(st.checkoutEstimate||'').trim()
   ?('Estimasi kami: '+String(st.checkoutEstimate).trim()+'. Estimasi dihitung sesudah pesanan dan pembayaran dikonfirmasi admin; bila ada keterlambatan, admin mengabari lewat WhatsApp.')
   :_n2==='kuliner'
   ?'Antar area utama estimasi tiba 30–60 menit sesudah pesanan dikonfirmasi. Luar area utama via kurir antar, estimasi tiba 60–90 menit sesudah konfirmasi. Jam ramai atau cuaca buruk bisa lebih lama — admin mengabari lewat WhatsApp bila estimasi berubah.'
   :(_n2==='bengkel'||_n2==='barbershop')
   ?'Kirim area utama estimasi tiba 1–2 hari kerja. Luar area utama via ekspedisi reguler, estimasi tiba 2–4 hari kerja. Estimasi dihitung sejak pesanan dikirim sesudah pembayaran dikonfirmasi; nomor resi dikirim lewat WhatsApp bila ekspedisi menyediakannya.'
   :'Estimasi tiba dikonfirmasi admin lewat WhatsApp sebelum pembayaran, sesuai alamat tujuan dan ketersediaan kurir/ekspedisi. Bila estimasi berubah sesudah pesanan dikirim, admin mengabari lewat WhatsApp.');
  /* fix86 ongkir tarif kg berikutnya cutoff asuransi harga
     disebut lengkap di /ongkir, satu sumber shippingExtraText. */
  sec('Berat, batas order, dan asuransi',_c.mode==='ambil'
   ?'Pesanan diambil / Anda datang ke tempat, jadi tidak ada tarif berat, batas order pengiriman, atau asuransi pengiriman yang dikenakan (Rp0). Jadwal ambil dikonfirmasi lewat WhatsApp.'
   :('Tarif pengiriman di atas adalah tarif per pesanan. Rinciannya: '+shippingExtraText(_c)+'. '
    +'Berat yang dipakai adalah berat paket sesudah dikemas (atau berat volume bila lebih besar menurut kurir/ekspedisi), dibulatkan ke atas ke kg berikutnya; admin menyebutkan total ongkir final sebelum Anda membayar, dan asuransi tidak pernah ditambah tanpa persetujuan Anda.'));
  sec('Gratis ongkir & syaratnya',_c.mode==='gratis'
   ?'Semua pengiriman gratis ongkir tanpa minimum belanja'+(_c.outsideNote?' ('+shipNoteNorm(_c.outsideNote)+')':'')+'. Ambil di tempat juga Rp0.'
   :(_c.mode==='tetap'&&_c.freeMin>0)
   ?('Gratis ongkir kirim area utama bila '+freeShippingBasis(db)+' mencapai min '+fmtRpFront(_c.freeMin)+' dalam satu pesanan (sebelum ongkir). Syaratnya: (1) '+freeShippingBasis(db)+' mencapai '+fmtRpFront(_c.freeMin)+' — '+freeShippingExcluded(db)+' tidak dihitung, jadi total keranjang campuran boleh melewati minimum tetapi ongkir tetap berbayar bila '+freeShippingBasis(db)+' belum mencapai minimum, (2) alamat kirim di area utama'+(_c.note?' ('+shipNoteNorm(_c.note)+')':'')+', dan (3) pilihan pengiriman di keranjang adalah Kirim area utama — status gratis ongkir di keranjang menunjukkan subtotal fisik Anda dan kekurangan menuju minimum, lalu ongkir otomatis menjadi Gratis bila syaratnya tercapai. Kirim luar area utama tidak dapat gratis ongkir berapa pun belanja Anda — tarif luar area utama di atas tetap berlaku berapa pun subtotalnya. Ambil di tempat selalu Rp0 tanpa minimum belanja. Promo gratis ongkir lain yang sedang berjalan kami sampaikan lewat situs atau WhatsApp dan tidak digabung dengan syarat ini kecuali admin menyatakan lain.')
   :'Belum ada gratis ongkir otomatis selain ambil / datang ke tempat (Rp0). Bila ada promo gratis ongkir, syaratnya kami sampaikan lewat situs atau WhatsApp sebelum Anda membayar.');
  sec('Cara memilih pengiriman','Di keranjang, pilih cara menerima pesanan: Ambil di tempat (Rp0), Kirim area utama, atau Kirim luar area utama. Baris Subtotal + Ongkir + Total berubah mengikuti pilihan itu dan ikut terkirim di pesan checkout WhatsApp, jadi nominal yang Anda bayar sama dengan yang tampil di keranjang. Tulis alamat pengiriman lengkap pada catatan checkout agar kurir tidak salah alamat.');
  sec('Ongkir pengembalian','Bila kesalahan ada pada kami (salah kirim atau rusak/cacat dari kami), ongkir pengembalian (retur) ditanggung penjual dua arah — biaya kirim balik ke kami dan biaya kirim penggantiannya kami tanggung, kami jemput/atur pengirimannya atau mengganti ongkir yang sudah Anda bayar sesuai bukti ongkirnya. Bila pengembalian karena berubah pikiran dan disetujui admin, ongkir retur dan pengiriman ulang ditanggung pembeli. '
   +(returnAddressText(db)?('Alamat retur: '+returnAddressText(db)+'. Kirim balik hanya sesudah klaim disetujui admin lewat WhatsApp, dan tuliskan nama pemesan, nomor WhatsApp, serta tanggal pesanan pada paket retur agar cepat diperiksa.')
     :'Alamat retur dikonfirmasi admin lewat WhatsApp sebelum Anda mengirim balik — jangan kirim paket retur dulu sebelum klaim disetujui dan alamat retur disebutkan admin.')
   +' Ketentuan lengkapnya ada di halaman Garansi & Pengembalian.');
  sec('Perubahan ketentuan','Bila tarif atau syarat ini berubah, tanggal “Terakhir diperbarui” di atas kami ubah. Pesanan yang sudah dibayar memakai tarif yang berlaku saat pesanan dibayar.');
  const _waO=String(st.wa||'').replace(/[^0-9]/g,'');
  if(_waO.length>=9&&_waO.length<=15){const pp=doc.createElement('p');pp.setAttribute('style','margin:18px 0 0');
   const a=doc.createElement('a');a.className='cms-ongkir-wa';
   a.href='https://wa.me/'+_waO+'?text='+encodeURIComponent('Halo '+site+', saya mau tanya ongkir dan pengiriman.');
   a.target='_blank';a.rel='noopener noreferrer';a.textContent='Tanya ongkir via WhatsApp';
   a.setAttribute('style','display:inline-block;padding:12px 20px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;box-sizing:border-box');
   pp.appendChild(a);card.appendChild(pp)}
  main.appendChild(card);return main}
 if(_gar){
  /* fix69 halaman syarat garansi/pengembalian lengkap: ketentuan
     utama satu sumber warrantyTextFor (pemilik menang), prosedur
     klaim + pengecualian jelas, tertaut footer/katalog/detail. */
  sec('Ketentuan utama',warrantyTextFor(db));
  const _t=themeOf(db,null);const _niche=_t&&_t.demo?_t.niche:'';
  sec('Yang ditanggung',_niche==='kuliner'
   ?'Pesanan yang salah, kurang, atau rusak saat diterima — diganti pesanan yang benar atau uang kembali sesuai syarat dan hasil pemeriksaan, bukan pilihan bebas. Laporkan maks 1×24 jam sesudah diterima dengan foto pesanan dan bukti pembayaran.'
   :_niche==='bengkel'
   ?'Pekerjaan servis yang sama dalam 7 hari kalender bila keluhan yang sama muncul lagi, dan sparepart yang salah kirim atau rusak dari kami diganti maks 7 hari kalender sejak diterima, sesuai syarat dan hasil pemeriksaan. Laporkan dengan nota dan foto sparepart/kondisinya (batas dihitung sejak hari diterima, termasuk hari libur).'
   :_niche==='barbershop'
   ?'Hasil potong yang kurang rapi diperbaiki gratis maks 3 hari kalender sesudah potong (dihitung sejak hari potong, termasuk hari libur — bukan hari kerja), dan produk yang salah kirim atau segelnya rusak diganti maks 7 hari kalender sejak diterima, sesuai syarat dan hasil pemeriksaan. Laporkan via WhatsApp dengan foto produk dan bukti pembayaran.'
   :'Sesuai ketentuan utama di atas. Bila ada yang tidak sesuai dengan pesanan atau hasil layanan, hubungi kami dulu lewat WhatsApp sebelum batas waktu pada ketentuan utama lewat — kami periksa dan selesaikan sesuai ketentuan tersebut.');
  sec('Cara klaim','1) Chat WhatsApp kami dari nomor yang dipakai memesan. 2) Sebutkan nama pemesan, tanggal pesanan/booking, dan item atau layanan yang bermasalah. 3) Kirim foto yang jelas (produk/pesanan/hasil layanan) dan bukti pembayaran atau nota bila ada. 4) Admin mengonfirmasi hasil pemeriksaan dan penyelesaian sesuai syarat: perbaikan, penggantian, atau pengembalian dana. Simpan produk dan kemasannya sampai klaim selesai diperiksa.');
  /* fix74 estimasi proses klaim garansi hari kerja: pengunjung
     tahu kapan klaim diperiksa, diputuskan, dan diselesaikan —
     bukan hanya batas waktu mengajukan klaim. */
  sec('Estimasi waktu proses klaim','Pemeriksaan awal paling lambat 2 hari kerja sejak foto dan bukti pesanan kami terima lengkap. Keputusan klaim (disetujui atau tidak, beserta alasannya) paling lambat 5 hari kerja sejak bukti lengkap. Bila disetujui: perbaikan dijadwalkan atau penggantian dikirim paling lambat 3 hari kerja sesudah persetujuan, dan pengembalian dana paling lambat 3 hari kerja sesudah disetujui. Hari kerja adalah Senin–Sabtu di luar hari libur. Bila prosesnya lebih lama dari estimasi ini, admin mengabari Anda lewat WhatsApp sebelum estimasi lewat, beserta alasannya dan perkiraan barunya.');
  sec('Penggantian dan pengembalian dana','Penyelesaian mengikuti syarat dan hasil pemeriksaan, bukan pilihan bebas pembeli. Penggantian dikirim/dijadwalkan sesudah klaim disetujui. Pengembalian dana dilakukan ke metode pembayaran asal atau transfer ke rekening/e-wallet atas nama pemesan, paling lambat 3 hari kerja sesudah disetujui, sebesar harga item yang bermasalah (ongkir awal dikembalikan bila kesalahan ada pada kami).');
  /* fix76 ongkir pengembalian salah kirim/rusak ditanggung penjual
     jelas dua arah: kirim balik ke kami DAN kirim penggantian. */
  sec('Ongkir pengembalian','Bila kesalahan ada pada kami (salah kirim, rusak/cacat dari kami, atau hasil layanan tidak sesuai ketentuan), ongkir pengembalian (retur) ditanggung penjual dua arah: biaya kirim balik produk ke kami dan biaya kirim penggantiannya kami tanggung — kami jemput/atur pengirimannya atau mengganti ongkir yang sudah Anda bayar sesuai bukti ongkirnya, jadi Anda tidak keluar biaya kirim. Bila pengembalian karena berubah pikiran dan disetujui admin, ongkir retur dan pengiriman ulang ditanggung pembeli, termasuk risiko pengiriman baliknya.');
  /* fix86 alamat retur ditegaskan di /garansi: satu sumber
     returnAddressText (retur khusus pemilik > alamat bisnis >
     demo berkode pos); kosong = konfirmasi admin dulu. */
  sec('Alamat retur',returnAddressText(db)
   ?('Kirim balik produk retur ke alamat retur kami: '+returnAddressText(db)+'. Kirim balik hanya sesudah klaim Anda disetujui admin lewat WhatsApp — jangan mengirim paket retur sebelum disetujui agar tidak salah alamat atau tertolak. Tuliskan nama pemesan, nomor WhatsApp yang dipakai memesan, dan tanggal pesanan pada paket retur, simpan bukti/resi kirim baliknya, dan kirimkan fotonya ke admin; ongkir retur yang menjadi tanggungan penjual kami ganti sesuai bukti ongkir tersebut.')
   :'Alamat retur dikonfirmasi admin lewat WhatsApp sebelum Anda mengirim balik. Jangan mengirim paket retur dulu sebelum klaim disetujui dan alamat retur disebutkan admin, agar paket tidak salah alamat atau tertolak. Sesudah disetujui, tuliskan nama pemesan, nomor WhatsApp yang dipakai memesan, dan tanggal pesanan pada paket retur, lalu simpan bukti/resi kirim baliknya.');
  sec('Yang tidak ditanggung','Kerusakan karena pemakaian, jatuh, terkena air/panas di luar petunjuk pakai, diubah atau diperbaiki sendiri/pihak lain, segel dibuka untuk produk yang harus tersegel (selain rusak dari kami), klaim lewat batas waktu ketentuan utama, dan klaim tanpa bukti pesanan sama sekali. Ketentuan ini tidak mengurangi hak Anda menurut peraturan perundang-undangan yang berlaku.');
  sec('Perubahan ketentuan','Bila ketentuan ini berubah, tanggal “Terakhir diperbarui” di atas kami ubah. Pesanan yang sudah dibayar memakai ketentuan yang berlaku saat pesanan dibayar.');
  const _waG=String(st.wa||'').replace(/[^0-9]/g,'');
  if(_waG.length>=9&&_waG.length<=15){const pp=doc.createElement('p');pp.setAttribute('style','margin:18px 0 0');
   const a=doc.createElement('a');a.className='cms-garansi-wa';
   a.href='https://wa.me/'+_waG+'?text='+encodeURIComponent('Halo '+site+', saya mau klaim garansi/pengembalian.');
   a.target='_blank';a.rel='noopener noreferrer';a.textContent='Klaim garansi via WhatsApp';
   a.setAttribute('style','display:inline-block;padding:12px 20px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;box-sizing:border-box');
   pp.appendChild(a);card.appendChild(pp)}
  main.appendChild(card);return main}
 if(_aks){
  /* fix75 aksesibilitas standar WCAG + keterbatasan diketahui:
     target standar disebut jujur (WCAG 2.2 AA, belum sertifikasi/
     audit eksternal) dan keterbatasan nyata didaftar, bukan
     klaim generik tanpa batas. */
  sec('Standar yang kami tuju','Situs ini kami bangun dan periksa mengikuti WCAG 2.2 tingkat AA (Web Content Accessibility Guidelines dari W3C) sebagai target: teks dapat dibaca dan diperbesar, semua fungsi dapat dijangkau keyboard, label dan teks alternatif tersedia, kontras teks jelas, dan gerakan dapat dikurangi. Kami menyebutnya target karena pemeriksaan kami bertahap dan belum berupa sertifikasi atau audit eksternal; bila ada bagian yang belum memenuhi, beri tahu kami lewat jalur di bawah dan kami perbaiki.');
  sec('Yang sudah kami siapkan','Tautan lewati ke konten utama, urutan judul yang runtut, label pada formulir dan tombol, teks alternatif pada foto, fokus keyboard yang terlihat, target sentuh yang cukup besar, kontras teks yang jelas, dan animasi yang menghormati pengaturan kurangi gerakan (prefers-reduced-motion) di perangkat Anda.');
  sec('Teks dan tampilan','Ukuran teks dapat diperbesar lewat pengaturan browser tanpa isi terpotong. Informasi penting tidak disampaikan hanya lewat warna; status stok, harga, dan tombol selalu disertai teks.');
  sec('Keterbatasan yang kami ketahui','Beberapa keterbatasan masih kami ketahui dan perbaiki bertahap: foto lama atau foto kiriman pelanggan mungkin belum punya teks alternatif selengkap foto utama; strip layanan bergerak berhenti saat disentuh atau difokuskan, tetapi bagi sebagian pembaca layar urutan tautannya masih panjang; tautan ke layanan pihak ketiga (WhatsApp dan media sosial) mengikuti aksesibilitas layanan mereka; dan emoji hias pada sebagian label mungkin dibacakan berbeda-beda oleh pembaca layar. Bila ada yang terhalang, kebutuhan Anda tetap kami bantu lewat WhatsApp atau formulir Hubungi Kami.');
  sec('Bila menemukan hambatan','Bila ada bagian situs yang sulit Anda gunakan, beri tahu kami lewat WhatsApp atau formulir Hubungi Kami. Sebutkan halaman dan hambatannya; laporan kami konfirmasi penerimaannya paling lambat 2 hari kerja (Senin–Sabtu di luar hari libur), kami bantu selesaikan kebutuhan Anda lewat jalur lain, dan halamannya kami perbaiki.');
  const _waA=String(st.wa||'').replace(/[^0-9]/g,'');
  if(_waA.length>=9&&_waA.length<=15){const pp=doc.createElement('p');pp.setAttribute('style','margin:18px 0 0');
   const a=doc.createElement('a');a.className='cms-privacy-wa';
   a.href='https://wa.me/'+_waA+'?text='+encodeURIComponent('Halo '+site+', saya menemukan hambatan aksesibilitas di situs.');
   a.target='_blank';a.rel='noopener noreferrer';a.textContent='Laporkan hambatan via WhatsApp';
   a.setAttribute('style','display:inline-block;padding:12px 20px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;box-sizing:border-box');
   pp.appendChild(a);card.appendChild(pp)}
  main.appendChild(card);return main}
 sec('Data yang kami terima','Nama, nomor WhatsApp/email, isi pesan atau komentar, dan rincian pesanan yang Anda isi sendiri di formulir, keranjang, atau chat WhatsApp. Jangan kirim kata sandi, PIN, atau kode OTP lewat formulir maupun chat.');
 sec('Cara data dipakai','Untuk membalas pertanyaan, mengonfirmasi pesanan/booking, mengatur pengiriman atau jadwal, dan memperbaiki layanan. Komentar artikel dimoderasi sebelum tampil bila pengaturan moderasi aktif.');
 /* fix180 privasi publik tanpa nama kunci internal: pengunjung
    cukup tahu jenis data, tujuan, dan lama simpannya; nama kunci
    penyimpanan teknis tidak ditampilkan. Cookie Google Analytics
    hanya bila pemilik mengaktifkan plugin Analitik GA4. */
 {const h=doc.createElement('h2');h.textContent='Cookie dan penyimpanan di perangkat Anda';
  h.setAttribute('style','font-size:19px;color:#0b1e3f;margin:22px 0 8px');card.appendChild(h);
  const pp=doc.createElement('p');pp.setAttribute('style','margin:0;line-height:1.8');
  pp.textContent='Situs ini tidak memasang cookie pelacak atau cookie iklan. Agar keranjang dan tampilan tidak hilang saat halaman dimuat ulang, situs memakai penyimpanan lokal browser di perangkat Anda sendiri, daftarnya:';card.appendChild(pp);
  const ul=doc.createElement('ul');ul.className='cms-privacy-cookies';
  ul.setAttribute('style','margin:8px 0 0;padding-left:20px;line-height:1.8');
  [['Keranjang belanja','isi keranjang Anda; tersimpan di perangkat Anda sampai Anda menghapusnya lewat pengaturan browser atau mengosongkan keranjang'],
   ['Pilihan cara menerima pesanan','pilihan ambil di tempat / kirim area utama / kirim luar area utama; sampai Anda menghapusnya lewat pengaturan browser'],
   ['Nama pengunjung formulir','nama yang Anda isi sendiri agar tidak mengetik ulang; sampai Anda menghapusnya lewat pengaturan browser'],
   ['Petunjuk tema dan cache template','nama situs, alamat topbar, dan salinan tampilan agar halaman tampil cepat dan tidak berubah-ubah; diperbarui otomatis dan bisa dihapus lewat pengaturan browser'],
   ['Sesi masuk admin','hanya untuk admin yang login; hilang saat tab browser ditutup atau admin keluar (logout)'],
   ['Cookie Google Analytics','hanya terpasang bila pemilik situs mengaktifkan plugin Analitik GA4; dipakai Google untuk statistik kunjungan dan masa simpannya mengikuti kebijakan Google']
  ].forEach(([k,v])=>{const li=doc.createElement('li');
   const b=doc.createElement('b');b.textContent=k+': ';li.appendChild(b);
   li.appendChild(doc.createTextNode(v+'.'));ul.appendChild(li)});
  card.appendChild(ul);
  const pp2=doc.createElement('p');pp2.setAttribute('style','margin:10px 0 0;line-height:1.8');
  pp2.textContent='Semua penyimpanan di atas berada di perangkat Anda sendiri, bukan cookie pihak ketiga untuk iklan. Anda bisa menghapusnya kapan saja lewat pengaturan browser (hapus data situs/cookie); sesudah dihapus keranjang dan pilihan tampilan kembali kosong.';card.appendChild(pp2)}
 /* fix80 privasi masa simpan spesifik per jenis data: tiap jenis
    data punya jangka angka sendiri, bukan "sepanjang diperlukan". */
 {const h=doc.createElement('h2');h.textContent='Lama data disimpan (retensi)';
  h.setAttribute('style','font-size:19px;color:#0b1e3f;margin:22px 0 8px');card.appendChild(h);
  const ul=doc.createElement('ul');ul.className='cms-privacy-retention';
  ul.setAttribute('style','margin:0;padding-left:20px;line-height:1.8');
  [['Nama, kontak, dan isi pesan formulir/WhatsApp','paling lama 12 bulan sejak kontak terakhir dengan Anda'],
   ['Komentar artikel','paling lama 12 bulan sejak komentar dikirim; komentar yang ditolak moderasi dihapus paling lama 3 bulan'],
   ['Rincian pesanan/booking dan bukti pembayaran','paling lama 24 bulan (2 tahun) sejak pesanan selesai, untuk catatan transaksi, pajak, dan garansi'],
   ['Klaim garansi/pengembalian beserta fotonya','paling lama 24 bulan (2 tahun) sejak klaim selesai'],
   ['Catatan keamanan dan audit admin','paling lama 12 bulan, lalu dihapus'],
   ['Keranjang dan pilihan tampilan di browser perangkat Anda','tersimpan di perangkat Anda sendiri sampai Anda menghapusnya lewat pengaturan browser']
  ].forEach(([k,v])=>{const li=doc.createElement('li');
   const b=doc.createElement('b');b.textContent=k+': ';li.appendChild(b);
   li.appendChild(doc.createTextNode(v+'.'));ul.appendChild(li)});
  card.appendChild(ul);
  const pp=doc.createElement('p');pp.setAttribute('style','margin:10px 0 0');
  pp.textContent='Sesudah jangka itu data dihapus atau dianonimkan. Anda dapat meminta penghapusan lebih cepat kapan saja lewat hak Anda di bawah; bila sebagian data masih wajib disimpan untuk catatan transaksi/garansi, alasannya kami jelaskan saat membalas permintaan Anda.';
  card.appendChild(pp)}
 sec('Hak Anda','Anda berhak meminta salinan data Anda, memperbaiki data yang keliru, meminta penghapusan data, dan menarik persetujuan pemakaian data kapan saja. Kirim permintaan lewat WhatsApp, email, atau formulir Hubungi Kami di situs ini; kami periksa dulu kepemilikan kontaknya agar data tidak jatuh ke orang lain.');
 /* fix74 SLA permintaan data privasi: batas waktu tanggapan dan
    penyelesaian permintaan salinan/koreksi/penghapusan jelas angka
    hari kerja, bukan "secepatnya" tanpa kepastian. */
 sec('Waktu tanggapan permintaan data','Permintaan salinan, koreksi, penghapusan data, atau penarikan persetujuan kami konfirmasi penerimaannya paling lambat 2 hari kerja. Permintaan selesai kami proses paling lambat 14 hari kerja sejak kepemilikan kontak Anda terverifikasi. Bila permintaan rumit dan butuh lebih lama, kami kabari sebelum batas 14 hari kerja lewat, beserta alasannya dan perkiraan tanggal selesainya. Hari kerja adalah Senin–Sabtu di luar hari libur. Penghapusan data yang masih wajib kami simpan untuk catatan transaksi/garansi (lihat Lama data disimpan) kami jelaskan alasannya saat membalas permintaan Anda.');
 sec('Perubahan kebijakan','Bila kebijakan ini berubah, tanggal \u201cTerakhir diperbarui\u201d di atas kami ubah dan perubahan penting kami sampaikan lewat situs ini atau WhatsApp. Pemakaian layanan sesudah perubahan berarti Anda menerima kebijakan terbaru.');
 sec('Pihak ketiga','Tautan WhatsApp dan media sosial membuka layanan pihak ketiga dengan kebijakan privasinya sendiri. Pembayaran/ongkir yang dikonfirmasi lewat WhatsApp mengikuti kesepakatan Anda dengan admin.');
 const wa=String(st.wa||'').replace(/[^0-9]/g,'');
 /* fix63 kontak pengelola data jelas: email bisnis publik pemilik
    menang, demo mengisi saat tema demo; email login admin TIDAK
    pernah ditampilkan ke publik. */
 const _demoP=demoBizFor(db);
 const email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(st.bizEmail||'').trim())
  ?String(st.bizEmail).trim():(_demoP?_demoP[2]:'');
 const _addrP=bizAddressText(db);
 {const h=doc.createElement('h2');h.textContent='Kontak pengelola data';
  h.setAttribute('style','font-size:19px;color:#0b1e3f;margin:22px 0 8px');card.appendChild(h);
  const ul=doc.createElement('ul');ul.className='cms-privacy-contact';
  ul.setAttribute('style','margin:0;padding-left:20px;line-height:1.8');
  const li=(label,node)=>{const l=doc.createElement('li');
   const b=doc.createElement('b');b.textContent=label+': ';l.appendChild(b);
   if(typeof node==='string')l.appendChild(doc.createTextNode(node));else l.appendChild(node);
   ul.appendChild(l)};
  li('Pengelola data',site);
  if(email){const a=doc.createElement('a');a.className='cms-privacy-email';
   a.href='mailto:'+email;a.textContent=email;
   a.setAttribute('style','color:#7a5c00;font-weight:800');li('Email',a)}
  if(wa.length>=9&&wa.length<=15){const a=doc.createElement('a');a.className='cms-privacy-wa-link';
   a.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+site+', saya mau bertanya soal privasi data saya.');
   a.target='_blank';a.rel='noopener noreferrer';a.textContent='WhatsApp '+wa;
   a.setAttribute('style','color:#7a5c00;font-weight:800');li('WhatsApp',a)}
  if(_addrP)li('Alamat',_addrP);
  if(!email&&!(wa.length>=9))li('Kontak','formulir Hubungi Kami di situs ini');
  card.appendChild(ul)}
 sec('Hubungi kami','Minta perubahan atau penghapusan data Anda lewat '+(wa.length>=9?'WhatsApp kami':'formulir Hubungi Kami di situs ini')+(email?' atau email '+email:'')+'. Kami bantu periksa data yang terkait dengan kontak Anda.');
 if(wa.length>=9&&wa.length<=15){const pp=doc.createElement('p');pp.setAttribute('style','margin:18px 0 0');
  const a=doc.createElement('a');a.className='cms-privacy-wa';
  a.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+site+', saya mau bertanya soal privasi data saya.');
  a.target='_blank';a.rel='noopener noreferrer';a.textContent='Tanya privasi via WhatsApp';
  a.setAttribute('style','display:inline-block;padding:12px 20px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;box-sizing:border-box');
  pp.appendChild(a);card.appendChild(pp)}
 main.appendChild(card);return main}
function applyPrivacyToDoc(doc,db){
 const site=brandName();const _aks=!!window.__cmsAksesibilitas||/\/aksesibilitas\/?$/.test(location.pathname);
 const _gar=!!window.__cmsGaransi||/\/garansi\/?$/.test(location.pathname);
 const _ong=!!window.__cmsOngkir||/\/ongkir\/?$/.test(location.pathname);
 const url=location.origin+(_ong?'/ongkir':_gar?'/garansi':_aks?'/aksesibilitas':'/privasi');
 const _pt=_ong?'Ongkir & Pengiriman':_gar?'Garansi & Pengembalian':_aks?'Pernyataan Aksesibilitas':'Kebijakan Privasi';
 const ti=doc.querySelector('title');if(ti)ti.textContent=_pt+' — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content',_ong?('Ongkir dan pengiriman '+site+' — tarif area dan luar area, estimasi tiba, dan syarat gratis ongkir.'): _gar?('Syarat garansi dan pengembalian '+site+' — yang ditanggung, cara klaim via WhatsApp, batas waktu, dan pengembalian dana.'):_aks?('Pernyataan aksesibilitas '+site+' — target WCAG 2.2 AA, keyboard, pembaca layar, teks besar, keterbatasan yang diketahui, dan cara melaporkan hambatan.'):('Kebijakan privasi '+site+' — data formulir, pesanan, komentar, dan cara menghubungi kami.'));
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url);
 {const _pu=itemUpdatedNorm({updatedAt:((db||{}).settings||{}).privacyUpdatedAt})||'2026-12-20';
  const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='privacy-schema';
  ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'WebPage',
   name:_pt+' — '+site,url:url,datePublished:'2026-12-19',dateModified:_pu}).replace(/</g,'\\u003c');
  doc.head.appendChild(ld)}
 const main=buildPrivacyMain(doc,db||{});
 /* fix76 teks aksesibilitas lama WCAG 2.1 dimigrasi 2.2 AA +
    keterbatasan: blok lama tersimpan di template/data pemilik
    (WCAG 2.1, janji balasan "secepatnya", tanpa keterbatasan)
    tidak boleh tampil lagi di samping pernyataan baru. */
 if(_aks){[...doc.body.children].forEach(el=>{const tag=el.tagName.toLowerCase();
   if(tag==='header'||tag==='footer'||tag==='nav'||el===main)return;
   const t=el.textContent||'';
   if(/WCAG\s*2\.1/i.test(t)||(/aksesibilitas/i.test(t)&&/secepatnya/i.test(t)))el.remove()});
  const _w=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);let _n;
  while((_n=_w.nextNode())){if(/WCAG\s*2\.1/i.test(_n.nodeValue))
   _n.nodeValue=_n.nodeValue.replace(/WCAG\s*2\.1(\s*tingkat)?(\s*AA)?/gi,'WCAG 2.2 tingkat AA')}}
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove()});
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main)}
function injectFaqControls(){
 /* fix102 status FAQ satu sumber hitung ulang: tampil + terbuka
    selalu sinkron sesudah deep-link, klik pertanyaan, Buka/Tutup
    semua, dan filter. Sorotan emas hanya untuk tujuan deep-link,
    dibersihkan saat Buka/Tutup semua atau filter berubah. */
 const clearFaqOutline=()=>document.querySelectorAll('.cms-faq-item')
  .forEach(x=>{x.style.outline='';x.style.outlineOffset=''});
 /* fix111 Laporan 19: hash deep-link wajib sinkron keadaan nyata.
    Target tampil -> tetap terbuka; target tersembunyi filter atau
    tertutup Tutup semua -> hash dibersihkan jujur, tidak menunjuk
    kartu yang tidak terlihat/tertutup. */
 const showFaqNotice=(msg)=>{const n=document.getElementById('cmsFaqNotice');
  if(!n)return;const t=n.querySelector('.cms-faq-notice-text');
  if(t)t.textContent=msg;else n.textContent=msg;
  n.style.display=msg?'flex':'none';
  const cb=n.querySelector('.cms-faq-notice-close');
  if(cb&&!cb.dataset.cmsBound){cb.dataset.cmsBound='1';
   cb.addEventListener('click',()=>showFaqNotice(''))}};
 const syncFaqHash=(keepOpen)=>{
  let h='';try{h=decodeURIComponent((location.hash||'').replace('#',''))}catch(e){h=(location.hash||'').replace('#','')}
  if(!h||!window.__cmsFaq)return;
  const card=document.getElementById(h)||document.querySelector('.cms-faq-item[data-slug="'+CSS.escape(h)+'"]');
  if(!card||!card.classList.contains('cms-faq-item'))return;
  const det=card.querySelector('details');
  if(card.style.display!=='none'&&keepOpen!==false){if(det)det.open=true;return}
  if(card.style.display!=='none'&&det&&det.open)return;
  try{const u=new URL(location.href);u.hash='';history.replaceState(null,'',u)}catch(e){}
  showFaqNotice('Tautan pertanyaan dilepas karena pertanyaan tujuan sedang tersembunyi oleh filter atau tertutup.');};
 /* fix103 tombol Buka/Tutup nonaktif jujur saat tidak berfungsi:
    Buka mati bila semua tampil sudah terbuka / 0 hasil, Tutup
    mati bila tidak ada yang terbuka. Berlaku /faq + beranda. */
 const syncFaqButtons=()=>{
  const setBtn=(scope,shownN,openN)=>{
   document.querySelectorAll('.cms-faq-toggle-all[data-faq-scope="'+scope+'"]').forEach(b=>{
    const dis=b.dataset.faqAction==='open'?(!shownN||openN>=shownN):!openN;
    b.disabled=dis;b.setAttribute('aria-disabled',dis?'true':'false');
    /* fix106 tombol nonaktif berpenjelasan, bukan mati diam-diam */
    b.title=!dis?'':(!shownN?'Nonaktif: tidak ada pertanyaan yang tampil — ubah kata kunci/kategori atau tekan Reset'
     :(b.dataset.faqAction==='open'?'Nonaktif: semua pertanyaan yang tampil sudah terbuka':'Nonaktif: tidak ada pertanyaan yang terbuka'));
    b.style.opacity=dis?'0.45':'1';b.style.cursor=dis?'not-allowed':'pointer'});
   const note=document.querySelector('.cms-faq-toggle-note');
   if(note&&scope==='page'){const show=!shownN;
    note.style.display=show?'block':'none';
    note.textContent=show?'Buka semua / Tutup semua nonaktif karena tidak ada pertanyaan yang tampil. Ubah kata kunci atau kategori, atau tekan Reset untuk menampilkan semua.':''}};
  const all=[...document.querySelectorAll('.cms-faq-item')];
  const shown=all.filter(c=>c.style.display!=='none');
  setBtn('page',shown.length,shown.filter(c=>{const d=c.querySelector('details');return d&&d.open}).length);
  const hd=[...document.querySelectorAll('#faq details')];
  setBtn('home',hd.length,hd.filter(d=>d.open).length);
  /* fix116 Reset keadaan awal sudah default: nonaktif redup
     tanpa oval, bukan oranye aktif; aktif lagi begitu cari,
     kategori, hash, atau keadaan terbuka berubah dari awal. */
  const _q=document.getElementById('cmsFaqQ'),_sel=document.getElementById('cmsFaqCat');
  const _notice=document.getElementById('cmsFaqNotice');
  const _isDefault=!!all.length&&shown.length===all.length&&!(_q&&_q.value.trim())&&!(_sel&&_sel.value)&&!location.hash
   &&all.every((c,i)=>{const d=c.querySelector('details');return d&&d.open===(i===0)})
   &&(!_notice||_notice.style.display==='none'||!_notice.textContent.trim());
  document.querySelectorAll('.cms-faq-reset-bar').forEach(b=>{
   b.disabled=_isDefault;b.setAttribute('aria-disabled',_isDefault?'true':'false');
   b.title=_isDefault?'Nonaktif: FAQ sudah dalam keadaan awal':'';
   b.style.opacity=_isDefault?'0.9':'1';b.style.cursor=_isDefault?'not-allowed':'pointer';
   /* fix117 Reset nonaktif tetap terbaca jelas (slate tua,
      kontras >=4.5) tanpa oval; beda dari Reset aktif emas. */
   b.style.color=_isDefault?'#46586e':'#9a6200';b.style.background='transparent';
   b.style.border='0';b.style.outline='none';b.style.boxShadow='none'});
  /* fix116 href tautan langsung mempertahankan q/kategori
     aktif agar tautan yang disalin membuka konteks yang sama. */
  const _params=new URLSearchParams();
  if(_q&&_q.value.trim())_params.set('q',_q.value.trim().slice(0,100));
  if(_sel&&_sel.value)_params.set('kategori',_sel.value);
  const _qs=_params.toString();
  document.querySelectorAll('.cms-faq-item a.cms-faq-deep').forEach(a=>{
   const card=a.closest('.cms-faq-item');if(card)a.href=CMS_BASE+'faq'+(_qs?'?'+_qs:'')+'#'+card.id})};
 const syncFaqCount=()=>{
  const count=document.getElementById('cmsFaqCount');
  if(count){const all=[...document.querySelectorAll('.cms-faq-item')];
   const shown=all.filter(c=>c.style.display!=='none');
   const openShown=shown.filter(c=>{const d=c.querySelector('details');return d&&d.open}).length;
   count.textContent=shown.length+'/'+all.length+' \u00b7 '+openShown+' terbuka';
   count.setAttribute('aria-label',shown.length+' dari '+all.length+' pertanyaan tampil, '+openShown+' terbuka');
   count.title='Angka di kategori = jumlah pertanyaan pada kategori itu'}
  const hst=document.getElementById('cmsHomeFaqCount');
  if(hst){const hd=[...document.querySelectorAll('#faq details')];
   hst.textContent=hd.length+' pertanyaan tampil \u00b7 '+hd.filter(d=>d.open).length+' terbuka'}
  syncFaqButtons()};
 /* fix101 tombol Buka/Tutup semua: halaman /faq hanya pertanyaan
    yang tampil (filter), beranda kelima pertanyaan section. */
 document.querySelectorAll('.cms-faq-toggle-all:not([data-cms-bound])').forEach(btn=>{
  btn.dataset.cmsBound='1';
  btn.addEventListener('click',()=>{
   showFaqNotice(''); /* fix113 banner basi dibersihkan aksi pengguna */
   const open=btn.dataset.faqAction==='open';
   if(btn.dataset.faqScope==='home'){
    document.querySelectorAll('#faq details').forEach(d=>{d.open=open});
    syncFaqCount();
   }else{
    clearFaqOutline();
    document.querySelectorAll('.cms-faq-item').forEach(card=>{
     if(card.style.display==='none')return;
     const d=card.querySelector('details');if(d)d.open=open});
    syncFaqHash(open);syncFaqCount();
   }})});
 document.querySelectorAll('#faq summary').forEach(sum=>{
  if(sum.dataset.cmsFaqSync)return;sum.dataset.cmsFaqSync='1';
  sum.addEventListener('click',()=>setTimeout(syncFaqCount,0))});
 syncFaqCount();
 const q=document.getElementById('cmsFaqQ'),sel=document.getElementById('cmsFaqCat');
 if(!q||q.dataset.cmsBound)return;q.dataset.cmsBound='1';
 try{const p=new URLSearchParams(location.search);
  if(p.get('q'))q.value=p.get('q').slice(0,100);
  if(p.get('kategori')&&sel)sel.value=p.get('kategori');
}catch(e){}
 /* fix105 Laporan 12: mengosongkan cari/filter manual kembali
    ke default (tepat pertanyaan pertama terbuka), sama seperti
    tombol Reset — sebelumnya keadaan terbuka lama tertinggal. */
 let _prevNeedle=q.value.trim().toLowerCase(),_prevCat=sel?sel.value:'';
 /* fix115 hitungan kategori satu sumber dengan status: target
    hash yang dipaksa tampil di luar hasil q/kategori ikut
    dihitung di Semua kategori + kategori target, agar status
    dan angka kategori tidak beda. */
 const syncFaqCategoryCounts=(extra)=>{
  if(!sel)return;
  const needle=q.value.trim().toLowerCase();
  const all=[...document.querySelectorAll('.cms-faq-item')];
  [...sel.options].forEach(o=>{
   let n=all.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(!o.value||c.dataset.cat===o.value)).length;
   if(extra&&extra.style.display!=='none'){
    const counted=(!needle||extra.dataset.search.includes(needle))
     &&(!o.value||extra.dataset.cat===o.value);
    if(!counted&&(!o.value||extra.dataset.cat===o.value))n++}
   o.textContent=(o.value||'Semua kategori')+' \u00b7 '+(n?n+' hasil':(o.value?'tidak ada':'0 hasil'));
   o.disabled=n===0&&!o.selected&&!!o.value;o.dataset.count=n})};
 const faqDefaultOpen=(keepHash)=>{
  document.querySelectorAll('.cms-faq-item').forEach((card,i)=>{
   const d=card.querySelector('details');if(d)d.open=i===0});
  clearFaqOutline();
  /* fix110 deep-link: reset filter di dalam openFaqTarget tidak
     boleh menghapus hash tujuan yang baru diklik. */
  if(!keepHash)try{const u=new URL(location.href);u.hash='';history.replaceState(null,'',u)}catch(e){}};
 const apply=(syncUrl,keepHash)=>{
  clearFaqOutline();
  const needle=q.value.trim().toLowerCase();let cat=sel?sel.value:'';
  /* fix106 kosongkan cari manual: kategori ikut kosong kembali
     Semua kategori + default, tidak tertinggal menyaring. */
  if(_prevNeedle&&!needle&&cat){if(sel)sel.value='';cat=''}
  const _wasFiltered=!!(_prevNeedle||_prevCat);
  _prevNeedle=needle;_prevCat=cat;
  let shown=0;
  document.querySelectorAll('.cms-faq-item').forEach(item=>{
   const ok=(!needle||item.dataset.search.includes(needle))&&(!cat||item.dataset.cat===cat);
   item.style.display=ok?'':'none';if(ok)shown++});
  syncFaqCategoryCounts(null);
  syncFaqCount();
  const _hint=document.getElementById('cmsFaqFilterHint');
  if(_hint){_hint.style.display=needle?'block':'none';
   _hint.textContent=needle
    ?'Angka kategori mengikuti kata kunci \u201c'+q.value.trim().slice(0,24)+'\u201d.'
    :'Angka di kategori = jumlah pertanyaan pada kategori itu.'}
  const empty=document.getElementById('cmsFaqEmpty');
  if(empty){empty.style.display=shown?'none':'block';
   /* fix104 0 hasil menyebut kata kunci/kategori yang dicari,
      bukan pesan generik (teks via textContent, aman XSS). */
   const _et=document.getElementById('cmsFaqEmptyText');
   if(_et&&!shown){const _kw=q.value.trim();
    _et.textContent='Tidak ada pertanyaan yang cocok'
     +(_kw?' dengan kata kunci \u201c'+_kw.slice(0,100)+'\u201d':'')
     +(cat?' pada kategori '+cat:'')
     +'. Coba kata atau kategori lain, atau tampilkan semua pertanyaan.'}}
  if(syncUrl){try{const u=new URL(location.href);
   if(q.value.trim())u.searchParams.set('q',q.value.trim().slice(0,100));else u.searchParams.delete('q');
   if(sel&&sel.value)u.searchParams.set('kategori',sel.value);else u.searchParams.delete('kategori');
   history.replaceState(null,'',u)}catch(e){}}
  if(_wasFiltered&&!needle&&!cat){faqDefaultOpen(keepHash)}
  if(!keepHash&&syncUrl)syncFaqHash(true); /* muat awal: openFaqTarget yang memutuskan */
  syncFaqCount();
 };
 /* fix104+fix105 reset kembali ke keadaan default awal:
    cari/filter kosong, tepat pertanyaan pertama terbuka, hash
    deep-link dibersihkan, status sinkron. Tombolnya selalu ada
    di bar sticky (.cms-faq-reset-bar) + di kotak 0 hasil. */
 const _doReset=(ev)=>{if(ev){ev.preventDefault();ev.stopPropagation()}
  /* fix118 Reset DI TEMPAT: tanpa muat ulang, tanpa lompat ke
     atas/pertanyaan pertama; posisi gulir pengguna dipertahankan
     (dijepit browser hanya bila isi menyusut melewati posisi). */
  const _y=scrollY;showFaqNotice('');q.value='';if(sel)sel.value='';apply(true);
  faqDefaultOpen();syncFaqCount();
  const _stay=()=>{if(Math.abs(scrollY-_y)>2)scrollTo({top:_y,behavior:'instant'})};
  _stay();requestAnimationFrame(_stay);setTimeout(_stay,60);
  try{const _st=document.getElementById('cmsFaqCount');if(_st)setTimeout(()=>_st.focus({preventScroll:true}),0)}catch(e){}};
 /* fix108 toolbar sticky geser naik pergi saat akhir daftar
    mendekat, agar tidak menimpa pertanyaan terakhir / hasil
    cari sedikit; kembali saat digulir naik lagi. */
 const _faqBar=document.querySelector('.cms-faq-stickybar');
 const _faqZone=document.querySelector('.cms-faq-zone');
 if(_faqBar&&_faqZone&&!_faqBar.dataset.cmsSlideBound){_faqBar.dataset.cmsSlideBound='1';
  let _faqTick=false,_faqLastY=scrollY,_faqIdle=0;
  const _faqApply=(_hide,_compact)=>{
   const _hd=document.querySelector('header.site,header');
   const _hb=_hd?_hd.getBoundingClientRect().bottom:64;
   _faqBar.classList.toggle('cms-faq-compact',!!_compact&&!_hide);
   _faqBar.dataset.cmsHidden=_hide?'1':'0';
   /* fix118 panel minggir hilang UTUH di atas tepi layar
      (visibility hidden), tidak sisa terpotong di bawah header. */
   _faqBar.style.transform=_hide?'translateY(calc(-100% - '+Math.round(_hb+24)+'px))':'';
   _faqBar.style.visibility=_hide?'hidden':'visible';
   _faqBar.style.pointerEvents=_hide?'none':''};
  const _faqSlide=()=>{_faqTick=false;
   const _hd=document.querySelector('header.site,header');
   const _hb=_hd?_hd.getBoundingClientRect().bottom:64;
   const _zb=_faqZone.getBoundingClientRect().bottom;
   /* fix114 kartu filter sticky tidak berhenti memotong item:
      gulir turun = bar minggir naik, gulir naik/ke atas = tampil
      lagi; pendaratan hash/Reset menahannya tetap tampil.
      fix119 berhenti gulir di bawah / gulir naik = panel
      RINGKAS (status+Buka/Tutup/Reset) muncul lagi di bawah
      header, Reset bisa diklik tanpa kembali ke atas; panel
      penuh hanya di atas / saat cari-kategori difokuskan /
      pendaratan hash. Zona FAQ sudah lewat = panel hilang. */
   const _dy=scrollY-_faqLastY;_faqLastY=scrollY;
   const _ae=document.activeElement;
   const _keepFull=Date.now()<(window.__cmsFaqKeepBarUntil||0)
    ||(_faqBar.contains(_ae)&&(_ae.tagName==='INPUT'||_ae.tagName==='SELECT'));
   clearTimeout(_faqIdle);
   if(_zb<_hb+40){_faqApply(true,false)}
   else if(scrollY<240||_keepFull){_faqApply(false,false)}
   else if(_dy<-6){_faqApply(false,true)}
   else if(_dy>10&&scrollY>420){_faqApply(true,false)}
   /* berhenti gulir: panel ringkas muncul lagi (atau sesudah
      masa tahan pendaratan hash selesai, panel penuh ringkas) */
   _faqIdle=setTimeout(()=>{
    const _hd2=document.querySelector('header.site,header');
    const _hb2=_hd2?_hd2.getBoundingClientRect().bottom:64;
    const _zb2=_faqZone.getBoundingClientRect().bottom;
    const _ae2=document.activeElement;
    if(_zb2<_hb2+40)_faqApply(true,false);
    else if(scrollY>=240&&Date.now()>=(window.__cmsFaqKeepBarUntil||0)){
     /* fokus cari/kategori dilepas agar panel ringkas tidak
        menyembunyikan kolom yang sedang difokuskan */
     if(_faqBar.contains(_ae2)&&(_ae2.tagName==='INPUT'||_ae2.tagName==='SELECT'))_ae2.blur();
     _faqApply(false,true)}},700)};
  addEventListener('scroll',()=>{if(!_faqTick){_faqTick=true;requestAnimationFrame(_faqSlide)}},{passive:true});
  _faqSlide()}
 document.querySelectorAll('#cmsFaqReset,.cms-faq-reset-bar').forEach(_rb=>{
  if(_rb.dataset.cmsBound)return;_rb.dataset.cmsBound='1';
  _rb.addEventListener('click',_doReset)});
 /* fix112 Reset publik sempat navigasi penuh beda lokal (node
    hasil render ulang / JS lama tercache): delegasi capture di
    document memastikan klik Reset selalu di tempat, dan
    cms-front.js diberi versi ?v=112 agar publik tidak memakai
    JS lama. Handler terbaru disimpan window.__cmsFaqReset. */
 window.__cmsFaqReset=_doReset;
 if(!window.__cmsFaqResetBound){window.__cmsFaqResetBound=1;
  document.addEventListener('click',ev=>{
   const b=ev.target&&ev.target.closest?ev.target.closest('#cmsFaqReset,.cms-faq-reset-bar'):null;
   if(b&&window.__cmsFaq&&window.__cmsFaqReset){ev.preventDefault();ev.stopPropagation();window.__cmsFaqReset(ev)}},true)}
 q.addEventListener('input',()=>{showFaqNotice('');apply(true)});
 if(sel)sel.addEventListener('change',()=>{showFaqNotice('');apply(true)});
 apply(false);
 /* fix100 deep-link pertanyaan FAQ: /faq#<id-atau-slug> membuka
    tepat pertanyaan itu dan menampilkannya walau cari/filter
    sedang menghalangi; klik pertanyaan/tautan langsung menyinkronkan
    hash agar tautannya bisa disalin/dibagikan. */
 const faqTarget=()=>{
  let h='';try{h=decodeURIComponent((location.hash||'').replace('#',''))}catch(e){h=(location.hash||'').replace('#','')}
  if(!h)return null;
  return document.getElementById(h)||document.querySelector('.cms-faq-item[data-slug="'+CSS.escape(h)+'"]')};
 const openFaqTarget=(land,preserveOpen)=>{
  const card=faqTarget();
  if(!card||!card.classList.contains('cms-faq-item')){
   /* fix112 hash tidak valid: jangan diam 0 terbuka — beri
      tahu, bersihkan hash, kembali default pertanyaan pertama. */
   if(location.hash){try{const u=new URL(location.href);u.hash='';history.replaceState(null,'',u)}catch(e){}
    /* fix113 hash invalid TIDAK menghapus konteks: kata kunci/
       kategori pengguna dipertahankan dan filter diterapkan ulang
       agar UI konsisten (sebelumnya semua kartu dipaksa tampil
       padahal q masih aktif + kotak 0 hasil ikut tampil). */
    const _filtered=!!(q.value||(sel&&sel.value));
    apply(false);
    const _shown=[...document.querySelectorAll('.cms-faq-item')].filter(x=>x.style.display!=='none');
    if(_shown.length&&!_shown.some(x=>x.querySelector('details')&&x.querySelector('details').open)){
     document.querySelectorAll('.cms-faq-item').forEach(x=>{const d=x.querySelector('details');if(d)d.open=x===_shown[0]})}
    if(!_shown.length)document.querySelectorAll('.cms-faq-item').forEach(x=>{const d=x.querySelector('details');if(d)d.open=false});
    showFaqNotice(_filtered
     ?'Tautan pertanyaan tidak ditemukan. Pencarian dan kategori Anda tetap dipertahankan.'
     :'Tautan pertanyaan tidak ditemukan. Menampilkan semua pertanyaan, pertanyaan pertama dibuka.');
    syncFaqCount()}
   return false}
  /* fix114 hash+q konteks TIDAK hilang: kata kunci/kategori
     pengguna dipertahankan di kolom + URL; pertanyaan tujuan
     tetap ditampilkan terbuka walau di luar hasil filter. */
  if(q.value||(sel&&sel.value)){
   showFaqNotice(card.style.display==='none'
    ?'Pencarian dan kategori Anda tetap dipertahankan. Pertanyaan tujuan tautan langsung ditampilkan terbuka.'
    :'Pencarian dan kategori Anda tetap dipertahankan.')}
  try{const u=new URL(location.href);u.hash=card.id;history.replaceState(null,'',u)}catch(e){}
  /* fix117 klik tautan langsung tidak menutup pertanyaan lain
     yang sedang terbuka (konteks Buka semua utuh); muat awal
     deep-link tetap tepat target yang terbuka. */
  document.querySelectorAll('.cms-faq-item').forEach(x=>{
   const d=x.querySelector('details');
   if(d)d.open=preserveOpen?(d.open||x===card):x===card;
   x.style.outline=x===card?'3px solid #f2b705':'';x.style.outlineOffset=x===card?'2px':''});
  card.style.display='';
  /* fix115 target hash tampil: hitungan kategori + kotak
     0 hasil sinkron dengan status yang menampilkan target. */
  syncFaqCategoryCounts(card);
  const _empty=document.getElementById('cmsFaqEmpty');
  if(_empty)_empty.style.display='none';
  syncFaqCount();
  if(land&&window.__cmsLandHash){window.__cmsFaqKeepBarUntil=Date.now()+1600;requestAnimationFrame(()=>window.__cmsLandHash(card,false));
   setTimeout(()=>{const _sum=card.querySelector('summary'),_bar=document.querySelector('.cms-faq-stickybar'),_hd=document.querySelector('header.site,header');
    if(_sum&&_bar&&_hd){const _gap=_sum.getBoundingClientRect().top-_bar.getBoundingClientRect().bottom;
     if(_gap<8||_gap>40||_bar.getBoundingClientRect().top<_hd.getBoundingClientRect().bottom-1)window.__cmsLandHash(card,false)}},550)}
  return true};
 document.querySelectorAll('.cms-faq-item').forEach(card=>{
  const det=card.querySelector('details');
  const sum=card.querySelector('summary');
  if(sum)sum.addEventListener('click',()=>{showFaqNotice('');setTimeout(()=>{
   try{const u=new URL(location.href);
    u.hash=det&&det.open?card.id:'';
    history.replaceState(null,'',u)}catch(e){}
   clearFaqOutline();syncFaqCount()},0)});
  const deep=card.querySelector('a.cms-faq-deep');
  /* fix116 klik tautan langsung di tempat: tanpa navigasi
     halaman/skeleton sesaat, q/kategori tetap di URL+href. */
  if(deep)deep.addEventListener('click',ev=>{ev.preventDefault();showFaqNotice('');
   try{const u=new URL(location.href);u.hash=card.id;history.replaceState(null,'',u)}catch(e){}
   openFaqTarget(true,true);syncFaqCount()})});
 if(!window.__cmsFaqHashBound){window.__cmsFaqHashBound=1;
  addEventListener('hashchange',()=>{if(window.__cmsFaq)openFaqTarget(true)})}
 openFaqTarget(false);
}

/* ===== Testimoni publik /testimoni: ulasan pelanggan dari menu
   Testimoni admin. Kartu bintang + rata-rata rating, cari + saring
   kategori, schema Review. Item Sembunyi tidak tampil. Rata-rata
   hanya ditampilkan visual (tanpa AggregateRating schema agar tidak
   jadi self-serving review di mata Google). ===== */
/* Demo: [nama, keterangan, isi, layanan, tanggal] — meta kartu
   lengkap tanggal/layanan/avatar sama beranda & halaman. */
const DEMO_TESTIMONIALS={
 salon:[["Rina Amelia", "Pelanggan dari Magelang", "Rambutku jadi lembut dan potongannya pas banget. Tempatnya tenang, terapisnya sabar.", "Potong, Hair Spa & Blow", "2026-12-10", 5], ["Dewi Lestari", "Pelanggan dari Secang", "Facialnya lembut, kulit terasa bersih dan segar. Harga dijelaskan dulu, tidak ada tambahan mendadak.", "Facial Glow + Manicure", "2026-12-05", 5], ["Sari Wulandari", "Pelanggan dari Mungkid", "Makeup pengantin tahan seharian dan tetap terlihat natural di foto. Sangat direkomendasikan.", "Makeup & Sanggul Pengantin", "2026-11-28", 5], ["Maya Putri", "Pelanggan dari Mertoyudan", "Paket Cantik Lengkap enak banget, tiga jam terasa seperti me time. Booking Sabtu perlu lebih awal.", "Cantik Lengkap", "2026-11-20", 4], ["Nadia Rahma", "Pelanggan dari Magelang", "Hair mask argannya membuat rambut keringku lebih lembut sesudah dua kali pakai.", "Hair Mask Argan", "2026-11-12", 5], ["Fitri Handayani", "Pelanggan dari Muntilan", "Manicure rapi dan tidak sakit. Warna kukunya awet, tempatnya bersih.", "Facial Glow + Manicure", "2026-11-03", 4]],
 barbershop:[['Raka Aditama','Pelanggan dari Magelang','Fade-nya paling rapi yang pernah saya coba di Magelang. Barbernya paham bentuk wajah, garis leher bersih.','Potong Fade','2026-12-10',5],
  ['Bimo Prasetyo','Pelanggan dari Secang','Hot towel shave-nya juara, berasa treatment beneran. Booking jam 19.00 selalu pas, tidak menunggu lama.','Hot Towel Shave','2026-12-05',5],
  ['Galih Ramadhan','Pelanggan dari Mertoyudan','Pompadour untuk lamaran hasilnya elegan banget. Difoto juga rapi. Recommended!','Potong Pompadour','2026-11-28',5],
  ['Dimas Saputra','Pelanggan dari Magelang','Undercut-nya awet dua minggu masih kelihatan rapi. Tempatnya bersih, cuma parkir motor agak sempit pas ramai.','Potong Undercut','2026-11-20',4],
  ['Fajar Nugroho','Pelanggan dari Muntilan','Matte pomade-nya hold kuat tapi tetap gampang dibilas. Sudah beli jar kedua di sini.','Matte Pomade','2026-11-12',5],
  ['Rizky Pratama','Pelanggan dari Magelang','Buzz cut cepat dan rapi, harga jelas di awal. Antrean Sabtu sore lumayan, lebih enak booking dulu.','Potong Buzz Cut','2026-11-03',4]],
 kuliner:[['Rina Amelia','Pelanggan dari Magelang','Ayam gepreknya pedasnya pas, nasinya hangat. Rasanya seperti masakan rumah.','Nasi Ayam Geprek','2026-12-10',5],
  ['Budi Hartono','Pelanggan dari Secang','Harga bersahabat, porsinya kenyang. Pesan lewat WhatsApp juga cepat dibalas.','Paket Rumahan','2026-12-05',5],
  ['Sari Wulandari','Pelanggan dari Mertoyudan','Rendangnya empuk dan bumbunya kuat. Cocok untuk makan siang keluarga.','Nasi Rendang Sapi','2026-11-28',5],
  ['Agus Salim','Pelanggan dari Magelang','Mie ayamnya gurih, baksonya kenyal. Kuahnya agak asin buat saya, tapi tetap balik lagi.','Mie Ayam Bakso','2026-11-20',4],
  ['Dewi Lestari','Pelanggan dari Muntilan','Paket keluarga cukup buat berlima, lauknya berganti-ganti jadi tidak bosan.','Paket Keluarga','2026-11-12',5],
  ['Hendra Wijaya','Pelanggan dari Magelang','Sate ayam bumbu kacangnya kental, dibakar pas tidak gosong. Es jeruknya segar.','Sate Ayam Madura','2026-11-03',4]],
 bengkel:[['Andi Kurniawan','Pelanggan dari Magelang','Servis oli cepat, tarikan mobil enteng lagi. Recommended!','Servis Oli & Filter','2026-12-10',5],
  ['Joko Susilo','Pelanggan dari Temanggung','Harga jelas di awal, tidak ada biaya siluman. Mekaniknya ramah dan teliti.','Tune-Up Mesin','2026-12-05',5],
  ['Rina Puspita','Pelanggan dari Secang','Mobil matic saya mogok di jalan, dibantu sampai bisa jalan lagi. Terima kasih banyak!','Servis Berkala','2026-11-28',5],
  ['Bambang Sutrisno','Pelanggan dari Magelang','Rem pakem lagi setelah ganti kampas. Pengerjaan agak lama pas akhir pekan, tapi hasilnya beres.','Ban, Rem & Kaki-Kaki','2026-11-20',4],
  ['Sri Wahyuni','Pelanggan dari Mertoyudan','Aki diganti dan kelistrikan dicek semua, dijelaskan satu-satu sebelum dikerjakan.','Kelistrikan & Aki','2026-11-12',5],
  ['Eko Prasetyo','Pelanggan dari Muntilan','Paket lengkap termasuk cuci mobil, mobil pulang bersih dan enteng.','Paket Lengkap','2026-11-03',4]]};
/* Tanggal testimoni data lama dinormalisasi ke ISO satu sumber agar
   beranda/daftar/detail selalu sama: field date/tanggal/createdAt/
   created_at/created/time/timestamp, format ISO, DD/MM/YYYY,
   DD-MM-YYYY, "10 Desember 2026", epoch detik/milidetik. */
function testiDateNorm(x){
 if(!x||typeof x!=='object')return'';
 let v='';
 for(const k of ['date','tanggal','createdAt','created_at','created','time','timestamp','ts']){
  if(x[k]!==undefined&&x[k]!==null&&String(x[k]).trim()!==''){v=x[k];break}}
 if(v==='')return'';
 const ok=(y,m,d)=>{y=+y;m=+m;d=+d;
  if(!(y>=1990&&y<=2100&&m>=1&&m<=12&&d>=1&&d<=31))return'';
  const dt=new Date(Date.UTC(y,m-1,d));
  if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)return'';
  return y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0')};
 if(typeof v==='number'||/^\d{10,13}$/.test(String(v).trim())){
  let n=+v;if(n<1e12)n*=1000;const dt=new Date(n);
  if(!isNaN(dt))return ok(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate());
  return''}
 const t=String(v).trim();
 let m=/^(\d{4})-(\d{2})-(\d{2})/.exec(t);if(m)return ok(m[1],m[2],m[3]);
 m=/^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/.exec(t);if(m)return ok(m[1],m[2],m[3]);
 m=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(t);if(m)return ok(m[3],m[2],m[1]);
 const MON={januari:1,februari:2,maret:3,april:4,mei:5,juni:6,juli:7,agustus:8,
  september:9,oktober:10,november:11,desember:12,jan:1,feb:2,mar:3,apr:4,jun:6,
  jul:7,agu:8,agt:8,sep:9,sept:9,okt:10,nov:11,des:12};
 m=/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(t);
 if(m&&MON[m[2].toLowerCase()])return ok(m[3],MON[m[2].toLowerCase()],m[1]);
 return''}
function testiItems(db){
 /* Testimoni demo di beranda template tampil juga di /testimoni:
    bila pemilik belum mengisi menu Testimoni dan tema demo aktif,
    pakai testimoni demo niche yang sama persis dengan beranda. */
 let _src=(db&&db.testimonials)||[];
 if(!_src.some(x=>x&&x.status!=='Sembunyi'&&String(x.name||x.nama||'').trim())){
  const _t=themeOf(db||{},null);
  if(_t&&_t.demo&&DEMO_TESTIMONIALS[_t.niche])
   _src=DEMO_TESTIMONIALS[_t.niche].map((r,i)=>({id:'demo-testi-'+_t.niche+'-'+(i+1),
    name:r[0],role:r[1],cat:r[3]||'Testimoni Pelanggan',rating:r[5]||5,text:r[2],date:r[4]||'',status:'Tampil',pin:i===0?1:0,updatedAt:'2026-12-'+String(19-(i%5)).padStart(2,'0')}));}
 const items=_src.filter(x=>x&&typeof x==='object'&&!Array.isArray(x)
  &&x.status!=='Sembunyi'&&String(x.name||x.nama||'').trim()&&String(x.text||x.isi||x.testimoni||'').trim())
  .map(x=>{const r=Math.round(Number(x.rating??x.bintang));
   const d=testiDateNorm(x);
   return{id:String(x.id||''),name:String(x.name||x.nama).trim().slice(0,80),
   role:String(x.role||x.kota||x.asal||'').trim().slice(0,100),
   cat:String(x.cat||x.layanan||x.kategori||'').trim().slice(0,80),
   rating:Number.isFinite(r)?Math.min(5,Math.max(1,r)):5,
   text:String(x.text||x.isi||x.testimoni).trim().slice(0,2000),date:d,
   imgId:/^[a-z0-9][a-z0-9-]{3,63}$/.test(String(x.imgId||''))?String(x.imgId):'',
   pin:x.pin===1||x.pin===true||x.pin==='1'?1:0}});
 const seen=new Set();
 items.forEach(x=>{let id=/^[a-z0-9][a-z0-9-]{3,63}$/.test(x.id)?x.id:'';
  if(!id||seen.has(id)){const base=('testi-'+x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50)).slice(0,63);
   id=base;let n=2;while(seen.has(id))id=(base.slice(0,58)+'-'+n++).slice(0,63)}
  x.id=id;seen.add(id)});
 const seenSlug=new Set();
 items.forEach(x=>{let slug=(x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'produk');
  if(seenSlug.has(slug))slug=slug+'-'+x.id.slice(-6);seenSlug.add(slug);x.slug=slug});
 return items.sort((a,b)=>b.pin-a.pin)}
const testiStarsFront=r=>'★★★★★'.slice(0,r)+'☆☆☆☆☆'.slice(0,5-r);
const testiInitials=n=>String(n||'P').trim().split(/\s+/).slice(0,2).map(w=>w.charAt(0).toUpperCase()).join('')||'P';
function testiDateLabel(db,date){
 if(!date)return'';
 try{return new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',
  timeZone:['Asia/Jakarta','Asia/Makassar','Asia/Jayapura'].includes(((db||{}).settings||{}).tz)?db.settings.tz:'Asia/Jakarta'})
  .format(new Date(date+'T00:00:00Z'))}catch(e){return date}}
/* fix64 tanggal update katalog/detail/galeri: field update menang,
   lalu tanggal/created lama; demo lama tanpa field memakai tanggal
   demo katalog/galeri agar tidak kosong. */
function itemUpdatedNorm(x){
 if(!x||typeof x!=='object')return'';
 for(const k of ['updatedAt','updated_at','modifiedAt','modified_at','lastModified','dateModified','tanggalUpdate','diperbaruiPada','updated']){
  if(x[k]!==undefined&&x[k]!==null&&String(x[k]).trim()!==''){
   const d=testiDateNorm({date:x[k]});if(d)return d}}
 const d=testiDateNorm(x);if(d)return d;
 if(x.demoSeed&&DEMO_CATALOG[x.demoSeed]){
  const i=DEMO_CATALOG[x.demoSeed].findIndex(r=>r[0]===String(x.name||'').trim());
  if(i>=0)return'2026-12-'+String(19-(i%5)).padStart(2,'0')}
 for(const k in DEMO_GALLERY){
  const i=DEMO_GALLERY[k].findIndex(r=>r[0]===String(x.title||'').trim());
  if(i>=0)return'2026-12-'+String(19-(i%5)).padStart(2,'0')}
 return''}
function updatedLine(doc,db,iso,cls){
 if(!iso)return null;
 const p=doc.createElement('p');p.className=cls||'cms-updated-line';
 p.setAttribute('style','color:#4d5f7d;line-height:1.55;margin:8px 0 0;font-size:13px;font-weight:700');
 p.appendChild(doc.createTextNode('Diperbarui '));
 const t=doc.createElement('time');t.className='cms-updated-date';t.dateTime=iso;
 t.textContent=testiDateLabel(db,iso);p.appendChild(t);return p}
function maxUpdated(items){return items.map(x=>x.updated||'').filter(Boolean).sort().pop()||''}
function buildTestiMain(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 let wa=String(st.wa||'').replace(/[^0-9]/g,'');if(wa.length<9||wa.length>15)wa='';
 const items=testiItems(db);
 const avg=items.length?items.reduce((s,x)=>s+x.rating,0)/items.length:0;
 const main=doc.createElement('main');main.className='cms-testi-main';
 main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' › '));const _bcCur=doc.createElement('span');_bcCur.textContent='Testimoni';_bcCur.className='cms-breadcrumb-current';_bcCur.setAttribute('aria-current','page');_bcCur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcCur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent='Testimoni Pelanggan';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Kata pelanggan tentang '+site+' — penilaian pelanggan apa adanya dari yang sudah mencoba.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 20px');main.appendChild(sub);
 {const sum=doc.createElement('div');sum.className='cms-testi-summary'+(items.length?'':' cms-testi-summary-empty');
  sum.setAttribute('style','display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin:0 0 22px;padding:20px 24px;border:1px solid #f0dfba;border-radius:22px;background:#fff8dd;box-sizing:border-box');
  const big=doc.createElement('div');big.className='cms-testi-avg';big.id='cmsTestiAvg';
  big.textContent=items.length?penilaianFmt(avg):'—';
  big.setAttribute('style','font-size:44px;font-weight:900;color:var(--cms-panel-accent,#0b1e3f);line-height:1');sum.appendChild(big);
  const tx=doc.createElement('div');
  const stEl=doc.createElement('div');stEl.className='cms-testi-stars';stEl.id='cmsTestiSummaryStars';
  stEl.textContent=items.length?testiStarsFront(Math.round(avg)):'☆☆☆☆☆';
  stEl.setAttribute('aria-label',items.length?'Penilaian pelanggan rata-rata '+penilaianFmt(avg):'Penilaian pelanggan: belum ada testimoni');
  stEl.setAttribute('style','color:#8a5a00;font-size:22px;letter-spacing:2px');tx.appendChild(stEl);
  const cp=doc.createElement('p');cp.id='cmsTestiSummaryCount';cp.dataset.total=items.length;
  cp.textContent=items.length?'Penilaian pelanggan dari '+items.length+' testimoni pelanggan':'Penilaian pelanggan: belum ada testimoni pelanggan.';
  cp.setAttribute('style','color:#4d5f7d;margin:2px 0 0');tx.appendChild(cp);
  sum.appendChild(tx);main.appendChild(sum)}
 const tools=doc.createElement('div');tools.className='cms-testi-tools';
 tools.setAttribute('style','display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px');
 const q=doc.createElement('input');q.id='cmsTestiQ';q.type='search';
 q.placeholder='Cari nama / isi testimoni…';q.setAttribute('aria-label','Cari testimoni');
 q.setAttribute('style','flex:1 1 200px;min-width:min(200px,100%);box-sizing:border-box;padding:13px 16px;font-size:16px;min-height:48px;border:0;border-radius:14px;font:inherit;background:#eef3f8;color:#16233c');
 tools.appendChild(labeledField(doc,'Cari testimoni',q));
 const cats=[...new Set(items.map(x=>x.cat).filter(Boolean))];
 const sel=doc.createElement('select');sel.id='cmsTestiCat';sel.setAttribute('aria-label','Kategori testimoni');
 sel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['','Semua kategori · '+items.length+' hasil'],...cats.map(c=>[c,c+' · '+items.filter(x=>x.cat===c).length+' hasil'])].forEach(([v,l])=>{
  const o=doc.createElement('option');o.value=v;o.textContent=l;sel.appendChild(o)});
 tools.appendChild(labeledField(doc,'Kategori',sel,'flex:1 1 260px;min-width:min(260px,100%)'));main.appendChild(tools);
 const _fh=doc.createElement('p');_fh.id='cmsTestiFilterHint';
 _fh.setAttribute('style','color:#4d5f7d;font-size:13px;line-height:1.55;margin:0 0 8px');main.appendChild(_fh);
 const count=doc.createElement('p');count.id='cmsTestiCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
 count.setAttribute('style','color:#4d5f7d;font-size:14px;margin:0 0 16px');main.appendChild(count);
 const grid=doc.createElement('div');grid.id='cmsTestiGrid';
 grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:16px');
 items.forEach(x=>{
  const card=doc.createElement('article');
  card.className='cms-testi-item'+(x.pin?' cms-testi-item-pin':'');
  card.id=x.id;card.dataset.cat=x.cat;card.dataset.rating=x.rating;
  card.dataset.search=(x.name+' '+x.role+' '+x.cat+' '+x.text+' '+x.rating+' bintang'+(x.pin?' unggulan':'')).toLowerCase();
  card.setAttribute('style','display:flex;flex-direction:column;height:100%;padding:24px;border:2px solid '+(x.pin?'#f2b705':'#e3e8f2')+';border-radius:22px;background:#fff;box-shadow:none;box-sizing:border-box');
  const stars=doc.createElement('div');stars.className='cms-testi-stars';
  stars.textContent=testiStarsFront(x.rating);
  stars.setAttribute('aria-label','Penilaian pelanggan '+penilaianFmt(x.rating));
  stars.setAttribute('style','color:#8a5a00;font-size:19px;letter-spacing:2px;margin:0 0 10px');
  card.appendChild(stars);
  if(x.cat){const chip=doc.createElement('span');chip.className='cms-testi-chip';chip.textContent=x.cat;
   chip.setAttribute('style','display:inline-flex;align-items:center;align-self:flex-start;min-height:28px;padding:5px 11px;border-radius:12px;background:#eef3ff;color:#0b1e3f;font-size:12px;font-weight:900;box-sizing:border-box;margin:0 0 10px');
   card.appendChild(chip)}
  const body=doc.createElement('div');body.className='cms-testi-text';
  x.text.split(/\n{2,}/).forEach(par=>{
   const p=doc.createElement('p');
   p.setAttribute('style','color:#33415e;line-height:1.7;margin:0 0 10px');
   par.split('\n').forEach((line,li)=>{
    if(li)p.appendChild(doc.createElement('br'));
    p.appendChild(doc.createTextNode(line))});
   body.appendChild(p)});
  card.appendChild(body);
  const who=doc.createElement('div');who.className='cms-testi-who';
  who.setAttribute('style','display:flex;gap:12px;align-items:center;margin-top:auto;padding-top:14px');
  const photo=articleImage(db,x.imgId);
  if(photo){const im=doc.createElement('img');im.className='cms-testi-avatar cms-testi-photo';
   im.src=photo.src;im.alt=photo.alt||('Foto '+x.name);im.loading='lazy';im.decoding='async';
   im.setAttribute('style','flex:0 0 48px;width:48px;height:48px;border-radius:50%;object-fit:cover;display:block');
   who.appendChild(im)}
  else{const ini=doc.createElement('span');ini.className='cms-testi-avatar cms-testi-initial';
   ini.textContent=testiInitials(x.name);
   ini.setAttribute('aria-hidden','true');
   const _av={kuliner:['#ffd23f','#1c1c1c'],bengkel:['#ff8c3b','#201005'],
    barbershop:['#116149','#ffe9a8']}[((themeOf(db||{},null)||{}).niche)]||['var(--cms-tone-bg,#0c2450)','#ffd23f'];
   ini.setAttribute('style','flex:0 0 48px;width:48px;height:48px;border-radius:50%;background:'+_av[0]+';color:'+_av[1]+';display:grid;place-items:center;font-weight:900;font-size:19px');
   who.appendChild(ini)}
  const tx=doc.createElement('div');
  const nameRow=doc.createElement('div');nameRow.className='cms-testi-name-row';
  nameRow.setAttribute('style','display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px');
  const nm=doc.createElement('b');nm.textContent=x.name;
  nm.setAttribute('style','color:#0b1e3f');nameRow.appendChild(nm);
  if(x.pin){const pb=doc.createElement('span');pb.className='cms-pin-badge';pb.textContent='Unggulan';
   pb.setAttribute('style','display:inline-block;padding:3px 10px;border-radius:12px;background:#fff3c4;color:#7a5c00;font-size:11.5px;font-weight:900');
   nameRow.appendChild(doc.createTextNode(' '));nameRow.appendChild(pb)}
  tx.appendChild(nameRow);
  if(x.role||x.date){const mp=doc.createElement('p');mp.className='cms-testi-meta';
   if(x.role){const _rs3=doc.createElement('span');_rs3.className='cms-meta-role';_rs3.textContent=x.role;mp.appendChild(_rs3)}
   if(x.date){if(mp.childNodes.length){const _sp3=doc.createElement('span');_sp3.className='cms-meta-sep';_sp3.textContent=' · ';mp.appendChild(_sp3)}
    const _tm3=doc.createElement('time');_tm3.className='cms-meta-date cms-testi-date';_tm3.dateTime=x.date;
    _tm3.textContent=testiDateLabel(db,x.date);mp.appendChild(_tm3)}
   mp.setAttribute('style','color:#4d5f7d;font-size:13px;margin:2px 0 0');
   tx.appendChild(mp)}
  who.appendChild(tx);card.appendChild(who);
  const _dl=doc.createElement('a');_dl.className='cms-testi-detail-link';
  _dl.href=CMS_BASE+'testimoni/'+x.slug;
  _dl.textContent='Baca testimoni '+x.name+' →';
  _dl.setAttribute('aria-label','Baca testimoni lengkap '+x.name);
  _dl.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;margin-top:14px;font-weight:900;color:#7a5c00;text-decoration:underline;text-underline-offset:3px');
  card.appendChild(_dl);
  grid.appendChild(card)});
 main.appendChild(grid);
 const empty=doc.createElement('div');empty.id='cmsTestiEmpty';
 const _etp=doc.createElement('p');_etp.id='cmsTestiEmptyText';
 _etp.textContent=items.length?'Tidak ada testimoni — coba kata atau kategori lain, atau pilih Semua kategori untuk melihat semuanya.'
  :'Testimoni masih kosong. Penilaian pelanggan akan tampil di sini.';
 _etp.setAttribute('style','margin:0 0 14px;line-height:1.65');empty.appendChild(_etp);
 if(items.length){const _rb=doc.createElement('button');_rb.type='button';
  _rb.id='cmsTestiReset';_rb.className='cms-filter-reset';_rb.textContent='↺ Tampilkan semua';
  empty.appendChild(_rb)}
 empty.setAttribute('style','display:'+(items.length?'none':'block')+';color:#4d5f7d;background:#fff;border:1.5px dashed #b9c7de;border-radius:22px;padding:28px;text-align:center;box-sizing:border-box');
 main.appendChild(empty);
 /* Form testimoni sapaan seragam Anda: Nama Anda, Kota Anda,
    Penilaian Anda, Testimoni Anda — terkirim sebagai pesan WhatsApp. */
 if(wa){const form=doc.createElement('section');form.className='cms-testi-form';
  form.setAttribute('aria-label','Kirim testimoni Anda');
  form.setAttribute('style','margin-top:30px;background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:26px;box-shadow:none;box-sizing:border-box;color:#16233c');
  const fh=doc.createElement('h2');fh.textContent='Kirim Testimoni Anda';
  fh.setAttribute('style','margin:0 0 6px;font-size:22px;color:#0b1e3f');form.appendChild(fh);
  const fp=doc.createElement('p');fp.textContent='Sudah jadi pelanggan kami? Isi formulir ini, testimoni Anda terkirim lewat WhatsApp untuk kami tampilkan.';
  fp.setAttribute('style','margin:0 0 8px;color:#4d5f7d;line-height:1.65');form.appendChild(fp);
  const mkField=(label,id,type,ph)=>{
   const lab=doc.createElement('label');lab.htmlFor=id;lab.textContent=label;
   lab.setAttribute('style','display:block;font-weight:800;margin:14px 0 6px');
   form.appendChild(lab);
   const i=doc.createElement(type==='textarea'?'textarea':type==='select'?'select':'input');
   i.id=id;if(ph)i.placeholder=ph;if(type==='textarea')i.rows=3;
   i.setAttribute('style','width:100%;box-sizing:border-box;padding:13px 16px;border:1px solid #cfd9ea;border-radius:14px;font:inherit;background:#fff;color:#16233c');
   form.appendChild(i);return i};
  mkField('Nama Anda (wajib)','cmsTestiName','text','Nama Anda — mis. Budi Santoso');
  mkField('Kota Anda (opsional)','cmsTestiCity','text','mis. Magelang');
  const rating=mkField('Penilaian Anda (wajib)','cmsTestiRating','select','');
  [5,4,3,2,1].forEach(n=>{const o=doc.createElement('option');o.value=String(n);
   o.textContent=n+' bintang';rating.appendChild(o)});
  mkField('Testimoni Anda (wajib)','cmsTestiText','textarea','mis. Pelayanannya ramah dan hasilnya rapi…');
  const send=doc.createElement('button');send.type='button';send.className='cms-testi-send';
  send.dataset.testiSend=wa;send.dataset.testiSite=site;
  send.textContent='Kirim Testimoni via WhatsApp';
  send.setAttribute('style','margin-top:18px;padding:14px 22px;border:0;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font:inherit;font-weight:900;cursor:pointer;box-sizing:border-box');
  form.appendChild(send);
  const hint=doc.createElement('p');hint.id='cmsTestiHint';hint.setAttribute('role','status');
  hint.setAttribute('style','margin:12px 0 0;color:#4d5f7d;line-height:1.6');
  form.appendChild(hint);main.appendChild(form)}
 return main;
}
/* Detail testimoni per orang /testimoni/<slug>: isi lengkap satu
   pelanggan, rating, layanan, asal, tanggal, testimoni lain. */
function buildTestiDetailMain(doc,db,slug){
 const site=brandName();
 const items=testiItems(db);
 const x=items.find(y=>y.slug===slug);
 const main=doc.createElement('main');main.className='cms-testi-detail-main';
 main.setAttribute('style','max-width:860px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 [['Beranda',CMS_BASE],['Testimoni',CMS_BASE+'testimoni']].forEach(([label,href])=>{
  const a=doc.createElement('a');a.href=href;a.textContent=label;
  a.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');
  bc.appendChild(a);bc.appendChild(doc.createTextNode(' › '))});
 const cur=doc.createElement('span');cur.textContent=x?x.name:'Testimoni';
 cur.className='cms-breadcrumb-current';cur.setAttribute('aria-current','page');
 cur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(cur);
 main.appendChild(bc);
 if(!x){const h=doc.createElement('h1');h.textContent='Testimoni tidak ditemukan';
  h.setAttribute('style','font-size:clamp(28px,5vw,42px);margin:12px 0;color:#0b1e3f');main.appendChild(h);
  const p=doc.createElement('p');p.textContent='Testimoni ini sudah tidak tampil. Lihat testimoni pelanggan lain di halaman Testimoni.';
  p.setAttribute('style','color:#4d5f7d;line-height:1.65');main.appendChild(p);return main}
 const h1=doc.createElement('h1');h1.textContent='Testimoni '+x.name;
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 18px;color:#0b1e3f');
 main.appendChild(h1);
 const card=doc.createElement('article');card.className='cms-testi-detail-card';
 card.setAttribute('style','padding:28px;border:2px solid '+(x.pin?'#f2b705':'#e3e8f2')+';border-radius:22px;background:#fff;box-shadow:none;box-sizing:border-box');
 const stars=doc.createElement('div');stars.className='cms-testi-stars';
 stars.textContent=testiStarsFront(x.rating);
 stars.setAttribute('aria-label','Penilaian pelanggan '+penilaianFmt(x.rating));
 stars.setAttribute('style','color:#8a5a00;font-size:24px;letter-spacing:2px;margin:0 0 12px');
 card.appendChild(stars);
 if(x.cat){const chip=doc.createElement('span');chip.className='cms-testi-chip';chip.textContent=x.cat;
  chip.setAttribute('style','display:inline-flex;align-items:center;min-height:28px;padding:5px 11px;border-radius:12px;background:#eef3ff;color:#0b1e3f;font-size:12px;font-weight:900;box-sizing:border-box;margin:0 0 14px');
  card.appendChild(chip)}
 const body=doc.createElement('div');body.className='cms-testi-detail-text';
 x.text.split(/\n{2,}/).forEach(par=>{const p=doc.createElement('p');
  p.setAttribute('style','color:#24365c;font-size:18px;line-height:1.75;margin:0 0 12px');
  par.split('\n').forEach((line,li)=>{if(li)p.appendChild(doc.createElement('br'));
   p.appendChild(doc.createTextNode(line))});
  body.appendChild(p)});
 card.appendChild(body);
 const who=doc.createElement('div');who.className='cms-testi-who';
 who.setAttribute('style','display:flex;gap:14px;align-items:center;margin-top:18px;padding-top:16px;border-top:1px solid #e3e8f2');
 const photo=articleImage(db,x.imgId);
 if(photo){const im=doc.createElement('img');im.className='cms-testi-avatar cms-testi-photo';
  im.src=photo.src;im.alt=photo.alt||('Foto '+x.name);im.loading='eager';im.decoding='async';
  im.setAttribute('style','flex:0 0 56px;width:56px;height:56px;border-radius:50%;object-fit:cover;display:block');
  who.appendChild(im)}
 else{const ini=doc.createElement('span');ini.className='cms-testi-avatar cms-testi-initial';
  ini.textContent=testiInitials(x.name);ini.setAttribute('aria-hidden','true');
  const _av={kuliner:['#ffd23f','#1c1c1c'],bengkel:['#ff8c3b','#201005'],
   barbershop:['#116149','#ffe9a8']}[((themeOf(db||{},null)||{}).niche)]||['var(--cms-tone-bg,#0c2450)','#ffd23f'];
  ini.setAttribute('style','flex:0 0 56px;width:56px;height:56px;border-radius:50%;background:'+_av[0]+';color:'+_av[1]+';display:grid;place-items:center;font-weight:900;font-size:21px');
  who.appendChild(ini)}
 const tx=doc.createElement('div');
 const nm=doc.createElement('b');nm.textContent=x.name;nm.setAttribute('style','color:#0b1e3f;font-size:17px');
 tx.appendChild(nm);
 if(x.pin){const pb=doc.createElement('span');pb.className='cms-pin-badge';pb.textContent='Unggulan';
  pb.setAttribute('style','display:inline-block;margin-left:8px;padding:3px 10px;border-radius:12px;background:#fff3c4;color:#7a5c00;font-size:11.5px;font-weight:900');
  tx.appendChild(pb)}
 /* fix56 detail testimoni: kategori cukup chip di atas (tidak dobel
    di meta); tanggal Indonesia eksplisit <time datetime>. */
 const mp=doc.createElement('p');mp.className='cms-testi-meta';
 if(x.role)mp.appendChild(doc.createTextNode(x.role));
 const _td=testiDateLabel(db,x.date);
 if(_td){if(mp.childNodes.length)mp.appendChild(doc.createTextNode(' · '));
  const tm=doc.createElement('time');tm.className='cms-testi-date';tm.dateTime=x.date;
  tm.textContent=_td;mp.appendChild(tm)}
 if(mp.childNodes.length){mp.setAttribute('style','color:#4d5f7d;font-size:14px;margin:3px 0 0;line-height:1.55');tx.appendChild(mp)}
 who.appendChild(tx);card.appendChild(who);
 /* fix75 CTA booking dekat kutipan testimoni: tombol booking/
    pesan WhatsApp + katalog tepat di dalam kartu detail, di bawah
    kutipan dan nama pelanggan — bukan hanya tautan semua testimoni
    di kaki halaman. Pesan WA menyebut layanan testimoni bila ada. */
 {const _nicheT=(themeOf(db||{},null)||{}).niche||'';
  const _cta=doc.createElement('div');_cta.className='cms-testi-booking-cta';
  _cta.setAttribute('style','display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:20px;padding-top:18px;border-top:1px solid #e3e8f2;box-sizing:border-box');
  const _waT=String(((db||{}).settings||{}).wa||'').replace(/[^0-9]/g,'');
  const _verb=_nicheT==='kuliner'?'Pesan':_nicheT==='bengkel'?'Booking servis':'Booking';
  if(_waT.length>=9&&_waT.length<=15){const a=doc.createElement('a');a.className='cms-testi-booking-wa';
   a.href='https://wa.me/'+_waT+'?text='+encodeURIComponent('Halo '+site+', saya mau '+_verb.toLowerCase()+(x.cat?' '+x.cat:'')+'.');
   a.target='_blank';a.rel='noopener noreferrer';
   a.textContent=_verb+' via WhatsApp';
   a.setAttribute('aria-label',_verb+(x.cat?' '+x.cat:'')+' via WhatsApp');
   a.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:12px 22px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:900;text-decoration:none;box-sizing:border-box');
   _cta.appendChild(a)}
  const _kat=doc.createElement('a');_kat.className='cms-testi-booking-katalog';
  _kat.href=CMS_BASE+'katalog';_kat.textContent='Lihat katalog & harga →';
  _kat.setAttribute('style','display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:12px 20px;border-radius:999px;border:2px solid #0b1e3f;color:#0b1e3f;background:#ffffff;font-weight:900;text-decoration:none;box-sizing:border-box');
  _cta.appendChild(_kat);card.appendChild(_cta)}
 main.appendChild(card);
 const others=items.filter(y=>y.slug!==x.slug).slice(0,3);
 if(others.length){const h2=doc.createElement('h2');h2.textContent='Testimoni pelanggan lain';
  h2.setAttribute('style','font-size:24px;margin:34px 0 14px;color:#0b1e3f');main.appendChild(h2);
  const grid=doc.createElement('div');grid.className='cms-testi-others';
  grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:14px');
  others.forEach(y=>{const a=doc.createElement('a');a.className='cms-testi-other-link';
   a.href=CMS_BASE+'testimoni/'+y.slug;
   a.setAttribute('style','display:block;padding:18px;border:1px solid #e3e8f2;border-radius:18px;background:#fff;color:#24365c;text-decoration:none;box-sizing:border-box;line-height:1.6');
   const st2=doc.createElement('div');st2.textContent=testiStarsFront(y.rating);
   st2.setAttribute('aria-label','Penilaian pelanggan '+penilaianFmt(y.rating));
   st2.setAttribute('style','color:#8a5a00;letter-spacing:2px;margin-bottom:8px');a.appendChild(st2);
   const q=doc.createElement('p');q.textContent='“'+cmsExcerpt(y.text,140)+'”';
   q.setAttribute('style','margin:0 0 10px');a.appendChild(q);
   const b=doc.createElement('b');b.textContent=y.name+' →';b.setAttribute('style','color:#7a5c00');
   a.appendChild(b);
   const _yd=testiDateLabel(db,y.date);
   if(_yd){a.appendChild(doc.createTextNode(' · '));
    const yd=doc.createElement('time');yd.className='cms-testi-other-date cms-testi-date';
    yd.dateTime=y.date;yd.textContent=_yd;
    yd.setAttribute('style','color:#4d5f7d;font-size:13px');a.appendChild(yd)}
   grid.appendChild(a)});
  main.appendChild(grid)}
 const back=doc.createElement('p');back.setAttribute('style','margin:28px 0 0');
 const ba=doc.createElement('a');ba.href=CMS_BASE+'testimoni';ba.textContent='← Semua testimoni pelanggan';
 ba.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;font-weight:900;color:#7a5c00;text-decoration:underline;text-underline-offset:3px');
 back.appendChild(ba);main.appendChild(back);
 return main;
}
function applyTestiDetailToDoc(doc,db,slug){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const items=testiItems(db||{});
 const x=items.find(y=>y.slug===slug);
 const url=location.origin+'/testimoni/'+slug;
 const ti=doc.querySelector('title');
 if(ti)ti.textContent=x?('Testimoni '+x.name+' — '+site):('Testimoni tidak ditemukan — '+site);
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content',x?('Testimoni '+x.name+' ('+x.rating+' bintang'+(x.cat?', '+x.cat:'')+') di '+site+': '+x.text.slice(0,130))
  :'Testimoni pelanggan '+site+'.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url);
 if(x){const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='testimoni-detail-schema';
  ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'Review',url:url,
   author:{'@type':'Person',name:x.name},
   reviewRating:{'@type':'Rating',ratingValue:x.rating,bestRating:5,worstRating:1},
   reviewBody:x.text,
   itemReviewed:{'@type':'Organization',name:site,url:location.origin+'/'},
   ...(x.date?{datePublished:x.date}:{})}).replace(/</g,'\\u003c');
  doc.head.appendChild(ld)}
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const main=buildTestiDetailMain(doc,db||{},slug);
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');if(h&&h.length>1&&!document.getElementById(h.slice(1)))a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}
function applyTestiToDoc(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const items=testiItems(db||{});
 const url=location.origin+'/testimoni';
 const ti=doc.querySelector('title');if(ti)ti.textContent='Testimoni Pelanggan — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content','Testimoni dan penilaian pelanggan '+site+' — kata mereka yang sudah mencoba.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url);
 if(items.length){const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='testimoni-schema';
  ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'ItemList',
   name:'Testimoni Pelanggan — '+site,url:url,
   itemListElement:items.map((x,i)=>({'@type':'ListItem',position:i+1,
    item:Object.assign({'@type':'Review',
     author:{'@type':'Person',name:x.name},
     reviewRating:{'@type':'Rating',ratingValue:x.rating,bestRating:5,worstRating:1},
     reviewBody:x.text,
     itemReviewed:{'@type':'Organization',name:site,url:location.origin+'/'}},
     x.date?{datePublished:x.date}:{})}))}).replace(/</g,'\\u003c');
  doc.head.appendChild(ld)}
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const main=buildTestiMain(doc,db||{});
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');if(h&&h.length>1&&!document.getElementById(h.slice(1)))a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}
function injectTestiControls(){
 const q=document.getElementById('cmsTestiQ'),sel=document.getElementById('cmsTestiCat');
 if(!q||q.dataset.cmsBound)return;q.dataset.cmsBound='1';
 let _notice='';
 try{const p=new URLSearchParams(location.search);
  ['q','kategori'].forEach(k=>{if(p.getAll(k).length>1)
   _notice='URL memuat parameter “'+k+'” dobel — yang pertama dipakai, URL dirapikan.'});
  const _qRaw=p.get('q')||'';
  if(_qRaw.length>100)_notice='Kata pencarian di URL terlalu panjang — dipotong 100 karakter.';
  if(_qRaw)q.value=_qRaw.slice(0,100);
  const _catRaw=p.get('kategori')||'';
  const _catOk=!!_catRaw&&[...(sel?sel.options:[])].some(o=>o.value===_catRaw);
  if(_catRaw&&!_catOk)_notice='Kategori “'+_catRaw.slice(0,60)+'” di URL tidak ada — pilihan kategori diabaikan.';
  if(_catOk&&sel)sel.value=_catRaw;
  if(_notice){const u=new URL(location.href);
   if(q.value.trim())u.searchParams.set('q',q.value.trim());else u.searchParams.delete('q');
   if(_catOk)u.searchParams.set('kategori',_catRaw);else u.searchParams.delete('kategori');
   history.replaceState(null,'',u)}
 }catch(e){}
 const apply=(syncUrl,preserveScroll)=>{
  const _anchor=preserveScroll?([...document.querySelectorAll('.cms-testi-item')]
   .find(c=>c.style.display!=='none'&&c.getBoundingClientRect().bottom>180)||q):null;
  const _anchorTop=_anchor?_anchor.getBoundingClientRect().top:0,_scrollY=scrollY;
  const needle=q.value.trim().toLowerCase(),cat=sel?sel.value:'';
  let shown=0,sumRating=0;const _items=[...document.querySelectorAll('.cms-testi-item')];
  _items.forEach(item=>{
   const ok=(!needle||item.dataset.search.includes(needle))&&(!cat||item.dataset.cat===cat);
   item.style.display=ok?'':'none';if(ok){shown++;sumRating+=Number(item.dataset.rating)||0}});
  const _parts=[];if(needle)_parts.push('kata “'+q.value.trim()+'”');
  if(cat)_parts.push('kategori '+cat);
  const count=document.getElementById('cmsTestiCount');
  if(count)count.textContent=shown+' dari '+_items.length+' testimoni tampil'
   +(_parts.length?' untuk '+_parts.join(' · '):'');
  if(sel)[...sel.options].forEach(o=>{
   const n=_items.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(!o.value||c.dataset.cat===o.value)).length;
   o.textContent=(o.value||'Semua kategori')+' · '+(n?n+' hasil':(o.value?'tidak ada':'0 hasil'));o.disabled=n===0&&!o.selected&&!!o.value;o.dataset.count=n});
  const _fh=document.getElementById('cmsTestiFilterHint');
  if(_fh)_fh.textContent=(_notice?_notice+' ':'')
   +'Angka menunjukkan jumlah hasil.';
  /* Ringkasan kosong jujur: bukan 0,0 seolah rating buruk. */
  const _avg=shown?sumRating/shown:0;
  const _avgEl=document.getElementById('cmsTestiAvg');
  if(_avgEl)_avgEl.textContent=shown?penilaianFmt(_avg):'—';
  const _stEl=document.getElementById('cmsTestiSummaryStars');
  if(_stEl){_stEl.textContent=shown?testiStarsFront(Math.round(_avg)):'☆☆☆☆☆';
   _stEl.setAttribute('aria-label',shown
    ?'Penilaian pelanggan rata-rata '+penilaianFmt(_avg)+' untuk '+shown+' testimoni tampil'
    :'Belum ada testimoni yang tampil untuk pilihan ini')}
  const _cpEl=document.getElementById('cmsTestiSummaryCount');
  if(_cpEl){const _tot=Number(_cpEl.dataset.total)||_items.length;
   _cpEl.textContent=!shown?'tidak ada testimoni tampil (total '+_tot+')'
    :shown===_tot?'Penilaian pelanggan dari '+_tot+' testimoni pelanggan'
    :'Penilaian pelanggan dari '+shown+' testimoni tampil (total '+_tot+')'}
  const empty=document.getElementById('cmsTestiEmpty');
  if(empty){empty.style.display=shown?'none':'block';
   const _et=document.getElementById('cmsTestiEmptyText');
   if(_et&&!shown)_et.textContent='Tidak ada testimoni untuk '+(_parts.join(' · ')||'pilihan ini')
    +'. Coba kata lain'+(cat?', atau pilih Semua kategori (bukan '+cat+' untuk melihat testimoni lain':'')
    +', atau tekan Tampilkan semua untuk melihat semua '+_items.length+' testimoni.'}
  if(syncUrl){try{const u=new URL(location.href);
   if(q.value.trim())u.searchParams.set('q',q.value.trim().slice(0,100));else u.searchParams.delete('q');
   if(sel&&sel.value)u.searchParams.set('kategori',sel.value);else u.searchParams.delete('kategori');
   history.replaceState(null,'',u)}catch(e){}}
  if(preserveScroll&&_anchor){
   if(_anchor.style.display!=='none'){
    const _d=_anchor.getBoundingClientRect().top-_anchorTop;
    if(Math.abs(_d)>2)scrollTo(0,scrollY+_d)}
   else if(scrollY<_scrollY-2)scrollTo(0,_scrollY)}
 };
 q.addEventListener('input',()=>apply(true,true));
 if(sel)sel.addEventListener('change',()=>apply(true,true));
 const _tr=document.getElementById('cmsTestiReset');
 if(_tr)_tr.addEventListener('click',()=>{q.value='';if(sel)sel.value='';_notice='';apply(true,true);q.focus({preventScroll:true})});
 apply(false);
}

/* ===== Galeri publik /galeri: foto terkelola dari menu Galeri admin.
   Grid foto melengkung lembut, klik perbesar (lightbox bawaan,
   Esc/tutup), cari + saring kategori, schema ImageGallery.
   Item Sembunyi / foto medianya hilang tidak tampil. ===== */
/* Foto galeri demo = foto galeri beranda template yang sama persis,
   tampil di /galeri bila pemilik belum mengisi menu Galeri. */
const DEMO_GALLERY={
 salon:[["Interior Salon", "salon-interior.jpg", "Suasana", "Ruang perawatan terang dan tenang untuk rambut, wajah, dan kuku.", "Foto interior salon kami"], ["Hair Spa", "salon-rambut.jpg", "Rambut", "Masker nutrisi dan pijat kepala untuk rambut lembut berkilau.", "Foto hair spa oleh tim salon kami"], ["Facial & Manicure", "salon-wajah-kuku.jpg", "Wajah & Kuku", "Facial lembut dan perawatan kuku dalam satu sesi santai.", "Foto facial dan manicure kami"], ["Makeup Pengantin", "salon-pengantin.jpg", "Pengantin", "Makeup natural tahan lama dan sanggul elegan untuk hari istimewa.", "Foto makeup pengantin kami"], ["Styling Rambut", "salon-rambut.jpg", "Rambut", "Blow styling akhir sesudah potong dan hair spa.", "Foto styling rambut kami"], ["Perawatan Wajah", "salon-wajah-kuku.jpg", "Wajah & Kuku", "Masker dan pijat wajah untuk kulit bersih dan segar.", "Foto perawatan wajah kami"]],
 barbershop:[['Potongan Presisi','barbershop-potongan-presisi-demo-barbershop.jpg','Hasil Potong','Fade bertahap dengan garis leher dan tepi telinga dirapikan, disesuaikan bentuk wajah Anda.','Fade presisi oleh barber tim kami'],['Cukur Jenggot & Hot Towel','barbershop-cukur-jenggot-dan-hot-towel.jpg','Hasil Potong','Jenggot dibentuk mengikuti garis rahang, lalu hot towel hangat untuk menenangkan kulit.','Hot towel oleh barber tim kami'],['Area Tunggu Premium','barbershop-galeri-area-tunggu.jpg','Suasana','Sofa tunggu dan meja majalah di dekat jendela, nyaman sambil menunggu giliran Anda.','Foto area tunggu barbershop kami'],['Detail Cukur Rapi','barbershop-detail-cukur-rapi.jpg','Hasil Potong','Finishing detail sampai garis rambut dan cambang, dicek ulang sebelum selesai.','Finishing detail oleh barber tim kami'],['Fade Rapi dari Samping','barbershop-gaya-fade.jpg','Hasil Potong','Gradasi fade halus dari sisi, atas tetap tebal dan mudah ditata ulang di rumah.','Fade samping oleh barber tim kami'],['Suasana Interior','barbershop-suasana-interior-barbershop.jpg','Suasana','Kursi barber dan cermin besar, ruangan terang dan bersih untuk potong santai.','Foto interior barbershop kami']],
 kuliner:[['Nasi Bowl Rumahan','kuliner-galeri-hidangan-utama.jpg','Hidangan','Nasi bowl rumahan disajikan hangat, lauk dan sambal dibuat segar setiap hari.','Foto nasi bowl dari dapur kami'],['Suasana Hangat','kuliner-galeri-suasana.jpg','Suasana','Meja keluarga di ruang makan terang, cocok makan santai bersama teman.','Foto ruang makan kami'],['Mie Ayam Hangat','kuliner-galeri-mie.jpg','Hidangan','Mie ayam kuah hangat dengan topping ayam, pangsit, dan daun bawang.','Foto mie ayam dari dapur kami'],['Aneka Lauk Favorit','kuliner-galeri-aneka-lauk.jpg','Hidangan','Aneka lauk favorit di etalase, menu berganti mengikuti masakan hari ini.','Foto etalase lauk kami'],['Ayam Geprek Sambal Bawang','kuliner-nasi-ayam-geprek.jpg','Hidangan','Ayam crispy digeprek sambal bawang segar, disajikan dengan nasi hangat dan lalapan.','Foto ayam geprek dari dapur kami'],['Sate Ayam Bakar Arang','kuliner-sate-ayam.jpg','Hidangan','Sate ayam dibakar arang, bumbu kacang kental, lontong dan acar segar.','Foto sate bakar dari dapur kami']],
 bengkel:[['Ruang Servis Kami','bengkel-galeri-ruang-servis.jpg','Suasana','Ruang servis terang dengan lift dan peralatan tertata untuk mobil Anda.','Foto ruang servis bengkel kami'],['Area Kerja Mekanik','bengkel-galeri-area-mekanik.jpg','Suasana','Mekanik memeriksa bagian mesin satu per satu sebelum pengerjaan dimulai.','Foto mekanik tim bengkel kami'],['Area Lift Servis','bengkel-galeri-ganti-oli.jpg','Suasana','Mobil diangkat lift untuk cek kolong, rem, dan ganti oli lebih aman.','Foto lift servis bengkel kami'],['Diagnostik Mesin','bengkel-galeri-ban-rem.jpg','Layanan','Diagnostik mesin dan pemeriksaan rem memakai alat yang terawat dan terkalibrasi.','Foto diagnostik oleh mekanik kami'],['Tune-Up Injeksi','bengkel-produk-tune-up.jpg','Layanan','Tune-up injeksi, filter udara, busi dan throttle dibersihkan dan dicek satu per satu.','Foto tune-up oleh mekanik kami'],['Cek Kelistrikan & Aki','bengkel-produk-kelistrikan-aki.jpg','Layanan','Aki, alternator, lampu, dan pengapian diperiksa sampai ketemu sumber masalahnya.','Foto cek aki oleh mekanik kami']]};
function galleryItems(db){
 let _src=(db&&db.gallery)||[];
 if(!_src.some(x=>x&&x.status!=='Sembunyi'&&String(x.title||'').trim())){
  const _t=themeOf(db||{},null);
  if(_t&&_t.demo&&DEMO_GALLERY[_t.niche])
   _src=DEMO_GALLERY[_t.niche].map((r,i)=>({id:'demo-gal-'+_t.niche+'-'+(i+1),title:r[0],
    caption:r[3]||'',cat:r[2],credit:r[4]||'',imgId:'',imgSrc:CMS_BASE+'assets/templates/img/'+r[1],
    status:'Tampil',pin:i===0?1:0}));}
 const items=_src.filter(x=>x&&typeof x==='object'&&!Array.isArray(x)
  &&x.status!=='Sembunyi'&&String(x.title||'').trim()&&(x.imgSrc||articleImage(db,x.imgId)))
  .map(x=>({id:String(x.id||''),title:String(x.title).trim().slice(0,160),
   caption:(()=>{const c=String(x.caption||'').trim();const t=String(x.title||'').trim();const cat=String(x.cat||'').trim()||'Galeri Umum';return (c&&c.toLowerCase()!==t.toLowerCase()?c:'Foto '+cat.toLowerCase()+' '+t+' — klik foto untuk memperbesar dan melihat detailnya.').slice(0,600)})(),cat:(String(x.cat||'').trim()||'Galeri Umum').slice(0,80),credit:(()=>{const c=String(x.credit||x.barber||x.fotografer||x.photographer||x.by||'').trim();
    const gen=['Dikerjakan barber tim kami','Foto dapur kami','Foto tim bengkel kami'];
    if(c&&!gen.includes(c))return c.slice(0,100);
    for(const k in DEMO_GALLERY){const row=DEMO_GALLERY[k].find(r=>r[0]===String(x.title||'').trim());if(row&&row[4])return row[4]}
    return c.slice(0,100)})(),
   imgId:String(x.imgId||''),imgSrc:String(x.imgSrc||''),pin:x.pin===1||x.pin===true||x.pin==='1'?1:0,updated:itemUpdatedNorm(x)}));
 const seen=new Set();
 items.forEach(x=>{let id=/^[a-z0-9][a-z0-9-]{3,63}$/.test(x.id)?x.id:'';
  if(!id||seen.has(id)){const base=('gal-'+x.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50)).slice(0,63);
   id=base;let n=2;while(seen.has(id))id=(base.slice(0,58)+'-'+n++).slice(0,63)}
  x.id=id;seen.add(id)});
 const seenSlug=new Set();
 items.forEach(x=>{let slug=(x.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'galeri');
  if(seenSlug.has(slug))slug=slug+'-'+x.id.slice(-6);seenSlug.add(slug);x.slug=slug});
 return items.sort((a,b)=>b.pin-a.pin)}
function buildGalleryMain(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 let wa=String(st.wa||'').replace(/[^0-9]/g,'');if(wa.length<9||wa.length>15)wa='';
 const items=galleryItems(db);
 const main=doc.createElement('main');main.className='cms-galeri-main';
 main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' › '));const _bcCur=doc.createElement('span');_bcCur.textContent='Galeri';_bcCur.className='cms-breadcrumb-current';_bcCur.setAttribute('aria-current','page');_bcCur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcCur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent='Galeri Foto';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Foto-foto '+site+' — klik foto untuk memperbesar.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 12px');main.appendChild(sub);
 {const _mu=maxUpdated(items);
  if(_mu){const _ul=updatedLine(doc,db,_mu,'cms-galeri-updated');
   _ul.firstChild.textContent='Galeri terakhir diperbarui ';_ul.style.margin='0 0 20px';main.appendChild(_ul)}}
 const tools=doc.createElement('div');tools.className='cms-galeri-tools';tools.setAttribute('aria-label','Cari dan saring foto galeri berdasarkan kategori');
 tools.setAttribute('style','display:flex !important;gap:12px;flex-wrap:wrap;margin-bottom:14px;visibility:visible !important;opacity:1 !important');
 const q=doc.createElement('input');q.id='cmsGaleriQ';q.type='search';
 q.placeholder='Cari judul / keterangan foto…';q.setAttribute('aria-label','Cari galeri');
 q.setAttribute('style','flex:1 1 200px;min-width:min(200px,100%);box-sizing:border-box;padding:13px 16px;font-size:16px;min-height:48px;border:0;border-radius:14px;font:inherit;background:#eef3f8;color:#16233c');
 tools.appendChild(labeledField(doc,'Cari keterangan foto',q));
 /* fix91 galeri filter kategori hanya yang berisi: kategori dihitung
    dari foto yang benar-benar tampil (medianya ada), bukan semua
    data galeri — kategori kosong tidak jadi pilihan filter. */
 const _rendered=items.filter(x=>x.imgSrc||articleImage(db,x.imgId));
 const cats=[...new Set(_rendered.map(x=>x.cat).filter(Boolean))];
 const sel=doc.createElement('select');sel.id='cmsGaleriCat';sel.setAttribute('aria-label','Kategori galeri');
 sel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['','Semua kategori · '+items.length+' hasil'],...cats.map(c=>[c,c+' · '+items.filter(x=>x.cat===c).length+' hasil'])].forEach(([v,l])=>{
  const o=doc.createElement('option');o.value=v;o.textContent=l;sel.appendChild(o)});
 tools.appendChild(labeledField(doc,'Filter kategori foto',sel,'flex:1 1 260px;min-width:min(260px,100%)'));main.appendChild(tools);
 const _gh=doc.createElement('p');_gh.id='cmsGaleriFilterHint';_gh.textContent='Filter kategori foto: pilih kategori untuk menyaring foto. Angka menunjukkan jumlah hasil.';
 _gh.setAttribute('style','color:#4d5f7d;font-size:13px;line-height:1.55;margin:0 0 8px');main.appendChild(_gh);
 const count=doc.createElement('p');count.id='cmsGaleriCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
 count.setAttribute('style','color:#4d5f7d;font-size:14px;margin:0 0 16px');main.appendChild(count);
 const grid=doc.createElement('div');grid.id='cmsGaleriGrid';
 grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:16px');
 items.forEach((x,_gidx)=>{
  const photo=x.imgSrc?{src:x.imgSrc,alt:x.title}:articleImage(db,x.imgId);if(!photo)return;
  const card=doc.createElement('figure');
  card.className='cms-galeri-item'+(x.pin?' cms-galeri-item-pin':'');
  card.id=x.id;card.dataset.cat=x.cat;
  card.dataset.search=(x.title+' '+x.caption+' '+x.cat+' '+(x.credit||'')+(x.pin?' unggulan':'')).toLowerCase();
  card.setAttribute('style','margin:0;padding:0;border:1px solid '+(x.pin?'#f2b705':'#e3e8f2')+';border-radius:22px;background:#fff;box-shadow:none;box-sizing:border-box;overflow:hidden');
  const btn=doc.createElement('button');btn.type='button';btn.className='cms-galeri-open';
  btn.dataset.galTitle=x.title;btn.dataset.galCaption=x.caption;btn.dataset.galCredit=x.credit||'';btn.dataset.galCat=x.cat||'';
  btn.setAttribute('aria-label','Perbesar foto '+x.title);
  btn.setAttribute('style','display:block;width:100%;padding:0;border:0;background:none;cursor:zoom-in');
  const im=doc.createElement('img');im.className='cms-galeri-photo';
  im.dataset.cmsFullSrc=photo.src;im.src=cmsThumbSrc(photo.src);im.dataset.cmsAlt=cmsGaleriAlt(x.title,x.caption,photo.alt);im.alt=(x.caption&&x.caption.trim().toLowerCase()!==x.title.trim().toLowerCase())?'':im.dataset.cmsAlt;if(!im.alt)im.setAttribute('aria-hidden','true');im.loading='eager';im.decoding='async';im.setAttribute('fetchpriority',_gidx<3?'high':'auto');cmsMarkPending(im);
  im.width=800;im.height=600;im.setAttribute('style','width:100%;height:220px;object-fit:cover;display:block;background:var(--cms-panel-tint,#d8dee9)');
  btn.appendChild(im);card.appendChild(btn);
  const cap=doc.createElement('figcaption');
  cap.setAttribute('style','padding:16px 18px 18px');
  {const chips=doc.createElement('div');chips.className='cms-galeri-chips';
   chips.setAttribute('style','display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px');
   const mkChip=(txt,bg,fg,cls)=>{const b=doc.createElement('span');b.className=cls;b.textContent=txt;
    b.setAttribute('style','display:inline-flex;align-items:center;height:28px;padding:4px 11px;border-radius:999px;background:'+bg+';color:'+fg+';font-size:12px;font-weight:900;box-sizing:border-box;white-space:nowrap');chips.appendChild(b)};
   if(x.pin)mkChip('Unggulan','#fff3c4','#7a5c00','cms-galeri-badge cms-pin-badge');
   mkChip('Kategori: '+(x.cat||'Galeri Umum'),'var(--cms-panel-tint,#eef3ff)','var(--cms-panel-accent,#0b1e3f)','cms-galeri-badge cms-cat-badge');
   if(chips.children.length)cap.appendChild(chips)}
  const t=doc.createElement('b');t.textContent=x.title;
  t.setAttribute('style','display:block;color:#0b1e3f;line-height:1.4');cap.appendChild(t);
  {const cp=doc.createElement('p');cp.className='cms-galeri-caption';
   const _kl=doc.createElement('b');_kl.textContent='Keterangan: ';cp.appendChild(_kl);
   cp.appendChild(doc.createTextNode(x.caption||('Foto '+(x.cat||'galeri').toLowerCase()+' '+x.title+' — klik foto untuk memperbesar.')));
   cp.setAttribute('style','color:#47597a;line-height:1.65;margin:6px 0 0;font-size:14px;display:block !important;visibility:visible !important;opacity:1 !important');
   cap.appendChild(cp)}
  if(x.credit){const cr=doc.createElement('p');cr.className='cms-galeri-credit';
   cr.textContent='📷 '+x.credit;
   cr.setAttribute('style','color:#4d5f7d;line-height:1.55;margin:6px 0 0;font-size:12.5px;font-weight:700');
   cap.appendChild(cr)}
  {const _ul=updatedLine(doc,db,x.updated,'cms-galeri-updated-line');
   if(_ul){_ul.style.color='inherit';cap.appendChild(_ul)}}
  card.appendChild(cap);grid.appendChild(card)});
 main.appendChild(grid);
 const empty=doc.createElement('div');empty.id='cmsGaleriEmpty';
 empty.setAttribute('style','display:'+(items.length?'none':'block')+';color:#47597a;background:#fff;border:1.5px dashed var(--cms-panel-border,#b9c7de);border-radius:22px;padding:28px;text-align:center;box-sizing:border-box');
 const _et=doc.createElement('p');
 _et.textContent=items.length?'Tidak ada foto — coba kata atau kategori lain.'
  :'Galeri masih kosong. Foto-foto kami akan tampil di sini.';
 _et.setAttribute('style','margin:0 0 14px;line-height:1.65');empty.appendChild(_et);
 if(items.length){const _rb=doc.createElement('button');_rb.type='button';
  _rb.id='cmsGaleriReset';_rb.className='cms-filter-reset';_rb.textContent='↺ Tampilkan semua';
  empty.appendChild(_rb)}
 main.appendChild(empty);
 if(wa){const ask=doc.createElement('p');
  ask.setAttribute('style','margin:26px 0 0;text-align:center;color:#47597a;line-height:1.65');
  ask.appendChild(doc.createTextNode('Mau tanya-tanya dulu? '));
  const a=doc.createElement('a');a.className='cms-galeri-wa';
  a.href='https://wa.me/'+wa+'?text='+encodeURIComponent('Halo '+site+', saya melihat galeri foto di situs Anda.');
  a.target='_blank';a.rel='noopener noreferrer';a.textContent='Chat via WhatsApp';
  a.setAttribute('style','display:inline-block;margin-left:8px;padding:12px 20px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;box-sizing:border-box');
  ask.appendChild(a);main.appendChild(ask)}
 return main;
}
function applyGalleryToDoc(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const items=galleryItems(db||{});
 const url=location.origin+'/galeri';
 const ti=doc.querySelector('title');if(ti)ti.textContent='Galeri Foto — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content','Galeri foto '+site+' — lihat suasana, hasil kerja, dan foto-foto kami.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 {const _g0=items[0];const _im=_g0?(_g0.imgSrc?{src:location.origin+_g0.imgSrc,alt:cmsGaleriAlt(_g0.title,_g0.caption,'')}:articleImage(db,_g0.imgId)):null;syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url,_im&&_im.src,_im&&_im.alt)}
 if(items.length){const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='galeri-schema';
  ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'ImageGallery',
   name:'Galeri Foto — '+site,url:url,...(maxUpdated(items)?{dateModified:maxUpdated(items)}:{}),
   associatedMedia:items.map(x=>{const ph=x.imgSrc?{src:location.origin+x.imgSrc}:articleImage(db,x.imgId);
    return Object.assign({'@type':'ImageObject',name:x.title,
     caption:x.caption||x.title},
     ph&&/^https:\/\//i.test(ph.src)?{contentUrl:ph.src}:{})})}).replace(/</g,'\\u003c');
  doc.head.appendChild(ld)}
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 /* fix70 skeleton galeri cepat tidak lama: preload SEMUA thumbnail
    galeri unik (maks 6, 3 pertama high sisanya auto) dipasang
    SEBELUM main dibangun/disisipkan, jadi unduhan jalan paralel
    dengan render — bukan sesudahnya. Eager di builder tetap. */
 [...new Set(items.map(x=>{const ph=x.imgSrc?{src:x.imgSrc}:articleImage(db,x.imgId);
   return ph&&cmsThumbSrc(ph.src)}).filter(Boolean))].slice(0,6)
  .forEach((src,_pi)=>{const pl=doc.createElement('link');pl.rel='preload';pl.as='image';
   pl.href=src;pl.setAttribute('fetchpriority',_pi<3?'high':'auto');doc.head.appendChild(pl)});
 const main=buildGalleryMain(doc,db||{});
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');if(h&&h.length>1&&!document.getElementById(h.slice(1)))a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}
/* Galeri beranda template: gambar section galeri dibungkus tombol
   lightbox yang sama dengan /galeri (fullscreen, prev/next, caption),
   bukan overlay generik plugin. */
function wireHomeGallery(doc){
 /* Teaser galeri beranda: tiap foto judul + deskripsi (dari menu
    Galeri/demo yang sama dengan /galeri) + tautan Lihat Semua. */
 try{
  const _items=(typeof galleryItems==='function')?galleryItems(readDb()||{}):[];
  const _norm=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  doc.querySelectorAll('section#galeri figure,.galeri figure').forEach(fig=>{
   if(fig.querySelector('.cms-home-galeri-desc'))return;
   const img=fig.querySelector('img');if(!img)return;
   const cap=fig.querySelector('figcaption');
   const title=(cap?cap.textContent.trim():'')||img.alt||'';
   const file=(img.getAttribute('src')||'').split('/').pop();
   const hit=_items.find(x=>_norm(x.title)===_norm(title))
    ||_items.find(x=>file&&String(x.imgSrc||'').endsWith(file))
    ||_items.find(x=>_norm(x.title)&&_norm(img.alt).includes(_norm(x.title)));
   const desc=hit?(hit.caption||('Foto '+(hit.cat||'galeri').toLowerCase()+' '+hit.title+' — klik foto untuk memperbesar.')):('Foto galeri '+title+' — klik foto untuk memperbesar.');
   const credit=hit?(hit.credit||''):'';
   
   const d=doc.createElement('span');d.className='cms-home-galeri-desc';
   d.textContent='Keterangan: '+desc;
   if(credit){const cr=doc.createElement('span');cr.className='cms-home-galeri-credit';
    cr.textContent='📷 Kredit foto: '+credit;
    cr.setAttribute('style','display:block;margin-top:6px;padding-top:6px;border-top:1px solid currentColor;font-size:12px;font-weight:700;line-height:1.5');
    d.appendChild(cr)}
   d.setAttribute('style','display:block;margin-top:4px;font-size:13px;line-height:1.55;font-weight:400;opacity:.82');
   if(cap){if(!cap.querySelector('.cms-home-galeri-title')){
     const t=doc.createElement('span');t.className='cms-home-galeri-title';
     t.textContent=title;t.setAttribute('style','display:block;font-weight:800');
     cap.textContent='';cap.appendChild(t)}
    cap.appendChild(d)}
   else{const fc=doc.createElement('figcaption');
    const t=doc.createElement('span');t.className='cms-home-galeri-title';
    t.textContent=title;t.setAttribute('style','display:block;font-weight:800');
    fc.appendChild(t);fc.appendChild(d);fig.appendChild(fc)}
   if(desc){img.dataset.cmsAlt=cmsGaleriAlt(title,desc,img.alt);img.alt='';img.setAttribute('aria-hidden','true')}
   const btn=fig.querySelector('.cms-home-galeri-open');
   if(btn){btn.dataset.galTitle=title;btn.dataset.galCaption=desc;btn.dataset.galCredit=credit;
    btn.setAttribute('aria-label','Perbesar foto '+title)}
  });
  const sec=doc.querySelector('section#galeri');
  if(sec&&!sec.querySelector('.cms-home-galeri-more')){
   const wrap=sec.querySelector('.wrap')||sec;
   const a=doc.createElement('a');a.className='cms-home-galeri-more';
   a.href=CMS_BASE+'galeri';a.textContent='Lihat Semua Galeri \u2192';
   /* fix219 Kuliner: tombol galeri menyambung warna/bentuk
      Kuliner (coklat emas solid, sudut lembut 14px seperti tombol
      keranjang), bukan pil oval garis generik. */
   const _niche=(themeOf(readDb()||{},null)||{}).niche;
   a.setAttribute('style',_niche==='kuliner'
    ?'display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin-top:18px;padding:11px 20px;border-radius:14px;border:1px solid #d99a00;background:#7a4d00;color:#fff8e1;font-weight:900;text-decoration:none;box-sizing:border-box'
    :'display:inline-flex;align-items:center;min-height:44px;margin-top:18px;padding:11px 20px;border-radius:999px;border:2px solid currentColor;font-weight:900;text-decoration:none;color:inherit;box-sizing:border-box');
   wrap.appendChild(a)}
 }catch(e){}
 doc.querySelectorAll('section#galeri img,.galeri img').forEach(img=>{
  if(img.closest('.cms-galeri-open')||img.closest('a'))return;
  const fig=img.closest('figure')||img.parentElement;
  const titleEl=fig?fig.querySelector('.cms-home-galeri-title'):null;
  const capEl=fig?fig.querySelector('figcaption,.caption,p,h3,h4'):null;
  const title=(titleEl?titleEl.textContent.trim():'')||img.alt||(capEl?capEl.textContent.trim():'')||'Foto galeri';
  const btn=doc.createElement('button');btn.type='button';
  btn.className='cms-galeri-open cms-home-galeri-open';
  btn.dataset.galTitle=title;
  const _d=fig?fig.querySelector('.cms-home-galeri-desc'):null;
  const _cr=fig?fig.querySelector('.cms-home-galeri-credit'):null;
  btn.dataset.galCaption=_d?[..._d.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim():'';
  btn.dataset.galCredit=_cr?_cr.textContent.replace(/^📷 Kredit foto:\s*/,'').trim():'';
  btn.setAttribute('aria-label','Perbesar foto '+title);
  btn.setAttribute('style','display:block;width:100%;padding:0;border:0;background:none;cursor:zoom-in');
  img.parentNode.insertBefore(btn,img);btn.appendChild(img)});
}
function injectGalleryControls(){
 const q=document.getElementById('cmsGaleriQ'),sel=document.getElementById('cmsGaleriCat');
 if(q&&!q.dataset.cmsBound){q.dataset.cmsBound='1';
  let _notice='';
  try{const p=new URLSearchParams(location.search);
   ['q','kategori'].forEach(k=>{if(p.getAll(k).length>1)
    _notice='URL memuat parameter “'+k+'” dobel — yang pertama dipakai, URL dirapikan.'});
   const _qRaw=p.get('q')||'';
   if(_qRaw.length>100)_notice='Kata pencarian di URL terlalu panjang — dipotong 100 karakter.';
   if(_qRaw)q.value=_qRaw.slice(0,100);
   const _catRaw=p.get('kategori')||'';
   const _catOk=!!_catRaw&&[...(sel?sel.options:[])].some(o=>o.value===_catRaw);
   if(_catRaw&&!_catOk)_notice='Kategori “'+_catRaw.slice(0,60)+'” di URL tidak ada — pilihan kategori diabaikan.';
   if(_catOk&&sel)sel.value=_catRaw;
   if(_notice){const u=new URL(location.href);
    if(q.value.trim())u.searchParams.set('q',q.value.trim());else u.searchParams.delete('q');
    if(_catOk)u.searchParams.set('kategori',_catRaw);else u.searchParams.delete('kategori');
    history.replaceState(null,'',u)}
  }catch(e){}
  const apply=(syncUrl,preserveScroll)=>{
   const _anchor=preserveScroll?([...document.querySelectorAll('.cms-galeri-item')]
    .find(c=>c.style.display!=='none'&&c.getBoundingClientRect().bottom>180)||q):null;
   const _anchorTop=_anchor?_anchor.getBoundingClientRect().top:0,_scrollY=scrollY;
   const needle=q.value.trim().toLowerCase(),cat=sel?sel.value:'';
   let shown=0;const _items=[...document.querySelectorAll('.cms-galeri-item')];
   _items.forEach(item=>{
    const ok=(!needle||item.dataset.search.includes(needle))&&(!cat||item.dataset.cat===cat);
    item.style.display=ok?'':'none';if(ok)shown++});
   /* Chip galeri: total kategori tetap jelas, angka cocok saat cari. */
   const _parts=[];if(needle)_parts.push('kata “'+q.value.trim()+'”');
   if(cat)_parts.push('kategori '+cat);
   const count=document.getElementById('cmsGaleriCount');
   if(count)count.textContent=shown+' dari '+_items.length+' foto tampil'
    +(_parts.length?' untuk '+_parts.join(' · '):'');
   if(sel)[...sel.options].forEach(o=>{
    const n=_items.filter(i=>(!needle||i.dataset.search.includes(needle))
     &&(!o.value||i.dataset.cat===o.value)).length;
    /* fix91 filter kategori galeri hanya yang berisi: pilihan
       0 hasil disembunyikan (bukan disabled "tidak ada"), kecuali
       yang sedang dipilih agar pilihan aktif tetap terbaca.
       fix95 "Semua kategori" (value kosong) TIDAK pernah ikut
       disembunyikan/nonaktif walau hasil 0 — itu jalan keluar
       pengunjung dari kategori terpilih, bukan jebakan UX.
       Pola sama semua filter (katalog/artikel/testimoni/faq/
       agenda/portofolio): opsi Semua selalu bisa dipilih. */
    o.textContent=(o.value||'Semua kategori')+' · '+n+' hasil';
    o.hidden=n===0&&!o.selected&&!!o.value;o.disabled=n===0&&!o.selected&&!!o.value;o.dataset.count=n});
   const _gh=document.getElementById('cmsGaleriFilterHint');
   if(_gh)_gh.textContent=(_notice?_notice+' ':'')
    +'Filter kategori foto: pilih kategori untuk menyaring foto. Angka menunjukkan jumlah hasil.';
   const empty=document.getElementById('cmsGaleriEmpty');
   if(empty){empty.style.display=shown?'none':'block';
    if(!shown){const _et=empty.querySelector('p');
     if(_et)_et.textContent='Tidak ada foto untuk '+(_parts.join(' · ')||'pilihan ini')
      +'. Coba kata lain'+(cat?', atau pilih Semua kategori (bukan '+cat:'')
      +', atau tekan Tampilkan semua untuk melihat semua '+_items.length+' foto.'}}
   const grid=document.getElementById('cmsGaleriGrid');
   if(grid)grid.setAttribute('style',cardGridStyle(shown));
   if(syncUrl){try{const u=new URL(location.href);
    if(q.value.trim())u.searchParams.set('q',q.value.trim().slice(0,100));else u.searchParams.delete('q');
    if(sel&&sel.value)u.searchParams.set('kategori',sel.value);else u.searchParams.delete('kategori');
    history.replaceState(null,'',u)}catch(e){}}
   if(preserveScroll&&_anchor){
    if(_anchor.style.display!=='none'){
     const _d=_anchor.getBoundingClientRect().top-_anchorTop;
     if(Math.abs(_d)>2)scrollTo(0,scrollY+_d)}
    else if(scrollY<_scrollY-2)scrollTo(0,_scrollY)}
  };
  q.addEventListener('input',()=>apply(true,true));
  if(sel)sel.addEventListener('change',()=>apply(true,true));
  const _gr=document.getElementById('cmsGaleriReset');
  if(_gr)_gr.addEventListener('click',()=>{q.value='';if(sel)sel.value='';_notice='';apply(true,true);q.focus({preventScroll:true})});
  apply(false);
 }
 /* Lightbox bawaan galeri: listener didelegasikan di dokumen hidup
    agar tidak hilang saat DOM tema diserialisasi. Esc / klik latar /
    tombol tutup menutup; fokus kembali ke foto yang dibuka. */
 if(document.documentElement.dataset.cmsGaleriBound)return;
 document.documentElement.dataset.cmsGaleriBound='1';
 let lastFocus=null,lastScrollY=0;
 const capFull=b=>{const t=(b.dataset.galTitle||'').trim();
  const c=(b.dataset.galCaption||'').trim();
  return t+((c&&c.toLowerCase()!==t.toLowerCase())?' — '+c:'')};
 /* Caption lightbox detail produk ringkas (judul + kalimat pertama,
    maks ±140 karakter) agar foto tetap fokus; aria-label/title dialog sama persis dengan caption visual ringkas itu. Caption galeri tampil utuh visual+aksesibel. */
 const capText=b=>{if(!b.classList.contains('cms-product-zoom'))return capFull(b);
  const t=(b.dataset.galTitle||'').trim();
  let c=(b.dataset.galCaption||'').trim().replace(/\s+/g,' ');
  const first=c.split(/(?<=[.!?])\s+/)[0]||c;
  if(first.length<=140)c=first;
  else c=first.slice(0,137).replace(/\s+\S*$/,'')+'…';
  return t+((c&&c.toLowerCase()!==t.toLowerCase())?' — '+c:'')};
 const setInert=on=>{[...document.body.children].forEach(el=>{
   if(el.id==='cmsGaleriLightbox')return;
   if(on){el.dataset.cmsWasInert=el.inert?'1':'';el.inert=true;
    el.setAttribute('aria-hidden','true')}
   else{if(!el.dataset.cmsWasInert)el.inert=false;
    delete el.dataset.cmsWasInert;el.removeAttribute('aria-hidden')}})};
 const close=()=>{const o=document.getElementById('cmsGaleriLightbox');
  if(o)o.remove();document.body.classList.remove('cms-lightbox-open');setInert(false);
  if(lastFocus&&lastFocus.focus)lastFocus.focus({preventScroll:true});lastFocus=null;
  scrollTo(0,lastScrollY)};
 let galList=[],galIdx=0;
 const showGal=(idx)=>{const o=document.getElementById('cmsGaleriLightbox');if(!o||!galList.length)return;
  galIdx=Math.max(0,Math.min(galList.length-1,idx));const b=galList[galIdx],im0=b.querySelector('img');
  const im=o.querySelector('.cms-galeri-lightbox-img');if(im&&im0){im.src=im0.dataset.cmsFullSrc||im0.src;im.alt=(b.dataset.galCaption||'').trim()?'':(im0.dataset.cmsAlt||im0.alt||'')}
  const cap=o.querySelector('.cms-galeri-lightbox-caption');
  if(cap){cap.textContent=capText(b);cap.title=capText(b)}
  const cred=o.querySelector('.cms-galeri-lightbox-credit');
  if(cred){const cv=(b.dataset.galCredit||'').trim();
   cred.textContent=cv?'📷 Kredit foto: '+cv:'';cred.hidden=!cv}
  const cnt=o.querySelector('.cms-galeri-lightbox-count');
  if(cnt)cnt.textContent=(galIdx+1)+' dari '+galList.length;
  const prev=o.querySelector('[data-galeri-prev]'),next=o.querySelector('[data-galeri-next]');
  const atFirst=galIdx<=0,atLast=galIdx>=galList.length-1;
  if(prev){prev.disabled=atFirst;prev.setAttribute('aria-disabled',atFirst?'true':'false');
   prev.style.opacity=atFirst?'.82':'1';prev.style.borderStyle=atFirst?'dashed':'solid';prev.style.color=atFirst?'#cbd5e1':'#fff';prev.style.cursor=atFirst?'not-allowed':'pointer'}
  if(next){next.disabled=atLast;next.setAttribute('aria-disabled',atLast?'true':'false');
   next.style.opacity=atLast?'.82':'1';next.style.borderStyle=atLast?'dashed':'solid';next.style.color=atLast?'#cbd5e1':'#fff';next.style.cursor=atLast?'not-allowed':'pointer'}
  const status=o.querySelector('.cms-galeri-lightbox-status');
  if(status)status.textContent=galList.length<=1?'Satu-satunya foto':atFirst?'Foto pertama':atLast?'Foto terakhir':'';
  o.querySelectorAll('.cms-lightbox-thumb').forEach((t,i)=>{const on=i===galIdx;t.setAttribute('aria-current',on?'true':'false');t.style.outline=on?'3px solid #ffd23f':'2px solid rgba(255,255,255,.35)';t.style.opacity=on?'1':'.72'});
  o.setAttribute('aria-label',(capText(b)||'Foto galeri')+((b.dataset.galCredit||'').trim()?'. Kredit foto: '+(b.dataset.galCredit||'').trim():''))};
 document.addEventListener('click',ev=>{
  if(!ev.target||!ev.target.closest)return;
  if(ev.target.closest('[data-galeri-close]')||ev.target.id==='cmsGaleriLightbox'){close();return}
  if(ev.target.closest('[data-galeri-prev]')){showGal(galIdx-1);return}
  if(ev.target.closest('[data-galeri-next]')){showGal(galIdx+1);return}
  const _th=ev.target.closest('[data-galeri-thumb]');if(_th){showGal(Number(_th.dataset.galeriThumb)||0);return}
  const btn=ev.target.closest('.cms-galeri-open');if(!btn)return;
  const img=btn.querySelector('img');if(!img)return;
  ev.preventDefault();lastScrollY=scrollY;lastFocus=btn;
  const _old=document.getElementById('cmsGaleriLightbox');if(_old)_old.remove();
  const o=document.createElement('div');o.id='cmsGaleriLightbox';
  o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');
  o.setAttribute('aria-label',capText(btn)||'Foto galeri');
  o.style.cssText='position:fixed;inset:0;background:rgba(3,8,20,.97);z-index:2147483002;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;box-sizing:border-box';
  galList=[...document.querySelectorAll('.cms-galeri-open')].filter(b=>b.offsetParent!==null);
  galIdx=Math.max(0,galList.indexOf(btn));
  document.body.classList.add('cms-lightbox-open');
  const im=document.createElement('img');im.className='cms-galeri-lightbox-img';im.src=img.dataset.cmsFullSrc||img.src;im.alt=(btn.dataset.galCaption||'').trim()?'':(img.dataset.cmsAlt||img.alt||'');
  im.style.cssText='width:min(96vw,1100px);height:auto;max-width:96vw;max-height:calc(100dvh - 190px);border-radius:18px;object-fit:contain;border:2px solid rgba(255,255,255,.45);box-shadow:none;background:#0b1220';
  o.appendChild(im);
  const cap=document.createElement('p');cap.className='cms-galeri-lightbox-caption';
  cap.textContent=capText(btn);cap.title=capText(btn);
  cap.style.cssText='color:#fff;text-align:center;line-height:1.6;margin:16px 0 0;max-width:min(860px,100%);max-height:22vh;overflow:auto;padding:0 8px;box-sizing:border-box';
  o.appendChild(cap);
  const cred=document.createElement('p');cred.className='cms-galeri-lightbox-credit';
  cred.style.cssText='color:#ffd23f;text-align:center;line-height:1.55;margin:10px 0 0;padding:8px 14px 0;border-top:1px solid rgba(255,255,255,.45);max-width:min(860px,100%);font-size:13px;font-weight:800;box-sizing:border-box';
  o.appendChild(cred);
  if(galList.length>1){const thumbs=document.createElement('div');thumbs.className='cms-lightbox-thumbs';
   thumbs.setAttribute('style','display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px;max-width:min(860px,100%)');
   galList.forEach((gb,i)=>{const gim=gb.querySelector('img');if(!gim)return;
    const tb=document.createElement('button');tb.type='button';tb.className='cms-lightbox-thumb';
    tb.dataset.galeriThumb=String(i);tb.setAttribute('aria-label','Lihat foto '+(i+1)+' dari '+galList.length);
    tb.setAttribute('style','width:64px;height:48px;padding:0;border:0;border-radius:10px;overflow:hidden;background:#0b1220;cursor:pointer;box-sizing:border-box');
    const ti=document.createElement('img');ti.src=gim.src;ti.alt='';ti.loading='eager';ti.setAttribute('fetchpriority','auto');
    ti.setAttribute('style','width:100%;height:100%;object-fit:cover;display:block');tb.appendChild(ti);thumbs.appendChild(tb)});
   o.appendChild(thumbs)}
  const navRow=document.createElement('div');
  navRow.setAttribute('style','display:flex;gap:10px;align-items:center;justify-content:center;margin-top:14px;flex-wrap:wrap');
  const mkNav=(label,attr,aria)=>{const nb=document.createElement('button');nb.type='button';
   nb.dataset[attr]='1';nb.textContent=label;nb.setAttribute('aria-label',aria);
   nb.setAttribute('style','border:1.5px solid rgba(255,255,255,.55);background:rgba(255,255,255,.12);color:#fff;padding:11px 18px;border-radius:999px;font:inherit;font-weight:900;cursor:pointer;min-height:44px');
   navRow.appendChild(nb);return nb};
  if(galList.length>1)mkNav('← Sebelumnya','galeriPrev','Foto sebelumnya');
  const cnt=document.createElement('span');cnt.className='cms-galeri-lightbox-count';
  cnt.textContent=(galIdx+1)+' dari '+galList.length;
  cnt.setAttribute('style','color:#fff;font-weight:800;min-width:74px;text-align:center');
  navRow.appendChild(cnt);if(galList.length>1)mkNav('Berikutnya →','galeriNext','Foto berikutnya');const status=document.createElement('span');status.className='cms-galeri-lightbox-status';status.setAttribute('role','status');status.setAttribute('style','color:#ffd23f;font-weight:800;font-size:13px;min-width:96px;text-align:center;background:transparent;border:0;box-shadow:none;padding:0;cursor:default;pointer-events:none');navRow.appendChild(status);o.appendChild(navRow)
  const x=document.createElement('button');x.type='button';x.dataset.galeriClose='1';
  x.className='cms-galeri-close';x.textContent='✕ Tutup';x.setAttribute('aria-label','Tutup foto');
  x.style.cssText='position:absolute;top:16px;right:16px;border:0;background:#ffd23f;color:#0b1e3f;padding:12px 22px;border-radius:999px;font:inherit;font-weight:900;cursor:pointer;min-height:44px;box-shadow:none;z-index:2';
  o.querySelectorAll('[data-galeri-close]').forEach(e=>e.remove());o.appendChild(x);document.body.appendChild(o);setInert(true);showGal(galIdx);x.focus();
 });
 document.addEventListener('keydown',ev=>{
  const _o=document.getElementById('cmsGaleriLightbox');
  if(!_o)return;
  if(ev.key==='Tab'){const f=[..._o.querySelectorAll('button')].filter(e=>e.offsetParent!==null&&!e.disabled);
   if(f.length){const i=f.indexOf(document.activeElement);
    ev.preventDefault();
    f[(i+(ev.shiftKey?-1:1)+f.length)%f.length].focus()}return}
  if(ev.key==='Escape')close();
  else if(ev.key==='ArrowLeft'&&galList.length>1)showGal(galIdx-1);
  else if(ev.key==='ArrowRight'&&galList.length>1)showGal(galIdx+1)});
}

/* ===== Tim kami publik /tim: anggota tim terkelola dari menu Tim Kami
   admin. Kartu foto/inisial melengkung lembut, jabatan, divisi, bio,
   pengalaman, tombol hubungi WhatsApp/email/profil, cari + saring
   divisi, schema Person. Item Sembunyi tidak tampil; kontak pribadi
   hanya tampil bila admin mengisinya. ===== */
function teamItems(db){
 const waNorm=v=>{let d=String(v||'').replace(/[^0-9]/g,'');
  if(d.startsWith('0'))d='62'+d.slice(1);else if(d.startsWith('8'))d='62'+d;
  return d.length>=9&&d.length<=15?d:''};
 const items=((db&&db.team)||[]).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)
  &&x.status!=='Sembunyi'&&String(x.name||'').trim()&&String(x.role||'').trim())
  .map(x=>{const email=String(x.email||'').trim().toLowerCase().slice(0,120);
   const web=String(x.web||'').replace(/[\u0000-\u0020\u007f]/g,'').trim().slice(0,300);
   return{id:String(x.id||''),name:String(x.name).trim().slice(0,80),
   role:String(x.role).trim().slice(0,100),cat:String(x.cat||'').trim().slice(0,80),
   bio:String(x.bio||'').trim().slice(0,600),exp:String(x.exp||'').trim().slice(0,80),
   imgId:/^[a-z0-9][a-z0-9-]{3,63}$/.test(String(x.imgId||''))?String(x.imgId):'',
   wa:waNorm(x.wa),
   email:/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)?email:'',
   web:/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(web)?web:'',
   pin:x.pin===1||x.pin===true||x.pin==='1'?1:0}});
 const seen=new Set();
 items.forEach(x=>{let id=/^[a-z0-9][a-z0-9-]{3,63}$/.test(x.id)?x.id:'';
  if(!id||seen.has(id)){const base=('tim-'+x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50)).slice(0,63);
   id=base;let n=2;while(seen.has(id))id=(base.slice(0,58)+'-'+n++).slice(0,63)}
  x.id=id;seen.add(id)});
 const seenSlug=new Set();
 items.forEach(x=>{let slug=(x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'produk');
  if(seenSlug.has(slug))slug=slug+'-'+x.id.slice(-6);seenSlug.add(slug);x.slug=slug});
 return items.sort((a,b)=>b.pin-a.pin)}
function buildTeamMain(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 let bizWa=String(st.wa||'').replace(/[^0-9]/g,'');if(bizWa.length<9||bizWa.length>15)bizWa='';
 const items=teamItems(db);
 const main=doc.createElement('main');main.className='cms-tim-main';
 main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' › '));const _bcCur=doc.createElement('span');_bcCur.textContent='Tim Kami';_bcCur.className='cms-breadcrumb-current';_bcCur.setAttribute('aria-current','page');_bcCur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcCur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent='Tim Kami';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Orang-orang di balik '+site+' — kenalan dengan tim yang melayani Anda.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 20px');main.appendChild(sub);
 const tools=doc.createElement('div');
 tools.setAttribute('style','display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px');
 const q=doc.createElement('input');q.id='cmsTimQ';q.type='search';
 q.placeholder='Cari nama / jabatan…';q.setAttribute('aria-label','Cari anggota tim');
 q.setAttribute('style','flex:1 1 200px;min-width:min(200px,100%);box-sizing:border-box;padding:13px 16px;font-size:16px;min-height:48px;border:0;border-radius:14px;font:inherit;background:#eef3f8;color:#16233c');
 tools.appendChild(q);
 const cats=[...new Set(items.map(x=>x.cat).filter(Boolean))];
 const sel=doc.createElement('select');sel.id='cmsTimCat';sel.setAttribute('aria-label','Divisi tim');
 sel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['','Semua divisi · '+items.length+' hasil'],...cats.map(c=>[c,c+' · '+items.filter(x=>x.cat===c).length+' hasil'])].forEach(([v,l])=>{
  const o=doc.createElement('option');o.value=v;o.textContent=l;sel.appendChild(o)});
 tools.appendChild(labeledField(doc,'Divisi',sel,'flex:1 1 260px;min-width:min(260px,100%)'));main.appendChild(tools);
 const _fhTim=doc.createElement('p');_fhTim.id='cmsTimFilterHint';_fhTim.className='cms-filter-hint';
 _fhTim.textContent='Angka menunjukkan jumlah hasil.';
 _fhTim.setAttribute('style','color:#4d5f7d;font-size:13px;line-height:1.55;margin:0 0 8px');main.appendChild(_fhTim);
 const count=doc.createElement('p');count.id='cmsTimCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
 count.setAttribute('style','color:#4d5f7d;font-size:14px;margin:0 0 16px');main.appendChild(count);
 const grid=doc.createElement('div');grid.id='cmsTimGrid';
 grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:16px');
 items.forEach(x=>{
  const card=doc.createElement('article');
  card.className='cms-tim-item'+(x.pin?' cms-tim-item-pin':'');
  card.id=x.id;card.dataset.cat=x.cat;
  card.dataset.search=(x.name+' '+x.role+' '+x.cat+' '+x.bio+' '+x.exp+(x.pin?' unggulan':'')).toLowerCase();
  card.setAttribute('style','padding:26px 24px;border:1px solid '+(x.pin?'#f2b705':'#e3e8f2')+';border-radius:22px;background:#fff;box-shadow:none;box-sizing:border-box;text-align:center');
  const photo=articleImage(db,x.imgId);
  if(photo){const im=doc.createElement('img');im.className='cms-tim-photo';
   im.src=photo.src;im.alt=photo.alt||('Foto '+x.name);im.loading='lazy';im.decoding='async';
   im.setAttribute('style','width:96px;height:96px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 14px');
   card.appendChild(im)}
  else{const ini=doc.createElement('span');ini.className='cms-tim-initial';
   ini.textContent=x.name.trim().split(/\s+/).slice(0,2).map(w=>w.charAt(0)).join('').toUpperCase()||'T';
   ini.setAttribute('aria-hidden','true');
   ini.setAttribute('style','width:96px;height:96px;border-radius:50%;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);display:grid;place-items:center;font-weight:900;font-size:32px;margin:0 auto 14px');
   card.appendChild(ini)}
  if(x.cat||x.pin){const bd=doc.createElement('span');bd.className='cms-tim-badge';
   bd.textContent=(x.pin?'Unggulan':'')+(x.pin&&x.cat?' · ':'')+x.cat;
   bd.setAttribute('style','display:inline-block;padding:5px 11px;border-radius:12px;background:#fff3c4;color:#7a5c00;font-size:12px;font-weight:900;margin:0 0 8px');
   card.appendChild(bd)}
  const nm=doc.createElement('b');nm.className='cms-tim-name';nm.textContent=x.name;
  nm.setAttribute('style','display:block;color:#0b1e3f;font-size:19px;line-height:1.35');card.appendChild(nm);
  const rl=doc.createElement('p');rl.className='cms-tim-role';rl.textContent=x.role;
  rl.setAttribute('style','color:#7a5c00;font-weight:800;margin:4px 0 0');card.appendChild(rl);
  if(x.exp){const ex=doc.createElement('p');ex.className='cms-tim-exp';ex.textContent=x.exp;
   ex.setAttribute('style','color:#4d5f7d;font-size:13px;margin:4px 0 0');card.appendChild(ex)}
  if(x.bio){const bp=doc.createElement('p');bp.className='cms-tim-bio';bp.textContent=x.bio;
   bp.setAttribute('style','color:#47597a;line-height:1.65;margin:12px 0 0;font-size:14px');card.appendChild(bp)}
  const acts=doc.createElement('div');
  acts.setAttribute('style','display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:16px');
  const waNum=x.wa||bizWa;
  if(waNum){const a=doc.createElement('a');a.className='cms-tim-wa';
   a.href='https://wa.me/'+waNum+'?text='+encodeURIComponent(x.wa
    ?'Halo '+x.name+', saya melihat profil Anda di situs '+site+'.'
    :'Halo '+site+', saya mau terhubung dengan '+x.name+' ('+x.role+').');
   a.target='_blank';a.rel='noopener noreferrer';a.textContent='💬 Chat via WhatsApp';
   a.setAttribute('style','padding:10px 16px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;font-size:14px;box-sizing:border-box');
   acts.appendChild(a)}
  if(x.email){const a=doc.createElement('a');a.className='cms-tim-email';
   a.href='mailto:'+x.email;a.textContent='✉ Email';
   a.setAttribute('style','padding:10px 16px;border-radius:12px;background:#eef3ff;color:#0b1e3f;font-weight:800;text-decoration:none;font-size:14px;box-sizing:border-box');
   acts.appendChild(a)}
  if(x.web){const a=doc.createElement('a');a.className='cms-tim-web';
   a.href=x.web;a.target='_blank';a.rel='noopener noreferrer me';a.textContent='🔗 Profil';
   a.setAttribute('style','padding:10px 16px;border-radius:12px;background:#fff3c4;color:#7a5c00;font-weight:800;text-decoration:none;font-size:14px;box-sizing:border-box');
   acts.appendChild(a)}
  if(acts.children.length)card.appendChild(acts);
  grid.appendChild(card)});
 main.appendChild(grid);
 const empty=doc.createElement('p');empty.id='cmsTimEmpty';
 empty.textContent=items.length?'Tidak ada anggota tim — coba kata atau divisi lain.'
  :'Tim kami akan segera diperkenalkan di sini.';
 empty.setAttribute('style','display:'+(items.length?'none':'block')+';color:#4d5f7d;background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:28px;text-align:center');
 main.appendChild(empty);
 return main;
}

/* ===== fix203 Opini /opini + Tim Redaksi /redaksi publik ===== */
function opiniItems(db){
 return publishedArticles(db||{}).filter(x=>x&&(x.kind==='opini'||x.cat==='Opini'))}
function redaksiItems(db){
 return teamItems(db||{}).filter(x=>/redaksi/i.test(String(x.role||'')+' '+(x.cat||'')))}
function replaceMain(doc,main){
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();});
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');
  if(h&&h.length>1&&!doc.getElementById(h.slice(1)))a.setAttribute('href',CMS_BASE+h);});
}
function pageHead(doc,title,desc,path){
 const site=brandName();const url=location.origin+path;
 const ti=doc.querySelector('title');if(ti)ti.textContent=title+' — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content',desc);
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 syncSocialMeta(doc,ti?ti.textContent:'',desc,url);
 return site}
function buildOpiniMain(doc,db){
 const site=brandName();const items=opiniItems(db);
 const main=doc.createElement('main');main.className='cms-opini-main';
 main.setAttribute('style','max-width:960px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' › '));
 const cur=doc.createElement('span');cur.textContent='Opini';cur.className='cms-breadcrumb-current';
 cur.setAttribute('aria-current','page');
 cur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(cur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent='Opini';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');
 main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Pandangan dan gagasan dari tim '+site+'.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 24px');main.appendChild(sub);
 if(!items.length){
  const empty=doc.createElement('p');empty.className='cms-opini-empty';
  empty.textContent='Opini pertama akan segera tampil di sini.';
  empty.setAttribute('style','color:#4d5f7d;background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:28px;text-align:center');
  main.appendChild(empty);return main}
 const grid=doc.createElement('div');grid.className='cms-opini-grid';
 grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:16px');
 items.forEach(x=>{
  const card=doc.createElement('article');card.className='cms-opini-item';
  card.setAttribute('style','padding:26px 24px;border:1px solid #e3e8f2;border-radius:22px;background:#fff;box-shadow:none;box-sizing:border-box');
  const badge=doc.createElement('span');badge.textContent='OPINI';
  badge.setAttribute('style','display:inline-block;padding:5px 11px;border-radius:12px;background:#fff3c4;color:#7a5c00;font-size:12px;font-weight:900;margin:0 0 10px');
  card.appendChild(badge);
  const t=doc.createElement('a');t.href=CMS_BASE+String(x.slug||'').replace(/^\/+/,'');
  t.textContent=x.t||'';
  t.setAttribute('style','display:block;font-size:20px;line-height:1.35;color:#0b1e3f;font-weight:800;text-decoration:none');
  card.appendChild(t);
  const meta=doc.createElement('p');
  meta.textContent=[x.author?'oleh '+x.author:'',x.d||''].filter(Boolean).join(' · ');
  meta.setAttribute('style','color:#7a5c00;font-weight:800;font-size:13px;margin:8px 0 0');
  if(meta.textContent)card.appendChild(meta);
  const ex=doc.createElement('p');
  ex.textContent=String(x.meta||x.body||'').replace(/\s+/g,' ').slice(0,220);
  ex.setAttribute('style','color:#47597a;line-height:1.65;margin:10px 0 0;font-size:14px');
  card.appendChild(ex);
  const more=doc.createElement('a');more.href=t.href;more.textContent='Baca opini →';
  more.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;color:#7a5c00;font-weight:900;text-decoration:none;margin-top:8px');
  card.appendChild(more);grid.appendChild(card)});
 main.appendChild(grid);return main}
function applyOpiniToDoc(doc,db){
 const site=pageHead(doc,'Opini','Pandangan dan gagasan dari tim '+brandName()+'.','/opini');
 replaceMain(doc,buildOpiniMain(doc,db||{}))}
function buildRedaksiMain(doc,db){
 const site=brandName();const items=redaksiItems(db);
 const main=doc.createElement('main');main.className='cms-redaksi-main';
 main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' › '));
 const cur=doc.createElement('span');cur.textContent='Tim Redaksi';cur.className='cms-breadcrumb-current';
 cur.setAttribute('aria-current','page');
 cur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(cur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent='Tim Redaksi';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');
 main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Orang-orang yang menulis dan menyunting berita di '+site+'.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 24px');main.appendChild(sub);
 if(!items.length){
  const empty=doc.createElement('p');empty.className='cms-redaksi-empty';
  empty.textContent='Tim redaksi akan segera diperkenalkan di sini.';
  empty.setAttribute('style','color:#4d5f7d;background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:28px;text-align:center');
  main.appendChild(empty);return main}
 const grid=doc.createElement('div');grid.className='cms-redaksi-grid';
 grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:16px');
 items.forEach(x=>{
  const card=doc.createElement('article');card.className='cms-redaksi-item';card.id=x.id;
  card.setAttribute('style','padding:26px 24px;border:1px solid #e3e8f2;border-radius:22px;background:#fff;box-shadow:none;box-sizing:border-box;text-align:center');
  const photo=articleImage(db,x.imgId);
  if(photo){const im=doc.createElement('img');im.className='cms-redaksi-photo';
   im.src=photo.src;im.alt=photo.alt||('Foto '+x.name);im.loading='lazy';im.decoding='async';
   im.setAttribute('style','width:96px;height:96px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 14px');
   card.appendChild(im)}
  else{const ini=doc.createElement('span');ini.className='cms-redaksi-initial';
   ini.textContent=x.name.trim().split(/\s+/).slice(0,2).map(w=>w.charAt(0)).join('').toUpperCase()||'R';
   ini.setAttribute('aria-hidden','true');
   ini.setAttribute('style','width:96px;height:96px;border-radius:50%;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);display:grid;place-items:center;font-weight:900;font-size:32px;margin:0 auto 14px');
   card.appendChild(ini)}
  const nm=doc.createElement('b');nm.className='cms-redaksi-name';nm.textContent=x.name;
  nm.setAttribute('style','display:block;color:#0b1e3f;font-size:19px;line-height:1.35');card.appendChild(nm);
  const rl=doc.createElement('p');rl.className='cms-redaksi-role';rl.textContent=x.role;
  rl.setAttribute('style','color:#7a5c00;font-weight:800;margin:4px 0 0');card.appendChild(rl);
  if(x.bio){const bp=doc.createElement('p');bp.className='cms-redaksi-bio';bp.textContent=x.bio;
   bp.setAttribute('style','color:#47597a;line-height:1.65;margin:12px 0 0;font-size:14px');card.appendChild(bp)}
  grid.appendChild(card)});
 main.appendChild(grid);return main}
function applyRedaksiToDoc(doc,db){
 pageHead(doc,'Tim Redaksi','Orang-orang yang menulis dan menyunting berita di '+brandName()+'.','/redaksi');
 replaceMain(doc,buildRedaksiMain(doc,db||{}))}

/* ===== fix204 Kursus /kursus publik: daftar dari API server,
   checkout order pending, materi peserta, progres + sertifikat. */
function csrfCookie(){const m=document.cookie.match(new RegExp('(?:^|;\\s*)(?:masaan_csrf|'+'ak'+'sara_csrf)=([^;]+)'));return m?decodeURIComponent(m[1]):''}
async function apiJson(path,opts){
 const r=await fetch(path,Object.assign({credentials:'same-origin',
  headers:{'content-type':'application/json','x-csrf-token':csrfCookie()}},opts||{}));
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(j.error||('HTTP '+r.status));return j}
function buildKursusMain(doc){
 const main=doc.createElement('main');main.className='cms-kursus-main';
 main.setAttribute('style','max-width:960px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%');
 const h1=doc.createElement('h1');h1.textContent='Kursus';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);margin:10px 0 8px;color:#0b1e3f');main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Belajar bertahap per modul. Kursus berbayar terbuka sesudah pembayaran lunas; materi terkunci hanya untuk peserta.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65');main.appendChild(sub);
 let box=doc.createElement('div');box.className='cms-kursus-list';
 box.textContent='Memuat kursus…';main.appendChild(box);
 if(doc!==document)return main;
 apiJson('/api/courses').then(async j=>{
  const liveBox=document.querySelector('.cms-kursus-list');if(liveBox)box=liveBox;
  const courses=j.courses||[];box.textContent='';
  if(!courses.length){box.textContent='Kursus pertama akan segera tampil di sini.';return}
  for(const c of courses){
   const card=doc.createElement('article');card.className='cms-kursus-item';
   card.setAttribute('style','padding:26px 24px;border:1px solid #e3e8f2;border-radius:22px;background:#fff;margin:0 0 16px;box-shadow:none');
   const t=doc.createElement('h2');t.textContent=c.title;t.style.margin='0 0 8px';card.appendChild(t);
   const ex=doc.createElement('p');ex.textContent=c.excerpt||'';card.appendChild(ex);
   const price=doc.createElement('p');
   price.innerHTML='<b>'+(Number(c.price)>0?'Rp'+Number(c.price).toLocaleString('id-ID'):'Gratis')+'</b>';card.appendChild(price);
   const detail=doc.createElement('div');detail.className='cms-kursus-detail';card.appendChild(detail);
   const btn=doc.createElement('button');btn.type='button';btn.className='cms-kursus-open';
   btn.textContent='Lihat Modul & Materi';
   btn.setAttribute('style','min-height:44px;padding:10px 18px;border:0;border-radius:14px;background:#0b1e3f;color:#ffd23f;font-weight:800;cursor:pointer');
   btn.onclick=async()=>{
    detail.textContent='Memuat materi…';
    try{
     const d=await apiJson('/api/courses/'+c.id+'/lessons');
     detail.textContent='';
     const prog=doc.createElement('p');
     prog.textContent='Progres: '+d.progress.completed+'/'+d.progress.total+' ('+d.progress.percent+'%)'+(d.enrolled?' · Anda peserta':'');
     detail.appendChild(prog);
     (d.modules||[]).forEach(m=>{const mh=doc.createElement('h3');mh.textContent=m.title;detail.appendChild(mh)});
     (d.lessons||[]).forEach(l=>{
      const row=doc.createElement('div');
      row.setAttribute('style','padding:14px;border:1px solid #e3e8f2;border-radius:16px;margin:8px 0');
      const lt=doc.createElement('b');lt.textContent=l.title+(l.locked?' 🔒':'');row.appendChild(lt);
      if(!l.locked){
       const lb=doc.createElement('p');lb.textContent=l.body||'';row.appendChild(lb);
       if(l.video_url){const va=doc.createElement('a');va.href=l.video_url;va.target='_blank';
        va.rel='noopener noreferrer';va.textContent='Tonton video materi';row.appendChild(va)}
       const done=doc.createElement('button');done.type='button';
       done.textContent=l.completed?'Selesai ✓':'Tandai selesai';
       done.onclick=async()=>{try{const r=await apiJson('/api/lessons/'+l.id+'/progress',
         {method:'POST',body:JSON.stringify({completed:true})});
         done.textContent='Selesai ✓';
         prog.textContent='Progres: '+r.progress.completed+'/'+r.progress.total+' ('+r.progress.percent+'%)'
          +(r.certificate?' · Sertifikat: '+r.certificate.code:'')}
        catch(e){alert(e.message)}};
       row.appendChild(done)}
      detail.appendChild(row)});
     if(!d.enrolled&&Number(c.price)>0){
      const buy=doc.createElement('button');buy.type='button';buy.textContent='Checkout Kursus';
      buy.setAttribute('style','min-height:44px;padding:10px 18px;border:0;border-radius:14px;background:#7a5c00;color:#fff;font-weight:800;cursor:pointer');
      buy.onclick=async()=>{try{const r=await apiJson('/api/checkout',
        {method:'POST',body:JSON.stringify({items:[{type:'course',id:c.id,qty:1}]})});
        alert(r.note||'Order dibuat');
        if(r.payment&&r.payment.checkout_url)location.href=r.payment.checkout_url}
       catch(e){alert(e.message+' — masuk dulu lewat dashboard bila belum login.')}};
      detail.appendChild(buy)}
     if(!d.enrolled&&Number(c.price)===0){
      const join=doc.createElement('button');join.type='button';join.textContent='Daftar Gratis';
      join.onclick=async()=>{try{await apiJson('/api/enrollments',
        {method:'POST',body:JSON.stringify({course_id:c.id})});btn.click()}
       catch(e){alert(e.message)}};
      detail.appendChild(join)}
    }catch(e){detail.textContent=e.message}};
   card.appendChild(btn);box.appendChild(card)}
 }).catch(e=>{box.textContent='Kursus belum bisa dimuat: '+e.message});
 return main}
function injectKursusControls(){
 if(!window.__cmsKursus)return;
 const old=document.querySelector('.cms-kursus-main');
 if(old&&!old.dataset.live){const fresh=buildKursusMain(document);
  fresh.dataset.live='1';old.replaceWith(fresh)}}
function applyKursusToDoc(doc,db){
 pageHead(doc,'Kursus','Kursus online '+brandName()+': modul, materi, progres, dan sertifikat.','/kursus');
 replaceMain(doc,buildKursusMain(doc))}
function applyTeamToDoc(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const items=teamItems(db||{});
 const url=location.origin+'/tim';
 const ti=doc.querySelector('title');if(ti)ti.textContent='Tim Kami — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content','Kenalan dengan tim '+site+' — nama, jabatan, dan keahlian orang-orang yang melayani Anda.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url);
 if(items.length){const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='tim-schema';
  ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'ItemList',
   name:'Tim Kami — '+site,url:url,
   itemListElement:items.map((x,i)=>{const ph=articleImage(db,x.imgId);
    return{'@type':'ListItem',position:i+1,
     item:Object.assign({'@type':'Person',name:x.name,jobTitle:x.role,
      worksFor:{'@type':'Organization',name:site,url:location.origin+'/'}},
      x.bio?{description:x.bio}:{},
      x.email?{email:x.email}:{},
      x.web?{sameAs:[x.web]}:{},
      ph&&/^https:\/\//i.test(ph.src)?{image:ph.src}:{})}})}).replace(/</g,'\\u003c');
  doc.head.appendChild(ld)}
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const main=buildTeamMain(doc,db||{});
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');if(h&&h.length>1&&!document.getElementById(h.slice(1)))a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}
function injectTeamControls(){
 const q=document.getElementById('cmsTimQ'),sel=document.getElementById('cmsTimCat');
 if(!q||q.dataset.cmsBound)return;q.dataset.cmsBound='1';
 try{const p=new URLSearchParams(location.search);
  if(p.get('q'))q.value=p.get('q').slice(0,100);
  if(p.get('kategori')&&sel)sel.value=p.get('kategori')}catch(e){}
 const apply=(syncUrl)=>{
  const needle=q.value.trim().toLowerCase(),cat=sel?sel.value:'';
  let shown=0;
  document.querySelectorAll('.cms-tim-item').forEach(item=>{
   const ok=(!needle||item.dataset.search.includes(needle))&&(!cat||item.dataset.cat===cat);
   item.style.display=ok?'':'none';if(ok)shown++});
  const _all=[...document.querySelectorAll('.cms-tim-item')];
  if(sel)[...sel.options].forEach(o=>{
   const n=_all.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(!o.value||c.dataset.cat===o.value)).length;
   o.textContent=(o.value||'Semua divisi')+' · '+n+' hasil';o.dataset.count=n});
  const count=document.getElementById('cmsTimCount');
  if(count)count.textContent=shown+' dari '+_all.length+' anggota tim tampil';
  const empty=document.getElementById('cmsTimEmpty');
  if(empty)empty.style.display=shown?'none':'block';
  if(syncUrl){try{const u=new URL(location.href);
   if(q.value.trim())u.searchParams.set('q',q.value.trim().slice(0,100));else u.searchParams.delete('q');
   if(sel&&sel.value)u.searchParams.set('kategori',sel.value);else u.searchParams.delete('kategori');
   history.replaceState(null,'',u)}catch(e){}}
 };
 q.addEventListener('input',()=>apply(true));
 if(sel)sel.addEventListener('change',()=>apply(true));
 apply(false);
}

/* ===== Portofolio publik /portofolio: proyek & hasil kerja terkelola
   dari menu Portofolio admin. Kartu foto melengkung lembut, klien,
   lokasi, tahun, cerita, hasil, tombol lihat proyek + tanya WhatsApp,
   cari + saring kategori, schema CreativeWork. Item Sembunyi tidak
   tampil; tautan proyek hanya http/https utuh. ===== */
function portfolioItems(db){
 const items=((db&&db.portfolio)||[]).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)
  &&x.status!=='Sembunyi'&&String(x.title||'').trim())
  .map(x=>{const web=String(x.web||'').replace(/[\u0000-\u0020\u007f]/g,'').trim().slice(0,300);
   const y=Math.round(Number(x.year));
   return{id:String(x.id||''),title:String(x.title).trim().slice(0,160),
   cat:String(x.cat||'').trim().slice(0,80),client:String(x.client||'').trim().slice(0,100),
   loc:String(x.loc||'').trim().slice(0,100),
   year:Number.isFinite(y)&&y>=1900&&y<=2100?y:0,
   desc:String(x.desc||'').trim().slice(0,1200),result:String(x.result||'').trim().slice(0,300),
   imgId:/^[a-z0-9][a-z0-9-]{3,63}$/.test(String(x.imgId||''))?String(x.imgId):'',
   web:/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(web)?web:'',
   pin:x.pin===1||x.pin===true||x.pin==='1'?1:0}});
 const seen=new Set();
 items.forEach(x=>{let id=/^[a-z0-9][a-z0-9-]{3,63}$/.test(x.id)?x.id:'';
  if(!id||seen.has(id)){const base=('porto-'+x.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50)).slice(0,63);
   id=base;let n=2;while(seen.has(id))id=(base.slice(0,58)+'-'+n++).slice(0,63)}
  x.id=id;seen.add(id)});
 const seenSlug=new Set();
 items.forEach(x=>{let slug=(x.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'portofolio');
  if(seenSlug.has(slug))slug=slug+'-'+x.id.slice(-6);seenSlug.add(slug);x.slug=slug});
 return items.sort((a,b)=>b.pin-a.pin)}
function buildPortfolioMain(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 let bizWa=String(st.wa||'').replace(/[^0-9]/g,'');if(bizWa.length<9||bizWa.length>15)bizWa='';
 const items=portfolioItems(db);
 const main=doc.createElement('main');main.className='cms-porto-main';
 main.setAttribute('style','max-width:1140px;margin:0 auto;padding:36px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
 bc.setAttribute('style','font-size:14px;color:#4d5f7d');
 const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
 b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');bc.appendChild(b1);
 bc.appendChild(doc.createTextNode(' › '));const _bcCur=doc.createElement('span');_bcCur.textContent='Portofolio';_bcCur.className='cms-breadcrumb-current';_bcCur.setAttribute('aria-current','page');_bcCur.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcCur);main.appendChild(bc);
 const h1=doc.createElement('h1');h1.textContent='Portofolio';
 h1.setAttribute('style','font-size:clamp(30px,5vw,46px);line-height:1.1;margin:10px 0 8px;color:#0b1e3f');main.appendChild(h1);
 const sub=doc.createElement('p');
 sub.textContent='Hasil kerja nyata '+site+' — proyek yang sudah selesai dan dipercaya klien.';
 sub.setAttribute('style','color:#4d5f7d;line-height:1.65;margin:0 0 20px');main.appendChild(sub);
 const tools=doc.createElement('div');
 tools.setAttribute('style','display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px');
 const q=doc.createElement('input');q.id='cmsPortoQ';q.type='search';
 q.placeholder='Cari proyek / klien / lokasi…';q.setAttribute('aria-label','Cari proyek portofolio');
 q.setAttribute('style','flex:1 1 200px;min-width:min(200px,100%);box-sizing:border-box;padding:13px 16px;font-size:16px;min-height:48px;border:0;border-radius:14px;font:inherit;background:#eef3f8;color:#16233c');
 tools.appendChild(q);
 const cats=[...new Set(items.map(x=>x.cat).filter(Boolean))];
 const sel=doc.createElement('select');sel.id='cmsPortoCat';sel.setAttribute('aria-label','Kategori portofolio');
 sel.setAttribute('style','box-sizing:border-box;max-width:100%;min-width:0;padding:13px 16px;border:0;border-radius:14px;font:inherit;font-size:16px;min-height:48px;background:#eef3f8;color:#16233c');
 [['','Semua kategori · '+items.length+' hasil'],...cats.map(c=>[c,c+' · '+items.filter(x=>x.cat===c).length+' hasil'])].forEach(([v,l])=>{
  const o=doc.createElement('option');o.value=v;o.textContent=l;sel.appendChild(o)});
 tools.appendChild(labeledField(doc,'Kategori',sel,'flex:1 1 260px;min-width:min(260px,100%)'));main.appendChild(tools);
 const _fhPorto=doc.createElement('p');_fhPorto.id='cmsPortoFilterHint';_fhPorto.className='cms-filter-hint';
 _fhPorto.textContent='Angka menunjukkan jumlah hasil.';
 _fhPorto.setAttribute('style','color:#4d5f7d;font-size:13px;line-height:1.55;margin:0 0 8px');main.appendChild(_fhPorto);
 const count=doc.createElement('p');count.id='cmsPortoCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
 count.setAttribute('style','color:#4d5f7d;font-size:14px;margin:0 0 16px');main.appendChild(count);
 const grid=doc.createElement('div');grid.id='cmsPortoGrid';
 grid.setAttribute('style','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:16px');
 items.forEach(x=>{
  const card=doc.createElement('article');
  card.className='cms-porto-item'+(x.pin?' cms-porto-item-pin':'');
  card.id=x.id;card.dataset.cat=x.cat;
  card.dataset.search=(x.title+' '+x.cat+' '+x.client+' '+x.loc+' '+(x.year||'')+' '+x.desc+' '+x.result+(x.pin?' unggulan':'')).toLowerCase();
  card.setAttribute('style','padding:24px;border:1px solid '+(x.pin?'#f2b705':'#e3e8f2')+';border-radius:22px;background:#fff;box-shadow:none;box-sizing:border-box;overflow:hidden');
  const photo=articleImage(db,x.imgId);
  if(photo){const im=doc.createElement('img');im.className='cms-porto-photo';
   im.src=photo.src;im.alt=photo.alt||('Foto proyek '+x.title);im.loading='lazy';im.decoding='async';
   im.setAttribute('style','width:calc(100% + 48px);height:200px;object-fit:cover;display:block;margin:-24px -24px 18px;border-radius:22px 22px 0 0');
   card.appendChild(im)}
  else{const ini=doc.createElement('span');ini.className='cms-porto-initial';
   ini.textContent='🏆';ini.setAttribute('aria-hidden','true');
   ini.setAttribute('style','width:72px;height:72px;border-radius:22px;background:#fff3c4;display:grid;place-items:center;font-size:34px;margin:0 0 14px');
   card.appendChild(ini)}
  if(x.cat||x.pin){const bd=doc.createElement('span');bd.className='cms-porto-badge';
   bd.textContent=(x.pin?'Unggulan':'')+(x.pin&&x.cat?' · ':'')+x.cat;
   bd.setAttribute('style','display:inline-block;padding:5px 11px;border-radius:12px;background:#fff3c4;color:#7a5c00;font-size:12px;font-weight:900;margin:0 0 8px');
   card.appendChild(bd)}
  const nm=doc.createElement('b');nm.className='cms-porto-title';nm.textContent=x.title;
  nm.setAttribute('style','display:block;color:#0b1e3f;font-size:19px;line-height:1.35');card.appendChild(nm);
  const meta=[x.client,x.loc,x.year?String(x.year):''].filter(Boolean).join(' · ');
  if(meta){const mp=doc.createElement('p');mp.className='cms-porto-meta';mp.textContent=meta;
   mp.setAttribute('style','color:#7a5c00;font-weight:800;margin:6px 0 0;font-size:14px');card.appendChild(mp)}
  if(x.desc){const dp=doc.createElement('p');dp.className='cms-porto-desc';dp.textContent=x.desc;
   dp.setAttribute('style','color:#47597a;line-height:1.65;margin:10px 0 0;font-size:14px');card.appendChild(dp)}
  if(x.result){const rp=doc.createElement('p');rp.className='cms-porto-result';rp.textContent='✓ '+x.result;
   rp.setAttribute('style','color:#14532d;background:#eaf7ee;border-radius:14px;padding:10px 14px;line-height:1.55;margin:12px 0 0;font-size:14px;font-weight:700');card.appendChild(rp)}
  const acts=doc.createElement('div');
  acts.setAttribute('style','display:flex;gap:8px;flex-wrap:wrap;margin-top:16px');
  if(x.web){const a=doc.createElement('a');a.className='cms-porto-web';
   a.href=x.web;a.target='_blank';a.rel='noopener noreferrer';a.textContent='🔗 Lihat Proyek';
   a.setAttribute('style','padding:10px 16px;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;font-size:14px;box-sizing:border-box');
   acts.appendChild(a)}
  if(bizWa){const a=doc.createElement('a');a.className='cms-porto-wa';
   a.href='https://wa.me/'+bizWa+'?text='+encodeURIComponent('Halo '+site+', saya melihat portofolio "'+x.title+'" dan mau tanya-tanya dulu.');
   a.target='_blank';a.rel='noopener noreferrer';a.textContent='💬 Tanya via WhatsApp';
   a.setAttribute('style','padding:10px 16px;border-radius:999px;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;font-size:14px;box-sizing:border-box');
   acts.appendChild(a)}
  if(acts.children.length)card.appendChild(acts);
  grid.appendChild(card)});
 main.appendChild(grid);
 const empty=doc.createElement('p');empty.id='cmsPortoEmpty';
 empty.textContent=items.length?'Tidak ada proyek — coba kata atau kategori lain.'
  :'Portofolio kami akan segera ditampilkan di sini.';
 empty.setAttribute('style','display:'+(items.length?'none':'block')+';color:#4d5f7d;background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:28px;text-align:center');
 main.appendChild(empty);
 return main;
}
function applyPortfolioToDoc(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const items=portfolioItems(db||{});
 const url=location.origin+'/portofolio';
 const ti=doc.querySelector('title');if(ti)ti.textContent='Portofolio — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content','Portofolio hasil kerja '+site+' — proyek selesai, klien, lokasi, dan capaian nyata.');
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 const can=doc.createElement('link');can.rel='canonical';can.href=url;doc.head.appendChild(can);
 syncSocialMeta(doc,ti?ti.textContent:'',md.getAttribute('content')||'',url);
 if(items.length){const ld=doc.createElement('script');ld.type='application/ld+json';ld.dataset.cmsPlugin='portofolio-schema';
  ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'ItemList',
   name:'Portofolio — '+site,url:url,
   itemListElement:items.map((x,i)=>{const ph=articleImage(db,x.imgId);
    return{'@type':'ListItem',position:i+1,
     item:Object.assign({'@type':'CreativeWork',name:x.title,
      creator:{'@type':'Organization',name:site,url:location.origin+'/'}},
      x.desc?{description:x.desc}:{},
      x.cat?{genre:x.cat}:{},
      x.year?{dateCreated:String(x.year)}:{},
      x.loc?{contentLocation:{'@type':'Place',name:x.loc}}:{},
      x.client?{sourceOrganization:{'@type':'Organization',name:x.client}}:{},
      x.web?{url:x.web}:{},
      ph&&/^https:\/\//i.test(ph.src)?{image:ph.src}:{})}})}).replace(/</g,'\\u003c');
  doc.head.appendChild(ld)}
 const ads=doc.querySelector('[data-cms-plugin="adsense-slot"]');
 const main=buildPortfolioMain(doc,db||{});
 if(ads)main.appendChild(ads);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  const h=a.getAttribute('href');if(h&&h.length>1&&!document.getElementById(h.slice(1)))a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
}
function injectPortfolioControls(){
 const q=document.getElementById('cmsPortoQ'),sel=document.getElementById('cmsPortoCat');
 if(!q||q.dataset.cmsBound)return;q.dataset.cmsBound='1';
 try{const p=new URLSearchParams(location.search);
  if(p.get('q'))q.value=p.get('q').slice(0,100);
  if(p.get('kategori')&&sel)sel.value=p.get('kategori')}catch(e){}
 const apply=(syncUrl)=>{
  const needle=q.value.trim().toLowerCase(),cat=sel?sel.value:'';
  let shown=0;
  document.querySelectorAll('.cms-porto-item').forEach(item=>{
   const ok=(!needle||item.dataset.search.includes(needle))&&(!cat||item.dataset.cat===cat);
   item.style.display=ok?'':'none';if(ok)shown++});
  const _all=[...document.querySelectorAll('.cms-porto-item')];
  if(sel)[...sel.options].forEach(o=>{
   const n=_all.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(!o.value||c.dataset.cat===o.value)).length;
   o.textContent=(o.value||'Semua kategori')+' · '+(n?n+' hasil':(o.value?'tidak ada':'0 hasil'));o.disabled=n===0&&!o.selected&&!!o.value;o.dataset.count=n});
  const count=document.getElementById('cmsPortoCount');
  if(count)count.textContent=shown+' dari '+_all.length+' proyek tampil';
  const empty=document.getElementById('cmsPortoEmpty');
  if(empty)empty.style.display=shown?'none':'block';
  if(syncUrl){try{const u=new URL(location.href);
   if(q.value.trim())u.searchParams.set('q',q.value.trim().slice(0,100));else u.searchParams.delete('q');
   if(sel&&sel.value)u.searchParams.set('kategori',sel.value);else u.searchParams.delete('kategori');
   history.replaceState(null,'',u)}catch(e){}}
 };
 q.addEventListener('input',()=>apply(true));
 if(sel)sel.addEventListener('change',()=>apply(true));
 apply(false);
}

/* ===== Keranjang katalog: milik pengunjung, kunci terpisah dari data
   CMS agar backup/restore admin tidak menyentuhnya. Isi selalu
   divalidasi ulang ke katalog hidup: item terhapus/sembunyi/Habis
   dibuang, harga mengikuti harga sekarang, jumlah dijepit 1-99,
   maks 50 baris. Checkout = satu pesan WhatsApp berisi semua item. */
const CART_KEY='cmsMasaanCartV1';
function readCartRaw(){try{const v=JSON.parse(localStorage.getItem(CART_KEY)||'null');
 return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch(e){return{}}}
function cartLines(db){
 const byId=new Map(catalogItems(db||{}).filter(x=>x.stock!=='Habis').map(x=>[x.id,x]));
 const raw=readCartRaw(),lines=[];
 Object.entries(raw).slice(0,200).forEach(([id,qty])=>{
  const item=byId.get(String(id));if(!item||lines.length>=50)return;
  const q=Math.min(bookingMaxQty(item),Math.max(1,Math.round(Number(qty)||0)));
  if(q>=1)lines.push({item,qty:q,subtotal:(item.promo||item.price)*q})});
 return lines}
function saveCartLines(lines){try{const o={};lines.slice(0,50).forEach(l=>{o[l.item.id]=l.qty});
 localStorage.setItem(CART_KEY,JSON.stringify(o))}catch(e){}}
/* fix164 status buka keranjang satu sumber untuk SEMUA toggle
   (header, bar, detail): aria-expanded + aria-label + teks
   bar/detail sinkron seketika. Saat panel terbuka toggle lain
   BUKAN tombol tutup kedua: teksnya "Keranjang Terbuka" dan
   kliknya menuju panel; satu-satunya tombol tutup eksplisit
   adalah × Tutup sticky di panel (Escape tetap bisa). Header
   mempertahankan jumlah item pada labelnya. */
function syncCartToggles(){
 const panel=document.getElementById('cmsCartPanel');
 const btns=[...document.querySelectorAll('[data-cart-open]')];
 if(!panel||!btns.length)return false;
 const open=!panel.hidden;
 const hd=document.querySelector('header.site,header'),bar=document.getElementById('cmsCartBar');
 const offset=(hd?hd.getBoundingClientRect().height:0)+(bar?bar.getBoundingClientRect().height:0)+18;
 const r=panel.getBoundingClientRect();
 const at=r.top<=offset+80&&r.bottom>offset;
 const above=r.bottom<=offset;
 btns.forEach(btn=>{
  btn.setAttribute('aria-expanded',open?'true':'false');
  btn.setAttribute('aria-controls','cmsCartPanel');
  if(btn.classList.contains('cms-header-cart')){
   const c=btn.querySelector('.cms-header-cart-count');
   const count=c?Math.max(0,Math.round(Number(c.textContent)||0)):0;
   btn.setAttribute('aria-label','Keranjang Anda, '
    +(count?count+' item':'masih kosong')
    +(open?' — panel terbuka':' — lihat keranjang'));
   return}
  const br=btn.getBoundingClientRect();
  const dir=!open?((btn.compareDocumentPosition(panel)&Node.DOCUMENT_POSITION_FOLLOWING)?' \u2193':' \u2191')
   :r.top>=br.bottom-4?' \u2193':r.bottom<=br.top+4?' \u2191':'';
  btn.textContent=(open?'Keranjang Terbuka':'Lihat Keranjang')+dir;
  btn.dataset.cartArrow=at?'here':above?'up':'down';
  btn.setAttribute('aria-label',open?'Panel Keranjang Anda terbuka — menuju panel keranjang'
   :(dir===' \u2191'?'Lihat Keranjang Anda di atas':'Lihat Keranjang Anda di bawah'))});
 return true}
function updateCartArrow(){return syncCartToggles()}
/* fix164 posisi baca tidak meloncat saat keranjang ditutup:
   posisi scroll + tombol pembuka dicatat sebelum panel dibuka.
   Tutup/Escape dari dalam panel memulihkan posisi baca itu
   (bukan mendarat di footer sesudah panel runtuh). Panel yang
   sudah di atas viewport: scroll dikompensasi setinggi panel
   agar konten yang sedang dibaca tetap di tempat; panel di
   bawah viewport: scroll tidak diubah.
   fix165 kembali PERSIS: sesudah scroll instan + fokus, browser
   masih menggeser posisi 3-22px pada frame berikutnya (sticky/
   anchoring/fokus), sehingga judul section bisa naik menempel
   bahkan terpotong sticky header. cartReturnGuard menegakkan
   ulang target yang sama beberapa frame sesudah tutup; guard
   batal seketika bila pengunjung sendiri scroll/sentuh/tekan
   tombol scroll atau panel dibuka lagi. */
let cartReturnState=null,cartReturnGuard=0;
function captureCartReturn(btn){
 cartReturnGuard++;
 cartReturnState={y:window.scrollY||0,btn:btn||null,
  top:btn?btn.getBoundingClientRect().top:0,
  header:!!(btn&&btn.classList&&btn.classList.contains('cms-header-cart'))}}
function closeCartPanel(focusBack){
 const p=document.getElementById('cmsCartPanel');if(!p||p.hidden)return false;
 const r=p.getBoundingClientRect(),yBefore=window.scrollY||0;
 const cs=getComputedStyle(p);
 const outerH=p.offsetHeight+(parseFloat(cs.marginTop)||0)
  +(parseFloat(cs.marginBottom)||0);
 const intersects=r.bottom>0&&r.top<window.innerHeight;
 const above=r.bottom<=0;
 /* fix165 panel di atas viewport: kompensasi dari posisi footer
    nyata sebelum/sesudah panel runtuh, bukan tinggi panel+margins
    (margin collapse membuat selisih 12px). */
 const foot=document.querySelector('footer');
 const footTopBefore=foot?foot.getBoundingClientRect().top:null;
 const state=cartReturnState;cartReturnState=null;
 p.hidden=true;p.classList.remove('cms-cart-highlight','cms-cart-opening');
 document.body.classList.remove('cms-cart-open');
 syncCartToggles(); /* fix164 Escape/Tutup: label toggle kembali Lihat */
 const computeTargetY=()=>{
  if(intersects&&state){
   if(state.header||!state.btn||!state.btn.isConnected)return state.y;
   return state.btn.getBoundingClientRect().top+(window.scrollY||0)-state.top}
  if(intersects){
   const bar=document.getElementById('cmsCartBar');
   const hd=document.querySelector('header.site,header');
   const anchor=bar||p.parentElement;
   if(anchor)return anchor.getBoundingClientRect().top+(window.scrollY||0)
    -((hd?hd.getBoundingClientRect().height:0)+16);
   return null}
  if(above){
   if(foot&&foot.isConnected&&footTopBefore!=null)
    return foot.getBoundingClientRect().top+(window.scrollY||0)-footTopBefore;
   return yBefore-outerH}
  return null};
 const applyTargetY=()=>{
  const targetY=computeTargetY();
  if(targetY==null||!Number.isFinite(targetY))return false;
  const maxY=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
  const y=Math.min(maxY,Math.max(0,targetY));
  if(Math.abs((window.scrollY||0)-y)>0.5)
   window.scrollTo({top:y,behavior:'instant'});
  return true};
 const hasTarget=applyTargetY();
 if(focusBack!==false){
  const back=(state&&state.btn&&state.btn.isConnected)?state.btn
   :(document.querySelector('.cms-header-cart')
    ||document.querySelector('[data-cart-open]'));
  if(back)back.focus({preventScroll:true})}
 if(hasTarget){
  const guard=++cartReturnGuard;
  let cancelled=false;
  const cancel=()=>{cancelled=true;cleanup()};
  const onKey=ev=>{
   if(['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' ']
     .includes(ev.key))cancel()};
  const cleanup=()=>{
   removeEventListener('wheel',cancel,true);
   removeEventListener('touchmove',cancel,true);
   removeEventListener('pointerdown',cancel,true);
   removeEventListener('keydown',onKey,true)};
  addEventListener('wheel',cancel,{capture:true,passive:true});
  addEventListener('touchmove',cancel,{capture:true,passive:true});
  addEventListener('pointerdown',cancel,true);
  addEventListener('keydown',onKey,true);
  const correct=()=>{
   if(cancelled||guard!==cartReturnGuard||!p.hidden){cleanup();return}
   applyTargetY()};
  requestAnimationFrame(()=>requestAnimationFrame(correct));
  [60,180,320].forEach(ms=>setTimeout(correct,ms));
  setTimeout(cleanup,420)}
 return true}
function renderCart(statusMsg){
 dedupeCart(document);
 const panel=document.getElementById('cmsCartPanel');if(!panel)return;
 const db=dbOrDefault(),st=db.settings||{};
 const site=brandName();
 let wa=String(st.wa||'').replace(/[^0-9]/g,'');
 if(wa.length<9||wa.length>15){const m=document.body.innerHTML.match(/wa\.me\/(\d{9,15})/);wa=m?m[1]:''}
 const lines=cartLines(db);saveCartLines(lines);
 const countQty=lines.reduce((n,l)=>n+l.qty,0);
 ensureHeaderCart(document,db);updateHeaderCart(document,countQty);
 const total=lines.reduce((n,l)=>n+l.subtotal,0);
 const barText=document.getElementById('cmsCartBarText');
 const _barEl=document.getElementById('cmsCartBar');
 if(_barEl)_barEl.classList.toggle('cms-cart-empty',!lines.length);
 if(document.body)document.body.classList.toggle('cms-cart-is-empty',!lines.length);
 if(barText)barText.innerHTML=CMS_CART_SVG+' '+(lines.length
  ?(innerWidth<=520?'':'Keranjang Anda: ')+cartCountLabel(lines)+' \u00B7 '+fmtRpFront(total)
  :'Keranjang Anda masih kosong \u2014 tambahkan item, checkout sekali via WhatsApp.');
 const box=panel.querySelector('#cmsCartLines')||document.getElementById('cmsCartLines');if(!box)return;box.textContent='';
 if(!lines.length){const p=document.createElement('p');p.id='cmsCartEmpty';
  p.textContent='Keranjang masih kosong. Tekan tombol + Keranjang pada item yang Anda mau.';
  p.setAttribute('style','color:#4d5f7d;background:#f4f6fb;border-radius:16px;padding:18px;margin:0');
  box.appendChild(p)}
 lines.forEach(l=>{
  const row=document.createElement('div');row.className='cms-cart-line';row.dataset.cartLine=l.item.id;
  row.setAttribute('style','display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid #eef2f8');
  const _ph=productImage(db,l.item);
  if(_ph){const wrap=document.createElement('span');wrap.className='cms-cart-thumb-wrap';
   const th=document.createElement('img');th.className='cms-cart-thumb cms-img-pending';th.src=_ph.src;th.alt=cmsProductAlt(l.item,_ph.alt);th.loading='eager';th.fetchPriority='high';th.setAttribute('fetchpriority','high');th.decoding='async';
   th.setAttribute('style','width:56px;height:56px;flex:0 0 56px;object-fit:cover;object-position:center 42%;border-radius:12px;border:1px solid #d8e0ee;background:var(--cms-panel-tint,#d8dee9);opacity:1;transition:none;display:block');
   th.onload=()=>th.classList.remove('cms-img-pending');
   th.onerror=()=>{wrap.remove()};wrap.appendChild(th);row.appendChild(wrap);
   if(th.complete&&th.naturalWidth>0)th.classList.remove('cms-img-pending')}
  else{const th=document.createElement('span');th.className='cms-cart-thumb cms-cart-thumb-fallback';th.setAttribute('aria-hidden','true');
   th.textContent=l.item.name.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase();
   th.setAttribute('style','width:56px;height:56px;flex:0 0 56px;border-radius:12px;border:1px solid var(--cms-panel-border,#d8e0ee);background:var(--cms-panel-tint,#eef1f6);color:var(--cms-panel-accent,#0b1e3f);display:grid;place-items:center;font-weight:900;font-size:17px');
   row.appendChild(th)}
  const info=document.createElement('div');info.setAttribute('style','flex:1;min-width:150px');
  const nm=document.createElement('b');nm.textContent=l.item.name;nm.setAttribute('style','color:#0b1e3f');
  info.appendChild(nm);
  const meta=document.createElement('div');
  meta.textContent=fmtRpFront(l.item.promo||l.item.price)+'/'+unitLabel(l.item)
   +' × '+qtyLabel(l)+(l.item.stock==='Pre-order'?' · Pre-order':'');
  meta.setAttribute('style','color:#4d5f7d;font-size:14px;margin-top:3px');info.appendChild(meta);
  row.appendChild(info);
  const qtyBox=document.createElement('div');
  qtyBox.setAttribute('style','display:flex;align-items:center;gap:8px');
  const mkBtn=(txt,attr,label)=>{const b=document.createElement('button');b.type='button';b.textContent=txt;
   b.dataset[attr]=l.item.id;b.setAttribute('aria-label',label+' '+l.item.name);
   b.setAttribute('style','width:44px;height:44px;flex:none;border:1px solid #cfd9ea;border-radius:999px;background:#fff;color:#0b1e3f;font:inherit;font-size:18px;font-weight:900;cursor:pointer');
   return b};
  const _dec=mkBtn('−','cartDec','Kurangi jumlah');
  if(l.qty<=1){_dec.disabled=true;_dec.setAttribute('aria-disabled','true');
   _dec.setAttribute('aria-label','Kurangi jumlah '+l.item.name+' (sudah jumlah minimum 1)');
   _dec.title='Jumlah minimum 1 — gunakan Hapus untuk mengeluarkan item';
   _dec.style.opacity='.42';_dec.style.cursor='not-allowed';_dec.style.borderStyle='dashed';_dec.style.background='#eef1f6'}
  qtyBox.appendChild(_dec);
  const qv=document.createElement('b');qv.className='cms-cart-qty';qv.textContent=qtyLabel(l);
  qv.setAttribute('aria-label','Jumlah '+qtyLabel(l));
  qv.setAttribute('style','min-width:52px;text-align:center;white-space:nowrap');qtyBox.appendChild(qv);
  qtyBox.appendChild(mkBtn('+','cartInc','Tambah jumlah'));
  row.appendChild(qtyBox);
  const sub=document.createElement('b');sub.className='cms-cart-subtotal';sub.textContent=fmtRpFront(l.subtotal);
  sub.setAttribute('style','min-width:110px;text-align:right;color:#0b1e3f');row.appendChild(sub);
  const rm=document.createElement('button');rm.type='button';rm.textContent='Hapus';rm.dataset.cartRemove=l.item.id;
  rm.setAttribute('aria-label','Hapus '+l.item.name+' dari keranjang');
  rm.setAttribute('style','min-height:44px;padding:10px 14px;border:0;border-radius:999px;background:#fdecec;color:#8a1f1f;font:inherit;font-weight:800;cursor:pointer');
  row.appendChild(rm);box.appendChild(row)});
 const delEl=document.getElementById('cmsCartDelivery');
 let method='ambil';
 try{const _m=localStorage.getItem('cmsMasaanCartDelivery');method=(_m==='kirim'||_m==='kirim-luar')?_m:'ambil'}catch(e){}
 if(delEl){if(delEl.value!==method&&[...delEl.options].some(o=>o.value===method))delEl.value=method;
  method=(delEl.value==='kirim'||delEl.value==='kirim-luar')?delEl.value:'ambil'}
 const _shipLines=lines.filter(l=>!isNonShippableItem(db,l.item));
 const _shipSubtotal=_shipLines.reduce((n,l)=>n+l.subtotal,0);
 const _svcSubtotal=total-_shipSubtotal;
 const ship=shippingLine(db,method,lines.length>0,total,
  {hasShippable:_shipLines.length>0,shipSubtotal:_shipSubtotal});
 /* fix175 status gratis ongkir mengikuti isi keranjang +
    pilihan pengiriman saat ini juga.
    fix176 status hanya untuk pilihan Kirim area utama:
    pilihan luar area tidak lagi berbunyi "tercapai" padahal
    ongkirnya tetap berbayar, dan pilihan ambil di tempat /
    isi layanan saja tidak ditawari menambah belanja. */
 {const _freeEl=panel.querySelector('.cms-cart-free-shipping-status');
  const _cfg=shippingConfig(db);
  if(_freeEl){
   if(_cfg.mode!=='tetap'||_cfg.freeMin<=0||method==='ambil'||!_shipLines.length){
    _freeEl.hidden=true;_freeEl.textContent=''}
   else{_freeEl.hidden=false;
    const _basis=freeShippingBasis(db);
    const _excl=freeShippingExcluded(db);
    const _exclCap=_excl.charAt(0).toUpperCase()+_excl.slice(1);
    const _exclTxt=_svcSubtotal>0
     ?' '+_exclCap+' '+fmtRpFront(_svcSubtotal)+' tidak dihitung.'
     :' '+_exclCap+' tidak dihitung.';
    const _basisShort=_basis.replace(/ yang (dikirim|diantar)$/,'');
    const _reached=_shipSubtotal>=_cfg.freeMin;
    const _progress=_reached
     ?(_basisShort+' Anda '+fmtRpFront(_shipSubtotal)
       +' (min '+fmtRpFront(_cfg.freeMin)+').')
     :(_basisShort+' Anda '+fmtRpFront(_shipSubtotal)
       +' dari min '+fmtRpFront(_cfg.freeMin)
       +' \u2014 tambah '+fmtRpFront(_cfg.freeMin-_shipSubtotal)+' lagi.');
    _freeEl.textContent=method==='kirim'
     ?(_reached
       ?('\u2713 Gratis ongkir area utama aktif: '+_progress+_exclTxt)
       :('Gratis ongkir area utama: '+_progress+_exclTxt))
     :('Gratis ongkir hanya untuk Kirim area utama \u2014 '
       +_basisShort.replace(/^subtotal /,'')+' '
       +fmtRpFront(_shipSubtotal)
       +(_reached?' (min '+fmtRpFront(_cfg.freeMin)+')'
         :' dari min '+fmtRpFront(_cfg.freeMin)+', tambah '
          +fmtRpFront(_cfg.freeMin-_shipSubtotal)+' lagi')
       +'.'+(_svcSubtotal>0?_exclTxt:'')
       +' Luar area utama tidak dapat gratis ongkir berapa pun belanja Anda'
       +' — tetap berbayar '
       +(_cfg.outsideFee>0?fmtRpFront(_cfg.outsideFee)+'/pesanan'
         :'tarif luar area utama yang dikonfirmasi admin')
       +'.')}}}
 /* Pilihan kirim nonaktif jujur bila isi layanan saja. */
 if(delEl){const _svcOnly=lines.length>0&&!_shipLines.length;
  if(!delEl.dataset.allOptions)delEl.dataset.allOptions=JSON.stringify([...delEl.options].map(o=>[o.value,o.textContent]));
  const _allOpts=JSON.parse(delEl.dataset.allOptions);
  const _want=_svcOnly?_allOpts.filter(([v])=>v==='ambil'):_allOpts;
  if([...delEl.options].map(o=>o.value).join(',')!==_want.map(([v])=>v).join(',')){
   delEl.textContent='';_want.forEach(([v,t])=>{const o=document.createElement('option');
    o.value=v;o.textContent=_svcOnly?'Datang / booking di tempat — Rp0 (tanpa ongkir)':t;delEl.appendChild(o)})}
  const _delLab=document.querySelector('label[for="cmsCartDelivery"]');
  if(_delLab)_delLab.textContent=_svcOnly?'Cara menerima layanan Anda':'Cara menerima pesanan Anda';
  if(_svcOnly)delEl.value='ambil'}
 const grand=total+ship.amount;
 const subEl=document.getElementById('cmsCartSubtotal');
 if(subEl)subEl.textContent=fmtRpFront(total)+(lines.length?' ('+cartCountLabel(lines)+')':'');
 const shipEl=document.getElementById('cmsCartShipping');
 if(shipEl)shipEl.textContent=ship.text;
 const totalEl=document.getElementById('cmsCartTotal');
 if(totalEl)totalEl.textContent=(ship.known?'':'Sementara ')+fmtRpFront(grand)
  +(lines.length?(ship.known?'':' + ongkir'):' — keranjang kosong');
 const totalLab=document.getElementById('cmsCartTotalLabel');
 if(totalLab)totalLab.textContent=ship.known?'Total bayar':'Total sementara';
 /* Placeholder nama/catatan mengikuti isi keranjang: produk vs
    layanan (alamat kirim vs jadwal booking). */
 const _allSvc=lines.length&&lines.every(l=>isNonShippableItem(db,l.item));
 const _allProd=lines.length&&lines.every(l=>!isNonShippableItem(db,l.item));
 const nameEl0=document.getElementById('cmsCartName'),noteEl0=document.getElementById('cmsCartNote');
 if(nameEl0&&lines.length)nameEl0.placeholder='Nama Anda — mis. Budi Santoso';
 if(noteEl0&&lines.length)noteEl0.placeholder=_allSvc?'mis. jadwal booking, gaya/keluhan, permintaan khusus…'
  :_allProd?'mis. alamat pengiriman lengkap, catatan untuk kurir…'
  :'mis. alamat kirim untuk produk + jadwal booking untuk layanan…';
 const name=(document.getElementById('cmsCartName')||{}).value||'';
 const note=(document.getElementById('cmsCartNote')||{}).value||'';
 const co=document.getElementById('cmsCartCheckout');
 const hintEl=document.getElementById('cmsCartHint');
 const nameOk=name.trim().length>=2;
 const hintText=!lines.length?'Keranjang masih kosong — tekan tombol + Keranjang pada item yang Anda mau, lalu isi Nama Anda untuk checkout.'
  :!wa?'Nomor WhatsApp toko belum diatur pemilik situs, jadi checkout belum bisa dikirim. Hubungi toko lewat kontak di footer.'
  :!nameOk?'Isi Nama Anda (wajib) dulu, lalu tombol Checkout via WhatsApp langsung aktif. Catatan boleh dikosongkan.'
  :'Siap checkout: '+cartCountLabel(lines)+', total '+(ship.known?'':'sementara ')+fmtRpFront(grand)+(ship.known?'':' + ongkir dikonfirmasi admin')+'. Tekan Checkout via WhatsApp untuk mengirim pesanan.';
 if(hintEl){hintEl.textContent=hintText;
  hintEl.style.background='var(--cms-panel-tint,#fff8e1)';
  hintEl.style.borderColor='var(--cms-panel-border,#f2d98c)';
  hintEl.style.color='var(--cms-panel-accent,#8a5a00)'}
 const nameEl=document.getElementById('cmsCartName');
 const _touched=nameEl&&(nameEl.dataset.touched==='1'||nameEl.value.trim().length>0);
 if(nameEl){nameEl.setAttribute('aria-invalid',_touched&&lines.length&&!nameOk?'true':'false');
  nameEl.style.borderColor=_touched&&lines.length&&!nameOk?'#d64545':'#cfd9ea'}
 if(co){co.dataset.cartReady=(lines.length&&wa&&nameOk)?'1':'0';
  if(lines.length&&wa&&nameOk){
   const msg=['Halo '+site+', saya mau pesan:']
    .concat(lines.map((l,i)=>(i+1)+'. '+l.item.name+' × '+qtyLabel(l)
     +' ('+fmtRpFront(l.item.promo||l.item.price)+'/'+unitLabel(l.item)+') — '+fmtRpFront(l.subtotal)
     +(l.item.stock==='Pre-order'?' (pre-order)':'')))
    .concat(['Subtotal: '+fmtRpFront(total),
     'Cara menerima pesanan Anda: '+(ship.method==='kirim-luar'?'Kirim luar area utama ke alamat Anda':ship.method==='kirim'?'Kirim/antar ke alamat Anda (area utama)':'Ambil / datang ke tempat'),
     'Ongkir: '+ship.text,
     'Total'+(ship.known?'':' sementara')+': '+fmtRpFront(grand)+(ship.known?'':' + ongkir (dikonfirmasi sebelum pembayaran)')]);
   if(name.trim())msg.push('Nama: '+name.trim().slice(0,80));
   if(note.trim())msg.push('Catatan: '+note.trim().slice(0,500));
   const _info=document.querySelector('.cms-checkout-info');
   if(_info)msg.push(_info.textContent.replace(/\s+/g,' ').trim().slice(0,400));
   co.dataset.href='https://wa.me/'+wa+'?text='+encodeURIComponent(msg.join('\n'));
   co.removeAttribute('aria-disabled');co.disabled=false;co.style.opacity='1';co.style.background='';co.style.color='';co.style.border='0';co.style.pointerEvents='auto';co.style.cursor='pointer';
   co.textContent='Checkout via WhatsApp · Total '+(ship.known?'':'sementara ')+fmtRpFront(grand);
  }else{/* Tidak disabled diam: tombol tetap bisa ditekan/difokus,
     kliknya menjelaskan yang kurang (lihat handler checkout). */
   delete co.dataset.href;co.setAttribute('aria-disabled','true');co.disabled=false;/* tetap bisa ditekan agar petunjuk terbaca */
   co.style.opacity='1';co.style.background='var(--cms-panel-tint,#eef3ff)';
   co.style.color='var(--cms-panel-accent,#0b1e3f)';
   co.style.border='2px dashed var(--cms-panel-border,#b9c7de)';
   co.style.pointerEvents='auto';co.style.cursor='pointer';
   co.textContent=!lines.length?'Checkout via WhatsApp — keranjang kosong'
    :!wa?'Checkout via WhatsApp — nomor toko belum diatur'
    :'Checkout via WhatsApp — isi Nama Anda dulu'}}
 const clr=document.getElementById('cmsCartClear');
 if(clr){clr.disabled=!lines.length;clr.style.opacity=lines.length?'1':'.45';
  if(!lines.length){clr.textContent='Kosongkan';delete clr.dataset.confirm}}
 if(statusMsg!=null){const stEl=document.getElementById('cmsCartStatus');
  if(stEl)stEl.textContent=statusMsg}
 updateCartArrow();
}
function cartMutate(fn,statusMsg){
 const db=dbOrDefault();let lines=cartLines(db);lines=fn(lines)||lines;
 saveCartLines(lines);renderCart(statusMsg)}

/* fix93 pilihan jumlah detail hidup sesudah serialisasi DOM tema:
   tombol kurang/tambah + input angka menyinkronkan subtotal dan
   tautan Pesan via WhatsApp (jumlah + total), dibatasi stok. */
function syncDetailQty(final){
 const qin=document.getElementById('cmsDetailQty');if(!qin)return;
 const db=dbOrDefault();
 const item=catalogItems(db).find(x=>x.id===qin.dataset.detailQtyFor);if(!item)return;
 const max=Math.min(99,Math.max(1,Math.round(Number(qin.dataset.detailQtyMax)||99)));
 /* fix95 jepit jumlah tidak diam: setiap penyesuaian (melebihi
    maksimal stok/99, di bawah minimum 1, desimal dibulatkan,
    kosong/bukan angka) dinyatakan di pesan aria-live
    #cmsDetailQtyMsg; jumlah sah menghapus pesan itu lagi.
    Kosong saat mengetik tidak langsung ditimpa 1 (final=change
    baru dijepit) agar pengunjung bisa menghapus lalu mengetik. */
 const unit=item.unit==='/orang'?'orang':unitLabel(item),raw=String(qin.value||'').trim();
 let qty=1,msg='';
 if(raw===''){
  if(final){qin.value='1';msg='Jumlah kosong disesuaikan menjadi minimal 1 '+unit+'.'}
  else msg='Jumlah belum diisi — minimal 1 '+unit+'; subtotal dihitung 1 '+unit+' dulu.';
 }else{
  const num=Number(raw);
  if(!isFinite(num)){qty=1;qin.value='1';msg='Jumlah bukan angka disesuaikan menjadi minimal 1 '+unit+'.'}
  else{
   qty=Math.min(max,Math.max(1,Math.round(num)));
   if(num>max){msg='Jumlah disesuaikan ke maksimal '+max+' '+unit+(item.maxPersons&&max===item.maxPersons?' sesuai kapasitas booking':max<99?' sesuai stok yang tersedia':' per pesanan')+'.';qin.dataset.qtyClampMsg=msg}
   else if(final&&qty===max&&qin.dataset.qtyClampMsg)msg=qin.dataset.qtyClampMsg;
   else if(qty<max)delete qin.dataset.qtyClampMsg;
   else if(num<1)msg='Jumlah disesuaikan ke minimal 1 '+unit+'.';
   else if(Math.round(num)!==num)msg='Jumlah dibulatkan menjadi '+qty+' '+unit+'.';
   qin.value=String(qty);
  }
 }
 qin.max=String(max);
 const qmsg=document.getElementById('cmsDetailQtyMsg');
 if(qmsg){qmsg.textContent=msg;qmsg.style.display=msg?'block':'none'}
 if(msg)qin.setAttribute('aria-invalid','true');else qin.removeAttribute('aria-invalid');
 /* fix141 gaya terpilih menentukan harga/durasi/subtotal/WA. */
 const _styleSel=document.getElementById('cmsDetailStyle');
 const eff=(_styleSel&&catalogItems(db).find(y=>y.id===_styleSel.value))||item;
 const price=eff.promo||eff.price;
 if(_styleSel){
  const _pm=document.querySelector('.cms-aside-price .cms-price-main')||document.querySelector('.cms-price-main');
  if(_pm)_pm.textContent=fmtRpFront(price);
  const _psum=document.querySelector('.cms-aside-price .cms-style-selected')||document.querySelector('.cms-style-selected');
  if(_psum)_psum.textContent='Gaya terpilih: '+eff.name.replace(/^Potong /,'')+' — '
   +fmtRpFront(price)+(eff.unit||item.unit||'')+(eff.duration?' · '+eff.duration:'');
  const _dur=document.querySelector('.cms-aside-price .cms-product-duration')||document.querySelector('.cms-product-duration');
  if(_dur&&eff.duration){const _ls3=bookingLastStart(eff);
   _dur.textContent='⏱ Estimasi durasi: '+eff.duration
    +(_ls3?' · '+bookingLastStartNote(_ls3):'')
    +' (tergantung kondisi/antrean, jadwal pasti dikonfirmasi saat booking)'}
  document.querySelectorAll('.cms-style-radio').forEach(r=>{
   const on=r.value===eff.id;r.checked=on;const lab=r.closest('.cms-style-option');
   if(lab){lab.classList.toggle('cms-style-option-on',on);
    lab.style.borderColor=on?'#b98a00':'#cfd9ea';lab.style.background=on?'#fff8dd':'#fff'}});
  const _spec=document.querySelector('[data-spec-last-start]');
  if(_spec){const _ls4=bookingLastStart(eff);
   if(_ls4)_spec.textContent=bookingLastStartNote(_ls4,true)+' (gaya '+eff.name.replace(/^Potong /,'')+')'}}
 const sub=document.getElementById('cmsDetailSubtotal');
 if(sub)sub.textContent='Subtotal: '+fmtRpFront(price*qty)+' ('+qty+' '+unit+')';
 const dec=document.querySelector('[data-detail-qty-dec]'),inc=document.querySelector('[data-detail-qty-inc]');
 if(dec){dec.disabled=item.stock==='Habis'||qty<=1;dec.style.opacity=dec.disabled?'.45':'1';dec.style.cursor=dec.disabled?'not-allowed':'pointer';
  dec.title=qty<=1?'Jumlah minimum 1 '+unit:'Kurangi jumlah'}
 if(inc){inc.disabled=item.stock==='Habis'||qty>=max;inc.style.opacity=inc.disabled?'.45':'1';inc.style.cursor=inc.disabled?'not-allowed':'pointer';
  inc.title=qty>=max?'Jumlah maksimal '+max+' '+unit+(item.maxPersons&&max===item.maxPersons?' sesuai kapasitas booking':max<99?' sesuai stok yang tersedia':' per pesanan'):'Tambah jumlah'}
 const waLink=document.querySelector('.cms-product-wa');
 if(waLink&&item.stock!=='Habis'){
  const m=(waLink.getAttribute('href')||'').match(/wa\.me\/(\d{9,15})/);
  if(m)waLink.href='https://wa.me/'+m[1]+'?text='+encodeURIComponent(
   'Halo '+brandName()+', saya mau pesan '+eff.name+' × '+qty+' '+unitLabel(eff)
   +' ('+fmtRpFront(price)+(eff.unit||item.unit||'')+'). Total: '+fmtRpFront(price*qty)+'.');
 }
}
document.addEventListener('click',ev=>{
 const dec=ev.target&&ev.target.closest&&ev.target.closest('[data-detail-qty-dec]');
 const inc=ev.target&&ev.target.closest&&ev.target.closest('[data-detail-qty-inc]');
 if(!dec&&!inc)return;
 const qin=document.getElementById('cmsDetailQty');if(!qin||qin.disabled)return;
 qin.value=String((Math.round(Number(qin.value)||1))+(inc?1:-1));
 syncDetailQty(true);
});
document.addEventListener('input',ev=>{
 if(ev.target&&ev.target.id==='cmsDetailQty')syncDetailQty(false);
});
document.addEventListener('change',ev=>{
 if(ev.target&&ev.target.id==='cmsDetailQty')syncDetailQty(true);
 if(ev.target&&ev.target.id==='cmsDetailStyle')syncDetailQty(true);
 if(ev.target&&ev.target.classList&&ev.target.classList.contains('cms-style-radio')){
  const sel=document.getElementById('cmsDetailStyle');
  if(sel){sel.value=ev.target.value;syncDetailQty(true)}}
});
/* Klik keranjang didelegasikan di dokumen hidup (DOM tema diserialisasi). */
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'&&document.getElementById('cmsCartPanel')
  &&closeCartPanel(true))ev.preventDefault()});
document.addEventListener('click',ev=>{
 if(!ev.target||!ev.target.closest||!document.getElementById('cmsCartPanel'))return;
 const closeBtn=ev.target.closest('[data-cart-close]');
 if(closeBtn){ev.preventDefault();closeCartPanel(true);return}
 const open=ev.target.closest('[data-cart-open]');
 if(open){ev.preventDefault();const p0=document.getElementById('cmsCartPanel');
  /* fix164 panel sudah terbuka: toggle header/bar/detail menuju
     panel, bukan tombol tutup kedua; × Tutup panel satu-satunya. */
  if(p0&&!p0.hidden){
   const _r=p0.getBoundingClientRect();
   if(_r.top>window.innerHeight*.85||_r.bottom<80)
    p0.scrollIntoView({behavior:'smooth',block:'start'});
   p0.setAttribute('tabindex','-1');
   setTimeout(()=>p0.focus({preventScroll:true}),420);
   return}
  captureCartReturn(open); /* fix164 catat posisi baca sebelum membuka */
  renderCart();const p=document.getElementById('cmsCartPanel');
  if(p){const _willOpen=p.hidden;
   if(!_willOpen){open.focus({preventScroll:true});return}
   p.hidden=false;
   document.body.classList.add('cms-cart-open');
   syncCartToggles(); /* fix164 label toggle langsung Keranjang Terbuka */
   p.classList.add('cms-cart-highlight');p.classList.remove('cms-cart-opening');void p.offsetWidth;p.classList.add('cms-cart-opening');const _pr=p.getBoundingClientRect();const _far=_pr.top>innerHeight*.85||_pr.bottom<80;if(_far)p.scrollIntoView({behavior:'smooth',block:'start'});
   p.setAttribute('tabindex','-1');p.setAttribute('aria-label','Keranjang Anda');
   setTimeout(()=>{p.focus({preventScroll:true});
    const h=p.querySelector('h2');if(h)h.setAttribute('tabindex','-1')},420);
   setTimeout(()=>p.classList.remove('cms-cart-highlight'),2600)}return}
 const add=ev.target.closest('[data-cart-add]');
 const inc=ev.target.closest('[data-cart-inc]');
 const dec=ev.target.closest('[data-cart-dec]');
 const rem=ev.target.closest('[data-cart-remove]');
 const clr=ev.target.closest('#cmsCartClear');
 const coBtn=ev.target.closest('#cmsCartCheckout');
 if(coBtn&&coBtn.dataset.cartReady==='1'&&coBtn.dataset.href){
  window.open(coBtn.dataset.href,'_blank','noopener');return}
 if(coBtn&&coBtn.dataset.cartReady!=='1'){
  ev.preventDefault();renderCart();
  const hintEl=document.getElementById('cmsCartHint');
  if(hintEl){hintEl.scrollIntoView({behavior:'smooth',block:'center'})}
  const nameEl=document.getElementById('cmsCartName');
  const linesNow=cartLines(dbOrDefault());
  if(linesNow.length&&nameEl&&nameEl.value.trim().length<2)
   setTimeout(()=>nameEl.focus({preventScroll:true}),350);
  return}
 if(add){const _selEl=add.dataset.cartStyleSelect?document.getElementById(add.dataset.cartStyleSelect):null;
  const id=(_selEl&&_selEl.value)||add.dataset.cartAdd;
  const item=catalogItems(dbOrDefault()).find(x=>x.id===id&&x.stock!=='Habis');
  if(!item){renderCart('Item itu sudah tidak tersedia.');return}
  const _qin=add.dataset.cartQtyInput?document.getElementById(add.dataset.cartQtyInput):null;
  const _qmax=bookingMaxQty(item);
  const _addQty=_qin?Math.min(_qmax,Math.max(1,Math.round(Number(_qin.value)||1))):1;
  if(_qin){_qin.value=String(_addQty);syncDetailQty(true)}
  /* fix95 tambah keranjang melebihi stok dijepit dengan pesan:
     status menyebut maksimalnya, bukan diam seolah semua masuk. */
  const _exNow=cartLines(dbOrDefault()).find(l=>l.item.id===id);
  const _clamped=!!_exNow&&(_exNow.qty+_addQty)>_qmax;
  cartMutate(lines=>{const ex=lines.find(l=>l.item.id===id);
   if(ex)ex.qty=Math.min(_qmax,ex.qty+_addQty);
   else if(lines.length<50)lines.push({item,qty:_addQty,subtotal:(item.promo||item.price)*_addQty});
   return lines},_clamped
    ?'Jumlah '+item.name+' disesuaikan ke maksimal '+_qmax+' '+unitLabel(item)+(item.maxPersons&&_qmax===item.maxPersons?' sesuai kapasitas booking':_qmax<99?' sesuai stok yang tersedia':' per pesanan')+' di keranjang.'
    :'✓ '+item.name+' × '+_addQty+' '+unitLabel(item)+' masuk keranjang.');
  const old=add.innerHTML;add.textContent='✓ Masuk keranjang';
  setTimeout(()=>{if(add.isConnected)add.innerHTML=old},1200);return}
 if(inc){const _l0=cartLines(dbOrDefault()).find(x=>x.item.id===inc.dataset.cartInc);
  const _max0=!_l0?99:(_l0.item.stockQty===''||_l0.item.stockQty==null?99
   :Math.min(99,Math.max(1,Math.round(Number(_l0.item.stockQty)||99))));
  cartMutate(lines=>{const l=lines.find(x=>x.item.id===inc.dataset.cartInc);
   if(l)l.qty=Math.min(_max0,l.qty+1);return lines},
   (_l0&&_l0.qty>=_max0)
    ?'Jumlah '+_l0.item.name+' sudah maksimal '+_max0+' '+unitLabel(_l0.item)+(_l0.item.maxPersons&&_max0===_l0.item.maxPersons?' sesuai kapasitas booking':_max0<99?' sesuai stok yang tersedia':' per pesanan')+'.'
    :'');return}
 if(dec){cartMutate(lines=>{const l=lines.find(x=>x.item.id===dec.dataset.cartDec);
  if(l&&l.qty>1)l.qty-=1;return lines.filter(x=>x.qty>=1)},'');return}
 if(rem){const nm=(rem.getAttribute('aria-label')||'').replace(/^Hapus | dari keranjang$/g,'');
  cartMutate(lines=>lines.filter(x=>x.item.id!==rem.dataset.cartRemove),
   nm?nm+' dihapus dari keranjang.':'Item dihapus dari keranjang.');return}
 if(clr&&!clr.disabled){
  if(clr.dataset.confirm!=='1'){clr.dataset.confirm='1';clr.textContent='Yakin kosongkan?';
   setTimeout(()=>{if(clr.isConnected){delete clr.dataset.confirm;clr.textContent='Kosongkan'}},3000);return}
  saveCartLines([]);renderCart('Keranjang dikosongkan.')}
});
document.addEventListener('click',ev=>{
 const b=ev.target&&ev.target.closest&&ev.target.closest('[data-testi-send]');if(!b)return;
 const val=id=>{const el=document.getElementById(id);return el?el.value.trim():''};
 const name=val('cmsTestiName'),city=val('cmsTestiCity'),rating=val('cmsTestiRating')||'5',text=val('cmsTestiText');
 const hint=document.getElementById('cmsTestiHint');
 if(name.length<2||text.length<3){if(hint)hint.textContent='Isi Nama Anda dan Testimoni Anda dulu, lalu tekan Kirim Testimoni via WhatsApp.';
  const f=document.getElementById(name.length<2?'cmsTestiName':'cmsTestiText');if(f)f.focus();return}
 const msg='Halo '+(b.dataset.testiSite||'')+', saya mau mengirim testimoni.\nNama: '+name.slice(0,80)
  +(city?'\nKota: '+city.slice(0,80):'')+'\nPenilaian: '+rating+'/5 bintang\nTestimoni: '+text.slice(0,1000);
 window.open('https://wa.me/'+b.dataset.testiSend+'?text='+encodeURIComponent(msg),'_blank','noopener');
});
/* Nama pengunjung satu isian: keranjang, kontak, komentar, testimoni
   selalu sinkron dan tersimpan lokal untuk kunjungan berikutnya. */
const CMS_VISITOR_NAME_IDS=['cmsCartName','cmsMsgName','cmsCommentName','cmsTestiName'];
function syncVisitorName(source){
 const value=String((source&&source.value)||'').slice(0,80);
 CMS_VISITOR_NAME_IDS.forEach(id=>{const el=document.getElementById(id);
  if(!el||el===source||el.value===value)return;
  if((id==='cmsMsgName'||id==='cmsCommentName')&&!el.dataset.cmsUserTouched)return;
  el.value=value});
 try{if(value.trim())localStorage.setItem('cmsMasaanVisitorNameV1',value);
  else localStorage.removeItem('cmsMasaanVisitorNameV1')}catch(e){}
}
function forceEmptyVisitorNameFields(){
 /* Kontak + komentar WAJIB mulai kosong setiap muat: nama lama dari
    localStorage/autofill browser tidak boleh tampil (temuan publik
    nama tes terisi sendiri). Pengosongan diulang sebentar sesudah
    muat untuk autofill yang datang terlambat, tetapi berhenti begitu
    pengunjung benar-benar mengetik/menyentuh kolomnya. */
 ['cmsMsgName','cmsCommentName'].forEach(id=>{
  const el=document.getElementById(id);if(!el)return;
  el.autocomplete='off';el.setAttribute('autocomplete','off');
  el.name='cms-visitor-'+id+'-tanpa-autofill';
  el.setAttribute('data-lpignore','true');el.setAttribute('data-1p-ignore','true');
  el.setAttribute('data-cms-start-empty','1');
  if(!el.dataset.cmsForceEmptyBound){el.dataset.cmsForceEmptyBound='1';
   ['keydown','pointerdown','touchstart'].forEach(ev=>el.addEventListener(ev,()=>{el.dataset.cmsUserTouched='1'},{passive:true}));
   el.addEventListener('input',ev=>{if(ev.isTrusted&&document.activeElement===el)el.dataset.cmsUserTouched='1'})}
  const clear=()=>{if(!el.dataset.cmsUserTouched&&el.value){el.value='';
   el.dispatchEvent(new Event('input',{bubbles:true}))}};
  clear();[50,200,600,1200].forEach(ms=>setTimeout(clear,ms));
 });
}
function restoreVisitorName(){
 forceEmptyVisitorNameFields();
 let value='';try{value=String(localStorage.getItem('cmsMasaanVisitorNameV1')||'').slice(0,80)}catch(e){}
 if(!value)return;
 /* Hanya keranjang + testimoni yang mengingat nama; kontak/komentar
    tidak pernah diisi otomatis saat halaman dimuat. */
 ['cmsCartName','cmsTestiName'].forEach(id=>{const el=document.getElementById(id);
  if(el&&!el.value)el.value=value});
}
document.addEventListener('input',ev=>{
 if(ev.target&&CMS_VISITOR_NAME_IDS.includes(ev.target.id)){
  if(ev.target.id==='cmsCartName')ev.target.dataset.touched='1';
  syncVisitorName(ev.target);
 }
 if(ev.target&&(ev.target.id==='cmsCartName'||ev.target.id==='cmsCartNote'))renderCart();
});
document.addEventListener('change',ev=>{
 if(ev.target&&ev.target.id==='cmsCartDelivery'){
  try{localStorage.setItem('cmsMasaanCartDelivery',(ev.target.value==='kirim'||ev.target.value==='kirim-luar')?ev.target.value:'ambil')}catch(e){}
  renderCart()}});
document.addEventListener('focusout',ev=>{
 if(ev.target&&CMS_VISITOR_NAME_IDS.includes(ev.target.id))syncVisitorName(ev.target);
 if(ev.target&&ev.target.id==='cmsCartName'){ev.target.dataset.touched='1';renderCart()}
});
document.addEventListener('change',ev=>{
 if(ev.target&&CMS_VISITOR_NAME_IDS.includes(ev.target.id))syncVisitorName(ev.target);
});
function injectCatalogControls(){
 const q=document.getElementById('cmsCatalogQ'),sel=document.getElementById('cmsCatalogCat'),sortEl=document.getElementById('cmsCatalogSort'),typeSel=document.getElementById('cmsCatalogType'),availSel=document.getElementById('cmsCatalogAvail');
 if(!q){renderCart();return}if(q.dataset.cmsBound)return;q.dataset.cmsBound='1';
 const _cards0=[...document.querySelectorAll('.cms-catalog-card')];
 const _catType=cat=>{const c=_cards0.find(x=>x.dataset.cat===cat);return c?c.dataset.type:''};
 let _notice='';
 try{const p=new URLSearchParams(location.search);
  ['q','kategori','tipe','tersedia','habis','urut'].forEach(k=>{
   if(p.getAll(k).length>1)_notice='URL memuat parameter “'+k+'” dobel — yang pertama dipakai, URL dirapikan.'});
  const _qRaw=p.get('q')||'';
  if(_qRaw.length>100)_notice='Kata pencarian di URL terlalu panjang — dipotong 100 karakter.';
  if(_qRaw)q.value=_qRaw.slice(0,100);
  const _catRaw=p.get('kategori')||'';
  const _catOk=!!_catRaw&&[...(sel?sel.options:[])].some(o=>o.value===_catRaw);
  if(_catRaw&&!_catOk)_notice='Kategori “'+_catRaw.slice(0,60)+'” di URL tidak ada — pilihan kategori diabaikan.';
  if(_catOk&&sel)sel.value=_catRaw;
  const _urut=p.get('urut');
  if(_urut!==null&&!['rekomendasi','harga-rendah','harga-tinggi','nama-az','nama-za'].includes(_urut))_notice='Urutan di URL tidak sah — urutan rekomendasi dipakai.';
  else if(sortEl&&_urut)sortEl.value=_urut;
  const _tersedia=p.get('tersedia');
  if(_tersedia!==null&&_tersedia!=='1')_notice='Nilai tersedia di URL tidak sah — pilihan tersedia diabaikan.';
  const _habis=p.get('habis');
  if(_habis!==null&&_habis!=='1')_notice='Nilai habis di URL tidak sah — pilihan habis diabaikan.';
  if(_tersedia==='1'&&_habis==='1')_notice='URL memuat tersedia dan habis bersamaan — habis dipakai, tersedia dilepas.';
  if(availSel&&_habis==='1')availSel.value='habis';
  else if(availSel&&_tersedia==='1')availSel.value='1';
  const _tp=p.get('tipe');
  if(_tp!==null&&!['produk','layanan','paket'].includes(_tp))
   _notice='Jenis “'+String(_tp).slice(0,40)+'” di URL tidak sah — pilihan jenis diabaikan.';
  let _tpOk=['produk','layanan','paket'].includes(_tp)?_tp:'';
  if(_catOk&&_tpOk&&_catType(_catRaw)!==_tpOk){
   _notice='URL bertentangan: kategori '+_catRaw+' bukan jenis '+_tpOk+' — kategori dipakai, jenis disesuaikan.';
   _tpOk=_catType(_catRaw)}
  else if(_catOk&&!_tpOk)_tpOk=_catType(_catRaw);
  if(typeSel)typeSel.value=_tpOk;
  /* fix123 URL kategori saja dikanonikkan: tipe implisit yang
     tampil di UI ikut tertulis di URL. */
  if(_notice||(_catOk&&_tpOk&&_tp!==_tpOk)){const u=new URL(location.href);
   if(q.value.trim())u.searchParams.set('q',q.value.trim());else u.searchParams.delete('q');
   if(_catOk)u.searchParams.set('kategori',_catRaw);else u.searchParams.delete('kategori');
   if(_tpOk)u.searchParams.set('tipe',_tpOk);else u.searchParams.delete('tipe');
   if(_habis==='1'){u.searchParams.set('habis','1');u.searchParams.delete('tersedia')}
   else if(_tersedia==='1'){u.searchParams.set('tersedia','1');u.searchParams.delete('habis')}
   else{u.searchParams.delete('tersedia');u.searchParams.delete('habis')}
   if(sortEl&&sortEl.value&&sortEl.value!=='rekomendasi')u.searchParams.set('urut',sortEl.value);else u.searchParams.delete('urut');
   history.replaceState(null,'',u)}
 }catch(e){}
 const apply=(syncUrl,preserveScroll,notice)=>{
  /* Filter tanpa reload tidak menghilangkan posisi scroll: jangkar
     kartu pertama yang terlihat / kolom cari dipertahankan di layar. */
  const _anchor=preserveScroll?([...document.querySelectorAll('.cms-catalog-card')]
   .find(c=>c.style.display!=='none'&&c.getBoundingClientRect().bottom>180)||q):null;
  const _anchorTop=_anchor?_anchor.getBoundingClientRect().top:0;
  const _scrollY=scrollY;
  const needle=q.value.trim().toLowerCase(),cat=sel?sel.value:'';
  const avail=availSel?availSel.value:'';
  const _availMatch=card=>!avail||(avail==='habis'?card.dataset.stock==='Habis':card.dataset.stock!=='Habis');
  const ftype=typeSel?typeSel.value:'';
  let shown=0;const _cards=[...document.querySelectorAll('.cms-catalog-card')];
  const _sortMode=sortEl?sortEl.value:'rekomendasi';
  const _grid0=document.getElementById('cmsCatalogGrid');
  if(_grid0){const _sorted=[..._cards].sort((a,b)=>_sortMode==='harga-rendah'?(+a.dataset.price-+b.dataset.price)||(+a.dataset.order-+b.dataset.order)
   :_sortMode==='harga-tinggi'?(+b.dataset.price-+a.dataset.price)||(+a.dataset.order-+b.dataset.order)
   :_sortMode==='nama-az'?(a.dataset.name||'').localeCompare(b.dataset.name||'','id')
   :_sortMode==='nama-za'?(b.dataset.name||'').localeCompare(a.dataset.name||'','id')
   :(+a.dataset.order-+b.dataset.order));
   _sorted.forEach(c=>_grid0.appendChild(c))}
  const _match=(card,useType,useAvail)=>(!needle||card.dataset.search.includes(needle))
   &&(!cat||card.dataset.cat===cat)&&(!useType||!ftype||card.dataset.type===ftype)
   &&(!useAvail||_availMatch(card));
  _cards.forEach(card=>{
   const ok=_match(card,true,true);
   card.style.display=ok?'':'none';if(ok)shown++});
  /* Label hitungan jelas: angka chip = sesuai pilihan Anda,
     hasil saring saat ini. */
  if(availSel)[...availSel.options].forEach(o=>{
   const n=_cards.filter(c=>_match(c,true,false)&&(!o.value||(o.value==='habis'?c.dataset.stock==='Habis':c.dataset.stock!=='Habis'))).length;
   o.textContent=(o.dataset.label||o.value)+' · '+(n?n+' hasil':(o.value?'tidak ada':'0 hasil'));
   o.disabled=n===0&&!o.selected&&!!o.value;o.dataset.count=n});
  if(typeSel)[...typeSel.options].forEach(o=>{
   const v=o.value;
   const n=_cards.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(!cat||c.dataset.cat===cat)&&(!v||c.dataset.type===v)
    &&_availMatch(c)).length;
   o.textContent=(o.dataset.label||v||'Semua jenis')+' · '+(n?n+' hasil':(o.value?'tidak ada':'0 hasil'));
   o.disabled=n===0&&!o.selected&&!!o.value;o.dataset.count=n});
  const _typeLabel={produk:'Produk',layanan:'Layanan',paket:'Paket'}[ftype]||'';
  const _parts=[];if(needle)_parts.push('kata “'+q.value.trim()+'”');
  if(cat)_parts.push('kategori '+cat);
  if(_typeLabel)_parts.push('jenis '+_typeLabel);
  if(avail==='habis')_parts.push('habis / tidak tersedia');
  else if(avail)_parts.push('tersedia/pre-order');
  const _sortLabel={'harga-rendah':'harga terendah','harga-tinggi':'harga tertinggi','nama-az':'nama A–Z','nama-za':'nama Z–A'}[_sortMode]||'';
  if(_sortLabel)_parts.push('urutan '+_sortLabel);
  /* fix124 judul tab mengikuti filter katalog aktif (kategori/
     kata kunci/jenis/ketersediaan), reset kembali judul generik. */
  {const _site=(document.title.split(' — ').pop()||'').trim();
   const _tparts=[];if(cat)_tparts.push(cat);
   if(needle)_tparts.push('“'+q.value.trim()+'”');
   if(_typeLabel&&!cat)_tparts.push(_typeLabel);
   if(avail==='habis')_tparts.push('Habis / tidak tersedia');
   else if(avail)_tparts.push('Tersedia/pre-order');
   document.title=(_tparts.length?'Katalog: '+_tparts.join(' · '):'Katalog Produk & Layanan')
    +(_site?' — '+_site:'')}
  const count=document.getElementById('cmsCatalogCount');
  if(count)count.textContent=shown+' dari '+_cards.length+' hasil'
   +(_parts.length?' untuk '+_parts.join(' · '):' produk/layanan')+' tampil'
   +(shown?'':' — coba pilihan lain');
  /* Dropdown ikut chip dua arah: label opsi = cocok saring lain,
     opsi Semua menyebut jenis aktif agar tidak terlihat lepas. */
  if(sel)[...sel.options].forEach(o=>{
   const n=_cards.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(!o.value||c.dataset.cat===o.value)&&(!ftype||c.dataset.type===ftype)
    &&_availMatch(c)).length;
   o.textContent=(o.value||('Semua'+(_typeLabel?' (jenis '+_typeLabel+')':' kategori')))
    +' · '+(n?n+' hasil':(o.value?'tidak ada':'0 hasil'));
   o.disabled=n===0&&!o.selected&&!!o.value;
   o.dataset.count=n});
  const _hint=document.getElementById('cmsCatalogHint');
  const _msg=notice||_notice;
  if(_hint)_hint.textContent=(_msg?_msg+' ':'')
   +(_parts.length
   ?'Pilihan Anda: '+_parts.join(' · ')+'. Angka menunjukkan jumlah hasil. Pilihan bertanda “tidak ada” belum bisa dipilih; tekan Tampilkan semua untuk melihat semuanya lagi.'
   :'Angka menunjukkan jumlah hasil.');
  const empty=document.getElementById('cmsCatalogEmpty');
  if(empty){empty.style.display=shown?'none':'block';
   if(!shown){const _eh=empty.querySelector('h2'),_ep=empty.querySelector('p');
    if(_eh)_eh.textContent='Tidak ada hasil';
    if(_ep)_ep.textContent='Tidak ada hasil untuk '+(_parts.join(' · ')||'pilihan ini')
     +'. Coba kata lain'+(cat?', atau pilih Semua kategori (bukan '+cat:'')+(ftype?', atau ganti jenis '+_typeLabel:'')
     +', atau tekan Tampilkan semua untuk melihat semua '+_cards.length+' item. Bisa juga tanya langsung lewat WhatsApp.'}}
  const grid=document.getElementById('cmsCatalogGrid');
  if(grid)grid.setAttribute('style',cardGridStyle(shown));
  if(syncUrl){try{const u=new URL(location.href);
   if(q.value.trim())u.searchParams.set('q',q.value.trim().slice(0,100));else u.searchParams.delete('q');
   if(sel&&sel.value)u.searchParams.set('kategori',sel.value);else u.searchParams.delete('kategori');
   if(ftype)u.searchParams.set('tipe',ftype);else u.searchParams.delete('tipe');
   if(avail==='habis'){u.searchParams.set('habis','1');u.searchParams.delete('tersedia')}
   else if(avail){u.searchParams.set('tersedia','1');u.searchParams.delete('habis')}
   else{u.searchParams.delete('tersedia');u.searchParams.delete('habis')}
   if(sortEl&&sortEl.value&&sortEl.value!=='rekomendasi')u.searchParams.set('urut',sortEl.value);else u.searchParams.delete('urut');
   history.replaceState(null,'',u)}catch(e){}}
  const _rst=document.getElementById('cmsCatalogReset');
  if(_rst)_rst.style.display=(needle||cat||ftype||avail||_sortMode!=='rekomendasi')?'':'none';
  if(preserveScroll&&_anchor){
   if(_anchor.style.display!=='none'){
    const _d=_anchor.getBoundingClientRect().top-_anchorTop;
    if(Math.abs(_d)>2)scrollTo(0,scrollY+_d)}
   else if(scrollY<_scrollY-2)scrollTo(0,_scrollY)}
 };
 q.addEventListener('input',()=>apply(true,true));
 if(typeSel)typeSel.addEventListener('change',()=>{
  let _msg='';
  if(sel&&sel.value&&(!typeSel.value||_catType(sel.value)!==typeSel.value)){
   _msg='Kategori '+sel.value+' dilepas karena tidak sejenis dengan jenis '+(typeSel.options[typeSel.selectedIndex].dataset.label||'Semua jenis')+'.';
   sel.value=''}
  apply(true,true,_msg)});
 if(availSel)availSel.addEventListener('change',()=>apply(true,true));
 if(sortEl)sortEl.addEventListener('change',()=>apply(true,true));
 if(sel)sel.addEventListener('change',()=>{
  /* fix122 kategori ikut menentukan Jenis, tapi tidak diam-diam:
     petunjuk tertulis menyebut Jenis disesuaikan ke apa. */
  let _msg='';
  if(sel.value&&typeSel){const _t=_catType(sel.value)||'';
   if(_t&&typeSel.value!==_t)_msg='Kategori '+sel.value+' termasuk jenis '
    +({produk:'Produk',layanan:'Layanan',paket:'Paket'}[_t]||_t)
    +' — Jenis disesuaikan otomatis.';
   typeSel.value=_t}
  apply(true,true,_msg)});
 const _resetBtn=document.getElementById('cmsCatalogReset');
 if(_resetBtn)_resetBtn.addEventListener('click',()=>{
  q.value='';if(sel)sel.value='';if(sortEl)sortEl.value='rekomendasi';
  if(availSel)availSel.value='';if(typeSel)typeSel.value='';
  _notice='';apply(true,true);q.focus({preventScroll:true})});
 const _saveReturn=()=>{try{sessionStorage.setItem('cmsCatalogReturn',
   JSON.stringify({search:location.search,y:Math.round(scrollY),ts:Date.now()}))}catch(e){}};
 document.querySelectorAll('.cms-catalog-card a[href*="/katalog/"]').forEach(a=>
  a.addEventListener('click',_saveReturn));
 addEventListener('pagehide',()=>{if(location.pathname.replace(/\/$/,'').endsWith('/katalog'))_saveReturn()});
 apply(false);renderCart();
 try{const _ret=JSON.parse(sessionStorage.getItem('cmsCatalogReturn')||'null');
  if(_ret&&_ret.search===location.search&&_ret.y>0&&Date.now()-(_ret.ts||0)<30*60*1000){
   if('scrollRestoration' in history)history.scrollRestoration='manual';
   requestAnimationFrame(()=>scrollTo(0,0));
   setTimeout(()=>scrollTo(0,0),350)}}catch(e){}
}

function injectArchiveControls(){
 const q=document.getElementById('cmsArchiveQ'),sel=document.getElementById('cmsArchiveCat'),sortEl=document.getElementById('cmsArchiveSort');
 if(!q||q.dataset.cmsBound)return;q.dataset.cmsBound='1';
 const PER=archivePerPage(dbOrDefault());let page=1;
 try{const p=new URLSearchParams(location.search);
  if(p.get('q'))q.value=p.get('q').slice(0,100);
  if(p.get('kategori')&&sel)sel.value=p.get('kategori');
  page=Math.max(1,parseInt(p.get('halaman'),10)||1)}catch(e){}
 const apply=(syncUrl)=>{
  const needle=q.value.trim().toLowerCase(),cat=sel?sel.value:'';
  const matched=[...document.querySelectorAll('.cms-archive-card')].filter(card=>
   (!needle||card.dataset.search.includes(needle))&&(!cat||(cat==='__tanpa'?!card.dataset.cat:card.dataset.cat===cat)));
  const _sort=sortEl?sortEl.value:'terbaru';
  matched.sort((a,b)=>_sort==='judul'?(a.dataset.title||'').localeCompare(b.dataset.title||'')
   :_sort==='terlama'?(+a.dataset.dateMs||0)-(+b.dataset.dateMs||0)
   :_sort==='unggulan'?((+b.dataset.pin||0)-(+a.dataset.pin||0))||((+b.dataset.dateMs||0)-(+a.dataset.dateMs||0))
   :((+b.dataset.dateMs||0)-(+a.dataset.dateMs||0))||((+b.dataset.pin||0)-(+a.dataset.pin||0)));
  const _grid=document.getElementById('cmsArchiveGrid');
  if(_grid)matched.forEach(card=>_grid.appendChild(card));
  const totalPages=Math.max(1,Math.ceil(matched.length/PER));
  if(page>totalPages)page=totalPages;
  const slice=new Set(matched.slice((page-1)*PER,page*PER));
  document.querySelectorAll('.cms-archive-card').forEach(card=>{
   card.style.display=slice.has(card)?'':'none'});
  const _allCards=[...document.querySelectorAll('.cms-archive-card')];
  if(sel)[...sel.options].forEach(o=>{
   const n=_allCards.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(!o.value||(o.value==='__tanpa'?!c.dataset.cat:c.dataset.cat===o.value))).length;
   o.textContent=(o.value==='__tanpa'?'Tanpa kategori':o.value||'Semua kategori')+' · '+(n?n+' hasil':(o.value?'tidak ada':'0 hasil'));o.disabled=n===0&&!o.selected&&!!o.value;o.dataset.count=n});
  document.querySelectorAll('.cms-tax-chip').forEach(ch=>{
   const lab=ch.dataset.label||'';const isTag=lab.startsWith('#');
   const n=_allCards.filter(c=>(!needle||c.dataset.search.includes(needle))
    &&(isTag?c.dataset.search.includes(lab.slice(1).toLowerCase()):c.dataset.cat===lab)).length;
   ch.textContent=lab+' · '+n+' hasil';ch.dataset.count=n;
   ch.setAttribute('aria-label',ch.textContent+' — buka '+(isTag?'tag ':'kategori ')+lab.replace(/^#/,'')+', jumlah hasil untuk pilihan ini')});
  const count=document.getElementById('cmsArchiveCount');
  const _unit=count&&count.dataset.kind==='cari'?'hasil':'artikel';
  if(count)count.textContent=matched.length+' dari '+_allCards.length+' '+_unit+' tampil'
   +(totalPages>1?' · halaman '+page+' dari '+totalPages:'')
   +(matched.length?'':' — coba pilihan lain');
  const empty=document.getElementById('cmsArchiveEmpty');
  if(empty)empty.style.display=matched.length?'none':'block';
  const grid=document.getElementById('cmsArchiveGrid');
  if(grid)grid.setAttribute('style',cardGridStyle(slice.size));
  /* Tombol paginasi: Sebelumnya, nomor halaman, Berikutnya */
  const pager=document.getElementById('cmsArchivePager');
  if(pager){
   pager.textContent='';
   if(totalPages>1){
    const mk=(label,target,opts)=>{
     const b=document.createElement('button');b.type='button';b.textContent=label;
     const cur=opts&&opts.current;
     b.setAttribute('style','min-width:44px;padding:11px 16px;border-radius:999px;font:inherit;font-weight:800;cursor:pointer;box-sizing:border-box;'
      +(cur?'border:1px solid #0b1e3f;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f)':'border:1px solid #cfd9ea;background:#fff;color:#16233c')
      +((opts&&opts.disabled)?';opacity:.45;cursor:default':''));
     if(cur)b.setAttribute('aria-current','page');
     if(opts&&opts.label)b.setAttribute('aria-label',opts.label);
     if(opts&&opts.disabled)b.disabled=true;
     else b.addEventListener('click',()=>{page=target;apply(true);
      const g=document.getElementById('cmsArchiveGrid');
      if(g)g.scrollIntoView({behavior:'smooth',block:'start'})});
     pager.appendChild(b)};
    mk('← Sebelumnya',page-1,{disabled:page<=1,label:'Halaman sebelumnya'});
    for(let n=1;n<=totalPages;n++)mk(String(n),n,{current:n===page,label:'Halaman '+n});
    mk('Berikutnya →',page+1,{disabled:page>=totalPages,label:'Halaman berikutnya'});
   }
  }
  if(syncUrl){try{const u=new URL(location.href);
   if(page>1)u.searchParams.set('halaman',String(page));else u.searchParams.delete('halaman');
   if(q.value.trim())u.searchParams.set('q',q.value.trim().slice(0,100));else u.searchParams.delete('q');
   if(sel&&sel.value)u.searchParams.set('kategori',sel.value);else u.searchParams.delete('kategori');
   history.replaceState(null,'',u)}catch(e){}}
 };
 /* Pulihkan isian saat sinkron tanpa reload tidak boleh melempar
    pengunjung kembali ke halaman 1: reset hanya bila nilai benar berubah. */
 let lastQ=q.value,lastCat=sel?sel.value:'';
 q.addEventListener('input',()=>{if(q.value!==lastQ){lastQ=q.value;page=1}apply(true)});
 if(sel)sel.addEventListener('change',()=>{if(sel.value!==lastCat){lastCat=sel.value;page=1}apply(true)});
 if(sortEl)sortEl.addEventListener('change',()=>{page=1;apply(true)});
 const _saveArchReturn=()=>{try{sessionStorage.setItem('cmsArchiveReturn',
   JSON.stringify({search:location.search,y:Math.round(scrollY),ts:Date.now()}))}catch(e){}};
 document.querySelectorAll('.cms-archive-card a[href]').forEach(a=>
  a.addEventListener('click',_saveArchReturn));
 addEventListener('pagehide',()=>{if(/\/(artikel|blog|cari)\/?$/.test(location.pathname))_saveArchReturn()});
 apply(false);
}
function renderArticleStandalone(art,keep){
 /* Semua template dihapus: artikel tetap tampil dengan header/footer
    sederhana + plugin, bukan 404 dan bukan beranda kosong. */
 const db=dbOrDefault(),st=db.settings||{};
 const site=brandName();
 const html='<!doctype html><html lang="id"><head><meta charset="utf-8">'
  +'<meta name="viewport" content="width=device-width,initial-scale=1"><title></title>'
  +'<style>body{margin:0;font-family:system-ui,sans-serif;background:#f4f6fb;color:#16233c}'
  +'header.site,footer.site{max-width:1120px;margin:auto;padding:20px;display:flex;justify-content:space-between;align-items:center;box-sizing:border-box}'
  +'header.site a{font-weight:900;color:#0b1e3f;text-decoration:none}footer.site{color:#4d5f7d;font-size:14px}h1,h2,h3,p,a,span{overflow-wrap:anywhere}img,video,iframe{max-width:100%}input,select,textarea{font-size:16px}@media(pointer:coarse){button{min-height:44px}}</style></head><body>'
  +'<header class="site"><a href="'+CMS_BASE+'">'+escHtml(site)+'</a></header>'
  +'<footer class="site"><span>© <span id="tahun"></span> '+escHtml(site)+'</span></footer>'
  +'</body></html>';
 const parsed=new DOMParser().parseFromString(html,'text/html');
 applyCustomMenus(parsed,db,true);
 applyPlugins(parsed,db);
 applyArticleToDoc(parsed,art,db);
 try{ensureGlobalCart(parsed,readDb()||{})}catch(e){}
 document.head.innerHTML=parsed.head.innerHTML;
 document.body.className='';document.body.removeAttribute('style');
 document.body.innerHTML=parsed.body.innerHTML;
 injectVisitorForms();injectUnlockForm();injectKursusControls();restoreVisitorName();syncDetailQty();if(document.getElementById('cmsCartPanel'))renderCart();
 const y=document.getElementById('tahun');if(y)y.textContent=new Date().getFullYear();
 document.title=(art.preview?'[Pratinjau] ':'')+(art.title||'')+' — '+site;
 injectMaintBanner();restoreVisitorState(keep);
}


/* ===== Formulir pengunjung: pesan masuk + komentar artikel =====
   Melengkapi loop Komentar/Pesan Masuk di admin. Anti-spam: honeypot,
   batas 3 kiriman/10 menit per browser, maks 3 tautan, panjang dibatasi,
   komentar masuk status Menunggu (dimoderasi admin, tidak langsung tampil).
   Prototipe: tersimpan di localStorage browser yang sama; produksi
   dikirim ke backend Workers+D1 dengan proteksi yang sama. */
function visitorRateOk(){
 try{const now=Date.now();let a=JSON.parse(localStorage.getItem('cmsVisitorRate')||'[]');
  a=(Array.isArray(a)?a:[]).filter(t=>now-t<10*60*1000);
  if(a.length>=3)return false;
  a.push(now);localStorage.setItem('cmsVisitorRate',JSON.stringify(a));return true}catch(e){return true}
}
function visitorStore(kind,row){
 let db=null;try{db=JSON.parse(localStorage.getItem('cmsMasaanV4')||'null')}catch(e){}
 if(!db||!db.setupDone)return false;
 if(!Array.isArray(db[kind]))db[kind]=[];
 db[kind].unshift(row);db[kind]=db[kind].slice(0,500);
 try{localStorage.setItem('cmsMasaanV4',JSON.stringify(db));return true}catch(e){return false}
}
/* Newline/tab dipertahankan: komentar & pesan multi-paragraf utuh. */
const cleanVisitor=(v,max)=>String(v||'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim().slice(0,max);
function visitorField(label,id,type,ph,required){
 const wrap=document.createElement('div');
 const l=document.createElement('label');l.htmlFor=id;l.textContent=label+(required?' (wajib)':'');
 l.setAttribute('style','display:block;font-weight:700;margin:12px 0 6px;color:#16233c');
 const i=document.createElement(type==='textarea'?'textarea':'input');
 i.id=id;i.placeholder=ph;if(required)i.required=true;
 i.autocomplete='off';i.value='';i.setAttribute('data-cms-start-empty','1');i.name='cms-visitor-'+id+'-tanpa-autofill';i.setAttribute('data-lpignore','true');i.setAttribute('data-1p-ignore','true');
 if(type==='textarea')i.maxLength=2000;else i.maxLength=type==='email'?120:200;
 if(type==='textarea')i.rows=4;else i.type=type;
 i.setAttribute('style','width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #cfd9ea;border-radius:14px;font:inherit;background:#fff;color:#16233c');
 const err=document.createElement('p');err.id=id+'Error';err.hidden=true;
 err.setAttribute('style','margin:6px 0 0;color:#c0392b;font-size:14px;font-weight:700;line-height:1.45');
 i.setAttribute('aria-describedby',err.id);
 i.addEventListener('input',()=>{if(!err.hidden){err.hidden=true;err.textContent='';i.removeAttribute('aria-invalid');i.style.borderColor='#cfd9ea';i.style.boxShadow=''}});
 wrap.appendChild(l);wrap.appendChild(i);wrap.appendChild(err);return wrap;
}
function visitorFormShell(title,desc){
 const sec=document.createElement('section');sec.dataset.cmsPlugin='visitor-form';
 sec.setAttribute('style','max-width:820px;margin:28px auto;padding:0 20px;box-sizing:border-box;width:100%;font-family:system-ui,sans-serif');
 const card=document.createElement('div');
 card.setAttribute('style','background:#fff;border:1px solid #e3e8f2;border-radius:22px;padding:28px;box-shadow:none;box-sizing:border-box');
 const h=document.createElement('h2');h.textContent=title;
 h.setAttribute('style','margin:0 0 6px;color:#0b1e3f;font-size:24px');
 const p=document.createElement('p');p.textContent=desc;
 p.setAttribute('style','margin:0;color:#4d5f7d;line-height:1.6');
 const form=document.createElement('form');form.noValidate=true;form.autocomplete='off';form.setAttribute('autocomplete','off');form.dataset.cmsStartedAt=String(Date.now());
 const honey=document.createElement('input');honey.type='text';honey.name='website';
 honey.tabIndex=-1;honey.autocomplete='off';honey.setAttribute('aria-hidden','true');honey.setAttribute('aria-label','Jangan diisi');
 honey.setAttribute('style','position:absolute;left:-9999px;width:1px;height:1px;opacity:0');
 const status=document.createElement('p');status.setAttribute('aria-live','polite');status.setAttribute('role','status');
 status.setAttribute('style','min-height:22px;font-weight:700;color:#116149');
 const btn=document.createElement('button');btn.type='submit';
 btn.setAttribute('style','margin-top:16px;padding:13px 22px;border:0;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font-weight:800;cursor:pointer;font:inherit');
 card.appendChild(h);card.appendChild(p);card.appendChild(form);
 form.appendChild(honey);sec.appendChild(card);
 return {sec,card,form,honey,status,btn};
}

/* Balasan lama (sebelum ada kolom tingkat/depth c[5]): balasan admin yang
   tersimpan sesudah komentar lain di artikel yang sama tetap menjorok
   tingkat 1, tidak rata seperti komentar utama. Tingkat eksplisit yang
   sudah tersimpan selalu menang. */
function commentDepth(c,db,hasEarlier){
 const raw=c?c[5]:undefined;
 if(raw!==undefined&&raw!==null&&String(raw).trim()!==''){
  const n=parseInt(raw,10);if(Number.isFinite(n))return Math.max(0,Math.min(4,n));
 }
 if(!hasEarlier)return 0;
 const name=String((c&&c[0])||'').trim().toLowerCase();
 const adminNames=[db&&db.admin&&db.admin.name,db&&db.admin&&db.admin.username,'Admin']
  .map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
 return adminNames.includes(name)?1:0;
}
/* Validasi formulir pengunjung di tempat: semua kesalahan tampil
   sekaligus di dekat kolomnya (bukan tooltip bawaan browser yang hanya
   menunjukkan kolom pertama), fokus pindah ke kolom salah pertama,
   aria-invalid + aria-describedby untuk pembaca layar, dan kesalahan
   hilang begitu kolom diperbaiki. */
function visitorShowErrors(form,status,errors){
 let first=null;
 Object.keys(errors).forEach(id=>{
  const i=document.getElementById(id),err=document.getElementById(id+'Error');
  if(!i||!err)return;
  err.textContent=errors[id];err.hidden=false;
  i.setAttribute('aria-invalid','true');i.style.borderColor='#c0392b';
  i.style.boxShadow='0 0 0 3px rgba(192,57,43,.14)';
  if(!first)first=i;
 });
 const n=Object.keys(errors).length;
 status.style.color='#c0392b';
 status.textContent=n===1?'Ada 1 kolom yang perlu diperbaiki di atas.':'Ada '+n+' kolom yang perlu diperbaiki di atas.';
 if(first)first.focus();
 return n===0;
}
function visitorContactOk(v){
 v=String(v||'').trim();
 if(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v))return true;
 const d=v.replace(/[^0-9]/g,'');
 return /^[+0-9][0-9\s().-]*$/.test(v)&&d.length>=9&&d.length<=15;
}
/* Pengaturan diskusi (Pengaturan → Umum): komentar global bisa
   dimatikan, moderasi manual/otomatis, dan komentar artikel lama
   ditutup otomatis sesudah N hari dari tanggal terbit. Per artikel
   juga bisa ditutup dari editor. Komentar disetujui tetap tampil
   saat ditutup per artikel/otomatis; global nonaktif menyembunyikan
   seluruh bagian komentar. */
function commentCfg(db){
 const st=(db&&db.settings)||{};
 const off=v=>v===0||v===false||v==='0';
 const days=Number.isFinite(+st.commentsCloseDays)?Math.min(3650,Math.max(0,Math.round(+st.commentsCloseDays))):0;
 return {enabled:!off(st.commentsEnabled),moderation:!off(st.commentsModeration),closeDays:days};
}
function articleDateMs(v){
 v=String(v||'').trim();
 let m=v.match(/^(\d{4})-(\d{2})-(\d{2})/);
 if(m)return new Date(+m[1],+m[2]-1,+m[3]).getTime();
 m=v.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
 if(m)return new Date(+m[3],+m[2]-1,+m[1]).getTime();
 const t=Date.parse(v);return Number.isFinite(t)?t:NaN;
}
function commentsOpenFor(db,art){
 const cfg=commentCfg(db);
 if(!cfg.enabled)return {open:false,global:true,cfg};
 if(art&&(art.commentsOpen===0||art.commentsOpen===false||art.commentsOpen==='0'||art.commentsOpen==='tutup'))
  return {open:false,global:false,cfg};
 if(cfg.closeDays>0&&art){
  const t=articleDateMs(art.date);
  if(Number.isFinite(t)&&Date.now()>t+cfg.closeDays*86400000)
   return {open:false,global:false,expired:true,cfg};
 }
 return {open:true,global:false,cfg};
}
/* Form buka kunci dipasang di DOM HIDUP: listener di dokumen parsed
   hilang saat innerHTML disalin ke halaman (pelajaran form plugin). */
function injectUnlockForm(){
 const form=document.querySelector('.cms-unlock-form');
 const art=window.__cmsArticle;
 if(!form||!art||form.dataset.cmsUnlockBound)return;
 form.dataset.cmsUnlockBound='1';
 const key='cmsUnlockTry:'+String(art.path||'');
 const readTry=()=>{try{const v=JSON.parse(sessionStorage.getItem(key)||'null');
  return v&&typeof v==='object'?{n:Math.max(0,parseInt(v.n,10)||0),until:parseInt(v.until,10)||0}:{n:0,until:0}}
  catch(e){return{n:0,until:0}}};
 const writeTry=v=>{try{if(v)sessionStorage.setItem(key,JSON.stringify(v));else sessionStorage.removeItem(key)}catch(e){}};
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  const inp=document.getElementById('cmsUnlockPass');
  const btn=form.querySelector('button[type="submit"]');
  const status=form.querySelector('.cms-unlock-status');
  const v=inp?inp.value:'';if(!v)return;
  const tries=readTry(),now=Date.now();
  if(tries.until>now){
   const mins=Math.max(1,Math.ceil((tries.until-now)/60000));
   if(status){status.style.color='#c0392b';
    status.textContent='Terlalu banyak kata sandi salah. Coba lagi dalam ±'+mins+' menit, atau minta kata sandi yang benar ke pemilik situs.'}
   return;
  }
  if(btn)btn.disabled=true;
  if(status){status.style.color='#4d5f7d';status.textContent='Memeriksa kata sandi…'}
  let ok=false,serverBody=null,serverErr='';
  if(art.locked&&!art.passHash&&window.CmsStore&&CmsStore.backendAvailable
     &&CmsStore.api&&CmsStore.api.public&&CmsStore.api.public.unlock){
   try{const r=await CmsStore.api.public.unlock(art.path,v);
    if(r&&r.ok&&typeof r.body==='string'){ok=true;serverBody=r.body}}
   catch(err){serverErr=(err&&err.message)||''}
  }else{try{ok=(await contentPassHash(v,art.passSalt,art.passVer))===art.passHash}catch(err){}}
  if(ok){writeTry(null);
   try{if(serverBody!==null)sessionStorage.setItem('cmsUnlockBody:'+String(art.path||''),serverBody);
    else sessionStorage.setItem('cmsUnlock:'+String(art.path||''),art.passHash)}catch(err){}
   if(status){status.style.color='#116149';status.textContent='Kata sandi benar — membuka konten…'}
   renderSite();}
  else if(serverErr&&/format lama|terlalu banyak percobaan/i.test(serverErr)){
   if(btn)btn.disabled=false;
   if(status){status.style.color='#c0392b';status.textContent=serverErr}
   if(inp)inp.select();}
  else{
   const n=tries.n+1;
   if(n>=5){writeTry({n:0,until:Date.now()+5*60000});
    if(status){status.style.color='#c0392b';
     status.textContent='Kata sandi salah 5 kali. Form dikunci ±5 menit demi keamanan.'}
    if(btn)btn.disabled=true;setTimeout(()=>{if(btn)btn.disabled=false},5*60000);
   }else{writeTry({n,until:0});
    if(btn)btn.disabled=false;
    if(status){status.style.color='#c0392b';
     status.textContent='Kata sandi salah. Periksa lagi, atau minta kata sandi yang benar ke pemilik situs.'}}
   if(inp)inp.select();}
 });
}
function injectVisitorForms(){
 if(isBawaanHome())return;
 const db=readDb();if(!db||!db.setupDone)return;
 if(document.querySelector('[data-cms-plugin="visitor-form"]'))return;
 const art=window.__cmsArticle;
 if(art&&art.preview)return; /* pratinjau: tanpa form komentar/pesan */
 if(art&&contentLocked(art))return; /* terlindungi: komentar sembunyi sampai terbuka */
 if(art){
  const cstate=commentsOpenFor(db,art);
  if(cstate.global)return; /* komentar dimatikan global: bagian komentar sembunyi total */
  const host=document.querySelector('.cms-article-main')||document.body;
  const {sec,card,form,honey,status,btn}=visitorFormShell('Komentar',
   !cstate.open?'Komentar ditutup untuk artikel ini.'
   :cstate.cfg.moderation?'Komentar dimoderasi dulu sebelum tampil.'
   :'Komentar langsung tampil sesudah dikirim.');
  const approved=(Array.isArray(db.comments)?db.comments:[])
   .filter(c=>Array.isArray(c)&&c[3]==='Setujui'&&(c[2]===art.title||c[2]===art.path));
  const list=document.createElement('div');list.id='cmsCommentList';
  if(approved.length){
   approved.slice(0,50).forEach((c,ci)=>{
    const depth=commentDepth(c,db,ci>0);
    const item=document.createElement('div');
    item.dataset.cmsCommentDepth=String(depth);
    /* Kotak balasan menjorok horizontal NYATA: tepi kiri kotaknya sendiri
       bergeser per tingkat (bukan cuma teks di dalamnya), tingkat 1 pun
       sudah menjorok dari komentar utama. Langkah responsif agar di HP
       kotak tingkat dalam tetap terbaca dan tidak overflow. */
    item.setAttribute('style',depth
     ?'box-sizing:border-box;overflow-wrap:anywhere;margin:10px 0 10px calc('+depth+' * clamp(20px,6vw,32px));padding:12px 14px;border:1px solid #f0dfba;border-left:3px solid #ffd23f;background:#fffdf4;border-radius:14px'
     :'box-sizing:border-box;overflow-wrap:anywhere;border-top:1px solid #eef2f8;padding:14px 2px');
    const b=document.createElement('b');b.textContent=(depth?'↳ ':'')+cleanVisitor(c[0],80);
    const t=document.createElement('p');t.textContent=cleanVisitor(c[1],1000);
    t.setAttribute('style','margin:6px 0 0;color:#33415e;line-height:1.65');
    item.appendChild(b);item.appendChild(t);list.appendChild(item);});
  }
  card.insertBefore(list,form);
  if(backendPublic()&&CmsStore.api&&CmsStore.api.public){
   CmsStore.api.public.comments(art.path).then(res=>{
    const seen=new Set([...list.children].map(el=>el.textContent));
    ((res&&res.comments)||[]).forEach(c=>{
     const key=cleanVisitor(c.name,80)+cleanVisitor(c.body,1000);
     if([...seen].some(t=>t.includes(cleanVisitor(c.body,1000))))return;
     const depth=Math.max(0,Math.min(4,parseInt(c.depth,10)||0));
     const item=document.createElement('div');item.dataset.cmsCommentDepth=String(depth);
     item.setAttribute('style',depth?'box-sizing:border-box;overflow-wrap:anywhere;margin:10px 0 10px calc('+depth+' * clamp(20px,6vw,32px));padding:12px 14px;border:1px solid #f0dfba;border-left:3px solid #ffd23f;background:#fffdf4;border-radius:14px':'box-sizing:border-box;overflow-wrap:anywhere;border-top:1px solid #eef2f8;padding:14px 2px');
     const b=document.createElement('b');b.textContent=(depth?'↳ ':'')+cleanVisitor(c.name,80);
     const t=document.createElement('p');t.textContent=cleanVisitor(c.body,1000);
     t.setAttribute('style','margin:6px 0 0;color:#33415e;line-height:1.65');
     item.appendChild(b);item.appendChild(t);list.appendChild(item);});
   }).catch(()=>{});
  }
  if(!cstate.open){
   const note=document.createElement('p');
   note.textContent=cstate.expired
    ?'Komentar otomatis ditutup karena artikel ini sudah melewati batas '+cstate.cfg.closeDays+' hari sejak terbit.'
    :'Komentar ditutup untuk artikel ini.';
   note.setAttribute('style','margin:16px 0 0;color:#4d5f7d;font-weight:700;line-height:1.6');
   card.appendChild(note);form.remove();host.appendChild(sec);return;
  }
  form.appendChild(visitorField('Nama Anda','cmsCommentName','text','Nama Anda — mis. Budi Santoso',true));
  form.appendChild(visitorField('Komentar Anda','cmsCommentBody','textarea','Tulis komentar Anda…',true));
  btn.textContent='Kirim Komentar';btn.disabled=true;btn.setAttribute('aria-disabled','true');
  btn.classList.add('cms-send-disabled');
  const _chint=document.createElement('p');_chint.id='cmsCommentHint';_chint.className='cms-form-hint';
  _chint.textContent='Isi nama dan komentar Anda — tombol Kirim Komentar aktif sesudahnya.';
  _chint.setAttribute('style','color:#2f4266;font-weight:700;line-height:1.55;margin:10px 0 0');
  btn.setAttribute('aria-describedby','cmsCommentHint');
  form.appendChild(_chint);form.appendChild(btn);form.appendChild(status);
  const _comValid=()=>{const _v=id=>{const el=form.querySelector('#'+id);return el?el.value:''};
   const n=cleanVisitor(_v('cmsCommentName'),80);
   const b=cleanVisitor(_v('cmsCommentBody'),1000);
   return n.length>=2&&b.length>=3&&(b.match(/https?:\/\//gi)||[]).length<=3};
  const _comSync=()=>{const ok=_comValid();btn.disabled=!ok;
   btn.setAttribute('aria-disabled',ok?'false':'true');
   btn.classList.toggle('cms-send-disabled',!ok);
   btn.title=ok?'Kirim komentar':'Isi nama dan komentar dulu';
   const _h=form.querySelector('#cmsCommentHint');
   if(_h)_h.textContent=ok?'Siap dikirim — periksa lagi nama dan komentar Anda.':'Isi nama dan komentar Anda — tombol Kirim Komentar aktif sesudahnya.'};
  form.addEventListener('input',_comSync);_comSync();
  form.addEventListener('submit',e=>{
   e.preventDefault();
   if(btn.disabled)return;
   if(honey.value){status.textContent='Terima kasih, komentar diterima.';form.reset();_comSync();return}
   const name=cleanVisitor(document.getElementById('cmsCommentName').value,80);
   const body=cleanVisitor(document.getElementById('cmsCommentBody').value,1000);
   const errors={};
   if(name.length<2)errors.cmsCommentName='Nama wajib diisi (minimal 2 karakter).';
   if(body.length<3)errors.cmsCommentBody='Komentar wajib diisi (minimal 3 karakter).';
   else if((body.match(/https?:\/\//gi)||[]).length>3)errors.cmsCommentBody='Terlalu banyak tautan (maksimal 3).';
   if(!visitorShowErrors(form,status,errors))return;
   if(!visitorRateOk()){status.style.color='#c0392b';status.textContent='Terlalu sering mengirim, coba lagi beberapa menit.';return}
   /* Cek ulang keadaan terbaru: admin bisa saja baru menutup komentar
      sesudah halaman ini dibuka. */
   const fresh=readDb()||db;
   const freshArt=(fresh.articles||[]).find(x=>x&&String(x.slug||'').replace(/^\/+|\/+$/g,'').toLowerCase()===String(art.path||'').replace(/^\/+|\/+$/g,'').toLowerCase());
   const nowState=commentsOpenFor(fresh,freshArt?{commentsOpen:freshArt.commentsOpen,date:freshArt.d}:art);
   if(!nowState.open){status.style.color='#c0392b';status.textContent='Komentar baru saja ditutup untuk artikel ini.';return}
   const auto=!nowState.cfg.moderation;
   if(backendPublic()){
    btn.disabled=true;status.style.color='#4d5f7d';status.textContent='Mengirim komentar…';
    CmsStore.api.public.comment(art.path,{name,body,website:honey.value||'',
     form_started_at:Number(form.dataset.cmsStartedAt)||Date.now()-10000}).then(res=>{
     const approved=res&&res.comment&&res.comment.status==='approved';
     status.style.color='#116149';
     status.textContent=approved?'Terima kasih, komentar langsung tampil.':'Terima kasih, komentar menunggu moderasi.';
     form.reset();form.dataset.cmsStartedAt=String(Date.now());_comSync();
     if(approved){const item=document.createElement('div');
      item.setAttribute('style','box-sizing:border-box;overflow-wrap:anywhere;border-top:1px solid #eef2f8;padding:14px 2px');
      const b=document.createElement('b');b.textContent=name;
      const t=document.createElement('p');t.textContent=body;
      t.setAttribute('style','margin:6px 0 0;color:#33415e;line-height:1.65');
      item.appendChild(b);item.appendChild(t);
      const lst=document.getElementById('cmsCommentList');if(lst)lst.appendChild(item);}
    }).catch(err=>{btn.disabled=false;status.style.color='#c0392b';
     status.textContent=(err&&err.message)||'Komentar gagal terkirim, coba lagi.'});
    return;
   }
   if(visitorStore('comments',[name,body,art.title||art.path||'',auto?'Setujui':'Menunggu',new Date().toISOString(),0])){
    status.style.color='#116149';
    status.textContent=auto?'Terima kasih, komentar langsung tampil.':'Terima kasih, komentar menunggu moderasi.';
    form.reset();_comSync();
    if(auto){const item=document.createElement('div');
     item.setAttribute('style','box-sizing:border-box;overflow-wrap:anywhere;border-top:1px solid #eef2f8;padding:14px 2px');
     const b=document.createElement('b');b.textContent=name;
     const t=document.createElement('p');t.textContent=body;
     t.setAttribute('style','margin:6px 0 0;color:#33415e;line-height:1.65');
     item.appendChild(b);item.appendChild(t);
     const lst=document.getElementById('cmsCommentList');if(lst)lst.insertBefore(item,lst.firstChild);}
   }else{status.style.color='#c0392b';status.textContent='Gagal menyimpan, coba lagi.'}
  });
  host.appendChild(sec);return;
 }
 const {sec,card,form,honey,status,btn}=visitorFormShell('Hubungi Kami','Ada pertanyaan? Chat WhatsApp untuk respons cepat, atau kirim pesan lewat formulir.');
 sec.id='kontak-cms';sec.dataset.cmsContactCompact='1';
 /* Ringkas, tidak berisik berulang di semua halaman: yang tampil hanya
    strip kontak + tombol; formulir penuh baru terbuka saat diminta
    (klik Kirim Pesan, tautan Hubungi Kami di footer, atau alamat
    #kontak/#kontak-cms). Isi/validasi formulir tetap sama. */
 const _waC=String(((db.settings||{}).wa)||'').replace(/[^0-9]/g,'');
 const _bar=document.createElement('div');_bar.className='cms-contact-bar';
 _bar.setAttribute('style','display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:16px');
 if(_waC.length>=9&&_waC.length<=15){
  const _waA=document.createElement('a');_waA.className='cms-contact-wa';
  _waA.href='https://wa.me/'+_waC+'?text='+encodeURIComponent('Halo, saya mau bertanya.');
  _waA.target='_blank';_waA.rel='noopener noreferrer';_waA.textContent='Chat WhatsApp';
  _waA.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;padding:10px 20px;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;box-sizing:border-box');
  _bar.appendChild(_waA)}
 const _tog=document.createElement('button');_tog.type='button';_tog.className='cms-contact-toggle';
 _tog.textContent='Kirim Pesan';_tog.setAttribute('aria-expanded','false');_tog.setAttribute('aria-controls','cmsContactFormWrap');
 _tog.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;padding:10px 20px;border-radius:999px;border:2px solid #0b1e3f;background:#fff;color:#0b1e3f;font-weight:800;cursor:pointer;font:inherit;box-sizing:border-box');
 _bar.appendChild(_tog);card.appendChild(_bar);
 /* fix74 catatan privasi dekat form Hubungi Kami: terlihat sejak
    strip kontak (sebelum form dibuka) dan tetap tepat di atas
    form saat terbuka — data hanya untuk membalas, jangan kirim
    kata sandi/PIN/OTP, tautan ke Kebijakan Privasi. */
 const _priv=document.createElement('p');_priv.id='cmsContactPrivacyNote';_priv.className='cms-contact-privacy-note';
 _priv.setAttribute('style','margin:14px 0 0;padding:12px 16px;border:1.5px solid #b9c7de;border-radius:16px;background:#f4f7fd;color:#24365c;font-size:14px;line-height:1.6;box-sizing:border-box');
 _priv.appendChild(document.createTextNode('🔒 Privasi: nama, kontak, dan pesan Anda hanya dipakai untuk membalas pesan ini — tidak dijual atau dibagikan untuk iklan. Jangan kirim kata sandi, PIN, atau kode OTP. Baca '));
 const _privA=document.createElement('a');_privA.href=CMS_BASE+'privasi';_privA.textContent='Kebijakan Privasi';
 _privA.setAttribute('style','color:#7a5c00;font-weight:800');_priv.appendChild(_privA);
 _priv.appendChild(document.createTextNode(' untuk cara data disimpan dan cara meminta penghapusan.'));
 card.appendChild(_priv);
 const _wrap=document.createElement('div');_wrap.id='cmsContactFormWrap';_wrap.hidden=true;
 card.appendChild(_wrap);_wrap.appendChild(form);
 const _openContact=(focus)=>{
  _wrap.hidden=false;_tog.setAttribute('aria-expanded','true');_tog.textContent='Tutup Formulir';
  if(focus){const n=form.querySelector('#cmsMsgName');if(n)n.focus()}};
 const _closeContact=()=>{_wrap.hidden=true;_tog.setAttribute('aria-expanded','false');_tog.textContent='Kirim Pesan'};
 _tog.addEventListener('click',()=>{_wrap.hidden?_openContact(true):_closeContact()});
 sec._cmsOpenContact=_openContact;
 if(['#kontak','#kontak-cms'].includes(location.hash))_openContact(false);
 form.appendChild(visitorField('Nama Anda','cmsMsgName','text','Nama Anda — mis. Budi Santoso',true));
 form.appendChild(visitorField('WhatsApp/Email Anda','cmsMsgContact','text','mis. 0812-3456-7890 atau nama@email.com',true));
 form.appendChild(visitorField('Pesan Anda','cmsMsgBody','textarea','mis. Saya mau bertanya tentang layanan Anda…',true));
 btn.textContent='Kirim Pesan';btn.disabled=true;btn.setAttribute('aria-disabled','true');
 btn.classList.add('cms-send-disabled');
 const _hint=document.createElement('p');_hint.id='cmsMsgHint';_hint.className='cms-form-hint';
 _hint.textContent='Isi nama, WhatsApp/email yang benar, dan pesan Anda — tombol Kirim Pesan aktif sesudahnya.';
 _hint.setAttribute('style','color:#2f4266;font-weight:700;line-height:1.55;margin:10px 0 0');
 btn.setAttribute('aria-describedby','cmsMsgHint cmsContactPrivacyNote');
 form.appendChild(_hint);form.appendChild(btn);form.appendChild(status);
 const _msgValid=()=>{const _v=id=>{const el=form.querySelector('#'+id);return el?el.value:''};
  const n=cleanVisitor(_v('cmsMsgName'),80);
  const c=cleanVisitor(_v('cmsMsgContact'),120);
  const b=cleanVisitor(_v('cmsMsgBody'),1500);
  return n.length>=2&&visitorContactOk(c)&&b.length>=3&&(b.match(/https?:\/\//gi)||[]).length<=3};
 const _msgSync=()=>{const ok=_msgValid();btn.disabled=!ok;
  btn.setAttribute('aria-disabled',ok?'false':'true');
  btn.classList.toggle('cms-send-disabled',!ok);
  btn.title=ok?'Kirim pesan':'Isi nama, WhatsApp/email yang benar, dan pesan dulu';
  const _h=form.querySelector('#cmsMsgHint');
  if(_h)_h.textContent=ok?'Siap dikirim — periksa lagi nama, kontak, dan pesan Anda.':'Isi nama, WhatsApp/email yang benar, dan pesan Anda — tombol Kirim Pesan aktif sesudahnya.'};
 form.addEventListener('input',_msgSync);_msgSync();
 form.addEventListener('submit',e=>{
  e.preventDefault();if(btn.disabled)return;
  if(honey.value){status.textContent='Terima kasih, pesan diterima.';form.reset();_msgSync();return}
  const name=cleanVisitor(document.getElementById('cmsMsgName').value,80);
  const contact=cleanVisitor(document.getElementById('cmsMsgContact').value,120);
  const body=cleanVisitor(document.getElementById('cmsMsgBody').value,1500);
  const errors={};
  if(name.length<2)errors.cmsMsgName='Nama wajib diisi (minimal 2 karakter).';
  if(!visitorContactOk(contact))errors.cmsMsgContact='Isi nomor WhatsApp yang benar (9–15 digit) atau alamat email yang benar.';
  if(body.length<3)errors.cmsMsgBody='Pesan wajib diisi (minimal 3 karakter).';
  else if((body.match(/https?:\/\//gi)||[]).length>3)errors.cmsMsgBody='Terlalu banyak tautan (maksimal 3).';
  if(!visitorShowErrors(form,status,errors))return;
  if(!visitorRateOk()){status.style.color='#c0392b';status.textContent='Terlalu sering mengirim, coba lagi beberapa menit.';return}
  if(backendPublic()){
   btn.disabled=true;status.style.color='#4d5f7d';status.textContent='Mengirim pesan…';
   const isEmail=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact);
   CmsStore.api.public.message({name,body,website:honey.value||'',
    email:isEmail?contact:'',phone:isEmail?'':contact,
    form_started_at:Number(form.dataset.cmsStartedAt)||Date.now()-10000}).then(()=>{
    status.style.color='#116149';status.textContent='Terima kasih, pesan sudah terkirim.';
    form.reset();form.dataset.cmsStartedAt=String(Date.now());_msgSync();
   }).catch(err=>{btn.disabled=false;status.style.color='#c0392b';
    status.textContent=(err&&err.message)||'Pesan gagal terkirim, coba lagi.'});
   return;
  }
  if(visitorStore('messages',[name,body,contact,new Date().toISOString(),'Baru'])){
   status.style.color='#116149';status.textContent='Terima kasih, pesan sudah terkirim.';form.reset();_msgSync();
  }else{status.style.color='#c0392b';status.textContent='Gagal menyimpan, coba lagi.'}
 });
 const footer=document.querySelector('footer');
 if(footer&&footer.parentNode)footer.parentNode.insertBefore(sec,footer);
 else document.body.appendChild(sec);
 /* Tautan Hubungi Kami di footer membuka formulir ringkas yang sama
    di halaman ini (bukan lompat beranda / form dobel). */
 document.querySelectorAll('.cms-footer-contact-link').forEach(a=>{
  a.setAttribute('href','#kontak-cms');
  a.addEventListener('click',e=>{e.preventDefault();_openContact(false);
   sec.scrollIntoView({behavior:'smooth',block:'start'})})});
}


/* ===== Mode perawatan =====
   Aktif: pengunjung melihat halaman perawatan di semua alamat publik
   (beranda/artikel/arsip/kategori/tag/penulis/alamat tak dikenal),
   tanpa views/GA/AdSense/form/bagikan, noindex. Yang sedang login
   (sesi terverifikasi sama seperti admin) dan pratinjau draf tetap
   melihat situs asli. Perkiraan selesai lewat = mati otomatis.
   Produksi: server membalas 503 + Retry-After untuk pengunjung. */
function maintenanceInfo(db){
 const st=(db&&db.settings)||{};
 if(st.maintenance!=1)return null;
 const until=Date.parse(st.maintenanceUntil||'');
 if(Number.isFinite(until)&&until<=Date.now())return null;
 return {st,until:Number.isFinite(until)?until:0};
}
async function validFrontSession(db){
 try{
  let raw=sessionStorage.getItem('cmsSessionV2')||localStorage.getItem('cmsSessionV2');
  if(!raw)return false;
  const rec=JSON.parse(raw);
  if(!rec||typeof rec!=='object'||!rec.id||!rec.v||!rec.exp||Date.now()>rec.exp)return false;
  if(rec.seen&&Date.now()-rec.seen>4*3600*1000)return false;
  const u=String(rec.u||'').toLowerCase();let hash='',ver=1;
  if(rec.k==='admin'){
   if(!db.admin||!db.admin.passHash)return false;
   if(u!==String(db.admin.username||'').toLowerCase()&&u!==String(db.admin.email||'').toLowerCase())return false;
   hash=db.admin.passHash;ver=db.admin.sessionVer||1;
  }else{
   const usr=(db.users||[]).find(x=>Array.isArray(x)&&String(x[1]).toLowerCase()===u&&x[4]&&x[3]!=='Nonaktif');
   if(!usr)return false;hash=usr[4];ver=usr[7]||1;
  }
  const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(hash+'.'+rec.id+'.'+rec.exp+'.'+rec.k+'.'+rec.u+'.'+ver));
  const expect=[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
  return expect===rec.v;
 }catch(e){return false}
}
function renderMaintenance(db,info){
 const st=info.st;
 const site=brandName().slice(0,100);
 const title=String(st.maintenanceTitle||'').trim().slice(0,100)||'Situs sedang dalam perawatan';
 const msg=String(st.maintenanceMsg||'').trim().slice(0,500)
  ||'Kami sedang memperbarui situs agar lebih cepat dan nyaman. Silakan kembali lagi sebentar lagi.';
 const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
 const _logo=siteLogo(db);
 const wa=String(st.wa||'').replace(/[^0-9]/g,'');
 let untilText='';
 if(info.until){try{untilText=new Intl.DateTimeFormat('id-ID',{dateStyle:'full',timeStyle:'short',
  timeZone:['Asia/Jakarta','Asia/Makassar','Asia/Jayapura'].includes(st.tz)?st.tz:'Asia/Jakarta'}).format(new Date(info.until))}catch(e){}}
 document.head.innerHTML='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  +'<meta name="robots" content="noindex,nofollow"><meta name="description" content="'+escHtml(msg.slice(0,180))+'">'
  +'<link rel="icon" href="'+escHtml(_logo.src)+'"><title></title>';
 document.title=title+' — '+site;try{applyVerification(document,db)}catch(e){}
 document.body.className='';document.body.removeAttribute('style');
 document.body.innerHTML='<main style="min-height:100vh;display:grid;place-items:center;padding:24px 18px;box-sizing:border-box;background:#f4f6fb;font-family:system-ui,sans-serif;color:#16233c">'
  +'<section style="max-width:560px;width:100%;background:#fff;border:1px solid #e3e8f2;border-radius:26px;box-shadow:none;padding:38px 30px;text-align:center;box-sizing:border-box">'
  +'<img src="'+escHtml(_logo.src)+'" alt="Logo '+escHtml(site)+'" width="72" height="72" style="border-radius:18px;object-fit:contain">'
  +'<p style="margin:16px 0 4px;font-weight:900;color:#0b1e3f">'+escHtml(site)+'</p>'
  +'<h1 style="margin:6px 0 12px;font-size:clamp(28px,6vw,40px);line-height:1.15;color:#0b1e3f">'+escHtml(title)+'</h1>'
  +msg.split(/\n{2,}/).map(p=>'<p style="margin:0 0 12px;line-height:1.7;color:#47597a">'+escHtml(p).replace(/\n/g,'<br>')+'</p>').join('')
  +(untilText?'<p style="margin:16px 0 0;background:#fff8dd;border:1px solid #f0dfba;border-radius:16px;padding:12px 16px;line-height:1.6">Perkiraan selesai:<br><b>'+escHtml(untilText)+'</b></p>':'')
  +((wa.length>=9&&wa.length<=15)?'<p style="margin:22px 0 0"><a href="https://wa.me/'+wa+'?text='+encodeURIComponent('Halo, saya melihat situs '+site+' sedang dalam perawatan.')+'" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);font-weight:800;text-decoration:none;padding:13px 22px;border-radius:999px">Chat via WhatsApp</a></p>':'')
  +'<p style="margin:24px 0 0;font-size:14px;color:#4d5f7d">Pemilik situs? <a href="'+CMS_BASE+lp+'/" style="color:#7a5c00;font-weight:800">Masuk dashboard</a></p>'
  +'</section></main>';
}
function injectMaintBanner(){
 if(!window.__cmsMaintBypass||document.querySelector('[data-cms-maint-banner]'))return;
 const db=dbOrDefault(),st=db.settings||{};
 const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
 const bar=document.createElement('div');
 bar.dataset.cmsMaintBanner='1';bar.setAttribute('role','status');
 bar.style.cssText='position:relative;z-index:2147483001;background:#fff3c4;color:#5c4700;border-bottom:2px solid #e8b400;text-align:center;padding:10px 16px;font:700 14px/1.5 system-ui,sans-serif;box-sizing:border-box';
 bar.textContent='🛠 Mode perawatan aktif — pengunjung melihat halaman perawatan. Anda melihat situs asli karena sedang login. ';
 const a=document.createElement('a');a.href=CMS_BASE+lp+'/#domain';a.textContent='Atur / matikan';
 a.style.cssText='color:#7a5c00;font-weight:900';
 bar.appendChild(a);
 document.body.insertBefore(bar,document.body.firstChild);
}

const landingHead=document.head.innerHTML,landingBody=document.body.innerHTML,landingClass=document.body.className;
let renderToken=0;
/* Artikel/halaman publik disegarkan dari data terbaru tiap render, jadi
   perubahan menu gabung/ganti, judul, isi, sampai artikel dicabut dari
   Terbit langsung berlaku TANPA reload halaman (dulu 404.html reload). */
function staticHomePage(db){const st=(db&&db.settings)||{};if(st.homeMode!=='page')return null;
 const slug=String(st.homePageSlug||'').replace(/^\/+|\/+$/g,'').toLowerCase();if(!slug)return null;
 return (db.pages||[]).find(p=>Array.isArray(p)&&p[2]==='Terbit'&&String(p[1]||'').replace(/^\/+|\/+$/g,'').toLowerCase()===slug)||null}
function refreshArticle(){
 if(window.__cmsArchive||window.__cmsCatalog||window.__cmsProduct||window.__cmsAgenda||window.__cmsFaq||window.__cmsPrivasi||window.__cmsTesti||window.__cmsTestiDetail||window.__cmsGaleri||window.__cmsTim||window.__cmsPortofolio)return true;
 const art=window.__cmsArticle;if(!art||!art.path)return true;
 if(art.preview)return true; /* pratinjau draf: jangan cari versi terbit, jangan hitung views */
 const db=readDb();if(!db||!db.setupDone)return true;
 const path=String(art.path).replace(/^\/+|\/+$/g,'').toLowerCase();
 const a=(db.articles||[]).find(x=>x&&x.s==='Terbit'&&String(x.slug||'').replace(/^\/+|\/+$/g,'').toLowerCase()===path);
 const pg=!a&&(db.pages||[]).find(p=>Array.isArray(p)&&p[2]==='Terbit'&&String(p[1]||'').replace(/^\/+|\/+$/g,'').toLowerCase()===path);
 if(!a&&!pg)return false;
 const st=db.settings||{};
 /* Penghitung dibaca: sekali per sesi browser per artikel, lalu kabari
    tab admin agar kolom Views ikut berubah tanpa reload. */
 if(a&&!a.locked&&!(a.passHash&&(()=>{try{return sessionStorage.getItem('cmsUnlock:'+path)!==a.passHash}catch(e){return true}})())){try{const k='cmsViewed:'+path;
  if(!sessionStorage.getItem(k)){sessionStorage.setItem(k,'1');
   a.v=(parseInt(a.v,10)||0)+1;
   writeDb(db);
   try{new BroadcastChannel('cmsMasaanSync').postMessage({at:Date.now(),views:path})}catch(e){}
  }}catch(e){}}
 const _locked=a?!!(a.locked||a.passHash):!!(pg[7]===1||pg[5]);
 window.__cmsArticle={kind:a?'article':'page',homeStatic:!!art.homeStatic,title:a?a.t:pg[0],body:(_locked&&unlockedBody(path))||(a?(a.body||''):pg[3]||''),locked:_locked?1:0,
  desc:a?(a.meta||''):(pg[4]||''),cat:a?(a.cat||''):'',date:a?(a.d||''):'',path,
  tags:a?(a.tags||''):'',author:a?articleAuthorFallback(db,a):'',imgId:a?(a.imgId||''):'',pin:a?(a.pin===1||a.pin===true||a.pin==='1'?1:0):0,commentsOpen:a?((a.commentsOpen===0||a.commentsOpen===false||a.commentsOpen==='0'||a.commentsOpen==='tutup')?0:1):1,passSalt:a?(a.passSalt||''):String(pg[5]||'').split(':')[0]||'',passHash:a?(a.passHash||''):String(pg[5]||'').split(':')[1]||'',passVer:a?(a.passVer===2?2:0):(pg[7]===2?2:0),views:a?(parseInt(a.v,10)||0):0,
  parent:a?'':(pg[6]||''),site:brandName()};
 return true;
}
/* Catatan 404: alamat publik yang tidak ditemukan dicatat (maks 100,
   kunjungan digabung) agar admin tahu backlink putus dan bisa membuat
   redirect dari menu SEO. Pintu login/pratinjau/perawatan/berkas aset
   tidak dicatat; query string dibuang agar token tidak ikut tersimpan.
   Sekali per alamat per muat halaman. Produksi dicatat server-side. */
function recordNotFound(){
 try{
  if(window.__cmsMaintenanceOnly)return;
  if(window.__cmsArticle&&window.__cmsArticle.preview)return;
  const db=readDb();if(!db||!db.setupDone)return;
  let p='';try{p=decodeURIComponent(location.pathname)}catch(e){p=location.pathname}
  p=p.replace(/\/+$/,'').toLowerCase();
  if(!p||p==='/'||p.length>200||!/^\/[a-z0-9][a-z0-9\-_\/\.]*$/.test(p))return;
  const first=p.slice(1).split('/')[0].split('.')[0];
  const st=db.settings||{};
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  if(['admin','login','pratinjau','assets','api','artikel','blog','cari','katalog','agenda','faq','testimoni','galeri','tim','portofolio','opini','redaksi','kursus'].includes(first)||first===lp)return;
  if(/\.(png|jpe?g|gif|webp|svg|ico|css|js|json|xml|txt|pdf|zip|woff2?|mp4|mp3)$/.test(p))return;
  if(window.__cms404Recorded===p)return;window.__cms404Recorded=p;
  let ref='';try{if(document.referrer){const u=new URL(document.referrer);
   ref=u.origin===location.origin?(u.pathname.replace(/\/+$/,'')||'/'):u.hostname}}catch(e){}
  ref=ref.replace(/[<>"']/g,'').slice(0,160);if(ref===p)ref='';
  const list=Array.isArray(db.notFound)?db.notFound:[];
  const at=new Date().toISOString();
  const ex=list.find(x=>Array.isArray(x)&&String(x[0]).toLowerCase()===p);
  if(ex){ex[1]=Math.min(999999,(parseInt(ex[1],10)||0)+1);ex[2]=at;if(ref)ex[3]=ref;
   db.notFound=[ex,...list.filter(x=>x!==ex)].slice(0,100)}
  else db.notFound=[[p,1,at,ref],...list].slice(0,100);
  writeDb(db);
  try{new BroadcastChannel('cmsMasaanSync').postMessage({at:Date.now(),notFound:p})}catch(e){}
 }catch(e){}
}
/* Konteks 404: judul, pesan, CTA, dan pencarian sesuai alamat yang
   dicari. Katalog mencari produk/layanan di /katalog?q=, artikel
   mencari artikel/halaman di /cari?q=. */
function notFoundContext(){
 let p='';try{p=decodeURIComponent(location.pathname).replace(/^\/+|\/+$/g,'').toLowerCase()}catch(e){}
 const seg=p.split('/');
 const base={seg,searchAction:CMS_BASE+'cari',searchLabel:'Cari artikel atau halaman',
  searchPlaceholder:'Cari artikel atau halaman…',crumb:''};
 if(seg[0]==='artikel'||seg[0]==='blog')return{...base,crumb:'Artikel',
  title:'Artikel tidak ditemukan',
  desc:'Artikel yang Anda cari tidak ditemukan atau sudah dipindah. Lihat artikel lain atau cari judulnya.',
  cta:'Lihat semua artikel',ctaHref:CMS_BASE+'artikel'};
 if(seg[0]==='katalog')return{...base,crumb:'Katalog',
  title:'Produk tidak ditemukan',
  desc:'Produk atau layanan yang Anda cari tidak ditemukan. Lihat katalog lengkapnya atau cari nama produknya.',
  cta:'Lihat katalog',ctaHref:CMS_BASE+'katalog',
  searchAction:CMS_BASE+'katalog',searchLabel:'Cari produk atau layanan',
  searchPlaceholder:'Cari produk atau layanan…'};
 if(seg[0]==='kategori')return{...base,crumb:'Artikel',title:'Kategori tidak ditemukan',
  desc:'Kategori artikel itu tidak ditemukan. Lihat semua artikel atau cari judulnya.',
  cta:'Lihat semua artikel',ctaHref:CMS_BASE+'artikel'};
 if(seg[0]==='tag')return{...base,crumb:'Artikel',title:'Tag tidak ditemukan',
  desc:'Tag artikel itu tidak ditemukan. Lihat semua artikel atau cari judulnya.',
  cta:'Lihat semua artikel',ctaHref:CMS_BASE+'artikel'};
 if(seg[0]==='penulis')return{...base,crumb:'Artikel',title:'Penulis tidak ditemukan',
  desc:'Penulis itu tidak ditemukan. Lihat semua artikel atau cari judulnya.',
  cta:'Lihat semua artikel',ctaHref:CMS_BASE+'artikel'};
 return{...base,title:'Halaman tidak ditemukan',
  desc:'Halaman yang Anda cari tidak ditemukan. Mungkin alamatnya berubah — cari di bawah atau kembali ke beranda.',
  cta:'Kembali ke halaman utama',ctaHref:CMS_BASE};
}
function buildNotFoundMain(doc,db){
 const ctx=notFoundContext();
 const main=doc.createElement('main');main.className='cms-notfound-main';
 main.setAttribute('style','max-width:860px;margin:0 auto;padding:40px 20px 64px;box-sizing:border-box;width:100%;display:block;text-align:left;flex:1 1 auto;align-self:stretch;min-width:0');
 if(ctx.crumb){const bc=doc.createElement('nav');bc.setAttribute('aria-label','Breadcrumb');
  bc.setAttribute('style','font-size:14px;color:#4d5f7d;margin-bottom:14px');
  const b1=doc.createElement('a');b1.href=CMS_BASE;b1.textContent='Beranda';
  b1.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none;min-height:44px;display:inline-flex;align-items:center');bc.appendChild(b1);
  bc.appendChild(doc.createTextNode(' › '));const _bcNf=doc.createElement('span');_bcNf.textContent=ctx.crumb;_bcNf.className='cms-breadcrumb-current';_bcNf.setAttribute('aria-current','page');_bcNf.setAttribute('style','color:#33415e;font-weight:800');bc.appendChild(_bcNf);main.appendChild(bc)}
 const card=doc.createElement('section');card.className='cms-notfound-card';
 card.setAttribute('style','background:#fff;border:1px solid #e3e8f2;border-radius:26px;box-shadow:none;padding:clamp(28px,5vw,44px);text-align:center;box-sizing:border-box');
 const big=doc.createElement('p');big.textContent='404';big.setAttribute('aria-hidden','true');
 big.setAttribute('style','margin:0;font-size:clamp(56px,10vw,84px);line-height:1;font-weight:900;color:#0b1e3f;letter-spacing:-.02em');
 card.appendChild(big);
 const h1=doc.createElement('h1');h1.textContent=ctx.title;
 h1.setAttribute('style','margin:12px 0 10px;font-size:clamp(26px,4.5vw,36px);line-height:1.15;color:#0b1e3f');
 card.appendChild(h1);
 const desc=doc.createElement('p');desc.textContent=ctx.desc;
 desc.setAttribute('style','margin:0 auto;color:#47597a;line-height:1.7;max-width:560px');
 card.appendChild(desc);
 const form=doc.createElement('form');form.method='get';form.action=ctx.searchAction;
 form.setAttribute('role','search');
 form.setAttribute('style','display:flex;gap:8px;margin:24px auto 0;max-width:560px;flex-wrap:wrap;justify-content:center');
 const label=doc.createElement('label');label.htmlFor='nfQ';label.textContent=ctx.searchLabel;
 label.setAttribute('style','position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden');
 const input=doc.createElement('input');input.id='nfQ';input.name='q';input.type='search';
 input.placeholder=ctx.searchPlaceholder;input.setAttribute('aria-label',ctx.searchLabel);
 input.setAttribute('style','flex:1 1 220px;min-width:min(220px,100%);box-sizing:border-box;padding:13px 18px;min-height:50px;border:1px solid #cfd9ea;border-radius:999px;font:inherit;font-size:16px;background:#fff;color:#16233c');
 const btn=doc.createElement('button');btn.type='submit';btn.textContent='Cari';
 btn.setAttribute('style','padding:13px 24px;min-height:50px;border:0;border-radius:999px;background:var(--cms-tone-solid,#0b1e3f);color:var(--cms-tone-head,#ffd23f);font:inherit;font-weight:900;cursor:pointer;box-sizing:border-box');
 form.appendChild(label);form.appendChild(input);form.appendChild(btn);
 card.appendChild(form);
 const ctas=doc.createElement('p');
 ctas.setAttribute('style','display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin:22px 0 0');
 const primary=doc.createElement('a');primary.href=ctx.ctaHref;primary.textContent=ctx.cta;
 primary.setAttribute('style','display:inline-flex;align-items:center;min-height:48px;padding:12px 22px;border-radius:999px;background:#ffd23f;color:#171200;font-weight:900;text-decoration:none;box-sizing:border-box');
 ctas.appendChild(primary);
 siteNavLinks().forEach(([label2,href])=>{
  if(normNavHref(href)===normNavHref(ctx.ctaHref))return;
  const a=doc.createElement('a');a.href=href;a.textContent=label2;
  a.setAttribute('style','display:inline-flex;align-items:center;min-height:48px;padding:12px 20px;border-radius:999px;border:1px solid #cfd9ea;background:#fff;color:#0b1e3f;font-weight:800;text-decoration:none;box-sizing:border-box');
  ctas.appendChild(a);
 });
 card.appendChild(ctas);
 main.appendChild(card);
 return main;
}
/* 404 di dalam tema aktif: header (bar promo/logo/tombol), footer gelap,
   menu bawah, dan plugin melayang sama seperti halaman normal; hanya
   isi tengah diganti kartu 404. Slot iklan dibuang dari 404. */
function applyNotFoundToDoc(doc,db){
 const st=(db&&db.settings)||{};
 const site=brandName();
 const ctx=notFoundContext();
 const ti=doc.querySelector('title');if(ti)ti.textContent=ctx.title+' — '+site;
 let md=doc.querySelector('meta[name="description"]');
 if(!md){md=doc.createElement('meta');md.name='description';doc.head.appendChild(md)}
 md.setAttribute('content',ctx.desc);
 syncSocialMeta(doc,ti?ti.textContent:'',ctx.desc,location.origin+location.pathname);
 doc.head.querySelectorAll('link[rel="canonical"]').forEach(e=>e.remove());
 applyRobotsMeta(doc,db,'noindex,follow');
 doc.querySelectorAll('[data-cms-plugin="adsense-slot"]').forEach(e=>e.remove());
 const main=buildNotFoundMain(doc,db);
 const footer=doc.querySelector('footer');
 [...doc.body.children].forEach(el=>{
  const tag=el.tagName.toLowerCase();
  if(tag==='header'||tag==='footer'||tag==='nav')return;
  if(el.dataset&&el.dataset.cmsPlugin)return;
  if(tag==='main'||tag==='section')el.remove();
  else if(el.classList&&(el.classList.contains('strip')||el.classList.contains('main-posts')))el.remove();
 });
 if(footer)doc.body.insertBefore(main,footer);else doc.body.appendChild(main);
 doc.querySelectorAll('a[href^="#"]').forEach(a=>{
  if(a.closest('.cms-notfound-main'))return;
  const h=a.getAttribute('href');if(h&&h.length>1)a.setAttribute('href',CMS_BASE+h);
 });
 doc.querySelectorAll('a[href="admin/"]').forEach(a=>{
  const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?st.loginPath:'admin';
  a.setAttribute('href',CMS_BASE+lp+'/');
 });
 markActiveNav(doc);
}
function renderNotFound(){
 /* Fallback tanpa tema aktif (semua template dihapus / tema gagal
    dimuat): kerangka bawaan konsisten header + kartu 404 + footer,
    nav aktif konteks, menu bawah mobile, plugin melayang — bukan
    kartu minimal tanpa navigasi. Tema aktif ditangani renderSite
    lewat applyNotFoundToDoc di dalam tema itu sendiri. */
 recordNotFound();
 const db=dbOrDefault(),st=db.settings||{};
 const site=brandName();
 const ctx=notFoundContext();
 const html='<!doctype html><html lang="id"><head><meta charset="utf-8">'
  +'<meta name="viewport" content="width=device-width,initial-scale=1"><title></title>'
  +'<style>body{margin:0;font-family:system-ui,sans-serif;background:#f4f6fb;color:#16233c}'
  +'header.site,footer.site{max-width:1120px;margin:auto;padding:20px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;box-sizing:border-box}'
  +'header.site a{font-weight:900;color:#0b1e3f;text-decoration:none}footer.site{color:#4d5f7d;font-size:14px}'
  +'h1,h2,h3,p,a,span{overflow-wrap:anywhere}img,video,iframe{max-width:100%}input,select,textarea{font-size:16px}'
  +'@media(pointer:coarse){button{min-height:44px}}</style></head><body>'
  +'<header class="site"><a href="'+CMS_BASE+'">'+escHtml(site)+'</a></header>'
  +'<footer class="site"><span>\u00a9 <span id="tahun"></span> '+escHtml(site)+'</span></footer>'
  +'</body></html>';
 const parsed=new DOMParser().parseFromString(html,'text/html');
 applyCustomMenus(parsed,db,true);applyPlugins(parsed,db);
 applyNotFoundToDoc(parsed,db);
 document.head.innerHTML=parsed.head.innerHTML;
 try{applySiteLogo(document,db);applyVerification(document,db)}catch(e){}
 document.body.className='';document.body.removeAttribute('style');
 document.body.innerHTML=parsed.body.innerHTML;
 document.title=ctx.title+' \u2014 '+site;
 const y=document.getElementById('tahun');if(y)y.textContent=new Date().getFullYear();
 markActiveNav(document);adjustFloatingButtons();
 injectVisitorForms();
}
/* Keadaan pengunjung yang tidak boleh hilang saat sinkron tanpa reload:
   posisi scroll, isian form komentar/pesan, menu hamburger terbuka. */
function captureVisitorState(){
 const fields={};
 ['cmsCommentName','cmsCommentBody','cmsMsgName','cmsMsgContact','cmsMsgBody','cmsArchiveQ','cmsArchiveCat','cmsCatalogQ','cmsCatalogCat','cmsCatalogSort','cmsCartName','cmsCartNote','cmsAgendaQ','cmsAgendaCat','cmsAgendaWhen','cmsFaqQ','cmsFaqCat','cmsTestiQ','cmsTestiCat','cmsGaleriQ','cmsGaleriCat','cmsTimQ','cmsTimCat','cmsPortoQ','cmsPortoCat'].forEach(id=>{
  const el=document.getElementById(id);if(el&&el.value)fields[id]=el.value;});
 const tog=document.querySelector('.nav-toggle');
 return {y:window.scrollY||0,fields,navOpen:!!(tog&&tog.checked),had:!!document.querySelector('[data-cms-plugin="visitor-form"],header,main')};
}
function restoreVisitorState(s){
 if(!s||!s.had)return;
 Object.entries(s.fields).forEach(([id,v])=>{const el=document.getElementById(id);if(el){el.value=v;
  el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))}});
 const tog=document.querySelector('.nav-toggle');if(tog&&s.navOpen){tog.checked=true;try{cmsSyncMenuToggle(tog)}catch(e){}} /* fix76 aria-expanded ikut keadaan menu dipulihkan */
 if(s.y)window.scrollTo(0,s.y);
}
/* Beranda: pratinjau artikel terbaru bila ada artikel terbit. Disisipkan
   sebelum footer (mode gabung) tanpa merusak template demo; bila tema
   punya slot [data-cms-articles] isi slot itu. */
function applyHomeArticles(doc,db){
 if(isBawaanHome())return;
 const arts=publishedArticles(db||{}).slice(0,3);
 if(!arts.length||doc.querySelector('#cms-home-articles'))return;
 const sec=doc.createElement('section');sec.id='cms-home-articles';
 sec.setAttribute('style','max-width:1140px;margin:0 auto;padding:44px 20px 56px;box-sizing:border-box;width:100%');
 const head=doc.createElement('div');
 head.setAttribute('style','display:flex;justify-content:space-between;align-items:end;gap:16px;flex-wrap:wrap;margin-bottom:20px');
 const ht=doc.createElement('div');
 const _darkHome=((themeOf(db||{},null)||{}).niche)==='bengkel';
 const kick=doc.createElement('p');kick.textContent='ARTIKEL TERBARU';
 kick.setAttribute('style','margin:0 0 6px;font-size:12px;font-weight:900;letter-spacing:.14em;color:'+(_darkHome?'#ffa25e':'#7a5c00'));
 const h2=doc.createElement('h2');h2.textContent='Baru dari kami';
 h2.setAttribute('style','margin:0;font-size:clamp(24px,4vw,34px);line-height:1.15;color:'+(_darkHome?'#ffffff':'#0b1e3f'));
 ht.appendChild(kick);ht.appendChild(h2);head.appendChild(ht);
 const all=doc.createElement('a');all.href=CMS_BASE+'artikel';all.textContent='Semua Artikel →';
 all.setAttribute('style','color:'+(_darkHome?'#ffa25e':'#7a5c00')+';font-weight:900;text-decoration:none;min-height:44px;display:inline-flex;align-items:center');
 head.appendChild(all);sec.appendChild(head);
 const grid=doc.createElement('div');
 grid.setAttribute('style',cardGridStyle(Math.min(arts.length,archivePerPage(db))));
 arts.forEach((x,_ai2)=>{
  const href=CMS_BASE+String(x.slug).replace(/^\/+/, '');
  const card=doc.createElement('article');card.className='cms-home-article-card';
  card.setAttribute('style','padding:24px;border:1px solid #e3e8f2;border-radius:22px;background:#fff;color:#16233c;box-shadow:none;box-sizing:border-box;overflow:hidden');
  const im=articleImage(db,x.imgId)||nicheArticlePhoto(db);
  if(im){const ia=doc.createElement('a');ia.href=href;ia.setAttribute('aria-label',x.t||'Artikel');ia.setAttribute('style','display:block;width:calc(100% + 48px);margin:-24px -24px 18px');
   const img=doc.createElement('img');img.src=im.src;img.alt=cmsArticleAlt(x,im.alt);img.loading='eager';img.decoding='async';if(_ai2===0)img.setAttribute('fetchpriority','high');
   img.setAttribute('style','width:100%;max-width:none;height:180px;object-fit:cover;display:block;margin:0;border-radius:22px 22px 0 0');
   ia.appendChild(img);card.appendChild(ia)}
  else card.appendChild(fallbackCover(doc,x.t,x.cat,{href,height:168,pad:24,radius:22,kicker:'Artikel',noTitle:true}));
  const _ab=articleBadges(doc,x);if(_ab)card.appendChild(_ab);
  const t=doc.createElement('a');t.href=href;t.textContent=x.t||'';
  t.setAttribute('style','font-size:18px;line-height:1.35;color:#0b1e3f;font-weight:800;text-decoration:none;display:block');
  card.appendChild(t);
  const m=doc.createElement('div');m.className='cms-home-article-meta';
  if(x.author){m.appendChild(doc.createTextNode('Oleh '));const _al=doc.createElement('a');_al.className='cms-author-link';_al.rel='author';_al.href=CMS_BASE+'penulis/'+taxSlug(x.author);_al.textContent=x.author;_al.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');m.appendChild(_al)}
  if(x.cat&&taxSlug(x.cat)){if(m.childNodes.length)m.appendChild(doc.createTextNode(' \u00b7 '));
   const _cl=doc.createElement('a');_cl.className='cms-cat-link';_cl.href=CMS_BASE+'kategori/'+taxSlug(x.cat);
   _cl.textContent=x.cat;_cl.setAttribute('style','color:#7a5c00;font-weight:800;text-decoration:none');m.appendChild(_cl)}
  const _dl2=articleDateLabel(x.d);
  if(_dl2){if(m.childNodes.length)m.appendChild(doc.createTextNode(' \u00b7 '));
   const _tm2=doc.createElement('time');_tm2.className='cms-home-article-date';
   if(/^\d{4}-\d{2}-\d{2}/.test(String(x.d||'')))_tm2.dateTime=String(x.d).slice(0,10);
   _tm2.textContent=_dl2;m.appendChild(_tm2)}
  m.setAttribute('style','color:#4d5f7d;font-size:13px;margin:10px 0');card.appendChild(m);
  const _exRaw=String(x.meta||'').trim()||plainBody(x.body).replace(/\s+/g,' ');const ex=cmsExcerpt(_exRaw,150);
  if(ex&&!x.passHash){const p=doc.createElement('p');p.className='cms-home-article-excerpt';p.textContent=ex;
   p.setAttribute('style','color:#47597a;line-height:1.65;margin:0');card.appendChild(p)}
  const more=doc.createElement('a');more.href=href;more.textContent='Baca artikel →';
  more.setAttribute('style','color:#7a5c00;font-weight:800;margin-top:14px;display:inline-block;text-decoration:none');
  card.appendChild(more);grid.appendChild(card);
 });
 sec.appendChild(grid);
 const slot=doc.querySelector('[data-cms-articles]');
 if(slot){slot.replaceWith(sec);return}
 const footer=doc.querySelector('footer');
 if(footer)doc.body.insertBefore(sec,footer);else doc.body.appendChild(sec);
}
/* Fetch template dengan batas waktu: jaringan menggantung tidak boleh
   membuat skeleton batang abu tampil selamanya. */
function fetchTplTimeout(url,ms){
 return new Promise(resolve=>{
  let done=false;const fin=v=>{if(!done){done=true;resolve(v)}};
  const timer=setTimeout(()=>fin(''),ms||2500);
  let ctrl=null;try{ctrl=new AbortController()}catch(e){}
  fetch(url,ctrl?{signal:ctrl.signal}:undefined)
   .then(r=>r.ok?r.text():'').then(h=>{clearTimeout(timer);fin(h||'')})
   .catch(()=>{clearTimeout(timer);fin('')});
  setTimeout(()=>{try{if(ctrl)ctrl.abort()}catch(e){}},(ms||2500)+500);
 })}
function clearSkeletonFallback(msg){
 const sk=document.getElementById('cmsLoading');
 const l=document.getElementById('landing');
 if(l){l.style.visibility='visible';
  if(msg){const h=l.querySelector('h1'),pp=l.querySelector('p');
   if(h)h.innerHTML='Template belum<br><span>berhasil dimuat.</span>';
   if(pp)pp.textContent='Koneksi lambat atau terputus saat memuat template. Periksa koneksi lalu muat ulang — data situs Anda tidak hilang.'}}
 if(sk)sk.remove();
 if(msg&&!document.querySelector('[data-cms-load-error]')){
  const bar=document.createElement('div');bar.dataset.cmsLoadError='1';bar.setAttribute('role','alert');
  bar.style.cssText='position:relative;z-index:2147483001;background:#fdecec;color:#8a1f1f;border-bottom:2px solid #d64545;text-align:center;padding:12px 16px;font:700 14px/1.5 system-ui,sans-serif';
  bar.textContent=msg+' ';
  const b=document.createElement('button');b.type='button';b.textContent='Muat ulang';
  b.style.cssText='padding:6px 14px;border-radius:999px;border:0;background:#8a1f1f;color:#fff;font:inherit;font-weight:900;cursor:pointer';
  b.addEventListener('click',()=>location.reload());bar.appendChild(b);
  document.body.insertBefore(bar,document.body.firstChild)}}
async function renderSite(){
 const token=++renderToken;
 const keep=captureVisitorState();
 /* Mode perawatan dicek paling awal: views tidak bertambah, plugin/
    GA/AdSense/form tidak jalan. Pratinjau draf selalu lewat. */
 const _maintDb=dbOrDefault(),_maint=maintenanceInfo(_maintDb);
 window.__cmsMaintBypass=false;
 if(_maint&&!(window.__cmsArticle&&window.__cmsArticle.preview)){
  if(await Promise.race([validFrontSession(_maintDb),new Promise(r=>setTimeout(()=>r(false),800))]))window.__cmsMaintBypass=true;
  else{renderMaintenance(_maintDb,_maint);return}
 }
 if(window.__cmsDoor)return;
 /* 404 ikut pipeline tema aktif (header/footer/menu bawah/plugin sama
    seperti halaman normal), bukan kartu minimal. Perawatan yang
    dilewati admin login: alamat tak dikenal tetap 404 bertema. */
 if(window.__cmsMaintenanceOnly){window.__cmsUnknown=true}
 if(window.__cmsUnknown)recordNotFound();
 /* Halaman depan statis: beranda (tanpa artikel/arsip) menampilkan
    halaman terbit pilihan di dalam tema aktif. Halaman dicabut/dihapus:
    otomatis kembali ke template aktif, tidak 404. */
 if(!window.__cmsUnknown&&!window.__cmsArchive&&!window.__cmsCatalog&&!window.__cmsProduct&&!window.__cmsAgenda&&!window.__cmsFaq&&!window.__cmsPrivasi&&!window.__cmsTesti&&!window.__cmsTestiDetail&&!window.__cmsGaleri&&!window.__cmsTim&&!window.__cmsPortofolio&&!window.__cmsOpini&&!window.__cmsRedaksi&&!window.__cmsKursus&&(!window.__cmsArticle||window.__cmsArticle.homeStatic)){
  const _homeDb=readDb(),_homePg=_homeDb&&_homeDb.setupDone?staticHomePage(_homeDb):null;
  if(_homePg)window.__cmsArticle={kind:'page',path:String(_homePg[1]||'').replace(/^\/+|\/+$/g,''),homeStatic:true};
  else if(window.__cmsArticle&&window.__cmsArticle.homeStatic)window.__cmsArticle=null;
 }
 if(!refreshArticle()){renderNotFound();return}
 if(window.__cmsArchive&&typeof window.__cmsArchive==='object'&&window.__cmsArchive.kind
  &&!archiveTax(readDb()||{})){renderNotFound();return}
 const t=activeTheme();saveThemeHint(t,readDb()||{});
 if(!t&&(window.__cmsUnknown||window.__cmsArchive||window.__cmsCatalog||window.__cmsProduct||window.__cmsAgenda||window.__cmsFaq||window.__cmsPrivasi||window.__cmsTesti||window.__cmsTestiDetail||window.__cmsGaleri||window.__cmsTim||window.__cmsPortofolio||window.__cmsOpini||window.__cmsRedaksi||window.__cmsKursus)){
  const dbA=dbOrDefault(),stA=dbA.settings||{};
  const siteA=brandName(dbA);
  const htmlA='<!doctype html><html lang="id"><head><meta charset="utf-8">'
   +'<meta name="viewport" content="width=device-width,initial-scale=1"><title></title>'
   +'<style>body{margin:0;font-family:system-ui,sans-serif;background:#f4f6fb;color:#16233c}'
   +'header.site,footer.site{max-width:1120px;margin:auto;padding:20px;display:flex;justify-content:space-between;align-items:center;box-sizing:border-box}'
   +'header.site a{font-weight:900;color:#0b1e3f;text-decoration:none}footer.site{color:#4d5f7d;font-size:14px}</style></head><body>'
   +'<header class="site"><a href="'+CMS_BASE+'">'+escHtml(siteA)+'</a></header>'
   +'<footer class="site"><span>© <span id="tahun"></span> '+escHtml(siteA)+'</span></footer></body></html>';
  const parsedA=new DOMParser().parseFromString(htmlA,'text/html');
  applyCustomMenus(parsedA,dbA,true);applyPlugins(parsedA,dbA);if(window.__cmsUnknown)applyNotFoundToDoc(parsedA,dbA);else if(window.__cmsProduct){if(!applyProductToDoc(parsedA,dbA)){renderNotFound();return}}else if(window.__cmsCatalog)applyCatalogToDoc(parsedA,dbA);else if(window.__cmsAgenda)applyAgendaToDoc(parsedA,dbA);else if(window.__cmsFaq)applyFaqToDoc(parsedA,dbA);else if(window.__cmsPrivasi)applyPrivacyToDoc(parsedA,dbA);else if(window.__cmsTestiDetail)applyTestiDetailToDoc(parsedA,dbA,window.__cmsTestiDetail);else if(window.__cmsTesti)applyTestiToDoc(parsedA,dbA);else if(window.__cmsGaleri)applyGalleryToDoc(parsedA,dbA);else if(window.__cmsTim)applyTeamToDoc(parsedA,dbA);else if(window.__cmsPortofolio)applyPortfolioToDoc(parsedA,dbA);else if(window.__cmsOpini)applyOpiniToDoc(parsedA,dbA);else if(window.__cmsRedaksi)applyRedaksiToDoc(parsedA,dbA);else if(window.__cmsKursus)applyKursusToDoc(parsedA,dbA);else applyArchiveToDoc(parsedA,dbA);
  ensureSingleFooter(parsedA,readDb()||{});
  try{ensureGlobalCart(parsedA,readDb()||{});polishPublic(parsedA);polishImages(parsedA)}catch(e){}
  document.head.innerHTML=parsedA.head.innerHTML;
  document.body.className='';document.body.removeAttribute('style');
  document.body.innerHTML=parsedA.body.innerHTML;
  injectArchiveControls();injectCatalogControls();injectAgendaControls();injectFaqControls();injectTestiControls();injectGalleryControls();injectTeamControls();injectPortfolioControls();injectKursusControls();injectVisitorForms();injectUnlockForm();restoreVisitorName();syncDetailQty();if(document.getElementById('cmsCartPanel'))renderCart();
  const yA=document.getElementById('tahun');if(yA)yA.textContent=new Date().getFullYear();
  const _taxA=archiveTax(dbA);
  document.title=window.__cmsUnknown?(notFoundContext().title+' — '+siteA):window.__cmsProduct?((catalogItems(dbA).find(y=>y.slug===window.__cmsProduct)||{}).name+' — '+siteA):window.__cmsCatalog?catalogTabTitle(siteA):window.__cmsAgenda?('Agenda & Acara — '+siteA):window.__cmsFaq?('FAQ — '+siteA):window.__cmsPrivasi?((window.__cmsOngkir?'Ongkir & Pengiriman':window.__cmsGaransi?'Garansi & Pengembalian':window.__cmsAksesibilitas?'Pernyataan Aksesibilitas':'Kebijakan Privasi')+' — '+siteA):window.__cmsTestiDetail?((testiItems(dbA).find(y=>y.slug===window.__cmsTestiDetail)||{}).name?('Testimoni '+(testiItems(dbA).find(y=>y.slug===window.__cmsTestiDetail)||{}).name+' — '+siteA):('Testimoni tidak ditemukan — '+siteA)):window.__cmsTesti?('Testimoni Pelanggan — '+siteA):window.__cmsGaleri?('Galeri Foto — '+siteA):window.__cmsTim?('Tim Kami — '+siteA):window.__cmsPortofolio?('Portofolio — '+siteA):window.__cmsOpini?('Opini — '+siteA):window.__cmsRedaksi?('Tim Redaksi — '+siteA):window.__cmsKursus?('Kursus — '+siteA):((_taxA?(_taxA.kind==='cari'?'Cari':_taxA.kind==='kategori'?'Kategori: '+_taxA.name:_taxA.kind==='penulis'?'Penulis: '+_taxA.name:'Tag: #'+_taxA.name):'Artikel')+' — '+siteA);
  markActiveNav(document);adjustFloatingButtons();injectMaintBanner();restoreVisitorState(keep);return;
 }
 if(!t&&window.__cmsArticle){renderArticleStandalone(window.__cmsArticle,keep);return}
 if(!t){
  document.head.innerHTML=landingHead;try{applySiteLogo(document,dbOrDefault());applyVerification(document,dbOrDefault());applyRobotsMeta(document,dbOrDefault(),null)}catch(e){}document.body.className=landingClass;
  document.body.removeAttribute('style');document.body.innerHTML=landingBody;
  const _st=(readDb()||{}).settings||{};
  const _lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(_st.loginPath||''))?_st.loginPath:'admin';
  document.querySelectorAll('a[href="admin/"]').forEach(a=>{a.setAttribute('href',CMS_BASE+_lp+'/');
   a.textContent=a.textContent.replace('/admin','/'+_lp)});
  clearSkeletonFallback('');injectMaintBanner();return;
 }
 let html=t.html||'';
 if(isBuiltinTheme(t)){
  /* Migrasi tema lama: HTML tersimpan versi lama TIDAK dipakai lagi
     untuk tema bawaan — selalu file terbaru paket CMS (versi
     CMS_TPL_VERSION), Custom replacements/gambar section tetap jalan
     di applyToDoc. Cache V4 hanya untuk tampil instan + fallback. */
  const file=builtinTplFile(t);
  let cached='';
  if(window.__cmsTplFile===file&&window.__cmsTplCache)cached=window.__cmsTplCache;
  else{try{const c=JSON.parse(localStorage.getItem(CMS_TPL_CACHE)||'null');if(c&&c.file===file&&c.v===CMS_TPL_VERSION)cached=c.html||''}catch(e){}}
  const fresh=(window.__cmsTplFile===file&&window.__cmsTplFetch)
   ?Promise.race([window.__cmsTplFetch,new Promise(r=>setTimeout(()=>r(''),1500))])
   :fetchTplTimeout(CMS_BASE+'assets/templates/'+file,1500);
  if(cached){
   html=cached;
   /* Isi dari cache tampil SEKARANG; file segar hanya memperbarui
      cache untuk muat berikutnya — tidak me-render ulang di tengah
      pengunjung membaca (skeleton/konten tidak berkedip/menggantung). */
   fresh.then(h=>{if(h&&h!==cached){try{localStorage.setItem(CMS_TPL_CACHE,JSON.stringify({file,v:CMS_TPL_VERSION,html:h,at:Date.now()}))}catch(e){}}});
  }else{
   const h=await fresh;
   if(h){html=h;try{localStorage.setItem(CMS_TPL_CACHE,JSON.stringify({file,v:CMS_TPL_VERSION,html:h,at:Date.now()}))}catch(e){}}
   /* fetch gagal: html tersimpan lama tetap jadi fallback terakhir */
  }
 }
 if(token!==renderToken)return; /* ada perubahan lebih baru, jangan timpa */
 if(!html||!/<html[\s>]/i.test(html)){if(window.__cmsUnknown){renderNotFound();return}
  clearSkeletonFallback('Template belum berhasil dimuat (koneksi lambat/terputus).');return}
 const parsed=sanitizeDoc(new DOMParser().parseFromString(cleanTpl(html),'text/html'));
 applyToDoc(parsed,t);
 if(!window.__cmsUnknown&&!window.__cmsArticle&&!window.__cmsArchive&&!window.__cmsCatalog&&!window.__cmsProduct&&!window.__cmsAgenda&&!window.__cmsFaq&&!window.__cmsPrivasi&&!window.__cmsTesti&&!window.__cmsTestiDetail&&!window.__cmsGaleri&&!window.__cmsTim&&!window.__cmsPortofolio&&!window.__cmsOpini&&!window.__cmsRedaksi&&!window.__cmsKursus)
  applyHomeArticles(parsed,readDb()||{});
 if(window.__cmsUnknown)applyNotFoundToDoc(parsed,readDb()||{});
 else if(window.__cmsArticle)applyArticleToDoc(parsed,window.__cmsArticle,readDb()||{});
 if(window.__cmsArchive)applyArchiveToDoc(parsed,readDb()||{});
 if(window.__cmsProduct){if(!applyProductToDoc(parsed,readDb()||{})){renderNotFound();return}}
 if(window.__cmsCatalog)applyCatalogToDoc(parsed,readDb()||{});
 if(window.__cmsAgenda)applyAgendaToDoc(parsed,readDb()||{});
 if(window.__cmsFaq)applyFaqToDoc(parsed,readDb()||{});
 if(window.__cmsPrivasi)applyPrivacyToDoc(parsed,readDb()||{});
 if(window.__cmsTestiDetail)applyTestiDetailToDoc(parsed,readDb()||{},window.__cmsTestiDetail);
 if(window.__cmsTesti)applyTestiToDoc(parsed,readDb()||{});
 if(window.__cmsGaleri)applyGalleryToDoc(parsed,readDb()||{});
 if(window.__cmsTim)applyTeamToDoc(parsed,readDb()||{});
 if(window.__cmsPortofolio)applyPortfolioToDoc(parsed,readDb()||{});
 if(window.__cmsOpini)applyOpiniToDoc(parsed,readDb()||{});if(window.__cmsKursus)applyKursusToDoc(parsed,readDb()||{});
 if(window.__cmsRedaksi)applyRedaksiToDoc(parsed,readDb()||{});
 /* fix96 penegak terakhir sebelum serialisasi: builder rute apa pun
    tidak boleh menyisakan footer kedua/skeleton. */
 ensureSingleFooter(parsed,readDb()||{});
 try{ensureGlobalCart(parsed,readDb()||{});polishPublic(parsed);polishImages(parsed)}catch(e){}
 document.head.innerHTML=parsed.head.innerHTML;
 document.body.className=parsed.body.className;
 document.body.setAttribute('style',parsed.body.getAttribute('style')||'');
 document.body.innerHTML=parsed.body.innerHTML;
 /* fix96 DOM hidup pun tepat satu footer (skeleton 404 tidak
    tertinggal sesudah footer lengkap tampil). */
 ensureSingleFooter(document,readDb()||{});
 bindVisualPreview();
 /* Efek plugin diterapkan ulang ke DOM hidup: script AdSense yang disisipkan
    lewat innerHTML tidak dieksekusi browser, dan sebagian tema menggeser
    elemen fixed — pindahkan banner/slot/WA ke body hidup dengan gaya paksa. */
 (function(){
  const db2=readDb()||{},st2=db2.settings||{};
  /* Pengaman responsif semua tema: kata panjang tidak mendorong layar,
     media tidak melebihi wadah, target sentuh nyaman di perangkat sentuh,
     input 16px agar iOS tidak zoom otomatis saat mengetik. */
  if(!document.getElementById('cms-responsive-style')){const rs=document.createElement('style');rs.id='cms-responsive-style';
   rs.textContent='h1,h2,h3,h4,p,a,span,li,td,th,b,strong,summary,details,article,div{overflow-wrap:anywhere}main[class*=cms-] *{min-width:0}header{flex-wrap:wrap;gap:10px}header>*{min-width:0}img,video,iframe{max-width:100%}input,select,textarea{font-size:16px}.bnav a{min-height:52px;font-size:11px !important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}main[class*=cms-] a,header a,footer a,section a{display:inline-flex;align-items:center;min-height:44px}summary{min-height:44px}@media(pointer:coarse){button{min-height:44px}}@media(max-width:1400px){header nav{gap:14px !important}header nav a{font-size:14px}}@media(max-width:520px){header .brand,header .logo{min-width:0;flex:1 1 auto}header .brand b,header .brand span,header .logo b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}header a[href*=\"wa.me\"],header .wa,header .btn-wa{padding:8px 10px !important;font-size:12px !important;white-space:nowrap}header .brand .t1,header .logo .t1{font-size:15px !important}}';
   document.head.appendChild(rs)}
  /* fix120 menu Lainnya huruf sama menu lain di DOM hidup
     (serialisasi membuang listener dari dokumen tema): salin font
     terukur tautan menu pertama, sinkron ulang saat resize/gulir
     karena header ringkas mengubah ukuran tautan. */
  {const _tog=document.querySelector('.cms-nav-more-btn');
   if(_tog){const _nav=_tog.closest('nav');
    const _sync=()=>{const a=_nav?[..._nav.querySelectorAll(':scope > a')].find(x=>x.getBoundingClientRect().width>0):null;
     if(!a)return;const c=getComputedStyle(a);
     _tog.style.fontFamily=c.fontFamily;_tog.style.fontSize=c.fontSize;
     _tog.style.fontWeight=c.fontWeight;_tog.style.letterSpacing=c.letterSpacing;
     _tog.style.textTransform=c.textTransform};
    _sync();requestAnimationFrame(_sync);setTimeout(_sync,900);
    addEventListener('resize',_sync,{passive:true});
    let _t=0;addEventListener('scroll',()=>{if(_t)return;_t=setTimeout(()=>{_t=0;_sync()},120)},{passive:true})}}
  document.documentElement.style.overflowX='clip';document.body.style.overflowX='clip';
  document.documentElement.style.maxWidth='100vw';document.body.style.maxWidth='100vw';
  const banner=document.querySelector('[data-cms-plugin="banner-promo"]');
  if(banner){document.body.insertBefore(banner,document.body.firstChild);
   /* fix114 serialisasi innerHTML membuang listener: ikat ulang
      tombol tutup promo di DOM hidup, tanpa garis mengelilingi. */
   banner.style.cssText='position:relative;z-index:1;display:flex;align-items:center;gap:6px;box-sizing:border-box;background:#1b2c4d;color:#ffd23f;text-align:center;padding:5px 8px 5px 18px;margin:10px auto 10px;width:min(1100px,calc(100% - 40px));max-width:1100px;border-radius:16px;border:0;box-shadow:none;line-height:1.45;font-weight:800;font-family:system-ui,sans-serif';
   const _pc=banner.querySelector('.cms-promo-close');
   if(_pc&&!_pc.dataset.cmsBound){_pc.dataset.cmsBound='1';
    _pc.addEventListener('click',()=>{
     const _pt=(String(st2.promoText||'').trim()||'Promo spesial hari ini — tanya via WhatsApp');
     try{sessionStorage.setItem('cmsPromoClosedV1:'+_pt,'1')}catch(e){}
     banner.remove();dispatchEvent(new Event('resize'))})}}
  const slotWrap=document.querySelector('[data-cms-plugin="adsense-slot"]');
  if(slotWrap){
   const pub=String(st2.adsensePub||'').trim(),slotId=String(st2.adsenseSlot||'').trim();
   if(!(/^ca-pub-\d{10,}$/.test(pub)&&/^\d{6,}$/.test(slotId)&&pluginOn(db2,'adsense','AdSense')&&!(window.__cmsArticle&&window.__cmsArticle.preview))){
    slotWrap.remove();
   }else{
    slotWrap.style.display='none';
    const insEl=slotWrap.querySelector('ins.adsbygoogle');
    if(insEl&&window.MutationObserver){
     const showIfFilled=()=>{if(insEl.getAttribute('data-ad-status')==='filled')slotWrap.style.display='block';
      else if(insEl.getAttribute('data-ad-status')==='unfilled')slotWrap.remove()};
     new MutationObserver(showIfFilled).observe(insEl,{attributes:true,attributeFilter:['data-ad-status']});
     showIfFilled();
     /* Iklan tidak terisi dalam 12 detik: buang slot, jangan kotak kosong. */
     setTimeout(()=>{if(insEl.getAttribute('data-ad-status')!=='filled')slotWrap.remove()},12000);
    }
    if(!document.querySelector('script[data-cms-plugin="adsense"]')){
     const sc=document.createElement('script');sc.async=true;sc.crossOrigin='anonymous';sc.dataset.cmsPlugin='adsense';
     sc.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+encodeURIComponent(pub);
     document.head.appendChild(sc);
    }
    try{(window.adsbygoogle=window.adsbygoogle||[]).push({})}catch(e){}
   }
  }
  const gaId=String(st2.gaId||'').trim();
  if(/^G-[A-Z0-9]{6,}$/i.test(gaId)&&pluginOn(db2,'analitik-ga4','Analitik GA4')&&!window.__cmsGaLoaded&&!(window.__cmsArticle&&window.__cmsArticle.preview)){
   window.__cmsGaLoaded=gaId;
   window.dataLayer=window.dataLayer||[];
   window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};
   window.gtag('js',new Date());window.gtag('config',gaId);
   const gs=document.createElement('script');gs.async=true;gs.dataset.cmsPlugin='analitik-ga4-live';
   gs.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(gaId);
   document.head.appendChild(gs);
  }
  const waBtn=document.querySelector('[data-cms-plugin="form-whatsapp"]');
  if(waBtn){document.body.appendChild(waBtn);
   waBtn.style.cssText='position:fixed;right:calc(20px + env(safe-area-inset-right));left:auto;top:auto;z-index:2147483000;max-width:calc(100vw - 40px);box-sizing:border-box;background:var(--cms-tone-bg,#0c2450);color:var(--cms-tone-head,#ffd23f);padding:13px 18px;border:0;border-radius:14px;font-weight:800;text-decoration:none;box-shadow:none;font-family:system-ui,sans-serif';}
  /* Menu bawah mobile tidak boleh tertutup tombol melayang: di HP
     tombol Atas naik di atas menu bawah, WA bertumpuk di atasnya,
     aksesibilitas naik di kiri. Desktop tetap posisi semula. */
  if(!document.getElementById('cms-float-style')){const fs=document.createElement('style');fs.id='cms-float-style';
   /* Float satu baris: WA + Atas sejajar, tidak bertumpuk dan tidak
      menutupi kredit footer/menu bawah. Atas hanya sembunyi saat
      lightbox; di footer tetap tampil (padding bawah body memberi
      ruang kredit). */
   fs.textContent='[data-cms-plugin="form-whatsapp"],.wa-float{right:calc(20px + env(safe-area-inset-right)) !important;left:auto !important;width:188px !important;max-width:calc(100vw - 40px);box-sizing:border-box;display:inline-flex !important;align-items:center;justify-content:center;gap:7px;white-space:nowrap;font-size:14.5px !important;height:50px !important;min-height:50px !important;text-align:center;bottom:calc(24px + env(safe-area-inset-bottom)) !important;transition:right .25s ease}'
   +'body.cms-scrolled [data-cms-plugin="form-whatsapp"],body.cms-scrolled .wa-float{right:calc(148px + env(safe-area-inset-right)) !important}'
   +'[data-cms-plugin="tombol-ke-atas"]{width:118px !important;height:50px !important;min-height:50px !important;right:calc(20px + env(safe-area-inset-right)) !important;left:auto !important;box-sizing:border-box;display:inline-flex !important;align-items:center;justify-content:center;text-align:center;bottom:calc(24px + env(safe-area-inset-bottom)) !important;background:var(--cms-atas-bg,#0b1e3f) !important;color:var(--cms-atas-fg,#ffd23f) !important;border:1.5px solid var(--cms-atas-border,#f2b705) !important;box-shadow:none;opacity:0 !important;visibility:hidden !important;transform:translateY(10px) !important;pointer-events:none !important;transition:opacity .25s ease,transform .25s ease,visibility .25s}'
   +'body.cms-scrolled [data-cms-plugin="tombol-ke-atas"]{opacity:1 !important;visibility:visible !important;transform:none !important;pointer-events:auto !important}'
   +'@media(max-width:820px){[data-cms-plugin="form-whatsapp"],.wa-float,[data-cms-plugin="aksesibilitas"]{opacity:0 !important;visibility:hidden !important;pointer-events:none !important;transition:opacity .25s ease,visibility .25s,right .25s ease}'
   +'body.cms-scrolled [data-cms-plugin="form-whatsapp"],body.cms-scrolled .wa-float,body.cms-scrolled [data-cms-plugin="aksesibilitas"]{opacity:1 !important;visibility:visible !important;pointer-events:auto !important}'
   +'body:has(nav.bnav) [data-cms-plugin="tombol-ke-atas"]{bottom:calc(94px + env(safe-area-inset-bottom)) !important}'
   +'body:has(nav.bnav) [data-cms-plugin="form-whatsapp"],body:has(nav.bnav) .wa-float{bottom:calc(94px + env(safe-area-inset-bottom)) !important}'
   +'body:has(nav.bnav) [data-cms-plugin="aksesibilitas"]{bottom:calc(94px + env(safe-area-inset-bottom)) !important}'
   +'body:has(nav.bnav){padding-bottom:0 !important}}'
   +'@media(max-width:560px){[data-cms-plugin="aksesibilitas"]{bottom:calc(154px + env(safe-area-inset-bottom)) !important}body:has(nav.bnav) [data-cms-plugin="aksesibilitas"]{bottom:calc(224px + env(safe-area-inset-bottom)) !important}[data-cms-plugin="form-whatsapp"],.wa-float{width:158px !important;font-size:13.5px !important;padding:10px 12px !important}'
   +'body.cms-scrolled [data-cms-plugin="form-whatsapp"],body.cms-scrolled .wa-float{right:calc(126px + env(safe-area-inset-right)) !important}'
   +'[data-cms-plugin="tombol-ke-atas"]{width:98px !important;font-size:13.5px !important;padding:9px 10px !important}}'

   +'body.cms-lightbox-open [data-cms-plugin="tombol-ke-atas"],body.cms-lightbox-open [data-cms-plugin="form-whatsapp"],body.cms-lightbox-open .wa-float,body.cms-lightbox-open [data-cms-plugin="aksesibilitas"]{opacity:0 !important;visibility:hidden !important;pointer-events:none !important}'
   +'body.cms-footer-visible [data-cms-plugin="form-whatsapp"],body.cms-footer-visible .wa-float,body.cms-footer-visible [data-cms-plugin="tombol-ke-atas"]{opacity:0 !important;visibility:hidden !important;pointer-events:none !important}'
   /* fix120 strip krem kosong besar di bawah footer dihapus:
      padding bawah body (86/76/152/292px untuk float/keranjang)
      tidak lagi jadi ruang kosong warna body sesudah footer;
      float sembunyi saat footer terlihat, ruang gulir keranjang
      disediakan tinggi footer. Di mobile ruang menu bawah masuk
      padding footer sendiri (warna footer, bukan strip kosong). */
   +'body,body:has(#cmsCartPanel),body:has(nav.bnav),body:has(nav.bnav):has(#cmsCartPanel){padding-bottom:0 !important}html{scroll-padding-bottom:calc(96px + env(safe-area-inset-bottom))}'
   +'@media(max-width:820px){body:has(nav.bnav) footer:not(.powered-bawaan){padding-bottom:calc(104px + env(safe-area-inset-bottom)) !important}}';
   document.head.appendChild(fs)}
  if(innerWidth<=820&&document.querySelector('nav.bnav')){
   const atas=document.querySelector('[data-cms-plugin="tombol-ke-atas"]');
   if(atas)atas.style.bottom='';
   if(waBtn)waBtn.style.bottom='';
   const aks=document.querySelector('[data-cms-plugin="aksesibilitas"]');
   if(aks)aks.style.bottom='';
  }
 })();
 cmsPendingSweep(document);[600,1800].forEach(ms=>setTimeout(()=>cmsPendingSweep(document),ms));
 document.querySelectorAll('img.cms-img-pending').forEach(im=>{
  const done=()=>{im.classList.remove('cms-img-pending');
   const bd=im.closest('figure')&&im.closest('figure').querySelector('.cms-img-badge');
   if(bd){bd.style.opacity='0';setTimeout(()=>bd.remove(),320)}
   const sk=im.closest('.cms-catalog-card,.cms-related-card,.cms-galeri-item,.cms-archive-card,.cms-agenda-card,.cms-home-article-card,.cms-product-card,.cms-tim-item,.cms-porto-item,.cms-testi-item,.produk,.gaya');
   const sko=sk&&sk.querySelector('.cms-card-skeleton');if(sko&&!sko.dataset.done){sko.dataset.done='1';sko.style.opacity='0';setTimeout(()=>sko.remove(),360)}};
  if(im.complete&&im.naturalWidth>0)done();
  else{im.addEventListener('load',done,{once:true});im.addEventListener('error',done,{once:true})}});
 injectArchiveControls();injectCatalogControls();injectAgendaControls();injectFaqControls();injectTestiControls();injectGalleryControls();injectTeamControls();injectPortfolioControls();injectKursusControls();
 injectVisitorForms();injectUnlockForm();restoreVisitorName();syncDetailQty();if(document.getElementById('cmsCartPanel'))renderCart();
 const y=document.getElementById('tahun');if(y)y.textContent=new Date().getFullYear();
 const st=(readDb()||{}).settings||{};
 if(window.__cmsUnknown)document.title=notFoundContext().title+' — '+brandName();
 else if(window.__cmsProduct)document.title=((catalogItems(readDb()||{}).find(y=>y.slug===window.__cmsProduct)||{}).name||'Produk')+' — '+brandName();
 else if(window.__cmsCatalog)document.title=catalogTabTitle(brandName());
 else if(window.__cmsAgenda)document.title='Agenda & Acara — '+brandName();
 else if(window.__cmsFaq)document.title='FAQ — '+brandName();
 else if(window.__cmsPrivasi)document.title=(window.__cmsOngkir?'Ongkir & Pengiriman':window.__cmsGaransi?'Garansi & Pengembalian':window.__cmsAksesibilitas?'Pernyataan Aksesibilitas':'Kebijakan Privasi')+' — '+brandName();
 else if(window.__cmsTestiDetail){const _tx=testiItems(readDb()||{}).find(y=>y.slug===window.__cmsTestiDetail);document.title=(_tx?('Testimoni '+_tx.name):'Testimoni tidak ditemukan')+' — '+brandName()}
 else if(window.__cmsTesti)document.title='Testimoni Pelanggan — '+brandName();
 else if(window.__cmsGaleri)document.title='Galeri Foto — '+brandName();
 else if(window.__cmsTim)document.title='Tim Kami — '+brandName();
 else if(window.__cmsPortofolio)document.title='Portofolio — '+brandName();
 else if(window.__cmsOpini)document.title='Opini — '+brandName();else if(window.__cmsKursus)document.title='Kursus — '+brandName();
 else if(window.__cmsRedaksi)document.title='Tim Redaksi — '+brandName();
 else if(window.__cmsArchive){const _tax=archiveTax(readDb()||{});
  document.title=(_tax?(_tax.kind==='cari'?'Cari':_tax.kind==='kategori'?'Kategori: '+_tax.name:_tax.kind==='penulis'?'Penulis: '+_tax.name:'Tag: #'+_tax.name):'Artikel')
   +' — '+brandName()}
 else if(window.__cmsArticle)document.title=(window.__cmsArticle.preview?'[Pratinjau] ':'')+(window.__cmsArticle.title||'')+' — '+brandName();
 else document.title=homeTitle(readDb()||{},activeTheme());
 polishAttrs(document);normalizeCartPlacement(document);markActiveNav(document);injectMaintBanner();restoreVisitorState(keep);
 /* Jangkar hash langsung (mis. /#galeri): section baru ada sesudah
    render async, lompat sekali ke section tujuan agar nav aktif dan
    posisi mendarat benar, tidak tertinggal di Beranda. */
 if(!location.hash&&!window.__cmsCatalogReturnRestore&&!window.__cmsArchiveReturnRestore&&performance.getEntriesByType&&((performance.getEntriesByType('navigation')[0]||{}).type==='navigate'))scrollTo(0,0);
 /* fix89 jangkar FAQ dan retur tidak tertutup header lengket:
    scrollIntoView awal memakai --cms-header-h bawaan 64px padahal
    header compact desktop lebih tinggi (brand+baris menu), jadi
    judul #retur terpotong di bawah header dan #faq mendarat
    kurang pas. Pendaratan dihitung manual: ukur header compact
    terukur, target judul section (bukan tepi section berpadding),
    mendarat 20px di bawah header; diulang sekali bila gambar/
    font menggeser posisi. Klik jangkar sehalaman memakai hitungan
    yang sama agar konsisten dari Lainnya/footer. */
 window.__cmsLandHash=function(el,smooth){
  if(!el)return;
  /* fix160 target jangkar = konten pertama yang terlihat di
     section (kicker/eyebrow sebelum judul), bukan judul saja:
     kicker Paket tidak lagi tertutup sticky. Posisi dokumen
     target diukur SEBELUM class compact ditoggle untuk mengukur
     header: toggle itu menggeser isi halaman (header awal lebih
     tinggi dari compact), dan geseran itu dikurangkan dari
     tujuan gulir agar klik dari beranda desktop tidak mendarat
     18px terlalu jauh sampai kicker tertutup lagi. */
  const cmsAnchorTarget=window.__cmsAnchorTarget||(window.__cmsAnchorTarget=function(node){
   if(!node||node.tagName!=='SECTION')return node;
   const cand=[...node.querySelectorAll('.kicker,.eyebrow,h1,h2,h3')];
   return cand.find(x=>{const r=x.getBoundingClientRect(),c=getComputedStyle(x);
    return r.width>0&&r.height>0&&c.display!=='none'&&c.visibility!=='hidden'})||node});
  let tgt=cmsAnchorTarget(el);
  const _docTop=tgt.getBoundingClientRect().top+scrollY;
  const hd=document.querySelector('header.site,header');
  let hh=64,_shift=0;
  if(hd){const was=hd.classList.contains('cms-header-compact');
   const _initialH=hd.getBoundingClientRect().height;
   hd.classList.add('cms-header-compact');hh=hd.getBoundingClientRect().height;
   if(!was){_shift=Math.max(0,_initialH-hh);
    if(scrollY<=24)hd.classList.remove('cms-header-compact')}
   document.documentElement.style.setProperty('--cms-header-h',hh+'px')}
  /* fix169 pendaratan jangkar di bawah header + bar keranjang
     sticky agar kicker/judul tidak tertutup bar. */
  const _cbar=document.getElementById('cmsCartBar');
  const _cartH=(!(document.body&&document.body.classList.contains('cms-cart-panel-visible'))
   &&_cbar&&getComputedStyle(_cbar).display!=='none'
   &&_cbar.getBoundingClientRect().height>0)
   ?Math.round(_cbar.getBoundingClientRect().height)+8:0; /* fix171 */
  document.documentElement.style.setProperty('--cms-cartbar-h',_cartH+'px');
  document.documentElement.style.scrollPaddingTop=(hh+_cartH+16)+'px';
  /* fix103+104 kartu FAQ: bar sticky gabungan ikut dihitung
     agar judul pertanyaan tidak tertutup pill/bar saat mendarat. */
  let _desired=hh+_cartH+16;
  if(el.classList&&el.classList.contains('cms-faq-item')){
   const _row=document.querySelector('.cms-faq-stickybar')||document.querySelector('.cms-faq-toggle-row');
   if(_row){/* fix117 bar yang sedang minggir ditampilkan dulu
      dan ikut dihitung dari tepi bawah terukurnya, agar tidak
      tampil lagi menutupi kartu tujuan sesudah mendarat. */
    _row.dataset.cmsHidden='0';_row.classList.remove('cms-faq-compact');_row.style.transform='';_row.style.pointerEvents='';_row.style.visibility='visible';
    window.__cmsFaqKeepBarUntil=Date.now()+1600;
    _desired=Math.max(_desired,_row.getBoundingClientRect().bottom+12)}}
  /* fix118 item terakhir: bila ruang gulir di bawahnya kurang
     (layar pendek/isi sedikit), tambah ruang bawah zona FAQ
     secukupnya agar judul benar-benar bisa mendarat utuh di
     bawah header+panel sticky, bukan tertutup karena mentok. */
  if(el.classList&&el.classList.contains('cms-faq-item')){
   const _zone=el.closest('.cms-faq-zone');
   if(_zone){const _need=(_docTop-_shift-_desired)
     -(document.documentElement.scrollHeight-innerHeight);
    if(_need>0)_zone.style.paddingBottom=Math.ceil((parseFloat(_zone.style.paddingBottom)||0)+_need+24)+'px'}}
  const y=Math.max(0,_docTop-_shift-_desired);
  /* Jangkar sangat jauh (>2,5 layar) mendarat seketika:
     gulir halus belasan ribu px digeser scroll-anchoring
     browser saat header/strip berubah di tengah jalan,
     sehingga judul melesat tertutup strip keranjang. */
  const _smooth=!!(smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches
   &&Math.abs(y-scrollY)<=innerHeight*2.5);
  scrollTo({top:y,behavior:_smooth?'smooth':'instant'});
  /* fix183 cek mendarat sesudah gulir halus selesai (dinilai
     Mas Aan lebih bagus, dipertahankan fix184): layout yang
     berubah di tengah jalan (gambar/font selesai) tidak boleh
     membuat judul/alamat melesat tertutup strip keranjang
     atau hilang ke atas. Batal bila pengunjung menggeser
     sendiri. */
  if(_smooth){
   if(!window.__cmsLandGesture){window.__cmsLandGesture=1;
    ['wheel','touchstart','keydown'].forEach(ev=>
     addEventListener(ev,()=>{window.__cmsLandCancel=Date.now()},
      {passive:true}))}
   const _started=Date.now(),_id=el.id||'';
   let _settled=false;
   const _settle=()=>{
    if(_settled)return;_settled=true;
    if((window.__cmsLandCancel||0)>_started)return;
    if(_id&&(location.hash||'').replace('#','')!==_id)return;
    if(!el.isConnected)return;
    const _tgt=window.__cmsAnchorTarget?window.__cmsAnchorTarget(el):el;
    const _top=_tgt.getBoundingClientRect().top;
    const _hd=document.querySelector('header.site,header');
    const _bar=document.getElementById('cmsCartBar');
    const _barVis=_bar&&getComputedStyle(_bar).display!=='none'
     &&getComputedStyle(_bar).visibility!=='hidden'
     &&_bar.getBoundingClientRect().height>0;
    const _floor=_barVis?_bar.getBoundingClientRect().bottom
     :(_hd?_hd.getBoundingClientRect().bottom:64);
    if(_top<_floor+8||_top>_floor+48)window.__cmsLandHash(el,false)};
   addEventListener('scrollend',_settle,{once:true});
   setTimeout(_settle,1800)}};
 /* fix167 panel menu mobile/tablet wajib tertutup sebelum
    pendaratan jangkar: sebelumnya klik Paket Gentleman dari
    dropdown memang mendarat di kartu, tetapi panel menu tetap
    terbuka melayang menutup bagian atas foto + judul kartu.
    Tutup checkbox navtoggle (aria-expanded ikut sinkron lewat
    event change) dan submenu Lainnya, baru gulir ke target;
    foto kartu utuh terlihat di bawah sticky header. */
 window.__cmsCloseMainMenu=function(){
  const cb=document.querySelector('header .nav-toggle,header #navtoggle');
  if(cb&&cb.checked){cb.checked=false;
   cb.dispatchEvent(new Event('change',{bubbles:true}))}
  if(typeof closeSubmenus==='function')closeSubmenus();
  /* fix183/fix184 jangkar Lokasi (dan semua jangkar) tidak
     melesat: tutup dropdown/panel menu lalu reflow SEBELUM
     pendaratan mengukur posisi target, tanpa spacer/padding
     apa pun (overlay dropdown normal, koreksi Mas Aan
     17.55 WIB). Judul+alamat mendarat utuh di bawah
     header+bar keranjang. */
  if(document.body)void document.body.offsetHeight};
 if(!window.__cmsHashClick){window.__cmsHashClick=1;
  document.addEventListener('click',e=>{
   const a=e.target.closest&&e.target.closest('a[href*="#"]');if(!a)return;
   let u;try{u=new URL(a.href)}catch(_){return}
   if(u.origin!==location.origin||u.pathname!==location.pathname||u.hash.length<2)return;
   const id=decodeURIComponent(u.hash.slice(1));
   if(id==='kontak-cms'||id==='navtoggle')return;
   const el=document.getElementById(id);if(!el)return;
   e.preventDefault();window.__cmsCloseMainMenu();
   history.pushState(null,'',u.hash);
   window.__cmsLandHash(el,true);markActiveNav(document)});
  /* fix160 hash diubah langsung / back-forward: pendaratan sama
     seperti klik, bukan native yang menutup kicker di bawah sticky. */
  addEventListener('hashchange',()=>{
   const id=(location.hash||'').replace('#','');
   if(!id||id==='kontak-cms'||id==='navtoggle')return;
   let el=null;try{el=document.getElementById(decodeURIComponent(id))}catch(e){}
   if(!el)return;
   window.__cmsCloseMainMenu();
   requestAnimationFrame(()=>{window.__cmsLandHash(el,false);markActiveNav(document);
    setTimeout(()=>{if((location.hash||'').replace('#','')!==id)return;
     const hd=document.querySelector('header.site,header');
     const tgt=window.__cmsAnchorTarget?window.__cmsAnchorTarget(el):el;
     const top=tgt.getBoundingClientRect().top;
     const hb=hd?hd.getBoundingClientRect().bottom:64;
     if(top<hb+4||top>hb+90)window.__cmsLandHash(el,false)},450)})})}
 const _hid=(location.hash||'').replace('#','');
 if(_hid&&window.__cmsHashDone!==_hid){const _hel=document.getElementById(_hid);
  if(_hel){window.__cmsHashDone=_hid;
   requestAnimationFrame(()=>{window.__cmsLandHash(_hel,false);markActiveNav(document);
    setTimeout(()=>{if((location.hash||'').replace('#','')!==_hid)return;
     const hd=document.querySelector('header.site,header');
     const tgt=window.__cmsAnchorTarget?window.__cmsAnchorTarget(_hel):_hel;
     const top=tgt.getBoundingClientRect().top;
     const hb=hd?hd.getBoundingClientRect().bottom:64;
     const _row2=document.querySelector('.cms-faq-stickybar')||document.querySelector('.cms-faq-toggle-row');
     const _lim=hb+90+((_hel.classList&&_hel.classList.contains('cms-faq-item')&&_row2)?_row2.getBoundingClientRect().height+18:0);
     if(top<hb+4||top>_lim||(_hel.classList&&_hel.classList.contains('cms-faq-item')&&_row2&&_row2.dataset.cmsHidden!=='1'&&top<_row2.getBoundingClientRect().bottom+4))window.__cmsLandHash(_hel,false)},450)})}}
}

/* Deteksi rute publik dari URL (audit 24 menu): renderer mengenali
   rute sendiri. Routing hosting statis TANPA _redirects: aturan
   catch-all proxy ke index membuat uploader manual Cloudflare macet
   (spinner, versi tidak tercatat) dan pola itu dibuang parser
   Cloudflare sebagai loop. Rute tak dikenal diantar hosting ke
   404.html (renderer yang sama, status HTTP 404 di prototipe);
   rute sah tampil benar, rute tidak ada tampil 404 + tercatat.
   Backend produksi nanti memberi status 200 server-side. */
function detectRoute(){
 if(window.__cmsArchive||window.__cmsCatalog||window.__cmsProduct||window.__cmsAgenda||window.__cmsFaq||window.__cmsPrivasi||window.__cmsTesti||window.__cmsTestiDetail||window.__cmsGaleri||window.__cmsTim||window.__cmsPortofolio||window.__cmsOpini||window.__cmsRedaksi||window.__cmsKursus||window.__cmsArticle||window.__cmsMaintenanceOnly)return;
 let path='';try{path=decodeURIComponent(location.pathname)}catch(e){path=location.pathname}
 if(CMS_BASE!=='/'&&path.startsWith(CMS_BASE))path=path.slice(CMS_BASE.length);
 path=path.replace(/^\/+|\/+$/g,'').toLowerCase();
 if(!path||path==='index.html')return;
 const db=dbOrDefault(),st=db.settings||{};
 const lp=/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(st.loginPath||''))?String(st.loginPath):'admin';
 if(path===lp&&lp!=='admin'){
  const frame=document.createElement('iframe');frame.title='Masuk Dashboard';
  frame.style.cssText='border:0;width:100%;height:100vh;display:block';
  frame.src=CMS_BASE+'admin/'+(/^#[a-z][a-z0-9-]*$/.test(location.hash)?location.hash:'');
  document.body.innerHTML='';document.body.appendChild(frame);document.title='Masuk Dashboard';
  addEventListener('message',e=>{if(e.origin!==location.origin||!e.data||e.data.type!=='cms-panel')return;
   const pn=String(e.data.panel||'');if(/^[a-z][a-z0-9-]*$/.test(pn)&&location.hash!=='#'+pn){try{history.replaceState(null,'','#'+pn)}catch(_){}}});
  window.__cmsDoor=true;return;
 }
 const mods={katalog:'__cmsCatalog',agenda:'__cmsAgenda',faq:'__cmsFaq',privasi:'__cmsPrivasi',aksesibilitas:'__cmsPrivasi',garansi:'__cmsPrivasi',ongkir:'__cmsPrivasi',testimoni:'__cmsTesti',galeri:'__cmsGaleri',tim:'__cmsTim',portofolio:'__cmsPortofolio',opini:'__cmsOpini',redaksi:'__cmsRedaksi',kursus:'__cmsKursus'};
 if(mods[path]){window[mods[path]]=true;if(path==='aksesibilitas')window.__cmsAksesibilitas=true;if(path==='garansi')window.__cmsGaransi=true;if(path==='ongkir')window.__cmsOngkir=true;return}
 const _td=path.match(/^testimoni\/([a-z0-9][a-z0-9-]*)$/);
 if(_td){if(testiItems(db).some(y=>y.slug===_td[1])){window.__cmsTestiDetail=_td[1];return}
  window.__cmsUnknown=true;return}
 const prod=path.match(/^katalog\/([a-z0-9][a-z0-9-]*)$/);
 if(prod){if(catalogItems(db).some(y=>y.slug===prod[1])){window.__cmsProduct=prod[1];return}
  window.__cmsUnknown=true;return}
 if(path==='artikel'||path==='blog'){window.__cmsArchive=true;return}
 if(path==='cari'){window.__cmsArchive={kind:'cari'};return}
 const tax=path.match(/^(kategori|tag|penulis)\/([a-z0-9][a-z0-9-]*)$/);
 if(tax){const found=taxOf(db,tax[1],tax[2]);
  if(found){window.__cmsArchive={kind:tax[1],slug:tax[2],name:found.name};return}}
 if(path==='pratinjau'){
  let pv=null;try{pv=JSON.parse(localStorage.getItem('cmsPreviewV1')||'null')}catch(e){}
  let tok='';try{tok=new URLSearchParams(location.search).get('t')||''}catch(e){}
  let ok=false;
  if(pv&&typeof pv==='object'&&tok&&typeof pv.token==='string'&&pv.token.length===tok.length){
   let d=0;for(let i=0;i<tok.length;i++)d|=pv.token.charCodeAt(i)^tok.charCodeAt(i);ok=d===0}
  if(ok&&pv.exp>Date.now()){
   try{history.replaceState(null,'',location.pathname)}catch(_){}
   window.__cmsArticle={kind:pv.kind==='page'?'page':'article',preview:true,
    title:String(pv.title||'').slice(0,160),body:String(pv.body||'').slice(0,60000),
    desc:String(pv.desc||'').slice(0,180),cat:String(pv.cat||'').slice(0,60),date:String(pv.date||''),
    tags:String(pv.tags||'').slice(0,200),author:String(pv.author||'').slice(0,80),views:0,
    imgId:String(pv.imgId||''),path:String(pv.path||'pratinjau'),
    parent:/^[a-z0-9][a-z0-9-]{0,120}$/.test(String(pv.parent||''))?String(pv.parent):'',
    site:brandName()};return}
  window.__cmsUnknown=true;return;
 }
 const art=(db.articles||[]).find(a=>a&&a.s==='Terbit'&&String(a.slug||'').replace(/^\/+|\/+$/g,'').toLowerCase()===path);
 const pg=!art&&(db.pages||[]).find(p=>Array.isArray(p)&&p[2]==='Terbit'&&String(p[1]||'').replace(/^\/+|\/+$/g,'').toLowerCase()===path);
 if(art||pg){window.__cmsArticle={kind:art?'article':'page',path,
  title:art?art.t:pg[0],body:unlockedBody(path)||(art?(art.body||''):pg[3]||''),desc:art?(art.meta||''):(pg[4]||''),
  cat:art?(art.cat||''):'',date:art?(art.d||''):'',tags:art?(art.tags||''):'',
  author:art?(art.author||''):'',views:art?(parseInt(art.v,10)||0):0,
  pin:art?(art.pin===1||art.pin===true||art.pin==='1'?1:0):0,
  commentsOpen:art?((art.commentsOpen===0||art.commentsOpen===false||art.commentsOpen==='0'||art.commentsOpen==='tutup')?0:1):1,
  locked:(art?(art.locked||art.passHash):(pg[7]===1||pg[5]))?1:0,
  passSalt:art?(art.passSalt||''):String(pg[5]||'').split(':')[0]||'',
  passHash:art?(art.passHash||''):String(pg[5]||'').split(':')[1]||'',
  passVer:art?(art.passVer===2?2:0):(pg[7]===2?2:0),
  imgId:art?(art.imgId||''):'',parent:art?'':(pg[6]||''),
  site:brandName()};return}
 const red=(db.redirects||[]).find(r=>Array.isArray(r)&&String(r[0]||'').replace(/^\/+|\/+$/g,'').toLowerCase()===path);
 const to=red?String(red[1]||'').replace(/[\u0000-\u0020\u007f]/g,''):'';
 let redOk=false;
 if(to&&to.indexOf('\\')<0){
  if(/^https?:\/\//i.test(to)){try{const u=new URL(to);redOk=u.protocol==='http:'||u.protocol==='https:'}catch(_){}}
  else if(to.charAt(0)==='/'&&to.charAt(1)!=='/'&&to.charAt(1)!=='\\')redOk=true}
 if(redOk){location.replace(to);window.__cmsDoor=true;return}
 if(maintenanceInfo(db)){window.__cmsMaintenanceOnly=true;return}
 window.__cmsUnknown=true;
}

window.__cmsRenderSite=renderSite;
/* Klik dropdown submenu didelegasikan di dokumen hidup: listener di
   dokumen hasil parse hilang saat body diserialisasi ke halaman. */
document.addEventListener('click',ev=>{
 if(!ev.target||!ev.target.closest)return;
 /* fix88 klik di luar submenu menutupnya (bukan hanya Escape). */
 if(!ev.target.closest('.cms-has-sub'))closeSubmenus();
 let tog=ev.target.closest('.cms-sub-toggle');
 if(!tog){/* Tap HP bisa mendarat di bungkus menu, bukan tombolnya:
    area bungkus di luar tautan tetap membuka dropdown. */
  const w0=ev.target.closest('.cms-has-sub');
  if(w0&&!ev.target.closest('a')&&!ev.target.closest('.cms-submenu'))tog=w0.querySelector('.cms-sub-toggle');}
 if(!tog)return;ev.preventDefault();ev.stopPropagation();
 const wrap=tog.closest('.cms-has-sub');if(!wrap)return;
 const open=wrap.classList.toggle('open');if(open)wrap.classList.remove('cms-force-closed');tog.setAttribute('aria-expanded',open?'true':'false');
 /* fix77 label tombol submenu ikut keadaan buka/tutup. */
 if(tog.classList.contains('cms-nav-more-btn'))
  tog.setAttribute('aria-label',open?'Tutup menu lainnya':'Buka menu lainnya');
 else if(tog.dataset.cmsSubLabel)
  tog.setAttribute('aria-label',(open?'Tutup submenu ':'Buka submenu ')+tog.dataset.cmsSubLabel);
});
/* fix88 menu Lainnya tidak melayang saat scroll: header lengket +
   hover desktop membuat submenu terbuka tetap melayang di atas
   konten saat halaman digeser. Scroll (dan klik di luar) menutup
   semua submenu terbuka + aria-expanded/label jujur, dan
   cms-force-closed menahan hover/fokus membukanya lagi sampai
   penunjuk/fokus keluar dari bungkus menu. */
function closeSubmenus(){
 /* Hanya bungkus yang sedang terbuka/hover/fokus yang ditutup —
    scroll biasa tanpa menu terbuka tidak mengunci hover berikutnya. */
 document.querySelectorAll('.cms-has-sub').forEach(wrap=>{
  if(!wrap.classList.contains('open')&&!wrap.matches(':hover')&&!wrap.matches(':focus-within'))return;
  wrap.classList.remove('open');wrap.classList.add('cms-force-closed');
  const tog=wrap.querySelector('.cms-sub-toggle');
  if(tog){tog.setAttribute('aria-expanded','false');
   if(tog.classList.contains('cms-nav-more-btn'))tog.setAttribute('aria-label','Buka menu lainnya');
   else if(tog.dataset.cmsSubLabel)tog.setAttribute('aria-label','Buka submenu '+tog.dataset.cmsSubLabel)}})}
document.addEventListener('mouseover',ev=>{
 if(!ev.target||!ev.target.closest)return;
 document.querySelectorAll('.cms-has-sub.cms-force-closed').forEach(w=>{
  if(!w.contains(ev.target))w.classList.remove('cms-force-closed')})});
/* fix77 Escape menutup submenu terbuka dan fokus kembali ke tombolnya. */
document.addEventListener('keydown',ev=>{
 if(ev.key!=='Escape')return;
 const wrap=document.querySelector('.cms-has-sub.open');if(!wrap)return;
 wrap.classList.remove('open');wrap.classList.add('cms-force-closed');
 const tog=wrap.querySelector('.cms-sub-toggle');
 if(tog){tog.setAttribute('aria-expanded','false');
  if(tog.classList.contains('cms-nav-more-btn'))tog.setAttribute('aria-label','Buka menu lainnya');
  else if(tog.dataset.cmsSubLabel)tog.setAttribute('aria-label','Buka submenu '+tog.dataset.cmsSubLabel);
  tog.focus()}});
document.addEventListener('focusin',ev=>{
 document.querySelectorAll('.cms-has-sub.cms-force-closed').forEach(w=>{
  if(!w.contains(ev.target))w.classList.remove('cms-force-closed')})});
/* Header sticky ringkas saat scroll + tinggi header untuk bar
   keranjang sticky: konten tidak tertutup, jangkar tetap presisi. */
(function(){let ticking=false;
 const onScroll=()=>{if(ticking)return;ticking=true;requestAnimationFrame(()=>{ticking=false;
  /* fix88 scroll menutup menu Lainnya/submenu terbuka agar tidak
     melayang mengikuti header lengket di atas konten. */
  if(document.querySelector('.cms-has-sub.open,.cms-has-sub:hover,.cms-has-sub:focus-within'))closeSubmenus();
  const scrolled=scrollY>240;
  if(document.body)document.body.classList.toggle('cms-scrolled',scrolled);
  const atas=document.querySelector('[data-cms-plugin="tombol-ke-atas"]');
  const foot=document.querySelector('footer');
  const footVis=!!(foot&&foot.getBoundingClientRect().top<innerHeight-40);
  if(document.body)document.body.classList.toggle('cms-footer-visible',footVis);
  const _cp=document.getElementById('cmsCartPanel');
  const _cpR=_cp?_cp.getBoundingClientRect():null;
  const _cpVis=!!(_cpR&&_cpR.top<innerHeight-120&&_cpR.bottom>160);
  if(document.body)document.body.classList.toggle('cms-cart-panel-visible',_cpVis);
  const atasShow=scrolled&&!document.body.classList.contains('cms-lightbox-open');
  if(atas){atas.setAttribute('aria-hidden',atasShow?'false':'true');atas.tabIndex=atasShow?0:-1}
  /* Scrollspy jangkar beranda: section yang sedang dilewati menandai
     nav-nya (Galeri/Testimoni/Katalog dst), tanpa mengubah URL. */
  const _secs=(window.__cmsCatalog||window.__cmsProduct||window.__cmsArchive||window.__cmsTesti||window.__cmsTestiDetail||window.__cmsGaleri||window.__cmsAgenda||window.__cmsFaq||window.__cmsPrivasi||window.__cmsTim||window.__cmsPortofolio||window.__cmsArticle)?[]:[...document.querySelectorAll('section[id]')].filter(sec=>!sec.hidden&&sec.id!=='cmsCartPanel'&&sec.id!=='kontak-cms'&&sec.getBoundingClientRect().height>0);
  if(_secs.length){let cur=null;const _hd0=document.querySelector('header.site,header');
   const _bar0=document.getElementById('cmsCartBar');
   const _off=(_hd0?_hd0.getBoundingClientRect().height:0)+36;
   /* Section terakhir yang puncaknya sudah melewati garis sticky:
      persisten di celah antarsection, tidak tertinggal di HP. */
   _secs.forEach(sec=>{if(sec.getBoundingClientRect().top<=_off)cur=sec});
   if(!cur)cur=_secs[0];
   const _map0={galeri:1,testimoni:1,katalog:1,harga:1,paket:1,gaya:1,menu:1,layanan:1,beranda:1,produk:1,barber:1,booking:1,lokasi:1,faq:1,kategori:1};
   const _curId=_map0[cur&&cur.id]?cur.id:'beranda';
   if(cur&&window.__cmsSpyId!==_curId){window.__cmsSpyId=_curId;cur={id:_curId};
    const _map={galeri:'galeri',testimoni:'testimoni',katalog:'katalog',harga:'katalog',paket:'katalog','paket-gentleman':'katalog',gaya:'katalog',menu:'katalog',layanan:'katalog',produk:'katalog',barber:'testimoni',booking:'katalog',lokasi:'',faq:'',kategori:'katalog',beranda:''};
    const _regions=[[...document.querySelectorAll('header nav a')],
     [...document.querySelectorAll('footer nav a,.cms-footer-nav a')],
     [...document.querySelectorAll('nav.bnav a')]];
    _regions.forEach(list=>{let best=null,bs=0;
     list.forEach(a=>{const h=(a.getAttribute('href')||'').trim();
      const sc=(h==='#'+cur.id||h===CMS_BASE+'#'+cur.id)?3
       :(_map[cur.id]!==undefined&&normNavHref(h)===normNavHref(CMS_BASE+_map[cur.id]))?1:0;
      if(sc>bs){bs=sc;best=a}});
     if(best)list.forEach(a=>{if(a===best){a.classList.add('cms-nav-active');
       a.setAttribute('aria-current',bs===3?'true':'page')}
      else{a.classList.remove('cms-nav-active');a.removeAttribute('aria-current')}})});document.querySelectorAll('.cms-nav-more').forEach(w=>{const tog=w.querySelector('.cms-nav-more-btn');const inside=!!w.querySelector('.cms-nav-more-menu a.cms-nav-active');if(tog)tog.classList.toggle('cms-nav-active',inside);w.classList.toggle('cms-nav-more-active',inside)})}}
  const hd=document.querySelector('header.site,header');if(!hd)return;
  hd.classList.toggle('cms-header-compact',scrollY>24);
  /* fix106 offset sticky dari tepi bawah header NYATA terukur,
     bukan perkiraan: bar filter FAQ tidak tertutup header besar. */
  /* --cms-header-h selalu tinggi COMPACT: jarak mendarat jangkar
     konsisten diklik dari atas maupun saat sudah scroll. */
  let _hh=hd.getBoundingClientRect().height;
  if(scrollY<=24&&hd.classList.contains('site')){hd.classList.add('cms-header-compact');
   _hh=hd.getBoundingClientRect().height;hd.classList.remove('cms-header-compact')}
  const _hpos=getComputedStyle(hd).position;
  if((_hpos==='sticky'||_hpos==='fixed')&&scrollY>24)
   _hh=Math.max(_hh,Math.round(hd.getBoundingClientRect().bottom))
  document.documentElement.style.setProperty('--cms-header-h',_hh+'px');
  const bar=document.getElementById('cmsCartBar');
  /* fix169 tinggi bar sticky terukur ikut offset sticky lain
     + scroll-padding; bar kosong tersembunyi = 0. */
  /* fix171 panel terlihat: bar minggir, offset sticky lain
     tidak lagi menghitung tinggi bar. */
  const _cartH=(!_cpVis&&bar&&getComputedStyle(bar).display!=='none'
   &&bar.getBoundingClientRect().height>0)
   ?Math.round(bar.getBoundingClientRect().height)+8:0;
  document.documentElement.style.setProperty('--cms-cartbar-h',_cartH+'px');
  const _chips=document.querySelector('.cms-catalog-chips,.cms-galeri-chips-filter,.cms-testi-tools');
  const _chipsH=0;document.documentElement.style.setProperty('--cms-chips-h',_chipsH+'px');document.documentElement.style.scrollPaddingTop=(_hh+_cartH+_chipsH+16)+'px';
  if(typeof updateCartArrow==='function')updateCartArrow()})};
 addEventListener('scroll',onScroll,{passive:true});
 addEventListener('resize',onScroll,{passive:true});
 setTimeout(onScroll,60);setTimeout(onScroll,600);addEventListener('load',onScroll)})();
try{if('scrollRestoration' in history)history.scrollRestoration='manual'}catch(e){}
/* fix195: tunggu state publik server (batas 2,5 dtk) sebelum
   routing/render agar perangkat lain tanpa localStorage pemilik
   melihat artikel/katalog/template aktif terbaru. Backend tidak
   ada -> fallback lokal persis seperti sebelumnya. */
(async()=>{
 try{
  if(window.CmsStore&&CmsStore.publicReady)
   await Promise.race([CmsStore.publicReady,new Promise(r=>setTimeout(r,2500))]);
  if(!window.__cmsVisualPreview&&window.CmsStore&&CmsStore.backendAvailable&&CmsStore.publicData)
   window.__cmsPublicDb=CmsStore.publicData;
 }catch(e){}
 detectRoute();
 renderSite().catch(()=>clearSkeletonFallback('Halaman gagal dimuat.'));
})();
/* Watchdog skeleton: apa pun yang menggantung (fetch/session/error),
   skeleton tidak boleh tampil >6 detik — tampilkan fallback + error
   jelas dengan tombol muat ulang. Konsisten tab baru maupun reload. */
setTimeout(()=>{if(document.getElementById('cmsLoading'))
 clearSkeletonFallback('Halaman belum selesai dimuat.')},6000);
/* Sinkron tanpa reload: perubahan di tab admin langsung diterapkan di sini. */
let _lastFrontRaw=null;try{_lastFrontRaw=readDbRaw()}catch(e){}
function renderIfChanged(){if(window.__cmsPublicDb)return;let raw=null;try{raw=readDbRaw()}catch(e){}if(raw!==_lastFrontRaw){_lastFrontRaw=raw;renderSite().catch(()=>{})}}
addEventListener('storage',e=>{if(e.key==='cmsMasaanV4'){_lastFrontRaw=e.newValue;renderSite().catch(()=>{})}});
/* BroadcastChannel: kabar instan dari tab admin (menu gabung/ganti dll)
   tanpa menunggu event storage; renderIfChanged menjaga tidak dobel. */
try{const _bc=new BroadcastChannel('cmsMasaanSync');_bc.onmessage=()=>renderIfChanged()}catch(e){}
addEventListener('pageshow',e=>{if(e.persisted)renderIfChanged()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderIfChanged()});
/* fix76 menu mobile aria-expanded hidup: listener di dokumen parse
   hilang saat body diserialisasi, jadi status buka/tutup menu
   disinkronkan lewat delegasi di dokumen hidup — checkbox berubah
   (klik label burger / keyboard) langsung memperbarui
   aria-expanded + aria-label label dan checkbox-nya. */
function cmsSyncMenuToggle(cb){
 if(!cb)return;const open=!!cb.checked;
 const label=document.querySelector('label[for="'+(cb.id||'navtoggle')+'"],.burger');
 [label,cb].forEach(el=>{if(!el)return;
  el.setAttribute('aria-expanded',open?'true':'false');
  el.setAttribute('aria-label',open?'Tutup menu':'Buka menu')});
 const nav=document.querySelector('header nav.links,header nav');
 if(nav){if(!nav.id)nav.id='cmsMainNav';
  if(label)label.setAttribute('aria-controls',nav.id)}}
document.addEventListener('change',ev=>{
 const cb=ev.target&&ev.target.closest?ev.target.closest('.nav-toggle,#navtoggle'):null;
 if(cb)cmsSyncMenuToggle(cb)});
document.addEventListener('keydown',ev=>{
 if(ev.key!=='Enter'&&ev.key!==' ')return;
 const l=ev.target&&ev.target.closest?ev.target.closest('.burger,label[for="navtoggle"]'):null;
 if(!l)return;ev.preventDefault();
 const cb=document.getElementById(l.getAttribute('for')||'navtoggle');
 if(cb){cb.checked=!cb.checked;cb.dispatchEvent(new Event('change',{bubbles:true}))}});
