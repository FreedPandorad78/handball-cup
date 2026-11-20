import hmac

from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import create_access_token

from app.models import Planillero
from app.services import usuario_service
from app.utils import rate_limit
from app.utils.auth import ROL_ADMIN, ROL_PLANILLERO

auth_bp = Blueprint("auth", __name__)


def _clave_intento(username):
    """Identifica el intento por IP + usuario.

    Por IP sola, todos los planilleros detrás del wifi del coliseo comparten
    cupo y se bloquean entre ellos. Por usuario solo, cualquiera puede dejar
    afuera al organizador fallando a propósito con su usuario.
    """
    return f"{_ip_cliente()}|{username.lower()}"


def _ip_cliente():
    """IP real del cliente, sin confiar en nada que él pueda escribir.

    Antes se tomaba el primer valor de X-Forwarded-For, que lo controla el
    cliente: mandando uno distinto en cada intento, el freno nunca se activaba.
    Ver CLIENT_IP_HEADER en config.py.
    """
    header = current_app.config.get("CLIENT_IP_HEADER")
    if header:
        valor = (request.headers.get(header) or "").strip()
        if valor:
            return valor
    return request.remote_addr or "?"


def _claves_iguales(a: str, b: str) -> bool:
    """Compara dos contraseñas en tiempo constante, tildes incluidas.

    `hmac.compare_digest` sobre `str` solo admite ASCII: con una contraseña que
    lleve ñ o tilde —lo normal acá— reventaba con TypeError y el login
    devolvía 500 en vez de 401. Peor: si la clave del organizador tenía una
    tilde, NUNCA podía entrar. Sobre bytes no tiene esa limitación, así que se
    codifican a UTF-8 antes de comparar.
    """
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))


@auth_bp.post("/auth/login")
def login():
    data = request.get_json(silent=True)
    if not data:
        return jsonify({"error": "Cuerpo JSON requerido"}), 400

    username = data.get("username", "").strip()
    password = data.get("password", "")

    if not username or not password:
        return jsonify({"error": "username y password son requeridos"}), 400

    clave = _clave_intento(username)
    espera = rate_limit.segundos_de_bloqueo(clave)
    if espera:
        minutos = max(1, round(espera / 60))
        return (
            jsonify(
                {
                    "error": (
                        "Demasiados intentos fallidos. Espera "
                        f"{minutos} minuto(s) y vuelve a intentar."
                    )
                }
            ),
            429,
            {"Retry-After": str(espera)},
        )

    # 1) Admin principal (definido por variables de entorno).
    admin_username = current_app.config["ADMIN_USERNAME"]
    admin_password = current_app.config["ADMIN_PASSWORD"]
    # compare_digest y no ==: evita filtrar la contraseña por el tiempo que
    # tarda la comparación en cortarse en el primer carácter distinto.
    if username == admin_username and _claves_iguales(password, admin_password):
        rate_limit.limpiar(clave)
        token = create_access_token(
            identity=username, additional_claims={"role": ROL_ADMIN}
        )
        return jsonify(
            {"access_token": token, "token_type": "bearer", "role": ROL_ADMIN}
        ), 200

    # 2) Planillero (usuario de base de datos, activo).
    planillero = Planillero.query.filter_by(username=username, activo=True).first()
    if planillero and planillero.check_password(password):
        rate_limit.limpiar(clave)
        token = create_access_token(
            identity=username,
            additional_claims={"role": ROL_PLANILLERO, "planillero_id": planillero.id},
        )
        return jsonify(
            {"access_token": token, "token_type": "bearer", "role": ROL_PLANILLERO}
        ), 200

    # 3) Cuentas del panel: organizador, delegado o estadísticas.
    usuario = usuario_service.buscar_para_login(username)
    if usuario and usuario.check_password(password):
        rate_limit.limpiar(clave)
        rol = usuario.rol.value
        token = create_access_token(
            identity=usuario.username,
            additional_claims={"role": rol, "usuario_id": usuario.id},
        )
        return jsonify({"access_token": token, "token_type": "bearer", "role": rol}), 200

    rate_limit.registrar_fallo(clave)
    return jsonify({"error": "Credenciales inválidas"}), 401
