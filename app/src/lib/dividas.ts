import { paraCentavos } from './formato';
import type { Divida, TipoDivida } from './types';

/** + = a pessoa passa a me dever mais; − = passa a dever menos (ou eu passo a dever). */
export const SINAL: Record<TipoDivida, 1 | -1> = { emprestei: 1, paguei: 1, recebi: -1, peguei: -1 };

export const TIPOS_DIVIDA: { tipo: TipoDivida; rotulo: string; dica: string }[] = [
  { tipo: 'emprestei', rotulo: 'Emprestei', dica: 'A pessoa passa a te dever' },
  { tipo: 'recebi', rotulo: 'Recebi', dica: 'A pessoa te pagou (tudo ou parte)' },
  { tipo: 'peguei', rotulo: 'Peguei emprestado', dica: 'Você passa a dever à pessoa' },
  { tipo: 'paguei', rotulo: 'Paguei', dica: 'Você pagou a pessoa (tudo ou parte)' },
];

export const rotuloTipoDivida = (t: TipoDivida) => TIPOS_DIVIDA.find((x) => x.tipo === t)?.rotulo ?? t;

export const chavePessoa = (nome: string) => nome.trim().toLocaleLowerCase('pt-BR');

export interface Pessoa {
  chave: string;
  nome: string;
  saldo: number; // centavos; > 0 = a pessoa me deve, < 0 = eu devo
  movimentos: Divida[];
}

/** Agrupa os movimentos por pessoa: em aberto primeiro (maior valor), depois as liquidadas. */
export function agruparPessoas(dividas: Divida[]): Pessoa[] {
  const mapa = new Map<string, Pessoa>();
  const ordenadas = [...dividas].sort(
    (a, b) => b.data.localeCompare(a.data) || b.modificado_em.localeCompare(a.modificado_em),
  );
  for (const d of ordenadas) {
    const chave = chavePessoa(d.pessoa);
    const p = mapa.get(chave) ?? { chave, nome: d.pessoa.trim(), saldo: 0, movimentos: [] };
    p.saldo += SINAL[d.tipo] * paraCentavos(d.valor);
    p.movimentos.push(d);
    mapa.set(chave, p);
  }
  return [...mapa.values()].sort((a, b) => {
    if (!a.saldo !== !b.saldo) return a.saldo ? -1 : 1;
    if (a.saldo && b.saldo) return Math.abs(b.saldo) - Math.abs(a.saldo);
    return b.movimentos[0].data.localeCompare(a.movimentos[0].data);
  });
}
