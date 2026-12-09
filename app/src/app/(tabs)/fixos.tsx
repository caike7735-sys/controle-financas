import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BotaoAdicionar } from '@/components/BotaoAdicionar';
import { Cabecalho } from '@/components/Cabecalho';
import { Carregando, Cartao, cores } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { formatarMoeda, isoParaBr, paraCentavos } from '@/lib/formato';
import type { Assinatura } from '@/lib/types';

export default function Fixos() {
  const { pronto, assinaturas } = useDados();
  const ordenadas = useMemo(
    () => [...assinaturas].sort((a, b) => Number(b.ativa) - Number(a.ativa) || a.dia - b.dia),
    [assinaturas],
  );
  const total = (tipo: 'receita' | 'despesa') =>
    assinaturas.filter((a) => a.ativa && a.tipo === tipo).reduce((n, a) => n + paraCentavos(a.valor), 0);

  return (
    <View style={s.tela}>
      <Cabecalho titulo="Gastos fixos" aoVoltar={() => (router.canGoBack() ? router.back() : router.navigate('/mais'))} />
      {!pronto ? (
        <Carregando />
      ) : (
        <FlatList
          data={ordenadas}
          keyExtractor={(a) => a.id}
          style={s.lista}
          contentContainerStyle={s.conteudo}
          ListHeaderComponent={
            <Cartao>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rotulo}>Despesas fixas/mês</Text>
                  <Text style={[s.total, { color: cores.despesa }]}>{formatarMoeda(total('despesa'))}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.rotulo}>Receitas fixas/mês</Text>
                  <Text style={[s.total, { color: cores.receita }]}>{formatarMoeda(total('receita'))}</Text>
                </View>
              </View>
              <Text style={s.explicacao}>
                Assinaturas, contas e salário: o app lança no extrato automaticamente todo mês, no dia escolhido.
              </Text>
            </Cartao>
          }
          renderItem={({ item }) => <ItemFixo a={item} />}
          ListEmptyComponent={<Text style={s.vazio}>Nenhum gasto fixo ainda.{'\n'}Toque em + para cadastrar (ex.: Netflix, aluguel).</Text>}
        />
      )}
      <BotaoAdicionar rota="/fixo" rotulo="Novo gasto fixo" />
    </View>
  );
}

function ItemFixo({ a }: { a: Assinatura }) {
  const despesa = a.tipo === 'despesa';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/fixo', params: { id: a.id } })}
      style={({ pressed }) => [s.item, { opacity: pressed ? 0.85 : a.ativa ? 1 : 0.6 }]}
    >
      <View style={s.icone}>
        <Ionicons name="repeat" size={20} color={cores.primaria} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.nome} numberOfLines={1}>{a.descricao}</Text>
        <Text style={s.sub}>
          {a.ativa ? `Todo dia ${a.dia} · próximo: ${isoParaBr(a.proximo)}` : 'Pausado'}
        </Text>
      </View>
      <Text style={[s.valor, { color: despesa ? cores.despesa : cores.receita }]}>
        {despesa ? '−' : '+'} {formatarMoeda(paraCentavos(a.valor))}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  lista: { marginTop: -32 },
  conteudo: { paddingHorizontal: 14, paddingBottom: 96, maxWidth: 680, width: '100%', alignSelf: 'center' },
  rotulo: { fontSize: 13, color: cores.textoSuave, fontWeight: '600' },
  total: { fontSize: 20, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  explicacao: { fontSize: 12, color: cores.textoSuave, marginTop: 10, lineHeight: 17 },
  item: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: cores.cartao, borderRadius: 14,
    padding: 12, marginBottom: 8,
  },
  icone: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: cores.primariaClara,
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  nome: { fontSize: 16, color: cores.texto, fontWeight: '600' },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 2 },
  valor: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginTop: 32, lineHeight: 22 },
});
