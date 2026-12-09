"""Conexão com o banco.

- Desenvolvimento: SQLite local (financas.db).
- Produção: Turso (SQLite na nuvem / libSQL) via TURSO_DATABASE_URL + TURSO_AUTH_TOKEN.
"""
import os
from urllib.parse import quote, urlsplit

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


def montar_url() -> tuple[str, bool]:
    """Retorna (url do SQLAlchemy, é_banco_remoto)."""
    turso = os.getenv("TURSO_DATABASE_URL", "").strip()
    if turso:
        # libsql://<banco>-<org>.turso.io  ->  sqlite+libsql://<host>/?authToken=...&secure=true
        host = urlsplit(turso if "://" in turso else f"libsql://{turso}").netloc
        token = os.getenv("TURSO_AUTH_TOKEN", "").strip()
        if not host or not token:
            raise RuntimeError("Defina TURSO_DATABASE_URL e TURSO_AUTH_TOKEN")
        return f"sqlite+libsql://{host}/?authToken={quote(token, safe='')}&secure=true", True
    return os.getenv("DATABASE_URL", "sqlite:///./financas.db"), False


DATABASE_URL, BANCO_REMOTO = montar_url()

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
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
