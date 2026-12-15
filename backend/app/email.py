"""Envio de e-mail por SMTP (biblioteca padrão; serve Gmail com senha de app, Resend, etc.).

Variáveis: SMTP_HOST, SMTP_PORT (465 = SSL, 587 = STARTTLS), SMTP_USUARIO, SMTP_SENHA,
EMAIL_REMETENTE (opcional; padrão = SMTP_USUARIO).
Sem SMTP_HOST em desenvolvimento, o e-mail é só mostrado no terminal da API.
"""
import logging
import os
import smtplib
import ssl
from email.message import EmailMessage

from . import config

log = logging.getLogger("uvicorn.error")


def smtp_configurado() -> bool:
    return bool(os.getenv("SMTP_HOST", "").strip())


def enviar(para: str, assunto: str, texto: str, html: str | None = None) -> None:
    """Envia o e-mail; levanta exceção se falhar."""
    if not smtp_configurado():
        if config.PRODUCAO:
            raise RuntimeError("SMTP não configurado")
        log.warning("[e-mail de desenvolvimento] para=%s assunto=%s\n%s", para, assunto, texto)
        return
    host = os.environ["SMTP_HOST"].strip()
    porta = int(os.getenv("SMTP_PORT", "465"))
    usuario = os.getenv("SMTP_USUARIO", "").strip()
    senha = os.getenv("SMTP_SENHA", "")
    remetente = os.getenv("EMAIL_REMETENTE", "").strip() or usuario

    msg = EmailMessage()
    msg["Subject"] = assunto
    msg["From"] = f"Controle de Finanças <{remetente}>"
    msg["To"] = para
    msg.set_content(texto)
    if html:
        msg.add_alternative(html, subtype="html")

    contexto = ssl.create_default_context()
    if porta == 465:
        with smtplib.SMTP_SSL(host, porta, context=contexto, timeout=15) as s:
            s.login(usuario, senha)
            s.send_message(msg)
    else:
        with smtplib.SMTP(host, porta, timeout=15) as s:
            s.starttls(context=contexto)
            s.login(usuario, senha)
            s.send_message(msg)
