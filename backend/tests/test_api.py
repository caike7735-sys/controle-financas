import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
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
    assert client.post("/sync", json={"desde": 0}, headers=h).status_code == 200
    assert client.post("/sync", json={"desde": 0}).status_code == 401
    assert client.post("/sync", json={"desde": 0}, headers={"Authorization": "Bearer invalido"}).status_code == 401


AGORA = "2026-12-01T10:00:00Z"


def test_validacoes(client):
    h = registrar(client)

    def enviar(**extra):
        return client.post("/sync", headers=h, json={"desde": 0, "transacoes": [
            TRANS | {"id": str(uuid.uuid4()), "modificado_em": AGORA} | extra]})

    assert enviar(valor="-5").status_code == 422
    assert enviar(tipo="outro").status_code == 422
    # categoria inexistente: a transação é salva sem categoria
    r = enviar(categoria_id=str(uuid.uuid4()))
    assert r.status_code == 200 and r.json()["transacoes"][0]["categoria_id"] is None


def test_isolamento_entre_usuarios(client):
    eu = registrar(client)
    ela = registrar(client, email="ela@teste.com", nome="Ela")
    cid, tid = str(uuid.uuid4()), str(uuid.uuid4())
    client.post("/sync", headers=eu, json={
        "desde": 0,
        "categorias": [{"id": cid, "nome": "Casa", "modificado_em": AGORA}],
        "transacoes": [TRANS | {"id": tid, "categoria_id": cid, "modificado_em": AGORA}],
    })

    # sync dela não vê meus dados, não consegue sobrescrevê-los nem usar minha categoria
    r = client.post("/sync", headers=ela, json={"desde": 0, "transacoes": [
        TRANS | {"id": tid, "valor": "1", "modificado_em": "2099-01-01T00:00:00Z"},
        TRANS | {"id": str(uuid.uuid4()), "categoria_id": cid, "modificado_em": AGORA},
    ]}).json()
    assert r["ignorados"] == [tid]
    assert r["categorias"] == []
    assert all(t["id"] != tid for t in r["transacoes"])
    assert all(t["categoria_id"] is None for t in r["transacoes"])
    meus = client.post("/sync", json={"desde": 0}, headers=eu).json()
    assert [float(t["valor"]) for t in meus["transacoes"]] == [100]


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

    # nada novo
    r = client.post("/sync", json={"desde": v1}, headers=h).json()
    assert r["versao"] == v1 and r["categorias"] == [] and r["transacoes"] == []

    # alteração feita em outro aparelho aparece no próximo sync
    client.post("/sync", headers=h, json={"desde": v1, "transacoes": [
        TRANS | {"id": tid, "categoria_id": cid, "valor": "250", "modificado_em": "2026-12-02T10:00:00Z"}]})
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


def test_esqueci_senha(client, monkeypatch):
    import re

    from app.routers import auth

    enviados = []
    monkeypatch.setattr(auth, "enviar_email", lambda para, assunto, texto, html=None: enviados.append((para, texto)))
    antigo = registrar(client)

    # Conta inexistente: mesma resposta, nenhum e-mail.
    r = client.post("/auth/esqueci-senha", json={"email": "ninguem@teste.com"})
    assert r.status_code == 202 and not enviados

    assert client.post("/auth/esqueci-senha", json={"email": "EU@teste.com"}).status_code == 202
    assert enviados[-1][0] == "eu@teste.com"
    codigo = re.search(r"\b(\d{6})\b", enviados[-1][1]).group(1)
    errado = "000000" if codigo != "000000" else "111111"

    base = {"email": "eu@teste.com", "nova_senha": "novaSenha123"}
    assert client.post("/auth/redefinir-senha", json={**base, "codigo": errado}).status_code == 400
    assert client.post("/auth/redefinir-senha", json={**base, "codigo": "12ab"}).status_code == 422
    r = client.post("/auth/redefinir-senha", json={**base, "codigo": codigo})
    assert r.status_code == 200 and r.json()["access_token"]
    # Trocou a senha: os outros aparelhos são desconectados, este continua.
    novo = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.post("/sync", json={"desde": 0}, headers=antigo).status_code == 401
    assert client.post("/sync", json={"desde": 0}, headers=novo).status_code == 200
    # Código é de uso único; senha antiga não entra mais, a nova sim.
    assert client.post("/auth/redefinir-senha", json={**base, "codigo": codigo}).status_code == 400
    assert client.post("/auth/login", json={"email": "eu@teste.com", "senha": "senha12345"}).status_code == 401
    assert client.post("/auth/login", json={"email": "eu@teste.com", "senha": "novaSenha123"}).status_code == 200


def test_codigo_bloqueia_apos_erros(client, monkeypatch):
    import re

    from app.routers import auth

    enviados = []
    monkeypatch.setattr(auth, "enviar_email", lambda para, assunto, texto, html=None: enviados.append(texto))
    registrar(client)
    client.post("/auth/esqueci-senha", json={"email": "eu@teste.com"})
    codigo = re.search(r"\b(\d{6})\b", enviados[-1]).group(1)
    errado = "000000" if codigo != "000000" else "111111"
    base = {"email": "eu@teste.com", "nova_senha": "novaSenha123"}
    for _ in range(auth.MAX_ERROS_CODIGO):
        client.post("/auth/redefinir-senha", json={**base, "codigo": errado})
    # Depois de 5 erros o código deixa de valer, mesmo o certo.
    assert client.post("/auth/redefinir-senha", json={**base, "codigo": codigo}).status_code == 400


def test_sync_categoria_editar_avatar_e_excluir(client):
    h = registrar(client)
    cid = str(uuid.uuid4())
    r = client.post("/sync", headers=h, json={"desde": 0, "categorias": [
        {"id": cid, "nome": "Mercado", "icone": "🛒", "modificado_em": "2026-12-01T10:00:00Z"}]}).json()
    assert r["categorias"][0]["icone"] == "🛒"
    r = client.post("/sync", headers=h, json={"desde": 0, "categorias": [
        {"id": cid, "nome": "Feira", "icone": None, "modificado_em": "2026-12-02T10:00:00Z"}]}).json()
    assert r["categorias"][0]["nome"] == "Feira" and r["categorias"][0]["icone"] is None
    r = client.post("/sync", headers=h, json={"desde": 0, "categorias": [
        {"id": cid, "nome": "Feira", "icone": "x" * 17, "modificado_em": "2026-12-03T10:00:00Z"}]})
    assert r.status_code == 422
    r = client.post("/sync", headers=h, json={"desde": 0, "categorias": [
        {"id": cid, "nome": "Feira", "excluido": True, "modificado_em": "2026-12-04T10:00:00Z"}]}).json()
    assert r["categorias"][0]["excluido"] is True


def test_icone_de_fixo_e_apk_antigo_nao_apaga_avatar(client):
    h = registrar(client)
    cid, aid = str(uuid.uuid4()), str(uuid.uuid4())
    fixo = {"id": aid, "descricao": "Consignado", "valor": "100.00", "tipo": "despesa", "dia": 10,
            "proximo": "2027-01-10", "ativa": True}
    r = client.post("/sync", headers=h, json={"desde": 0,
        "categorias": [{"id": cid, "nome": "Casa", "icone": "🏠", "modificado_em": "2026-12-01T10:00:00Z"}],
        "assinaturas": [{**fixo, "icone": "💳", "modificado_em": "2026-12-01T10:00:00Z"}]}).json()
    assert r["assinaturas"][0]["icone"] == "💳"
    # APK antigo: edita sem mandar "icone" -> o avatar salvo continua.
    r = client.post("/sync", headers=h, json={"desde": 0,
        "categorias": [{"id": cid, "nome": "Moradia", "modificado_em": "2026-12-02T10:00:00Z"}],
        "assinaturas": [{**fixo, "descricao": "Empréstimo", "modificado_em": "2026-12-02T10:00:00Z"}]}).json()
    assert r["categorias"][0]["nome"] == "Moradia" and r["categorias"][0]["icone"] == "🏠"
    assert r["assinaturas"][0]["descricao"] == "Empréstimo" and r["assinaturas"][0]["icone"] == "💳"
    # App novo: remove o avatar mandando null.
    r = client.post("/sync", headers=h, json={"desde": 0,
        "assinaturas": [{**fixo, "icone": None, "modificado_em": "2026-12-03T10:00:00Z"}]}).json()
    assert r["assinaturas"][0]["icone"] is None


def test_transacao_paga_e_apk_antigo_nao_desmarca(client):
    h = registrar(client)
    t = {"id": str(uuid.uuid4()), "descricao": "Celular", "valor": "45.00", "tipo": "despesa", "data": "2026-12-27"}

    def enviar(dia, **campos):
        r = client.post("/sync", headers=h, json={"desde": 0, "transacoes": [
            {**t, **campos, "modificado_em": f"2026-12-{dia:02d}T10:00:00Z"}]})
        return r.json()["transacoes"][0]

    assert enviar(1)["paga"] is False  # APK antigo cria sem o campo
    assert enviar(2, paga=True)["paga"] is True
    editada = enviar(3, descricao="Plano")  # APK antigo edita sem o campo: continua paga
    assert editada["descricao"] == "Plano" and editada["paga"] is True
    assert enviar(4, paga=False)["paga"] is False


def test_relogio_adiantado_nao_vence_conflito(client):
    h = registrar(client)
    tid = str(uuid.uuid4())

    def enviar(valor, quando):
        r = client.post("/sync", headers=h, json={"desde": 0, "transacoes": [
            TRANS | {"id": tid, "valor": valor, "modificado_em": quando.isoformat()}]})
        assert r.status_code == 200, r.text
        return r.json()

    def agora():
        return datetime.now(timezone.utc)

    r = enviar("50", agora() + timedelta(hours=3))  # celular 3 h adiantado: vale como agora
    assert datetime.fromisoformat(r["transacoes"][0]["modificado_em"]) <= agora()
    assert abs(datetime.fromisoformat(r["agora"]) - agora()) < timedelta(seconds=5)
    r = enviar("80", agora())  # alteração seguinte, com a hora certa: vence
    assert float(r["transacoes"][0]["valor"]) == 80

    # registro que já estava no banco com hora no futuro não trava as próximas alterações
    with TestingSession() as db:
        db.get(models.Transacao, uuid.UUID(tid)).modificado_em = datetime(2099, 1, 1)
        db.commit()
    assert float(enviar("90", agora())["transacoes"][0]["valor"]) == 90


def test_dois_aparelhos_sincronizando_juntos_recebem_tudo(tmp_path):
    """Arquivo de verdade (não memória) e chamadas simultâneas: cada um precisa receber o que o outro enviou."""
    banco = create_engine(f"sqlite:///{(tmp_path / 'juntos.db').as_posix()}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(banco)
    sessao = sessionmaker(bind=banco, autoflush=False)

    def get_test_db():
        with sessao() as db:
            yield db

    consultas = []
    event.listen(banco, "before_cursor_execute", lambda *a: consultas.append(a[2]))
    app.dependency_overrides[get_db] = get_test_db
    try:
        with TestClient(app) as c, ThreadPoolExecutor(2) as pool:
            h = registrar(c)
            versoes, recebidos, enviados = [0, 0], [set(), set()], set()

            def sincronizar(i, novos=()):
                itens = [TRANS | {"id": t, "modificado_em": AGORA} for t in novos]
                r = c.post("/sync", headers=h, json={"desde": versoes[i], "transacoes": itens})
                assert r.status_code == 200, r.text
                versoes[i] = r.json()["versao"]
                recebidos[i] |= {t["id"] for t in r.json()["transacoes"]}

            for _ in range(20):
                novos = [str(uuid.uuid4()), str(uuid.uuid4())]
                enviados |= set(novos)
                list(pool.map(sincronizar, (0, 1), ([novos[0]], [novos[1]])))
                sincronizar(0)
                sincronizar(1)
            assert recebidos == [enviados, enviados]

            consultas.clear()
            sincronizar(0)
            assert len(consultas) == 2, "sem novidade: só o usuário e a versão"
    finally:
        app.dependency_overrides.clear()
        banco.dispose()


def test_descricao_longa_nao_trava_a_sincronizacao(client):
    h = registrar(client)
    itens = [TRANS | {"id": str(uuid.uuid4()), "descricao": d, "modificado_em": AGORA} for d in ("x" * 207, "Mercado")]
    r = client.post("/sync", headers=h, json={"desde": 0, "transacoes": itens})
    assert r.status_code == 200
    assert sorted(len(t["descricao"]) for t in r.json()["transacoes"]) == [7, 200]


def test_falha_no_email_nao_revela_quem_tem_conta(client, monkeypatch):
    from app.routers import auth

    def falhar(*_):
        raise OSError("sem e-mail")

    monkeypatch.setattr(auth, "enviar_email", falhar)
    registrar(client)
    com, sem = (client.post("/auth/esqueci-senha", json={"email": e}) for e in ("eu@teste.com", "ninguem@teste.com"))
    assert (com.status_code, com.json()) == (sem.status_code, sem.json()) == (202, com.json())
