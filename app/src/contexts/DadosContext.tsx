/**
 * Dados offline-first: tudo é salvo primeiro no aparelho e sincronizado com a API
 * quando houver conexão (POST /sync).
 */
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { api, ErroApi } from '@/lib/api';
import {
  aplicarSync,
  COLECOES,
  type Dados,
  type Estado,
  excluirRegistro,
  lancarAssinaturas,
  type Listas,
  type MapaGenerico,
  normalizar,
  porColecao,
  type Registro,
  salvarRegistro,
  vazio,
} from '@/lib/estado';
import { agoraIso, ajustarRelogio, calcularDesvio } from '@/lib/formato';
import { lerDados, salvarDados } from '@/lib/storage';
import type { Categoria, Colecoes, NomeColecao, RespostaSync, Transacao } from '@/lib/types';
import { useAuth } from './AuthContext';

type DadosTransacao = Dados<'transacoes'>;
export type StatusSync = 'ok' | 'sincronizando' | 'offline' | 'erro';

interface DadosValor extends Listas {
  pronto: boolean;
  /** O aparelho não conseguiu ler os dados salvos: nada é carregado, para não gravar por cima deles. */
  falhaLeitura: boolean;
  tentarLer: () => void;
  /** A última gravação no aparelho falhou (ex.: memória cheia). */
  falhaGravacao: boolean;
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
  const [falhaLeitura, setFalhaLeitura] = useState(false);
  const [falhaGravacao, setFalhaGravacao] = useState(false);
  const [tentativa, setTentativa] = useState(0);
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
    setFalhaLeitura(false);
    setFalhaGravacao(false);
  }

  // Carrega os dados locais do usuário logado.
  useEffect(() => {
    if (!usuarioId) return;
    let ativo = true;
    lerDados<Estado>(usuarioId).then(
      (d) => {
        if (!ativo) return;
        if (d?.desvio !== undefined) ajustarRelogio(d.desvio);
        setEstado(d && d.usuarioId === usuarioId ? normalizar(d) : vazio(usuarioId));
      },
      () => ativo && setFalhaLeitura(true),
    );
    return () => {
      ativo = false;
    };
  }, [usuarioId, tentativa]);

  const tentarLer = useCallback(() => {
    setFalhaLeitura(false);
    setTentativa((n) => n + 1);
  }, []);

  // Persiste no aparelho a cada alteração (somente na chave do dono dos dados).
  useEffect(() => {
    if (!estado || estado.usuarioId !== usuarioId) return;
    salvarDados(estado.usuarioId, estado).then(
      () => setFalhaGravacao(false),
      () => setFalhaGravacao(true),
    );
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
      const desvio = r.agora ? calcularDesvio(r.agora) : atual.desvio;
      if (desvio !== undefined) ajustarRelogio(desvio);
      setEstado((e) => (e && e.usuarioId === atual.usuarioId ? { ...aplicarSync(e, r, enviados), desvio } : e));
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
      alterar((e) => excluirRegistro(e, col, id));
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
      falhaLeitura,
      tentarLer,
      falhaGravacao,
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
  }, [pronto, falhaLeitura, tentarLer, falhaGravacao, estado, status, sincronizar, salvar, excluir, salvarCategoria]);

  return <DadosContext.Provider value={valor}>{children}</DadosContext.Provider>;
}

export function useDados(): DadosValor {
  const ctx = useContext(DadosContext);
  if (!ctx) throw new Error('useDados fora do DadosProvider');
  return ctx;
}
