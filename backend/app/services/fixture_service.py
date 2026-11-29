"""Generador del fixture de la fase de grupos a partir de los equipos reales.

El flujo de la pantalla es en tres pasos, y este módulo da uno por función:

1. `estado()` — los equipos de cada categoría con su grupo, y si la categoría
   ya tiene fixture. `guardar_grupos()` reparte los equipos en grupos.
2. `armar(config)` — calcula el fixture SIN guardar nada (la vista previa).
3. `generar(config)` — vuelve a calcularlo y lo guarda en una transacción. La
   vista previa y lo guardado salen iguales porque el cálculo es determinista:
   no hay azar, el orden sale de los ids.

Reglas:
  · Todos contra todos dentro de cada grupo, una sola vuelta.
  · Un equipo juega como máximo un partido por día, y sus jornadas van en orden
    (la 2 nunca antes que la 1).
  · No se pisa ningún partido real que ya esté en esa cancha a esa hora.
  · Solo se usan equipos reales (origen NULL); los de la demo no cuentan.
  · Una categoría que ya tiene partidos de grupos no se vuelve a generar: hay
    que borrar antes su fixture (`borrar`), y eso solo se puede si ninguno de
    esos partidos tiene acta.
"""

import string
from datetime import date, datetime, timedelta

from app.extensions import db
from app.models import Equipo, Evento, Partido, TiempoMuerto
from app.models.equipo import CategoriaEnum
from app.models.partido import EstadoPartidoEnum
from app.utils.errors import ConflictError, ValidationError
from app.utils.fases import es_fase_de_grupos

FASE = "GRUPOS"
GRUPOS_VALIDOS = tuple(string.ascii_uppercase[:8])  # A..H
MAX_DIAS = 31
MAX_CANCHAS = 10


def _valor(v):
    return getattr(v, "value", v)


def _equipos_reales(categoria):
    return (
        Equipo.query.filter(Equipo.categoria == categoria, Equipo.origen.is_(None))
        .order_by(Equipo.grupo, Equipo.nombre, Equipo.id)
        .all()
    )


def _partidos_de_grupos(categoria):
    """Partidos reales de la fase de grupos de la categoría."""
    partidos = Partido.query.filter(
        Partido.categoria == categoria, Partido.origen.is_(None)
    ).all()
    return [p for p in partidos if es_fase_de_grupos(p.fase)]


def _con_acta(partidos):
    """Los partidos que ya se empezaron o tienen algo anotado en el acta."""
    ids = [p.id for p in partidos]
    if not ids:
        return []
    con_eventos = {
        pid
        for (pid,) in db.session.query(Evento.partido_id)
        .filter(Evento.partido_id.in_(ids))
        .distinct()
    }
    con_tm = {
        pid
        for (pid,) in db.session.query(TiempoMuerto.partido_id)
        .filter(TiempoMuerto.partido_id.in_(ids))
        .distinct()
    }
    return [
        p
        for p in partidos
        if p.estado != EstadoPartidoEnum.PROGRAMADO or p.id in con_eventos or p.id in con_tm
    ]


# --- Paso 1: estado y grupos ------------------------------------------------


def estado():
    categorias = []
    for cat in CategoriaEnum:
        partidos = _partidos_de_grupos(cat.value)
        categorias.append(
            {
                "categoria": cat.value,
                "equipos": [
                    {"id": e.id, "nombre": e.nombre, "grupo": e.grupo}
                    for e in _equipos_reales(cat.value)
                ],
                "partidos_grupos": len(partidos),
                "partidos_jugados": len(_con_acta(partidos)),
            }
        )
    return {"categorias": categorias}


def guardar_grupos(categoria, grupos):
    """`grupos`: {equipo_id: "A"}. Todos los equipos reales de la categoría."""
    if _partidos_de_grupos(categoria):
        raise ConflictError(
            "Esta categoría ya tiene fixture. Para cambiar los grupos, borra "
            "primero su fixture."
        )
    equipos = {e.id: e for e in _equipos_reales(categoria)}
    desconocidos = [eid for eid in grupos if eid not in equipos]
    if desconocidos:
        raise ValidationError(
            details={"grupos": "Hay equipos que no son de esta categoría."}
        )
    for eid, grupo in grupos.items():
        equipos[eid].grupo = grupo
    db.session.commit()
    return estado()


# --- Paso 2: armar el fixture ------------------------------------------------


def _jornadas(equipos):
    """Todos contra todos por el método del círculo.

    Devuelve una lista de jornadas; cada jornada, una lista de (local,
    visitante). Con número impar de equipos, uno descansa en cada jornada. La
    localía se alterna para que nadie sea siempre local.
    """
    eq = list(equipos)
    if len(eq) % 2:
        eq.append(None)
    n = len(eq)
    jornadas = []
    for r in range(n - 1):
        pares = []
        for i in range(n // 2):
            a, b = eq[i], eq[n - 1 - i]
            if a is None or b is None:
                continue
            if (i == 0 and r % 2) or (i > 0 and i % 2):
                a, b = b, a
            pares.append((a, b))
        jornadas.append(pares)
        eq = [eq[0], eq[-1], *eq[1:-1]]
    return jornadas


def _horarios(inicio, fin, minutos):
    """Horas de inicio desde `inicio` hasta `fin` (inclusive), cada `minutos`."""
    horas = []
    actual = datetime.combine(date(2000, 1, 1), inicio)
    tope = datetime.combine(date(2000, 1, 1), fin)
    while actual <= tope:
        horas.append(actual.time())
        actual += timedelta(minutes=minutos)
    return horas


def _dias(desde, hasta, sin_partidos):
    dias, d = [], desde
    while d <= hasta:
        if d not in sin_partidos:
            dias.append(d)
        d += timedelta(days=1)
    return dias


def _minutos(t):
    return t.hour * 60 + t.minute


def armar(config):
    """Calcula el fixture sin guardar. `config` ya validado por el schema."""
    categorias = config["categorias"]
    errores, avisos = [], []

    # Qué se va a jugar: jornadas de cada grupo.
    por_jugar = []  # (jornada, orden_grupo, categoria, grupo, local, visitante)
    resumen = []
    orden_grupo = 0
    for cat in categorias:
        if _partidos_de_grupos(cat):
            errores.append(
                f"{_etiqueta(cat)} ya tiene fixture. Bórralo primero si lo quieres rehacer."
            )
            continue
        equipos = _equipos_reales(cat)
        if len(equipos) < 2:
            errores.append(f"{_etiqueta(cat)} tiene menos de 2 equipos.")
            continue
        grupos = {}
        for e in equipos:
            grupos.setdefault(e.grupo, []).append(e)
        for grupo in sorted(grupos):
            miembros = sorted(grupos[grupo], key=lambda e: e.id)
            if len(miembros) < 2:
                errores.append(
                    f"En {_etiqueta(cat)} el grupo {grupo} tiene un solo equipo "
                    f"({miembros[0].nombre}). Muévelo a otro grupo."
                )
                continue
            jornadas = _jornadas(miembros)
            for n, pares in enumerate(jornadas, start=1):
                for local, visitante in pares:
                    por_jugar.append((n, orden_grupo, cat, grupo, local, visitante))
            resumen.append(
                {
                    "categoria": cat,
                    "grupo": grupo,
                    "equipos": len(miembros),
                    "partidos": len(miembros) * (len(miembros) - 1) // 2,
                    "jornadas": len(jornadas),
                }
            )
            orden_grupo += 1

    if errores:
        return {"errores": errores, "avisos": [], "resumen": [], "partidos": [], "sin_lugar": []}

    # Dónde y cuándo: días × horas × canchas.
    dias = _dias(config["desde"], config["hasta"], set(config["dias_sin_partidos"]))
    horas = _horarios(config["hora_inicio"], config["hora_fin"], config["minutos_por_partido"])
    canchas = config["canchas"]
    duracion = config["minutos_por_partido"]

    # Lo que ya está ocupado por partidos reales en esos días.
    existentes = (
        Partido.query.filter(
            Partido.origen.is_(None),
            Partido.fecha >= config["desde"],
            Partido.fecha <= config["hasta"],
        ).all()
        if dias
        else []
    )

    def choca(dia, hora, cancha):
        m = _minutos(hora)
        return any(
            p.fecha == dia and p.cancha == cancha and abs(_minutos(p.hora) - m) < duracion
            for p in existentes
        )

    libres = [
        (dia, hora, cancha)
        for dia in dias
        for hora in horas
        for cancha in canchas
        if not choca(dia, hora, cancha)
    ]
    ocupado = set()
    juega = {}  # (equipo_id, dia) -> True
    ultimo_dia = {}  # equipo_id -> último día con partido

    # Jornada por jornada, mezclando categorías y grupos dentro de cada una.
    por_jugar.sort(key=lambda x: (x[0], x[1]))
    partidos, sin_lugar = [], []
    for jornada, _, cat, grupo, local, visitante in por_jugar:
        piso = max(ultimo_dia.get(local.id, date.min), ultimo_dia.get(visitante.id, date.min))
        lugar = next(
            (
                s
                for s in libres
                if s not in ocupado
                and s[0] > piso
                and not juega.get((local.id, s[0]))
                and not juega.get((visitante.id, s[0]))
            ),
            None,
        )
        fila = {
            "categoria": cat,
            "grupo": grupo,
            "jornada": jornada,
            "local": {"id": local.id, "nombre": local.nombre},
            "visitante": {"id": visitante.id, "nombre": visitante.nombre},
        }
        if lugar is None:
            sin_lugar.append(fila)
            continue
        dia, hora, cancha = lugar
        ocupado.add(lugar)
        juega[(local.id, dia)] = juega[(visitante.id, dia)] = True
        ultimo_dia[local.id] = ultimo_dia[visitante.id] = dia
        partidos.append(
            {**fila, "fecha": dia.isoformat(), "hora": hora.strftime("%H:%M"), "cancha": cancha}
        )

    partidos.sort(key=lambda p: (p["fecha"], p["hora"], canchas.index(p["cancha"])))
    if sin_lugar:
        avisos.append(
            f"{len(sin_lugar)} partido(s) no caben en los días y horarios elegidos. "
            "Agrega días, canchas u horas, o acorta el tiempo entre partidos."
        )
    if partidos:
        usados = sorted({p["fecha"] for p in partidos})
        avisos_dias = [d.isoformat() for d in dias if d.isoformat() not in usados]
        if avisos_dias and not sin_lugar:
            avisos.append(
                f"Sobran {len(avisos_dias)} día(s) sin partidos de grupos: quedan libres "
                "para la fase final."
            )
    return {
        "errores": [],
        "avisos": avisos,
        "resumen": resumen,
        "partidos": partidos,
        "sin_lugar": sin_lugar,
    }


def _etiqueta(categoria):
    return _valor(categoria).replace("_", " ").title()


# --- Paso 3: guardar ---------------------------------------------------------


def generar(config):
    plan = armar(config)
    if plan["errores"]:
        raise ValidationError(
            "No se puede generar el fixture.", details={"fixture": " ".join(plan["errores"])}
        )
    if plan["sin_lugar"]:
        raise ConflictError(plan["avisos"][0])
    if not plan["partidos"]:
        raise ValidationError(details={"fixture": "No hay partidos para crear."})

    for p in plan["partidos"]:
        db.session.add(
            Partido(
                equipo_local_id=p["local"]["id"],
                equipo_visitante_id=p["visitante"]["id"],
                fecha=date.fromisoformat(p["fecha"]),
                hora=datetime.strptime(p["hora"], "%H:%M").time(),
                cancha=p["cancha"],
                categoria=p["categoria"],
                grupo=p["grupo"],
                fase=FASE,
                estado=EstadoPartidoEnum.PROGRAMADO,
                goles_local=0,
                goles_visitante=0,
                duracion_tiempo=config["duracion_tiempo"],
            )
        )
    db.session.commit()
    return {"creados": len(plan["partidos"]), "resumen": plan["resumen"]}


def borrar(categoria):
    """Borra el fixture de grupos de la categoría si todavía no se jugó nada."""
    partidos = _partidos_de_grupos(categoria)
    jugados = _con_acta(partidos)
    if jugados:
        raise ConflictError(
            f"Ya hay {len(jugados)} partido(s) de esta categoría con acta, así que el "
            "fixture no se puede borrar completo. Cambia los partidos uno por uno en Partidos."
        )
    for p in partidos:
        db.session.delete(p)
    db.session.commit()
    return {"borrados": len(partidos)}


def intercambiar(a_id, b_id):
    """Intercambia día, hora y cancha de dos partidos (el calendario editable).

    Se hace en un solo paso: moverlos uno por uno chocaría con la regla de
    «una cancha, un partido a la vez». Solo partidos que no han empezado.
    """
    if a_id == b_id:
        raise ValidationError(details={"b": "Elige dos partidos distintos."})
    partidos = {p.id: p for p in Partido.query.filter(Partido.id.in_([a_id, b_id])).all()}
    if len(partidos) != 2:
        from app.utils.errors import NotFoundError

        raise NotFoundError("Partido no encontrado")
    a, b = partidos[a_id], partidos[b_id]
    for p in (a, b):
        if _valor(p.estado) != EstadoPartidoEnum.PROGRAMADO.value:
            raise ConflictError("Solo se mueven partidos que todavía no han empezado.")
    a.fecha, b.fecha = b.fecha, a.fecha
    a.hora, b.hora = b.hora, a.hora
    a.cancha, b.cancha = b.cancha, a.cancha
    db.session.commit()
    return [a.to_dict(), b.to_dict()]

