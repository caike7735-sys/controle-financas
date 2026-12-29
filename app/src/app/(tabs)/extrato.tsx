import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';

import { BotaoAdicionar } from '@/components/BotaoAdicionar';
import { Cabecalho } from '@/components/Cabecalho';
import { ItemTransacao } from '@/components/ItemTransacao';
import { Carregando, Chip, cores } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { useMes } from '@/contexts/MesContext';
import { idsContasFixas } from '@/lib/assinaturas';
import { dataIso, formatarMoeda, MESES } from '@/lib/formato';
import { mapaCoresCategorias, despesaEmAberto, noExtrato, prefixoMes, totaisDoMes } from '@/lib/resumos';
import type { Tipo, Transacao } from '@/lib/types';

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function tituloDia(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  const data = new Date(a, m - 1, d);
  return `${d} de ${MESES[m - 1].toLowerCase()} · ${DIAS[data.getDay()]}`;
}

export default function Extrato() {
  const { pronto, transacoes, categorias, assinaturas, salvarTransacao } = useDados();
  const { ano, mes } = useMes();
  const params = useLocalSearchParams<{ filtro?: string; toque?: string }>();
  const filtroDoLink = params.filtro === 'receita' || params.filtro === 'despesa' ? params.filtro : null;
  const [filtro, setFiltro] = useState<Tipo | null>(filtroDoLink);
  // Vindo do Início (Receitas extras, Despesas extras): abre já filtrado (ajuste durante a renderização, sem efeito).
  // `toque` muda a cada toque no cartão: filtra de novo mesmo se o filtro foi trocado aqui.
  const link = `${params.filtro}|${params.toque}`;
  const [linkAnterior, setLinkAnterior] = useState(link);
  if (link !== linkAnterior) {
    setLinkAnterior(link);
    if (filtroDoLink) setFiltro(filtroDoLink);
  }
  const prefixo = prefixoMes(ano, mes);

  const coresCat = useMemo(() => mapaCoresCategorias(categorias), [categorias]);
  const nomes = useMemo(() => Object.fromEntries(categorias.map((c) => [c.id, c.nome])), [categorias]);
  const hoje = dataIso().slice(0, 7);
  const idsFixas = useMemo(() => idsContasFixas(assinaturas, hoje), [assinaturas, hoje]);
  const totais = useMemo(() => totaisDoMes(transacoes, prefixo, idsFixas, hoje), [transacoes, prefixo, idsFixas, hoje]);

  const secoes = useMemo(() => {
    const doMes = transacoes
      .filter((t) => t.data.startsWith(prefixo) && noExtrato(t, idsFixas) && (!filtro || t.tipo === filtro))
      // Filtro Despesas: só as extras (lançadas fora dos fixos).
      .filter((t) => filtro !== 'despesa' || !idsFixas.has(t.id))
      .sort((a, b) => b.data.localeCompare(a.data) || b.modificado_em.localeCompare(a.modificado_em));
    const porDia = new Map<string, Transacao[]>();
    const fixasPagas = doMes.filter((t) => t.tipo === 'despesa' && t.paga && idsFixas.has(t.id));
    for (const t of doMes) if (!fixasPagas.includes(t)) porDia.set(t.data, [...(porDia.get(t.data) ?? []), t]);
    const dias = [...porDia.entries()].map(([dia, data]) => ({ title: tituloDia(dia), data }));
    return fixasPagas.length ? [...dias, { title: 'Contas fixas pagas neste mês', data: fixasPagas }] : dias;
  }, [transacoes, prefixo, filtro, idsFixas]);

  /** Caixinha só nas despesas extras; a das contas fixas fica em Contas e receitas fixas. */
  function aoAlternar(t: Transacao) {
    if (idsFixas.has(t.id) || !(despesaEmAberto(t) || (t.tipo === 'despesa' && t.paga))) return undefined;
    return () => {
      const { id, excluido, modificado_em, ...dados } = t;
      salvarTransacao({ ...dados, paga: !t.paga }, id);
    };
  }

  const resumo =
    filtro === 'receita'
      ? `Extras: ${formatarMoeda(totais.receitas - totais.recebidas)} · Fixas: ${formatarMoeda(totais.recebidas)}`
      : filtro === 'despesa'
        ? `Não pagas: ${formatarMoeda(totais.despesas)} · Pagas: ${formatarMoeda(totais.pagasAvulsas)}`
        : `Saldo: ${formatarMoeda(totais.saldo)}`;

  return (
    <View style={s.tela}>
      <Cabecalho comMes />
      {!pronto ? (
        <Carregando />
      ) : (
        <SectionList
          style={s.lista}
          contentContainerStyle={s.conteudo}
          sections={secoes}
          keyExtractor={(t) => t.id}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={
            <View style={s.filtros}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                <Chip texto="Todas" ativo={filtro === null} onPress={() => setFiltro(null)} />
                <Chip
                  texto="Despesas"
                  ativo={filtro === 'despesa'}
                  onPress={() => setFiltro('despesa')}
                  cor={cores.despesa}
                />
                <Chip
                  texto="Receitas"
                  ativo={filtro === 'receita'}
                  onPress={() => setFiltro('receita')}
                  cor={cores.receita}
                />
              </View>
              <Text style={s.resumo}>{resumo}</Text>
            </View>
          }
          renderSectionHeader={({ section }) => <Text style={s.dia}>{section.title}</Text>}
          renderItem={({ item }) => (
            <View style={s.itemFundo}>
              <ItemTransacao
                t={item}
                aoAlternarPaga={aoAlternar(item)}
                nomeCategoria={item.categoria_id ? nomes[item.categoria_id] : undefined}
                corCategoria={item.categoria_id ? coresCat[item.categoria_id] : undefined}
              />
            </View>
          )}
          ListEmptyComponent={
            <Text style={s.vazio}>
              {filtro === 'despesa'
                ? 'Nenhuma despesa extra neste mês.\nToque em + para lançar.'
                : 'Nenhuma transação encontrada neste mês.'}
            </Text>
          }
        />
      )}
      <BotaoAdicionar />
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  lista: { marginTop: -32 },
  conteudo: { paddingHorizontal: 14, paddingBottom: 96, maxWidth: 680, width: '100%', alignSelf: 'center' },
  filtros: {
    backgroundColor: cores.cartao,
    borderRadius: 18,
    padding: 14,
    paddingBottom: 6,
    marginBottom: 6,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  resumo: { fontSize: 14, color: cores.texto, fontWeight: '600', marginBottom: 8 },
  dia: { fontSize: 13, color: cores.textoSuave, fontWeight: '600', marginTop: 14, marginBottom: 6, marginLeft: 4 },
  itemFundo: { backgroundColor: cores.cartao, borderRadius: 14, paddingHorizontal: 10, marginBottom: 6 },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginTop: 32 },
});
