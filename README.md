<div align="center">

# 🏦 NubeBanc

**Banco ficticio con arquitectura de nube híbrida**

Proyecto final del Diplomado Cloud Computing + AWS Cloud Practitioner

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![OpenAI](https://img.shields.io/badge/IA-OpenAI-412991?logo=openai&logoColor=white)](https://openai.com/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel&logoColor=white)](https://vercel.com/)
[![License](https://img.shields.io/badge/licencia-académica-blue)]()
[![Sin dependencias](https://img.shields.io/badge/dependencias%20locales-0-success)]()

> ⚠️ **NubeBanc es un banco ficticio.** No es una entidad financiera real. No captures datos reales, dinero real ni información personal en esta demo.

</div>

---

## 📖 ¿Qué es NubeBanc?

NubeBanc es una aplicación web que simula un banco en línea con **arquitectura de nube híbrida**:

- El **sitio web** y la **API REST** viven en la **nube pública**.
- El **libro mayor** (saldos y movimientos) vive en una **nube privada**, aislado de internet.
- Si la nube privada no responde, la API usa **datos de respaldo** y lo informa al usuario.

Incluye **registro de múltiples usuarios**, **transferencias reales** que se guardan en el ledger, **hash de contraseñas** con `scrypt`, y un **asistente de IA** conectado a OpenAI.

---

## ✨ Características

### 🎨 Frontend (8 vistas con navegación por botones)

| Vista | Descripción |
|---|---|
| 🏠 **Inicio** | Hero, servicios y accesos rápidos |
| 📝 **Registro** | Crear cuenta con correo, número, ID y contraseña + 👁 |
| 🔐 **Login** | Acceso demo o con usuario registrado + 👁 |
| 📊 **Panel** | Saldo total, tarjetas de cuentas y últimos movimientos |
| 💸 **Movimientos** | Transferencias reales, resumen ingresos/egresos/balance, historial con filtros |
| 🧮 **Crédito** | Simulador con cuota mensual, total e intereses (vía API) |
| 🏗️ **Arquitectura** | Estado en vivo de frontend, API y ledger |
| 🤖 **Asistente IA** | Chat conectado a `/api/chat` con historial |

**Extras del frontend:**
- 👁️ **Mostrar/ocultar contraseña** en todos los formularios
- 📊 **Barra de fuerza de contraseña** en el registro
- 🎨 **Diseño responsive** y **modo oscuro automático**
- ♿ Accesibilidad con `aria-live`, `role` y foco visible
- 🔔 **Toasts** para notificaciones
- 💾 Sesión persistente (`localStorage`)
- 🎯 **Botón flotante 🤖** para el asistente
- ✨ **Efectos hover** en botones y sugerencias

### ⚙️ Backend (API Node.js)

- 🛣️ Endpoints REST: login, cuentas, movimientos, simulador, usuarios, chat
- 🔒 **Hash de contraseñas** con `scrypt` + salt
- 📝 **Registro de usuarios** persistido en **CSV** (local) o **Vercel KV** (serverless)
- 💸 **`POST /api/transactions`** con proxy al ledger (escritura real)
- 🚦 **Rate limiting** por IP en login y registro
- 🎫 **Tokens de sesión** con expiración (30 min)
- 🛡️ **CORS** configurable
- 🤖 **Proxy a OpenAI** para el chat (la API key nunca llega al navegador)
- 🔁 **Fallback** automático si el ledger no responde
- 🧹 **Graceful shutdown**

### 🐍 Libro mayor (Python)

- 📊 Cálculo de saldos a partir de movimientos
- 💾 **Persistencia opcional** a JSON (`LEDGER_DATA`)
- 🧵 **ThreadingHTTPServer** para peticiones concurrentes
- 🔐 Token compartido con la API (`X-Ledger-Token`)
- ➕ **`POST /transactions`** para agregar movimientos
- 🩺 `GET /health` con versión y conteos

---

## 🏗️ Arquitectura

```
┌─────────────────────────────────────────────────────────────┐
│                     NUBE PÚBLICA                            │
│                                                             │
│   ┌──────────────┐         ┌─────────────────────┐          │
│   │   Navegador  │──HTTPS──│  Sitio estático     │          │
│   └──────┬───────┘         └─────────────────────┘          │
│          │ HTTPS                                            │
│          ▼                                                  │
│   ┌─────────────────────────────────┐                       │
│   │   API Node.js (:3000)           │                       │
│   │   ├─ GET  /api/health           │                       │
│   │   ├─ POST /api/login            │                       │
│   │   ├─ POST /api/users            │                       │
│   │   ├─ GET  /api/users/csv        │                       │
│   │   ├─ GET  /api/accounts         │                       │
│   │   ├─ GET  /api/transactions     │                       │
│   │   ├─ POST /api/transactions     │                       │
│   │   ├─ POST /api/loan/simulate    │                       │
│   │   └─ POST /api/chat  ──► OpenAI │                       │
│   └──────────────┬──────────────────┘                       │
│                  │ HTTP + X-Ledger-Token                    │
│                  ▼                                          │
│   ┌─────────────────────────────────┐                       │
│   │   NUBE PRIVADA                  │                       │
│   │   Libro mayor Python (:5001)    │                       │
│   │   ├─ GET  /health               │                       │
│   │   ├─ GET  /accounts             │                       │
│   │   ├─ GET  /transactions         │                       │
│   │   └─ POST /transactions         │                       │
│   └─────────────────────────────────┘                       │
└─────────────────────────────────────────────────────────────┘
```

**Principios de diseño:**
- 🔒 Lo sensible (saldos) nunca se expone directo a internet.
- 🔁 Si la nube privada cae, la API responde con datos de respaldo.
- 🎯 El frontend también tiene datos locales si la API falla.
- 🧩 Cero dependencias externas en local.

---

## 📁 Estructura del proyecto

```
banco-nube/
├── frontend/
│   └── index.html          # Sitio completo (8 vistas + CSS + JS)
├── backend/
│   ├── server.js           # API REST en Node.js
│   ├── usuarios.csv        # Base de datos local (se crea sola)
│   └── package.json        # (opcional, para @vercel/kv)
├── private-ledger/
│   ├── ledger.py           # Libro mayor en Python
│   └── ledger-data.json    # Persistencia opcional
├── vercel.json             # Configuración de despliegue
└── README.md
```

---

## 🚀 Cómo correrlo en tu computadora

### Requisitos

- **Node.js 18+** (usa `fetch` nativo)
- **Python 3.10+**
- (Opcional) **API key de OpenAI** para el chat IA

### Paso 1: Libro mayor (nube privada)

```bash
cd private-ledger
export LEDGER_TOKEN="mi-token-secreto"
export LEDGER_DATA="./ledger-data.json"
python3 ledger.py
```

Deberías ver:
```
[ledger] INFO Libro mayor escuchando en http://0.0.0.0:5001
```

### Paso 2: API (nube pública)

```bash
cd backend
export PORT=3000
export LEDGER_URL="http://127.0.0.1:5001"
export LEDGER_TOKEN="mi-token-secreto"     # mismo que el ledger
export ADMIN_TOKEN="admin-123"             # para descargar CSV
export OPENAI_API_KEY="sk-..."             # opcional
export ALLOWED_ORIGIN="http://localhost:8080"
node server.js
```

Deberías ver:
```
[api] API escuchando en :3000
[api] Ledger: http://127.0.0.1:5001
[api] Almacenamiento: CSV local (/ruta/backend/usuarios.csv)
[api] IA: configurada
```

### Paso 3: Frontend

```bash
cd frontend
python3 -m http.server 8080
```

Abre **http://localhost:8080** y:

1. Entra con **`demo` / `demo123`** o **crea tu propio usuario**.
2. Ve a **Arquitectura** y pon la URL de la API: `http://localhost:3000`.
3. Los tres puntos deben ponerse **verdes** ✅

---

## 🔌 Endpoints de la API

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `GET` | `/api/health` | ❌ | Estado de la API, ledger, IA y usuarios |
| `POST` | `/api/login` | ❌ | Inicia sesión (demo o usuario registrado) |
| `POST` | `/api/users` | ❌ | Registra un nuevo usuario |
| `GET` | `/api/users/csv` | 🔑 Admin | Descarga el CSV (requiere `ADMIN_TOKEN`) |
| `POST` | `/api/loan/simulate` | ❌ | Simula un crédito |
| `GET` | `/api/accounts` | 🔐 | Cuentas del usuario autenticado |
| `GET` | `/api/transactions` | 🔐 | Movimientos del usuario autenticado |
| `POST` | `/api/transactions` | 🔐 | Registra un nuevo movimiento (proxy al ledger) |
| `POST` | `/api/chat` | ❌ | Chat con IA (proxy a OpenAI) |

### Ejemplos rápidos

```bash
# Health check
curl http://localhost:3000/api/health

# Registro
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"id":"juan","correo":"juan@ejemplo.com","numero":"5512345678","password":"secreto123"}'

# Login
curl -X POST http://localhost:3000/api/login \
  -H "Content-Type: application/json" \
  -d '{"user":"demo","password":"demo123"}'

# Simulador
curl -X POST http://localhost:3000/api/loan/simulate \
  -H "Content-Type: application/json" \
  -d '{"monto":50000,"meses":12,"tasaAnual":24}'

# Registrar movimiento (con token)
curl -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TU_TOKEN" \
  -d '{"concepto":"Pago de servicios","monto":-450}'

# Chat IA
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"mensaje":"¿Cómo uso el simulador?"}'
```

---

## 🔐 Variables de entorno

### API (`server.js`)

| Variable | Default | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto de la API |
| `LEDGER_URL` | `http://127.0.0.1:5001` | URL del libro mayor |
| `LEDGER_TOKEN` | — | Token compartido con el ledger |
| `ALLOWED_ORIGIN` | `*` | Origen permitido por CORS |
| `ADMIN_TOKEN` | — | Token para descargar el CSV |
| `OPENAI_API_KEY` | — | Clave de OpenAI (chat IA) |
| `OPENAI_MODEL` | `gpt-4o-mini` | Modelo a usar |
| `USERS_CSV` | `./usuarios.csv` | Ruta del CSV de usuarios |
| `KV_REST_API_URL` | — | Si está, usa Vercel KV |
| `KV_REST_API_TOKEN` | — | Token de Vercel KV |

### Libro mayor (`ledger.py`)

| Variable | Default | Descripción |
|---|---|---|
| `LEDGER_HOST` | `0.0.0.0` | Interfaz de escucha |
| `LEDGER_PORT` | `5001` | Puerto |
| `LEDGER_TOKEN` | — | Si se define, exige `X-Ledger-Token` |
| `LEDGER_DATA` | — | Ruta a JSON para persistir movimientos |

---

## ☁️ Despliegue en Vercel

### 1. Crea el proyecto en Vercel

Sube el repo a GitHub y conéctalo en Vercel. El `vercel.json` ya está listo.

### 2. Agrega Vercel KV (para persistencia de usuarios)

En el dashboard de Vercel:

1. **Storage → Create Database → KV**
2. Copia las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`
3. Vercel las inyecta automáticamente al proyecto

> ⚠️ **Sin Vercel KV**, el CSV se escribe en `/tmp` y **no persiste** entre invocaciones. Los usuarios se perderían al reiniciar la función. **Usa Vercel KV para producción.**

### 3. Configura las demás variables

En **Settings → Environment Variables**:

| Variable | Valor |
|---|---|
| `LEDGER_URL` | URL de tu ledger expuesto (ej. Cloudflare Tunnel) |
| `LEDGER_TOKEN` | Token compartido |
| `ALLOWED_ORIGIN` | URL de tu frontend |
| `ADMIN_TOKEN` | Un token secreto para descargar el CSV |
| `OPENAI_API_KEY` | Tu clave de OpenAI |

### 4. Despliega

Vercel detecta `vercel.json` y despliega `server.js` como función serverless.

### Frontend

Sube `frontend/index.html` a **GitHub Pages**, **Netlify** o **Cloudflare Pages**.

Define `window.NUBEBANC_API` antes del script, o cambia la URL en la sección **Arquitectura** del sitio.

### Exponer el ledger desde tu PC

```bash
# En la PC donde corre ledger.py
cloudflared tunnel --url http://localhost:5001
# Copia la URL https://xxxx.trycloudflare.com y pégala en LEDGER_URL de la API
```

---

## 🎓 Mapa a las 10 sesiones del diplomado

| Sesión | Dónde se ve |
|---|---|
| **1. Introducción a la nube** | Nube pública, privada e híbrida |
| **2. Desarrollo web 1** | HTML, HTTP/HTTPS, CORS |
| **3. Desarrollo web 2** | CSS, JS, hosting estático |
| **4. APIs REST** | Rutas `/api/*` documentadas |
| **5. APIs con backend** | `backend/server.js` |
| **6. Consumo desde navegador** | `fetch` con `AbortController` y fallback |
| **7. Despliegue PaaS** | Vercel + Vercel KV |
| **8. Integración front/back** | Token de sesión y token API↔ledger |
| **9. Virtualización** | (siguiente paso: Dockerfile) |
| **10. Proyecto final** | Seguridad, fiabilidad, bajo costo |

---

## 🧪 Pruebas manuales sugeridas

- [ ] Login demo (`demo` / `demo123`) funciona
- [ ] Crear usuario nuevo y loguearse con él
- [ ] Registrar **varios** usuarios con IDs/correos distintos
- [ ] Intentar duplicado → error 409
- [ ] Botón 👁 muestra/oculta la contraseña
- [ ] Barra de fuerza de contraseña cambia de color
- [ ] Registrar **depósito** → saldo sube y aparece en historial
- [ ] Registrar **retiro** → saldo baja
- [ ] Registrar **transferencia SPEI** → aparece con concepto
- [ ] Resumen de ingresos/egresos/balance se actualiza
- [ ] Filtros de historial funcionan
- [ ] Simulador de crédito devuelve cuota, total e intereses
- [ ] Chat IA responde (con `OPENAI_API_KEY`)
- [ ] Chat IA avisa si no hay API key
- [ ] Detener ledger → panel usa respaldo
- [ ] Detener ledger → intento de transferencia da error 503
- [ ] Recargar página → sesión se mantiene

---

## ⚠️ Límites de esta versión

- 🔸 Un usuario **demo** fijo además de los registrados.
- 🔸 Las **sesiones viven en memoria**: si reinicias la API, se pierden los tokens (los usuarios del CSV/KV sí persisten).
- 🔸 El **CSV no escala** para producción: usa Vercel KV o una base de datos real si lo necesitas.
- 🔸 El **chat IA** consume tokens de OpenAI: monitorea tu uso.
- 🔸 **No uses datos reales.** Es una demo educativa.

---

## 🛠️ Próximos pasos sugeridos

- [ ] 🐳 `Dockerfile` + `docker-compose.yml` para levantar los 3 servicios con un comando
- [ ] 🧪 Tests con `node --test` y `unittest`
- [ ] 🚦 Rate limit por IP en `/api/chat`
- [ ] 🗄️ Migrar CSV a DynamoDB o Postgres
- [ ] 🌓 Toggle manual de modo oscuro
- [ ] 📥 Exportar movimientos a CSV desde el panel
- [ ] 🔑 JWT real con firma y expiración
- [ ] 🗑️ Eliminar movimientos (DELETE)

---

## 👥 Créditos

Proyecto final del **Diplomado Cloud Computing + AWS Cloud Practitioner**.

Hecho con:
- ☕ Node.js 18+ (sin dependencias locales)
- 🐍 Python 3.10+ (sin dependencias)
- 🎨 HTML, CSS y JavaScript vanilla
- 🤖 OpenAI API (chat IA opcional)
- ☁️ Vercel + Vercel KV (despliegue)

---

<div align="center">

**⭐ Si este proyecto te sirvió, dale una estrella ⭐**

*NubeBanc — porque hasta los bancos ficticios necesitan dos nubes.*

</div>
