import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { type ColorValue, Platform, useWindowDimensions } from 'react-native';

import { iphoneComFaixaEscondida } from '@/components/AreaSegura';
import { cores } from '@/components/ui';
import { MesProvider } from '@/contexts/MesContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type NomeIcone = keyof typeof Ionicons.glyphMap;

const icone = (ativo: NomeIcone, inativo: NomeIcone, tam: number) =>
  function Icone({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? ativo : inativo} size={tam} color={color as string} />;
  };

// Esconde o botão da barra mas mantém a tela acessível (`href: null` bloqueia a rota nesta versão).
const semBotao = { tabBarButton: () => null, tabBarItemStyle: { display: 'none' as const } };

// Largura máxima ocupada pelos botões da barra: ficam juntos e centralizados (não vão até os cantos).
const LARGURA_ABAS = 440;

export default function LayoutAbas() {
  const { width } = useWindowDimensions();
  const margemLateral = Math.max(12, (width - LARGURA_ABAS) / 2);
  const { bottom } = useSafeAreaInsets();
  const android = Platform.OS === 'android';
  // Android: exatamente o layout aprovado no APK v6 (não mexer).
  // iPhone/PWA: barra compacta, tamanhos pela largura (telas < 360 → menores) e, abaixo dos nomes,
  // só o espaço do tracinho de "home" (zero quando o iOS já esconde a faixa de baixo).
  const compacto = width < 360;
  const tamIcone = android ? 26 : compacto ? 20 : 22;
  const fonte = android ? 12 : compacto ? 10 : 11;
  const folgaBaixo = bottom > 0 ? Math.round(bottom * 0.55) : iphoneComFaixaEscondida() ? 0 : 4;
  const barra = android
    ? { height: 74 + bottom, paddingTop: 6, paddingBottom: 8 + bottom }
    : { height: tamIcone + fonte + 3 + 6 + 4 + folgaBaixo, paddingTop: 4, paddingBottom: folgaBaixo };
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
            ...barra,
          },
          tabBarItemStyle: { paddingVertical: android ? 2 : 0 },
          ...(android ? {} : { tabBarIconStyle: { width: tamIcone, height: tamIcone } }),
          tabBarLabelPosition: 'below-icon',
          tabBarLabelStyle: {
            fontSize: fonte,
            lineHeight: android ? 16 : fonte + 3,
            fontWeight: '600',
            marginTop: android ? 2 : 1,
            flexShrink: 0,
          },
          sceneStyle: { backgroundColor: cores.fundo },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icone('home', 'home-outline', tamIcone) }} />
        <Tabs.Screen
          name="extrato"
          options={{ title: 'Extrato', tabBarIcon: icone('receipt', 'receipt-outline', tamIcone) }}
        />
        <Tabs.Screen
          name="dividas"
          options={{ title: 'Dívidas', tabBarIcon: icone('people', 'people-outline', tamIcone) }}
        />
        <Tabs.Screen
          name="cofres"
          options={{ title: 'Cofres', tabBarIcon: icone('wallet', 'wallet-outline', tamIcone) }}
        />
        <Tabs.Screen name="mais" options={{ title: 'Mais', tabBarIcon: icone('menu', 'menu-outline', tamIcone) }} />
        {/* Abertas pela aba "Mais" (sem botão próprio na barra). */}
        <Tabs.Screen name="categorias" options={semBotao} />
        <Tabs.Screen name="fixos" options={semBotao} />
      </Tabs>
    </MesProvider>
  );
}
