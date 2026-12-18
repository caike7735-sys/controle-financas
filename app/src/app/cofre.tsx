import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  BarraProgresso,
  Botao,
  BotaoExcluir,
  Campo,
  CampoValor,
  Carregando,
  Cartao,
  cores,
  MensagemErro,
} from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { progresso, saldosDosCofres } from '@/lib/cofres';
import { centavosParaValor, dataIso, formatarMoeda, isoParaBr, paraCentavos } from '@/lib/formato';
import { voltar } from '@/lib/navegacao';
import type { Cofre, MovimentoCofre } from '@/lib/types';

export default function TelaCofre() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { pronto, cofres } = useDados();
  if (!pronto) return <Carregando />;
  const cofre = id ? cofres.find((c) => c.id === id) : undefined;
  return cofre ? <Detalhe key={cofre.id} cofre={cofre} /> : <EditarCofre key="novo" />;
}

/** Criação (sem `cofre`) ou edição de nome/meta. */
function EditarCofre({ cofre, aoSalvar }: { cofre?: Cofre; aoSalvar?: () => void }) {
  const { salvar } = useDados();
  const [nome, setNome] = useState(cofre?.nome ?? '');
  const [meta, setMeta] = useState(cofre?.meta ? paraCentavos(cofre.meta) : 0);
  const [erro, setErro] = useState<string | null>(null);

  function gravar() {
    if (!nome.trim()) return setErro('Informe o nome do cofre');
    const novoId = salvar('cofres', { nome: nome.trim(), meta: meta > 0 ? centavosParaValor(meta) : null }, cofre?.id);
    if (cofre) aoSalvar?.();
    else router.replace({ pathname: '/cofre', params: { id: novoId } });
  }

  const conteudo = (
    <>
      <Campo
        rotulo="Nome"
        value={nome}
        onChangeText={setNome}
        maxLength={100}
        placeholder="Ex.: Viagem"
        autoFocus={!cofre}
      />
      <CampoValor rotulo="Meta (opcional)" centavos={meta} onChange={setMeta} />
      <MensagemErro texto={erro} />
      <Botao titulo={cofre ? 'Salvar alterações' : 'Criar cofre'} onPress={gravar} />
    </>
  );
  if (cofre) return conteudo;
  return (
    <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Novo cofre' }} />
      {conteudo}
    </ScrollView>
  );
}

function Detalhe({ cofre }: { cofre: Cofre }) {
  const { movimentos_cofre, salvar, excluir } = useDados();
  const movimentos = useMemo(
    () =>
      movimentos_cofre
        .filter((m) => m.cofre_id === cofre.id)
        .sort((a, b) => b.data.localeCompare(a.data) || b.modificado_em.localeCompare(a.modificado_em)),
    [movimentos_cofre, cofre.id],
  );
  const saldo = saldosDosCofres(movimentos)[cofre.id] ?? 0;
  const p = progresso(saldo, cofre.meta);
  const [centavos, setCentavos] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);

  function movimentar(tipo: 'guardar' | 'retirar') {
    if (centavos <= 0) return setErro('Informe um valor maior que zero');
    if (tipo === 'retirar' && centavos > saldo) return setErro(`O cofre só tem ${formatarMoeda(saldo)}`);
    salvar('movimentos_cofre', { cofre_id: cofre.id, tipo, valor: centavosParaValor(centavos), data: dataIso() });
    setCentavos(0);
    setErro(null);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: cofre.nome }} />
      <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
        <Cartao>
          <Text style={s.rotulo}>Guardado</Text>
          <Text style={s.saldo}>{formatarMoeda(saldo)}</Text>
          {p !== null && cofre.meta && (
            <View style={{ marginTop: 10 }}>
              <BarraProgresso fracao={p} />
              <Text style={s.sub}>
                {Math.floor(p * 100)}% de {formatarMoeda(paraCentavos(cofre.meta))}
                {p < 1 ? ` · faltam ${formatarMoeda(paraCentavos(cofre.meta) - saldo)}` : ' · meta atingida! 🎉'}
              </Text>
            </View>
          )}
        </Cartao>

        <Cartao>
          <CampoValor centavos={centavos} onChange={setCentavos} />
          <MensagemErro texto={erro} />
          <View style={s.linha}>
            <Botao titulo="Guardar" onPress={() => movimentar('guardar')} estilo={{ flex: 1, marginRight: 8 }} />
            <Botao titulo="Retirar" variante="secundario" onPress={() => movimentar('retirar')} estilo={{ flex: 1 }} />
          </View>
        </Cartao>

        <Text style={s.secao}>Histórico</Text>
        {movimentos.length === 0 && <Text style={s.vazio}>Nenhum movimento ainda.</Text>}
        {movimentos.map((m) => (
          <ItemMovimento key={m.id} m={m} aoExcluir={() => excluir('movimentos_cofre', m.id)} />
        ))}

        <Text style={[s.secao, { marginTop: 16 }]}>Configurações do cofre</Text>
        {editando ? (
          <Cartao>
            <EditarCofre cofre={cofre} aoSalvar={() => setEditando(false)} />
          </Cartao>
        ) : (
          <Botao titulo="Editar nome ou meta" variante="secundario" onPress={() => setEditando(true)} />
        )}
        <BotaoExcluir
          titulo="Excluir cofre"
          onConfirmar={() => {
            excluir('cofres', cofre.id);
            voltar('/cofres');
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ItemMovimento({ m, aoExcluir }: { m: MovimentoCofre; aoExcluir: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const guardar = m.tipo === 'guardar';
  return (
    <View style={s.item}>
      <View style={{ flex: 1 }}>
        <Text style={s.tipo}>{guardar ? 'Guardado' : 'Retirado'}</Text>
        <Text style={s.sub}>{isoParaBr(m.data)}</Text>
      </View>
      <Text style={[s.valor, { color: guardar ? cores.receita : cores.despesa }]}>
        {guardar ? '+' : '−'} {formatarMoeda(paraCentavos(m.valor))}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Excluir movimento"
        hitSlop={8}
        style={s.excluir}
        onPress={() => {
          if (confirmar) return aoExcluir();
          setConfirmar(true);
          setTimeout(() => setConfirmar(false), 5000);
        }}
      >
        {confirmar ? (
          <Text style={s.confirmar}>Confirmar</Text>
        ) : (
          <Ionicons name="trash-outline" size={18} color={cores.textoSuave} />
        )}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  conteudo: { padding: 14, paddingBottom: 40, maxWidth: 680, width: '100%', alignSelf: 'center' },
  rotulo: { fontSize: 14, color: cores.textoSuave, fontWeight: '600' },
  saldo: { fontSize: 30, fontWeight: '800', marginTop: 4, color: cores.texto, fontVariant: ['tabular-nums'] },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 4 },
  linha: { flexDirection: 'row' },
  secao: {
    fontSize: 13,
    color: cores.textoSuave,
    fontWeight: '700',
    marginBottom: 8,
    marginLeft: 4,
    textTransform: 'uppercase',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: cores.cartao,
    borderRadius: 14,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 4,
    marginBottom: 8,
  },
  tipo: { fontSize: 15, color: cores.texto, fontWeight: '600' },
  valor: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  excluir: { minWidth: 44, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  confirmar: { color: cores.despesa, fontSize: 13, fontWeight: '700' },
  vazio: { color: cores.textoSuave, marginBottom: 8, marginLeft: 4 },
});
