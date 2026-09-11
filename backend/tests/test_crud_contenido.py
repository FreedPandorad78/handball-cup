"""CRUD de galería, agenda y jugadores: permisos, validación y filtros."""

FOTO = {
    "anio": 2023,
    "titulo": "Final cadete masculino",
    "image_url": "https://ejemplo.com/foto.jpg",
}

ACTIVIDAD = {
    "titulo": "Ceremonia de apertura",
    "fecha": "2026-08-07",
    "hora_inicio": "18:00",
    "tipo": "CEREMONIA",
}


def _data(res):
    return res.get_json()["data"]


# --- Galería ------------------------------------------------------------

def test_galeria_crud_completo(client, auth):
    creada = client.post("/api/v1/galeria", headers=auth, json=FOTO)
    assert creada.status_code == 201
    foto_id = _data(creada)["id"]

    assert len(_data(client.get("/api/v1/galeria"))) == 1
    assert _data(client.get("/api/v1/galeria/anios")) == [2023]

    editada = client.put(
        f"/api/v1/galeria/{foto_id}", headers=auth, json={"titulo": "Otro título"}
    )
    assert _data(editada)["titulo"] == "Otro título"

    assert client.delete(f"/api/v1/galeria/{foto_id}", headers=auth).status_code == 200
    assert _data(client.get("/api/v1/galeria")) == []


def test_galeria_filtra_por_anio(client, auth):
    client.post("/api/v1/galeria", headers=auth, json=FOTO)
    client.post("/api/v1/galeria", headers=auth, json={**FOTO, "anio": 2022})

    assert len(_data(client.get("/api/v1/galeria?anio=2022"))) == 1
    assert sorted(_data(client.get("/api/v1/galeria/anios"))) == [2022, 2023]


def test_galeria_rechaza_url_invalida(client, auth):
    r = client.post(
        "/api/v1/galeria", headers=auth, json={**FOTO, "image_url": "no-es-url"}
    )
    assert r.status_code == 422
    assert "image_url" in r.get_json()["error"]["details"]


def test_galeria_escritura_requiere_admin(client):
    assert client.post("/api/v1/galeria", json=FOTO).status_code == 401
    assert client.get("/api/v1/galeria").status_code == 200  # lectura pública


# --- Agenda -------------------------------------------------------------

def test_agenda_crud_completo(client, auth):
    creada = client.post("/api/v1/agenda/actividades", headers=auth, json=ACTIVIDAD)
    assert creada.status_code == 201
    act_id = _data(creada)["id"]

    editada = client.put(
        f"/api/v1/agenda/actividades/{act_id}",
        headers=auth,
        json={"ubicacion": "Coliseo Hermano Gumer"},
    )
    assert _data(editada)["ubicacion"] == "Coliseo Hermano Gumer"

    assert (
        client.delete(f"/api/v1/agenda/actividades/{act_id}", headers=auth).status_code
        == 200
    )


def test_agenda_oculta_al_publico_las_no_visibles(client, auth):
    client.post("/api/v1/agenda/actividades", headers=auth, json=ACTIVIDAD)
    client.post(
        "/api/v1/agenda/actividades",
        headers=auth,
        json={**ACTIVIDAD, "titulo": "Borrador interno", "visible": False},
    )

    publicas = _data(client.get("/api/v1/agenda/actividades"))
    assert [a["titulo"] for a in publicas] == ["Ceremonia de apertura"]

    # El organizador sí ve las dos.
    assert len(_data(client.get("/api/v1/agenda/actividades", headers=auth))) == 2


def test_agenda_rechaza_hora_invalida(client, auth):
    r = client.post(
        "/api/v1/agenda/actividades",
        headers=auth,
        json={**ACTIVIDAD, "hora_inicio": "25:99"},
    )
    assert r.status_code == 422


# --- Jugadores ----------------------------------------------------------

def test_jugador_camiseta_duplicada_en_el_mismo_equipo(client, auth, seed):
    r = client.post(
        "/api/v1/jugadores",
        headers=auth,
        json={"nombre": "Repetido", "numero_camiseta": 7, "equipo_id": seed["e1"]},
    )
    assert r.status_code == 409

    # El mismo dorsal en el otro equipo sí se permite.
    ok = client.post(
        "/api/v1/jugadores",
        headers=auth,
        json={"nombre": "Otro equipo", "numero_camiseta": 7, "equipo_id": seed["e2"]},
    )
    assert ok.status_code == 201


def test_jugadores_filtra_por_equipo(client, auth, seed):
    jugadores = _data(client.get(f"/api/v1/jugadores?equipo_id={seed['e1']}"))
    assert [j["nombre"] for j in jugadores] == ["Juan"]


def test_equipo_con_jugadores_no_se_borra(client, auth, seed):
    r = client.delete(f"/api/v1/equipos/{seed['e1']}", headers=auth)
    assert r.status_code == 409
