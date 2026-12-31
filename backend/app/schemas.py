from datetime import date, datetime, timezone
from decimal import Decimal
from enum import Enum
from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, EmailStr, Field


def _para_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


# Datas/horas sempre em UTC (sem fuso = UTC).
DataHoraUtc = Annotated[datetime, AfterValidator(_para_utc)]
Nome = Annotated[str, Field(min_length=1, max_length=100)]
MES = r"^\d{4}-(0[1-9]|1[0-2])$"  # "AAAA-MM"
# Longa demais é cortada, não recusada: um registro recusado travaria a sincronização inteira do aparelho
# (o app soma "(1/10)" à descrição do fixo e podia passar do limite).
Descricao = Annotated[
    str,
    BeforeValidator(lambda v: v[:200] if isinstance(v, str) else v),
    Field(min_length=1, max_length=200),
]
Valor = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]


class TipoTransacao(str, Enum):
    receita = "receita"
    despesa = "despesa"


# ---------- Autenticação ----------
class UsuarioCreate(BaseModel):
    nome: Nome
    email: EmailStr
    senha: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    senha: str = Field(max_length=128)


class EsqueciSenhaIn(BaseModel):
    email: EmailStr


class RedefinirSenhaIn(BaseModel):
    email: EmailStr
    codigo: str = Field(pattern=r"^\d{6}$")
    nova_senha: str = Field(min_length=8, max_length=128)


class UsuarioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    nome: str
    email: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioOut


# ---------- Transação ----------
class TransacaoBase(BaseModel):
    descricao: Descricao
    valor: Valor
    tipo: TipoTransacao
    data: date
    categoria_id: UUID | None = None


# ---------- Sincronização ----------
class CategoriaSync(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    nome: Nome
    icone: str | None = Field(default=None, max_length=16)
    excluido: bool = False
    modificado_em: DataHoraUtc


class TransacaoSync(TransacaoBase):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    paga: bool = False
    excluido: bool = False
    modificado_em: DataHoraUtc


class TipoDivida(str, Enum):
    emprestei = "emprestei"  # a pessoa passa a me dever
    recebi = "recebi"  # a pessoa me pagou
    peguei = "peguei"  # eu passo a dever
    paguei = "paguei"  # eu paguei a pessoa


class TipoMovimentoCofre(str, Enum):
    guardar = "guardar"
    retirar = "retirar"


class SincronizavelSync(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    excluido: bool = False
    modificado_em: DataHoraUtc


class DividaSync(SincronizavelSync):
    pessoa: Nome
    descricao: Annotated[str, Field(max_length=200)] = ""
    valor: Valor
    tipo: TipoDivida
    data: date


class AssinaturaSync(SincronizavelSync):
    descricao: Descricao
    valor: Valor
    tipo: TipoTransacao
    categoria_id: UUID | None = None
    dia: int = Field(ge=1, le=31)
    proximo: date
    ativa: bool = True
    pago_mes: str | None = Field(None, pattern=MES)
    parcelas: int | None = Field(None, ge=1, le=360)
    parcela_inicio: str | None = Field(None, pattern=MES)
    icone: str | None = Field(default=None, max_length=16)


class CofreSync(SincronizavelSync):
    nome: Nome
    meta: Valor | None = None


class MovimentoCofreSync(SincronizavelSync):
    cofre_id: UUID
    valor: Valor
    tipo: TipoMovimentoCofre
    data: date


class SyncIn(BaseModel):
    desde: int = Field(0, ge=0, description="Última 'versao' recebida pelo app (0 = tudo)")
    categorias: list[CategoriaSync] = Field(default_factory=list, max_length=1000)
    transacoes: list[TransacaoSync] = Field(default_factory=list, max_length=5000)
    # Listas novas: opcionais, para versões antigas do app continuarem funcionando.
    dividas: list[DividaSync] = Field(default_factory=list, max_length=5000)
    assinaturas: list[AssinaturaSync] = Field(default_factory=list, max_length=500)
    cofres: list[CofreSync] = Field(default_factory=list, max_length=500)
    movimentos_cofre: list[MovimentoCofreSync] = Field(default_factory=list, max_length=5000)


class SyncOut(BaseModel):
    versao: int
    reset: bool = Field(False, description="True = o app deve substituir os dados locais")
    categorias: list[CategoriaSync]
    transacoes: list[TransacaoSync]
    dividas: list[DividaSync] = Field(default_factory=list)
    assinaturas: list[AssinaturaSync] = Field(default_factory=list)
    cofres: list[CofreSync] = Field(default_factory=list)
    movimentos_cofre: list[MovimentoCofreSync] = Field(default_factory=list)
    ignorados: list[UUID] = Field(default_factory=list)
    agora: DataHoraUtc = Field(description="Hora do servidor, para o app corrigir o relógio do aparelho")
