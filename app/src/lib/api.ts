import { API_URL } from './config';

// Tempo máximo de espera por resposta da API (folga para conexões lentas no celular).
const TEMPO_LIMITE_MS = 75000;

export class ErroApi extends Error {
  /** status 0 = sem conexão com o servidor */
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

interface Opcoes {
  metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  corpo?: unknown;
  token?: string;
}

export async function api<T>(caminho: string, { metodo = 'GET', corpo, token }: Opcoes = {}): Promise<T> {
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}${caminho}`, {
      method: metodo,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: controle.signal,
    });
  } catch {
    throw new ErroApi(0, 'Sem conexão com o servidor');
  } finally {
    clearTimeout(limite);
  }

  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const detalhe = dados?.detail;
    let mensagem = typeof detalhe === 'string' ? detalhe : `Erro ${resposta.status}`;
    if (resposta.status === 422 && Array.isArray(detalhe)) {
      const campo = String(detalhe[0]?.loc?.at(-1) ?? '');
      mensagem =
        {
          email: 'E-mail inválido',
          senha: 'Senha inválida (mínimo 8 caracteres)',
          nova_senha: 'A nova senha precisa ter pelo menos 8 caracteres',
          codigo: 'O código tem 6 números',
        }[campo] ?? 'Dados inválidos';
    }
    throw new ErroApi(resposta.status, mensagem);
  }
  return dados as T;
}

/** Chamada leve à API em segundo plano (ex.: ao abrir a tela de login), para a 1ª resposta vir mais rápido. Ignora erros. */
export function acordarServidor(): void {
  fetch(`${API_URL}/health`).catch(() => {});
}
