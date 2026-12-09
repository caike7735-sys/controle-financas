"""Limite simples de tentativas em memória (uma instância do servidor), contra força bruta."""
import math
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status


class LimiteTentativas:
    def __init__(self, maximo: int, janela_segundos: int):
        self.maximo = maximo
        self.janela = janela_segundos
        self._tentativas: dict[str, deque[float]] = defaultdict(deque)
        self._trava = threading.Lock()

    def registrar(self, chave: str) -> None:
        """Conta uma tentativa; levanta 429 se passou do limite na janela."""
        agora = time.monotonic()
        with self._trava:
            if len(self._tentativas) > 10_000:  # evita crescer sem limite
                self._tentativas.clear()
            fila = self._tentativas[chave]
            while fila and fila[0] <= agora - self.janela:
                fila.popleft()
            if len(fila) >= self.maximo:
                espera = math.ceil(fila[0] + self.janela - agora)
                raise HTTPException(
                    status.HTTP_429_TOO_MANY_REQUESTS,
                    "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
                    headers={"Retry-After": str(espera)},
                )
            fila.append(agora)

    def limpar(self, chave: str) -> None:
        with self._trava:
            self._tentativas.pop(chave, None)

    def resetar(self) -> None:
        with self._trava:
            self._tentativas.clear()


def ip_cliente(request: Request) -> str:
    return request.client.host if request.client else "desconhecido"


# Login: 5 erros por e-mail+IP em 15 min; 30 tentativas por IP em 15 min.
login_por_conta = LimiteTentativas(5, 15 * 60)
login_por_ip = LimiteTentativas(30, 15 * 60)
# Cadastro: 5 por IP por hora.
cadastro_por_ip = LimiteTentativas(5, 60 * 60)
