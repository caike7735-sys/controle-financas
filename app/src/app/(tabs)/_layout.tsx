import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import { cores } from '@/components/ui';
import { MesProvider } from '@/contexts/MesContext';

type NomeIcone = keyof typeof Ionicons.glyphMap;

const icone = (ativo: NomeIcone, inativo: NomeIcone) =>
  function Icone({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? ativo : inativo} size={24} color={color as string} />;
  };

export default function LayoutAbas() {
  return (
    <MesProvider>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: cores.primaria,
          tabBarInactiveTintColor: cores.textoSuave,
          tabBarStyle: { backgroundColor: cores.cartao, borderTopColor: cores.borda },
          tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
          sceneStyle: { backgroundColor: cores.fundo },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icone('home', 'home-outline') }} />
        <Tabs.Screen name="extrato" options={{ title: 'Extrato', tabBarIcon: icone('receipt', 'receipt-outline') }} />
        <Tabs.Screen name="categorias" options={{ title: 'Categorias', tabBarIcon: icone('pricetags', 'pricetags-outline') }} />
      </Tabs>
    </MesProvider>
  );
}
