import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BotaoAdicionar } from '@/components/BotaoAdicionar';
import { Cabecalho } from '@/components/Cabecalho';
import { BarraProgresso, Carregando, Cartao, cores } from '@/components/ui';
import { useDados } from '@/contexts/DadosContext';
import { dataIso, formatarMoeda, isoParaBr, paraCentavos } from '@/lib/formato';
import { type ContaAtrasada, contasAtrasadas, encerrada, mesCurto, numeroParcela, quitada } from '@/lib/assinaturas';
import type { Assinatura } from '@/lib/types';

type Aba = 'despesa' | 'receita';

/** Conta de um mês anterior que não foi paga no próprio mês. */
type Atrasada = ContaAtrasada & { fixo: Assinatura };

export default function Fixos() {
  const { pronto, assinaturas, obterTransacao } = useDados();
  const [aba, setAba] = useState<Aba>('despesa');
  const mesAtual = dataIso().slice(0, 7);
  const vale = (a: Assinatura) => a.ativa && !encerrada(a, mesAtual);
  const ordenadas = useMemo(
    () => assinaturas.filter((a) => a.tipo === aba).sort((a, b) => Number(vale(b)) - Number(vale(a)) || a.dia - b.dia),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assinaturas, mesAtual, aba],
  );
  const contas = assinaturas.filter((a) => vale(a) && a.tipo === 'despesa');
  const pagas = contas.filter((a) => a.pago_mes === mesAtual).length;
  const entradas = assinaturas.filter((a) => vale(a) && a.tipo === 'receita');
  const recebidas = entradas.filter((a) => a.pago_mes === mesAtual).length;
  // Quanto ainda falta cair este mês (receitas sem a caixinha "recebida" marcada).
  const somaCent = (lista: Assinatura[]) => lista.reduce((n, a) => n + paraCentavos(a.valor), 0);
  const totalReceber = somaCent(entradas);
  const faltaReceber = somaCent(entradas.filter((a) => a.pago_mes !== mesAtual));
  const totalPagar = somaCent(contas);
  const faltaPagar = somaCent(contas.filter((a) => a.pago_mes !== mesAtual));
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
        titulo="Gastos fixos"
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
                    quantas={contas.length}
                    cor={cores.despesa}
                    textoFalta="Falta pagar este mês"
                    textoFeitas="pagas"
                    textoTudo="Tudo pago este mês"
                    textoJa="Já pago"
                    dica="marque a caixinha de cada conta quando pagar"
                  />
                ) : (
                  <Resumo
                    rotulo="Receitas fixas/mês"
                    total={totalReceber}
                    falta={faltaReceber}
                    atrasado={totalAtrasado}
                    feitas={recebidas}
                    quantas={entradas.length}
                    cor={cores.receita}
                    textoFalta="Falta receber este mês"
                    textoFeitas="recebidas"
                    textoTudo="Tudo recebido este mês"
                    textoJa="Já recebido"
                    dica="marque a caixinha de cada receita quando o dinheiro cair"
                  />
                )}
                <Text style={s.explicacao}>
                  {ehDespesa
                    ? 'Assinaturas e contas: o app lança no extrato automaticamente todo mês, no dia escolhido. Ao marcar como paga, a conta sai das despesas do mês e o valor é descontado do saldo; ao desmarcar, os dois voltam. Conta não paga passa para o mês seguinte e soma com a nova.'
                    : 'Salário e outras entradas: ao marcar como recebida, ela entra nas receitas do mês e no saldo, com a data do dia escolhido; ao desmarcar, sai. Não recebida passa para o mês seguinte. Ganhos extras: adicione no + do Início.'}
                </Text>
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
  cor: string;
  textoFalta: string;
  textoFeitas: string;
  textoTudo: string;
  textoJa: string;
  dica: string;
  /** Contas de meses anteriores ainda sem pagar (centavos). */
  atrasado?: number;
}) {
  const atrasado = p.atrasado ?? 0;
  const falta = p.falta + atrasado;
  return (
    <View>
      <Text style={s.rotulo}>{p.rotulo}</Text>
      <Text style={[s.total, { color: p.cor }]}>{formatarMoeda(p.total)}</Text>
      {(p.quantas > 0 || atrasado > 0) && (
        <View
          style={s.falta}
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
            {p.textoJa}: {formatarMoeda(p.total - p.falta)} de {formatarMoeda(p.total)} · {p.dica}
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
          {paga ? `${despesa ? 'Paga' : 'Recebida'} · era de ${mesCurto(mes)}` : `Atrasada de ${mesCurto(mes)}`}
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
        hitSlop={10}
        style={({ pressed }) => [s.check, { opacity: pressed ? 0.5 : 1 }]}
      >
        <Ionicons
          name={paga ? 'checkmark-circle' : 'ellipse-outline'}
          size={22}
          color={paga ? cores.receita : cores.textoSuave}
        />
      </Pressable>
    </View>
  );
}

function ItemFixo({ a, mesAtual }: { a: Assinatura; mesAtual: string }) {
  const { salvar, categorias } = useDados();
  const despesa = a.tipo === 'despesa';
  // Avatar: o do próprio fixo; se não tiver, o da categoria.
  const categoria = a.categoria_id ? categorias.find((c) => c.id === a.categoria_id) : undefined;
  const avatar = a.icone || categoria?.icone;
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
  check: { marginLeft: 10 },
  vazio: { textAlign: 'center', color: cores.textoSuave, marginTop: 32, lineHeight: 22 },
});
