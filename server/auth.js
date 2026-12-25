"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const COOKIE_NAME = "htf_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 hari

const ROLE_PERMISSIONS = {
  superadmin: {
    sections: [
      "overview",
      "stock-input", "stock-list",
      "karkas-input", "karkas-list",
      "keuangan-input", "keuangan-rekap",
      "mitra-input", "mitra-list",
      "orders-input", "orders-list",
      "cms-input", "cms-list",
      "users"
    ],
    defaultSection: "overview",
    canWriteStock: true,
    canWriteKarkas: true,
    canEditBilling: true,
    canSeeFinancial: true,
    canWriteMitra: true,
    canWriteOrders: true,
    canWriteCms: true,
    canViewUsers: true,
    canManageUsers: true
  },
  owner: {
    sections: [
      "overview",
      "stock-list",
      "karkas-list",
      "keuangan-rekap",
      "mitra-list",
      "orders-list",
      "cms-list",
      "users"
    ],
    defaultSection: "overview",
    canWriteStock: false,
    canWriteKarkas: false,
    canEditBilling: false,
    canSeeFinancial: true,
    canWriteMitra: false,
    canWriteOrders: false,
    canWriteCms: false,
    canViewUsers: true,
    canManageUsers: false
  },
  admin: {
    sections: [
      "overview",
      "stock-input", "stock-list",
      "karkas-input", "karkas-list",
      "mitra-input", "mitra-list",
      "orders-input", "orders-list"
    ],
    defaultSection: "overview",
    canWriteStock: true,
    canWriteKarkas: true,
    canEditBilling: false,
    canSeeFinancial: false,
    canWriteMitra: true,
    canWriteOrders: true,
    canWriteCms: false,
    canViewUsers: false,
    canManageUsers: false
  },
  bendahara: {
    sections: [
      "overview",
      "keuangan-input", "keuangan-rekap",
      "karkas-list",
      "mitra-list"
    ],
    defaultSection: "keuangan-rekap",
    canWriteStock: false,
    canWriteKarkas: false,
    canEditBilling: true,
    canSeeFinancial: true,
    canWriteMitra: false,
    canWriteOrders: false,
    canWriteCms: false,
    canViewUsers: false,
    canManageUsers: false
  },
  humas: {
    sections: [
      "overview",
      "cms-input", "cms-list"
    ],
    defaultSection: "cms-list",
    canWriteStock: false,
    canWriteKarkas: false,
    canEditBilling: false,
    canSeeFinancial: false,
    canWriteMitra: false,
    canWriteOrders: false,
    canWriteCms: true,
    canViewUsers: false,
    canManageUsers: false
  }
};

function loadEnv(rootDir) {
  const envPath = path.join(rootDir, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  if (!header) return out;
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function signSession(payload, secret) {
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  return data + "." + sig;
}

function verifySession(token, secret) {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const data = parts[0];
  const sig = parts[1];
  const expected = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    if (!ROLE_PERMISSIONS[parsed.role]) return null;
    return parsed;
  } catch {
    return null;
  }
}

function buildSetCookieHeader(token, isSecure) {
  const parts = [
    COOKIE_NAME + "=" + encodeURIComponent(token),
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=" + SESSION_MAX_AGE_SEC
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

function buildClearCookieHeader(isSecure) {
  const parts = [
    COOKIE_NAME + "=",
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0"
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

module.exports = {
  COOKIE_NAME,
  SESSION_MAX_AGE_SEC,
  ROLE_PERMISSIONS,
  loadEnv,
  parseCookies,
  signSession,
  verifySession,
  buildSetCookieHeader,
  buildClearCookieHeader
};
