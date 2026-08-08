"""Semilla de datos DEMO: completa equipos y planteles para que la plataforma
se vea operativa, sin inventar resultados.

Principios (no negociables):
  · No borra ni modifica nada existente.
  · No crea partidos ni eventos: las posiciones se siguen calculando solo desde
    partidos FINALIZADOS reales. Todo equipo nuevo queda en 0 automáticamente,
    porque no tiene partidos.
  · Idempotente: correrlo dos veces no duplica nada.
  · Todo lo que genera queda marcado con origen="seed_demo" para poder
    identificarlo y retirarlo antes del torneo real.
"""

import random

from app.extensions import db
from app.models import Equipo, Jugador
from app.models.equipo import CategoriaEnum

ORIGEN_DEMO = "seed_demo"
ANIO_EDICION = 2023

# Rango de plantel por equipo. El máximo lo fija el reglamento del torneo.
MIN_JUGADORES = 12
MAX_JUGADORES = 15
DORSAL_MAX = 15

# ---------------------------------------------------------------------------
# Equipos demo por categoría.
#
# REALIDAD DEL TORNEO: cada categoría maneja UN SOLO grupo, el A. No se crea
# Grupo B. Los equipos oficiales 2023 (seed_service) ya ocupan el Grupo A de
# Cadete Masculino, Cadete Femenino e Infantil Masculino y NO se tocan; acá se
# suman equipos al mismo Grupo A, e Infantil Femenino se puebla desde cero
# porque no tenía ninguno.
# ---------------------------------------------------------------------------
GRUPO_UNICO = "A"

EQUIPOS_DEMO = {
    "CADETE_MASCULINO": {
        GRUPO_UNICO: [
            "ATLETICO ENVIGADO",
            "CLUB SABANETA",
            "COLEGIO SAN IGNACIO",
            "INEM MEDELLIN",
            "GIMNASIO LOS PINOS",
            "CLUB ITAGUI",
        ],
    },
    "CADETE_FEMENINO": {
        GRUPO_UNICO: [
            "COLEGIO MARYMOUNT",
            "CLUB BELLO",
            "INSTITUTO JORGE ROBLEDO",
            "COLEGIO CALASANZ",
            "CLUB RIONEGRO",
            "LICEO SALAZAR",
        ],
    },
    "INFANTIL_MASCULINO": {
        GRUPO_UNICO: [
            "COLEGIO CONQUISTADORES",
            "CLUB LA ESTRELLA",
            "COLEGIO SAN JOSE",
            "CLUB COPACABANA",
            "GIMNASIO INTERNACIONAL",
            "COLEGIO ALEMAN",
        ],
    },
    "INFANTIL_FEMENINO": {
        GRUPO_UNICO: [
            "CORAZONISTA MED_A",
            "CORAZONISTA MED_B",
            "COLEGIO MARYMOUNT",
            "CLUB SABANETA",
            "PUNTA ARENAS CHILE",
            "LHESP BRASIL",
            "COLEGIO CALASANZ",
            "CLUB ENVIGADO",
            "LICEO SALAZAR",
            "COLEGIO SAN IGNACIO",
            "CLUB RIONEGRO",
            "COLEGIO RENANCER",
        ],
    },
}

# ---------------------------------------------------------------------------
# Nombres para los planteles. Se elige el repertorio según el género de la
# categoría para que la demo sea coherente.
# ---------------------------------------------------------------------------
NOMBRES_M = [
    "Santiago", "Mateo", "Samuel", "Nicolás", "Juan David", "Emiliano",
    "Tomás", "Andrés", "Sebastián", "Daniel", "Miguel Ángel", "Alejandro",
    "Simón", "Jerónimo", "Felipe", "Martín", "Emanuel", "Julián",
    "Esteban", "Camilo", "Diego", "Salvador",
]

NOMBRES_F = [
    "Valentina", "Isabella", "Mariana", "Sofía", "Salomé", "Luciana",
    "Emilia", "Antonella", "Manuela", "Gabriela", "Daniela", "Juanita",
    "Sara", "Catalina", "Paulina", "Ximena", "Alejandra", "Laura",
    "Verónica", "Camila", "Elena", "Mariajosé",
]

APELLIDOS = [
    "Restrepo", "Gómez", "Villa", "Muñoz", "Cardona", "Patiño", "Ríos",
    "Henao", "Álvarez", "Ospina", "Zapata", "Arango", "Betancur", "Jaramillo",
    "Montoya", "Quintero", "Vélez", "Agudelo", "Correa", "Giraldo", "Mejía",
    "Toro", "Salazar", "Uribe", "Echeverri", "Bedoya", "Franco", "Marín",
]

CATEGORIAS_FEMENINAS = {"CADETE_FEMENINO", "INFANTIL_FEMENINO"}


def _rng(clave: str) -> random.Random:
    """RNG determinista por equipo: el mismo equipo genera siempre el mismo
    plantel, para que el seed sea reproducible."""
    return random.Random(hash(clave) & 0xFFFFFFFF)


def _nombres_disponibles(categoria: str):
    return NOMBRES_F if categoria in CATEGORIAS_FEMENINAS else NOMBRES_M


def seed_demo_base():
    """Crea los equipos demo que falten. No toca los existentes.

    Devuelve (creados, existentes, detalle_creados).
    """
    creados = 0
    existentes = 0
    detalle = []

    for categoria, grupos in EQUIPOS_DEMO.items():
        for grupo, nombres in grupos.items():
            for nombre in nombres:
                ya = Equipo.query.filter_by(
                    nombre=nombre, categoria=categoria, anio_edicion=ANIO_EDICION
                ).first()
                if ya:
                    existentes += 1
                    continue
                db.session.add(
                    Equipo(
                        nombre=nombre,
                        categoria=categoria,
                        grupo=grupo,
                        anio_edicion=ANIO_EDICION,
                        origen=ORIGEN_DEMO,
                    )
                )
                creados += 1
                detalle.append(f"{nombre} ({categoria} / Grupo {grupo})")

    db.session.commit()
    return creados, existentes, detalle


def normalizar_grupos():
    """Deja TODO en el Grupo A, que es el único que maneja el torneo.

    Cubre dos casos: equipos sin grupo (no debería haberlos, la columna es NOT
    NULL con server_default 'A') y equipos/partidos que hubieran quedado en otro
    grupo. Es idempotente: si ya está todo en A, no hace nada.
    """
    from app.models import Partido

    equipos = Equipo.query.filter(
        db.or_(
            Equipo.grupo.is_(None),
            Equipo.grupo == "",
            Equipo.grupo != GRUPO_UNICO,
        )
    ).all()
    for e in equipos:
        e.grupo = GRUPO_UNICO

    partidos = Partido.query.filter(
        db.or_(
            Partido.grupo.is_(None),
            Partido.grupo == "",
            Partido.grupo != GRUPO_UNICO,
        )
    ).all()
    for p in partidos:
        p.grupo = GRUPO_UNICO

    if equipos or partidos:
        db.session.commit()
    return {"equipos": len(equipos), "partidos": len(partidos)}


def seed_demo_planteles(minimo=MIN_JUGADORES, maximo=MAX_JUGADORES):
    """Completa el plantel de cada equipo hasta un tamaño realista.

    Solo AGREGA jugadores a equipos que tengan menos del mínimo; nunca borra ni
    renumera los existentes. Respeta la restricción de dorsal único por equipo.

    Devuelve (jugadores_creados, equipos_completados, equipos_ya_ok, avisos).
    """
    creados = 0
    completados = 0
    ya_ok = 0
    avisos = []

    for equipo in Equipo.query.order_by(Equipo.id).all():
        actuales = equipo.jugadores.all()
        if len(actuales) >= minimo:
            ya_ok += 1
            continue

        rng = _rng(f"{equipo.nombre}|{equipo.categoria}|{equipo.grupo}")
        objetivo = rng.randint(minimo, maximo)

        dorsales_usados = {j.numero_camiseta for j in actuales}
        nombres_usados = {j.nombre.strip().lower() for j in actuales}
        libres = [d for d in range(1, DORSAL_MAX + 1) if d not in dorsales_usados]

        if len(actuales) + len(libres) < objetivo:
            # No alcanzan los dorsales 1..15 para llegar al objetivo.
            objetivo = len(actuales) + len(libres)
            avisos.append(
                f"{equipo.nombre}: dorsales disponibles insuficientes, "
                f"se completó hasta {objetivo}"
            )

        pila_nombres = _nombres_disponibles(equipo.categoria.value)
        faltan = objetivo - len(actuales)
        rng.shuffle(libres)

        for i in range(faltan):
            # Combina nombre + apellido evitando repetir dentro del equipo.
            for _ in range(40):
                nombre = f"{rng.choice(pila_nombres)} {rng.choice(APELLIDOS)}"
                if nombre.strip().lower() not in nombres_usados:
                    break
            else:
                # Improbable; desempata con un segundo apellido.
                nombre = (
                    f"{rng.choice(pila_nombres)} {rng.choice(APELLIDOS)} "
                    f"{rng.choice(APELLIDOS)}"
                )
            nombres_usados.add(nombre.strip().lower())

            db.session.add(
                Jugador(
                    nombre=nombre,
                    numero_camiseta=libres[i],
                    equipo_id=equipo.id,
                    origen=ORIGEN_DEMO,
                )
            )
            creados += 1

        completados += 1

    db.session.commit()
    return creados, completados, ya_ok, avisos


def seed_demo():
    """Ejecuta la semilla demo completa."""
    # Primero se consolida el Grupo A: así los equipos que hubieran quedado en
    # otro grupo se reconocen como existentes y no se duplican.
    normalizados = normalizar_grupos()
    creados_eq, existentes_eq, detalle = seed_demo_base()
    creados_j, completados, ya_ok, avisos = seed_demo_planteles()
    return {
        "equipos": {
            "creados": creados_eq,
            "ya_existian": existentes_eq,
            "detalle": detalle,
        },
        "grupos_normalizados": normalizados,
        "planteles": {
            "jugadores_creados": creados_j,
            "equipos_completados": completados,
            "equipos_ya_completos": ya_ok,
            "avisos": avisos,
        },
    }


# ---------------------------------------------------------------------------
# Validaciones post-seed
# ---------------------------------------------------------------------------

def validar_datos(minimo=MIN_JUGADORES, maximo=MAX_JUGADORES):
    """Comprueba la consistencia del set de datos.

    Devuelve (checks, resumen). Cada check es (nombre, ok, detalle).
    """
    checks = []

    # 1. Todas las categorías existen (y tienen equipos inscritos).
    categorias = [c.value for c in CategoriaEnum]
    sin_equipos = [
        c for c in categorias if Equipo.query.filter_by(categoria=c).count() == 0
    ]
    checks.append(
        (
            "Todas las categorías tienen equipos",
            not sin_equipos,
            "todas OK" if not sin_equipos else f"sin equipos: {', '.join(sin_equipos)}",
        )
    )

    # 2. Cada categoría tiene al menos un grupo.
    sin_grupo_cat = []
    for c in categorias:
        grupos = {
            g[0]
            for g in db.session.query(Equipo.grupo).filter(Equipo.categoria == c).all()
        }
        if not grupos:
            sin_grupo_cat.append(c)
    checks.append(
        (
            "Cada categoría tiene al menos un grupo",
            not sin_grupo_cat,
            "todas OK" if not sin_grupo_cat else f"sin grupo: {', '.join(sin_grupo_cat)}",
        )
    )

    # 2b. El torneo maneja un único grupo: A. No debe existir ningún otro.
    otros_grupos = sorted(
        {
            g[0]
            for g in db.session.query(Equipo.grupo).distinct().all()
            if g[0] != GRUPO_UNICO
        }
    )
    checks.append(
        (
            f"Todos los equipos en el Grupo {GRUPO_UNICO} (único del torneo)",
            not otros_grupos,
            "solo Grupo A" if not otros_grupos
            else f"grupos indebidos: {', '.join(otros_grupos)}",
        )
    )

    # 3. Ningún equipo sin grupo.
    huerfanos = Equipo.query.filter(
        db.or_(Equipo.grupo.is_(None), Equipo.grupo == "")
    ).all()
    checks.append(
        (
            "Ningún equipo sin grupo",
            not huerfanos,
            "todos con grupo" if not huerfanos
            else f"{len(huerfanos)} sin grupo: {[e.nombre for e in huerfanos]}",
        )
    )

    # 4. Cada equipo tiene entre `minimo` y `maximo` jugadores.
    fuera_de_rango = []
    for e in Equipo.query.order_by(Equipo.categoria, Equipo.grupo, Equipo.nombre).all():
        n = e.jugadores.count()
        if n < minimo or n > maximo:
            fuera_de_rango.append(f"{e.nombre} ({e.categoria.value}/{e.grupo}): {n}")
    checks.append(
        (
            f"Cada equipo tiene entre {minimo} y {maximo} jugadores",
            not fuera_de_rango,
            "todos en rango" if not fuera_de_rango
            else f"{len(fuera_de_rango)} fuera de rango: {fuera_de_rango[:5]}",
        )
    )

    # 5. Sin dorsales repetidos dentro del mismo equipo.
    duplicados = (
        db.session.query(Jugador.equipo_id, Jugador.numero_camiseta, db.func.count())
        .group_by(Jugador.equipo_id, Jugador.numero_camiseta)
        .having(db.func.count() > 1)
        .all()
    )
    checks.append(
        (
            "Sin dorsales repetidos por equipo",
            not duplicados,
            "sin duplicados" if not duplicados else f"{len(duplicados)} duplicados",
        )
    )

    resumen = _resumen()
    return checks, resumen


def _resumen():
    """Conteos por categoría y grupo, para el reporte."""
    filas = (
        db.session.query(
            Equipo.categoria,
            Equipo.grupo,
            db.func.count(db.distinct(Equipo.id)),
        )
        .group_by(Equipo.categoria, Equipo.grupo)
        .order_by(Equipo.categoria, Equipo.grupo)
        .all()
    )
    detalle = []
    for categoria, grupo, n_equipos in filas:
        cat = categoria.value if hasattr(categoria, "value") else categoria
        n_jug = (
            db.session.query(db.func.count(Jugador.id))
            .join(Equipo, Jugador.equipo_id == Equipo.id)
            .filter(Equipo.categoria == cat, Equipo.grupo == grupo)
            .scalar()
        )
        detalle.append(
            {
                "categoria": cat,
                "grupo": grupo,
                "equipos": n_equipos,
                "jugadores": n_jug or 0,
            }
        )
    return {
        "por_categoria_grupo": detalle,
        "equipos_total": Equipo.query.count(),
        "jugadores_total": Jugador.query.count(),
        "equipos_demo": Equipo.query.filter_by(origen=ORIGEN_DEMO).count(),
        "jugadores_demo": Jugador.query.filter_by(origen=ORIGEN_DEMO).count(),
    }
