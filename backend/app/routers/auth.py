from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config, models, schemas
from ..database import get_db
from ..limite import cadastro_por_ip, ip_cliente, login_por_conta, login_por_ip
from ..security import criar_token, gerar_hash, get_usuario_atual, verificar_senha

router = APIRouter(prefix="/auth", tags=["Autenticação"])


def _token(usuario: models.Usuario) -> schemas.TokenOut:
    return schemas.TokenOut(
        access_token=criar_token(usuario.id), usuario=schemas.UsuarioOut.model_validate(usuario)
    )


@router.post("/registrar", response_model=schemas.TokenOut, status_code=status.HTTP_201_CREATED)
def registrar(dados: schemas.UsuarioCreate, request: Request, db: Session = Depends(get_db)):
    if not config.PERMITIR_CADASTRO:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Cadastro desativado")
    cadastro_por_ip.registrar(db, ip_cliente(request))
    email = dados.email.lower()
    if db.scalar(select(models.Usuario).where(models.Usuario.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "E-mail já cadastrado")
    usuario = models.Usuario(nome=dados.nome, email=email, senha_hash=gerar_hash(dados.senha))
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return _token(usuario)


@router.post("/login", response_model=schemas.TokenOut)
def login(dados: schemas.LoginIn, request: Request, db: Session = Depends(get_db)):
    email = dados.email.lower()
    ip = ip_cliente(request)
    chave_conta = f"{ip}|{email}"
    login_por_ip.registrar(db, ip)
    login_por_conta.registrar(db, chave_conta)
    usuario = db.scalar(select(models.Usuario).where(models.Usuario.email == email))
    if not verificar_senha(dados.senha, usuario.senha_hash if usuario else None) or not usuario.ativo:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha inválidos")
    login_por_conta.limpar(db, chave_conta)  # acertou: zera os erros dessa conta
    return _token(usuario)


@router.get("/me", response_model=schemas.UsuarioOut)
def eu(usuario: models.Usuario = Depends(get_usuario_atual)):
    return usuario
