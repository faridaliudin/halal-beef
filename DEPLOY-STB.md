# Panduan Deploy ke STB (Armbian/Linux) + Cloudflare Tunnel

Arsitektur website **PT Halal Thoyyiban Food** ini dirancang khusus agar sangat ringan di STB (RAM 1–2 GB, ARM64) karena memakai **Node.js (v22.5+ / v24) + SQLite bawaan (`node:sqlite`) tanpa `node_modules` berat**.

---

## 1. Jalankan di Laptop (Windows) untuk Uji Coba Lokal

Di folder `Halal-Beef/web`:

```powershell
node server/index.js
```

Lalu buka di browser:
- Website Publik: `http://localhost:3000`
- Halaman Login Staf: `http://localhost:3000/login.html`
- Dashboard Internal: `http://localhost:3000/dashboard.html`

> Database SQLite otomatis terbentuk di `data/rph.db` saat server pertama kali dijalankan.

---

## 2. Instalasi di STB (Armbian / Debian / Ubuntu ARM64)

### A. Install Node.js 24 LTS
```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v
```

### B. Salin Proyek ke STB & Konfigurasi `.env`
```bash
mkdir -p /opt/halal-beef
# Salin isi folder web/ ke /opt/halal-beef
cd /opt/halal-beef
cp .env.example .env
nano .env
```
Ubah nilai di `.env`:
```env
PORT=3000
HOST=127.0.0.1
SESSION_SECRET=ganti-dengan-string-acak-minimal-32-karakter
COOKIE_SECURE=true
DB_PATH=./data/rph.db
UPLOAD_DIR=./uploads
```
*(Gunakan `HOST=127.0.0.1` saat memakai Cloudflare Tunnel agar port 3000 hanya diakses lokal oleh `cloudflared`, dan `COOKIE_SECURE=true` karena Cloudflare Tunnel otomatis HTTPS.)*

---

## 3. Auto-Start dengan `systemd` (Tahan Mati Lampu / Restart)

Buat file service:
```bash
sudo nano /etc/systemd/system/halal-beef.service
```

Isi dengan:
```ini
[Unit]
Description=PT Halal Thoyyiban Food RPH Web & SQLite Server
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/halal-beef
ExecStart=/usr/bin/node /opt/halal-beef/server/index.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

Aktifkan dan jalankan:
```bash
sudo systemctl daemon-reload
sudo systemctl enable halal-beef
sudo systemctl start halal-beef
sudo systemctl status halal-beef
```

---

## 4. Hubungkan ke Domain via Cloudflare Tunnel (`cloudflared`)

1. Tambahkan domain yang Anda beli ke akun **Cloudflare** (arahkan Nameserver domain ke Cloudflare).
2. Buka **Cloudflare Zero Trust Dashboard** → **Networks** → **Tunnels** → **Create a tunnel** → pilih **Cloudflared**.
3. Pilih arsitektur **Debian / ARM64** lalu salin perintah instalasi & token `cloudflared` ke terminal STB.
4. Pada tab **Public Hostname** di tunnel tersebut:
   - **Domain:** `domainanda.co.id` (dan opsional `www.domainanda.co.id`)
   - **Service Type:** `HTTP`
   - **URL:** `localhost:3000`
5. Selesai! Website langsung aktif dengan **HTTPS/SSL otomatis** tanpa perlu IP publik atau port forwarding router.

---

## 5. Backup Database SQLite Otomatis Harian

Jalankan backup manual kapan saja:
```bash
node /opt/halal-beef/server/backup.js
```

Atau jadwalkan otomatis setiap pukul 05.00 WIB (setelah potong malam selesai) dengan `crontab -e`:
```cron
0 5 * * * /usr/bin/node /opt/halal-beef/server/backup.js >> /opt/halal-beef/backups/cron.log 2>&1
```

---

## 6. Checklist Keamanan Sebelum Live
- Login sebagai **Owner** (`owner` / `owner123`), masuk ke menu **Pengguna & Audit**, lalu klik **Ubah kata sandi** pada keempat akun (`admin`, `bendahara`, `humas`, `owner`).
- Pastikan `SESSION_SECRET` di `.env` sudah diganti dengan string acak panjang.
