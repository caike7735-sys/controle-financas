import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Botao, BotaoExcluir, Campo, CampoValor, Carregando, Chip, cores, MensagemErro } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { agruparPessoas, chavePessoa, SINAL, TIPOS_DIVIDA } from '@/lib/dividas';
import { brParaIso, centavosParaValor, dataIso, isoParaBr, mascararData, paraCentavos } from '@/lib/formato';
import { voltar } from '@/lib/navegacao';
import type { Divida, TipoDivida } from '@/lib/types';

export default function TelaDivida() {
  const { id, pessoa, tipo } = useLocalSearchParams<{ id?: string; pessoa?: string; tipo?: TipoDivida }>();
  const { pronto, dividas } = useDados();
  if (!pronto) return <Carregando />;
  const existente = id ? dividas.find((d) => d.id === id) : undefined;
  return <Formulario key={id ?? 'nova'} existente={existente} pessoaInicial={pessoa} tipoInicial={tipo} />;
}

function Formulario({ existente, pessoaInicial, tipoInicial }: {
  existente?: Divida; pessoaInicial?: string; tipoInicial?: TipoDivida;
}) {
  const { dividas, salvar, excluir } = useDados();
  const [tipo, setTipo] = useState<TipoDivida>(
    existente?.tipo ?? (TIPOS_DIVIDA.some((t) => t.tipo === tipoInicial) ? tipoInicial! : 'emprestei'),
  );
  const [pessoa, setPessoa] = useState(existente?.pessoa ?? pessoaInicial ?? '');
  const [centavos, setCentavos] = useState(existente ? paraCentavos(existente.valor) : 0);
  const [descricao, setDescricao] = useState(existente?.descricao ?? '');
  const [data, setData] = useState(isoParaBr(existente?.data ?? dataIso()));
  const [erro, setErro] = useState<string | null>(null);
  const nomes = useMemo(() => agruparPessoas(dividas).map((p) => p.nome), [dividas]);

  function gravar() {
    const iso = brParaIso(data);
    if (!pessoa.trim()) return setErro('Informe a pessoa');
    if (centavos <= 0) return setErro('Informe um valor maior que zero');
    if (!iso) return setErro('Data inválida (use DD/MM/AAAA)');
    // Usa a grafia já existente do nome (ex.: "mae" → "Mae") para agrupar certo.
    const nome = nomes.find((n) => chavePessoa(n) === chavePessoa(pessoa)) ?? pessoa.trim();
    salvar('dividas', { tipo, pessoa: nome, valor: centavosParaValor(centavos), descricao: descricao.trim(), data: iso }, existente?.id);
    voltar('/dividas');
  }

  const dica = TIPOS_DIVIDA.find((t) => t.tipo === tipo)?.dica;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: existente ? 'Editar dívida' : 'Nova dívida' }} />
      <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
        <View style={s.linha}>
          {TIPOS_DIVIDA.map((t) => (
            <Chip
              key={t.tipo}
              texto={t.rotulo}
              ativo={tipo === t.tipo}
              onPress={() => setTipo(t.tipo)}
              cor={SINAL[t.tipo] > 0 ? cores.receita : cores.despesa}
            />
          ))}
        </View>
        <Text style={s.dica}>{dica}</Text>

        <Campo rotulo="Pessoa" value={pessoa} onChangeText={setPessoa} maxLength={100} placeholder="Ex.: Mãe" />
        {nomes.length > 0 && !existente && (
          <View style={[s.linha, { marginTop: -6 }]}>
            {nomes.slice(0, 8).map((n) => (
              <Chip key={n} texto={n} ativo={chavePessoa(n) === chavePessoa(pessoa)} onPress={() => setPessoa(n)} />
            ))}
          </View>
        )}

        <CampoValor centavos={centavos} onChange={setCentavos} cor={SINAL[tipo] > 0 ? cores.receita : cores.despesa} />
        <Campo rotulo="Descrição (opcional)" value={descricao} onChangeText={setDescricao} maxLength={200} placeholder="Ex.: Conserto do carro" />
        <Campo
          rotulo="Data"
          value={data}
          onChangeText={(t) => setData(mascararData(t))}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="DD/MM/AAAA"
          maxLength={10}
        />

        <MensagemErro texto={erro} />
        <Botao titulo="Salvar" onPress={gravar} estilo={{ marginTop: 8 }} />
        {existente && (
          <BotaoExcluir
            onConfirmar={() => {
              excluir('dividas', existente.id);
              voltar('/dividas');
            }}
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  conteudo: { padding: 16, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  linha: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  dica: { fontSize: 13, color: cores.textoSuave, marginBottom: 14, marginTop: -2 },
});
