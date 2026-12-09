export type Tipo = 'receita' | 'despesa';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
}

export interface Sessao {
  token: string;
  usuario: Usuario;
}

export interface Categoria {
  id: string;
  nome: string;
  excluido: boolean;
  modificado_em: string; // ISO UTC
}

export interface Transacao {
  id: string;
  descricao: string;
  valor: string; // "123.45"
  tipo: Tipo;
  data: string; // "AAAA-MM-DD"
  categoria_id: string | null;
  excluido: boolean;
  modificado_em: string; // ISO UTC
}

export interface RespostaSync {
  versao: number;
  reset: boolean;
  categorias: Categoria[];
  transacoes: Transacao[];
  ignorados: string[];
}
