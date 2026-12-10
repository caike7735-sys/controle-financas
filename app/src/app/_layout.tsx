import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AreaSegura } from '@/components/AreaSegura';
import { Carregando, cores, escuroAtivo } from '@/components/ui';

// Telas empilhadas (formulários): no escuro, cabeçalho da cor do fundo; no claro, azul.
const fundoCabecalho = escuroAtivo ? cores.barraNavegacao : cores.primaria;
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { DadosProvider } from '@/contexts/DadosContext';

function Navegacao() {
  const { sessao, carregando } = useAuth();
  if (carregando) return <Carregando />;

  return (
    <>
      <StatusBar style={sessao || escuroAtivo ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: fundoCabecalho },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: cores.fundo },
        }}
      >
        <Stack.Protected guard={!!sessao}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="transacao" options={{ title: 'Transação' }} />
          <Stack.Screen name="divida" options={{ title: 'Dívida' }} />
          <Stack.Screen name="pessoa" options={{ title: 'Pessoa' }} />
          <Stack.Screen name="cofre" options={{ title: 'Cofre' }} />
          <Stack.Screen name="fixo" options={{ title: 'Gasto fixo' }} />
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
    <AreaSegura>
      <AuthProvider>
        <DadosProvider>
          <Navegacao />
        </DadosProvider>
      </AuthProvider>
    </AreaSegura>
  );
}
