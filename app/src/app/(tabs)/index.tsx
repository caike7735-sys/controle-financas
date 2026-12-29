import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BotaoAdicionar } from '@/components/BotaoAdicionar';
import { Cabecalho } from '@/components/Cabecalho';
import { GraficoRosca } from '@/components/GraficoRosca';
import { ItemTransacao } from '@/components/ItemTransacao';
import { Cartao, CartaoDestaque, Carregando, cores } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useDados } from '@/contexts/DadosContext';
import { useMes } from '@/contexts/MesContext';
import { idsContasFixas } from '@/lib/assinaturas';
import { dataIso, formatarMoeda } from '@/lib/formato';
import type { Tipo } from '@/lib/types';
import {
  fixosDoMes,
  noExtrato,
  fatiasFixos,
  mapaCoresCategorias,
  prefixoMes,
  totaisDoMes,
  type SituacaoFixos,
} from '@/lib/resumos';

export default function Inicio() {
  const { sessao } = useAuth();
  const { pronto, transacoes, categorias, assinaturas, obterTransacao } = useDados();
  const { ano, mes } = useMes();
  const prefixo = prefixoMes(ano, mes);

  const coresCat = useMemo(() => mapaCoresCategorias(categorias), [categorias]);
  const nomes = useMemo(() => Object.fromEntries(categorias.map((c) => [c.id, c.nome])), [categorias]);
  const hoje = dataIso().slice(0, 7);
  const idsFixas = useMemo(() => idsContasFixas(assinaturas, hoje), [assinaturas, hoje]);
  const totais = useMemo(() => totaisDoMes(transacoes, prefixo, idsFixas, hoje), [transacoes, prefixo, idsFixas, hoje]);
  const [lado, setLado] = useState<Tipo>('despesa'); // o que o gráfico mostra
  const fatias = useMemo(
    () => fatiasFixos(assinaturas, prefixo, categorias, lado),
    [assinaturas, prefixo, categorias, lado],
  );
  const mesAtual = prefixo === hoje;
  const situacao = useMemo(
    () => fixosDoMes(assinaturas, prefixo, hoje, obterTransacao),
    [assinaturas, prefixo, hoje, obterTransacao],
  );
  const previsto = totais.saldo + situacao.receber.falta - situacao.pagar.falta - totais.avulsasAbertas;
  const ultimas = useMemo(
    () =>
      transacoes
        .filter((t) => t.data.startsWith(prefixo) && noExtrato(t, idsFixas))
        .sort((a, b) => b.data.localeCompare(a.data) || b.modificado_em.localeCompare(a.modificado_em))
        .slice(0, 5),
    [transacoes, prefixo, idsFixas],
  );

  return (
    <View style={s.tela}>
      <Cabecalho comMes />
      {!pronto ? (
        <Carregando />
      ) : (
        <ScrollView style={s.rolagem} contentContainerStyle={s.conteudo}>
          <CartaoDestaque>
            <View style={s.linhaOla}>
              <Text style={[s.ola, { flex: 1 }]}>Olá, {sessao?.usuario.nome.split(' ')[0]} 👋</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Nova receita ou despesa do mês"
                onPress={() => router.push('/transacao')}
                hitSlop={8}
                style={({ pressed }) => [s.botaoMes, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="add" size={22} color="#FFFFFF" />
                <Text style={s.botaoMesTexto}>Lançar</Text>
              </Pressable>
            </View>
            <Text style={s.rotuloDestaque}>Saldo disponível</Text>
            <Text style={s.saldo}>{formatarMoeda(totais.saldo)}</Text>
            {totais.anterior !== 0 && (
              <View
                style={s.sobra}
                accessibilityLabel={`Veio do mês anterior: ${formatarMoeda(totais.anterior)}. Resultado deste mês: ${formatarMoeda(totais.saldoMes)}`}
              >
                <Ionicons name="return-down-forward" size={14} color="rgba(255,255,255,0.9)" />
                <Text style={s.sobraTexto}>{formatarMoeda(totais.anterior)} veio do mês anterior</Text>
              </View>
            )}
            {mesAtual && (
              <Text style={s.aviso}>
                {totais.saldo < 0 && situacao.receber.falta > 0 ? 'Você pagou antes de receber. ' : ''}
                {previsto < 0 ? 'Vai faltar ' : 'Vai sobrar '}
                <Text style={s.avisoValor}>{formatarMoeda(Math.abs(previsto))}</Text> no fim do mês.
              </Text>
            )}
            <View style={s.totais}>
              <Total
                icone="arrow-up"
                rotulo="Receitas extras"
                valor={totais.receitas - totais.recebidas}
                onPress={() => abrirExtrato('receita')}
              />
              <Total
                icone="arrow-down"
                rotulo="Despesas extras"
                valor={totais.avulsasAbertas}
                onPress={() => abrirExtrato('despesa')}
              />
            </View>
          </CartaoDestaque>

          <Cartao>
            <View style={s.linhaTitulo}>
              <Text style={s.tituloCartao}>Contas e receitas fixas</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/fixos')} hitSlop={8}>
                <Text style={s.link}>Ver todas</Text>
              </Pressable>
            </View>
            {prefixo >= hoje && (
              <View style={s.situacao}>
                <Situacao
                  titulo="A receber"
                  situacao={situacao.receber}
                  receita
                  onPress={() => abrirFixos('receita')}
                />
                <Situacao titulo="A pagar" situacao={situacao.pagar} onPress={() => abrirFixos('despesa')} />
              </View>
            )}
            <View style={s.lados} accessibilityRole="tablist">
              <Lado texto="Despesas" ativo={lado === 'despesa'} onPress={() => setLado('despesa')} />
              <Lado texto="Receitas" ativo={lado === 'receita'} onPress={() => setLado('receita')} />
            </View>
            {fatias.length ? (
              <GraficoRosca key={`${lado}-${prefixo}`} fatias={fatias} rotulo="Todo mês" />
            ) : (
              <Text style={s.vazio}>
                {lado === 'despesa' ? 'Nenhuma conta fixa' : 'Nenhuma receita fixa'} neste mês.{'\n'}Toque em “Novo
                fixo” para cadastrar.
              </Text>
            )}
          </Cartao>

          <Cartao>
            <View style={s.linhaTitulo}>
              <Text style={s.tituloCartao}>Últimas transações</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/extrato')} hitSlop={8}>
                <Text style={s.link}>Ver extrato</Text>
              </Pressable>
            </View>
            {ultimas.length ? (
              ultimas.map((t) => (
                <ItemTransacao
                  key={t.id}
                  t={t}
                  nomeCategoria={t.categoria_id ? nomes[t.categoria_id] : undefined}
                  corCategoria={t.categoria_id ? coresCat[t.categoria_id] : undefined}
                />
              ))
            ) : (
              <Text style={s.vazio}>Nenhuma transação neste mês.{'\n'}Toque em “Lançar” para adicionar.</Text>
            )}
          </Cartao>
        </ScrollView>
      )}
      <BotaoAdicionar rota="/fixo" rotulo="Nova conta ou receita fixa" texto="Novo fixo" />
    </View>
  );
}

type Filtro = 'receita' | 'despesa';

// `toque` muda sempre: a tela de destino aplica o filtro de novo mesmo se já estava aberta.
const abrirExtrato = (filtro: Filtro) =>
  router.navigate({ pathname: '/extrato', params: { filtro, toque: String(Date.now()) } });
const abrirFixos = (aba: 'receita' | 'despesa') =>
  router.push({ pathname: '/fixos', params: { aba, toque: String(Date.now()) } });

/** O que já entrou ou foi pago, sobre o cartão em degradê. */
function Total({
  icone,
  rotulo,
  valor,
  onPress,
}: {
  icone: 'arrow-up' | 'arrow-down';
  rotulo: string;
  valor: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${rotulo}: ${formatarMoeda(valor)}`}
      onPress={onPress}
      style={({ pressed }) => [s.total, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={s.totalTopo}>
        <Ionicons name={icone} size={14} color="#FFFFFF" />
        <Text style={s.totalRotulo}>{rotulo}</Text>
      </View>
      <Text style={s.totalValor}>{formatarMoeda(valor)}</Text>
    </Pressable>
  );
}

/** Quanto falta receber ou pagar dos fixos no mês e quantos já foram marcados; o toque leva para onde se marca. */
function Situacao({
  titulo,
  situacao: { falta, feitas, quantas },
  receita,
  onPress,
}: {
  titulo: string;
  situacao: SituacaoFixos;
  receita?: boolean;
  onPress: () => void;
}) {
  const feito = receita ? 'recebidas' : 'pagas';
  const cor = !falta ? cores.textoSuave : receita ? cores.receita : cores.despesa;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titulo}: ${formatarMoeda(falta)}. ${feitas} de ${quantas} ${feito}`}
      onPress={onPress}
      style={({ pressed }) => [s.situacaoItem, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={s.situacaoTopo}>
        <Text style={s.situacaoTitulo}>{titulo}</Text>
        <Ionicons name="chevron-forward" size={14} color={cores.textoSuave} />
      </View>
      <Text style={[s.situacaoValor, { color: cor }]}>{formatarMoeda(falta)}</Text>
      <Text style={s.situacaoContagem}>
        {feitas}/{quantas} {feito}
      </Text>
    </Pressable>
  );
}

/** Botão que escolhe o que o gráfico mostra. */
function Lado({ texto, ativo, onPress }: { texto: string; ativo: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: ativo }}
      onPress={onPress}
      style={[s.lado, ativo && { backgroundColor: cores.cartao }]}
    >
      <Text style={[s.ladoTexto, ativo && { color: cores.texto }]}>{texto}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  rolagem: { marginTop: -32 },
  conteudo: { paddingHorizontal: 14, paddingBottom: 96, maxWidth: 680, width: '100%', alignSelf: 'center' },
  ola: { fontSize: 15, color: 'rgba(255,255,255,0.9)' },
  linhaOla: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  botaoMesTexto: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  botaoMes: {
    flexDirection: 'row',
    gap: 2,
    paddingLeft: 10,
    paddingRight: 14,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  rotuloDestaque: { fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  saldo: { fontSize: 34, fontWeight: '800', color: '#FFFFFF', marginVertical: 4, fontVariant: ['tabular-nums'] },
  sobra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginBottom: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  sobraTexto: { fontSize: 12, color: '#FFFFFF', fontWeight: '600', fontVariant: ['tabular-nums'] },
  aviso: { fontSize: 13, lineHeight: 18, color: '#FFFFFF', marginTop: 4 },
  avisoValor: { fontWeight: '800', fontVariant: ['tabular-nums'] },
  situacao: { flexDirection: 'row', gap: 10, marginTop: 4 },
  situacaoItem: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: cores.fundo },
  situacaoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  situacaoTitulo: { fontSize: 13, fontWeight: '600', color: cores.texto },
  situacaoValor: { fontSize: 17, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  situacaoContagem: { fontSize: 12, color: cores.textoSuave, marginTop: 2, fontVariant: ['tabular-nums'] },
  lados: { flexDirection: 'row', marginTop: 14, padding: 3, borderRadius: 12, backgroundColor: cores.fundo },
  lado: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  ladoTexto: { fontSize: 14, fontWeight: '600', color: cores.textoSuave },
  totais: { flexDirection: 'row', gap: 10, marginTop: 12 },
  total: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  totalTopo: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  totalRotulo: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  totalValor: { fontSize: 18, fontWeight: '800', color: '#FFFFFF', marginTop: 4, fontVariant: ['tabular-nums'] },
  tituloCartao: { fontSize: 17, fontWeight: '700', color: cores.texto },
  linhaTitulo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  link: { color: cores.primaria, fontSize: 14, fontWeight: '600' },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginVertical: 20, lineHeight: 20 },
});
