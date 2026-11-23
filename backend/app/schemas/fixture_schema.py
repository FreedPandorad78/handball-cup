from datetime import datetime

from app.schemas import require_json
from app.schemas.partido_schema import DURACION_MAX, DURACION_MIN
from app.services.fixture_service import GRUPOS_VALIDOS, MAX_CANCHAS, MAX_DIAS
from app.utils.constants import CATEGORIAS_VALIDAS
from app.utils.errors import ValidationError


def _fecha(valor):
    try:
        return datetime.strptime(valor, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None


def _hora(valor):
    try:
        return datetime.strptime(valor, "%H:%M").time()
    except (TypeError, ValueError):
        return None


def _entero(valor, minimo, maximo):
    if isinstance(valor, bool) or not isinstance(valor, int) or not minimo <= valor <= maximo:
        return None
    return valor


def validate_config(data):
    data = require_json(data)
    errores, limpio = {}, {}

    categorias = data.get("categorias")
    if (
        not isinstance(categorias, list)
        or not categorias
        or any(c not in CATEGORIAS_VALIDAS for c in categorias)
    ):
        errores["categorias"] = "Elige al menos una categoría."
    else:
        limpio["categorias"] = list(dict.fromkeys(categorias))

    desde, hasta = _fecha(data.get("desde")), _fecha(data.get("hasta"))
    if not desde:
        errores["desde"] = "Elige el primer día."
    if not hasta:
        errores["hasta"] = "Elige el último día."
    if desde and hasta:
        if hasta < desde:
            errores["hasta"] = "El último día no puede ser antes del primero."
        elif (hasta - desde).days >= MAX_DIAS:
            errores["hasta"] = f"Máximo {MAX_DIAS} días."
    limpio["desde"], limpio["hasta"] = desde, hasta

    sin = data.get("dias_sin_partidos", [])
    fechas_sin = [_fecha(d) for d in sin] if isinstance(sin, list) else [None]
    if None in fechas_sin:
        errores["dias_sin_partidos"] = "Hay un día mal escrito."
    limpio["dias_sin_partidos"] = [d for d in fechas_sin if d]

    canchas = data.get("canchas")
    if isinstance(canchas, list):
        canchas = list(dict.fromkeys(" ".join(str(c).split()) for c in canchas if isinstance(c, str)))
        canchas = [c for c in canchas if c]
    if not canchas:
        errores["canchas"] = "Escribe al menos una cancha."
    elif len(canchas) > MAX_CANCHAS or any(len(c) > 100 for c in canchas):
        errores["canchas"] = f"Máximo {MAX_CANCHAS} canchas, de hasta 100 letras."
    limpio["canchas"] = canchas or []

    inicio, fin = _hora(data.get("hora_inicio")), _hora(data.get("hora_fin"))
    if not inicio:
        errores["hora_inicio"] = "Escribe la hora del primer partido."
    if not fin:
        errores["hora_fin"] = "Escribe la hora del último partido."
    if inicio and fin and fin < inicio:
        errores["hora_fin"] = "El último partido no puede ser antes del primero."
    limpio["hora_inicio"], limpio["hora_fin"] = inicio, fin

    minutos = _entero(data.get("minutos_por_partido"), 20, 240)
    if minutos is None:
        errores["minutos_por_partido"] = "Entre 20 y 240 minutos."
    limpio["minutos_por_partido"] = minutos

    duracion = _entero(data.get("duracion_tiempo", 30), DURACION_MIN, DURACION_MAX)
    if duracion is None:
        errores["duracion_tiempo"] = f"Entre {DURACION_MIN} y {DURACION_MAX} minutos por tiempo."
    limpio["duracion_tiempo"] = duracion

    if minutos and duracion and minutos < duracion * 2:
        errores["minutos_por_partido"] = (
            "El tiempo entre partidos no alcanza ni para los dos tiempos del partido."
        )

    if errores:
        raise ValidationError(details=errores)
    return limpio


def validate_grupos(data):
    data = require_json(data)
    errores = {}
    categoria = data.get("categoria")
    if categoria not in CATEGORIAS_VALIDAS:
        errores["categoria"] = "Categoría inválida."
    grupos = data.get("grupos")
    limpio = {}
    if not isinstance(grupos, list) or not grupos:
        errores["grupos"] = "Faltan los grupos."
    else:
        for fila in grupos:
            eid = fila.get("equipo_id") if isinstance(fila, dict) else None
            grupo = fila.get("grupo") if isinstance(fila, dict) else None
            grupo = grupo.strip().upper() if isinstance(grupo, str) else None
            if isinstance(eid, bool) or not isinstance(eid, int) or grupo not in GRUPOS_VALIDOS:
                errores["grupos"] = "Cada equipo necesita un grupo de la A a la H."
                break
            limpio[eid] = grupo
    if errores:
        raise ValidationError(details=errores)
    return categoria, limpio


def parse_categoria(valor):
    if valor not in CATEGORIAS_VALIDAS:
        raise ValidationError(details={"categoria": "Categoría inválida."})
    return valor
