import { useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Line, Path, Text as SvgText } from 'react-native-svg';

import { formatarCompacto, formatarMoeda } from '@/lib/formato';
import type { PontoMes } from '@/lib/resumos';
import { cores } from './ui';

const ALTURA = 170;
const BASE = ALTURA - 22; // espaço para rótulos dos meses
const TOPO = 8;
const EIXO = 40; // largura dos rótulos do eixo Y
// No navegador o texto SVG usa fonte serifada por padrão.
const FONTE = Platform.OS === 'web' ? 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' : undefined;

/** Arredonda o máximo para um valor "redondo" (1, 2, 5 × 10^n). */
function maximoRedondo(centavos: number): number {
  if (centavos <= 0) return 10000;
  const exp = Math.pow(10, Math.floor(Math.log10(centavos)));
  const passo = [1, 2, 5, 10].find((m) => m * exp >= centavos) ?? 10;
  return passo * exp;
}

/** Barra com topo arredondado (4px) e base reta no eixo. */
function barra(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h);
  return `M ${x} ${y + h} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${y + h} Z`;
}

/** Receitas x Despesas dos últimos meses (toque num mês para ver os valores). */
export function GraficoBarras({ dados }: { dados: PontoMes[] }) {
  const [largura, setLargura] = useState(0);
  const [selecionado, setSelecionado] = useState(dados.length - 1);
  const sel = dados[Math.min(selecionado, dados.length - 1)];

  const maximo = maximoRedondo(Math.max(...dados.flatMap((d) => [d.receitas, d.despesas])));
  const escala = (v: number) => ((BASE - TOPO) * v) / maximo;
  const larguraGrupo = largura > EIXO ? (largura - EIXO) / dados.length : 0;
  const larguraBarra = Math.min(16, larguraGrupo * 0.3);

  return (
    <View>
      <View style={s.legendaLinha}>
        <View style={s.legendaItem}>
          <View style={[s.ponto, { backgroundColor: cores.receitaGrafico }]} />
          <Text style={s.legendaTexto}>Receitas</Text>
        </View>
        <View style={s.legendaItem}>
          <View style={[s.ponto, { backgroundColor: cores.despesaGrafico }]} />
          <Text style={s.legendaTexto}>Despesas</Text>
        </View>
      </View>

      {sel && (
        <View style={s.detalhe}>
          <Text style={s.detalheMes}>{sel.rotuloLongo}</Text>
          <Text style={s.detalheValor}>
            Receitas <Text style={{ color: cores.receita, fontWeight: '700' }}>{formatarMoeda(sel.receitas)}</Text>
            {'  ·  '}Despesas <Text style={{ color: cores.despesa, fontWeight: '700' }}>{formatarMoeda(sel.despesas)}</Text>
          </Text>
        </View>
      )}

      <View onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width)} style={{ height: ALTURA }}>
        {largura > 0 && (
          <Svg width={largura} height={ALTURA}>
            {[0, 0.5, 1].map((f) => {
              const y = BASE - (BASE - TOPO) * f;
              return (
                <Line key={f} x1={EIXO} x2={largura} y1={y} y2={y} stroke={cores.borda} strokeWidth={1} />
              );
            })}
            {[0.5, 1].map((f) => (
              <SvgText key={f} x={EIXO - 6} y={BASE - (BASE - TOPO) * f + 4} fontSize={10} fontFamily={FONTE} fill={cores.textoSuave} textAnchor="end">
                {formatarCompacto(maximo * f)}
              </SvgText>
            ))}
            {dados.map((d, i) => {
              const centro = EIXO + larguraGrupo * i + larguraGrupo / 2;
              const apagado = i !== selecionado ? 0.4 : 1;
              const hR = escala(d.receitas);
              const hD = escala(d.despesas);
              return (
                <G key={i}>
                  {hR > 0 && (
                    <Path d={barra(centro - larguraBarra - 1, BASE - hR, larguraBarra, hR)} fill={cores.receitaGrafico} opacity={apagado} />
                  )}
                  {hD > 0 && (
                    <Path d={barra(centro + 1, BASE - hD, larguraBarra, hD)} fill={cores.despesaGrafico} opacity={apagado} />
                  )}
                  <SvgText
                    x={centro} y={ALTURA - 6} fontSize={11} fontFamily={FONTE} textAnchor="middle"
                    fill={i === selecionado ? cores.texto : cores.textoSuave}
                    fontWeight={i === selecionado ? '700' : '400'}
                  >
                    {d.rotulo}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
        )}
        {/* Áreas de toque maiores que as barras */}
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', paddingLeft: EIXO }]}>
          {dados.map((d, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`${d.rotuloLongo}: receitas ${formatarMoeda(d.receitas)}, despesas ${formatarMoeda(d.despesas)}`}
              onPress={() => setSelecionado(i)}
              style={{ flex: 1 }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  legendaLinha: { flexDirection: 'row', marginBottom: 6 },
  legendaItem: { flexDirection: 'row', alignItems: 'center', marginRight: 16 },
  ponto: { width: 10, height: 10, borderRadius: 3, marginRight: 6 },
  legendaTexto: { fontSize: 13, color: cores.textoSuave },
  detalhe: { backgroundColor: cores.fundo, borderRadius: 10, padding: 10, marginBottom: 8 },
  detalheMes: { fontSize: 12, color: cores.textoSuave },
  detalheValor: { fontSize: 13, color: cores.texto, marginTop: 2 },
});
