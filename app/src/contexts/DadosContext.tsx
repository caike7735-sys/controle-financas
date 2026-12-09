/**
 * Dados offline-first: tudo é salvo primeiro no aparelho e sincronizado com a API
 * quando houver conexão (POST /sync).
 */
import * as Crypto from 'expo-crypto';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { api, ErroApi } from '@/lib/api';
import { agoraIso } from '@/lib/formato';
import { lerDados, salvarDados } from '@/lib/storage';
import type { Categoria, RespostaSync, Transacao } from '@/lib/types';
import { useAuth } from './AuthContext';

interface Estado {
  usuarioId: string;
  versao: number;
  categorias: Record<string, Categoria>;
  transacoes: Record<string, Transacao>;
  pendentes: { categorias: string[]; transacoes: string[] };
}

export type StatusSync = 'ok' | 'sincronizando' | 'offline' | 'erro';
export type DadosTransacao = Omit<Transacao, 'id' | 'excluido' | 'modificado_em'>;

interface DadosValor {
  pronto: boolean;
  categorias: Categoria[];
  transacoes: Transacao[];
  obterTransacao: (id: string) => Transacao | undefined;
  status: StatusSync;
  qtdPendentes: number;
  sincronizar: () => Promise<void>;
  salvarCategoria: (nome: string, id?: string) => string | null;
  excluirCategoria: (id: string) => void;
  salvarTransacao: (dados: DadosTransacao, id?: string) => void;
  excluirTransacao: (id: string) => void;
}

const DadosContext = createContext<DadosValor | null>(null);
const INTERVALO_SYNC_MS = 30000;

const vazio = (usuarioId: string): Estado => ({
  usuarioId,
  versao: 0,
  categorias: {},
  transacoes: {},
  pendentes: { categorias: [], transacoes: [] },
});

const comPendente = (lista: string[], id: string) => (lista.includes(id) ? lista : [...lista, id]);

function mesclar<T extends { id: string; excluido: boolean }>(
  mapa: Record<string, T>,
  recebidos: T[],
  pendentes: Set<string>,
) {
  for (const r of recebidos) {
    if (pendentes.has(r.id)) continue; // alterado localmente durante o envio: mantém o local
    if (r.excluido) delete mapa[r.id];
    else mapa[r.id] = r;
  }
}

function aplicarSync(e: Estado, r: RespostaSync, enviados: { categorias: Categoria[]; transacoes: Transacao[] }): Estado {
  // Sai da fila o que foi enviado e não mudou desde então.
  const aindaPendente = <T extends { id: string; modificado_em: string }>(
    ids: string[],
    mapa: Record<string, T>,
    env: T[],
  ) => new Set(ids.filter((id) => !env.some((s) => s.id === id && s.modificado_em === mapa[id]?.modificado_em)));

  const pendCat = aindaPendente(e.pendentes.categorias, e.categorias, enviados.categorias);
  const pendTr = aindaPendente(e.pendentes.transacoes, e.transacoes, enviados.transacoes);

  const manterPendentes = <T,>(mapa: Record<string, T>, pend: Set<string>) =>
    Object.fromEntries(Object.entries(mapa).filter(([id]) => pend.has(id)));

  const categorias = r.reset ? manterPendentes(e.categorias, pendCat) : { ...e.categorias };
  const transacoes = r.reset ? manterPendentes(e.transacoes, pendTr) : { ...e.transacoes };
  mesclar(categorias, r.categorias, pendCat);
  mesclar(transacoes, r.transacoes, pendTr);

  // Remove do aparelho exclusões já confirmadas pelo servidor.
  for (const [id, c] of Object.entries(categorias)) if (c.excluido && !pendCat.has(id)) delete categorias[id];
  for (const [id, t] of Object.entries(transacoes)) if (t.excluido && !pendTr.has(id)) delete transacoes[id];

  return {
    ...e,
    versao: r.versao,
    categorias,
    transacoes,
    pendentes: { categorias: [...pendCat], transacoes: [...pendTr] },
  };
}

export function DadosProvider({ children }: { children: ReactNode }) {
  const { sessao, sair } = useAuth();
  const usuarioId = sessao?.usuario.id;
  const [estado, setEstado] = useState<Estado | null>(null);
  const [status, setStatus] = useState<StatusSync>('ok');
  const estadoRef = useRef(estado);
  const emAndamento = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    estadoRef.current = estado;
  }, [estado]);

  // Carrega os dados locais do usuário logado.
  useEffect(() => {
    setEstado(null);
    setStatus('ok');
    if (!usuarioId) return;
    let ativo = true;
    lerDados<Estado>(usuarioId).then((d) => {
      if (ativo) setEstado(d && d.usuarioId === usuarioId ? d : vazio(usuarioId));
    });
    return () => {
      ativo = false;
    };
  }, [usuarioId]);

  // Persiste no aparelho a cada alteração (somente na chave do dono dos dados).
  useEffect(() => {
    if (estado && estado.usuarioId === usuarioId) salvarDados(estado.usuarioId, estado);
  }, [estado, usuarioId]);

  const sincronizar = useCallback(async () => {
    const atual = estadoRef.current;
    if (!sessao || !atual || atual.usuarioId !== sessao.usuario.id || emAndamento.current) return;
    emAndamento.current = true;
    setStatus('sincronizando');
    const enviados = {
      categorias: atual.pendentes.categorias.map((id) => atual.categorias[id]).filter(Boolean),
      transacoes: atual.pendentes.transacoes.map((id) => atual.transacoes[id]).filter(Boolean),
    };
    try {
      const r = await api<RespostaSync>('/sync', {
        metodo: 'POST',
        token: sessao.token,
        corpo: { desde: atual.versao, ...enviados },
      });
      setEstado((e) => (e && e.usuarioId === atual.usuarioId ? aplicarSync(e, r, enviados) : e));
      setStatus('ok');
    } catch (erro) {
      const codigo = erro instanceof ErroApi ? erro.status : -1;
      setStatus(codigo === 0 ? 'offline' : 'erro');
      if (codigo === 401) await sair(); // sessão expirada: dados locais ficam guardados
    } finally {
      emAndamento.current = false;
    }
  }, [sessao, sair]);

  const syncRef = useRef(sincronizar);
  useEffect(() => {
    syncRef.current = sincronizar;
  }, [sincronizar]);

  const agendarSync = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => syncRef.current(), 800);
  }, []);

  // Sincroniza ao abrir, periodicamente, ao voltar para o app e quando a internet volta (web).
  const pronto = !!estado && estado.usuarioId === usuarioId;
  useEffect(() => {
    if (!pronto) return;
    syncRef.current();
    const intervalo = setInterval(() => syncRef.current(), INTERVALO_SYNC_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && syncRef.current());
    const aoVoltarOnline = () => syncRef.current();
    if (Platform.OS === 'web') window.addEventListener('online', aoVoltarOnline);
    return () => {
      clearInterval(intervalo);
      sub.remove();
      if (Platform.OS === 'web') window.removeEventListener('online', aoVoltarOnline);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [pronto]);

  const alterar = useCallback(
    (fn: (e: Estado) => Estado) => {
      setEstado((e) => (e ? fn(e) : e));
      agendarSync();
    },
    [agendarSync],
  );

  const salvarCategoria = useCallback(
    (nome: string, id?: string): string | null => {
      const limpo = nome.trim();
      if (!limpo) return 'Informe o nome da categoria';
      const atual = estadoRef.current;
      const repetida = atual && Object.values(atual.categorias).some(
        (c) => !c.excluido && c.id !== id && c.nome.toLowerCase() === limpo.toLowerCase(),
      );
      if (repetida) return 'Já existe uma categoria com esse nome';
      const novoId = id ?? Crypto.randomUUID();
      alterar((e) => ({
        ...e,
        categorias: { ...e.categorias, [novoId]: { id: novoId, nome: limpo, excluido: false, modificado_em: agoraIso() } },
        pendentes: { ...e.pendentes, categorias: comPendente(e.pendentes.categorias, novoId) },
      }));
      return null;
    },
    [alterar],
  );

  const excluirCategoria = useCallback(
    (id: string) => {
      alterar((e) => {
        const c = e.categorias[id];
        if (!c) return e;
        const agora = agoraIso();
        const transacoes = { ...e.transacoes };
        let pendTr = e.pendentes.transacoes;
        for (const t of Object.values(transacoes)) {
          if (t.categoria_id === id) {
            transacoes[t.id] = { ...t, categoria_id: null, modificado_em: agora };
            pendTr = comPendente(pendTr, t.id);
          }
        }
        return {
          ...e,
          categorias: { ...e.categorias, [id]: { ...c, excluido: true, modificado_em: agora } },
          transacoes,
          pendentes: { categorias: comPendente(e.pendentes.categorias, id), transacoes: pendTr },
        };
      });
    },
    [alterar],
  );

  const salvarTransacao = useCallback(
    (dados: DadosTransacao, id?: string) => {
      const novoId = id ?? Crypto.randomUUID();
      alterar((e) => ({
        ...e,
        transacoes: { ...e.transacoes, [novoId]: { ...dados, id: novoId, excluido: false, modificado_em: agoraIso() } },
        pendentes: { ...e.pendentes, transacoes: comPendente(e.pendentes.transacoes, novoId) },
      }));
    },
    [alterar],
  );

  const excluirTransacao = useCallback(
    (id: string) => {
      alterar((e) => {
        const t = e.transacoes[id];
        if (!t) return e;
        return {
          ...e,
          transacoes: { ...e.transacoes, [id]: { ...t, excluido: true, modificado_em: agoraIso() } },
          pendentes: { ...e.pendentes, transacoes: comPendente(e.pendentes.transacoes, id) },
        };
      });
    },
    [alterar],
  );

  const valor = useMemo<DadosValor>(() => {
    const e = pronto ? estado : null;
    return {
      pronto,
      categorias: e
        ? Object.values(e.categorias).filter((c) => !c.excluido).sort((a, b) => a.nome.localeCompare(b.nome))
        : [],
      transacoes: e ? Object.values(e.transacoes).filter((t) => !t.excluido) : [],
      obterTransacao: (id) => {
        const t = e?.transacoes[id];
        return t && !t.excluido ? t : undefined;
      },
      status,
      qtdPendentes: e ? e.pendentes.categorias.length + e.pendentes.transacoes.length : 0,
      sincronizar,
      salvarCategoria,
      excluirCategoria,
      salvarTransacao,
      excluirTransacao,
    };
  }, [pronto, estado, status, sincronizar, salvarCategoria, excluirCategoria, salvarTransacao, excluirTransacao]);

  return <DadosContext.Provider value={valor}>{children}</DadosContext.Provider>;
}

export function useDados(): DadosValor {
  const ctx = useContext(DadosContext);
  if (!ctx) throw new Error('useDados fora do DadosProvider');
  return ctx;
}
