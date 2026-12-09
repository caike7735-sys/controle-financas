from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..security import desvincular_categoria, get_usuario_atual, nova_versao

router = APIRouter(prefix="/categorias", tags=["Categorias"])
Categoria = models.Categoria


def _get_or_404(db: Session, usuario: models.Usuario, categoria_id: UUID) -> Categoria:
    categoria = db.get(Categoria, categoria_id)
    if not categoria or categoria.usuario_id != usuario.id or categoria.excluido:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Categoria não encontrada")
    return categoria


def _checar_nome_unico(db: Session, usuario: models.Usuario, nome: str, ignorar_id: UUID | None = None):
    existente = db.scalar(
        select(Categoria).where(
            Categoria.usuario_id == usuario.id, Categoria.nome == nome, Categoria.excluido.is_(False)
        )
    )
    if existente and existente.id != ignorar_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma categoria com esse nome")


@router.post("", response_model=schemas.CategoriaOut, status_code=status.HTTP_201_CREATED)
def criar(
    dados: schemas.CategoriaCreate,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    _checar_nome_unico(db, usuario, dados.nome)
    if dados.id and db.get(Categoria, dados.id):
        raise HTTPException(status.HTTP_409_CONFLICT, "ID já utilizado")
    categoria = Categoria(
        nome=dados.nome, usuario_id=usuario.id, versao=nova_versao(db, usuario), modificado_em=models.agora_utc()
    )
    if dados.id:
        categoria.id = dados.id
    db.add(categoria)
    db.commit()
    db.refresh(categoria)
    return categoria


@router.get("", response_model=list[schemas.CategoriaOut])
def listar(usuario: models.Usuario = Depends(get_usuario_atual), db: Session = Depends(get_db)):
    return db.scalars(
        select(Categoria)
        .where(Categoria.usuario_id == usuario.id, Categoria.excluido.is_(False))
        .order_by(Categoria.nome)
    ).all()


@router.get("/{categoria_id}", response_model=schemas.CategoriaOut)
def obter(
    categoria_id: UUID,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    return _get_or_404(db, usuario, categoria_id)


@router.put("/{categoria_id}", response_model=schemas.CategoriaOut)
def atualizar(
    categoria_id: UUID,
    dados: schemas.CategoriaUpdate,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    categoria = _get_or_404(db, usuario, categoria_id)
    _checar_nome_unico(db, usuario, dados.nome, ignorar_id=categoria_id)
    categoria.nome = dados.nome
    categoria.versao = nova_versao(db, usuario)
    categoria.modificado_em = models.agora_utc()
    db.commit()
    db.refresh(categoria)
    return categoria


@router.delete("/{categoria_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover(
    categoria_id: UUID,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    categoria = _get_or_404(db, usuario, categoria_id)
    versao = nova_versao(db, usuario)
    categoria.excluido = True  # exclusão lógica: o app precisa saber que foi apagada
    categoria.versao = versao
    categoria.modificado_em = models.agora_utc()
    desvincular_categoria(db, usuario.id, categoria_id, versao)
    db.commit()
