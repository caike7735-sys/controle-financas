import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Cabecalho } from '@/components/Cabecalho';
import { Chip, cores, MensagemErro } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useDados } from '@/contexts/DadosContext';
import { compartilharCsv } from '@/lib/compartilhar';
import { montarCsv } from '@/lib/exportar';
import { dataIso } from '@/lib/formato';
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

        <Exportar />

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

/** Lançamentos em planilha (CSV): compartilha no celular, baixa no computador. Funciona sem internet. */
function Exportar() {
  const { pronto, transacoes, categorias, assinaturas } = useDados();
  const [erro, setErro] = useState<string | null>(null);

  async function exportar(tudo: boolean) {
    const hoje = dataIso();
    const mes = hoje.slice(0, 7);
    const csv = montarCsv({ transacoes, categorias, assinaturas }, mes, tudo ? null : mes);
    if (!csv) return setErro(tudo ? 'Nenhum lançamento para exportar' : 'Nenhum lançamento neste mês');
    setErro(null);
    try {
      await compartilharCsv(`financas-${tudo ? `tudo-${hoje}` : mes}.csv`, csv);
    } catch {
      setErro('Não foi possível gerar a planilha. Tente de novo');
    }
  }

  return (
    <View style={[s.grupo, s.tema]}>
      <View style={s.linha}>
        <View style={s.icone}>
          <Ionicons name="download-outline" size={20} color={cores.primaria} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.titulo}>Exportar para planilha</Text>
          <Text style={s.sub}>Receitas e despesas, para Excel ou Google Planilhas</Text>
        </View>
      </View>
      <View style={[s.linha, { marginTop: 10, flexWrap: 'wrap' }]}>
        <Chip texto="Este mês" ativo={false} onPress={() => pronto && exportar(false)} />
        <Chip texto="Tudo" ativo={false} onPress={() => pronto && exportar(true)} />
      </View>
      <MensagemErro texto={erro} />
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
