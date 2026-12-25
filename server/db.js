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

    CREATE TABLE IF NOT EXISTS bandar_partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama TEXT NOT NULL,
      jam TEXT NOT NULL,
      alamat TEXT NOT NULL,
      wa TEXT NOT NULL DEFAULT '',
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
      pay_status TEXT NOT NULL DEFAULT 'Belum Dibayar',
      note TEXT NOT NULL DEFAULT '-',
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

  migrateUsersTableIfNeeded(db);
  seedInitialData(db);
  return db;
}

function migrateUsersTableIfNeeded(db) {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (!row || !row.sql || row.sql.includes("'superadmin'")) return;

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

function seedInitialData(db) {
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (username, password_hash, role, role_label, full_name, title, email, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const defaultUsers = [
    ["superadmin", "superadmin123", "superadmin", "Super Admin", "Pengelola Website", "Super Administrator & IT", "superadmin@halalthoyyibanfood.co.id", "Pengelola penuh website, seluruh modul operasional, keuangan, CMS, manajemen akun staf, dan audit sistem."],
    ["admin", "admin123", "admin", "Admin Operasional", "Ahmad Fauzi", "Kepala Operasional RPH", "admin@halalthoyyibanfood.co.id", "Input & kelola data pemotongan belah 4, data mitra bandar, pesanan daging fresh, kemitraan, dan artikel."],
    ["bendahara", "bendahara123", "bendahara", "Bendahara", "Siti Rahmawati", "Bendahara & Keuangan", "keuangan@halalthoyyibanfood.co.id", "Kelola tagihan sapi & jasa potong, status pembayaran (Lunas/DP/Piutang), rekap keuangan bulanan, dan ekspor laporan."],
    ["humas", "humas123", "humas", "Humas & Media", "Rizky Pratama", "Tim Humas & Publikasi", "humas@halalthoyyibanfood.co.id", "Kelola CMS artikel edukasi & dokumentasi kunjungan, tindak lanjut pengajuan kemitraan, dan pesanan daging fresh."],
    ["owner", "owner123", "owner", "Owner", "H. Abdul Hakim", "Pemilik Perusahaan", "owner@halalthoyyibanfood.co.id", "Akses penuh eksekutif: ringkasan kinerja RPH, laporan pemotongan & keuangan, direktori mitra, pesanan, CMS, dan audit pengguna."]
  ];
  const existingUsers = db.prepare("SELECT username FROM users").all().map((u) => u.username);
  for (const u of defaultUsers) {
    if (!existingUsers.includes(u[0])) {
      insertUser.run(u[0], hashPassword(u[1]), u[2], u[3], u[4], u[5], u[6], u[7]);
    }
  }

  const mitraCount = db.prepare("SELECT COUNT(*) AS c FROM bandar_partners").get().c;
  if (mitraCount === 0) {
    const insertMitra = db.prepare("INSERT INTO bandar_partners (nama, jam, alamat, wa) VALUES (?, ?, ?, ?)");
    const rows = [
      ["H. Ridwan (Pasar Induk)", "00.30 WIB", "Los Daging Blok B, Pasar Induk", "0812-8801-4420"],
      ["Bpk. Hendra (Pasar Baru)", "01.15 WIB", "Pasar Baru Timur No. 14", "0813-4410-9102"],
      ["Bandar Jaya Makmur", "02.00 WIB", "Jl. Raya Pasar Lama KM 4", "0815-9921-3308"],
      ["UD Daging Berkah", "02.45 WIB", "Pasar Sentral Blok D", "0857-2201-7715"]
    ];
    for (const r of rows) insertMitra.run(...r);
  }

  const karkasCount = db.prepare("SELECT COUNT(*) AS c FROM carcass_records").get().c;
  if (karkasCount === 0) {
    const insertKarkas = db.prepare(`
      INSERT INTO carcass_records
      (date, eartag, bandar, service, jenis, live_weight, dk, dkiri, bk, bkiri, harga_sapi, biaya_potong, pay_status, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const rows = [
      ["2026-12-24", "BX-88420", "H. Ridwan (Pasar Induk)", "Sapi BX", "Steer", 488, 67.5, 66.5, 62.0, 61.5, 26100000, 350000, "Lunas", "Karkas padat, lemak merata"],
      ["2026-12-23", "BX-88415", "Bpk. Hendra (Pasar Baru)", "Sapi BX", "Bull", 505, 70.0, 69.0, 64.5, 64.0, 26900000, 350000, "Belum Dibayar", "Jatuh tempo H+3"],
      ["2026-12-22", "Sapi Bawaan Bandar", "Bandar Jaya Makmur", "Jasa Potong Saja", "Limosin", 455, 60.5, 60.0, 56.0, 55.5, 0, 350000, "Lunas", "Sapi bawaan sendiri"],
      ["2026-12-20", "BX-88390", "UD Daging Berkah", "Sapi BX", "Heifer", 430, 57.0, 56.5, 53.0, 52.5, 23100000, 350000, "DP / Sebagian", "DP Rp 10.000.000 via transfer"],
      ["2026-11-28", "BX-87901", "H. Ridwan (Pasar Induk)", "Sapi BX", "Cow", 460, 61.5, 61.0, 57.5, 57.0, 24200000, 350000, "Lunas", "-"]
    ];
    for (const r of rows) insertKarkas.run(...r);
  }

  const orderCount = db.prepare("SELECT COUNT(*) AS c FROM fresh_orders").get().c;
  if (orderCount === 0) {
    const ins = db.prepare("INSERT INTO fresh_orders (ref, nama, alamat, kebutuhan, kontak, ket, status, source, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    ins.run("HTF-FR-84102", "Katering Bu Lastri", "Perum Griya Indah Blok C4", "Daging Fresh — 30 kg (Has Luar & Sampil), 26 Des pagi", "0812-7740-5512", "Kirim", "Baru", "Website", "2026-12-24");
    ins.run("HTF-FR-83910", "Bpk. Taufik", "Jl. Merdeka No. 18", "Daging Fresh — 12 kg (Gandik untuk rendang)", "0813-9021-1180", "Ambil Sendiri", "Diproses", "Manual", "2026-12-23");
  }

  const partnerCount = db.prepare("SELECT COUNT(*) AS c FROM partnership_inquiries").get().c;
  if (partnerCount === 0) {
    const ins = db.prepare("INSERT INTO partnership_inquiries (ref, nama, kontak, alamat, jenis, pesan, status, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    ins.run("HTF-MT-44210", "UD Sapi Sejahtera (H. Umar)", "0812-6654-3091", "Pasar Baru Selatan", "Bandar Daging", "Berminat ambil rutin 3–4 ekor sapi BX per minggu dengan jadwal potong pukul 01.00 WIB.", "Baru", "2026-12-23");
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
    ins.run("2026-12-24 03:15", "Ahmad Fauzi (Admin Operasional)", "Mencatat karkas BX-88420 — H. Ridwan (257.5 kg, rendemen 52.8%)");
    ins.run("2026-12-24 07:40", "Siti Rahmawati (Bendahara)", "Memverifikasi pelunasan tagihan BX-88420 (Rp 26.450.000)");
    ins.run("2026-12-23 14:20", "Rizky Pratama (Humas & Media)", "Menayangkan artikel edukasi klasifikasi sapi BX & belah 4");
  }
}

module.exports = {
  initDatabase,
  hashPassword,
  verifyPassword
};
