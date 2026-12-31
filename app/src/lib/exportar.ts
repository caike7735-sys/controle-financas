/** Exporta os lançamentos em CSV (abre no Excel e no Google Planilhas em português). */
import { idsContasFixas } from './assinaturas';
import { isoParaBr, paraCentavos } from './formato';
import { despesaEmAberto } from './resumos';
import type { Assinatura, Categoria, Transacao } from './types';

const COLUNAS = ['Data', 'Descrição', 'Tipo', 'Categoria', 'Valor', 'Situação'];

/** Texto digitado pelo usuário: não pode virar fórmula na planilha nem quebrar as colunas. */
function texto(valor: string): string {
  const seguro = /^\s*[=+\-@]/.test(valor) ? `'${valor}` : valor;
  return /[;"\r\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
}

/** CSV dos lançamentos do mês "AAAA-MM" (ou de todos, com `mes` null), do mais antigo ao mais novo; null se não há nenhum. */
export function montarCsv(
  {
    transacoes,
    categorias,
    assinaturas,
  }: { transacoes: Transacao[]; categorias: Categoria[]; assinaturas: Assinatura[] },
  mesAtual: string,
  mes: string | null,
): string | null {
  const nomes = new Map(categorias.map((c) => [c.id, c.nome]));
  const fixas = idsContasFixas(assinaturas, mesAtual);
  const linhas = transacoes
    .filter((t) => !mes || t.data.startsWith(mes))
    .sort((a, b) => a.data.localeCompare(b.data) || a.descricao.localeCompare(b.descricao))
    .map((t) => {
      const receita = t.tipo === 'receita';
      const aberta = receita ? fixas.has(t.id) && !t.paga : despesaEmAberto(t);
      const valor = (paraCentavos(t.valor) / 100).toFixed(2).replace('.', ',');
      return [
        isoParaBr(t.data),
        texto(t.descricao),
        receita ? 'Receita' : 'Despesa',
        texto((t.categoria_id && nomes.get(t.categoria_id)) || 'Sem categoria'),
        receita ? valor : `-${valor}`,
        receita ? (aberta ? 'Não recebida' : 'Recebida') : aberta ? 'Não paga' : 'Paga',
      ].join(';');
    });
  if (!linhas.length) return null;
  // \uFEFF: sem essa marca o Excel troca os acentos.
  return '\uFEFF' + [COLUNAS.join(';'), ...linhas].join('\r\n') + '\r\n';
}
