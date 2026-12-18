import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatarMoeda, isoParaBr, paraCentavos } from '@/lib/formato';
import type { Transacao } from '@/lib/types';
import { cores } from './ui';

export function ItemTransacao({
  t,
  nomeCategoria,
  corCategoria,
}: {
  t: Transacao;
  nomeCategoria?: string;
  corCategoria?: string;
}) {
  const receita = t.tipo === 'receita';
  const cor = corCategoria ?? cores.neutroGrafico;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/transacao', params: { id: t.id } })}
      style={({ pressed }) => [s.item, pressed && { backgroundColor: cores.fundo }]}
    >
      <View style={[s.icone, { backgroundColor: `${cor}22` }]}>
        <Ionicons name={receita ? 'arrow-up' : 'arrow-down'} size={18} color={cor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.titulo} numberOfLines={1}>
          {t.descricao}
        </Text>
        <Text style={s.sub} numberOfLines={1}>
          {[nomeCategoria ?? 'Sem categoria', isoParaBr(t.data)].join(' · ')}
        </Text>
      </View>
      <Text style={[s.valor, { color: receita ? cores.receita : cores.despesa }]}>
        {receita ? '+' : '−'} {formatarMoeda(paraCentavos(t.valor))}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 10 },
  icone: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  titulo: { fontSize: 15, color: cores.texto, fontWeight: '600' },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 2 },
  valor: { fontSize: 15, fontWeight: '700', marginLeft: 10, fontVariant: ['tabular-nums'] },
});
