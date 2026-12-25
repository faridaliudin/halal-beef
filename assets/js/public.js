/* ==========================================================================
   PT Halal Thoyyiban Food — Public Website Interactivity (API-Backed)
   ========================================================================== */

(function () {
  "use strict";

  let articles = [];
  let currentArticleFilter = "all";
  let selectedCutKey = "tenderloin";
  let lastModalOpener = null;

  const beefCuts = {
    kepala: {
      name: "Kepala Sapi (Daging Kepala & Lidah)",
      eng: "Head Meat & Beef Tongue",
      quarter: "Bagian Kepala",
      group: "other",
      desc: "Meliputi daging pipi, cingur, serta lidah sapi yang memiliki tekstur empuk kenyal dan cita rasa gurih khas saat dimasak berbumbu kuat.",
      char: "Kenyal empuk, kaya kolagen, sangat meresap bumbu",
      cook: "Soto daging, semur lidah, sate padang, rujak cingur, tongseng"
    },
    leher: {
      name: "Leher Sapi",
      eng: "Beef Neck",
      quarter: "Bagian Leher",
      group: "other",
      desc: "Berasal dari otot leher sapi yang aktif bekerja sehingga menghasilkan rasa kaldu daging yang sangat kuat dan gurih setelah dimasak perlahan.",
      char: "Serat agak padat, rasa kaldu dalam, lembut bila direbus lama",
      cook: "Rawon, gulai, rendang, semur, kaldu bakso, daging giling"
    },
    sampil: {
      name: "Sampil / Paha Depan",
      eng: "Chuck / Blade",
      quarter: "Bagian Depan (Forequarter)",
      group: "fore",
      desc: "Berasal dari bagian bahu dan punuk depan sapi. Memiliki perpaduan daging dan jaringan ikat yang gurih bila dimasak perlahan.",
      char: "Serat sedang, rasa daging kuat dan juicy",
      cook: "Rendang, gulai, semur, empal gentong, daging giling"
    },
    iga: {
      name: "Iga Sapi",
      eng: "Ribs / Short Ribs",
      quarter: "Bagian Depan (Forequarter)",
      group: "fore",
      desc: "Daging yang menempel di sekitar tulang rusuk sapi, dikenal dengan cita rasa kaldu yang kaya dan tekstur lembut di sekitar tulang.",
      char: "Berlemak sedang, aroma kaldu kuat, empuk bila direbus",
      cook: "Sop iga, sop konro, iga bakar, rawon iga"
    },
    brisket: {
      name: "Sandung Lamur",
      eng: "Brisket",
      quarter: "Bagian Depan (Forequarter)",
      group: "fore",
      desc: "Terletak di bagian dada bawah dengan lapisan lemak gurih yang menyatu dengan serat daging sehingga tidak kering saat dimasak lama.",
      char: "Berlemak gurih, lembut setelah dimasak perlahan",
      cook: "Rawon, soto Betawi, soto daging, asam padeh, smoked brisket"
    },
    sengkel: {
      name: "Sengkel",
      eng: "Beef Shank",
      quarter: "Bagian Depan & Belakang",
      group: "fore",
      desc: "Berasal dari otot bagian atas kaki depan dan belakang sapi. Kaya kolagen alami yang berubah kenyal lembut saat direbus lama.",
      char: "Kaya kolagen, rendah lemak, gurih untuk kuah",
      cook: "Sop daging, soto mie, semur, bakso urat, kaldu kental"
    },
    tenderloin: {
      name: "Has Dalam",
      eng: "Tenderloin",
      quarter: "Bagian Belakang (Hindquarter)",
      group: "hind",
      desc: "Potongan daging paling empuk di bagian tengah belakang punggung sapi. Hampir tidak memiliki otot kerja keras sehingga teksturnya sangat lembut.",
      char: "Sangat empuk, minim lemak, cepat matang",
      cook: "Steak, sate sapi, tumis lada hitam, teriyaki, semur cepat"
    },
    sirloin: {
      name: "Has Luar",
      eng: "Sirloin",
      quarter: "Bagian Belakang (Hindquarter)",
      group: "hind",
      desc: "Terletak di punggung atas bagian belakang dengan lapisan lemak tipis di tepinya yang memberi aroma gurih alami saat dimasak.",
      char: "Empuk, berserat halus, gurih berlemak di tepi",
      cook: "Grill / steak, daging gepuk, bistik, oseng mercon"
    },
    flank: {
      name: "Samcan / Perut",
      eng: "Flank / Short Plate",
      quarter: "Bagian Belakang (Hindquarter)",
      group: "hind",
      desc: "Terletak di area perut bawah sapi dengan serat memanjang dan cita rasa gurih dari lemak tipis berlapis.",
      char: "Serat tegas, gurih berlemak, cocok diiris tipis melawan serat",
      cook: "Sapi lada hitam, teriyaki, rawon, soto, tumis slice"
    },
    paha: {
      name: "Paha Belakang (Gandik & Kelapa)",
      eng: "Topside / Eye Round / Knuckle",
      quarter: "Bagian Belakang (Hindquarter)",
      group: "hind",
      desc: "Bagian daging padat dari paha belakang (Gandik, Penutup, dan Kelapa) yang menjadi pilihan utama masakan tradisional Indonesia.",
      char: "Padat, serat rapi, rendah lemak, tidak mudah hancur",
      cook: "Rendang, dendeng balado, empal, abon sapi, bakso"
    },
    kaki: {
      name: "Kaki Sapi (Kikil & Tunjang)",
      eng: "Beef Feet / Trotters",
      quarter: "Bagian Kaki",
      group: "other",
      desc: "Bagian kaki bawah sapi yang kaya gelatin dan kolagen alami. Menghasilkan tekstur lembut kenyal dan kuah kental yang gurih.",
      char: "Tinggi kolagen & gelatin, tekstur lembut kenyal",
      cook: "Gulai tunjang, soto kikil, lontong kikil, oseng kikil mercon"
    },
    buntut: {
      name: "Buntut Sapi",
      eng: "Oxtail",
      quarter: "Bagian Buntut",
      group: "other",
      desc: "Potongan ekor sapi dengan perpaduan tulang, daging lembut, dan lemak gurih yang menjadi favorit utama untuk masakan berkuah maupun bakar.",
      char: "Daging empuk menempel tulang, kaldu sangat gurih",
      cook: "Sop buntut, buntut bakar madu, buntut goreng, rawon buntut"
    }
  };

  window.toggleMobileMenu = function (forceState) {
    const drawer = document.getElementById("mobile-nav-drawer");
    const btn = document.getElementById("mob-menu-toggle");
    if (!drawer || !btn) return;
    const willOpen = typeof forceState === "boolean" ? forceState : drawer.classList.contains("hidden");
    drawer.classList.toggle("hidden", !willOpen);
    btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
  };

  window.navigatePublic = function (pageId, formTab, preselectJenis) {
    document.querySelectorAll(".pub-page").forEach(function (p) {
      p.classList.remove("active");
    });
    const target = document.getElementById("pub-page-" + pageId);
    if (target) target.classList.add("active");

    document.querySelectorAll(".pub-nav-btn").forEach(function (btn) {
      const active = btn.dataset.page === pageId;
      btn.setAttribute("aria-current", active ? "page" : "false");
      btn.className = active
        ? "pub-nav-btn h-9 px-3.5 rounded-lg bg-[#ECE6D9] text-[#1B1714] font-semibold transition-colors"
        : "pub-nav-btn h-9 px-3.5 rounded-lg text-[#534A41] hover:text-[#1B1714] hover:bg-[#ECE6D9]/60 font-medium transition-colors";
    });

    document.querySelectorAll(".pub-nav-mob").forEach(function (btn) {
      const active = btn.dataset.page === pageId;
      btn.setAttribute("aria-current", active ? "page" : "false");
      btn.className = active
        ? "pub-nav-mob w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold bg-[#7F2020] text-[#F6F3EB]"
        : "pub-nav-mob w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#534A41] hover:bg-[#ECE6D9]";
    });

    if (pageId === "services" && formTab) {
      resetPublicConfirmation();
      selectPubForm(formTab, preselectJenis);
    }

    if (pageId === "about") {
      selectAboutTab(formTab === "galeri" ? "galeri" : "profil");
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.selectAboutTab = function (tab) {
    const btnP = document.getElementById("about-tab-profil");
    const btnG = document.getElementById("about-tab-galeri");
    const panP = document.getElementById("about-panel-profil");
    const panG = document.getElementById("about-panel-galeri");
    if (!btnP || !btnG || !panP || !panG) return;

    const isGaleri = tab === "galeri";
    btnP.setAttribute("aria-selected", isGaleri ? "false" : "true");
    btnG.setAttribute("aria-selected", isGaleri ? "true" : "false");
    btnP.className = isGaleri
      ? "h-10 px-4 rounded-lg text-xs sm:text-sm font-semibold text-[#534A41] hover:text-[#1B1714] transition-colors"
      : "h-10 px-4 rounded-lg text-xs sm:text-sm font-semibold bg-[#7F2020] text-[#F6F3EB] transition-colors";
    btnG.className = isGaleri
      ? "h-10 px-4 rounded-lg text-xs sm:text-sm font-semibold bg-[#7F2020] text-[#F6F3EB] transition-colors"
      : "h-10 px-4 rounded-lg text-xs sm:text-sm font-semibold text-[#534A41] hover:text-[#1B1714] transition-colors";
    panP.classList.toggle("hidden", isGaleri);
    panG.classList.toggle("hidden", !isGaleri);
  };

  window.selectPubForm = function (tab, preselectJenis) {
    const btnF = document.getElementById("pub-tab-fresh");
    const btnM = document.getElementById("pub-tab-mitra");
    const formF = document.getElementById("form-pub-fresh");
    const formM = document.getElementById("form-pub-mitra");
    document.getElementById("pub-confirmation-card").classList.add("hidden");

    if (tab === "fresh") {
      btnF.setAttribute("aria-selected", "true");
      btnM.setAttribute("aria-selected", "false");
      btnF.className = "min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold bg-[#7F2020] text-[#F6F3EB] transition-colors";
      btnM.className = "min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold text-[#534A41] hover:text-[#1B1714] transition-colors";
      formF.classList.remove("hidden");
      formM.classList.add("hidden");
      if (preselectJenis) {
        const selF = document.getElementById("pf-jenis");
        if (Array.from(selF.options).some(function (o) { return o.value === preselectJenis; })) {
          selF.value = preselectJenis;
        }
      }
    } else {
      btnM.setAttribute("aria-selected", "true");
      btnF.setAttribute("aria-selected", "false");
      btnM.className = "min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold bg-[#3A4D34] text-[#F6F3EB] transition-colors";
      btnF.className = "min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold text-[#534A41] hover:text-[#1B1714] transition-colors";
      formM.classList.remove("hidden");
      formF.classList.add("hidden");
      if (preselectJenis) {
        const selM = document.getElementById("pm-jenis");
        if (Array.from(selM.options).some(function (o) { return o.value === preselectJenis; })) {
          selM.value = preselectJenis;
        }
      }
    }
  };

  function showPublicConfirmation(heading, refCode, rows, waText) {
    document.getElementById("form-pub-fresh").classList.add("hidden");
    document.getElementById("form-pub-mitra").classList.add("hidden");
    document.getElementById("selected-cut-chip").classList.add("hidden");
    document.getElementById("conf-heading").textContent = heading;
    document.getElementById("conf-ref").textContent = refCode;
    document.getElementById("conf-summary").innerHTML = rows.map(function (r) {
      return '<div class="flex justify-between gap-4"><dt class="text-[#6C6257]">' + HTF.escapeHtml(r[0]) + '</dt><dd class="font-semibold text-right text-[#1B1714]">' + HTF.escapeHtml(r[1]) + "</dd></div>";
    }).join("");
    document.getElementById("conf-wa-link").href = "https://wa.me/" + HTF.WA_ADMIN_NUMBER + "?text=" + encodeURIComponent(waText);
    document.getElementById("pub-confirmation-card").classList.remove("hidden");
  }

  window.resetPublicConfirmation = function () {
    document.getElementById("pub-confirmation-card").classList.add("hidden");
    const isMitra = document.getElementById("pub-tab-mitra").getAttribute("aria-selected") === "true";
    selectPubForm(isMitra ? "mitra" : "fresh");
  };

  window.clearSelectedCutChip = function () {
    document.getElementById("selected-cut-chip").classList.add("hidden");
    document.getElementById("selected-cut-chip-text").textContent = "";
  };

  window.handlePubFreshSubmit = async function (e) {
    e.preventDefault();
    const nama = document.getElementById("pf-name").value.trim();
    const kontak = document.getElementById("pf-kontak").value.trim();
    const alamat = document.getElementById("pf-alamat").value.trim();
    const jenis = document.getElementById("pf-jenis").value;
    const qty = document.getElementById("pf-qty").value.trim();
    const ket = document.getElementById("pf-ket").value;
    const note = document.getElementById("pf-note").value.trim();
    const kebutuhan = jenis + " — " + qty + (note ? " (" + note + ")" : "");
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;

    try {
      const res = await HTF.api("/api/public/orders", {
        method: "POST",
        body: { nama: nama, kontak: kontak, alamat: alamat, kebutuhan: kebutuhan, ket: ket }
      });
      const refCode = res.ref;
      e.target.reset();
      clearSelectedCutChip();

      const waMsg = "Halo Admin PT Halal Thoyyiban Food,\nRef: " + refCode + "\nNama: " + nama + "\nKontak: " + kontak + "\nKebutuhan: " + kebutuhan + "\nPengambilan: " + ket + "\nAlamat: " + alamat;
      showPublicConfirmation(
        "Pesanan berhasil dicatat ke database RPH",
        refCode,
        [["Nama", nama], ["Kebutuhan", kebutuhan], ["Pengambilan", ket], ["Alamat", alamat]],
        waMsg
      );
      HTF.showToast("Pesanan tersimpan", "Ref " + refCode + " sudah masuk ke Dashboard Admin & Humas.");
    } catch (err) {
      HTF.showToast("Gagal mengirim pesanan", err.message || "Periksa koneksi server.");
    } finally {
      btn.disabled = false;
    }
  };

  window.handlePubMitraSubmit = async function (e) {
    e.preventDefault();
    const nama = document.getElementById("pm-name").value.trim();
    const kontak = document.getElementById("pm-kontak").value.trim();
    const alamat = document.getElementById("pm-alamat").value.trim();
    const jenis = document.getElementById("pm-jenis").value;
    const pesan = document.getElementById("pm-pesan").value.trim() || "-";
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;

    try {
      const res = await HTF.api("/api/public/partnerships", {
        method: "POST",
        body: { nama: nama, kontak: kontak, alamat: alamat, jenis: jenis, pesan: pesan }
      });
      const refCode = res.ref;
      e.target.reset();

      const waMsg = "Halo Manajemen PT Halal Thoyyiban Food,\nRef Kemitraan: " + refCode + "\nCalon Mitra: " + nama + "\nJenis: " + jenis + "\nLokasi Pasar: " + alamat + "\nKontak: " + kontak + "\nPesan: " + pesan;
      showPublicConfirmation(
        "Pengajuan kemitraan tercatat di database RPH",
        refCode,
        [["Calon Mitra", nama], ["Jenis Kemitraan", jenis], ["Lokasi Pasar", alamat], ["Kontak", kontak]],
        waMsg
      );
      HTF.showToast("Pengajuan kemitraan tersimpan", "Ref " + refCode + " tercatat untuk ditindaklanjuti manajemen.");
    } catch (err) {
      HTF.showToast("Gagal mengirim pengajuan", err.message || "Periksa koneksi server.");
    } finally {
      btn.disabled = false;
    }
  };

  // Interactive Beef Cuts
  window.handleSvgKey = function (e, key) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      selectBeefCut(key);
    }
  };

  window.selectBeefCut = function (key) {
    selectedCutKey = key;
    const c = beefCuts[key];
    if (!c) return;
    document.getElementById("cut-quarter-badge").textContent = c.quarter;
    document.getElementById("cut-eng").textContent = c.eng;
    document.getElementById("cut-name").textContent = c.name;
    document.getElementById("cut-desc").textContent = c.desc;
    document.getElementById("cut-char").textContent = c.char;
    document.getElementById("cut-cook").textContent = c.cook;

    document.querySelectorAll(".beef-zone").forEach(function (el) {
      el.style.stroke = "#F6F3EB";
      el.style.strokeWidth = "3";
      el.setAttribute("aria-pressed", "false");
    });

    const activeSvg = document.getElementById("svg-cut-" + key);
    if (activeSvg) {
      activeSvg.style.stroke = "#161210";
      activeSvg.style.strokeWidth = "4.5";
      activeSvg.setAttribute("aria-pressed", "true");
    }
    if (key === "sengkel") {
      const s2 = document.getElementById("svg-cut-sengkel2");
      if (s2) {
        s2.style.stroke = "#161210";
        s2.style.strokeWidth = "4.5";
        s2.setAttribute("aria-pressed", "true");
      }
    }
    if (key === "kaki") {
      ["svg-cut-kaki2", "svg-cut-kaki3", "svg-cut-kaki4"].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) {
          el.style.stroke = "#161210";
          el.style.strokeWidth = "4";
          el.setAttribute("aria-pressed", "true");
        }
      });
    }

    const foreKeys = Object.keys(beefCuts).filter(function (k) { return beefCuts[k].group === "fore"; });
    const hindKeys = Object.keys(beefCuts).filter(function (k) { return beefCuts[k].group === "hind"; });
    const otherKeys = Object.keys(beefCuts).filter(function (k) { return beefCuts[k].group === "other"; });
    const pillBtn = function (k) {
      return '<button type="button" aria-pressed="' + (k === key) + '" onclick="selectBeefCut(\'' + k + '\')" class="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors ' +
        (k === key ? "bg-[#7F2020] text-[#F6F3EB]" : "bg-[#F6F3EB] border hairline text-[#534A41] hover:text-[#1B1714] hover:border-[#1B1714]/30") +
        '">' + HTF.escapeHtml(beefCuts[k].name) + "</button>";
    };

    document.getElementById("beef-cut-pills").innerHTML =
      '<div class="w-full space-y-2.5">' +
        '<div class="flex flex-wrap items-center gap-1.5"><span class="text-xs font-semibold text-[#3A4D34] mr-1">Depan:</span>' + foreKeys.map(pillBtn).join("") + "</div>" +
        '<div class="flex flex-wrap items-center gap-1.5"><span class="text-xs font-semibold text-[#7F2020] mr-1">Belakang:</span>' + hindKeys.map(pillBtn).join("") + "</div>" +
        '<div class="flex flex-wrap items-center gap-1.5"><span class="text-xs font-semibold text-[#534A41] mr-1">Lainnya:</span>' + otherKeys.map(pillBtn).join("") + "</div>" +
      "</div>";
  };

  window.orderSelectedCut = function () {
    const c = beefCuts[selectedCutKey];
    navigatePublic("services", "fresh", "Daging Fresh");
    const noteEl = document.getElementById("pf-note");
    if (noteEl && c) noteEl.value = "Permintaan bagian: " + c.name + " (" + c.eng + ")";
    const chip = document.getElementById("selected-cut-chip");
    document.getElementById("selected-cut-chip-text").textContent = c.name + " (" + c.eng + ")";
    chip.classList.remove("hidden");
    HTF.showToast("Bagian daging dipilih", c.name + " otomatis diisikan pada formulir pemesanan.");
  };

  // Articles from SQLite API
  function renderArticleCard(a) {
    const safeTitle = HTF.escapeHtml(a.title);
    return (
      '<article class="surface-card rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#1B1714]/25 transition-colors">' +
        '<div>' +
          '<div class="h-48 overflow-hidden bg-[#ECE6D9] border-b hairline">' +
            '<img src="' + HTF.escapeHtml(a.image || HTF.DEFAULT_HERO_IMG) + '" alt="' + safeTitle + '" loading="lazy" class="w-full h-full object-cover" />' +
          "</div>" +
          '<div class="p-5 sm:p-6">' +
            '<div class="flex items-center justify-between gap-2 mb-2.5 text-xs">' +
              '<span class="font-semibold ' + (a.cat === "kunjungan" ? "text-[#7F2020]" : "text-[#3A4D34]") + '">' + HTF.escapeHtml(a.catLabel) + "</span>" +
              '<span class="font-mono-num text-[#6C6257] shrink-0">' + HTF.escapeHtml(a.date) + "</span>" +
            "</div>" +
            '<h3 class="font-display text-lg font-semibold text-[#1B1714] leading-snug">' + safeTitle + "</h3>" +
            '<p class="text-sm text-[#534A41] mt-2 leading-relaxed">' + HTF.escapeHtml(a.excerpt) + "</p>" +
          "</div>" +
        "</div>" +
        '<div class="px-5 sm:px-6 pb-5 sm:pb-6">' +
          '<button type="button" onclick="openArticleModal(' + a.id + ', this)" class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7F2020] hover:underline">Baca selengkapnya <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></button>' +
        "</div>" +
      "</article>"
    );
  }

  function renderArticles() {
    const homeGrid = document.getElementById("home-articles-preview");
    if (homeGrid) {
      homeGrid.innerHTML = articles.length
        ? articles.slice(0, 3).map(renderArticleCard).join("")
        : '<p class="col-span-3 text-center text-sm text-[#6C6257] py-10 surface-card rounded-2xl">Belum ada artikel yang ditayangkan.</p>';
    }

    const filteredPub = currentArticleFilter === "all"
      ? articles
      : articles.filter(function (a) { return a.cat === currentArticleFilter; });

    const countEl = document.getElementById("pub-art-count");
    if (countEl) countEl.textContent = filteredPub.length;

    const grid = document.getElementById("articles-grid");
    if (grid) {
      grid.innerHTML = filteredPub.length
        ? filteredPub.map(renderArticleCard).join("")
        : '<div class="col-span-3 text-center text-sm text-[#6C6257] py-12 surface-card rounded-2xl space-y-2"><p>Belum ada artikel tayang di kategori ini.</p><button type="button" onclick="filterArticles(\'all\')" class="text-[#7F2020] font-semibold underline">Tampilkan semua kategori</button></div>';
    }
  }

  async function loadPublicArticles() {
    try {
      const data = await HTF.api("/api/public/articles");
      articles = Array.isArray(data.articles) ? data.articles : [];
    } catch {
      articles = [];
    }
    renderArticles();
  }

  window.filterArticles = function (cat) {
    currentArticleFilter = cat;
    document.querySelectorAll(".acat-btn").forEach(function (btn) {
      btn.className = btn.dataset.acat === cat
        ? "acat-btn h-9 px-4 rounded-lg text-xs font-semibold bg-[#7F2020] text-[#F6F3EB] transition-colors"
        : "acat-btn h-9 px-4 rounded-lg text-xs font-semibold bg-[#FCFBF7] text-[#534A41] border hairline hover:text-[#1B1714] transition-colors";
    });
    renderArticles();
  };

  window.openArticleModal = function (id, openerEl) {
    const a = articles.find(function (x) { return x.id === id; });
    if (!a) return;
    lastModalOpener = openerEl || document.activeElement;
    const imgEl = document.getElementById("am-img");
    imgEl.src = a.image || HTF.DEFAULT_HERO_IMG;
    imgEl.alt = a.title;
    document.getElementById("am-cat").textContent = a.catLabel;
    document.getElementById("am-title").textContent = a.title;
    document.getElementById("am-date").textContent = a.date + " · Tim Humas PT Halal Thoyyiban Food";
    document.getElementById("am-body").textContent = a.body;
    document.getElementById("article-modal").classList.remove("hidden");
    document.getElementById("am-close-btn").focus();
  };

  window.closeArticleModal = function () {
    const modal = document.getElementById("article-modal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    if (lastModalOpener && typeof lastModalOpener.focus === "function") lastModalOpener.focus();
  };

  window.handleModalBackdrop = function (e) {
    if (e.target.id === "article-modal") closeArticleModal();
  };

  document.addEventListener("keydown", function (e) {
    const modal = document.getElementById("article-modal");
    if (e.key === "Escape" && modal && !modal.classList.contains("hidden")) closeArticleModal();
  });

  // Init
  navigatePublic("home");
  selectBeefCut("tenderloin");
  loadPublicArticles();
})();
