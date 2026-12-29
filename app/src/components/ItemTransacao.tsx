import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { mesCurto, rotuloAtraso, separarAtraso } from '@/lib/assinaturas';
import { dataIso, formatarMoeda, isoParaBr, paraCentavos } from '@/lib/formato';
import type { Transacao } from '@/lib/types';
import { cores } from './ui';

export function ItemTransacao({
  t,
  nomeCategoria,
  corCategoria,
  aoAlternarPaga,
}: {
  t: Transacao;
  nomeCategoria?: string;
  corCategoria?: string;
  /** Mostra a caixinha "paga" (despesas extras, no Extrato). */
  aoAlternarPaga?: () => void;
}) {
  const receita = t.tipo === 'receita';
  const paga = !receita && !!t.paga;
  // Despesa que veio de outro mês: o aviso sai do título e vira rótulo.
  const { nome, mes: mesAtraso } = receita ? { nome: t.descricao, mes: null } : separarAtraso(t.descricao);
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
          {nome}
        </Text>
        <Text style={s.sub} numberOfLines={1}>
          {[nomeCategoria ?? 'Sem categoria', isoParaBr(t.data)].join(' · ')}
        </Text>
        {paga && <Text style={s.paga}>{mesAtraso ? `Paga · era de ${mesCurto(mesAtraso)}` : 'Paga'}</Text>}
        {!paga && (mesAtraso || aoAlternarPaga) && (
          <Text style={[s.paga, { color: cores.despesa }]}>
            {mesAtraso ? rotuloAtraso(mesAtraso, dataIso().slice(0, 7)) : 'Não paga'}
          </Text>
        )}
      </View>
      <Text style={[s.valor, { color: receita ? cores.receita : cores.despesa }]}>
        {receita ? '+' : '−'} {formatarMoeda(paraCentavos(t.valor))}
      </Text>
      {aoAlternarPaga && (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: paga }}
          accessibilityLabel={`${paga ? 'Desmarcar' : 'Marcar'} como paga: ${t.descricao}`}
          onPress={aoAlternarPaga}
          style={({ pressed }) => [s.check, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Ionicons
            name={paga ? 'checkmark-circle' : 'ellipse-outline'}
            size={26}
            color={paga ? cores.receita : cores.textoSuave}
          />
        </Pressable>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 10 },
  icone: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  titulo: { fontSize: 15, color: cores.texto, fontWeight: '600' },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 2 },
  paga: { fontSize: 12, color: cores.receita, fontWeight: '600', marginTop: 2 },
  check: { width: 44, height: 44, marginVertical: -4, marginRight: -6, alignItems: 'center', justifyContent: 'center' },
  valor: { fontSize: 15, fontWeight: '700', marginLeft: 10, fontVariant: ['tabular-nums'] },
});
