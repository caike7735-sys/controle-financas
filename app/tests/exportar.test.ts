/** A planilha exportada: colunas, valores, situação e textos que poderiam estragar o arquivo. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { idLancamento } from '../src/lib/assinaturas';
import { montarCsv } from '../src/lib/exportar';
import type { Assinatura, Categoria, Transacao } from '../src/lib/types';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const base = { excluido: false, modificado_em: '2027-01-01T00:00:00.000Z' };
const categorias: Categoria[] = [{ ...base, id: uuid(1), nome: 'Alimentação; casa' }];
const salario: Assinatura = {
  ...base,
  id: uuid(2),
  descricao: 'Salário',
  valor: '3000.00',
  tipo: 'receita',
  categoria_id: null,
  dia: 5,
  proximo: '2027-02-05',
  ativa: true,
};
const t = (n: number, mais: Partial<Transacao>): Transacao => ({
  ...base,
  id: uuid(n),
  descricao: 'Mercado',
  valor: '1234.50',
  tipo: 'despesa',
  data: '2027-01-10',
  categoria_id: null,
  paga: true,
  ...mais,
});
const linhas = (transacoes: Transacao[], mes: string | null = null) =>
  montarCsv({ transacoes, categorias, assinaturas: [salario] }, '2027-01', mes)
    ?.slice(1)
    .trimEnd()
    .split('\r\n');

test('valores com vírgula, despesa negativa, acentos e situação', () => {
  const doMes = { descricao: 'Salário', valor: '3000.00', tipo: 'receita', data: '2027-01-05' } as const;
  const lista = [
    t(10, { categoria_id: uuid(1) }),
    t(11, { paga: false, data: '2027-01-11' }),
    t(12, { ...doMes, id: idLancamento(salario, '2027-01'), paga: false }),
    t(13, { ...doMes, descricao: 'Bico', valor: '0.10', paga: false, data: '2027-01-06' }),
  ];
  assert.ok(montarCsv({ transacoes: lista, categorias, assinaturas: [] }, '2027-01', null)!.startsWith('\uFEFFData;'));
  assert.deepEqual(linhas(lista), [
    'Data;Descrição;Tipo;Categoria;Valor;Situação',
    '05/01/2027;Salário;Receita;Sem categoria;3000,00;Não recebida',
    '06/01/2027;Bico;Receita;Sem categoria;0,10;Recebida',
    '10/01/2027;Mercado;Despesa;"Alimentação; casa";-1234,50;Paga',
    '11/01/2027;Mercado;Despesa;Sem categoria;-1234,50;Não paga',
  ]);
});

test('texto digitado não vira fórmula nem quebra as colunas', () => {
  const descricoes = ['=1+1', '+55 11', '-10', '@soma', ' =A1', 'Pizza "grande"', 'a;b', 'duas\nlinhas'];
  const csv = montarCsv(
    { transacoes: descricoes.map((descricao, i) => t(20 + i, { descricao })), categorias, assinaturas: [] },
    '2027-01',
    null,
  )!;
  for (const esperado of [";'=1+1;", ";'+55 11;", ";'-10;", ";'@soma;", ";' =A1;", ';"Pizza ""grande""";', ';"a;b";'])
    assert.ok(csv.includes(esperado), esperado);
  assert.ok(csv.includes(';"duas\nlinhas";'));
});

test('só o mês pedido; sem lançamentos não gera arquivo', () => {
  const lista = [t(30, {}), t(31, { data: '2026-12-31' })];
  assert.equal(linhas(lista, '2027-01')!.length, 2);
  assert.equal(linhas(lista)!.length, 3);
  assert.equal(linhas(lista, '2027-02'), undefined);
});
