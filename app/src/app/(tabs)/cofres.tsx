import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BotaoAdicionar } from '@/components/BotaoAdicionar';
import { Cabecalho } from '@/components/Cabecalho';
import { BarraProgresso, Carregando, Cartao, cores } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { progresso, saldosDosCofres } from '@/lib/cofres';
import { formatarMoeda, paraCentavos } from '@/lib/formato';
import type { Cofre } from '@/lib/types';

export default function Cofres() {
  const { pronto, cofres, movimentos_cofre } = useDados();
  const saldos = useMemo(() => saldosDosCofres(movimentos_cofre), [movimentos_cofre]);
  const ordenados = useMemo(() => [...cofres].sort((a, b) => a.nome.localeCompare(b.nome)), [cofres]);
  const total = cofres.reduce((n, c) => n + (saldos[c.id] ?? 0), 0);

  return (
    <View style={s.tela}>
      <Cabecalho titulo="Cofres" />
      {!pronto ? (
        <Carregando />
      ) : (
        <FlatList
          data={ordenados}
          keyExtractor={(c) => c.id}
          style={s.lista}
          contentContainerStyle={s.conteudo}
          ListHeaderComponent={
            <Cartao>
              <Text style={s.rotulo}>Total guardado</Text>
              <Text style={s.total}>{formatarMoeda(total)}</Text>
            </Cartao>
          }
          renderItem={({ item }) => <ItemCofre cofre={item} saldo={saldos[item.id] ?? 0} />}
          ListEmptyComponent={
            <Text style={s.vazio}>
              Nenhum cofre ainda.{'\n'}Toque em + para criar um (ex.: Viagem, Reserva de emergência).
            </Text>
          }
        />
      )}
      <BotaoAdicionar rota="/cofre" rotulo="Novo cofre" />
    </View>
  );
}

function ItemCofre({ cofre, saldo }: { cofre: Cofre; saldo: number }) {
  const p = progresso(saldo, cofre.meta);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/cofre', params: { id: cofre.id } })}
      style={({ pressed }) => [s.item, { opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={s.linha}>
        <View style={s.icone}>
          <Ionicons name="wallet" size={20} color={cores.primaria} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.nome} numberOfLines={1}>
            {cofre.nome}
          </Text>
          <Text style={s.sub}>{cofre.meta ? `Meta: ${formatarMoeda(paraCentavos(cofre.meta))}` : 'Sem meta'}</Text>
        </View>
        <Text style={s.valor}>{formatarMoeda(saldo)}</Text>
      </View>
      {p !== null && (
        <View style={{ marginTop: 10 }}>
          <BarraProgresso fracao={p} />
          <Text style={s.porcentagem}>{Math.floor(p * 100)}% da meta</Text>
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  lista: { marginTop: -32 },
  conteudo: { paddingHorizontal: 14, paddingBottom: 96, maxWidth: 680, width: '100%', alignSelf: 'center' },
  rotulo: { fontSize: 13, color: cores.textoSuave, fontWeight: '600' },
  total: { fontSize: 26, fontWeight: '800', marginTop: 4, color: cores.texto, fontVariant: ['tabular-nums'] },
  item: { backgroundColor: cores.cartao, borderRadius: 14, padding: 12, marginBottom: 8 },
  linha: { flexDirection: 'row', alignItems: 'center' },
  icone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: cores.primariaClara,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  nome: { fontSize: 16, color: cores.texto, fontWeight: '600' },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 2 },
  valor: { fontSize: 15, fontWeight: '700', color: cores.texto, fontVariant: ['tabular-nums'] },
  porcentagem: { fontSize: 12, color: cores.textoSuave, marginTop: 4 },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginTop: 32, lineHeight: 22 },
});
