import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { type ColorValue, useWindowDimensions } from 'react-native';

import { cores } from '@/components/ui';
import { MesProvider } from '@/contexts/MesContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type NomeIcone = keyof typeof Ionicons.glyphMap;

const icone = (ativo: NomeIcone, inativo: NomeIcone) =>
  function Icone({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? ativo : inativo} size={26} color={color as string} />;
  };

// Esconde o botão da barra mas mantém a tela acessível (`href: null` bloqueia a rota nesta versão).
const semBotao = { tabBarButton: () => null, tabBarItemStyle: { display: 'none' as const } };

// Largura máxima ocupada pelos botões da barra: ficam juntos e centralizados (não vão até os cantos).
const LARGURA_ABAS = 440;

export default function LayoutAbas() {
  const { width } = useWindowDimensions();
  const margemLateral = Math.max(12, (width - LARGURA_ABAS) / 2);
  // Barra mais alta (ícone + nome com folga), somando o espaço do tracinho de "home" do iPhone.
  const { bottom } = useSafeAreaInsets();
  return (
    <MesProvider>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: cores.primaria,
          tabBarInactiveTintColor: cores.textoSuave,
          tabBarStyle: {
            backgroundColor: cores.barraNavegacao,
            borderTopColor: cores.borda,
            paddingHorizontal: margemLateral,
            height: 74 + bottom,
            paddingTop: 6,
            paddingBottom: 8 + bottom,
          },
          tabBarItemStyle: { paddingVertical: 2 },
          tabBarLabelPosition: 'below-icon',
          tabBarLabelStyle: { fontSize: 12, lineHeight: 16, fontWeight: '600', marginTop: 2, flexShrink: 0 },
          sceneStyle: { backgroundColor: cores.fundo },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icone('home', 'home-outline') }} />
        <Tabs.Screen name="extrato" options={{ title: 'Extrato', tabBarIcon: icone('receipt', 'receipt-outline') }} />
        <Tabs.Screen name="dividas" options={{ title: 'Dívidas', tabBarIcon: icone('people', 'people-outline') }} />
        <Tabs.Screen name="cofres" options={{ title: 'Cofres', tabBarIcon: icone('wallet', 'wallet-outline') }} />
        <Tabs.Screen name="mais" options={{ title: 'Mais', tabBarIcon: icone('menu', 'menu-outline') }} />
        {/* Abertas pela aba "Mais" (sem botão próprio na barra). */}
        <Tabs.Screen name="categorias" options={semBotao} />
        <Tabs.Screen name="fixos" options={semBotao} />
      </Tabs>
    </MesProvider>
  );
}
