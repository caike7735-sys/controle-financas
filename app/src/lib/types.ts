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
  icone?: string | null; // avatar (emoji)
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
  paga?: boolean; // conta fixa já paga: fora das despesas do mês, mas descontada do saldo
  excluido: boolean;
  modificado_em: string; // ISO UTC
}

export type TipoDivida = 'emprestei' | 'recebi' | 'peguei' | 'paguei';

/** Movimento de dívida com uma pessoa. */
export interface Divida {
  id: string;
  pessoa: string;
  descricao: string;
  valor: string;
  tipo: TipoDivida;
  data: string;
  excluido: boolean;
  modificado_em: string;
}

/** Gasto/receita fixo: vira uma transação por mês na data `proximo`. */
export interface Assinatura {
  id: string;
  descricao: string;
  valor: string;
  tipo: Tipo;
  categoria_id: string | null;
  dia: number; // 1..31
  proximo: string; // "AAAA-MM-DD" do próximo lançamento
  ativa: boolean;
  pago_mes?: string | null; // "AAAA-MM" do mês marcado como pago
  parcelas?: number | null; // total de parcelas; vazio = sem fim
  parcela_inicio?: string | null; // "AAAA-MM" da 1ª parcela
  icone?: string | null; // avatar (emoji); vale quando o fixo não tem categoria
  excluido: boolean;
  modificado_em: string;
}

export interface Cofre {
  id: string;
  nome: string;
  meta: string | null;
  excluido: boolean;
  modificado_em: string;
}

export interface MovimentoCofre {
  id: string;
  cofre_id: string;
  valor: string;
  tipo: 'guardar' | 'retirar';
  data: string;
  excluido: boolean;
  modificado_em: string;
}

export interface Colecoes {
  categorias: Categoria;
  transacoes: Transacao;
  dividas: Divida;
  assinaturas: Assinatura;
  cofres: Cofre;
  movimentos_cofre: MovimentoCofre;
}

export type NomeColecao = keyof Colecoes;

export type RespostaSync = { versao: number; reset: boolean; ignorados: string[]; agora?: string } & {
  [K in NomeColecao]?: Colecoes[K][];
};
