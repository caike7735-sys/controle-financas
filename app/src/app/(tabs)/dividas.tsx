import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BotaoAdicionar } from '@/components/BotaoAdicionar';
import { Cabecalho } from '@/components/Cabecalho';
import { Carregando, Cartao, cores } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { agruparPessoas, Pessoa } from '@/lib/dividas';
import { formatarMoeda } from '@/lib/formato';

export default function Dividas() {
  const { pronto, dividas } = useDados();
  const pessoas = useMemo(() => agruparPessoas(dividas), [dividas]);
  const aReceber = pessoas.reduce((n, p) => n + Math.max(p.saldo, 0), 0);
  const aPagar = pessoas.reduce((n, p) => n + Math.max(-p.saldo, 0), 0);

  return (
    <View style={s.tela}>
      <Cabecalho titulo="Dívidas" />
      {!pronto ? (
        <Carregando />
      ) : (
        <FlatList
          data={pessoas}
          keyExtractor={(p) => p.chave}
          style={s.lista}
          contentContainerStyle={s.conteudo}
          ListHeaderComponent={
            <Cartao estilo={s.resumo}>
              <View style={{ flex: 1 }}>
                <Text style={s.rotulo}>A receber</Text>
                <Text style={[s.total, { color: cores.receita }]}>{formatarMoeda(aReceber)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.rotulo}>A pagar</Text>
                <Text style={[s.total, { color: cores.despesa }]}>{formatarMoeda(aPagar)}</Text>
              </View>
            </Cartao>
          }
          renderItem={({ item }) => <ItemPessoa pessoa={item} />}
          ListEmptyComponent={
            <Text style={s.vazio}>
              Nenhuma dívida ainda.{'\n'}Toque em + para registrar um empréstimo ou algo que você deve.
            </Text>
          }
        />
      )}
      <BotaoAdicionar rota="/divida" rotulo="Nova dívida" />
    </View>
  );
}

function ItemPessoa({ pessoa }: { pessoa: Pessoa }) {
  const { saldo } = pessoa;
  const situacao = saldo > 0 ? 'Te deve' : saldo < 0 ? 'Você deve' : 'Liquidado';
  const cor = saldo > 0 ? cores.receita : saldo < 0 ? cores.despesa : cores.textoSuave;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/pessoa', params: { nome: pessoa.nome } })}
      style={({ pressed }) => [s.item, { opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={s.icone}>
        <Ionicons name="person" size={20} color={cores.primaria} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.nome} numberOfLines={1}>
          {pessoa.nome}
        </Text>
        <Text style={s.sub}>{situacao}</Text>
      </View>
      <Text style={[s.valor, { color: cor }]}>{saldo ? formatarMoeda(Math.abs(saldo)) : '✓'}</Text>
      <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  lista: { marginTop: -32 },
  conteudo: { paddingHorizontal: 14, paddingBottom: 96, maxWidth: 680, width: '100%', alignSelf: 'center' },
  resumo: { flexDirection: 'row' },
  rotulo: { fontSize: 13, color: cores.textoSuave, fontWeight: '600' },
  total: { fontSize: 20, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: cores.cartao,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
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
  valor: { fontSize: 15, fontWeight: '700', marginRight: 6, fontVariant: ['tabular-nums'] },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginTop: 32, lineHeight: 22 },
});
