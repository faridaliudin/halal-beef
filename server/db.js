"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return salt + ":" + derived;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const parts = storedHash.split(":");
  const salt = parts[0];
  const keyHex = parts[1];
  const derived = crypto.scryptSync(String(password), salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function initDatabase(dbPath) {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA synchronous = NORMAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('superadmin', 'admin', 'bendahara', 'humas', 'owner')),
      role_label TEXT NOT NULL,
      full_name TEXT NOT NULL,
      title TEXT NOT NULL,
      email TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS cattle_stock (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      arrival_date TEXT NOT NULL,
      eartag TEXT NOT NULL UNIQUE,
      feedlot TEXT NOT NULL DEFAULT 'Feedlot Mitra',
      jenis TEXT NOT NULL DEFAULT 'Steer',
      live_weight REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Tersedia' CHECK(status IN ('Tersedia', 'Sudah Dipotong')),
      note TEXT NOT NULL DEFAULT '-',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS bandar_partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama TEXT NOT NULL,
      kategori TEXT NOT NULL DEFAULT 'Bandar Daging Pasar Tradisional',
      jam TEXT NOT NULL DEFAULT '-',
      alamat TEXT NOT NULL,
      wa TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '-',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS carcass_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      eartag TEXT NOT NULL,
      bandar TEXT NOT NULL,
      service TEXT NOT NULL,
      jenis TEXT NOT NULL,
      live_weight REAL NOT NULL DEFAULT 0,
      dk REAL NOT NULL DEFAULT 0,
      dkiri REAL NOT NULL DEFAULT 0,
      bk REAL NOT NULL DEFAULT 0,
      bkiri REAL NOT NULL DEFAULT 0,
      harga_sapi INTEGER NOT NULL DEFAULT 0,
      biaya_potong INTEGER NOT NULL DEFAULT 350000,
      paid_amount INTEGER NOT NULL DEFAULT 0,
      pay_status TEXT NOT NULL DEFAULT 'Belum Dibayar',
      note TEXT NOT NULL DEFAULT '-',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    /* Struktur modular siap pakai untuk pemasukan/pengeluaran operasional umum */
    CREATE TABLE IF NOT EXISTS finance_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('pemasukan', 'pengeluaran')),
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS fresh_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref TEXT NOT NULL,
      nama TEXT NOT NULL,
      alamat TEXT NOT NULL,
      kebutuhan TEXT NOT NULL,
      kontak TEXT NOT NULL,
      ket TEXT NOT NULL DEFAULT 'Ambil Sendiri',
      status TEXT NOT NULL DEFAULT 'Baru',
      source TEXT NOT NULL DEFAULT 'Website',
      date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS partnership_inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref TEXT NOT NULL,
      nama TEXT NOT NULL,
      kontak TEXT NOT NULL,
      alamat TEXT NOT NULL,
      jenis TEXT NOT NULL,
      pesan TEXT NOT NULL DEFAULT '-',
      status TEXT NOT NULL DEFAULT 'Baru',
      converted_partner_id INTEGER DEFAULT NULL,
      date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cat TEXT NOT NULL,
      cat_label TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      image TEXT NOT NULL,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      time TEXT NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL
    );
  `);

  migrateSchemaIfNeeded(db);
  seedInitialData(db);
  return db;
}

function migrateSchemaIfNeeded(db) {
  // 1. Ensure users table supports superadmin
  const userTbl = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (userTbl && userTbl.sql && !userTbl.sql.includes("'superadmin'")) {
    db.exec("BEGIN TRANSACTION;");
    try {
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('superadmin', 'admin', 'bendahara', 'humas', 'owner')),
          role_label TEXT NOT NULL,
          full_name TEXT NOT NULL,
          title TEXT NOT NULL,
          email TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        INSERT INTO users_new (id, username, password_hash, role, role_label, full_name, title, email, description, created_at)
        SELECT id, username, password_hash, role, role_label, full_name, title, email, description, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    }
  }

  // 2. Ensure carcass_records has paid_amount column
  const cols = db.prepare("PRAGMA table_info(carcass_records)").all().map((c) => c.name);
  if (!cols.includes("paid_amount")) {
    db.exec("ALTER TABLE carcass_records ADD COLUMN paid_amount INTEGER NOT NULL DEFAULT 0;");
    db.exec("UPDATE carcass_records SET paid_amount = harga_sapi + biaya_potong WHERE pay_status = 'Lunas';");
  }

  // 3. Ensure bandar_partners has kategori and note columns
  const mitraCols = db.prepare("PRAGMA table_info(bandar_partners)").all().map((c) => c.name);
  if (!mitraCols.includes("kategori")) {
    db.exec("ALTER TABLE bandar_partners ADD COLUMN kategori TEXT NOT NULL DEFAULT 'Bandar Daging Pasar Tradisional';");
  }
  if (!mitraCols.includes("note")) {
    db.exec("ALTER TABLE bandar_partners ADD COLUMN note TEXT NOT NULL DEFAULT '-';");
  }

  // 4. Ensure partnership_inquiries has converted_partner_id column
  const inqCols = db.prepare("PRAGMA table_info(partnership_inquiries)").all().map((c) => c.name);
  if (!inqCols.includes("converted_partner_id")) {
    db.exec("ALTER TABLE partnership_inquiries ADD COLUMN converted_partner_id INTEGER DEFAULT NULL;");
  }
}

function seedInitialData(db) {
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (username, password_hash, role, role_label, full_name, title, email, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const defaultUsers = [
    ["superadmin", "superadmin123", "superadmin", "Super Admin", "Pengelola Website", "Super Administrator & IT", "halalthoyyibanfood88@gmail.com", "Akses penuh seluruh modul operasional, stok sapi BX, pemotongan, keuangan, CMS artikel, dan kelola akun pengguna."],
    ["admin", "admin123", "admin", "Admin Operasional", "Ahmad Fauzi", "Kepala Operasional RPH", "admin@halalthoyyibanfood.co.id", "Fokus operasional: Stok Sapi BX, Data Pemotongan belah 4, Data Mitra Bandar, serta Pesanan & Kemitraan."],
    ["bendahara", "bendahara123", "bendahara", "Bendahara", "Siti Rahmawati", "Bendahara & Keuangan", "keuangan@halalthoyyibanfood.co.id", "Memegang penuh input harga sapi, biaya potong, nominal DP/pelunasan, verifikasi pembayaran, dan rekap keuangan."],
    ["humas", "humas123", "humas", "Humas & Media", "Rizky Pratama", "Tim Humas & Publikasi", "humas@halalthoyyibanfood.co.id", "Fokus penuh pengelolaan Artikel & Berita Edukasi beserta dokumentasi foto website."],
    ["owner", "owner123", "owner", "Owner", "H. Abdul Hakim", "Pemilik Perusahaan", "owner@halalthoyyibanfood.co.id", "Pemantauan eksekutif menyeluruh (baca & unduh laporan) atas seluruh modul dan audit aktivitas sistem."]
  ];
  const existingUsers = db.prepare("SELECT username FROM users").all().map((u) => u.username);
  for (const u of defaultUsers) {
    if (!existingUsers.includes(u[0])) {
      insertUser.run(u[0], hashPassword(u[1]), u[2], u[3], u[4], u[5], u[6], u[7]);
    }
  }

  const stockCount = db.prepare("SELECT COUNT(*) AS c FROM cattle_stock").get().c;
  if (stockCount === 0) {
    const insStock = db.prepare(`
      INSERT INTO cattle_stock (arrival_date, eartag, feedlot, jenis, live_weight, status, note)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const stockRows = [
      ["2026-12-25", "BX-88501", "Feedlot Lampung Jaya", "Steer", 495, "Tersedia", "Siap potong malam, fattening 90 hari"],
      ["2026-12-25", "BX-88502", "Feedlot Lampung Jaya", "Bull", 518, "Tersedia", "Perototan padat, sehat karantina"],
      ["2026-12-25", "BX-88503", "Feedlot Subang Agro", "Heifer", 442, "Tersedia", "Dara BX kondisi prima"],
      ["2026-12-24", "BX-88504", "Feedlot Subang Agro", "Steer", 486, "Tersedia", "Kandang Blok A"],
      ["2026-12-23", "BX-88420", "Feedlot Lampung Jaya", "Steer", 488, "Sudah Dipotong", "Dipotong 24 Des — H. Ridwan"]
    ];
    for (const r of stockRows) insStock.run(...r);
  }

  const mitraCount = db.prepare("SELECT COUNT(*) AS c FROM bandar_partners").get().c;
  if (mitraCount === 0) {
    const insertMitra = db.prepare("INSERT INTO bandar_partners (nama, kategori, jam, alamat, wa, note) VALUES (?, ?, ?, ?, ?, ?)");
    const rows = [
      ["H. Ridwan (Pasar Induk)", "Bandar Daging Pasar Tradisional", "00.30 WIB", "Los Daging Blok B, Pasar Induk", "0812-8801-4420", "Rutin potong sapi BX 2–3 ekor per malam"],
      ["Bpk. Hendra (Pasar Baru)", "Bandar Daging Pasar Tradisional", "01.15 WIB", "Pasar Baru Timur No. 14", "0813-4410-9102", "Pembayaran tempo H+3"],
      ["Bandar Jaya Makmur", "Bandar Daging Pasar Tradisional", "02.00 WIB", "Jl. Raya Pasar Lama KM 4", "0815-9921-3308", "Jasa potong sapi bawaan sendiri"],
      ["UD Daging Berkah", "Bandar Daging Pasar Tradisional", "02.45 WIB", "Pasar Sentral Blok D", "0857-2201-7715", "Ambil karkas belah 4 sapi Heifer/Steer"]
    ];
    for (const r of rows) insertMitra.run(...r);
  }

  const karkasCount = db.prepare("SELECT COUNT(*) AS c FROM carcass_records").get().c;
  if (karkasCount === 0) {
    const insertKarkas = db.prepare(`
      INSERT INTO carcass_records
      (date, eartag, bandar, service, jenis, live_weight, dk, dkiri, bk, bkiri, harga_sapi, biaya_potong, paid_amount, pay_status, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const rows = [
      ["2026-12-24", "BX-88420", "H. Ridwan (Pasar Induk)", "Sapi BX", "Steer", 488, 67.5, 66.5, 62.0, 61.5, 26100000, 350000, 26450000, "Lunas", "Karkas padat, lemak merata"],
      ["2026-12-23", "BX-88415", "Bpk. Hendra (Pasar Baru)", "Sapi BX", "Bull", 505, 70.0, 69.0, 64.5, 64.0, 26900000, 350000, 0, "Belum Dibayar", "Jatuh tempo H+3"],
      ["2026-12-22", "Sapi Bawaan Bandar", "Bandar Jaya Makmur", "Jasa Potong Saja", "Limosin", 455, 60.5, 60.0, 56.0, 55.5, 0, 350000, 350000, "Lunas", "Sapi bawaan sendiri"],
      ["2026-12-20", "BX-88390", "UD Daging Berkah", "Sapi BX", "Heifer", 430, 57.0, 56.5, 53.0, 52.5, 23100000, 350000, 10000000, "DP / Sebagian", "DP Rp 10.000.000 via transfer"],
      ["2026-11-28", "BX-87901", "H. Ridwan (Pasar Induk)", "Sapi BX", "Cow", 460, 61.5, 61.0, 57.5, 57.0, 24200000, 350000, 24550000, "Lunas", "-"]
    ];
    for (const r of rows) insertKarkas.run(...r);
  }

  const orderCount = db.prepare("SELECT COUNT(*) AS c FROM fresh_orders").get().c;
  if (orderCount === 0) {
    const ins = db.prepare("INSERT INTO fresh_orders (ref, nama, alamat, kebutuhan, kontak, ket, status, source, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    ins.run("HTF-FR-84102", "Katering Bu Lastri", "Perum Griya Indah Blok C4", "Katering / Rumah Makan — 30 kg (Has Luar & Sampil), 26 Des pagi", "0812-7740-5512", "Kirim", "Baru", "Website", "2026-12-24");
    ins.run("HTF-FR-83910", "Bpk. Taufik", "Jl. Merdeka No. 18", "Daging Fresh — 12 kg (Gandik untuk rendang)", "0813-9021-1180", "Ambil Sendiri", "Diproses", "Manual", "2026-12-23");
  }

  const partnerCount = db.prepare("SELECT COUNT(*) AS c FROM partnership_inquiries").get().c;
  if (partnerCount === 0) {
    const ins = db.prepare("INSERT INTO partnership_inquiries (ref, nama, kontak, alamat, jenis, pesan, status, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    ins.run("HTF-MT-44210", "UD Sapi Sejahtera (H. Umar)", "0812-6654-3091", "Pasar Baru Selatan", "Bandar Pasar Tradisional (Sapi BX + Potong)", "Berminat ambil rutin 3–4 ekor sapi BX per minggu dengan jadwal potong pukul 01.00 WIB.", "Baru", "2026-12-23");
  }

  const artCount = db.prepare("SELECT COUNT(*) AS c FROM articles").get().c;
  if (artCount === 0) {
    const ins = db.prepare("INSERT INTO articles (cat, cat_label, date, status, image, title, excerpt, body) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    ins.run(
      "edukasi",
      "Ilmu perdagingan & persapian",
      "20 Des 2026",
      "published",
      "assets/img/brahman-feedlot.jpg",
      "Mengenal klasifikasi sapi BX (Bull, Steer, Heifer, Cow) dan karkas belah 4",
      "Perbedaan karakteristik Bull, Steer, Heifer, dan Cow pada sapi Brahman Cross serta cara penghitungan timbangan karkas 4 paha di RPH.",
      "Dalam dunia persapian feedlot, sapi BX (Brahman Cross) diklasifikasikan menjadi 4 kategori utama:\n• Bull: Sapi jantan utuh dengan perototan padat dan rendemen tinggi.\n• Steer: Sapi jantan kebiri dengan keseimbangan daging dan marbling lemak yang baik.\n• Heifer: Sapi betina dara yang belum pernah beranak dengan serat daging halus.\n• Cow: Sapi betina dewasa yang cocok untuk kebutuhan daging olahan dan rendang.\n\nDi RPH PT Halal Thoyyiban Food, setiap sapi dicatat Nomor Eartag, berat hidup Faktur Jalan, hingga 4 bagian karkas (Depan Kanan/Kiri & Belakang Kanan/Kiri) agar hasil potongan transparan bagi bandar maupun manajemen."
    );
    ins.run(
      "kunjungan",
      "Berita, kunjungan & dokumentasi",
      "14 Des 2026",
      "published",
      "assets/img/brahman-pasture.jpg",
      "Dokumentasi kunjungan monitoring dan pembinaan standar higienitas RPH",
      "Rangkaian dokumentasi kunjungan pengawasan rutin fasilitas pemotongan untuk menjaga kualitas ASUH dan kepatuhan halal di PT Halal Thoyyiban Food.",
      "PT Halal Thoyyiban Food terbuka menerima kunjungan monitoring, pembinaan, dan silaturahmi dari dinas terkait, instansi, maupun calon mitra bandar.\n\nMelalui dokumentasi rutin di halaman ini, masyarakat dan mitra dapat melihat langsung komitmen kami dalam menjaga kebersihan kandang penampungan, kelayakan ruang pemotongan higienis, serta kepatuhan penyembelihan syar'i oleh tim JULEHA."
    );
    ins.run(
      "edukasi",
      "Ilmu perdagingan & persapian",
      "05 Des 2026",
      "published",
      "assets/img/beef-cuts.jpg",
      "Ciri daging sapi segar yang sehat dan layak konsumsi (standar ASUH)",
      "Panduan praktis mengenali warna, aroma, dan tekstur daging sapi segar hasil pemotongan malam di RPH berstandar halal dan higienis.",
      "Daging sapi segar berkualitas memiliki ciri warna merah cerah alami, serat kenyal saat ditekan ringan, aroma segar khas daging tanpa bau menyengat, dan permukaan tidak berlendir.\n\nMemilih daging yang diproses di RPH resmi dengan standar Halal BPJPH, NKV, dan prinsip ASUH (Aman, Sehat, Utuh, Halal) menjaga ketenangan sekaligus kualitas hidangan keluarga maupun usaha kuliner Anda."
    );
  }

  const logCount = db.prepare("SELECT COUNT(*) AS c FROM activity_logs").get().c;
  if (logCount === 0) {
    const ins = db.prepare("INSERT INTO activity_logs (time, actor, action) VALUES (?, ?, ?)");
    ins.run("2026-12-24 03:15", "Ahmad Fauzi (Admin Operasional)", "Mencatat pemotongan BX-88420 — H. Ridwan (257.5 kg, rendemen 52.8%)");
    ins.run("2026-12-24 07:40", "Siti Rahmawati (Bendahara)", "Memverifikasi pelunasan tagihan BX-88420 (Rp 26.450.000)");
    ins.run("2026-12-23 14:20", "Rizky Pratama (Humas & Media)", "Menayangkan artikel edukasi klasifikasi sapi BX & belah 4");
  }
}

module.exports = {
  initDatabase,
  hashPassword,
  verifyPassword
};
