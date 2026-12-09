"""Conexão com o banco.

- Desenvolvimento: SQLite local (financas.db).
- Produção: Turso (SQLite na nuvem / libSQL) via TURSO_DATABASE_URL + TURSO_AUTH_TOKEN.
"""
import os
from urllib.parse import urlsplit

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


def montar_conexao() -> tuple[str, dict, bool]:
    """Retorna (url do SQLAlchemy, argumentos do driver, é_banco_remoto)."""
    turso = os.getenv("TURSO_DATABASE_URL", "").strip()
    if turso:
        # libsql://<banco>-<org>.turso.io  ->  sqlite+libsql://<host>/?secure=true
        host = urlsplit(turso if "://" in turso else f"libsql://{turso}").netloc
        token = os.getenv("TURSO_AUTH_TOKEN", "").strip()
        if not host or not token:
            raise RuntimeError("Defina TURSO_DATABASE_URL e TURSO_AUTH_TOKEN")
        # O driver libsql só lê o token pelo parâmetro auth_token (não pela URL).
        return f"sqlite+libsql://{host}/?secure=true", {"check_same_thread": False, "auth_token": token}, True
    return os.getenv("DATABASE_URL", "sqlite:///./financas.db"), {"check_same_thread": False}, False


DATABASE_URL, _ARGS_DRIVER, BANCO_REMOTO = montar_conexao()

engine = create_engine(
    DATABASE_URL,
    connect_args=_ARGS_DRIVER,
    pool_pre_ping=BANCO_REMOTO,  # reconecta se a conexão com o Turso cair
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
