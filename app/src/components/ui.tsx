import { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle,
} from 'react-native';

export const cores = {
  primaria: '#1766E0',
  primariaEscura: '#0F4FB8',
  primariaClara: '#E3EEFD',
  fundo: '#F1F4F9',
  cartao: '#FFFFFF',
  texto: '#0F172A',
  textoSuave: '#64748B',
  borda: '#E3E8EF',
  // textos de valor (contraste AA sobre branco)
  receita: '#15803D',
  despesa: '#C62828',
  erro: '#C62828',
  // marcas de gráfico (paleta validada p/ daltonismo)
  receitaGrafico: '#008a17',
  despesaGrafico: '#ec4647',
  neutroGrafico: '#9CA3AF',
};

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
  const fundo = { primario: cores.primaria, secundario: cores.cartao, perigo: cores.despesa }[variante];
  const corTexto = variante === 'secundario' ? cores.primaria : '#FFFFFF';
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
});
