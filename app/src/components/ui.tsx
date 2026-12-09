import { ReactNode, useState } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle,
} from 'react-native';

import { formatarCentavos } from '@/lib/formato';
import { temaAtual } from '@/lib/tema';

const claro = {
  primaria: '#1766E0',
  primariaEscura: '#0F4FB8',
  primariaClara: '#E3EEFD',
  fundo: '#F1F4F9',
  cartao: '#FFFFFF',
  texto: '#0F172A',
  textoSuave: '#64748B',
  borda: '#E3E8EF',
  // textos de valor (contraste AA sobre o cartão)
  receita: '#15803D',
  despesa: '#C62828',
  erro: '#C62828',
  perigo: '#C62828', // fundo do botão de excluir (texto branco)
  // marcas de gráfico (paleta validada p/ daltonismo)
  receitaGrafico: '#008a17',
  despesaGrafico: '#ec4647',
  neutroGrafico: '#9CA3AF',
};

const escuro: typeof claro = {
  primaria: '#2F6FE4',
  primariaEscura: '#1F55BD',
  primariaClara: '#1B2D4D',
  fundo: '#0B1120',
  cartao: '#151D2E',
  texto: '#E6EAF2',
  textoSuave: '#94A3B8',
  borda: '#263248',
  receita: '#4ADE80',
  despesa: '#F87171',
  erro: '#F87171',
  perigo: '#DC2626',
  receitaGrafico: '#22C55E',
  despesaGrafico: '#F87171',
  neutroGrafico: '#64748B',
};

export const escuroAtivo = temaAtual === 'escuro';
export const cores = escuroAtivo ? escuro : claro;

type VarianteBotao = 'primario' | 'secundario' | 'perigo';

export function Botao({
  titulo, onPress, variante = 'primario', carregando, desativado, estilo,
}: {
  titulo: string;
  onPress: () => void;
  variante?: VarianteBotao;
  carregando?: boolean;
  desativado?: boolean;
  estilo?: ViewStyle;
}) {
  const fundo = { primario: cores.primaria, secundario: cores.cartao, perigo: cores.perigo }[variante];
  const corTexto = variante === 'secundario' ? (escuroAtivo ? cores.texto : cores.primaria) : '#FFFFFF';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={desativado || carregando}
      style={({ pressed }) => [
        s.botao,
        { backgroundColor: fundo, opacity: pressed || desativado ? 0.7 : 1 },
        variante === 'secundario' && s.botaoContorno,
        estilo,
      ]}
    >
      {carregando ? <ActivityIndicator color={corTexto} /> : <Text style={[s.botaoTexto, { color: corTexto }]}>{titulo}</Text>}
    </Pressable>
  );
}

export function Campo({ rotulo, ...props }: TextInputProps & { rotulo: string }) {
  return (
    <View style={s.campo}>
      <Text style={s.rotulo}>{rotulo}</Text>
      <TextInput placeholderTextColor={cores.textoSuave} {...props} style={[s.input, props.style]} />
    </View>
  );
}

const MAX_DIGITOS = 12; // limite da API: 9.999.999.999,99

/** Campo de valor em centavos: digitar "1234" mostra "12,34". */
export function CampoValor({ rotulo = 'Valor (R$)', centavos, onChange, cor = cores.texto, autoFocus }: {
  rotulo?: string; centavos: number; onChange: (centavos: number) => void; cor?: string; autoFocus?: boolean;
}) {
  return (
    <Campo
      rotulo={rotulo}
      value={formatarCentavos(centavos)}
      onChangeText={(t) => {
        const digitos = t.replace(/\D/g, '').slice(0, MAX_DIGITOS);
        onChange(digitos ? parseInt(digitos, 10) : 0);
      }}
      keyboardType="number-pad"
      inputMode="numeric"
      style={[s.valor, { color: cor }]}
      autoFocus={autoFocus}
    />
  );
}

/** Botão de excluir com confirmação (2º toque em até 5 s). */
export function BotaoExcluir({ onConfirmar, titulo = 'Excluir' }: { onConfirmar: () => void; titulo?: string }) {
  const [confirmar, setConfirmar] = useState(false);
  return (
    <Botao
      titulo={confirmar ? 'Toque de novo para excluir' : titulo}
      variante={confirmar ? 'perigo' : 'secundario'}
      onPress={() => {
        if (confirmar) return onConfirmar();
        setConfirmar(true);
        setTimeout(() => setConfirmar(false), 5000);
      }}
      estilo={{ marginTop: 12 }}
    />
  );
}

export function Chip({ texto, ativo, onPress, cor = cores.primaria }: {
  texto: string; ativo: boolean; onPress: () => void; cor?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      onPress={onPress}
      style={[s.chip, ativo && { backgroundColor: cor, borderColor: cor }]}
    >
      <Text style={[s.chipTexto, ativo && { color: '#FFFFFF' }]}>{texto}</Text>
    </Pressable>
  );
}

export function Cartao({ children, estilo }: { children: ReactNode; estilo?: ViewStyle }) {
  return <View style={[s.cartao, estilo]}>{children}</View>;
}

/** Barra de progresso (fração 0..1). */
export function BarraProgresso({ fracao, cor = cores.receitaGrafico }: { fracao: number; cor?: string }) {
  const pct = Math.round(Math.min(Math.max(fracao, 0), 1) * 100);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={s.barraFundo}
    >
      <View style={[s.barra, { width: `${pct}%`, backgroundColor: cor }]} />
    </View>
  );
}

export function Carregando() {
  return (
    <View style={s.centro}>
      <ActivityIndicator size="large" color={cores.primaria} />
    </View>
  );
}

export function MensagemErro({ texto }: { texto: string | null }) {
  return texto ? <Text style={s.erro}>{texto}</Text> : null;
}

const s = StyleSheet.create({
  botao: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  botaoContorno: { borderWidth: 1.5, borderColor: cores.primaria },
  botaoTexto: { fontSize: 16, fontWeight: '600' },
  campo: { marginBottom: 14 },
  rotulo: { fontSize: 14, color: cores.textoSuave, marginBottom: 6, fontWeight: '500' },
  input: {
    minHeight: 48, borderWidth: 1, borderColor: cores.borda, borderRadius: 12, paddingHorizontal: 14,
    fontSize: 16, color: cores.texto, backgroundColor: cores.cartao,
  },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: cores.borda,
    backgroundColor: cores.cartao, marginRight: 8, marginBottom: 8,
  },
  chipTexto: { fontSize: 14, color: cores.texto, fontWeight: '500' },
  cartao: {
    backgroundColor: cores.cartao, borderRadius: 18, padding: 16, marginBottom: 14,
    shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundo },
  erro: { color: cores.erro, fontSize: 14, marginBottom: 12 },
  barraFundo: { height: 8, borderRadius: 4, backgroundColor: cores.borda, overflow: 'hidden' },
  barra: { height: 8, borderRadius: 4 },
  valor: { fontSize: 28, fontWeight: '700', minHeight: 60, fontVariant: ['tabular-nums'] },
});
