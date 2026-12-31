import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CampoComAvatar } from '@/components/AvatarCategoria';
import { CampoData } from '@/components/CampoData';
import { Botao, BotaoExcluir, Campo, CampoValor, Carregando, Chip, cores, MensagemErro } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { comSufixo, dataNoMes, numeroParcela, proximaOcorrencia, somarMeses } from '@/lib/assinaturas';
import { centavosParaValor, dataIso, formatarMoeda, paraCentavos } from '@/lib/formato';
import { voltar } from '@/lib/navegacao';
import type { Assinatura, Tipo } from '@/lib/types';

export default function TelaFixo() {
  const { id, tipo } = useLocalSearchParams<{ id?: string; tipo?: string }>();
  const { pronto, assinaturas } = useDados();
  if (!pronto) return <Carregando />;
  const existente = id ? assinaturas.find((a) => a.id === id) : undefined;
  return (
    <Formulario key={id ?? 'novo'} existente={existente} tipoInicial={tipo === 'receita' ? 'receita' : 'despesa'} />
  );
}

function Formulario({ existente, tipoInicial }: { existente?: Assinatura; tipoInicial: Tipo }) {
  const { categorias, salvar, excluir } = useDados();
  const [tipo, setTipo] = useState<Tipo>(existente?.tipo ?? tipoInicial);
  const [centavos, setCentavos] = useState(existente ? paraCentavos(existente.valor) : 0);
  const [descricao, setDescricao] = useState(existente?.descricao ?? '');
  const hoje = dataIso();
  // Data do próximo lançamento (escolhida no calendário); o dia dela vira o "todo dia X".
  const [data, setData] = useState(() => {
    if (!existente) return hoje;
    return existente.proximo >= hoje ? existente.proximo : proximaOcorrencia(existente.dia, hoje);
  });
  const [emPartes, setEmPartes] = useState(false);
  const [partes, setPartes] = useState<Parte[]>([]);
  const [categoriaId, setCategoriaId] = useState<string | null>(existente?.categoria_id ?? null);
  const [icone, setIcone] = useState<string | null>(existente?.icone ?? null);
  const [parcelado, setParcelado] = useState(!!existente?.parcelas);
  const [totalParcelas, setTotalParcelas] = useState(existente?.parcelas ? String(existente.parcelas) : '');
  const [parcelaAtual, setParcelaAtual] = useState(
    existente?.parcelas ? String(numeroParcela(existente, existente.proximo)) : '1',
  );
  const [erro, setErro] = useState<string | null>(null);
  const totalNum = Number(totalParcelas);
  const atualNum = Number(parcelaAtual);
  const parcelasValidas =
    Number.isInteger(totalNum) &&
    totalNum >= 1 &&
    totalNum <= 360 &&
    Number.isInteger(atualNum) &&
    atualNum >= 1 &&
    atualNum <= totalNum;

  // Mantém o dia original (ex.: 31) quando a data não foi trocada (fev → 28).
  const diaNum = existente && data === existente.proximo ? existente.dia : Number(data.slice(8));
  const partesAtivas = tipo === 'receita' && !existente && emPartes;
  const totalPartes = partes.reduce((n, p) => n + p.centavos, 0);

  /** Data escolhida; se ficou no passado (ex.: fixo pausado), a próxima a partir de hoje. */
  function calcularProximo(d = data): string {
    return d >= hoje ? d : proximaOcorrencia(Number(d.slice(8)), hoje);
  }

  function ativarPartes(sim: boolean) {
    setEmPartes(sim);
    if (!sim || partes.length) return;
    // Sugestão inicial: 2 partes (a data escolhida e ~15 dias depois), valor dividido ao meio.
    const [a, m, d] = data.split('-').map(Number);
    const segunda = calcularProximo(d <= 15 ? dataNoMes(a, m - 1, d + 15) : dataNoMes(a, m, d - 15));
    const metade = Math.floor(centavos / 2);
    setPartes([
      { data, centavos: centavos - metade },
      { data: segunda, centavos: metade },
    ]);
  }

  function mudarParte(i: number, mudanca: Partial<Parte>) {
    setPartes((lista) => lista.map((p, j) => (j === i ? { ...p, ...mudanca } : p)));
  }

  function gravar() {
    if (partesAtivas) {
      const vazia = partes.findIndex((p) => p.centavos <= 0);
      if (vazia >= 0) return setErro(`Informe o valor da ${vazia + 1}ª parte`);
    } else if (centavos <= 0) return setErro('Informe um valor maior que zero');
    if (!descricao.trim()) return setErro('Informe uma descrição');
    if (parcelado && !parcelasValidas) return setErro('Parcelas: total de 1 a 360 e próxima parcela entre 1 e o total');
    // Em partes: cada parte vira um fixo próprio (com dia, valor e caixinha "recebida").
    const itens = partesAtivas
      ? partes.map((p, i) => ({
          data: p.data,
          centavos: p.centavos,
          nome: comSufixo(descricao.trim(), ` (${i + 1}ª parte)`),
        }))
      : [{ data, centavos, nome: descricao.trim() }];
    for (const item of itens) {
      const proximo = calcularProximo(item.data);
      const dia =
        itens.length > 1 || !existente || item.data !== existente.proximo ? Number(item.data.slice(8)) : diaNum;
      salvar(
        'assinaturas',
        {
          tipo,
          valor: centavosParaValor(item.centavos),
          descricao: item.nome,
          categoria_id: categoriaId,
          icone,
          dia,
          proximo,
          ativa: true,
          pago_mes: existente?.pago_mes ?? null,
          parcelas: parcelado ? totalNum : null,
          parcela_inicio: parcelado ? somarMeses(proximo.slice(0, 7), 1 - atualNum) : null,
        },
        existente?.id,
      );
    }
    voltar('/fixos');
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={{ title: `${existente ? 'Editar' : 'Nova'} ${tipo === 'receita' ? 'receita' : 'despesa'} fixa` }}
      />
      <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
        <View style={s.linha}>
          <Chip texto="Despesa" ativo={tipo === 'despesa'} onPress={() => setTipo('despesa')} cor={cores.despesa} />
          <Chip texto="Receita" ativo={tipo === 'receita'} onPress={() => setTipo('receita')} cor={cores.receita} />
        </View>

        {tipo === 'receita' && !existente && (
          <>
            <Text style={s.rotulo}>Como você recebe?</Text>
            <View style={s.linha}>
              <Chip texto="Tudo de uma vez" ativo={!emPartes} onPress={() => ativarPartes(false)} cor={cores.receita} />
              <Chip texto="Em partes" ativo={emPartes} onPress={() => ativarPartes(true)} cor={cores.receita} />
            </View>
            {emPartes && (
              <Text style={s.dica}>
                Para quem recebe o salário dividido (ex.: adiantamento + restante). Cada parte aparece na lista com uma
                caixinha para marcar quando cair.
              </Text>
            )}
          </>
        )}

        {partesAtivas ? (
          <>
            {partes.map((p, i) => (
              <View key={i} style={s.parte}>
                <View style={s.parteTopo}>
                  <Text style={s.parteTitulo}>{i + 1}ª parte</Text>
                  {partes.length > 2 && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remover ${i + 1}ª parte`}
                      onPress={() => setPartes((l) => l.filter((_, j) => j !== i))}
                      hitSlop={10}
                    >
                      <Ionicons name="trash-outline" size={20} color={cores.textoSuave} />
                    </Pressable>
                  )}
                </View>
                <CampoValor
                  centavos={p.centavos}
                  onChange={(c) => mudarParte(i, { centavos: c })}
                  cor={cores.receita}
                />
                <CampoData
                  rotulo="Data em que cai"
                  valor={p.data}
                  onChange={(d) => mudarParte(i, { data: d })}
                  minimo={hoje}
                  atalhos={false}
                  dica={`Todo dia ${Number(p.data.slice(8))}${Number(p.data.slice(8)) > 28 ? ' (em meses curtos, no último dia)' : ''}`}
                />
              </View>
            ))}
            {partes.length < 4 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setPartes((l) => [...l, { data: l[l.length - 1]?.data ?? data, centavos: 0 }])}
                style={({ pressed }) => [s.adicionarParte, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Ionicons name="add-circle-outline" size={20} color={cores.primaria} />
                <Text style={s.adicionarTexto}>Adicionar parte</Text>
              </Pressable>
            )}
            <Text style={s.totalPartes}>
              Total no mês: <Text style={{ color: cores.receita }}>{formatarMoeda(totalPartes)}</Text>
            </Text>
          </>
        ) : (
          <>
            <CampoValor
              centavos={centavos}
              onChange={setCentavos}
              cor={tipo === 'receita' ? cores.receita : cores.despesa}
              autoFocus={!existente}
            />
            <CampoData
              rotulo="Próximo lançamento"
              valor={data}
              onChange={setData}
              minimo={hoje}
              atalhos={false}
              dica={`${tipo === 'receita' ? 'Cai' : 'Lança no extrato'} todo dia ${diaNum}${diaNum > 28 ? ' (em meses curtos, no último dia)' : ''}`}
            />
          </>
        )}

        <CampoComAvatar
          rotulo="Descrição"
          value={descricao}
          onChangeText={setDescricao}
          maxLength={200}
          placeholder="Ex.: Netflix, Aluguel, Salário"
          icone={icone}
          aoMudarIcone={setIcone}
        />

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
            {parcelasValidas && !partesAtivas && (
              <Text style={s.dica}>
                Faltam {totalNum - atualNum + 1} de {totalNum} ({formatarMoeda(centavos * (totalNum - atualNum + 1))}) ·
                última em {mesBr(somarMeses(calcularProximo().slice(0, 7), totalNum - atualNum))}
              </Text>
            )}
          </>
        )}

        <Text style={s.rotulo}>Categoria (opcional)</Text>
        <View style={s.linha}>
          <Chip texto="Nenhuma" ativo={categoriaId === null} onPress={() => setCategoriaId(null)} />
          {categorias.map((c) => (
            <Chip
              key={c.id}
              texto={c.icone ? `${c.icone} ${c.nome}` : c.nome}
              ativo={categoriaId === c.id}
              onPress={() => setCategoriaId(c.id)}
            />
          ))}
        </View>
        {categorias.length === 0 && (
          <Text style={s.link} onPress={() => router.push('/categorias')}>
            Você ainda não tem categorias. Toque aqui para criar.
          </Text>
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
          <Text style={[s.dica, { marginTop: 12 }]}>Excluir não apaga o que já foi lançado no extrato.</Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface Parte {
  data: string; // "AAAA-MM-DD"
  centavos: number;
}

const mesBr = (mes: string) => `${mes.slice(5)}/${mes.slice(0, 4)}`;

const s = StyleSheet.create({
  conteudo: { padding: 16, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  linha: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  rotulo: { fontSize: 14, color: cores.textoSuave, marginBottom: 8, fontWeight: '500' },
  dica: { fontSize: 13, color: cores.textoSuave, marginTop: -6, marginBottom: 14 },
  link: { color: cores.primaria, fontSize: 14, marginBottom: 12 },
  parte: {
    backgroundColor: cores.cartao,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: cores.borda,
    padding: 12,
    paddingBottom: 0,
    marginBottom: 10,
  },
  parteTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  parteTitulo: { fontSize: 15, fontWeight: '700', color: cores.texto },
  adicionarParte: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: cores.primaria,
    marginBottom: 10,
  },
  adicionarTexto: { color: cores.primaria, fontSize: 15, fontWeight: '600' },
  totalPartes: { fontSize: 14, color: cores.textoSuave, fontWeight: '600', marginBottom: 16 },
});
