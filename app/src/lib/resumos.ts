import { cores } from '@/components/ui';
import { contaNoMes, contasAtrasadas, encerrada } from './assinaturas';
import { paraCentavos } from './formato';
import type { Assinatura, Categoria, Transacao } from './types';

/**
 * Paleta categórica validada (daltonismo/contraste) — ordem fixa, nunca reciclada.
 * Categorias além do 7º slot ficam com a cor neutra.
 */
const PALETA_CATEGORIAS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'];

/** Cores do gráfico de gastos fixos: a paleta base + extras distinguíveis no fundo escuro. */
const PALETA_FIXOS = [...PALETA_CATEGORIAS, '#4dd0e1', '#c0ca33', '#bc8a5f', '#e5484d', '#b39ddb', '#80cbc4'];

/** Cor estável por categoria (segue a entidade, não a posição no ranking). */
export function mapaCoresCategorias(categorias: Categoria[]): Record<string, string> {
  const ordenadas = [...categorias].sort((a, b) => a.id.localeCompare(b.id));
  return Object.fromEntries(ordenadas.map((c, i) => [c.id, PALETA_CATEGORIAS[i] ?? cores.neutroGrafico]));
}

export const prefixoMes = (ano: number, mes: number) => `${ano}-${String(mes + 1).padStart(2, '0')}`;

/**
 * Totais do mês + saldo que sobrou dos meses anteriores (`anterior`).
 * Receitas e despesas são só do mês; o saldo final (`saldo`) passa para o mês seguinte.
 * Fixos (`idsFixas`, ver `idsContasFixas`) só mexem no saldo quando a caixinha é marcada:
 * - despesa em aberto (`abertas`): fica nas despesas, sem descontar do saldo; paga (`pagas`): sai das despesas e desconta;
 * - receita em aberto: não conta; recebida: entra nas receitas e no saldo.
 */
export function totaisDoMes(transacoes: Transacao[], prefixo: string, idsFixas: Set<string>) {
  let receitas = 0;
  let despesas = 0;
  let recebidas = 0; // receitas fixas marcadas (já incluídas em `receitas`)
  let pagas = 0;
  let abertas = 0;
  let anterior = 0;
  for (const t of transacoes) {
    const sinal = t.tipo === 'receita' ? 1 : -1;
    const mes = t.data.slice(0, 7);
    const aberta = !t.paga && idsFixas.has(t.id);
    if (aberta && sinal > 0) continue;
    if (mes === prefixo && aberta) abertas += paraCentavos(t.valor);
    if (mes < prefixo) anterior += aberta ? 0 : sinal * paraCentavos(t.valor);
    else if (mes === prefixo) {
      if (sinal > 0) {
        receitas += paraCentavos(t.valor);
        if (t.paga) recebidas += paraCentavos(t.valor);
      } else if (t.paga) pagas += paraCentavos(t.valor);
      else despesas += paraCentavos(t.valor);
    }
  }
  const saldoMes = receitas - (despesas - abertas) - pagas;
  return { receitas, despesas, recebidas, pagas, anterior, saldoMes, saldo: anterior + saldoMes };
}

/** Aparece no extrato? Despesa fixa paga e receita fixa ainda não recebida ficam só em Gastos fixos. */
export const noExtrato = (t: Transacao, idsFixas: Set<string>) =>
  t.tipo === 'despesa' ? !t.paga : !!t.paga || !idsFixas.has(t.id);

/** Quanto o saldo ainda vai mudar com os fixos em aberto (a receber − a pagar), contando os meses anteriores. */
export function fixosEmAberto(
  assinaturas: Assinatura[],
  mes: string,
  obter: (id: string) => Transacao | undefined,
): number {
  let total = 0;
  for (const a of assinaturas) {
    const sinal = a.tipo === 'receita' ? 1 : -1;
    if (fixoValendo(a, mes) && a.pago_mes !== mes && contaNoMes(a, mes, obter)) total += sinal * paraCentavos(a.valor);
    for (const { transacao } of contasAtrasadas(a, mes, obter))
      if (!transacao.paga) total += sinal * paraCentavos(transacao.valor);
  }
  return total;
}

/**
 * Saldo do mês atual como aparece na tela: o que sobra das receitas depois do que foi pago. Se ficou negativo só
 * porque uma receita fixa ainda não foi marcada como recebida, mostra zero; se nem ela cobre, mostra o negativo.
 */
function saldoVisivel(
  saldo: number,
  assinaturas: Assinatura[],
  mesAtual: string,
  obter: (id: string) => Transacao | undefined,
): number {
  if (saldo >= 0) return saldo;
  const receitas = assinaturas.filter((a) => a.tipo === 'receita');
  return saldo + fixosEmAberto(receitas, mesAtual, obter) >= 0 ? 0 : saldo;
}

/**
 * `totaisDoMes` como aparece na tela (`saldoReal` guarda o saldo sem ajuste). O negativo escondido por `saldoVisivel`
 * no mês atual também não passa para os meses seguintes: some quando a receita pendente é marcada como recebida.
 */
export function totaisVisiveis(
  transacoes: Transacao[],
  prefixo: string,
  idsFixas: Set<string>,
  assinaturas: Assinatura[],
  mesAtual: string,
  obter: (id: string) => Transacao | undefined,
) {
  const t = totaisDoMes(transacoes, prefixo, idsFixas);
  const saldoReal = t.saldo;
  if (prefixo < mesAtual) return { ...t, saldoReal };
  if (prefixo > mesAtual) {
    const atual = totaisDoMes(transacoes, mesAtual, idsFixas).saldo;
    const falta = saldoVisivel(atual, assinaturas, mesAtual, obter) - atual;
    return { ...t, anterior: t.anterior + falta, saldo: t.saldo + falta, saldoReal };
  }
  // Receitas de meses anteriores ainda não recebidas: se cobrem o negativo que veio de lá, ele não aparece.
  let atrasadas = 0;
  for (const a of assinaturas) {
    if (a.tipo !== 'receita') continue;
    for (const { transacao } of contasAtrasadas(a, mesAtual, obter))
      if (!transacao.paga) atrasadas += paraCentavos(transacao.valor);
  }
  const anterior = t.anterior < 0 && t.anterior + atrasadas >= 0 ? 0 : t.anterior;
  return { ...t, anterior, saldo: saldoVisivel(saldoReal, assinaturas, mesAtual, obter), saldoReal };
}

/** Uma conta fixa dentro de uma fatia do gráfico. */
export interface ItemFatia {
  id: string;
  nome: string;
  centavos: number;
  icone?: string | null;
}

export interface FatiaCategoria {
  id: string;
  nome: string;
  cor: string;
  centavos: number;
  icone?: string | null;
  /** Contas fixas que formam a fatia (maiores primeiro). */
  itens: ItemFatia[];
}

/** A fatia tem algo a mais para mostrar ao tocar (várias contas ou descrição diferente do nome)? */
export function temDetalhes(f: FatiaCategoria): boolean {
  if (f.itens.length > 1) return true;
  const item = f.itens[0];
  return !!item && item.nome.trim().toLowerCase() !== f.nome.trim().toLowerCase();
}

/** Fixo valendo no mês "AAAA-MM": ativo e (se parcelado) ainda não encerrado. */
const fixoValendo = (a: Assinatura, mes: string) => a.ativa && !a.excluido && !encerrada(a, mes);

/**
 * Resumo dos fixos: totais por mês, quantos contam neste mês (`contas`/`entradas`, ver `contaNoMes`), pagas e as fatias do gráfico (maiores primeiro).
 * Contas com categoria são agrupadas numa fatia com o nome da categoria (as descrições ficam em `itens`);
 * contas sem categoria continuam com uma fatia própria, com a descrição como nome.
 */
export function resumoFixos(
  assinaturas: Assinatura[],
  mes: string,
  categorias: Categoria[],
  obter: (id: string) => Transacao | undefined,
) {
  const valendo = assinaturas.filter((a) => fixoValendo(a, mes));
  const contas = valendo.filter((a) => a.tipo === 'despesa');
  const doMes = valendo.filter((a) => contaNoMes(a, mes, obter));
  const soma = (lista: Assinatura[]) => lista.reduce((n, a) => n + paraCentavos(a.valor), 0);
  const porId = new Map(categorias.filter((c) => !c.excluido).map((c) => [c.id, c]));

  const grupos = new Map<string, Omit<FatiaCategoria, 'cor'>>();
  for (const a of contas) {
    const item = { id: a.id, nome: a.descricao, centavos: paraCentavos(a.valor), icone: a.icone ?? null };
    const cat = a.categoria_id ? porId.get(a.categoria_id) : undefined;
    const chave = cat ? cat.id : a.id;
    const g = grupos.get(chave) ?? {
      id: chave,
      nome: cat ? cat.nome : a.descricao,
      icone: cat ? (cat.icone ?? null) : (a.icone ?? null),
      centavos: 0,
      itens: [],
    };
    g.centavos += item.centavos;
    g.itens.push(item);
    grupos.set(chave, g);
  }
  const fatias: FatiaCategoria[] = [...grupos.values()]
    .map((g) => ({ ...g, itens: g.itens.sort((x, y) => y.centavos - x.centavos || x.nome.localeCompare(y.nome)) }))
    .sort((a, b) => b.centavos - a.centavos || a.nome.localeCompare(b.nome))
    .map((f, i) => ({ ...f, cor: PALETA_FIXOS[i] ?? cores.neutroGrafico }));
  return {
    despesas: soma(contas),
    receitas: soma(valendo.filter((a) => a.tipo === 'receita')),
    pagas: contas.filter((a) => a.pago_mes === mes).length,
    entradas: doMes.filter((a) => a.tipo === 'receita').length,
    recebidas: valendo.filter((a) => a.tipo === 'receita' && a.pago_mes === mes).length,
    contas: doMes.filter((a) => a.tipo === 'despesa').length,
    fatias: fatias.filter((f) => f.centavos > 0),
  };
}
