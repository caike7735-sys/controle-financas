import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, SmallInteger, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def agora_utc() -> datetime:
    """Datetime UTC sem fuso (padrão de armazenamento do banco)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    nome: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    senha_hash: Mapped[str] = mapped_column(String(255))
    ativo: Mapped[bool] = mapped_column(Boolean, default=True)
    # Contador de alterações do usuário, usado pela sincronização offline.
    versao_sync: Mapped[int] = mapped_column(Integer, default=0)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)


class Sincronizavel:
    """Campos comuns aos registros que o app sincroniza (criados offline com UUID)."""

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    usuario_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("usuarios.id", ondelete="CASCADE"), index=True
    )
    versao: Mapped[int] = mapped_column(Integer, default=0, index=True)
    modificado_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)
    excluido: Mapped[bool] = mapped_column(Boolean, default=False, index=True)


class Categoria(Sincronizavel, Base):
    __tablename__ = "categorias"

    nome: Mapped[str] = mapped_column(String(100))
    icone: Mapped[str | None] = mapped_column(String(16), nullable=True)  # avatar (emoji)


class Transacao(Sincronizavel, Base):
    __tablename__ = "transacoes"

    descricao: Mapped[str] = mapped_column(String(200))
    valor: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    tipo: Mapped[str] = mapped_column(String(10), index=True)  # receita | despesa
    data: Mapped[date] = mapped_column(Date, index=True)
    # Conta fixa já paga: o app tira das despesas do mês, mas continua descontando do saldo.
    paga: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    categoria_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("categorias.id", ondelete="SET NULL"), nullable=True
    )

    categoria: Mapped[Categoria | None] = relationship()


class Divida(Sincronizavel, Base):
    """Movimento de dívida com uma pessoa (o saldo de cada pessoa é a soma dos movimentos)."""

    __tablename__ = "dividas"

    pessoa: Mapped[str] = mapped_column(String(100), index=True)
    descricao: Mapped[str] = mapped_column(String(200), default="")
    valor: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    tipo: Mapped[str] = mapped_column(String(10))  # emprestei | recebi | peguei | paguei
    data: Mapped[date] = mapped_column(Date)


class Assinatura(Sincronizavel, Base):
    """Gasto/receita fixo: o app lança uma transação por mês na data `proximo`."""

    __tablename__ = "assinaturas"

    descricao: Mapped[str] = mapped_column(String(200))
    valor: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    tipo: Mapped[str] = mapped_column(String(10))  # receita | despesa
    categoria_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("categorias.id", ondelete="SET NULL"), nullable=True
    )
    dia: Mapped[int] = mapped_column(SmallInteger)  # 1..31
    proximo: Mapped[date] = mapped_column(Date)
    ativa: Mapped[bool] = mapped_column(Boolean, default=True)
    pago_mes: Mapped[str | None] = mapped_column(String(7), nullable=True)  # "AAAA-MM" marcado como pago
    parcelas: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)  # total; None = sem fim
    parcela_inicio: Mapped[str | None] = mapped_column(String(7), nullable=True)  # "AAAA-MM" da 1ª parcela
    icone: Mapped[str | None] = mapped_column(String(16), nullable=True)  # avatar (emoji), usado sem categoria


class Cofre(Sincronizavel, Base):
    __tablename__ = "cofres"

    nome: Mapped[str] = mapped_column(String(100))
    meta: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)


class MovimentoCofre(Sincronizavel, Base):
    __tablename__ = "movimentos_cofre"

    cofre_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("cofres.id", ondelete="CASCADE"), index=True)
    valor: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    tipo: Mapped[str] = mapped_column(String(10))  # guardar | retirar
    data: Mapped[date] = mapped_column(Date)


class Tentativa(Base):
    """Tentativas de login/cadastro (limite contra força bruta; vale para todas as instâncias da API)."""

    __tablename__ = "tentativas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    chave: Mapped[str] = mapped_column(String(300), index=True)
    momento: Mapped[datetime] = mapped_column(DateTime, index=True, default=agora_utc)


class CodigoSenha(Base):
    """Código de 6 dígitos para redefinir a senha esquecida (um por usuário; guardado só o hash)."""

    __tablename__ = "codigos_senha"

    usuario_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True
    )
    codigo_hash: Mapped[str] = mapped_column(String(255))
    expira_em: Mapped[datetime] = mapped_column(DateTime)
    tentativas: Mapped[int] = mapped_column(Integer, default=0)
