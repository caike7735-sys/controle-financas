import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BotaoAdicionar } from '@/components/BotaoAdicionar';
import { Cabecalho } from '@/components/Cabecalho';
import { BarraProgresso, Carregando, Cartao, cores } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { dataIso, formatarMoeda, isoParaBr, paraCentavos } from '@/lib/formato';
import { encerrada, numeroParcela, quitada } from '@/lib/assinaturas';
import type { Assinatura } from '@/lib/types';

export default function Fixos() {
  const { pronto, assinaturas } = useDados();
  const mesAtual = dataIso().slice(0, 7);
  const vale = (a: Assinatura) => a.ativa && !encerrada(a, mesAtual);
  const ordenadas = useMemo(
    () => [...assinaturas].sort((a, b) => Number(vale(b)) - Number(vale(a)) || a.dia - b.dia),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assinaturas, mesAtual],
  );
  const contas = assinaturas.filter((a) => vale(a) && a.tipo === 'despesa');
  const pagas = contas.filter((a) => a.pago_mes === mesAtual).length;
  const entradas = assinaturas.filter((a) => vale(a) && a.tipo === 'receita');
  const recebidas = entradas.filter((a) => a.pago_mes === mesAtual).length;
  // Quanto ainda falta cair este mês (receitas sem a caixinha "recebida" marcada).
  const somaCent = (lista: Assinatura[]) => lista.reduce((n, a) => n + paraCentavos(a.valor), 0);
  const totalReceber = somaCent(entradas);
  const faltaReceber = somaCent(entradas.filter((a) => a.pago_mes !== mesAtual));
  const total = (tipo: 'receita' | 'despesa') =>
    assinaturas.filter((a) => vale(a) && a.tipo === tipo).reduce((n, a) => n + paraCentavos(a.valor), 0);

  return (
    <View style={s.tela}>
      <Cabecalho titulo="Gastos fixos" aoVoltar={() => (router.canGoBack() ? router.back() : router.navigate('/mais'))} />
      {!pronto ? (
        <Carregando />
      ) : (
        <FlatList
          data={ordenadas}
          keyExtractor={(a) => a.id}
          style={s.lista}
          contentContainerStyle={s.conteudo}
          ListHeaderComponent={
            <Cartao>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rotulo}>Despesas fixas/mês</Text>
                  <Text style={[s.total, { color: cores.despesa }]}>{formatarMoeda(total('despesa'))}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.rotulo}>Receitas fixas/mês</Text>
                  <Text style={[s.total, { color: cores.receita }]}>{formatarMoeda(total('receita'))}</Text>
                </View>
              </View>
              {contas.length > 0 && (
                <Text style={s.pagas}>
                  Pagas este mês: <Text style={{ color: cores.receita }}>{pagas} de {contas.length}</Text>
                </Text>
              )}
              {entradas.length > 0 && (
                <View
                  style={s.falta}
                  accessibilityLabel={faltaReceber > 0
                    ? `Falta receber ${formatarMoeda(faltaReceber)}. Recebidas ${recebidas} de ${entradas.length}`
                    : 'Tudo recebido este mês'}
                >
                  <View style={s.faltaTopo}>
                    <Text style={s.rotulo}>Falta receber este mês</Text>
                    <Text style={s.faltaContagem}>{recebidas} de {entradas.length} recebidas</Text>
                  </View>
                  {faltaReceber > 0 ? (
                    <Text style={[s.total, { color: cores.texto }]}>{formatarMoeda(faltaReceber)}</Text>
                  ) : (
                    <Text style={[s.total, { color: cores.receita, fontSize: 17 }]}>✓ Tudo recebido este mês</Text>
                  )}
                  <View style={{ marginTop: 8 }}>
                    <BarraProgresso fracao={totalReceber ? (totalReceber - faltaReceber) / totalReceber : 0} />
                  </View>
                  <Text style={s.faltaSub}>
                    Já recebido: {formatarMoeda(totalReceber - faltaReceber)} de {formatarMoeda(totalReceber)} · marque a
                    caixinha de cada receita quando o dinheiro cair
                  </Text>
                </View>
              )}
              <Text style={s.explicacao}>
                Assinaturas, contas e salário: o app lança no extrato automaticamente todo mês, no dia escolhido.
              </Text>
            </Cartao>
          }
          renderItem={({ item }) => <ItemFixo a={item} mesAtual={mesAtual} />}
          ListEmptyComponent={<Text style={s.vazio}>Nenhum gasto fixo ainda.{'\n'}Toque em + para cadastrar (ex.: Netflix, aluguel).</Text>}
        />
      )}
      <BotaoAdicionar rota="/fixo" rotulo="Novo gasto fixo" />
    </View>
  );
}

function ItemFixo({ a, mesAtual }: { a: Assinatura; mesAtual: string }) {
  const { salvar } = useDados();
  const despesa = a.tipo === 'despesa';
  const fim = encerrada(a, mesAtual);
  const valendo = a.ativa && !fim;
  const n = numeroParcela(a, a.proximo);
  // Despesa: "paga"; receita: "recebida" (útil para quem recebe o salário em partes).
  const podePagar = valendo;
  const paga = podePagar && a.pago_mes === mesAtual;
  const marcado = despesa ? 'Paga este mês' : 'Recebida este mês';

  function alternarPago() {
    const { id, excluido, modificado_em, ...dados } = a;
    salvar('assinaturas', { ...dados, pago_mes: paga ? null : mesAtual }, id);
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/fixo', params: { id: a.id } })}
      style={({ pressed }) => [s.item, { opacity: pressed ? 0.85 : valendo ? 1 : 0.6 }]}
    >
      <View style={s.icone}>
        <Ionicons name="repeat" size={20} color={cores.primaria} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.nome} numberOfLines={1}>{a.descricao}</Text>
        <Text style={s.sub}>
          {!a.ativa
            ? 'Pausado'
            : fim
              ? `Quitado · ${a.parcelas} parcelas`
              : quitada(a)
                ? `Última parcela (${a.parcelas}/${a.parcelas}) lançada`
                : n !== null
                  ? `Parcela ${n} de ${a.parcelas} · ${isoParaBr(a.proximo)}`
                  : `Todo dia ${a.dia} · próximo: ${isoParaBr(a.proximo)}`}
        </Text>
        {paga && <Text style={s.paga}>{marcado}</Text>}
      </View>
      <Text style={[s.valor, { color: despesa ? cores.despesa : cores.receita }]}>
        {despesa ? '−' : '+'} {formatarMoeda(paraCentavos(a.valor))}
      </Text>
      {podePagar && (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: paga }}
          accessibilityLabel={`${paga ? 'Desmarcar' : 'Marcar'} como ${despesa ? 'paga' : 'recebida'}`}
          onPress={alternarPago}
          hitSlop={10}
          style={({ pressed }) => [s.check, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Ionicons
            name={paga ? 'checkmark-circle' : 'ellipse-outline'}
            size={22}
            color={paga ? cores.receita : cores.textoSuave}
          />
        </Pressable>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  lista: { marginTop: -32 },
  conteudo: { paddingHorizontal: 14, paddingBottom: 96, maxWidth: 680, width: '100%', alignSelf: 'center' },
  rotulo: { fontSize: 13, color: cores.textoSuave, fontWeight: '600' },
  total: { fontSize: 20, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  falta: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: cores.borda },
  faltaTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  faltaContagem: { fontSize: 12, color: cores.receita, fontWeight: '700' },
  faltaSub: { fontSize: 12, color: cores.textoSuave, marginTop: 6, lineHeight: 17 },
  explicacao: { fontSize: 12, color: cores.textoSuave, marginTop: 10, lineHeight: 17 },
  item: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: cores.cartao, borderRadius: 14,
    padding: 12, marginBottom: 8,
  },
  icone: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: cores.primariaClara,
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  nome: { fontSize: 16, color: cores.texto, fontWeight: '600' },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 2 },
  valor: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pagas: { fontSize: 13, color: cores.textoSuave, fontWeight: '600', marginTop: 10 },
  paga: { fontSize: 12, color: cores.receita, fontWeight: '600', marginTop: 2 },
  check: { marginLeft: 10 },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginTop: 32, lineHeight: 22 },
});
