import { cores } from '@/components/ui';
import { contaNoMes, contasAtrasadas, encerrada, INICIO_ATRASOS } from './assinaturas';
import { paraCentavos } from './formato';
import type { Assinatura, Categoria, Tipo, Transacao } from './types';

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
 * Despesa (fixa ou extra) sem a caixinha "paga": ainda não desconta do saldo.
 * Antes de `INICIO_ATRASOS` a caixinha não valia para o saldo: essas contam como já pagas.
 */
export const despesaEmAberto = (t: Transacao) =>
  t.tipo === 'despesa' && !t.paga && t.data.slice(0, 7) >= INICIO_ATRASOS;

/**
 * Totais do mês + saldo dos meses anteriores (`anterior`, positivo ou negativo).
 * Saldo = anterior + receitas − despesas pagas:
 * - `despesas` são só as extras (lançadas fora dos fixos); conta fixa em aberto fica só em Contas e receitas fixas;
 * - despesa em aberto não desconta; paga (`pagas`): sai das despesas e desconta;
 * - receita fixa (`idsFixas`, ver `idsContasFixas`) em aberto: não conta; recebida: entra nas receitas e no saldo;
 * - receita extra: entra na hora.
 * O saldo só passa para o mês seguinte depois da virada: mês futuro (> `mesAtual`) não mostra `anterior`.
 */
export function totaisDoMes(transacoes: Transacao[], prefixo: string, idsFixas: Set<string>, mesAtual: string) {
  let receitas = 0;
  let recebidas = 0; // receitas fixas marcadas (já incluídas em `receitas`)
  let despesas = 0;
  let avulsasAbertas = 0; // já incluídas em `despesas`
  let pagas = 0;
  let pagasAvulsas = 0; // já incluídas em `pagas`
  let anterior = 0;
  for (const t of transacoes) {
    const mes = t.data.slice(0, 7);
    if (mes > prefixo) continue;
    const valor = paraCentavos(t.valor);
    const fixa = idsFixas.has(t.id);
    const receita = t.tipo === 'receita';
    const aberta = receita ? fixa && !t.paga : despesaEmAberto(t);
    if (mes < prefixo) {
      if (!aberta) anterior += receita ? valor : -valor;
    } else if (receita) {
      if (aberta) continue;
      receitas += valor;
      if (t.paga) recebidas += valor;
    } else if (t.paga) {
      pagas += valor;
      if (!fixa) pagasAvulsas += valor;
    } else if (!fixa) {
      despesas += valor;
      if (aberta) avulsasAbertas += valor;
    }
  }
  if (prefixo > mesAtual) anterior = 0;
  const saldoMes = receitas - (despesas - avulsasAbertas) - pagas;
  return {
    receitas,
    recebidas,
    despesas,
    avulsasAbertas,
    pagasAvulsas,
    anterior,
    saldoMes,
    saldo: anterior + saldoMes,
  };
}

/** Aparece no extrato? Só a receita fixa ainda não recebida fica de fora (está em Contas e receitas fixas). */
export const noExtrato = (t: Transacao, idsFixas: Set<string>) =>
  t.tipo === 'despesa' || !!t.paga || !idsFixas.has(t.id);

/** Situação dos fixos de um tipo no mês: quanto falta (centavos) e quantos já foram pagos/recebidos. */
export interface SituacaoFixos {
  falta: number;
  feitas: number;
  quantas: number;
}

/**
 * Fixos do mês: quanto falta receber e pagar, e quantos já foram marcados. No mês atual inclui os que vieram de
 * meses anteriores.
 */
export function fixosDoMes(
  assinaturas: Assinatura[],
  mes: string,
  mesAtual: string,
  obter: (id: string) => Transacao | undefined,
): { receber: SituacaoFixos; pagar: SituacaoFixos } {
  const receber: SituacaoFixos = { falta: 0, feitas: 0, quantas: 0 };
  const pagar: SituacaoFixos = { falta: 0, feitas: 0, quantas: 0 };
  for (const a of assinaturas) {
    const lado = a.tipo === 'receita' ? receber : pagar;
    const contar = (feita: boolean, valor: string) => {
      lado.quantas++;
      if (feita) lado.feitas++;
      else lado.falta += paraCentavos(valor);
    };
    if (fixoValendo(a, mes) && contaNoMes(a, mes, obter)) contar(a.pago_mes === mes, a.valor);
    if (mes !== mesAtual) continue;
    for (const { transacao } of contasAtrasadas(a, mes, obter)) contar(!!transacao.paga, transacao.valor);
  }
  return { receber, pagar };
}

/** Uma conta fixa dentro de uma fatia do gráfico. */
interface ItemFatia {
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
 * Fatias do gráfico: o que se paga ou se recebe todo mês (inclui os fixos que só começam no mês seguinte), maiores primeiro.
 * Contas com categoria são agrupadas numa fatia com o nome da categoria (as descrições ficam em `itens`);
 * contas sem categoria continuam com uma fatia própria, com a descrição como nome.
 */
export function fatiasFixos(
  assinaturas: Assinatura[],
  mes: string,
  categorias: Categoria[],
  tipo: Tipo,
): FatiaCategoria[] {
  const contas = assinaturas.filter((a) => a.tipo === tipo && fixoValendo(a, mes));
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
  return [...grupos.values()]
    .filter((g) => g.centavos > 0)
    .map((g) => ({ ...g, itens: g.itens.sort((x, y) => y.centavos - x.centavos || x.nome.localeCompare(y.nome)) }))
    .sort((a, b) => b.centavos - a.centavos || a.nome.localeCompare(b.nome))
    .map((f, i) => ({ ...f, cor: PALETA_FIXOS[i] ?? cores.neutroGrafico }));
}
