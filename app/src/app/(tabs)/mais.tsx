import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Cabecalho } from '@/components/Cabecalho';
import { Chip, cores } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useDados } from '@/contexts/DadosContext';
import { temaAtual, trocarTema } from '@/lib/tema';

type NomeIcone = keyof typeof Ionicons.glyphMap;

export default function Mais() {
  const { sessao } = useAuth();
  const { assinaturas, categorias } = useDados();

  return (
    <View style={s.tela}>
      <Cabecalho titulo="Mais" />
      <ScrollView style={s.lista} contentContainerStyle={s.conteudo}>
        <View style={s.grupo}>
          <Item
            icone="repeat"
            titulo="Contas e receitas fixas"
            sub={`${assinaturas.length} cadastrado(s) · lançados todo mês`}
            rota="/fixos"
          />
          <Item
            icone="pricetags"
            titulo="Categorias"
            sub={`${categorias.length} categoria(s)`}
            rota="/categorias"
            ultimo
          />
        </View>

        <View style={[s.grupo, s.tema]}>
          <View style={s.linha}>
            <View style={s.icone}>
              <Ionicons name={temaAtual === 'escuro' ? 'moon' : 'sunny'} size={20} color={cores.primaria} />
            </View>
            <Text style={[s.titulo, { flex: 1 }]}>Tema</Text>
          </View>
          <View style={[s.linha, { marginTop: 10, flexWrap: 'wrap' }]}>
            <Chip
              texto="Claro"
              ativo={temaAtual === 'claro'}
              onPress={() => temaAtual !== 'claro' && trocarTema('claro')}
            />
            <Chip
              texto="Escuro"
              ativo={temaAtual === 'escuro'}
              onPress={() => temaAtual !== 'escuro' && trocarTema('escuro')}
            />
          </View>
        </View>

        {sessao && (
          <Text style={s.conta}>
            Conectado como {sessao.usuario.nome} ({sessao.usuario.email})
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

function Item({
  icone,
  titulo,
  sub,
  rota,
  ultimo,
}: {
  icone: NomeIcone;
  titulo: string;
  sub: string;
  rota: Href;
  ultimo?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(rota)}
      style={({ pressed }) => [s.linha, s.item, !ultimo && s.divisor, { opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={s.icone}>
        <Ionicons name={icone} size={20} color={cores.primaria} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.titulo}>{titulo}</Text>
        <Text style={s.sub}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  lista: { marginTop: -32 },
  conteudo: { paddingHorizontal: 14, paddingBottom: 40, maxWidth: 680, width: '100%', alignSelf: 'center' },
  grupo: { backgroundColor: cores.cartao, borderRadius: 18, marginBottom: 14, paddingHorizontal: 14 },
  tema: { paddingVertical: 14, paddingBottom: 6 },
  linha: { flexDirection: 'row', alignItems: 'center' },
  item: { paddingVertical: 14 },
  divisor: { borderBottomWidth: 1, borderBottomColor: cores.borda },
  icone: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: cores.primariaClara,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  titulo: { fontSize: 16, color: cores.texto, fontWeight: '600' },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 2 },
  conta: { fontSize: 12, color: cores.textoSuave, textAlign: 'center', marginTop: 8 },
});
