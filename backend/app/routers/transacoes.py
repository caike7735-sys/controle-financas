from datetime import date
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..security import get_usuario_atual, nova_versao

router = APIRouter(prefix="/transacoes", tags=["Transações"])
Transacao = models.Transacao


def _get_or_404(db: Session, usuario: models.Usuario, transacao_id: UUID) -> Transacao:
    transacao = db.get(Transacao, transacao_id)
    if not transacao or transacao.usuario_id != usuario.id or transacao.excluido:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Transação não encontrada")
    return transacao


def _validar_categoria(db: Session, usuario: models.Usuario, categoria_id: UUID | None):
    if categoria_id is None:
        return
    categoria = db.get(models.Categoria, categoria_id)
    if not categoria or categoria.usuario_id != usuario.id or categoria.excluido:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Categoria informada não existe")


def _filtros(usuario, tipo, categoria_id, data_inicio, data_fim):
    conds = [Transacao.usuario_id == usuario.id, Transacao.excluido.is_(False)]
    if tipo:
        conds.append(Transacao.tipo == tipo.value)
    if categoria_id is not None:
        conds.append(Transacao.categoria_id == categoria_id)
    if data_inicio:
        conds.append(Transacao.data >= data_inicio)
    if data_fim:
        conds.append(Transacao.data <= data_fim)
    return conds


@router.post("", response_model=schemas.TransacaoOut, status_code=status.HTTP_201_CREATED)
def criar(
    dados: schemas.TransacaoCreate,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    _validar_categoria(db, usuario, dados.categoria_id)
    if dados.id and db.get(Transacao, dados.id):
        raise HTTPException(status.HTTP_409_CONFLICT, "ID já utilizado")
    campos = dados.model_dump(exclude={"id"}) | {"tipo": dados.tipo.value}
    transacao = Transacao(
        **campos, usuario_id=usuario.id, versao=nova_versao(db, usuario), modificado_em=models.agora_utc()
    )
    if dados.id:
        transacao.id = dados.id
    db.add(transacao)
    db.commit()
    db.refresh(transacao)
    return transacao


@router.get("", response_model=list[schemas.TransacaoOut])
def listar(
    tipo: schemas.TipoTransacao | None = None,
    categoria_id: UUID | None = None,
    data_inicio: date | None = None,
    data_fim: date | None = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Transacao)
        .where(*_filtros(usuario, tipo, categoria_id, data_inicio, data_fim))
        .order_by(Transacao.data.desc(), Transacao.modificado_em.desc())
        .offset(skip)
        .limit(limit)
    )
    return db.scalars(stmt).all()


@router.get("/resumo", response_model=schemas.Resumo)
def resumo(
    categoria_id: UUID | None = None,
    data_inicio: date | None = None,
    data_fim: date | None = None,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    totais = dict(
        db.execute(
            select(Transacao.tipo, func.coalesce(func.sum(Transacao.valor), 0))
            .where(*_filtros(usuario, None, categoria_id, data_inicio, data_fim))
            .group_by(Transacao.tipo)
        ).all()
    )
    receitas = Decimal(str(totais.get("receita", 0)))
    despesas = Decimal(str(totais.get("despesa", 0)))
    return schemas.Resumo(total_receitas=receitas, total_despesas=despesas, saldo=receitas - despesas)


@router.get("/{transacao_id}", response_model=schemas.TransacaoOut)
def obter(
    transacao_id: UUID,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    return _get_or_404(db, usuario, transacao_id)


@router.put("/{transacao_id}", response_model=schemas.TransacaoOut)
def atualizar(
    transacao_id: UUID,
    dados: schemas.TransacaoUpdate,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    transacao = _get_or_404(db, usuario, transacao_id)
    alteracoes = dados.model_dump(exclude_unset=True)
    if "categoria_id" in alteracoes:
        _validar_categoria(db, usuario, alteracoes["categoria_id"])
    if alteracoes.get("tipo") is not None:
        alteracoes["tipo"] = alteracoes["tipo"].value
    for campo, valor in alteracoes.items():
        if valor is None and campo != "categoria_id":
            continue
        setattr(transacao, campo, valor)
    transacao.versao = nova_versao(db, usuario)
    transacao.modificado_em = models.agora_utc()
    db.commit()
    db.refresh(transacao)
    return transacao


@router.delete("/{transacao_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover(
    transacao_id: UUID,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    transacao = _get_or_404(db, usuario, transacao_id)
    transacao.excluido = True  # exclusão lógica: o app precisa saber que foi apagada
    transacao.versao = nova_versao(db, usuario)
    transacao.modificado_em = models.agora_utc()
    db.commit()
