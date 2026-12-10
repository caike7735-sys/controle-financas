import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSession = sessionmaker(bind=engine, autoflush=False)


def _get_test_db():
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client():
    Base.metadata.create_all(bind=engine)
    app.dependency_overrides[get_db] = _get_test_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)


def registrar(client, email="eu@teste.com", nome="Eu"):
    r = client.post("/auth/registrar", json={"nome": nome, "email": email, "senha": "senha12345"})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


TRANS = {"descricao": "Mercado", "valor": "100.00", "tipo": "despesa", "data": "2026-12-01"}


def test_autenticacao(client):
    h = registrar(client)
    assert client.post("/auth/registrar", json={"nome": "X", "email": "EU@teste.com", "senha": "senha12345"}).status_code == 409
    assert client.post("/auth/registrar", json={"nome": "X", "email": "x@teste.com", "senha": "curta"}).status_code == 422
    assert client.post("/auth/login", json={"email": "Eu@Teste.com", "senha": "senha12345"}).status_code == 200
    assert client.post("/auth/login", json={"email": "eu@teste.com", "senha": "errada123"}).status_code == 401
    assert client.post("/auth/login", json={"email": "ninguem@teste.com", "senha": "senha12345"}).status_code == 401
    assert client.get("/auth/me", headers=h).json()["email"] == "eu@teste.com"
    assert client.get("/categorias").status_code == 401
    assert client.get("/categorias", headers={"Authorization": "Bearer invalido"}).status_code == 401


def test_crud_categoria(client):
    h = registrar(client)
    r = client.post("/categorias", json={"nome": "Alimentação"}, headers=h)
    assert r.status_code == 201
    cid = r.json()["id"]
    assert client.post("/categorias", json={"nome": "Alimentação"}, headers=h).status_code == 409
    assert client.put(f"/categorias/{cid}", json={"nome": "Mercado"}, headers=h).json()["nome"] == "Mercado"
    assert len(client.get("/categorias", headers=h).json()) == 1
    assert client.delete(f"/categorias/{cid}", headers=h).status_code == 204
    assert client.get(f"/categorias/{cid}", headers=h).status_code == 404
    assert client.get("/categorias", headers=h).json() == []
    # nome liberado após exclusão
    assert client.post("/categorias", json={"nome": "Alimentação"}, headers=h).status_code == 201


def test_crud_transacao_e_resumo(client):
    h = registrar(client)
    cid = client.post("/categorias", json={"nome": "Salário"}, headers=h).json()["id"]
    r = client.post("/transacoes", json={**TRANS, "descricao": "Salário", "valor": "5000", "tipo": "receita", "categoria_id": cid}, headers=h)
    assert r.status_code == 201
    tid = r.json()["id"]
    client.post("/transacoes", json={**TRANS, "valor": "1500.50"}, headers=h)

    assert len(client.get("/transacoes", params={"tipo": "despesa"}, headers=h).json()) == 1
    r = client.put(f"/transacoes/{tid}", json={"valor": "5200"}, headers=h)
    assert r.status_code == 200 and float(r.json()["valor"]) == 5200

    resumo = client.get("/transacoes/resumo", headers=h).json()
    assert float(resumo["total_receitas"]) == 5200
    assert float(resumo["total_despesas"]) == 1500.5
    assert float(resumo["saldo"]) == 3699.5

    client.delete(f"/categorias/{cid}", headers=h)
    assert client.get(f"/transacoes/{tid}", headers=h).json()["categoria_id"] is None

    assert client.delete(f"/transacoes/{tid}", headers=h).status_code == 204
    assert client.get(f"/transacoes/{tid}", headers=h).status_code == 404
    assert float(client.get("/transacoes/resumo", headers=h).json()["total_receitas"]) == 0


def test_validacoes(client):
    h = registrar(client)
    assert client.post("/transacoes", json=TRANS | {"valor": "-5"}, headers=h).status_code == 422
    assert client.post("/transacoes", json=TRANS | {"tipo": "outro"}, headers=h).status_code == 422
    assert client.post("/transacoes", json=TRANS | {"categoria_id": str(uuid.uuid4())}, headers=h).status_code == 400


def test_isolamento_entre_usuarios(client):
    eu = registrar(client)
    ela = registrar(client, email="ela@teste.com", nome="Ela")
    cid = client.post("/categorias", json={"nome": "Casa"}, headers=eu).json()["id"]
    tid = client.post("/transacoes", json=TRANS, headers=eu).json()["id"]

    assert client.get("/categorias", headers=ela).json() == []
    assert client.get("/transacoes", headers=ela).json() == []
    assert client.get(f"/transacoes/{tid}", headers=ela).status_code == 404
    assert client.put(f"/transacoes/{tid}", json={"valor": "1"}, headers=ela).status_code == 404
    assert client.delete(f"/transacoes/{tid}", headers=ela).status_code == 404
    assert client.delete(f"/categorias/{cid}", headers=ela).status_code == 404
    assert client.post("/transacoes", json=TRANS | {"categoria_id": cid}, headers=ela).status_code == 400
    assert float(client.get("/transacoes/resumo", headers=ela).json()["total_despesas"]) == 0
    # ela pode ter categoria com o mesmo nome
    assert client.post("/categorias", json={"nome": "Casa"}, headers=ela).status_code == 201

    # sync dela não vê meus dados e não consegue sobrescrevê-los
    r = client.post("/sync", json={"desde": 0, "transacoes": [TRANS | {"id": tid, "valor": "1", "modificado_em": "2099-01-01T00:00:00Z"}]}, headers=ela).json()
    assert r["ignorados"] == [tid]
    assert all(t["id"] != tid for t in r["transacoes"])
    assert float(client.get(f"/transacoes/{tid}", headers=eu).json()["valor"]) == 100


def test_sincronizacao_offline(client):
    h = registrar(client)
    cid, tid = str(uuid.uuid4()), str(uuid.uuid4())

    # app ficou offline, criou categoria + transação e agora sincroniza
    r = client.post("/sync", headers=h, json={
        "desde": 0,
        "categorias": [{"id": cid, "nome": "Lazer", "modificado_em": "2026-12-01T10:00:00Z"}],
        "transacoes": [TRANS | {"id": tid, "categoria_id": cid, "modificado_em": "2026-12-01T10:00:00Z"}],
    }).json()
    v1 = r["versao"]
    assert v1 >= 1 and len(r["categorias"]) == 1 and r["transacoes"][0]["categoria_id"] == cid
    assert client.get(f"/transacoes/{tid}", headers=h).status_code == 200

    # nada novo
    r = client.post("/sync", json={"desde": v1}, headers=h).json()
    assert r["versao"] == v1 and r["categorias"] == [] and r["transacoes"] == []

    # alteração feita online aparece no próximo sync
    client.put(f"/transacoes/{tid}", json={"valor": "250"}, headers=h)
    r = client.post("/sync", json={"desde": v1}, headers=h).json()
    assert [float(t["valor"]) for t in r["transacoes"]] == [250]
    v2 = r["versao"]

    # alteração offline antiga perde para a do servidor (mais recente) e o app recebe a correta
    r = client.post("/sync", headers=h, json={"desde": v2, "transacoes": [TRANS | {"id": tid, "valor": "999", "modificado_em": "2020-01-01T00:00:00Z"}]}).json()
    assert float(r["transacoes"][0]["valor"]) == 250

    # exclusão offline da categoria: vem marcada como excluída e a transação fica sem categoria
    r = client.post("/sync", headers=h, json={"desde": r["versao"], "categorias": [{"id": cid, "nome": "Lazer", "excluido": True, "modificado_em": "2099-01-01T00:00:00Z"}]}).json()
    assert r["categorias"][0]["excluido"] is True
    assert r["transacoes"][0]["categoria_id"] is None

    # exclusão offline da transação
    r = client.post("/sync", headers=h, json={"desde": r["versao"], "transacoes": [TRANS | {"id": tid, "excluido": True, "modificado_em": "2099-01-01T00:00:00Z"}]}).json()
    assert r["transacoes"][0]["excluido"] is True
    assert client.get("/transacoes", headers=h).json() == []

    # app com versão maior que a do servidor (ex.: banco restaurado) recebe reset com tudo
    r = client.post("/sync", json={"desde": 10_000}, headers=h).json()
    assert r["reset"] is True and len(r["transacoes"]) == 1


def test_limite_de_tentativas_de_login(client):
    registrar(client)
    errado = {"email": "eu@teste.com", "senha": "errada123"}
    for _ in range(5):
        assert client.post("/auth/login", json=errado).status_code == 401
    r = client.post("/auth/login", json=errado)
    assert r.status_code == 429 and "Retry-After" in r.headers
    # mesmo com a senha certa, fica bloqueado até a janela passar
    assert client.post("/auth/login", json={"email": "eu@teste.com", "senha": "senha12345"}).status_code == 429


def test_limite_de_cadastros_por_ip(client):
    for i in range(5):
        registrar(client, email=f"u{i}@teste.com")
    r = client.post("/auth/registrar", json={"nome": "X", "email": "x@teste.com", "senha": "senha12345"})
    assert r.status_code == 429


def test_conexao_do_turso(monkeypatch):
    import pytest as _pytest

    from app.database import montar_conexao

    monkeypatch.setenv("TURSO_DATABASE_URL", "libsql://financas-eu.aws-us-east-1.turso.io")
    monkeypatch.setenv("TURSO_AUTH_TOKEN", "abc.def/ghi")
    url, args, remoto = montar_conexao()
    assert remoto is True
    assert url == "sqlite+libsql://financas-eu.aws-us-east-1.turso.io/?secure=true"
    assert args == {"check_same_thread": False, "auth_token": "abc.def/ghi"}
    assert "abc" not in url  # token nunca vai na URL (evita aparecer em logs)

    monkeypatch.delenv("TURSO_AUTH_TOKEN")
    with _pytest.raises(RuntimeError):
        montar_conexao()

    monkeypatch.delenv("TURSO_DATABASE_URL")
    assert montar_conexao() == ("sqlite:///./financas.db", {"check_same_thread": False}, False)


def test_sync_dividas_assinaturas_cofres(client):
    eu = registrar(client)
    outro = registrar(client, email="outro@teste.com", nome="Outro")
    agora = "2026-12-09T12:00:00Z"
    cat = str(uuid.uuid4())
    cofre = str(uuid.uuid4())
    mov = str(uuid.uuid4())
    corpo = {
        "desde": 0,
        "categorias": [{"id": cat, "nome": "Streaming", "modificado_em": agora}],
        "dividas": [{"id": str(uuid.uuid4()), "pessoa": " Mae ", "valor": "810.28", "tipo": "emprestei",
                     "data": "2026-12-01", "modificado_em": agora}],
        "assinaturas": [{"id": str(uuid.uuid4()), "descricao": "Netflix", "valor": "44.90", "tipo": "despesa",
                         "categoria_id": cat, "dia": 31, "proximo": "2026-12-31", "modificado_em": agora}],
        "cofres": [{"id": cofre, "nome": "Viagem", "meta": "5000.00", "modificado_em": agora}],
        "movimentos_cofre": [{"id": mov, "cofre_id": cofre, "valor": "300.00", "tipo": "guardar",
                              "data": "2026-12-09", "modificado_em": agora}],
    }
    r = client.post("/sync", json=corpo, headers=eu)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["dividas"][0]["pessoa"] == "Mae" and d["dividas"][0]["valor"] == "810.28"
    assert d["assinaturas"][0]["dia"] == 31 and d["assinaturas"][0]["categoria_id"] == cat
    assert d["cofres"][0]["meta"] == "5000.00" and d["movimentos_cofre"][0]["id"] == mov

    # Outro usuário não vê nada e não consegue usar o cofre alheio.
    r = client.post("/sync", headers=outro, json={"desde": 0, "movimentos_cofre": [
        {"id": str(uuid.uuid4()), "cofre_id": cofre, "valor": "1.00", "tipo": "retirar",
         "data": "2026-12-09", "modificado_em": agora}]})
    d2 = r.json()
    assert d2["dividas"] == [] and d2["cofres"] == [] and d2["movimentos_cofre"] == []
    assert len(d2["ignorados"]) == 1

    # Excluir categoria desvincula a assinatura; excluir cofre exclui seus movimentos.
    depois = "2026-12-09T13:00:00Z"
    r = client.post("/sync", headers=eu, json={
        "desde": d["versao"],
        "categorias": [{"id": cat, "nome": "Streaming", "excluido": True, "modificado_em": depois}],
        "cofres": [{"id": cofre, "nome": "Viagem", "excluido": True, "modificado_em": depois}],
    })
    d3 = r.json()
    assert d3["assinaturas"][0]["categoria_id"] is None
    assert d3["movimentos_cofre"][0]["excluido"] is True

    # Validações: dia fora de 1..31 e tipo inválido.
    ruim = {"desde": 0, "assinaturas": [{**corpo["assinaturas"][0], "dia": 32}]}
    assert client.post("/sync", json=ruim, headers=eu).status_code == 422
    ruim = {"desde": 0, "dividas": [{**corpo["dividas"][0], "tipo": "roubei"}]}
    assert client.post("/sync", json=ruim, headers=eu).status_code == 422


def test_sync_sem_listas_novas_continua_funcionando(client):
    """Versões antigas do app (só categorias/transações) seguem compatíveis."""
    eu = registrar(client)
    r = client.post("/sync", json={"desde": 0, "categorias": [], "transacoes": []}, headers=eu)
    assert r.status_code == 200 and r.json()["dividas"] == []


def test_assinatura_marcar_paga(client):
    eu = registrar(client)
    base = {"id": str(uuid.uuid4()), "descricao": "Luz", "valor": "150.00", "tipo": "despesa",
            "dia": 10, "proximo": "2027-01-10"}
    r = client.post("/sync", headers=eu, json={"desde": 0, "assinaturas": [
        {**base, "pago_mes": "2026-12", "modificado_em": "2026-12-10T12:00:00Z"}]})
    assert r.status_code == 200, r.text
    assert r.json()["assinaturas"][0]["pago_mes"] == "2026-12"

    # APK antigo (sem o campo) não apaga a marcação.
    r = client.post("/sync", headers=eu, json={"desde": 0, "assinaturas": [
        {**base, "valor": "160.00", "modificado_em": "2026-12-10T13:00:00Z"}]})
    a = r.json()["assinaturas"][0]
    assert a["pago_mes"] == "2026-12" and a["valor"] == "160.00"

    # Desmarcar e formato inválido.
    r = client.post("/sync", headers=eu, json={"desde": 0, "assinaturas": [
        {**base, "pago_mes": None, "modificado_em": "2026-12-10T14:00:00Z"}]})
    assert r.json()["assinaturas"][0]["pago_mes"] is None
    r = client.post("/sync", headers=eu, json={"desde": 0, "assinaturas": [
        {**base, "pago_mes": "2026-13", "modificado_em": "2026-12-10T15:00:00Z"}]})
    assert r.status_code == 422

    # Parcelas: salva, APK antigo não apaga, limites validados.
    r = client.post("/sync", headers=eu, json={"desde": 0, "assinaturas": [
        {**base, "parcelas": 10, "parcela_inicio": "2026-10", "modificado_em": "2026-12-10T16:00:00Z"}]})
    a = r.json()["assinaturas"][0]
    assert a["parcelas"] == 10 and a["parcela_inicio"] == "2026-10"
    r = client.post("/sync", headers=eu, json={"desde": 0, "assinaturas": [
        {**base, "modificado_em": "2026-12-10T17:00:00Z"}]})
    assert r.json()["assinaturas"][0]["parcelas"] == 10
    r = client.post("/sync", headers=eu, json={"desde": 0, "assinaturas": [
        {**base, "parcelas": 0, "modificado_em": "2026-12-10T18:00:00Z"}]})
    assert r.status_code == 422
