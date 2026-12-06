// Паролі: PBKDF2-SHA256 (WebCrypto) із випадковою сіллю; у сховищі лишається лише хеш, ніколи сам пароль.
// Якщо WebCrypto недоступний (старий браузер/небезпечний контекст) — запасний варіант: ітерований SHA-256 на чистому JS.
import { store } from "./storage.js";
import { MIN_PASSWORD } from "./config.js";

const ITER = 150_000, FALLBACK_ITER = 20_000;
const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16)));
export const hasSubtle = () => !!(globalThis.crypto && globalThis.crypto.subtle);

// ── запасний SHA-256 ──
const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
export function sha256(bytes) {
  const l = bytes.length, n = (((l + 9 + 63) >> 6) << 6), m = new Uint8Array(n);
  m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(n - 4, (l * 8) >>> 0); dv.setUint32(n - 8, Math.floor((l * 8) / 4294967296));
  const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]), w = new Uint32Array(64);
  const r = (x, c) => (x >>> c) | (x << (32 - c));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const s0 = r(w[i-15],7) ^ r(w[i-15],18) ^ (w[i-15] >>> 3), s1 = r(w[i-2],17) ^ r(w[i-2],19) ^ (w[i-2] >>> 10); w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0; }
    let [a,b,c,d,e,f,g,h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e,6) ^ r(e,11) ^ r(e,25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((r(a,2) ^ r(a,13) ^ r(a,22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32), ov = new DataView(out.buffer); H.forEach((v, i) => ov.setUint32(i * 4, v)); return out;
}
function fallbackHash(password, salt, iter) {
  let cur = sha256(new Uint8Array([...salt, ...enc.encode(password)]));
  for (let i = 0; i < iter; i++) cur = sha256(new Uint8Array([...cur, ...salt]));
  return cur;
}

async function derive(password, salt, iter, algo) {
  if (algo === "pbkdf2") {
    const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, key, 256));
  }
  return fallbackHash(password, salt, iter);
}

export async function makeCredential(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const algo = hasSubtle() ? "pbkdf2" : "sha256x";
  const iter = algo === "pbkdf2" ? ITER : FALLBACK_ITER;
  return { algo, iter, salt: toHex(salt), hash: toHex(await derive(password, salt, iter, algo)) };
}

export async function verifyPassword(password, cred) {
  if (!cred || !/^[0-9a-f]+$/.test(cred.salt || "") || !/^[0-9a-f]{64}$/.test(cred.hash || "")) return false;
  if (cred.algo === "pbkdf2" && !hasSubtle()) return false;
  const got = toHex(await derive(String(password), fromHex(cred.salt), cred.iter, cred.algo));
  let diff = 0; for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ cred.hash.charCodeAt(i); // порівняння без раннього виходу
  return diff === 0;
}

export function validatePassword(pw) {
  const s = String(pw ?? "");
  if (s.length < MIN_PASSWORD) return { ok: false, error: `Пароль занадто короткий (мінімум ${MIN_PASSWORD} символів)` };
  if (s.length > 64) return { ok: false, error: "Пароль занадто довгий (максимум 64 символи)" };
  if (!/\p{L}/u.test(s) || !/\d/.test(s)) return { ok: false, error: "Пароль має містити хоча б одну літеру й одну цифру" };
  return { ok: true };
}

// Захист від підбору: 5 помилок → пауза зростає (30 с, 60 с, ...). Лише клієнтська, але зупиняє випадкове вгадування.
export function lockInfo(name, now = Date.now()) {
  const rec = (store.get("locks", {}) || {})[String(name).toLowerCase()];
  return rec && rec.until > now ? { locked: true, seconds: Math.ceil((rec.until - now) / 1000) } : { locked: false, seconds: 0 };
}
export function registerFail(name, now = Date.now()) {
  const locks = store.get("locks", {}) || {}, k = String(name).toLowerCase().slice(0, 40);
  const rec = locks[k] || { fails: 0, until: 0 };
  rec.fails += 1;
  if (rec.fails % 5 === 0) rec.until = now + 30_000 * (rec.fails / 5);
  locks[k] = rec; store.set("locks", locks);
}
export function clearFails(name) { const locks = store.get("locks", {}) || {}; delete locks[String(name).toLowerCase()]; store.set("locks", locks); }
