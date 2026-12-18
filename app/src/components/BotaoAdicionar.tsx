import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { cores, Degrade } from './ui';

export function BotaoAdicionar({ rota = '/transacao', rotulo = 'Nova transação' }: { rota?: Href; rotulo?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={() => router.push(rota)}
      style={({ pressed }) => [s.fab, { opacity: pressed ? 0.85 : 1 }]}
    >
      <Degrade raio={29} />
      <Ionicons name="add" size={30} color="#FFFFFF" />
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
    backgroundColor: cores.primaria,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: cores.degradeInicio,
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
