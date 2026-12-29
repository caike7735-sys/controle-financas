import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BotaoAdicionar } from '@/components/BotaoAdicionar';
import { Cabecalho } from '@/components/Cabecalho';
import { BarraProgresso, Carregando, Cartao, cores } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { dataIso, formatarMoeda, isoParaBr, paraCentavos } from '@/lib/formato';
import {
  type ContaAtrasada,
  contaNoMes,
  contasAtrasadas,
  encerrada,
  mesCurto,
  rotuloAtraso,
  numeroParcela,
  quitada,
} from '@/lib/assinaturas';
import type { Assinatura } from '@/lib/types';

type Aba = 'despesa' | 'receita';

const AJUDA_DESPESAS = [
  'A conta se repete todo mês, no dia escolhido.',
  'Marcou como paga: é descontada do saldo. Desmarcou: o valor volta.',
  'Não pagou no mês: passa para o mês seguinte e soma com a nova.',
];
const AJUDA_RECEITAS = [
  'Marcou como recebida: entra nas receitas do mês e no saldo, com a data do dia escolhido. Desmarcou: sai.',
  'Não recebeu no mês: passa para o mês seguinte.',
  'Ganho extra: use o botão “Lançar”, no Início.',
];

/** Conta de um mês anterior que não foi paga no próprio mês. */
type Atrasada = ContaAtrasada & { fixo: Assinatura };

export default function Fixos() {
  const { pronto, assinaturas, obterTransacao } = useDados();
  const params = useLocalSearchParams<{ aba?: string; toque?: string }>();
  const abaDoLink: Aba = params.aba === 'receita' ? 'receita' : 'despesa';
  const [aba, setAba] = useState<Aba>(abaDoLink);
  // Vindo do Início: abre na aba certa mesmo se a tela já estava aberta (ajuste durante a renderização, sem efeito).
  const link = `${params.aba}|${params.toque}`;
  const [linkAnterior, setLinkAnterior] = useState(link);
  if (link !== linkAnterior) {
    setLinkAnterior(link);
    if (params.aba) setAba(abaDoLink);
  }
  const mesAtual = dataIso().slice(0, 7);
  const vale = (a: Assinatura) => a.ativa && !encerrada(a, mesAtual);
  const contas = assinaturas.filter((a) => vale(a) && a.tipo === 'despesa');
  // Só o que conta neste mês (o que começa no mês que vem fica na lista, mas fora das somas).
  const noMes = (a: Assinatura) => contaNoMes(a, mesAtual, obterTransacao);
  // Primeiro as deste mês (por dia), depois as que ainda vão começar e, no fim, as encerradas.
  const ordem = (a: Assinatura) => (!vale(a) ? 2 : noMes(a) ? 0 : 1);
  const ordenadas = assinaturas.filter((a) => a.tipo === aba).sort((a, b) => ordem(a) - ordem(b) || a.dia - b.dia);
  const contasMes = contas.filter(noMes);
  const pagas = contasMes.filter((a) => a.pago_mes === mesAtual).length;
  const entradas = assinaturas.filter((a) => vale(a) && a.tipo === 'receita');
  const entradasMes = entradas.filter(noMes);
  const recebidas = entradasMes.filter((a) => a.pago_mes === mesAtual).length;
  // Quanto ainda falta cair este mês (receitas sem a caixinha "recebida" marcada).
  const somaCent = (lista: Assinatura[]) => lista.reduce((n, a) => n + paraCentavos(a.valor), 0);
  const totalReceber = somaCent(entradasMes);
  const faltaReceber = somaCent(entradasMes.filter((a) => a.pago_mes !== mesAtual));
  const totalPagar = somaCent(contasMes);
  const faltaPagar = somaCent(contasMes.filter((a) => a.pago_mes !== mesAtual));
  const ehDespesa = aba === 'despesa';
  // Contas de meses anteriores (as pagas neste mês continuam na lista, para dar para desmarcar).
  const atrasadas: Atrasada[] = assinaturas
    .filter((a) => a.tipo === aba)
    .flatMap((fixo) => contasAtrasadas(fixo, mesAtual, obterTransacao).map((c) => ({ ...c, fixo })))
    .sort((a, b) => a.mes.localeCompare(b.mes) || a.fixo.dia - b.fixo.dia || a.fixo.id.localeCompare(b.fixo.id));
  const totalAtrasado = atrasadas.reduce((n, c) => n + (c.transacao.paga ? 0 : paraCentavos(c.transacao.valor)), 0);

  return (
    <View style={s.tela}>
      <Cabecalho
        titulo="Contas e receitas fixas"
        aoVoltar={() => (router.canGoBack() ? router.back() : router.navigate('/mais'))}
      />
      {!pronto ? (
        <Carregando />
      ) : (
        <FlatList
          data={ordenadas}
          keyExtractor={(a) => a.id}
          style={s.lista}
          contentContainerStyle={s.conteudo}
          ListHeaderComponent={
            <View>
              <View style={s.abas} accessibilityRole="tablist">
                <BotaoAba
                  texto={`Despesas (${contas.length})`}
                  ativo={ehDespesa}
                  cor={cores.despesa}
                  onPress={() => setAba('despesa')}
                />
                <BotaoAba
                  texto={`Receitas (${entradas.length})`}
                  ativo={!ehDespesa}
                  cor={cores.receita}
                  onPress={() => setAba('receita')}
                />
              </View>
              <Cartao>
                {ehDespesa ? (
                  <Resumo
                    rotulo="Despesas fixas/mês"
                    total={totalPagar}
                    falta={faltaPagar}
                    atrasado={totalAtrasado}
                    feitas={pagas}
                    quantas={contasMes.length}
                    mensal={somaCent(contas)}
                    cor={cores.despesa}
                    textoFalta="Falta pagar este mês"
                    textoFeitas="pagas"
                    textoTudo="Tudo pago este mês"
                    textoJa="Já pago"
                  />
                ) : (
                  <Resumo
                    rotulo="Receitas fixas/mês"
                    total={totalReceber}
                    falta={faltaReceber}
                    atrasado={totalAtrasado}
                    feitas={recebidas}
                    quantas={entradasMes.length}
                    mensal={somaCent(entradas)}
                    cor={cores.receita}
                    textoFalta="Falta receber este mês"
                    textoFeitas="recebidas"
                    textoTudo="Tudo recebido este mês"
                    textoJa="Já recebido"
                  />
                )}
                <ComoFunciona key={aba} itens={ehDespesa ? AJUDA_DESPESAS : AJUDA_RECEITAS} />
              </Cartao>
              {atrasadas.length > 0 && (
                <View>
                  <Text style={s.secao}>De meses anteriores</Text>
                  {atrasadas.map((c) => (
                    <ItemAtrasada key={c.transacao.id} conta={c} />
                  ))}
                  <Text style={s.secao}>Deste mês</Text>
                </View>
              )}
            </View>
          }
          renderItem={({ item }) => <ItemFixo a={item} mesAtual={mesAtual} />}
          ListEmptyComponent={
            <Text style={s.vazio}>
              {ehDespesa
                ? 'Nenhuma despesa fixa ainda.\nToque em + para cadastrar (ex.: Netflix, aluguel).'
                : 'Nenhuma receita fixa ainda.\nToque em + para cadastrar (ex.: salário).'}
            </Text>
          }
        />
      )}
      <BotaoAdicionar
        rota={{ pathname: '/fixo', params: { tipo: aba } }}
        rotulo={ehDespesa ? 'Nova despesa fixa' : 'Nova receita fixa'}
      />
    </View>
  );
}

/** Explicação das regras, fechada até a pessoa tocar. */
function ComoFunciona({ itens }: { itens: string[] }) {
  const [aberto, setAberto] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        onPress={() => setAberto(!aberto)}
        style={({ pressed }) => [s.ajudaBotao, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Ionicons name="help-circle-outline" size={18} color={cores.primaria} />
        <Text style={s.ajudaTitulo}>Como funciona?</Text>
        <Ionicons name={aberto ? 'chevron-up' : 'chevron-down'} size={16} color={cores.primaria} />
      </Pressable>
      {aberto &&
        itens.map((texto) => (
          <Text key={texto} style={s.explicacao}>
            • {texto}
          </Text>
        ))}
    </View>
  );
}

function BotaoAba({ texto, ativo, cor, onPress }: { texto: string; ativo: boolean; cor: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: ativo }}
      onPress={onPress}
      style={[s.aba, ativo && { backgroundColor: cores.cartao }]}
    >
      <Text style={[s.abaTexto, ativo && { color: cor }]}>{texto}</Text>
    </Pressable>
  );
}

function Resumo(p: {
  rotulo: string;
  total: number;
  falta: number;
  feitas: number;
  quantas: number;
  /** Soma de todos os fixos ativos, mostrada quando nada conta neste mês (centavos). */
  mensal: number;
  cor: string;
  textoFalta: string;
  textoFeitas: string;
  textoTudo: string;
  textoJa: string;
  /** Contas de meses anteriores ainda sem pagar (centavos). */
  atrasado?: number;
}) {
  const atrasado = p.atrasado ?? 0;
  const falta = p.falta + atrasado;
  return (
    <View>
      {p.quantas === 0 && atrasado === 0 ? (
        <>
          <Text style={s.rotulo}>{p.rotulo}</Text>
          <Text style={[s.total, { color: p.cor }]}>{formatarMoeda(p.mensal)}</Text>
        </>
      ) : (
        <View
          accessibilityLabel={
            falta > 0
              ? `${p.textoFalta}: ${formatarMoeda(falta)}. ${p.feitas} de ${p.quantas} ${p.textoFeitas}`
              : p.textoTudo
          }
        >
          <View style={s.faltaTopo}>
            <Text style={s.rotulo}>{p.textoFalta}</Text>
            <Text style={[s.faltaContagem, { color: p.cor }]}>
              {p.feitas} de {p.quantas} {p.textoFeitas}
            </Text>
          </View>
          {falta > 0 ? (
            <Text style={[s.total, { color: cores.texto }]}>{formatarMoeda(falta)}</Text>
          ) : (
            <Text style={[s.total, { color: cores.receita, fontSize: 17 }]}>✓ {p.textoTudo}</Text>
          )}
          {atrasado > 0 && <Text style={s.atrasoResumo}>Inclui {formatarMoeda(atrasado)} de meses anteriores</Text>}
          <View style={{ marginTop: 8 }}>
            <BarraProgresso fracao={p.total ? (p.total - p.falta) / (p.total + atrasado) : 0} />
          </View>
          <Text style={s.faltaSub}>
            {p.textoJa}: {formatarMoeda(p.total - p.falta)} de {formatarMoeda(p.total)}
          </Text>
        </View>
      )}
    </View>
  );
}

function ItemAtrasada({ conta }: { conta: Atrasada }) {
  const { salvarTransacao, categorias } = useDados();
  const { fixo, mes, transacao } = conta;
  const paga = !!transacao.paga;
  const despesa = fixo.tipo === 'despesa';
  const feita = despesa ? 'paga' : 'recebida';
  const avatar = fixo.icone || categorias.find((c) => c.id === fixo.categoria_id)?.icone;

  function alternarPago() {
    const { id, excluido, modificado_em, ...dados } = transacao;
    salvarTransacao({ ...dados, paga: !paga }, id);
  }

  return (
    <View style={s.item}>
      <View style={s.icone}>
        {avatar ? (
          <Text style={s.avatar}>{avatar}</Text>
        ) : (
          <Ionicons name="alert-circle-outline" size={20} color={cores.despesa} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.nome} numberOfLines={1}>
          {fixo.descricao}
        </Text>
        <Text style={paga ? s.paga : s.atraso}>
          {paga
            ? `${despesa ? 'Paga' : 'Recebida'} · era de ${mesCurto(mes)}`
            : rotuloAtraso(mes, dataIso().slice(0, 7))}
        </Text>
      </View>
      <Text style={[s.valor, { color: despesa ? cores.despesa : cores.receita }]}>
        {despesa ? '−' : '+'} {formatarMoeda(paraCentavos(transacao.valor))}
      </Text>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: paga }}
        accessibilityLabel={`${paga ? 'Desmarcar' : 'Marcar'} como ${feita}: ${fixo.descricao} de ${mesCurto(mes)}`}
        onPress={alternarPago}
        style={({ pressed }) => [s.check, { opacity: pressed ? 0.5 : 1 }]}
      >
        <Ionicons
          name={paga ? 'checkmark-circle' : 'ellipse-outline'}
          size={26}
          color={paga ? cores.receita : cores.textoSuave}
        />
      </Pressable>
    </View>
  );
}

function ItemFixo({ a, mesAtual }: { a: Assinatura; mesAtual: string }) {
  const { salvar, categorias, obterTransacao } = useDados();
  const despesa = a.tipo === 'despesa';
  // Avatar: o do próprio fixo; se não tiver, o da categoria.
  const categoria = a.categoria_id ? categorias.find((c) => c.id === a.categoria_id) : undefined;
  const avatar = a.icone || categoria?.icone;
  const fim = encerrada(a, mesAtual);
  const valendo = a.ativa && !fim;
  const n = numeroParcela(a, a.proximo);
  // Despesa: "paga"; receita: "recebida" (útil para quem recebe o salário em partes).
  // Sem caixinha antes de começar: marcar agora descontaria neste mês e de novo no mês em que ela começa.
  const comecou = contaNoMes(a, mesAtual, obterTransacao);
  const podePagar = valendo && comecou;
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
        {avatar ? <Text style={s.avatar}>{avatar}</Text> : <Ionicons name="repeat" size={20} color={cores.primaria} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.nome} numberOfLines={1}>
          {a.descricao}
        </Text>
        <Text style={s.sub}>
          {!a.ativa
            ? 'Pausado'
            : fim
              ? `Quitado · ${a.parcelas} parcelas`
              : quitada(a)
                ? `Última parcela (${a.parcelas}/${a.parcelas}) lançada`
                : n !== null
                  ? `Parcela ${n} de ${a.parcelas} · ${isoParaBr(a.proximo)}`
                  : comecou
                    ? `Todo dia ${a.dia}`
                    : `Começa em ${isoParaBr(a.proximo)}`}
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
          style={({ pressed }) => [s.check, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Ionicons
            name={paga ? 'checkmark-circle' : 'ellipse-outline'}
            size={26}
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
  faltaTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  faltaContagem: { fontSize: 12, color: cores.receita, fontWeight: '700' },
  faltaSub: { fontSize: 12, color: cores.textoSuave, marginTop: 6, lineHeight: 17 },
  explicacao: { fontSize: 13, color: cores.textoSuave, marginBottom: 6, lineHeight: 18 },
  ajudaBotao: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, marginBottom: -8 },
  ajudaTitulo: { fontSize: 13, color: cores.primaria, fontWeight: '700' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: cores.cartao,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  icone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: cores.primariaClara,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatar: { fontSize: 20 },
  nome: { fontSize: 16, color: cores.texto, fontWeight: '600' },
  sub: { fontSize: 12, color: cores.textoSuave, marginTop: 2 },
  valor: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  abas: {
    flexDirection: 'row',
    backgroundColor: cores.borda,
    borderRadius: 12,
    padding: 3,
    marginBottom: 10,
  },
  aba: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  abaTexto: { fontSize: 14, fontWeight: '700', color: cores.textoSuave },
  paga: { fontSize: 12, color: cores.receita, fontWeight: '600', marginTop: 2 },
  atraso: { fontSize: 12, color: cores.despesa, fontWeight: '600', marginTop: 2 },
  atrasoResumo: { fontSize: 12, color: cores.despesa, fontWeight: '600', marginTop: 4 },
  secao: { fontSize: 13, color: cores.textoSuave, fontWeight: '700', marginTop: 4, marginBottom: 8 },
  // 44×44 de toque (na web o hitSlop não vale); as margens negativas mantêm a altura do cartão.
  check: {
    width: 44,
    height: 44,
    marginVertical: -4,
    marginRight: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginTop: 32, lineHeight: 22 },
});
