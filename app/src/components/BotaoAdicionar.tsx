import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { cores, Degrade } from './ui';

interface Props {
  rota?: Href;
  rotulo?: string;
  /** Texto ao lado do +, para telas em que há mais de um botão de adicionar. */
  texto?: string;
}

export function BotaoAdicionar({ rota = '/transacao', rotulo = 'Nova transação', texto }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={() => router.push(rota)}
      style={({ pressed }) => [s.fab, texto ? s.comTexto : null, { opacity: pressed ? 0.85 : 1 }]}
    >
      <Degrade raio={29} />
      <Ionicons name="add" size={30} color="#FFFFFF" />
      {texto && <Text style={s.texto}>{texto}</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    flexDirection: 'row',
    backgroundColor: cores.primaria,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: cores.degradeInicio,
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  comTexto: { width: 'auto', paddingLeft: 14, paddingRight: 20, gap: 4 },
  texto: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
