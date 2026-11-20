"""Cuentas del panel: organizadores, delegados (entrenadores) y estadísticas.

Solo el ADMIN las maneja. Viven en su propia tabla y no en `planilleros` para
no cambiar nada de lo que ya funciona en la planilla.
"""

from flask import current_app
from sqlalchemy import func

from app.extensions import db
from app.models import Inscripcion, Planillero, Usuario
from app.utils.errors import ConflictError, NotFoundError


def validar_username_libre(username, *, usuario_id=None, planillero_id=None):
    """El usuario no puede repetirse entre admin, planilleros y cuentas.

    El login prueba en orden admin → planillero → cuenta: si dos personas
    compartieran usuario, la segunda nunca podría entrar. La base no puede
    garantizarlo (son tablas distintas), así que se valida acá, al crear y al
    renombrar en cualquiera de las dos tablas.
    """
    clave = (username or "").strip().lower()

    admin = (current_app.config.get("ADMIN_USERNAME") or "").strip().lower()
    if admin and clave == admin:
        raise ConflictError("Ese usuario está reservado para el administrador")

    planillero = Planillero.query.filter(
        func.lower(Planillero.username) == clave
    ).first()
    if planillero and planillero.id != planillero_id:
        raise ConflictError("Ya existe un planillero con ese usuario")

    usuario = Usuario.query.filter(func.lower(Usuario.username) == clave).first()
    if usuario and usuario.id != usuario_id:
        raise ConflictError("Ya existe una cuenta con ese usuario")


def list_usuarios(rol=None):
    query = Usuario.query
    if rol:
        query = query.filter(Usuario.rol == rol)
    return [u.to_dict() for u in query.order_by(Usuario.rol, Usuario.nombre).all()]


def get_usuario_or_404(usuario_id):
    usuario = db.session.get(Usuario, usuario_id)
    if usuario is None:
        raise NotFoundError(f"Cuenta {usuario_id} no encontrada")
    return usuario


def buscar_para_login(username):
    """Cuenta activa con ese usuario, sin importar mayúsculas."""
    clave = (username or "").strip().lower()
    return Usuario.query.filter(
        func.lower(Usuario.username) == clave, Usuario.activo.is_(True)
    ).first()


def create_usuario(data):
    validar_username_libre(data["username"])
    usuario = Usuario(
        nombre=data["nombre"],
        username=data["username"],
        rol=data["rol"],
        activo=data.get("activo", True),
    )
    usuario.set_password(data["password"])
    db.session.add(usuario)
    db.session.commit()
    return usuario.to_dict()


def update_usuario(usuario_id, data):
    usuario = get_usuario_or_404(usuario_id)
    if "username" in data:
        validar_username_libre(data["username"], usuario_id=usuario.id)
        usuario.username = data["username"]
    for campo in ("nombre", "rol", "activo"):
        if campo in data:
            setattr(usuario, campo, data[campo])
    if data.get("password"):
        usuario.set_password(data["password"])
    db.session.commit()
    return usuario.to_dict()


def delete_usuario(usuario_id):
    usuario = get_usuario_or_404(usuario_id)
    if Inscripcion.query.filter_by(delegado_id=usuario.id).count():
        raise ConflictError(
            f"«{usuario.nombre}» tiene equipos inscritos. "
            "Desactiva la cuenta en vez de borrarla para no perder esas inscripciones."
        )
    db.session.delete(usuario)
    db.session.commit()


def usuario_sigue_habilitado(usuario_id, rol):
    """Para la verificación del token: existe, está activo y conserva su rol.

    Comparar el rol importa: si el admin baja a un organizador a delegado, el
    token viejo todavía dice ORGANIZADOR y sin este chequeo seguiría
    administrando el torneo hasta que expire.
    """
    if usuario_id is None:
        return False
    usuario = db.session.get(Usuario, usuario_id)
    if usuario is None or not usuario.activo:
        return False
    rol_actual = usuario.rol.value if hasattr(usuario.rol, "value") else usuario.rol
    return rol_actual == rol
