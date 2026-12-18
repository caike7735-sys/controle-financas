import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Carregando, Cartao, Chip, cores } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { agruparPessoas, chavePessoa, rotuloTipoDivida, SINAL, TIPOS_DIVIDA } from '@/lib/dividas';
import { formatarMoeda, isoParaBr, paraCentavos } from '@/lib/formato';

export default function TelaPessoa() {
  const { nome = '' } = useLocalSearchParams<{ nome?: string }>();
  const { pronto, dividas } = useDados();
  const pessoa = useMemo(() => agruparPessoas(dividas).find((p) => p.chave === chavePessoa(nome)), [dividas, nome]);
  if (!pronto) return <Carregando />;

  const saldo = pessoa?.saldo ?? 0;
  const texto = saldo > 0 ? `${nome} te deve` : saldo < 0 ? `Você deve a ${nome}` : 'Tudo certo: liquidado';
  const cor = saldo > 0 ? cores.receita : saldo < 0 ? cores.despesa : cores.textoSuave;

  return (
    <>
      <Stack.Screen options={{ title: pessoa?.nome ?? nome }} />
      <FlatList
        data={pessoa?.movimentos ?? []}
        keyExtractor={(d) => d.id}
        contentContainerStyle={s.conteudo}
        ListHeaderComponent={
          <>
            <Cartao>
              <Text style={s.rotulo}>{texto}</Text>
              <Text style={[s.saldo, { color: cor }]}>{formatarMoeda(Math.abs(saldo))}</Text>
            </Cartao>
            <Text style={s.secao}>Registrar</Text>
            <View style={s.linha}>
              {TIPOS_DIVIDA.map((t) => (
                <Chip
                  key={t.tipo}
                  texto={t.rotulo}
                  ativo={false}
                  onPress={() =>
                    router.push({ pathname: '/divida', params: { pessoa: pessoa?.nome ?? nome, tipo: t.tipo } })
                  }
                />
              ))}
            </View>
            <Text style={s.secao}>Histórico</Text>
          </>
        }
        renderItem={({ item }) => {
          const sinal = SINAL[item.tipo];
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/divida', params: { id: item.id } })}
              style={({ pressed }) => [s.item, { opacity: pressed ? 0.85 : 1 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.tipo}>{rotuloTipoDivida(item.tipo)}</Text>
                <Text style={s.sub} numberOfLines={1}>
                  {isoParaBr(item.data)}
                  {item.descricao ? ` · ${item.descricao}` : ''}
                </Text>
              </View>
              <Text style={[s.valor, { color: sinal > 0 ? cores.receita : cores.despesa }]}>
                {sinal > 0 ? '+' : '−'} {formatarMoeda(paraCentavos(item.valor))}
              </Text>
            </Pressable>
          );
        }}
        ListEmptyComponent={<Text style={s.vazio}>Nenhum registro com essa pessoa.</Text>}
      />
    </>
  );
}

const s = StyleSheet.create({
  conteudo: { padding: 14, paddingBottom: 40, maxWidth: 680, width: '100%', alignSelf: 'center' },
  rotulo: { fontSize: 14, color: cores.textoSuave, fontWeight: '600' },
  saldo: { fontSize: 30, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  secao: {
    fontSize: 13,
    color: cores.textoSuave,
    fontWeight: '700',
    marginBottom: 8,
    marginLeft: 4,
    textTransform: 'uppercase',
  },
  linha: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: cores.cartao,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  tipo: { fontSize: 15, color: cores.texto, fontWeight: '600' },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 2 },
  valor: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginTop: 24 },
});
