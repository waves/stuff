/**
 * Backs up the PDS's per-account key files
 *
 * Copy per-account signing keys in actors/ to keys.sqlite for backup with
 * Litestream. Keys are encrypted by Fly Machines KMS.
 *
 * Commands:
 *     check    tests that KMS is configured properly
 *     sync     encrypts new or changed files into keys.sqlite
 *     restore  decrypts files from keys.sqlite
 *     actors   prints the store.sqlite path of every account
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { text } from "node:stream/consumers";

const DATA_DIR = process.env.PDS_DATA_DIRECTORY || "/pds";
const ACTORS_DIR = path.join(DATA_DIR, "actors");
const KEYS_DB = path.join(DATA_DIR, "keys.sqlite");
const ACCOUNT_DB = path.join(DATA_DIR, "account.sqlite");
const KEK_NAME = process.env.PDS_KEK_NAME;

const utf8 = new TextEncoder();

// TODO: drop once we ship Node 26+
Uint8Array.prototype.toBase64 ??= function () {
  return btoa(String.fromCharCode(...this));
};
Uint8Array.fromBase64 ??= (text) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function kms(name, op, body) {
  const res = await new Promise((resolve, reject) => {
    http
      .request(
        {
          socketPath: "/.fly/api",
          method: "POST",
          path: `/v1/apps/${process.env.FLY_APP_NAME}/secretkeys/${name}/${op}`,
          headers: { "content-type": "application/json" },
        },
        resolve,
      )
      .on("error", reject)
      .end(JSON.stringify(body));
  });

  const response = await text(res);
  if (res.statusCode !== 200) {
    throw new Error(`kms ${op} ${name}: ${res.statusCode} ${response}`);
  }

  return JSON.parse(response);
}

async function encrypt(rel, plaintext) {
  const { ciphertext } = await kms(KEK_NAME, "encrypt", {
    plaintext: plaintext.toBase64(),
    associated_data: utf8.encode(rel).toBase64(),
  });

  return Uint8Array.fromBase64(ciphertext);
}

async function decrypt(name, rel, ciphertext) {
  const { plaintext } = await kms(name, "decrypt", {
    ciphertext: ciphertext.toBase64(),
    associated_data: utf8.encode(rel).toBase64(),
  });

  return Uint8Array.fromBase64(plaintext);
}

function openKeys() {
  const db = new DatabaseSync(KEYS_DB);

  db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS files (
    path TEXT PRIMARY KEY,
    mode INTEGER NOT NULL,
    size INTEGER NOT NULL,
    mtime REAL NOT NULL,
    kek TEXT NOT NULL,
    ciphertext BLOB NOT NULL
) STRICT;
  `);

  return db;
}

function* keyFiles() {
  for (const rel of fs.readdirSync(ACTORS_DIR, { recursive: true })) {
    // assume everything in actors/, except store.sqlite and litestream
    // metadata, is a small, write-once key
    const parts = rel.split(path.sep);
    if (
      parts.some((part) => part.startsWith(".")) ||
      parts.at(-1).startsWith("store.sqlite")
    ) {
      continue;
    }

    const stat = fs.statSync(path.join(ACTORS_DIR, rel));
    if (stat.isFile()) {
      yield [rel, stat];
    }
  }
}

async function check() {
  if (!KEK_NAME) {
    throw new Error("PDS_KEK_NAME is not set");
  }

  const ciphertext = await encrypt(".check", utf8.encode("pdsfly"));
  const plaintext = await decrypt(KEK_NAME, ".check", ciphertext);

  if (new TextDecoder().decode(plaintext) !== "pdsfly") {
    throw new Error(
      `kms round trip with ${KEK_NAME} returned the wrong plaintext`,
    );
  }

  console.log(`keys: ${KEK_NAME} is usable`);
}

async function sync() {
  const db = openKeys();
  const get = db.prepare("SELECT mode, size, mtime FROM files WHERE path = ?");
  const put = db.prepare(
    "INSERT OR REPLACE INTO files (path, mode, size, mtime, kek, ciphertext) VALUES (?, ?, ?, ?, ?, ?)",
  );

  let changed = 0;
  for (const [rel, stat] of keyFiles()) {
    const mode = stat.mode & 0o7777;
    const row = get.get(rel);

    if (
      row?.mode === mode &&
      row.size === stat.size &&
      row.mtime === stat.mtimeMs
    ) {
      continue;
    }

    const plaintext = fs.readFileSync(path.join(ACTORS_DIR, rel));
    put.run(
      rel,
      mode,
      stat.size,
      stat.mtimeMs,
      KEK_NAME,
      await encrypt(rel, plaintext),
    );
    changed++;
  }

  db.close();
  if (changed > 0) {
    console.log(`keys: backed up ${changed} file(s)`);
  }
}

async function restore() {
  const db = openKeys();
  let restored = 0;
  for (const row of db
    .prepare("SELECT path, mode, kek, ciphertext FROM files")
    .all()) {
    const full = path.join(ACTORS_DIR, row.path);
    if (fs.existsSync(full)) {
      continue;
    }

    const plaintext = await decrypt(row.kek, row.path, row.ciphertext);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, plaintext, { mode: row.mode, flag: "wx" });
    restored++;
  }

  db.close();
  console.log(`keys: restored ${restored} file(s)`);
}

function actors() {
  if (!fs.existsSync(ACCOUNT_DB)) {
    return;
  }

  const db = new DatabaseSync(ACCOUNT_DB, { readOnly: true });
  for (const { did } of db.prepare("SELECT did FROM actor").all()) {
    const prefix = createHash("sha256").update(did).digest("hex").slice(0, 2);
    console.log(`${prefix}/${did}/store.sqlite`);
  }

  db.close();
}

const commands = { check, sync, restore, actors };
const command = commands[process.argv[2]];
if (!command) {
  console.error(`usage: keys.mjs ${Object.keys(commands).join("|")}`);
  process.exit(2);
}
await command();
