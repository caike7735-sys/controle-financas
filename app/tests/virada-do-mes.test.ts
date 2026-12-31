/** O que acontece com o saldo e com as contas quando o mês vira. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { idLancamento, idsContasFixas } from '../src/lib/assinaturas';
import { aplicarSync, type Estado, lancarAssinaturas, normalizar, salvarRegistro, vazio } from '../src/lib/estado';
import { agoraIso, ajustarRelogio, calcularDesvio } from '../src/lib/formato';
import { fixosDoMes, totaisDoMes } from '../src/lib/resumos';
import type { Assinatura, Tipo, Transacao } from '../src/lib/types';

const ANTES = '2026-12-01T00:00:00.000Z';
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [ALUGUEL, SALARIO, EXTRA, BICO] = [1, 2, 3, 4].map(uuid);

/** Um celular com data própria: `virar` muda o dia e roda a mesma rotina que o app roda ao abrir. */
class Celular {
  e: Estado = vazio('teste');
  hoje: string;

  constructor(hoje: string) {
    this.hoje = hoje;
  }

  get mes() {
    return this.hoje.slice(0, 7);
  }

  fixo(id: string, tipo: Tipo, valor: string, dia: number, mais: Partial<Assinatura> = {}) {
    const proximo = `${this.mes}-${String(dia).padStart(2, '0')}`;
    const a = { id, descricao: 'Fixo', valor, tipo, categoria_id: null, dia, proximo, ativa: true, pago_mes: null };
    this.e = salvarRegistro(this.e, 'assinaturas', { ...a, excluido: false, modificado_em: ANTES, ...mais }, this.hoje);
  }

  lancar(id: string, tipo: Tipo, valor: string, data: string, descricao = 'Extra') {
    const t: Transacao = {
      id,
      descricao,
      valor,
      tipo,
      data,
      categoria_id: null,
      paga: false,
      excluido: false,
      modificado_em: ANTES,
    };
    this.e = salvarRegistro(this.e, 'transacoes', t, this.hoje);
  }

  /** Caixinha da conta fixa deste mês. */
  marcarFixo(id: string, marcada = true) {
    const a = {
      ...this.e.assinaturas[id],
      pago_mes: marcada ? this.mes : null,
      modificado_em: `${this.hoje}T12:00:00.000Z`,
    };
    this.e = salvarRegistro(this.e, 'assinaturas', a, this.hoje);
  }

  /** Caixinha de um lançamento: despesa extra ou conta atrasada. */
  marcar(id: string, paga = true) {
    const t = { ...this.e.transacoes[id], paga, modificado_em: `${this.hoje}T12:00:00.000Z` };
    this.e = salvarRegistro(this.e, 'transacoes', t, this.hoje);
  }

  virar(hoje: string) {
    this.hoje = hoje;
    this.e = lancarAssinaturas(this.e, hoje);
  }

  lancamento(id: string, mes: string) {
    return this.e.transacoes[idLancamento(this.e.assinaturas[id], mes)];
  }

  get transacoes() {
    return Object.values(this.e.transacoes).filter((t) => !t.excluido);
  }

  totais(mes = this.mes) {
    return totaisDoMes(this.transacoes, mes, idsContasFixas(Object.values(this.e.assinaturas), this.mes), this.mes);
  }

  fixos() {
    return fixosDoMes(Object.values(this.e.assinaturas), this.mes, this.mes, (id) => {
      const t = this.e.transacoes[id];
      return t && !t.excluido ? t : undefined;
    });
  }
}

describe('dinheiro que sobra ou falta', () => {
  test('o que não foi gasto passa para o mês seguinte', () => {
    const c = new Celular('2026-12-05');
    c.lancar(BICO, 'receita', '1000.00', '2026-12-05');
    c.lancar(EXTRA, 'despesa', '300.00', '2026-12-06');
    c.marcar(EXTRA);
    c.virar('2027-01-01');
    assert.equal(c.totais().anterior, 70000);
    assert.equal(c.totais().saldo, 70000);
  });

  test('sobra de 100 e 500 pagos em janeiro: fica 400 negativo', () => {
    const c = new Celular('2026-12-05');
    c.lancar(BICO, 'receita', '100.00', '2026-12-05');
    c.virar('2027-01-05');
    c.lancar(EXTRA, 'despesa', '500.00', '2027-01-05');
    assert.equal(c.totais().saldo, 10000);
    c.marcar(EXTRA);
    assert.equal(c.totais().saldo, -40000);
  });

  test('saldo negativo também passa e é abatido do que entrar', () => {
    const c = new Celular('2026-12-05');
    c.lancar(EXTRA, 'despesa', '200.00', '2026-12-05');
    c.marcar(EXTRA);
    c.virar('2027-01-05');
    assert.equal(c.totais().saldo, -20000);
    c.lancar(BICO, 'receita', '500.00', '2027-01-05');
    assert.equal(c.totais().saldo, 30000);
  });

  test('antes da virada, o mês seguinte ainda não mostra a sobra', () => {
    const c = new Celular('2026-12-05');
    c.lancar(BICO, 'receita', '100.00', '2026-12-05');
    assert.equal(c.totais('2027-01').saldo, 0);
  });
});

describe('contas fixas', () => {
  test('não paga: passa para o mês seguinte, soma com a nova e só desconta quando for paga', () => {
    const c = new Celular('2026-12-15');
    c.fixo(ALUGUEL, 'despesa', '100.00', 10);
    assert.equal(c.totais().saldo, 0);
    c.virar('2027-01-15');
    const atrasada = c.lancamento(ALUGUEL, '2026-12');
    assert.equal(atrasada.data, '2027-01-01');
    assert.match(atrasada.descricao, /atrasada de dez\/2026$/);
    assert.deepEqual(c.fixos().pagar, { falta: 20000, feitas: 0, quantas: 2 });

    c.marcar(atrasada.id);
    assert.deepEqual(c.fixos().pagar, { falta: 10000, feitas: 1, quantas: 2 });
    assert.equal(c.totais().saldo, -10000);
    c.marcarFixo(ALUGUEL);
    assert.deepEqual(c.fixos().pagar, { falta: 0, feitas: 2, quantas: 2 });
    assert.equal(c.totais().saldo, -20000);
    assert.equal(c.totais('2026-12').saldo, 0, 'dezembro não muda');
  });

  test('paga: fica no mês em que foi paga', () => {
    const c = new Celular('2026-12-15');
    c.fixo(ALUGUEL, 'despesa', '100.00', 10);
    c.marcarFixo(ALUGUEL);
    c.virar('2027-01-15');
    assert.equal(c.lancamento(ALUGUEL, '2026-12').data, '2026-12-10');
    assert.deepEqual(c.fixos().pagar, { falta: 10000, feitas: 0, quantas: 1 });
    assert.equal(c.totais().saldo, -10000);
  });

  test('paga antes do vencimento e desmarcada: o saldo volta', () => {
    const c = new Celular('2026-12-05');
    c.fixo(ALUGUEL, 'despesa', '100.00', 20);
    c.marcarFixo(ALUGUEL);
    assert.equal(c.totais().saldo, -10000);
    c.marcarFixo(ALUGUEL, false);
    assert.equal(c.totais().saldo, 0);
    c.virar('2027-01-02');
    assert.equal(c.fixos().pagar.falta, 20000);
  });

  test('receita não recebida passa para o mês seguinte e só entra quando for marcada', () => {
    const c = new Celular('2026-12-15');
    c.fixo(SALARIO, 'receita', '900.00', 10);
    c.fixo(ALUGUEL, 'despesa', '900.00', 10);
    c.marcarFixo(ALUGUEL);
    c.virar('2027-01-02');
    assert.equal(c.totais().saldo, -90000);
    assert.equal(c.fixos().receber.falta, 180000);
    c.marcar(c.lancamento(SALARIO, '2026-12').id);
    assert.equal(c.totais().saldo, 0, 'o negativo de dezembro não some nem conta em dobro');
  });

  test('três meses sem abrir o app: todas as contas em aberto se juntam', () => {
    const c = new Celular('2026-12-15');
    c.fixo(ALUGUEL, 'despesa', '100.00', 31);
    c.virar('2027-03-31');
    assert.deepEqual(c.fixos().pagar, { falta: 40000, feitas: 0, quantas: 4 });
    assert.equal(c.transacoes.length, 4);
    assert.match(c.lancamento(ALUGUEL, '2027-02').descricao, /atrasada de fev\/2027$/);
  });

  test('parcelada: a última parcela em aberto passa, e nenhuma nova é criada', () => {
    const c = new Celular('2026-12-15');
    c.fixo(ALUGUEL, 'despesa', '50.00', 10, { parcelas: 1, parcela_inicio: '2026-12' });
    c.virar('2027-02-15');
    assert.deepEqual(c.fixos().pagar, { falta: 5000, feitas: 0, quantas: 1 });
  });

  test('receita nunca recebida não vira dinheiro, nem depois de 3 anos', () => {
    const c = new Celular('2027-01-01');
    c.fixo(SALARIO, 'receita', '700.00', 5, { parcelas: 1, parcela_inicio: '2027-01' });
    for (let i = 0; i < 40; i++) {
      c.virar(`${2027 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-06`);
      assert.equal(c.totais().saldo, 0, c.mes);
      assert.equal(c.fixos().receber.falta, 70000, c.mes);
    }
  });

  test('descrição no limite: parcela e aviso de atraso cabem nas 200 letras, sem partir emoji', () => {
    const c = new Celular('2027-01-01');
    const descricao = 'x'.repeat(192) + '🏠'.repeat(4);
    c.fixo(ALUGUEL, 'despesa', '50.00', 5, { descricao, parcelas: 10, parcela_inicio: '2027-01' });
    c.virar('2027-01-06');
    const t = c.lancamento(ALUGUEL, '2027-01');
    assert.ok(t.descricao.length <= 200 && t.descricao.isWellFormed() && t.descricao.endsWith(' (1/10)'));
    c.virar('2027-02-01');
    assert.ok(c.lancamento(ALUGUEL, '2027-01').descricao.length <= 200);
  });
});

describe('despesas extras', () => {
  test('não paga: passa para o mês seguinte e desconta no mês em que for paga', () => {
    const c = new Celular('2026-12-20');
    c.lancar(BICO, 'receita', '100.00', '2026-12-20');
    c.lancar(EXTRA, 'despesa', '30.00', '2026-12-20', 'Mercado');
    c.virar('2027-01-03');
    assert.equal(c.totais('2026-12').despesas, 0);
    assert.equal(c.totais().avulsasAbertas, 3000);
    assert.equal(c.totais().saldo, 10000);
    c.virar('2027-02-03');
    assert.equal(c.e.transacoes[EXTRA].descricao, 'Mercado · atrasada de dez/2026', 'guarda o mês original');
    c.marcar(EXTRA);
    assert.equal(c.totais().saldo, 7000);
    assert.equal(c.totais('2027-01').saldo, 10000, 'janeiro não muda');
  });

  test('paga, futura ou de antes de dez/2026: não muda de mês', () => {
    const c = new Celular('2026-12-20');
    c.lancar(EXTRA, 'despesa', '30.00', '2026-12-20');
    c.marcar(EXTRA);
    c.lancar(uuid(10), 'despesa', '30.00', '2027-03-10');
    c.lancar(uuid(11), 'despesa', '30.00', '2026-11-10');
    c.virar('2027-01-03');
    assert.deepEqual(
      [EXTRA, uuid(10), uuid(11)].map((id) => c.e.transacoes[id].data),
      ['2026-12-20', '2027-03-10', '2026-11-10'],
    );
  });
});

describe('mais de um aparelho', () => {
  test('rodar a virada de novo não muda nada', () => {
    const c = new Celular('2026-12-15');
    c.fixo(ALUGUEL, 'despesa', '100.00', 10);
    c.lancar(EXTRA, 'despesa', '30.00', '2026-12-15');
    c.virar('2027-01-15');
    assert.equal(lancarAssinaturas(c.e, c.hoje), c.e);
  });

  test('pagamento feito em outro aparelho vence a virada', () => {
    const c = new Celular('2026-12-15');
    c.lancar(EXTRA, 'despesa', '30.00', '2026-12-15');
    const paga = { ...c.e.transacoes[EXTRA], paga: true, modificado_em: '2026-12-16T00:00:00.000Z' };
    c.virar('2027-01-15');
    assert.ok(c.e.transacoes[EXTRA].modificado_em < paga.modificado_em);
  });

  test('sincronizar esvazia a fila, mas mantém o que mudou durante o envio', () => {
    const c = new Celular('2026-12-15');
    c.lancar(EXTRA, 'despesa', '30.00', '2026-12-15');
    c.lancar(BICO, 'receita', '10.00', '2026-12-15');
    const enviados = { transacoes: Object.values(c.e.transacoes) };
    c.marcar(EXTRA);
    const resposta = { versao: 2, reset: false, ...enviados } as unknown as Parameters<typeof aplicarSync>[1];
    const e = aplicarSync(c.e, resposta, enviados);
    assert.deepEqual(e.pendentes.transacoes, [EXTRA]);
    assert.equal(e.transacoes[EXTRA].paga, true);
  });
});

describe('relógio do celular errado', () => {
  const HORA = 3600_000;

  test('celular adiantado ou atrasado usa a hora do servidor', () => {
    for (const erro of [3 * HORA, -3 * HORA]) {
      const servidor = new Date(Date.now() - erro).toISOString();
      ajustarRelogio(calcularDesvio(servidor));
      const diferenca = new Date(agoraIso()).getTime() - new Date(servidor).getTime();
      ajustarRelogio(0);
      assert.ok(Math.abs(diferenca) < 1000);
    }
  });

  test('a demora normal da rede não mexe no relógio', () => {
    assert.equal(calcularDesvio(new Date(Date.now() - 2000).toISOString()), 0);
  });

  test('editar um registro salvo com hora adiantada ainda vale como a alteração mais nova', () => {
    const c = new Celular('2026-12-15');
    c.lancar(EXTRA, 'despesa', '30.00', '2026-12-15');
    c.e.transacoes[EXTRA].modificado_em = '2026-12-15T15:00:00.000Z';
    c.marcar(EXTRA); // marcada às 12:00
    assert.equal(c.e.transacoes[EXTRA].modificado_em, '2026-12-15T15:00:00.001Z');
  });
});

test('atualizar o app baixa tudo de novo uma vez, sem perder o que ainda não foi enviado', () => {
  const c = new Celular('2027-01-05');
  c.lancar(EXTRA, 'despesa', '30.00', '2027-01-05');
  const { revisao, ...antigo } = { ...c.e, versao: 50 };
  const e = normalizar(antigo);
  assert.deepEqual([e.versao, e.pendentes.transacoes], [0, [EXTRA]]);
  assert.equal(normalizar({ ...e, versao: 51 }).versao, 51);
});
