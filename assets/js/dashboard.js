/* ==========================================================================
   PT Halal Thoyyiban Food — Sidebar Admin Dashboard Controller (5 Roles RBAC)
   Full CRUD, Stock BX Auto-Sync, Separated Billing, & SVG Infographics
   ========================================================================== */

(function () {
  "use strict";

  let session = null;
  let perms = null;
  let state = {
    stockList: [],
    mitraList: [],
    karkasData: [],
    freshOrders: [],
    partnerships: [],
    articles: [],
    activityLog: []
  };
  let staffUsers = [];

  const payCycle = ["Belum Dibayar", "DP / Sebagian", "Lunas"];
  const orderStatusCycle = ["Baru", "Diproses", "Selesai"];
  const partnerStatusCycle = ["Baru", "Dihubungi", "Menjadi Mitra"];

  let editingStockId = null;
  let editingCarcassId = null;
  let editingMitraId = null;
  let editingOrderId = null;
  let editingArticleId = null;
  let editingUserId = null;
  let uploadedArticlePhotoUrl = "";
  let lastBatchDate = HTF.todayISO();

  const SECTION_META = {
    overview: { title: "Ringkasan Operasional", sub: "Ikhtisar visual stok sapi BX, pemotongan, keuangan, dan aktivitas terbaru." },
    "stock-input": { title: "Input Stok Sapi BX", sub: "Catat sapi Brahman Cross masuk kandang RPH agar siap dipilih saat pemotongan.", group: "stock" },
    "stock-list": { title: "Daftar Stok Sapi BX", sub: "Pantau ketersediaan sapi BX di kandang dan riwayat sapi yang sudah dipotong.", group: "stock" },
    "karkas-input": { title: "Input Data Pemotongan", sub: "Pencatatan operasional eartag & timbangan karkas belah 4 (tanpa harga).", group: "karkas" },
    "karkas-list": { title: "Rekap & Daftar Pemotongan", sub: "Filter bulanan, rendemen otomatis, ekspor CSV, dan cetak PDF.", group: "karkas" },
    "keuangan-input": { title: "Input Harga & Pembayaran", sub: "Tetapkan harga jual sapi, biaya jasa potong, DP/terbayar, dan status lunas.", group: "keuangan" },
    "keuangan-rekap": { title: "Rekap Keuangan & Verifikasi", sub: "Ringkasan tagihan & piutang per mitra bandar serta verifikasi pembayaran.", group: "keuangan" },
    "mitra-input": { title: "Input Mitra Bandar Baru", sub: "Daftarkan atau sunting data mitra bandar daging dan jadwal potong malam.", group: "mitra" },
    "mitra-list": { title: "Daftar Mitra Bandar", sub: "Direktori mitra bandar terdaftar beserta jadwal dan kontak WA.", group: "mitra" },
    "orders-input": { title: "Input Pesanan Manual", sub: "Catat atau sunting pesanan daging segar & HOREKA dari WhatsApp/telepon.", group: "orders" },
    "orders-list": { title: "Daftar Pesanan & Kemitraan", sub: "Kelola pesanan daging segar dan pengajuan kemitraan bandar / B2B.", group: "orders" },
    "cms-input": { title: "Tulis Artikel & Berita", sub: "Buat atau sunting artikel edukasi perdagingan dan dokumentasi kunjungan.", group: "cms" },
    "cms-list": { title: "Daftar Artikel & Berita", sub: "Kelola publikasi tayang, takedown, dan penghapusan artikel website.", group: "cms" },
    users: { title: "Pengguna & Audit Aktivitas", sub: "Kelola akun login staf (Super Admin) dan pantau log aktivitas sistem." }
  };

  const MENU_GROUPS = {
    stock: ["stock-input", "stock-list"],
    karkas: ["karkas-input", "karkas-list"],
    keuangan: ["keuangan-input", "keuangan-rekap"],
    mitra: ["mitra-input", "mitra-list"],
    orders: ["orders-input", "orders-list"],
    cms: ["cms-input", "cms-list"]
  };

  window.toggleSidebar = function (forceOpen) {
    const sb = document.getElementById("dashboard-sidebar");
    const bd = document.getElementById("sidebar-backdrop");
    const willOpen = typeof forceOpen === "boolean" ? forceOpen : sb.classList.contains("-translate-x-full");
    sb.classList.toggle("-translate-x-full", !willOpen);
    bd.classList.toggle("hidden", !willOpen);
  };

  window.toggleMenuGroup = function (groupKey) {
    const groupEl = document.getElementById("group-" + groupKey);
    if (!groupEl) return;
    groupEl.classList.toggle("open");
  };

  window.handleLogout = async function () {
    try { await HTF.api("/api/auth/logout", { method: "POST" }); } catch {}
    window.location.href = "login.html";
  };

  window.switchSection = function (sectionId) {
    if (!perms || !perms.sections.includes(sectionId)) {
      sectionId = perms ? perms.defaultSection : "overview";
    }
    document.querySelectorAll(".dash-section").forEach(function (el) { el.classList.remove("active"); });
    const target = document.getElementById("section-" + sectionId);
    if (target) target.classList.add("active");

    document.querySelectorAll(".sidebar-link, .sidebar-sublink").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.section === sectionId);
    });

    const meta = SECTION_META[sectionId] || SECTION_META.overview;
    document.querySelectorAll(".sidebar-group").forEach(function (grp) {
      const isParent = meta.group && grp.dataset.group === meta.group;
      grp.classList.toggle("has-active", Boolean(isParent));
      if (isParent) grp.classList.add("open");
    });

    document.getElementById("topbar-title").textContent = meta.title;
    document.getElementById("topbar-subtitle").textContent = meta.sub;
    toggleSidebar(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  function applyRolePermissionsUI() {
    const initials = session.fullName.split(" ").map(function (w) { return w[0]; }).slice(0, 2).join("").toUpperCase();
    document.getElementById("user-avatar").textContent = initials;
    document.getElementById("user-fullname").textContent = session.fullName;
    document.getElementById("user-role-text").textContent = session.roleLabel;
    document.getElementById("topbar-role-pill").textContent = session.roleLabel;

    ["overview", "users"].forEach(function (sec) {
      const btn = document.getElementById("nav-" + sec);
      if (btn) btn.classList.toggle("hidden", !perms.sections.includes(sec));
    });

    Object.keys(MENU_GROUPS).forEach(function (gKey) {
      let visibleCount = 0;
      MENU_GROUPS[gKey].forEach(function (sec) {
        const el = document.getElementById("nav-" + sec);
        const allowed = perms.sections.includes(sec);
        if (el) el.classList.toggle("hidden", !allowed);
        if (allowed) visibleCount++;
      });
      const grpEl = document.getElementById("group-" + gKey);
      if (grpEl) grpEl.classList.toggle("hidden", visibleCount === 0);
    });

    const toggles = [
      [".stock-write-only", perms.canWriteStock],
      [".karkas-write-only", perms.canWriteKarkas],
      [".billing-write-only", perms.canEditBilling],
      [".mitra-write-only", perms.canWriteMitra],
      [".orders-write-only", perms.canWriteOrders],
      [".cms-write-only", perms.canWriteCms],
      [".users-write-only", perms.canManageUsers]
    ];
    toggles.forEach(function (pair) {
      document.querySelectorAll(pair[0]).forEach(function (el) {
        el.classList.toggle("hidden", !pair[1]);
      });
    });
  }

  function updateBadges() {
    const availStock = state.stockList.filter(function (s) { return s.status === "Tersedia"; }).length;
    const unpaidCount = state.karkasData.filter(function (r) { return r.payStatus !== "Lunas"; }).length;
    document.getElementById("badge-stock").textContent = availStock;
    document.getElementById("badge-karkas").textContent = state.karkasData.length;
    document.getElementById("badge-piutang").textContent = unpaidCount;
    document.getElementById("badge-mitra").textContent = state.mitraList.length;
    document.getElementById("badge-orders").textContent = state.freshOrders.length + state.partnerships.length;
    document.getElementById("badge-cms").textContent = state.articles.length;
  }

  // =========================================================================
  // 1. OVERVIEW WITH SVG INFOGRAPHICS
  // =========================================================================
  function buildDonutSvg(segments, centerValue, centerLabel) {
    const radius = 52;
    const circ = 2 * Math.PI * radius;
    const total = segments.reduce(function (acc, s) { return acc + s.value; }, 0) || 1;
    let offset = 0;

    const circles = segments.map(function (seg) {
      const len = (seg.value / total) * circ;
      const dashArray = len.toFixed(2) + " " + (circ - len).toFixed(2);
      const html = '<circle cx="70" cy="70" r="' + radius + '" fill="none" stroke="' + seg.color + '" stroke-width="18" stroke-dasharray="' + dashArray + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 70 70)" />';
      offset += len;
      return html;
    }).join("");

    const legend = segments.map(function (seg) {
      const pct = Math.round((seg.value / total) * 100);
      return (
        '<div class="flex items-center justify-between gap-4 text-xs">' +
          '<span class="flex items-center gap-2 text-[#1B1714] font-medium">' +
            '<span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:' + seg.color + '"></span>' +
            HTF.escapeHtml(seg.label) +
          "</span>" +
          '<span class="font-mono-num text-[#6C6257]">' + seg.value + " (" + pct + "%)</span>" +
        "</div>"
      );
    }).join("");

    return (
      '<div class="relative w-36 h-36 shrink-0">' +
        '<svg viewBox="0 0 140 140" class="w-full h-full">' +
          '<circle cx="70" cy="70" r="' + radius + '" fill="none" stroke="#ECE6D9" stroke-width="18" />' +
          circles +
        "</svg>" +
        '<div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">' +
          '<span class="font-mono-num text-xl font-bold text-[#1B1714]">' + HTF.escapeHtml(centerValue) + "</span>" +
          '<span class="text-[11px] text-[#6C6257]">' + HTF.escapeHtml(centerLabel) + "</span>" +
        "</div>" +
      "</div>" +
      '<div class="flex-1 w-full space-y-2.5">' + legend + "</div>"
    );
  }

  function renderOverview() {
    const kpiGrid = document.getElementById("overview-kpi-grid");
    const dateEl = document.getElementById("overview-date-label");
    if (dateEl) dateEl.textContent = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

    const availStock = state.stockList.filter(function (s) { return s.status === "Tersedia"; }).length;
    const cutStock = state.stockList.length - availStock;
    let totalKarkas = 0, totalLive = 0, totalTagihan = 0, totalPaid = 0, totalPiutang = 0;
    state.karkasData.forEach(function (r) {
      totalKarkas += r.dk + r.dkiri + r.bk + r.bkiri;
      totalLive += r.liveWeight;
      const t = r.hargaSapi + r.biayaPotong;
      const paid = r.payStatus === "Lunas" ? t : r.paidAmount;
      totalTagihan += t;
      totalPaid += paid;
      totalPiutang += Math.max(0, t - paid);
    });
    const avgRend = totalLive > 0 ? ((totalKarkas / totalLive) * 100).toFixed(1) : "0.0";
    const pubArt = state.articles.filter(function (a) { return a.status === "published"; }).length;
    const openOrders = state.freshOrders.filter(function (o) { return o.status !== "Selesai"; }).length;

    let cards = [];
    if (session.role === "humas") {
      cards = [
        { label: "Total Artikel", value: state.articles.length, sub: pubArt + " tayang di website", accent: "text-[#1B1714]" },
        { label: "Artikel Edukasi", value: state.articles.filter(function (a) { return a.cat === "edukasi"; }).length, sub: "Ilmu perdagingan & BX", accent: "text-[#3A4D34]" },
        { label: "Berita & Kunjungan", value: state.articles.filter(function (a) { return a.cat === "kunjungan"; }).length, sub: "Dokumentasi kegiatan RPH", accent: "text-[#7F2020]" },
        { label: "Draft / Takedown", value: state.articles.length - pubArt, sub: "Belum tampil di publik", accent: "text-[#6C6257]" }
      ];
    } else if (session.role === "bendahara") {
      cards = [
        { label: "Total Nilai Tagihan", value: HTF.formatRp(totalTagihan), sub: state.karkasData.length + " transaksi pemotongan", accent: "text-[#1B1714]" },
        { label: "Total Terbayar / Masuk", value: HTF.formatRp(totalPaid), sub: "Termasuk pelunasan & DP", accent: "text-[#3A4D34]" },
        { label: "Sisa Piutang", value: HTF.formatRp(totalPiutang), sub: state.karkasData.filter(function (x) { return x.payStatus !== "Lunas"; }).length + " tagihan belum lunas", accent: "text-[#7F2020]" },
        { label: "Mitra Bandar Aktif", value: state.mitraList.length + " mitra", sub: "Terdaftar di RPH", accent: "text-[#1B1714]" }
      ];
    } else if (session.role === "admin") {
      cards = [
        { label: "Stok Sapi BX Tersedia", value: availStock + " ekor", sub: "Siap potong di kandang", accent: "text-[#3A4D34]" },
        { label: "Total Pemotongan", value: state.karkasData.length + " ekor", sub: totalKarkas.toFixed(1) + " kg (rendemen " + avgRend + "%)", accent: "text-[#7F2020]" },
        { label: "Mitra Bandar Aktif", value: state.mitraList.length + " mitra", sub: "Jadwal potong malam", accent: "text-[#1B1714]" },
        { label: "Pesanan & Kemitraan", value: state.freshOrders.length + " / " + state.partnerships.length, sub: openOrders + " pesanan aktif", accent: "text-[#1B1714]" }
      ];
    } else {
      cards = [
        { label: "Stok Sapi BX Tersedia", value: availStock + " ekor", sub: cutStock + " sudah dipotong", accent: "text-[#3A4D34]" },
        { label: "Total Karkas Belah 4", value: totalKarkas.toFixed(1) + " kg", sub: state.karkasData.length + " ekor · rendemen " + avgRend + "%", accent: "text-[#7F2020]" },
        { label: "Terbayar / Piutang", value: HTF.formatRp(totalPaid), sub: "Piutang: " + HTF.formatRp(totalPiutang), accent: "text-[#1B1714]" },
        { label: "Pesanan & Artikel", value: openOrders + " / " + pubArt, sub: "Pesanan aktif · Artikel tayang", accent: "text-[#1B1714]" }
      ];
    }

    kpiGrid.innerHTML = cards.map(function (c) {
      return (
        '<div class="surface-admin rounded-xl p-5">' +
          '<p class="text-xs font-semibold text-[#6C6257]">' + HTF.escapeHtml(c.label) + "</p>" +
          '<p class="font-mono-num text-xl sm:text-2xl font-bold mt-1.5 ' + c.accent + '">' + HTF.escapeHtml(c.value) + "</p>" +
          '<p class="text-xs text-[#6C6257] mt-1">' + HTF.escapeHtml(c.sub) + "</p>" +
        "</div>"
      );
    }).join("");

    // Donut Chart Infographic
    const donutWrap = document.getElementById("overview-donut-wrap");
    const donutTitle = document.getElementById("donut-chart-title");
    if (session.role === "humas") {
      donutTitle.textContent = "Infografis Status Publikasi Artikel";
      donutWrap.innerHTML = buildDonutSvg([
        { label: "Tayang", value: pubArt, color: "#3A4D34" },
        { label: "Takedown / Draft", value: state.articles.length - pubArt, color: "#C9CAAC" }
      ], state.articles.length, "Artikel");
    } else if (perms.canSeeFinancial) {
      donutTitle.textContent = "Infografis Status Pembayaran";
      const cLunas = state.karkasData.filter(function (x) { return x.payStatus === "Lunas"; }).length;
      const cDp = state.karkasData.filter(function (x) { return x.payStatus === "DP / Sebagian"; }).length;
      const cBelum = state.karkasData.filter(function (x) { return x.payStatus === "Belum Dibayar"; }).length;
      donutWrap.innerHTML = buildDonutSvg([
        { label: "Lunas", value: cLunas, color: "#3A4D34" },
        { label: "DP / Sebagian", value: cDp, color: "#B88428" },
        { label: "Belum Dibayar", value: cBelum, color: "#7F2020" }
      ], state.karkasData.length, "Transaksi");
    } else {
      donutTitle.textContent = "Infografis Ketersediaan Stok Sapi BX";
      donutWrap.innerHTML = buildDonutSvg([
        { label: "Tersedia di Kandang", value: availStock, color: "#3A4D34" },
        { label: "Sudah Dipotong", value: cutStock, color: "#7F2020" }
      ], state.stockList.length, "Ekor BX");
    }

    // Horizontal Bar Infographic
    const barWrap = document.getElementById("overview-bar-wrap");
    const barTitle = document.getElementById("bar-chart-title");
    if (session.role === "humas") {
      barTitle.textContent = "Distribusi Kategori Artikel";
      const ed = state.articles.filter(function (a) { return a.cat === "edukasi"; }).length;
      const kj = state.articles.length - ed;
      const maxA = Math.max(ed, kj, 1);
      barWrap.innerHTML = [
        { label: "Ilmu Perdagingan & Persapian", val: ed, unit: "artikel", color: "#3A4D34" },
        { label: "Berita, Kunjungan & Dokumentasi", val: kj, unit: "artikel", color: "#7F2020" }
      ].map(function (b) {
        return '<div class="space-y-1.5"><div class="flex justify-between text-xs"><span class="font-medium">' + b.label + '</span><span class="font-mono-num text-[#6C6257]">' + b.val + " " + b.unit + '</span></div><div class="h-3 rounded-full bg-[#ECE6D9] overflow-hidden"><div class="h-full rounded-full" style="width:' + Math.round((b.val / maxA) * 100) + '%;background:' + b.color + '"></div></div></div>';
      }).join("");
    } else {
      barTitle.textContent = "Volume Karkas Belah 4 per Mitra Bandar (kg)";
      const byMitra = {};
      state.karkasData.forEach(function (r) {
        const kg = r.dk + r.dkiri + r.bk + r.bkiri;
        byMitra[r.bandar] = (byMitra[r.bandar] || 0) + kg;
      });
      const entries = Object.keys(byMitra).map(function (k) { return { name: k, kg: byMitra[k] }; }).sort(function (a, b) { return b.kg - a.kg; });
      const maxKg = Math.max.apply(null, entries.map(function (e) { return e.kg; }).concat([1]));
      barWrap.innerHTML = entries.length ? entries.slice(0, 5).map(function (e, i) {
        const pct = Math.round((e.kg / maxKg) * 100);
        const col = i === 0 ? "#7F2020" : i === 1 ? "#3A4D34" : "#8B7D6B";
        return (
          '<div class="space-y-1.5">' +
            '<div class="flex justify-between text-xs">' +
              '<span class="font-semibold text-[#1B1714] truncate pr-2">' + HTF.escapeHtml(e.name) + "</span>" +
              '<span class="font-mono-num text-[#6C6257] shrink-0">' + e.kg.toFixed(1) + " kg</span>" +
            "</div>" +
            '<div class="h-3 rounded-full bg-[#ECE6D9] overflow-hidden">' +
              '<div class="h-full rounded-full" style="width:' + pct + '%;background:' + col + '"></div>' +
            "</div>" +
          "</div>"
        );
      }).join("") : '<p class="text-xs text-[#6C6257]">Belum ada data pemotongan.</p>';
    }

    document.getElementById("overview-activity-list").innerHTML = state.activityLog.slice(0, 6).map(function (log) {
      return (
        '<div class="py-2.5 flex flex-wrap items-center justify-between gap-2">' +
          '<span class="font-medium text-[#1B1714]">' + HTF.escapeHtml(log.action) + "</span>" +
          '<span class="text-[11px] text-[#6C6257]">' + HTF.escapeHtml(log.actor) + ' · <span class="font-mono-num">' + HTF.escapeHtml(log.time) + "</span></span>" +
        "</div>"
      );
    }).join("") || '<p class="py-4 text-[#6C6257]">Belum ada aktivitas tercatat.</p>';
  }

  // =========================================================================
  // 2. STOK SAPI BX (CRUD + AUTO-SYNC)
  // =========================================================================
  window.renderStockTable = function () {
    const filter = document.getElementById("filter-stock-status").value;
    const avail = state.stockList.filter(function (s) { return s.status === "Tersedia"; });
    const cut = state.stockList.filter(function (s) { return s.status === "Sudah Dipotong"; });
    const availWeight = avail.reduce(function (a, b) { return a + b.liveWeight; }, 0);

    document.getElementById("stock-kpi-row").innerHTML = [
      { l: "Sapi BX Tersedia di Kandang", v: avail.length + " ekor", c: "text-[#3A4D34]" },
      { l: "Estimasi Total Berat Hidup Tersedia", v: availWeight.toLocaleString("id-ID") + " kg", c: "text-[#1B1714]" },
      { l: "Sudah Dipotong (Riwayat)", v: cut.length + " ekor", c: "text-[#7F2020]" }
    ].map(function (k) {
      return '<div class="surface-admin rounded-xl p-4"><p class="text-xs font-medium text-[#6C6257]">' + k.l + '</p><p class="font-mono-num text-xl font-bold mt-1 ' + k.c + '">' + k.v + "</p></div>";
    }).join("");

    // Sync dropdown in Input Data Pemotongan
    const picker = document.getElementById("et-stock-picker");
    if (picker) {
      picker.innerHTML = '<option value="">-- Pilih stok BX tersedia (' + avail.length + ' ekor) --</option>' +
        avail.map(function (s) {
          return '<option value="' + s.id + '">' + HTF.escapeHtml(s.eartag) + " · " + HTF.escapeHtml(s.jenis) + " (" + s.liveWeight + " kg — " + HTF.escapeHtml(s.feedlot) + ")</option>";
        }).join("");
    }

    const rows = filter === "all" ? state.stockList : state.stockList.filter(function (s) { return s.status === filter; });
    const tbody = document.getElementById("stock-table-body");
    tbody.innerHTML = rows.length ? rows.map(function (s) {
      const isAvail = s.status === "Tersedia";
      return (
        '<tr class="hover:bg-[#FAF9F6]">' +
          '<td class="py-3 px-4"><p class="font-mono-num font-semibold text-[#7F2020]">' + HTF.escapeHtml(s.eartag) + '</p><p class="font-mono-num text-[#6C6257]">' + HTF.escapeHtml(s.arrivalDate) + "</p></td>" +
          '<td class="py-3 px-4 font-semibold text-[#1B1714]">' + HTF.escapeHtml(s.jenis) + "</td>" +
          '<td class="py-3 px-4 text-[#534A41]">' + HTF.escapeHtml(s.feedlot) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num font-semibold">' + s.liveWeight + " kg</td>" +
          '<td class="py-3 px-4 text-center"><span class="px-2.5 py-1 rounded-md text-xs font-semibold ' + (isAvail ? "bg-[#3A4D34]/12 text-[#3A4D34]" : "bg-[#ECE6D9] text-[#6C6257]") + '">' + HTF.escapeHtml(s.status) + "</span></td>" +
          '<td class="py-3 px-4 text-[#534A41]">' + HTF.escapeHtml(s.note) + "</td>" +
          (perms.canWriteStock
            ? '<td class="no-print py-3 px-4 text-center whitespace-nowrap">' +
                '<button type="button" onclick="editStock(' + s.id + ')" class="px-2 py-1 text-xs font-semibold text-[#1B1714] hover:text-[#7F2020] underline">Edit</button>' +
                '<button type="button" onclick="deleteStock(' + s.id + ')" class="px-2 py-1 text-xs font-semibold text-[#7F2020] hover:underline">Hapus</button>' +
              "</td>"
            : "") +
        "</tr>"
      );
    }).join("") : '<tr><td colspan="7" class="py-8 text-center text-[#6C6257]">Belum ada data stok sapi BX.</td></tr>';
  };

  window.handleStockSubmit = async function (e) {
    e.preventDefault();
    if (!perms.canWriteStock) return;
    const payload = {
      arrivalDate: document.getElementById("st-date").value,
      eartag: document.getElementById("st-eartag").value.trim(),
      feedlot: document.getElementById("st-feedlot").value.trim(),
      jenis: document.getElementById("st-jenis").value,
      liveWeight: parseFloat(document.getElementById("st-weight").value) || 0,
      status: document.getElementById("st-status").value,
      note: document.getElementById("st-note").value.trim() || "-"
    };
    try {
      if (editingStockId) {
        await HTF.api("/api/stock/" + editingStockId, { method: "PUT", body: payload });
        HTF.showToast("Stok diperbarui", payload.eartag + " berhasil disimpan.");
      } else {
        await HTF.api("/api/stock", { method: "POST", body: payload });
        HTF.showToast("Stok ditambahkan", payload.eartag + " tersedia untuk dipilih di Data Pemotongan.");
      }
      cancelStockEdit();
      await reloadBootstrap();
      switchSection("stock-list");
    } catch (err) {
      HTF.showToast("Gagal menyimpan stok", err.message);
    }
  };

  window.editStock = function (id) {
    if (!perms.canWriteStock) return;
    const s = state.stockList.find(function (x) { return x.id === id; });
    if (!s) return;
    editingStockId = id;
    document.getElementById("stock-form-title").textContent = "Edit Stok Sapi BX — " + s.eartag;
    document.getElementById("st-date").value = s.arrivalDate;
    document.getElementById("st-eartag").value = s.eartag;
    document.getElementById("st-feedlot").value = s.feedlot;
    document.getElementById("st-jenis").value = s.jenis;
    document.getElementById("st-weight").value = s.liveWeight;
    document.getElementById("st-status").value = s.status;
    document.getElementById("st-note").value = s.note === "-" ? "" : s.note;
    document.getElementById("stock-submit-btn").textContent = "Perbarui Stok Sapi BX";
    document.getElementById("stock-cancel-edit").classList.remove("hidden");
    switchSection("stock-input");
  };

  window.cancelStockEdit = function () {
    editingStockId = null;
    document.getElementById("stock-form").reset();
    document.getElementById("st-date").value = HTF.todayISO();
    document.getElementById("stock-form-title").textContent = "Input Stok Sapi BX Masuk Kandang";
    document.getElementById("stock-submit-btn").textContent = "Simpan Stok Sapi BX";
    document.getElementById("stock-cancel-edit").classList.add("hidden");
  };

  window.deleteStock = async function (id) {
    if (!perms.canWriteStock) return;
    const s = state.stockList.find(function (x) { return x.id === id; });
    if (!s || !confirm('Hapus permanen stok "' + s.eartag + '"?')) return;
    try {
      await HTF.api("/api/stock/" + id, { method: "DELETE" });
      HTF.showToast("Stok dihapus", s.eartag + " dihapus dari daftar.");
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal menghapus stok", err.message);
    }
  };

  // =========================================================================
  // 3. DATA PEMOTONGAN (OPERASIONAL ONLY — AUTO-SYNC DENGAN STOK BX)
  // =========================================================================
  window.applySelectedStock = function () {
    const id = Number(document.getElementById("et-stock-picker").value);
    if (!id) return;
    const s = state.stockList.find(function (x) { return x.id === id; });
    if (!s) return;
    document.getElementById("et-code").value = s.eartag;
    document.getElementById("et-jenis-bx").value = s.jenis;
    document.getElementById("et-live").value = s.liveWeight;
    updateLiveCalc();
  };

  window.onServiceChange = function () {
    const srv = document.getElementById("et-service").value;
    const bxSel = document.getElementById("et-jenis-bx");
    const manIn = document.getElementById("et-jenis-manual");
    const pickerWrap = document.getElementById("stock-picker-wrap");
    const codeIn = document.getElementById("et-code");
    if (srv === "Jasa Potong Saja") {
      bxSel.classList.add("hidden");
      manIn.classList.remove("hidden");
      manIn.required = true;
      pickerWrap.classList.add("hidden");
      if (!codeIn.value) codeIn.value = "Sapi Bawaan Bandar";
    } else {
      bxSel.classList.remove("hidden");
      manIn.classList.add("hidden");
      manIn.required = false;
      pickerWrap.classList.remove("hidden");
      if (codeIn.value === "Sapi Bawaan Bandar") codeIn.value = "";
    }
  };

  window.updateLiveCalc = function () {
    const live = parseFloat(document.getElementById("et-live").value) || 0;
    const total = (parseFloat(document.getElementById("et-dk").value) || 0) +
      (parseFloat(document.getElementById("et-dkiri").value) || 0) +
      (parseFloat(document.getElementById("et-bk").value) || 0) +
      (parseFloat(document.getElementById("et-bkiri").value) || 0);
    const rend = live > 0 ? (total / live) * 100 : 0;
    document.getElementById("live-total-karkas").textContent = total.toFixed(1) + " kg";
    document.getElementById("live-rendemen").textContent = rend.toFixed(1) + "%";

    const warnBox = document.getElementById("et-warning-box");
    const warnings = [];
    const tag = document.getElementById("et-code").value.trim().toLowerCase();
    if (tag && tag !== "sapi bawaan bandar" && state.karkasData.some(function (x) { return x.id !== editingCarcassId && x.eartag.toLowerCase() === tag; })) {
      warnings.push("Nomor eartag ini sudah pernah tercatat di pemotongan. Pastikan bukan input ganda.");
    }
    if (live > 0 && total > 0 && (rend < 40 || rend > 65)) {
      warnings.push("Rendemen " + rend.toFixed(1) + "% berada di luar rentang wajar (40%–65%).");
    }
    if (warnings.length) { warnBox.textContent = warnings.join(" "); warnBox.classList.remove("hidden"); }
    else { warnBox.classList.add("hidden"); }
  };

  window.handleEartagSubmit = async function (e) {
    e.preventDefault();
    if (!perms.canWriteKarkas) return;
    const srv = document.getElementById("et-service").value;
    const jenis = srv === "Sapi BX" ? document.getElementById("et-jenis-bx").value : (document.getElementById("et-jenis-manual").value.trim() || "Sapi Lokal");
    const dk = parseFloat(document.getElementById("et-dk").value) || 0;
    const dkiri = parseFloat(document.getElementById("et-dkiri").value) || 0;
    const bk = parseFloat(document.getElementById("et-bk").value) || 0;
    const bkiri = parseFloat(document.getElementById("et-bkiri").value) || 0;
    if (dk + dkiri + bk + bkiri <= 0) {
      const warnBox = document.getElementById("et-warning-box");
      warnBox.textContent = "Total berat karkas 4 paha harus lebih besar dari 0 kg.";
      warnBox.classList.remove("hidden");
      return;
    }

    const recDate = document.getElementById("et-date").value;
    lastBatchDate = recDate;
    const payload = {
      date: recDate,
      eartag: document.getElementById("et-code").value.trim(),
      bandar: document.getElementById("et-bandar").value.trim(),
      service: srv,
      jenis: jenis,
      liveWeight: parseFloat(document.getElementById("et-live").value) || 0,
      dk: dk, dkiri: dkiri, bk: bk, bkiri: bkiri,
      note: document.getElementById("et-note").value.trim() || "-"
    };

    try {
      if (editingCarcassId) {
        await HTF.api("/api/karkas/" + editingCarcassId, { method: "PUT", body: payload });
        HTF.showToast("Data pemotongan diperbarui", payload.eartag + " disimpan.");
      } else {
        await HTF.api("/api/karkas", { method: "POST", body: payload });
        HTF.showToast("Data pemotongan tersimpan", payload.eartag + " dicatat & siap ditagih oleh Bendahara.");
      }
      cancelCarcassEdit();
      await reloadBootstrap(recDate.slice(0, 7));
      switchSection("karkas-list");
    } catch (err) {
      HTF.showToast("Gagal menyimpan data", err.message);
    }
  };

  window.editCarcass = function (id) {
    if (!perms.canWriteKarkas) return;
    const r = state.karkasData.find(function (x) { return x.id === id; });
    if (!r) return;
    editingCarcassId = id;
    document.getElementById("et-date").value = r.date;
    document.getElementById("et-service").value = r.service;
    onServiceChange();
    document.getElementById("et-code").value = r.eartag;
    document.getElementById("et-bandar").value = r.bandar;
    if (r.service === "Sapi BX") document.getElementById("et-jenis-bx").value = r.jenis;
    else document.getElementById("et-jenis-manual").value = r.jenis;
    document.getElementById("et-live").value = r.liveWeight || "";
    document.getElementById("et-dk").value = r.dk;
    document.getElementById("et-dkiri").value = r.dkiri;
    document.getElementById("et-bk").value = r.bk;
    document.getElementById("et-bkiri").value = r.bkiri;
    document.getElementById("et-note").value = r.note === "-" ? "" : r.note;
    document.getElementById("carcass-form-title").textContent = "Edit Data Pemotongan — " + r.eartag;
    document.getElementById("et-submit-label").textContent = "Perbarui Data Pemotongan";
    document.getElementById("et-cancel-edit").classList.remove("hidden");
    updateLiveCalc();
    switchSection("karkas-input");
  };

  window.cancelCarcassEdit = function () {
    editingCarcassId = null;
    document.getElementById("eartag-form").reset();
    document.getElementById("et-date").value = lastBatchDate;
    document.getElementById("carcass-form-title").textContent = "Input Data Pemotongan (Operasional Belah 4)";
    document.getElementById("et-submit-label").textContent = "Simpan Data Pemotongan";
    document.getElementById("et-cancel-edit").classList.add("hidden");
    document.getElementById("et-warning-box").classList.add("hidden");
    onServiceChange();
    updateLiveCalc();
  };

  window.deleteCarcass = async function (id) {
    if (!perms.canWriteKarkas) return;
    const rec = state.karkasData.find(function (x) { return x.id === id; });
    if (!rec || !confirm('Hapus permanen catatan pemotongan "' + rec.eartag + '"?')) return;
    try {
      await HTF.api("/api/karkas/" + id, { method: "DELETE" });
      HTF.showToast("Data pemotongan dihapus", rec.eartag + " dihapus (stok BX terkait dikembalikan ke Tersedia).");
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal menghapus", err.message);
    }
  };

  function syncDynamicFilters(selectMonth) {
    const monthSel = document.getElementById("filter-month");
    const curM = selectMonth || monthSel.value;
    const months = Array.from(new Set(state.karkasData.map(function (d) { return (d.date || "").slice(0, 7); }).filter(Boolean))).sort().reverse();
    monthSel.innerHTML = '<option value="all">Semua bulan</option>' + months.map(function (m) {
      const dt = new Date(m + "-01T00:00:00");
      const label = isNaN(dt) ? m : dt.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
      return '<option value="' + HTF.escapeHtml(m) + '">' + HTF.escapeHtml(label) + "</option>";
    }).join("");
    monthSel.value = months.includes(curM) ? curM : "all";

    const jenisSel = document.getElementById("filter-jenis");
    const curJ = jenisSel.value;
    const breeds = Array.from(new Set(["Bull", "Steer", "Heifer", "Cow"].concat(state.karkasData.map(function (d) { return d.jenis; }).filter(Boolean))));
    jenisSel.innerHTML = '<option value="all">Semua jenis sapi</option>' + breeds.map(function (j) {
      return '<option value="' + HTF.escapeHtml(j) + '">' + HTF.escapeHtml(j) + "</option>";
    }).join("");
    jenisSel.value = breeds.includes(curJ) ? curJ : "all";
  }

  function getFilteredKarkas() {
    const q = (document.getElementById("filter-search").value || "").trim().toLowerCase();
    const m = document.getElementById("filter-month").value;
    const mi = document.getElementById("filter-mitra").value;
    const s = document.getElementById("filter-service").value;
    const j = document.getElementById("filter-jenis").value;
    return state.karkasData.filter(function (d) {
      const matchQ = !q || [d.eartag, d.bandar, d.jenis, d.note].join(" ").toLowerCase().includes(q);
      return matchQ && (m === "all" || d.date.startsWith(m)) && (mi === "all" || d.bandar === mi) && (s === "all" || d.service === s) && (j === "all" || d.jenis === j);
    });
  }

  window.renderKarkasTable = function () {
    const rows = getFilteredKarkas();
    let totalLive = 0, totalK = 0;
    rows.forEach(function (r) { totalLive += r.liveWeight; totalK += r.dk + r.dkiri + r.bk + r.bkiri; });

    document.getElementById("kpi-ekor").textContent = rows.length;
    document.getElementById("kpi-bobot-hidup").textContent = totalLive.toLocaleString("id-ID") + " kg";
    document.getElementById("kpi-karkas").textContent = totalK.toFixed(1);
    document.getElementById("kpi-rendemen").textContent = (totalLive > 0 ? (totalK / totalLive) * 100 : 0).toFixed(1) + "%";

    const tbody = document.getElementById("karkas-table-body");
    tbody.innerHTML = rows.length ? rows.map(function (r) {
      const tk = r.dk + r.dkiri + r.bk + r.bkiri;
      const rendNum = r.liveWeight > 0 ? (tk / r.liveWeight) * 100 : 0;
      const rend = r.liveWeight > 0 ? rendNum.toFixed(1) + "%" : "-";
      const rendAlert = r.liveWeight > 0 && (rendNum < 40 || rendNum > 65);
      return (
        '<tr class="hover:bg-[#FAF9F6]">' +
          '<td class="py-3 px-4"><p class="font-mono-num font-semibold text-[#7F2020]">' + HTF.escapeHtml(r.eartag) + '</p><p class="font-mono-num text-[#6C6257]">' + HTF.escapeHtml(r.date) + "</p></td>" +
          '<td class="py-3 px-4 font-semibold text-[#1B1714]">' + HTF.escapeHtml(r.bandar) + "</td>" +
          '<td class="py-3 px-4"><span class="text-[#534A41]">' + HTF.escapeHtml(r.service) + '</span><p class="font-semibold text-[#1B1714]">' + HTF.escapeHtml(r.jenis) + "</p></td>" +
          '<td class="py-3 px-4 text-right font-mono-num">' + (r.liveWeight > 0 ? r.liveWeight + " kg" : "-") + "</td>" +
          '<td class="py-3 px-4 text-center font-mono-num text-[#534A41]">' + r.dk.toFixed(1) + " / " + r.dkiri.toFixed(1) + "</td>" +
          '<td class="py-3 px-4 text-center font-mono-num text-[#534A41]">' + r.bk.toFixed(1) + " / " + r.bkiri.toFixed(1) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num"><p class="font-semibold text-[#7F2020]">' + tk.toFixed(1) + ' kg</p><p class="' + (rendAlert ? "text-[#714912] font-bold" : "text-[#3A4D34]") + '">' + rend + (rendAlert ? " (!)" : "") + "</p></td>" +
          '<td class="py-3 px-4 text-[#534A41]">' + HTF.escapeHtml(r.note) + "</td>" +
          (perms.canWriteKarkas
            ? '<td class="no-print py-3 px-4 text-center whitespace-nowrap">' +
                '<button type="button" onclick="editCarcass(' + r.id + ')" class="px-2 py-1 text-xs font-semibold text-[#1B1714] hover:text-[#7F2020] underline">Edit</button>' +
                '<button type="button" onclick="deleteCarcass(' + r.id + ')" class="px-2 py-1 text-xs font-semibold text-[#7F2020] hover:underline">Hapus</button>' +
              "</td>"
            : "") +
        "</tr>"
      );
    }).join("") : '<tr><td colspan="9" class="py-10 text-center text-[#6C6257]">Belum ada data pemotongan untuk filter ini.</td></tr>';
  };

  window.exportCSV = function (includeFinance) {
    const rows = getFilteredKarkas();
    const withFin = includeFinance && perms.canSeeFinancial;
    const headers = ["Tanggal", "Eartag", "Mitra", "Layanan", "Jenis Sapi", "Berat Hidup", "Depan Kanan", "Depan Kiri", "Belakang Kanan", "Belakang Kiri", "Total Karkas", "Rendemen (%)"];
    if (withFin) headers.push("Harga Sapi", "Biaya Potong", "Total Tagihan", "Sudah Dibayar", "Sisa Piutang", "Status Bayar");
    headers.push("Catatan");
    const lines = [headers.join(",")];
    rows.forEach(function (r) {
      const tk = r.dk + r.dkiri + r.bk + r.bkiri;
      const rend = r.liveWeight > 0 ? ((tk / r.liveWeight) * 100).toFixed(1) : "0";
      const cols = [r.date, HTF.safeCsvCell(r.eartag), HTF.safeCsvCell(r.bandar), HTF.safeCsvCell(r.service), HTF.safeCsvCell(r.jenis), r.liveWeight, r.dk, r.dkiri, r.bk, r.bkiri, tk.toFixed(1), rend];
      if (withFin) {
        const tot = r.hargaSapi + r.biayaPotong;
        const paid = r.payStatus === "Lunas" ? tot : r.paidAmount;
        cols.push(r.hargaSapi, r.biayaPotong, tot, paid, Math.max(0, tot - paid), HTF.safeCsvCell(r.payStatus));
      }
      cols.push(HTF.safeCsvCell(r.note));
      lines.push(cols.join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = withFin ? "laporan-keuangan-htf.csv" : "rekap-pemotongan-htf.csv";
    a.click();
    URL.revokeObjectURL(url);
    HTF.showToast("CSV diunduh", "File siap dibuka di Excel.");
  };

  // =========================================================================
  // 4. KEUANGAN & TAGIHAN (FORM TERPISAH + REKAP)
  // =========================================================================
  function populateBillingSelector(preselectId) {
    const sel = document.getElementById("bill-record-id");
    if (!sel) return;
    sel.innerHTML = state.karkasData.map(function (r) {
      const tk = (r.dk + r.dkiri + r.bk + r.bkiri).toFixed(1);
      return '<option value="' + r.id + '">' + HTF.escapeHtml(r.date + " · " + r.eartag + " · " + r.bandar + " (" + tk + " kg) — " + r.payStatus) + "</option>";
    }).join("");
    if (preselectId) sel.value = String(preselectId);
    loadBillingRecordToForm();
  }

  window.loadBillingRecordToForm = function () {
    const id = Number(document.getElementById("bill-record-id").value);
    const r = state.karkasData.find(function (x) { return x.id === id; });
    if (!r) return;
    document.getElementById("bill-harga").value = r.hargaSapi;
    document.getElementById("bill-potong").value = r.biayaPotong;
    document.getElementById("bill-status").value = r.payStatus;
    document.getElementById("bill-paid").value = r.payStatus === "Lunas" ? (r.hargaSapi + r.biayaPotong) : r.paidAmount;
    document.getElementById("bill-note").value = r.note === "-" ? "" : r.note;
    updateBillingPreview();
  };

  window.onBillingStatusChange = function () {
    const st = document.getElementById("bill-status").value;
    const total = (Number(document.getElementById("bill-harga").value) || 0) + (Number(document.getElementById("bill-potong").value) || 0);
    if (st === "Lunas") document.getElementById("bill-paid").value = total;
    if (st === "Belum Dibayar") document.getElementById("bill-paid").value = 0;
    updateBillingPreview();
  };

  window.updateBillingPreview = function () {
    const total = (Number(document.getElementById("bill-harga").value) || 0) + (Number(document.getElementById("bill-potong").value) || 0);
    const st = document.getElementById("bill-status").value;
    const paid = st === "Lunas" ? total : (st === "Belum Dibayar" ? 0 : (Number(document.getElementById("bill-paid").value) || 0));
    document.getElementById("bill-total-preview").textContent = HTF.formatRp(total);
    document.getElementById("bill-sisa-preview").textContent = HTF.formatRp(Math.max(0, total - paid));
  };

  window.openBillingFor = function (id) {
    populateBillingSelector(id);
    switchSection("keuangan-input");
  };

  window.handleBillingSubmit = async function (e) {
    e.preventDefault();
    if (!perms.canEditBilling) return;
    const id = Number(document.getElementById("bill-record-id").value);
    if (!id) return;
    try {
      await HTF.api("/api/karkas/" + id + "/billing", {
        method: "PUT",
        body: {
          hargaSapi: Number(document.getElementById("bill-harga").value) || 0,
          biayaPotong: Number(document.getElementById("bill-potong").value) || 0,
          paidAmount: Number(document.getElementById("bill-paid").value) || 0,
          payStatus: document.getElementById("bill-status").value,
          note: document.getElementById("bill-note").value.trim() || "-"
        }
      });
      HTF.showToast("Tagihan diperbarui", "Harga & status pembayaran tersimpan di SQLite.");
      await reloadBootstrap();
      switchSection("keuangan-rekap");
    } catch (err) {
      HTF.showToast("Gagal menyimpan tagihan", err.message);
    }
  };

  window.setPayStatus = async function (id, newStatus) {
    if (!perms.canEditBilling) return;
    try {
      await HTF.api("/api/karkas/" + id + "/payment", { method: "PATCH", body: { payStatus: newStatus } });
      HTF.showToast("Status bayar diperbarui", "Status diubah menjadi " + newStatus);
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal mengubah status bayar", err.message);
    }
  };

  window.renderFinanceModule = function () {
    if (!perms.canSeeFinancial) return;
    populateBillingSelector();
    const statusFilter = document.getElementById("fin-status-filter").value;
    let totalRp = 0, paidRp = 0, piutangRp = 0, unpaidCnt = 0;
    const byMitra = {};

    state.karkasData.forEach(function (r) {
      const tagihan = r.hargaSapi + r.biayaPotong;
      const paid = r.payStatus === "Lunas" ? tagihan : r.paidAmount;
      const sisa = Math.max(0, tagihan - paid);
      totalRp += tagihan;
      paidRp += paid;
      piutangRp += sisa;
      if (r.payStatus !== "Lunas") unpaidCnt++;

      if (!byMitra[r.bandar]) byMitra[r.bandar] = { ekor: 0, total: 0, paid: 0, piutang: 0 };
      byMitra[r.bandar].ekor++;
      byMitra[r.bandar].total += tagihan;
      byMitra[r.bandar].paid += paid;
      byMitra[r.bandar].piutang += sisa;
    });

    document.getElementById("fin-kpi-grid").innerHTML = [
      { l: "Total Nilai Tagihan", v: HTF.formatRp(totalRp), c: "text-[#1B1714]" },
      { l: "Total Sudah Dibayar", v: HTF.formatRp(paidRp), c: "text-[#3A4D34]" },
      { l: "Sisa Piutang", v: HTF.formatRp(piutangRp), c: "text-[#7F2020]" },
      { l: "Transaksi Belum Lunas", v: unpaidCnt + " transaksi", c: "text-[#714912]" }
    ].map(function (k) {
      return '<div class="surface-admin rounded-xl p-4"><p class="text-xs font-medium text-[#6C6257]">' + k.l + '</p><p class="font-mono-num text-xl font-bold mt-1 ' + k.c + '">' + k.v + "</p></div>";
    }).join("");

    document.getElementById("fin-mitra-summary").innerHTML = Object.keys(byMitra).map(function (nama) {
      const m = byMitra[nama];
      return (
        '<tr class="hover:bg-[#FAF9F6]">' +
          '<td class="py-3 px-4 font-semibold text-[#1B1714]">' + HTF.escapeHtml(nama) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num">' + m.ekor + " ekor</td>" +
          '<td class="py-3 px-4 text-right font-mono-num font-semibold">' + HTF.formatRp(m.total) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num text-[#3A4D34]">' + HTF.formatRp(m.paid) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num font-semibold ' + (m.piutang > 0 ? "text-[#7F2020]" : "text-[#6C6257]") + '">' + HTF.formatRp(m.piutang) + "</td>" +
        "</tr>"
      );
    }).join("");

    const filtered = statusFilter === "all" ? state.karkasData : state.karkasData.filter(function (r) { return r.payStatus === statusFilter; });
    document.getElementById("fin-transactions-body").innerHTML = filtered.length ? filtered.map(function (r) {
      const total = r.hargaSapi + r.biayaPotong;
      const paid = r.payStatus === "Lunas" ? total : r.paidAmount;
      const payText = r.payStatus === "Lunas" ? "text-[#3A4D34] bg-[#3A4D34]/12" : r.payStatus === "DP / Sebagian" ? "text-[#714912] bg-[#8A5A19]/15" : "text-[#7F2020] bg-[#7F2020]/12";
      return (
        '<tr class="hover:bg-[#FAF9F6]">' +
          '<td class="py-3 px-4"><p class="font-mono-num font-semibold text-[#7F2020]">' + HTF.escapeHtml(r.eartag) + '</p><p class="font-mono-num text-[#6C6257]">' + HTF.escapeHtml(r.date) + "</p></td>" +
          '<td class="py-3 px-4 font-semibold text-[#1B1714]">' + HTF.escapeHtml(r.bandar) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num">' + HTF.formatRp(r.hargaSapi) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num">' + HTF.formatRp(r.biayaPotong) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num"><p class="font-bold text-[#1B1714]">' + HTF.formatRp(total) + '</p><p class="text-[#3A4D34]">Masuk ' + HTF.formatRp(paid) + "</p></td>" +
          '<td class="py-3 px-4 text-center">' + (perms.canEditBilling
            ? '<select aria-label="Status bayar ' + HTF.escapeHtml(r.eartag) + '" onchange="setPayStatus(' + r.id + ', this.value)" class="h-8 px-2 rounded-md text-xs font-semibold border border-[#1B1714]/15 ' + payText + '">' +
                payCycle.map(function (st) { return '<option value="' + st + '" ' + (r.payStatus === st ? "selected" : "") + ">" + st + "</option>"; }).join("") +
              "</select>"
            : '<span class="px-2.5 py-1 rounded-md text-xs font-semibold ' + payText + '">' + HTF.escapeHtml(r.payStatus) + "</span>"
          ) + "</td>" +
          (perms.canEditBilling
            ? '<td class="no-print py-3 px-4 text-center"><button type="button" onclick="openBillingFor(' + r.id + ')" class="text-xs font-semibold text-[#7F2020] hover:underline">Atur Harga</button></td>'
            : "") +
        "</tr>"
      );
    }).join("") : '<tr><td colspan="7" class="py-8 text-center text-[#6C6257]">Tidak ada transaksi untuk status ini.</td></tr>';
  };

  // =========================================================================
  // 5. MITRA BANDAR (FULL CRUD)
  // =========================================================================
  function renderMitra() {
    document.getElementById("mitra-count-label").textContent = state.mitraList.length;
    document.getElementById("mitra-table-body").innerHTML = state.mitraList.map(function (m) {
      return (
        '<tr class="hover:bg-[#FAF9F6]">' +
          '<td class="py-3 px-4 font-semibold text-[#1B1714]">' + HTF.escapeHtml(m.nama) + "</td>" +
          '<td class="py-3 px-4 font-mono-num font-semibold text-[#7F2020]">' + HTF.escapeHtml(m.jam) + "</td>" +
          '<td class="py-3 px-4 text-[#534A41]">' + HTF.escapeHtml(m.alamat) + "</td>" +
          '<td class="py-3 px-4 font-mono-num text-[#534A41]">' + HTF.escapeHtml(m.wa || "-") + "</td>" +
          (perms.canWriteMitra
            ? '<td class="no-print py-3 px-4 text-center whitespace-nowrap">' +
                '<button type="button" onclick="editMitra(' + m.id + ')" class="px-2 py-1 text-xs font-semibold text-[#1B1714] hover:text-[#7F2020] underline">Edit</button>' +
                '<button type="button" onclick="deleteMitra(' + m.id + ')" class="px-2 py-1 text-xs font-semibold text-[#7F2020] hover:underline">Hapus</button>' +
              "</td>"
            : "") +
        "</tr>"
      );
    }).join("");

    document.getElementById("mitra-datalist").innerHTML = state.mitraList.map(function (m) {
      return '<option value="' + HTF.escapeHtml(m.nama) + '"></option>';
    }).join("");
    const sel = document.getElementById("filter-mitra");
    const cur = sel.value;
    sel.innerHTML = '<option value="all">Semua mitra</option>' + state.mitraList.map(function (m) {
      return '<option value="' + HTF.escapeHtml(m.nama) + '">' + HTF.escapeHtml(m.nama) + "</option>";
    }).join("");
    sel.value = cur || "all";
  }

  window.handleMitraSubmit = async function (e) {
    e.preventDefault();
    if (!perms.canWriteMitra) return;
    const payload = {
      nama: document.getElementById("m-name").value.trim(),
      jam: document.getElementById("m-jam").value.trim(),
      alamat: document.getElementById("m-alamat").value.trim(),
      wa: document.getElementById("m-wa").value.trim()
    };
    try {
      if (editingMitraId) {
        await HTF.api("/api/mitra/" + editingMitraId, { method: "PUT", body: payload });
        HTF.showToast("Mitra diperbarui", payload.nama + " disimpan.");
      } else {
        await HTF.api("/api/mitra", { method: "POST", body: payload });
        HTF.showToast("Mitra ditambahkan", payload.nama + " tersimpan.");
      }
      cancelMitraEdit();
      await reloadBootstrap();
      switchSection("mitra-list");
    } catch (err) {
      HTF.showToast("Gagal menyimpan mitra", err.message);
    }
  };

  window.editMitra = function (id) {
    if (!perms.canWriteMitra) return;
    const m = state.mitraList.find(function (x) { return x.id === id; });
    if (!m) return;
    editingMitraId = id;
    document.getElementById("mitra-form-title").textContent = "Edit Mitra Bandar — " + m.nama;
    document.getElementById("m-name").value = m.nama;
    document.getElementById("m-jam").value = m.jam;
    document.getElementById("m-alamat").value = m.alamat;
    document.getElementById("m-wa").value = m.wa || "";
    document.getElementById("mitra-submit-btn").textContent = "Perbarui Data Mitra";
    document.getElementById("mitra-cancel-edit").classList.remove("hidden");
    switchSection("mitra-input");
  };

  window.cancelMitraEdit = function () {
    editingMitraId = null;
    document.getElementById("mitra-form").reset();
    document.getElementById("mitra-form-title").textContent = "Input Mitra Bandar Baru";
    document.getElementById("mitra-submit-btn").textContent = "Simpan Data Mitra";
    document.getElementById("mitra-cancel-edit").classList.add("hidden");
  };

  window.deleteMitra = async function (id) {
    if (!perms.canWriteMitra) return;
    const m = state.mitraList.find(function (x) { return x.id === id; });
    if (!m || !confirm('Hapus permanen mitra "' + m.nama + '"?')) return;
    try {
      await HTF.api("/api/mitra/" + id, { method: "DELETE" });
      HTF.showToast("Mitra dihapus", m.nama + " dihapus.");
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal menghapus mitra", err.message);
    }
  };

  // =========================================================================
  // 6. PESANAN & KEMITRAAN (FULL CRUD)
  // =========================================================================
  window.handleOrderSubmit = async function (e) {
    e.preventDefault();
    if (!perms.canWriteOrders) return;
    const payload = {
      nama: document.getElementById("ao-nama").value.trim(),
      alamat: document.getElementById("ao-alamat").value.trim(),
      kebutuhan: document.getElementById("ao-kebutuhan").value.trim(),
      kontak: document.getElementById("ao-kontak").value.trim(),
      ket: document.getElementById("ao-ket").value,
      status: document.getElementById("ao-status").value
    };
    try {
      if (editingOrderId) {
        await HTF.api("/api/orders/" + editingOrderId, { method: "PUT", body: payload });
        HTF.showToast("Pesanan diperbarui", payload.nama + " disimpan.");
      } else {
        await HTF.api("/api/orders", { method: "POST", body: payload });
        HTF.showToast("Pesanan disimpan", payload.nama + " ditambahkan.");
      }
      cancelOrderEdit();
      await reloadBootstrap();
      switchSection("orders-list");
    } catch (err) {
      HTF.showToast("Gagal menyimpan pesanan", err.message);
    }
  };

  window.editOrder = function (id) {
    if (!perms.canWriteOrders) return;
    const o = state.freshOrders.find(function (x) { return x.id === id; });
    if (!o) return;
    editingOrderId = id;
    document.getElementById("order-form-title").textContent = "Edit Pesanan — " + o.nama;
    document.getElementById("ao-nama").value = o.nama;
    document.getElementById("ao-kontak").value = o.kontak;
    document.getElementById("ao-alamat").value = o.alamat;
    document.getElementById("ao-kebutuhan").value = o.kebutuhan;
    document.getElementById("ao-ket").value = o.ket;
    document.getElementById("ao-status").value = o.status;
    document.getElementById("order-submit-btn").textContent = "Perbarui Pesanan";
    document.getElementById("order-cancel-edit").classList.remove("hidden");
    switchSection("orders-input");
  };

  window.cancelOrderEdit = function () {
    editingOrderId = null;
    document.getElementById("order-form").reset();
    document.getElementById("order-form-title").textContent = "Input Pesanan Daging Fresh Manual";
    document.getElementById("order-submit-btn").textContent = "Simpan Pesanan";
    document.getElementById("order-cancel-edit").classList.add("hidden");
  };

  window.deleteOrder = async function (id) {
    if (!perms.canWriteOrders) return;
    const o = state.freshOrders.find(function (x) { return x.id === id; });
    if (!o || !confirm('Hapus pesanan "' + o.nama + '"?')) return;
    try {
      await HTF.api("/api/orders/" + id, { method: "DELETE" });
      HTF.showToast("Pesanan dihapus", o.nama + " dihapus.");
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal menghapus", err.message);
    }
  };

  window.setOrderStatus = async function (id, newStatus) {
    if (!perms.canWriteOrders) return;
    try {
      await HTF.api("/api/orders/" + id + "/status", { method: "PATCH", body: { status: newStatus } });
      HTF.showToast("Status pesanan diubah", "Status: " + newStatus);
      await reloadBootstrap();
    } catch (err) { HTF.showToast("Gagal mengubah status", err.message); }
  };

  window.setPartnerStatus = async function (id, newStatus) {
    if (!perms.canWriteOrders) return;
    try {
      await HTF.api("/api/partnerships/" + id + "/status", { method: "PATCH", body: { status: newStatus } });
      HTF.showToast("Status kemitraan diubah", "Status: " + newStatus);
      await reloadBootstrap();
    } catch (err) { HTF.showToast("Gagal mengubah status", err.message); }
  };

  window.deletePartnership = async function (id) {
    if (!perms.canWriteOrders) return;
    const p = state.partnerships.find(function (x) { return x.id === id; });
    if (!p || !confirm('Hapus pengajuan kemitraan "' + p.nama + '"?')) return;
    try {
      await HTF.api("/api/partnerships/" + id, { method: "DELETE" });
      HTF.showToast("Pengajuan dihapus", p.nama + " dihapus.");
      await reloadBootstrap();
    } catch (err) { HTF.showToast("Gagal menghapus", err.message); }
  };

  function renderOrdersAndPartnerships() {
    document.getElementById("fresh-orders-list").innerHTML = state.freshOrders.length ? state.freshOrders.map(function (o) {
      return (
        '<div class="p-4 flex flex-wrap items-start justify-between gap-3 text-xs hover:bg-[#FAF9F6]">' +
          '<div class="space-y-1">' +
            '<div class="flex items-center gap-2 flex-wrap">' +
              '<span class="px-2 py-0.5 rounded bg-[#ECE6D9] text-[#534A41] font-semibold">' + HTF.escapeHtml(o.source) + "</span>" +
              '<span class="px-2 py-0.5 rounded bg-[#3A4D34]/12 text-[#3A4D34] font-semibold">' + HTF.escapeHtml(o.ket) + "</span>" +
              '<span class="text-sm font-bold text-[#1B1714]">' + HTF.escapeHtml(o.nama) + "</span>" +
            "</div>" +
            '<p class="text-[#1B1714]">' + HTF.escapeHtml(o.kebutuhan) + "</p>" +
            '<p class="text-[#6C6257]">' + HTF.escapeHtml(o.alamat) + ' · <span class="font-mono-num">' + HTF.escapeHtml(o.kontak) + "</span></p>" +
          "</div>" +
          '<div class="flex items-center gap-2 shrink-0">' +
            (perms.canWriteOrders
              ? '<select aria-label="Status ' + HTF.escapeHtml(o.nama) + '" onchange="setOrderStatus(' + o.id + ', this.value)" class="h-8 px-2 rounded-lg border border-[#1B1714]/15 text-xs font-semibold bg-white">' +
                  orderStatusCycle.map(function (s) { return '<option value="' + s + '" ' + (o.status === s ? "selected" : "") + ">" + s + "</option>"; }).join("") +
                "</select>" +
                '<button type="button" onclick="editOrder(' + o.id + ')" class="px-2 py-1 font-semibold text-[#1B1714] hover:text-[#7F2020] underline">Edit</button>' +
                '<button type="button" onclick="deleteOrder(' + o.id + ')" class="px-2 py-1 font-semibold text-[#7F2020] hover:underline">Hapus</button>'
              : '<span class="px-2.5 py-1 rounded-md bg-[#ECE6D9] font-semibold">' + HTF.escapeHtml(o.status) + "</span>"
            ) +
          "</div>" +
        "</div>"
      );
    }).join("") : '<p class="p-6 text-center text-xs text-[#6C6257]">Belum ada pesanan daging segar.</p>';

    document.getElementById("partnerships-list").innerHTML = state.partnerships.length ? state.partnerships.map(function (p) {
      return (
        '<div class="p-4 flex flex-wrap items-start justify-between gap-3 text-xs hover:bg-[#FAF9F6]">' +
          '<div class="space-y-1">' +
            '<div class="flex items-center gap-2 flex-wrap">' +
              '<span class="px-2 py-0.5 rounded bg-[#3A4D34]/12 text-[#3A4D34] font-semibold">' + HTF.escapeHtml(p.jenis) + "</span>" +
              '<span class="text-sm font-bold text-[#1B1714]">' + HTF.escapeHtml(p.nama) + "</span>" +
            "</div>" +
            '<p class="text-[#1B1714]">' + HTF.escapeHtml(p.pesan) + "</p>" +
            '<p class="text-[#6C6257]">' + HTF.escapeHtml(p.alamat) + ' · <span class="font-mono-num">' + HTF.escapeHtml(p.kontak) + "</span></p>" +
          "</div>" +
          '<div class="flex items-center gap-2 shrink-0">' +
            (perms.canWriteOrders
              ? '<select aria-label="Status ' + HTF.escapeHtml(p.nama) + '" onchange="setPartnerStatus(' + p.id + ', this.value)" class="h-8 px-2 rounded-lg border border-[#1B1714]/15 text-xs font-semibold bg-white">' +
                  partnerStatusCycle.map(function (s) { return '<option value="' + s + '" ' + (p.status === s ? "selected" : "") + ">" + s + "</option>"; }).join("") +
                "</select>" +
                '<button type="button" onclick="deletePartnership(' + p.id + ')" class="px-2 py-1 font-semibold text-[#7F2020] hover:underline">Hapus</button>'
              : '<span class="px-2.5 py-1 rounded-md bg-[#ECE6D9] font-semibold">' + HTF.escapeHtml(p.status) + "</span>"
            ) +
          "</div>" +
        "</div>"
      );
    }).join("") : '<p class="p-6 text-center text-xs text-[#6C6257]">Belum ada pengajuan kemitraan.</p>';
  }

  // =========================================================================
  // 7. ARTIKEL & BERITA (FULL CRUD)
  // =========================================================================
  window.handlePhotoPreview = function (e) {
    const errEl = document.getElementById("art-photo-error");
    errEl.classList.add("hidden");
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { errEl.textContent = "File harus berupa gambar (JPG, PNG, WebP)."; errEl.classList.remove("hidden"); e.target.value = ""; return; }
    if (file.size > 5 * 1024 * 1024) { errEl.textContent = "Ukuran gambar maksimal 5 MB."; errEl.classList.remove("hidden"); e.target.value = ""; return; }
    const reader = new FileReader();
    reader.onload = async function (ev) {
      try {
        const uploaded = await HTF.api("/api/upload", { method: "POST", body: { dataUrl: ev.target.result } });
        uploadedArticlePhotoUrl = uploaded.url;
        document.getElementById("art-photo-preview").src = uploadedArticlePhotoUrl;
        document.getElementById("art-photo-preview-wrap").classList.remove("hidden");
        HTF.showToast("Foto diunggah", "Tersimpan di folder uploads/ server.");
      } catch (err) { errEl.textContent = err.message || "Gagal mengunggah foto."; errEl.classList.remove("hidden"); }
    };
    reader.readAsDataURL(file);
  };

  window.clearPhotoPreview = function () {
    uploadedArticlePhotoUrl = "";
    document.getElementById("art-photo-input").value = "";
    document.getElementById("art-photo-preview-wrap").classList.add("hidden");
    document.getElementById("art-photo-error").classList.add("hidden");
  };

  window.handleArticleSubmit = async function (e) {
    e.preventDefault();
    if (!perms.canWriteCms) return;
    const title = document.getElementById("art-title").value.trim();
    const cat = document.getElementById("art-cat").value;
    const status = document.getElementById("art-status").value;
    const body = document.getElementById("art-body").value.trim();
    const image = uploadedArticlePhotoUrl || (cat === "kunjungan" ? HTF.DEFAULT_PASTURE_IMG : HTF.DEFAULT_CUTS_IMG);
    try {
      if (editingArticleId) {
        await HTF.api("/api/articles/" + editingArticleId, { method: "PUT", body: { title, cat, status, body, image } });
        HTF.showToast("Artikel diperbarui", '"' + title + '" tersimpan.');
      } else {
        await HTF.api("/api/articles", { method: "POST", body: { title, cat, status, body, image } });
        HTF.showToast("Artikel diterbitkan", '"' + title + '" sinkron ke website publik.');
      }
      cancelArticleEdit();
      await reloadBootstrap();
      switchSection("cms-list");
    } catch (err) { HTF.showToast("Gagal menyimpan artikel", err.message); }
  };

  window.editArticle = function (id) {
    if (!perms.canWriteCms) return;
    const a = state.articles.find(function (x) { return x.id === id; });
    if (!a) return;
    editingArticleId = id;
    document.getElementById("cms-form-title").textContent = "Edit Artikel & Berita";
    document.getElementById("art-title").value = a.title;
    document.getElementById("art-cat").value = a.cat;
    document.getElementById("art-status").value = a.status;
    document.getElementById("art-body").value = a.body;
    uploadedArticlePhotoUrl = a.image;
    document.getElementById("art-photo-preview").src = a.image;
    document.getElementById("art-photo-preview-wrap").classList.remove("hidden");
    document.getElementById("art-submit-btn").textContent = "Perbarui Artikel";
    document.getElementById("art-cancel-edit").classList.remove("hidden");
    switchSection("cms-input");
  };

  window.cancelArticleEdit = function () {
    editingArticleId = null;
    document.getElementById("cms-form-title").textContent = "Tulis Artikel & Berita Baru";
    document.getElementById("art-title").value = "";
    document.getElementById("art-body").value = "";
    document.getElementById("art-submit-btn").textContent = "Simpan & Terbitkan Artikel";
    document.getElementById("art-cancel-edit").classList.add("hidden");
    clearPhotoPreview();
  };

  window.toggleArticleStatus = async function (id) {
    if (!perms.canWriteCms) return;
    const a = state.articles.find(function (x) { return x.id === id; });
    if (!a) return;
    const nextStatus = a.status === "published" ? "takedown" : "published";
    try {
      await HTF.api("/api/articles/" + id + "/status", { method: "PATCH", body: { status: nextStatus } });
      HTF.showToast(nextStatus === "published" ? "Artikel ditayangkan" : "Artikel di-takedown", '"' + a.title + '" diperbarui.');
      await reloadBootstrap();
    } catch (err) { HTF.showToast("Gagal memperbarui artikel", err.message); }
  };

  window.deleteArticle = async function (id) {
    if (!perms.canWriteCms) return;
    const a = state.articles.find(function (x) { return x.id === id; });
    if (!a || !confirm('Hapus permanen artikel "' + a.title + '"?')) return;
    try {
      await HTF.api("/api/articles/" + id, { method: "DELETE" });
      HTF.showToast("Artikel dihapus", '"' + a.title + '" dihapus.');
      await reloadBootstrap();
    } catch (err) { HTF.showToast("Gagal menghapus artikel", err.message); }
  };

  function renderArticlesAdmin() {
    const pubCount = state.articles.filter(function (a) { return a.status === "published"; }).length;
    document.getElementById("cms-stats").textContent = pubCount + " Tayang · " + (state.articles.length - pubCount) + " Takedown";
    document.getElementById("admin-articles-list").innerHTML = state.articles.length ? state.articles.map(function (a) {
      const isPub = a.status === "published";
      const safeTitle = HTF.escapeHtml(a.title);
      return (
        '<div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ' + (isPub ? "" : "bg-[#FAF9F6] opacity-80") + '">' +
          '<div class="flex items-start gap-3 min-w-0">' +
            '<img src="' + HTF.escapeHtml(a.image || HTF.DEFAULT_HERO_IMG) + '" alt="' + safeTitle + '" class="w-16 h-12 rounded-md object-cover border border-[#1B1714]/10 shrink-0" />' +
            '<div class="min-w-0">' +
              '<div class="flex items-center gap-2 flex-wrap">' +
                '<span class="inline-flex items-center gap-1.5 font-semibold ' + (isPub ? "text-[#3A4D34]" : "text-[#6C6257]") + '"><span class="w-1.5 h-1.5 rounded-full ' + (isPub ? "bg-[#3A4D34]" : "bg-[#6C6257]") + '"></span>' + (isPub ? "Tayang" : "Takedown") + "</span>" +
                '<span class="text-[#6C6257]">·</span><span class="text-[#534A41]">' + HTF.escapeHtml(a.catLabel) + "</span>" +
              "</div>" +
              '<p class="text-sm font-bold text-[#1B1714] mt-0.5 truncate">' + safeTitle + "</p>" +
              '<p class="font-mono-num text-[#6C6257]">' + HTF.escapeHtml(a.date) + "</p>" +
            "</div>" +
          "</div>" +
          (perms.canWriteCms
            ? '<div class="flex items-center gap-1.5 shrink-0">' +
                '<button type="button" onclick="editArticle(' + a.id + ')" class="h-8 px-2.5 rounded-md bg-[#F3F2EE] border border-[#1B1714]/15 font-semibold text-[#1B1714]">Edit</button>' +
                '<button type="button" onclick="toggleArticleStatus(' + a.id + ')" class="h-8 px-2.5 rounded-md font-semibold ' + (isPub ? "bg-[#ECE6D9] text-[#7F2020] hover:bg-[#7F2020] hover:text-[#F6F3EB]" : "btn-sage") + '">' + (isPub ? "Takedown" : "Tayangkan") + "</button>" +
                '<button type="button" onclick="deleteArticle(' + a.id + ')" class="h-8 px-2.5 rounded-md font-semibold text-[#7F2020] hover:bg-[#7F2020]/10">Hapus</button>' +
              "</div>"
            : "") +
        "</div>"
      );
    }).join("") : '<p class="p-6 text-center text-xs text-[#6C6257]">Belum ada artikel.</p>';
  }

  // =========================================================================
  // 8. PENGGUNA (FULL CRUD SUPER ADMIN) & AUDIT LOG
  // =========================================================================
  window.handleUserSubmit = async function (e) {
    e.preventDefault();
    if (!perms.canManageUsers) return;
    const payload = {
      username: document.getElementById("u-username").value.trim(),
      fullName: document.getElementById("u-fullname").value.trim(),
      role: document.getElementById("u-role").value,
      password: document.getElementById("u-password").value,
      title: document.getElementById("u-title").value.trim(),
      email: document.getElementById("u-email").value.trim(),
      description: document.getElementById("u-desc").value.trim()
    };
    try {
      if (editingUserId) {
        await HTF.api("/api/users/" + editingUserId, { method: "PUT", body: payload });
        HTF.showToast("Akun diperbarui", payload.fullName + " berhasil disimpan.");
      } else {
        if (payload.password.length < 6) { HTF.showToast("Kata sandi terlalu pendek", "Minimal 6 karakter."); return; }
        await HTF.api("/api/users", { method: "POST", body: payload });
        HTF.showToast("Akun dibuat", "Akun " + payload.username + " siap digunakan login.");
      }
      cancelUserEdit();
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal menyimpan akun", err.message);
    }
  };

  window.editUser = function (id) {
    if (!perms.canManageUsers) return;
    const u = staffUsers.find(function (x) { return x.id === id; });
    if (!u) return;
    editingUserId = id;
    document.getElementById("user-form-title").textContent = "Edit Akun Staf — " + u.username;
    document.getElementById("u-username").value = u.username;
    document.getElementById("u-username").disabled = true;
    document.getElementById("u-fullname").value = u.fullName;
    document.getElementById("u-role").value = u.role;
    document.getElementById("u-password").value = "";
    document.getElementById("u-pass-label").textContent = "Kata Sandi Baru (kosongkan jika tetap)";
    document.getElementById("u-title").value = u.title;
    document.getElementById("u-email").value = u.email === "-" ? "" : u.email;
    document.getElementById("u-desc").value = u.description;
    document.getElementById("user-submit-btn").textContent = "Perbarui Akun";
    document.getElementById("user-cancel-edit").classList.remove("hidden");
    document.getElementById("u-fullname").focus();
  };

  window.cancelUserEdit = function () {
    editingUserId = null;
    document.getElementById("user-form").reset();
    document.getElementById("u-username").disabled = false;
    document.getElementById("user-form-title").textContent = "Tambah Akun Staf Baru";
    document.getElementById("u-pass-label").textContent = "Kata Sandi (min 6) *";
    document.getElementById("user-submit-btn").textContent = "Tambah Akun Staf";
    document.getElementById("user-cancel-edit").classList.add("hidden");
  };

  window.deleteUser = async function (id) {
    if (!perms.canManageUsers) return;
    const u = staffUsers.find(function (x) { return x.id === id; });
    if (!u || !confirm('Hapus permanen akun login "' + u.username + '"?')) return;
    try {
      await HTF.api("/api/users/" + id, { method: "DELETE" });
      HTF.showToast("Akun dihapus", u.username + " tidak lagi memiliki akses login.");
      await reloadBootstrap();
    } catch (err) { HTF.showToast("Gagal menghapus akun", err.message); }
  };

  function renderUsersAndAudit() {
    if (!perms.canViewUsers) return;
    document.getElementById("users-table-body").innerHTML = staffUsers.map(function (u) {
      const isSelf = u.id === session.id;
      return (
        '<tr class="hover:bg-[#FAF9F6]">' +
          '<td class="py-3 px-4"><p class="font-semibold text-[#1B1714]">' + HTF.escapeHtml(u.fullName) + '</p><p class="text-[#6C6257]">' + HTF.escapeHtml(u.title) + "</p></td>" +
          '<td class="py-3 px-4 font-mono-num text-[#1B1714]">' + HTF.escapeHtml(u.username) + "</td>" +
          '<td class="py-3 px-4"><span class="px-2 py-0.5 rounded-md font-semibold ' + u.badgeClass + '">' + HTF.escapeHtml(u.roleLabel) + "</span></td>" +
          '<td class="py-3 px-4 text-[#534A41]">' + HTF.escapeHtml(u.description) + "</td>" +
          (perms.canManageUsers
            ? '<td class="no-print py-3 px-4 text-center whitespace-nowrap">' +
                '<button type="button" onclick="editUser(' + u.id + ')" class="px-2 py-1 text-xs font-semibold text-[#1B1714] hover:text-[#7F2020] underline">Edit</button>' +
                (isSelf ? '<span class="text-[11px] text-[#6C6257] ml-1">(Aktif)</span>' : '<button type="button" onclick="deleteUser(' + u.id + ')" class="px-2 py-1 text-xs font-semibold text-[#7F2020] hover:underline">Hapus</button>') +
              "</td>"
            : "") +
        "</tr>"
      );
    }).join("");

    document.getElementById("full-activity-log").innerHTML = state.activityLog.map(function (log) {
      return (
        '<div class="px-5 py-3 flex flex-wrap items-center justify-between gap-2">' +
          '<span class="font-medium text-[#1B1714]">' + HTF.escapeHtml(log.action) + "</span>" +
          '<span class="text-[#6C6257]">' + HTF.escapeHtml(log.actor) + ' · <span class="font-mono-num">' + HTF.escapeHtml(log.time) + "</span></span>" +
        "</div>"
      );
    }).join("");
  }

  function refreshAllViews(selectMonth) {
    updateBadges();
    renderOverview();
    renderStockTable();
    renderMitra();
    syncDynamicFilters(selectMonth);
    renderKarkasTable();
    renderFinanceModule();
    renderOrdersAndPartnerships();
    renderArticlesAdmin();
    renderUsersAndAudit();
  }

  function normalizeState(raw) {
    const s = raw || {};
    return {
      stockList: Array.isArray(s.stockList) ? s.stockList : [],
      mitraList: Array.isArray(s.mitraList) ? s.mitraList : [],
      karkasData: Array.isArray(s.karkasData) ? s.karkasData : [],
      freshOrders: Array.isArray(s.freshOrders) ? s.freshOrders : [],
      partnerships: Array.isArray(s.partnerships) ? s.partnerships : [],
      articles: Array.isArray(s.articles) ? s.articles : [],
      activityLog: Array.isArray(s.activityLog) ? s.activityLog : []
    };
  }

  async function reloadBootstrap(selectMonth) {
    const data = await HTF.api("/api/dashboard/bootstrap");
    session = data.user;
    perms = data.permissions;
    state = normalizeState(data.state);
    staffUsers = data.users || [];
    refreshAllViews(selectMonth);
  }

  async function initDashboard() {
    let data;
    try {
      data = await HTF.api("/api/dashboard/bootstrap");
    } catch (err) {
      if (err && err.status === 401) {
        window.location.href = "login.html";
        return;
      }
      console.error("[Dashboard Bootstrap Error]", err);
      HTF.showToast("Gagal memuat data server", (err && err.message) || "Pastikan server Node.js sudah dijalankan ulang.");
      return;
    }

    try {
      session = data.user;
      perms = data.permissions;
      state = normalizeState(data.state);
      staffUsers = data.users || [];

      applyRolePermissionsUI();
      document.getElementById("st-date").value = HTF.todayISO();
      document.getElementById("et-date").value = lastBatchDate;
      document.getElementById("et-code").addEventListener("input", updateLiveCalc);
      refreshAllViews("2026-12");
      switchSection(perms.defaultSection);
    } catch (renderErr) {
      console.error("[Dashboard Render Error]", renderErr);
      HTF.showToast("Terjadi kesalahan tampilan", renderErr.message || "Coba tekan Ctrl+F5 untuk muat ulang halaman.");
    }
  }

  initDashboard();
})();
