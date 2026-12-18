import { Ionicons } from '@expo/vector-icons';
import { ReactNode, useId, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { formatarCentavos } from '@/lib/formato';
import { temaAtual } from '@/lib/tema';

const claro = {
  primaria: '#1766E0',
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
  neutroGrafico: '#9CA3AF',
  degradeInicio: '#1766E0',
  degradeFim: '#0F4FB8',
  barraNavegacao: '#FFFFFF',
};

const escuro: typeof claro = {
  primaria: '#7C5CFF', // violeta (texto branco sobre ela: contraste AA)
  primariaClara: '#251F55',
  fundo: '#0A0D24',
  cartao: '#141938',
  texto: '#EEF0FF',
  textoSuave: '#9AA3C7',
  borda: '#262C55',
  receita: '#34D399',
  despesa: '#FB7185',
  erro: '#FB7185',
  perigo: '#E11D48',
  receitaGrafico: '#34D399',
  neutroGrafico: '#5B6390',
  degradeInicio: '#6D28D9', // roxo → azul (cabeçalho, cartão de saldo, botão +)
  degradeFim: '#2563EB',
  barraNavegacao: '#0E1230',
};

export const escuroAtivo = temaAtual === 'escuro';
export const cores = escuroAtivo ? escuro : claro;

type VarianteBotao = 'primario' | 'secundario' | 'perigo';

export function Botao({
  titulo,
  onPress,
  variante = 'primario',
  carregando,
  desativado,
  estilo,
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
      {carregando ? (
        <ActivityIndicator color={corTexto} />
      ) : (
        <Text style={[s.botaoTexto, { color: corTexto }]}>{titulo}</Text>
      )}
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

/** Campo de senha com botão de olho para mostrar/ocultar o que foi digitado. */
export function CampoSenha({ rotulo, ...props }: Omit<TextInputProps, 'secureTextEntry'> & { rotulo: string }) {
  const [visivel, setVisivel] = useState(false);
  return (
    <View style={s.campo}>
      <Text style={s.rotulo}>{rotulo}</Text>
      <View>
        <TextInput
          placeholderTextColor={cores.textoSuave}
          autoCapitalize="none"
          autoCorrect={false}
          {...props}
          secureTextEntry={!visivel}
          style={[s.input, { paddingRight: 48 }, props.style]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visivel ? 'Ocultar senha' : 'Mostrar senha'}
          onPress={() => setVisivel((v) => !v)}
          hitSlop={8}
          style={s.olho}
        >
          <Ionicons name={visivel ? 'eye-off-outline' : 'eye-outline'} size={22} color={cores.textoSuave} />
        </Pressable>
      </View>
    </View>
  );
}

export const MAX_DIGITOS = 12; // limite da API: 9.999.999.999,99

/** Campo de valor em centavos: digitar "1234" mostra "12,34". */
export function CampoValor({
  rotulo = 'Valor (R$)',
  centavos,
  onChange,
  cor = cores.texto,
  autoFocus,
}: {
  rotulo?: string;
  centavos: number;
  onChange: (centavos: number) => void;
  cor?: string;
  autoFocus?: boolean;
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

/** Branco ou escuro, o que tiver mais contraste sobre a cor de fundo (hex #RRGGBB). */
function textoSobre(fundo: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(fundo.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? '#FFFFFF' : '#0A0D24';
}

export function Chip({
  texto,
  ativo,
  onPress,
  cor = cores.primaria,
}: {
  texto: string;
  ativo: boolean;
  onPress: () => void;
  cor?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      onPress={onPress}
      style={[s.chip, ativo && { backgroundColor: cor, borderColor: cor }]}
    >
      <Text style={[s.chipTexto, ativo && { color: textoSobre(cor) }]}>{texto}</Text>
    </Pressable>
  );
}

export function Cartao({ children, estilo }: { children: ReactNode; estilo?: ViewStyle }) {
  return <View style={[s.cartao, escuroAtivo && s.cartaoBorda, estilo]}>{children}</View>;
}

/**
 * Fundo em degradê (roxo → azul no tema escuro). Fica atrás do conteúdo do pai.
 * Mede o tamanho real (onLayout): no Android o SVG não preenche certo com "100%".
 */
export function Degrade({
  raio = 0,
  inicio = cores.degradeInicio,
  fim = cores.degradeFim,
}: {
  raio?: number;
  inicio?: string;
  fim?: string;
}) {
  const id = `dg${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [tam, setTam] = useState({ l: 0, a: 0 });
  return (
    <View
      style={[StyleSheet.absoluteFill, { borderRadius: raio, overflow: 'hidden', backgroundColor: inicio }]}
      pointerEvents="none"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== tam.l || height !== tam.a) setTam({ l: width, a: height });
      }}
    >
      {tam.l > 0 && tam.a > 0 && (
        <Svg width={tam.l} height={tam.a}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={inicio} />
              <Stop offset="1" stopColor={fim} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={tam.l} height={tam.a} fill={`url(#${id})`} />
        </Svg>
      )}
    </View>
  );
}

/** Cartão de destaque em degradê (texto branco), estilo cartão de banco. */
export function CartaoDestaque({ children, estilo }: { children: ReactNode; estilo?: ViewStyle }) {
  return (
    <View style={[s.cartaoDestaque, estilo]}>
      <Degrade raio={22} />
      {children}
    </View>
  );
}

/** Barra de progresso (fração 0..1). */
export function BarraProgresso({ fracao, cor = cores.receitaGrafico }: { fracao: number; cor?: string }) {
  const pct = Math.round(Math.min(Math.max(fracao, 0), 1) * 100);
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }} style={s.barraFundo}>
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
    minHeight: 48,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: cores.texto,
    backgroundColor: cores.cartao,
  },
  olho: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: cores.borda,
    backgroundColor: cores.cartao,
    marginRight: 8,
    marginBottom: 8,
  },
  chipTexto: { fontSize: 14, color: cores.texto, fontWeight: '500' },
  cartao: {
    backgroundColor: cores.cartao,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cartaoBorda: { borderWidth: 1, borderColor: cores.borda, shadowColor: '#000000', shadowOpacity: 0.35 },
  cartaoDestaque: {
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    overflow: 'hidden',
    shadowColor: cores.degradeInicio,
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundo },
  erro: { color: cores.erro, fontSize: 14, marginBottom: 12 },
  barraFundo: { height: 8, borderRadius: 4, backgroundColor: cores.borda, overflow: 'hidden' },
  barra: { height: 8, borderRadius: 4 },
  valor: { fontSize: 28, fontWeight: '700', minHeight: 60, fontVariant: ['tabular-nums'] },
});
