from app.extensions import db
from app.models import Equipo, Jugador
from app.services.equipo_service import get_equipo_or_404
from app.utils.demo import solo_reales
from app.utils.errors import ConflictError, NotFoundError, ValidationError


def _check_camiseta_unica(equipo_id, numero_camiseta, exclude_id=None):
    if numero_camiseta is None:  # sin número: no choca con nadie
        return
    query = Jugador.query.filter_by(
        equipo_id=equipo_id, numero_camiseta=numero_camiseta
    )
    if exclude_id is not None:
        query = query.filter(Jugador.id != exclude_id)
    if query.first() is not None:
        raise ConflictError(
            f"El número de camiseta {numero_camiseta} ya está en uso en este equipo"
        )


def list_jugadores(equipo_id=None, categoria=None):
    query = solo_reales(Jugador.query, Jugador)
    if equipo_id is not None:
        query = query.filter(Jugador.equipo_id == equipo_id)
    if categoria:
        query = query.join(Equipo).filter(Equipo.categoria == categoria)
    return [j.to_dict() for j in query.order_by(*Jugador.orden_por_camiseta()).all()]


def get_jugador_or_404(jugador_id):
    jugador = db.session.get(Jugador, jugador_id)
    if jugador is None:
        raise NotFoundError(f"Jugador {jugador_id} no encontrado")
    return jugador


def get_jugador(jugador_id):
    return get_jugador_or_404(jugador_id).to_dict()


def create_jugador(data):
    get_equipo_or_404(data["equipo_id"])  # valida existencia del equipo
    _check_camiseta_unica(data["equipo_id"], data.get("numero_camiseta"))

    jugador = Jugador(
        nombre=data["nombre"],
        numero_camiseta=data.get("numero_camiseta"),
        equipo_id=data["equipo_id"],
        foto_url=data.get("foto_url"),
    )
    db.session.add(jugador)
    db.session.commit()
    return jugador.to_dict()


def update_jugador(jugador_id, data):
    jugador = get_jugador_or_404(jugador_id)

    nuevo_equipo = data.get("equipo_id", jugador.equipo_id)
    nuevo_numero = data.get("numero_camiseta", jugador.numero_camiseta)

    if "equipo_id" in data:
        get_equipo_or_404(nuevo_equipo)

    if "equipo_id" in data or "numero_camiseta" in data:
        _check_camiseta_unica(nuevo_equipo, nuevo_numero, exclude_id=jugador.id)

    for field, value in data.items():
        setattr(jugador, field, value)
    db.session.commit()
    return jugador.to_dict()


def delete_jugador(jugador_id):
    """Borra un jugador sin eventos en ningún acta.

    Si tiene goles o sanciones registrados, borrarlo dejaba esos eventos con
    jugador_id NULL: el gol seguía en el marcador pero desaparecía de la tabla
    de goleadores y del detalle del partido.
    """
    jugador = get_jugador_or_404(jugador_id)
    if jugador.eventos.count() > 0:
        raise ConflictError(
            f"«{jugador.nombre}» tiene goles o sanciones registrados en actas: "
            "no se puede eliminar sin alterar esos resultados."
        )
    from app.models import Partido

    if Partido.query.filter_by(mvp_jugador_id=jugador.id).first():
        raise ConflictError(
            f"«{jugador.nombre}» fue elegido MVP de un partido: "
            "no se puede eliminar sin borrar ese reconocimiento."
        )
    db.session.delete(jugador)
    db.session.commit()


def actualizar_camisetas(equipo_ids, cambios):
    """Pone o cambia números de camiseta de jugadores de esos equipos.

    `cambios` = {jugador_id: numero o None}. Sin repetir número dentro de cada
    equipo; se aplica en dos pasos para permitir intercambios (7 <-> 9) sin
    chocar con la unicidad de la base. Lo usa la mesa desde la planilla.
    """
    from sqlalchemy.exc import IntegrityError

    jugadores = {j.id: j for j in Jugador.query.filter(Jugador.equipo_id.in_(equipo_ids)).all()}
    if set(cambios) - set(jugadores):
        raise ValidationError(details={"jugadores": "Hay jugadores que no son de este partido."})

    por_equipo = {}
    for jid, j in jugadores.items():
        numero = cambios.get(jid, j.numero_camiseta)
        if numero is None:
            continue
        dueno = por_equipo.setdefault(j.equipo_id, {})
        if numero in dueno:
            otro = jugadores[dueno[numero]].nombre
            raise ConflictError(f"El número {numero} quedó repetido: {otro} y {j.nombre}.")
        dueno[numero] = jid

    cambiados = [j for jid, j in jugadores.items() if jid in cambios and cambios[jid] != j.numero_camiseta]
    for j in cambiados:
        j.numero_camiseta = None
    db.session.flush()
    for j in cambiados:
        j.numero_camiseta = cambios[j.id]
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError("Hay un número repetido en el equipo. Revisa los números.")
    return [j.to_dict() for j in sorted(jugadores.values(), key=lambda x: (x.equipo_id, x.numero_camiseta is None, x.numero_camiseta or 0))]

