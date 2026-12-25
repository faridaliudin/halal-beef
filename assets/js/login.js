/* ==========================================================================
   PT Halal Thoyyiban Food — Staff Login Controller (Server Cookie Auth)
   ========================================================================== */

(function () {
  "use strict";

  window.togglePasswordVisibility = function () {
    const inp = document.getElementById("login-password");
    const btn = document.getElementById("toggle-pass-btn");
    if (!inp) return;
    const isPass = inp.type === "password";
    inp.type = isPass ? "text" : "password";
    btn.setAttribute("aria-label", isPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi");
  };

  window.handleLoginSubmit = async function (e) {
    e.preventDefault();
    const u = document.getElementById("login-username").value.trim();
    const p = document.getElementById("login-password").value;
    const errEl = document.getElementById("login-error");
    const submitBtn = e.target.querySelector('button[type="submit"]');

    if (!u || !p) {
      errEl.textContent = "Harap isi username dan kata sandi terlebih dahulu.";
      errEl.classList.remove("hidden");
      return;
    }

    errEl.classList.add("hidden");
    submitBtn.disabled = true;

    try {
      await HTF.api("/api/auth/login", {
        method: "POST",
        body: { username: u, password: p }
      });
      window.location.href = "dashboard.html";
    } catch (err) {
      errEl.textContent = err.message || "Gagal terhubung ke server. Pastikan server Node.js sudah berjalan.";
      errEl.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
    }
  };
})();
