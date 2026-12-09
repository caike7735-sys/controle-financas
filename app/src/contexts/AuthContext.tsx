import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { api } from '@/lib/api';
import { apagarSessao, lerSessao, salvarSessao } from '@/lib/storage';
import type { Sessao, Usuario } from '@/lib/types';

interface AuthValor {
  sessao: Sessao | null;
  carregando: boolean;
  entrar: (email: string, senha: string) => Promise<void>;
  cadastrar: (nome: string, email: string, senha: string) => Promise<void>;
  sair: () => Promise<void>;
}

const AuthContext = createContext<AuthValor | null>(null);

interface RespostaToken {
  access_token: string;
  usuario: Usuario;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    lerSessao()
      .then(setSessao)
      .finally(() => setCarregando(false));
  }, []);

  const iniciar = useCallback(async (r: RespostaToken) => {
    const nova = { token: r.access_token, usuario: r.usuario };
    await salvarSessao(nova);
    setSessao(nova);
  }, []);

  const entrar = useCallback(
    async (email: string, senha: string) => {
      await iniciar(await api<RespostaToken>('/auth/login', { metodo: 'POST', corpo: { email, senha } }));
    },
    [iniciar],
  );

  const cadastrar = useCallback(
    async (nome: string, email: string, senha: string) => {
      await iniciar(await api<RespostaToken>('/auth/registrar', { metodo: 'POST', corpo: { nome, email, senha } }));
    },
    [iniciar],
  );

  const sair = useCallback(async () => {
    // Os dados locais continuam no aparelho (por usuário) e voltam a sincronizar no próximo login.
    await apagarSessao();
    setSessao(null);
  }, []);

  const valor = useMemo(
    () => ({ sessao, carregando, entrar, cadastrar, sair }),
    [sessao, carregando, entrar, cadastrar, sair],
  );
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValor {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fora do AuthProvider');
  return ctx;
}
