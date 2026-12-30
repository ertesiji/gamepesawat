# Bikin Game Jet Tempur Pakai AI

Kita mulai dari jet kotak-kotak kayak mainan, lalu naikin grafisnya sampai level 6. Setelah itu baru dijadikan game yang bisa dimainkan pakai keyboard.

![Perbandingan grafis dari level 0 sampai level 6](tutorial/semua-level.jpg)

Tujuh gambar di atas diambil dari detik yang sama, dengan jet dan posisi kamera yang sama. Yang beda cuma prompt-nya.

## Isi tutorial

1. [Yang perlu disiapkan](#1-yang-perlu-disiapkan)
2. [Cara pakai prompt-nya](#2-cara-pakai-prompt-nya)
3. [Level grafis 0 sampai 6](#3-level-grafis-0-sampai-6)
4. [Jadikan game](#4-jadikan-game)
5. [Kalau hasilnya aneh](#5-kalau-hasilnya-aneh)
6. [Utak-atik project ini](#6-utak-atik-project-ini)

## 1. Yang perlu disiapkan

- **AI yang bisa bikin dan mengubah file**, misalnya Claude Code.
- **Node.js** versi 18 ke atas.
- **Browser** yang mendukung WebGL 2. Chrome, Edge, Firefox, dan Safari versi baru sudah bisa.
- **Folder kosong** untuk project-nya.

Kamu nggak perlu nyari model 3D, gambar tekstur, atau file suara. Semuanya dibuat lewat kode.

## 2. Cara pakai prompt-nya

Kalau kamu cuma ngetik "bikin lebih realistis", AI harus nebak bagian mana yang mau dibagusin. Jadi sebutin nama tekniknya.

1. Kirim **satu prompt**, tunggu sampai selesai.
2. Buka hasilnya di browser, cocokkan dengan bagian **Cek hasilnya**.
3. Kalau belum pas, minta perbaiki dulu. Baru lanjut ke level berikutnya.

Urutannya jangan dibalik, karena tiap level numpang di level sebelumnya. Awan di level 4, misalnya, butuh cahaya matahari dari level 3.

## 3. Level grafis 0 sampai 6

| Level | Teknik | Prompt singkat |
|---|---|---|
| 0 | Versi mainan | Bikin game jet. |
| 1 | Procedural geometry | Bikin gunungnya dari noise, jangan dari bentuk kerucut. |
| 2 | PBR textures | Pakai material PBR, terus kasih goresan di cat jetnya. |
| 3 | Atmospheric scattering | Hitung warna langit dari posisi mataharinya. |
| 4 | Volumetric clouds | Bikin awan volumetrik yang bisa dilewati jet. |
| 5 | GPU particles | Ganti ledakannya jadi partikel yang dihitung GPU. |
| 6 | Motion blur | Tambah motion blur, tapi jetnya tetap tajam. |

Prompt singkat level 1 sampai 6 sama dengan yang muncul di video. Prompt lengkapnya ada di bawah, tinggal disalin.

### Level 0: Versi mainan

<img src="tutorial/level-0.jpg" alt="Level 0: jet dari kotak, gunung kerucut, ledakan kartun" width="240">

Ini fondasinya. Tampilannya sengaja dibiarkan polos, yang penting jetnya sudah terbang dan kameranya enak dilihat.

```text
Bikin demo jet tempur 3D pakai Three.js, hasil akhirnya satu file HTML yang bisa dibuka langsung tanpa server.

- Layar vertikal 9:16.
- Jet terbang otomatis menyusuri sungai yang berkelok di antara gunung.
- Kamera mengikuti dari belakang, agak di atas jet.
- Ada pesawat musuh di depan. Jet menembakkan rudal, lalu musuhnya meledak.
- Dunianya berulang tanpa sambungan yang kelihatan.
- Pakai bentuk sederhana dulu: kotak, kerucut, warna polos.

Pisahkan kode untuk jalur terbang, dunia, jet, efek, dan tampilan akhir, karena grafisnya mau aku tingkatkan satu per satu.
```

**Cek hasilnya:** jet terbang mulus, kamera nggak tersendat, dan minimal ada satu musuh yang meledak.

### Level 1: Procedural geometry

<img src="tutorial/level-1.jpg" alt="Level 1: gunung dan hutan dari rumus, jet dengan bentuk asli" width="240">

Bentuk gunung dan letak hutannya dihitung pakai rumus. Makanya nggak ada gunung yang kembar.

```text
Ganti dunianya pakai procedural geometry.

- Bikin tinggi tanah dari gabungan beberapa noise: besar untuk gunung, sedang untuk punggungan, kecil untuk batu.
- Sungainya tetap di jalur yang sama. Tepinya ada pantai, lalu tebing curam, makin jauh makin tinggi.
- Sebar pohon di lereng yang landai, jangan di tebing. Pakai instancing supaya ratusan ribu pohon tetap lancar.
- Bikin ulang bentuk jetnya lewat kode: badan melengkung, kokpit, dua sirip tegak, dan dua mesin.
- Noise-nya harus nyambung di ujung peta, supaya dunianya bisa berulang.

Warnanya polos dulu, jangan tambah tekstur.
```

**Cek hasilnya:** siluet gunungnya beda-beda, pohon nggak nempel di tebing, dan jet nggak nembus tanah.

### Level 2: PBR textures

<img src="tutorial/level-2.jpg" alt="Level 2: batu bertekstur, air beriak, cat jet tergores" width="240">

PBR mengatur mana permukaan yang kasar dan mana yang mengilap. Batu jadi kayak batu, logam jadi kayak logam.

```text
Tambahkan PBR textures. Semua teksturnya dibuat lewat kode saat halaman dibuka, jangan ambil gambar dari luar.

- Tebing: tekstur batu dengan normal map, ditempel dari tiga arah (triplanar) supaya nggak melar di bagian curam.
- Pakai tiga ukuran tekstur sekaligus, supaya batunya tetap detail dari dekat dan nggak kelihatan berulang dari jauh.
- Salju cuma menempel di tempat tinggi yang landai.
- Air: riak kecil dari normal map, pantulan langit, dan buih di tepi pantai.
- Jet: cat dengan goresan, garis sambungan panel, dan bagian mesin dari logam. Kasih pantulan lingkungan.
```

**Cek hasilnya:** tekstur tebing nggak melar, air memantulkan langit, dan goresan jet kelihatan dari kamera.

### Level 3: Atmospheric scattering

<img src="tutorial/level-3.jpg" alt="Level 3: langit senja bergradasi, gunung jauh memudar" width="240">

Cahaya matahari menyebar di udara. Dari situ langit dapat gradasinya, dan gunung yang jauh ikut memudar.

```text
Tambahkan atmospheric scattering.

- Hitung warna langit dari posisi matahari, pakai Rayleigh dan Mie scattering. Hitung sekali di awal, simpan jadi tekstur.
- Mataharinya rendah di depan jet, suasananya menjelang senja.
- Warna gunung yang jauh harus menyatu dengan warna langit di belakangnya.
- Tebing yang membelakangi matahari jatuh ke bayangan.
- Render dalam HDR, lalu pakai tone mapping ACES dan sedikit bloom di bagian paling terang.
```

**Cek hasilnya:** makin jauh gunungnya makin pudar, dan arah cahaya di jet sama dengan arah matahari di langit.

### Level 4: Volumetric clouds

<img src="tutorial/level-4.jpg" alt="Level 4: awan tebal dengan pinggiran terang" width="240">

Awannya punya isi, jadi jet bisa masuk lalu keluar lagi. Kalau cuma gambar yang ditempel, begitu didekati langsung ketahuan.

```text
Tambahkan volumetric clouds.

- Gambar awannya dengan ray marching di dalam lapisan awan, pakai noise 3D.
- Cahaya matahari menembus awan: pinggirannya terang, bagian bawahnya gelap.
- Awan harus berhenti di belakang gunung, jangan menembusnya.
- Taruh beberapa gumpalan awan di jalur jet, supaya jetnya bisa lewat di sela-selanya.
- Awan menjatuhkan bayangan ke gunung dan air.
- Hitung di setengah resolusi supaya tetap lancar, lalu haluskan tepinya saat digabung.
```

**Cek hasilnya:** pinggiran awan menyala di dekat matahari, dan fps-nya masih aman. Level ini termasuk yang paling berat.

### Level 5: GPU particles

<img src="tutorial/level-5.jpg" alt="Level 5: ledakan partikel, asap rudal, api mesin" width="240">

Asap dan api dibuat dari ribuan titik kecil. Yang menghitung kartu grafis, jadi tetap lancar.

```text
Ganti semua ledakan dan jejak rudal pakai GPU particles.

- Posisi tiap partikel dihitung di vertex shader dari waktu lahir, angka acak, dan waktu sekarang. Jangan hitung satu-satu di JavaScript.
- Ledakan terdiri dari kilatan, bola api, percikan, serpihan, dan asap gelap yang naik pelan.
- Rudal meninggalkan jejak asap yang makin lama makin lebar.
- Tambahkan api afterburner di dua mesin jet.
- Asapnya kena cahaya matahari dan ikut memudar di kejauhan, sama seperti gunungnya.
- Kalau musuh jatuh ke sungai, airnya muncrat dan meninggalkan buih.
```

**Cek hasilnya:** bola orange polosnya hilang, asap nggak kelihatan kotak, dan beberapa ledakan sekaligus nggak bikin patah-patah.

### Level 6: Motion blur dan color grading

<img src="tutorial/level-6.jpg" alt="Level 6: air dan tebing buram karena kecepatan, warna lebih kontras" width="240">

Yang dekat jadi buram, yang jauh tetap jelas. Dari situ 900 kilometer per jam kerasa ngebut. Color grading juga masuk di sini, sebagai sentuhan terakhir.

```text
Tambahkan motion blur dan color grading sebagai langkah terakhir.

- Motion blur dihitung dari posisi kamera di frame sebelumnya dan jarak tiap piksel, jadi yang dekat lebih buram daripada yang jauh.
- Jetnya harus tetap tajam. Latar yang buram jangan sampai kecampur warna jet.
- Makin cepat jetnya, makin kuat blur-nya.
- Color grading: bagian gelap agak biru, bagian terang agak hangat, kontras naik sedikit.
- Tambahkan vignette tipis, sedikit film grain, dan bloom yang lebih kuat.
- Kamera sedikit bergetar saat kecepatan tinggi dan saat ada ledakan di dekatnya.
```

**Cek hasilnya:** jeda di tengah gerakan. Jetnya harus tajam, sedangkan air di bawahnya bergaris searah gerakan.

## 4. Jadikan game

<img src="tutorial/game-v3.jpg" alt="Game v3: jet berbelok sambil melepas flare" width="240">

Sampai sini jetnya masih terbang sendiri. Empat prompt berikut bikin dia bisa kamu kendalikan. Simpan hasilnya di file baru, supaya versi video tadi tetap aman.

### Langkah 1: Kontrol keyboard

```text
Bikin versi baru yang bisa dimainkan, simpan sebagai file terpisah. Versi lama jangan diubah.

- Tombol panah: atas untuk naik, bawah untuk menukik, kiri dan kanan untuk belok.
- Jet miring saat belok, dan sayapnya ikut bergerak.
- Kamera mengikuti dengan sedikit jeda, supaya tiap belokan terasa.
- Kalau jet terlalu dekat tebing, bantu dorong menjauh dan tampilkan peringatan.
- Spasi untuk jeda, R untuk ulang. Kalau pindah tab, game otomatis dijeda.
```

### Langkah 2: Musuh yang membalas

```text
Bikin musuhnya membalas serangan.

- Pesawat musuh menembakkan rudal dari jauh dan senapan dari dekat. Tank di tepi sungai juga menembakkan rudal.
- Rudal mengejar jet, tapi beloknya terbatas, jadi bisa dihindari dengan belok tajam di detik terakhir.
- Tombol F melepas flare. Rudal yang terkecoh berbelok ke flare lalu meledak.
- Flare ada 5, satu terisi lagi tiap 5 detik.
- Senjata jet mengunci dan menembak otomatis kalau musuh ada di depan hidung jet.
```

### Langkah 3: Skor, nyawa, dan tampilan

```text
Tambahkan aturan main dan tampilan di layar.

- Armor mulai dari 100. Rudal mengurangi 30, peluru 4, menabrak tebing 34.
- Musuh datang bergelombang dan makin lama makin sulit. Tiap gelombang selesai, armor pulih sedikit.
- Di layar cukup ada skor, kecepatan, armor, dan sisa flare. Taruh di pinggir supaya mata tetap ke jet.
- Tandai rudal yang datang, lengkap dengan jaraknya.
- Kalau armor habis, jet jatuh dan meledak, lalu muncul skor, rekor, dan tombol main lagi.
```

### Langkah 4: Suara

```text
Tambahkan musik perang dan efek suara. Semuanya dibuat lewat kode, tanpa file dari luar.

- Suara mesin berubah mengikuti kecepatan.
- Ledakan yang jauh terdengar lebih pelan dan lebih redup. Kiri dan kanannya sesuai posisi di layar.
- Alarm rudal berbunyi makin cepat saat rudalnya makin dekat.
- Musik mengecil sebentar tiap ada ledakan, supaya efeknya nggak tenggelam.
- Suara mulai setelah tombol Mulai ditekan. Tombol M untuk mematikan suara.
```

## 5. Kalau hasilnya aneh

Empat masalah pertama beneran kejadian waktu project ini dibuat. Yang terakhir buat jaga-jaga di komputer yang lebih pelan. Kalau kamu ngalamin, ketik saja yang di kanan.

| Yang terjadi | Coba ketik |
|---|---|
| Jet ikut buram saat terbang rendah | "Jet ikut kena motion blur saat dekat air. Tandai jet dari posisinya, jangan dari jaraknya ke kamera." |
| Jet telat ganti arah | "Habis belok kanan lalu tekan kiri, jetnya masih geser ke kanan. Perkuat gaya beloknya, kecepatannya jangan diubah." |
| Efek suara tenggelam | "Musiknya menutupi efek suara. Kecilkan musiknya, dan ukur seberapa jauh ledakan lebih keras dari musik." |
| Layar putih saat kena rudal | "Ledakan di dekat jet terlalu besar sampai menutupi layar. Kecilkan khusus untuk ledakan yang mengenai jet." |
| Game patah-patah | "Turunkan resolusi render otomatis kalau fps-nya di bawah 40." |

Kalau masalahnya susah dijelasin, kirim screenshot-nya. AI lebih gampang nangkep dari gambar.

## 6. Utak-atik project ini

Bagian ini khusus kalau kamu sudah punya folder project-nya.

| File | Isinya |
|---|---|
| `index-v2-quality-check.html` | Jet terbang sendiri, ada tombol level 0 sampai 6 buat membandingkan kualitas grafisnya |
| `index-v3.html` | v3, game yang bisa dimainkan |

Untuk main, buka `index-v3.html` di browser lalu tekan **Enter**.

### Mengubah tingkat kesulitan

Buka `src/v3/script.js`, cari bagian `GAME`. Ini angka yang paling terasa efeknya:

| Angka | Sekarang | Kalau dinaikkan |
|---|---|---|
| `speed` | 225 | Jet lebih cepat (meter per detik) |
| `sideAcc` | 290 | Jet lebih gesit saat ganti arah |
| `flares` | 5 | Persediaan flare lebih banyak |
| `flareBack` | 5 | Flare lebih lama terisi (detik) |
| `foeTurn` | 135 | Rudal musuh lebih susah dihindari |
| `foeGap` | 4.2 | Jeda antar rudal lebih panjang, jadi lebih mudah |
| `missileHit` | 30 | Kena rudal lebih sakit |

Setelah mengubah angka, pasang dulu kebutuhannya. Cukup sekali di awal:

```bash
npm install
```

Lalu buat ulang file game-nya:

```bash
node build.mjs v3
```

Muat ulang `index-v3.html` di browser, perubahannya langsung masuk.

---

Hasil kamu mungkin nggak sama persis dengan gambar di sini, dan itu wajar. AI bisa ngasih jawaban berbeda walaupun prompt-nya sama. Patokannya tetap bagian **Cek hasilnya** di tiap level.
