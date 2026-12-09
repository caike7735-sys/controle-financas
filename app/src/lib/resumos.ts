import { cores } from '@/components/ui';
import { MESES, paraCentavos } from './formato';
import type { Categoria, Transacao } from './types';

/**
 * Paleta categórica validada (daltonismo/contraste) — ordem fixa, nunca reciclada.
 * Categorias além do 7º slot ficam neutras e entram em "Outras" no gráfico.
 */
export const PALETA_CATEGORIAS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'];

/** Cor estável por categoria (segue a entidade, não a posição no ranking). */
export function mapaCoresCategorias(categorias: Categoria[]): Record<string, string> {
  const ordenadas = [...categorias].sort((a, b) => a.id.localeCompare(b.id));
  return Object.fromEntries(
    ordenadas.map((c, i) => [c.id, PALETA_CATEGORIAS[i] ?? cores.neutroGrafico]),
  );
}

export const prefixoMes = (ano: number, mes: number) => `${ano}-${String(mes + 1).padStart(2, '0')}`;

export function totaisDoMes(transacoes: Transacao[], prefixo: string) {
  let receitas = 0;
  let despesas = 0;
  for (const t of transacoes) {
    if (!t.data.startsWith(prefixo)) continue;
    if (t.tipo === 'receita') receitas += paraCentavos(t.valor);
    else despesas += paraCentavos(t.valor);
  }
  return { receitas, despesas, saldo: receitas - despesas };
}

export interface FatiaCategoria {
  id: string;
  nome: string;
  cor: string;
  centavos: number;
}

/** Despesas do mês por categoria; sem cor própria ou sem categoria → "Outras". */
export function despesasPorCategoria(
  transacoes: Transacao[],
  prefixo: string,
  categorias: Categoria[],
  coresCat: Record<string, string>,
): FatiaCategoria[] {
  const nomes = Object.fromEntries(categorias.map((c) => [c.id, c.nome]));
  const somas: Record<string, number> = {};
  let outras = 0;
  for (const t of transacoes) {
    if (t.tipo !== 'despesa' || !t.data.startsWith(prefixo)) continue;
    const id = t.categoria_id;
    const cor = id ? coresCat[id] : undefined;
    if (id && nomes[id] && cor && cor !== cores.neutroGrafico) somas[id] = (somas[id] ?? 0) + paraCentavos(t.valor);
    else outras += paraCentavos(t.valor);
  }
  const fatias = Object.entries(somas)
    .map(([id, centavos]) => ({ id, nome: nomes[id], cor: coresCat[id], centavos }))
    .sort((a, b) => b.centavos - a.centavos);
  if (outras > 0) fatias.push({ id: 'outras', nome: 'Outras / sem categoria', cor: cores.neutroGrafico, centavos: outras });
  return fatias;
}

export interface PontoMes {
  rotulo: string;
  rotuloLongo: string;
  receitas: number;
  despesas: number;
}

/** Receitas e despesas dos últimos `n` meses terminando em (ano, mes). */
export function serieMensal(transacoes: Transacao[], ano: number, mes: number, n = 6): PontoMes[] {
  const pontos: PontoMes[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(ano, mes - i, 1);
    const { receitas, despesas } = totaisDoMes(transacoes, prefixoMes(d.getFullYear(), d.getMonth()));
    pontos.push({
      rotulo: MESES[d.getMonth()].slice(0, 3),
      rotuloLongo: `${MESES[d.getMonth()]} ${d.getFullYear()}`,
      receitas,
      despesas,
    });
  }
  return pontos;
}
