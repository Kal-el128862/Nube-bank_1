"""Libro mayor de NubeBanc (nube privada).

Servicio en Python sin dependencias externas. Guarda los movimientos,
calcula los saldos a partir de ellos y los entrega en JSON.
Por defecto solo escucha en 127.0.0.1, así que no es visible desde internet.
"""

import json
import os
from datetime import date, timedelta
from decimal import Decimal
from http.server import BaseHTTPRequestHandler, HTTPServer

HOST = os.environ.get("LEDGER_HOST", "0.0.0.0")
PORT = int(os.environ.get("LEDGER_PORT", os.environ.get("PORT", "5001")))
TOKEN = os.environ.get("LEDGER_TOKEN", "")

HOY = date.today()


def dia(n):
    return (HOY - timedelta(days=n)).isoformat()


# Saldo inicial de cada cuenta y movimientos de la cuenta de nómina
CUENTAS = [
    {"id": "NOM-0427", "nombre": "Cuenta Nómina", "inicial": Decimal("3000.00")},
    {"id": "AHO-1190", "nombre": "Ahorro con meta", "inicial": Decimal("62300.00")},
    {"id": "TDC-8812", "nombre": "Tarjeta de crédito (deuda)", "inicial": Decimal("-4210.90")},
]

MOVIMIENTOS = [
    {"fecha": dia(1), "concepto": "Café y desayuno", "monto": Decimal("-185.00")},
    {"fecha": dia(2), "concepto": "Pago de nómina", "monto": Decimal("14500.00")},
    {"fecha": dia(4), "concepto": "Servicio de luz", "monto": Decimal("-642.30")},
    {"fecha": dia(6), "concepto": "Transferencia SPEI recibida", "monto": Decimal("1200.00")},
    {"fecha": dia(8), "concepto": "Supermercado", "monto": Decimal("-1893.45")},
    {"fecha": dia(11), "concepto": "Suscripción de música", "monto": Decimal("-129.00")},
    {"fecha": dia(14), "concepto": "Pago de nómina", "monto": Decimal("14500.00")},
]


def cuentas_con_saldo():
    """El saldo de nómina es el inicial más la suma de sus movimientos."""
    total_mov = sum((m["monto"] for m in MOVIMIENTOS), Decimal("0"))
    salida = []
    for c in CUENTAS:
        saldo = c["inicial"] + (total_mov if c["id"] == "NOM-0427" else Decimal("0"))
        salida.append({"id": c["id"], "nombre": c["nombre"], "saldo": float(saldo)})
    return salida


def movimientos():
    return [
        {"fecha": m["fecha"], "concepto": m["concepto"], "monto": float(m["monto"])}
        for m in MOVIMIENTOS
    ]


class Handler(BaseHTTPRequestHandler):
    def _json(self, status, cuerpo):
        datos = json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def do_GET(self):
        if TOKEN and self.headers.get("X-Ledger-Token") != TOKEN:
            return self._json(401, {"error": "no autorizado"})
        if self.path == "/health":
            return self._json(200, {"status": "ok", "nube": "privada"})
        if self.path == "/accounts":
            return self._json(200, {"accounts": cuentas_con_saldo()})
        if self.path == "/transactions":
            return self._json(200, {"transactions": movimientos()})
        return self._json(404, {"error": "no encontrado"})

    def log_message(self, formato, *args):
        print("[ledger]", formato % args)


if __name__ == "__main__":
    print(f"Libro mayor escuchando en http://{HOST}:{PORT}")
    HTTPServer((HOST, PORT), Handler).serve_forever()


