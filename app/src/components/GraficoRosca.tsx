import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { formatarMoeda } from '@/lib/formato';
import { temDetalhes, type FatiaCategoria } from '@/lib/resumos';
import { cores } from './ui';

const RAIO = 70;
const ESPESSURA = 22;
const TAMANHO = 2 * RAIO + ESPESSURA + 8;
const CENTRO = TAMANHO / 2;
const FOLGA_PX = 2; // espaço de 2px entre fatias

function arco(a0: number, a1: number): string {
  const ponto = (a: number) => [CENTRO + RAIO * Math.sin(a), CENTRO - RAIO * Math.cos(a)];
  const [x0, y0] = ponto(a0);
  const [x1, y1] = ponto(a1);
  return `M ${x0} ${y0} A ${RAIO} ${RAIO} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
}

/** % arredondado; valores pequenos (mas não zero) aparecem como "<1%" em vez de "0%". */
function porcentagem(parte: number, total: number): string {
  if (!total || parte <= 0) return '0%';
  const p = (parte / total) * 100;
  return p < 1 ? '<1%' : `${Math.round(p)}%`;
}

/**
 * Rosca por categoria (`rotulo`: texto do centro com nada selecionado) + legenda com % e valor.
 * Toque numa categoria para destacá-la e ver as contas (descrições) que a formam.
 */
export function GraficoRosca({ fatias, rotulo = 'Total' }: { fatias: FatiaCategoria[]; rotulo?: string }) {
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const total = fatias.reduce((s, f) => s + f.centavos, 0);
  const atual = fatias.find((f) => f.id === selecionada);
  const folga = fatias.length > 1 ? FOLGA_PX / RAIO : 0;
  const comIcone = fatias.some((f) => f.icone); // reserva o espaço do avatar para alinhar os nomes

  let acumulado = 0;
  const arcos = fatias.map((f) => {
    const inicio = acumulado;
    acumulado += (f.centavos / total) * 2 * Math.PI;
    return { ...f, a0: inicio + folga / 2, a1: Math.max(inicio + folga / 2 + 0.001, acumulado - folga / 2) };
  });

  const alternar = (id: string) => setSelecionada((s) => (s === id ? null : id));
  // Toque na rosca: percorre as categorias (Total -> 1ª -> 2ª ... -> Total).
  const proxima = () =>
    setSelecionada((s) => {
      const i = fatias.findIndex((f) => f.id === s);
      return i + 1 < fatias.length ? fatias[i + 1].id : null;
    });

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Destacar próxima categoria"
        onPress={proxima}
        style={s.roscaArea}
      >
        <Svg width={TAMANHO} height={TAMANHO}>
          {fatias.length === 1 ? (
            <Circle cx={CENTRO} cy={CENTRO} r={RAIO} stroke={fatias[0].cor} strokeWidth={ESPESSURA} fill="none" />
          ) : (
            arcos.map((a) => (
              <Path
                key={a.id}
                d={arco(a.a0, a.a1)}
                stroke={a.cor}
                strokeWidth={a.id === selecionada ? ESPESSURA + 6 : ESPESSURA}
                strokeOpacity={selecionada && a.id !== selecionada ? 0.35 : 1}
                fill="none"
              />
            ))
          )}
        </Svg>
        <View style={s.centro} pointerEvents="none">
          <Text style={s.centroRotulo} numberOfLines={1}>
            {atual ? atual.nome : rotulo}
          </Text>
          <Text style={s.centroValor}>{formatarMoeda(atual ? atual.centavos : total)}</Text>
        </View>
      </Pressable>

      {fatias.map((f) => {
        const aberta = selecionada === f.id;
        const detalhes = temDetalhes(f);
        return (
          <View key={f.id} style={[s.grupo, aberta && s.grupoAberto]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={detalhes ? { expanded: aberta } : { selected: aberta }}
              accessibilityLabel={
                detalhes ? `${f.nome}, ${f.itens.length} ${f.itens.length > 1 ? 'contas' : 'conta'}` : f.nome
              }
              onPress={() => alternar(f.id)}
              style={s.legenda}
            >
              <View style={[s.ponto, { backgroundColor: f.cor }]} />
              {comIcone ? <Text style={s.icone}>{f.icone ?? ''}</Text> : null}
              <Text style={s.nome} numberOfLines={1}>
                {f.nome}
              </Text>
              {detalhes ? (
                <Ionicons
                  name={aberta ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={cores.textoSuave}
                  style={s.seta}
                />
              ) : null}
              <Text style={s.pct}>{porcentagem(f.centavos, total)}</Text>
              <Text style={s.valor}>{formatarMoeda(f.centavos)}</Text>
            </Pressable>
            {aberta && detalhes
              ? f.itens.map((i) => (
                  <View key={i.id} style={[s.item, comIcone && { paddingLeft: 54 }]}>
                    <Text style={s.itemNome} numberOfLines={1}>
                      {i.icone ? `${i.icone} ${i.nome}` : i.nome}
                    </Text>
                    <Text style={s.itemValor}>{formatarMoeda(i.centavos)}</Text>
                  </View>
                ))
              : null}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  roscaArea: { alignItems: 'center', justifyContent: 'center', marginVertical: 8 },
  centro: { position: 'absolute', alignItems: 'center', maxWidth: RAIO * 1.5 },
  centroRotulo: { fontSize: 13, color: cores.textoSuave },
  centroValor: { fontSize: 17, fontWeight: '700', color: cores.texto, fontVariant: ['tabular-nums'] },
  grupo: { borderRadius: 8 },
  grupoAberto: { backgroundColor: cores.fundo, paddingBottom: 6 },
  legenda: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, paddingHorizontal: 6 },
  icone: { width: 20, fontSize: 14, textAlign: 'center', marginRight: 6 },
  seta: { marginLeft: 4 },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingLeft: 28, paddingRight: 6 },
  itemNome: { flex: 1, fontSize: 13, color: cores.textoSuave },
  itemValor: { fontSize: 13, color: cores.textoSuave, fontVariant: ['tabular-nums'] },
  ponto: { width: 12, height: 12, borderRadius: 3, marginRight: 10 },
  nome: { flex: 1, fontSize: 14, color: cores.texto },
  pct: { width: 44, textAlign: 'right', fontSize: 14, color: cores.textoSuave, fontVariant: ['tabular-nums'] },
  valor: {
    width: 110,
    textAlign: 'right',
    fontSize: 14,
    fontWeight: '600',
    color: cores.texto,
    fontVariant: ['tabular-nums'],
  },
});
