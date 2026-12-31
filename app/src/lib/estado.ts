/** Dados do aparelho: fila de envio, sincronização e virada do mês. Só funções puras (testadas em `tests/`). */
import {
  avulsasAtrasadas,
  contaPagaNoMes,
  contasAtrasadas,
  idLancamento,
  idsContasFixas,
  INICIO_ATRASOS,
  jaLancada,
  lancamentoDoMes,
  lancamentosVencidos,
  passarParaOMes,
  somarMeses,
} from './assinaturas';
import { agoraIso, dataIso } from './formato';
import type { Assinatura, Colecoes, NomeColecao, RespostaSync, Transacao } from './types';

export const COLECOES: NomeColecao[] = [
  'categorias',
  'transacoes',
  'dividas',
  'assinaturas',
  'cofres',
  'movimentos_cofre',
];

type Mapas = { [K in NomeColecao]: Record<string, Colecoes[K]> };
export type Listas = { [K in NomeColecao]: Colecoes[K][] };
type Pendentes = Record<NomeColecao, string[]>;

/** `desvio`: correção do relógio do aparelho (ms), guardada para valer também offline. */
export type Estado = Mapas & {
  usuarioId: string;
  versao: number;
  pendentes: Pendentes;
  desvio?: number;
  revisao?: number;
};

/** Aumentar faz todos os aparelhos baixarem tudo de novo, uma vez. 1: recupera o que se perdia em sincronizações simultâneas. */
const REVISAO = 1;

/** Campos que a tela informa (o resto é preenchido aqui). */
export type Dados<K extends NomeColecao> = Omit<Colecoes[K], 'id' | 'excluido' | 'modificado_em'>;

export const porColecao = <T>(fn: () => T) =>
  Object.fromEntries(COLECOES.map((c) => [c, fn()])) as Record<NomeColecao, T>;

export const vazio = (usuarioId: string): Estado => ({
  usuarioId,
  versao: 0,
  revisao: REVISAO,
  ...(porColecao(() => ({})) as Mapas),
  pendentes: porColecao(() => [] as string[]),
});

/** Completa dados salvos por versões antigas do app (só categorias/transações). */
export function normalizar(d: Estado): Estado {
  const base = vazio(d.usuarioId);
  const versao = d.revisao === REVISAO ? d.versao : 0; // 0 = recebe tudo; o que está no aparelho continua
  return { ...base, ...d, versao, revisao: REVISAO, pendentes: { ...base.pendentes, ...d.pendentes } };
}

const comPendente = (lista: string[], id: string) => (lista.includes(id) ? lista : [...lista, id]);

export type Registro = { id: string; excluido: boolean; modificado_em: string };
export type MapaGenerico = Record<string, Registro>;

/**
 * Lançamento apagado há pouco fica guardado (escondido): mostra que a caixinha foi desmarcada, mesmo que uma
 * edição da conta feita em outro aparelho ainda venha com ela marcada (ver `conferirCaixinha`).
 */
const guardarExcluido = (col: NomeColecao, reg: Registro) =>
  col === 'transacoes' && (reg as Transacao).data.slice(0, 7) >= somarMeses(dataIso().slice(0, 7), -1);

export function aplicarSync(e: Estado, r: RespostaSync, enviados: Partial<Record<NomeColecao, Registro[]>>): Estado {
  const novo = { ...e, versao: r.versao, pendentes: { ...e.pendentes } } as Estado;
  for (const col of COLECOES) {
    const atual = e[col] as MapaGenerico;
    const env = enviados[col] ?? [];
    // Sai da fila o que foi enviado e não mudou desde então.
    const pend = new Set(
      e.pendentes[col].filter((id) => !env.some((s) => s.id === id && s.modificado_em === atual[id]?.modificado_em)),
    );
    const mapa: MapaGenerico = r.reset
      ? Object.fromEntries(Object.entries(atual).filter(([id]) => pend.has(id)))
      : { ...atual };
    for (const reg of (r[col] ?? []) as Registro[]) {
      if (pend.has(reg.id)) continue; // alterado localmente durante o envio: mantém o local
      if (reg.excluido && !guardarExcluido(col, reg)) delete mapa[reg.id];
      else mapa[reg.id] = reg;
    }
    // Remove do aparelho exclusões já confirmadas pelo servidor.
    for (const [id, reg] of Object.entries(mapa)) {
      if (reg.excluido && !pend.has(id) && !guardarExcluido(col, reg)) delete mapa[id];
    }
    (novo as unknown as Record<NomeColecao, MapaGenerico>)[col] = mapa;
    novo.pendentes[col] = [...pend];
  }
  return novo;
}

/** A alteração nova é sempre posterior à que ela substitui, mesmo se a anterior veio de um relógio adiantado. */
function depoisDaAnterior<T extends Registro>(registro: T, anterior: Registro | undefined): T {
  const antes = anterior ? new Date(anterior.modificado_em).getTime() : 0;
  if (new Date(registro.modificado_em).getTime() > antes) return registro;
  return { ...registro, modificado_em: new Date(antes + 1).toISOString() };
}

/** Marca o registro como alterado (vai para a fila de sincronização). */
function gravar<K extends NomeColecao>(e: Estado, col: K, registro: Colecoes[K]): Estado {
  const novo = depoisDaAnterior(registro, (e[col] as MapaGenerico)[registro.id]);
  return {
    ...e,
    [col]: { ...e[col], [registro.id]: novo },
    pendentes: { ...e.pendentes, [col]: comPendente(e.pendentes[col], registro.id) },
  };
}

/** Garante o lançamento do mês com a caixinha marcada (despesa paga ou receita recebida). */
function marcarPaga(e: Estado, a: Assinatura, mes: string, agora: string): Estado {
  const salvo = e.transacoes[idLancamento(a, mes)];
  const t = salvo && !salvo.excluido ? salvo : lancamentoDoMes(a, mes, agora);
  if (!t || t.paga) return e;
  return gravar(e, 'transacoes', { ...t, paga: true, modificado_em: agora });
}

/**
 * A caixinha fica em dois registros: no fixo (`pago_mes`) e no lançamento do mês (`paga`). Se discordam, vale o
 * lançamento: o fixo pode ter vindo de uma edição feita em outro aparelho que não sabia do pagamento.
 */
function conferirCaixinha(e: Estado, a: Assinatura, mesAtual: string): Assinatura {
  const paga = (mes: string) => {
    const t = e.transacoes[idLancamento(a, mes)];
    return t && !!t.paga && !t.excluido;
  };
  if (paga(mesAtual)) return a.pago_mes === mesAtual ? a : { ...a, pago_mes: mesAtual };
  const pago = a.pago_mes;
  const desmarcada = pago && pago >= INICIO_ATRASOS && pago <= mesAtual && paga(pago) === false;
  return desmarcada ? { ...a, pago_mes: null } : a;
}

/**
 * Lança os gastos/receitas fixos vencidos, aplica as caixinhas marcadas (paga/recebida) e passa para o
 * mês atual o que ficou em aberto nos meses anteriores (fixos e despesas extras).
 * Devolve o mesmo estado se não houver nada.
 */
export function lancarAssinaturas(e: Estado, hoje = dataIso()): Estado {
  const mesAtual = hoje.slice(0, 7);
  const agora = agoraIso();
  let novo = e;
  for (const salva of Object.values(e.assinaturas)) {
    const a = salva.excluido ? salva : conferirCaixinha(novo, salva, mesAtual);
    // Lançamento automático avança só 1 ms: a caixinha marcada em outro aparelho é sempre mais recente e vence.
    const automatico = new Date(new Date(a.modificado_em).getTime() + 1).toISOString();
    const { transacoes, proximo } = lancamentosVencidos(a, hoje, automatico);
    if (a !== salva) novo = gravar(novo, 'assinaturas', { ...a, modificado_em: automatico });
    if (proximo !== a.proximo) {
      for (const t of transacoes) {
        // Excluído antes de vencer = caixinha marcada e desmarcada: a conta vence e entra normalmente.
        const salvo = novo.transacoes[t.id];
        if (!salvo || salvo.excluido) novo = gravar(novo, 'transacoes', t);
      }
      novo = gravar(novo, 'assinaturas', { ...a, proximo, modificado_em: automatico });
    }
    if (a.excluido) continue;
    const pago = a.pago_mes;
    if (pago && pago >= INICIO_ATRASOS && pago <= mesAtual) novo = marcarPaga(novo, a, pago, agora);
    for (const conta of contasAtrasadas(a, mesAtual, (id) => novo.transacoes[id])) {
      const t = conta.transacao.paga ? null : passarParaOMes(conta, mesAtual);
      if (t) novo = gravar(novo, 'transacoes', t);
    }
  }
  for (const conta of avulsasAtrasadas(Object.values(novo.transacoes), Object.values(novo.assinaturas), mesAtual)) {
    const t = passarParaOMes(conta, mesAtual);
    if (t) novo = gravar(novo, 'transacoes', t);
  }
  return novo;
}

/** Caixinha desmarcada neste mês: o lançamento volta a ficar em aberto (ou some, se ainda não chegou o dia). */
function reabrirConta(e: Estado, antes: Assinatura | undefined, depois: Assinatura, hoje: string): Estado {
  const mes = hoje.slice(0, 7);
  if (!antes || !contaPagaNoMes(antes, mes) || contaPagaNoMes(depois, mes)) return e;
  const agora = depois.modificado_em; // não pode passar do lançamento automático (1 ms depois), que a traz de volta
  const t = e.transacoes[idLancamento(depois, mes)] ?? lancamentoDoMes(depois, mes, agora);
  if (!t) return e;
  return gravar(e, 'transacoes', { ...t, paga: false, excluido: !jaLancada(depois, mes), modificado_em: agora });
}

/** Salva o registro; num fixo, aplica na hora a caixinha marcada ou desmarcada. */
export function salvarRegistro<K extends NomeColecao>(
  e: Estado,
  col: K,
  registro: Colecoes[K],
  hoje = dataIso(),
): Estado {
  const novo = gravar(e, col, registro);
  if (col !== 'assinaturas') return novo;
  const [antes, depois] = [e.assinaturas[registro.id], novo.assinaturas[registro.id]];
  let pronto = reabrirConta(novo, antes, depois, hoje);
  const pago = depois.pago_mes;
  const marcou = pago && pago !== antes?.pago_mes && pago >= INICIO_ATRASOS && pago <= hoje.slice(0, 7);
  if (marcou) pronto = marcarPaga(pronto, depois, pago, agoraIso());
  return lancarAssinaturas(pronto, hoje);
}

/** Marca como excluído, com o que depende dele (o servidor faz o mesmo com categorias e cofres). */
export function excluirRegistro(e: Estado, col: NomeColecao, id: string): Estado {
  const reg = (e[col] as MapaGenerico)[id];
  if (!reg) return e;
  const agora = agoraIso();
  let novo = gravar(e, col, { ...reg, excluido: true, modificado_em: agora } as never);
  // Exclusões em cascata (o servidor faz o mesmo).
  if (col === 'categorias') {
    for (const c of ['transacoes', 'assinaturas'] as const) {
      for (const r of Object.values(novo[c])) {
        if (r.categoria_id === id) novo = gravar(novo, c, { ...r, categoria_id: null, modificado_em: agora } as never);
      }
    }
  }
  // Apagou do extrato uma receita fixa recebida: desmarca a caixinha (senão o app a lançaria de novo).
  if (col === 'transacoes') {
    for (const a of Object.values(novo.assinaturas)) {
      if (!a.excluido && a.pago_mes && idLancamento(a, a.pago_mes) === id)
        novo = gravar(novo, 'assinaturas', { ...a, pago_mes: null, modificado_em: agora });
    }
  }
  // Excluiu uma receita fixa: o que ainda não foi recebido sai junto (sem o fixo, contaria como receita extra no saldo).
  const fixo = col === 'assinaturas' ? e.assinaturas[id] : undefined;
  if (fixo?.tipo === 'receita') {
    for (const tid of idsContasFixas([fixo], dataIso().slice(0, 7))) {
      const t = novo.transacoes[tid];
      if (t && !t.paga && !t.excluido)
        novo = gravar(novo, 'transacoes', { ...t, excluido: true, modificado_em: agora });
    }
  }
  if (col === 'cofres') {
    for (const m of Object.values(novo.movimentos_cofre)) {
      if (m.cofre_id === id && !m.excluido)
        novo = gravar(novo, 'movimentos_cofre', { ...m, excluido: true, modificado_em: agora });
    }
  }
  return novo;
}
