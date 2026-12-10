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

/** Meses entre dois "AAAA-MM" (b − a). */
function difMeses(a: string, b: string): number {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
}

/** Soma `n` meses a um "AAAA-MM". */
export function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}`;
}

/** Número da parcela que cai na data (1 = primeira); null se não for parcelado. */
export function numeroParcela(a: Assinatura, iso: string): number | null {
  if (!a.parcelas || !a.parcela_inicio) return null;
  return difMeses(a.parcela_inicio, iso.slice(0, 7)) + 1;
}

/** Parcelado com todas as parcelas já lançadas. */
export function quitada(a: Assinatura): boolean {
  const n = numeroParcela(a, a.proximo);
  return n !== null && n > a.parcelas!;
}

/** Parcelado cuja última parcela foi antes do mês `mes` ("AAAA-MM"): já não conta mais. */
export function encerrada(a: Assinatura, mes: string): boolean {
  if (!a.parcelas || !a.parcela_inicio) return false;
  return somarMeses(a.parcela_inicio, a.parcelas - 1) < mes;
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
    const n = numeroParcela(a, proximo);
    if (n !== null && n > a.parcelas!) break; // última parcela já lançada
    transacoes.push({
      id: uuid.v5(proximo.slice(0, 7), a.id),
      descricao: n !== null ? `${a.descricao} (${Math.max(n, 1)}/${a.parcelas})` : a.descricao,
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
