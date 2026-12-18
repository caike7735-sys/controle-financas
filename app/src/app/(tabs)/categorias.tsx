import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ComponentRef, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AvatarCategoria, SeletorAvatar } from '@/components/AvatarCategoria';
import { Cabecalho } from '@/components/Cabecalho';
import { Botao, cores, MensagemErro } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { formatarMoeda, paraCentavos } from '@/lib/formato';
import { mapaCoresCategorias } from '@/lib/resumos';
import type { Categoria } from '@/lib/types';

export default function Categorias() {
  const { categorias, transacoes, salvarCategoria } = useDados();
  const [nova, setNova] = useState('');
  const [icone, setIcone] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const campoRef = useRef<ComponentRef<typeof TextInput>>(null);
  const coresCat = useMemo(() => mapaCoresCategorias(categorias), [categorias]);

  // Total gasto (todas as datas) por categoria, para dar contexto na lista.
  const gastos = useMemo(() => {
    const m: Record<string, number> = {};
    for (const t of transacoes) {
      if (t.tipo === 'despesa' && t.categoria_id) m[t.categoria_id] = (m[t.categoria_id] ?? 0) + paraCentavos(t.valor);
    }
    return m;
  }, [transacoes]);

  function adicionar() {
    const falha = salvarCategoria(nova, undefined, icone);
    setErro(falha);
    if (!falha) {
      setNova('');
      setIcone(null);
    }
    setTimeout(() => campoRef.current?.focus(), 0); // mantém o foco para cadastrar várias seguidas
  }

  return (
    <View style={s.tela}>
      <Cabecalho titulo="Categorias" aoVoltar={() => (router.canGoBack() ? router.back() : router.navigate('/mais'))} />
      {/* Campo fora da lista: não é recriado quando a lista muda. */}
      <View style={[s.conteudo, { marginTop: -32 }]}>
        <View style={s.cartaoNova}>
          <Text style={s.tituloCartao}>Nova categoria</Text>
          <View style={s.linha}>
            <TextInput
              ref={campoRef}
              value={nova}
              onChangeText={setNova}
              placeholder="Ex.: Mercado, Lazer"
              placeholderTextColor={cores.textoSuave}
              maxLength={100}
              onSubmitEditing={adicionar}
              submitBehavior="submit"
              style={[s.input, { flex: 1 }]}
            />
            <Botao titulo="Adicionar" onPress={adicionar} estilo={{ marginLeft: 8 }} />
          </View>
          <SeletorAvatar valor={icone} aoMudar={setIcone} />
          <MensagemErro texto={erro} />
        </View>
      </View>
      <FlatList
        data={categorias}
        keyExtractor={(c) => c.id}
        contentContainerStyle={[s.conteudo, { paddingBottom: 40 }]}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <ItemCategoria categoria={item} cor={coresCat[item.id]} gasto={gastos[item.id] ?? 0} />
        )}
        ListEmptyComponent={<Text style={s.vazio}>Nenhuma categoria ainda.</Text>}
      />
    </View>
  );
}

function ItemCategoria({ categoria, cor, gasto }: { categoria: Categoria; cor: string; gasto: number }) {
  const { salvarCategoria, excluirCategoria } = useDados();
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(categoria.nome);
  const [icone, setIcone] = useState<string | null>(categoria.icone ?? null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);

  function salvar() {
    const falha = salvarCategoria(nome, categoria.id, icone);
    setErro(falha);
    if (!falha) setEditando(false);
  }

  function editar() {
    setNome(categoria.nome);
    setIcone(categoria.icone ?? null);
    setErro(null);
    setConfirmar(false);
    setEditando(true);
  }

  function cancelar() {
    setErro(null);
    setEditando(false);
  }

  function excluir() {
    if (!confirmar) {
      setConfirmar(true);
      setTimeout(() => setConfirmar(false), 5000);
      return;
    }
    excluirCategoria(categoria.id);
  }

  return (
    <View style={s.item}>
      {editando ? (
        <>
          <View style={s.linha}>
            <TextInput
              value={nome}
              onChangeText={setNome}
              autoFocus
              maxLength={100}
              onSubmitEditing={salvar}
              style={[s.input, { flex: 1 }]}
            />
            <Botao titulo="Salvar" onPress={salvar} estilo={{ marginLeft: 8 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancelar edição"
              onPress={cancelar}
              hitSlop={8}
              style={s.acao}
            >
              <Ionicons name="close" size={22} color={cores.textoSuave} />
            </Pressable>
          </View>
          <SeletorAvatar valor={icone} aoMudar={setIcone} />
          <MensagemErro texto={erro} />
        </>
      ) : (
        <View style={s.linha}>
          <View style={s.icone}>
            <AvatarCategoria icone={categoria.icone} cor={cor} />
          </View>
          <Pressable accessibilityRole="button" style={{ flex: 1 }} onPress={editar}>
            <Text style={s.nome}>{categoria.nome}</Text>
            <Text style={s.sub}>{gasto ? `Gasto total: ${formatarMoeda(gasto)}` : 'Sem gastos ainda'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Editar ${categoria.nome}`}
            onPress={editar}
            hitSlop={8}
            style={s.acao}
          >
            <Ionicons name="create-outline" size={20} color={cores.primaria} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Excluir ${categoria.nome}`}
            onPress={excluir}
            hitSlop={8}
            style={s.acao}
          >
            {confirmar ? (
              <Text style={s.confirmar}>Confirmar</Text>
            ) : (
              <Ionicons name="trash-outline" size={20} color={cores.despesa} />
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

const sombra = {
  shadowColor: '#0F172A',
  shadowOpacity: 0.06,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
} as const;

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  conteudo: { paddingHorizontal: 14, maxWidth: 680, width: '100%', alignSelf: 'center' },
  cartaoNova: {
    backgroundColor: cores.cartao,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    ...sombra,
  },
  tituloCartao: { fontSize: 15, fontWeight: '700', color: cores.texto, marginBottom: 8 },
  linha: { flexDirection: 'row', alignItems: 'center' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: cores.texto,
    backgroundColor: cores.cartao,
  },
  item: { backgroundColor: cores.cartao, borderRadius: 14, padding: 12, marginBottom: 8, ...sombra },
  icone: { marginRight: 12 },
  nome: { fontSize: 15, color: cores.texto, fontWeight: '600' },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 2 },
  acao: { minWidth: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  confirmar: { color: cores.despesa, fontSize: 14, fontWeight: '700' },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginTop: 24 },
});
