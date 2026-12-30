# Game Pesawat

Game pesawat tempur 3D berbasis Three.js.

## Cloudflare Pages

Project ini dikonfigurasi untuk deploy otomatis dari branch `main` ke Cloudflare Pages.

- Build command: `npm run build -- v3 && cp index-v3.html index.html`
- Output directory: `.`
- Production URL: https://gamepesawat.pages.dev

Setiap perubahan yang didorong ke branch `main` akan memicu deployment otomatis.

## Menjalankan secara lokal

```bash
npm ci
npm run build -- v3
```

Buka `index-v3.html` di browser.
