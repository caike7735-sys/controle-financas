import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .database import BANCO_REMOTO, Base, engine
from .routers import auth, categorias, sync, transacoes


def _migrar() -> None:
    """Produção (Turso): aplica as migrações pendentes ao iniciar a instância.

    Na Vercel não há etapa de "pré-deploy"; `upgrade head` sem nada pendente é só uma consulta.
    Se duas instâncias iniciarem juntas logo após um deploy, uma pode falhar aqui sem problema
    (a outra aplica), por isso o erro é só registrado.
    """
    from alembic import command
    from alembic.config import Config

    try:
        command.upgrade(Config(str(Path(__file__).resolve().parent.parent / "alembic.ini")), "head")
    except Exception:  # noqa: BLE001
        logging.getLogger(__name__).exception("Falha ao aplicar migrações")


if BANCO_REMOTO:
    _migrar()


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Desenvolvimento (SQLite local): cria as tabelas direto.
    # Produção (Turso): as tabelas vêm das migrações (_migrar acima).
    if not BANCO_REMOTO:
        Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Controle de Finanças API",
    version="2.0.0",
    lifespan=lifespan,
    # Em produção a documentação interativa fica desligada.
    docs_url=None if config.PRODUCAO else "/docs",
    redoc_url=None,
    openapi_url=None if config.PRODUCAO else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_origin_regex=config.CORS_ORIGIN_REGEX,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(categorias.router)
app.include_router(transacoes.router)
app.include_router(sync.router)


@app.get("/health", tags=["Status"])
def health():
    return {"status": "ok"}
