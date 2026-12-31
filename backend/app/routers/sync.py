"""Sincronização offline-first.

Fluxo do app:
1. Salva tudo localmente (com UUID gerado no aparelho e `modificado_em`).
2. Quando houver internet, chama POST /sync enviando as alterações locais pendentes
   e `desde` = última `versao` recebida.
3. Aplica localmente o que voltar (upsert por id; `excluido=true` = apagar) e guarda a nova `versao`.

Conflitos: vence o registro com `modificado_em` mais recente. A resposta traz a hora do servidor (`agora`)
para o app corrigir o relógio do aparelho; hora no futuro (relógio adiantado) vale como agora.
"""
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..security import desvincular_categoria, excluir_movimentos_do_cofre, get_usuario_atual, nova_versao

router = APIRouter(prefix="/sync", tags=["Sincronização"])


def _aplicar(db, modelo, item, usuario_id: UUID, versao: int, ignorados: list, campos: dict):
    """Insere/atualiza o registro e devolve-o (None se o ID pertence a outro usuário)."""
    agora = models.agora_utc()
    modificado_em = min(item.modificado_em.replace(tzinfo=None), agora)
    registro = db.get(modelo, item.id)
    if registro is None:
        registro = modelo(
            id=item.id, usuario_id=usuario_id, versao=versao,
            modificado_em=modificado_em, excluido=item.excluido, **campos,
        )
        db.add(registro)
        db.flush()
        return registro
    if registro.usuario_id != usuario_id:  # ID de outro usuário: nunca altera
        ignorados.append(item.id)
        return None
    registro.versao = versao  # garante que o app receba a versão final (mesmo se o servidor vencer)
    # <= agora: registro antigo gravado com hora no futuro não pode bloquear novas alterações
    if modificado_em < registro.modificado_em <= agora:
        return registro  # servidor tem alteração mais recente
    for campo, valor in campos.items():
        setattr(registro, campo, valor)
    registro.excluido = item.excluido
    registro.modificado_em = modificado_em
    return registro


def _categoria_valida(db: Session, usuario_id: UUID, categoria_id: UUID | None) -> UUID | None:
    if categoria_id is None:
        return None
    c = db.get(models.Categoria, categoria_id)
    return categoria_id if c and c.usuario_id == usuario_id and not c.excluido else None


@router.post("", response_model=schemas.SyncOut)
def sincronizar(
    dados: schemas.SyncIn,
    usuario: models.Usuario = Depends(get_usuario_atual),
    db: Session = Depends(get_db),
):
    ignorados: list[UUID] = []
    if dados.categorias or dados.transacoes or dados.dividas or dados.assinaturas or dados.cofres or dados.movimentos_cofre:
        versao = nova_versao(db, usuario)
        for item in dados.categorias:
            campos = {"nome": item.nome}
            if "icone" in item.model_fields_set:  # APK antigo não envia: mantém o avatar salvo
                campos["icone"] = item.icone
            registro = _aplicar(db, models.Categoria, item, usuario.id, versao, ignorados, campos)
            if registro is not None and registro.excluido:
                desvincular_categoria(db, usuario.id, item.id, versao)
        for item in dados.transacoes:
            campos = {
                "descricao": item.descricao,
                "valor": item.valor,
                "tipo": item.tipo.value,
                "data": item.data,
                "categoria_id": _categoria_valida(db, usuario.id, item.categoria_id),
            }
            if "paga" in item.model_fields_set:  # APK antigo não envia: mantém o salvo
                campos["paga"] = item.paga
            _aplicar(db, models.Transacao, item, usuario.id, versao, ignorados, campos)
        for item in dados.dividas:
            campos = {
                "pessoa": item.pessoa.strip(),
                "descricao": item.descricao.strip(),
                "valor": item.valor,
                "tipo": item.tipo.value,
                "data": item.data,
            }
            _aplicar(db, models.Divida, item, usuario.id, versao, ignorados, campos)
        for item in dados.assinaturas:
            campos = {
                "descricao": item.descricao,
                "valor": item.valor,
                "tipo": item.tipo.value,
                "categoria_id": _categoria_valida(db, usuario.id, item.categoria_id),
                "dia": item.dia,
                "proximo": item.proximo,
                "ativa": item.ativa,
            }
            for campo in ("pago_mes", "parcelas", "parcela_inicio", "icone"):  # APK antigo não envia: mantém o salvo
                if campo in item.model_fields_set:
                    campos[campo] = getattr(item, campo)
            _aplicar(db, models.Assinatura, item, usuario.id, versao, ignorados, campos)
        for item in dados.cofres:
            campos = {"nome": item.nome, "meta": item.meta}
            registro = _aplicar(db, models.Cofre, item, usuario.id, versao, ignorados, campos)
            if registro is not None and registro.excluido:
                excluir_movimentos_do_cofre(db, usuario.id, item.id, versao)
        for item in dados.movimentos_cofre:
            cofre = db.get(models.Cofre, item.cofre_id)
            if cofre is None or cofre.usuario_id != usuario.id:  # cofre inexistente ou de outro usuário
                ignorados.append(item.id)
                continue
            campos = {"cofre_id": item.cofre_id, "valor": item.valor, "tipo": item.tipo.value, "data": item.data}
            registro = _aplicar(db, models.MovimentoCofre, item, usuario.id, versao, ignorados, campos)
            if registro is not None and cofre.excluido:
                registro.excluido = True
        db.commit()

    versao_atual = db.scalar(select(models.Usuario.versao_sync).where(models.Usuario.id == usuario.id))
    reset = dados.desde > versao_atual  # servidor "voltou no tempo": app deve recarregar tudo
    desde = 0 if reset else dados.desde

    def _mudancas(modelo):
        if desde == versao_atual:  # nada novo (o caso mais comum): nem consulta as tabelas
            return []
        return db.scalars(
            select(modelo).where(
                modelo.usuario_id == usuario.id, modelo.versao > desde, modelo.versao <= versao_atual
            )
        ).all()

    return schemas.SyncOut(
        versao=versao_atual,
        reset=reset,
        categorias=_mudancas(models.Categoria),
        transacoes=_mudancas(models.Transacao),
        dividas=_mudancas(models.Divida),
        assinaturas=_mudancas(models.Assinatura),
        cofres=_mudancas(models.Cofre),
        movimentos_cofre=_mudancas(models.MovimentoCofre),
        ignorados=ignorados,
        agora=models.agora_utc(),
    )
