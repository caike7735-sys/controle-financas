import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { Carregando, cores } from '@/components/ui';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { DadosProvider } from '@/contexts/DadosContext';

function Navegacao() {
  const { sessao, carregando } = useAuth();
  if (carregando) return <Carregando />;

  return (
    <>
      <StatusBar style={sessao ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: cores.primaria },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: cores.fundo },
        }}
      >
        <Stack.Protected guard={!!sessao}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="transacao" options={{ title: 'Transação' }} />
        </Stack.Protected>
        <Stack.Protected guard={!sessao}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <DadosProvider>
        <Navegacao />
      </DadosProvider>
    </AuthProvider>
  );
}
