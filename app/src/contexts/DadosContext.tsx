/**
 * Dados offline-first: tudo é salvo primeiro no aparelho e sincronizado com a API
 * quando houver conexão (POST /sync).
 */
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { api, ErroApi } from '@/lib/api';
import { idLancamento } from '@/lib/assinaturas';
import {
  aplicarSync,
  COLECOES,
  type Dados,
  type Estado,
  gravar,
  lancarAssinaturas,
  type Listas,
  type MapaGenerico,
  normalizar,
  porColecao,
  type Registro,
  salvarRegistro,
  vazio,
} from '@/lib/estado';
import { agoraIso } from '@/lib/formato';
import { lerDados, salvarDados } from '@/lib/storage';
import type { Categoria, Colecoes, NomeColecao, RespostaSync, Transacao } from '@/lib/types';
import { useAuth } from './AuthContext';

type DadosTransacao = Dados<'transacoes'>;
export type StatusSync = 'ok' | 'sincronizando' | 'offline' | 'erro';

interface DadosValor extends Listas {
  pronto: boolean;
  obterTransacao: (id: string) => Transacao | undefined;
  status: StatusSync;
  qtdPendentes: number;
  sincronizar: () => Promise<void>;
  salvar: <K extends NomeColecao>(colecao: K, dados: Dados<K>, id?: string) => string;
  excluir: (colecao: NomeColecao, id: string) => void;
  salvarCategoria: (nome: string, id?: string, icone?: string | null) => string | null;
  excluirCategoria: (id: string) => void;
  salvarTransacao: (dados: DadosTransacao, id?: string) => void;
  excluirTransacao: (id: string) => void;
}

const DadosContext = createContext<DadosValor | null>(null);
const INTERVALO_SYNC_MS = 30000;

export function DadosProvider({ children }: { children: ReactNode }) {
  const { sessao, sair } = useAuth();
  const usuarioId = sessao?.usuario.id;
  const [estado, setEstado] = useState<Estado | null>(null);
  const [status, setStatus] = useState<StatusSync>('ok');
  const estadoRef = useRef(estado);
  const emAndamento = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Sempre apontam para a versão mais recente de sincronizar/lancarFixos (atualizadas no efeito abaixo delas).
  const syncRef = useRef<() => Promise<void>>(async () => {});
  const lancarFixosRef = useRef<() => void>(() => {});

  useEffect(() => {
    estadoRef.current = estado;
  }, [estado]);

  // Trocou de usuário: limpa o estado na hora (durante a renderização), sem mostrar dados do anterior.
  const [usuarioAnterior, setUsuarioAnterior] = useState(usuarioId);
  if (usuarioAnterior !== usuarioId) {
    setUsuarioAnterior(usuarioId);
    setEstado(null);
    setStatus('ok');
  }

  // Carrega os dados locais do usuário logado.
  useEffect(() => {
    if (!usuarioId) return;
    let ativo = true;
    lerDados<Estado>(usuarioId).then((d) => {
      if (ativo) setEstado(d && d.usuarioId === usuarioId ? normalizar(d) : vazio(usuarioId));
    });
    return () => {
      ativo = false;
    };
  }, [usuarioId]);

  // Persiste no aparelho a cada alteração (somente na chave do dono dos dados).
  useEffect(() => {
    if (estado && estado.usuarioId === usuarioId) salvarDados(estado.usuarioId, estado);
  }, [estado, usuarioId]);

  const agendarSync = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => syncRef.current(), 800);
  }, []);

  // Lança os fixos vencidos; se lançou algo, agenda o envio.
  const lancarFixos = useCallback(() => {
    setEstado((e) => {
      const novo = e ? lancarAssinaturas(e) : e;
      if (novo !== e) agendarSync();
      return novo;
    });
  }, [agendarSync]);

  const sincronizar = useCallback(async () => {
    const atual = estadoRef.current;
    if (!sessao || !atual || atual.usuarioId !== sessao.usuario.id || emAndamento.current) return;
    emAndamento.current = true;
    setStatus('sincronizando');
    const enviados = Object.fromEntries(
      COLECOES.map((col) => [col, atual.pendentes[col].map((id) => (atual[col] as MapaGenerico)[id]).filter(Boolean)]),
    ) as Record<NomeColecao, Registro[]>;
    let lancar = false;
    try {
      const r = await api<RespostaSync>('/sync', {
        metodo: 'POST',
        token: sessao.token,
        corpo: { desde: atual.versao, ...enviados },
      });
      setEstado((e) => (e && e.usuarioId === atual.usuarioId ? aplicarSync(e, r, enviados) : e));
      setStatus('ok');
      lancar = true;
    } catch (erro) {
      const codigo = erro instanceof ErroApi ? erro.status : -1;
      setStatus(codigo === 0 ? 'offline' : 'erro');
      lancar = codigo === 0; // sem internet: lança com o que há no aparelho
      if (codigo === 401) await sair(); // sessão expirada: dados locais ficam guardados
    } finally {
      emAndamento.current = false;
    }
    // Só depois de receber as alterações dos outros aparelhos (evita relançar o que já foi apagado).
    if (lancar) setTimeout(() => lancarFixosRef.current(), 0);
  }, [sessao, sair]);

  useEffect(() => {
    syncRef.current = sincronizar;
    lancarFixosRef.current = lancarFixos;
  }, [sincronizar, lancarFixos]);

  // Sincroniza ao abrir, periodicamente, ao voltar para o app e quando a internet volta (web).
  const pronto = !!estado && estado.usuarioId === usuarioId;
  useEffect(() => {
    if (!pronto) return;
    syncRef.current();
    const intervalo = setInterval(() => syncRef.current(), INTERVALO_SYNC_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && syncRef.current());
    const aoVoltarOnline = () => syncRef.current();
    if (Platform.OS === 'web') window.addEventListener('online', aoVoltarOnline);
    // Celular (APK): a internet voltou (Wi-Fi ou dados) → envia na hora o que ficou só no aparelho.
    // Pequena espera: logo ao conectar a rede às vezes ainda não responde.
    let conectado: boolean | undefined;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const rede =
      Platform.OS === 'web'
        ? null
        : Network.addNetworkStateListener(({ isConnected, isInternetReachable }) => {
            const agora = !!isConnected && isInternetReachable !== false;
            if (agora && conectado !== true) {
              if (espera) clearTimeout(espera);
              espera = setTimeout(() => syncRef.current(), 1500);
            }
            conectado = agora;
          });
    return () => {
      clearInterval(intervalo);
      sub.remove();
      rede?.remove();
      if (espera) clearTimeout(espera);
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

  const salvar = useCallback(
    <K extends NomeColecao>(col: K, dados: Dados<K>, id?: string): string => {
      const novoId = id ?? Crypto.randomUUID();
      alterar((e) => {
        const registro = { ...dados, id: novoId, excluido: false, modificado_em: agoraIso() } as unknown as Colecoes[K];
        return salvarRegistro(e, col, registro);
      });
      return novoId;
    },
    [alterar],
  );

  const excluir = useCallback(
    (col: NomeColecao, id: string) => {
      alterar((e) => {
        const reg = (e[col] as MapaGenerico)[id];
        if (!reg) return e;
        const agora = agoraIso();
        let novo = gravar(e, col, { ...reg, excluido: true, modificado_em: agora } as never);
        // Exclusões em cascata (o servidor faz o mesmo).
        if (col === 'categorias') {
          for (const c of ['transacoes', 'assinaturas'] as const) {
            for (const r of Object.values(novo[c])) {
              if (r.categoria_id === id)
                novo = gravar(novo, c, { ...r, categoria_id: null, modificado_em: agora } as never);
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
        if (col === 'cofres') {
          for (const m of Object.values(novo.movimentos_cofre)) {
            if (m.cofre_id === id && !m.excluido)
              novo = gravar(novo, 'movimentos_cofre', { ...m, excluido: true, modificado_em: agora });
          }
        }
        return novo;
      });
    },
    [alterar],
  );

  const salvarCategoria = useCallback(
    (nome: string, id?: string, icone: string | null = null): string | null => {
      const limpo = nome.trim();
      if (!limpo) return 'Informe o nome da categoria';
      const atual = estadoRef.current;
      const repetida =
        atual &&
        Object.values(atual.categorias).some(
          (c) => !c.excluido && c.id !== id && c.nome.toLowerCase() === limpo.toLowerCase(),
        );
      if (repetida) return 'Já existe uma categoria com esse nome';
      salvar('categorias', { nome: limpo, icone }, id);
      return null;
    },
    [salvar],
  );

  const valor = useMemo<DadosValor>(() => {
    const e = pronto ? estado : null;
    const listas = porColecao(() => [] as Registro[]) as unknown as Listas;
    if (e) {
      for (const col of COLECOES) {
        (listas as unknown as Record<NomeColecao, Registro[]>)[col] = Object.values(e[col] as MapaGenerico).filter(
          (r) => !r.excluido,
        );
      }
      listas.categorias.sort((a: Categoria, b: Categoria) => a.nome.localeCompare(b.nome));
    }
    return {
      ...listas,
      pronto,
      obterTransacao: (id) => {
        const t = e?.transacoes[id];
        return t && !t.excluido ? t : undefined;
      },
      status,
      qtdPendentes: e ? COLECOES.reduce((n, c) => n + e.pendentes[c].length, 0) : 0,
      sincronizar,
      salvar,
      excluir,
      salvarCategoria,
      excluirCategoria: (id) => excluir('categorias', id),
      salvarTransacao: (dados, id) => salvar('transacoes', dados, id),
      excluirTransacao: (id) => excluir('transacoes', id),
    };
  }, [pronto, estado, status, sincronizar, salvar, excluir, salvarCategoria]);

  return <DadosContext.Provider value={valor}>{children}</DadosContext.Provider>;
}

export function useDados(): DadosValor {
  const ctx = useContext(DadosContext);
  if (!ctx) throw new Error('useDados fora do DadosProvider');
  return ctx;
}
