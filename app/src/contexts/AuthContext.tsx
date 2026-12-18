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
  /** Esqueci a senha: envia o código de 6 dígitos ao e-mail. */
  pedirCodigo: (email: string) => Promise<void>;
  /** Confere o código, grava a nova senha e já entra. */
  redefinirSenha: (email: string, codigo: string, novaSenha: string) => Promise<void>;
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

  const pedirCodigo = useCallback(async (email: string) => {
    await api('/auth/esqueci-senha', { metodo: 'POST', corpo: { email } });
  }, []);

  const redefinirSenha = useCallback(
    async (email: string, codigo: string, novaSenha: string) => {
      await iniciar(
        await api<RespostaToken>('/auth/redefinir-senha', {
          metodo: 'POST',
          corpo: { email, codigo, nova_senha: novaSenha },
        }),
      );
    },
    [iniciar],
  );

  const sair = useCallback(async () => {
    // Os dados locais continuam no aparelho (por usuário) e voltam a sincronizar no próximo login.
    await apagarSessao();
    setSessao(null);
  }, []);

  const valor = useMemo(
    () => ({ sessao, carregando, entrar, cadastrar, sair, pedirCodigo, redefinirSenha }),
    [sessao, carregando, entrar, cadastrar, sair, pedirCodigo, redefinirSenha],
  );
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValor {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fora do AuthProvider');
  return ctx;
}
