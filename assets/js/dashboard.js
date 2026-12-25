/* ==========================================================================
   PT Halal Thoyyiban Food — Sidebar Admin Dashboard Controller (5 Roles RBAC)
   Roles: superadmin | admin | bendahara | humas | owner
   ========================================================================== */

(function () {
  "use strict";

  let session = null;
  let perms = null;
  let state = {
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

  let showFinancial = true;
  let editingCarcassId = null;
  let editingArticleId = null;
  let uploadedArticlePhotoUrl = "";
  let lastBatchDate = HTF.todayISO();

  const SECTION_META = {
    overview: { title: "Ringkasan Operasional", sub: "Ikhtisar data RPH, status pembayaran, dan aktivitas terbaru." },
    "karkas-input": { title: "Input Data Pemotongan", sub: "Pencatatan eartag sapi, berat hidup, dan timbangan karkas belah 4.", group: "karkas" },
    "karkas-list": { title: "Rekap & Daftar Pemotongan", sub: "Filter bulanan, rendemen otomatis, ekspor CSV, dan cetak PDF.", group: "karkas" },
    "keuangan-rekap": { title: "Rekap Keuangan per Mitra", sub: "Ringkasan total tagihan, pembayaran lunas, dan piutang per mitra bandar.", group: "keuangan" },
    "keuangan-transaksi": { title: "Verifikasi Pembayaran", sub: "Kelola status pelunasan tagihan sapi BX dan jasa pemotongan.", group: "keuangan" },
    "mitra-input": { title: "Input Mitra Bandar Baru", sub: "Daftarkan mitra bandar daging dan jadwal pemotongan malam rutin.", group: "mitra" },
    "mitra-list": { title: "Daftar Mitra Bandar", sub: "Direktori mitra bandar terdaftar beserta jadwal dan kontak WA.", group: "mitra" },
    "orders-input": { title: "Input Pesanan Manual", sub: "Catat pesanan daging fresh yang masuk via WhatsApp atau telepon.", group: "orders" },
    "orders-list": { title: "Daftar Pesanan & Kemitraan", sub: "Kelola status pesanan daging fresh dan pengajuan kemitraan bandar.", group: "orders" },
    "cms-input": { title: "Tulis Artikel & Berita", sub: "Buat atau sunting artikel edukasi perdagingan dan dokumentasi kunjungan.", group: "cms" },
    "cms-list": { title: "Daftar Artikel & Berita", sub: "Kelola publikasi tayang, takedown, dan penghapusan artikel website.", group: "cms" },
    users: { title: "Pengguna & Audit Aktivitas", sub: "Daftar 5 akun staf (Super Admin, Admin, Bendahara, Humas, Owner) dan audit log." }
  };

  const MENU_GROUPS = {
    karkas: ["karkas-input", "karkas-list"],
    keuangan: ["keuangan-rekap", "keuangan-transaksi"],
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
    try {
      await HTF.api("/api/auth/logout", { method: "POST" });
    } catch {}
    window.location.href = "login.html";
  };

  window.switchSection = function (sectionId) {
    if (!perms || !perms.sections.includes(sectionId)) {
      sectionId = perms ? perms.defaultSection : "overview";
    }

    document.querySelectorAll(".dash-section").forEach(function (el) {
      el.classList.remove("active");
    });
    const target = document.getElementById("section-" + sectionId);
    if (target) target.classList.add("active");

    // Highlight active link & sublink
    document.querySelectorAll(".sidebar-link, .sidebar-sublink").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.section === sectionId);
    });

    // Mark parent group active & expanded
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

    // Show/hide single nav links
    ["overview", "users"].forEach(function (sec) {
      const btn = document.getElementById("nav-" + sec);
      if (btn) btn.classList.toggle("hidden", !perms.sections.includes(sec));
    });

    // Show/hide grouped sublinks & hide whole group if none allowed
    Object.keys(MENU_GROUPS).forEach(function (gKey) {
      const subs = MENU_GROUPS[gKey];
      let visibleCount = 0;
      subs.forEach(function (sec) {
        const el = document.getElementById("nav-" + sec);
        const allowed = perms.sections.includes(sec);
        if (el) el.classList.toggle("hidden", !allowed);
        if (allowed) visibleCount++;
      });
      const grpEl = document.getElementById("group-" + gKey);
      if (grpEl) grpEl.classList.toggle("hidden", visibleCount === 0);
    });

    document.querySelectorAll(".karkas-write-only").forEach(function (el) {
      el.classList.toggle("hidden", !perms.canWriteKarkas);
    });
    document.querySelectorAll(".mitra-write-only").forEach(function (el) {
      el.classList.toggle("hidden", !perms.canWriteMitra);
    });
    document.querySelectorAll(".orders-write-only").forEach(function (el) {
      el.classList.toggle("hidden", !perms.canWriteOrders);
    });
    document.querySelectorAll(".cms-write-only").forEach(function (el) {
      el.classList.toggle("hidden", !perms.canWriteCms);
    });

    showFinancial = perms.canSeeFinancial;
    const finToggleWrap = document.getElementById("fin-toggle-wrap");
    if (finToggleWrap) finToggleWrap.classList.toggle("hidden", !perms.canSeeFinancial);
  }

  function updateBadges() {
    const unpaidCount = state.karkasData.filter(function (r) { return r.payStatus !== "Lunas"; }).length;
    document.getElementById("badge-karkas").textContent = state.karkasData.length;
    document.getElementById("badge-piutang").textContent = unpaidCount;
    document.getElementById("badge-mitra").textContent = state.mitraList.length;
    document.getElementById("badge-orders").textContent = state.freshOrders.length + state.partnerships.length;
    document.getElementById("badge-cms").textContent = state.articles.length;
  }

  // 1. OVERVIEW
  function renderOverview() {
    const kpiGrid = document.getElementById("overview-kpi-grid");
    const dateEl = document.getElementById("overview-date-label");
    if (dateEl) {
      dateEl.textContent = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    }

    let totalKarkas = 0, totalLive = 0, totalTagihan = 0, totalLunas = 0, totalPiutang = 0;
    state.karkasData.forEach(function (r) {
      totalKarkas += r.dk + r.dkiri + r.bk + r.bkiri;
      totalLive += r.liveWeight;
      const t = r.hargaSapi + r.biayaPotong;
      totalTagihan += t;
      if (r.payStatus === "Lunas") totalLunas += t;
      else totalPiutang += t;
    });
    const avgRend = totalLive > 0 ? ((totalKarkas / totalLive) * 100).toFixed(1) : "0.0";
    const pubArticles = state.articles.filter(function (a) { return a.status === "published"; }).length;
    const openOrders = state.freshOrders.filter(function (o) { return o.status !== "Selesai"; }).length;

    let cards = [];
    if (session.role === "humas") {
      cards = [
        { label: "Artikel Tayang", value: pubArticles + " / " + state.articles.length, sub: "Terpublikasi di website", accent: "text-[#3A4D34]" },
        { label: "Pesanan Fresh Aktif", value: openOrders, sub: "Dari total " + state.freshOrders.length + " pesanan", accent: "text-[#7F2020]" },
        { label: "Pengajuan Kemitraan", value: state.partnerships.length, sub: "Calon mitra bandar masuk", accent: "text-[#1B1714]" },
        { label: "Mitra Bandar Aktif", value: state.mitraList.length, sub: "Terdaftar di jadwal RPH", accent: "text-[#1B1714]" }
      ];
    } else if (session.role === "bendahara") {
      cards = [
        { label: "Total Tagihan Tercatat", value: HTF.formatRp(totalTagihan), sub: state.karkasData.length + " transaksi pemotongan", accent: "text-[#1B1714]" },
        { label: "Total Sudah Lunas", value: HTF.formatRp(totalLunas), sub: "Pembayaran terverifikasi", accent: "text-[#3A4D34]" },
        { label: "Total Piutang / Belum Lunas", value: HTF.formatRp(totalPiutang), sub: state.karkasData.filter(function (x) { return x.payStatus !== "Lunas"; }).length + " tagihan perlu tindak lanjut", accent: "text-[#7F2020]" },
        { label: "Mitra Bandar Terdaftar", value: state.mitraList.length + " mitra", sub: "Aktif potong malam", accent: "text-[#1B1714]" }
      ];
    } else {
      cards = [
        { label: "Total Sapi Terdata", value: state.karkasData.length + " ekor", sub: "Total karkas " + totalKarkas.toFixed(1) + " kg (rendemen " + avgRend + "%)", accent: "text-[#1B1714]" },
        { label: "Tagihan Lunas", value: HTF.formatRp(totalLunas), sub: "Piutang: " + HTF.formatRp(totalPiutang), accent: "text-[#3A4D34]" },
        { label: "Pesanan & Kemitraan", value: state.freshOrders.length + " / " + state.partnerships.length, sub: openOrders + " pesanan perlu diproses", accent: "text-[#7F2020]" },
        { label: "Artikel Tayang", value: pubArticles + " artikel", sub: state.mitraList.length + " mitra bandar terdaftar", accent: "text-[#1B1714]" }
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

    const bxCount = state.karkasData.filter(function (x) { return x.service === "Sapi BX"; }).length;
    const jasaCount = state.karkasData.length - bxCount;
    const lunasCount = state.karkasData.filter(function (x) { return x.payStatus === "Lunas"; }).length;
    const dpCount = state.karkasData.filter(function (x) { return x.payStatus === "DP / Sebagian"; }).length;
    const belumCount = state.karkasData.filter(function (x) { return x.payStatus === "Belum Dibayar"; }).length;
    const total = Math.max(state.karkasData.length, 1);

    const barRow = function (label, count, colorClass) {
      const pct = Math.round((count / total) * 100);
      return (
        '<div class="space-y-1.5">' +
          '<div class="flex items-center justify-between text-xs">' +
            '<span class="font-medium text-[#1B1714]">' + HTF.escapeHtml(label) + "</span>" +
            '<span class="font-mono-num text-[#6C6257]">' + count + " ekor (" + pct + "%)</span>" +
          "</div>" +
          '<div class="h-2.5 w-full rounded-full bg-[#ECE6D9] overflow-hidden">' +
            '<div class="h-full rounded-full ' + colorClass + '" style="width:' + pct + '%"></div>' +
          "</div>" +
        "</div>"
      );
    };

    document.getElementById("overview-breakdown").innerHTML =
      '<div class="space-y-3">' +
        '<p class="text-xs font-semibold text-[#6C6257]">Komposisi Layanan Pemotongan</p>' +
        barRow("Sapi Potong BX (Feedlot)", bxCount, "bg-[#7F2020]") +
        barRow("Jasa Potong Sapi Bawaan Bandar", jasaCount, "bg-[#3A4D34]") +
      "</div>" +
      (perms.canSeeFinancial
        ? '<div class="pt-4 border-t border-[#1B1714]/10 space-y-3">' +
            '<p class="text-xs font-semibold text-[#6C6257]">Status Pembayaran Transaksi</p>' +
            barRow("Lunas", lunasCount, "bg-[#3A4D34]") +
            barRow("DP / Sebagian", dpCount, "bg-[#8A5A19]") +
            barRow("Belum Dibayar", belumCount, "bg-[#7F2020]") +
          "</div>"
        : "");

    const actHtml = state.activityLog.slice(0, 6).map(function (log) {
      return (
        '<div class="py-2.5">' +
          '<p class="font-medium text-[#1B1714]">' + HTF.escapeHtml(log.action) + "</p>" +
          '<p class="text-[11px] text-[#6C6257] mt-0.5">' + HTF.escapeHtml(log.actor) + ' · <span class="font-mono-num">' + HTF.escapeHtml(log.time) + "</span></p>" +
        "</div>"
      );
    }).join("");
    document.getElementById("overview-activity-list").innerHTML = actHtml || '<p class="py-4 text-[#6C6257]">Belum ada aktivitas tercatat.</p>';
  }

  // 2. DATA PEMOTONGAN (INPUT & LIST TERPISAH)
  window.duplicateLastCarcass = function () {
    const latest = state.karkasData[0];
    if (!latest) return;
    document.getElementById("et-date").value = latest.date;
    document.getElementById("et-bandar").value = latest.bandar;
    document.getElementById("et-service").value = latest.service;
    onServiceChange();
    if (latest.service === "Sapi BX") document.getElementById("et-jenis-bx").value = latest.jenis;
    else document.getElementById("et-jenis-manual").value = latest.jenis;
    document.getElementById("et-harga-sapi").value = latest.hargaSapi;
    document.getElementById("et-biaya-potong").value = latest.biayaPotong;
    document.getElementById("et-pay").value = "Belum Dibayar";
    document.getElementById("et-code").focus();
    HTF.showToast("Data terakhir disalin", "Ubah nomor eartag dan hasil timbangan 4 paha.");
  };

  window.onServiceChange = function () {
    const srv = document.getElementById("et-service").value;
    const bxSel = document.getElementById("et-jenis-bx");
    const manIn = document.getElementById("et-jenis-manual");
    const hargaIn = document.getElementById("et-harga-sapi");
    const codeIn = document.getElementById("et-code");
    if (srv === "Jasa Potong Saja") {
      bxSel.classList.add("hidden");
      manIn.classList.remove("hidden");
      manIn.required = true;
      hargaIn.value = 0;
      if (!codeIn.value) codeIn.value = "Sapi Bawaan Bandar";
    } else {
      bxSel.classList.remove("hidden");
      manIn.classList.add("hidden");
      manIn.required = false;
      if (Number(hargaIn.value) === 0) hargaIn.value = 25500000;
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
      warnings.push("Nomor eartag ini sudah pernah tercatat. Pastikan bukan input ganda.");
    }
    if (live > 0 && total > 0 && (rend < 40 || rend > 65)) {
      warnings.push("Rendemen " + rend.toFixed(1) + "% berada di luar rentang wajar (40%–65%). Periksa ulang berat hidup atau timbangan 4 paha.");
    }
    if (warnings.length) {
      warnBox.textContent = warnings.join(" ");
      warnBox.classList.remove("hidden");
    } else {
      warnBox.classList.add("hidden");
    }
  };

  window.handleEartagSubmit = async function (e) {
    e.preventDefault();
    if (!perms.canWriteKarkas) return;
    const srv = document.getElementById("et-service").value;
    const jenis = srv === "Sapi BX"
      ? document.getElementById("et-jenis-bx").value
      : (document.getElementById("et-jenis-manual").value.trim() || "Sapi Lokal");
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
      hargaSapi: parseInt(document.getElementById("et-harga-sapi").value, 10) || 0,
      biayaPotong: parseInt(document.getElementById("et-biaya-potong").value, 10) || 0,
      payStatus: document.getElementById("et-pay").value,
      note: document.getElementById("et-note").value.trim() || "-"
    };

    try {
      if (editingCarcassId) {
        await HTF.api("/api/karkas/" + editingCarcassId, { method: "PUT", body: payload });
        HTF.showToast("Data pemotongan diperbarui", payload.eartag + " disimpan ke database.");
      } else {
        await HTF.api("/api/karkas", { method: "POST", body: payload });
        HTF.showToast("Data pemotongan tersimpan", payload.eartag + " (" + payload.jenis + ") disimpan ke database.");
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
    document.getElementById("et-code").value = r.eartag;
    document.getElementById("et-bandar").value = r.bandar;
    document.getElementById("et-service").value = r.service;
    onServiceChange();
    if (r.service === "Sapi BX") document.getElementById("et-jenis-bx").value = r.jenis;
    else document.getElementById("et-jenis-manual").value = r.jenis;
    document.getElementById("et-live").value = r.liveWeight || "";
    document.getElementById("et-dk").value = r.dk;
    document.getElementById("et-dkiri").value = r.dkiri;
    document.getElementById("et-bk").value = r.bk;
    document.getElementById("et-bkiri").value = r.bkiri;
    document.getElementById("et-harga-sapi").value = r.hargaSapi;
    document.getElementById("et-biaya-potong").value = r.biayaPotong;
    document.getElementById("et-pay").value = r.payStatus;
    document.getElementById("et-note").value = r.note === "-" ? "" : r.note;
    document.getElementById("carcass-form-title").textContent = "Edit Data Pemotongan — " + r.eartag;
    document.getElementById("et-submit-label").textContent = "Perbarui Data";
    document.getElementById("et-cancel-edit").classList.remove("hidden");
    updateLiveCalc();
    switchSection("karkas-input");
  };

  window.cancelCarcassEdit = function () {
    editingCarcassId = null;
    document.getElementById("eartag-form").reset();
    document.getElementById("et-date").value = lastBatchDate;
    document.getElementById("et-harga-sapi").value = 25500000;
    document.getElementById("et-biaya-potong").value = 350000;
    document.getElementById("carcass-form-title").textContent = "Input Data Pemotongan (Eartag & Belah 4)";
    document.getElementById("et-submit-label").textContent = "Simpan Data Pemotongan";
    document.getElementById("et-cancel-edit").classList.add("hidden");
    document.getElementById("et-warning-box").classList.add("hidden");
    onServiceChange();
    updateLiveCalc();
  };

  window.deleteCarcass = async function (id) {
    if (!perms.canWriteKarkas) return;
    const rec = state.karkasData.find(function (x) { return x.id === id; });
    if (!rec) return;
    if (!confirm('Hapus permanen catatan eartag "' + rec.eartag + '"?')) return;
    try {
      await HTF.api("/api/karkas/" + id, { method: "DELETE" });
      HTF.showToast("Data pemotongan dihapus", rec.eartag + " dihapus dari database.");
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal menghapus", err.message);
    }
  };

  window.setPayStatus = async function (id, newStatus) {
    if (!perms.canEditPayment) return;
    const rec = state.karkasData.find(function (x) { return x.id === id; });
    if (!rec) return;
    try {
      await HTF.api("/api/karkas/" + id + "/payment", { method: "PATCH", body: { payStatus: newStatus } });
      HTF.showToast("Status pembayaran diperbarui", rec.eartag + " → " + newStatus);
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal memperbarui status bayar", err.message);
      await reloadBootstrap();
    }
  };

  window.toggleFinancialMode = function () {
    showFinancial = perms.canSeeFinancial && document.getElementById("toggle-financial").checked;
    document.querySelectorAll("#section-karkas-list .fin-col").forEach(function (el) {
      el.classList.toggle("fin-hidden", !showFinancial);
    });
    const kpiGrid = document.getElementById("kpi-grid");
    kpiGrid.classList.toggle("lg:grid-cols-4", showFinancial);
    kpiGrid.classList.toggle("lg:grid-cols-2", !showFinancial);
    renderKarkasTable();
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

  window.resetKarkasFilters = function () {
    document.getElementById("filter-search").value = "";
    document.getElementById("filter-month").value = "all";
    document.getElementById("filter-mitra").value = "all";
    document.getElementById("filter-service").value = "all";
    document.getElementById("filter-jenis").value = "all";
    document.getElementById("filter-pay").value = "all";
    renderKarkasTable();
  };

  function getFilteredKarkas() {
    const q = (document.getElementById("filter-search").value || "").trim().toLowerCase();
    const m = document.getElementById("filter-month").value;
    const mi = document.getElementById("filter-mitra").value;
    const s = document.getElementById("filter-service").value;
    const j = document.getElementById("filter-jenis").value;
    const p = document.getElementById("filter-pay").value;
    return state.karkasData.filter(function (d) {
      const matchQ = !q || [d.eartag, d.bandar, d.jenis, d.note].join(" ").toLowerCase().includes(q);
      return matchQ &&
        (m === "all" || d.date.startsWith(m)) &&
        (mi === "all" || d.bandar === mi) &&
        (s === "all" || d.service === s) &&
        (j === "all" || d.jenis === j) &&
        (!showFinancial || p === "all" || d.payStatus === p);
    });
  }

  window.renderKarkasTable = function () {
    const rows = getFilteredKarkas();
    let totalLive = 0, totalK = 0, totalRp = 0, lunasRp = 0, piutangRp = 0, belumCount = 0;
    rows.forEach(function (r) {
      const k = r.dk + r.dkiri + r.bk + r.bkiri;
      const tagihan = r.hargaSapi + r.biayaPotong;
      totalLive += r.liveWeight;
      totalK += k;
      totalRp += tagihan;
      if (r.payStatus === "Lunas") lunasRp += tagihan;
      else { piutangRp += tagihan; belumCount++; }
    });

    document.getElementById("kpi-ekor").textContent = rows.length;
    document.getElementById("kpi-bobot-hidup").textContent = "Berat hidup: " + totalLive.toLocaleString("id-ID") + " kg";
    document.getElementById("kpi-karkas").textContent = totalK.toFixed(1);
    document.getElementById("kpi-rendemen").textContent = (totalLive > 0 ? (totalK / totalLive) * 100 : 0).toFixed(1) + "%";
    document.getElementById("kpi-total-rp").textContent = HTF.formatRp(totalRp);
    document.getElementById("kpi-lunas-rp").textContent = HTF.formatRp(lunasRp);
    document.getElementById("kpi-piutang-rp").textContent = HTF.formatRp(piutangRp);
    document.getElementById("kpi-belum-count").textContent = belumCount;

    const tbody = document.getElementById("karkas-table-body");
    const colCount = 7 + (showFinancial ? 2 : 0) + (perms.canWriteKarkas ? 1 : 0);
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="py-10 text-center text-[#6C6257]"><p>Belum ada data untuk filter ini.</p><button type="button" onclick="resetKarkasFilters()" class="mt-2 text-[#7F2020] font-semibold underline">Reset semua filter</button></td></tr>';
      return;
    }

    const finHide = showFinancial ? "" : "fin-hidden";
    tbody.innerHTML = rows.map(function (r) {
      const tk = r.dk + r.dkiri + r.bk + r.bkiri;
      const rendNum = r.liveWeight > 0 ? (tk / r.liveWeight) * 100 : 0;
      const rend = r.liveWeight > 0 ? rendNum.toFixed(1) + "%" : "-";
      const rendAlert = r.liveWeight > 0 && (rendNum < 40 || rendNum > 65);
      const payText = r.payStatus === "Lunas" ? "text-[#3A4D34] bg-[#3A4D34]/12" : r.payStatus === "DP / Sebagian" ? "text-[#714912] bg-[#8A5A19]/15" : "text-[#7F2020] bg-[#7F2020]/12";

      return (
        '<tr class="hover:bg-[#FAF9F6] transition-colors">' +
          '<td class="py-3 px-4"><p class="font-mono-num font-semibold text-[#7F2020]">' + HTF.escapeHtml(r.eartag) + '</p><p class="font-mono-num text-[#6C6257] mt-0.5">' + HTF.escapeHtml(r.date) + "</p></td>" +
          '<td class="py-3 px-4 font-semibold text-[#1B1714]">' + HTF.escapeHtml(r.bandar) + "</td>" +
          '<td class="py-3 px-4"><span class="text-[#534A41]">' + HTF.escapeHtml(r.service) + '</span><p class="font-semibold text-[#1B1714] mt-0.5">' + HTF.escapeHtml(r.jenis) + "</p></td>" +
          '<td class="py-3 px-4 text-right font-mono-num text-[#1B1714]">' + (r.liveWeight > 0 ? r.liveWeight + " kg" : "-") + "</td>" +
          '<td class="py-3 px-4 text-center font-mono-num text-[#534A41]">' + r.dk.toFixed(1) + " / " + r.dkiri.toFixed(1) + "</td>" +
          '<td class="py-3 px-4 text-center font-mono-num text-[#534A41]">' + r.bk.toFixed(1) + " / " + r.bkiri.toFixed(1) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num"><p class="font-semibold text-[#7F2020]">' + tk.toFixed(1) + ' kg</p><p class="' + (rendAlert ? "text-[#714912] font-bold" : "text-[#3A4D34]") + ' mt-0.5">' + rend + (rendAlert ? " (!)" : "") + "</p></td>" +
          '<td class="fin-col ' + finHide + ' py-3 px-4 text-right font-mono-num"><p class="font-semibold text-[#1B1714]">' + HTF.formatRp(r.hargaSapi + r.biayaPotong) + '</p><p class="text-[#6C6257] mt-0.5">Sapi ' + HTF.formatRp(r.hargaSapi) + "</p></td>" +
          '<td class="fin-col ' + finHide + ' py-3 px-4 text-center">' + (perms.canEditPayment
            ? '<select aria-label="Status bayar ' + HTF.escapeHtml(r.eartag) + '" onchange="setPayStatus(' + r.id + ', this.value)" class="h-8 px-2 rounded-md text-xs font-semibold border border-[#1B1714]/15 ' + payText + '">' +
                payCycle.map(function (st) { return '<option value="' + st + '" ' + (r.payStatus === st ? "selected" : "") + ">" + st + "</option>"; }).join("") +
              "</select>"
            : '<span class="inline-block px-2.5 py-1 rounded-md text-xs font-semibold ' + payText + '">' + HTF.escapeHtml(r.payStatus) + "</span>"
          ) + "</td>" +
          (perms.canWriteKarkas
            ? '<td class="karkas-write-only no-print py-3 px-4 text-center whitespace-nowrap">' +
                '<button type="button" onclick="editCarcass(' + r.id + ')" class="px-2 py-1 text-xs font-semibold text-[#1B1714] hover:text-[#7F2020] underline">Edit</button>' +
                '<button type="button" onclick="deleteCarcass(' + r.id + ')" class="px-2 py-1 text-xs font-semibold text-[#7F2020] hover:underline">Hapus</button>' +
              "</td>"
            : "") +
        "</tr>"
      );
    }).join("");
  };

  window.exportCSV = function () {
    const rows = getFilteredKarkas();
    const headers = ["Tanggal", "Eartag", "Mitra", "Layanan", "Jenis Sapi", "Berat Hidup", "Depan Kanan", "Depan Kiri", "Belakang Kanan", "Belakang Kiri", "Total Karkas", "Rendemen (%)"];
    if (showFinancial) headers.push("Harga Sapi", "Biaya Potong", "Total Tagihan", "Status Bayar");
    headers.push("Catatan");
    const lines = [headers.join(",")];
    rows.forEach(function (r) {
      const tk = r.dk + r.dkiri + r.bk + r.bkiri;
      const rend = r.liveWeight > 0 ? ((tk / r.liveWeight) * 100).toFixed(1) : "0";
      const cols = [r.date, HTF.safeCsvCell(r.eartag), HTF.safeCsvCell(r.bandar), HTF.safeCsvCell(r.service), HTF.safeCsvCell(r.jenis), r.liveWeight, r.dk, r.dkiri, r.bk, r.bkiri, tk.toFixed(1), rend];
      if (showFinancial) cols.push(r.hargaSapi, r.biayaPotong, r.hargaSapi + r.biayaPotong, HTF.safeCsvCell(r.payStatus));
      cols.push(HTF.safeCsvCell(r.note));
      lines.push(cols.join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rekap-pemotongan-pt-halal-thoyyiban-food.csv";
    a.click();
    URL.revokeObjectURL(url);
    HTF.showToast("Rekap CSV diunduh", "File siap dibuka di Microsoft Excel.");
  };

  // 3. KEUANGAN & TAGIHAN (REKAP & TRANSAKSI TERPISAH)
  window.renderFinanceModule = function () {
    if (!perms.canSeeFinancial) return;
    const statusFilter = document.getElementById("fin-status-filter").value;
    let totalRp = 0, lunasRp = 0, piutangRp = 0, unpaidCnt = 0;
    const byMitra = {};

    state.karkasData.forEach(function (r) {
      const tagihan = r.hargaSapi + r.biayaPotong;
      totalRp += tagihan;
      if (r.payStatus === "Lunas") lunasRp += tagihan;
      else { piutangRp += tagihan; unpaidCnt++; }

      if (!byMitra[r.bandar]) byMitra[r.bandar] = { ekor: 0, total: 0, lunas: 0, piutang: 0 };
      byMitra[r.bandar].ekor++;
      byMitra[r.bandar].total += tagihan;
      if (r.payStatus === "Lunas") byMitra[r.bandar].lunas += tagihan;
      else byMitra[r.bandar].piutang += tagihan;
    });

    document.getElementById("fin-kpi-grid").innerHTML = [
      { l: "Total Nilai Tagihan", v: HTF.formatRp(totalRp), c: "text-[#1B1714]" },
      { l: "Total Pembayaran Lunas", v: HTF.formatRp(lunasRp), c: "text-[#3A4D34]" },
      { l: "Total Piutang / Belum Lunas", v: HTF.formatRp(piutangRp), c: "text-[#7F2020]" },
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
          '<td class="py-3 px-4 text-right font-mono-num text-[#3A4D34]">' + HTF.formatRp(m.lunas) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num font-semibold ' + (m.piutang > 0 ? "text-[#7F2020]" : "text-[#6C6257]") + '">' + HTF.formatRp(m.piutang) + "</td>" +
        "</tr>"
      );
    }).join("");

    const filtered = statusFilter === "all"
      ? state.karkasData
      : state.karkasData.filter(function (r) { return r.payStatus === statusFilter; });

    document.getElementById("fin-transactions-body").innerHTML = filtered.length ? filtered.map(function (r) {
      const payText = r.payStatus === "Lunas" ? "text-[#3A4D34] bg-[#3A4D34]/12" : r.payStatus === "DP / Sebagian" ? "text-[#714912] bg-[#8A5A19]/15" : "text-[#7F2020] bg-[#7F2020]/12";
      return (
        '<tr class="hover:bg-[#FAF9F6]">' +
          '<td class="py-3 px-4"><p class="font-mono-num font-semibold text-[#7F2020]">' + HTF.escapeHtml(r.eartag) + '</p><p class="font-mono-num text-[#6C6257]">' + HTF.escapeHtml(r.date) + "</p></td>" +
          '<td class="py-3 px-4 font-semibold text-[#1B1714]">' + HTF.escapeHtml(r.bandar) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num">' + HTF.formatRp(r.hargaSapi) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num">' + HTF.formatRp(r.biayaPotong) + "</td>" +
          '<td class="py-3 px-4 text-right font-mono-num font-bold text-[#1B1714]">' + HTF.formatRp(r.hargaSapi + r.biayaPotong) + "</td>" +
          '<td class="py-3 px-4 text-center">' +
            '<select aria-label="Ubah status bayar ' + HTF.escapeHtml(r.eartag) + '" onchange="setPayStatus(' + r.id + ', this.value)" class="h-8 px-2 rounded-md text-xs font-semibold border border-[#1B1714]/15 ' + payText + '">' +
              payCycle.map(function (st) { return '<option value="' + st + '" ' + (r.payStatus === st ? "selected" : "") + ">" + st + "</option>"; }).join("") +
            "</select>" +
          "</td>" +
        "</tr>"
      );
    }).join("") : '<tr><td colspan="6" class="py-8 text-center text-[#6C6257]">Tidak ada transaksi untuk status ini.</td></tr>';
  };

  // 4. MITRA BANDAR (INPUT & LIST TERPISAH)
  function renderMitra() {
    document.getElementById("mitra-count-label").textContent = state.mitraList.length;
    document.getElementById("mitra-table-body").innerHTML = state.mitraList.map(function (m) {
      return (
        '<tr class="hover:bg-[#FAF9F6]">' +
          '<td class="py-3 px-4 font-semibold text-[#1B1714]">' + HTF.escapeHtml(m.nama) + "</td>" +
          '<td class="py-3 px-4 font-mono-num font-semibold text-[#7F2020]">' + HTF.escapeHtml(m.jam) + "</td>" +
          '<td class="py-3 px-4 text-[#534A41]">' + HTF.escapeHtml(m.alamat) + "</td>" +
          '<td class="py-3 px-4 font-mono-num text-[#534A41]">' + HTF.escapeHtml(m.wa || "-") + "</td>" +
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

  window.handleAddMitra = async function (e) {
    e.preventDefault();
    if (!perms.canWriteMitra) return;
    const nama = document.getElementById("m-name").value.trim();
    try {
      await HTF.api("/api/mitra", {
        method: "POST",
        body: {
          nama: nama,
          jam: document.getElementById("m-jam").value.trim(),
          alamat: document.getElementById("m-alamat").value.trim(),
          wa: document.getElementById("m-wa").value.trim()
        }
      });
      e.target.reset();
      HTF.showToast("Mitra ditambahkan", nama + " tersimpan di database.");
      await reloadBootstrap();
      switchSection("mitra-list");
    } catch (err) {
      HTF.showToast("Gagal menyimpan mitra", err.message);
    }
  };

  // 5. ORDERS & PARTNERSHIPS (INPUT & LIST TERPISAH)
  window.handleAdminManualOrder = async function (e) {
    e.preventDefault();
    if (!perms.canWriteOrders) return;
    try {
      await HTF.api("/api/orders", {
        method: "POST",
        body: {
          nama: document.getElementById("ao-nama").value.trim(),
          alamat: document.getElementById("ao-alamat").value.trim(),
          kebutuhan: document.getElementById("ao-kebutuhan").value.trim(),
          kontak: document.getElementById("ao-kontak").value.trim(),
          ket: document.getElementById("ao-ket").value,
          status: document.getElementById("ao-status").value
        }
      });
      e.target.reset();
      HTF.showToast("Pesanan manual tersimpan", "Data masuk ke database.");
      await reloadBootstrap();
      switchSection("orders-list");
    } catch (err) {
      HTF.showToast("Gagal menyimpan pesanan", err.message);
    }
  };

  window.setOrderStatus = async function (id, newStatus) {
    if (!perms.canWriteOrders) return;
    try {
      await HTF.api("/api/orders/" + id + "/status", { method: "PATCH", body: { status: newStatus } });
      HTF.showToast("Status pesanan diubah", "Status diperbarui menjadi " + newStatus);
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal mengubah status", err.message);
    }
  };

  window.setPartnerStatus = async function (id, newStatus) {
    if (!perms.canWriteOrders) return;
    try {
      await HTF.api("/api/partnerships/" + id + "/status", { method: "PATCH", body: { status: newStatus } });
      HTF.showToast("Status kemitraan diubah", "Status diperbarui menjadi " + newStatus);
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal mengubah status", err.message);
    }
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
          (perms.canWriteOrders
            ? '<select aria-label="Status pesanan ' + HTF.escapeHtml(o.nama) + '" onchange="setOrderStatus(' + o.id + ', this.value)" class="h-8 px-2.5 rounded-lg border border-[#1B1714]/15 text-xs font-semibold bg-white text-[#1B1714]">' +
                orderStatusCycle.map(function (s) { return '<option value="' + s + '" ' + (o.status === s ? "selected" : "") + ">" + s + "</option>"; }).join("") +
              "</select>"
            : '<span class="px-2.5 py-1 rounded-md bg-[#ECE6D9] text-xs font-semibold">' + HTF.escapeHtml(o.status) + "</span>"
          ) +
        "</div>"
      );
    }).join("") : '<p class="p-6 text-center text-xs text-[#6C6257]">Belum ada pesanan daging fresh.</p>';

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
          (perms.canWriteOrders
            ? '<select aria-label="Status kemitraan ' + HTF.escapeHtml(p.nama) + '" onchange="setPartnerStatus(' + p.id + ', this.value)" class="h-8 px-2.5 rounded-lg border border-[#1B1714]/15 text-xs font-semibold bg-white text-[#1B1714]">' +
                partnerStatusCycle.map(function (s) { return '<option value="' + s + '" ' + (p.status === s ? "selected" : "") + ">" + s + "</option>"; }).join("") +
              "</select>"
            : '<span class="px-2.5 py-1 rounded-md bg-[#ECE6D9] text-xs font-semibold">' + HTF.escapeHtml(p.status) + "</span>"
          ) +
        "</div>"
      );
    }).join("") : '<p class="p-6 text-center text-xs text-[#6C6257]">Belum ada pengajuan kemitraan.</p>';
  }

  // 6. ARTIKEL & BERITA (INPUT & LIST TERPISAH)
  window.handlePhotoPreview = function (e) {
    const errEl = document.getElementById("art-photo-error");
    errEl.classList.add("hidden");
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      errEl.textContent = "File harus berupa gambar (JPG, PNG, atau WebP).";
      errEl.classList.remove("hidden");
      e.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      errEl.textContent = "Ukuran gambar maksimal 5 MB.";
      errEl.classList.remove("hidden");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = async function (ev) {
      try {
        const uploaded = await HTF.api("/api/upload", {
          method: "POST",
          body: { dataUrl: ev.target.result }
        });
        uploadedArticlePhotoUrl = uploaded.url;
        document.getElementById("art-photo-preview").src = uploadedArticlePhotoUrl;
        document.getElementById("art-photo-preview-wrap").classList.remove("hidden");
        HTF.showToast("Foto diunggah", "Tersimpan di folder uploads/ server.");
      } catch (err) {
        errEl.textContent = err.message || "Gagal mengunggah foto ke server.";
        errEl.classList.remove("hidden");
      }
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
        await HTF.api("/api/articles/" + editingArticleId, {
          method: "PUT",
          body: { title: title, cat: cat, status: status, body: body, image: image }
        });
        HTF.showToast("Artikel diperbarui", '"' + title + '" tersimpan.');
      } else {
        await HTF.api("/api/articles", {
          method: "POST",
          body: { title: title, cat: cat, status: status, body: body, image: image }
        });
        HTF.showToast("Artikel disimpan", '"' + title + '" tersimpan dan sinkron ke Website Publik.');
      }
      cancelArticleEdit();
      await reloadBootstrap();
      switchSection("cms-list");
    } catch (err) {
      HTF.showToast("Gagal menyimpan artikel", err.message);
    }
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
    } catch (err) {
      HTF.showToast("Gagal memperbarui artikel", err.message);
    }
  };

  window.deleteArticle = async function (id) {
    if (!perms.canWriteCms) return;
    const a = state.articles.find(function (x) { return x.id === id; });
    if (!a) return;
    if (!confirm('Hapus permanen artikel "' + a.title + '"?')) return;
    try {
      await HTF.api("/api/articles/" + id, { method: "DELETE" });
      HTF.showToast("Artikel dihapus", '"' + a.title + '" dihapus dari database.');
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal menghapus artikel", err.message);
    }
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
                '<span class="inline-flex items-center gap-1.5 font-semibold ' + (isPub ? "text-[#3A4D34]" : "text-[#6C6257]") + '">' +
                  '<span class="w-1.5 h-1.5 rounded-full ' + (isPub ? "bg-[#3A4D34]" : "bg-[#6C6257]") + '"></span>' +
                  (isPub ? "Tayang" : "Takedown") +
                "</span>" +
                '<span class="text-[#6C6257]">·</span>' +
                '<span class="text-[#534A41]">' + HTF.escapeHtml(a.catLabel) + "</span>" +
              "</div>" +
              '<p class="text-sm font-bold text-[#1B1714] mt-0.5 truncate">' + safeTitle + "</p>" +
              '<p class="font-mono-num text-[#6C6257]">' + HTF.escapeHtml(a.date) + "</p>" +
            "</div>" +
          "</div>" +
          (perms.canWriteCms
            ? '<div class="flex items-center gap-1.5 shrink-0">' +
                '<button type="button" onclick="editArticle(' + a.id + ')" class="h-8 px-2.5 rounded-md bg-[#F3F2EE] border border-[#1B1714]/15 font-semibold text-[#1B1714] hover:border-[#1B1714]/35">Edit</button>' +
                '<button type="button" onclick="toggleArticleStatus(' + a.id + ')" class="h-8 px-2.5 rounded-md font-semibold ' + (isPub ? "bg-[#ECE6D9] text-[#7F2020] hover:bg-[#7F2020] hover:text-[#F6F3EB]" : "btn-sage") + '">' + (isPub ? "Takedown" : "Tayangkan") + "</button>" +
                '<button type="button" onclick="deleteArticle(' + a.id + ')" class="h-8 px-2.5 rounded-md font-semibold text-[#7F2020] hover:bg-[#7F2020]/10">Hapus</button>' +
              "</div>"
            : "") +
        "</div>"
      );
    }).join("") : '<p class="p-6 text-center text-xs text-[#6C6257]">Belum ada artikel.</p>';
  }

  // 7. PENGGUNA & AUDIT LOG (SUPER ADMIN & OWNER)
  window.resetUserPassword = async function (userId, username) {
    const newPass = prompt('Masukkan kata sandi baru untuk akun "' + username + '" (minimal 6 karakter):');
    if (!newPass) return;
    if (newPass.length < 6) {
      HTF.showToast("Kata sandi terlalu pendek", "Minimal 6 karakter.");
      return;
    }
    try {
      await HTF.api("/api/users/" + userId + "/password", { method: "PATCH", body: { password: newPass } });
      HTF.showToast("Kata sandi diperbarui", "Password akun " + username + " berhasil diganti.");
      await reloadBootstrap();
    } catch (err) {
      HTF.showToast("Gagal mengganti password", err.message);
    }
  };

  function renderUsersAndAudit() {
    if (!perms.canManageUsers) return;
    document.getElementById("users-table-body").innerHTML = staffUsers.map(function (u) {
      return (
        '<tr class="hover:bg-[#FAF9F6]">' +
          '<td class="py-3 px-4"><p class="font-semibold text-[#1B1714]">' + HTF.escapeHtml(u.fullName) + '</p><p class="text-[#6C6257]">' + HTF.escapeHtml(u.title) + "</p></td>" +
          '<td class="py-3 px-4 font-mono-num text-[#1B1714]">' + HTF.escapeHtml(u.username) + "</td>" +
          '<td class="py-3 px-4"><span class="px-2 py-0.5 rounded-md font-semibold ' + u.badgeClass + '">' + HTF.escapeHtml(u.roleLabel) + "</span></td>" +
          '<td class="py-3 px-4 text-[#534A41]">' + HTF.escapeHtml(u.description) +
            '<div class="mt-1.5"><button type="button" onclick="resetUserPassword(' + u.id + ', \'' + HTF.escapeHtml(u.username) + '\')" class="text-[11px] font-semibold text-[#7F2020] hover:underline">Ubah kata sandi</button></div>' +
          "</td>" +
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
    renderMitra();
    syncDynamicFilters(selectMonth);
    renderKarkasTable();
    renderFinanceModule();
    renderOrdersAndPartnerships();
    renderArticlesAdmin();
    renderUsersAndAudit();
  }

  async function reloadBootstrap(selectMonth) {
    const data = await HTF.api("/api/dashboard/bootstrap");
    session = data.user;
    perms = data.permissions;
    state = data.state;
    staffUsers = data.users || [];
    refreshAllViews(selectMonth);
  }

  async function initDashboard() {
    try {
      const data = await HTF.api("/api/dashboard/bootstrap");
      session = data.user;
      perms = data.permissions;
      state = data.state;
      staffUsers = data.users || [];

      applyRolePermissionsUI();
      document.getElementById("et-date").value = lastBatchDate;
      document.getElementById("et-code").addEventListener("input", updateLiveCalc);
      refreshAllViews("2026-12");
      switchSection(perms.defaultSection);
    } catch (err) {
      window.location.href = "login.html";
    }
  }

  initDashboard();
})();
