"""Genera un fixture demo completo: partidos con acta y marcadores realistas.

Los partidos se crean con sus GOLES como eventos, no escribiendo el marcador a
mano: así el acta, los goleadores y la tabla de posiciones cuentan lo mismo (la
tabla `eventos` es la fuente de verdad del marcador).

Todo lo que genera queda marcado con origen="seed_demo".
"""

import random
from datetime import datetime, timedelta

from app.extensions import db
from app.models import Arbitro, Equipo, Evento, Jugador, Partido

ORIGEN_DEMO = "seed_demo"

# Marcadores típicos de balonmano juvenil: entre 25 y 38 goles por equipo.
GOLES_MIN = 25
GOLES_MAX = 38

CANCHAS = ["Cancha Hermano Gumer", "Coliseo Hermano Gumer"]
HORARIOS = ["08:30", "10:00", "11:30", "13:00", "14:30", "16:00", "17:30", "19:00"]

DURACION_TIEMPO = 30  # minutos por tiempo


def _dias_de_juego(inicio, fin, excluir):
    """Días entre inicio y fin, saltando los excluidos (p. ej. día recreativo)."""
    dias, d = [], inicio
    while d <= fin:
        if d not in excluir:
            dias.append(d)
        d += timedelta(days=1)
    return dias


def _rondas_round_robin(equipos, n_rondas, rng):
    """Emparejamientos por el método del círculo. Cada equipo juega una vez por
    ronda (si son impares, uno descansa)."""
    eq = list(equipos)
    rng.shuffle(eq)
    if len(eq) % 2:
        eq.append(None)  # descansa
    n = len(eq)
    rondas = []
    for _ in range(min(n_rondas, n - 1)):
        pares = [
            (eq[i], eq[n - 1 - i])
            for i in range(n // 2)
            if eq[i] is not None and eq[n - 1 - i] is not None
        ]
        rondas.append(pares)
        eq = [eq[0]] + [eq[-1]] + eq[1:-1]  # rota dejando fijo el primero
    return rondas


def _repartir_goles(total, jugadores, rng):
    """Reparte `total` goles entre los jugadores, con reparto desigual realista:
    unos pocos concentran la mayoría y el portero casi no anota."""
    # Pesos decrecientes: los primeros de la lista son los más anotadores.
    pesos = [max(1, len(jugadores) - i) ** 1.4 for i in range(len(jugadores))]
    elegidos = rng.choices(jugadores, weights=pesos, k=total)
    return elegidos


def generar_fixture(
    rondas=3,
    fecha_inicio=None,
    fecha_fin=None,
    dias_sin_partidos=None,
    fecha_finales=None,
    semilla=2023,
):
    """Crea el fixture de clasificación (con resultados) y deja libre el día de
    finales.

    Idempotente por emparejamiento: si dos equipos ya se enfrentaron en esa
    categoría, no se vuelve a crear el partido.
    """
    rng = random.Random(semilla)

    fechas_existentes = [f for (f,) in db.session.query(Partido.fecha).distinct().all()]
    inicio = fecha_inicio or (min(fechas_existentes) if fechas_existentes else None)
    fin = fecha_fin or (max(fechas_existentes) if fechas_existentes else None)
    if not inicio or not fin:
        raise ValueError(
            "No hay partidos de los que deducir las fechas del torneo. "
            "Indicá --desde y --hasta."
        )
    finales = fecha_finales or fin
    excluir = set(dias_sin_partidos or [])
    excluir.add(finales)  # el último día es solo para finales y premiación

    dias = _dias_de_juego(inicio, finales - timedelta(days=1), excluir)
    if not dias:
        raise ValueError("No quedan días de juego disponibles en ese rango.")

    arbitros = Arbitro.query.order_by(Arbitro.id).all()

    # --- 1. Armar los emparejamientos por categoría ---
    pendientes = []
    for categoria in [c[0] for c in db.session.query(Equipo.categoria).distinct().all()]:
        cat = getattr(categoria, "value", categoria)
        equipos = Equipo.query.filter_by(categoria=cat, grupo="A").order_by(Equipo.id).all()
        if len(equipos) < 2:
            continue
        for ronda in _rondas_round_robin(equipos, rondas, rng):
            for local, visitante in ronda:
                pendientes.append((cat, local, visitante))

    # --- 2. Repartir en días/horarios/canchas sin que un equipo juegue dos
    #        veces el mismo día ---
    ocupados = {}   # (fecha, hora, cancha) -> True
    carga = {}      # fecha -> nº de partidos ya asignados ese día
    juega_hoy = {}  # (fecha, equipo_id) -> True
    creados, omitidos = 0, 0

    for cat, local, visitante in pendientes:
        ya = Partido.query.filter(
            Partido.categoria == cat,
            db.or_(
                db.and_(
                    Partido.equipo_local_id == local.id,
                    Partido.equipo_visitante_id == visitante.id,
                ),
                db.and_(
                    Partido.equipo_local_id == visitante.id,
                    Partido.equipo_visitante_id == local.id,
                ),
            ),
        ).first()
        if ya:
            omitidos += 1
            continue

        slot = None
        # Se prueban los días menos cargados primero: si no, el algoritmo llena
        # las primeras jornadas al tope y deja media semana vacía.
        for dia in sorted(dias, key=lambda d: (carga.get(d, 0), d)):
            if juega_hoy.get((dia, local.id)) or juega_hoy.get((dia, visitante.id)):
                continue
            for hora in HORARIOS:
                for cancha in CANCHAS:
                    if not ocupados.get((dia, hora, cancha)):
                        slot = (dia, hora, cancha)
                        break
                if slot:
                    break
            if slot:
                break
        if not slot:
            omitidos += 1
            continue

        dia, hora, cancha = slot
        ocupados[(dia, hora, cancha)] = True
        carga[dia] = carga.get(dia, 0) + 1
        juega_hoy[(dia, local.id)] = True
        juega_hoy[(dia, visitante.id)] = True

        partido = Partido(
            equipo_local_id=local.id,
            equipo_visitante_id=visitante.id,
            fecha=dia,
            hora=datetime.strptime(hora, "%H:%M").time(),
            cancha=cancha,
            categoria=cat,
            grupo="A",
            # Con tilde: el frontend lo muestra en mayúsculas por CSS, que
            # conserva los acentos («CLASIFICACIÓN»).
            fase="Clasificación",
            estado="PROGRAMADO",
            duracion_tiempo=DURACION_TIEMPO,
            origen=ORIGEN_DEMO,
        )
        db.session.add(partido)
        db.session.flush()

        _jugar_partido(partido, local, visitante, arbitros, rng)
        creados += 1

    db.session.commit()
    return {
        "creados": creados,
        "omitidos": omitidos,
        "dias": len(dias),
        "desde": dias[0],
        "hasta": dias[-1],
        "finales": finales,
    }


def _jugar_partido(partido, local, visitante, arbitros, rng):
    """Simula el partido: genera los goles como eventos y cierra el acta."""
    jug_local = local.jugadores.order_by(Jugador.numero_camiseta).all()
    jug_visita = visitante.jugadores.order_by(Jugador.numero_camiseta).all()
    if not jug_local or not jug_visita:
        return  # sin plantel no se puede armar el acta; queda PROGRAMADO

    goles_l = rng.randint(GOLES_MIN, GOLES_MAX)
    goles_v = rng.randint(GOLES_MIN, GOLES_MAX)

    eventos = []
    for equipo, jugadores, total in (
        (local, jug_local, goles_l),
        (visitante, jug_visita, goles_v),
    ):
        anotadores = _repartir_goles(total, jugadores, rng)
        # Los goles se reparten a lo largo de los dos tiempos.
        minutos = sorted(rng.randint(1, DURACION_TIEMPO * 2) for _ in range(total))
        for orden, (jugador, minuto) in enumerate(zip(anotadores, minutos), start=1):
            eventos.append(
                Evento(
                    partido_id=partido.id,
                    equipo_id=equipo.id,
                    jugador_id=jugador.id,
                    tipo="GOL",
                    minuto=minuto,
                    tiempo="PRIMER_TIEMPO" if minuto <= DURACION_TIEMPO else "SEGUNDO_TIEMPO",
                    orden_en_equipo=orden,
                )
            )

    # Un par de sanciones por partido, sin repetir jugador (regla del acta:
    # máximo una amonestación por jugador).
    for equipo, jugadores in ((local, jug_local), (visitante, jug_visita)):
        for tipo, cuantos in (("TARJETA_AMARILLA", rng.randint(0, 2)),
                              ("EXCLUSION_2MIN", rng.randint(0, 2))):
            for jugador in rng.sample(jugadores, min(cuantos, len(jugadores))):
                minuto = rng.randint(1, DURACION_TIEMPO * 2)
                eventos.append(
                    Evento(
                        partido_id=partido.id,
                        equipo_id=equipo.id,
                        jugador_id=jugador.id,
                        tipo=tipo,
                        minuto=minuto,
                        tiempo="PRIMER_TIEMPO" if minuto <= DURACION_TIEMPO else "SEGUNDO_TIEMPO",
                    )
                )

    db.session.add_all(eventos)

    # Marcador final y parcial del primer tiempo, contados desde los eventos.
    goles = [e for e in eventos if e.tipo == "GOL"]
    partido.goles_local = sum(1 for e in goles if e.equipo_id == local.id)
    partido.goles_visitante = sum(1 for e in goles if e.equipo_id == visitante.id)
    partido.goles_local_t1 = sum(
        1 for e in goles if e.equipo_id == local.id and e.tiempo == "PRIMER_TIEMPO"
    )
    partido.goles_visita_t1 = sum(
        1 for e in goles if e.equipo_id == visitante.id and e.tiempo == "PRIMER_TIEMPO"
    )

    # Cronómetro y cierre del acta.
    inicio = datetime.combine(partido.fecha, partido.hora)
    partido.inicio_t1 = inicio
    partido.fin_t1 = inicio + timedelta(minutes=DURACION_TIEMPO)
    partido.inicio_t2 = partido.fin_t1 + timedelta(minutes=10)
    partido.fin_t2 = partido.inicio_t2 + timedelta(minutes=DURACION_TIEMPO)
    partido.estado = "FINALIZADO"
    partido.planillero_nombre = "Planillero 1"
    if len(arbitros) >= 2:
        partido.arbitros = list(rng.sample(arbitros, 2))
