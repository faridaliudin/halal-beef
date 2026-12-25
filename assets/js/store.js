/* ==========================================================================
   PT Halal Thoyyiban Food — Shared API Client, Utilities & UI Helpers
   ========================================================================== */

(function (window) {
  "use strict";

  const WA_ADMIN_NUMBER = "6289671276224";
  const DEFAULT_HERO_IMG = "assets/img/brahman-hero.jpg";
  const DEFAULT_CUTS_IMG = "assets/img/beef-cuts.jpg";
  const DEFAULT_PASTURE_IMG = "assets/img/brahman-pasture.jpg";
  const DEFAULT_FEEDLOT_IMG = "assets/img/brahman-feedlot.jpg";

  async function api(endpoint, options) {
    const opts = Object.assign({
      method: "GET",
      credentials: "same-origin",
      headers: {}
    }, options || {});

    if (opts.body && typeof opts.body === "object") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }

    const res = await fetch(endpoint, opts);
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }

    if (!res.ok) {
      const err = new Error(data.error || "Permintaan gagal (HTTP " + res.status + ").");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeCsvCell(val) {
    return '"' + String(val == null ? "" : val).replace(/"/g, '""') + '"';
  }

  function formatRp(n) {
    return "Rp " + Number(n || 0).toLocaleString("id-ID");
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  let toastTimer = null;
  let lastUndoAction = null;
  function showToast(title, msg, onUndo) {
    const t = document.getElementById("toast");
    if (!t) return;
    document.getElementById("toast-title").textContent = title;
    document.getElementById("toast-msg").textContent = msg;
    const undoBtn = document.getElementById("toast-undo-btn");
    lastUndoAction = typeof onUndo === "function" ? onUndo : null;
    if (undoBtn) {
      if (lastUndoAction) {
        undoBtn.classList.remove("hidden");
        undoBtn.onclick = function () {
          if (lastUndoAction) lastUndoAction();
          lastUndoAction = null;
          t.classList.add("hidden");
        };
      } else {
        undoBtn.classList.add("hidden");
      }
    }
    t.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.add("hidden");
    }, lastUndoAction ? 6000 : 3800);
  }

  window.HTF = {
    WA_ADMIN_NUMBER,
    DEFAULT_HERO_IMG,
    DEFAULT_CUTS_IMG,
    DEFAULT_PASTURE_IMG,
    DEFAULT_FEEDLOT_IMG,
    api,
    escapeHtml,
    safeCsvCell,
    formatRp,
    todayISO,
    showToast
  };
})(window);
