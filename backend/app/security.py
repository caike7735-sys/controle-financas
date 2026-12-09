from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import config, models
from .database import get_db

ALGORITMO = "HS256"
_hasher = PasswordHash.recommended()
_bearer = HTTPBearer(auto_error=False)
_HASH_FICTICIO = _hasher.hash("senha-ficticia-para-tempo-constante")


def gerar_hash(senha: str) -> str:
    return _hasher.hash(senha)


def verificar_senha(senha: str, senha_hash: str | None) -> bool:
    # Sempre verifica um hash (mesmo sem usuário) para não revelar e-mails pelo tempo de resposta.
    return _hasher.verify(senha, senha_hash or _HASH_FICTICIO) and senha_hash is not None


def criar_token(usuario_id: UUID) -> str:
    agora = datetime.now(timezone.utc)
    payload = {"sub": str(usuario_id), "iat": agora, "exp": agora + timedelta(days=config.JWT_EXPIRA_DIAS)}
    return jwt.encode(payload, config.JWT_SECRET, algorithm=ALGORITMO)


def get_usuario_atual(
    cred: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> models.Usuario:
    erro = HTTPException(
        status.HTTP_401_UNAUTHORIZED, "Não autenticado", headers={"WWW-Authenticate": "Bearer"}
    )
    if cred is None:
        raise erro
    try:
        payload = jwt.decode(cred.credentials, config.JWT_SECRET, algorithms=[ALGORITMO])
        usuario_id = UUID(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise erro
    usuario = db.get(models.Usuario, usuario_id)
    if not usuario or not usuario.ativo:
        raise erro
    return usuario


def nova_versao(db: Session, usuario: models.Usuario) -> int:
    """Incrementa o contador de sincronização do usuário (com lock da linha no Postgres)."""
    u = db.execute(
        select(models.Usuario)
        .where(models.Usuario.id == usuario.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one()
    u.versao_sync += 1
    return u.versao_sync


def desvincular_categoria(db: Session, usuario_id: UUID, categoria_id: UUID, versao: int) -> None:
    """Remove a categoria excluída das transações e assinaturas do usuário."""
    for modelo in (models.Transacao, models.Assinatura):
        registros = db.scalars(
            select(modelo).where(modelo.usuario_id == usuario_id, modelo.categoria_id == categoria_id)
        )
        for t in registros:
            t.categoria_id = None
            t.versao = versao
            t.modificado_em = models.agora_utc()


def excluir_movimentos_do_cofre(db: Session, usuario_id: UUID, cofre_id: UUID, versao: int) -> None:
    """Ao excluir um cofre, exclui também os seus movimentos."""
    movimentos = db.scalars(
        select(models.MovimentoCofre).where(
            models.MovimentoCofre.usuario_id == usuario_id,
            models.MovimentoCofre.cofre_id == cofre_id,
            models.MovimentoCofre.excluido.is_(False),
        )
    )
    for m in movimentos:
        m.excluido = True
        m.versao = versao
        m.modificado_em = models.agora_utc()
