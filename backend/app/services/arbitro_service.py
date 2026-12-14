import unicodedata

from app.extensions import db
from app.models import Arbitro
from app.models.arbitro import partido_arbitros
from app.services.partido_service import get_partido_or_404
from app.utils.errors import ConflictError, NotFoundError, ValidationError

# Nómina oficial de árbitros del torneo (semilla).
ARBITROS_SEED = [
    "Carlos Restrepo",
    "María Gómez",
    "Andrés Villa",
    "Laura Muñoz",
    "Jorge Cardona",
    "Diana Patiño",
    "Sebastián Ríos",
    "Paula Henao",
]


def _partidos_por_arbitro():
    filas = (
        db.session.query(partido_arbitros.c.arbitro_id, db.func.count())
        .group_by(partido_arbitros.c.arbitro_id)
        .all()
    )
    return dict(filas)


def list_arbitros():
    """Todos, con cuántos partidos pitó cada uno (para saber si se puede borrar)."""
    conteo = _partidos_por_arbitro()
    return [
        {**a.to_dict(), "partidos": conteo.get(a.id, 0)}
        for a in Arbitro.query.order_by(Arbitro.activo.desc(), Arbitro.nombre.asc()).all()
    ]


# --- Editar desde el panel (antes la lista estaba fija en el código) ----------


def _clave(nombre):
    sin_tildes = unicodedata.normalize("NFKD", nombre).encode("ascii", "ignore").decode()
    return " ".join(sin_tildes.lower().split())


def validar_nombre(valor):
    if not isinstance(valor, str) or len(" ".join(valor.split())) < 3:
        raise ValidationError(details={"nombre": "Escribe el nombre del árbitro."})
    nombre = " ".join(valor.split())
    if len(nombre) > 150:
        raise ValidationError(details={"nombre": "Máximo 150 caracteres."})
    return nombre


def _get_or_404(arbitro_id):
    arbitro = db.session.get(Arbitro, arbitro_id)
    if arbitro is None:
        raise NotFoundError("Árbitro no encontrado")
    return arbitro


def _validar_libre(nombre, excluir_id=None):
    clave = _clave(nombre)
    for otro in Arbitro.query.all():
        if otro.id != excluir_id and _clave(otro.nombre) == clave:
            raise ConflictError(f"Ya hay un árbitro llamado «{otro.nombre}».")


def crear_arbitro(data):
    nombre = validar_nombre((data or {}).get("nombre"))
    _validar_libre(nombre)
    arbitro = Arbitro(nombre=nombre, activo=True)
    db.session.add(arbitro)
    db.session.commit()
    return {**arbitro.to_dict(), "partidos": 0}


def actualizar_arbitro(arbitro_id, data):
    arbitro = _get_or_404(arbitro_id)
    data = data or {}
    if "nombre" not in data and "activo" not in data:
        raise ValidationError(details={"_": "No se enviaron campos para actualizar"})
    if "nombre" in data:
        nombre = validar_nombre(data["nombre"])
        _validar_libre(nombre, excluir_id=arbitro.id)
        arbitro.nombre = nombre
    if "activo" in data:
        if not isinstance(data["activo"], bool):
            raise ValidationError(details={"activo": "Debe ser verdadero o falso."})
        arbitro.activo = data["activo"]
    db.session.commit()
    return {**arbitro.to_dict(), "partidos": _partidos_por_arbitro().get(arbitro.id, 0)}


def borrar_arbitro(arbitro_id):
    """Solo si no pitó ningún partido: si no, se perdería de las actas."""
    arbitro = _get_or_404(arbitro_id)
    if _partidos_por_arbitro().get(arbitro.id, 0) > 0:
        raise ConflictError(
            f"{arbitro.nombre} ya está en actas de partidos. Desactívalo en vez de borrarlo: "
            "así no se ofrece para partidos nuevos y las actas quedan como están."
        )
    db.session.delete(arbitro)
    db.session.commit()


def seed_arbitros():
    """Crea los 8 árbitros oficiales si aún no existen (idempotente)."""
    creados = 0
    for nombre in ARBITROS_SEED:
        if not Arbitro.query.filter_by(nombre=nombre).first():
            db.session.add(Arbitro(nombre=nombre))
            creados += 1
    db.session.commit()
    return creados


def asignar_arbitros(partido_id, arbitro_ids):
    partido = get_partido_or_404(partido_id)

    if not isinstance(arbitro_ids, list) or len(arbitro_ids) != 2:
        raise ValidationError(
            details={"arbitro_ids": "Debes seleccionar exactamente 2 árbitros"}
        )
    if arbitro_ids[0] == arbitro_ids[1]:
        raise ValidationError(
            details={"arbitro_ids": "Los dos árbitros deben ser distintos"}
        )

    ya_estaban = {a.id for a in partido.arbitros}
    arbitros = []
    for aid in arbitro_ids:
        arbitro = db.session.get(Arbitro, aid)
        if arbitro is None:
            raise NotFoundError(f"Árbitro {aid} no encontrado")
        # Uno desactivado no se asigna de nuevo, pero si ya estaba en este
        # partido se respeta (para no romper el acta al volver a guardar).
        if not arbitro.activo and arbitro.id not in ya_estaban:
            raise ValidationError(
                details={"arbitro_ids": f"{arbitro.nombre} está desactivado: elige otro árbitro."}
            )
        arbitros.append(arbitro)

    partido.arbitros = arbitros
    db.session.commit()
    return partido.to_dict()


def asignar_arbitros_por_nombre(partido_id, nombres):
    """Los 2 árbitros escritos a mano en la planilla.

    La mesa no siempre recibe la lista de árbitros antes del partido, y sin
    ellos no se puede cerrar el acta. Ahora se escriben: si el nombre ya está
    en la lista (sin importar tildes ni mayúsculas) se usa ese, y si no se
    crea. Uno desactivado que se vuelve a escribir se reactiva: está pitando.
    """
    partido = get_partido_or_404(partido_id)

    if not isinstance(nombres, list) or len(nombres) != 2:
        raise ValidationError(details={"nombres": "Escribe los 2 árbitros."})
    limpios = []
    for i, valor in enumerate(nombres, start=1):
        try:
            limpios.append(validar_nombre(valor))
        except ValidationError:
            raise ValidationError(
                details={"nombres": f"Escribe el nombre del árbitro {i}."}
            ) from None
    if _clave(limpios[0]) == _clave(limpios[1]):
        raise ValidationError(details={"nombres": "Los dos árbitros deben ser distintos."})

    existentes = {_clave(a.nombre): a for a in Arbitro.query.all()}
    arbitros = []
    for nombre in limpios:
        arbitro = existentes.get(_clave(nombre))
        if arbitro is None:
            arbitro = Arbitro(nombre=nombre, activo=True)
            db.session.add(arbitro)
        elif not arbitro.activo:
            arbitro.activo = True
        arbitros.append(arbitro)

    partido.arbitros = arbitros
    db.session.commit()
    return partido.to_dict()
