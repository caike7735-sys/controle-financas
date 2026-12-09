from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .database import BANCO_REMOTO, Base, engine
from .routers import auth, categorias, sync, transacoes


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Desenvolvimento (SQLite local): cria as tabelas direto.
    # Produção (Turso): as tabelas vêm das migrações (alembic upgrade head no deploy).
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
