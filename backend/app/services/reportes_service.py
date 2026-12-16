"""Reportes para descargar: el Excel del torneo.

Lo pidió la organización para la persona de estadísticas: «bajar la
información». Un solo libro con todo lo público del torneo (posiciones,
goleadores, resultados, jugadores y cada jugada), listo para filtrar.

Reglas, las mismas del sitio:
  - Solo cuentan los partidos FINALIZADOS y los eventos vigentes (un gol
    borrado del acta no existe).
  - Los datos de la demo no entran si están ocultos (`solo_reales`).
  - NADA de la inscripción privada (documentos, fechas de nacimiento, fotos):
    este libro lo puede bajar el rol ESTADISTICAS.
"""

import io
from collections import defaultdict
from datetime import datetime, timezone

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from app.models import Equipo, Evento, Jugador, Partido
from app.models.evento import TipoEventoEnum
from app.models.partido import EstadoPartidoEnum
from app.services import estadisticas_service
from app.utils.demo import solo_reales

CATEGORIA_LABEL = {
    "CADETE_MASCULINO": "Cadete Masculino",
    "CADETE_FEMENINO": "Cadete Femenino",
    "INFANTIL_MASCULINO": "Infantil Masculino",
    "INFANTIL_FEMENINO": "Infantil Femenino",
}
FASE_LABEL = {
    "GRUPOS": "Fase de grupos",
    "OCTAVOS": "Octavos de final",
    "CUARTOS": "Cuartos de final",
    "SEMIFINAL": "Semifinal",
    "TERCER_PUESTO": "Tercer puesto",
    "QUINTO_PUESTO": "Quinto puesto",
    "FINAL": "Final",
}
ESTADO_LABEL = {
    "PROGRAMADO": "Programado",
    "EN_CURSO": "En curso",
    "FINALIZADO": "Finalizado",
}
EVENTO_LABEL = {
    "GOL": "Gol",
    "TARJETA_AMARILLA": "Amonestación",
    "EXCLUSION_2MIN": "Exclusión 2'",
    "TARJETA_ROJA": "Descalificación",
}

_ENCABEZADO = Font(bold=True, color="FFFFFF")
_FONDO = PatternFill("solid", fgColor="0F1923")
_TITULO = Font(bold=True, size=14)


def _valor(x):
    return x.value if hasattr(x, "value") else x


def _categoria(c):
    c = _valor(c)
    return CATEGORIA_LABEL.get(c, c)


def _fase(fase):
    if not fase:
        return ""
    return FASE_LABEL.get(fase.strip().upper(), fase)


def _escribir(hoja, fila):
    """Agrega una fila. Los textos van SIEMPRE como texto: un nombre que empiece
    por «=» no puede convertirse en una fórmula al abrir el archivo."""
    hoja.append(fila)
    for celda in hoja[hoja.max_row]:
        if isinstance(celda.value, str):
            celda.data_type = "s"


def _hoja(libro, titulo, encabezados, anchos):
    hoja = libro.create_sheet(titulo)
    hoja.append(encabezados)
    for i, celda in enumerate(hoja[1]):
        celda.font = _ENCABEZADO
        celda.fill = _FONDO
        celda.alignment = Alignment(vertical="center")
        hoja.column_dimensions[get_column_letter(i + 1)].width = anchos[i]
    hoja.freeze_panes = "A2"
    return hoja


def _cerrar(hoja):
    """Filtros en el encabezado, para ordenar y filtrar en Excel."""
    if hoja.max_row > 1:
        hoja.auto_filter.ref = hoja.dimensions


def _partidos(categoria):
    query = solo_reales(Partido.query, Partido)
    if categoria:
        query = query.filter(Partido.categoria == categoria)
    return query.order_by(Partido.fecha, Partido.hora, Partido.id).all()


def _equipos(categoria):
    query = solo_reales(Equipo.query, Equipo)
    if categoria:
        query = query.filter(Equipo.categoria == categoria)
    return query.order_by(Equipo.categoria, Equipo.grupo, Equipo.nombre).all()


def _eventos_finalizados(partido_ids):
    if not partido_ids:
        return []
    return (
        Evento.vigentes()
        .filter(Evento.partido_id.in_(partido_ids))
        .order_by(Evento.partido_id, Evento.minuto, Evento.id)
        .all()
    )


def libro_torneo(categoria=None, ahora=None):
    """El Excel del torneo (bytes). `categoria` lo limita a una sola."""
    ahora = ahora or datetime.now(timezone.utc)
    partidos = _partidos(categoria)
    equipos = _equipos(categoria)
    nombre_equipo = {e.id: e.nombre for e in equipos}
    finalizados = [p for p in partidos if _valor(p.estado) == EstadoPartidoEnum.FINALIZADO.value]
    eventos = _eventos_finalizados([p.id for p in finalizados])
    jugadores_query = solo_reales(Jugador.query, Jugador).filter(
        Jugador.equipo_id.in_(list(nombre_equipo) or [0])
    )
    jugadores = jugadores_query.all()
    jugador_por_id = {j.id: j for j in jugadores}

    libro = Workbook()

    # --- Resumen ---
    resumen = libro.active
    resumen.title = "Resumen"
    resumen.column_dimensions["A"].width = 32
    resumen.column_dimensions["B"].width = 40
    goles = sum(p.goles_local + p.goles_visitante for p in finalizados)
    filas = [
        ("Medellín Handball Cup — Reporte del torneo", None),
        ("", None),
        ("Categoría", _categoria(categoria) if categoria else "Todas"),
        ("Generado", ahora.astimezone().strftime("%Y-%m-%d %H:%M")),
        ("Equipos", len(equipos)),
        ("Jugadores", len(jugadores)),
        ("Partidos programados", len(partidos)),
        ("Partidos jugados (finalizados)", len(finalizados)),
        ("Goles", goles),
        ("", None),
        ("Solo cuentan los partidos finalizados. Las hojas tienen filtros en el encabezado.", None),
    ]
    for etiqueta, valor in filas:
        _escribir(resumen, [etiqueta, valor])
    resumen["A1"].font = _TITULO

    # --- Posiciones (una tabla por categoría y grupo) ---
    hoja = _hoja(
        libro,
        "Posiciones",
        ["Categoría", "Grupo", "Pos.", "Equipo", "PJ", "PG", "PE", "PP", "GF", "GC", "DG", "PTS"],
        [20, 8, 6, 32, 6, 6, 6, 6, 6, 6, 6, 6],
    )
    grupos = sorted({(_valor(e.categoria), e.grupo) for e in equipos})
    for cat, grupo in grupos:
        tabla = estadisticas_service.posiciones(categoria=cat, grupo=grupo)
        for pos, f in enumerate(tabla, start=1):
            _escribir(
                hoja,
                [_categoria(cat), grupo, pos, f["nombre_equipo"], f["pj"], f["pg"], f["pe"],
                 f["pp"], f["gf"], f["gc"], f["dg"], f["pts"]],
            )
    _cerrar(hoja)

    # --- Goleadores ---
    hoja = _hoja(
        libro, "Goleadores", ["Pos.", "Jugador", "Equipo", "Categoría", "Grupo", "Goles"],
        [6, 32, 32, 20, 8, 8],
    )
    for pos, g in enumerate(
        estadisticas_service.goleadores(categoria=categoria, limit=None), start=1
    ):
        _escribir(
            hoja,
            [pos, g["nombre_jugador"], g["nombre_equipo"], _categoria(g["categoria"]), g["grupo"], g["goles"]],
        )
    _cerrar(hoja)

    # --- Resultados (todos los partidos; marcador solo si terminó) ---
    hoja = _hoja(
        libro,
        "Resultados",
        ["N.º", "Fecha", "Hora", "Categoría", "Grupo", "Fase", "Cancha", "Local",
         "Goles local", "Goles visitante", "Visitante", "Descanso", "Estado"],
        [6, 12, 7, 20, 8, 18, 16, 30, 8, 8, 30, 10, 12],
    )
    for p in partidos:
        termino = _valor(p.estado) == EstadoPartidoEnum.FINALIZADO.value
        descanso = (
            f"{p.goles_local_t1}-{p.goles_visita_t1}"
            if termino and p.goles_local_t1 is not None and p.goles_visita_t1 is not None
            else ""
        )
        _escribir(
            hoja,
            [
                p.id,
                p.fecha,
                p.hora.strftime("%H:%M") if p.hora else "",
                _categoria(p.categoria),
                p.grupo,
                _fase(p.fase),
                p.cancha or "",
                p.equipo_local.nombre if p.equipo_local else "",
                p.goles_local if termino else None,
                p.goles_visitante if termino else None,
                p.equipo_visitante.nombre if p.equipo_visitante else "",
                descanso,
                ESTADO_LABEL.get(_valor(p.estado), _valor(p.estado)),
            ],
        )
        hoja.cell(row=hoja.max_row, column=2).number_format = "yyyy-mm-dd"
    _cerrar(hoja)

    # --- Jugadores: goles y sanciones de cada uno ---
    conteo = defaultdict(lambda: defaultdict(int))
    jugados = defaultdict(set)  # jugador -> partidos en los que tuvo alguna incidencia
    for e in eventos:
        if e.jugador_id:
            conteo[e.jugador_id][_valor(e.tipo)] += 1
            jugados[e.jugador_id].add(e.partido_id)
    partidos_equipo = defaultdict(int)
    for p in finalizados:
        partidos_equipo[p.equipo_local_id] += 1
        partidos_equipo[p.equipo_visitante_id] += 1

    hoja = _hoja(
        libro,
        "Jugadores",
        ["Categoría", "Grupo", "Equipo", "Camiseta", "Jugador", "PJ equipo", "Goles",
         "Amonestaciones", "Exclusiones 2'", "Descalificaciones"],
        [20, 8, 32, 9, 32, 10, 8, 14, 13, 16],
    )
    equipo_por_id = {e.id: e for e in equipos}
    for j in sorted(
        jugadores,
        key=lambda j: (
            _valor(equipo_por_id[j.equipo_id].categoria),
            equipo_por_id[j.equipo_id].nombre,
            Jugador.clave_camiseta(j.numero_camiseta),
        ),
    ):
        eq = equipo_por_id[j.equipo_id]
        c = conteo[j.id]
        _escribir(
            hoja,
            [
                _categoria(eq.categoria),
                eq.grupo,
                eq.nombre,
                j.numero_camiseta,
                j.nombre,
                partidos_equipo[eq.id],
                c[TipoEventoEnum.GOL.value],
                c[TipoEventoEnum.TARJETA_AMARILLA.value],
                c[TipoEventoEnum.EXCLUSION_2MIN.value],
                c[TipoEventoEnum.TARJETA_ROJA.value],
            ],
        )
    _cerrar(hoja)

    # --- Jugadas: cada evento de cada partido finalizado ---
    partido_por_id = {p.id: p for p in finalizados}
    hoja = _hoja(
        libro,
        "Jugadas",
        ["Partido N.º", "Fecha", "Categoría", "Partido", "Minuto", "Tiempo", "Equipo",
         "Camiseta", "Jugador", "Incidencia"],
        [11, 12, 20, 44, 8, 8, 30, 9, 32, 16],
    )
    for e in eventos:
        p = partido_por_id[e.partido_id]
        j = jugador_por_id.get(e.jugador_id)
        local = p.equipo_local.nombre if p.equipo_local else "—"
        visita = p.equipo_visitante.nombre if p.equipo_visitante else "—"
        _escribir(
            hoja,
            [
                p.id,
                p.fecha,
                _categoria(p.categoria),
                f"{local} vs {visita}",
                e.minuto,
                "2.º" if e.tiempo == "SEGUNDO_TIEMPO" else "1.º",
                nombre_equipo.get(e.equipo_id, ""),
                j.numero_camiseta if j else None,
                j.nombre if j else "",
                EVENTO_LABEL.get(_valor(e.tipo), _valor(e.tipo)),
            ],
        )
        hoja.cell(row=hoja.max_row, column=2).number_format = "yyyy-mm-dd"
    _cerrar(hoja)

    salida = io.BytesIO()
    libro.save(salida)
    return salida.getvalue()
