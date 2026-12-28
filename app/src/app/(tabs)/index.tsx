import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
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
import {
  fixosEmAberto,
  noExtrato,
  resumoFixos,
  mapaCoresCategorias,
  prefixoMes,
  saldoVisivel,
  totaisDoMes,
} from '@/lib/resumos';

export default function Inicio() {
  const { sessao } = useAuth();
  const { pronto, transacoes, categorias, assinaturas, obterTransacao } = useDados();
  const { ano, mes } = useMes();
  const prefixo = prefixoMes(ano, mes);

  const coresCat = useMemo(() => mapaCoresCategorias(categorias), [categorias]);
  const nomes = useMemo(() => Object.fromEntries(categorias.map((c) => [c.id, c.nome])), [categorias]);
  const idsFixas = useMemo(() => idsContasFixas(assinaturas, dataIso().slice(0, 7)), [assinaturas]);
  const totais = useMemo(() => totaisDoMes(transacoes, prefixo, idsFixas), [transacoes, prefixo, idsFixas]);
  const fixos = useMemo(
    () => resumoFixos(assinaturas, prefixo, categorias, obterTransacao),
    [assinaturas, prefixo, categorias, obterTransacao],
  );
  const mesAtual = prefixo === dataIso().slice(0, 7);
  const emAberto = useMemo(
    () => fixosEmAberto(assinaturas, prefixo, obterTransacao),
    [assinaturas, prefixo, obterTransacao],
  );
  const saldo = mesAtual ? saldoVisivel(totais.saldo, assinaturas, prefixo, obterTransacao) : totais.saldo;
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
            <Text style={s.saldo}>{formatarMoeda(saldo)}</Text>
            {totais.anterior !== 0 && (
              <View
                style={s.sobra}
                accessibilityLabel={`Veio do mês anterior: ${formatarMoeda(totais.anterior)}. Resultado deste mês: ${formatarMoeda(totais.saldoMes)}`}
              >
                <Ionicons name="return-down-forward" size={14} color="rgba(255,255,255,0.9)" />
                <Text style={s.sobraTexto}>{formatarMoeda(totais.anterior)} veio do mês anterior</Text>
              </View>
            )}
            <View style={s.totais}>
              <Total icone="arrow-up" rotulo="Receitas" valor={totais.receitas} filtro="receita" />
              <Total icone="arrow-down" rotulo="Despesas" valor={totais.despesas} filtro="despesa" />
            </View>
            {(totais.recebidas > 0 || totais.pagas > 0) && (
              <View style={s.fixasFeitas}>
                <View>
                  <Text style={s.fixasFeitasTexto}>Receitas fixas recebidas</Text>
                  <Text style={s.fixasFeitasValor}>{formatarMoeda(totais.recebidas)}</Text>
                </View>
                <View>
                  <Text style={s.fixasFeitasTexto}>Despesas fixas pagas</Text>
                  <Text style={s.fixasFeitasValor}>{formatarMoeda(totais.pagas)}</Text>
                </View>
              </View>
            )}
          </CartaoDestaque>

          <Cartao>
            <View style={s.linhaTitulo}>
              <Text style={s.tituloCartao}>Contas e receitas fixas</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/fixos')} hitSlop={8}>
                <Text style={s.link}>Ver todas</Text>
              </Pressable>
            </View>
            <View style={s.fixosTotais}>
              <View style={{ flex: 1 }}>
                <Text style={s.fixosRotulo}>Despesas fixas/mês</Text>
                <Text style={[s.fixosValor, { color: cores.despesa }]}>{formatarMoeda(fixos.despesas)}</Text>
                {mesAtual && fixos.contas > 0 && (
                  <Text style={s.fixosInfo}>
                    {fixos.pagas} de {fixos.contas} pagas
                  </Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.fixosRotulo}>Receitas fixas/mês</Text>
                <Text style={[s.fixosValor, { color: cores.receita }]}>{formatarMoeda(fixos.receitas)}</Text>
                {mesAtual && fixos.entradas > 0 && (
                  <Text style={s.fixosInfo}>
                    {fixos.recebidas} de {fixos.entradas} recebidas
                  </Text>
                )}
              </View>
            </View>
            {mesAtual && (fixos.contas > 0 || fixos.entradas > 0) && (
              <View style={s.previsto}>
                <Text style={s.previstoTexto}>Saldo previsto no fim do mês</Text>
                <Text style={s.previstoValor}>{formatarMoeda(totais.saldo + emAberto)}</Text>
              </View>
            )}
            {fixos.fatias.length ? (
              <>
                <Text style={[s.subtitulo, { marginTop: 10 }]}>Onde vai o dinheiro das contas fixas</Text>
                <GraficoRosca key={`fixos-${prefixo}`} fatias={fixos.fatias} />
              </>
            ) : (
              <Text style={s.vazio}>Nenhuma conta fixa neste mês.{'\n'}Toque em “Novo fixo” para cadastrar.</Text>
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

/** Receitas/despesas sobre o cartão em degradê; toque abre o extrato já filtrado. */
function Total({
  icone,
  rotulo,
  valor,
  filtro,
}: {
  icone: 'arrow-up' | 'arrow-down';
  rotulo: string;
  valor: number;
  filtro: 'receita' | 'despesa';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ver ${rotulo.toLowerCase()} no extrato`}
      onPress={() => router.navigate({ pathname: '/extrato', params: { filtro } })}
      hitSlop={8}
      style={({ pressed }) => [s.total, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={s.totalIcone}>
        <Ionicons name={icone} size={18} color="#FFFFFF" />
      </View>
      <View>
        <Text style={s.rotuloDestaque}>{rotulo}</Text>
        <Text style={s.totalValor}>{formatarMoeda(valor)}</Text>
      </View>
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
  previsto: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: cores.borda,
  },
  previstoTexto: { fontSize: 14, color: cores.textoSuave },
  previstoValor: { fontSize: 14, color: cores.texto, fontWeight: '700', fontVariant: ['tabular-nums'] },
  totais: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 10 },
  total: { flexDirection: 'row', alignItems: 'flex-start' },
  totalIcone: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  fixasFeitas: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.25)',
  },
  fixasFeitasTexto: { fontSize: 12, color: 'rgba(255,255,255,0.9)' },
  fixasFeitasValor: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  totalValor: { fontSize: 16, fontWeight: '700', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  tituloCartao: { fontSize: 17, fontWeight: '700', color: cores.texto },
  subtitulo: { fontSize: 12, color: cores.textoSuave, marginTop: 2, marginBottom: 8 },
  linhaTitulo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  link: { color: cores.primaria, fontSize: 14, fontWeight: '600' },
  fixosTotais: { flexDirection: 'row', marginTop: 4 },
  fixosRotulo: { fontSize: 13, color: cores.textoSuave, fontWeight: '600' },
  fixosValor: { fontSize: 20, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  fixosInfo: { fontSize: 13, color: cores.textoSuave, fontWeight: '600', marginTop: 10 },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginVertical: 20, lineHeight: 20 },
});
