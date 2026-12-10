import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Botao, BotaoExcluir, Campo, CampoValor, Carregando, Chip, cores, MensagemErro } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { numeroParcela, proximaOcorrencia, somarMeses } from '@/lib/assinaturas';
import { centavosParaValor, dataIso, formatarMoeda, isoParaBr, paraCentavos } from '@/lib/formato';
import { voltar } from '@/lib/navegacao';
import type { Assinatura, Tipo } from '@/lib/types';

export default function TelaFixo() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { pronto, assinaturas } = useDados();
  if (!pronto) return <Carregando />;
  const existente = id ? assinaturas.find((a) => a.id === id) : undefined;
  return <Formulario key={id ?? 'novo'} existente={existente} />;
}

function Formulario({ existente }: { existente?: Assinatura }) {
  const { categorias, salvar, excluir } = useDados();
  const [tipo, setTipo] = useState<Tipo>(existente?.tipo ?? 'despesa');
  const [centavos, setCentavos] = useState(existente ? paraCentavos(existente.valor) : 0);
  const [descricao, setDescricao] = useState(existente?.descricao ?? '');
  const [dia, setDia] = useState(existente ? String(existente.dia) : '');
  const [categoriaId, setCategoriaId] = useState<string | null>(existente?.categoria_id ?? null);
  const [ativa, setAtiva] = useState(existente?.ativa ?? true);
  const [parcelado, setParcelado] = useState(!!existente?.parcelas);
  const [totalParcelas, setTotalParcelas] = useState(existente?.parcelas ? String(existente.parcelas) : '');
  const [parcelaAtual, setParcelaAtual] = useState(
    existente?.parcelas ? String(numeroParcela(existente, existente.proximo)) : '1',
  );
  const [erro, setErro] = useState<string | null>(null);
  const totalNum = Number(totalParcelas);
  const atualNum = Number(parcelaAtual);
  const parcelasValidas =
    Number.isInteger(totalNum) && totalNum >= 1 && totalNum <= 360 &&
    Number.isInteger(atualNum) && atualNum >= 1 && atualNum <= totalNum;

  const diaNum = Number(dia);
  const diaValido = Number.isInteger(diaNum) && diaNum >= 1 && diaNum <= 31;

  /** Novo, dia alterado ou reativado: recalcula a partir de hoje (não lança meses passados). */
  function calcularProximo(): string {
    if (existente && existente.dia === diaNum && existente.ativa === ativa) return existente.proximo;
    return proximaOcorrencia(diaNum, dataIso());
  }

  function gravar() {
    if (centavos <= 0) return setErro('Informe um valor maior que zero');
    if (!descricao.trim()) return setErro('Informe uma descrição');
    if (!diaValido) return setErro('Informe o dia do mês (1 a 31)');
    if (parcelado && !parcelasValidas) return setErro('Parcelas: total de 1 a 360 e próxima parcela entre 1 e o total');
    const proximo = calcularProximo();
    salvar(
      'assinaturas',
      {
        tipo, valor: centavosParaValor(centavos), descricao: descricao.trim(), categoria_id: categoriaId,
        dia: diaNum, proximo, ativa, pago_mes: existente?.pago_mes ?? null,
        parcelas: parcelado ? totalNum : null,
        parcela_inicio: parcelado ? somarMeses(proximo.slice(0, 7), 1 - atualNum) : null,
      },
      existente?.id,
    );
    voltar('/fixos');
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: existente ? 'Editar gasto fixo' : 'Novo gasto fixo' }} />
      <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
        <View style={s.linha}>
          <Chip texto="Despesa" ativo={tipo === 'despesa'} onPress={() => setTipo('despesa')} cor={cores.despesa} />
          <Chip texto="Receita" ativo={tipo === 'receita'} onPress={() => setTipo('receita')} cor={cores.receita} />
        </View>

        <CampoValor centavos={centavos} onChange={setCentavos} cor={tipo === 'receita' ? cores.receita : cores.despesa} autoFocus={!existente} />
        <Campo rotulo="Descrição" value={descricao} onChangeText={setDescricao} maxLength={200} placeholder="Ex.: Netflix, Aluguel, Salário" />
        <Campo
          rotulo="Dia do mês"
          value={dia}
          onChangeText={(t) => setDia(t.replace(/\D/g, '').slice(0, 2))}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="1 a 31"
          maxLength={2}
        />
        {diaValido && ativa && (
          <Text style={s.dica}>
            Próximo lançamento: {isoParaBr(calcularProximo())}
            {diaNum > 28 ? ' (em meses mais curtos, no último dia)' : ''}
          </Text>
        )}

        <Text style={s.rotulo}>Duração</Text>
        <View style={s.linha}>
          <Chip texto="Todo mês" ativo={!parcelado} onPress={() => setParcelado(false)} />
          <Chip texto="Parcelado" ativo={parcelado} onPress={() => setParcelado(true)} />
        </View>
        {parcelado && (
          <>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Campo
                  rotulo="Total de parcelas"
                  value={totalParcelas}
                  onChangeText={(t) => setTotalParcelas(t.replace(/\D/g, '').slice(0, 3))}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  placeholder="Ex.: 10"
                  maxLength={3}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Campo
                  rotulo="Próxima parcela nº"
                  value={parcelaAtual}
                  onChangeText={(t) => setParcelaAtual(t.replace(/\D/g, '').slice(0, 3))}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  placeholder="1"
                  maxLength={3}
                />
              </View>
            </View>
            {parcelasValidas && diaValido && (
              <Text style={s.dica}>
                Faltam {totalNum - atualNum + 1} de {totalNum} ({formatarMoeda(centavos * (totalNum - atualNum + 1))}) · última em{' '}
                {mesBr(somarMeses(calcularProximo().slice(0, 7), totalNum - atualNum))}
              </Text>
            )}
          </>
        )}

        <Text style={s.rotulo}>Categoria</Text>
        <View style={s.linha}>
          <Chip texto="Nenhuma" ativo={categoriaId === null} onPress={() => setCategoriaId(null)} />
          {categorias.map((c) => (
            <Chip key={c.id} texto={c.nome} ativo={categoriaId === c.id} onPress={() => setCategoriaId(c.id)} />
          ))}
        </View>
        {categorias.length === 0 && (
          <Text style={s.link} onPress={() => router.push('/categorias')}>
            Você ainda não tem categorias. Toque aqui para criar.
          </Text>
        )}

        {existente && (
          <>
            <Text style={s.rotulo}>Situação</Text>
            <View style={s.linha}>
              <Chip texto="Ativo" ativo={ativa} onPress={() => setAtiva(true)} />
              <Chip texto="Pausado" ativo={!ativa} onPress={() => setAtiva(false)} />
            </View>
          </>
        )}

        <MensagemErro texto={erro} />
        <Botao titulo="Salvar" onPress={gravar} estilo={{ marginTop: 8 }} />
        {existente && (
          <BotaoExcluir
            onConfirmar={() => {
              excluir('assinaturas', existente.id);
              voltar('/fixos');
            }}
          />
        )}
        {existente && (
          <Text style={[s.dica, { marginTop: 12 }]}>
            Excluir ou pausar não apaga o que já foi lançado no extrato.
          </Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const mesBr = (mes: string) => `${mes.slice(5)}/${mes.slice(0, 4)}`;

const s = StyleSheet.create({
  conteudo: { padding: 16, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  linha: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  rotulo: { fontSize: 14, color: cores.textoSuave, marginBottom: 8, fontWeight: '500' },
  dica: { fontSize: 13, color: cores.textoSuave, marginTop: -6, marginBottom: 14 },
  link: { color: cores.primaria, fontSize: 14, marginBottom: 12 },
});
