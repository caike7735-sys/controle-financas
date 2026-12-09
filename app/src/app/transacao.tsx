import { Href, router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Botao, Campo, Carregando, Chip, cores, MensagemErro } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import {
  brParaIso, centavosParaValor, dataIso, formatarCentavos, isoParaBr, mascararData, paraCentavos,
} from '@/lib/formato';
import type { Tipo, Transacao } from '@/lib/types';

const MAX_DIGITOS = 12; // limite da API: 9.999.999.999,99

function voltar() {
  if (router.canGoBack()) router.back();
  else router.replace('/' as Href); // início (grupo das abas)
}

export default function TelaTransacao() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { pronto, obterTransacao } = useDados();
  if (!pronto) return <Carregando />;
  const existente = id ? obterTransacao(id) : undefined;
  return <Formulario key={id ?? 'nova'} existente={existente} />;
}

function Formulario({ existente }: { existente?: Transacao }) {
  const { categorias, salvarTransacao, excluirTransacao } = useDados();
  const [tipo, setTipo] = useState<Tipo>(existente?.tipo ?? 'despesa');
  const [centavos, setCentavos] = useState(existente ? paraCentavos(existente.valor) : 0);
  const [descricao, setDescricao] = useState(existente?.descricao ?? '');
  const [data, setData] = useState(isoParaBr(existente?.data ?? dataIso()));
  const [categoriaId, setCategoriaId] = useState<string | null>(existente?.categoria_id ?? null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);

  function aoDigitarValor(texto: string) {
    const digitos = texto.replace(/\D/g, '').slice(0, MAX_DIGITOS);
    setCentavos(digitos ? parseInt(digitos, 10) : 0);
  }

  function salvar() {
    const iso = brParaIso(data);
    if (centavos <= 0) return setErro('Informe um valor maior que zero');
    if (!descricao.trim()) return setErro('Informe uma descrição');
    if (!iso) return setErro('Data inválida (use DD/MM/AAAA)');
    salvarTransacao(
      { tipo, valor: centavosParaValor(centavos), descricao: descricao.trim(), data: iso, categoria_id: categoriaId },
      existente?.id,
    );
    voltar();
  }

  function excluir() {
    if (!existente) return;
    if (!confirmarExclusao) {
      setConfirmarExclusao(true);
      return;
    }
    excluirTransacao(existente.id);
    voltar();
  }

  const corTipo = tipo === 'receita' ? cores.receita : cores.despesa;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: existente ? 'Editar transação' : 'Nova transação' }} />
      <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
        <View style={s.linha}>
          <Chip texto="Despesa" ativo={tipo === 'despesa'} onPress={() => setTipo('despesa')} cor={cores.despesa} />
          <Chip texto="Receita" ativo={tipo === 'receita'} onPress={() => setTipo('receita')} cor={cores.receita} />
        </View>

        <Campo
          rotulo="Valor (R$)"
          value={formatarCentavos(centavos)}
          onChangeText={aoDigitarValor}
          keyboardType="number-pad"
          inputMode="numeric"
          style={[s.valor, { color: corTipo }]}
          autoFocus={!existente}
        />
        <Campo rotulo="Descrição" value={descricao} onChangeText={setDescricao} maxLength={200} placeholder="Ex.: Mercado" />

        <Campo
          rotulo="Data"
          value={data}
          onChangeText={(t) => setData(mascararData(t))}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="DD/MM/AAAA"
          maxLength={10}
        />
        <View style={[s.linha, { marginTop: -6, marginBottom: 8 }]}>
          <Chip texto="Hoje" ativo={brParaIso(data) === dataIso()} onPress={() => setData(isoParaBr(dataIso()))} />
          <Chip texto="Ontem" ativo={brParaIso(data) === dataIso(-1)} onPress={() => setData(isoParaBr(dataIso(-1)))} />
        </View>

        <Text style={s.rotulo}>Categoria</Text>
        <View style={s.linha}>
          <Chip texto="Nenhuma" ativo={categoriaId === null} onPress={() => setCategoriaId(null)} />
          {categorias.map((c) => (
            <Chip key={c.id} texto={c.nome} ativo={categoriaId === c.id} onPress={() => setCategoriaId(c.id)} />
          ))}
        </View>
        {categorias.length === 0 && (
          <Text style={s.dica} onPress={() => router.push('/categorias')}>
            Você ainda não tem categorias. Toque aqui para criar.
          </Text>
        )}

        <MensagemErro texto={erro} />
        <Botao titulo="Salvar" onPress={salvar} estilo={{ marginTop: 8 }} />
        {existente && (
          <Botao
            titulo={confirmarExclusao ? 'Toque de novo para excluir' : 'Excluir'}
            variante={confirmarExclusao ? 'perigo' : 'secundario'}
            onPress={excluir}
            estilo={{ marginTop: 12 }}
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  conteudo: { padding: 16, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  linha: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  valor: { fontSize: 28, fontWeight: '700', minHeight: 60, fontVariant: ['tabular-nums'] },
  rotulo: { fontSize: 14, color: cores.textoSuave, marginBottom: 8, fontWeight: '500' },
  dica: { color: cores.primaria, fontSize: 14, marginBottom: 12 },
});
