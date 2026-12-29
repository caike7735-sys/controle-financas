/** Dados do aparelho: fila de envio, sincronização e virada do mês. Só funções puras (testadas em `tests/`). */
import {
  avulsasAtrasadas,
  contaPagaNoMes,
  contasAtrasadas,
  idLancamento,
  INICIO_ATRASOS,
  jaLancada,
  lancamentoDoMes,
  lancamentosVencidos,
  passarParaOMes,
} from './assinaturas';
import { agoraIso, dataIso } from './formato';
import type { Assinatura, Colecoes, NomeColecao, RespostaSync } from './types';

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

export type Estado = Mapas & { usuarioId: string; versao: number; pendentes: Pendentes };

/** Campos que a tela informa (o resto é preenchido aqui). */
export type Dados<K extends NomeColecao> = Omit<Colecoes[K], 'id' | 'excluido' | 'modificado_em'>;

export const porColecao = <T>(fn: () => T) =>
  Object.fromEntries(COLECOES.map((c) => [c, fn()])) as Record<NomeColecao, T>;

export const vazio = (usuarioId: string): Estado => ({
  usuarioId,
  versao: 0,
  ...(porColecao(() => ({})) as Mapas),
  pendentes: porColecao(() => [] as string[]),
});

/** Completa dados salvos por versões antigas do app (só categorias/transações). */
export function normalizar(d: Estado): Estado {
  const base = vazio(d.usuarioId);
  return { ...base, ...d, pendentes: { ...base.pendentes, ...d.pendentes } };
}

const comPendente = (lista: string[], id: string) => (lista.includes(id) ? lista : [...lista, id]);

export type Registro = { id: string; excluido: boolean; modificado_em: string };
export type MapaGenerico = Record<string, Registro>;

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
      if (reg.excluido) delete mapa[reg.id];
      else mapa[reg.id] = reg;
    }
    // Remove do aparelho exclusões já confirmadas pelo servidor.
    for (const [id, reg] of Object.entries(mapa)) if (reg.excluido && !pend.has(id)) delete mapa[id];
    (novo as unknown as Record<NomeColecao, MapaGenerico>)[col] = mapa;
    novo.pendentes[col] = [...pend];
  }
  return novo;
}

/** Marca o registro como alterado (vai para a fila de sincronização). */
export function gravar<K extends NomeColecao>(e: Estado, col: K, registro: Colecoes[K]): Estado {
  return {
    ...e,
    [col]: { ...e[col], [registro.id]: registro },
    pendentes: { ...e.pendentes, [col]: comPendente(e.pendentes[col], registro.id) },
  };
}

/** Garante o lançamento do mês com a caixinha marcada (despesa paga ou receita recebida). */
function marcarPaga(e: Estado, a: Assinatura, mes: string, agora: string): Estado {
  const t = e.transacoes[idLancamento(a, mes)] ?? lancamentoDoMes(a, mes, agora);
  if (!t || (t.paga && !t.excluido)) return e;
  return gravar(e, 'transacoes', { ...t, paga: true, excluido: false, modificado_em: agora });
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
  for (const a of Object.values(e.assinaturas)) {
    const { transacoes, proximo } = lancamentosVencidos(a, hoje, agora);
    if (proximo !== a.proximo) {
      for (const t of transacoes) {
        // Excluído antes de vencer = caixinha marcada e desmarcada: a conta vence e entra normalmente.
        const salvo = novo.transacoes[t.id];
        if (!salvo || salvo.excluido) novo = gravar(novo, 'transacoes', t);
      }
      novo = gravar(novo, 'assinaturas', { ...a, proximo, modificado_em: agora });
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
  const agora = agoraIso();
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
  return lancarAssinaturas(reabrirConta(novo, antes, depois, hoje), hoje);
}
