// API de NubeBanc (nube pública). Node.js 18+ sin dependencias.
// Habla con el libro mayor en Python (nube privada) y, si no responde,
// usa datos de respaldo para que la página siga funcionando.

const http = require("http");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const LEDGER_URL = (process.env.LEDGER_URL || "http://127.0.0.1:5001").replace(/\/+$/, "");
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const LEDGER_TOKEN = process.env.LEDGER_TOKEN || "";

// Usuario ficticio de demostración
const DEMO = { user: "demo", password: "demo123", nombre: "Demo" };

const sessions = new Map(); // token -> expira (ms)
const SESSION_MS = 30 * 60 * 1000;
const attempts = new Map(); // ip -> { n, desde }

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

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 10_000) {
        reject(new Error("grande"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(new Error("json"));
      }
    });
    req.on("error", reject);
  });
}

async function ledger(path) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 1500);
  try {
    const headers = LEDGER_TOKEN ? { "X-Ledger-Token": LEDGER_TOKEN } : {};
    const r = await fetch(LEDGER_URL + path, { signal: ctl.signal, headers });
    if (!r.ok) throw new Error("ledger " + r.status);
    return { data: await r.json(), origen: "privada" };
  } catch (e) {
    return { data: null, origen: "respaldo" };
  } finally {
    clearTimeout(timer);
  }
}

function autenticado(req) {
  const h = req.headers.authorization || "";
  const t = h.startsWith("Bearer ") ? h.slice(7) : "";
  const exp = sessions.get(t);
  if (!exp || exp < Date.now()) {
    sessions.delete(t);
    return false;
  }
  return true;
}

function limitaLogin(ip) {
  const ahora = Date.now();
  const a = attempts.get(ip);
  if (!a || ahora - a.desde > 60_000) {
    attempts.set(ip, { n: 1, desde: ahora });
    return false;
  }
  a.n += 1;
  return a.n > 10;
}

function mensualidad(monto, meses, tasaAnual) {
  const i = tasaAnual / 12 / 100;
  if (i === 0) return monto / meses;
  return (monto * i) / (1 - Math.pow(1 + i, -meses));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;

  if (req.method === "OPTIONS") return send(res, 204, {});

  try {
    if (req.method === "GET" && path === "/api/health") {
      const l = await ledger("/health");
      return send(res, 200, {
        status: "ok",
        api: "nube-publica",
        ledger: l.origen === "privada" ? "conectado" : "sin conexion",
        hora: new Date().toISOString(),
      });
    }

    if (req.method === "POST" && path === "/api/login") {
      const ip = req.socket.remoteAddress || "x";
      if (limitaLogin(ip)) return send(res, 429, { error: "demasiados intentos" });
      const b = await readJson(req);
      const ok = typeof b.user === "string" && typeof b.password === "string" &&
        b.user === DEMO.user && b.password === DEMO.password;
      if (!ok) return send(res, 401, { error: "credenciales incorrectas" });
      const token = crypto.randomBytes(24).toString("hex");
      sessions.set(token, Date.now() + SESSION_MS);
      return send(res, 200, { token, nombre: DEMO.nombre, expiraEnMin: 30 });
    }

    if (req.method === "POST" && path === "/api/loan/simulate") {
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

    if (req.method === "GET" && (path === "/api/accounts" || path === "/api/transactions")) {
      if (!autenticado(req)) return send(res, 401, { error: "no autenticado" });
      const clave = path === "/api/accounts" ? "accounts" : "transactions";
      const l = await ledger("/" + clave);
      return send(res, 200, { [clave]: l.data ? l.data[clave] : FALLBACK[clave], origen: l.origen });
    }

    return send(res, 404, { error: "no encontrado" });
  } catch (e) {
    if (e.message === "json") return send(res, 400, { error: "JSON inválido" });
    if (e.message === "grande") return send(res, 413, { error: "cuerpo demasiado grande" });
    console.error(e);
    return send(res, 500, { error: "error interno" });
  }
});

server.listen(PORT, () => {
  console.log(`API de NubeBanc escuchando en el puerto ${PORT}`);
  console.log(`Libro mayor: ${LEDGER_URL}`);
});
