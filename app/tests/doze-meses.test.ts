/**
 * Um ano inteiro de uso (2027), dia a dia, em dois celulares da mesma conta: A com a hora certa e B com o relógio
 * 2 dias adiantado; os dois passam dias sem internet. `caixa` é a conta feita à parte, só com o que foi pago e recebido.
 */
import assert from 'node:assert/strict';
import { after, before, describe, mock, test } from 'node:test';

import { contasAtrasadas, idLancamento, idsContasFixas } from '../src/lib/assinaturas';
import { saldosDosCofres } from '../src/lib/cofres';
import { agruparPessoas } from '../src/lib/dividas';
import {
  aplicarSync,
  COLECOES,
  type Dados,
  type Estado,
  excluirRegistro,
  lancarAssinaturas,
  type MapaGenerico,
  type Registro,
  salvarRegistro,
  vazio,
} from '../src/lib/estado';
import { agoraIso, ajustarRelogio, calcularDesvio, dataIso } from '../src/lib/formato';
import { fixosDoMes, totaisDoMes } from '../src/lib/resumos';
import type { Colecoes, NomeColecao, Tipo } from '../src/lib/types';
import { Servidor } from './servidor';

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [SALARIO1, SALARIO2, ALUGUEL, LUZ, CARRO, STREAMING, BOLSA, COFRE, CATEGORIA] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(
  uuid,
);
const doisDigitos = (n: number) => String(n).padStart(2, '0');

let relogio = 0; // hora de verdade

class Celular {
  e: Estado = vazio('teste');
  online = true;
  erro: number; // quanto o relógio está errado (ms)
  servidor: Servidor;

  constructor(servidor: Servidor, erro: number) {
    this.servidor = servidor;
    this.erro = erro;
  }

  /** Passa um minuto e faz o app enxergar o relógio deste celular. */
  usar() {
    relogio += MINUTO;
    mock.timers.setTime(relogio + this.erro);
    ajustarRelogio(this.e.desvio ?? 0);
  }

  async sincronizar() {
    this.usar();
    if (this.online) {
      const enviados = Object.fromEntries(
        COLECOES.map((c) => [c, this.e.pendentes[c].map((id) => (this.e[c] as MapaGenerico)[id])]),
      ) as Record<NomeColecao, Registro[]>;
      const r = await this.servidor.sincronizar(this.e.versao, enviados, relogio);
      const desvio = calcularDesvio(r.agora!);
      ajustarRelogio(desvio);
      this.e = { ...aplicarSync(this.e, r, enviados), desvio };
    }
    this.e = lancarAssinaturas(this.e);
  }

  salvar<K extends NomeColecao>(col: K, id: string, dados: Dados<K>) {
    this.usar();
    const registro = { ...dados, id, excluido: false, modificado_em: agoraIso() } as unknown as Colecoes[K];
    this.e = salvarRegistro(this.e, col, registro);
  }

  excluir(col: NomeColecao, id: string) {
    this.usar();
    this.e = excluirRegistro(this.e, col, id);
  }

  fixo(id: string, tipo: Tipo, valor: string, dia: number, parcelas: number | null = null) {
    const proximo = `2027-01-${doisDigitos(dia)}`;
    const parcela_inicio = parcelas ? '2027-01' : null;
    const resto = { categoria_id: null, ativa: true, pago_mes: null, parcelas, parcela_inicio };
    this.salvar('assinaturas', id, { descricao: `Fixo ${dia}`, valor, tipo, dia, proximo, ...resto });
  }

  /** Caixinha da conta fixa do mês, como na tela. */
  marcarFixo(id: string, marcada = true) {
    this.salvar('assinaturas', id, { ...this.e.assinaturas[id], pago_mes: marcada ? dataIso().slice(0, 7) : null });
  }

  lancar(id: string, tipo: Tipo, valor: string) {
    this.salvar('transacoes', id, {
      descricao: 'Extra',
      valor,
      tipo,
      data: dataIso(),
      categoria_id: CATEGORIA,
      paga: false,
    });
  }

  marcar(id: string, paga = true) {
    assert.ok(this.e.transacoes[id], `lançamento ${id} deveria existir em ${dataIso()}`);
    this.salvar('transacoes', id, { ...this.e.transacoes[id], paga });
  }

  marcarAtrasada(id: string, mes: string) {
    this.marcar(idLancamento(this.e.assinaturas[id], mes));
  }

  lista<K extends NomeColecao>(col: K) {
    return (Object.values(this.e[col]) as Colecoes[K][]).filter((r) => !r.excluido);
  }

  totais(mes: string, mesAtual = mes) {
    return totaisDoMes(this.lista('transacoes'), mes, idsContasFixas(this.lista('assinaturas'), mesAtual), mesAtual);
  }

  fixos(mes: string) {
    return fixosDoMes(this.lista('assinaturas'), mes, mes, (id) => this.e.transacoes[id]);
  }
}

/** Os dois celulares mandam e recebem tudo. */
async function igualar(...celulares: Celular[]) {
  for (let i = 0; i < 3; i++) for (const c of celulares) await c.sincronizar();
}

/** Dados do celular sem a hora (o servidor pode devolver a hora em outro formato). */
const foto = (c: Celular) =>
  Object.fromEntries(
    COLECOES.map((col) => [
      col,
      (c.lista(col) as Registro[]).map(({ modificado_em, ...r }) => JSON.stringify(Object.entries(r).sort())).sort(),
    ]),
  );

describe('12 meses de uso', () => {
  before(() => mock.timers.enable({ apis: ['Date'] }));
  after(() => {
    mock.timers.reset();
    ajustarRelogio(0);
  });

  test('2027 inteiro, dia a dia, em dois celulares', async () => {
    const servidor = new Servidor();
    const a = new Celular(servidor, 0);
    const b = new Celular(servidor, 2 * DIA);
    relogio = new Date(2027, 0, 1, 9).getTime();
    await igualar(a, b);

    a.salvar('categorias', CATEGORIA, { nome: 'Mercado', icone: '🛒' });
    a.salvar('cofres', COFRE, { nome: 'Viagem', meta: '5000.00' });
    a.fixo(SALARIO1, 'receita', '3000.00', 5);
    a.fixo(SALARIO2, 'receita', '2000.50', 20);
    a.fixo(BOLSA, 'receita', '700.00', 25); // nunca é recebida
    a.fixo(ALUGUEL, 'despesa', '1200.00', 31);
    a.fixo(LUZ, 'despesa', '150.37', 10);
    a.fixo(CARRO, 'despesa', '350.10', 15, 10);
    a.fixo(STREAMING, 'despesa', '39.90', 8);
    await igualar(a, b);

    let caixa = 0;
    let cofre = 0;
    let divida = 0;
    const fechamento: Record<string, number> = {};
    const extra = (mes: number, n: number) => uuid(1000 * mes + n);

    for (let mes = 1; mes <= 12; mes++) {
      const atual = `2027-${doisDigitos(mes)}`;
      const passado = `2027-${doisDigitos(mes - 1)}`;
      const [um, outro] = mes % 2 ? [a, b] : [b, a]; // quem mais usa o app reveza
      const diasNoMes = new Date(2027, mes, 0).getDate();
      for (let dia = 1; dia <= diasNoMes; dia++) {
        relogio = new Date(2027, mes - 1, dia, 9).getTime();
        // Sem internet: um deles do dia 4 ao 16; o outro do dia 14 ao 27.
        um.online = dia < 4 || dia > 16;
        outro.online = dia < 14 || dia > 27;
        await a.sincronizar();
        await b.sincronizar();
        b.usar();
        assert.equal(dataIso(), `${atual}-${doisDigitos(dia)}`, 'B usa a data certa mesmo com o relógio adiantado');

        if (dia === 1) {
          assert.equal(um.totais(atual).anterior, caixa, `sobra que entra em ${atual}`);
          if (mes === 7) um.salvar('assinaturas', ALUGUEL, { ...um.e.assinaturas[ALUGUEL], valor: '1300.00' });
          if (mes === 8) um.excluir('assinaturas', BOLSA);
          if (mes === 9) um.excluir('assinaturas', STREAMING);
        }
        if (dia === 2 && mes === 6) {
          um.marcarAtrasada(SALARIO2, '2027-05');
          caixa += 200050;
        }
        if (dia === 3 && mes % 2 && mes > 1) {
          um.marcar(extra(mes - 1, 3)); // extra que ficou em aberto no mês passado
          caixa -= 3333;
        }
        if (dia === 5) {
          um.marcarFixo(SALARIO1);
          caixa += 300000;
        }
        if (dia === 6) {
          um.marcarFixo(ALUGUEL); // antes de vencer
          caixa -= mes < 7 ? 120000 : 130000;
        }
        if (dia === 7) {
          um.lancar(extra(mes, 1), 'despesa', '0.10');
          um.marcar(extra(mes, 1));
          um.lancar(extra(mes, 2), 'despesa', '87.45');
          um.marcar(extra(mes, 2));
          um.marcar(extra(mes, 2), false); // desmarcou e marcou de novo
          um.marcar(extra(mes, 2));
          caixa -= 10 + 8745;
          um.lancar(extra(mes, 3), 'despesa', '33.33');
          if (mes % 2) {
            um.marcar(extra(mes, 3));
            caixa -= 3333;
          }
        }
        if (dia === 8 && mes < 9) {
          um.marcarFixo(STREAMING);
          caixa -= 3990;
        }
        if (dia === 10 && mes !== 3 && mes !== 7) {
          um.marcarFixo(LUZ);
          if (mes === 8) {
            um.marcarFixo(LUZ, false);
            um.marcarFixo(LUZ);
          }
          caixa -= 15037;
        }
        if (dia === 11) {
          // Edita a conta de luz sem saber que o outro celular, sem internet, a marcou como paga ontem.
          outro.salvar('assinaturas', LUZ, { ...outro.e.assinaturas[LUZ], descricao: `Luz ${mes}` });
        }
        if (dia === 12 && (mes === 4 || mes === 8)) {
          um.marcarAtrasada(LUZ, passado);
          caixa -= 15037;
        }
        if (dia === 13 && (mes === 4 || mes === 11)) {
          um.lancar(extra(mes, 4), 'receita', '500.05');
          caixa += 50005;
        }
        if (dia === 15) {
          if (mes <= 10) {
            um.marcarFixo(CARRO);
            caixa -= 35010;
          }
          // Os dois sem internet mexem na mesma despesa: vale a última (100.00), seja de quem for.
          um.salvar('transacoes', extra(mes, 5), { ...um.e.transacoes[extra(mes, 1)], valor: '50.00', paga: true });
          outro.salvar('transacoes', extra(mes, 5), {
            descricao: 'Extra',
            valor: '100.00',
            tipo: 'despesa',
            data: dataIso(),
            categoria_id: null,
            paga: true,
          });
          caixa -= 10000;
        }
        if (dia === 18) {
          um.salvar('movimentos_cofre', extra(mes, 6), {
            cofre_id: COFRE,
            tipo: 'guardar',
            valor: '100.10',
            data: dataIso(),
          });
          cofre += 10010;
          const tipo = mes === 2 ? 'emprestei' : 'recebi';
          if (mes >= 2 && mes <= 5) {
            const valor = mes === 2 ? '500.00' : '100.00';
            um.salvar('dividas', extra(mes, 7), { pessoa: 'Ana', descricao: '', tipo, valor, data: dataIso() });
            divida += mes === 2 ? 50000 : -10000;
          }
        }
        if (dia === 19 && mes !== 5) {
          um.marcarFixo(SALARIO2); // caiu um dia antes; no dia 20 o outro celular, sem internet, lança a mesma receita
          caixa += 200050;
        }
        if (dia === 22) um.lancar(extra(mes, 8), 'despesa', '999.99');
        if (dia === 23) um.excluir('transacoes', extra(mes, 8)); // lançou por engano
      }

      a.online = b.online = true;
      await igualar(a, b);
      assert.deepEqual(foto(a), foto(b), `os dois celulares iguais no fim de ${atual}`);
      for (const c of [a, b]) {
        assert.equal(c.totais(atual).saldo, caixa, `saldo no fim de ${atual}`);
        assert.equal(saldosDosCofres(c.lista('movimentos_cofre'))[COFRE], cofre);
        assert.equal(agruparPessoas(c.lista('dividas'))[0]?.saldo ?? 0, divida);
        const { pagar, receber } = c.fixos(atual);
        assert.equal(pagar.falta, mes === 3 || mes === 7 ? 15037 : 0, `falta pagar em ${atual}`);
        assert.equal(
          receber.falta,
          (mes < 8 ? 70000 * mes : 0) + (mes === 5 ? 200050 : 0),
          `falta receber em ${atual}`,
        );
        assert.ok(
          COLECOES.every((col) => !c.e.pendentes[col].length),
          'nada ficou por enviar',
        );
      }
      fechamento[atual] = caixa;
    }

    // Virou para 2028: a sobra passa e o ano que fechou não muda.
    relogio = new Date(2028, 0, 1, 9).getTime();
    await igualar(a, b);
    for (const c of [a, b]) {
      assert.equal(c.totais('2028-01').anterior, caixa);
      for (const [mes, saldo] of Object.entries(fechamento)) assert.equal(c.totais(mes, '2028-01').saldo, saldo, mes);
      const doFixo = (id: string) => {
        const ids = Array.from({ length: 12 }, (_, i) =>
          idLancamento(c.e.assinaturas[id], `2027-${doisDigitos(i + 1)}`),
        );
        return c.lista('transacoes').filter((t) => ids.includes(t.id));
      };
      assert.equal(doFixo(ALUGUEL).length, 12, 'um aluguel por mês, sem repetir');
      assert.ok(
        doFixo(ALUGUEL).some((t) => t.data === '2027-02-28'),
        'dia 31 vira 28 em fevereiro',
      );
      assert.equal(doFixo(CARRO).length, 10, 'só 10 parcelas');
      assert.ok(doFixo(CARRO).some((t) => t.descricao.endsWith('(10/10)')));
      assert.deepEqual(
        contasAtrasadas(c.e.assinaturas[LUZ], '2028-01', (id) => c.e.transacoes[id]),
        [],
      );
    }
  });

  test('conta marcada e desmarcada antes de vencer volta quando vence', async () => {
    const servidor = new Servidor();
    const [a, b] = [new Celular(servidor, 0), new Celular(servidor, 0)];
    relogio = new Date(2027, 0, 1, 9).getTime();
    await igualar(a, b);
    a.fixo(LUZ, 'despesa', '150.37', 10);
    a.marcarFixo(LUZ);
    await igualar(a, b);
    b.marcarFixo(LUZ, false);
    await igualar(a, b);
    relogio = new Date(2027, 0, 10, 9).getTime();
    await igualar(a, b);
    for (const c of [a, b]) {
      assert.equal(c.lista('transacoes').length, 1);
      assert.equal(c.totais('2027-01').saldo, 0);
      assert.equal(c.fixos('2027-01').pagar.falta, 15037);
    }
  });

  for (const vence of [10, 25]) {
    for (const marcar of [true, false]) {
      for (const primeiro of ['quem marcou', 'quem editou']) {
        const acao = marcar ? 'marcar' : 'desmarcar';
        test(`${acao} num celular e editar no outro, dia ${vence}, ${primeiro} sincroniza primeiro`, async () => {
          const servidor = new Servidor();
          const [a, b] = [new Celular(servidor, 0), new Celular(servidor, 0)];
          relogio = new Date(2027, 0, 1, 9).getTime();
          await igualar(a, b);
          a.fixo(LUZ, 'despesa', '150.37', vence);
          if (!marcar) a.marcarFixo(LUZ);
          relogio = new Date(2027, 0, 12, 9).getTime();
          await igualar(a, b);
          a.marcarFixo(LUZ, marcar);
          b.salvar('assinaturas', LUZ, { ...b.e.assinaturas[LUZ], descricao: 'Luz nova' });
          await igualar(...(primeiro === 'quem marcou' ? [a, b] : [b, a]));
          const conferir = (mes: string, falta: number) => {
            assert.deepEqual(foto(a), foto(b));
            for (const c of [a, b]) {
              assert.equal(c.e.assinaturas[LUZ].descricao, 'Luz nova', 'a edição também fica');
              assert.equal(c.totais(mes).saldo, marcar ? -15037 : 0);
              assert.equal(c.fixos(mes).pagar.falta, falta);
            }
          };
          conferir('2027-01', marcar ? 0 : 15037);
          relogio = new Date(2027, 1, 26, 9).getTime(); // mês seguinte: só o que não foi pago vem junto
          await igualar(a, b);
          conferir('2027-02', marcar ? 15037 : 30074);
        });
      }
    }
  }

  test('excluir uma receita fixa não recebida não cria dinheiro', async () => {
    const servidor = new Servidor();
    const [a, b] = [new Celular(servidor, 0), new Celular(servidor, 0)];
    relogio = new Date(2027, 0, 1, 9).getTime();
    await igualar(a, b);
    a.fixo(BOLSA, 'receita', '700.00', 5);
    relogio = new Date(2027, 0, 6, 9).getTime();
    await igualar(a, b);
    a.excluir('assinaturas', BOLSA);
    await igualar(a, b);
    for (const c of [a, b]) assert.equal(c.totais('2027-01').saldo, 0);
  });
});
