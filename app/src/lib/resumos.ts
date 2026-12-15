import { cores } from '@/components/ui';
import { encerrada } from './assinaturas';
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
  return Object.fromEntries(
    ordenadas.map((c, i) => [c.id, PALETA_CATEGORIAS[i] ?? cores.neutroGrafico]),
  );
}

export const prefixoMes = (ano: number, mes: number) => `${ano}-${String(mes + 1).padStart(2, '0')}`;

/**
 * Totais do mês + saldo que sobrou dos meses anteriores (`anterior`).
 * Receitas e despesas são só do mês; o saldo final (`saldo`) passa para o mês seguinte.
 */
export function totaisDoMes(transacoes: Transacao[], prefixo: string) {
  let receitas = 0;
  let despesas = 0;
  let anterior = 0;
  for (const t of transacoes) {
    const sinal = t.tipo === 'receita' ? 1 : -1;
    const mes = t.data.slice(0, 7);
    if (mes < prefixo) anterior += sinal * paraCentavos(t.valor);
    else if (mes === prefixo) {
      if (sinal > 0) receitas += paraCentavos(t.valor);
      else despesas += paraCentavos(t.valor);
    }
  }
  return { receitas, despesas, anterior, saldoMes: receitas - despesas, saldo: anterior + receitas - despesas };
}

export interface FatiaCategoria {
  id: string;
  nome: string;
  cor: string;
  centavos: number;
}

/** Fixo valendo no mês "AAAA-MM": ativo e (se parcelado) ainda não encerrado. */
export const fixoValendo = (a: Assinatura, mes: string) => a.ativa && !a.excluido && !encerrada(a, mes);

/** Resumo dos gastos fixos do mês: totais, pagas e uma fatia por conta (maiores primeiro). */
export function resumoFixos(assinaturas: Assinatura[], mes: string) {
  const valendo = assinaturas.filter((a) => fixoValendo(a, mes));
  const contas = valendo.filter((a) => a.tipo === 'despesa');
  const soma = (lista: Assinatura[]) => lista.reduce((n, a) => n + paraCentavos(a.valor), 0);
  // Uma fatia por conta, sempre com o próprio nome (sem agrupar em "Outras"), maiores primeiro.
  const fatias: FatiaCategoria[] = contas
    .map((a) => ({ id: a.id, nome: a.descricao, centavos: paraCentavos(a.valor) }))
    .sort((a, b) => b.centavos - a.centavos || a.nome.localeCompare(b.nome))
    .map((f, i) => ({ ...f, cor: PALETA_FIXOS[i] ?? cores.neutroGrafico }));
  return {
    despesas: soma(contas),
    receitas: soma(valendo.filter((a) => a.tipo === 'receita')),
    pagas: contas.filter((a) => a.pago_mes === mes).length,
    entradas: valendo.filter((a) => a.tipo === 'receita').length,
    recebidas: valendo.filter((a) => a.tipo === 'receita' && a.pago_mes === mes).length,
    contas: contas.length,
    fatias: fatias.filter((f) => f.centavos > 0),
  };
}
