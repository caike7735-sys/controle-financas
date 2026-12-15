import logging
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .. import config, models, schemas
from ..email import enviar as enviar_email
from ..database import get_db
from ..limite import (
    cadastro_por_ip, codigo_por_email, codigo_por_ip, ip_cliente, login_por_conta, login_por_ip, redefinir_por_ip,
)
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


# ---------- Esqueci a senha ----------
VALIDADE_CODIGO = timedelta(minutes=15)
MAX_ERROS_CODIGO = 5
log = logging.getLogger("uvicorn.error")


@router.post("/esqueci-senha", status_code=status.HTTP_202_ACCEPTED)
def esqueci_senha(dados: schemas.EsqueciSenhaIn, request: Request, db: Session = Depends(get_db)):
    """Envia um código de 6 dígitos ao e-mail. A resposta é a mesma exista ou não a conta."""
    email_ = dados.email.lower()
    codigo_por_ip.registrar(db, ip_cliente(request))
    codigo_por_email.registrar(db, email_)
    resposta = {"mensagem": "Se o e-mail estiver cadastrado, você vai receber um código em instantes."}
    usuario = db.scalar(select(models.Usuario).where(models.Usuario.email == email_))
    if not usuario or not usuario.ativo:
        return resposta

    codigo = f"{secrets.randbelow(10**6):06d}"
    db.execute(delete(models.CodigoSenha).where(models.CodigoSenha.usuario_id == usuario.id))
    db.add(models.CodigoSenha(
        usuario_id=usuario.id, codigo_hash=gerar_hash(codigo),
        expira_em=models.agora_utc() + VALIDADE_CODIGO, tentativas=0,
    ))
    db.commit()
    nome = usuario.nome.split(" ")[0]
    texto = (
        f"Olá, {nome}!\n\nSeu código para criar uma nova senha no Controle de Finanças é: {codigo}\n\n"
        "Ele vale por 15 minutos. Se não foi você que pediu, ignore este e-mail: sua senha continua a mesma."
    )
    html = (
        f"<div style='font-family:Arial,sans-serif;max-width:420px;margin:auto;color:#0F172A'>"
        f"<p>Olá, {nome}!</p><p>Seu código para criar uma nova senha no <b>Controle de Finanças</b>:</p>"
        f"<p style='font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;"
        f"background:#EEF0FF;border-radius:12px;padding:16px'>{codigo}</p>"
        f"<p style='color:#64748B;font-size:13px'>Vale por 15 minutos. Se não foi você que pediu, ignore este "
        f"e-mail: sua senha continua a mesma.</p></div>"
    )
    try:
        enviar_email(usuario.email, f"Seu código: {codigo}", texto, html)
    except Exception:
        log.exception("Falha ao enviar o código de senha")
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Não foi possível enviar o e-mail agora. Tente mais tarde."
        )
    return resposta


@router.post("/redefinir-senha", response_model=schemas.TokenOut)
def redefinir_senha(dados: schemas.RedefinirSenhaIn, request: Request, db: Session = Depends(get_db)):
    """Confere o código e troca a senha; já devolve a sessão (entra direto)."""
    redefinir_por_ip.registrar(db, ip_cliente(request))
    invalido = HTTPException(status.HTTP_400_BAD_REQUEST, "Código inválido ou expirado. Peça um novo código.")
    usuario = db.scalar(select(models.Usuario).where(models.Usuario.email == dados.email.lower()))
    registro = db.get(models.CodigoSenha, usuario.id) if usuario else None
    if not usuario or not registro or registro.expira_em < models.agora_utc():
        raise invalido
    if not verificar_senha(dados.codigo, registro.codigo_hash):
        registro.tentativas += 1
        if registro.tentativas >= MAX_ERROS_CODIGO:
            db.delete(registro)  # erros demais: precisa pedir outro código
        db.commit()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Código incorreto. Confira o e-mail e tente de novo.")
    usuario.senha_hash = gerar_hash(dados.nova_senha)
    db.delete(registro)
    db.commit()
    login_por_conta.limpar(db, f"{ip_cliente(request)}|{usuario.email}")
    db.refresh(usuario)
    return _token(usuario)
