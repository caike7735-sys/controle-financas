import hashlib
import hmac
from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import select, update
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


def _marca_senha(senha_hash: str) -> str:
    """Marca da senha atual, posta no token: trocou a senha, os tokens antigos deixam de valer."""
    return hmac.new(config.JWT_SECRET.encode(), senha_hash.encode(), hashlib.sha256).hexdigest()[:32]


def criar_token(usuario: models.Usuario) -> str:
    agora = datetime.now(timezone.utc)
    payload = {
        "sub": str(usuario.id),
        "iat": agora,
        "exp": agora + timedelta(days=config.JWT_EXPIRA_DIAS),
        "pwd": _marca_senha(usuario.senha_hash),
    }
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
    # Token de antes desta regra não tem a marca: vale até expirar, para não desconectar todo mundo.
    marca = payload.get("pwd")
    if marca is not None and not hmac.compare_digest(str(marca), _marca_senha(usuario.senha_hash)):
        raise erro
    return usuario


def nova_versao(db: Session, usuario: models.Usuario) -> int:
    """Incrementa o contador de sincronização do usuário.

    O próprio banco soma (UPDATE antes de ler) e segura a escrita até o commit: dois aparelhos sincronizando
    juntos nunca recebem a mesma versão (senão um deixaria de receber as alterações do outro).
    """
    db.execute(
        update(models.Usuario)
        .where(models.Usuario.id == usuario.id)
        .values(versao_sync=models.Usuario.versao_sync + 1)
        .execution_options(synchronize_session=False)
    )
    return db.scalar(select(models.Usuario.versao_sync).where(models.Usuario.id == usuario.id))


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
