from datetime import date, datetime, timezone
from decimal import Decimal
from enum import Enum
from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field


def _para_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


# Datas/horas sempre em UTC (sem fuso = UTC).
DataHoraUtc = Annotated[datetime, AfterValidator(_para_utc)]
Nome = Annotated[str, Field(min_length=1, max_length=100)]
Descricao = Annotated[str, Field(min_length=1, max_length=200)]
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


class UsuarioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    nome: str
    email: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioOut


# ---------- Categoria ----------
class CategoriaCreate(BaseModel):
    id: UUID | None = None  # opcional: o app pode gerar o UUID
    nome: Nome


class CategoriaUpdate(BaseModel):
    nome: Nome


class CategoriaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    nome: str
    modificado_em: DataHoraUtc


# ---------- Transação ----------
class TransacaoBase(BaseModel):
    descricao: Descricao
    valor: Valor
    tipo: TipoTransacao
    data: date
    categoria_id: UUID | None = None


class TransacaoCreate(TransacaoBase):
    id: UUID | None = None  # opcional: o app pode gerar o UUID


class TransacaoUpdate(BaseModel):
    descricao: Descricao | None = None
    valor: Valor | None = None
    tipo: TipoTransacao | None = None
    data: date | None = None
    categoria_id: UUID | None = None


class TransacaoOut(TransacaoBase):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    modificado_em: DataHoraUtc


class Resumo(BaseModel):
    total_receitas: Decimal
    total_despesas: Decimal
    saldo: Decimal


# ---------- Sincronização ----------
class CategoriaSync(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    nome: Nome
    excluido: bool = False
    modificado_em: DataHoraUtc


class TransacaoSync(TransacaoBase):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    excluido: bool = False
    modificado_em: DataHoraUtc


class SyncIn(BaseModel):
    desde: int = Field(0, ge=0, description="Última 'versao' recebida pelo app (0 = tudo)")
    categorias: list[CategoriaSync] = Field(default_factory=list, max_length=1000)
    transacoes: list[TransacaoSync] = Field(default_factory=list, max_length=5000)


class SyncOut(BaseModel):
    versao: int
    reset: bool = Field(False, description="True = o app deve substituir os dados locais")
    categorias: list[CategoriaSync]
    transacoes: list[TransacaoSync]
    ignorados: list[UUID] = Field(default_factory=list)
