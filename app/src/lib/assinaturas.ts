/** Gastos/receitas fixos: cálculo das datas e dos lançamentos automáticos. */
import { uuid } from 'expo';

import type { Assinatura, Transacao } from './types';

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** Data do `dia` no mês (mês 0-based); se o mês for mais curto, usa o último dia (ex.: 31 → 28/fev). */
export function dataNoMes(ano: number, mes: number, dia: number): string {
  const d = new Date(ano, mes, 1);
  const ultimoDia = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(Math.min(dia, ultimoDia))}`;
}

/** Próxima ocorrência do `dia` a partir de hoje (inclusive). */
export function proximaOcorrencia(dia: number, hoje: string): string {
  const [a, m] = hoje.split('-').map(Number);
  const nesteMes = dataNoMes(a, m - 1, dia);
  return nesteMes >= hoje ? nesteMes : dataNoMes(a, m, dia);
}

function mesSeguinte(iso: string, dia: number): string {
  const [a, m] = iso.split('-').map(Number);
  return dataNoMes(a, m, dia); // m (1-based) como 0-based = mês seguinte
}

const MAX_MESES = 24; // segurança: no máximo 2 anos atrasados por vez

/**
 * Lança as ocorrências vencidas (proximo <= hoje) de uma assinatura ativa.
 * O id de cada transação é fixo por assinatura+mês (UUID v5): dois aparelhos
 * lançando o mesmo mês geram o mesmo registro, sem duplicar.
 */
export function lancamentosVencidos(
  a: Assinatura,
  hoje: string,
  agora: string,
): { transacoes: Transacao[]; proximo: string } {
  const transacoes: Transacao[] = [];
  let proximo = a.proximo;
  if (!a.ativa || a.excluido) return { transacoes, proximo };
  for (let i = 0; proximo <= hoje && i < MAX_MESES; i++) {
    transacoes.push({
      id: uuid.v5(proximo.slice(0, 7), a.id),
      descricao: a.descricao,
      valor: a.valor,
      tipo: a.tipo,
      data: proximo,
      categoria_id: a.categoria_id,
      excluido: false,
      modificado_em: agora,
    });
    proximo = mesSeguinte(proximo, a.dia);
  }
  return { transacoes, proximo };
}
