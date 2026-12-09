import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _bool(nome: str, padrao: bool) -> bool:
    return os.getenv(nome, str(padrao)).strip().lower() in ("1", "true", "sim", "yes")


AMBIENTE = os.getenv("AMBIENTE", "desenvolvimento").strip().lower()
PRODUCAO = AMBIENTE == "producao"


def _segredo_jwt() -> str:
    """Usa JWT_SECRET; em desenvolvimento gera e guarda um segredo local (.jwt_secret)."""
    segredo = os.getenv("JWT_SECRET")
    if segredo:
        if PRODUCAO and len(segredo) < 32:
            raise RuntimeError("JWT_SECRET muito curto para produção (mínimo 32 caracteres)")
        return segredo
    if PRODUCAO:
        # Em produção o disco é temporário: um segredo gerado aqui deslogaria todos a cada deploy.
        raise RuntimeError("Defina a variável JWT_SECRET em produção")
    arquivo = BASE_DIR / ".jwt_secret"
    if arquivo.exists():
        return arquivo.read_text(encoding="utf-8").strip()
    segredo = secrets.token_urlsafe(64)
    arquivo.write_text(segredo, encoding="utf-8")
    return segredo


JWT_SECRET = _segredo_jwt()
JWT_EXPIRA_DIAS = int(os.getenv("JWT_EXPIRA_DIAS", "30"))
PERMITIR_CADASTRO = _bool("PERMITIR_CADASTRO", True)
CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:8081,http://localhost:19006,http://localhost:3000,http://localhost:5173",
    ).split(",")
    if o.strip()
]
# Regex opcional de origens liberadas (ex.: endereço do PWA no Render, que pode ganhar sufixo).
CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX", "").strip() or None
