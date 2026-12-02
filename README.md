<div align="center">

# 🏦 NubeBanc

**Banco ficticio con arquitectura de nube híbrida**

Proyecto final del Diplomado Cloud Computing + AWS Cloud Practitioner

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![OpenAI](https://img.shields.io/badge/IA-OpenAI-412991?logo=openai&logoColor=white)](https://openai.com/)
[![License](https://img.shields.io/badge/licencia-académica-blue)]()
[![Sin dependencias](https://img.shields.io/badge/dependencias-0-success)]()

> ⚠️ **NubeBanc es un banco ficticio.** No es una entidad financiera real. No captures datos reales, dinero real ni información personal en esta demo.

</div>

---

## 📖 ¿Qué es NubeBanc?

NubeBanc es una aplicación web que simula un banco en línea con **arquitectura de nube híbrida**:

- El **sitio web** y la **API REST** viven en la **nube pública**.
- El **libro mayor** (donde están los saldos y movimientos) vive en una **nube privada**, aislado de internet.
- Si la nube privada no responde, la API usa **datos de respaldo** y lo informa al usuario.

Incluye **registro de usuarios** con almacenamiento en CSV o Vercel KV, **hash de contraseñas** con `scrypt`, y un **asistente de IA** integrado.

---

## ✨ Características

### 🎨 Frontend
- 🏠 Landing page con hero, servicios, simulador y arquitectura
- 💰 **Simulador de crédito** con cálculo local y remoto
- 🔐 **Login demo** + registro de nuevos usuarios (múltiples)
- 👁️ **Mostrar/ocultar contraseña** en todos los formularios
- 📊 Indicador de **fuerza de contraseña** en tiempo real
- 🎨 Diseño **responsive** y **modo oscuro automático**
- ♿ Accesibilidad con `aria-live`, `role` y foco visible
- 💬 **Asistente de IA** flotante con historial de conversación
- 🔔 Notificaciones tipo **toast**
- 💾 Sesión persistente (`sessionStorage`)
- 🎯 **Skeleton loaders** mientras carga el panel

### ⚙️ Backend (API Node.js)
- 🛣️ Endpoints REST: login, cuentas, movimientos, simulador, usuarios, chat
- 🔒 **Hash de contraseñas** con `scrypt` + salt
- 📝 **Registro de usuarios** persistido en **CSV** (local) o **Vercel KV** (serverless)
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
- ➕ `POST /transactions` para agregar movimientos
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
│   │   ├─ /api/health                │                       │
│   │   ├─ /api/login                 │                       │
│   │   ├─ /api/users                 │                       │
│   │   ├─ /api/accounts              │                       │
│   │   ├─ /api/transactions          │                       │
│   │   ├─ /api/loan/simulate         │                       │
│   │   └─ /api/chat  ─────► OpenAI   │                       │
│   └──────────────┬──────────────────┘                       │
│                  │ HTTP + token (X-Ledger-Token)            │
│                  ▼                                          │
│   ┌─────────────────────────────────┐                       │
│   │   NUBE PRIVADA                  │                       │
│   │   Libro mayor Python (:5001)    │                       │
│   └─────────────────────────────────┘                       │
└─────────────────────────────────────────────────────────────┘
```

**Principios:**
- 🔒 Lo sensible (saldos) nunca se expone directo a internet.
- 🔁 Si la nube privada cae, la API responde con datos de respaldo.
- 🎯 El frontend también tiene datos locales si la API falla.
- 🧩 Cero dependencias externas en local.

---

## 📁 Estructura del proyecto

```
banco-nube/
├── frontend/
│   └── index.html          # Sitio completo (HTML + CSS + JS)
├── backend/
│   ├── server.js           # API REST en Node.js
│   ├── usuarios.csv        # Base de datos local (se crea sola)
│   └── package.json        # (opcional, para @vercel/kv)
├── private-ledger/
│   ├── ledger.py           # Libro mayor en Python
│   └── ledger-data.json    # Persistencia opcional
├── vercel.json
└── README.md
```

---

## 🚀 Cómo correrlo en tu computadora

### Requisitos
- **Node.js 18+**
- **Python 3.10+**
- (Opcional) **API key de OpenAI** para el chat

### Paso 1: Libro mayor (nube privada)

```bash
cd private-ledger
export LEDGER_TOKEN="mi-token-secreto"
export LEDGER_DATA="./ledger-data.json"
python3 ledger.py
```

### Paso 2: API (nube pública)

```bash
cd backend
export PORT=3000
export LEDGER_URL="http://127.0.0.1:5001"
export LEDGER_TOKEN="mi-token-secreto"
export ADMIN_TOKEN="admin-123"
export OPENAI_API_KEY="sk-..."
export ALLOWED_ORIGIN="http://localhost:8080"
node server.js
```

### Paso 3: Frontend

```bash
cd frontend
python3 -m http.server 8080
```

Abre **http://localhost:8080** y entra con **`demo` / `demo123`** o crea tu usuario.

En la sección **Arquitectura**, pon la URL de la API: `http://localhost:3000`.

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
| `POST` | `/api/chat` | ❌ | Chat con IA (proxy a OpenAI) |

### Ejemplos

```bash
# Health
curl http://localhost:3000/api/health

# Registro (puedes hacerlo muchas veces con IDs/correos distintos)
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"id":"juan","correo":"juan@ejemplo.com","numero":"5512345678","password":"secreto123"}'

# Login
curl -X POST http://localhost:3000/api/login \
  -H "Content-Type: application/json" \
  -d '{"user":"demo","password":"demo123"}'
```

---

## 🔐 Variables de entorno

### API (`server.js`)

| Variable | Default | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto |
| `LEDGER_URL` | `http://127.0.0.1:5001` | URL del libro mayor |
| `LEDGER_TOKEN` | — | Token compartido con el ledger |
| `ALLOWED_ORIGIN` | `*` | Origen permitido por CORS |
| `ADMIN_TOKEN` | — | Token para descargar el CSV |
| `OPENAI_API_KEY` | — | Clave de OpenAI |
| `OPENAI_MODEL` | `gpt-4o-mini` | Modelo |
| `USERS_CSV` | `./usuarios.csv` | Ruta del CSV |
| `KV_REST_API_URL` | — | Si está, usa Vercel KV |
| `KV_REST_API_TOKEN` | — | Token de Vercel KV |

### Libro mayor (`ledger.py`)

| Variable | Default | Descripción |
|---|---|---|
| `LEDGER_HOST` | `0.0.0.0` | Interfaz |
| `LEDGER_PORT` | `5001` | Puerto |
| `LEDGER_TOKEN` | — | Exige `X-Ledger-Token` si se define |
| `LEDGER_DATA` | — | Ruta a JSON para persistir |

---

## ☁️ Despliegue en Vercel

### 1. Crea el proyecto en Vercel

Sube el repo a GitHub y conéctalo en Vercel. El `vercel.json` ya está listo.

### 2. Agrega Vercel KV (para que persistan los usuarios)

En el dashboard de Vercel:

1. **Storage → Create Database → KV**
2. Copia las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`
3. Vercel las inyecta automáticamente al proyecto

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

> ⚠️ **Sin Vercel KV**, el CSV se escribe en `/tmp` y **no persiste** entre invocaciones. En ese caso, los usuarios se pierden al reiniciar la función. **Usa Vercel KV para producción.**

### Frontend

Sube `frontend/index.html` a **GitHub Pages**, **Netlify** o **Cloudflare Pages**.

Define `window.NUBEBANC_API` antes del script, o cambia la URL en la sección **Arquitectura** del sitio.

---

## 🎓 Mapa a las 10 sesiones

| Sesión | Dónde se ve |
|---|---|
| **1. Introducción a la nube** | Nube pública, privada e híbrida |
| **2. Desarrollo web 1** | HTML, HTTP/HTTPS, CORS |
| **3. Desarrollo web 2** | CSS y JS; hosting estático |
| **4. APIs REST** | Rutas `/api/*` |
| **5. APIs con backend** | `backend/server.js` |
| **6. Consumo desde navegador** | `fetch` con `AbortController` y fallback |
| **7. Despliegue PaaS** | Vercel + Vercel KV |
| **8. Integración front/back** | Token de sesión y token API↔ledger |
| **9. Virtualización** | (siguiente paso: Dockerfile) |
| **10. Proyecto final** | Seguridad, fiabilidad, bajo costo |

---

## 🧪 Pruebas manuales

- [ ] Login demo (`demo` / `demo123`)
- [ ] Registrar usuario nuevo y loguearse con él
- [ ] Registrar **varios** usuarios con IDs/correos distintos
- [ ] Intentar duplicado → error 409
- [ ] Botón 👁 muestra/oculta contraseña
- [ ] Indicador de fuerza de contraseña cambia
- [ ] Descargar CSV con `ADMIN_TOKEN`
- [ ] Chat IA responde (con API key)
- [ ] Chat IA avisa si no hay API key
- [ ] Detener ledger → panel usa respaldo
- [ ] Recargar → sesión se mantiene

---

## ⚠️ Límites

- 🔸 Un usuario **demo** fijo + todos los registrados.
- 🔸 Sesiones en memoria: si reinicias la API, se pierden los tokens (los usuarios sí persisten).
- 🔸 El CSV es para demo. Para producción usa Vercel KV o una base de datos real.
- 🔸 El chat IA consume tokens de OpenAI.
- 🔸 **No uses datos reales.**

---

## 🛠️ Próximos pasos

- [ ] 🐳 `Dockerfile` + `docker-compose.yml`
- [ ] 🧪 Tests con `node --test` y `unittest`
- [ ] 🚦 Rate limit en `/api/chat`
- [ ] 🌓 Toggle manual de modo oscuro
- [ ] 📥 Exportar movimientos a CSV
- [ ] 🔑 JWT real con firma

---

## 👥 Créditos

Proyecto final del **Diplomado Cloud Computing + AWS Cloud Practitioner**.

Hecho con Node.js, Python, HTML/CSS/JS vanilla y OpenAI API.

<div align="center">

**⭐ Si este proyecto te sirvió, dale una estrella ⭐**

</div>
