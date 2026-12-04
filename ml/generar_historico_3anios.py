"""
Generador de histórico simulado de 3 años · Crocanti Chicken
===========================================================
Crea un dataset sintético reproducible (2024-01-01 a 2026-12-02) con:

  - pedidos y detalle compatibles con las tablas de Neon;
  - clientes, repartidores, tiendas y productos del catálogo real;
  - estacionalidad peruana (Fiestas Patrias, Navidad, Semana Santa,
    Día de la Madre, Día del Padre, quincenas);
  - crecimiento año a año e inflación de precios y delivery;
  - estados cerrados (nada queda PENDIENTE ni EN_COCINA);
  - pagos, eventos y predicciones ETA para que Power BI tenga
    minutos reales, error ETA y embudo completos;
  - marca de trazabilidad `origen_datos = 'SIMULADO'`.

Salidas:
  powerbi/datos/historico/*.csv
  powerbi/datos/historico/simulacion_metadata.json
  powerbi/datos/Crocanti_Historico_3Anios.xlsx

Uso:
  python ml/generar_historico_3anios.py
  python ml/generar_historico_3anios.py --desde 2024-01-01 --hasta 2026-12-02
  python ml/generar_historico_3anios.py --semilla 20261203

El cargador a Neon es `scripts/cargar_datos_historicos.js`.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import random
import uuid
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

BASE_DIR = Path(__file__).resolve().parent.parent.parent
SALIDA_CSV = BASE_DIR / "powerbi" / "datos" / "historico"
SALIDA_EXCEL = BASE_DIR / "powerbi" / "datos" / "Crocanti_Historico_3Anios.xlsx"

SEMILLA_POR_DEFECTO = 20261203
DESDE_POR_DEFECTO = date(2024, 1, 1)
HASTA_POR_DEFECTO = date(2026, 12, 2)
NOMBRE_SIMULACION = "historico_3anios_2024_2026"
ZONA_HORARIA = timezone(timedelta(hours=-5))  # America/Lima, sin DST

NOMBRES_DIA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]

# ------------------------------------------------------------------
# Catálogo base 2024 (los precios suben con la inflación simulada).
# id, nombre, categoría, precio 2024, peso de popularidad
# ------------------------------------------------------------------
PRODUCTOS = [
    (1, "Pollo Entero", "Pollo", 25.90, 1.00),
    (2, "1/2 Pollo", "Pollo", 14.50, 1.00),
    (3, "Pechuga x2", "Pollo", 12.00, 0.85),
    (4, "Alitas x6", "Pollo", 10.50, 1.20),
    (5, "Alitas x12", "Pollo", 18.90, 0.80),
    (6, "Piernas x4", "Pollo", 13.50, 0.80),
    (7, "Nuggets x10", "Pollo", 9.90, 1.00),
    (8, "Hamburguesa Pollo", "Pollo", 11.50, 0.90),
    (9, "Combo Familiar", "Combos", 35.90, 0.90),
    (10, "Combo Pareja", "Combos", 22.50, 1.00),
    (11, "Combo Individual", "Combos", 16.90, 1.10),
    (12, "Combo Alitas", "Combos", 24.90, 0.80),
    (13, "Combo Nuggets", "Combos", 15.90, 0.80),
    (14, "Gaseosa 500ml", "Bebidas", 3.50, 1.30),
    (15, "Gaseosa 1.5L", "Bebidas", 7.50, 1.00),
    (16, "Gaseosa 3L", "Bebidas", 12.00, 0.40),
    (17, "Agua Mineral", "Bebidas", 2.50, 0.60),
    (18, "Jugo Natural", "Bebidas", 5.50, 0.70),
    (19, "Helado Vainilla", "Postres", 4.00, 0.60),
    (20, "Helado Chocolate", "Postres", 4.00, 0.60),
    (21, "Brownie", "Postres", 5.50, 0.80),
    (22, "Pie de Manzana", "Postres", 6.00, 0.50),
    (23, "Papas Fritas", "Adicionales", 5.50, 1.00),
    (24, "Papas Grande", "Adicionales", 8.50, 0.80),
    (25, "Ensalada", "Adicionales", 6.50, 0.45),
    (26, "Salsa BBQ", "Adicionales", 1.50, 0.60),
    (27, "Salsa Mayo", "Adicionales", 1.50, 0.60),
    (28, "Pan Adicional", "Adicionales", 1.00, 0.70),
    (29, "Queso Extra", "Adicionales", 2.50, 0.45),
    (30, "Tocino", "Adicionales", 3.50, 0.40),
]
PRODUCTOS_POR_ID = {
    p[0]: {"id": p[0], "nombre": p[1], "categoria": p[2], "precio": p[3], "peso": p[4]}
    for p in PRODUCTOS
}
PRINCIPALES = [p for p in PRODUCTOS_POR_ID.values() if p["categoria"] in ("Pollo", "Combos")]
OTROS = [p for p in PRODUCTOS_POR_ID.values() if p["categoria"] not in ("Pollo", "Combos")]
PROMOCIONABLES = {"Alitas x6", "Combo Familiar", "Brownie"}

TIENDAS = [
    {"id": 1, "nombre": "Tienda Chiclayo Centro", "lat": -6.7714000, "lon": -79.8409000, "radio_km": 5.0},
    {"id": 2, "nombre": "Tienda Chiclayo Norte", "lat": -6.7500000, "lon": -79.8400000, "radio_km": 5.0},
    {"id": 3, "nombre": "Tienda Chiclayo Sur", "lat": -6.7900000, "lon": -79.8400000, "radio_km": 5.0},
]
TIENDA_POR_ID = {t["id"]: t for t in TIENDAS}

DISTRITOS = {
    "CENTRO": ["Cercado", "José Leonardo Ortiz", "La Victoria"],
    "NORTE": ["Pimentel", "Santa Rosa", "Lambayeque"],
    "SUR": ["Monsefú", "Reque", "San José"],
    "OTROS": ["Chiclayo Este", "Picsi", "Túcume"],
}
ZONAS = list(DISTRITOS.keys())
ZONA_PESOS = [0.46, 0.24, 0.22, 0.08]

NOMBRES = [
    "María", "José", "Ana", "Luis", "Carmen", "Carlos", "Rosa", "Jorge",
    "Elena", "Miguel", "Lucía", "Pedro", "Sofía", "Javier", "Valeria",
    "Andrés", "Camila", "Diego", "Daniela", "Fernando", "Patricia",
    "Ricardo", "Gabriela", "Hugo", "Natalia", "Raúl", "Verónica",
    "Sergio", "Paola", "Óscar",
]
APELLIDOS = [
    "García", "Rodríguez", "Martínez", "López", "González", "Pérez",
    "Sánchez", "Ramírez", "Torres", "Flores", "Vásquez", "Díaz",
    "Cruz", "Rojas", "Mendoza", "Castillo", "Ortiz", "Chávez",
    "Quispe", "Ríos", "Vargas", "Córdova", "Herrera", "Silva",
    "Cabrera", "Palacios", "Campos", "Guerrero", "Salazar", "Paredes",
]

PESOS_HORA = [1, 2, 4, 6, 9, 8, 6, 5, 7, 9, 10, 8, 4]  # 10:00 a 22:00
HORAS = list(range(10, 23))
PESOS_DIA = [0.90, 0.86, 0.90, 0.98, 1.16, 1.30, 1.22]  # lunes a domingo
PESOS_MES = [1.05, 1.02, 0.98, 1.00, 1.06, 1.04, 1.12, 1.00, 0.97, 1.00, 1.03, 1.15]
BASE_POR_ANIO = {2024: 23.0, 2025: 27.0, 2026: 30.0}
FACTOR_PRECIO = {2024: 1.00, 2025: 1.06, 2026: 1.11}
DELIVERY_POR_ANIO = {2024: 5.00, 2025: 5.50, 2026: 6.00}
SIGMA_ETA = {2024: 5.2, 2025: 4.1, 2026: 3.2}
MODELO_ETA = "sim_eta_v1"


def redondear(valor: float) -> float:
    return round(float(valor) + 1e-9, 2)


def precio_anio(precio_base: float, anio: int) -> float:
    return redondear(precio_base * FACTOR_PRECIO.get(anio, 1.0))


def pascua(anio: int) -> date:
    """Algoritmo gregoriano anónimo para el Domingo de Pascua."""
    a = anio % 19
    b = anio // 100
    c = anio % 100
    d = b // 4
    e = b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i = c // 4
    k = c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    mes = (h + l - 7 * m + 114) // 31
    dia = ((h + l - 7 * m + 114) % 31) + 1
    return date(anio, mes, dia)


def fechas_especiales(anio: int) -> dict[date, float]:
    especiales: dict[date, float] = {}
    p = pascua(anio)
    for delta, factor in [(-3, 1.25), (-2, 1.40), (-1, 1.45), (0, 1.20)]:
        especiales[p + timedelta(days=delta)] = factor
    # Día de la Madre: segundo domingo de mayo.
    mayo = date(anio, 5, 1)
    domingos = [mayo + timedelta(days=d) for d in range(31) if (mayo + timedelta(days=d)).weekday() == 6]
    especiales[domingos[1]] = 1.45
    # Día del Padre: tercer domingo de junio.
    junio = date(anio, 6, 1)
    domingos = [junio + timedelta(days=d) for d in range(30) if (junio + timedelta(days=d)).weekday() == 6]
    especiales[domingos[2]] = 1.35
    for dia, factor in {
        (1, 1): 1.25,
        (5, 1): 1.10,
        (6, 29): 1.15,
        (7, 28): 1.55,
        (7, 29): 1.50,
        (8, 30): 1.15,
        (10, 8): 1.10,
        (11, 1): 1.12,
        (11, 2): 1.10,
        (12, 23): 1.20,
        (12, 24): 1.45,
        (12, 25): 1.40,
        (12, 31): 1.50,
    }.items():
        especiales[date(anio, dia[0], dia[1])] = factor
    return especiales


def factor_demanda(dia: date, especiales: dict[date, float]) -> float:
    factor = PESOS_DIA[dia.weekday()] * PESOS_MES[dia.month - 1]
    factor *= especiales.get(dia, 1.0)
    if dia.day in (14, 15, 16, 30, 31):
        factor *= 1.10
    # Crecimiento suave dentro del año.
    factor *= 1.0 + 0.05 * (dia.timetuple().tm_yday / 365.0)
    return factor


def crear_clientes(rng: random.Random) -> list[dict]:
    clientes = []
    combinaciones = [(n, a) for n in NOMBRES for a in APELLIDOS]
    rng.shuffle(combinaciones)
    for i in range(1, 541):
        nombre, apellido = combinaciones[i - 1]
        zona = rng.choices(ZONAS, weights=ZONA_PESOS)[0]
        distrito = rng.choice(DISTRITOS[zona])
        if i <= 300:
            base = date(2022, 1, 1)
            registro = base + timedelta(days=rng.randint(0, 729))
        elif i <= 420:
            registro = date(2024, 1, 1) + timedelta(days=rng.randint(0, 365))
        elif i <= 480:
            registro = date(2025, 1, 1) + timedelta(days=rng.randint(0, 364))
        else:
            registro = date(2026, 1, 1) + timedelta(days=rng.randint(0, 300))
        clientes.append({
            "id": f"CLI-{i:04d}",
            "nombre": f"{nombre} {apellido}",
            "correo": f"cliente.sim.{i:04d}@crocanti.pe",
            "telefono": f"9{rng.randint(10000000, 99999999)}",
            "distrito": distrito,
            "zona": zona,
            "fecha_registro": registro,
            "peso_compra": rng.paretovariate(1.7),
            "direccion": f"{rng.choice(['Calle', 'Av.', 'Jr.'])} {rng.randint(1, 40)} "
                         f"#{rng.randint(10, 980)}, {distrito}",
        })
    return clientes


def crear_repartidores() -> list[dict]:
    repartidores = []
    for i in range(1, 13):
        repartidores.append({
            "id": i,
            "nombre": f"{NOMBRES[(i * 3) % len(NOMBRES)]} {APELLIDOS[(i * 5) % len(APELLIDOS)]}",
            "correo": f"repartidor.sim.{i:02d}@crocanti.pe",
            "telefono": f"9{80000000 + i * 111111}",
            "zona": ZONAS[(i - 1) % len(ZONAS)],
            "vehiculo": "Moto" if i % 3 else "Bicicleta",
            "turno": "Mañana" if i <= 4 else ("Tarde" if i <= 8 else "Noche"),
        })
    return repartidores


def elegir_cliente(clientes: list[dict], dia: date, rng: random.Random) -> dict:
    elegibles = [c for c in clientes if c["fecha_registro"] <= dia]
    if not elegibles:
        elegibles = [c for c in clientes if c["fecha_registro"] <= date(2024, 1, 2)]
    return rng.choices(elegibles, weights=[c["peso_compra"] for c in elegibles])[0]


def elegir_items(rng: random.Random) -> list[dict]:
    elegidos: dict[int, int] = {}
    for _ in range(rng.randint(1, 4)):
        ya_tiene_principal = any(PRODUCTOS_POR_ID[pid]["categoria"] in ("Pollo", "Combos") for pid in elegidos)
        pool = PRINCIPALES if (rng.random() < 0.55 and not ya_tiene_principal) else OTROS
        producto = rng.choices(pool, weights=[p["peso"] for p in pool])[0]
        cantidad = 1 if producto["categoria"] == "Combos" else rng.choices([1, 2, 3], weights=[0.70, 0.25, 0.05])[0]
        elegidos[producto["id"]] = elegidos.get(producto["id"], 0) + cantidad
    if not any(PRODUCTOS_POR_ID[pid]["categoria"] in ("Pollo", "Combos") for pid in elegidos):
        producto = rng.choice(PRINCIPALES)
        elegidos[producto["id"]] = elegidos.get(producto["id"], 0) + 1
    return [{"producto": PRODUCTOS_POR_ID[pid], "cantidad": cantidad} for pid, cantidad in elegidos.items()]


def elegir_tienda(zona: str, rng: random.Random) -> dict:
    if zona == "CENTRO" and rng.random() < 0.82:
        return TIENDA_POR_ID[1]
    if zona == "NORTE" and rng.random() < 0.72:
        return TIENDA_POR_ID[2]
    if zona == "SUR" and rng.random() < 0.70:
        return TIENDA_POR_ID[3]
    return rng.choice(TIENDAS)


def desplazar_coordenadas(lat: float, lon: float, km: float, rng: random.Random) -> tuple[float, float]:
    angulo = rng.uniform(0, 2 * math.pi)
    dlat = (km * math.cos(angulo)) / 110.574
    dlon = (km * math.sin(angulo)) / (111.320 * math.cos(math.radians(lat)))
    return round(lat + dlat, 7), round(lon + dlon, 7)


def crear_ordenes(
    clientes: list[dict],
    repartidores: list[dict],
    desde: date,
    hasta: date,
    semilla: int,
    rng: random.Random,
) -> tuple[list[dict], list[dict], list[dict], list[dict], list[dict]]:
    ordenes: list[dict] = []
    detalles: list[dict] = []
    eventos: list[dict] = []
    pagos: list[dict] = []
    etas: list[dict] = []

    pedido_id = 1
    detalle_id = 1
    dia = desde

    while dia <= hasta:
        especiales = fechas_especiales(dia.year)
        base = BASE_POR_ANIO.get(dia.year, 30.0)
        if dia.weekday() >= 4:
            base *= 1.32
        n_ordenes = max(4, int(round(rng.gauss(base * factor_demanda(dia, especiales), base * 0.13))))

        for _ in range(n_ordenes):
            hora = rng.choices(HORAS, weights=PESOS_HORA)[0]
            minuto = rng.randint(0, 59)
            creado = datetime.combine(dia, time(hora, minuto), tzinfo=ZONA_HORARIA)
            cliente = elegir_cliente(clientes, dia, rng)
            tienda = elegir_tienda(cliente["zona"], rng)
            tipo_entrega = "DELIVERY" if rng.random() < 0.66 else "RECOJO"
            tipo_pago = "QR" if rng.random() < 0.62 else "Efectivo"
            items = elegir_items(rng)

            subtotal = 0.0
            cantidad_items = 0
            lineas = []
            tiene_promo = False
            for item in items:
                producto = item["producto"]
                cantidad = item["cantidad"]
                precio = precio_anio(producto["precio"], dia.year)
                promo = producto["nombre"] in PROMOCIONABLES and rng.random() < 0.55
                if promo:
                    precio = redondear(precio * 0.90)
                    tiene_promo = True
                subtotal_linea = redondear(precio * cantidad)
                subtotal += subtotal_linea
                cantidad_items += cantidad
                lineas.append({
                    "detalle_id": detalle_id,
                    "pedido_id": pedido_id,
                    "producto_id": producto["id"],
                    "producto": producto["nombre"],
                    "categoria": producto["categoria"],
                    "cantidad": cantidad,
                    "precio_unitario": precio,
                    "subtotal": subtotal_linea,
                    "promocion": promo,
                })
                detalle_id += 1

            subtotal = redondear(subtotal)
            costo_delivery = DELIVERY_POR_ANIO.get(dia.year, 6.00) if tipo_entrega == "DELIVERY" else 0.0
            total = redondear(subtotal + costo_delivery)
            es_pico = (13 <= hora <= 15) or (19 <= hora <= 21)
            carga_cocina = rng.randint(5, 14) if es_pico else rng.randint(1, 8)
            repartidores_disponibles = rng.randint(1, 4) if es_pico else rng.randint(2, 6)

            preparacion = max(5, int(round(rng.gauss(9 + cantidad_items * 1.3 + carga_cocina * 0.5, 3.5))))
            distancia = round(rng.triangular(0.6, 5.2, 2.0), 2) if tipo_entrega == "DELIVERY" else 0.0
            viaje = (distancia / 22.0) * 60.0 if tipo_entrega == "DELIVERY" else 0.0
            minutos_reales = max(6, int(round(preparacion + viaje + rng.gauss(0, 4.0))))
            preparacion_estimada = max(5, int(round(rng.gauss(9 + cantidad_items * 1.2 + carga_cocina * 0.5, 2.6))))
            eta = max(5, int(round(preparacion_estimada + viaje + rng.gauss(0, SIGMA_ETA.get(dia.year, 4.0)))))
            eta_minimo = max(4, eta - rng.randint(3, 7))
            eta_maximo = eta + rng.randint(3, 8)

            r = rng.random()
            if r < 0.80:
                estado = "ENTREGADO_PAGADO"
            elif r < 0.94:
                estado = "ENTREGADO"
            elif r < 0.975:
                estado = "CANCELADO"
            else:
                estado = "NO_ENTREGADO"

            repartidor = None
            if tipo_entrega == "DELIVERY":
                repartidor = rng.choice(repartidores)
                lat, lon = desplazar_coordenadas(tienda["lat"], tienda["lon"], distancia, rng)
                direccion = cliente["direccion"]
            else:
                lat, lon = None, None
                direccion = ""

            entregado = estado.startswith("ENTREGADO")
            entregado_en = None
            if entregado:
                entregado_en = creado + timedelta(minutes=minutos_reales)
            elif estado == "NO_ENTREGADO":
                entregado_en = None

            # Pago simulado.
            if tipo_pago == "QR":
                if estado == "ENTREGADO_PAGADO":
                    pago_estado = "CONFIRMADO"
                    pago_confirmado = entregado_en + timedelta(minutes=rng.randint(1, 6))
                elif estado == "ENTREGADO":
                    pago_estado = "QR_GENERADO"
                    pago_confirmado = None
                else:
                    pago_estado = "ANULADO"
                    pago_confirmado = None
            else:
                if entregado:
                    pago_estado = "EFECTIVO"
                    pago_confirmado = entregado_en
                else:
                    pago_estado = "ANULADO"
                    pago_confirmado = None

            orden = {
                "pedido_id": pedido_id,
                "numero_orden": f"SIM-{dia.year}-{pedido_id:06d}",
                "uuid_operation": str(uuid.uuid5(
                    uuid.NAMESPACE_URL,
                    f"crocanti-historico/{semilla}/pedido/{pedido_id}",
                )),
                "fecha": dia,
                "hora": hora,
                "minuto": minuto,
                "creado_en": creado,
                "anio": dia.year,
                "mes": dia.month,
                "dia_semana": dia.weekday(),
                "cliente_id": cliente["id"],
                "cliente_nombre": cliente["nombre"],
                "cliente_correo": cliente["correo"],
                "distrito": cliente["distrito"],
                "zona": cliente["zona"],
                "tienda_id": tienda["id"],
                "tienda": tienda["nombre"],
                "tipo_entrega": tipo_entrega,
                "tipo_pago": tipo_pago,
                "estado": estado,
                "direccion_entrega": direccion,
                "telefono_entrega": cliente["telefono"],
                "latitud_entrega": lat,
                "longitud_entrega": lon,
                "subtotal": subtotal,
                "costo_delivery": costo_delivery,
                "total": total,
                "cantidad_items": cantidad_items,
                "promocion": tiene_promo,
                "repartidor_id": repartidor["id"] if repartidor else None,
                "repartidor_nombre": repartidor["nombre"] if repartidor else "",
                "repartidor_correo": repartidor["correo"] if repartidor else "",
                "distancia_km": distancia,
                "carga_cocina": carga_cocina,
                "repartidores_disponibles": repartidores_disponibles,
                "minutos_entrega": minutos_reales if entregado else None,
                "eta_predicho": eta,
                "eta_minimo": eta_minimo,
                "eta_maximo": eta_maximo,
                "codigo_operacion": f"SIM-QR-{pedido_id:07d}" if tipo_pago == "QR" else "",
                "pago_estado": pago_estado,
                "pago_confirmado_en": pago_confirmado,
                "entregado_en": entregado_en,
            }
            ordenes.append(orden)

            for linea in lineas:
                detalles.append(linea)

            # Eventos cerrados: nunca queda un pedido accionable.
            eventos.append({
                "pedido_id": pedido_id,
                "estado": "RECIBIDO",
                "fecha_hora": creado,
                "nota": "",
            })
            if estado == "CANCELADO":
                eventos.append({
                    "pedido_id": pedido_id,
                    "estado": "CANCELADO",
                    "fecha_hora": creado + timedelta(minutes=rng.randint(3, 20)),
                    "nota": "Cancelado por el cliente",
                })
            elif estado == "NO_ENTREGADO":
                eventos.append({
                    "pedido_id": pedido_id,
                    "estado": "NO_ENTREGADO",
                    "fecha_hora": creado + timedelta(minutes=minutos_reales + rng.randint(0, 10)),
                    "nota": "Cliente no atendió en la dirección",
                })
            else:
                if tipo_entrega == "DELIVERY":
                    salida = creado + timedelta(minutes=max(2, preparacion + rng.randint(0, 3)))
                    if salida >= entregado_en:
                        salida = entregado_en - timedelta(minutes=2)
                    eventos.append({
                        "pedido_id": pedido_id,
                        "estado": "EN_CAMINO",
                        "fecha_hora": salida,
                        "nota": "",
                    })
                eventos.append({
                    "pedido_id": pedido_id,
                    "estado": estado,
                    "fecha_hora": entregado_en,
                    "nota": "Pago confirmado" if estado == "ENTREGADO_PAGADO" else "",
                })

            pagos.append({
                "pedido_id": pedido_id,
                "uuid_operation": str(uuid.uuid5(
                    uuid.NAMESPACE_URL,
                    f"crocanti-historico/{semilla}/pago/{pedido_id}",
                )),
                "medio": "QR" if tipo_pago == "QR" else "EFECTIVO",
                "monto": total,
                "referencia": f"SIM-PAGO-{pedido_id:07d}",
                "estado": pago_estado,
                "creado_en": creado + timedelta(minutes=rng.randint(1, 3)),
                "confirmado_en": pago_confirmado,
            })

            etas.append({
                "pedido_id": pedido_id,
                "eta_minutos": eta,
                "eta_minimo": eta_minimo,
                "eta_maximo": eta_maximo,
                "modelo": MODELO_ETA,
                "distancia_km": distancia,
                "carga_cocina": carga_cocina,
                "repartidores_disponibles": repartidores_disponibles,
                "hora_sin": hora,
                "dia_semana": (dia.weekday() + 1) % 7,
                "cantidad_items": cantidad_items,
                "total": total,
                "creado_en": creado,
            })

            pedido_id += 1

        dia += timedelta(days=1)

    return ordenes, detalles, eventos, pagos, etas


def agregar(ordenes: list[dict], detalles: list[dict], desde: date, hasta: date) -> dict:
    ventas_diarias: dict[date, dict] = {}
    resumen_mensual: dict[tuple[int, int], dict] = {}
    productos: dict[int, dict] = defaultdict(lambda: {"unidades": 0, "ventas": 0.0})
    clientes_anio: dict[int, set] = defaultdict(set)
    clientes_unicos: set[str] = set()
    total_ventas = 0.0
    total_entregados = 0

    dia = desde
    while dia <= hasta:
        ventas_diarias[dia] = {
            "fecha": dia,
            "pedidos": 0,
            "pedidos_entregados": 0,
            "ventas": 0.0,
            "ventas_qr": 0.0,
            "ventas_efectivo": 0.0,
            "delivery": 0,
            "recojo": 0,
            "cancelados": 0,
            "minutos_suma": 0,
            "minutos_cuenta": 0,
        }
        dia += timedelta(days=1)

    for orden in ordenes:
        fila = ventas_diarias[orden["fecha"]]
        fila["pedidos"] += 1

        clave = (orden["anio"], orden["mes"])
        mensual = resumen_mensual.setdefault(clave, {
            "pedidos": 0, "ventas": 0.0, "entregados": 0
        })
        mensual["pedidos"] += 1

        if orden["estado"] == "CANCELADO":
            fila["cancelados"] += 1
        if orden["estado"].startswith("ENTREGADO"):
            fila["pedidos_entregados"] += 1
            fila["ventas"] += orden["total"]
            fila["ventas_qr"] += orden["total"] if orden["tipo_pago"] == "QR" else 0.0
            fila["ventas_efectivo"] += orden["total"] if orden["tipo_pago"] == "Efectivo" else 0.0
            if orden["tipo_entrega"] == "DELIVERY":
                fila["delivery"] += 1
            else:
                fila["recojo"] += 1
            if orden["minutos_entrega"] is not None:
                fila["minutos_suma"] += orden["minutos_entrega"]
                fila["minutos_cuenta"] += 1
            clientes_anio[orden["anio"]].add(orden["cliente_id"])
            clientes_unicos.add(orden["cliente_id"])
            total_ventas += orden["total"]
            total_entregados += 1

            mensual["ventas"] += orden["total"]
            mensual["entregados"] += 1

    estados = {o["pedido_id"]: o["estado"] for o in ordenes}
    for detalle in detalles:
        if estados[detalle["pedido_id"]].startswith("ENTREGADO"):
            productos[detalle["producto_id"]]["unidades"] += detalle["cantidad"]
            productos[detalle["producto_id"]]["ventas"] += detalle["subtotal"]

    return {
        "ventas_diarias": ventas_diarias,
        "resumen_mensual": resumen_mensual,
        "productos": productos,
        "clientes_anio": clientes_anio,
        "clientes_unicos": clientes_unicos,
        "total_ventas": total_ventas,
        "total_entregados": total_entregados,
    }


def escribir_csv(ruta: Path, encabezados: list[str], filas: list[list]) -> None:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    with ruta.open("w", encoding="utf-8-sig", newline="") as archivo:
        escritor = csv.writer(archivo, lineterminator="\n")
        escritor.writerow(encabezados)
        escritor.writerows(filas)


def escribir_hoja(wb: Workbook, nombre: str, encabezados: list[str], filas: list[list],
                  anchos: list[int] | None = None) -> None:
    ws = wb.create_sheet(nombre)
    if anchos:
        for indice, ancho in enumerate(anchos, start=1):
            ws.column_dimensions[get_column_letter(indice)].width = ancho
    celdas = []
    for encabezado in encabezados:
        celda = WriteOnlyCell(ws, value=encabezado)
        celda.font = Font(bold=True, color="FFFFFF")
        celda.fill = PatternFill("solid", fgColor="7B1F1F")
        celda.alignment = Alignment(horizontal="center")
        celdas.append(celda)
    ws.append(celdas)
    for fila in filas:
        ws.append(fila)


def hoja_resumen(wb: Workbook, meta: dict, anual: list[dict], total: dict) -> None:
    ws = wb.create_sheet("Resumen")
    ws.column_dimensions["A"].width = 34
    ws.column_dimensions["B"].width = 26
    for columna in ("C", "D", "E", "F", "G", "H", "I"):
        ws.column_dimensions[columna].width = 16

    titulo = WriteOnlyCell(ws, value="Crocanti Chicken · Histórico simulado de 3 años")
    titulo.font = Font(bold=True, size=16, color="7B1F1F")
    ws.append([titulo])
    ws.append(["Datos 100% sintéticos. No representan ventas reales."])
    ws.append([])
    ws.append(["Indicador", "Valor"])
    for clave, valor in [
        ("Periodo", f"{meta['desde']} al {meta['hasta']}"),
        ("Semilla reproducible", meta["semilla"]),
        ("Pedidos", meta["pedidos"]),
        ("Líneas de detalle", meta["detalles"]),
        ("Eventos de pedido", meta["eventos"]),
        ("Pagos simulados", meta["pagos"]),
        ("Ventas entregadas (S/)", f"{total['ventas']:.2f}"),
        ("Ticket promedio (S/)", f"{total['ticket']:.2f}"),
        ("Pedidos entregados", total["entregados"]),
        ("Clientes activos", meta["clientes_activos"]),
        ("Origen en base de datos", "SIMULADO"),
    ]:
        ws.append([clave, valor])

    ws.append([])
    ws.append(["Año", "Pedidos", "Entregados", "Ventas (S/)", "Ticket (S/)",
               "Clientes activos", "% Delivery", "% QR"])
    for fila in anual:
        ws.append([
            fila["anio"], fila["pedidos"], fila["entregados"], fila["ventas"],
            fila["ticket"], fila["clientes"], fila["delivery_pct"], fila["qr_pct"],
        ])

    ws.append([])
    ws.append(["Advertencia", "Los pedidos llevan origen_datos='SIMULADO' y un simulacion_id."])
    ws.append(["Uso", "Power BI, pruebas de carga y demostración académica."])
    ws.append(["Carga a Neon", "npm.cmd run cargar-historico -- --cargar"])
    ws.append(["Borrado", "npm.cmd run cargar-historico -- --borrar <id>"])


def hoja_notas(wb: Workbook, meta: dict) -> None:
    ws = wb.create_sheet("Notas")
    ws.column_dimensions["A"].width = 26
    ws.column_dimensions["B"].width = 110
    ws.append(["Campo", "Detalle"])
    for clave, valor in [
        ("Qué es", "Histórico sintético de 3 años para Crocanti Chicken."),
        ("Periodo", f"{meta['desde']} a {meta['hasta']} ({meta['dias']} días)."),
        ("Semilla", f"{meta['semilla']} (misma semilla = mismos datos)."),
        ("Trazabilidad", "pedidos.origen_datos = 'SIMULADO' y pedidos.simulacion_id."),
        ("Estados", "Solo pedidos cerrados: ENTREGADO_PAGADO, ENTREGADO, CANCELADO o NO_ENTREGADO."),
        ("Estacionalidad", "Fiestas Patrias, Navidad, Semana Santa, Día de la Madre y del Padre."),
        ("Precios", "Inflación simulada: 2024 base, +6% en 2025 y +11% en 2026."),
        ("Delivery", "S/ 5.00 en 2024, S/ 5.50 en 2025 y S/ 6.00 en 2026."),
        ("ETA", f"Modelo {MODELO_ETA}; error decreciente por año (3.2 a 5.2 min)."),
        ("Power BI", "Usar vw_bi_ventas_diarias_origen y filtrar por origen_datos."),
        ("No usar para", "Métricas de producción real, caja real ni crédito real."),
        ("Regenerar", "npm.cmd run generar-historico"),
        ("Cargar", "npm.cmd run cargar-historico -- --cargar"),
    ]:
        ws.append([clave, valor])


def main() -> None:
    parser = argparse.ArgumentParser(description="Genera 3 años de histórico simulado.")
    parser.add_argument("--desde", default=DESDE_POR_DEFECTO.isoformat())
    parser.add_argument("--hasta", default=HASTA_POR_DEFECTO.isoformat())
    parser.add_argument("--semilla", type=int, default=SEMILLA_POR_DEFECTO)
    parser.add_argument("--salida", type=Path, default=SALIDA_CSV)
    parser.add_argument("--excel", type=Path, default=SALIDA_EXCEL)
    args = parser.parse_args()

    desde = date.fromisoformat(args.desde)
    hasta = date.fromisoformat(args.hasta)
    if desde > hasta:
        raise SystemExit("La fecha 'desde' no puede ser posterior a 'hasta'.")

    rng = random.Random(args.semilla)
    print(f"Generando histórico {desde} -> {hasta} (semilla {args.semilla})...")
    clientes = crear_clientes(rng)
    repartidores = crear_repartidores()
    ordenes, detalles, eventos, pagos, etas = crear_ordenes(
        clientes, repartidores, desde, hasta, args.semilla, rng
    )
    print(f"  Pedidos: {len(ordenes):,} · Líneas: {len(detalles):,} · "
          f"Eventos: {len(eventos):,} · Pagos: {len(pagos):,}")

    agregados = agregar(ordenes, detalles, desde, hasta)
    total_ventas = redondear(agregados["total_ventas"])
    total_entregados = agregados["total_entregados"]
    ticket = redondear(total_ventas / total_entregados) if total_entregados else 0.0

    # ---- CSVs para Power BI y para el cargador de Neon ----
    filas_pedidos = []
    for o in ordenes:
        filas_pedidos.append([
            o["pedido_id"], o["numero_orden"], o["uuid_operation"],
            o["fecha"].strftime("%d/%m/%Y") + f" {o['hora']:02d}:{o['minuto']:02d}",
            o["creado_en"].isoformat(), o["estado"], o["tienda"], o["tienda_id"],
            o["tipo_pago"], o["tipo_entrega"], f"{o['costo_delivery']:.2f}",
            f"{o['total']:.2f}", o["cliente_correo"], o["repartidor_correo"],
            o["direccion_entrega"], o["telefono_entrega"],
            "" if o["latitud_entrega"] is None else f"{o['latitud_entrega']:.7f}",
            "" if o["longitud_entrega"] is None else f"{o['longitud_entrega']:.7f}",
            o["codigo_operacion"], "SIMULADO", NOMBRE_SIMULACION, o["anio"], o["mes"],
            o["cliente_id"], o["cliente_nombre"], o["distrito"], o["zona"],
            o["subtotal"], o["cantidad_items"], o["repartidor_id"],
            o["distancia_km"], o["minutos_entrega"], o["eta_predicho"],
            o["eta_minimo"], o["eta_maximo"], o["pago_estado"], o["promocion"],
        ])
    escribir_csv(
        args.salida / "pedidos.csv",
        [
            "pedido_id", "numero_orden", "uuid_operation", "fecha", "creado_en",
            "estado", "tienda", "tienda_id", "tipo_pago", "tipo_entrega",
            "costo_delivery", "total", "cliente_correo", "repartidor_correo",
            "direccion_entrega", "telefono_entrega", "latitud_entrega",
            "longitud_entrega", "codigo_operacion", "origen_datos",
            "simulacion_nombre", "anio", "mes", "cliente_id", "cliente_nombre",
            "distrito", "zona", "subtotal", "cantidad_items", "repartidor_id",
            "distancia_km", "minutos_entrega", "eta_predicho", "eta_minimo",
            "eta_maximo", "pago_estado", "promocion",
        ],
        filas_pedidos,
    )

    filas_detalle = []
    for d in detalles:
        filas_detalle.append([
            d["detalle_id"], d["pedido_id"], d["producto_id"], d["producto"],
            d["categoria"], d["cantidad"], f"{d['precio_unitario']:.2f}",
            f"{d['subtotal']:.2f}", int(d["promocion"]),
        ])
    escribir_csv(
        args.salida / "detalle_pedidos.csv",
        ["detalle_id", "pedido_id", "producto_id", "producto", "categoria",
         "cantidad", "precio_unitario", "subtotal", "promocion"],
        filas_detalle,
    )

    filas_eventos = []
    for e in eventos:
        filas_eventos.append([
            e["pedido_id"], e["estado"], e["fecha_hora"].isoformat(), e["nota"],
        ])
    escribir_csv(
        args.salida / "eventos_pedido.csv",
        ["pedido_id", "estado", "fecha_hora", "nota"],
        filas_eventos,
    )

    filas_pagos = []
    for p in pagos:
        filas_pagos.append([
            p["pedido_id"], p["uuid_operation"], p["medio"], f"{p['monto']:.2f}",
            p["referencia"], p["estado"], p["creado_en"].isoformat(),
            "" if p["confirmado_en"] is None else p["confirmado_en"].isoformat(),
        ])
    escribir_csv(
        args.salida / "pagos.csv",
        ["pedido_id", "uuid_operation", "medio", "monto", "referencia",
         "estado", "creado_en", "confirmado_en"],
        filas_pagos,
    )

    filas_etas = []
    for e in etas:
        filas_etas.append([
            e["pedido_id"], e["eta_minutos"], e["eta_minimo"], e["eta_maximo"],
            e["modelo"], e["distancia_km"], e["carga_cocina"],
            e["repartidores_disponibles"], e["hora_sin"], e["dia_semana"],
            e["cantidad_items"], e["total"], e["creado_en"].isoformat(),
        ])
    escribir_csv(
        args.salida / "eta_predicciones.csv",
        ["pedido_id", "eta_minutos", "eta_minimo", "eta_maximo", "modelo",
         "distancia_km", "carga_cocina", "repartidores_disponibles", "hora_sin",
         "dia_semana", "cantidad_items", "total", "creado_en"],
        filas_etas,
    )

    filas_clientes = []
    for c in clientes:
        filas_clientes.append([
            c["id"], c["nombre"], c["correo"], c["telefono"], c["distrito"],
            c["zona"], c["fecha_registro"].isoformat(), c["direccion"],
        ])
    escribir_csv(
        args.salida / "clientes.csv",
        ["cliente_id", "nombre", "correo", "telefono", "distrito", "zona",
         "fecha_registro", "direccion"],
        filas_clientes,
    )

    filas_repartidores = []
    for r in repartidores:
        filas_repartidores.append([
            r["id"], r["nombre"], r["correo"], r["telefono"], r["zona"],
            r["vehiculo"], r["turno"],
        ])
    escribir_csv(
        args.salida / "repartidores.csv",
        ["repartidor_id", "nombre", "correo", "telefono", "zona", "vehiculo", "turno"],
        filas_repartidores,
    )

    filas_productos = []
    for p in PRODUCTOS_POR_ID.values():
        datos = agregados["productos"].get(p["id"], {"unidades": 0, "ventas": 0.0})
        filas_productos.append([
            p["id"], p["nombre"], p["categoria"],
            f"{precio_anio(p['precio'], 2024):.2f}",
            f"{precio_anio(p['precio'], 2025):.2f}",
            f"{precio_anio(p['precio'], 2026):.2f}",
            datos["unidades"], f"{datos['ventas']:.2f}",
        ])
    escribir_csv(
        args.salida / "productos.csv",
        ["producto_id", "nombre", "categoria", "precio_2024", "precio_2025",
         "precio_2026", "unidades_vendidas", "ventas_3anios"],
        filas_productos,
    )

    filas_diarias = []
    for dia in sorted(agregados["ventas_diarias"]):
        f = agregados["ventas_diarias"][dia]
        ticket_dia = redondear(f["ventas"] / f["pedidos_entregados"]) if f["pedidos_entregados"] else 0.0
        minutos = redondear(f["minutos_suma"] / f["minutos_cuenta"]) if f["minutos_cuenta"] else 0.0
        filas_diarias.append([
            dia.isoformat(), dia.year, dia.month, NOMBRES_DIA[dia.weekday()],
            f["pedidos"], f["pedidos_entregados"], f"{f['ventas']:.2f}", f"{ticket_dia:.2f}",
            f"{f['ventas_qr']:.2f}", f"{f['ventas_efectivo']:.2f}", f["delivery"],
            f["recojo"], f["cancelados"], f"{minutos:.2f}",
        ])
    escribir_csv(
        args.salida / "ventas_diarias.csv",
        ["fecha", "anio", "mes", "dia_semana", "pedidos", "pedidos_entregados",
         "ventas", "ticket_promedio", "ventas_qr", "ventas_efectivo",
         "pedidos_delivery", "pedidos_recojo", "cancelados", "minutos_entrega_promedio"],
        filas_diarias,
    )

    anual = []
    for anio in sorted({o["anio"] for o in ordenes}):
        pedidos_anio = [o for o in ordenes if o["anio"] == anio]
        entregados = [o for o in pedidos_anio if o["estado"].startswith("ENTREGADO")]
        ventas = redondear(sum(o["total"] for o in entregados))
        delivery = sum(1 for o in entregados if o["tipo_entrega"] == "DELIVERY")
        qr = sum(1 for o in entregados if o["tipo_pago"] == "QR")
        anual.append({
            "anio": anio,
            "pedidos": len(pedidos_anio),
            "entregados": len(entregados),
            "ventas": ventas,
            "ticket": redondear(ventas / len(entregados)) if entregados else 0.0,
            "clientes": len(agregados["clientes_anio"].get(anio, set())),
            "delivery_pct": round(100 * delivery / len(entregados), 1) if entregados else 0.0,
            "qr_pct": round(100 * qr / len(entregados), 1) if entregados else 0.0,
        })

    filas_anual = [[a["anio"], a["pedidos"], a["entregados"], f"{a['ventas']:.2f}",
                    f"{a['ticket']:.2f}", a["clientes"], f"{a['delivery_pct']:.1f}",
                    f"{a['qr_pct']:.1f}"] for a in anual]
    escribir_csv(
        args.salida / "resumen_anual.csv",
        ["anio", "pedidos", "entregados", "ventas", "ticket_promedio",
         "clientes_activos", "delivery_pct", "qr_pct"],
        filas_anual,
    )

    filas_mensual = []
    for (anio, mes) in sorted(agregados["resumen_mensual"]):
        m = agregados["resumen_mensual"][(anio, mes)]
        filas_mensual.append([
            anio, mes, f"{anio}-{mes:02d}", m["pedidos"], m["entregados"],
            f"{m['ventas']:.2f}",
            f"{(m['ventas'] / m['entregados']):.2f}" if m["entregados"] else "0.00",
        ])
    escribir_csv(
        args.salida / "resumen_mensual.csv",
        ["anio", "mes", "periodo", "pedidos", "entregados", "ventas", "ticket_promedio"],
        filas_mensual,
    )

    meta = {
        "nombre": NOMBRE_SIMULACION,
        "semilla": args.semilla,
        "desde": desde.isoformat(),
        "hasta": hasta.isoformat(),
        "dias": (hasta - desde).days + 1,
        "pedidos": len(ordenes),
        "detalles": len(detalles),
        "eventos": len(eventos),
        "pagos": len(pagos),
        "eta_predicciones": len(etas),
        "clientes": len(clientes),
        "clientes_activos": len(agregados["clientes_unicos"]),
        "repartidores": len(repartidores),
        "ventas_totales": total_ventas,
        "ticket_promedio": ticket,
        "origen_datos": "SIMULADO",
        "generado_en": datetime.now(ZONA_HORARIA).isoformat(),
    }
    (args.salida / "simulacion_metadata.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    # ---- Excel ejecutivo ----
    print("Escribiendo Excel (esto puede tardar un poco)...")
    wb = Workbook(write_only=True)
    hoja_resumen(wb, meta, anual, {
        "ventas": total_ventas, "ticket": ticket, "entregados": total_entregados,
    })

    filas_excel_pedidos = []
    for o in ordenes:
        filas_excel_pedidos.append([
            o["pedido_id"], o["numero_orden"], o["creado_en"].strftime("%d/%m/%Y %H:%M"),
            o["anio"], o["mes"], NOMBRES_DIA[o["dia_semana"]], o["hora"],
            o["cliente_id"], o["cliente_nombre"], o["distrito"], o["zona"],
            o["tienda"], o["tipo_entrega"], o["tipo_pago"], o["estado"],
            o["cantidad_items"], o["subtotal"], o["costo_delivery"], o["total"],
            o["repartidor_nombre"], o["distancia_km"], o["minutos_entrega"],
            o["eta_predicho"], o["eta_minimo"], o["eta_maximo"],
            "Sí" if o["promocion"] else "No", "SIMULADO",
        ])
    escribir_hoja(
        wb, "Pedidos",
        ["PedidoID", "NumeroOrden", "FechaHora", "Año", "Mes", "DiaSemana", "Hora",
         "ClienteID", "Cliente", "Distrito", "Zona", "Tienda", "TipoEntrega",
         "TipoPago", "Estado", "Items", "Subtotal", "Delivery", "Total",
         "Repartidor", "DistanciaKm", "MinutosEntrega", "ETAPredicho",
         "ETAMinimo", "ETAMaximo", "Promocion", "OrigenDatos"],
        filas_excel_pedidos,
    )

    filas_excel_detalle = []
    for d in detalles:
        filas_excel_detalle.append([
            d["detalle_id"], d["pedido_id"], d["producto_id"], d["producto"],
            d["categoria"], d["cantidad"], d["precio_unitario"], d["subtotal"],
            "Sí" if d["promocion"] else "No",
        ])
    escribir_hoja(
        wb, "Detalle_Pedidos",
        ["DetalleID", "PedidoID", "ProductoID", "Producto", "Categoria",
         "Cantidad", "PrecioUnitario", "Subtotal", "Promocion"],
        filas_excel_detalle,
    )

    filas_excel_diarias = []
    for dia in sorted(agregados["ventas_diarias"]):
        f = agregados["ventas_diarias"][dia]
        filas_excel_diarias.append([
            dia.isoformat(), dia.year, dia.month, NOMBRES_DIA[dia.weekday()],
            f["pedidos"], f["pedidos_entregados"], f["ventas"],
            round(f["ventas"] / f["pedidos_entregados"], 2) if f["pedidos_entregados"] else 0.0,
            f["ventas_qr"], f["ventas_efectivo"], f["delivery"], f["recojo"],
            f["cancelados"],
            round(f["minutos_suma"] / f["minutos_cuenta"], 2) if f["minutos_cuenta"] else 0.0,
        ])
    escribir_hoja(
        wb, "Ventas_Diarias",
        ["Fecha", "Año", "Mes", "DiaSemana", "Pedidos", "Entregados", "Ventas",
         "TicketPromedio", "VentasQR", "VentasEfectivo", "Delivery", "Recojo",
         "Cancelados", "MinutosEntregaPromedio"],
        filas_excel_diarias,
    )

    filas_excel_mensual = []
    for (anio, mes) in sorted(agregados["resumen_mensual"]):
        m = agregados["resumen_mensual"][(anio, mes)]
        filas_excel_mensual.append([
            anio, mes, f"{anio}-{mes:02d}", m["pedidos"], m["entregados"], m["ventas"],
            round(m["ventas"] / m["entregados"], 2) if m["entregados"] else 0.0,
        ])
    escribir_hoja(
        wb, "Ventas_Mensuales",
        ["Año", "Mes", "Periodo", "Pedidos", "Entregados", "Ventas", "TicketPromedio"],
        filas_excel_mensual,
    )

    escribir_hoja(
        wb, "Resumen_Anual",
        ["Año", "Pedidos", "Entregados", "Ventas", "TicketPromedio",
         "ClientesActivos", "DeliveryPct", "QRPct"],
        [[a["anio"], a["pedidos"], a["entregados"], a["ventas"], a["ticket"],
          a["clientes"], a["delivery_pct"], a["qr_pct"]] for a in anual],
    )

    filas_excel_productos = []
    for p in PRODUCTOS_POR_ID.values():
        datos = agregados["productos"].get(p["id"], {"unidades": 0, "ventas": 0.0})
        filas_excel_productos.append([
            p["id"], p["nombre"], p["categoria"],
            precio_anio(p["precio"], 2024),
            precio_anio(p["precio"], 2025),
            precio_anio(p["precio"], 2026),
            datos["unidades"], datos["ventas"],
        ])
    escribir_hoja(
        wb, "Productos",
        ["ProductoID", "Producto", "Categoria", "Precio2024", "Precio2025",
         "Precio2026", "UnidadesVendidas", "Ventas3Anios"],
        filas_excel_productos,
    )

    escribir_hoja(
        wb, "Clientes",
        ["ClienteID", "Nombre", "Correo", "Telefono", "Distrito", "Zona",
         "FechaRegistro", "Direccion"],
        [[c["id"], c["nombre"], c["correo"], c["telefono"], c["distrito"],
          c["zona"], c["fecha_registro"].isoformat(), c["direccion"]] for c in clientes],
    )

    escribir_hoja(
        wb, "Repartidores",
        ["RepartidorID", "Nombre", "Correo", "Telefono", "Zona", "Vehiculo", "Turno"],
        [[r["id"], r["nombre"], r["correo"], r["telefono"], r["zona"],
          r["vehiculo"], r["turno"]] for r in repartidores],
    )

    hoja_notas(wb, meta)

    args.excel.parent.mkdir(parents=True, exist_ok=True)
    wb.save(args.excel)

    print(f"OK CSV:   {args.salida}")
    print(f"OK Excel: {args.excel}")
    print(f"   Pedidos: {len(ordenes):,} · Detalle: {len(detalles):,} · "
          f"Ventas: S/ {total_ventas:,.2f} · Ticket: S/ {ticket:.2f}")


if __name__ == "__main__":
    main()
