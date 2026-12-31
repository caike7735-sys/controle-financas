/** Gastos/receitas fixos: cálculo das datas e dos lançamentos automáticos. */
import { uuid } from 'expo';

import { MESES } from './formato';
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

const ids = new Map<string, string>(); // calcular o UUID é lento e os mesmos são pedidos a cada tela

/** Id do lançamento de um fixo no mês "AAAA-MM": sempre o mesmo, em qualquer aparelho (UUID v5). */
export function idLancamento(a: Assinatura, mes: string): string {
  const chave = a.id + mes;
  let id = ids.get(chave);
  if (!id) ids.set(chave, (id = uuid.v5(mes, a.id)));
  return id;
}

/** Descrição + complemento sem passar do limite da API (200) nem partir um emoji ao meio. */
export const comSufixo = (texto: string, sufixo: string) =>
  texto.slice(0, 200 - sufixo.length).replace(/[\uD800-\uDBFF]$/, '') + sufixo;

/** Monta a transação do extrato para o fixo, na data informada. */
function montarLancamento(a: Assinatura, data: string, agora: string): Transacao {
  const n = numeroParcela(a, data);
  return {
    id: idLancamento(a, data.slice(0, 7)),
    descricao: n !== null ? comSufixo(a.descricao, ` (${Math.max(n, 1)}/${a.parcelas})`) : a.descricao,
    valor: a.valor,
    tipo: a.tipo,
    data,
    categoria_id: a.categoria_id,
    excluido: false,
    modificado_em: agora,
  };
}

/** Caixinha marcada no mês: despesa paga (sai das despesas e desconta do saldo) ou receita recebida (entra nos dois). */
export const contaPagaNoMes = (a: Assinatura, mes: string) => a.pago_mes === mes;

/** O lançamento do mês já foi feito (a conta venceu)? */
export const jaLancada = (a: Assinatura, mes: string) => a.proximo.slice(0, 7) > mes;

/** Lançamento do fixo no mês "AAAA-MM"; null se não há parcela nesse mês. */
export function lancamentoDoMes(a: Assinatura, mes: string, agora: string): Transacao | null {
  const [ano, m] = mes.split('-').map(Number);
  const data = dataNoMes(ano, m - 1, a.dia);
  const n = numeroParcela(a, data);
  if (n !== null && (n < 1 || n > a.parcelas!)) return null;
  return montarLancamento(a, data, agora);
}

/**
 * O fixo conta no mês atual? Sim se vence nele, já foi lançado nele ou está com a caixinha marcada.
 * Não conta o que só começa no mês seguinte (ex.: cadastrado depois do dia dele).
 */
export function contaNoMes(a: Assinatura, mesAtual: string, obter: (id: string) => Transacao | undefined): boolean {
  if (contaPagaNoMes(a, mesAtual) || !jaLancada(a, mesAtual)) return true;
  const t = obter(idLancamento(a, mesAtual));
  return !!t && !t.excluido;
}

const MAX_MESES = 24; // segurança: no máximo 2 anos lançados por vez

/**
 * Primeiro mês em que conta não paga passa para o mês seguinte. Antes dele a caixinha "paga" não mexia
 * no extrato, então não dá para saber o que ficou sem pagar: esses lançamentos ficam como estão.
 */
export const INICIO_ATRASOS = '2026-12';

/** "2026-12" → "dez/2026" */
export function mesCurto(mes: string): string {
  const [ano, m] = mes.split('-').map(Number);
  return `${MESES[m - 1].slice(0, 3).toLowerCase()}/${ano}`;
}

/**
 * Ids dos lançamentos das contas fixas até o mês atual. Os que não têm `paga` são contas em aberto:
 * só mexem no saldo quando a caixinha é marcada (a despesa já aparece nas despesas; a receita, não).
 */
export function idsContasFixas(assinaturas: Assinatura[], mesAtual: string): Set<string> {
  const fixas = new Set<string>();
  for (const a of assinaturas) {
    if (a.excluido) continue;
    for (let mes = INICIO_ATRASOS; mes <= mesAtual; mes = somarMeses(mes, 1)) fixas.add(idLancamento(a, mes));
  }
  return fixas;
}

/** Lançamento de um mês anterior que não foi pago no próprio mês (`transacao.paga` = foi pago depois). */
export interface ContaAtrasada {
  /** Mês original da conta ("AAAA-MM"). */
  mes: string;
  transacao: Transacao;
}

/**
 * Contas de meses anteriores deste fixo sem pagar, mais as que foram pagas com atraso neste mês (mais antigas
 * primeiro). `obter` busca o lançamento pelo id.
 */
export function contasAtrasadas(
  a: Assinatura,
  mesAtual: string,
  obter: (id: string) => Transacao | undefined,
): ContaAtrasada[] {
  if (a.excluido) return [];
  const lista: ContaAtrasada[] = [];
  for (let mes = INICIO_ATRASOS; mes < mesAtual; mes = somarMeses(mes, 1)) {
    const transacao = obter(idLancamento(a, mes));
    if (!transacao || transacao.excluido) continue;
    if (!transacao.paga || transacao.data.slice(0, 7) === mesAtual) lista.push({ mes, transacao });
  }
  return lista;
}

/**
 * Passa a conta atrasada para o mês atual, somando com a conta deste mês. Muda só a data e a descrição (o id é o
 * mesmo), então o saldo não desconta duas vezes. null se ela já está no mês atual.
 * `modificado_em` avança só 1 ms: se outro aparelho marcou como paga, o pagamento é sempre mais recente e vence.
 */
export function passarParaOMes({ mes, transacao: t }: ContaAtrasada, mesAtual: string): Transacao | null {
  if (t.data.slice(0, 7) >= mesAtual) return null;
  const aviso = ` · atrasada de ${mesCurto(mes)}`;
  return {
    ...t,
    descricao: t.descricao.endsWith(aviso) ? t.descricao : comSufixo(t.descricao, aviso),
    data: `${mesAtual}-01`,
    modificado_em: new Date(new Date(t.modificado_em).getTime() + 1).toISOString(),
  };
}

const AVISO_ATRASO = / · atrasada de ([a-zç]{3})\/(\d{4})$/;

/** Separa o aviso posto por `passarParaOMes`: "Luz · atrasada de dez/2026" → nome "Luz", mês "2026-12". */
export function separarAtraso(descricao: string): { nome: string; mes: string | null } {
  const achado = descricao.match(AVISO_ATRASO);
  const m = achado ? MESES.findIndex((nome) => nome.slice(0, 3).toLowerCase() === achado[1]) : -1;
  if (!achado || m < 0) return { nome: descricao, mes: null };
  return { nome: descricao.slice(0, achado.index), mes: `${achado[2]}-${doisDigitos(m + 1)}` };
}

/** Rótulo da conta em aberto que veio de outro mês. */
export const rotuloAtraso = (mes: string, mesAtual: string) =>
  mes === somarMeses(mesAtual, -1) ? 'ATRASADA DO MÊS ANTERIOR' : `ATRASADA DE ${mesCurto(mes).toUpperCase()}`;

/** Despesas extras de meses anteriores ainda sem pagar: passam para o mês atual, como as contas fixas. */
export function avulsasAtrasadas(
  transacoes: Transacao[],
  assinaturas: Assinatura[],
  mesAtual: string,
): ContaAtrasada[] {
  const abertas = transacoes.filter((t) => {
    const mes = t.data.slice(0, 7);
    return t.tipo === 'despesa' && !t.paga && !t.excluido && mes >= INICIO_ATRASOS && mes < mesAtual;
  });
  if (!abertas.length) return [];
  const idsFixas = idsContasFixas(assinaturas, mesAtual);
  return abertas
    .filter((t) => !idsFixas.has(t.id))
    .map((t) => ({ mes: separarAtraso(t.descricao).mes ?? t.data.slice(0, 7), transacao: t }));
}

/**
 * Lança as ocorrências vencidas (proximo <= hoje) de uma assinatura ativa.
 * O id de cada transação é fixo por assinatura+mês (UUID v5): dois aparelhos
 * lançando o mesmo mês geram o mesmo registro, sem duplicar.
 * Conta paga antes de vencer já tem o lançamento (feito ao marcar a caixinha): só avança para o próximo.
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
    if (!contaPagaNoMes(a, proximo.slice(0, 7))) transacoes.push(montarLancamento(a, proximo, agora));
    proximo = mesSeguinte(proximo, a.dia);
  }
  return { transacoes, proximo };
}
