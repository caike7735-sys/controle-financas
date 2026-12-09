import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Uuid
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


class Transacao(Sincronizavel, Base):
    __tablename__ = "transacoes"

    descricao: Mapped[str] = mapped_column(String(200))
    valor: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    tipo: Mapped[str] = mapped_column(String(10), index=True)  # receita | despesa
    data: Mapped[date] = mapped_column(Date, index=True)
    categoria_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("categorias.id", ondelete="SET NULL"), nullable=True
    )

    categoria: Mapped[Categoria | None] = relationship()
