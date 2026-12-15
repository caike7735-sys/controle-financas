"""Limite de tentativas contra força bruta, guardado no banco.

Na Vercel cada requisição pode cair numa instância diferente da API; por isso as
tentativas ficam no banco (compartilhado) e não na memória.
"""
import math
import os
import random
from datetime import timedelta

from fastapi import HTTPException, Request, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from . import models


class LimiteTentativas:
    def __init__(self, nome: str, maximo: int, janela_segundos: int):
        self.nome = nome
        self.maximo = maximo
        self.janela = timedelta(seconds=janela_segundos)

    def _chave(self, chave: str) -> str:
        return f"{self.nome}:{chave}"[:300]

    def registrar(self, db: Session, chave: str) -> None:
        """Conta uma tentativa; levanta 429 se passou do limite na janela."""
        agora = models.agora_utc()
        inicio = agora - self.janela
        k = self._chave(chave)
        if random.random() < 0.02:  # limpeza ocasional do que já expirou (de todos)
            db.execute(delete(models.Tentativa).where(models.Tentativa.momento < agora - timedelta(days=1)))
        qtd, primeira = db.execute(
            select(func.count(), func.min(models.Tentativa.momento)).where(
                models.Tentativa.chave == k, models.Tentativa.momento > inicio
            )
        ).one()
        if qtd >= self.maximo:
            db.commit()
            espera = max(1, math.ceil((primeira + self.janela - agora).total_seconds()))
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
                headers={"Retry-After": str(espera)},
            )
        db.add(models.Tentativa(chave=k, momento=agora))
        db.commit()

    def limpar(self, db: Session, chave: str) -> None:
        db.execute(delete(models.Tentativa).where(models.Tentativa.chave == self._chave(chave)))
        db.commit()


def ip_cliente(request: Request) -> str:
    # Na Vercel o IP real vem neste cabeçalho (preenchido pela própria Vercel).
    if os.getenv("VERCEL"):
        ip = request.headers.get("x-vercel-forwarded-for", "").split(",")[0].strip()
        if ip:
            return ip
    return request.client.host if request.client else "desconhecido"


# Login: 5 erros por e-mail+IP em 15 min; 30 tentativas por IP em 15 min.
login_por_conta = LimiteTentativas("login_conta", 5, 15 * 60)
login_por_ip = LimiteTentativas("login_ip", 30, 15 * 60)
# Cadastro: 5 por IP por hora.
cadastro_por_ip = LimiteTentativas("cadastro_ip", 5, 60 * 60)
# Esqueci a senha: 3 códigos por e-mail por hora; 10 pedidos e 20 tentativas de código por IP por hora.
codigo_por_email = LimiteTentativas("codigo_email", 3, 60 * 60)
codigo_por_ip = LimiteTentativas("codigo_ip", 10, 60 * 60)
redefinir_por_ip = LimiteTentativas("redefinir_ip", 20, 60 * 60)
