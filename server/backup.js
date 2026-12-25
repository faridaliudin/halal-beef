"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { loadEnv } = require("./auth");

const ROOT_DIR = path.resolve(__dirname, "..");
loadEnv(ROOT_DIR);

const dbPath = path.resolve(ROOT_DIR, process.env.DB_PATH || "./data/rph.db");
const backupDir = path.resolve(ROOT_DIR, "./backups");

if (!fs.existsSync(dbPath)) {
  console.error("Database belum ditemukan di:", dbPath);
  process.exit(1);
}

fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const dest = path.join(backupDir, "rph-" + stamp + ".db");
fs.copyFileSync(dbPath, dest);
console.log("Backup berhasil dibuat:", dest);
