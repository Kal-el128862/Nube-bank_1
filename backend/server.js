// API de NubeBanc (nube pública). Node.js 18+.
// - Local: usa CSV en disco (backend/usuarios.csv)
// - Vercel: usa Vercel KV si KV_REST_API_URL está definido
"use strict";

const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

/* =================== Configuración =================== */
const PORT = Number(process.env.PORT) || 8080;
const LEDGER_URL = (process.env.LEDGER_URL || "http://127.0.0.1:5001").replace(/\/+$/, "");
const LEDGER_TOKEN = process.env.LEDGER_TOKEN || "";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const MAX_BODY = 20_000;
const SESSION_MS = 30 * 60 * 1000;
const LOGIN_WINDOW_MS = 60_000;
const LOGIN_MAX = 10;

const USERS_CSV = process.env.USERS_CSV || path.join(__dirname, "usuarios.csv");
const CSV_HEADER = "id,correo,numero,salt,hash,fecha\n";

const USE_KV = Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

const DEMO = { user: "demo", password: "demo123", nombre: "Demo" };

/* =================== Estado en memoria =================== */
const sessions = new Map();
const attempts = new Map();
const writeQueue = [];
let writing = false;

/* =================== Vercel KV (opcional) =================== */
let kv = null;
if (USE_KV) {
  try {
    const { kv: vercelKv } = require("@vercel/kv");
    kv = vercelKv;
    console.log("[api] Usando Vercel KV para persistencia");
  } catch (e) {
    console.warn("[api] @vercel/kv no instalado, usando CSV local");
  }
}
const KV_KEY = "nubebanc:users";

/* =================== Utilidades =================== */
function log(...args) { console.log(new Date().toISOString(), "[api]", ...args); }
function logErr(...args) { console.error(new Date().toISOString(), "[api][err]", ...args); }

function send(res, status, body, extraHeaders) {
  const headers = Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  }, extraHeaders || {});
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > MAX_BODY) { reject(new Error("grande")); req.destroy(); }
    });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new Error("json")); }
    });
    req.on("error", reject);
  });
}

/* =================== Seguridad =================== */
function hashPassword(password, salt) {
  const useSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, useSalt, 32).toString("hex");
  return { salt: useSalt, hash };
}
function verifyPassword(password, salt, expectedHash) {
  const { hash } = hashPassword(password, salt);
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(expectedHash, "hex"));
  } catch { return false; }
}

/* =================== Almacenamiento de usuarios =================== */
function ensureCsv() {
  if (USE_KV) return;
  if (!fs.existsSync(USERS_CSV)) {
    fs.writeFileSync(USERS_CSV, CSV_HEADER, "utf8");
    log("CSV creado:", USERS_CSV);
  }
}
ensureCsv();

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else {
      if (c === '"') inQuotes = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
      else if (c !== "\r") field += c;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function escapeCsv(v) {
  const s = String(v == null ? "" : v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

async function readUsers() {
  if (USE_KV) {
    try {
      const users = await kv.get(KV_KEY);
      return Array.isArray(users) ? users : [];
    } catch (e) {
      logErr("KV get error", e);
      return [];
    }
  }
  ensureCsv();
  const raw = fs.readFileSync(USERS_CSV, "utf8");
  const rows = parseCsv(raw);
  if (!rows.length) return [];
  const header = rows.shift();
  return rows.filter((r) => r.length && r[0]).map((r) => {
    const o = {};
    header.forEach((h, i) => { o[h] = r[i] || ""; });
    return o;
  });
}

async function appendUser(user) {
  if (USE_KV) {
    const users = await readUsers();
    users.push(user);
    await kv.set(KV_KEY, users);
    return;
  }
  return new Promise((resolve, reject) => {
    writeQueue.push({ user, resolve, reject });
    if (writing) return;
    writing = true;
    (async () => {
      while (writeQueue.length) {
        const { user: u, resolve: r, reject: rj } = writeQueue.shift();
        try {
          ensureCsv();
          const tmp = USERS_CSV + ".tmp";
          const line = [u.id, u.correo, u.numero, u.salt, u.hash, u.fecha]
            .map(escapeCsv).join(",") + "\n";
          const current = fs.existsSync(USERS_CSV) ? fs.readFileSync(USERS_CSV) : Buffer.from(CSV_HEADER);
          fs.writeFileSync(tmp, Buffer.concat([current, Buffer.from(line)]));
          fs.renameSync(tmp, USERS_CSV);
          r();
        } catch (e) { rj(e); }
      }
      writing = false;
    })();
  });
}

async function usersToCsv() {
  const users = await readUsers();
  const header = CSV_HEADER.trim();
  const rows = users.map((u) =>
    [u.id, u.correo, u.numero, u.salt, u.hash, u.fecha]
      .map(escapeCsv).join(",")
  );
  return [header, ...rows].join("\n") + "\n";
}

/* =================== Rate limit =================== */
function rateLimit(ip, key) {
  const k = ip + "|" + key;
  const ahora = Date.now();
  const a = attempts.get(k);
  if (!a || ahora - a.desde > LOGIN_WINDOW_MS) {
    attempts.set(k, { n: 1, desde: ahora });
    return false;
  }
  a.n += 1;
  return a.n > LOGIN_MAX;
}

/* =================== Ledger =================== */
async function ledger(path) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 1500);
  try {
    const headers = LEDGER_TOKEN ? { "X-Ledger-Token": LEDGER_TOKEN } : {};
    const r = await fetch(LEDGER_URL + path, { signal: ctl.signal, headers });
    if (!r.ok) throw new Error("ledger " + r.status);
    return { data: await r.json(), origen: "privada" };
  } catch {
    return { data: null, origen: "respaldo" };
  } finally { clearTimeout(timer); }
}

async function ledgerPost(path, body) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 2000);
  try {
    const headers = { "Content-Type": "application/json" };
    if (LEDGER_TOKEN) headers["X-Ledger-Token"] = LEDGER_TOKEN;
    const r = await fetch(LEDGER_URL + path, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error("ledger " + r.status);
    return { data: await r.json(), origen: "privada" };
  } catch (e) {
    return { data: null, origen: "respaldo", error: e.message };
  } finally { clearTimeout(timer); }
}

/* =================== Sesión =================== */
function nuevoToken(user) {
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, { exp: Date.now() + SESSION_MS, user });
  return token;
}
function autenticado(req) {
  const h = req.headers.authorization || "";
  const t = h.startsWith("Bearer ") ? h.slice(7) : "";
  const s = sessions.get(t);
  if (!s) return null;
  if (s.exp < Date.now()) { sessions.delete(t); return null; }
  return s;
}

/* =================== Fallback =================== */
const FALLBACK = {
  accounts: [
    { id: "NOM-0427", nombre: "Cuenta Nómina", saldo: 30350.25 },
    { id: "AHO-1190", nombre: "Ahorro con meta", saldo: 62300.0 },
    { id: "TDC-8812", nombre: "Tarjeta de crédito (deuda)", saldo: -4210.9 },
  ],
  transactions: [
    { fecha: "2026-11-16", concepto: "Café y desayuno", monto: -185.0 },
    { fecha: "2026-11-15", concepto: "Pago de nómina", monto: 14500.0 },
    { fecha: "2026-11-13", concepto: "Servicio de luz", monto: -642.3 },
    { fecha: "2026-11-11", concepto: "Transferencia SPEI recibida", monto: 1200.0 },
    { fecha: "2026-11-09", concepto: "Supermercado", monto: -1893.45 },
    { fecha: "2026-11-06", concepto: "Suscripción de música", monto: -129.0 },
    { fecha: "2026-11-03", concepto: "Pago de nómina", monto: 14500.0 },
  ],
};

/* =================== Validación =================== */
function validarRegistro(b) {
  const id = String(b.id || "").trim();
  const correo = String(b.correo || "").trim().toLowerCase();
  const numero = String(b.numero || "").trim();
  const password = String(b.password || "");
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(id)) return { error: "ID inválido (3-32, alfanumérico, _ . -)" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return { error: "correo inválido" };
  if (!/^\+?\d{10,15}$/.test(numero.replace(/[\s-]/g, ""))) return { error: "número inválido (10-15 dígitos)" };
  if (password.length < 8) return { error: "contraseña debe tener al menos 8 caracteres" };
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return { error: "contraseña debe tener letra y número" };
  return { id, correo, numero, password };
}

function mensualidad(monto, meses, tasaAnual) {
  const i = tasaAnual / 12 / 100;
  if (i === 0) return monto / meses;
  return (monto * i) / (1 - Math.pow(1 + i, -meses));
}

/* =================== Servidor =================== */
async function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  const p = url.pathname;
  const ip = req.socket.remoteAddress || "x";

  if (req.method === "OPTIONS") return send(res, 204, {});

  try {
    if (req.method === "GET" && p === "/api/health") {
      const l = await ledger("/health");
      const users = await readUsers();
      const ledgerOk = l.origen === "privada";
      return send(res, 200, {
        status: "ok",
        api: "nube-publica",
        ledger: ledgerOk ? "conectado" : "sin conexion",
        escritura: ledgerOk ? "habilitada" : "solo-lectura",
        ia: OPENAI_API_KEY ? "configurada" : "sin configurar",
        usuarios: users.length,
        almacenamiento: USE_KV ? "vercel-kv" : "csv-local",
        hora: new Date().toISOString(),
      });
    }

    if (req.method === "POST" && p === "/api/users") {
      if (rateLimit(ip, "register")) return send(res, 429, { error: "demasiados intentos" });
      const b = await readJson(req);
      const v = validarRegistro(b);
      if (v.error) return send(res, 400, { error: v.error });

      const users = await readUsers();
      if (users.some((u) => u.id.toLowerCase() === v.id.toLowerCase()))
        return send(res, 409, { error: "ID ya existe" });
      if (users.some((u) => u.correo.toLowerCase() === v.correo))
        return send(res, 409, { error: "correo ya registrado" });

      const { salt, hash } = hashPassword(v.password);
      await appendUser({
        id: v.id, correo: v.correo, numero: v.numero,
        salt, hash, fecha: new Date().toISOString(),
      });
      log("Usuario registrado:", v.id);
      return send(res, 201, { ok: true, id: v.id });
    }

    if (req.method === "GET" && p === "/api/users/csv") {
      if (!ADMIN_TOKEN) return send(res, 503, { error: "descarga no configurada" });
      const t = (req.headers.authorization || "").replace(/^Bearer /, "");
      if (t !== ADMIN_TOKEN) return send(res, 401, { error: "no autorizado" });
      const csv = await usersToCsv();
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="usuarios_nubebanc.csv"',
        "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      });
      return res.end(csv);
    }

    if (req.method === "POST" && p === "/api/login") {
      if (rateLimit(ip, "login")) return send(res, 429, { error: "demasiados intentos" });
      const b = await readJson(req);
      const user = String(b.user || "");
      const password = String(b.password || "");

      if (user === DEMO.user && password === DEMO.password) {
        const token = nuevoToken(DEMO.user);
        return send(res, 200, { token, nombre: DEMO.nombre, expiraEnMin: 30 });
      }

      const users = await readUsers();
      const found = users.find((u) =>
        u.id.toLowerCase() === user.toLowerCase() &&
        verifyPassword(password, u.salt, u.hash)
      );
      if (!found) return send(res, 401, { error: "credenciales incorrectas" });
      const token = nuevoToken(found.id);
      return send(res, 200, { token, nombre: found.id, expiraEnMin: 30 });
    }

    if (req.method === "POST" && p === "/api/loan/simulate") {
      const b = await readJson(req);
      const monto = Number(b.monto), meses = Number(b.meses);
      const tasa = b.tasaAnual === undefined ? 24 : Number(b.tasaAnual);
      if (!(monto >= 1000 && monto <= 1_000_000) || !Number.isInteger(meses) ||
          meses < 1 || meses > 60 || !(tasa >= 0 && tasa <= 100)) {
        return send(res, 400, { error: "datos fuera de rango" });
      }
      const pago = mensualidad(monto, meses, tasa);
      return send(res, 200, {
        pagoMensual: Math.round(pago * 100) / 100,
        total: Math.round(pago * meses * 100) / 100,
        intereses: Math.round((pago * meses - monto) * 100) / 100,
      });
    }

    if (req.method === "GET" && (p === "/api/accounts" || p === "/api/transactions")) {
      if (!autenticado(req)) return send(res, 401, { error: "no autenticado" });
      const clave = p === "/api/accounts" ? "accounts" : "transactions";
      const l = await ledger("/" + clave);
      return send(res, 200, {
        [clave]: l.data ? l.data[clave] : FALLBACK[clave],
        origen: l.origen,
      });
    }

    if (req.method === "POST" && p === "/api/transactions") {
      if (!autenticado(req)) return send(res, 401, { error: "no autenticado" });
      const b = await readJson(req);

      const concepto = String(b.concepto || "").trim();
      const monto = Number(b.monto);
      const fecha = b.fecha ? String(b.fecha) : new Date().toISOString().slice(0, 10);

      if (!concepto) return send(res, 400, { error: "concepto obligatorio" });
      if (!Number.isFinite(monto) || monto === 0) return send(res, 400, { error: "monto inválido" });
      if (Math.abs(monto) > 1_000_000) return send(res, 400, { error: "monto fuera de rango" });

      const l = await ledgerPost("/transactions", { concepto, monto, fecha });
      if (l.origen === "privada") {
        return send(res, 201, { ok: true, origen: "privada" });
      }
      return send(res, 503, { error: "libro mayor no disponible", origen: "respaldo" });
    }

    if (req.method === "POST" && p === "/api/chat") {
      if (!OPENAI_API_KEY) return send(res, 503, { error: "asistente no configurado" });
      const b = await readJson(req);
      const mensaje = String(b.mensaje || "").slice(0, 2000);
      if (!mensaje) return send(res, 400, { error: "mensaje vacío" });

      const historial = Array.isArray(b.historial) ? b.historial.slice(-6) : [];
      const sys = [
        "Eres Nube, asistente de NubeBanc (banco ficticio, proyecto escolar).",
        "Responde en español, claro y breve (máx. 80 palabras).",
        "Funciones: simulador de crédito; acceso demo (demo/demo123);",
        "crear cuenta (correo, número, ID, contraseña ≥8 con letra y número);",
        "panel con cuentas y movimientos; transferencias y operaciones;",
        "arquitectura híbrida (nube pública + privada).",
        "No inventes funciones. No des consejos financieros reales.",
      ].join(" ");

      const messages = [{ role: "system", content: sys }]
        .concat(historial.map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: String(m.content || "").slice(0, 800),
        })))
        .concat([{ role: "user", content: mensaje }]);

      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + OPENAI_API_KEY,
        },
        body: JSON.stringify({
          model: OPENAI_MODEL,
          messages,
          max_tokens: 300,
          temperature: 0.4,
        }),
      });
      if (!r.ok) {
        logErr("openai", r.status, await r.text());
        return send(res, 502, { error: "fallo del asistente" });
      }
      const data = await r.json();
      const respuesta = data.choices?.[0]?.message?.content || "(sin respuesta)";
      return send(res, 200, { respuesta });
    }

    return send(res, 404, { error: "no encontrado" });
  } catch (e) {
    if (e.message === "json") return send(res, 400, { error: "JSON inválido" });
    if (e.message === "grande") return send(res, 413, { error: "cuerpo demasiado grande" });
    logErr(e);
    return send(res, 500, { error: "error interno" });
  }
}

/* =================== Arranque =================== */
if (require.main === module) {
  const server = http.createServer(handler);
  setInterval(() => {
    const ahora = Date.now();
    for (const [t, s] of sessions) if (s.exp < ahora) sessions.delete(t);
    for (const [k, a] of attempts) if (ahora - a.desde > 5 * 60_000) attempts.delete(k);
  }, 60_000).unref();

  server.listen(PORT, () => {
    log(`API escuchando en :${PORT}`);
    log(`Ledger: ${LEDGER_URL}`);
    log(`Almacenamiento: ${USE_KV ? "Vercel KV" : "CSV local (" + USERS_CSV + ")"}`);
    log(`IA: ${OPENAI_API_KEY ? "configurada" : "sin configurar"}`);
  });

  function shutdown(sig) {
    log("Recibido", sig, "- cerrando…");
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  }
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

module.exports = handler;
