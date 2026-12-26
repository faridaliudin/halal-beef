"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const { initDatabase, verifyPassword, hashPassword } = require("./db");
const {
  COOKIE_NAME,
  SESSION_MAX_AGE_SEC,
  ROLE_PERMISSIONS,
  loadEnv,
  parseCookies,
  signSession,
  verifySession,
  buildSetCookieHeader,
  buildClearCookieHeader
} = require("./auth");

const ROOT_DIR = path.resolve(__dirname, "..");
loadEnv(ROOT_DIR);

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const SESSION_SECRET = process.env.SESSION_SECRET || "htf-rph-local-dev-secret-change-on-stb";
const COOKIE_SECURE = String(process.env.COOKIE_SECURE || "false").toLowerCase() === "true";
const DB_PATH = path.resolve(ROOT_DIR, process.env.DB_PATH || "./data/rph.db");
const UPLOAD_DIR = path.resolve(ROOT_DIR, process.env.UPLOAD_DIR || "./uploads");

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const db = initDatabase(DB_PATH);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

const ROLE_LABELS = {
  superadmin: "Super Admin",
  admin: "Admin Operasional",
  bendahara: "Bendahara",
  humas: "Humas & Media",
  owner: "Owner"
};

function nowTimestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
    " " + pad(d.getHours()) + ":" + pad(d.getMinutes())
  );
}

function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function logActivity(actor, action) {
  db.prepare("INSERT INTO activity_logs (time, actor, action) VALUES (?, ?, ?)").run(
    nowTimestamp(),
    String(actor || "Sistem"),
    String(action || "")
  );
}

function sendJson(res, statusCode, payload, extraHeaders) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  }, extraHeaders || {}));
  res.end(body);
}

function readJsonBody(req, maxBytes) {
  const limit = maxBytes || 8 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > limit) {
        reject(new Error("PAYLOAD_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (total === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function getSessionFromReq(req) {
  const cookies = parseCookies(req);
  return verifySession(cookies[COOKIE_NAME], SESSION_SECRET);
}

function mapStockRow(row) {
  return {
    id: row.id,
    arrivalDate: row.arrival_date,
    eartag: row.eartag,
    feedlot: row.feedlot,
    jenis: row.jenis,
    liveWeight: Number(row.live_weight || 0),
    status: row.status,
    note: row.note
  };
}

function mapKarkasRow(row) {
  return {
    id: row.id,
    date: row.date,
    eartag: row.eartag,
    bandar: row.bandar,
    service: row.service,
    jenis: row.jenis,
    liveWeight: Number(row.live_weight || 0),
    dk: Number(row.dk || 0),
    dkiri: Number(row.dkiri || 0),
    bk: Number(row.bk || 0),
    bkiri: Number(row.bkiri || 0),
    hargaSapi: Number(row.harga_sapi || 0),
    biayaPotong: Number(row.biaya_potong || 0),
    paidAmount: Number(row.paid_amount || 0),
    payStatus: row.pay_status,
    note: row.note
  };
}

function mapArticleRow(row) {
  return {
    id: row.id,
    cat: row.cat,
    catLabel: row.cat_label,
    date: row.date,
    status: row.status,
    image: row.image,
    title: row.title,
    excerpt: row.excerpt,
    body: row.body
  };
}

function mapUserRow(row) {
  const badgeMap = {
    superadmin: "bg-[#4A1111]/15 text-[#4A1111]",
    admin: "bg-[#7F2020]/15 text-[#7F2020]",
    bendahara: "bg-[#3A4D34]/15 text-[#3A4D34]",
    humas: "bg-[#8A5A19]/15 text-[#714912]",
    owner: "bg-[#161210]/12 text-[#161210]"
  };
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    roleLabel: row.role_label,
    fullName: row.full_name,
    title: row.title,
    email: row.email,
    description: row.description,
    badgeClass: badgeMap[row.role] || "bg-[#161210]/12 text-[#161210]"
  };
}

function serveStaticFile(req, res, pathname) {
  let relPath = pathname === "/" ? "/index.html" : pathname;
  try {
    relPath = decodeURIComponent(relPath);
  } catch {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }

  const blockedPrefixes = ["/server", "/data", "/backups", "/.env", "/.git", "/package.json", "/blueprint_website_rph.txt", "/akun-login.txt", "/deploy-stb.md"];
  for (const prefix of blockedPrefixes) {
    if (relPath.toLowerCase().startsWith(prefix)) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
  }

  const absPath = path.resolve(ROOT_DIR, "." + relPath);
  if (!absPath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.stat(absPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("404 Not Found");
      return;
    }
    const ext = path.extname(absPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const noCache = ext === ".html" || ext === ".js" || ext === ".css";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stats.size,
      "Cache-Control": noCache ? "no-cache" : "public, max-age=3600"
    });
    fs.createReadStream(absPath).pipe(res);
  });
}

async function handleApi(req, res, urlObj) {
  const method = req.method.toUpperCase();
  const pathname = urlObj.pathname;

  if (method === "GET" && pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, time: nowTimestamp(), db: path.basename(DB_PATH) });
  }

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================
  if (method === "POST" && pathname === "/api/auth/login") {
    const body = await readJsonBody(req, 64 * 1024);
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!username || !password) return sendJson(res, 400, { error: "Username dan kata sandi wajib diisi." });

    const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return sendJson(res, 401, { error: "Username atau kata sandi tidak sesuai." });
    }
    const sessionPayload = {
      id: user.id,
      username: user.username,
      role: user.role,
      roleLabel: user.role_label,
      fullName: user.full_name,
      title: user.title,
      email: user.email,
      loginAt: nowTimestamp(),
      exp: Date.now() + SESSION_MAX_AGE_SEC * 1000
    };
    const token = signSession(sessionPayload, SESSION_SECRET);
    logActivity(user.full_name + " (" + user.role_label + ")", "Masuk ke portal internal RPH");
    return sendJson(res, 200, { user: sessionPayload }, {
      "Set-Cookie": buildSetCookieHeader(token, COOKIE_SECURE)
    });
  }

  if (method === "POST" && pathname === "/api/auth/logout") {
    const session = getSessionFromReq(req);
    if (session) logActivity(session.fullName + " (" + session.roleLabel + ")", "Keluar dari portal internal RPH");
    return sendJson(res, 200, { ok: true }, { "Set-Cookie": buildClearCookieHeader(COOKIE_SECURE) });
  }

  if (method === "GET" && pathname === "/api/auth/me") {
    const session = getSessionFromReq(req);
    if (!session) return sendJson(res, 401, { error: "Belum login." });
    return sendJson(res, 200, { user: session, permissions: ROLE_PERMISSIONS[session.role] });
  }

  // =========================================================================
  // PUBLIC ROUTES
  // =========================================================================
  if (method === "GET" && pathname === "/api/public/articles") {
    const rows = db.prepare("SELECT * FROM articles WHERE status = 'published' ORDER BY id DESC").all();
    return sendJson(res, 200, { articles: rows.map(mapArticleRow) });
  }

  if (method === "POST" && pathname === "/api/public/orders") {
    const body = await readJsonBody(req, 64 * 1024);
    const nama = String(body.nama || "").trim();
    const kontak = String(body.kontak || "").trim();
    const alamat = String(body.alamat || "").trim();
    const kebutuhan = String(body.kebutuhan || "").trim();
    const ket = String(body.ket || "Ambil Sendiri").trim();
    if (!nama || !kontak || !alamat || !kebutuhan) {
      return sendJson(res, 400, { error: "Mohon lengkapi nama, kontak, alamat, dan kebutuhan." });
    }
    const ref = "HTF-FR-" + String(Date.now()).slice(-5);
    const date = todayISO();
    const result = db.prepare(
      "INSERT INTO fresh_orders (ref, nama, alamat, kebutuhan, kontak, ket, status, source, date) VALUES (?, ?, ?, ?, ?, ?, 'Baru', 'Website', ?)"
    ).run(ref, nama, alamat, kebutuhan, kontak, ket, date);
    logActivity("Website Publik", "Pesanan baru masuk: " + nama + " (" + ref + ")");
    return sendJson(res, 201, { id: Number(result.lastInsertRowid), ref, date });
  }

  if (method === "POST" && pathname === "/api/public/partnerships") {
    const body = await readJsonBody(req, 64 * 1024);
    const nama = String(body.nama || "").trim();
    const kontak = String(body.kontak || "").trim();
    const alamat = String(body.alamat || "").trim();
    const jenis = String(body.jenis || "Bandar Pasar Tradisional").trim();
    const pesan = String(body.pesan || "-").trim() || "-";
    if (!nama || !kontak || !alamat) {
      return sendJson(res, 400, { error: "Mohon lengkapi nama calon mitra, kontak, dan alamat." });
    }
    const ref = "HTF-MT-" + String(Date.now()).slice(-5);
    const date = todayISO();
    const result = db.prepare(
      "INSERT INTO partnership_inquiries (ref, nama, kontak, alamat, jenis, pesan, status, date) VALUES (?, ?, ?, ?, ?, ?, 'Baru', ?)"
    ).run(ref, nama, kontak, alamat, jenis, pesan, date);
    logActivity("Website Publik", "Pengajuan kemitraan masuk: " + nama + " (" + ref + ")");
    return sendJson(res, 201, { id: Number(result.lastInsertRowid), ref, date });
  }

  // =========================================================================
  // PROTECTED DASHBOARD ROUTES
  // =========================================================================
  const session = getSessionFromReq(req);
  if (!session) return sendJson(res, 401, { error: "Sesi berakhir atau belum login." });

  const perms = ROLE_PERMISSIONS[session.role];
  const actor = session.fullName + " (" + session.roleLabel + ")";

  // Bootstrap all dashboard data
  if (method === "GET" && pathname === "/api/dashboard/bootstrap") {
    const stockList = db.prepare("SELECT * FROM cattle_stock ORDER BY CASE status WHEN 'Tersedia' THEN 0 ELSE 1 END, arrival_date DESC, id DESC").all().map(mapStockRow);
    const mitraList = db.prepare("SELECT id, nama, kategori, jam, alamat, wa, note FROM bandar_partners ORDER BY id DESC").all();
    const karkasRows = db.prepare("SELECT * FROM carcass_records ORDER BY date DESC, id DESC").all().map((r) => {
      const mapped = mapKarkasRow(r);
      if (!perms.canSeeFinancial) {
        mapped.hargaSapi = 0;
        mapped.biayaPotong = 0;
        mapped.paidAmount = 0;
        mapped.payStatus = "-";
      }
      return mapped;
    });
    const freshOrders = db.prepare("SELECT id, ref, nama, alamat, kebutuhan, kontak, ket, status, source, date FROM fresh_orders ORDER BY id DESC").all();
    const partnerships = db.prepare("SELECT id, ref, nama, kontak, alamat, jenis, pesan, status, converted_partner_id AS convertedPartnerId, date FROM partnership_inquiries ORDER BY id DESC").all();
    const articles = db.prepare("SELECT * FROM articles ORDER BY id DESC").all().map(mapArticleRow);
    const activityLog = db.prepare("SELECT id, time, actor, action FROM activity_logs ORDER BY id DESC LIMIT 50").all();
    const users = perms.canViewUsers
      ? db.prepare("SELECT id, username, role, role_label, full_name, title, email, description FROM users ORDER BY id ASC").all().map(mapUserRow)
      : [];

    return sendJson(res, 200, {
      user: session,
      permissions: perms,
      state: { stockList, mitraList, karkasData: karkasRows, freshOrders, partnerships, articles, activityLog },
      users
    });
  }

  // Upload photo for CMS
  if (method === "POST" && pathname === "/api/upload") {
    if (!perms.canWriteCms) return sendJson(res, 403, { error: "Peran Anda tidak memiliki izin upload foto." });
    const body = await readJsonBody(req, 7 * 1024 * 1024);
    const dataUrl = String(body.dataUrl || "");
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/.exec(dataUrl);
    if (!match) return sendJson(res, 400, { error: "Format gambar harus PNG, JPG, atau WebP." });
    const ext = match[1] === "jpeg" ? "jpg" : match[1];
    const buf = Buffer.from(match[2], "base64");
    if (buf.length > 5 * 1024 * 1024) return sendJson(res, 400, { error: "Ukuran gambar maksimal 5 MB." });
    const filename = "cms-" + Date.now() + "-" + crypto.randomBytes(4).toString("hex") + "." + ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, filename), buf);
    return sendJson(res, 201, { url: "uploads/" + filename });
  }

  // =========================================================================
  // 1. STOK SAPI BX CRUD
  // =========================================================================
  if (method === "POST" && pathname === "/api/stock") {
    if (!perms.canWriteStock) return sendJson(res, 403, { error: "Akses ditolak." });
    const b = await readJsonBody(req, 32 * 1024);
    const arrivalDate = String(b.arrivalDate || todayISO()).trim();
    const eartag = String(b.eartag || "").trim();
    const feedlot = String(b.feedlot || "Feedlot Mitra").trim();
    const jenis = String(b.jenis || "Steer").trim();
    const liveWeight = Number(b.liveWeight || 0);
    const status = b.status === "Sudah Dipotong" ? "Sudah Dipotong" : "Tersedia";
    const note = String(b.note || "-").trim() || "-";
    if (!eartag) return sendJson(res, 400, { error: "Nomor eartag sapi BX wajib diisi." });
    try {
      const resIns = db.prepare(
        "INSERT INTO cattle_stock (arrival_date, eartag, feedlot, jenis, live_weight, status, note) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(arrivalDate, eartag, feedlot, jenis, liveWeight, status, note);
      logActivity(actor, "Menambahkan stok sapi BX: " + eartag + " (" + jenis + ", " + liveWeight + " kg)");
      return sendJson(res, 201, { id: Number(resIns.lastInsertRowid) });
    } catch (err) {
      if (String(err.message || "").includes("UNIQUE")) {
        return sendJson(res, 409, { error: "Nomor eartag " + eartag + " sudah terdaftar di stok." });
      }
      throw err;
    }
  }

  const stockIdMatch = /^\/api\/stock\/(\d+)$/.exec(pathname);
  if (stockIdMatch) {
    const id = Number(stockIdMatch[1]);
    if (method === "PUT") {
      if (!perms.canWriteStock) return sendJson(res, 403, { error: "Akses ditolak." });
      const b = await readJsonBody(req, 32 * 1024);
      const eartag = String(b.eartag || "").trim();
      if (!eartag) return sendJson(res, 400, { error: "Nomor eartag wajib diisi." });
      const status = b.status === "Sudah Dipotong" ? "Sudah Dipotong" : "Tersedia";
      try {
        db.prepare(
          "UPDATE cattle_stock SET arrival_date=?, eartag=?, feedlot=?, jenis=?, live_weight=?, status=?, note=? WHERE id=?"
        ).run(
          String(b.arrivalDate || todayISO()), eartag, String(b.feedlot || "Feedlot Mitra").trim(),
          String(b.jenis || "Steer").trim(), Number(b.liveWeight || 0), status, String(b.note || "-").trim() || "-", id
        );
        logActivity(actor, "Memperbarui stok sapi BX: " + eartag);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        if (String(err.message || "").includes("UNIQUE")) {
          return sendJson(res, 409, { error: "Nomor eartag sudah digunakan sapi lain." });
        }
        throw err;
      }
    }
    if (method === "DELETE") {
      if (!perms.canWriteStock) return sendJson(res, 403, { error: "Akses ditolak." });
      const existing = db.prepare("SELECT eartag FROM cattle_stock WHERE id = ?").get(id);
      if (!existing) return sendJson(res, 404, { error: "Stok tidak ditemukan." });
      db.prepare("DELETE FROM cattle_stock WHERE id = ?").run(id);
      logActivity(actor, "Menghapus stok sapi BX: " + existing.eartag);
      return sendJson(res, 200, { ok: true });
    }
  }

  // =========================================================================
  // 2. DATA PEMOTONGAN CRUD (Operasional — auto-sync dengan cattle_stock)
  // =========================================================================
  if (method === "POST" && pathname === "/api/karkas") {
    if (!perms.canWriteKarkas) return sendJson(res, 403, { error: "Akses ditolak." });
    const b = await readJsonBody(req, 64 * 1024);
    const dk = Number(b.dk || 0), dkiri = Number(b.dkiri || 0), bk = Number(b.bk || 0), bkiri = Number(b.bkiri || 0);
    if (!b.date || !b.eartag || !b.bandar || dk + dkiri + bk + bkiri <= 0) {
      return sendJson(res, 400, { error: "Data tanggal, eartag, mitra, dan timbangan 4 paha wajib diisi." });
    }
    const eartag = String(b.eartag).trim();
    const service = String(b.service || "Sapi BX");
    const result = db.prepare(`
      INSERT INTO carcass_records
      (date, eartag, bandar, service, jenis, live_weight, dk, dkiri, bk, bkiri, harga_sapi, biaya_potong, paid_amount, pay_status, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 350000, 0, 'Belum Dibayar', ?)
    `).run(
      String(b.date), eartag, String(b.bandar).trim(),
      service, String(b.jenis || "Steer"),
      Number(b.liveWeight || 0), dk, dkiri, bk, bkiri,
      String(b.note || "-").trim() || "-"
    );

    // Auto-sync: tandai stok sapi BX menjadi 'Sudah Dipotong' jika eartag cocok
    if (service === "Sapi BX") {
      db.prepare("UPDATE cattle_stock SET status = 'Sudah Dipotong' WHERE LOWER(eartag) = LOWER(?)").run(eartag);
    }

    logActivity(actor, "Mencatat pemotongan baru " + eartag + " — " + String(b.bandar).trim());
    const row = db.prepare("SELECT * FROM carcass_records WHERE id = ?").get(result.lastInsertRowid);
    return sendJson(res, 201, { item: mapKarkasRow(row) });
  }

  const karkasIdMatch = /^\/api\/karkas\/(\d+)$/.exec(pathname);
  if (karkasIdMatch) {
    const id = Number(karkasIdMatch[1]);
    if (method === "PUT") {
      if (!perms.canWriteKarkas) return sendJson(res, 403, { error: "Akses ditolak." });
      const b = await readJsonBody(req, 64 * 1024);
      const eartag = String(b.eartag).trim();
      db.prepare(`
        UPDATE carcass_records
        SET date=?, eartag=?, bandar=?, service=?, jenis=?, live_weight=?, dk=?, dkiri=?, bk=?, bkiri=?, note=?
        WHERE id=?
      `).run(
        String(b.date), eartag, String(b.bandar).trim(),
        String(b.service || "Sapi BX"), String(b.jenis || "Steer"),
        Number(b.liveWeight || 0), Number(b.dk || 0), Number(b.dkiri || 0), Number(b.bk || 0), Number(b.bkiri || 0),
        String(b.note || "-").trim() || "-", id
      );
      if (String(b.service) === "Sapi BX") {
        db.prepare("UPDATE cattle_stock SET status = 'Sudah Dipotong' WHERE LOWER(eartag) = LOWER(?)").run(eartag);
      }
      logActivity(actor, "Memperbarui data pemotongan " + eartag);
      return sendJson(res, 200, { ok: true });
    }
    if (method === "DELETE") {
      if (!perms.canWriteKarkas) return sendJson(res, 403, { error: "Akses ditolak." });
      const existing = db.prepare("SELECT eartag, service FROM carcass_records WHERE id = ?").get(id);
      if (!existing) return sendJson(res, 404, { error: "Data tidak ditemukan." });
      db.prepare("DELETE FROM carcass_records WHERE id = ?").run(id);
      if (existing.service === "Sapi BX") {
        db.prepare("UPDATE cattle_stock SET status = 'Tersedia' WHERE LOWER(eartag) = LOWER(?)").run(existing.eartag);
      }
      logActivity(actor, "Menghapus data pemotongan " + existing.eartag);
      return sendJson(res, 200, { ok: true });
    }
  }

  // =========================================================================
  // 3. KEUANGAN & TAGIHAN (Khusus Bendahara & Super Admin)
  // =========================================================================
  const karkasBillingMatch = /^\/api\/karkas\/(\d+)\/billing$/.exec(pathname);
  if (method === "PUT" && karkasBillingMatch) {
    if (!perms.canEditBilling) return sendJson(res, 403, { error: "Hanya Bendahara atau Super Admin yang dapat mengatur harga & pembayaran." });
    const id = Number(karkasBillingMatch[1]);
    const b = await readJsonBody(req, 32 * 1024);
    const existing = db.prepare("SELECT eartag FROM carcass_records WHERE id = ?").get(id);
    if (!existing) return sendJson(res, 404, { error: "Data pemotongan tidak ditemukan." });

    const hargaSapi = Math.max(0, Math.round(Number(b.hargaSapi || 0)));
    const biayaPotong = Math.max(0, Math.round(Number(b.biayaPotong || 0)));
    const total = hargaSapi + biayaPotong;
    let payStatus = String(b.payStatus || "Belum Dibayar");
    if (!["Belum Dibayar", "DP / Sebagian", "Lunas"].includes(payStatus)) payStatus = "Belum Dibayar";
    let paidAmount = Math.max(0, Math.round(Number(b.paidAmount || 0)));
    if (payStatus === "Lunas") paidAmount = total;
    if (payStatus === "Belum Dibayar") paidAmount = 0;

    db.prepare(
      "UPDATE carcass_records SET harga_sapi=?, biaya_potong=?, paid_amount=?, pay_status=?, note=? WHERE id=?"
    ).run(hargaSapi, biayaPotong, paidAmount, payStatus, String(b.note || "-").trim() || "-", id);
    logActivity(actor, "Memperbarui tagihan " + existing.eartag + " (Total Rp " + total.toLocaleString("id-ID") + ", " + payStatus + ")");
    return sendJson(res, 200, { ok: true });
  }

  const karkasPayMatch = /^\/api\/karkas\/(\d+)\/payment$/.exec(pathname);
  if (method === "PATCH" && karkasPayMatch) {
    if (!perms.canEditBilling) return sendJson(res, 403, { error: "Akses ditolak." });
    const id = Number(karkasPayMatch[1]);
    const b = await readJsonBody(req, 16 * 1024);
    const payStatus = String(b.payStatus || "");
    if (!["Belum Dibayar", "DP / Sebagian", "Lunas"].includes(payStatus)) {
      return sendJson(res, 400, { error: "Status pembayaran tidak valid." });
    }
    const existing = db.prepare("SELECT eartag, harga_sapi, biaya_potong, paid_amount FROM carcass_records WHERE id = ?").get(id);
    if (!existing) return sendJson(res, 404, { error: "Data tidak ditemukan." });
    const total = Number(existing.harga_sapi || 0) + Number(existing.biaya_potong || 0);
    const nextPaid = payStatus === "Lunas" ? total : (payStatus === "Belum Dibayar" ? 0 : Number(existing.paid_amount || 0));
    db.prepare("UPDATE carcass_records SET pay_status = ?, paid_amount = ? WHERE id = ?").run(payStatus, nextPaid, id);
    logActivity(actor, "Mengubah status bayar " + existing.eartag + " → " + payStatus);
    return sendJson(res, 200, { ok: true });
  }

  // =========================================================================
  // 4. MITRA BANDAR & KEMITRAAN CRUD (Tambah, Edit, Hapus, + Promosi dari Pengajuan)
  // =========================================================================
  if (method === "POST" && pathname === "/api/mitra") {
    if (!perms.canWriteMitra) return sendJson(res, 403, { error: "Akses ditolak." });
    const b = await readJsonBody(req, 32 * 1024);
    const nama = String(b.nama || "").trim();
    const kategori = String(b.kategori || "Bandar Daging Pasar Tradisional").trim();
    const jam = String(b.jam || "-").trim() || "-";
    const alamat = String(b.alamat || "").trim();
    const wa = String(b.wa || "").trim();
    const note = String(b.note || "-").trim() || "-";
    const fromInquiryId = Number(b.fromInquiryId || 0);
    if (!nama || !alamat) return sendJson(res, 400, { error: "Nama mitra dan alamat wajib diisi." });
    const resIns = db.prepare("INSERT INTO bandar_partners (nama, kategori, jam, alamat, wa, note) VALUES (?, ?, ?, ?, ?, ?)").run(nama, kategori, jam, alamat, wa, note);
    const newPartnerId = Number(resIns.lastInsertRowid);
    if (fromInquiryId > 0) {
      db.prepare("UPDATE partnership_inquiries SET status = 'Menjadi Mitra', converted_partner_id = ? WHERE id = ?").run(newPartnerId, fromInquiryId);
    }
    logActivity(actor, "Menambahkan mitra baru (" + kategori + "): " + nama);
    return sendJson(res, 201, { item: { id: newPartnerId, nama, kategori, jam, alamat, wa, note } });
  }

  const mitraIdMatch = /^\/api\/mitra\/(\d+)$/.exec(pathname);
  if (mitraIdMatch) {
    const id = Number(mitraIdMatch[1]);
    if (method === "PUT") {
      if (!perms.canWriteMitra) return sendJson(res, 403, { error: "Akses ditolak." });
      const b = await readJsonBody(req, 32 * 1024);
      const nama = String(b.nama || "").trim();
      const kategori = String(b.kategori || "Bandar Daging Pasar Tradisional").trim();
      const jam = String(b.jam || "-").trim() || "-";
      const alamat = String(b.alamat || "").trim();
      const wa = String(b.wa || "").trim();
      const note = String(b.note || "-").trim() || "-";
      if (!nama || !alamat) return sendJson(res, 400, { error: "Nama mitra dan alamat wajib diisi." });
      db.prepare("UPDATE bandar_partners SET nama=?, kategori=?, jam=?, alamat=?, wa=?, note=? WHERE id=?").run(nama, kategori, jam, alamat, wa, note, id);
      logActivity(actor, "Memperbarui data mitra (" + kategori + "): " + nama);
      return sendJson(res, 200, { ok: true });
    }
    if (method === "DELETE") {
      if (!perms.canWriteMitra) return sendJson(res, 403, { error: "Akses ditolak." });
      const existing = db.prepare("SELECT nama FROM bandar_partners WHERE id = ?").get(id);
      if (!existing) return sendJson(res, 404, { error: "Mitra tidak ditemukan." });
      db.prepare("DELETE FROM bandar_partners WHERE id = ?").run(id);
      logActivity(actor, "Menghapus data mitra: " + existing.nama);
      return sendJson(res, 200, { ok: true });
    }
  }

  // =========================================================================
  // 5. PESANAN & KEMITRAAN CRUD (Tambah, Edit, Status, Hapus)
  // =========================================================================
  if (method === "POST" && pathname === "/api/orders") {
    if (!perms.canWriteOrders) return sendJson(res, 403, { error: "Akses ditolak." });
    const b = await readJsonBody(req, 32 * 1024);
    const nama = String(b.nama || "").trim();
    const kontak = String(b.kontak || "").trim();
    const alamat = String(b.alamat || "").trim();
    const kebutuhan = String(b.kebutuhan || "").trim();
    const ket = String(b.ket || "Ambil Sendiri");
    const status = String(b.status || "Baru");
    if (!nama || !kontak || !alamat || !kebutuhan) return sendJson(res, 400, { error: "Field pesanan wajib diisi." });
    const ref = "HTF-MN-" + String(Date.now()).slice(-5);
    const date = todayISO();
    const resIns = db.prepare(
      "INSERT INTO fresh_orders (ref, nama, alamat, kebutuhan, kontak, ket, status, source, date) VALUES (?, ?, ?, ?, ?, ?, ?, 'Manual', ?)"
    ).run(ref, nama, alamat, kebutuhan, kontak, ket, status, date);
    logActivity(actor, "Menambahkan pesanan manual: " + nama + " (" + ref + ")");
    return sendJson(res, 201, { id: Number(resIns.lastInsertRowid), ref });
  }

  const orderIdMatch = /^\/api\/orders\/(\d+)$/.exec(pathname);
  if (orderIdMatch) {
    const id = Number(orderIdMatch[1]);
    if (method === "PUT") {
      if (!perms.canWriteOrders) return sendJson(res, 403, { error: "Akses ditolak." });
      const b = await readJsonBody(req, 32 * 1024);
      db.prepare("UPDATE fresh_orders SET nama=?, alamat=?, kebutuhan=?, kontak=?, ket=?, status=? WHERE id=?").run(
        String(b.nama || "").trim(), String(b.alamat || "").trim(), String(b.kebutuhan || "").trim(),
        String(b.kontak || "").trim(), String(b.ket || "Ambil Sendiri"), String(b.status || "Baru"), id
      );
      logActivity(actor, "Memperbarui pesanan: " + String(b.nama || "").trim());
      return sendJson(res, 200, { ok: true });
    }
    if (method === "DELETE") {
      if (!perms.canWriteOrders) return sendJson(res, 403, { error: "Akses ditolak." });
      const existing = db.prepare("SELECT nama FROM fresh_orders WHERE id = ?").get(id);
      if (!existing) return sendJson(res, 404, { error: "Pesanan tidak ditemukan." });
      db.prepare("DELETE FROM fresh_orders WHERE id = ?").run(id);
      logActivity(actor, "Menghapus pesanan: " + existing.nama);
      return sendJson(res, 200, { ok: true });
    }
  }

  const orderStatusMatch = /^\/api\/orders\/(\d+)\/status$/.exec(pathname);
  if (method === "PATCH" && orderStatusMatch) {
    if (!perms.canWriteOrders) return sendJson(res, 403, { error: "Akses ditolak." });
    const id = Number(orderStatusMatch[1]);
    const b = await readJsonBody(req, 16 * 1024);
    const existing = db.prepare("SELECT nama FROM fresh_orders WHERE id = ?").get(id);
    if (!existing) return sendJson(res, 404, { error: "Pesanan tidak ditemukan." });
    db.prepare("UPDATE fresh_orders SET status = ? WHERE id = ?").run(String(b.status || "Baru"), id);
    logActivity(actor, "Status pesanan " + existing.nama + " → " + String(b.status || "Baru"));
    return sendJson(res, 200, { ok: true });
  }

  const partnerIdMatch = /^\/api\/partnerships\/(\d+)$/.exec(pathname);
  if (partnerIdMatch) {
    const id = Number(partnerIdMatch[1]);
    if (method === "DELETE") {
      if (!perms.canWriteOrders) return sendJson(res, 403, { error: "Akses ditolak." });
      const existing = db.prepare("SELECT nama FROM partnership_inquiries WHERE id = ?").get(id);
      if (!existing) return sendJson(res, 404, { error: "Pengajuan kemitraan tidak ditemukan." });
      db.prepare("DELETE FROM partnership_inquiries WHERE id = ?").run(id);
      logActivity(actor, "Menghapus pengajuan kemitraan: " + existing.nama);
      return sendJson(res, 200, { ok: true });
    }
  }

  const partnerStatusMatch = /^\/api\/partnerships\/(\d+)\/status$/.exec(pathname);
  if (method === "PATCH" && partnerStatusMatch) {
    if (!perms.canWriteOrders) return sendJson(res, 403, { error: "Akses ditolak." });
    const id = Number(partnerStatusMatch[1]);
    const b = await readJsonBody(req, 16 * 1024);
    const existing = db.prepare("SELECT nama FROM partnership_inquiries WHERE id = ?").get(id);
    if (!existing) return sendJson(res, 404, { error: "Pengajuan kemitraan tidak ditemukan." });
    db.prepare("UPDATE partnership_inquiries SET status = ? WHERE id = ?").run(String(b.status || "Baru"), id);
    logActivity(actor, "Status kemitraan " + existing.nama + " → " + String(b.status || "Baru"));
    return sendJson(res, 200, { ok: true });
  }

  // =========================================================================
  // 6. ARTIKEL & BERITA CMS CRUD
  // =========================================================================
  if (method === "POST" && pathname === "/api/articles") {
    if (!perms.canWriteCms) return sendJson(res, 403, { error: "Akses ditolak." });
    const b = await readJsonBody(req, 256 * 1024);
    const title = String(b.title || "").trim();
    const cat = String(b.cat || "edukasi");
    const catLabel = cat === "kunjungan" ? "Berita, kunjungan & dokumentasi" : "Ilmu perdagingan & persapian";
    const status = b.status === "takedown" ? "takedown" : "published";
    const bodyText = String(b.body || "").trim();
    const image = String(b.image || (cat === "kunjungan" ? "assets/img/brahman-pasture.jpg" : "assets/img/beef-cuts.jpg"));
    if (!title || !bodyText) return sendJson(res, 400, { error: "Judul dan isi artikel wajib diisi." });
    const excerpt = bodyText.slice(0, 125) + (bodyText.length > 125 ? "..." : "");
    const dateStr = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
    const resIns = db.prepare(
      "INSERT INTO articles (cat, cat_label, date, status, image, title, excerpt, body) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(cat, catLabel, dateStr, status, image, title, excerpt, bodyText);
    logActivity(actor, "Menerbitkan artikel baru: " + title);
    return sendJson(res, 201, { id: Number(resIns.lastInsertRowid) });
  }

  const artIdMatch = /^\/api\/articles\/(\d+)$/.exec(pathname);
  if (artIdMatch) {
    const id = Number(artIdMatch[1]);
    if (method === "PUT") {
      if (!perms.canWriteCms) return sendJson(res, 403, { error: "Akses ditolak." });
      const b = await readJsonBody(req, 256 * 1024);
      const title = String(b.title || "").trim();
      const cat = String(b.cat || "edukasi");
      const catLabel = cat === "kunjungan" ? "Berita, kunjungan & dokumentasi" : "Ilmu perdagingan & persapian";
      const status = b.status === "takedown" ? "takedown" : "published";
      const bodyText = String(b.body || "").trim();
      const image = String(b.image || "assets/img/beef-cuts.jpg");
      const excerpt = bodyText.slice(0, 125) + (bodyText.length > 125 ? "..." : "");
      db.prepare("UPDATE articles SET cat=?, cat_label=?, status=?, image=?, title=?, excerpt=?, body=? WHERE id=?").run(
        cat, catLabel, status, image, title, excerpt, bodyText, id
      );
      logActivity(actor, "Memperbarui artikel: " + title);
      return sendJson(res, 200, { ok: true });
    }
    if (method === "DELETE") {
      if (!perms.canWriteCms) return sendJson(res, 403, { error: "Akses ditolak." });
      const existing = db.prepare("SELECT title FROM articles WHERE id = ?").get(id);
      if (!existing) return sendJson(res, 404, { error: "Artikel tidak ditemukan." });
      db.prepare("DELETE FROM articles WHERE id = ?").run(id);
      logActivity(actor, "Menghapus artikel: " + existing.title);
      return sendJson(res, 200, { ok: true });
    }
  }

  const artStatusMatch = /^\/api\/articles\/(\d+)\/status$/.exec(pathname);
  if (method === "PATCH" && artStatusMatch) {
    if (!perms.canWriteCms) return sendJson(res, 403, { error: "Akses ditolak." });
    const id = Number(artStatusMatch[1]);
    const b = await readJsonBody(req, 16 * 1024);
    const status = b.status === "takedown" ? "takedown" : "published";
    const existing = db.prepare("SELECT title FROM articles WHERE id = ?").get(id);
    if (!existing) return sendJson(res, 404, { error: "Artikel tidak ditemukan." });
    db.prepare("UPDATE articles SET status = ? WHERE id = ?").run(status, id);
    logActivity(actor, (status === "published" ? "Menayangkan" : "Takedown") + " artikel: " + existing.title);
    return sendJson(res, 200, { ok: true });
  }

  // =========================================================================
  // 7. PENGGUNA / AKUN LOGIN CRUD (Khusus Super Admin)
  // =========================================================================
  if (method === "POST" && pathname === "/api/users") {
    if (!perms.canManageUsers) return sendJson(res, 403, { error: "Hanya Super Admin yang dapat mengelola akun pengguna." });
    const b = await readJsonBody(req, 32 * 1024);
    const username = String(b.username || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
    const password = String(b.password || "");
    const role = String(b.role || "");
    const fullName = String(b.fullName || "").trim();
    const title = String(b.title || "").trim();
    const email = String(b.email || "").trim() || "-";
    const description = String(b.description || "").trim();

    if (!username || password.length < 6 || !ROLE_LABELS[role] || !fullName) {
      return sendJson(res, 400, { error: "Username, nama lengkap, peran valid, dan kata sandi (min 6 karakter) wajib diisi." });
    }
    try {
      const resIns = db.prepare(
        "INSERT INTO users (username, password_hash, role, role_label, full_name, title, email, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(username, hashPassword(password), role, ROLE_LABELS[role], fullName, title || ROLE_LABELS[role], email, description);
      logActivity(actor, "Membuat akun staf baru: " + username + " (" + ROLE_LABELS[role] + ")");
      return sendJson(res, 201, { id: Number(resIns.lastInsertRowid) });
    } catch (err) {
      if (String(err.message || "").includes("UNIQUE")) {
        return sendJson(res, 409, { error: "Username '" + username + "' sudah digunakan." });
      }
      throw err;
    }
  }

  const userIdMatch = /^\/api\/users\/(\d+)$/.exec(pathname);
  if (userIdMatch) {
    const id = Number(userIdMatch[1]);
    if (method === "PUT") {
      if (!perms.canManageUsers) return sendJson(res, 403, { error: "Khusus Super Admin." });
      const b = await readJsonBody(req, 32 * 1024);
      const role = String(b.role || "");
      const fullName = String(b.fullName || "").trim();
      const title = String(b.title || "").trim();
      const email = String(b.email || "").trim() || "-";
      const description = String(b.description || "").trim();
      const password = String(b.password || "");
      if (!ROLE_LABELS[role] || !fullName) {
        return sendJson(res, 400, { error: "Nama lengkap dan peran wajib diisi." });
      }
      if (password && password.length < 6) {
        return sendJson(res, 400, { error: "Kata sandi baru minimal 6 karakter." });
      }
      if (password) {
        db.prepare(
          "UPDATE users SET role=?, role_label=?, full_name=?, title=?, email=?, description=?, password_hash=? WHERE id=?"
        ).run(role, ROLE_LABELS[role], fullName, title || ROLE_LABELS[role], email, description, hashPassword(password), id);
      } else {
        db.prepare(
          "UPDATE users SET role=?, role_label=?, full_name=?, title=?, email=?, description=? WHERE id=?"
        ).run(role, ROLE_LABELS[role], fullName, title || ROLE_LABELS[role], email, description, id);
      }
      logActivity(actor, "Memperbarui profil akun: " + fullName + " (" + ROLE_LABELS[role] + ")");
      return sendJson(res, 200, { ok: true });
    }
    if (method === "DELETE") {
      if (!perms.canManageUsers) return sendJson(res, 403, { error: "Khusus Super Admin." });
      if (id === session.id) return sendJson(res, 400, { error: "Tidak dapat menghapus akun yang sedang Anda gunakan login." });
      const target = db.prepare("SELECT username FROM users WHERE id = ?").get(id);
      if (!target) return sendJson(res, 404, { error: "Akun tidak ditemukan." });
      db.prepare("DELETE FROM users WHERE id = ?").run(id);
      logActivity(actor, "Menghapus akun pengguna: " + target.username);
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 404, { error: "Endpoint API tidak ditemukan." });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, "http://" + (req.headers.host || "localhost"));
  try {
    if (urlObj.pathname.startsWith("/api/")) {
      await handleApi(req, res, urlObj);
    } else {
      serveStaticFile(req, res, urlObj.pathname);
    }
  } catch (err) {
    if (err && err.message === "PAYLOAD_TOO_LARGE") {
      return sendJson(res, 413, { error: "Ukuran data terlalu besar." });
    }
    if (err && err.message === "INVALID_JSON") {
      return sendJson(res, 400, { error: "Format JSON tidak valid." });
    }
    console.error("[SERVER ERROR]", err);
    sendJson(res, 500, { error: "Terjadi kesalahan pada server." });
  }
});

server.listen(PORT, HOST, () => {
  console.log("==============================================================");
  console.log("  PT Halal Thoyyiban Food — Server RPH (Node.js + SQLite)");
  console.log("  URL Lokal : http://localhost:" + PORT);
  console.log("  Database  : " + DB_PATH);
  console.log("  Uploads   : " + UPLOAD_DIR);
  console.log("==============================================================");
});
