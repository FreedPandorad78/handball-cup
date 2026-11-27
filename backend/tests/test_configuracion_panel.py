"""Lo que antes exigía tocar código y ahora se hace desde el panel (2026-11-27):
datos del torneo (contacto, redes, responsable de los datos), ajustes del
fixture compartidos y la clave nueva de un entrenador."""

API = "/api/v1"
CLAVE = "clave-segura-1"


def _cuenta(client, auth, usuario, rol):
    r = client.post(f"{API}/usuarios", headers=auth,
                    json={"nombre": "Nombre Prueba", "username": usuario, "password": CLAVE, "rol": rol})
    assert r.status_code == 201, r.get_json()
    return r.get_json()["data"]["id"]


def _login(client, usuario, clave=CLAVE):
    return client.post(f"{API}/auth/login", json={"username": usuario, "password": clave})


def _bearer(r):
    return {"Authorization": f"Bearer {r.get_json()['access_token']}"}


# --- Datos del torneo --------------------------------------------------------------


def test_datos_del_torneo_vacios_por_defecto_y_publicos(client):
    datos = client.get(f"{API}/sitio").get_json()["data"]
    assert datos["whatsapp"] is None and datos["responsable_nombre"] is None
    assert "fixture_ajustes" not in datos  # eso es solo de la gestión


def test_el_admin_edita_los_datos_y_se_ven_al_instante(client, auth):
    r = client.put(f"{API}/sitio", headers=auth, json={
        "whatsapp": "+57 300 111 2233", "email": "Prensa@Torneo.co", "ubicacion": "Medellín",
        "instagram": "https://instagram.com/mhc", "responsable_nombre": "Corporación Deportiva X",
        "responsable_nit": "900.123.456-7", "plazo_borrado": "6 meses después del torneo",
    })
    assert r.status_code == 200, r.get_json()
    datos = client.get(f"{API}/sitio").get_json()["data"]
    assert datos["whatsapp"] == "+573001112233" and datos["email"] == "prensa@torneo.co"
    assert datos["responsable_nit"] == "900.123.456-7"
    # Vaciar un campo lo devuelve al valor de siempre.
    assert client.put(f"{API}/sitio", headers=auth, json={"instagram": ""}).status_code == 200
    assert client.get(f"{API}/sitio").get_json()["data"]["instagram"] is None


def test_datos_invalidos_no_se_guardan(client, auth):
    for cuerpo, campo in (({"whatsapp": "3001112233"}, "whatsapp"), ({"email": "no-es"}, "email"),
                          ({"youtube": "youtube.com/x"}, "youtube"), ({"responsable_nit": "x" * 31}, "responsable_nit")):
        r = client.put(f"{API}/sitio", headers=auth, json=cuerpo)
        assert r.status_code == 422 and campo in r.get_json()["error"]["details"], cuerpo


def test_solo_el_admin_edita_los_datos(client, auth):
    _cuenta(client, auth, "orga", "ORGANIZADOR")
    r = client.put(f"{API}/sitio", headers=_bearer(_login(client, "orga")), json={"email": "a@b.co"})
    assert r.status_code == 403


# --- Ajustes del fixture compartidos -----------------------------------------------


AJUSTES = {
    "desde": "2026-12-16", "hasta": "2026-12-20", "dias_sin_partidos": [],
    "canchas": ["Coliseo", "Cancha 2"], "hora_inicio": "08:00", "hora_fin": "18:00",
    "minutos_por_partido": 80, "duracion_tiempo": 30,
}


def test_los_ajustes_del_fixture_los_ve_otro_organizador(client, auth):
    assert client.get(f"{API}/fixture/ajustes", headers=auth).get_json()["data"]["ajustes"] is None
    r = client.put(f"{API}/fixture/ajustes", headers=auth, json={**AJUSTES, "categorias": ["CADETE_MASCULINO"]})
    assert r.status_code == 200, r.get_json()
    _cuenta(client, auth, "orga", "ORGANIZADOR")
    otro = client.get(f"{API}/fixture/ajustes", headers=_bearer(_login(client, "orga"))).get_json()["data"]["ajustes"]
    assert otro["canchas"] == ["Coliseo", "Cancha 2"] and otro["minutos_por_partido"] == 80
    assert "categorias" not in otro


def test_ajustes_del_fixture_invalidos_no_se_guardan(client, auth):
    r = client.put(f"{API}/fixture/ajustes", headers=auth, json={**AJUSTES, "hasta": "2026-12-01"})
    assert r.status_code == 422
    assert client.get(f"{API}/fixture/ajustes", headers=auth).get_json()["data"]["ajustes"] is None


# --- Clave nueva de un entrenador ---------------------------------------------------


def test_el_organizador_le_pone_clave_nueva_a_un_entrenador(client, auth):
    profe = _cuenta(client, auth, "profe@gmail.com", "DELEGADO")
    _cuenta(client, auth, "orga", "ORGANIZADOR")
    orga = _bearer(_login(client, "orga"))
    r = client.put(f"{API}/inscripcion/entrenadores/{profe}/clave", headers=orga, json={"password": "nueva-clave-9"})
    assert r.status_code == 200, r.get_json()
    assert _login(client, "profe@gmail.com").status_code == 401
    assert _login(client, "profe@gmail.com", "nueva-clave-9").status_code == 200
    # Corta.
    r = client.put(f"{API}/inscripcion/entrenadores/{profe}/clave", headers=orga, json={"password": "corta"})
    assert r.status_code == 422


def test_no_sirve_para_cambiar_la_clave_de_otra_cuenta(client, auth):
    otro_orga = _cuenta(client, auth, "orga2", "ORGANIZADOR")
    _cuenta(client, auth, "orga", "ORGANIZADOR")
    orga = _bearer(_login(client, "orga"))
    r = client.put(f"{API}/inscripcion/entrenadores/{otro_orga}/clave", headers=orga, json={"password": "nueva-clave-9"})
    assert r.status_code == 404
    assert _login(client, "orga2").status_code == 200  # su clave sigue igual
