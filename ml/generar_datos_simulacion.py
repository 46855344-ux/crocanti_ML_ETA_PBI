"""
Generador del Excel de simulación para Machine Learning · Crocanti Chicken
=======================================================================
Crea un libro .xlsx con datos sintéticos de las tres apps (CLIENTE, ADMIN,
REPARTIDOR), pensado para entrenar y visualizar modelos de:
  - ETA / tiempo de entrega.
  - Pronóstico de demanda por franja.
  - Pronóstico de ventas diarias.
  - Merma de producción.
  - Segmentación y riesgo de abandono de clientes.
  - Aprobación y riesgo de mora de crédito.

Uso:
    python ml/generar_datos_simulacion.py

Salida:
    powerbi/datos/Crocanti_Datos_Simulacion_ML.xlsx
"""

from __future__ import annotations

import math
import random
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta
from pathlib import Path

from openpyxl import Workbook
from openpyxl.chart import BarChart, LineChart, PieChart, Reference
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

BASE_DIR = Path(__file__).resolve().parent.parent.parent
SALIDA = BASE_DIR / "powerbi" / "datos" / "Crocanti_Datos_Simulacion_ML.xlsx"

SEED = 20261124
random.seed(SEED)

HOY = datetime(2026, 11, 24, 20, 0)
INICIO = date(2026, 8, 27)
FIN = date(2026, 11, 24)
DIAS_TOTALES = (FIN - INICIO).days + 1

NOMBRES_DIA = [
    "Domingo", "Lunes", "Martes", "Miércoles",
    "Jueves", "Viernes", "Sábado"
]
HORAS = list(range(8, 23))
PESOS_HORA = [1, 2, 3, 5, 8, 9, 6, 4, 5, 8, 10, 10, 7, 4, 2]

PRODUCTOS = [
    (1, "Pollo Entero", "Pollo", 25.90, 0.45, 1.0),
    (2, "1/2 Pollo", "Pollo", 14.50, 0.45, 1.0),
    (3, "Pechuga x2", "Pollo", 12.00, 0.45, 0.9),
    (4, "Alitas x6", "Pollo", 10.50, 0.45, 1.2),
    (5, "Alitas x12", "Pollo", 18.90, 0.45, 0.8),
    (6, "Piernas x4", "Pollo", 13.50, 0.45, 0.8),
    (7, "Nuggets x10", "Pollo", 9.90, 0.45, 1.0),
    (8, "Hamburguesa Pollo", "Pollo", 11.50, 0.45, 0.9),
    (9, "Combo Familiar", "Combos", 35.90, 0.50, 0.9),
    (10, "Combo Pareja", "Combos", 22.50, 0.50, 1.0),
    (11, "Combo Individual", "Combos", 16.90, 0.50, 1.1),
    (12, "Combo Alitas", "Combos", 24.90, 0.50, 0.8),
    (13, "Combo Nuggets", "Combos", 15.90, 0.50, 0.8),
    (14, "Gaseosa 500ml", "Bebidas", 3.50, 0.35, 1.3),
    (15, "Gaseosa 1.5L", "Bebidas", 7.50, 0.35, 1.0),
    (16, "Gaseosa 3L", "Bebidas", 12.00, 0.35, 0.4),
    (17, "Agua Mineral", "Bebidas", 2.50, 0.35, 0.6),
    (18, "Jugo Natural", "Bebidas", 5.50, 0.35, 0.7),
    (19, "Helado Vainilla", "Postres", 4.00, 0.30, 0.6),
    (20, "Helado Chocolate", "Postres", 4.00, 0.30, 0.6),
    (21, "Brownie", "Postres", 5.50, 0.30, 0.8),
    (22, "Pie de Manzana", "Postres", 6.00, 0.30, 0.5),
    (23, "Papas Fritas", "Adicionales", 5.50, 0.25, 1.0),
    (24, "Papas Grande", "Adicionales", 8.50, 0.25, 0.8),
    (25, "Ensalada", "Adicionales", 6.50, 0.25, 0.45),
    (26, "Salsa BBQ", "Adicionales", 1.50, 0.25, 0.6),
    (27, "Salsa Mayo", "Adicionales", 1.50, 0.25, 0.6),
    (28, "Pan Adicional", "Adicionales", 1.00, 0.25, 0.7),
    (29, "Queso Extra", "Adicionales", 2.50, 0.25, 0.45),
    (30, "Tocino", "Adicionales", 3.50, 0.25, 0.4),
]
PRODUCTOS_POR_ID = {p[0]: p for p in PRODUCTOS}
CATEGORIAS_PRINCIPALES = {"Pollo", "Combos"}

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
ZONA_PESOS = [0.46, 0.24, 0.22, 0.08]

REPARTIDORES = [
    {
        "id": i,
        "codigo": f"REP-{i:02d}",
        "zona": ["CENTRO", "NORTE", "SUR", "OTROS"][(i - 1) % 4],
        "vehiculo": "Moto" if i % 3 else "Bicicleta",
        "capacidad_max": 3,
        "turno": "Mañana" if i <= 4 else ("Tarde" if i <= 8 else "Noche"),
        "calificacion_base": round(random.uniform(4.1, 4.9), 1)
    }
    for i in range(1, 13)
]

FRANJAS = [
    ("11-13", "11:00 - 13:00", 11, 12),
    ("13-15", "13:00 - 15:00", 13, 14),
    ("15-17", "15:00 - 17:00", 15, 16),
    ("17-19", "17:00 - 19:00", 17, 18),
    ("19-21", "19:00 - 21:00", 19, 20),
    ("21-23", "21:00 - 23:00", 21, 22),
]
FRANJA_POR_HORA = {}
for fid, _label, desde, hasta in FRANJAS:
    for h in range(desde, hasta + 1):
        FRANJA_POR_HORA[h] = fid


def redondear(valor: float) -> float:
    return round(float(valor), 2)


def fecha_dow(fecha: date) -> int:
    return (fecha.weekday() + 1) % 7


def crear_clientes() -> list[dict]:
    clientes = []
    for i in range(1, 421):
        zona = random.choices(list(DISTRITOS.keys()), weights=ZONA_PESOS)[0]
        distrito = random.choice(DISTRITOS[zona])
        antiguedad = random.randint(25, 520)
        clientes.append({
            "id": f"CLI-{i:04d}",
            "distrito": distrito,
            "zona": zona,
            "fecha_registro": INICIO - timedelta(days=antiguedad),
            "peso_compra": random.paretovariate(1.7),
        })
    return clientes


def elegir_cliente(clientes: list[dict]) -> dict:
    return random.choices(clientes, weights=[c["peso_compra"] for c in clientes])[0]


def elegir_tienda(zona: str) -> dict:
    if zona == "CENTRO" and random.random() < 0.82:
        return TIENDA_POR_ID[1]
    if zona == "NORTE" and random.random() < 0.72:
        return TIENDA_POR_ID[2]
    if zona == "SUR" and random.random() < 0.70:
        return TIENDA_POR_ID[3]
    return random.choice(TIENDAS)


def elegir_productos() -> list[dict]:
    principales = [p for p in PRODUCTOS if p[2] in CATEGORIAS_PRINCIPALES]
    otras = [p for p in PRODUCTOS if p[2] not in CATEGORIAS_PRINCIPALES]
    elegidos = {}
    for _ in range(random.randint(1, 4)):
        usar_principal = random.random() < 0.48
        if usar_principal and not any(
            PRODUCTOS_POR_ID[pid][2] in CATEGORIAS_PRINCIPALES for pid in elegidos
        ):
            pool = principales
        else:
            pool = otras
        producto = random.choices(pool, weights=[p[5] for p in pool])[0]
        pid = producto[0]
        cantidad = 1 if producto[2] == "Combos" else random.choices(
            [1, 2, 3], weights=[0.68, 0.25, 0.07]
        )[0]
        elegidos[pid] = elegidos.get(pid, 0) + cantidad
    if not any(
        PRODUCTOS_POR_ID[pid][2] in CATEGORIAS_PRINCIPALES for pid in elegidos
    ):
        producto = random.choice(principales)
        elegidos[producto[0]] = elegidos.get(producto[0], 0) + 1
    return [
        {"producto": PRODUCTOS_POR_ID[pid], "cantidad": cantidad}
        for pid, cantidad in elegidos.items()
    ]


def generar_ordenes(clientes: list[dict]) -> tuple[list[dict], list[dict]]:
    ordenes = []
    detalles = []
    orden_id = 1
    detalle_id = 1

    for indice_dia in range(DIAS_TOTALES):
        fecha = INICIO + timedelta(days=indice_dia)
        dow = fecha_dow(fecha)
        fin_semana = dow in (0, 6)
        estacional = 1.0 + 0.16 * (indice_dia / max(1, DIAS_TOTALES - 1))
        base = (46 if fin_semana else 34) * estacional
        n_ordenes = max(8, int(random.gauss(base, 5)))
        if fecha == FIN:
            n_ordenes = max(10, int(n_ordenes * 0.55))

        for _ in range(n_ordenes):
            hora = random.choices(HORAS, weights=PESOS_HORA)[0]
            minuto = random.randint(0, 59)
            creado = datetime.combine(fecha, time(hora, minuto))
            cliente = elegir_cliente(clientes)
            tienda = elegir_tienda(cliente["zona"])
            tipo_entrega = "DELIVERY" if random.random() < 0.68 else "RECOJO"
            distancia = round(random.triangular(0.4, 5.0, 2.1), 2) if tipo_entrega == "DELIVERY" else 0.0
            tipo_pago = "QR" if random.random() < 0.62 else "Efectivo"
            items = elegir_productos()

            lineas = []
            subtotal = 0.0
            costo_total = 0.0
            cantidad_items = 0
            tiene_promo = False
            for item in items:
                pid, nombre, categoria, precio_lista, factor_costo, _peso = item["producto"]
                precio = precio_lista
                en_promocion = nombre in {"Alitas x6", "Combo Familiar", "Brownie"} and random.random() < 0.55
                if en_promocion:
                    precio = redondear(precio_lista * 0.9)
                    tiene_promo = True
                cantidad = item["cantidad"]
                subtotal_linea = redondear(precio * cantidad)
                costo = redondear(precio_lista * factor_costo * cantidad)
                subtotal += subtotal_linea
                costo_total += costo
                cantidad_items += cantidad
                lineas.append({
                    "detalle_id": detalle_id,
                    "pedido_id": orden_id,
                    "producto_id": pid,
                    "producto": nombre,
                    "categoria": categoria,
                    "cantidad": cantidad,
                    "precio_unitario": precio,
                    "subtotal": subtotal_linea,
                    "costo_unitario": redondear(precio_lista * factor_costo),
                    "costo_total": costo,
                    "promocion": bool(en_promocion),
                })
                detalle_id += 1

            subtotal = redondear(subtotal)
            costo_total = redondear(costo_total)
            costo_delivery = 5.0 if tipo_entrega == "DELIVERY" else 0.0
            total = redondear(subtotal + costo_delivery)
            es_pico = (13 <= hora <= 15) or (19 <= hora <= 21)
            carga_cocina = (
                random.randint(5, 14) if es_pico else random.randint(1, 8)
            )
            repartidores_disponibles = (
                random.randint(1, 4) if es_pico else random.randint(2, 6)
            )
            preparacion = max(
                5,
                int(round(random.gauss(9 + cantidad_items * 1.4 + carga_cocina * 0.6, 3.8)))
            )
            viaje = (distancia / 22.0) * 60.0 if tipo_entrega == "DELIVERY" else 0.0
            eta_predicho = redondear(
                max(5, preparacion + viaje + random.gauss(0, 2.2))
            )
            eta_minimo = max(4, int(round(eta_predicho - random.uniform(3, 7))))
            eta_maximo = int(round(eta_predicho + random.uniform(3, 8)))

            # Estado operativo y tiempos reales.
            if creado > HOY - timedelta(minutes=10):
                estado = random.choices(
                    ["PENDIENTE", "EN_COCINA", "LISTO"],
                    weights=[0.4, 0.4, 0.2]
                )[0]
            elif fecha == FIN and random.random() < 0.22:
                estado = random.choices(
                    ["EN_COCINA", "LISTO", "EN_CAMINO"],
                    weights=[0.35, 0.35, 0.30]
                )[0]
            else:
                r = random.random()
                if r < 0.025:
                    estado = "CANCELADO"
                elif r < 0.038:
                    estado = "NO_ENTREGADO"
                elif tipo_pago == "QR" and r < 0.12:
                    estado = "ENTREGADO"
                else:
                    estado = "ENTREGADO_PAGADO"

            entregado = estado.startswith("ENTREGADO")
            minutos_entrega = None
            entregado_en = None
            asignado_en = None
            en_camino_en = None
            repartidor_id = None
            if tipo_entrega == "DELIVERY" and estado != "CANCELADO":
                repartidor = random.choice(REPARTIDORES)
                repartidor_id = repartidor["id"]
                asignado_en = creado + timedelta(
                    minutes=max(2, int(preparacion * 0.75) + random.randint(0, 3))
                )
                en_camino_en = creado + timedelta(
                    minutes=max(3, preparacion + random.randint(0, 4))
                )

            if entregado:
                retraso_repartidores = max(
                    0, 3 - repartidores_disponibles
                ) * random.uniform(0.6, 2.2)
                actual = max(
                    5,
                    int(round(eta_predicho + retraso_repartidores + random.gauss(0, 3.8)))
                )
                candidato = creado + timedelta(minutes=actual)
                if candidato > HOY:
                    estado = "EN_CAMINO" if tipo_entrega == "DELIVERY" else "LISTO"
                    entregado = False
                else:
                    entregado_en = candidato
                    minutos_entrega = actual

            if tipo_pago == "Efectivo":
                if entregado:
                    pago_estado = "EFECTIVO"
                    pago_confirmado_en = entregado_en
                elif estado == "CANCELADO":
                    pago_estado = "ANULADO"
                    pago_confirmado_en = None
                else:
                    pago_estado = "PENDIENTE"
                    pago_confirmado_en = None
            elif entregado and estado == "ENTREGADO_PAGADO":
                pago_estado = "CONFIRMADO"
                pago_confirmado_en = entregado_en + timedelta(minutes=random.randint(1, 8))
            elif estado == "CANCELADO":
                pago_estado = "ANULADO"
                pago_confirmado_en = None
            else:
                pago_estado = "QR_GENERADO" if estado != "PENDIENTE" else "PENDIENTE"
                pago_confirmado_en = None

            orden = {
                "pedido_id": orden_id,
                "numero_orden": f"ORD-{orden_id:06d}",
                "fecha": fecha,
                "hora": hora,
                "minuto": minuto,
                "dia_semana": dow,
                "nombre_dia": NOMBRES_DIA[dow],
                "es_fin_semana": fin_semana,
                "creado_en": creado,
                "cliente_id": cliente["id"],
                "distrito": cliente["distrito"],
                "zona": cliente["zona"],
                "tienda_id": tienda["id"],
                "tienda": tienda["nombre"],
                "tipo_entrega": tipo_entrega,
                "distancia_km": distancia,
                "tipo_pago": tipo_pago,
                "estado": estado,
                "cantidad_items": cantidad_items,
                "carga_cocina": carga_cocina,
                "repartidores_disponibles": repartidores_disponibles,
                "subtotal": subtotal,
                "costo_delivery": costo_delivery,
                "total": total,
                "costo_estimado": costo_total,
                "margen_estimado": redondear(total - costo_total),
                "es_promocion": tiene_promo,
                "pago_estado": pago_estado,
                "pago_confirmado_en": pago_confirmado_en,
                "repartidor_id": repartidor_id,
                "salida_id": None,
                "pedidos_en_salida": 0,
                "asignado_en": asignado_en,
                "en_camino_en": en_camino_en,
                "entregado_en": entregado_en,
                "minutos_preparacion": preparacion,
                "minutos_entrega": minutos_entrega,
                "eta_predicho": eta_predicho,
                "eta_minimo": eta_minimo,
                "eta_maximo": eta_maximo,
                "error_eta": redondear(minutos_entrega - eta_predicho) if minutos_entrega is not None else None,
                "calificacion": (
                    random.choices([1, 2, 3, 4, 5], weights=[1, 2, 7, 30, 60])[0]
                    if entregado else None
                ),
                "motivo_cancelacion": (
                    random.choice(["Cliente canceló", "Demora en cocina", "Sin cobertura"])
                    if estado in {"CANCELADO", "NO_ENTREGADO"} else ""
                ),
            }
            ordenes.append(orden)
            detalles.extend(lineas)
            orden_id += 1

    return ordenes, detalles


def agrupar_salidas(ordenes: list[dict]) -> None:
    """Agrupa hasta 3 pedidos delivery cercanos en el tiempo para simular salidas."""
    por_repartidor_dia = defaultdict(list)
    for orden in ordenes:
        if orden["tipo_entrega"] != "DELIVERY" or not orden["repartidor_id"]:
            continue
        if orden["estado"] in {"CANCELADO"}:
            continue
        por_repartidor_dia[(orden["fecha"], orden["repartidor_id"])].append(orden)

    salida_numero = 1
    for (fecha, repartidor_id), grupo in por_repartidor_dia.items():
        grupo.sort(key=lambda o: o["creado_en"])
        actual = []
        ultima_hora = None
        for orden in grupo:
            if (
                actual
                and len(actual) < 3
                and ultima_hora is not None
                and (orden["creado_en"] - ultima_hora).total_seconds() <= 90 * 60
            ):
                actual.append(orden)
            else:
                if actual:
                    sid = f"SAL-{salida_numero:05d}"
                    for o in actual:
                        o["salida_id"] = sid
                        o["pedidos_en_salida"] = len(actual)
                    salida_numero += 1
                actual = [orden]
            ultima_hora = orden["creado_en"]
        if actual:
            sid = f"SAL-{salida_numero:05d}"
            for o in actual:
                o["salida_id"] = sid
                o["pedidos_en_salida"] = len(actual)
            salida_numero += 1


def crear_detalles_resumen(detalles: list[dict], ordenes: list[dict]) -> dict:
    estatus_por_pedido = {o["pedido_id"]: o["estado"] for o in ordenes}
    productos_por_id = defaultdict(lambda: {"unidades": 0, "ventas": 0.0})
    categorias = defaultdict(lambda: {"unidades": 0, "ventas": 0.0})
    vendidos = [d for d in detalles if estatus_por_pedido[d["pedido_id"]].startswith("ENTREGADO")]
    for d in vendidos:
        productos_por_id[d["producto_id"]]["unidades"] += d["cantidad"]
        productos_por_id[d["producto_id"]]["ventas"] += d["subtotal"]
        categorias[d["categoria"]]["unidades"] += d["cantidad"]
        categorias[d["categoria"]]["ventas"] += d["subtotal"]
    return {
        "productos": productos_por_id,
        "categorias": categorias,
        "detalles_vendidos": vendidos,
    }


def crear_produccion(ordenes: list[dict], detalles: list[dict]) -> list[dict]:
    pedido_por_id = {o["pedido_id"]: o for o in ordenes}
    por_fecha_franja = defaultdict(int)
    for d in detalles:
        pedido = pedido_por_id.get(d["pedido_id"])
        if pedido is None:
            continue
        if not pedido["estado"].startswith("ENTREGADO"):
            continue
        if d["categoria"] not in CATEGORIAS_PRINCIPALES:
            continue
        franja = FRANJA_POR_HORA.get(pedido["hora"])
        if franja:
            por_fecha_franja[(pedido["fecha"], franja)] += d["cantidad"]

    produccion = []
    historico_semana = defaultdict(list)
    historico_franja = defaultdict(list)
    vendido_por_dia_franja = {}
    for indice_dia in range(DIAS_TOTALES):
        fecha = INICIO + timedelta(days=indice_dia)
        dow = fecha_dow(fecha)
        for fid, label, _desde, _hasta in FRANJAS:
            actual = por_fecha_franja.get((fecha, fid), 0)
            clave_semana = (fid, dow)
            valores_previos = historico_semana[clave_semana][-4:]
            if valores_previos:
                pesos = list(range(1, len(valores_previos) + 1))
                esperado = max(
                    0,
                    round(
                        sum(v * p for v, p in zip(valores_previos, pesos))
                        / sum(pesos)
                    )
                )
                promedio = sum(valores_previos) / len(valores_previos)
                varianza = sum(
                    (v - promedio) ** 2 for v in valores_previos
                ) / len(valores_previos)
                margen = max(1, round(1.6 * math.sqrt(varianza)))
            else:
                esperado = max(1, int(round(actual * random.uniform(0.85, 1.05))))
                margen = max(2, round(esperado * 0.25))
            minimo = max(0, esperado - margen)
            maximo = esperado + margen
            preparado = max(0, int(round(esperado + random.gauss(0.4, 1.6))))
            sobrante = max(0, preparado - actual)
            faltante = max(0, actual - preparado)
            ultimos_7 = historico_franja[fid][-7:]
            promedio_7d = (
                round(sum(ultimos_7) / len(ultimos_7), 2) if ultimos_7 else 0.0
            )
            produccion.append({
                "fecha": fecha,
                "dia_semana": dow,
                "mes": fecha.month,
                "semana_anio": fecha.isocalendar().week,
                "es_fin_semana": dow in (0, 6),
                "franja": fid,
                "label": label,
                "esperado": esperado,
                "minimo": minimo,
                "maximo": maximo,
                "sugerido": esperado,
                "preparado": preparado,
                "vendido": actual,
                "sobrante": sobrante,
                "faltante": faltante,
                "tasa_merma": round(sobrante / preparado, 4) if preparado else 0,
                "vendido_ayer_misma_franja": vendido_por_dia_franja.get(
                    (fecha - timedelta(days=1), fid), 0
                ),
                "promedio_7d_misma_franja": promedio_7d,
                "dentro_rango": minimo <= actual <= maximo,
                "modelo": "ml_produccion_v1",
            })
            historico_semana[clave_semana].append(actual)
            historico_franja[fid].append(actual)
            vendido_por_dia_franja[(fecha, fid)] = actual
    return produccion


def crear_ventas_diarias(ordenes: list[dict], produccion: list[dict]) -> list[dict]:
    merma_por_fecha = defaultdict(int)
    for p in produccion:
        merma_por_fecha[p["fecha"]] += p["sobrante"]

    por_fecha = defaultdict(list)
    for o in ordenes:
        por_fecha[o["fecha"]].append(o)

    filas = []
    for indice_dia in range(DIAS_TOTALES):
        fecha = INICIO + timedelta(days=indice_dia)
        dow = fecha_dow(fecha)
        lista = por_fecha.get(fecha, [])
        entregados = [o for o in lista if o["estado"].startswith("ENTREGADO")]
        delivery = [o for o in entregados if o["tipo_entrega"] == "DELIVERY"]
        recojo = [o for o in entregados if o["tipo_entrega"] == "RECOJO"]
        ventas = sum(o["total"] for o in entregados)
        qr = sum(o["total"] for o in entregados if o["tipo_pago"] == "QR")
        efectivo = sum(o["total"] for o in entregados if o["tipo_pago"] == "Efectivo")
        tiempos = [o["minutos_entrega"] for o in entregados if o["minutos_entrega"] is not None]
        ventas_ayer = filas[-1]["ventas"] if filas else 0
        pedidos_ayer = filas[-1]["pedidos"] if filas else 0
        ticket_ayer = filas[-1]["ticket_promedio"] if filas else 0
        ultimos_7 = filas[-7:]
        ventas_prom_7d = (
            redondear(sum(v["ventas"] for v in ultimos_7) / len(ultimos_7))
            if ultimos_7 else redondear(ventas)
        )
        filas.append({
            "fecha": fecha,
            "dia_semana": dow,
            "mes": fecha.month,
            "semana_anio": fecha.isocalendar().week,
            "es_fin_semana": dow in (0, 6),
            "pedidos": len(lista),
            "entregados": len(entregados),
            "cancelados": len([o for o in lista if o["estado"] == "CANCELADO"]),
            "ventas": redondear(ventas),
            "ticket_promedio": redondear(ventas / len(entregados)) if entregados else 0,
            "ventas_qr": redondear(qr),
            "ventas_efectivo": redondear(efectivo),
            "pedidos_delivery": len(delivery),
            "pedidos_recojo": len(recojo),
            "tiempo_medio_entrega": redondear(sum(tiempos) / len(tiempos)) if tiempos else 0,
            "merma_unidades": merma_por_fecha.get(fecha, 0),
            "ventas_ayer": ventas_ayer,
            "pedidos_ayer": pedidos_ayer,
            "ticket_ayer": ticket_ayer,
            "ventas_prom_7d": ventas_prom_7d,
        })
    return filas


def crear_pagos(ordenes: list[dict]) -> list[dict]:
    pagos = []
    for o in ordenes:
        if o["tipo_pago"] == "Efectivo":
            pagos.append({
                "pago_id": len(pagos) + 1,
                "pedido_id": o["pedido_id"],
                "fecha_pedido": o["fecha"],
                "medio": "Efectivo",
                "monto": o["total"],
                "estado": o["pago_estado"],
                "referencia": f"CAJA-{o['pedido_id']:06d}",
                "nro_operacion_banco": None,
                "creado_en": o["creado_en"],
                "confirmado_en": o["pago_confirmado_en"],
                "conciliado": bool(o["pago_confirmado_en"]),
                "banco": "CAJA",
            })
        else:
            pagos.append({
                "pago_id": len(pagos) + 1,
                "pedido_id": o["pedido_id"],
                "fecha_pedido": o["fecha"],
                "medio": "QR",
                "monto": o["total"],
                "estado": o["pago_estado"],
                "referencia": f"QR-{o['pedido_id']:06d}-{random.randint(100, 999)}",
                "nro_operacion_banco": (
                    f"BA-{random.randint(100000, 999999)}"
                    if o["pago_estado"] == "CONFIRMADO" else None
                ),
                "creado_en": o["creado_en"],
                "confirmado_en": o["pago_confirmado_en"],
                "conciliado": o["pago_estado"] == "CONFIRMADO",
                "banco": "BANCO_ANDINO",
            })
    return pagos


def crear_caja(ventas_diarias: list[dict], pagos: list[dict]) -> list[dict]:
    abonos_por_fecha = defaultdict(float)
    for p in pagos:
        if p["medio"] != "QR" or p["estado"] != "CONFIRMADO":
            continue
        if p["confirmado_en"] is None:
            continue
        abonos_por_fecha[p["confirmado_en"].date()] += p["monto"]

    filas = []
    for dia in ventas_diarias:
        abonos = redondear(abonos_por_fecha.get(dia["fecha"], 0.0))
        diferencia = redondear(dia["ventas_qr"] - abonos)
        if abs(diferencia) > 0.01 and random.random() < 0.65:
            diferencia = 0.0
        cantidad = 1 if abs(diferencia) > 0.01 else 0
        filas.append({
            "fecha": dia["fecha"],
            "ventas_totales": dia["ventas"],
            "ventas_qr": dia["ventas_qr"],
            "ventas_efectivo": dia["ventas_efectivo"],
            "abonos_confirmados": abonos,
            "diferencia": diferencia,
            "cantidad_diferencias": cantidad,
            "estado": "CON_JUSTIFICACION" if cantidad else "CONCILIADO",
            "justificacion": (
                random.choice(
                    ["Abono de un pedido de la caja anterior", "Diferencia de redondeo del banco"]
                )
                if cantidad else ""
            ),
        })
    return filas


def agregar_clientes(clientes: list[dict], ordenes: list[dict], detalles: list[dict]) -> list[dict]:
    por_cliente = defaultdict(list)
    for o in ordenes:
        por_cliente[o["cliente_id"]].append(o)
    categorias_por_cliente = defaultdict(Counter)
    pedido_a_cliente = {o["pedido_id"]: o["cliente_id"] for o in ordenes}
    for d in detalles:
        categorias_por_cliente[pedido_a_cliente[d["pedido_id"]]][d["categoria"]] += d["cantidad"]

    filas = []
    for cliente in clientes:
        lista = por_cliente.get(cliente["id"], [])
        entregados = [o for o in lista if o["estado"].startswith("ENTREGADO")]
        gasto = sum(o["total"] for o in entregados)
        ultimo = max((o["creado_en"] for o in entregados), default=None)
        categoria = categorias_por_cliente[cliente["id"]].most_common(1)
        dias_sin_pedido = (HOY.date() - ultimo.date()).days if ultimo else 999
        filas.append({
            "cliente_id": cliente["id"],
            "distrito": cliente["distrito"],
            "zona": cliente["zona"],
            "fecha_registro": cliente["fecha_registro"],
            "antiguedad_dias": (FIN - cliente["fecha_registro"]).days,
            "pedidos_total": len(lista),
            "pedidos_entregados": len(entregados),
            "gasto_total": redondear(gasto),
            "ticket_promedio": redondear(gasto / len(entregados)) if entregados else 0,
            "ultimo_pedido": ultimo,
            "dias_sin_pedido": dias_sin_pedido,
            "categoria_favorita": categoria[0][0] if categoria else "",
            "riesgo_churn": dias_sin_pedido > 30,
        })
    return filas


def agregar_repartidores(ordenes: list[dict]) -> list[dict]:
    por_repartidor = defaultdict(list)
    for o in ordenes:
        if o["repartidor_id"]:
            por_repartidor[o["repartidor_id"]].append(o)
    filas = []
    for repartidor in REPARTIDORES:
        lista = por_repartidor.get(repartidor["id"], [])
        entregas = [o for o in lista if o["estado"].startswith("ENTREGADO")]
        calificaciones = [o["calificacion"] for o in entregas if o["calificacion"]]
        filas.append({
            "repartidor_id": repartidor["id"],
            "codigo": repartidor["codigo"],
            "zona": repartidor["zona"],
            "vehiculo": repartidor["vehiculo"],
            "turno": repartidor["turno"],
            "capacidad_max": repartidor["capacidad_max"],
            "calificacion_promedio": (
                round(sum(calificaciones) / len(calificaciones), 2)
                if calificaciones else repartidor["calificacion_base"]
            ),
            "entregas": len(entregas),
            "pedidos_asignados": len(lista),
            "activo": True,
        })
    return filas


def cuota_credito(monto: float, plazo: int, tasa_anual: float = 18.0) -> tuple[float, float]:
    tasa = tasa_anual / 100 / 12
    cuota = monto * tasa / (1 - (1 + tasa) ** (-plazo))
    return redondear(cuota), redondear(cuota * plazo)


def sumar_meses(fecha: date, meses: int) -> date:
    total_meses = fecha.month - 1 + meses
    anio = fecha.year + total_meses // 12
    mes = total_meses % 12 + 1
    ultimo_dia = (date(anio + (mes == 12), (mes % 12) + 1, 1) - timedelta(days=1)).day
    return date(anio, mes, min(fecha.day, ultimo_dia))


def crear_credito(clientes: list[dict], ordenes: list[dict]) -> tuple[list[dict], list[dict]]:
    estados = [
        "ENVIADO", "EN_EVALUACION", "APROBADO", "CONDICIONADO",
        "RECHAZADO", "DESEMBOLSADO", "APROBADO", "ENVIADO"
    ]
    solicitudes = []
    cuotas = []
    for i in range(1, 11):
        fecha_solicitud = INICIO + timedelta(days=random.randint(2, max(3, DIAS_TOTALES - 5)))
        monto = round(random.choice([1500, 2000, 3000, 3500, 5000, 8000]), 2)
        plazo = random.choice([6, 9, 12, 18])
        tasa = 18.0
        cuota, total = cuota_credito(monto, plazo, tasa)
        estado = estados[(i - 1) % len(estados)]
        decidido = fecha_solicitud + timedelta(days=random.randint(1, 5))
        desembolsado = decidido + timedelta(days=1) if estado == "DESEMBOLSADO" else None
        solicitudes.append({
            "solicitud_id": i,
            "usuario_id": 2,
            "fecha_solicitud": fecha_solicitud,
            "monto_solicitado": monto,
            "plazo_meses": plazo,
            "tasa_anual": tasa,
            "cuota_mensual": cuota,
            "total_pagar": total,
            "estado": estado,
            "finalidad": "Segunda freidora",
            "ventas_compartidas": redondear(sum(o["total"] for o in ordenes if o["estado"].startswith("ENTREGADO"))),
            "comprobantes_compartidos": len([o for o in ordenes if o["estado"].startswith("ENTREGADO")]),
            "fecha_decision": decidido if estado not in {"ENVIADO", "EN_EVALUACION"} else None,
            "fecha_desembolso": desembolsado,
        })
        if estado in {"APROBADO", "DESEMBOLSADO"}:
            saldo = monto
            fecha_inicio = desembolsado or decidido
            for numero in range(1, plazo + 1):
                interes = redondear(saldo * (tasa / 100 / 12))
                capital = saldo if numero == plazo else redondear(cuota - interes)
                capital = min(capital, saldo)
                saldo_cuota = redondear(saldo - capital)
                vencimiento = sumar_meses(fecha_inicio, numero)
                pagada = vencimiento < HOY.date() and random.random() < 0.65
                cuotas.append({
                    "solicitud_id": i,
                    "numero": numero,
                    "fecha_vencimiento": vencimiento,
                    "capital": redondear(capital),
                    "interes": interes,
                    "cuota": redondear(capital + interes),
                    "saldo": saldo_cuota,
                    "estado": "PAGADA" if pagada else ("VENCIDA" if vencimiento < HOY.date() else "PENDIENTE"),
                    "pagado_en": (
                        datetime.combine(vencimiento, time(10, 0)) if pagada else None
                    ),
                    "nro_operacion_banco": f"BA-{random.randint(100000, 999999)}" if pagada else None,
                })
                saldo = saldo_cuota
    return solicitudes, cuotas


def crear_ml_credito(clientes: list[dict]) -> list[dict]:
    """Dataset ampliado y sintético para entrenar el modelo de riesgo crediticio.

    No reemplaza las 10 solicitudes operativas de la app ADMIN; agrega casos
    suficientes para que el comité pueda entrenar un clasificador académico.
    Se priorizan clientes con historial de compras y montos acordes a su venta
    mensual estimada.
    """
    finalidades = [
        "Segunda freidora", "Ampliación de local", "Compra de insumos",
        "Moto de reparto", "Equipo de cocina", "Capital de trabajo",
    ]
    elegibles = [
        c for c in clientes
        if c["pedidos_entregados"] >= 3 and c["gasto_total"] > 0
    ]
    pesos = [max(1.0, c["gasto_total"]) for c in elegibles]
    filas = []
    for i in range(1, 241):
        cliente = random.choices(elegibles, weights=pesos, k=1)[0]
        fecha_solicitud = INICIO + timedelta(days=random.randint(0, DIAS_TOTALES - 15))
        antiguedad = max(20, cliente["antiguedad_dias"])
        gasto_90d = cliente["gasto_total"] * random.uniform(0.65, 1.0)
        ventas_12m = redondear(gasto_90d * 4)
        pedidos_12m = max(
            1,
            int(round(cliente["pedidos_entregados"] * 4 * random.uniform(0.65, 1.0))),
        )
        ticket = redondear(ventas_12m / pedidos_12m) if pedidos_12m else 0
        ingreso = redondear(max(600.0, ventas_12m / 12 * random.uniform(1.2, 1.8)))
        monto_max = max(
            500,
            min(8000, int(round(ingreso * random.uniform(2.0, 5.0), -2))),
        )
        opciones_monto = [
            m for m in (500, 800, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 8000)
            if m <= monto_max
        ]
        monto = float(random.choice(opciones_monto))
        plazo = random.choice([6, 9, 12, 18, 24])
        tasa = round(random.uniform(16.0, 24.0), 1)
        cuota, _total = cuota_credito(monto, plazo, tasa)
        ratio = round(cuota / ingreso, 4) if ingreso else 1.0

        score = (
            32
            + min(24.0, pedidos_12m * 0.8)
            + min(20.0, ventas_12m / 400.0)
            + min(10.0, antiguedad / 60.0)
            + (5.0 if ticket >= 30 else 0.0)
            - (12.0 if cliente["dias_sin_pedido"] > 30 else 0.0)
            + random.gauss(0, 5)
        )
        score = max(0, min(100, round(score, 1)))
        prob_aprobacion = (
            1.0 / (1.0 + math.exp(-(score - 55) / 10.0))
            * (1.0 / (1.0 + math.exp((ratio - 0.55) * 5.0)))
        )
        prob_ruido = max(
            0.0,
            min(1.0, prob_aprobacion + random.gauss(0, 0.06)),
        )
        if prob_ruido >= 0.68:
            estado = "APROBADO"
        elif prob_ruido >= 0.40:
            estado = "CONDICIONADO"
        else:
            estado = "RECHAZADO"
        aprobado = estado == "APROBADO"
        prob_mora = max(
            0.02,
            min(
                0.55,
                0.28
                - (score - 50) / 400.0
                + max(0.0, ratio - 0.30) * 0.40,
            ),
        )
        mora_30d = (
            bool(random.random() < prob_mora) if aprobado else None
        )
        score_buro = max(300, min(850, int(300 + score * 5 + random.gauss(0, 28))))

        filas.append({
            "solicitud_id": i,
            "cliente_id": cliente["cliente_id"],
            "fecha_solicitud": fecha_solicitud,
            "antiguedad_dias": antiguedad,
            "pedidos_12m": pedidos_12m,
            "ventas_12m": ventas_12m,
            "ticket_promedio": ticket,
            "dias_sin_pedido": cliente["dias_sin_pedido"],
            "monto_solicitado": monto,
            "plazo_meses": plazo,
            "tasa_anual": tasa,
            "cuota_mensual": cuota,
            "ingreso_mensual_estimado": ingreso,
            "ratio_cuota_ingreso": ratio,
            "score_historial": score,
            "score_buro": score_buro,
            "garantia": random.random() < 0.45,
            "documentos_completos": random.random() < 0.78,
            "estado": estado,
            "aprobado": aprobado,
            "mora_30d": mora_30d,
            "finalidad": random.choice(finalidades),
        })
    return filas


def escribir_hoja(
    wb: Workbook,
    nombre: str,
    headers: list[str],
    rows: list[list],
    formatos: dict[str, str] | None = None,
    colores: str | None = None,
    anchos: dict[str, int] | None = None,
) -> None:
    ws = wb.create_sheet(nombre)
    ws.sheet_view.showGridLines = False
    ws.append(headers)
    if colores:
        ws.sheet_properties.tabColor = colores
    header_fill = PatternFill("solid", fgColor="E65100")
    header_font = Font(bold=True, color="FFFFFF", size=10)
    thin = Side(style="thin", color="F1F1F1")
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = Border(bottom=thin)
    for fila in rows:
        ws.append(fila)
    ws.freeze_panes = "A2"
    if ws.max_row >= 1:
        ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{ws.max_row}"
    formatos = formatos or {}
    for indice, header in enumerate(headers, start=1):
        letra = get_column_letter(indice)
        ancho = (anchos or {}).get(header, min(34, max(12, len(header) + 3)))
        ws.column_dimensions[letra].width = ancho
        formato = formatos.get(header)
        if formato:
            for celda in ws[letra][1:]:
                celda.number_format = formato
    ws.row_dimensions[1].height = 25


def crear_portada(wb: Workbook, conteos: list[tuple[str, int]]) -> None:
    ws = wb.active
    ws.title = "Portada"
    ws.sheet_view.showGridLines = False
    ws.sheet_properties.tabColor = "1B5E20"
    ws.column_dimensions["A"].width = 32
    ws.column_dimensions["B"].width = 25
    ws.column_dimensions["C"].width = 45

    ws.merge_cells("A1:C1")
    ws["A1"] = "Crocanti Chicken · Dataset simulado para Machine Learning"
    ws["A1"].font = Font(bold=True, size=20, color="FFFFFF")
    ws["A1"].fill = PatternFill("solid", fgColor="1B5E20")
    ws["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 40

    ws["A3"] = "Periodo"
    ws["B3"] = f"{INICIO.strftime('%d/%m/%Y')} al {FIN.strftime('%d/%m/%Y')}"
    ws["A4"] = "Aplicaciones"
    ws["B4"] = "CLIENTE · ADMIN · REPARTIDOR"
    ws["A5"] = "Generado"
    ws["B5"] = HOY.strftime("%d/%m/%Y %H:%M")
    ws["A6"] = "Registros de pedidos"
    ws["B6"] = dict(conteos).get("Pedidos", 0)

    for fila in range(3, 7):
        ws[f"A{fila}"].font = Font(bold=True, color="4B5563")
        ws[f"B{fila}"].font = Font(color="111827")

    ws["A8"] = "Contenido del libro"
    ws["A8"].font = Font(bold=True, size=13, color="E65100")
    ws.append([])
    fila = 9
    for nombre, cantidad in conteos:
        ws.cell(row=fila, column=1, value=nombre)
        ws.cell(row=fila, column=2, value=cantidad)
        ws.cell(row=fila, column=1).font = Font(bold=True)
        ws.cell(row=fila, column=2).number_format = "#,##0"
        fila += 1

    fila += 1
    ws.cell(row=fila, column=1, value="Uso recomendado").font = Font(bold=True, size=13, color="E65100")
    fila += 1
    recomendaciones = [
        "Entrena ETA con la hoja ML_ETA: objetivo minutos_entrega.",
        "Entrena producción con ML_Demanda: objetivo vendido por franja.",
        "Analiza ventas y merma con ML_Ventas y Produccion.",
        "Segmenta clientes con ML_Clientes y riesgo_churn.",
        "Entrena aprobación y mora de crédito con ML_Credito.",
        "Las decisiones de crédito no usan datos personales; solo agregados.",
        "Usa una división temporal: entrena con los primeros 70 días y prueba con los últimos 20.",
    ]
    for texto in recomendaciones:
        ws.cell(row=fila, column=1, value="•")
        ws.merge_cells(start_row=fila, start_column=2, end_row=fila, end_column=3)
        ws.cell(row=fila, column=2, value=texto).alignment = Alignment(wrap_text=True)
        fila += 1

    fila += 1
    ws.merge_cells(start_row=fila, start_column=1, end_row=fila, end_column=3)
    ws.cell(
        row=fila,
        column=1,
        value="Datos 100 % ficticios. No contienen nombres, correos, teléfonos, "
              "direcciones ni documentos de clientes reales.",
    ).font = Font(italic=True, color="9A3412")
    ws.cell(row=fila, column=1).fill = PatternFill("solid", fgColor="FEF3C7")
    ws.cell(row=fila, column=1).alignment = Alignment(wrap_text=True)


def crear_panel(wb: Workbook, ventas_diarias: list[dict], top_productos: list[dict], pagos: list[dict]) -> None:
    ws = wb.create_sheet("Panel_Simulacion")
    ws.sheet_view.showGridLines = False
    ws.sheet_properties.tabColor = "1565C0"
    ws["A1"] = "Panel de simulación · Crocanti Chicken"
    ws["A1"].font = Font(bold=True, size=18, color="1B5E20")
    ws["A2"] = "Los gráficos usan los datos de las hojas Ventas_Diarias y Top_Productos."
    ws["A2"].font = Font(color="6B7280", size=10)

    ws_v = wb["Ventas_Diarias"]
    fin = ws_v.max_row
    chart = LineChart()
    chart.title = "Ventas diarias"
    chart.y_axis.title = "S/"
    chart.x_axis.title = "Fecha"
    col_ventas = next(
        i for i, c in enumerate(ws_v[1], start=1) if c.value == "ventas"
    )
    data = Reference(ws_v, min_col=col_ventas, min_row=1, max_row=fin)
    cats = Reference(ws_v, min_col=1, min_row=2, max_row=fin)
    chart.add_data(data, titles_from_data=True)
    chart.set_categories(cats)
    chart.height = 8
    chart.width = 19
    ws.add_chart(chart, "A5")

    ws_t = wb["Top_Productos"]
    chart_bar = BarChart()
    chart_bar.title = "Top productos vendidos"
    chart_bar.y_axis.title = "Unidades"
    chart_bar.x_axis.title = "Producto"
    data = Reference(ws_t, min_col=4, min_row=1, max_row=min(11, ws_t.max_row))
    cats = Reference(ws_t, min_col=2, min_row=2, max_row=min(11, ws_t.max_row))
    chart_bar.add_data(data, titles_from_data=True)
    chart_bar.set_categories(cats)
    chart_bar.height = 8
    chart_bar.width = 19
    ws.add_chart(chart_bar, "A24")

    pie = PieChart()
    pie.title = "Participación por medio de pago"
    start_row = 43
    ws.cell(row=start_row, column=1, value="Medio")
    ws.cell(row=start_row, column=2, value="Monto")
    qr = sum(p["monto"] for p in pagos if p["medio"] == "QR" and p["estado"] == "CONFIRMADO")
    efectivo = sum(p["monto"] for p in pagos if p["medio"] == "Efectivo" and p["estado"] == "EFECTIVO")
    ws.cell(row=start_row + 1, column=1, value="QR")
    ws.cell(row=start_row + 1, column=2, value=round(qr, 2))
    ws.cell(row=start_row + 2, column=1, value="Efectivo")
    ws.cell(row=start_row + 2, column=2, value=round(efectivo, 2))
    data = Reference(ws, min_col=2, min_row=start_row, max_row=start_row + 2)
    cats = Reference(ws, min_col=1, min_row=start_row + 1, max_row=start_row + 2)
    pie.add_data(data, titles_from_data=True)
    pie.set_categories(cats)
    pie.height = 7
    pie.width = 12
    ws.add_chart(pie, "J24")


def crear_diccionario(wb: Workbook) -> None:
    filas = [
        ("Pedidos", "pedido_id", "entero", "Identificador único del pedido."),
        ("Pedidos", "creado_en", "fecha/hora", "Momento de creación del pedido en la app Cliente."),
        ("Pedidos", "cliente_id", "texto", "Cliente anonimizado (sin PII)."),
        ("Pedidos", "zona", "texto", "Zona de entrega: CENTRO, NORTE, SUR u OTROS."),
        ("Pedidos", "tipo_entrega", "texto", "DELIVERY o RECOJO."),
        ("Pedidos", "tipo_pago", "texto", "QR o Efectivo."),
        ("Pedidos", "estado", "texto", "Estado del flujo: PENDIENTE, EN_COCINA, LISTO, EN_CAMINO, ENTREGADO, ENTREGADO_PAGADO, CANCELADO."),
        ("Pedidos", "total", "decimal", "Monto total cobrado, incluido delivery."),
        ("Pedidos", "minutos_entrega", "decimal", "Tiempo real desde la creación hasta la entrega."),
        ("Pedidos", "eta_predicho", "decimal", "Predicción del modelo ETA."),
        ("Pedidos", "calificacion", "entero", "Calificación de 1 a 5 estrellas."),
        ("Detalle_Pedidos", "producto", "texto", "Nombre del producto vendido."),
        ("Detalle_Pedidos", "cantidad", "entero", "Unidades del producto."),
        ("Detalle_Pedidos", "subtotal", "decimal", "Cantidad por precio unitario."),
        ("Clientes_Anonimos", "riesgo_churn", "booleano", "1 si el cliente lleva más de 30 días sin pedido."),
        ("Repartidores", "capacidad_max", "entero", "Máximo de pedidos por salida: 3."),
        ("Asignaciones_Entregas", "salida_id", "texto", "Identificador de la salida agrupada."),
        ("Asignaciones_Entregas", "pedidos_en_salida", "entero", "Pedidos que comparten la misma salida."),
        ("Pagos", "estado", "texto", "CONFIRMADO, QR_GENERADO, PENDIENTE, EFECTIVO o ANULADO."),
        ("Pagos", "conciliado", "booleano", "Indica si el abono fue confirmado por el banco."),
        ("ETA_Modelo", "dentro_intervalo", "booleano", "Si el tiempo real cayó entre eta_minimo y eta_maximo."),
        ("Produccion", "vendido", "entero", "Pollo/combo realmente vendido en la franja."),
        ("Produccion", "sobrante", "entero", "Merma registrada por cocina."),
        ("Produccion", "faltante", "entero", "Unidades demandadas que no alcanzaron a prepararse."),
        ("Produccion", "tasa_merma", "decimal", "Sobrante dividido entre preparado."),
        ("Ventas_Diarias", "ventas", "decimal", "Ventas entregadas del día."),
        ("Ventas_Diarias", "tiempo_medio_entrega", "decimal", "Promedio de minutos de entrega del día."),
        ("Caja_Diaria", "diferencia", "decimal", "Ventas QR menos abonos confirmados."),
        ("Credito_Solicitudes", "estado", "texto", "Estado del crédito decidido por el comité."),
        ("Credito_Cuotas", "saldo", "decimal", "Saldo de capital después de la cuota."),
        ("ML_ETA", "minutos_entrega", "decimal", "Variable objetivo para ETA."),
        ("ML_ETA", "carga_cocina", "entero", "Pedidos en cocina al momento de calcular el ETA."),
        ("ML_ETA", "repartidores_disponibles", "entero", "Repartidores con turno activo al calcular el ETA."),
        ("ML_Demanda", "vendido", "entero", "Variable objetivo para pronóstico de producción."),
        ("ML_Demanda", "vendido_ayer_misma_franja", "entero", "Demanda del día anterior en la misma franja (lag 1)."),
        ("ML_Demanda", "promedio_7d_misma_franja", "decimal", "Promedio de los 7 días previos en la misma franja."),
        ("ML_Ventas", "ventas", "decimal", "Variable objetivo para pronóstico de ventas."),
        ("ML_Ventas", "ventas_ayer", "decimal", "Ventas del día anterior (lag 1)."),
        ("ML_Ventas", "ventas_prom_7d", "decimal", "Promedio de ventas de los 7 días previos."),
        ("ML_Clientes", "riesgo_churn", "booleano", "Variable objetivo para retención de clientes."),
        ("ML_Credito", "aprobado", "booleano", "Variable objetivo: 1 si la solicitud quedó APROBADA; 0 si CONDICIONADO o RECHAZADO."),
        ("ML_Credito", "mora_30d", "booleano", "Variable objetivo: mora mayor a 30 días (solo solicitudes aprobadas)."),
        ("ML_Credito", "ratio_cuota_ingreso", "decimal", "Cuota mensual dividida entre ingreso mensual estimado."),
        ("ML_Credito", "score_historial", "decimal", "Score construido con historial de compras (0-100)."),
    ]
    escribir_hoja(
        wb,
        "Diccionario_Datos",
        ["Hoja", "Campo", "Tipo", "Descripción"],
        [list(f) for f in filas],
        colores="6B7280",
        anchos={"Hoja": 24, "Campo": 28, "Tipo": 16, "Descripción": 80},
    )


def crear_resumen_ml(
    wb: Workbook,
    ordenes: list[dict],
    detalles: list[dict],
    produccion: list[dict],
    ventas_diarias: list[dict],
    clientes: list[dict],
    ml_credito: list[dict],
) -> None:
    entregados = [o for o in ordenes if o["estado"].startswith("ENTREGADO")]
    aprobados_credito = [c for c in ml_credito if c["aprobado"]]
    filas = [
        ["ETA / tiempo de entrega", "minutos_entrega", "distancia_km, carga_cocina, repartidores_disponibles, hora_sin, dia_semana, cantidad_items, total, es_delivery", len(entregados), "RandomForestRegressor o Gradient Boosting", "ML_ETA"],
        ["Demanda por franja", "vendido", "dia_semana, franja, esperado, minimo, maximo, mes, es_fin_semana, vendido_ayer_misma_franja, promedio_7d_misma_franja", len(produccion), "Serie temporal / RandomForest", "ML_Demanda"],
        ["Ventas diarias", "ventas", "dia_semana, mes, es_fin_semana, pedidos, ticket_promedio, ventas_ayer, ventas_prom_7d, merma", len(ventas_diarias), "Regresión / Prophet", "ML_Ventas"],
        ["Merma", "tasa_merma", "esperado, preparado, vendido, faltante, franja, dia_semana", len(produccion), "Clasificación / regresión", "Produccion"],
        ["Riesgo de abandono", "riesgo_churn", "antiguedad, pedidos, ticket_promedio, dias_sin_pedido, categoria_favorita", len(clientes), "Clasificación (árboles)", "ML_Clientes"],
        ["Crédito · aprobación", "aprobado", "antiguedad, pedidos_12m, ventas_12m, ticket_promedio, monto, plazo, ratio_cuota_ingreso, score_historial, score_buro, garantia, documentos_completos", len(ml_credito), "Clasificación (árboles / logistic regression)", "ML_Credito"],
        ["Crédito · mora", "mora_30d (solo aprobados)", "score_historial, score_buro, ratio_cuota_ingreso, monto, plazo, ventas_12m, garantia", len(aprobados_credito), "Clasificación para riesgo de impago", "ML_Credito"],
    ]
    escribir_hoja(
        wb,
        "Resumen_ML",
        ["Caso de uso", "Variable objetivo", "Variables de entrada", "Filas", "Modelo sugerido", "Hoja"],
        filas,
        colores="E65100",
        anchos={
            "Caso de uso": 28,
            "Variable objetivo": 22,
            "Variables de entrada": 78,
            "Filas": 10,
            "Modelo sugerido": 32,
            "Hoja": 24,
        },
    )


def main() -> None:
    clientes_base = crear_clientes()
    ordenes, detalles = generar_ordenes(clientes_base)
    agrupar_salidas(ordenes)
    resumen_detalle = crear_detalles_resumen(detalles, ordenes)
    produccion = crear_produccion(ordenes, detalles)
    ventas_diarias = crear_ventas_diarias(ordenes, produccion)
    pagos = crear_pagos(ordenes)
    caja = crear_caja(ventas_diarias, pagos)
    clientes = agregar_clientes(clientes_base, ordenes, detalles)
    repartidores = agregar_repartidores(ordenes)
    solicitudes, cuotas = crear_credito(clientes, ordenes)
    ml_credito = crear_ml_credito(clientes)

    top_productos = []
    for pid, datos in resumen_detalle["productos"].items():
        producto = PRODUCTOS_POR_ID[pid]
        top_productos.append({
            "producto_id": pid,
            "producto": producto[1],
            "categoria": producto[2],
            "unidades": datos["unidades"],
            "ventas": redondear(datos["ventas"]),
        })
    top_productos.sort(key=lambda x: x["unidades"], reverse=True)

    resumen_categorias = [
        {
            "categoria": categoria,
            "unidades": datos["unidades"],
            "ventas": redondear(datos["ventas"]),
        }
        for categoria, datos in resumen_detalle["categorias"].items()
    ]
    resumen_categorias.sort(key=lambda x: x["unidades"], reverse=True)

    asignaciones = []
    for idx, o in enumerate(ordenes, start=1):
        if not o["repartidor_id"]:
            continue
        asignaciones.append({
            "asignacion_id": f"ASI-{idx:06d}",
            "pedido_id": o["pedido_id"],
            "fecha": o["fecha"],
            "repartidor_id": o["repartidor_id"],
            "salida_id": o["salida_id"],
            "pedidos_en_salida": o["pedidos_en_salida"],
            "distancia_km": o["distancia_km"],
            "asignado_en": o["asignado_en"],
            "en_camino_en": o["en_camino_en"],
            "entregado_en": o["entregado_en"],
            "minutos_entrega": o["minutos_entrega"],
            "evidencia_foto": bool(o["entregado_en"]),
            "calificacion": o["calificacion"],
            "estado": o["estado"],
            "asignado_por": "ADMIN/CAJERO",
            "gestionado_por": "REPARTIDOR",
        })

    eta = [
        {
            "pedido_id": o["pedido_id"],
            "fecha": o["fecha"],
            "hora": o["hora"],
            "hora_sin": o["hora"],
            "distancia_km": o["distancia_km"],
            "carga_cocina": o["carga_cocina"],
            "repartidores_disponibles": o["repartidores_disponibles"],
            "dia_semana": o["dia_semana"],
            "es_fin_semana": o["es_fin_semana"],
            "cantidad_items": o["cantidad_items"],
            "total": o["total"],
            "es_delivery": o["tipo_entrega"] == "DELIVERY",
            "eta_predicho": o["eta_predicho"],
            "eta_minimo": o["eta_minimo"],
            "eta_maximo": o["eta_maximo"],
            "minutos_entrega": o["minutos_entrega"],
            "error_eta": o["error_eta"],
            "dentro_intervalo": (
                o["eta_minimo"] <= (o["minutos_entrega"] or 0) <= o["eta_maximo"]
            ),
            "modelo": "eta_rf_v1",
        }
        for o in ordenes if o["estado"].startswith("ENTREGADO")
    ]

    ml_demanda = [
        {
            "fecha": p["fecha"],
            "dia_semana": p["dia_semana"],
            "mes": p["mes"],
            "semana_anio": p["semana_anio"],
            "es_fin_semana": p["es_fin_semana"],
            "franja": p["franja"],
            "esperado": p["esperado"],
            "minimo": p["minimo"],
            "maximo": p["maximo"],
            "preparado": p["preparado"],
            "vendido": p["vendido"],
            "sobrante": p["sobrante"],
            "faltante": p["faltante"],
            "tasa_merma": p["tasa_merma"],
            "vendido_ayer_misma_franja": p["vendido_ayer_misma_franja"],
            "promedio_7d_misma_franja": p["promedio_7d_misma_franja"],
            "dentro_rango": p["dentro_rango"],
            "modelo": p["modelo"],
        }
        for p in produccion
    ]
    ml_ventas = ventas_diarias
    ml_clientes = clientes

    wb = Workbook()
    conteos = [
        ("Pedidos", len(ordenes)),
        ("Detalle_Pedidos", len(detalles)),
        ("Clientes_Anonimos", len(clientes)),
        ("Repartidores", len(repartidores)),
        ("Asignaciones_Entregas", len(asignaciones)),
        ("Pagos", len(pagos)),
        ("ETA_Modelo", len(eta)),
        ("Produccion", len(produccion)),
        ("Ventas_Diarias", len(ventas_diarias)),
        ("Caja_Diaria", len(caja)),
        ("Credito_Solicitudes", len(solicitudes)),
        ("Credito_Cuotas", len(cuotas)),
        ("ML_ETA", len(eta)),
        ("ML_Demanda", len(ml_demanda)),
        ("ML_Ventas", len(ml_ventas)),
        ("ML_Clientes", len(ml_clientes)),
        ("ML_Credito", len(ml_credito)),
    ]
    crear_portada(wb, conteos)

    fecha_fmt = "yyyy-mm-dd"
    fecha_hora_fmt = "yyyy-mm-dd hh:mm"
    moneda = '"S/ "#,##0.00'
    decimal = "0.00"
    entero = "0"
    pct = "0.0%"
    estado_por_pedido = {o["pedido_id"]: o["estado"] for o in ordenes}

    escribir_hoja(
        wb, "Pedidos",
        ["pedido_id", "numero_orden", "fecha", "hora", "minuto", "dia_semana", "nombre_dia", "es_fin_semana", "creado_en", "cliente_id", "distrito", "zona", "tienda_id", "tienda", "tipo_entrega", "distancia_km", "tipo_pago", "estado", "cantidad_items", "subtotal", "costo_delivery", "total", "costo_estimado", "margen_estimado", "es_promocion", "pago_estado", "pago_confirmado_en", "repartidor_id", "salida_id", "pedidos_en_salida", "asignado_en", "en_camino_en", "entregado_en", "minutos_preparacion", "minutos_entrega", "eta_predicho", "eta_minimo", "eta_maximo", "error_eta", "calificacion", "motivo_cancelacion"],
        [
            [o[campo] for campo in [
                "pedido_id", "numero_orden", "fecha", "hora", "minuto", "dia_semana", "nombre_dia", "es_fin_semana", "creado_en", "cliente_id", "distrito", "zona", "tienda_id", "tienda", "tipo_entrega", "distancia_km", "tipo_pago", "estado", "cantidad_items", "subtotal", "costo_delivery", "total", "costo_estimado", "margen_estimado", "es_promocion", "pago_estado", "pago_confirmado_en", "repartidor_id", "salida_id", "pedidos_en_salida", "asignado_en", "en_camino_en", "entregado_en", "minutos_preparacion", "minutos_entrega", "eta_predicho", "eta_minimo", "eta_maximo", "error_eta", "calificacion", "motivo_cancelacion"
            ]]
            for o in ordenes
        ],
        formatos={"fecha": fecha_fmt, "creado_en": fecha_hora_fmt, "pago_confirmado_en": fecha_hora_fmt, "asignado_en": fecha_hora_fmt, "en_camino_en": fecha_hora_fmt, "entregado_en": fecha_hora_fmt, "subtotal": moneda, "costo_delivery": moneda, "total": moneda, "costo_estimado": moneda, "margen_estimado": moneda, "distancia_km": decimal, "minutos_preparacion": entero, "minutos_entrega": entero, "eta_predicho": decimal, "eta_minimo": entero, "eta_maximo": entero, "error_eta": decimal, "calificacion": entero},
        colores="E65100",
    )

    escribir_hoja(
        wb, "Detalle_Pedidos",
        ["detalle_id", "pedido_id", "producto_id", "producto", "categoria", "cantidad", "precio_unitario", "subtotal", "costo_unitario", "costo_total", "promocion", "venta_valida"],
        [
            [d["detalle_id"], d["pedido_id"], d["producto_id"], d["producto"], d["categoria"], d["cantidad"], d["precio_unitario"], d["subtotal"], d["costo_unitario"], d["costo_total"], d["promocion"], estado_por_pedido.get(d["pedido_id"], "").startswith("ENTREGADO")]
            for d in detalles
        ],
        formatos={"precio_unitario": moneda, "subtotal": moneda, "costo_unitario": moneda, "costo_total": moneda, "cantidad": entero, "venta_valida": "0"},
        colores="F9A825",
    )

    escribir_hoja(
        wb, "Productos",
        ["producto_id", "nombre", "categoria", "precio_lista", "costo_estimado", "margen_pct", "disponible", "en_promocion"],
        [[p[0], p[1], p[2], p[3], redondear(p[3] * p[4]), round(1 - p[4], 4), True, p[1] in {"Alitas x6", "Combo Familiar", "Brownie"}] for p in PRODUCTOS],
        formatos={"precio_lista": moneda, "costo_estimado": moneda, "margen_pct": pct},
        colores="F9A825",
        anchos={"nombre": 24, "categoria": 16},
    )

    escribir_hoja(
        wb, "Clientes_Anonimos",
        ["cliente_id", "distrito", "zona", "fecha_registro", "antiguedad_dias", "pedidos_total", "pedidos_entregados", "gasto_total", "ticket_promedio", "ultimo_pedido", "dias_sin_pedido", "categoria_favorita", "riesgo_churn"],
        [[c[k] for k in ["cliente_id", "distrito", "zona", "fecha_registro", "antiguedad_dias", "pedidos_total", "pedidos_entregados", "gasto_total", "ticket_promedio", "ultimo_pedido", "dias_sin_pedido", "categoria_favorita", "riesgo_churn"]] for c in clientes],
        formatos={"fecha_registro": fecha_fmt, "ultimo_pedido": fecha_hora_fmt, "gasto_total": moneda, "ticket_promedio": moneda},
        colores="6A1B9A",
    )

    escribir_hoja(
        wb, "Tiendas",
        ["tienda_id", "nombre", "latitud", "longitud", "radio_km"],
        [[t["id"], t["nombre"], t["lat"], t["lon"], t["radio_km"]] for t in TIENDAS],
        formatos={"latitud": decimal, "longitud": decimal, "radio_km": decimal},
        colores="6A1B9A",
    )

    escribir_hoja(
        wb, "Repartidores",
        ["repartidor_id", "codigo", "zona", "vehiculo", "turno", "capacidad_max", "calificacion_promedio", "entregas", "pedidos_asignados", "activo"],
        [[r[k] for k in ["repartidor_id", "codigo", "zona", "vehiculo", "turno", "capacidad_max", "calificacion_promedio", "entregas", "pedidos_asignados", "activo"]] for r in repartidores],
        formatos={"calificacion_promedio": decimal, "capacidad_max": entero, "entregas": entero, "pedidos_asignados": entero},
        colores="2E7D32",
    )

    escribir_hoja(
        wb, "Asignaciones_Entregas",
        ["asignacion_id", "pedido_id", "fecha", "repartidor_id", "salida_id", "pedidos_en_salida", "distancia_km", "asignado_en", "en_camino_en", "entregado_en", "minutos_entrega", "evidencia_foto", "calificacion", "estado", "asignado_por", "gestionado_por"],
        [[a[k] for k in ["asignacion_id", "pedido_id", "fecha", "repartidor_id", "salida_id", "pedidos_en_salida", "distancia_km", "asignado_en", "en_camino_en", "entregado_en", "minutos_entrega", "evidencia_foto", "calificacion", "estado", "asignado_por", "gestionado_por"]] for a in asignaciones],
        formatos={"fecha": fecha_fmt, "asignado_en": fecha_hora_fmt, "en_camino_en": fecha_hora_fmt, "entregado_en": fecha_hora_fmt, "distancia_km": decimal, "minutos_entrega": entero},
        colores="2E7D32",
    )

    escribir_hoja(
        wb, "Pagos",
        ["pago_id", "pedido_id", "fecha_pedido", "medio", "monto", "estado", "referencia", "nro_operacion_banco", "creado_en", "confirmado_en", "conciliado", "banco"],
        [[p[k] for k in ["pago_id", "pedido_id", "fecha_pedido", "medio", "monto", "estado", "referencia", "nro_operacion_banco", "creado_en", "confirmado_en", "conciliado", "banco"]] for p in pagos],
        formatos={"fecha_pedido": fecha_fmt, "monto": moneda, "creado_en": fecha_hora_fmt, "confirmado_en": fecha_hora_fmt},
        colores="00838F",
    )

    escribir_hoja(
        wb, "ETA_Modelo",
        ["pedido_id", "fecha", "hora", "hora_sin", "distancia_km", "carga_cocina", "repartidores_disponibles", "dia_semana", "es_fin_semana", "cantidad_items", "total", "es_delivery", "eta_predicho", "eta_minimo", "eta_maximo", "minutos_entrega", "error_eta", "dentro_intervalo", "modelo"],
        [[e[k] for k in ["pedido_id", "fecha", "hora", "hora_sin", "distancia_km", "carga_cocina", "repartidores_disponibles", "dia_semana", "es_fin_semana", "cantidad_items", "total", "es_delivery", "eta_predicho", "eta_minimo", "eta_maximo", "minutos_entrega", "error_eta", "dentro_intervalo", "modelo"]] for e in eta],
        formatos={"fecha": fecha_fmt, "distancia_km": decimal, "total": moneda, "eta_predicho": decimal, "eta_minimo": entero, "eta_maximo": entero, "minutos_entrega": entero, "error_eta": decimal},
        colores="1565C0",
    )

    escribir_hoja(
        wb, "Produccion",
        ["fecha", "dia_semana", "mes", "semana_anio", "es_fin_semana", "franja", "label", "esperado", "minimo", "maximo", "sugerido", "preparado", "vendido", "sobrante", "faltante", "tasa_merma", "vendido_ayer_misma_franja", "promedio_7d_misma_franja", "dentro_rango", "modelo"],
        [[p[k] for k in ["fecha", "dia_semana", "mes", "semana_anio", "es_fin_semana", "franja", "label", "esperado", "minimo", "maximo", "sugerido", "preparado", "vendido", "sobrante", "faltante", "tasa_merma", "vendido_ayer_misma_franja", "promedio_7d_misma_franja", "dentro_rango", "modelo"]] for p in produccion],
        formatos={"fecha": fecha_fmt, "esperado": entero, "minimo": entero, "maximo": entero, "sugerido": entero, "preparado": entero, "vendido": entero, "sobrante": entero, "faltante": entero, "tasa_merma": pct, "vendido_ayer_misma_franja": entero, "promedio_7d_misma_franja": decimal},
        colores="2E7D32",
    )

    escribir_hoja(
        wb, "Ventas_Diarias",
        ["fecha", "dia_semana", "mes", "semana_anio", "es_fin_semana", "pedidos", "entregados", "cancelados", "ventas", "ticket_promedio", "ventas_qr", "ventas_efectivo", "pedidos_delivery", "pedidos_recojo", "tiempo_medio_entrega", "merma_unidades", "ventas_ayer", "pedidos_ayer", "ticket_ayer", "ventas_prom_7d"],
        [[v[k] for k in ["fecha", "dia_semana", "mes", "semana_anio", "es_fin_semana", "pedidos", "entregados", "cancelados", "ventas", "ticket_promedio", "ventas_qr", "ventas_efectivo", "pedidos_delivery", "pedidos_recojo", "tiempo_medio_entrega", "merma_unidades", "ventas_ayer", "pedidos_ayer", "ticket_ayer", "ventas_prom_7d"]] for v in ventas_diarias],
        formatos={"fecha": fecha_fmt, "pedidos": entero, "entregados": entero, "cancelados": entero, "ventas": moneda, "ticket_promedio": moneda, "ventas_qr": moneda, "ventas_efectivo": moneda, "pedidos_delivery": entero, "pedidos_recojo": entero, "tiempo_medio_entrega": decimal, "merma_unidades": entero, "ventas_ayer": moneda, "pedidos_ayer": entero, "ticket_ayer": moneda, "ventas_prom_7d": moneda},
        colores="E65100",
    )

    escribir_hoja(
        wb, "Caja_Diaria",
        ["fecha", "ventas_totales", "ventas_qr", "ventas_efectivo", "abonos_confirmados", "diferencia", "cantidad_diferencias", "estado", "justificacion"],
        [[c[k] for k in ["fecha", "ventas_totales", "ventas_qr", "ventas_efectivo", "abonos_confirmados", "diferencia", "cantidad_diferencias", "estado", "justificacion"]] for c in caja],
        formatos={"fecha": fecha_fmt, "ventas_totales": moneda, "ventas_qr": moneda, "ventas_efectivo": moneda, "abonos_confirmados": moneda, "diferencia": moneda, "cantidad_diferencias": entero},
        colores="C62828",
    )

    escribir_hoja(
        wb, "Credito_Solicitudes",
        ["solicitud_id", "usuario_id", "fecha_solicitud", "monto_solicitado", "plazo_meses", "tasa_anual", "cuota_mensual", "total_pagar", "estado", "finalidad", "ventas_compartidas", "comprobantes_compartidos", "fecha_decision", "fecha_desembolso"],
        [[s[k] for k in ["solicitud_id", "usuario_id", "fecha_solicitud", "monto_solicitado", "plazo_meses", "tasa_anual", "cuota_mensual", "total_pagar", "estado", "finalidad", "ventas_compartidas", "comprobantes_compartidos", "fecha_decision", "fecha_desembolso"]] for s in solicitudes],
        formatos={"fecha_solicitud": fecha_fmt, "monto_solicitado": moneda, "cuota_mensual": moneda, "total_pagar": moneda, "tasa_anual": decimal, "ventas_compartidas": moneda, "fecha_decision": fecha_fmt, "fecha_desembolso": fecha_fmt},
        colores="6A1B9A",
    )

    escribir_hoja(
        wb, "Credito_Cuotas",
        ["solicitud_id", "numero", "fecha_vencimiento", "capital", "interes", "cuota", "saldo", "estado", "pagado_en", "nro_operacion_banco"],
        [[c[k] for k in ["solicitud_id", "numero", "fecha_vencimiento", "capital", "interes", "cuota", "saldo", "estado", "pagado_en", "nro_operacion_banco"]] for c in cuotas],
        formatos={"fecha_vencimiento": fecha_fmt, "capital": moneda, "interes": moneda, "cuota": moneda, "saldo": moneda, "pagado_en": fecha_hora_fmt},
        colores="6A1B9A",
    )

    escribir_hoja(
        wb, "Top_Productos",
        ["producto_id", "producto", "categoria", "unidades", "ventas"],
        [[p["producto_id"], p["producto"], p["categoria"], p["unidades"], p["ventas"]] for p in top_productos[:15]],
        formatos={"unidades": entero, "ventas": moneda},
        colores="F9A825",
        anchos={"producto": 24, "categoria": 16},
    )

    escribir_hoja(
        wb, "Resumen_Categorias",
        ["categoria", "unidades", "ventas"],
        [[r["categoria"], r["unidades"], r["ventas"]] for r in resumen_categorias],
        formatos={"unidades": entero, "ventas": moneda},
        colores="F9A825",
    )

    escribir_hoja(
        wb, "ML_ETA",
        ["pedido_id", "fecha", "hora", "hora_sin", "distancia_km", "carga_cocina", "repartidores_disponibles", "dia_semana", "es_fin_semana", "cantidad_items", "total", "es_delivery", "eta_predicho", "eta_minimo", "eta_maximo", "minutos_entrega", "error_eta", "dentro_intervalo", "modelo"],
        [[e[k] for k in ["pedido_id", "fecha", "hora", "hora_sin", "distancia_km", "carga_cocina", "repartidores_disponibles", "dia_semana", "es_fin_semana", "cantidad_items", "total", "es_delivery", "eta_predicho", "eta_minimo", "eta_maximo", "minutos_entrega", "error_eta", "dentro_intervalo", "modelo"]] for e in eta],
        formatos={"fecha": fecha_fmt, "distancia_km": decimal, "total": moneda, "eta_predicho": decimal, "eta_minimo": entero, "eta_maximo": entero, "minutos_entrega": entero, "error_eta": decimal},
        colores="1565C0",
    )

    escribir_hoja(
        wb, "ML_Demanda",
        ["fecha", "dia_semana", "mes", "semana_anio", "es_fin_semana", "franja", "esperado", "minimo", "maximo", "preparado", "vendido", "sobrante", "faltante", "tasa_merma", "vendido_ayer_misma_franja", "promedio_7d_misma_franja", "dentro_rango", "modelo"],
        [[d[k] for k in ["fecha", "dia_semana", "mes", "semana_anio", "es_fin_semana", "franja", "esperado", "minimo", "maximo", "preparado", "vendido", "sobrante", "faltante", "tasa_merma", "vendido_ayer_misma_franja", "promedio_7d_misma_franja", "dentro_rango", "modelo"]] for d in ml_demanda],
        formatos={"fecha": fecha_fmt, "esperado": entero, "minimo": entero, "maximo": entero, "preparado": entero, "vendido": entero, "sobrante": entero, "faltante": entero, "tasa_merma": pct, "vendido_ayer_misma_franja": entero, "promedio_7d_misma_franja": decimal},
        colores="2E7D32",
    )

    escribir_hoja(
        wb, "ML_Ventas",
        ["fecha", "dia_semana", "mes", "semana_anio", "es_fin_semana", "pedidos", "entregados", "cancelados", "ventas", "ticket_promedio", "ventas_qr", "ventas_efectivo", "pedidos_delivery", "pedidos_recojo", "tiempo_medio_entrega", "merma_unidades", "ventas_ayer", "pedidos_ayer", "ticket_ayer", "ventas_prom_7d"],
        [[v[k] for k in ["fecha", "dia_semana", "mes", "semana_anio", "es_fin_semana", "pedidos", "entregados", "cancelados", "ventas", "ticket_promedio", "ventas_qr", "ventas_efectivo", "pedidos_delivery", "pedidos_recojo", "tiempo_medio_entrega", "merma_unidades", "ventas_ayer", "pedidos_ayer", "ticket_ayer", "ventas_prom_7d"]] for v in ml_ventas],
        formatos={"fecha": fecha_fmt, "pedidos": entero, "entregados": entero, "cancelados": entero, "ventas": moneda, "ticket_promedio": moneda, "ventas_qr": moneda, "ventas_efectivo": moneda, "pedidos_delivery": entero, "pedidos_recojo": entero, "tiempo_medio_entrega": decimal, "merma_unidades": entero, "ventas_ayer": moneda, "pedidos_ayer": entero, "ticket_ayer": moneda, "ventas_prom_7d": moneda},
        colores="E65100",
    )

    escribir_hoja(
        wb, "ML_Clientes",
        ["cliente_id", "distrito", "zona", "antiguedad_dias", "pedidos_total", "pedidos_entregados", "gasto_total", "ticket_promedio", "dias_sin_pedido", "categoria_favorita", "riesgo_churn"],
        [[c[k] for k in ["cliente_id", "distrito", "zona", "antiguedad_dias", "pedidos_total", "pedidos_entregados", "gasto_total", "ticket_promedio", "dias_sin_pedido", "categoria_favorita", "riesgo_churn"]] for c in ml_clientes],
        formatos={"antiguedad_dias": entero, "pedidos_total": entero, "pedidos_entregados": entero, "gasto_total": moneda, "ticket_promedio": moneda, "dias_sin_pedido": entero},
        colores="6A1B9A",
    )

    escribir_hoja(
        wb, "ML_Credito",
        ["solicitud_id", "cliente_id", "fecha_solicitud", "antiguedad_dias", "pedidos_12m", "ventas_12m", "ticket_promedio", "dias_sin_pedido", "monto_solicitado", "plazo_meses", "tasa_anual", "cuota_mensual", "ingreso_mensual_estimado", "ratio_cuota_ingreso", "score_historial", "score_buro", "garantia", "documentos_completos", "estado", "aprobado", "mora_30d", "finalidad"],
        [[c[k] for k in ["solicitud_id", "cliente_id", "fecha_solicitud", "antiguedad_dias", "pedidos_12m", "ventas_12m", "ticket_promedio", "dias_sin_pedido", "monto_solicitado", "plazo_meses", "tasa_anual", "cuota_mensual", "ingreso_mensual_estimado", "ratio_cuota_ingreso", "score_historial", "score_buro", "garantia", "documentos_completos", "estado", "aprobado", "mora_30d", "finalidad"]] for c in ml_credito],
        formatos={"fecha_solicitud": fecha_fmt, "pedidos_12m": entero, "ventas_12m": moneda, "ticket_promedio": moneda, "monto_solicitado": moneda, "plazo_meses": entero, "tasa_anual": decimal, "cuota_mensual": moneda, "ingreso_mensual_estimado": moneda, "ratio_cuota_ingreso": "0.00%", "score_historial": "0.0", "score_buro": entero},
        colores="6A1B9A",
    )

    crear_resumen_ml(wb, ordenes, detalles, produccion, ventas_diarias, clientes, ml_credito)
    crear_diccionario(wb)
    crear_panel(wb, ventas_diarias, top_productos, pagos)

    wb.save(SALIDA)
    print(f"OK Excel generado: {SALIDA}")
    print(f"   Pedidos: {len(ordenes)}")
    print(f"   Detalles: {len(detalles)}")
    print(f"   Filas ML ETA: {len(eta)}")
    print(f"   Filas producción: {len(produccion)}")


if __name__ == "__main__":
    main()
