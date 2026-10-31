"""Transmisiones administrables: el admin pega el link de YouTube y marca cuál
está en vivo; el público las ve sin login."""

import pytest

A = "/api/v1"


def _crear(client, auth, **over):
    datos = {"titulo": "Colboy vs Colegio Alemán", "url": "https://youtu.be/u3lc4-hHX4A"}
    datos.update(over)
    return client.post(f"{A}/transmisiones", headers=auth, json=datos)


@pytest.mark.parametrize(
    "url",
    [
        "https://www.youtube.com/watch?v=u3lc4-hHX4A",
        "https://youtube.com/watch?v=u3lc4-hHX4A&t=42s",
        "https://m.youtube.com/watch?feature=share&v=u3lc4-hHX4A",
        "https://youtu.be/u3lc4-hHX4A?si=abc123",
        "https://www.youtube.com/live/u3lc4-hHX4A?si=xyz",
        "https://www.youtube.com/embed/u3lc4-hHX4A",
        "https://www.youtube.com/shorts/u3lc4-hHX4A",
        "  https://www.youtube.com/watch?v=u3lc4-hHX4A  ",
        "u3lc4-hHX4A",
    ],
)
def test_acepta_los_formatos_de_link_de_youtube(client, auth, url):
    r = _crear(client, auth, url=url)
    assert r.status_code == 201, r.get_json()
    data = r.get_json()["data"]
    assert data["youtube_id"] == "u3lc4-hHX4A"
    assert data["url"] == "https://www.youtube.com/watch?v=u3lc4-hHX4A"
    assert data["en_vivo"] is False


@pytest.mark.parametrize(
    "url",
    [
        "",
        "https://vimeo.com/123456",
        "https://www.youtube.com/@MedellinHandballCup",
        "https://www.youtube.com/watch?v=corto",
        "https://evil.com/watch?v=u3lc4-hHX4A",
        None,
    ],
)
def test_rechaza_links_que_no_son_un_video_de_youtube(client, auth, url):
    r = _crear(client, auth, url=url)
    assert r.status_code == 422
    assert "url" in r.get_json()["error"]["details"]


def test_titulo_obligatorio(client, auth):
    r = _crear(client, auth, titulo="  ")
    assert r.status_code == 422
    assert "titulo" in r.get_json()["error"]["details"]


def test_solo_el_admin_puede_crear_editar_y_borrar(client, auth):
    assert _crear(client, {}).status_code == 401
    tid = _crear(client, auth).get_json()["data"]["id"]
    assert client.put(f"{A}/transmisiones/{tid}", json={"en_vivo": True}).status_code == 401
    assert client.delete(f"{A}/transmisiones/{tid}").status_code == 401

    # Un planillero tampoco.
    client.post(
        f"{A}/planilleros",
        headers=auth,
        json={"nombre": "Ana", "username": "ana", "password": "clave-larga-1"},
    )
    t = client.post(
        f"{A}/auth/login", json={"username": "ana", "password": "clave-larga-1"}
    ).get_json()["access_token"]
    plan = {"Authorization": f"Bearer {t}"}
    assert _crear(client, plan).status_code == 403


def test_el_publico_las_ve_con_las_en_vivo_primero(client, auth):
    vieja = _crear(client, auth, titulo="Resumen 2023").get_json()["data"]["id"]
    _crear(client, auth, titulo="Mejores jugadas", url="RjIOr_wV95I")
    vivo = _crear(client, auth, titulo="Final", url="dQw4w9WgXcQ", en_vivo=True)
    assert vivo.status_code == 201

    data = client.get(f"{A}/transmisiones").get_json()["data"]
    assert [t["titulo"] for t in data] == ["Final", "Mejores jugadas", "Resumen 2023"]
    assert data[0]["en_vivo"] is True

    # Terminar la transmisión la baja al resto de la lista.
    vivo_id = data[0]["id"]
    r = client.put(f"{A}/transmisiones/{vivo_id}", headers=auth, json={"en_vivo": False})
    assert r.status_code == 200
    assert r.get_json()["data"]["en_vivo"] is False

    # Editar el link actualiza el video.
    r = client.put(
        f"{A}/transmisiones/{vieja}",
        headers=auth,
        json={"url": "https://youtu.be/dQw4w9WgXcQ"},
    )
    assert r.get_json()["data"]["youtube_id"] == "dQw4w9WgXcQ"


def test_editar_valida_y_borrar_funciona(client, auth):
    tid = _crear(client, auth).get_json()["data"]["id"]
    assert client.put(f"{A}/transmisiones/{tid}", headers=auth, json={}).status_code == 422
    r = client.put(f"{A}/transmisiones/{tid}", headers=auth, json={"en_vivo": "si"})
    assert r.status_code == 422
    assert client.delete(f"{A}/transmisiones/{tid}", headers=auth).status_code == 200
    assert client.get(f"{A}/transmisiones").get_json()["data"] == []
    assert client.delete(f"{A}/transmisiones/{tid}", headers=auth).status_code == 404
